import assert from 'node:assert/strict';
import fs from 'node:fs';
import {createRequire} from 'node:module';
import init from '../vendor/node.mjs';
import {Engine} from '../engine.mjs';
import {check} from '../practice-check.mjs';
const require=createRequire(import.meta.url), assistant=require('../assistant.js');
const s=await init({print(){},printErr(){}}),base=new Uint8Array(fs.readFileSync(new URL('../assets/college.sqlite',import.meta.url))),e=new Engine(s,base,{read:async()=>null,write:async()=>{}});
const book=JSON.parse(fs.readFileSync(new URL('../book.json',import.meta.url))),practice=JSON.parse(fs.readFileSync(new URL('../practice.json',import.meta.url))),datasets=JSON.parse(fs.readFileSync(new URL('../datasets.json',import.meta.url)));
let n=0;
for(const x of book.examples.filter(x=>x.kind==='select')){const r=await check(e,x,x.solution,book.setup,book.variant,'auto');assert.equal(r.correct,true,x.title+JSON.stringify(r));n++}
for(const x of practice){const fixture=datasets[x.dataset],setup=fixture?'DROP TABLE Enrollments; DROP TABLE Courses; DROP TABLE Students; DROP TABLE Departments; '+fixture.setup:'',r=await check(e,x,x.solution,setup,fixture?.variant,'auto');assert.equal(r.correct,true,x.id+JSON.stringify(r));n++}
for(const [solution,query] of [['SELECT 42;','SELECT NVL(NULL,42) FROM DUAL;'],['SELECT ENAME,SAL FROM EMP WHERE SAL>(SELECT MIN(SAL) FROM EMP WHERE DEPTNO=30);','SELECT ENAME,SAL FROM EMP WHERE SAL>ANY(SELECT SAL FROM EMP WHERE DEPTNO=30);']]){
 const r=await check(e,{solution},query,book.setup,book.variant,'auto');assert.equal(r.correct,true,JSON.stringify(r));assert.equal(r.fixturesPassed,2);assert.equal((await check(e,{solution},query,book.setup,book.variant)).correct,false);n+=2;
}
for(const q of ['DELETE FROM Students;','TRUNCATE TABLE Students;','SELECT 42; DROP TABLE Students;']){assert.equal((await check(e,{solution:'SELECT 42;'},q,'',undefined,'auto')).correct,false);n++}
for(const [q,lang] of [['Oracle compatibility','english'],['Oracle compatibility kya hai','roman'],['how to run oracle sql','auto']]){const r=assistant.answer(q,null,null,lang);assert.equal(r.source,'compatibility');assert.match(r.topics[0].sql,/NVL/);n++}
console.log('TOTAL '+n+' PASS (all guided and textbook SELECT checks, Oracle grading, read-only protection and Assistant)');
