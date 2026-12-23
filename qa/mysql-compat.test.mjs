import assert from 'node:assert/strict';
import fs from 'node:fs';
import init from '../vendor/node.mjs';
import {Engine} from '../engine.mjs';
import {planSql,planConversion,compatibilityLevel} from '../universal-compat.mjs';
const sqlite=await init({print(){},printErr(){}}),base=new Uint8Array(fs.readFileSync(new URL('../assets/college.sqlite',import.meta.url))),e=new Engine(sqlite,base,{read:async()=>null,write:async()=>{}});
await e.init();
let n=0;const test=(name,f)=>{f();console.log('PASS '+name);n++};
const run=(sql,dialect='mysql')=>e.execute(sql,{dialect});
const ok=(sql,dialect)=>{const r=run(sql,dialect);assert.equal(r.error,null,sql+' '+JSON.stringify(r.error));return r.results.at(-1)};
const rows=(q,d)=>ok(q,d).rows;
for(const [sql,expected] of [
 ["SELECT CONCAT('a','b'),CONCAT('a',NULL),CONCAT(1);",[['ab',null,'1']]],
 ["SELECT LENGTH('é'),CHAR_LENGTH('é'),CHARACTER_LENGTH('é');",[[2,1,1]]],
 ["SELECT IF(2>1,'yes','no'),IF(NULL,1,2),LCASE('Ab'),UCASE('Ab');",[['yes',2,'ab','AB']]],
 ["SELECT DATEDIFF('2024-03-02 01:00:00','2024-02-29 23:00:00');",[[2]]],
 ["SELECT DATE_FORMAT('2024-02-29 12:34:56','%Y-%m-%d %H:%i:%s');",[['2024-02-29 12:34:56']]],
 ["SELECT DATE_ADD('2024-01-31', INTERVAL 1 MONTH),DATE_SUB('2024-03-01',INTERVAL 1 DAY);",[['2024-02-29 00:00:00','2024-02-29 00:00:00']]],
 ["SELECT LEFT('abc',2),RIGHT('abc',2),RIGHT(NULL,0),LEFT('abc',-1),RIGHT('abc',-1);",[['ab','bc',null,'','']]],
 ["SELECT LOCATE('na','banana'),TRUNCATE(-1.239,2);",[[3,-1.23]]],
 ["SELECT IFNULL(NULL,9),COALESCE(NULL,8);",[[9,8]]]
])test(sql,()=>assert.deepEqual(rows(sql),expected));
test('MySQL DUAL and current date',()=>{assert.deepEqual(rows("SELECT CONCAT('A','B') FROM DUAL;"),[['AB']]);assert.match(rows('SELECT CURDATE();')[0][0],/^\d{4}-\d{2}-\d{2}$/)});
test('AUTO_INCREMENT and table options',()=>{const r=ok("CREATE TABLE mx(id INT NOT NULL AUTO_INCREMENT PRIMARY KEY, name VARCHAR(40) UNIQUE) ENGINE=InnoDB DEFAULT CHARSET=utf8mb4;",'auto');assert.equal(r.compatibility.dialect,'mysql');ok("INSERT INTO mx(name) VALUES ('a'),('b');");assert.deepEqual(rows('SELECT * FROM mx ORDER BY id;'),[[1,'a'],[2,'b']]);assert.match(e.db.selectValue("SELECT sql FROM sqlite_schema WHERE name='mx'"),/AUTOINCREMENT/)});
test('table-level auto increment PK',()=>{ok('CREATE TABLE mi(id BIGINT AUTO_INCREMENT, v TEXT, PRIMARY KEY(id));');ok("INSERT INTO mi(v) VALUES ('x');");assert.deepEqual(rows('SELECT * FROM mi;'),[[1,'x']])});
test('INSERT IGNORE and REPLACE',()=>{ok("INSERT IGNORE INTO mx(id,name) VALUES (1,'duplicate');",'auto');assert.deepEqual(rows('SELECT name FROM mx WHERE id=1;'),[['a']]);ok("REPLACE INTO mx(id,name) VALUES(1,'new');");assert.deepEqual(rows('SELECT name FROM mx WHERE id=1;'),[['new']])});
test('transaction rollback',()=>{ok('START TRANSACTION;','auto');ok("INSERT INTO mx(name) VALUES('rollback');");ok('ROLLBACK;');assert.deepEqual(rows("SELECT COUNT(*) FROM mx WHERE name='rollback';"),[[0]])});
test('metadata and guarded truncate',()=>{assert.ok(rows('SHOW TABLES;','auto').some(r=>r[0]==='mx'));assert.equal(rows('DESCRIBE mx;')[0][1],'id');assert.equal(rows('SHOW COLUMNS FROM mx;')[0][1],'id');assert.equal(compatibilityLevel(planSql('TRUNCATE TABLE mi;',{dialect:'mysql'})),'emulated');ok('TRUNCATE TABLE mi;');assert.deepEqual(rows('SELECT COUNT(*) FROM mi;'),[[0]])});
test('automatic fallback and explicit semantic selection',()=>{assert.deepEqual(rows("SELECT CHAR_LENGTH('é');",'auto'),[[1]]);assert.deepEqual(rows("SELECT CONCAT('x',NULL);"),[[null]]);assert.deepEqual(rows("SELECT CONCAT('x',NULL);",'sqlite'),[['x']]);assert.deepEqual(rows('SELECT NVL(NULL,7) FROM DUAL;','auto'),[[7]]);assert.deepEqual(rows("SELECT CHAR_LENGTH('abc') FROM DUAL;",'auto'),[[3]])});
test('portable editor conversion and preview isolation',()=>{assert.match(e.previewDialect("SELECT DATE_FORMAT('2024-01-01','%Y');",{from:'mysql',to:'sqlite'}).sql,/STRFTIME/);assert.match(e.previewDialect("SELECT LENGTH('é');",{from:'sqlite',to:'mysql'}).sql,/CHAR_LENGTH/);assert.match(e.previewDialect('INSERT OR IGNORE INTO mx(id) VALUES(1);',{from:'sqlite',to:'mysql'}).sql,/INSERT IGNORE/);assert.equal(e.db.selectValue('SELECT COUNT(*) FROM mx'),2);assert.throws(()=>e.previewDialect('TRUNCATE TABLE mx;',{from:'mysql',to:'sqlite'}),/database safeguards/);assert.throws(()=>planConversion('SELECT 1;',{from:'oracle',to:'mysql'}),/not been verified/);assert.throws(()=>planConversion('SELECT NVL(NULL,1);',{from:'auto',to:'mysql'}),/not verified/)});
for(const q of ["CREATE TABLE nope(id INT AUTO_INCREMENT);","CREATE TABLE nope(id INT UNSIGNED);","CREATE TABLE nope(id INT) ENGINE=MyISAM;","INSERT INTO mx(id,name) VALUES(1,'bad') ON DUPLICATE KEY UPDATE name=VALUES(name);","SELECT 'a'||'b';","SELECT DATE_FORMAT('2024-01-01','%W');","CREATE DATABASE bad;","ATTACH DATABASE 'foo' AS bad;","SELECT * FROM mx FULL OUTER JOIN mi ON mx.id=mi.id;","INSERT INTO mx SET name='x';","SELECT 1; /*! DROP TABLE mx */","INSERT INTO mx(name) VALUES('unsafe'); # comment","SELECT \"mode-sensitive\";"]){test('reject '+q,()=>{assert.ok(run(q).error,q);assert.equal(e.db.selectValue('SELECT COUNT(*) FROM mx'),2);assert.equal(e.db.selectValue("SELECT COUNT(*) FROM sqlite_schema WHERE name='nope'"),0)})}
test('quoted SQL keywords never trigger MySQL in Auto',()=>assert.deepEqual(rows("SELECT 'AUTO_INCREMENT', 'SHOW TABLES';",'auto'),[['AUTO_INCREMENT','SHOW TABLES']]));
test('database remains intact',()=>assert.equal(e.db.selectValue('PRAGMA quick_check'),'ok'));
e.db.close();console.log('TOTAL '+n+' PASS');
