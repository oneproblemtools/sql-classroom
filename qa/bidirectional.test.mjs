import assert from 'node:assert/strict';
import init from '../vendor/node.mjs';
import {Engine} from '../engine.mjs';
const s=await init({print(){},printErr(){}}),e=new Engine(s,null,{read:async()=>null,write:async()=>{throw Error('preview wrote data');}});
e.db=e.open(null);e.db.exec('CREATE TABLE T(id INTEGER, sal NUMERIC);INSERT INTO T VALUES(1,NULL),(2,20),(3,30);');
let n=0;
for(const [q,pattern] of [
 ['SELECT IFNULL(sal,0) FROM T ORDER BY id LIMIT 2;',/NVL.*FETCH FIRST 2 ROWS ONLY/],
 ['SELECT id FROM T ORDER BY id LIMIT 1 OFFSET 1;',/OFFSET 1 ROWS FETCH NEXT 1 ROWS ONLY/],
 ['SELECT 42;',/FROM DUAL/],
 ['SELECT id FROM T EXCEPT SELECT id FROM T WHERE id=2;',/MINUS/],
 ['SELECT a.id FROM T AS a;',/FROM T a/],
 ['SELECT IFNULL(NULL,42) LIMIT 1;',/NVL.*FROM DUAL.*FETCH FIRST/],
]){
 const r=e.previewDialect(q,{from:'sqlite',to:'oracle'});assert.match(r.sql,pattern);
 const a=e.execute(q,{dialect:'sqlite'}),b=e.execute(r.sql,{dialect:'auto'});assert.equal(a.error,null);assert.equal(b.error,null,JSON.stringify(b.error));assert.deepEqual(a.results.at(-1).rows,b.results.at(-1).rows);
 const back=e.previewDialect(r.sql,{from:'oracle',to:'sqlite'});const c=e.execute(back.sql,{dialect:'sqlite'});assert.equal(c.error,null,JSON.stringify(c.error));assert.deepEqual(c.results.at(-1).rows,a.results.at(-1).rows);console.log('PASS '+q);n++;
}
assert.throws(()=>e.previewDialect('PRAGMA table_info(T);',{from:'sqlite',to:'oracle'}),/no automatic Oracle equivalent/);n++;
assert.equal(e.previewDialect("SELECT 'IFNULL' FROM T;",{from:'sqlite',to:'oracle'}).sql,"SELECT 'IFNULL' FROM T;");n++;
assert.equal(e.meta.history.length,0);n++;
console.log('TOTAL '+n+' PASS');e.db.close();
