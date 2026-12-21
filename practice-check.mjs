/* Browser counterpart of desktop result checking. Requires actual SQLite WASM. */
import {Engine,statements} from './engine.mjs';
export const VARIANT=`UPDATE Students SET Marks=81 WHERE Student_ID=103;
UPDATE Students SET City='Lahore' WHERE Student_ID=104;
INSERT INTO Students VALUES(108,'Zain',20,'Gujranwala',4,88);
INSERT INTO Students VALUES(109,'Amna',19,'Sialkot',NULL,50);
INSERT INTO Departments VALUES(5,'Statistics');
INSERT INTO Enrollments VALUES(108,'C05','2026-02-02',NULL);
INSERT INTO Enrollments VALUES(109,'C02','2026-01-20','B');`;
export function compare(actual,expected,ordered){
 if(actual.columns.length!==expected.columns.length)return 'column_count';
 const a=actual.rows.map(r=>JSON.stringify(r)),b=expected.rows.map(r=>JSON.stringify(r));if(JSON.stringify([...a].sort())!==JSON.stringify([...b].sort()))return 'rows';
 if(ordered&&JSON.stringify(a)!==JSON.stringify(b))return 'order';return 'match';
}
function nonempty(s){return !!s.replace(/--[^\n]*|\/\*[\s\S]*?\*\//g,'').replaceAll(';','').trim()}
async function query(engine,sql,altered,setup='',variant=VARIANT,dialect='sqlite'){const demo=new Engine(engine.s,engine.base,{read:async()=>null,write:async()=>{}});try{await demo.init();const c=demo.c;if(setup)demo.db.exec(setup);if(altered)demo.db.exec(variant);if(typeof sql!=='string'||!sql.trim()||sql.length>250000)throw Error('Write one SELECT query (maximum 250,000 characters).');if([...statements(sql,x=>c.sqlite3_complete(x))].filter(nonempty).length!==1)throw Error('Enter one statement at a time.');const permitted=new Set([c.SQLITE_SELECT,c.SQLITE_READ,c.SQLITE_FUNCTION,c.SQLITE_RECURSIVE]);demo.db.checkRc(c.sqlite3_set_authorizer(demo.db.pointer,(_ctx,action,a,b)=>{if(!permitted.has(action))return c.SQLITE_DENY;if(action===c.SQLITE_FUNCTION&&['load_extension','writefile','readfile','edit','fts3_tokenizer'].includes((b||a||'').toLowerCase()))return c.SQLITE_DENY;return c.SQLITE_OK},0));const res=demo.execute(sql,{dialect});if(res.error)throw Error(res.error.message);if(res.results.length!==1||!res.results[0].columns)throw Error('Use one SELECT query returning a result table.');const r=res.results[0];if(r.truncated)throw Error('Result exceeds 500 rows. Narrow the query.');return {columns:r.columns,rows:r.rows};}finally{demo.db?.close()}}
export async function check(engine,exercise,sql,setup='',variant=VARIANT,dialect='sqlite'){let actual=null,expected=null;for(const altered of [false,true]){const ref=await query(engine,exercise.solution,altered,setup,variant);let ans;try{ans=await query(engine,sql,altered,setup,variant,dialect)}catch(e){return {correct:false,reason:'sql_error',error:{message:e.message,sql},actual,expected,fixturesPassed:altered?1:0}}if(!altered){actual=ans;expected=ref}const reason=compare(ans,ref,exercise.ordered);if(reason!=='match')return {correct:false,reason:altered?'variant':reason,error:null,actual,expected,fixturesPassed:altered?1:0}}return {correct:true,reason:'match',error:null,actual,expected,fixturesPassed:2}}
