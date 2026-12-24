// Bounded T-SQL compatibility adapter, backed by local SQLite WASM.
import {tokenize,planSql as oraclePlan} from './oracle-compat.mjs';
const fail=m=>{throw Error('SQL Server compatibility: '+m)};
const up=t=>t?.kind==='word'?t.text.toUpperCase():t?.text;
const at=(t,i,w)=>t[i]?.kind==='word'&&up(t[i])===w;
const has=(t,w)=>t.some((_,i)=>at(t,i,w));
const call=(t,i)=>t[i]?.kind==='word'&&t[i+1]?.text==='('&&t[i-1]?.text!=='.';
const ident=t=>['word','identifier'].includes(t?.kind);
const unquote=t=>t?.kind==='identifier'?t.text.slice(1,-1).replaceAll('""','"'):t?.text;
const s=t=>t.map(x=>x.text).join(' ');
const lit=v=>"'"+String(v).replaceAll("'","''")+"'";
const qid=v=>'"'+v.replaceAll('"','""')+'"';
const value=t=>t?.kind==='string'?t.text.slice(1,-1).replaceAll("''","'"):null;
const ends=t=>t.at(-1)?.text===';'?t.slice(0,-1):t;
const native=sql=>({kind:'native',sql,notes:[]});
const translated=(sql,notes)=>({kind:'translated',sql,notes:[...new Set(notes)],dialect:'sqlserver'});
const typesNote='Local SQLite affinity: SQL Server precision, length, collation, data type rules and numeric range are not fully enforced.';
function close(t,i){let d=0;for(let j=i;j<t.length;j++){if(t[j].text==='(')d++;if(t[j].text===')'&&!--d)return j}fail('Unbalanced parentheses.')}
function top(t){let d=0;const a=[];for(let i=0;i<t.length;i++){if(t[i].text===')')d--;if(d===0)a.push(i);if(t[i].text==='(')d++;if(d<0)fail('Unbalanced parentheses.')}if(d)fail('Unbalanced parentheses.');return a}
function split(t){let start=0;const a=[];for(const i of top(t))if(t[i].text===','){a.push(t.slice(start,i));start=i+1}a.push(t.slice(start));return a}
const replace=(t,i,j,text)=>t.splice(i,j-i,...tokenize(text));
const integer=['INT','INTEGER','SMALLINT','BIGINT','TINYINT'];
const specificTypes=['NVARCHAR','NCHAR','NTEXT','DATETIME2','DATETIMEOFFSET','SMALLDATETIME','UNIQUEIDENTIFIER','MONEY','SMALLMONEY'];
const dateParts=Object.freeze({YEAR:'year',YY:'year',YYYY:'year',QUARTER:'quarter',QQ:'quarter',Q:'quarter',MONTH:'month',MM:'month',M:'month',DAY:'day',DD:'day',D:'day',DAYOFYEAR:'dayofyear',DY:'dayofyear',Y:'dayofyear',WEEK:'week',WK:'week',WW:'week',HOUR:'hour',HH:'hour',MINUTE:'minute',MI:'minute',N:'minute',SECOND:'second',SS:'second',S:'second'});
const signedInt=t=>{if(!t.length||t.some(x=>!x))return NaN;const v=s(t);return /^[+-]?\s*\d+$/.test(v)?Number(v.replace(/\s/g,'')):NaN};
function functionArity(t,i){try{const a=t.slice(i+2,close(t,i+1));return a.length?split(a).length:0}catch{return -1}}
export function sqlserverClues(t){
 const create=at(t,0,'CREATE')&&at(t,1,'TABLE');
 return t.some((x,i)=>at(t,i,'SELECT')&&(at(t,i+1,'TOP')||at(t,i+1,'DISTINCT')&&at(t,i+2,'TOP')||at(t,i+1,'ALL')&&at(t,i+2,'TOP'))||
  create&&(at(t,i,'IDENTITY')&&i>1&&!at(t,i-1,'AS')||specificTypes.includes(up(x))&&ident(t[i-1]))||
  call(t,i)&&(['GETDATE','GETUTCDATE','SYSDATETIME','SYSUTCDATETIME','DATEADD','DATEPART','EOMONTH','LEN','CHARINDEX','TRY_CONVERT','TRY_CAST'].includes(up(x))||at(t,i,'ISNULL')&&functionArity(t,i)===2||['DATEDIFF','DATEDIFF_BIG'].includes(up(x))&&functionArity(t,i)===3||at(t,i,'CONVERT')&&['VARCHAR','NVARCHAR','CHAR','NCHAR','INT','INTEGER','BIGINT','DECIMAL','NUMERIC','DATE','DATETIME','DATETIME2','BIT'].includes(up(t[i+2])))||
  at(t,i,'OUTPUT')&&['INSERT','UPDATE','DELETE'].includes(up(t[0]))&&['INSERTED','DELETED'].includes(up(t[i+1]))||
  at(t,i,'SAVE')&&at(t,i+1,'TRANSACTION'));
}
// Fail before script splitting where a client batch or nested comment can alter boundaries.
export function validateSqlServerLexical(input){
 for(let i=0;i<input.length;i++){
  const c=input[i],n=input[i+1];
  if(c==='-'&&n==='-'){while(i<input.length&&input[i]!=='\n')i++;continue}
  if(c==='/'&&n==='*'){const j=input.indexOf('*/',i+2),k=input.indexOf('/*',i+2);if(j<0)fail('Unclosed comment.');if(k>=0&&k<j)fail('Nested block comments are unsupported.');i=j+1;continue}
  if(c.charCodeAt(0)===96)fail('Backtick identifiers are not T-SQL; use brackets or double quotes.');
  if(c==="'"||c==='"'||c==='['){const end=c==='['?']':c;let ok=false;while(++i<input.length){if(input[i]===end){if(input[i+1]===end){if(c==='[')fail('Escaped closing brackets in identifiers are unsupported; use double quotes.');i++;continue}ok=true;break}}if(!ok)fail('Unclosed SQL quote.');continue}
  if((c==='G'||c==='g')&&(n==='O'||n==='o')){
   const before=input.slice(input.lastIndexOf('\n',i-1)+1,i),after=input.slice(i+2,input.indexOf('\n',i+2)<0?input.length:input.indexOf('\n',i+2));
   if(/^\s*$/.test(before)&&/^\s*(?:\d+\s*)?(?:--.*)?$/.test(after))fail('GO is a client batch separator. Run semicolon-separated statements without GO.');
  }
 }
}
function typeSpec(t,i){
 let w=up(t[i]),end=i+1,mod='';
 if(t[end]?.text==='('){const j=close(t,end);mod=s(t.slice(end+1,j));if(!/^(?:MAX|\d+(?: , \d+)?)$/i.test(mod))fail('Unsupported type modifier.');end=j+1}
 let type;
 if(integer.includes(w))type='INT';
 else if(['BIT'].includes(w))type='BIT';
 else if(['NUMERIC','DECIMAL','MONEY','SMALLMONEY'].includes(w))type='NUMERIC';
 else if(['FLOAT','REAL'].includes(w))type='REAL';
 else if(['CHAR','VARCHAR','NCHAR','NVARCHAR','TEXT','NTEXT','UNIQUEIDENTIFIER'].includes(w))type='TEXT';
 else if(['BINARY','VARBINARY','IMAGE'].includes(w))type='BLOB';
 else if(['DATE','TIME','DATETIME','DATETIME2','SMALLDATETIME'].includes(w))type=w==='DATE'?'DATE':w==='TIME'?'TIME':'DATETIME';
 else fail('Unsupported SQL Server type '+w+'.');
 return {type,w,end,mod};
}
function isoCheck(v,type){
 if(type==='TIME'){if(!/^\d{2}:\d{2}:\d{2}(?:\.\d{1,3})?$/.test(v))fail('Use ISO time literals with at most millisecond precision.');}
 else {
  if(!/^\d{4}-\d{2}-\d{2}(?:[ T]\d{2}:\d{2}:\d{2}(?:\.\d{1,3})?)?$/.test(v))fail('Use ISO date/time literals.');
  const d=v.slice(0,10),x=new Date(d+'T00:00:00Z');if(!Number.isFinite(x.valueOf())||x.toISOString().slice(0,10)!==d)fail('Invalid calendar date.');
 }
 const m=v.match(/(?:^|[ T])(\d\d):(\d\d):(\d\d)/);if(m&&(Number(m[1])>23||Number(m[2])>59||Number(m[3])>59))fail('Invalid clock time.');
}
function castExpr(arg,c,notes,style=null){
 if(!arg.length)fail('Missing conversion expression.');
 const v=arg.length===1?value(arg[0]):null,x=s(arg);
 if(style!==null){
  const formats={23:'%Y-%m-%d',101:'%m/%d/%Y',103:'%d/%m/%Y',112:'%Y%m%d',120:'%Y-%m-%d %H:%M:%S',121:'%Y-%m-%d %H:%M:%f',108:'%H:%M:%S',126:'%Y-%m-%dT%H:%M:%S'};
  if(c.type==='TEXT'&&Object.hasOwn(formats,style)){
   if(v!==null)isoCheck(v,style===108?'TIME':'DATETIME');
   notes.push('CONVERT style formats local ISO date/time text; language, timezone and SQL Server output length rules differ.');
   return 'STRFTIME('+lit(formats[style])+', '+x+')';
  }
  if(!(c.type==='DATE'&&style===23||c.type==='DATETIME'&&[120,121,126].includes(style)))fail('Unsupported CONVERT style/type combination.');
 }
 if(['DATE','TIME','DATETIME'].includes(c.type)){
  if(v!==null)isoCheck(v,c.type);
  notes.push('Local ISO date/time output; fractional precision, SQL Server datetime rounding and invalid dynamic input differ.');
  return c.type+'('+x+')';
 }
 if(c.type==='BIT'){
  if(arg.length===1&&at(arg,0,'NULL'))return 'NULL';
  if(v!==null&&['true','false'].includes(v.toLowerCase()))return v.toLowerCase()==='true'?'1':'0';
  const num=v!==null?Number(v):signedInt(arg);if(!Number.isFinite(num)||v!==null&&!/^[+-]?\d+(?:\.\d+)?$/.test(v.trim()))fail('BIT conversion supports numeric or true/false literals only.');
  return num===0?'0':'1';
 }
 if(['INT','NUMERIC','REAL'].includes(c.type)&&v!==null&&(!/^[+-]?(?:\d+(?:\.\d*)?|\.\d+)(?:[eE][+-]?\d+)?$/.test(v.trim())||!Number.isFinite(Number(v))||c.type==='INT'&&!/^[+-]?\d+$/.test(v.trim())))fail('Invalid numeric conversion literal.');
 if(c.type==='BLOB')fail('Binary casts are not verified; use supported 0x literals.');
 notes.push(typesNote);return 'CAST('+x+' AS '+(c.type==='INT'?'INTEGER':c.type)+')';
}
function ddlColumn(p,notes){
 if(!ident(p[0])||p.length<2)fail('Invalid column definition.');
 if(['CONSTRAINT','PRIMARY','UNIQUE','FOREIGN','CHECK'].includes(up(p[0])))return p;
 const c=typeSpec(p,1),tail=p.slice(c.end);
 if(tail.some((x,i)=>['IDENTITY','ROWGUIDCOL','FILESTREAM','SPARSE','COLLATE','GENERATED','AUTOINCREMENT','PERSISTED','MASKED','ENCRYPTED'].includes(up(x))||call(tail,i)&&['GETDATE','SYSDATETIME','NEWID','NEWSEQUENTIALID'].includes(up(x))))fail('Unsupported column attribute/default; use explicit values.');
 if(tail.some((_,i)=>at(tail,i,'PRIMARY')&&at(tail,i+1,'KEY'))&&!tail.some((_,i)=>at(tail,i,'NOT')&&at(tail,i+1,'NULL')))tail.push(...tokenize('NOT NULL'));
 const type=c.type==='BIT'?'INTEGER':c.type==='DATE'||c.type==='TIME'||c.type==='DATETIME'?'TEXT':c.type;
 notes.push(typesNote);return [p[0],...tokenize(type),...tail];
}
function tableDDL(t,notes){
 const i=top(t).find(i=>t[i].text==='(');if(i===undefined)fail('CREATE TABLE requires explicit columns.');
 const j=close(t,i);if(j!==t.length-1)fail('Storage/filegroup options are unsupported.');
 const parts=split(t.slice(i+1,j)).map(p=>p.filter((x,k)=>{if(['CLUSTERED','NONCLUSTERED'].includes(up(x))&&k>0&&at(p,k-1,'KEY')){notes.push('CLUSTERED/NONCLUSTERED is local metadata only.');return false}return true}));
 const pkParts=parts.filter(p=>at(p,0,'PRIMARY')&&at(p,1,'KEY')||at(p,0,'CONSTRAINT')&&at(p,2,'PRIMARY')&&at(p,3,'KEY'));
 if(pkParts.length>1)fail('Multiple primary keys are unsupported.');
 const pk=pkParts[0],k=pk&&at(pk,0,'CONSTRAINT')?4:2;let identity=null;
 for(const p of parts){
  const idx=p.findIndex((_,n)=>at(p,n,'IDENTITY'));if(idx<0)continue;
  if(identity||!ident(p[0])||!integer.includes(up(p[1]))||idx!==2)fail('Only one integer IDENTITY column is supported.');
  let end=idx+1;if(p[end]?.text==='('){const z=close(p,end);if(s(p.slice(end+1,z))!=='1 , 1')fail('Only IDENTITY(1,1) is supported.');end=z+1}
  const tail=p.slice(end),inline=tail.some((_,n)=>at(tail,n,'PRIMARY')&&at(tail,n+1,'KEY'));
  const matched=pk&&pk[k]?.text==='('&&pk.length===k+3&&unquote(pk[k+1]).toLowerCase()===unquote(p[0]).toLowerCase();
  if(!inline&&!matched||inline&&pk)fail('IDENTITY must be a single-column primary key for local emulation.');
  const rest=tail.filter((x,n,a)=>!(at(a,n,'PRIMARY')&&at(a,n+1,'KEY'))&&!(at(a,n,'KEY')&&at(a,n-1,'PRIMARY'))&&!(at(a,n,'NOT')&&at(a,n+1,'NULL'))&&!(at(a,n,'NULL')&&at(a,n-1,'NOT')));
  if(rest.length)fail('Unsupported IDENTITY column attributes.');
  identity=p;notes.push('IDENTITY approximated with SQLite AUTOINCREMENT. Seed, generated keys, explicit inserts, gaps and reset semantics differ.');
 }
 const mapped=parts.filter(p=>!(identity&&p===pk)).map(p=>p===identity?tokenize(p[0].text+' INTEGER PRIMARY KEY AUTOINCREMENT'):ddlColumn(p,notes));
 if(pk&&!identity){
  if(pk[k]?.text!=='('||pk.at(-1)?.text!==')')fail('Unsupported primary-key syntax.');
  for(const col of split(pk.slice(k+1,-1))){if(!ident(col[0])||col.length!==1)fail('Only simple primary key columns are supported.');const p=mapped.find(x=>unquote(x[0])?.toLowerCase()===unquote(col[0]).toLowerCase());if(!p)fail('Unknown primary key column.');if(!p.some((_,n)=>at(p,n,'NOT')&&at(p,n+1,'NULL')))p.push(...tokenize('NOT NULL'));}
 }
 return s(t.slice(0,i+1))+' '+mapped.map(s).join(', ')+' )';
}
const strftime=(f,x)=>'CAST(STRFTIME('+lit(f)+', '+x+') AS INTEGER)';
function dateIndex(part,x){
 const y=strftime('%Y',x),m=strftime('%m',x),day='CAST(JULIANDAY(DATE('+x+')) - 2440587.5 AS INTEGER)';
 if(part==='year')return y;if(part==='quarter')return '('+y+'*4+CAST(('+m+'-1)/3 AS INTEGER))';if(part==='month')return '('+y+'*12+'+m+')';if(part==='day'||part==='dayofyear')return day;
 const h='('+day+'*24+'+strftime('%H',x)+')';if(part==='hour')return h;const mi='('+h+'*60+'+strftime('%M',x)+')';if(part==='minute')return mi;if(part==='second')return '('+mi+'*60+'+strftime('%S',x)+')';fail('Unsupported date-difference part.');
}
function functions(t,notes){
 for(let i=t.length-1;i>=0;i--){
  if(!call(t,i))continue;
  const name=up(t[i]);
  if(!['ISNULL','LEN','GETDATE','GETUTCDATE','SYSDATETIME','SYSUTCDATETIME','DATEADD','DATEDIFF','DATEDIFF_BIG','DATEPART','YEAR','MONTH','DAY','EOMONTH','CHARINDEX','LEFT','RIGHT','SUBSTRING','CONVERT','CAST','TRY_CAST','TRY_CONVERT','FORMAT','DATALENGTH','REPLICATE','NEWID','SCOPE_IDENTITY','IDENT_CURRENT','STRING_AGG'].includes(name))continue;
  const j=close(t,i+1),raw=t.slice(i+2,j),args=raw.length?split(raw):[],a=args.map(s);let out,stop=j+1;
  const n=k=>{if(a.length!==k||a.some(x=>!x.trim()))fail(name+' requires '+k+' arguments.')};
  const part=()=>{if(args[0]?.length!==1||!Object.hasOwn(dateParts,up(args[0][0])))fail('Unsupported datepart.');return dateParts[up(args[0][0])]};
  const nonneg=k=>{const v=signedInt(args[k]||[]);if(!Number.isSafeInteger(v)||v<0||v>1000000)fail(name+' requires a bounded nonnegative literal integer.');return v};
  if(name==='ISNULL'){n(2);out='IFNULL('+a.join(', ')+')';notes.push('ISNULL uses local IFNULL; SQL Server first-argument type coercion differs.');}
  else if(name==='LEN'){n(1);out="LENGTH(RTRIM(CAST("+a[0]+" AS TEXT), ' '))";}
  else if(['GETDATE','GETUTCDATE','SYSDATETIME','SYSUTCDATETIME'].includes(name)){n(0);out='CURRENT_TIMESTAMP';notes.push('Local UTC statement clock; SQL Server host timezone and precision are not simulated.');}
  else if(name==='CHARINDEX'){if(a.length!==2)fail('CHARINDEX supports two arguments.');out='INSTR('+a[1]+', '+a[0]+')';notes.push('CHARINDEX uses local case-sensitive search, not server collation.');}
  else if(name==='LEFT'||name==='RIGHT'){n(2);const k=nonneg(1);out=name==='LEFT'?'SUBSTR('+a[0]+',1,'+k+')':k===0?"(CASE WHEN "+a[0]+" IS NULL THEN NULL ELSE '' END)":'SUBSTR('+a[0]+',-'+k+')';}
  else if(name==='SUBSTRING'){n(3);const start=nonneg(1),len=nonneg(2);if(start===0)out='SUBSTR('+a[0]+',1,'+Math.max(0,len-1)+')';else out='SUBSTR('+a[0]+','+start+','+len+')';}
  else if(name==='DATEADD'){
   n(3);let p=part(),v=signedInt(args[1]);if(!Number.isSafeInteger(v)||Math.abs(v)>1000000)fail('DATEADD requires a bounded literal integer interval.');
   if(p==='quarter'){p='month';v*=3}if(p==='week'){p='day';v*=7}if(p==='dayofyear')p='day';
   out='DATETIME('+a[2]+', '+lit(v+' '+p)+(p==='month'||p==='year'?", 'floor'":'')+')';notes.push('DATEADD returns local ISO datetime text; SQL Server date type, fractional precision and overflow rules differ.');
  }
  else if(name==='DATEDIFF'||name==='DATEDIFF_BIG'){
   n(3);const p=part();out='('+dateIndex(p,a[2])+' - '+dateIndex(p,a[1])+')';notes.push('DATEDIFF counts datepart boundaries for ISO dates; time zones, fractional precision and integer overflow differ.');
  }
  else if(name==='DATEPART'||['YEAR','MONTH','DAY'].includes(name)){
   n(name==='DATEPART'?2:1);const p=name==='DATEPART'?part():name.toLowerCase(),x=a[name==='DATEPART'?1:0],map={year:'%Y',month:'%m',day:'%d',dayofyear:'%j',hour:'%H',minute:'%M',second:'%S'};
   if(p==='quarter')out='(CAST(('+strftime('%m',x)+'-1)/3 AS INTEGER)+1)';else if(Object.hasOwn(map,p))out=strftime(map[p],x);else fail('Unsupported DATEPART field (week/weekday depends on server settings).');
  }
  else if(name==='EOMONTH'){if(a.length<1||a.length>2)fail('EOMONTH requires one/two arguments.');const v=a.length===2?signedInt(args[1]):0;if(!Number.isSafeInteger(v)||Math.abs(v)>100000)fail('EOMONTH offset must be a bounded literal integer.');out="DATE("+a[0]+", 'start of month', "+lit((v+1)+' month')+", '-1 day')";}
  else if(name==='CAST'){const k=top(raw).find(n=>at(raw,n,'AS'));if(k===undefined)fail('CAST requires AS type.');const c=typeSpec(raw,k+1);if(c.end!==raw.length)fail('Unsupported cast syntax.');out=castExpr(raw.slice(0,k),c,notes);}
  else if(name==='CONVERT'){if(a.length<2||a.length>3)fail('CONVERT requires type, expression and optional style.');const c=typeSpec(args[0],0);if(c.end!==args[0].length)fail('Unsupported CONVERT type.');const style=a.length===3?signedInt(args[2]):null;if(a.length===3&&!Number.isSafeInteger(style))fail('CONVERT style must be a literal integer.');out=castExpr(args[1],c,notes,style);}
  else if(name==='STRING_AGG'){
   n(2);if(at(t,j+1,'WITHIN')&&at(t,j+2,'GROUP')&&t[j+3]?.text==='('&&at(t,j+4,'ORDER')&&at(t,j+5,'BY')){const z=close(t,j+3);out='STRING_AGG('+a.join(', ')+' ORDER BY '+s(t.slice(j+6,z))+')';stop=z+1;}
   else continue;
  }
  else fail(name+' is not yet verified in SQL Server mode.');
  notes.push(name+' mapped to local SQLite.');replace(t,i,stop,out);
 }
}
function paginate(t,notes){
 const ix=top(t),selects=ix.filter(i=>at(t,i,'SELECT'));
 let k=selects[0]+1;if(at(t,k,'DISTINCT')||at(t,k,'ALL'))k++;
 if(at(t,k,'TOP')){
  if(selects.length!==1)fail('TOP with compound SELECT is unsupported.');
  let end=k+2,raw=[t[k+1]];if(t[k+1]?.text==='('){const j=close(t,k+1);raw=t.slice(k+2,j);end=j+1}
  const n=signedInt(raw);if(!Number.isSafeInteger(n)||n<0||n>2147483647||at(t,end,'PERCENT')||at(t,end,'WITH'))fail('TOP supports a nonnegative literal integer; PERCENT/WITH TIES are unsupported.');
  if(ix.some(i=>at(t,i,'OFFSET')||at(t,i,'FETCH')||at(t,i,'LIMIT')))fail('TOP cannot be combined with OFFSET/FETCH/LIMIT.');
  t.splice(k,end-k);t.push(...tokenize('LIMIT '+n));notes.push('TOP mapped to LIMIT; use ORDER BY for predictable row selection.');
 }
 if(t.some((_,i)=>at(t,i,'SELECT')&&(at(t,i+1,'TOP')||at(t,i+1,'DISTINCT')&&at(t,i+2,'TOP')||at(t,i+1,'ALL')&&at(t,i+2,'TOP'))))fail('Nested TOP is unsupported; use a separate query.');
 const ids=top(t),o=ids.find(i=>at(t,i,'OFFSET'));
 if(o!==undefined){
  if(!ids.some(i=>i<o&&at(t,i,'ORDER')&&at(t,i+1,'BY')))fail('OFFSET/FETCH requires ORDER BY.');
  const a=t.slice(o+1),offset=signedInt([a[0]]);if(!Number.isSafeInteger(offset)||offset<0||!['ROW','ROWS'].includes(up(a[1])))fail('OFFSET requires a literal integer and ROWS.');
  let count=-1;if(a.length>2){if(!at(a,2,'FETCH')||!['FIRST','NEXT'].includes(up(a[3]))||!['ROW','ROWS'].includes(up(a[5]))||!at(a,6,'ONLY')||a.length!==7)fail('Use OFFSET n ROWS FETCH NEXT n ROWS ONLY.');count=signedInt([a[4]]);if(!Number.isSafeInteger(count)||count<1)fail('FETCH requires positive literal row count.');}
  replace(t,o,t.length,'LIMIT '+count+' OFFSET '+offset);notes.push('OFFSET/FETCH mapped to LIMIT/OFFSET.');
 }
}
function output(t,notes,head){
 const ix=top(t),o=ix.find(i=>at(t,i,'OUTPUT'));if(o===undefined)return;
 if(!['INSERT','UPDATE','DELETE'].includes(head))fail('OUTPUT requires a simple INSERT, UPDATE or DELETE.');
 const end=ix.find(i=>i>o&&(['WHERE','VALUES','SELECT','DEFAULT','FROM','INTO'].includes(up(t[i]))))??t.length;
 if(at(t,end,'INTO'))fail('OUTPUT INTO is unsupported.');
 if(head==='INSERT'&&end===t.length)fail('OUTPUT must precede INSERT values or SELECT.');
 const pseudo=head==='DELETE'?'DELETED':'INSERTED',cols=split(t.slice(o+1,end)).map(p=>{
  if(!at(p,0,pseudo)||p[1]?.text!=='.'||!(ident(p[2])||p[2]?.text==='*'))fail('OUTPUT supports direct '+pseudo+'.column references only.');
  if(p.length!==3&&!(p.length===5&&at(p,3,'AS')&&ident(p[4])&&p[2].text!=='*'))fail('Unsupported OUTPUT expression.');
  return s(p.slice(2));
 });
 t.splice(o,end-o);t.push(...tokenize('RETURNING '+cols.join(', ')));notes.push('OUTPUT mapped to local RETURNING; row order, trigger results, and old/new values differ.');
}
export function sqlServerToSQLite(original){
 validateSqlServerLexical(original);const all=tokenize(original),t=ends(all),head=up(t[0]),notes=[];
 if(!t.length)return native(original);
 if(t.some(x=>x.text===';'))fail('Plan one statement at a time.');
 if(!['SELECT','WITH','INSERT','UPDATE','DELETE','CREATE','ALTER','DROP','TRUNCATE','BEGIN','COMMIT','ROLLBACK','SAVE','START','VALUES'].includes(head))fail('Server batches, administration, variables, procedural blocks and MERGE are unsupported.');
 if(t.some(x=>x.kind==='parameter'||x.text==='@'||x.text==='=='||x.text==='||'||x.text===':='||x.kind==='word'&&/^#/.test(x.text)))fail('Variables, temp-table syntax and SQLite-specific operators are unsupported.');
 if(has(t,'RETURNING')||has(t,'LIMIT')||t.some((_,i)=>at(t,i,'ON')&&at(t,i+1,'CONFLICT')||at(t,i,'INSERT')&&at(t,i+1,'OR')||at(t,i,'UPDATE')&&at(t,i+1,'OR')||call(t,i)&&['SQLITE_VERSION','LAST_INSERT_ROWID','STRFTIME','JULIANDAY','PRINTF','GROUP_CONCAT','CHANGES'].includes(up(t[i]))))fail('SQLite-specific syntax is not valid in SQL Server mode.');
 if(t.some((_,i)=>at(t,i,'WITH')&&t[i+1]?.text==='('||['NOLOCK','UPDLOCK','HOLDLOCK','ROWLOCK','READPAST','XLOCK','TABLOCK','PIVOT','UNPIVOT','APPLY','CROSSAPPLY','OUTERAPPLY','OPTION','IDENTITY_INSERT'].includes(up(t[i]))))fail('Server hints, locking and advanced relational operators are unsupported.');
 if(['CREATE','ALTER','DROP'].includes(head)&&!['TABLE','VIEW','INDEX','UNIQUE'].includes(up(t[1])))fail('Only local table, view and index DDL is supported.');
 if(t.some((_,i)=>at(t,i,'SELECT')&&at(t,i+1,'INTO')||at(t,i,'INTO')&&['SELECT','WITH'].includes(head)))fail('SELECT INTO is not yet verified.');
 // Preserve Unicode literals and translate bracket identifiers without treating quoted data as syntax.
 for(let i=0;i<t.length;i++){
  if(at(t,i,'N')&&t[i+1]?.kind==='string'&&t[i].end===t[i+1].start){t.splice(i,1);notes.push('Unicode N-prefixed literal retained as SQLite text.');}
  if(t[i]?.kind==='identifier'&&t[i].text[0]==='['){t[i]={...t[i],text:qid(t[i].text.slice(1,-1))};notes.push('Bracket identifier converted to standard quoted identifier.');}
  if(t[i]?.kind==='number'&&/^0x/i.test(t[i].text)){const hex=t[i].text.slice(2);if(!hex.length||hex.length%2)fail('Binary literal must contain complete hexadecimal bytes.');t[i]={...t[i],text:"X'"+hex+"'",kind:'blob'};notes.push('SQL Server binary 0x literal mapped to SQLite blob.');}
 }
 // The conventional dbo schema maps to the local database; other schemas are not emulated.
 for(let i=1;i<t.length-2;i++)if(ident(t[i])&&t[i+1].text==='.'&&ident(t[i+2])){
  const object=['FROM','JOIN','INTO','UPDATE','DELETE','TABLE','REFERENCES','VIEW','TRUNCATE'].includes(up(t[i-1]))||head==='CREATE'&&has(t,'INDEX')&&at(t,i-1,'ON')||t[i+3]?.text==='.';
  if(object){if(unquote(t[i]).toLowerCase()!=='dbo'||t[i+4]?.text==='.')fail('Only the default dbo schema is mapped locally; multi-part remote names are unsupported.');t.splice(i,2);notes.push('dbo schema qualifier mapped to local SQLite.');i--;}
 }
 if(head==='TRUNCATE'){if(!at(t,1,'TABLE')||t.length!==3||!ident(t[2]))fail('Only TRUNCATE TABLE name is supported.');const p=oraclePlan('TRUNCATE TABLE '+t[2].text+';',{dialect:'oracle'});return {...p,dialect:'sqlserver',notes:[...notes,'Guarded local truncate; SQL Server identity reset and locking semantics differ.',...p.notes]}}
 if(head==='BEGIN'){if(t.length===2&&['TRAN','TRANSACTION'].includes(up(t[1])))return translated('BEGIN TRANSACTION;',['Starts a local transaction.']);fail('Use unnamed BEGIN TRANSACTION; TRY/CATCH and blocks are unsupported.');}
 if(head==='COMMIT'||head==='ROLLBACK'){
  if(t.length===1||t.length===2&&['TRAN','TRANSACTION'].includes(up(t[1])))return translated(head+';',['Local transaction completion; server transaction nesting differs.']);
  if(head==='ROLLBACK'&&t.length===3&&['TRAN','TRANSACTION'].includes(up(t[1]))&&ident(t[2]))return translated('ROLLBACK TO '+t[2].text+';',['Named rollback targets a local SAVE TRANSACTION savepoint; named outer transactions are unsupported.']);
  fail('Named outer transactions are unsupported.');
 }
 if(head==='SAVE'&&t.length===3&&['TRAN','TRANSACTION'].includes(up(t[1]))&&ident(t[2]))return translated('SAVEPOINT '+t[2].text+';',['SQL Server savepoint mapped to local SAVEPOINT.']);
 if(head==='START')fail('Use BEGIN TRANSACTION in SQL Server mode.');
 if(head==='CREATE'&&at(t,1,'TABLE')){if(at(t,2,'IF'))fail('CREATE TABLE IF NOT EXISTS is not T-SQL.');return translated(tableDDL(t,notes)+';',notes);}
 if(head==='ALTER'&&at(t,1,'TABLE')){
  if(at(t,3,'ADD')){const k=at(t,4,'COLUMN')?5:4;if(['CONSTRAINT','PRIMARY','FOREIGN','UNIQUE','CHECK'].includes(up(t[k])))fail('ADD CONSTRAINT needs a verified rebuild.');return translated(s(t.slice(0,4))+' COLUMN '+s(ddlColumn(t.slice(k),notes))+';',notes);}
  if(!(at(t,3,'DROP')&&at(t,4,'COLUMN')))fail('Only ADD and DROP COLUMN are supported for ALTER TABLE.');
 }
 if(['UPDATE','DELETE'].includes(head)&&top(t).some(i=>at(t,i,'TOP')||at(t,i,'JOIN')||at(t,i,'ORDER')))fail('Joined or limited writes are unsupported.');
 if(head==='UPDATE'&&top(t).some(i=>at(t,i,'FROM')))fail('UPDATE FROM is unsupported.');
 if(head==='DELETE'&&!at(t,1,'FROM')){if(!ident(t[1]))fail('Unsupported DELETE target.');t.splice(1,0,...tokenize('FROM'));notes.push('DELETE target rewritten with FROM.');}
 if(head==='DELETE'&&top(t).filter(i=>at(t,i,'FROM')).length!==1)fail('Joined DELETE is unsupported.');
 // '+' concatenation is only portable for unambiguous adjacent literal strings.
 for(let i=1;i<t.length-1;i++)if(t[i].text==='+'){
  const left=t[i-1]?.kind==='string',right=t[i+1]?.kind==='string';
  if(left&&right){t[i]={...t[i],text:'||'};notes.push('Literal string concatenation mapped to SQLite ||.');}
  else if(left||right)fail('Ambiguous string + expression; use CONCAT explicitly.');else notes.push('Nonliteral + uses SQLite numeric addition; use CONCAT for text columns.');
 }
 if(has(t,'LIKE'))notes.push('LIKE uses local SQLite comparison; SQL Server collation and Unicode rules can differ.');
 functions(t,notes);output(t,notes,head);
 if(['SELECT','WITH'].includes(head))paginate(t,notes);
 return notes.length?translated(s(t)+(all.at(-1)?.text===';'?';':''),notes):native(original);
}
export function sqliteToSqlServer(original){
 const all=tokenize(original),t=ends(all),head=up(t[0]),notes=[];
 if(!t.length)return native(original);
 if(['PRAGMA','ATTACH','DETACH','VACUUM','EXPLAIN','REINDEX','REPLACE'].includes(head)||has(t,'GLOB')||has(t,'STRICT')||has(t,'ROWID')||has(t,'RETURNING')||has(t,'WITHOUT')||has(t,'CONFLICT')||t.some((x,i)=>x.text==='||'||at(t,i,'INSERT')&&at(t,i+1,'OR')||call(t,i)&&['SQLITE_VERSION','LAST_INSERT_ROWID','STRFTIME','JULIANDAY','PRINTF','IIF','DATETIME','DATE','TIME','GROUP_CONCAT','CHANGES','TOTAL_CHANGES'].includes(up(x))))fail('SQLite-specific construct requires manual T-SQL conversion.');
 for(let i=0;i<t.length;i++){
  if(at(t,i,'AUTOINCREMENT')){if(!at(t,i-3,'INTEGER')||!at(t,i-2,'PRIMARY')||!at(t,i-1,'KEY'))fail('Only INTEGER PRIMARY KEY AUTOINCREMENT can be converted.');replace(t,i-3,i+1,'BIGINT IDENTITY(1,1) PRIMARY KEY');notes.push('SQLite rowid allocation mapped to SQL Server IDENTITY; existing values and identity state are not migrated.');i+=5;}
  else if(call(t,i)&&at(t,i,'IFNULL')){t[i]={...t[i],text:'COALESCE'};notes.push('IFNULL mapped to COALESCE.');}
  else if(t[i].kind==='identifier'&&(t[i].text.charCodeAt(0)===96||t[i].text[0]==='[')){const v=t[i].text.slice(1,-1);t[i]={...t[i],text:qid(v)};notes.push('Converted quoted identifier.');}
  else if(t[i].kind==='blob'){t[i]={...t[i],text:'0x'+t[i].text.slice(2,-1)};notes.push('Blob literal mapped to SQL Server hex binary literal.');}
 }
 const ids=top(t),l=ids.find(i=>at(t,i,'LIMIT'));if(t.some((_,i)=>at(t,i,'LIMIT')&&!ids.includes(i)))fail('Nested LIMIT requires manual T-SQL conversion.');if(l!==undefined){
  const selects=ids.filter(i=>at(t,i,'SELECT'));if(selects.length!==1)fail('LIMIT conversion supports a single outer SELECT.');
  const a=t.slice(l+1);let count,offset=null;
  if(a.length===1){count=signedInt(a);}
  else if(a.length===3&&at(a,1,'OFFSET')){count=signedInt([a[0]]);offset=signedInt([a[2]]);}
  else if(a.length===3&&a[1].text===','){offset=signedInt([a[0]]);count=signedInt([a[2]]);}
  else fail('LIMIT conversion requires literal integer count/offset.');
  if(!Number.isSafeInteger(count)||count<0||count>2147483647||offset!==null&&(!Number.isSafeInteger(offset)||offset<0))fail('Unsupported LIMIT/OFFSET range.');
  t.splice(l);
  if(offset===null){let k=selects[0]+1;if(at(t,k,'DISTINCT')||at(t,k,'ALL'))k++;t.splice(k,0,...tokenize('TOP ('+count+')'));notes.push('LIMIT mapped to TOP.');}
  else{if(count===0||!ids.some(i=>i<l&&at(t,i,'ORDER')&&at(t,i+1,'BY')))fail('OFFSET/FETCH conversion requires ORDER BY and positive count.');t.push(...tokenize('OFFSET '+offset+' ROWS FETCH NEXT '+count+' ROWS ONLY'));notes.push('LIMIT/OFFSET mapped to OFFSET/FETCH.');}
 }
 return notes.length?translated(s(t)+(all.at(-1)?.text===';'?';':''),notes):native(original);
}
