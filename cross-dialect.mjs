// Conservative query conversion. Pure planning; no database/server execution.
// A grammar gate + local round-trip comparison prevent unsupported SQL from
// being passed through from one permissive adapter to another.
import {tokenize} from './oracle-compat.mjs';
const fail=m=>{throw Error('Cross-dialect conversion: '+m+' Original SQL is unchanged.');};
const up=t=>t?.kind==='word'?t.text.toUpperCase():t?.text;
const quote=(name,to)=>to==='mysql'?'`'+name.replaceAll('`','``')+'`':'"'+name.replaceAll('"','""')+'"';
const name=t=>t.kind==='word'?t.text:t.text[0]==='['?t.text.slice(1,-1):t.text.slice(1,-1).replaceAll(t.text[0]+t.text[0],t.text[0]);
const render=t=>t.map(x=>x.text).join(' ');
const strip=s=>{const t=tokenize(s);if(t.at(-1)?.text===';')t.pop();if(t.some(x=>x.text===';'))fail('Convert one statement at a time.');return t};
const wordSet=s=>new Set(s.split(' '));
const reserved=wordSet('SELECT FROM WHERE AS DISTINCT ALL GROUP BY HAVING ORDER ASC DESC NULLS FIRST LAST LIMIT OFFSET FETCH NEXT ROW ROWS ONLY UNION INTERSECT EXCEPT MINUS JOIN INNER LEFT RIGHT FULL OUTER CROSS NATURAL ON USING AND OR NOT IN BETWEEN LIKE ESCAPE IS NULL TRUE FALSE EXISTS CASE WHEN THEN ELSE END INSERT INTO VALUES UPDATE SET DELETE CREATE TABLE ALTER ADD COLUMN DROP PRIMARY KEY FOREIGN REFERENCES UNIQUE DEFAULT CHECK CONSTRAINT WITH RECURSIVE RETURNING OUTPUT TOP PERCENT TIES CONNECT START PRIOR OVER PARTITION WINDOW FILTER COLLATE FOR LOCK OPTION USE INDEX TRIGGER MERGE TRUNCATE EXEC EXECUTE GRANT REVOKE BEGIN COMMIT ROLLBACK SAVEPOINT PRAGMA ATTACH VACUUM COPY SHOW DESCRIBE DELIMITER SQL_CALC_FOUND_ROWS STRAIGHT_JOIN REGEXP DIV XOR RLIKE DISTINCTROW LATERAL APPLY PIVOT UNPIVOT DO REPLACE IGNORE CONFLICT AUTOINCREMENT IDENTITY SERIAL ENGINE UNSIGNED GENERATED IF TEMP TEMPORARY CASCADE RESTRICT MATCH DEFERRABLE NULLIF COALESCE IFNULL NVL ISNULL');
const fn=Object.freeze({COUNT:[1,1],SUM:[1,1],AVG:[1,1],MIN:[1,1],MAX:[1,1],ABS:[1,1],ROUND:[1,2],UPPER:[1,1],LOWER:[1,1],TRIM:[1,1],LTRIM:[1,1],RTRIM:[1,1],NULLIF:[2,2],COALESCE:[2,16],IFNULL:[2,2],LENGTH:[1,1],OCTET_LENGTH:[1,1]});
class Portable {
 constructor(tokens){this.t=tokens;this.i=0;this.depth=0}
 v(i=0){return up(this.t[this.i+i])}
 take(x){if(this.v()===x){this.i++;return true}return false}
 need(x){if(!this.take(x))fail('Expected '+x+' near '+(this.v()??'end of statement')+'.')}
 enter(f){if(++this.depth>45)fail('Nesting limit exceeded.');try{return f()}finally{this.depth--}}
 isId(){let t=this.t[this.i];return t?.kind==='identifier'||t?.kind==='word'&&!reserved.has(up(t))&&/^[A-Za-z_][A-Za-z0-9_]*$/.test(t.text)}
 id(){if(!this.isId())fail('Expected an ordinary identifier near '+(this.v()??'end')+'.');this.i++}
 ids(){this.need('(');this.id();while(this.take(','))this.id();this.need(')')}
 literal(){let t=this.t[this.i];if(!t||!['number','string'].includes(t.kind)&&this.v()!=='NULL')return false;if(t.kind==='number'&&!/^(?:\d+(?:\.\d*)?|\.\d+)(?:e[+-]?\d+)?$/i.test(t.text))fail('Nondecimal literals need manual conversion.');this.i++;return true}
 expr(min=0){return this.enter(()=>{this.atom();while(true){let v=this.v(),neg=v==='NOT'&&['IN','BETWEEN','LIKE'].includes(this.v(1));if(neg)v=this.v(1);const p=({OR:1,AND:2,'=':3,'<>':3,'!=':3,'<':3,'>':3,'<=':3,'>=':3,IS:3,IN:3,BETWEEN:3,LIKE:3,'+':4,'-':4,'*':5,'/':5})[v];if(!p||p<min)break;if(neg)this.i++;this.i++;if(v==='IS'){this.take('NOT');this.need('NULL')}else if(v==='BETWEEN'){this.expr(4);this.need('AND');this.expr(4)}else if(v==='IN'){this.need('(');if(this.v()==='SELECT')this.select(true);else{this.expr();while(this.take(','))this.expr()}this.need(')')}else {this.expr(p+1);if(v==='LIKE'&&this.take('ESCAPE')){if(this.t[this.i]?.kind!=='string')fail('ESCAPE requires a literal.');this.i++}}}})}
 atom(){if(this.take('NOT')||this.take('+')||this.take('-')){this.expr(6);return}
 if(this.take('EXISTS')){this.need('(');this.select(true);this.need(')');return}
 if(this.take('(')){if(this.v()==='SELECT')this.select(true);else this.expr();this.need(')');return}
 if(this.take('CASE')){if(this.v()!=='WHEN')this.expr();this.need('WHEN');do{this.expr();this.need('THEN');this.expr()}while(this.take('WHEN'));if(this.take('ELSE'))this.expr();this.need('END');return}
 if(this.literal())return;
 if(this.t[this.i]?.kind==='word'&&this.v(1)==='('){const k=this.v(),bounds=Object.hasOwn(fn,k)?fn[k]:null;if(!bounds)fail('Function '+k+' is outside the portable subset.');this.i+=2;let n=1;if(k==='COUNT'&&this.take('*')){}else{if(['COUNT','SUM','AVG'].includes(k))this.take('DISTINCT');this.expr();while(this.take(',')){n++;this.expr()}}this.need(')');if(n<bounds[0]||n>bounds[1])fail('Unsupported '+k+' arguments.');return}
 this.id();if(this.take('.'))this.id();
 }
 item(){if(this.take('*'))return;if(this.isId()&&this.v(1)==='.'&&this.v(2)==='*'){this.i+=3;return}this.expr();if(this.take('AS'))this.id();else if(this.isId())this.id()}
 table(){if(this.take('(')){this.select(true);this.need(')');this.take('AS');this.id();return}this.id();if(this.take('AS'))this.id();else if(this.isId())this.id()}
 select(nested=false){return this.enter(()=>{this.need('SELECT');if(!this.take('DISTINCT'))this.take('ALL');this.item();while(this.take(','))this.item();if(this.take('FROM')){this.table();while(true){if(this.take(',')){this.table();continue}if(this.take('CROSS')){this.need('JOIN');this.table();continue}const join=this.v();if(['INNER','LEFT','RIGHT','FULL'].includes(join)){this.i++;this.take('OUTER');this.need('JOIN')}else if(!this.take('JOIN'))break;this.table();this.need('ON');this.expr()}}
 if(this.take('WHERE'))this.expr();if(this.take('GROUP')){this.need('BY');this.expr();while(this.take(','))this.expr()}if(this.take('HAVING'))this.expr();
 if(['UNION','INTERSECT','EXCEPT'].includes(this.v())){const k=this.v();this.i++;if(this.take('ALL')&&k!=='UNION')fail('Only UNION ALL is portable.');this.select(nested);return}
 if(this.take('ORDER')){this.need('BY');do{this.expr();if(!this.take('ASC'))this.take('DESC');if(this.take('NULLS')){if(!this.take('FIRST'))this.need('LAST')}}while(this.take(','))}
 if(this.take('LIMIT')){if(nested)fail('Nested row limits require manual conversion.');this.integer();if(this.take('OFFSET')||this.take(','))this.integer()}
 })}
 integer(){let t=this.t[this.i];if(t?.kind!=='number'||!/^\d+$/.test(t.text)||Number(t.text)>2147483647)fail('Expected a bounded nonnegative integer literal.');this.i++}
 run(){if(this.v()==='SELECT')this.select();else if(this.take('INSERT')){this.need('INTO');this.id();if(this.v()==='(')this.ids();this.need('VALUES');this.need('(');this.expr();while(this.take(','))this.expr();this.need(')');if(this.v()===',')fail('Use one VALUES row per statement for cross-dialect conversion.')}
 else if(this.take('UPDATE')){this.id();this.need('SET');do{this.id();this.need('=');this.expr()}while(this.take(','));if(this.take('WHERE'))this.expr()}
 else if(this.take('DELETE')){this.need('FROM');this.id();if(this.take('WHERE'))this.expr()}
 else fail('Only selected SELECT, INSERT, UPDATE, DELETE and simple table DDL are portable.');
 if(this.i!==this.t.length)fail('Unsupported syntax near '+this.v()+'.');}
}
// DDL uses original type declarations rather than losing precision through SQLite affinity.
function ddl(tokens,from,to){
 const p=new Portable(tokens),o=[],emit=x=>o.push(x),id=()=>{const t=p.t[p.i];p.id();emit(t.kind==='identifier'?quote(name(t),to):t.text)},take=x=>{if(p.take(x)){emit(x);return true}return false},need=x=>{p.need(x);emit(x)};
 const type=()=>{let k=p.v();p.i++;const args=[];if(p.take('(')){p.integer();args.push(Number(p.t[p.i-1].text));if(p.take(',')){p.integer();args.push(Number(p.t[p.i-1].text))}p.need(')')}
 if(['INT','INTEGER','SMALLINT','BIGINT'].includes(k)&&!args.length){emit(to==='oracle'?({BIGINT:'NUMBER(19,0)',SMALLINT:'NUMBER(5,0)'}[k]||'NUMBER(10,0)'):k);return}
 if(['NUMBER','NUMERIC','DECIMAL'].includes(k)&&args.length&&args[0]>=1&&args[0]<=38&&(args[1]??0)<=args[0]){if(k==='NUMBER'&&from!=='oracle')fail('NUMBER is an Oracle type.');emit((to==='oracle'?'NUMBER':'DECIMAL')+'('+args[0]+','+(args[1]??0)+')');return}
 if(['VARCHAR','VARCHAR2','NVARCHAR','NVARCHAR2','CHAR','NCHAR'].includes(k)&&args.length===1&&args[0]>=1&&args[0]<=2000){if(['VARCHAR2','NVARCHAR2'].includes(k)&&from!=='oracle')fail('Oracle character type in non-Oracle source.');const uni=k.startsWith('N'),fixed=k.endsWith('CHAR')&&!k.includes('VAR');emit((fixed?(uni?'NCHAR':'CHAR'):to==='oracle'?(uni?'NVARCHAR2':'VARCHAR2'):to==='sqlserver'&&uni?'NVARCHAR':'VARCHAR')+'('+args[0]+')');return}
 fail('Type '+k+' requires manual conversion; use bounded integer, DECIMAL/NUMBER or character types.');};
 const columns=()=>{need('(');id();while(take(','))id();need(')')};
 const col=()=>{id();type();while(true){if(take('NOT'))need('NULL');else if(take('NULL')||take('UNIQUE')){}else if(take('PRIMARY'))need('KEY');else if(take('DEFAULT')){const neg=p.take('-');if(neg)emit('-');const t=p.t[p.i];if(neg&&t?.kind!=='number')fail('Negative default requires a number.');if(!p.literal())fail('Only literal defaults are supported.');emit(t.text)}else if(take('REFERENCES')){id();columns()}else if(take('CHECK')){need('(');const a=p.i;p.expr();if(p.t.slice(a,p.i).some((x,i,ts)=>x.kind==='identifier'||['SELECT','EXISTS'].includes(up(x))||x.kind==='word'&&ts[i+1]?.text==='('))fail('CHECK expressions must use ordinary unquoted column names and comparisons.');emit(render(p.t.slice(a,p.i)));need(')')}else break}};
 if(take('CREATE')){need('TABLE');id();need('(');do{if(take('CONSTRAINT'))id();if(take('PRIMARY')){need('KEY');columns()}else if(take('UNIQUE'))columns();else if(take('FOREIGN')){need('KEY');columns();need('REFERENCES');id();columns()}else if(take('CHECK')){need('(');const a=p.i;p.expr();if(p.t.slice(a,p.i).some((x,i,ts)=>x.kind==='identifier'||['SELECT','EXISTS'].includes(up(x))||x.kind==='word'&&ts[i+1]?.text==='('))fail('CHECK expressions must use ordinary unquoted column names and comparisons.');emit(render(p.t.slice(a,p.i)));need(')')}else col()}while(take(','));need(')')}
 else if(take('ALTER')){need('TABLE');id();if(take('ADD')){p.take('COLUMN');if(!['oracle','sqlserver'].includes(to))emit('COLUMN');col()}else if(take('DROP')){need('COLUMN');id()}else fail('Only ALTER TABLE ADD/DROP COLUMN are supported.')}
 else if(take('DROP')){need('TABLE');id()}else fail('Only CREATE TABLE, ALTER TABLE ADD/DROP COLUMN and DROP TABLE are portable DDL.');
 if(p.i!==tokens.length)fail('Table attributes, identity columns and complex DDL require manual conversion.');
 return o.join(' ')+';';
}
function normalizePivot(sql,from,to,original,{comparison=false}={}){
 let t=strip(sql);
 // Both local DUAL adapters produce a one-row derived source. Discard it only
 // for a sole scalar SELECT that does not depend on the DUMMY column or *.
 const dual=t.findIndex((x,i)=>up(x)==='FROM'&&t[i+1]?.text==='('&&up(t[i+2])==='SELECT'&&((t[i+3]?.text==="'X'"&&up(t[i+4])==='AS'&&up(t[i+5])==='DUMMY')||(t[i+3]?.text==='1'&&up(t[i+4])==='AS'&&up(t[i+5])==='_MYSQL_DUAL'))&&t[i+6]?.text===')');
 if(dual>=0&&up(t[0])==='SELECT'&&!t.slice(0,dual).some(x=>x.text==='*'||['DUMMY','_MYSQL_DUAL'].includes(up(x)))&&!t.slice(dual+7).some(x=>['DUMMY','_MYSQL_DUAL'].includes(up(x))||x.kind==='identifier'&&['DUMMY','_MYSQL_DUAL'].includes(name(x).toUpperCase()))&&(dual+7===t.length||['WHERE','ORDER','LIMIT','GROUP','HAVING'].includes(up(t[dual+7]))))t.splice(dual,7);
 // PostgreSQL adds explicit null order for its local execution. MySQL and T-SQL
 // cannot express NULLS FIRST/LAST. Implicit defaults may differ; explicit
 // directives are rejected rather than silently dropped.
 if(['mysql','sqlserver'].includes(to)&&from==='postgresql'&&!strip(original).some(x=>up(x)==='NULLS'))t=t.filter((x,i)=>up(x)!=='NULLS'&&!(i&&up(t[i-1])==='NULLS'));
 if(t.some(x=>up(x)==='NULLS')&&['mysql','sqlserver'].includes(to))fail('Target does not support explicit NULLS FIRST/LAST; rewrite ORDER BY manually.');
 if(to==='mysql'&&t.some(x=>up(x)==='FULL'))fail('MySQL does not support FULL OUTER JOIN.');
 if(to==='sqlserver'&&t.some(x=>up(x)==='LENGTH'||up(x)==='OCTET_LENGTH'))fail('SQL Server length semantics need manual conversion.');
 if(to==='oracle'&&t.some(x=>up(x)==='OCTET_LENGTH'))fail('Byte length needs manual Oracle conversion.');
 // Do not export unrecognized local helper calls or variable placeholders.
 new Portable(t).run();
 return t;
}
function signature(t){return t.filter((x,i)=>!(up(x)==='NULLS'||i&&up(t[i-1])==='NULLS')).map((x,i)=>x.kind==='identifier'?'ID:'+name(x):x.kind==='word'?(['IFNULL','COALESCE'].includes(up(x))&&t[i+1]?.text==='('? 'COALESCE':up(x)):x.text).join('|')}
const disclaimer='Preview only. Local round-trip checks do not prove remote-server equivalence. Review types, NULL/empty-string behavior, collation, case, numeric precision, ordering and transaction semantics.';
function checkSource(sql,adapter,from,context){const a=adapter.toSQLite(sql,{...context,dialect:from});if(!['native','translated'].includes(a.kind))fail('This statement needs local database safeguards or emulated functions; no portable SQL is available.');return a;}
export function crossConvert(original,{from,to,source,target,context={}}){
 const t=strip(original);if(!t.length)return {kind:'native',sql:original,notes:[],report:{from,to,level:'native',route:[from,to]}};
 const a=checkSource(original,source,from,context);let out,notes=[...a.notes];
 if(['CREATE','ALTER','DROP'].includes(up(t[0]))){out=ddl(t,from,to);checkSource(out,target,to,context);notes.push('Original bounded type declarations retained; target constraints, character semantics and type enforcement can differ.');}
 else{
  const pivot=normalizePivot(a.sql,from,to,original);
  const b=target.fromSQLite(render(pivot)+';',context);if(!['native','translated'].includes(b.kind))fail('Target adapter requires a nonportable operation.');
  let dest=strip(b.sql);
  // The reverse adapter leaves some native identifiers untouched. Quote using
  // the target convention, and preserve Unicode SQL Server literals.
  dest=dest.flatMap(x=>x.kind==='identifier'?[{...x,text:quote(name(x),to)}]:to==='sqlserver'&&x.kind==='string'&&/[^\x00-\x7f]/.test(x.text)?[{kind:'word',text:'N'},{...x}]:[x]);
  out=dest.map((x,i)=>i&&dest[i-1]?.kind==='word'&&dest[i-1]?.text==='N'&&x.kind==='string'?x.text:' '+x.text).join('').trim()+';';
  // Oracle's traditional syntax needs FROM in each SELECT; do not claim portability for bare nested/set SELECTs.
  if(to==='oracle'){const q=strip(out);let depth=0;for(let i=0;i<q.length;i++){if(q[i].text==='(')depth++;if(q[i].text===')')depth--;if(up(q[i])!=='SELECT')continue;let d=depth,found=false;for(let j=i+1;j<q.length;j++){if(q[j].text==='(')d++;else if(q[j].text===')')d--;if(d<depth||d===depth&&['UNION','INTERSECT','MINUS','EXCEPT'].includes(up(q[j])))break;if(d===depth&&up(q[j])==='FROM'){found=true;break}}if(!found)fail('Oracle requires a source table for this nested or set SELECT; add FROM DUAL explicitly.');}}
  if(to==='sqlserver'){const q=strip(out);for(let i=0;i<q.length-1;i++)if(up(q[i])==='ROUND'&&q[i+1].text==='('){let d=1,comma=false;for(let j=i+2;j<q.length&&d;j++){if(q[j].text==='(')d++;else if(q[j].text===')')d--;else if(d===1&&q[j].text===',')comma=true}if(!comma)fail('SQL Server ROUND requires an explicit scale, e.g. ROUND(value,0).');}}
  const back=checkSource(out,target,to,context);
  const backPivot=normalizePivot(back.sql,to,to,out,{comparison:true});
  // Table AS is optional in SQLite; Oracle removes it. Normalize only AS
  // following a direct table reference; column aliases remain intact.
  const canonical=x=>signature(x.filter((v,i)=>!(up(v)==='AS'&&i>1&&['FROM','JOIN'].includes(up(x[i-2])))));
  if(canonical(pivot)!==canonical(backPivot))fail('Target did not round-trip to the same supported local SQL; manual conversion required.');
  notes.push(...b.notes);
 }
 notes.push(disclaimer);return {kind:out===original?'native':'translated',sql:out,notes:[...new Set(notes)],report:{from,to,level:'partial',route:['CREATE','ALTER','DROP'].includes(up(t[0]))?[from,to]:[from,'sqlite',to]}};
}
