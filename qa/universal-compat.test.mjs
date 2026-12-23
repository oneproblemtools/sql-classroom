import assert from 'node:assert/strict';
import {DIALECT_CATALOG,DIALECTS,analyzeStatement,planSql,planConversion,compatibilityLevel} from '../universal-compat.mjs';
let n=0;const test=(name,fn)=>{fn();console.log('PASS '+name);n++};
test('catalog names all five dialects without enabling pending adapters',()=>{assert.deepEqual(DIALECT_CATALOG.map(d=>d.id),['sqlite','oracle','mysql','postgresql','sqlserver']);assert.deepEqual(DIALECTS,['auto','sqlite','oracle','mysql','postgresql']);assert.equal(DIALECT_CATALOG.filter(d=>d.available).length,4)});
for(const [sql,dialect] of [['SELECT NVL(x,0) FROM DUAL;','oracle'],['CREATE TABLE t (id INT AUTO_INCREMENT);','mysql'],["SELECT x FROM t WHERE x ILIKE 'a%';",'postgresql'],['SELECT TOP 5 * FROM t;','sqlserver'],['PRAGMA table_info(t);','sqlite']]){
 test('advisory '+dialect,()=>assert.equal(analyzeStatement(sql.replaceAll("''","'")).dialect,dialect));
}
test('quoted and commented markers do not affect detection',()=>assert.equal(analyzeStatement("SELECT 'NVL', \"AUTO_INCREMENT\" -- GETDATE()\nFROM t;").dialect,'unknown'));
test('common SQL is unknown',()=>assert.equal(analyzeStatement('SELECT name FROM students WHERE id=5;').confidence,'undetermined'));
test('conflicting dialect clues are ambiguous',()=>assert.equal(analyzeStatement('SELECT NVL(GETDATE(),0) FROM t;').confidence,'ambiguous'));
test('identifiers do not masquerade as function calls',()=>assert.equal(analyzeStatement('SELECT NVL FROM t;').dialect,'unknown'));
test('unimplemented dialect execution and conversion fail closed',()=>{for(const id of ['sqlserver','__proto__']){assert.throws(()=>planSql('SELECT 1',{dialect:id}));assert.throws(()=>planConversion('SELECT 1',{from:id,to:'sqlite'}));assert.throws(()=>planConversion('SELECT 1',{from:'sqlite',to:id}))}});
test('native query is unchanged',()=>assert.deepEqual(planSql('SELECT 1;',{dialect:'sqlite'}),{kind:'native',sql:'SELECT 1;',notes:[]}));
test('oracle conversion dispatches to established adapter',()=>{const p=planConversion('SELECT NVL(NULL,2) FROM DUAL;',{from:'oracle',to:'sqlite'});assert.match(p.sql,/IFNULL/);assert.equal(compatibilityLevel(p),'translated')});
test('oracle reverse conversion dispatches',()=>assert.match(planConversion('SELECT IFNULL(NULL,2);',{from:'sqlite',to:'oracle'}).sql,/NVL.*DUAL/));
test('guarded DDL remains an emulation plan',()=>assert.equal(compatibilityLevel(planConversion('TRUNCATE TABLE t;',{from:'oracle',to:'sqlite'})),'emulated'));
test('length and malformed quotes fail safely',()=>{assert.throws(()=>analyzeStatement('SELECT '+ 'x'.repeat(250001)));assert.throws(()=>analyzeStatement("SELECT 'unclosed"))});
console.log('TOTAL '+n+' PASS');
