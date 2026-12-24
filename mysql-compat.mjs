// Bounded MySQL 8 educational adapter. No server or network dependency.
import {tokenize,planSql as oraclePlan} from './oracle-compat.mjs';
const fail=m=>{throw Error('MySQL compatibility: '+m)};
const up=t=>t?.kind==='word'?t.text.toUpperCase():t?.text;
const at=(t,i,w)=>t[i]?.kind==='word'&&up(t[i])===w;
const has=(t,w)=>t.some((_,i)=>at(t,i,w));
const s=t=>t.map(x=>x.text).join(' ');
const ident=t=>['word','identifier'].includes(t?.kind);
const lit=v=>"'"+v.replaceAll("'","''")+"'";
const ends=t=>t.at(-1)?.text===';'?t.slice(0,-1):t;
function close(t,i){let d=0;for(let j=i;j<t.length;j++){if(t[j].text==='(')d++;if(t[j].text===')'&&!--d)return j}fail('Unbalanced parentheses.')}
function top(t){let d=0;return t.flatMap((x,i)=>{if(x.text===')')d--;const a=d===0?[i]:[];if(x.text==='(')d++;if(d<0)fail('Unbalanced parentheses.');return a})}
function split(t){let p=0;const a=[];for(const i of top(t))if(t[i].text===','){a.push(t.slice(p,i));p=i+1}a.push(t.slice(p));return a}
const call=(t,i)=>t[i]?.kind==='word'&&t[i+1]?.text==='('&&t[i-1]?.text!=='.';
const names=new Set(['CHAR_LENGTH','CHARACTER_LENGTH','LCASE','UCASE','IF','NOW','CURDATE','CURTIME','UTC_TIMESTAMP','DATE_FORMAT','DATEDIFF','DATE_ADD','DATE_SUB','ADDDATE','SUBDATE','LOCATE','TRUNCATE','LEFT','RIGHT']);
export function mysqlClues(t){
 const head=up(t[0]);
 return head==='SHOW'||head==='START'&&at(t,1,'TRANSACTION')||head==='INSERT'&&at(t,1,'IGNORE')||
  head==='CREATE'&&at(t,1,'TABLE')&&(has(t,'AUTO_INCREMENT')||has(t,'ENGINE')&&t.some((x,i)=>at(t,i,'ENGINE')&&t[i+1]?.text==='='))||
  t.some((x,i)=>at(t,i,'ON')&&at(t,i+1,'DUPLICATE')&&at(t,i+2,'KEY')||call(t,i)&&names.has(up(x))&&up(x)!=='DATEDIFF'&&!(up(x)==='LEFT'||up(x)==='RIGHT')&&!(up(x)==='TRUNCATE'&&i===0));
}
// SQL modes and executable comments can change meaning or statement boundaries.
export function validateMySQLLexical(input){
 for(let i=0;i<input.length;i++){
  const c=input[i],n=input[i+1];
  if(c==='-'&&n==='-'){if(!/\s/.test(input[i+2]||''))fail('MySQL -- comments must be followed by whitespace.');while(i<input.length&&input[i]!=='\n')i++;continue}
  if(c==='/'&&n==='*'){if(['!','+'].includes(input[i+2]))fail('Executable comments and optimizer hints are not supported.');const j=input.indexOf('*/',i+2);if(j<0)fail('Unclosed comment.');i=j+1;continue}
  if(c==='#'||c==='"'||c==='['||c==='\\')fail('Use single-quoted strings, backtick identifiers and standard SQL comments; SQL-mode-dependent quoting is not supported.');
  if(c==="'"||c.charCodeAt(0)===96){const q=c;let ok=false;while(++i<input.length){if(input[i]==='\\')fail('Backslash escapes depend on SQL mode; use doubled quotes instead.');if(input[i]===q){if(input[i+1]===q){i++;continue}ok=true;break}}if(!ok)fail('Unclosed SQL quote.');}
 }
}
const native=sql=>({kind:'native',sql,notes:[]});
const translated=(sql,notes)=>({kind:'translated',sql,notes:[...new Set(notes)],dialect:'mysql'});
const integer=new Set(['TINYINT','SMALLINT','MEDIUMINT','INT','INTEGER','BIGINT']);
function tableDDL(t,notes){
 const i=top(t).find(i=>t[i].text==='(');if(i===undefined)fail('Only CREATE TABLE with explicit columns is supported.');
 const j=close(t,i),tail=t.slice(j+1),parts=split(t.slice(i+1,j));
 const auto=parts.filter(p=>has(p,'AUTO_INCREMENT'));
 if(auto.length>1)fail('Only one AUTO_INCREMENT column is supported.');
 let mapped=parts;
 if(auto.length){
  const p=auto[0],name=p[0]?.text,dt=up(p[1]);if(!ident(p[0])||!integer.has(dt))fail('AUTO_INCREMENT requires an integer column.');
  const inline=p.some((_,i)=>at(p,i,'PRIMARY')&&at(p,i+1,'KEY'));
  const pk=parts.find(a=>at(a,0,'PRIMARY')&&at(a,1,'KEY'));
  const match=pk?.length===5&&pk[3].text.toUpperCase()===name.toUpperCase();
  if(!inline&&!match||inline&&pk)fail('AUTO_INCREMENT requires a single-column PRIMARY KEY.');
  let pos=2;if(p[pos]?.text==='(')pos=close(p,pos)+1;
  let rest=p.slice(pos).filter((a,i,b)=>!at(b,i,'AUTO_INCREMENT')&&!at(b,i,'PRIMARY')&&!(at(b,i,'KEY')&&at(b,i-1,'PRIMARY')));
  // Only harmless NULL flags after the integer type; no custom defaults.
  if(rest.length&&s(rest).toUpperCase()!=='NOT NULL')fail('Unsupported AUTO_INCREMENT attributes.');
  mapped=parts.filter(x=>x!==pk).map(x=>x===p?tokenize(name+' INTEGER PRIMARY KEY AUTOINCREMENT'):x);
  notes.push('AUTO_INCREMENT uses SQLite rowid allocation; zero, gaps and generated ID behavior can differ.');
 }
 if(tail.length){
  const tailSQL=s(tail).replace(/\s*=\s*/g,'=');
  if(!/^(?:(?:ENGINE=INNODB|DEFAULT CHARSET=UTF8MB4|DEFAULT CHARACTER SET=UTF8MB4)(?:\s+|$))+$/i.test(tailSQL))fail('Unsupported table options (only InnoDB and utf8mb4 declarations are recognized).');
  notes.push('Storage engine and charset declarations are local compatibility metadata only.');
 }
 for(const p of mapped)if(p.some(x=>x.kind==='word'&&['UNSIGNED','ZEROFILL','ENUM','SET','COLLATE','CHARACTER','AUTO_INCREMENT','COMMENT','FULLTEXT','SPATIAL','GENERATED','ON'].includes(up(x))))fail('Unsupported MySQL column/table attribute.');
 if(mapped.some(p=>ident(p[0])&&['INT','INTEGER','BIGINT','SMALLINT','TINYINT','MEDIUMINT','VARCHAR','CHAR','DECIMAL','NUMERIC','FLOAT','DOUBLE','DATE','DATETIME','TIMESTAMP','TEXT','BLOB','BOOLEAN'].includes(up(p[1]))))notes.push('Local SQLite affinity: MySQL lengths, numeric precision, collations and date validation are not enforced.');
 return s(t.slice(0,i+1))+' '+mapped.map(s).join(', ')+' )';
}
function functions(t,notes,depth=0){
 if(depth>40)fail('Function nesting limit exceeded.');
 const out=[];
 for(let i=0;i<t.length;i++){
  if(!call(t,i)){out.push(t[i].text);continue}
  const name=up(t[i]);
  if(!['CONCAT','CHAR_LENGTH','CHARACTER_LENGTH','LENGTH','LCASE','UCASE','IF','NOW','CURDATE','CURTIME','UTC_TIMESTAMP','DATEDIFF','DATE_FORMAT','LEFT','RIGHT','DATE_ADD','DATE_SUB','ADDDATE','SUBDATE','LOCATE','TRUNCATE'].includes(name)){out.push(t[i].text);continue}
  const j=close(t,i+1),raw=t.slice(i+2,j),a=raw.length?split(raw).map(p=>functions(p,notes,depth+1)):[];
  const n=k=>{if(a.length!==k||a.some(x=>!x.trim()))fail(name+' requires '+k+' argument(s).')};
  let v;
  if(name==='CONCAT'){if(!a.length)fail('CONCAT needs at least one argument.');v='('+a.map(x=>'CAST(('+x+') AS TEXT)').join(' || ')+')'}
  else if(['CHAR_LENGTH','CHARACTER_LENGTH','LENGTH','LCASE','UCASE'].includes(name)){n(1);v=({CHAR_LENGTH:'LENGTH',CHARACTER_LENGTH:'LENGTH',LENGTH:'OCTET_LENGTH',LCASE:'LOWER',UCASE:'UPPER'})[name]+'('+a[0]+')'}
  else if(name==='IF'){n(3);v='(CASE WHEN '+a[0]+' THEN '+a[1]+' ELSE '+a[2]+' END)'}
  else if(['NOW','CURDATE','CURTIME','UTC_TIMESTAMP'].includes(name)){n(0);v=({NOW:'CURRENT_TIMESTAMP',CURDATE:'CURRENT_DATE',CURTIME:'CURRENT_TIME',UTC_TIMESTAMP:'CURRENT_TIMESTAMP'})[name];notes.push('Local timestamps are UTC; MySQL session time zones are not simulated.')}
  else if(name==='DATEDIFF'){n(2);v='CAST(JULIANDAY(DATE('+a[0]+'))-JULIANDAY(DATE('+a[1]+')) AS INTEGER)'}
  else if(name==='DATE_FORMAT'){n(2);const p=split(raw)[1];if(p.length!==1||p[0].kind!=='string')fail('DATE_FORMAT requires a literal supported format.');let fmt=p[0].text.slice(1,-1).replaceAll("''","'"),map={Y:'Y',m:'m',d:'d',H:'H',i:'M',s:'S',S:'S',T:'T',j:'j',w:'w','%':'%'};fmt=fmt.replace(/%./g,x=>{if(!Object.hasOwn(map,x[1]))fail('Unsupported DATE_FORMAT specifier '+x);return '%'+map[x[1]]});if(/(^|[^%])%$/.test(fmt))fail('Incomplete DATE_FORMAT specifier.');v='STRFTIME('+lit(fmt)+', '+a[0]+')'}
  else if(name==='LEFT'||name==='RIGHT'){n(2);v=name==='LEFT'?'SUBSTR('+a[0]+',1,CASE WHEN '+a[1]+'<0 THEN 0 ELSE '+a[1]+' END)':'(CASE WHEN '+a[0]+' IS NULL OR '+a[1]+' IS NULL THEN NULL WHEN '+a[1]+'<=0 THEN '+lit('')+' ELSE SUBSTR('+a[0]+',-('+a[1]+')) END)';notes.push('LEFT/RIGHT use SQLite text indexing; binary and collation semantics can differ.')}
  else if(name==='LOCATE'){n(2);v='INSTR('+a[1]+', '+a[0]+')';notes.push('LOCATE uses SQLite case-sensitive text search.')}
  else if(name==='TRUNCATE'){n(2);if(!/^[0-9]$/.test(a[1]))fail('Numeric TRUNCATE supports a literal scale from 0 to 9.');const k=10**Number(a[1]);v='(CAST(('+a[0]+') * '+k+' AS INTEGER) / '+k+'.0)';notes.push('Numeric truncation uses SQLite numeric range and floating-point arithmetic.')}
  else {n(2);const p=split(raw)[1],m=s(p).match(/^INTERVAL (- ?)?(\d+) (DAY|MONTH|YEAR|HOUR|MINUTE|SECOND)$/i);if(!m)fail('Supported date intervals are literal integer DAY, MONTH, YEAR, HOUR, MINUTE or SECOND.');const value=Number(m[2])*(m[1]?-1:1)*(['DATE_SUB','SUBDATE'].includes(name)?-1:1),unit=m[3].toLowerCase();if(!Number.isSafeInteger(value)||Math.abs(value)>100000)fail('Interval out of range.');v='DATETIME('+a[0]+', '+lit(value+' '+unit)+(unit==='month'||unit==='year'?", 'floor'":'')+')';notes.push('Date arithmetic returns a local ISO datetime; MySQL date-only result typing is not simulated.')}
  notes.push(name+' translated to SQLite expression.');out.push(v);i=j;
 }
 return out.join(' ');
}
export function mysqlToSQLite(original){
 validateMySQLLexical(original);
 const all=tokenize(original),t=ends(all),head=up(t[0]),notes=[];
 if(!t.length)return native(original);
 if(t.some(x=>x.text===';'))fail('Plan one statement at a time.');
 if(t.some(x=>['||','&&','&','@',':=','!'].includes(x.text)||x.kind==='parameter'))fail('SQL-mode-specific operators and session variables are not supported.');
 if(t.some((_,i)=>at(t,i,'ON')&&at(t,i+1,'DUPLICATE')&&at(t,i+2,'KEY')))fail('ON DUPLICATE KEY UPDATE is not yet verified; use a separate INSERT or UPDATE.');
 if(has(t,'FULL')&&has(t,'JOIN'))fail('MySQL does not implement FULL OUTER JOIN.');
 if(['USE','SET','GRANT','REVOKE','CALL','DELIMITER','LOAD','LOCK','UNLOCK','HANDLER','PREPARE','EXECUTE','DEALLOCATE','ATTACH','DETACH','PRAGMA','VACUUM'].includes(head))fail('Server/session administration and stored routines are not supported.');
 if(['CREATE','DROP','ALTER'].includes(head)&&['DATABASE','SCHEMA','USER','PROCEDURE','FUNCTION','TRIGGER','EVENT','SERVER','ROLE'].some(x=>at(t,1,x)))fail('Server database objects are not supported.');
 if(head==='TRUNCATE'&&t.length>1&&t[1].text!=='('){const name=at(t,1,'TABLE')?t[2]:t[1];if(!ident(name)||t.length!==(at(t,1,'TABLE')?3:2))fail('Only TRUNCATE TABLE name is supported.');const p=oraclePlan('TRUNCATE TABLE '+name.text+';',{dialect:'oracle'});return {...p,dialect:'mysql',notes:['Local guarded truncate; MySQL implicit COMMIT and identity semantics can differ.',...p.notes]}}
 if(head==='SHOW'||head==='DESCRIBE'||head==='DESC'){
  let query;
  if(head==='SHOW'&&at(t,1,'TABLES')&&t.length===2)query="SELECT name AS Tables_in_local FROM sqlite_schema WHERE type='table' AND name NOT LIKE 'sqlite_%' ORDER BY name";
  else {const id=head==='SHOW'&&at(t,1,'COLUMNS')&&at(t,2,'FROM')&&t.length===4?t[3]:['DESC','DESCRIBE'].includes(head)&&t.length===2?t[1]:null;if(!ident(id))fail('Supported metadata: SHOW TABLES, SHOW COLUMNS FROM table, DESCRIBE table.');query='PRAGMA table_info('+id.text+')'}
  return translated(query+';',['Local SQLite metadata, not a MySQL server catalog.']);
 }
 if(head==='START'&&at(t,1,'TRANSACTION')&&t.length===2)return translated('BEGIN TRANSACTION;',['Starts a local SQLite transaction.']);
 if(head==='CREATE'&&at(t,1,'TABLE')){const q=tableDDL(t,notes);return translated(q+';',notes.length?notes:['Local SQLite CREATE TABLE.'])}
 if(head==='ALTER'&&has(t,'MODIFY'))fail('ALTER TABLE MODIFY in MySQL requires a verified rebuild plan; use supported ADD/DROP COLUMN.');
 if(['UPDATE','DELETE'].includes(head)&&(has(t,'LIMIT')||has(t,'JOIN')||has(t,'ORDER')))fail('Ordered, limited or joined writes are not supported.');
 if(head==='INSERT'&&has(t,'SET'))fail('INSERT SET is not supported.');
 if(head==='INSERT'&&at(t,1,'IGNORE')){t.splice(1,1,...tokenize('OR IGNORE'));notes.push('INSERT IGNORE uses SQLite OR IGNORE; error and constraint handling differ. Foreign-key errors still stop execution.')}
 if(head==='REPLACE'){notes.push('REPLACE uses SQLite replacement semantics; foreign-key effects, triggers and generated keys can differ.')}
 // Detect unsupported common MySQL syntax before native fallback.
 if(has(t,'DELIMITER')||has(t,'SQL_CALC_FOUND_ROWS')||has(t,'STRAIGHT_JOIN')||has(t,'REGEXP')||has(t,'DIV')||has(t,'XOR')||has(t,'RLIKE'))fail('This MySQL-specific construct is not yet supported.');
 for(let i=0;i<t.length-1;i++){if(at(t,i,'FROM')&&at(t,i+1,'DUAL')&&t[i+2]?.text!=='.'){t.splice(i+1,1,...tokenize('(SELECT 1 AS _mysql_dual)'));notes.push('MySQL DUAL is represented by a local one-row source.');}}
 const q=functions(t,notes);
 if(!notes.length)return native(original);
 return translated(q+(all.at(-1)?.text===';'?';':''),notes);
}
export function sqliteToMySQL(original){
 const all=tokenize(original),t=ends(all),head=up(t[0]),notes=[];
 if(!t.length)return native(original);
 if(['PRAGMA','ATTACH','DETACH','VACUUM','EXPLAIN'].includes(head)||t.some(x=>x.text==='||'||x.text==='[')||has(t,'AUTOINCREMENT')||has(t,'CONFLICT')||has(t,'STRICT')||has(t,'ROWID')||has(t,'RETURNING'))fail('SQLite-specific construct has no verified MySQL conversion.');
 if(t.some((x,i)=>call(t,i)&&['SQLITE_VERSION','LAST_INSERT_ROWID','STRFTIME','JULIANDAY','PRINTF','IIF','GROUP_CONCAT'].includes(up(x))))fail('SQLite-specific function has no verified MySQL conversion.');
 if(head==='INSERT'&&at(t,1,'OR')&&at(t,2,'IGNORE')){t.splice(1,2,...tokenize('IGNORE'));notes.push('Conflict handling differs between MySQL and SQLite.')}
 else if(head==='INSERT'&&at(t,1,'OR')&&at(t,2,'REPLACE')){t.splice(0,3,...tokenize('REPLACE'));notes.push('Replacement semantics can differ.')}
 else if(head==='INSERT'&&at(t,1,'OR'))fail('Unsupported SQLite conflict resolution.');
 for(let i=0;i<t.length;i++){
  if(call(t,i)&&['LENGTH','OCTET_LENGTH'].includes(up(t[i]))){t[i]={...t[i],text:up(t[i])==='LENGTH'?'CHAR_LENGTH':'LENGTH'};notes.push('Mapped string length function.')}
  if(t[i].kind==='identifier'&&t[i].text[0]==='"'){const name=t[i].text.slice(1,-1).replaceAll('""','"'),tick=String.fromCharCode(96);t[i]={...t[i],text:tick+name.replaceAll(tick,tick+tick)+tick};notes.push('Converted quoted identifier.')}
  if(t[i].kind==='identifier'&&t[i].text[0]==='[')fail('Bracket identifiers require manual conversion.');
 }
 return notes.length?translated(s(t)+(all.at(-1)?.text===';'?';':''),notes):native(original);
}
