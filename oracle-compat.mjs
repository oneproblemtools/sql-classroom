// Dependency-free, bounded Oracle-to-SQLite compatibility layer.
// Pure planner: never executes SQL. Unsupported constructs fail closed.
import {LOCAL_FUNCTIONS,localFunctionName} from './oracle-functions.mjs';
export const DIALECTS=['auto','sqlite','oracle'];
export class CompatibilityError extends Error {constructor(msg){super('Oracle compatibility: '+msg);this.name='CompatibilityError'}}
const fail=m=>{throw new CompatibilityError(m)};
const upper=t=>t?.kind==='word'?t.text.toUpperCase():t?.text;
const word=(t,s)=>t?.kind==='word'&&upper(t)===s;
const ident=t=>t&&['word','identifier'].includes(t.kind);
const qid=s=>'"'+s.replaceAll('"','""')+'"';
const unquote=t=>t.kind==='identifier'?t.text[0]==='['?t.text.slice(1,-1):t.text.slice(1,-1).replaceAll(t.text[0]+t.text[0],t.text[0]):t.text;
const eq=(a,b)=>a?.toUpperCase()===b?.toUpperCase();
const sql=t=>t.map(x=>typeof x==='string'?x:x.text).join(' ');
const tok=(text,kind='word')=>({text,kind});
export function tokenize(input){
 if(typeof input!=='string'||input.length>250000)fail('SQL length limit exceeded.');
 const out=[];let i=0;
 while(i<input.length){
  const c=input[i],n=input[i+1];if(/\s/.test(c)){i++;continue}
  if(c==='-'&&n==='-'){while(i<input.length&&input[i]!=='\n')i++;continue}
  if(c==='/'&&n==='*'){const end=input.indexOf('*/',i+2);if(end<0)fail('Unclosed comment.');i=end+2;continue}
  let start=i,kind='symbol';
  if((c==='x'||c==='X')&&n==="'"){i++;kind='blob';}
  if(input[i]==="'"||input[i]==='"'||input[i]==='`'||input[i]==='['){const quote=input[i++],end=quote==='['?']':quote;kind=kind==='blob'?kind:quote==="'"?'string':'identifier';let closed=false;while(i<input.length){if(input[i++]===end){if(quote!=='['&&input[i]===end){i++;continue}closed=true;break}}if(!closed)fail('Unclosed SQL quote.');}
  else if(/[A-Za-z_\u0080-\uffff]/.test(c)){kind='word';i++;while(i<input.length&&/[\w$#\u0080-\uffff]/.test(input[i]))i++}
  else if(/[0-9]/.test(c)||(c==='.'&&/[0-9]/.test(n||''))){kind='number';const m=input.slice(i).match(/^(?:0x[0-9a-f]+|(?:\d+(?:\.\d*)?|\.\d+)(?:e[+-]?\d+)?)/i);i+=m[0].length}
  else if(c==='?'||((c===':'||c==='@'||c==='$')&&/[\w]/.test(n||''))){kind='parameter';i++;while(i<input.length&&/[\w$]/.test(input[i]))i++}
  else {i+=['<=','>=','<>','!=','||','==','<<','>>',':=','=>','->'].includes(c+n)?2:1;if(input.slice(start,i)==='->'&&input[i]==='>')i++;}
  out.push({text:input.slice(start,i),kind,start,end:i});if(out.length>30000)fail('Too many SQL tokens.');
 }
 return out;
}
function close(t,i){let d=0;for(let j=i;j<t.length;j++){if(t[j].text==='(')d++;if(t[j].text===')'&&!--d)return j}fail('Unbalanced parentheses.')}
function top(t){let d=0;const a=[];for(let i=0;i<t.length;i++){if(t[i].text===')')d--;if(!d)a.push(i);if(t[i].text==='(')d++;if(d<0)fail('Unbalanced parentheses.')}if(d)fail('Unbalanced parentheses.');return a}
const split=(t,separator=',')=>{let start=0;const out=[];for(const i of top(t))if(upper(t[i])===separator){out.push(t.slice(start,i));start=i+1}out.push(t.slice(start));return out};
const replace=(t,i,j,s)=>t.splice(i,j-i,...tokenize(s));
const has=(t,s)=>t.some(x=>word(x,s));
const at=(t,i,s)=>word(t[i],s);
const stringValue=t=>t?.kind==='string'?t.text.slice(1,-1).replaceAll("''","'"):null;
const lit=s=>"'"+s.replaceAll("'","''")+"'";
function isoDate(s,format){
 let y,m,d;const f=format.toUpperCase();let a;
 if(f==='YYYY-MM-DD'&&(a=s.match(/^(\d{4})-(\d{2})-(\d{2})$/))) [,y,m,d]=a;
 else if(f==='DD-MON-YYYY'&&(a=s.match(/^(\d{2})-([A-Za-z]{3})-(\d{4})$/))){d=a[1];m='JAN FEB MAR APR MAY JUN JUL AUG SEP OCT NOV DEC'.split(' ').indexOf(a[2].toUpperCase())+1;y=a[3]}
 else if(f==='DD/MM/YYYY'&&(a=s.match(/^(\d{2})\/(\d{2})\/(\d{4})$/))) [,d,m,y]=a;
 else fail('TO_DATE supports literal YYYY-MM-DD, DD-MON-YYYY and DD/MM/YYYY only.');
 const result=String(y).padStart(4,'0')+'-'+String(m).padStart(2,'0')+'-'+String(d).padStart(2,'0'),date=new Date(result+'T00:00:00Z');
 if(!Number.isFinite(date.valueOf())||!result.startsWith(date.toISOString().slice(0,10)))fail('Invalid calendar date.');
 return result;
}
function typePart(t){if(!ident(t[0]))return null;let end=1;if(t[1]?.text==='(')end=close(t,1)+1;return {end,type:upper(t[0])}}
const mapTypes={NUMBER:'NUMERIC',VARCHAR2:'TEXT',NVARCHAR2:'TEXT',NCHAR:'TEXT',CLOB:'TEXT',NCLOB:'TEXT',BINARY_FLOAT:'REAL',BINARY_DOUBLE:'REAL',RAW:'BLOB'};
function columnType(part,notes,force=false){
 if(!ident(part[0])||['CONSTRAINT','PRIMARY','FOREIGN','UNIQUE','CHECK'].includes(upper(part[0])))return part;
 const tp=typePart(part.slice(1));if(!tp)return part;
 const mapped=mapTypes[tp.type]||(force&&['DATE','TIMESTAMP'].includes(tp.type)?'TEXT':null);
 if(mapped){notes.add('Oracle type mapped to SQLite affinity; Oracle length, precision and fixed-width semantics are not enforced.');return [part[0],tok(mapped),...part.slice(1+tp.end)]}
 return part;
}
function qualified(t){return t.length===3&&ident(t[0])&&t[1].text==='.'&&ident(t[2])}
function parseRef(t){if(t.length===1&&ident(t[0]))return {name:unquote(t[0]),alias:unquote(t[0]),tokens:t};if(t.length===2&&t.every(ident))return {name:unquote(t[0]),alias:unquote(t[1]),tokens:t};if(t.length===3&&ident(t[0])&&at(t,1,'AS')&&ident(t[2]))return {name:unquote(t[0]),alias:unquote(t[2]),tokens:t};return null}
function marker(t,i){return t[i]?.text==='('&&t[i+1]?.text==='+'&&t[i+2]?.text===')'}
function outerJoin(t,notes){
 if(!t.some((x,i)=>marker(t,i)))return t;
 if(!at(t,0,'SELECT'))fail('(+) is supported only for simple two-table SELECT queries.');
 const indices=top(t),from=indices.find(i=>at(t,i,'FROM')),where=indices.find(i=>i>from&&at(t,i,'WHERE'));
 if(from==null||where==null)fail('Expected two comma-separated tables and WHERE for (+).');
 const refs=split(t.slice(from+1,where)).map(parseRef);
 if(refs.length!==2||refs.some(x=>!x)||eq(refs[0].alias,refs[1].alias))fail('(+) needs two simple table references with distinct aliases.');
 const end=indices.find(i=>i>where&&['GROUP','HAVING','ORDER','LIMIT','UNION','INTERSECT','EXCEPT','MINUS'].includes(upper(t[i])))??t.length;
 const condition=t.slice(where+1,end);
 // Only top-level AND of simple predicates; reject OR or nested marker.
 if(has(condition,'OR'))fail('(+) with OR is not supported.');
 const on=[],rest=[];let nullable=null;
 for(const p of split(condition,'AND')){
  const m=p.findIndex((x,i)=>marker(p,i));
  if(m<0){rest.push(p);continue}
  const z=p.filter((x,i)=>marker(p,i));if(z.length!==1)fail('Exactly one (+) on each join predicate is required.');
  const x=p.slice(0,m).concat(p.slice(m+3));const e=x.findIndex(v=>v.text==='=');
  if(e!==3||x.length!==7||!qualified(x.slice(0,3))||!qualified(x.slice(4))||![3,7].includes(m))fail('Only alias.column = alias.column(+) is supported.');
  const n=unquote(x[m===3?0:4]),other=unquote(x[m===3?4:0]);
  if(!refs.some(r=>eq(r.alias,n))||!refs.some(r=>eq(r.alias,other))||eq(n,other)||nullable&&!eq(nullable,n))fail('Ambiguous or mixed (+) directions.');
  nullable=n;on.push(x);
 }
 if(!on.length)fail('No supported (+) predicate.');
 const keep=refs.find(r=>!eq(r.alias,nullable)),optional=refs.find(r=>eq(r.alias,nullable));
 const direction=eq(refs[0].alias,keep.alias)?'LEFT':'RIGHT';
 const out=sql(t.slice(0,from+1))+' '+sql(refs[0].tokens)+' '+direction+' JOIN '+sql(refs[1].tokens)+' ON '+on.map(sql).join(' AND ')+(rest.length?' WHERE '+rest.map(sql).join(' AND '):'')+' '+sql(t.slice(end));
 if(tokenize(out).some((x,i,a)=>marker(a,i)))fail('Nested (+) is unsupported.');
 notes.add('Legacy (+) translated to '+direction+' JOIN.');return tokenize(out);
}
function quantified(t,notes){
 for(let i=0;i<t.length;i++){
  const quant=upper(t[i]);if(!['ANY','ALL','SOME'].includes(quant)||!['=','<>','!=','>','<','>=','<='].includes(t[i-1]?.text)||t[i+1]?.text!=='(')continue;
  const end=close(t,i+1);let l=i-2;if(l<0)fail('Missing comparison operand.');
  if(qualified(t.slice(l-2,l+1)))l-=2;
  const left=t.slice(l,i-1);if(!(qualified(left)||left.length===1&&(ident(left[0])||['number','string'].includes(left[0].kind))))fail('ANY/ALL requires a simple column or literal comparison.');
  if(l>0&&!['WHERE','HAVING','AND','OR','NOT','(','WHEN','THEN',',','SELECT'].includes(upper(t[l-1])))fail('Complex ANY/ALL left-hand expression is unsupported.');
  const inner=t.slice(i+2,end),ix=top(inner),from=ix.find(j=>at(inner,j,'FROM'));
  if(!at(inner,0,'SELECT')||from==null)fail('ANY/ALL requires a single-column SELECT.');
  const start=at(inner,1,'DISTINCT')?2:1,proj=inner.slice(start,from);
  if(!(qualified(proj)||proj.length===1&&ident(proj[0])))fail('ANY/ALL currently supports a single projected column.');
  const stop=ix.find(j=>j>from&&['WHERE','GROUP','HAVING','ORDER','LIMIT','UNION','INTERSECT','EXCEPT','MINUS'].includes(upper(inner[j])))??inner.length;
  if(!parseRef(inner.slice(from+1,stop))||ix.some(j=>j>from&&['UNION','EXCEPT','INTERSECT','MINUS','GROUP','HAVING'].includes(upper(inner[j]))))fail('ANY/ALL supports a simple one-table subquery.');
  let alias='__sc_quant',col='__sc_value';while(t.some(x=>ident(x)&&eq(unquote(x),alias)))alias+='_';while(t.some(x=>ident(x)&&eq(unquote(x),col)))col+='_';
  const sub=sql(inner.slice(0,from))+' AS '+qid(col)+' '+sql(inner.slice(from)),p=sql(left)+' '+t[i-1].text+' '+qid(alias)+'.'+qid(col);
  const agg=quant==='ALL'?'MIN':'MAX',empty=quant==='ALL'?2:0;
  const rewritten='(SELECT CASE COALESCE('+agg+'(CASE WHEN '+p+' THEN 2 WHEN ('+p+') IS NULL THEN 1 ELSE 0 END), '+empty+') WHEN 2 THEN 1 WHEN 1 THEN NULL ELSE 0 END FROM ('+sub+') AS '+qid(alias)+')';
  replace(t,l,end+1,rewritten);i=l+tokenize(rewritten).length-1;notes.add('Quantified comparison translated with SQL three-valued logic and empty-set handling.');
 }
 return t;
}
function textbookGrouped(t,notes){
 // Chapter 8 prints HAVING before GROUP BY in one example; normalize the
 // clause order only in a top-level simple SELECT.
 let ix=top(t),h=ix.find(j=>at(t,j,'HAVING')),g=ix.find(j=>at(t,j,'GROUP')&&at(t,j+1,'BY'));
 if(at(t,0,'SELECT')&&h!=null&&g!=null&&h<g&&!ix.some(j=>['UNION','INTERSECT','EXCEPT','MINUS'].includes(upper(t[j])))){
  const end=ix.find(j=>j>g&&['ORDER','LIMIT','OFFSET'].includes(upper(t[j])))??t.length;
  t=t.slice(0,h).concat(t.slice(g,end),t.slice(h,g),t.slice(end));notes.add('Textbook HAVING/GROUP BY order normalized.');
 }
 // Oracle permits SELECT MAX(AVG(col)) ... GROUP BY col. SQLite requires
 // two aggregation levels. Restrict to the textbook-shaped scalar subquery.
 for(let i=0;i<t.length;i++){
  if(!at(t,i,'SELECT')||!['MAX','MIN'].includes(upper(t[i+1]))||t[i+2]?.text!=='('||!['AVG','SUM','MIN','MAX','COUNT'].includes(upper(t[i+3]))||t[i+4]?.text!=='(')continue;
  const innerEnd=close(t,i+4),outerEnd=close(t,i+2);
  if(outerEnd!==innerEnd+1||!at(t,outerEnd+1,'FROM'))continue;
  let end=t.length,depth=0;
  for(let j=outerEnd+2;j<t.length;j++){if(t[j].text==='(')depth++;if(t[j].text===')'){if(!depth){end=j;break}depth--}}
  const source=t.slice(outerEnd+2,end),si=top(source),group=si.find(j=>at(source,j,'GROUP')&&at(source,j+1,'BY'));
  if(group==null||!parseRef(source.slice(0,group))||!source.slice(group+2).length||si.some(j=>['HAVING','ORDER','UNION','LIMIT'].includes(upper(source[j]))))continue;
  const col=t.slice(i+5,innerEnd);if(!(qualified(col)||col.length===1&&(ident(col[0])||col[0].text==='*')))continue;
  let alias='__sc_group_value';while(t.some(x=>ident(x)&&eq(unquote(x),alias)))alias+='_';
  const rewrite='SELECT '+upper(t[i+1])+'('+qid(alias)+') FROM (SELECT '+sql(t.slice(i+3,innerEnd+1))+' AS '+qid(alias)+' FROM '+sql(source)+')';
  replace(t,i,end,rewrite);notes.add('Nested aggregate translated into a two-level grouped query.');i+=tokenize(rewrite).length-1;
 }
 return t;
}
const isLocalFunction=t=>t?.kind==='word'&&Object.keys(LOCAL_FUNCTIONS).some(k=>upper(t)===localFunctionName(k));
// Only a simple top-level ROWNUM bound, or a bound over an already sorted
// subquery. ORDER BY at the same level would change which rows are selected.
function oracleRownum(t,notes,oracle,context){
 if(!has(t,'ROWNUM')||(!oracle&&context.hasColumn?.('ROWNUM')))return t;
 const ix=top(t),where=ix.find(i=>at(t,i,'WHERE'));
 if(!at(t,0,'SELECT')||where==null||!at(t,where+1,'ROWNUM')||t.length!==where+4||!['<','<=','='].includes(t[where+2]?.text)||t[where+3]?.kind!=='number'||!/^\d+$/.test(t[where+3].text)||!Number.isSafeInteger(Number(t[where+3].text))||ix.some(i=>['GROUP','HAVING','ORDER','LIMIT','FETCH','UNION','INTERSECT','MINUS','EXCEPT','DISTINCT'].includes(upper(t[i])))||t.filter(x=>word(x,'ROWNUM')).length!==1)fail('ROWNUM supports only SELECT ... WHERE ROWNUM < or <= a literal, with no same-level ORDER BY/grouping.');
 const v=Number(t[where+3].text),op=t[where+2].text;
 if(op==='='&&v!==1)fail('Only ROWNUM = 1 is supported.');
 notes.add('Simple Oracle ROWNUM upper bound translated to LIMIT. Row selection without ordering may differ.');
 return t.slice(0,where).concat(tokenize('LIMIT '+(op==='<'?Math.max(0,v-1):v)));
}
function expressions(t,notes,oracle,context){
 for(let i=0;i<t.length;i++){
  if(at(t,i,'DATE')&&t[i+1]?.kind==='string'){const d=isoDate(stringValue(t[i+1]),'YYYY-MM-DD');replace(t,i,i+2,lit(d));notes.add('ANSI date literal stored as ISO text.');continue}
  if(at(t,i,'FROM')&&at(t,i+1,'DUAL')&&(oracle||!context.hasObject?.('DUAL'))){replace(t,i+1,i+2,"(SELECT 'X' AS DUMMY)");notes.add('DUAL emulated as one row.');continue}
  if((at(t,i,'SYSDATE')||at(t,i,'SYSTIMESTAMP'))&&t[i-1]?.text!=='.'&&(oracle||!context.hasColumn?.(upper(t[i])))){replace(t,i,i+1,'CURRENT_TIMESTAMP');notes.add('Oracle system date/time uses SQLite UTC timestamp text; time zone and precision differ.');continue}
  if(t[i+1]?.text!=='('||t[i-1]?.text==='.'||t[i].kind!=='word')continue;
  const k=upper(t[i]);
  if(k==='NVL'){t[i]=tok('IFNULL');notes.add('NVL uses SQLite IFNULL; implicit conversions follow SQLite.');continue}
  if(k==='TO_DATE'){
   const end=close(t,i+1),a=split(t.slice(i+2,end)),v=stringValue(a[0]?.[0]),fmt=stringValue(a[1]?.[0]);
   if(a.length===2&&a.every(x=>x.length===1)&&v!==null&&fmt!==null&&['YYYY-MM-DD','DD-MON-YYYY','DD/MM/YYYY'].includes(fmt.toUpperCase())){replace(t,i,end+1,lit(isoDate(v,fmt)));notes.add('TO_DATE literal converted to ISO date text.');continue;}
   // Other supported masks and column values use the strict local date function.

  }
  if(k==='NVL2'||k==='DECODE'||k==='GREATEST'||k==='LEAST'){
   const end=close(t,i+1),args=split(t.slice(i+2,end));if(args.some(a=>!a.length))fail(k+' has an empty argument.');
   let out;
   if(k==='NVL2'){if(args.length!==3)fail('NVL2 requires three arguments.');out='(CASE WHEN NULLIF(('+sql(args[0])+'),'+lit('')+') IS NOT NULL THEN '+sql(args[1])+' ELSE '+sql(args[2])+' END)'}
   else if(k==='DECODE'){
    if(args.length<3||args.length>41||!(qualified(args[0])||args[0].length===1&&['word','identifier','number','string'].includes(args[0][0].kind)))fail('DECODE requires a simple column/literal and up to 19 search/result pairs.');
    const pairs=args.slice(1),otherwise=pairs.length%2?sql(pairs.pop()):'NULL';
    out='(CASE '+pairs.map((p,j)=>j%2?'THEN '+sql(p):'WHEN NULLIF(('+sql(args[0])+'),'+lit('')+') IS NULLIF(('+sql(p)+'),'+lit('')+')').join(' ')+' ELSE '+otherwise+' END)';
   }else{
    if(args.length<2)fail(k+' requires at least two arguments in compatibility mode.');
    out=(k==='GREATEST'?'MAX':'MIN')+'('+args.map(a=>sql(a)).join(', ')+')';
   }
   replace(t,i,end+1,out);notes.add(k+' translated using SQLite expressions; Oracle implicit type coercion and collation can differ.');continue;
  }
  if(k==='LISTAGG'){
   const end=close(t,i+1),args=split(t.slice(i+2,end));
   if(args.length<1||args.length>2||args.some(a=>!a.length)||at(args[0],0,'DISTINCT')||!at(t,end+1,'WITHIN')||!at(t,end+2,'GROUP')||t[end+3]?.text!=='(')fail('LISTAGG supports non-DISTINCT WITHIN GROUP (ORDER BY ...) only.');
   const last=close(t,end+3);
   if(!at(t,end+4,'ORDER')||!at(t,end+5,'BY')||last<=end+6||at(t,last+1,'OVER')||args.some(a=>has(a,'OVERFLOW')))fail('LISTAGG analytic and overflow clauses are not supported.');
   const order=sql(t.slice(end+6,last)),delimiter=args[1]?sql(args[1]):lit('');
   replace(t,i,last+1,'GROUP_CONCAT(NULLIF(('+sql(args[0])+'),'+lit('')+'), COALESCE(('+delimiter+'),'+lit('')+') ORDER BY '+order+')');
   notes.add('LISTAGG translated to ordered GROUP_CONCAT; Oracle overflow limits and collation differ.');continue;
  }
  if(k==='REGEXP_LIKE')fail('REGEXP_LIKE is not implemented. Complex regular expressions are not evaluated locally.');
  if(Object.hasOwn(LOCAL_FUNCTIONS,k)){
   // Functions shared with SQLite retain native behavior in Auto when the
   // native query prepares successfully. Explicit Oracle mode uses local semantics.
   const [min,max]=LOCAL_FUNCTIONS[k],end=close(t,i+1),args=split(t.slice(i+2,end));
   if(args.length<min||args.length>max||args.some(a=>!a.length))fail(k+' supports '+min+(min===max?'':' to '+max)+' argument(s) in this release.');
   t[i]=tok(localFunctionName(k));notes.add(k+' uses a deterministic local Oracle function; ISO/Gregorian dates, English format models, SQLite storage and JS numeric precision apply.');continue;
  }
 }
 return t;
}
// Bounded, literal row-limit conversion. Oracle 12c+ syntax only.
function rowLimit(t,notes,to){
 const ids=top(t),int=x=>x?.kind==='number'&&/^\d+$/.test(x.text)&&Number.isSafeInteger(Number(x.text));
 if(to==='sqlite'){
  const f=ids.find(i=>at(t,i,'FETCH')&&(at(t,i+1,'FIRST')||at(t,i+1,'NEXT')));
  if(f==null)return t;
  const o=ids.find(i=>i<f&&at(t,i,'OFFSET'));
  if(!int(t[f+2])||!['ROW','ROWS'].includes(upper(t[f+3]))||!at(t,f+4,'ONLY')||f+5!==t.length||o!=null&&(!int(t[o+1])||!['ROW','ROWS'].includes(upper(t[o+2]))||o+3!==f))fail('Only literal FETCH FIRST/NEXT n ROWS ONLY with optional OFFSET is supported.');
  const start=o??f,limit=t[f+2].text,offset=o==null?'':' OFFSET '+t[o+1].text;
  notes.add('Oracle row limit converted to SQLite LIMIT/OFFSET. Use ORDER BY for deterministic rows.');
  return t.slice(0,start).concat(tokenize('LIMIT '+limit+offset));
 }
 const l=ids.find(i=>at(t,i,'LIMIT'));if(l==null){if(has(t,'LIMIT'))fail('Nested LIMIT conversion is not supported.');return t;}
 const rest=t.slice(l+1);let n,offset;
 if(rest.length===1&&int(rest[0]))n=rest[0].text;
 else if(rest.length===3&&int(rest[0])&&int(rest[2])){if(at(rest,1,'OFFSET')){n=rest[0].text;offset=rest[2].text}else if(rest[1].text===','){offset=rest[0].text;n=rest[2].text}}
 if(n==null||!at(t,0,'SELECT'))fail('Only a literal non-negative SELECT LIMIT with optional OFFSET can be converted.');
 notes.add('SQLite LIMIT/OFFSET converted to Oracle 12c+ FETCH syntax. Use ORDER BY for deterministic rows.');
 return t.slice(0,l).concat(tokenize((offset==null?'':'OFFSET '+offset+' ROWS ')+'FETCH '+(offset==null?'FIRST':'NEXT')+' '+n+' ROWS ONLY'));
}
export function planOracle(original){
 const native={kind:'native',sql:original,notes:[]};let t=tokenize(original);if(t.at(-1)?.text===';')t.pop();if(!t.length)return native;
 const notes=new Set(),first=upper(t[0]);
 if(t.some(isLocalFunction))fail('Local Oracle runtime helper SQL is not portable. Use the original Oracle statement.');
 if(['PRAGMA','ATTACH','DETACH','VACUUM','REINDEX','ANALYZE'].includes(first)||has(t,'AUTOINCREMENT')||has(t,'WITHOUT')&&has(t,'ROWID'))fail('This SQLite-specific operation has no automatic Oracle equivalent.');
 if(first==='CREATE'&&at(t,1,'TABLE')){
  const i=top(t).find(j=>t[j].text==='(');
  if(i!=null){const end=close(t,i),parts=split(t.slice(i+1,end)),mapped=parts.map(p=>{
   if(!ident(p[0])||['CONSTRAINT','PRIMARY','FOREIGN','UNIQUE','CHECK'].includes(upper(p[0])))return p;
   const tp=typePart(p.slice(1));if(!tp)return p;
   if(tp.type==='TEXT'){notes.add('TEXT mapped to VARCHAR2(4000) for classroom examples; Oracle size limits differ.');return [p[0],...tokenize('VARCHAR2(4000)'),...p.slice(1+tp.end)];}
   if(tp.type==='VARCHAR'&&tp.end>1){notes.add('VARCHAR mapped to Oracle VARCHAR2.');return [p[0],tok('VARCHAR2'),...p.slice(2)];}
   return p;
  });t=t.slice(0,i+1).concat(tokenize(mapped.map(sql).join(', ')),t.slice(end));}
 }
 if(first==='SELECT'||first==='WITH'||['INSERT','UPDATE','DELETE'].includes(first)||first==='CREATE'&&at(t,1,'VIEW')){
  for(let i=0;i<t.length;i++){
   if(at(t,i,'IFNULL')&&t[i+1]?.text==='('&&t[i-1]?.text!=='.'){const end=close(t,i+1);if(split(t.slice(i+2,end)).length!==2)fail('IFNULL requires two arguments.');t[i]=tok('NVL');notes.add('IFNULL converted to Oracle NVL; Oracle implicit type conversion can differ.');}
   if(t[i].kind==='word'&&['SQLITE_VERSION','SQLITE_SOURCE_ID','LAST_INSERT_ROWID','STRFTIME','JULIANDAY','UNIXEPOCH','GROUP_CONCAT'].includes(upper(t[i]))&&t[i+1]?.text==='(')fail(upper(t[i])+' has no automatic Oracle mapping in this release.');
  }
 }
 for(let i=t.length-4;i>=0;i--)if((at(t,i,'FROM')||at(t,i,'JOIN'))&&ident(t[i+1])&&at(t,i+2,'AS')&&ident(t[i+3])){t.splice(i+2,1);notes.add('Oracle table aliases omit AS.');}
 const ex=top(t).filter(i=>at(t,i,'EXCEPT')&&at(t,i+1,'SELECT'));
 if(ex.length){if(ex.length!==1||top(t).some(i=>['UNION','INTERSECT','MINUS'].includes(upper(t[i]))))fail('Mixed set operators require explicit subqueries.');t[ex[0]]=tok('MINUS');notes.add('SQLite EXCEPT converted to Oracle MINUS.');}
 t=rowLimit(t,notes,'oracle');
 if(first==='SELECT'&&!top(t).some(i=>['FROM','UNION','EXCEPT','MINUS','INTERSECT'].includes(upper(t[i])))){
  const atIndex=top(t).find(i=>['WHERE','GROUP','HAVING','ORDER','FETCH','OFFSET'].includes(upper(t[i])))??t.length;
  t=t.slice(0,atIndex).concat(tokenize('FROM DUAL'),t.slice(atIndex));notes.add('FROM DUAL added for Oracle versions requiring a source table.');
 }
 return notes.size?{kind:'translated',sql:sql(t)+';',notes:[...notes]}:native;
}
function mergePlan(t){
 const ix=top(t),u=ix.find(i=>at(t,i,'USING')),on=ix.find(i=>at(t,i,'ON')),w=ix.filter(i=>at(t,i,'WHEN'));
 if(!at(t,1,'INTO')||u==null||on==null||w.length!==2||!(u<on&&on<w[0]&&w[0]<w[1]))fail('MERGE supports one target, one source, WHEN MATCHED UPDATE and WHEN NOT MATCHED INSERT.');
 const target=parseRef(t.slice(2,u)),source=parseRef(t.slice(u+1,on));
 if(!target||!source||eq(target.name,source.name)||eq(target.alias,source.alias))fail('MERGE needs two distinct ordinary tables and aliases.');
 const col=(p,ref,unqualified=false)=>{if(qualified(p)&&eq(unquote(p[0]),ref.alias))return unquote(p[2]);if(unqualified&&p.length===1&&ident(p[0]))return unquote(p[0]);return null};
 const cond=t.slice(on+1,w[0]);if(cond[0]?.text!=='('||close(cond,0)!==cond.length-1)fail('MERGE requires ON (target.key = source.key).');
 const c=cond.slice(1,-1);if(c.length!==7||c[3].text!=='=')fail('MERGE supports a single key equality.');
 const targetKey=col(c.slice(0,3),target)||col(c.slice(4),target),sourceKey=col(c.slice(0,3),source)||col(c.slice(4),source);
 if(!targetKey||!sourceKey)fail('MERGE ON must compare target and source columns.');
 const update=t.slice(w[0],w[1]),insert=t.slice(w[1]);
 if(!['WHEN','MATCHED','THEN','UPDATE','SET'].every((x,i)=>at(update,i,x))||!['WHEN','NOT','MATCHED','THEN','INSERT'].every((x,i)=>at(insert,i,x))||insert[5]?.text!=='(')fail('MERGE clause filtering, DELETE and reordered clauses are not supported.');
 const ie=close(insert,5);
 if(!at(insert,ie+1,'VALUES')||insert[ie+2]?.text!=='('||close(insert,ie+2)!==insert.length-1)fail('MERGE INSERT requires an explicit column list and VALUES list.');
 const columns=split(insert.slice(6,ie)).map(p=>col(p,target,true)),values=split(insert.slice(ie+3,-1)).map(p=>col(p,source));
 if(!columns.length||columns.length!==values.length||columns.some(x=>!x)||values.some(x=>!x)||new Set(columns.map(v=>v.toUpperCase())).size!==columns.length)fail('MERGE INSERT supports unique target columns mapped directly to source columns.');
 const keyIndex=columns.findIndex(x=>eq(x,targetKey));if(keyIndex<0||!eq(values[keyIndex],sourceKey))fail('MERGE INSERT must map the ON keys.');
 const assignments=split(update.slice(5)).map(p=>{const k=p.findIndex(x=>x.text==='=');return [col(p.slice(0,k),target,true),col(p.slice(k+1),source)]});
 if(!assignments.length||assignments.some(([a,b])=>!a||!b||eq(a,targetKey)||!columns.some((x,i)=>eq(x,a)&&eq(values[i],b)))||new Set(assignments.map(x=>x[0].toUpperCase())).size!==assignments.length)fail('MERGE UPDATE must map non-key columns to their same INSERT source mappings.');
 const statement='INSERT INTO main.'+qid(target.name)+' ('+columns.map(qid).join(', ')+') SELECT '+values.map(x=>qid(source.alias)+'.'+qid(x)).join(', ')+' FROM main.'+qid(source.name)+' AS '+qid(source.alias)+' WHERE 1 ON CONFLICT ('+qid(targetKey)+') DO UPDATE SET '+assignments.map(([x])=>qid(x)+' = excluded.'+qid(x)).join(', ')+';';
 return {kind:'merge',sql:statement,target:target.name,source:source.name,targetKey,sourceKey,notes:['Guarded MERGE emulated using SQLite UPSERT for a single integer-valued primary key. Source keys must be unique and non-NULL. SQLite constraints and transactions apply; other MERGE patterns are unsupported.']};
}

export function planSql(original,{dialect='auto',...context}={}){
 if(!DIALECTS.includes(dialect))fail('Unknown dialect.');
 const native={kind:'native',sql:original,notes:[]};
 if(dialect==='sqlite')return native;
 let t=tokenize(original);if(t.at(-1)?.text===';')t.pop();if(!t.length)return native;
 const notes=new Set(),oracle=dialect==='oracle',finish=(kind='translated',extra={})=>({kind:kind==='translated'&&t.some(isLocalFunction)?'emulated-function':kind,sql:sql(t)+';',notes:[...notes],...extra});
 const first=upper(t[0]);
 if(['GRANT','REVOKE','DECLARE'].includes(first)||first==='BEGIN'&&t.length>1&&!['TRANSACTION','DEFERRED','IMMEDIATE','EXCLUSIVE'].includes(upper(t[1])))fail(first+' requires an Oracle server or an explicitly labeled future simulation; nothing executed.');
 if(first==='CREATE'&&['SCHEMA','SEQUENCE','PROCEDURE','PACKAGE','SYNONYM','FUNCTION','USER','ROLE'].includes(upper(t[1])))fail('CREATE '+upper(t[1])+' is not supported; use New Independent Database for schemas.');
 if(['DESC','DESCRIBE'].includes(first)){if(t.length!==2||!ident(t[1]))fail('DESCRIBE supports one local table or view name.');notes.add('DESCRIBE shows SQLite column metadata, not Oracle SQL*Plus formatting.');return finish('translated',{sql:'PRAGMA table_info('+qid(unquote(t[1]))+');'})}
 if(first==='DELETE'&&t[1]?.text==='*'&&at(t,2,'FROM')){t.splice(1,1);notes.add('Textbook DELETE * FROM normalized to DELETE FROM.');}
 if(first==='MERGE')return mergePlan(t);
 if(first==='TRUNCATE'){
  if(t.length!==3||!at(t,1,'TABLE')||!ident(t[2]))fail('Only TRUNCATE TABLE name is supported.');
  notes.add('Emulates row removal using DELETE; SQLite transactions, triggers and FK rules apply.');return finish('truncate',{sql:'DELETE FROM '+sql(t.slice(2))+';',table:unquote(t[2])});
 }
 if(first==='CREATE'&&at(t,1,'OR')&&at(t,2,'REPLACE')&&at(t,3,'VIEW')){
  if(!ident(t[4])||(!at(t,5,'AS')&&t[5]?.text!=='('))fail('Invalid CREATE OR REPLACE VIEW.');
  const create=t.slice(0,1).concat(t.slice(3));const p=planSql(sql(create),{dialect,...context});
  if(['unsupported','rebuild','emulated-function'].includes(p.kind))fail('Unsupported view definition.');
  notes.add('View replacement is atomic; view triggers are not silently dropped.');return {kind:'replace-view',sql:p.sql,table:unquote(t[4]),notes:[...notes,...p.notes]};
 }
 if(first==='ALTER'&&at(t,1,'TABLE')&&ident(t[2])){
  const action=upper(t[3]);
  if(action==='MODIFY'||action==='ADD'&&['CONSTRAINT','PRIMARY','FOREIGN','CHECK','UNIQUE'].includes(upper(t[4]))||action==='DROP'&&['CONSTRAINT','PRIMARY','UNIQUE'].includes(upper(t[4]))){
   notes.add('Atomic SQLite table rebuild; data and supported schema objects preserved.');return finish('rebuild',{table:unquote(t[2]),action,detail:t.slice(4)});
  }
  if(action==='ADD'){
   let a=t.slice(4);if(at(a,0,'COLUMN'))a=a.slice(1);if(a[0]?.text==='('){if(close(a,0)!==a.length-1||split(a.slice(1,-1)).length!==1)fail('ADD supports one column per statement.');a=a.slice(1,-1);notes.add('Oracle ADD parentheses converted.')}
   const p=columnType(a,notes,oracle);if(notes.size){t=t.slice(0,4).concat(tok('COLUMN'),p);return finish()}
  }
 }
 if(first==='CREATE'&&at(t,1,'TABLE')){
  const i=top(t).find(j=>t[j].text==='(');if(i!=null){const end=close(t,i);const parts=split(t.slice(i+1,end));const oracleTypes=parts.some(p=>Object.hasOwn(mapTypes,upper(p[1])));const mapped=parts.map(p=>columnType(p,notes,oracle||oracleTypes));if(notes.size)t=t.slice(0,i+1).concat(tokenize(mapped.map(sql).join(', ')),t.slice(end));}
 }
 t=outerJoin(t,notes);t=quantified(t,notes);t=textbookGrouped(t,notes);
 if(['SELECT','WITH','INSERT','UPDATE','DELETE'].includes(first))t=expressions(t,notes,oracle,context);
 else if(first==='CREATE'&&at(t,1,'VIEW')){const as=top(t).find(i=>at(t,i,'AS'));if(as!=null)t=t.slice(0,as+1).concat(expressions(t.slice(as+1),notes,oracle,context));}
 const minus=top(t).filter(i=>at(t,i,'MINUS')&&at(t,i+1,'SELECT'));
 if(minus.length){if(minus.length!==1||top(t).some(i=>['UNION','INTERSECT','EXCEPT'].includes(upper(t[i]))))fail('Mixed set operators require explicit subqueries.');t[minus[0]]=tok('EXCEPT');notes.add('Oracle MINUS converted to EXCEPT.')}
 t=oracleRownum(t,notes,oracle,context);
 t=rowLimit(t,notes,'sqlite');
 if(first==='CREATE'&&t.some(isLocalFunction))fail('Local Oracle function emulation is limited to direct statements, not stored views or triggers.');
 if(oracle&&t.some(x=>word(x,'ROWNUM')||word(x,'CONNECT_BY_ROOT')||word(x,'PRIOR')))fail('This ROWNUM or hierarchical query pattern is not supported.');
 return notes.size?finish():native;
}

// Schema operations remain separate from pure planning. SQL tokens must be validated
// before generated SQL runs. All generated DDL is single-statement and atomic.
function atomic(db,fn){db.exec('SAVEPOINT "__sc_oracle_atomic"');try{const r=fn();db.exec('RELEASE "__sc_oracle_atomic"');return r}catch(e){try{db.exec('ROLLBACK TO "__sc_oracle_atomic"; RELEASE "__sc_oracle_atomic"')}catch{}throw e}}
export function applyPlan(db,plan,{inTransaction=false}={}){
 if(plan.kind==='merge'){
  return atomic(db,()=>{
   const {target,source,targetKey,sourceKey}=plan;
   for(const name of [target,source]){
    const row=db.selectObjects("SELECT sql FROM main.sqlite_schema WHERE type='table' AND name=? COLLATE NOCASE",[name])[0];
    if(!row?.sql||!/^CREATE\s+TABLE\b/i.test(row.sql)||/^sqlite_/i.test(name)||db.selectValue("SELECT count(*) FROM temp.sqlite_schema WHERE name=? COLLATE NOCASE",[name]))fail('MERGE requires ordinary unshadowed main database tables.');
   }
   if(db.selectValue("SELECT count(*) FROM main.sqlite_schema WHERE type='trigger' AND tbl_name=? COLLATE NOCASE",[target]))fail('MERGE is blocked on a target with triggers.');
   for(const row of db.selectArrays("SELECT name FROM main.sqlite_schema WHERE type='table' AND name NOT LIKE 'sqlite_%'"))if(db.selectArrays('PRAGMA main.foreign_key_list('+qid(row[0])+')').some(f=>eq(f[2],target)&&!['NO ACTION','RESTRICT'].includes(f[5])))fail('MERGE is blocked on a target with mutating foreign-key update actions.');
   const pk=db.selectArrays('PRAGMA main.table_xinfo('+qid(target)+')').filter(c=>c[5]);
   if(pk.length!==1||!eq(pk[0][1],targetKey)||!['INTEGER','INT','NUMERIC','NUMBER'].includes(pk[0][2].toUpperCase()))fail('MERGE ON requires the target single integer/numeric primary key.');
   if(!db.selectArrays('PRAGMA main.table_xinfo('+qid(source)+')').some(c=>eq(c[1],sourceKey)&&c[6]===0))fail('MERGE requires an ordinary source key column.');
   for(const [name,key] of [[target,targetKey],[source,sourceKey]])if(db.selectValue('SELECT EXISTS(SELECT 1 FROM main.'+qid(name)+' WHERE typeof('+qid(key)+") <> 'integer')"))fail('MERGE keys must contain non-NULL integer values.');
   if(db.selectValue('SELECT EXISTS(SELECT 1 FROM main.'+qid(source)+' GROUP BY '+qid(sourceKey)+' HAVING COUNT(*)>1)'))fail('MERGE source contains duplicate keys. Nothing changed.');
   db.exec(plan.sql);return {changes:Number(db.changes()),executedSql:plan.sql};
  });
 }
 if(plan.kind==='truncate'){
  const name=plan.table;
  if(db.selectValue("SELECT count(*) FROM sqlite_schema WHERE type='trigger' AND tbl_name=? COLLATE NOCASE",[name]))fail('TRUNCATE is blocked on a table with triggers; use explicit DELETE if intended.');
  for(const r of db.selectArrays("SELECT name FROM sqlite_schema WHERE type='table' AND name NOT LIKE 'sqlite_%'"))if(!eq(r[0],name)&&db.selectArrays('PRAGMA foreign_key_list('+qid(r[0])+')').some(x=>eq(x[2],name)))fail('TRUNCATE is blocked on a referenced parent table.');
  db.exec(plan.sql);return {changes:Number(db.changes()),executedSql:plan.sql};
 }
 if(plan.kind==='replace-view'){
  const name=plan.table;
  if(db.selectValue("SELECT count(*) FROM sqlite_schema WHERE type='trigger' AND tbl_name=? COLLATE NOCASE",[name]))fail('The view has triggers; replacement would lose them.');
  return atomic(db,()=>{db.exec('DROP VIEW IF EXISTS '+qid(name));db.exec(plan.sql);const check=db.prepare('SELECT * FROM '+qid(name)+' LIMIT 0');check.finalize();return {changes:0,executedSql:'DROP VIEW IF EXISTS '+qid(name)+';\n'+plan.sql}})
 }
 if(plan.kind!=='rebuild')fail('Invalid schema plan.');
 if(inTransaction)fail('COMMIT or ROLLBACK before rebuilding a table.');
 const original=db.selectObjects("SELECT name,sql FROM sqlite_schema WHERE type='table' AND name=? COLLATE NOCASE",[plan.table])[0];
 if(!original?.sql||/^sqlite_/i.test(original.name))fail('Only ordinary local tables can be rebuilt.');
 const name=original.name,id=qid(name),t=tokenize(original.sql),start=top(t).find(i=>t[i].text==='(');
 if(start==null||!at(t,0,'CREATE')||!at(t,1,'TABLE')||close(t,start)!==t.length-1||has(t,'AUTOINCREMENT'))fail('Virtual, STRICT, WITHOUT ROWID and AUTOINCREMENT tables require manual migration.');
 if(db.selectValue("SELECT count(*) FROM sqlite_schema WHERE type IN ('view','trigger')"))fail('Rebuild is blocked when views or triggers exist; use a separate practice database.');
 const cols=db.selectArrays('PRAGMA table_xinfo('+id+')');if(cols.some(c=>c[6]!==0||['rowid','_rowid_','oid'].includes(c[1].toLowerCase())))fail('Generated columns and explicit rowid shadowing require manual migration.');
 const indexes=db.selectArrays("SELECT sql FROM sqlite_schema WHERE type='index' AND tbl_name=? COLLATE NOCASE AND sql IS NOT NULL",[name]).map(r=>r[0]);
 let parts=split(t.slice(start+1,-1)),d=plan.detail.slice(),action=plan.action,dependentCommands=[];
 if(d.some(x=>x.text===';'))fail('Only one schema operation is allowed.');
 const isConstraint=p=>['CONSTRAINT','PRIMARY','FOREIGN','CHECK','UNIQUE'].includes(upper(p[0]));
 if(action==='MODIFY'){
  if(d[0]?.text==='('){if(close(d,0)!==d.length-1)fail('Invalid MODIFY.');d=d.slice(1,-1)}
  if(split(d).length!==1||!ident(d[0]))fail('MODIFY supports one existing column.');
  const idx=parts.findIndex(p=>!isConstraint(p)&&ident(p[0])&&eq(unquote(p[0]),unquote(d[0])));if(idx<0)fail('Column not found.');
  let tail=d.slice(1),p=parts[idx],old=typePart(p.slice(1));
  if(!old||['PRIMARY','NOT','UNIQUE','CHECK','REFERENCES','DEFAULT','CONSTRAINT'].includes(old.type))fail('Column has no simple declared type.');
  const cons=p.slice(1+old.end);
  if(at(tail,0,'NOT')&&at(tail,1,'NULL')&&tail.length===2){if(!has(cons,'NOT'))parts[idx]=p.concat(tail)}
  else if(at(tail,0,'NULL')&&tail.length===1){const n=cons.findIndex((x,i)=>at(cons,i,'NOT')&&at(cons,i+1,'NULL'));if(n<0)fail('Column has no explicit NOT NULL constraint.');if(at(cons,n-2,'CONSTRAINT')||at(cons,n+2,'ON'))fail('Named or conflict-clause NOT NULL needs manual migration.');cons.splice(n,2);parts[idx]=p.slice(0,1+old.end).concat(cons)}
  else {const next=typePart(tail);if(!next||next.end!==tail.length||!['NUMBER','VARCHAR2','NVARCHAR2','CHAR','NCHAR','VARCHAR','TEXT','INTEGER','INT','REAL','NUMERIC','DECIMAL','DATE','TIMESTAMP','BLOB','CLOB','RAW','FLOAT','DOUBLE'].includes(next.type))fail('MODIFY supports one simple data type or NULL/NOT NULL change.');parts[idx]=columnType([p[0],...tail],new Set(),true).concat(cons)}
 }else if(action==='ADD'){
  if(!isConstraint(d)||!d.length)fail('Expected a table-level constraint.');parts.push(d);
 }else if(action==='DROP'){
  let idx=-1;
  if(at(d,0,'CONSTRAINT')&&d.length===2&&ident(d[1]))idx=parts.findIndex(p=>at(p,0,'CONSTRAINT')&&ident(p[1])&&eq(unquote(p[1]),unquote(d[1])));
  else if(at(d,0,'PRIMARY')&&at(d,1,'KEY')&&(d.length===2||d.length===3&&at(d,2,'CASCADE'))){
   if(at(d,2,'CASCADE')){
    const pk=cols.filter(c=>c[5]).sort((a,b)=>a[5]-b[5]).map(c=>c[1]);
    let serial=0;
    for(const [child,definition] of db.selectArrays("SELECT name,sql FROM sqlite_schema WHERE type='table' AND name NOT LIKE 'sqlite_%'")){
     const childId=qid(child),fks=db.selectArrays('PRAGMA foreign_key_list('+childId+')').filter(x=>eq(x[2],name));
     const groups=[...new Set(fks.map(x=>x[0]))].map(k=>fks.filter(x=>x[0]===k).sort((a,b)=>a[1]-b[1])).filter(g=>g.length===pk.length&&g.every((x,i)=>x[4]==null||eq(x[4],pk[i])));
     if(!groups.length)continue;
     if(eq(child,name))fail('Self-referencing foreign keys need manual migration for DROP PRIMARY KEY CASCADE.');
     const ct=tokenize(definition),ci=top(ct).find(i=>ct[i].text==='('),cc=db.selectArrays('PRAGMA table_xinfo('+childId+')');
     if(ci==null||!at(ct,0,'CREATE')||!at(ct,1,'TABLE')||close(ct,ci)!==ct.length-1||has(ct,'AUTOINCREMENT')||cc.some(c=>c[6]!==0||['rowid','_rowid_','oid'].includes(c[1].toLowerCase())))fail('Complex dependent foreign keys need manual migration.');
     let removed=0;
     const cp=split(ct.slice(ci+1,-1)).flatMap(p=>{
      const j=top(p).find(i=>at(p,i,'REFERENCES')&&ident(p[i+1])&&eq(unquote(p[i+1]),name));if(j==null)return [p];
      let end=j+2,ref=pk;
      if(p[end]?.text==='('){const k=close(p,end);ref=split(p.slice(end+1,k)).map(x=>x.length===1&&ident(x[0])?unquote(x[0]):'');end=k+1;}
      if(ref.length!==pk.length||!ref.every((x,i)=>eq(x,pk[i])))return [p];
      if(end!==p.length)fail('Complex dependent foreign keys need manual migration.');
      removed++;
      if(isConstraint(p))return [];
      const cut=at(p,j-2,'CONSTRAINT')?j-2:j;
      if(cut<2)fail('Complex dependent foreign keys need manual migration.');
      return [p.slice(0,cut)];
     });
     if(removed!==groups.length)fail('Dependent foreign keys could not be matched safely.');
     let temp='__sc_oracle_cascade_'+serial++;while(db.selectValue("SELECT count(*) FROM sqlite_schema WHERE name=? COLLATE NOCASE",[temp]))temp+='_';
     const target=qid(temp),ccpk=cc.filter(c=>c[5]),alias=ccpk.length===1&&String(ccpk[0][2]).toUpperCase()==='INTEGER'&&!db.selectArrays('PRAGMA index_list('+childId+')').some(x=>x[3]==='pk');
     const list=(alias?'':'rowid, ')+cc.map(c=>qid(c[1])).join(', ');
     const ix=db.selectArrays("SELECT sql FROM sqlite_schema WHERE type='index' AND tbl_name=? COLLATE NOCASE AND sql IS NOT NULL",[child]).map(r=>r[0]);
     dependentCommands.push('CREATE TABLE '+target+' ('+cp.map(sql).join(', ')+')','INSERT INTO '+target+' ('+list+') SELECT '+list+' FROM '+childId,'DROP TABLE '+childId,'ALTER TABLE '+target+' RENAME TO '+childId,...ix);
    }
   }
   idx=parts.findIndex(p=>at(p,0,'PRIMARY')||at(p,0,'CONSTRAINT')&&at(p,2,'PRIMARY'));
   if(idx<0){const c=parts.findIndex(p=>!isConstraint(p)&&p.some((x,i)=>at(p,i,'PRIMARY')&&at(p,i+1,'KEY')));if(c>=0){const p=parts[c],j=p.findIndex((x,i)=>at(p,i,'PRIMARY')&&at(p,i+1,'KEY'));if(at(p,j-2,'CONSTRAINT')||['ASC','DESC','ON','AUTOINCREMENT'].includes(upper(p[j+2])))fail('Complex inline primary key requires manual migration.');p.splice(j,2);idx=-2}}
  }else fail('DROP supports named table constraints and simple primary keys.');
  if(idx===-1)fail('Named table-level constraint not found; inline constraints require manual migration.');
  if(idx>=0)parts.splice(idx,1);
 }
 let tmp='__sc_oracle_rebuild';while(db.selectValue("SELECT count(*) FROM sqlite_schema WHERE name=? COLLATE NOCASE",[tmp]))tmp+='_';
 const target=qid(tmp),columnList=cols.map(c=>qid(c[1])).join(', ');
 // Include the hidden rowid for ordinary tables without an INTEGER PRIMARY KEY alias.
 const alias=cols.filter(c=>c[5]);const rowidAlias=alias.length===1&&String(alias[0][2]).toUpperCase()==='INTEGER'&&!db.selectArrays('PRAGMA index_list('+id+')').some(x=>x[3]==='pk');
 const newPK=parts.some(p=>!isConstraint(p)&&p.some((x,i)=>at(p,i,'PRIMARY')&&at(p,i+1,'KEY'))&&upper(p[1])==='INTEGER');
 const copyList=newPK||rowidAlias&&!(action==='DROP'&&at(d,0,'PRIMARY'))?columnList:'rowid, '+columnList;
 const commands=[...dependentCommands,'CREATE TABLE '+target+' ('+parts.map(sql).join(', ')+')','INSERT INTO '+target+' ('+copyList+') SELECT '+copyList+' FROM '+id,'DROP TABLE '+id,'ALTER TABLE '+target+' RENAME TO '+id,...indexes];
 // SQLite's documented rebuild sequence disables enforcement outside the transaction,
 // then checks the entire database before commit and restores the original setting.
 const fk=Number(db.selectValue('PRAGMA foreign_keys'));
 db.exec('PRAGMA foreign_keys=OFF');
 try{return atomic(db,()=>{for(const cmd of commands)db.exec(cmd);if(db.selectArrays('PRAGMA foreign_key_check').length)fail('Foreign key validation failed; all changes rolled back.');if(db.selectValue('PRAGMA quick_check')!=='ok')fail('Integrity check failed; all changes rolled back.');return {changes:0,executedSql:commands.join(';\n')+';'}})}
 finally{db.exec('PRAGMA foreign_keys='+fk)}
}
