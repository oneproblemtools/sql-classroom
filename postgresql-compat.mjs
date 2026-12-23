// Bounded PostgreSQL educational adapter; no external server or dependencies.
import {tokenize,planSql as oraclePlan} from './oracle-compat.mjs';
const fail=m=>{throw Error('PostgreSQL compatibility: '+m)};
const up=t=>t?.kind==='word'?t.text.toUpperCase():t?.text;
const at=(t,i,w)=>t[i]?.kind==='word'&&up(t[i])===w;
const has=(t,w)=>t.some((_,i)=>at(t,i,w));
const ident=t=>['word','identifier'].includes(t?.kind);
const call=(t,i)=>t[i]?.kind==='word'&&t[i+1]?.text==='('&&t[i-1]?.text!=='.';
const s=t=>t.map(x=>x.text).join(' ');
const lit=v=>"'"+String(v).replaceAll("'","''")+"'";
const value=t=>t?.kind==='string'?t.text.slice(1,-1).replaceAll("''","'"):null;
const ends=t=>t.at(-1)?.text===';'?t.slice(0,-1):t;
const native=sql=>({kind:'native',sql,notes:[]});
const translated=(sql,notes)=>({kind:'translated',sql,notes:[...new Set(notes)],dialect:'postgresql'});
const noteTypes='Local SQLite affinity: PostgreSQL range, precision, fixed-width, boolean, type validation and identifier/collation rules are not fully enforced.';
function close(t,i){let d=0;for(let j=i;j<t.length;j++){if(t[j].text==='(')d++;if(t[j].text===')'&&!--d)return j}fail('Unbalanced parentheses.')}
function open(t,i){let d=0;for(let j=i;j>=0;j--){if(t[j].text===')')d++;if(t[j].text==='('&&!--d)return j}fail('Unbalanced parentheses.')}
function top(t){let d=0;const out=[];for(let i=0;i<t.length;i++){if(t[i].text===')')d--;if(d===0)out.push(i);if(t[i].text==='(')d++;if(d<0)fail('Unbalanced parentheses.')}if(d)fail('Unbalanced parentheses.');return out}
function split(t){let start=0;const out=[];for(const i of top(t))if(t[i].text===','){out.push(t.slice(start,i));start=i+1}out.push(t.slice(start));return out}
const replace=(t,i,j,text)=>t.splice(i,j-i,...tokenize(text));
const castMarker=(t,i)=>t[i]?.text===':'&&(t[i+1]?.text===':'||t[i+1]?.kind==='parameter'&&t[i+1].text.startsWith(':'))&&t[i].end===t[i+1].start;
const integerTypes=['SMALLINT','INT','INTEGER','BIGINT','INT2','INT4','INT8'];
const serialTypes=['SERIAL','SMALLSERIAL','BIGSERIAL','SERIAL2','SERIAL4','SERIAL8'];
export function postgresClues(t){
 const create=at(t,0,'CREATE')&&(at(t,1,'TABLE')||at(t,2,'TABLE'));
 return t.some((x,i)=>castMarker(t,i)||at(t,i,'ILIKE')&&i>0&&i<t.length-1&&!['SELECT','AS','FROM','WHERE','BY',','].includes(up(t[i-1]))&&!['FROM','AS','WHERE',',',';'].includes(up(t[i+1]))||call(t,i)&&['DATE_TRUNC','SPLIT_PART','MAKE_DATE','GENERATE_SERIES'].includes(up(x)))||
 create&&t.some((x,i)=>serialTypes.includes(up(x))&&ident(t[i-1])||at(t,i,'AS')&&at(t,i+1,'IDENTITY'));
}
// PG has several lexical forms which SQLite's statement boundaries cannot safely parse.
// Auto mode also guards these unmistakable unsupported forms before splitting scripts.
export function validatePostgresLexical(input,{auto=false}={}){
 for(let i=0;i<input.length;i++){
  const c=input[i],n=input[i+1],prev=input[i-1]||'';
  if(c==='-'&&n==='-'){while(i<input.length&&input[i]!=='\n')i++;continue}
  if(c==='/'&&n==='*'){const j=input.indexOf('*/',i+2),nested=input.indexOf('/*',i+2);if(j<0)fail('Unclosed comment.');if(nested>=0&&nested<j)fail('Nested block comments are not supported.');i=j+1;continue}
  if(c==='$'&&!/[\w$]/.test(prev)&&/^\$(?:[A-Za-z_][A-Za-z_0-9]*)?\$/.test(input.slice(i)))fail('Dollar-quoted strings and procedural bodies are unsupported; use standard single quotes.');
  if(!/[\w$]/.test(prev)&&((/[EeBb]/.test(c)&&n==="'")||/[Uu]/.test(c)&&n==='&'&&["'",'"'].includes(input[i+2])))fail('Escape, bit and Unicode-prefixed strings are not supported.');
  if(!auto&&(/[Xx]/.test(c)&&n==="'"&&!/[\w$]/.test(prev)||c.charCodeAt(0)===96||c==='['||c===']'))fail('Only standard PostgreSQL identifiers and string literals are supported; arrays and bit strings are not supported.');
  if(c==="'"||c==='"'||auto&&(c.charCodeAt(0)===96||c==='[')){const q=c==='['?']':c;let ok=false;while(++i<input.length){if(input[i]===q){if(c!=='['&&input[i+1]===q){i++;continue}ok=true;break}}if(!ok)fail('Unclosed SQL quote.')}
 }
}
function operandStart(t,end){
 if(end<0)fail('Missing expression.');
 if(t[end].text===')'){
  let i=open(t,end);
  // A call is considered an operand, but clause keywords before parentheses are not.
  if(i>0&&ident(t[i-1])&&!['SELECT','WHERE','ON','AND','OR','NOT','IN','WHEN','THEN','ELSE','HAVING','BY','VALUES','RETURNING','AS','BETWEEN','FROM','JOIN','FILTER','OVER','EXISTS'].includes(up(t[i-1]))){i--;while(i>=2&&t[i-1].text==='.'&&ident(t[i-2]))i-=2;}
  return i;
 }
 if(!['word','identifier','number','string'].includes(t[end].kind))fail('Use parentheses around this expression.');
 let i=end;while(i>=2&&t[i-1].text==='.'&&ident(t[i-2]))i-=2;return i;
}
function castType(t,i){
 let w=up(t[i]),end=i+1;
 if(!w)fail('Missing cast type.');
 if(w==='DOUBLE'&&at(t,end,'PRECISION')){w='DOUBLE PRECISION';end++}
 if(w==='CHARACTER'&&at(t,end,'VARYING')){w='VARCHAR';end++}
 if((w==='TIMESTAMP'||w==='TIME')&&at(t,end,'WITHOUT')&&at(t,end+1,'TIME')&&at(t,end+2,'ZONE'))end+=3;
 if(t[end]?.text==='('){let j=close(t,end);if(!/^\d+(?: , \d+)?$/.test(s(t.slice(end+1,j))))fail('Unsupported type modifier.');end=j+1;}
 if(integerTypes.includes(w))return {type:'INTEGER',w,end};
 if(['REAL','FLOAT','FLOAT4','FLOAT8','DOUBLE PRECISION'].includes(w))return {type:'REAL',w,end};
 if(['NUMERIC','DECIMAL'].includes(w))return {type:'NUMERIC',w,end};
 if(['TEXT','VARCHAR','CHAR','CHARACTER','BPCHAR','NAME','UUID'].includes(w))return {type:'TEXT',w,end};
 if(w==='DATE'||w==='TIME'||w==='TIMESTAMP')return {type:w,w,end};
 if(w==='BOOLEAN'||w==='BOOL')return {type:'BOOLEAN',w,end};
 fail('Unsupported cast type '+w+'.');
}
function castExpr(arg,c,notes){
 const text=s(arg);
 if(!arg.length)fail('Empty cast expression.');
 if(c.type==='BOOLEAN'){
  if(arg.length===1&&(value(arg[0])!==null||arg[0].kind==='number'||at(arg,0,'TRUE')||at(arg,0,'FALSE')||at(arg,0,'NULL'))){
   const v=(value(arg[0])??arg[0].text).toLowerCase();if(v==='null'&&arg[0].kind==='word')return 'NULL';
   if(['true','t','yes','y','on','1'].includes(v))return '1';
   if(['false','f','no','n','off','0'].includes(v))return '0';
  }
  fail('BOOLEAN casts support literal true/false, 1/0 or NULL only.');
 }
 if(c.type==='DATE'||c.type==='TIME'||c.type==='TIMESTAMP'){
  const fun=c.type==='TIMESTAMP'?'DATETIME':c.type;
  if(arg.length===1&&arg[0].kind==='string'){
   const v=value(arg[0]);
   if(c.type==='DATE'&&!/^\d{4}-\d{2}-\d{2}$/.test(v)||c.type==='TIMESTAMP'&&!/^\d{4}-\d{2}-\d{2}(?:[ T]\d{2}:\d{2}:\d{2})?$/.test(v)||c.type==='TIME'&&!/^\d{2}:\d{2}:\d{2}$/.test(v))fail('Use ISO date/time literals.');
   if(c.type!=='TIME'){const d=v.slice(0,10),js=new Date(d+'T00:00:00Z');if(!Number.isFinite(js.valueOf())||js.toISOString().slice(0,10)!==d)fail('Invalid calendar date.');}
   const hh=v.match(/(?:^|[ T])(\d{2}):(\d{2}):(\d{2})$/);if(hh&&(Number(hh[1])>23||Number(hh[2])>59||Number(hh[3])>59))fail('Invalid time.');
  }
  notes.push('Date/time casts use ISO SQLite text; timezone, fractional seconds and invalid dynamic input handling differ.');
  return fun+'('+text+')';
 }
 if(['INTEGER','REAL','NUMERIC'].includes(c.type)&&arg.length===1&&arg[0].kind==='string'){
  const v=value(arg[0]).trim();
  if(!/^[+-]?(?:\d+(?:\.\d*)?|\.\d+)(?:[eE][+-]?\d+)?$/.test(v)||!Number.isFinite(Number(v))||c.type==='INTEGER'&&!/^[+-]?\d+$/.test(v))fail('Invalid numeric literal for cast.');
 }
 if(c.type==='INTEGER'&&arg.length===1&&arg[0].kind==='number'&&/[.e]/i.test(arg[0].text))fail('Decimal-to-integer casts have different rounding rules; use an explicit ROUND first.');
 notes.push(noteTypes);return 'CAST('+text+' AS '+c.type+')';
}
function casts(t,notes){
 // Resolve postfix casts before standard CAST, including nested combinations.
 for(let i=0;i<t.length;i++)if(castMarker(t,i)){
  let j=i+1;
  if(t[j].kind==='parameter'){const x=t[j];t[j]={...x,text:x.text.slice(1),kind:'word'};}
  else j++;
  const c=castType(t,j),start=operandStart(t,i-1),arg=t.slice(start,i);
  const out=castExpr(arg,c,notes);replace(t,start,c.end,out);i=start-1;
 }
 for(let i=t.length-1;i>=0;i--)if(call(t,i)&&at(t,i,'CAST')){
  const j=close(t,i+1),inner=t.slice(i+2,j),a=top(inner).find(n=>at(inner,n,'AS'));
  if(a===undefined)fail('CAST requires AS type.');const c=castType(inner,a+1);if(c.end!==inner.length)fail('Unsupported cast type syntax.');
  const arg=inner.slice(0,a);if(arg.some((x,k)=>castMarker(arg,k)))continue;
  const out=castExpr(arg,c,notes);replace(t,i,j+1,out);
 }
}
function ddlColumn(p,notes){
 if(!ident(p[0])||p.length<2)fail('Invalid column definition.');
 if(['CONSTRAINT','PRIMARY','UNIQUE','FOREIGN','CHECK','EXCLUDE'].includes(up(p[0])))return p;
 let w=up(p[1]),end=2,type;
 if(w==='DOUBLE'&&at(p,end,'PRECISION')){w='DOUBLE PRECISION';end++}
 if(w==='CHARACTER'&&at(p,end,'VARYING')){w='VARCHAR';end++}
 if(['TIMESTAMP','TIME'].includes(w)&&at(p,end,'WITHOUT')&&at(p,end+1,'TIME')&&at(p,end+2,'ZONE'))end+=3;
 if(p[end]?.text==='('){const j=close(p,end);if(!/^\d+(?: , \d+)?$/.test(s(p.slice(end+1,j))))fail('Unsupported type modifiers.');end=j+1;}
 if(integerTypes.includes(w))type=w==='INTEGER'?'INT':w==='INT2'?'SMALLINT':w==='INT4'?'INT':w==='INT8'?'BIGINT':w;
 else if(['NUMERIC','DECIMAL','REAL','FLOAT','FLOAT4','FLOAT8','DOUBLE PRECISION'].includes(w))type=['FLOAT4','FLOAT8','DOUBLE PRECISION'].includes(w)?'REAL':w;
 else if(['TEXT','VARCHAR','CHAR','CHARACTER','BPCHAR','NAME','UUID','DATE','TIME','TIMESTAMP'].includes(w))type='TEXT';
 else if(['BOOL','BOOLEAN'].includes(w))type='INTEGER';
 else if(w==='BYTEA')type='BLOB';
 else fail('Unsupported PostgreSQL column type '+w+'.');
 const tail=p.slice(end);
 if(tail.some((x,i)=>['GENERATED','IDENTITY','AUTOINCREMENT','COLLATE','DEFERRABLE','INITIALLY','INHERITS','EXCLUDE','CONCURRENTLY'].includes(up(x))||call(tail,i)&&['NEXTVAL','CURRVAL','NOW'].includes(up(x))))fail('Unsupported column attributes or sequence defaults.');
 notes.push(noteTypes);
 // INT rather than INTEGER avoids SQLite's accidental implicit rowid allocation on non-serial PG keys.
 if(tail.some((_,i)=>at(tail,i,'PRIMARY')&&at(tail,i+1,'KEY'))&&!tail.some((_,i)=>at(tail,i,'NOT')&&at(tail,i+1,'NULL')))tail.push(...tokenize('NOT NULL'));
 return [p[0],...tokenize(type),...tail];
}
function tableDDL(t,notes){
 const i=top(t).find(i=>t[i].text==='(');if(i===undefined)fail('Only explicit-column CREATE TABLE is supported.');
 const j=close(t,i);if(j!==t.length-1)fail('Table options, inheritance and partitioning are not supported.');
 const parts=split(t.slice(i+1,j));let serial=null,pk=null;
 const pkParts=parts.filter(p=>at(p,0,'PRIMARY')&&at(p,1,'KEY')||at(p,0,'CONSTRAINT')&&at(p,2,'PRIMARY')&&at(p,3,'KEY'));
 if(pkParts.length>1)fail('Multiple primary keys are not supported.');
 pk=pkParts[0];
 for(const p of parts){
  let pos=2,w=up(p[1]);const isSerial=serialTypes.includes(w);
  const idx=p.findIndex((_,n)=>at(p,n,'GENERATED')&&at(p,n+1,'BY')&&at(p,n+2,'DEFAULT')&&at(p,n+3,'AS')&&at(p,n+4,'IDENTITY'));
  if(!isSerial&&idx<0){if(has(p,'IDENTITY'))fail('Only GENERATED BY DEFAULT AS IDENTITY is supported.');continue}
  if(serial||!ident(p[0])||!isSerial&&!integerTypes.includes(w))fail('Only one integer SERIAL/identity column is supported.');
  const name=p[0].text,inline=p.some((_,n)=>at(p,n,'PRIMARY')&&at(p,n+1,'KEY'));
  const primary=pk?.length===5&&pk[3]?.text.toLowerCase()===name.toLowerCase();
  if(!inline&&!primary||inline&&pk)fail('SERIAL/identity must be a single-column primary key for local emulation.');
  const rest=p.slice(pos).filter((x,n,a)=>!(at(a,n,'PRIMARY')&&at(a,n+1,'KEY'))&&!(at(a,n,'KEY')&&at(a,n-1,'PRIMARY'))&&!(at(a,n,'NOT')&&at(a,n+1,'NULL'))&&!(at(a,n,'NULL')&&at(a,n-1,'NOT')));
  if(isSerial&&rest.length||!isSerial&&s(rest).toUpperCase()!=='GENERATED BY DEFAULT AS IDENTITY')fail('Identity options or SERIAL constraints beyond PRIMARY KEY/NOT NULL are not supported.');
  serial=p;notes.push('SERIAL/identity approximated with SQLite INTEGER PRIMARY KEY AUTOINCREMENT. Separate sequences, gaps, explicit key insertion and reset semantics differ.');
 }
 const mapped=parts.filter(p=>!(serial&&p===pk)).map(p=>p===serial?tokenize(p[0].text+' INTEGER PRIMARY KEY AUTOINCREMENT'):ddlColumn(p,notes));
 // SQLite non-rowid table-level primary keys otherwise permit NULL; apply NOT NULL to simple key columns.
 if(pk&&!serial&&at(pk,0,'PRIMARY')&&pk[2]?.text==='('&&pk.at(-1)?.text===')'){
  for(const col of split(pk.slice(3,-1))){if(col.length!==1||!ident(col[0]))fail('Unsupported table-level primary key.');const p=mapped.find(x=>ident(x[0])&&x[0].text.toLowerCase()===col[0].text.toLowerCase());if(!p)fail('Unknown primary key column.');if(!p.some((_,i)=>at(p,i,'NOT')&&at(p,i+1,'NULL')))p.push(...tokenize('NOT NULL'));}
 }else if(pk&&!serial)fail('Use an unnamed table-level PRIMARY KEY or inline primary key.');
 return s(t.slice(0,i+1))+' '+mapped.map(s).join(', ')+' )';
}
function glob(pattern,escape,fold){
 let out='';const escChar=c=>c==='*'?'[*]':c==='?'?'[?]':c==='['?'[[]':c;
 for(let i=0;i<pattern.length;i++){let c=pattern[i];if(escape&&c===escape){if(++i===pattern.length)fail('LIKE pattern ends with an escape.');out+=escChar(pattern[i]);}else if(c==='%')out+='*';else if(c==='_')out+='?';else out+=escChar(c);}
 // Match SQLite LOWER's ASCII-only case folding exactly, not JS Unicode folding.
 return fold?out.replace(/[A-Z]/g,x=>x.toLowerCase()):out;
}
function patterns(t,notes){
 for(let i=0;i<t.length;i++)if(at(t,i,'LIKE')||at(t,i,'ILIKE')){
  const fold=at(t,i,'ILIKE'),neg=at(t,i-1,'NOT'),end=i-(neg?2:1),start=operandStart(t,end);
  if(start>0&&['+','-','*','/','%','||'].includes(t[start-1].text))fail('Parenthesize compound LIKE operands.');
  const raw=value(t[i+1]);if(raw===null)fail('LIKE/ILIKE currently require a literal pattern.');
  let j=i+2,escape='\\';if(at(t,j,'ESCAPE')){escape=value(t[j+1]);if(escape===null||Array.from(escape).length>1)fail('ESCAPE requires a literal zero/one-character value.');j+=2;}
  if(['||','+','-','*','/','%','.'].includes(t[j]?.text))fail('Compound LIKE patterns require manual conversion to a literal.');
  const lhs=s(t.slice(start,end+1)),rhs=lit(glob(raw,escape,fold));
  const out='('+(fold?'LOWER('+lhs+')':lhs)+(neg?' NOT':'')+' GLOB '+rhs+')';
  notes.push(fold?'ILIKE uses local ASCII case folding; PostgreSQL locale/Unicode case rules may differ.':'LIKE translated to case-sensitive SQLite GLOB with SQL wildcard/escape handling.');
  replace(t,start,j,out);i=start;
 }
}
function functions(t,notes){
 for(let i=t.length-1;i>=0;i--){
  if(!call(t,i))continue;
  const name=up(t[i]);
  if(!['NOW','TRANSACTION_TIMESTAMP','STATEMENT_TIMESTAMP','CLOCK_TIMESTAMP','CHAR_LENGTH','CHARACTER_LENGTH','BTRIM','POSITION','EXTRACT','DATE_TRUNC','TO_CHAR','SPLIT_PART','MAKE_DATE','GENERATE_SERIES'].includes(name))continue;
  const j=close(t,i+1),raw=t.slice(i+2,j),args=raw.length?split(raw):[],a=args.map(s);let out;
  const n=k=>{if(a.length!==k||a.some(x=>!x.trim()))fail(name+' requires '+k+' argument(s).')};
  if(['NOW','TRANSACTION_TIMESTAMP','STATEMENT_TIMESTAMP','CLOCK_TIMESTAMP'].includes(name)){n(0);out='CURRENT_TIMESTAMP';notes.push('Local UTC clock per SQLite statement; PostgreSQL transaction/statement clock semantics differ.');}
  else if(name==='CHAR_LENGTH'||name==='CHARACTER_LENGTH'){n(1);out='LENGTH('+a[0]+')';}
  else if(name==='BTRIM'){if(a.length<1||a.length>2)fail('BTRIM requires one or two arguments.');out='TRIM('+a.join(', ')+')';}
  else if(name==='POSITION'||name==='EXTRACT'){
   const sep=top(raw).find(k=>at(raw,k,name==='POSITION'?'IN':'FROM'));
   if(sep===undefined||!sep||sep===raw.length-1)fail('Invalid '+name+' syntax.');
   const lhs=raw.slice(0,sep),rhs=s(raw.slice(sep+1));
   if(name==='POSITION')out='INSTR('+rhs+', '+s(lhs)+')';
   else{const map={YEAR:'%Y',MONTH:'%m',DAY:'%d',HOUR:'%H',MINUTE:'%M',SECOND:'%S',DOW:'%w',DOY:'%j',EPOCH:'%s'};const field=up(lhs[0]);if(lhs.length!==1||!Object.hasOwn(map,field))fail('Unsupported EXTRACT field.');out='CAST(STRFTIME('+lit(map[field])+', '+rhs+') AS INTEGER)';notes.push('EXTRACT uses local ISO dates and whole seconds.');}
  }
  else if(name==='DATE_TRUNC'){
   n(2);const field=value(args[0][0])?.toLowerCase(),map={year:'%Y-01-01 00:00:00',month:'%Y-%m-01 00:00:00',day:'%Y-%m-%d 00:00:00',hour:'%Y-%m-%d %H:00:00',minute:'%Y-%m-%d %H:%M:00',second:'%Y-%m-%d %H:%M:%S'};
   if(args[0].length!==1||!Object.hasOwn(map,field))fail('DATE_TRUNC supports literal year, month, day, hour, minute and second.');
   out='STRFTIME('+lit(map[field])+', '+a[1]+')';notes.push('DATE_TRUNC returns local ISO datetime text; session time zones are not simulated.');
  }
  else if(name==='TO_CHAR'){
   n(2);const fmt=value(args[1][0]);if(args[1].length!==1||fmt===null)fail('TO_CHAR supports literal ISO date formats only.');
   const map={'YYYY-MM-DD':'%Y-%m-%d','YYYY-MM-DD HH24:MI:SS':'%Y-%m-%d %H:%M:%S','YYYY':'%Y','MM':'%m','DD':'%d','HH24:MI:SS':'%H:%M:%S','DD/MM/YYYY':'%d/%m/%Y'};
   if(!Object.hasOwn(map,fmt.toUpperCase()))fail('Unsupported TO_CHAR date format.');out='STRFTIME('+lit(map[fmt.toUpperCase()])+', '+a[0]+')';notes.push('TO_CHAR supports ISO date/time text only, not numeric or locale format models.');
  }
  else if(name==='MAKE_DATE'){
   n(3);if(!a.every(x=>/^\d+$/.test(x)))fail('MAKE_DATE supports literal positive integer components.');const v=a[0].padStart(4,'0')+'-'+a[1].padStart(2,'0')+'-'+a[2].padStart(2,'0');out=castExpr(tokenize(lit(v)),{type:'DATE'},notes);
  }
  else fail(name+' is not yet supported.');
  notes.push(name+' translated to local SQLite.');replace(t,i,j+1,out);
 }
}
function ordering(t,notes){
 const indices=top(t),o=indices.find(i=>at(t,i,'ORDER')&&at(t,i+1,'BY'));
 if(o!==undefined){
  const end=indices.find(i=>i>o+1&&['LIMIT','OFFSET','FETCH','FOR','UNION','INTERSECT','EXCEPT'].includes(up(t[i])))??t.length;
  const terms=split(t.slice(o+2,end));let changed=false;
  for(const term of terms){if(!term.length)fail('Empty ORDER BY term.');if(!term.some((_,i)=>at(term,i,'NULLS'))){term.push(...tokenize(at(term,term.length-1,'DESC')?'NULLS FIRST':'NULLS LAST'));changed=true}}
  if(changed){replace(t,o+2,end,terms.map(s).join(', '));notes.push('Explicit NULLS FIRST/LAST preserves PostgreSQL default null ordering for the outer ORDER BY.');}
 }
 const ix=top(t),l=ix.find(i=>at(t,i,'LIMIT')),off=ix.find(i=>at(t,i,'OFFSET')),f=ix.find(i=>at(t,i,'FETCH'));
 if(f!==undefined){
  if(l!==undefined)fail('Use either LIMIT or FETCH, not both.');
  const a=t.slice(f+1);let k=0;if(at(a,k,'FIRST')||at(a,k,'NEXT'))k++;let count='1';if(a[k]?.kind==='number'&&/^\d+$/.test(a[k].text))count=a[k++].text;
  if(!at(a,k,'ROW')&&!at(a,k,'ROWS')||!at(a,k+1,'ONLY')||a.length!==k+2)fail('FETCH supports FIRST/NEXT integer ROWS ONLY.');
  let offset='';if(off!==undefined){const v=t.slice(off+1,f);if(v[0]?.kind!=='number'||!/^\d+$/.test(v[0].text)||v.length>2||v.length===2&&!['ROW','ROWS'].includes(up(v[1])))fail('OFFSET requires a nonnegative literal integer.');offset=' OFFSET '+v[0].text;}
  replace(t,off??f,t.length,'LIMIT '+count+offset);notes.push('FETCH FIRST/NEXT mapped to LIMIT/OFFSET.');
 }else{
  if(l!==undefined&&at(t,l+1,'ALL')){replace(t,l+1,l+2,'-1');notes.push('LIMIT ALL mapped to unlimited SQLite LIMIT.');}
  const idx=top(t),oi=idx.find(i=>at(t,i,'OFFSET')),li=idx.find(i=>at(t,i,'LIMIT'));
  if(oi!==undefined){const v=t.slice(oi+1);if(v[0]?.kind!=='number'||!/^\d+$/.test(v[0].text)||v.length>2||v.length===2&&!['ROW','ROWS'].includes(up(v[1])))fail('OFFSET requires a nonnegative literal integer.');if(li===undefined||v.length===2){replace(t,oi,t.length,(li===undefined?'LIMIT -1 ':'')+'OFFSET '+v[0].text);notes.push('OFFSET mapped to native LIMIT/OFFSET.');}}
 }
}
export function postgresToSQLite(original){
 validatePostgresLexical(original);
 let all=tokenize(original),t=ends(all),head=up(t[0]),notes=[];
 if(!t.length)return native(original);
 if(t.some(x=>x.text===';'))fail('Plan one statement at a time.');
 if(!['SELECT','WITH','VALUES','INSERT','UPDATE','DELETE','CREATE','ALTER','DROP','TRUNCATE','BEGIN','START','COMMIT','ROLLBACK','SAVEPOINT','RELEASE','END'].includes(head))fail('This statement is not in the local PostgreSQL compatibility subset.');
 if(['INSERT','UPDATE'].includes(head)&&at(t,1,'OR')||t.some((x,i)=>x.text==='=='||at(t,i,'GLOB')&&i>0&&!['SELECT','AS','FROM',','].includes(up(t[i-1]))||call(t,i)&&['SQLITE_VERSION','LAST_INSERT_ROWID','STRFTIME','JULIANDAY','PRINTF','IIF','GROUP_CONCAT','CHANGES','TOTAL_CHANGES'].includes(up(x))))fail('SQLite-specific expressions and conflict syntax are not valid in PostgreSQL mode.');
 if(['UPDATE','DELETE'].includes(head)&&top(t).some(i=>at(t,i,'LIMIT')||at(t,i,'ORDER')))fail('Ordered or limited writes are not supported in PostgreSQL mode.');
 if(head==='CREATE'&&at(t,1,'UNIQUE')&&!at(t,2,'INDEX')||head==='CREATE'&&['TEMP','TEMPORARY'].includes(up(t[1]))&&!['TABLE','VIEW'].includes(up(t[2])))fail('Unsupported CREATE object.');
 if(['SET','RESET','SHOW','COPY','DO','CALL','LISTEN','NOTIFY','UNLISTEN','GRANT','REVOKE','PREPARE','EXECUTE','DEALLOCATE','DISCARD','VACUUM','ANALYZE','LOCK','CLUSTER','REINDEX','ATTACH','DETACH','PRAGMA','EXPLAIN'].includes(head))fail('Server/session administration, routines, and server diagnostics are not supported.');
 if(['CREATE','ALTER','DROP'].includes(head)&&!['TABLE','VIEW','INDEX','UNIQUE','TEMP','TEMPORARY'].includes(up(t[1])))fail('Only local table, view and index DDL is supported.');
 if(head==='TRUNCATE'){const id=at(t,1,'TABLE')?t[2]:t[1];if(!ident(id)||t.length!==(at(t,1,'TABLE')?3:2))fail('TRUNCATE supports one table without RESTART IDENTITY or CASCADE.');const p=oraclePlan('TRUNCATE TABLE '+id.text+';',{dialect:'oracle'});return {...p,dialect:'postgresql',notes:['Local guarded truncate; PostgreSQL table locks and identity semantics are not simulated.',...p.notes]}}
 if(head==='START'&&at(t,1,'TRANSACTION')&&t.length===2)return translated('BEGIN TRANSACTION;',['Starts a local SQLite transaction.']);
 if(t.some((x,i)=>x.kind==='parameter'&&!(x.text.startsWith(':')&&castMarker(t,i-1))||['~','!~','#>','#>>','@>','<@','??','=>'].includes(x.text)||x.kind==='word'&&['JSONB','ARRAY','LATERAL','MATERIALIZED','CONCURRENTLY','TABLESAMPLE','SIMILAR','ILIKE','INHERITS','PARTITION','UNLOGGED','TABLESPACE','DISTINCT'].includes(up(x))&&(!['DISTINCT','ILIKE'].includes(up(x))||up(x)==='DISTINCT'&&at(t,i+1,'ON'))))fail('Unsupported PostgreSQL-specific operator or construct.');
 if(t.some((x,i)=>at(t,i,'ON')&&at(t,i+1,'CONFLICT')&&at(t,i+2,'ON'))||has(t,'EXCLUDE')||has(t,'DEFERRABLE')||has(t,'INITIALLY'))fail('Advanced conflict targets or deferred/exclusion constraints are not supported.');
 if(t.some((x,i)=>at(t,i,'FOR')&&['UPDATE','SHARE','NO','KEY'].includes(up(t[i+1]))))fail('Server row locks are not supported.');
 if(head==='DELETE'&&has(t,'USING'))fail('DELETE USING is not supported.');
 if(['CREATE','ALTER','DROP'].includes(head)&&t.some((x,i)=>['CASCADE','RESTRICT'].includes(up(x))&&!(at(t,i-1,'DELETE')||at(t,i-1,'UPDATE'))))fail('Cascading schema changes are not supported.');
 if(t.some((x,i)=>call(t,i)&&['NEXTVAL','CURRVAL','SETVAL','PG_SLEEP','CURRENT_SETTING','SET_CONFIG','PG_READ_FILE','PG_WRITE_FILE','LO_IMPORT','LO_EXPORT'].includes(up(x))))fail('Server functions, sequences and filesystem access are unsupported.');
 if(head==='CREATE'&&(at(t,1,'TABLE')||at(t,2,'TABLE'))){const q=tableDDL(t,notes);return translated(q+';',notes)}
 if(head==='ALTER'&&at(t,1,'TABLE')){
  if(at(t,3,'ADD')){const k=at(t,4,'COLUMN')?5:4;const p=ddlColumn(t.slice(k),notes);if(['CONSTRAINT','PRIMARY','FOREIGN','UNIQUE','CHECK'].includes(up(p[0])))fail('ADD CONSTRAINT requires a verified table rebuild.');return translated(s(t.slice(0,k))+' '+s(p)+';',notes);}
  if(!at(t,3,'DROP')&&!at(t,3,'RENAME'))fail('Only ADD/DROP COLUMN and RENAME are supported for ALTER TABLE.');
  if(at(t,3,'DROP')&&!at(t,4,'COLUMN'))fail('Only DROP COLUMN is supported.');
 }
 // ISO typed literals must not be confused with identifiers or function calls.
 for(let i=0;i<t.length-1;i++)if(['DATE','TIME','TIMESTAMP'].includes(up(t[i]))&&t[i+1]?.kind==='string'){
  const c={type:up(t[i])};const q=castExpr([t[i+1]],c,notes);replace(t,i,i+2,q);
 }
 casts(t,notes);
 functions(t,notes);
 patterns(t,notes);
 if(['SELECT','WITH'].includes(head))ordering(t,notes);
 // Reject residual casts/unsupported tokens (e.g. nested CAST with postfix type).
 if(t.some((x,i)=>castMarker(t,i)||x.kind==='parameter'||['~','@','!','#','[',']'].includes(x.text)))fail('Unsupported expression; use explicit parenthesized casts and standard operators.');
 if(head==='INSERT'&&has(t,'CONFLICT'))notes.push('ON CONFLICT uses SQLite unique constraints; PostgreSQL exclusion constraints and concurrency are not simulated.');
 if(has(t,'RETURNING'))notes.push('RETURNING uses native SQLite DML result rows; server-specific OLD/NEW and trigger semantics differ.');
 return notes.length?translated(s(t)+(all.at(-1)?.text===';'?';':''),notes):native(original);
}
export function sqliteToPostgres(original){
 const all=tokenize(original),t=ends(all),head=up(t[0]),notes=[];
 if(!t.length)return native(original);
 if(['PRAGMA','ATTACH','DETACH','VACUUM','EXPLAIN','REINDEX'].includes(head)||has(t,'GLOB')||has(t,'STRICT')||has(t,'ROWID')||has(t,'WITHOUT')||has(t,'REPLACE')&&head==='REPLACE')fail('SQLite-specific construct has no verified PostgreSQL conversion.');
 if(t.some((x,i)=>call(t,i)&&['SQLITE_VERSION','LAST_INSERT_ROWID','STRFTIME','JULIANDAY','PRINTF','IIF','DATETIME','DATE','TIME','GROUP_CONCAT','CHANGES','TOTAL_CHANGES'].includes(up(x))))fail('SQLite-specific function has no verified PostgreSQL conversion.');
 if(head==='INSERT'&&at(t,1,'OR')&&at(t,2,'IGNORE')){
  if(has(t,'CONFLICT'))fail('Multiple conflict clauses are unsupported.');
  t.splice(1,2);const returning=top(t).find(i=>at(t,i,'RETURNING'));t.splice(returning??t.length,0,...tokenize('ON CONFLICT DO NOTHING'));notes.push('INSERT OR IGNORE becomes ON CONFLICT DO NOTHING; PostgreSQL still rejects CHECK and NOT NULL violations.');
 }else if(head==='INSERT'&&at(t,1,'OR'))fail('Unsupported SQLite conflict resolution; use PostgreSQL ON CONFLICT explicitly.');
 for(let i=0;i<t.length;i++){
  if(at(t,i,'AUTOINCREMENT')){
   if(!at(t,i-3,'INTEGER')||!at(t,i-2,'PRIMARY')||!at(t,i-1,'KEY'))fail('Only INTEGER PRIMARY KEY AUTOINCREMENT can be converted.');
   replace(t,i-3,i+1,'BIGINT GENERATED BY DEFAULT AS IDENTITY PRIMARY KEY');notes.push('Local rowid allocation becomes a PostgreSQL identity column; existing values and sequence state are not migrated.');i+=3;
  }else if(call(t,i)&&at(t,i,'IFNULL')){t[i]={...t[i],text:'COALESCE'};notes.push('IFNULL mapped to COALESCE.');}
  else if(t[i].kind==='identifier'&&(t[i].text[0]==='['||t[i].text.charCodeAt(0)===96)){const q=t[i].text[0],v=t[i].text.slice(1,-1).replaceAll(q+q,q);t[i]={...t[i],text:'"'+v.replaceAll('"','""')+'"'};notes.push('Converted quoted identifiers.');}
  else if(t[i].kind==='blob')fail('SQLite blob literals require explicit BYTEA conversion.');
 }
 const l=top(t).find(i=>at(t,i,'LIMIT'));
 if(l!==undefined&&t[l+2]?.text===','&&t[l+1]?.kind==='number'&&t[l+3]?.kind==='number'){const offset=t[l+1].text,count=t[l+3].text;replace(t,l,l+4,'LIMIT '+count+' OFFSET '+offset);notes.push('Converted SQLite comma LIMIT to PostgreSQL LIMIT/OFFSET.');}
 return notes.length?translated(s(t)+(all.at(-1)?.text===';'?';':''),notes):native(original);
}
