import assert from 'node:assert/strict';
import fs from 'node:fs';
import init from '../vendor/node.mjs';
import {Engine} from '../engine.mjs';
import {planSql,compatibilityLevel} from '../universal-compat.mjs';
import {check} from '../practice-check.mjs';
const s=await init({print(){},printErr(){}}),base=new Uint8Array(fs.readFileSync(new URL('../assets/college.sqlite',import.meta.url))),e=new Engine(s,base,{read:async()=>null,write:async()=>{}});
await e.init();const book=JSON.parse(fs.readFileSync(new URL('../book.json',import.meta.url)));e.db.exec('BEGIN;'+book.setup+'COMMIT;');
let n=0;const test=async(name,fn)=>{await fn();console.log('PASS '+name);n++};
const run=(q,dialect='oracle')=>e.execute(q,{dialect});
const rows=(q,dialect='oracle')=>{const r=run(q,dialect);assert.equal(r.error,null,q+' '+JSON.stringify(r.error));return r.results.at(-1).rows};
for(const [q,want] of [
 ["SELECT NVL2(NULL,'yes','no'),NVL2(0,'yes','no'),NVL2('','yes','no') FROM DUAL;",[['no','yes','no']]],
 ["SELECT DECODE(NULL,NULL,'match','other'),DECODE(2,1,'one',2,'two','rest') FROM DUAL;",[['match','two']]],
 ["SELECT TO_NUMBER(' -12.5 '),TO_CHAR(42) FROM DUAL;",[[-12.5,'42']]],
 ["SELECT TO_DATE('02-29-2024','MM-DD-YYYY'),TO_DATE('20241231','YYYYMMDD') FROM DUAL;",[['2024-02-29','2024-12-31']]],
 ["SELECT TO_DATE('2024-02-29 12:34:56','YYYY-MM-DD HH24:MI:SS') FROM DUAL;",[['2024-02-29 12:34:56']]],
 ["SELECT TO_CHAR(DATE '2024-02-29','DD-MON-YYYY'),TO_CHAR(DATE '2024-02-29','FM_MONTH') FROM DUAL;".replace('FM_MONTH','FMMONTH'),[['29-FEB-2024','FEBRUARY']]],
 ["SELECT ADD_MONTHS(DATE '2024-01-31',1),ADD_MONTHS(DATE '2024-02-29',1),ADD_MONTHS(DATE '2023-03-30',-1) FROM DUAL;",[['2024-02-29','2024-03-31','2023-02-28']]],
 ["SELECT LAST_DAY('2024-02-02 13:04:05'),NEXT_DAY(DATE '2024-01-01','MON') FROM DUAL;",[['2024-02-29 13:04:05','2024-01-08']]],
 ["SELECT MONTHS_BETWEEN(DATE '2024-02-29',DATE '2024-01-31') FROM DUAL;",[[1]]],
 ["SELECT TRUNC(-12.345,2),TRUNC(DATE '2024-09-29','Q'),TRUNC(DATE '2024-09-29','YYYY') FROM DUAL;",[[-12.34,'2024-07-01','2024-01-01']]],
 ["SELECT SUBSTR('ABC',0,2),SUBSTR('ABC',-2),SUBSTR('ABC',2,0),INSTR('BANANA','AN',1,2),INSTR('BANANA','AN',-1,2) FROM DUAL;",[['AB','BC',null,4,2]]],
 ["SELECT LPAD('SQL',5,'*'),RPAD('SQL',5,'ab'),INITCAP('hELLO-world 42STUDENT'),MOD(-5,2),MOD(5,0) FROM DUAL;",[['**SQL','SQLab','Hello-World 42student',-1,5]]],
 ["SELECT GREATEST(2,5,1),LEAST(2,5,1),GREATEST(1,NULL) FROM DUAL;",[[5,1,null]]],
 ["SELECT LISTAGG(ENAME, ',') WITHIN GROUP (ORDER BY ENAME) FROM EMP WHERE DEPTNO=10;",[['CLARK,KING,MILLER']]],
 ["SELECT ENAME FROM (SELECT ENAME FROM EMP ORDER BY ENAME) WHERE ROWNUM <= 2;",[['ADAMS'],['ALLEN']]],
 ["SELECT ENAME FROM EMP WHERE ROWNUM < 1;",[]],
 ["SELECT TO_CHAR(ADD_MONTHS(HIREDATE,1),'YYYY-MM-DD') FROM EMP WHERE ENAME='SMITH';",[['1981-01-17']]],
 ["SELECT TO_DATE(NULL,'YYYY-MM-DD'),LPAD(NULL,5),TO_NUMBER(''),ADD_MONTHS(NULL,1) FROM DUAL;",[[null,null,null,null]]]
])await test(q,()=>assert.deepEqual(rows(q),want));
await test('native Auto fallback for new Oracle functions',()=>assert.deepEqual(rows("SELECT ADD_MONTHS(DATE '2024-01-31',1) FROM DUAL;",'auto'),[['2024-02-29']]));
await test('explicit Oracle semantics while native SQLite remains unchanged',()=>{assert.deepEqual(rows("SELECT SUBSTR('ABC',0,2);",'sqlite'),[['A']]);assert.deepEqual(rows("SELECT SUBSTR('ABC',0,2);"),[['AB']])});
await test('emulation reporting and refusal to export local helpers',()=>{const p=planSql("SELECT ADD_MONTHS('2024-01-31',1) FROM DUAL;",{dialect:'oracle'});assert.equal(compatibilityLevel(p),'emulated');assert.equal(run("SELECT ADD_MONTHS('2024-01-31',1) FROM DUAL;").results[0].compatibility.kind,'emulated-function');assert.throws(()=>e.previewDialect("SELECT ADD_MONTHS('2024-01-31',1) FROM DUAL;",{from:'oracle',to:'sqlite'}),/local Oracle functions/);assert.match(e.previewDialect("SELECT NVL2(NULL,1,0) FROM DUAL;",{from:'oracle',to:'sqlite'}).sql,/CASE/)});
for(const q of ["SELECT TO_NUMBER('nonsense') FROM DUAL;","SELECT TO_NUMBER('99999999999999999') FROM DUAL;","SELECT TO_DATE('2023-02-29','YYYY-MM-DD') FROM DUAL;","SELECT TO_CHAR(DATE '2024-01-01','unsupported') FROM DUAL;","SELECT LPAD('a',999999999) FROM DUAL;","SELECT INSTR('abc','a',0) FROM DUAL;","SELECT * FROM EMP WHERE ROWNUM<=2 ORDER BY SAL;","SELECT REGEXP_LIKE('a','a') FROM DUAL;","SELECT LISTAGG(DISTINCT ENAME,',') WITHIN GROUP(ORDER BY ENAME) FROM EMP;","CREATE VIEW local_fn AS SELECT ADD_MONTHS(HIREDATE,1) X FROM EMP;"]){
 await test('reject '+q,()=>{assert.ok(run(q).error,q);assert.equal(e.db.selectValue('PRAGMA quick_check'),'ok')});
}
for(const item of book.examples){
 await test('Chapter 8 Oracle display '+item.id,async()=>{
  assert.ok(item.oracleSolution);
  const demo=new Engine(s,base,{read:async()=>null,write:async()=>{}});await demo.init();demo.db.exec('BEGIN;'+book.setup+'COMMIT;');
  try{const r=demo.execute(item.oracleSolution,{dialect:'oracle'});assert.equal(r.error,null,item.title+JSON.stringify(r.error));}finally{demo.db.close()}
  if(item.kind==='select'){const result=await check(e,item,item.oracleSolution,book.setup,book.variant,'auto');assert.equal(result.correct,true,item.title+JSON.stringify(result));assert.equal(result.fixturesPassed,2);}
 });
}

await test('guarded MERGE insert + update, unique source, non-portable editor conversion',()=>{
 e.db.exec("CREATE TABLE MT(ID NUMERIC PRIMARY KEY,V TEXT); INSERT INTO MT VALUES(1,'old'),(3,'stay'); CREATE TABLE MS(ID NUMERIC,V TEXT); INSERT INTO MS VALUES(1,'new'),(2,'added');");
 const q='MERGE INTO MT T USING MS S ON (T.ID=S.ID) WHEN MATCHED THEN UPDATE SET T.V=S.V WHEN NOT MATCHED THEN INSERT (ID,V) VALUES (S.ID,S.V);';
 assert.equal(compatibilityLevel(planSql(q,{dialect:'oracle'})),'emulated');assert.equal(run(q).error,null);assert.deepEqual(e.db.selectArrays('SELECT * FROM MT ORDER BY ID'),[[1,'new'],[2,'added'],[3,'stay']]);assert.equal(e.db.selectValue('SELECT COUNT(*) FROM MS'),2);
 assert.throws(()=>e.previewDialect(q,{from:'oracle',to:'sqlite'}),/database safeguards/);
 e.db.exec("UPDATE MS SET V='rollback' WHERE ID=1; BEGIN;");
 assert.equal(run(q).error,null);assert.equal(e.db.selectValue('SELECT V FROM MT WHERE ID=1'),'rollback');e.db.exec('ROLLBACK;');assert.equal(e.db.selectValue('SELECT V FROM MT WHERE ID=1'),'new');
 e.db.exec("INSERT INTO MS VALUES(1,'duplicate');");assert.match(run(q).error.message,/duplicate keys/);assert.equal(e.db.selectValue('SELECT V FROM MT WHERE ID=1'),'new');
 e.db.exec("DELETE FROM MS WHERE V='duplicate'; INSERT INTO MS VALUES(NULL,'bad');");assert.match(run(q).error.message,/non-NULL integer/);assert.equal(e.db.selectValue('SELECT COUNT(*) FROM MT'),3);
 assert.ok(run(q.replace('T.V=S.V','T.ID=S.ID')).error);assert.equal(e.db.selectValue('SELECT COUNT(*) FROM MT'),3);
});

await test('MERGE constraint failure is atomic and cascading targets are blocked',()=>{
 e.db.exec("CREATE TABLE MA(ID INTEGER PRIMARY KEY,V TEXT UNIQUE);INSERT INTO MA VALUES(1,'old'),(3,'occupied');CREATE TABLE MB(ID INTEGER,V TEXT);INSERT INTO MB VALUES(1,'updated'),(2,'occupied');");
 const q='MERGE INTO MA T USING MB S ON (T.ID=S.ID) WHEN MATCHED THEN UPDATE SET T.V=S.V WHEN NOT MATCHED THEN INSERT (ID,V) VALUES (S.ID,S.V);';
 assert.ok(run(q).error);assert.deepEqual(e.db.selectArrays('SELECT * FROM MA ORDER BY ID'),[[1,'old'],[3,'occupied']]);
 e.db.exec("UPDATE MB SET V='free' WHERE ID=2; CREATE TABLE MC(V TEXT REFERENCES MA(V) ON UPDATE CASCADE);INSERT INTO MC VALUES('old');");
 assert.match(run(q).error.message,/mutating foreign-key/);assert.equal(e.db.selectValue('SELECT V FROM MC'),'old');assert.equal(e.db.selectValue('SELECT V FROM MA WHERE ID=1'),'old');
});
e.db.close();console.log('TOTAL '+n+' PASS');
