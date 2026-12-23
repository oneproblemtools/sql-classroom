import {looksLikePLSQL,runPLSQL} from './plsql-education.mjs';
import {validateHierarchy,applySequence} from './oracle-advanced.mjs';
import {planSql,planConversion,applyPlan,DIALECTS,tokenize,mysqlClues,validateMySQLLexical,postgresClues,validatePostgresLexical,sqlserverClues,validateSqlServerLexical} from './universal-compat.mjs';
import {registerOracleFunctions} from './oracle-functions.mjs';
// SQLite WASM adapter. No network database, no SQL simulation.
const MAX_ROWS=500, MAX_FILE=16*1024*1024, MAX_SQL=250000;
const enc=new TextEncoder();
export const quoteId=s=>'"'+s.replaceAll('"','""')+'"';
export function literal(v){if(v===null)return 'NULL';if(typeof v==='bigint'||typeof v==='number')return Number.isFinite(v)||typeof v==='bigint'?String(v):v>0?'9e999':'-9e999';if(v instanceof Uint8Array)return "X'"+Array.from(v,x=>x.toString(16).padStart(2,'0')).join('')+"'";if(v.includes('\0'))return "CAST(X'"+Array.from(enc.encode(v),x=>x.toString(16).padStart(2,'0')).join('')+"' AS TEXT)";return "'"+v.replaceAll("'","''")+"'";}
export function cell(v){if(typeof v==='bigint')return String(v);if(v instanceof Uint8Array)return `BLOB (${v.length} bytes): `+Array.from(v.slice(0,32),x=>x.toString(16).padStart(2,'0')).join('');if(typeof v==='number'&&!Number.isFinite(v))return String(v);if(typeof v==='string'&&v.length>4000)return v.slice(0,4000)+'… [truncated]';return v;}
export function* statements(sql,complete){let start=0;for(let i=0;i<sql.length;i++)if(sql[i]===';'&&complete(sql.slice(start,i+1))){yield sql.slice(start,i+1);start=i+1;}if(sql.slice(start).trim())yield sql.slice(start);}
const empty=sql=>!sql.replace(/--[^\n]*|\/\*[\s\S]*?\*\//g,'').replaceAll(';','').trim();
export class Engine{
 constructor(sqlite,base,store){this.s=sqlite;this.c=sqlite.capi;this.base=base;this.store=store;this.db=null;this.meta={name:'College workspace',history:[],dark:false,snapshot:null};}
 async init(){const saved=await this.store.read();if(saved){this.meta=saved.meta;this.db=this.open(saved.bytes);}else{if(this.store.catalog&&this.store.catalog().active!=='legacy')throw Error('Database record missing. No replacement created.');this.db=this.open(this.base);await this.save();}return this.state();}
 open(bytes){const db=new this.s.oo1.DB();const c=this.c;try{registerOracleFunctions(db);if(bytes){if(bytes.length>MAX_FILE||new TextDecoder().decode(bytes.slice(0,16))!=='SQLite format 3\0')throw Error('Choose a valid SQLite database (maximum 16 MB).');const p=this.s.wasm.allocFromTypedArray(bytes);db.checkRc(c.sqlite3_deserialize(db.pointer,'main',p,bytes.length,bytes.length,c.SQLITE_DESERIALIZE_FREEONCLOSE|c.SQLITE_DESERIALIZE_RESIZEABLE));}db.exec('PRAGMA trusted_schema=OFF; PRAGMA foreign_keys=ON;');const pageSize=db.selectValue('PRAGMA page_size;');db.exec('PRAGMA max_page_count='+Math.floor(MAX_FILE/pageSize));c.sqlite3_limit(db.pointer,c.SQLITE_LIMIT_LENGTH,4*1024*1024);c.sqlite3_limit(db.pointer,c.SQLITE_LIMIT_SQL_LENGTH,MAX_SQL);db.checkRc(c.sqlite3_set_authorizer(db.pointer,(_ctx,action,a,b)=>{if(action===c.SQLITE_ATTACH||action===c.SQLITE_DETACH)return c.SQLITE_DENY;if(action===c.SQLITE_FUNCTION&&['load_extension','readfile','writefile','edit','fts3_tokenizer'].includes((b||a||'').toLowerCase()))return c.SQLITE_DENY;if(action===c.SQLITE_PRAGMA){const n=(a||'').toLowerCase();if(!['page_count','table_info','table_xinfo','foreign_key_list','index_list','index_info','index_xinfo','foreign_keys','foreign_key_check','integrity_check','quick_check','database_list','user_version','schema_version','compile_options','encoding','table_list','recursive_triggers','defer_foreign_keys'].includes(n))return c.SQLITE_DENY;if(['user_version','schema_version','encoding'].includes(n)&&b!=null)return c.SQLITE_DENY;}return c.SQLITE_OK;},0));if(db.selectValue('PRAGMA quick_check;')!=='ok')throw Error('Database integrity check failed.');return db;}catch(e){db.close();throw e;}}
 transaction(){return !this.c.sqlite3_get_autocommit(this.db.pointer);}
 committed(){if(this.transaction())throw Error('A transaction is open. COMMIT or ROLLBACK first.');}
 bytes(){this.committed();const b=this.c.sqlite3_js_db_export(this.db.pointer);if(b.length>MAX_FILE)throw Error('Database exceeds the 16 MB classroom limit.');return b;}
 async save(){if(!this.transaction())await this.store.write({bytes:this.bytes(),meta:this.meta});}
 state(){const catalog=this.store.catalog?.();return {workspaceId:catalog?.active||'legacy',libraryEpoch:catalog?.epoch||'initial',name:this.meta.name,version:this.c.sqlite3_libversion(),transaction:this.transaction(),objects:this.db.selectObjects("SELECT name,type,sql FROM sqlite_schema WHERE type IN ('table','view') AND name NOT LIKE 'sqlite_%' ORDER BY type,name").map((o,i)=>{let columns=[];if(i<200){try{columns=this.db.selectArrays('PRAGMA table_xinfo('+quoteId(o.name)+')').slice(0,256).filter(c=>c[6]!==1).map(c=>({name:c[1],type:c[2]}))}catch{}}return {...o,columns}}),canUndo:!!this.meta.snapshot,history:this.meta.history,dark:this.meta.dark};}
 previewDialect(source,{from='auto',to='sqlite',strict=false}={}){
  if(typeof source!=='string'||source.length>MAX_SQL)throw Error('SQL exceeds 250,000 characters.');
  if(!DIALECTS.includes(from)||to==='auto'||!DIALECTS.includes(to))throw Error('Invalid conversion dialect.');
  if(from==='mysql')validateMySQLLexical(source);if(from==='postgresql'||from==='auto')validatePostgresLexical(source,{auto:from==='auto'});if(from==='sqlserver')validateSqlServerLexical(source);
  const objects=this.state().objects,ctx={dialect:from==='oracle'?'oracle':'auto',hasObject:n=>objects.some(o=>o.name.toUpperCase()===n.toUpperCase()),hasColumn:n=>objects.some(o=>o.columns.some(c=>c.name.toUpperCase()===n.toUpperCase()))};
  const parts=[],notes=new Set(),report=[];let count=0,consumed=0;
  for(const stmt of statements(source,x=>this.c.sqlite3_complete(x))){
   consumed+=stmt.length;const tokens=tokenize(stmt);if(!tokens.length||tokens.every(t=>t.text===';')){parts.push(stmt);continue;}
   const plan=planConversion(stmt,{...ctx,from,to,strict});
   if(plan.report)report.push({statement:report.length+1,...plan.report});
   plan.notes.forEach(n=>notes.add(n));
   if(plan.kind==='native'){parts.push(stmt);continue;}
   if(tokens[0]?.text.toUpperCase()==='WITH'&&tokens.some(t=>t.kind==='word'&&['DUAL','SYSDATE'].includes(t.text.toUpperCase())))throw Error('CTE references to DUAL or SYSDATE can be ambiguous. Use Auto mode to run this statement or rewrite it manually.');

   if(plan.kind==='emulated-function')throw Error('This statement uses local Oracle functions rather than portable SQLite SQL. Run in Oracle compatibility mode.');
   if(plan.kind!=='translated')throw Error('This statement needs guarded compatibility execution with database safeguards. Editor conversion was cancelled; original SQL is unchanged.');
   // Retain surrounding comments/whitespace. Refuse rewriting comments embedded in a changed statement.
   const first=tokens[0],last=tokens.at(-1);
   for(let i=1;i<tokens.length;i++)if(stmt.slice(tokens[i-1].end,tokens[i].start).trim())throw Error('A converted statement contains an inline SQL comment. Move the comment above the statement and retry. Original SQL is unchanged.');
   parts.push(stmt.slice(0,first.start)+plan.sql+stmt.slice(last.end));count++;plan.notes.forEach(n=>notes.add(n));
  }
  const result=parts.join('')+source.slice(consumed);
  if(result.length>MAX_SQL)throw Error('Converted SQL exceeds the editor limit.');
  if(strict||from!=='sqlite'&&to!=='sqlite'){if(to==='mysql')validateMySQLLexical(result);if(to==='postgresql')validatePostgresLexical(result);if(to==='sqlserver')validateSqlServerLexical(result);}
  return {sql:count?result:source,count,notes:[...notes],report};
 }
 previewSQLite(source,opts={}){return this.previewDialect(source,{...opts,to:'sqlite'});}
 execute(sql,{dialect='sqlite'}={}){if(!DIALECTS.includes(dialect))throw Error('Unknown SQL dialect.');if(typeof sql!=='string'||!sql.trim())throw Error('Write a SQL statement first.');if(sql.length>MAX_SQL)throw Error('SQL exceeds 250,000 characters.');const start=performance.now(),results=[];let error=null;
 // PL/SQL blocks are parsed in full before evaluation; SQLite never sees their internal semicolons.
 if(['oracle','auto'].includes(dialect)){try{const first=statements(sql,x=>this.c.sqlite3_complete(x)).next().value;if(first&&looksLikePLSQL(tokenize(first))){const plan=planSql(sql,{dialect:'oracle'}),output=runPLSQL(plan);return {results:[{sql:sql.trim(),columns:['DBMS_OUTPUT'],rows:output.map(x=>[x]),truncated:false,compatibility:{kind:'plsql',dialect:'oracle',notes:plan.notes,executedSql:null}}],error:null,ms:Math.round((performance.now()-start)*10)/10};}}catch(e){return {results,error:{message:e.message,sql},ms:0}}}
 try{if(dialect==='mysql')validateMySQLLexical(sql);if(dialect==='postgresql'||dialect==='auto')validatePostgresLexical(sql,{auto:dialect==='auto'});if(dialect==='sqlserver')validateSqlServerLexical(sql);}catch(e){return {results,error:{message:e.message,sql},ms:0}}this.c.sqlite3_progress_handler(this.db.pointer,1000,()=>performance.now()-start>5000?1:0,0);try{for(const stmt of statements(sql,x=>this.c.sqlite3_complete(x))){if(empty(stmt))continue;let p;try{if(performance.now()-start>5000)throw Error('Query time limit exceeded.');const before=this.c.sqlite3_total_changes(this.db.pointer);let plan=null;
 if(dialect==='auto'){
 const ctx={dialect,hasObject:n=>!!this.db.selectValue("SELECT count(*) FROM sqlite_schema WHERE name=? COLLATE NOCASE",[n]),hasColumn:n=>this.state().objects.some(o=>o.columns.some(c=>c.name.toUpperCase()===n.toUpperCase()))};
 const head=tokenize(stmt).slice(0,5).map(t=>t.kind==='word'?t.text.toUpperCase():t.text);
 // Explicit Oracle DDL must be routed before prepare: newer SQLite can accept
 // DROP CONSTRAINT at prepare time but reject this constraint at execution time.
 if(sqlserverClues(tokenize(stmt))||postgresClues(tokenize(stmt))||mysqlClues(tokenize(stmt))||head[0]==='ALTER'&&head[1]==='TABLE'&&['ADD','DROP','MODIFY'].includes(head[3])||head[0]==='CREATE'&&head[1]==='OR'&&head[2]==='REPLACE'||head[0]==='TRUNCATE'||head[0]==='CREATE'&&head[1]==='VIEW'){
  const candidate=planSql(stmt,ctx);if(candidate.kind!=='native')plan=candidate;
 }
 if(!plan){try{p=this.db.prepare(stmt)}catch(nativeError){plan=planSql(stmt,ctx);if(plan.kind==='native')throw nativeError;}}
 }
 else if(dialect!=='sqlite')plan=planSql(stmt,{dialect});
 if(plan?.kind==='plsql')throw Error('Run one complete anonymous PL/SQL block by itself.');
 if(plan?.kind==='sequence'){const v=applySequence(this.db,plan,this.transaction()),compatibility={kind:'sequence',dialect:'oracle',notes:plan.notes,executedSql:null};results.push({sql:stmt.trim(),...(v===null?{changes:0}:{columns:[plan.alias],rows:[[v]],truncated:false}),compatibility});continue;}
 if(plan?.kind==='hierarchy')validateHierarchy(this.db,plan);
 if(plan&&['rebuild','replace-view','truncate','merge'].includes(plan.kind)){const applied=applyPlan(this.db,plan,{inTransaction:this.transaction()});results.push({sql:stmt.trim(),changes:applied.changes,compatibility:{kind:plan.kind,dialect:plan.dialect||'oracle',notes:plan.notes,executedSql:applied.executedSql}});continue}
 if(!p)p=this.db.prepare(plan?.sql||stmt);
 const compatibility=plan&&plan.kind!=='native'?{kind:plan.kind,dialect:plan.dialect||'oracle',notes:plan.notes,executedSql:plan.sql}:undefined;
 const columns=p.columnCount?p.getColumnNames():null,rows=[];let truncated=false;while(p.step()){if(rows.length<MAX_ROWS)rows.push(p.get([]).map(cell));else truncated=true;}results.push(columns?{sql:stmt.trim(),columns,rows,truncated,...(compatibility?{compatibility}:{})}:{sql:stmt.trim(),changes:this.c.sqlite3_total_changes(this.db.pointer)-before,...(compatibility?{compatibility}:{})});}catch(e){error={message:e.message,sql:stmt.trim()};break;}finally{p?.finalize();}}}finally{this.c.sqlite3_progress_handler(this.db.pointer,0,0,0);}return {results,error,ms:Math.round((performance.now()-start)*10)/10};}
 visualize(queries){
  this.committed();
  if(!Array.isArray(queries)||!queries.length||queries.length>14||queries.some(q=>typeof q!=='string'||!q.trim()||q.length>25000))throw Error('Invalid visualization request.');
  const db=this.open(this.bytes()),c=this.c,results=[],deadline=performance.now()+4000;
  try{
   c.sqlite3_set_authorizer(db.pointer,null,0);
   db.exec('PRAGMA query_only=ON');
   db.checkRc(c.sqlite3_set_authorizer(db.pointer,(_ctx,action,a,b)=>{
    if(![c.SQLITE_SELECT,c.SQLITE_READ,c.SQLITE_FUNCTION].includes(action))return c.SQLITE_DENY;
    if(action===c.SQLITE_FUNCTION&&['load_extension','writefile','readfile','edit','fts3_tokenizer'].includes((b||a||'').toLowerCase()))return c.SQLITE_DENY;
    return c.SQLITE_OK;
   },0));
   c.sqlite3_progress_handler(db.pointer,1000,()=>performance.now()>deadline?1:0,0);
   for(const q of queries){let p;
    try{
     if(performance.now()>deadline)throw Error('Visualization time limit exceeded.');
     if(!/^\s*SELECT\b/i.test(q)||[...statements(q,x=>c.sqlite3_complete(x))].filter(x=>!empty(x)).length!==1)throw Error('Only one read-only SELECT statement is allowed per preview.');
     p=db.prepare(q);if(!p.columnCount||p.columnCount>64)throw Error('Preview supports up to 64 columns.');
     const columns=p.getColumnNames(),rows=[];let truncated=false;
     while(p.step()){if(rows.length>=50){truncated=true;break}rows.push(p.get([]).map(v=>{v=cell(v);return typeof v==='string'&&v.length>300?v.slice(0,300)+' [shortened]':v}))}
     results.push({columns,rows,truncated});
    }catch(e){results.push({error:e.message})}finally{p?.finalize()}
   }
   return {results};
  }finally{c.sqlite3_progress_handler(db.pointer,0,0,0);db.close()}
 }
 erd(){
  const tables=this.db.selectArrays('PRAGMA main.table_list').filter(r=>r[2]==='table'&&!r[1].toLowerCase().startsWith('sqlite_')).map(r=>({name:r[1],sql:null})).sort((a,b)=>a.name.localeCompare(b.name,'en'));
  if(tables.length>80)throw Error('ERD supports up to 80 tables per workspace.');
  const out=[];
  for(const {name,sql} of tables){
   if(/^CREATE\s+VIRTUAL\s+TABLE/i.test(sql||''))continue;
   const q=quoteId(name),cols=this.db.selectArrays('PRAGMA table_xinfo('+q+')'),ix=this.db.selectArrays('PRAGMA index_list('+q+')'),foreign=this.db.selectArrays('PRAGMA foreign_key_list('+q+')');
   if(cols.length>256||ix.length>128||foreign.length>256)throw Error('ERD schema limits exceeded for '+name);
   const unique=[];
   for(const a of ix)if(a[2]&&!a[4]){const p=this.db.selectArrays('PRAGMA index_info('+quoteId(a[1])+')');if(p.length&&p.every(x=>x[1]>=0&&x[2]!=null))unique.push(p.map(x=>x[2]))}
   const pk=cols.filter(c=>c[5]),rowid=pk.length===1&&pk[0][2].toUpperCase()==='INTEGER'&&!ix.some(a=>a[3]==='pk');
   out.push({name,columns:cols.filter(c=>c[6]!==1).map(c=>({name:c[1],type:c[2],notnull:!!(c[3]||rowid&&c[5]),pk:c[5],generated:[2,3].includes(c[6])})),unique,foreign});
  }
  return {tables:out,foreignKeys:!!this.db.selectValue('PRAGMA foreign_keys')};
 }
 inspect(name){if(!this.state().objects.some(o=>o.name===name))throw Error('Object not found.');const q=quoteId(name),r=this.execute('SELECT * FROM '+q+' LIMIT 100;');return {columns:this.db.selectArrays('PRAGMA table_info('+q+')'),foreignKeys:this.db.selectArrays('PRAGMA foreign_key_list('+q+')'),preview:r.results[0]||null,error:r.error};}
 async replace(mode,data){this.committed();let raw=null;if(mode==='reset')raw=this.base;else if(mode==='new')raw=null;else if(mode==='import')raw=Uint8Array.from(atob(data),x=>x.charCodeAt(0));else if(mode==='undo'){if(!this.meta.snapshot)throw Error('No snapshot is available.');raw=this.meta.snapshot;}else throw Error('Unknown workspace action.');const previous=this.bytes(),candidate=this.open(raw);if(!raw)candidate.exec('CREATE TABLE __initialize(x); DROP TABLE __initialize;');const old=this.db,oldMeta=this.meta;this.db=candidate;this.meta={...oldMeta,name:{reset:'College workspace',new:'Empty workspace',import:'Imported workspace',undo:'Restored workspace'}[mode],snapshot:mode==='undo'?null:previous};try{await this.save();old.close();}catch(e){candidate.close();this.db=old;this.meta=oldMeta;throw e;}return this.state();}
 dump(){this.committed();const schema=this.db.selectObjects("SELECT name,type,sql FROM sqlite_schema WHERE sql IS NOT NULL AND name NOT LIKE 'sqlite_%' ORDER BY CASE type WHEN 'table' THEN 0 WHEN 'index' THEN 1 WHEN 'view' THEN 2 ELSE 3 END,name");if(schema.some(o=>/^CREATE\s+VIRTUAL\s+TABLE/i.test(o.sql)))throw Error('SQL export of virtual tables is not supported; save the SQLite database instead.');const lines=['-- Restore into an empty database.','PRAGMA foreign_keys=OFF;','BEGIN;'];for(const o of schema.filter(x=>x.type==='table')){lines.push(o.sql+';');const cols=this.db.selectObjects('PRAGMA table_xinfo('+quoteId(o.name)+')').filter(c=>c.hidden===0).map(c=>quoteId(c.name));const p=this.db.prepare('SELECT '+cols.join(',')+' FROM '+quoteId(o.name));try{while(p.step())lines.push('INSERT INTO '+quoteId(o.name)+' ('+cols.join(',')+') VALUES ('+p.get([]).map(literal).join(',')+');');}finally{p.finalize();}}if(this.db.selectValue("SELECT COUNT(*) FROM sqlite_schema WHERE name='sqlite_sequence'")){lines.push('DELETE FROM sqlite_sequence;');for(const r of this.db.selectArrays('SELECT name,seq FROM sqlite_sequence'))lines.push('INSERT INTO sqlite_sequence VALUES ('+r.map(literal).join(',')+');');}for(const o of schema.filter(x=>x.type!=='table'))lines.push(o.sql+';');return lines.concat('COMMIT;','PRAGMA foreign_keys=ON;','PRAGMA foreign_key_check;','').join('\n');}
 recoveryList(){return (this.meta.recovery||[]).map(({id,time,bytes})=>({id,time,size:bytes.length}));}
 async checkpoint(){
  if(this.transaction())return;
  const bytes=this.bytes(),old=this.meta.recovery||[],last=old[0]?.bytes;
  if(last&&last.length===bytes.length&&bytes.every((v,i)=>v===last[i]))return;
  const point={id:crypto.randomUUID(),time:Date.now(),bytes};
  let total=0;const next=[point,...old].filter((p,i)=>{total+=p.bytes.length;return i<5&&total<=32*1024*1024});
  this.meta.recovery=next;
  try{await this.save()}catch(e){this.meta.recovery=old;throw e}
 }
 async recover(id){
  this.committed();const point=(this.meta.recovery||[]).find(p=>p.id===id);
  if(!point)throw Error('Recovery point not found.');
  const candidate=this.open(point.bytes),old=this.db;
  try{await this.checkpoint()}catch(e){candidate.close();throw e}
  const oldMeta=this.meta;this.db=candidate;this.meta={...oldMeta,name:'Restored workspace'};
  try{await this.save()}catch(e){this.db=old;this.meta=oldMeta;candidate.close();throw e}
  old.close();return this.state();
 }
 async request(path,d={}){switch(path){case 'state':return this.state();case 'preview-sqlite':return this.previewSQLite(d.sql,{from:d.from});case 'preview-dialect':return this.previewDialect(d.sql,{from:d.from,to:d.to,strict:d.strict===true});case 'run':{const r=this.execute(d.sql,{dialect:d.dialect||'auto'});this.meta.history=[d.sql,...this.meta.history.filter(x=>x!==d.sql)].slice(0,25);await this.save();return {...r,state:this.state()};}case 'inspect':return this.inspect(d.name);case 'workspace':return this.replace(d.mode,d.data);case 'snapshot':this.meta.snapshot=this.bytes();await this.save();return this.state();case 'preferences':if(d.clearHistory)this.meta.history=[];if(typeof d.dark==='boolean')this.meta.dark=d.dark;await this.save();return this.state();case 'export-db':return this.bytes();case 'export-sql':return this.dump();default:throw Error('Unknown request.');}}
}
