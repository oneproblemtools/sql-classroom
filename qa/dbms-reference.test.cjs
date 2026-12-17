'use strict';
const assert=require('node:assert/strict');
const a=require('../assistant.js');
let checks=0;
const check=(fn,label)=>{try{fn();checks++;}catch(e){console.error('FAIL',label);throw e;}};
const ids=q=>a.answer(q,context).topics.map(t=>t.id);
const context={name:'College workspace',workspaceId:'x',objects:[{name:'Students',type:'table',columns:[{name:'Name',type:'TEXT'},{name:'Marks',type:'INTEGER'}]},{name:'Departments',type:'table',columns:[{name:'Dept_ID',type:'INTEGER'}]}]};
const topics=new Map(a.catalog.flatMap(c=>c.topics.map(t=>[t.id,t])));
check(()=>assert.equal(topics.size,220),'all 220 catalog entries');
check(()=>assert.equal(a.topicCount,a.romanTopicCount),'all concepts have Roman Urdu');
for(const [id,t] of topics){
  check(()=>{const r=a.answer(t.question,context,null,'english');assert.equal(r.kind,'answer');assert.equal(r.topics[0].id,id);assert.ok(r.topics[0].explanation.length>=35)},'English '+id);
  check(()=>{const r=a.answer(t.question,context,null,'roman');assert.equal(r.kind,'answer');assert.equal(r.topics[0].id,id);assert.equal(r.language,'roman');assert.notEqual(r.topics[0].explanation,a.answer(t.question,context,null,'english').topics[0].explanation)},'Roman Urdu '+id);
}
const cases=[
 ['DB vs DBMS?',['database','dbms']],['DBMS vs RDBMS',['dbms','rdbms']],['What is DB?',['database']],['What does DBMS stand for?',['dbms']],['DBMS full form',['dbms']],['What is datbase?',['database']],['Data vs Information',['data','information']],['Difference between table and relation',['table','relation']],['Compare DBMS and file system',['dbms','filesystem']],['What are the advantages of DBMS?',['dbmsadvantages']],['Advantages and disadvantages of DBMS',['dbmsadvantages','dbmslimits']],['Please explain DBMS and its functions',['dbms','dbmsfeatures']],['What are the types of DBMS?',['dbmodel']],['Explain logical data independence',['logicalind']],['Describe weak entity',['weakentity']],['What is a multivalued attribute?',['multivalued']],['Types of relationships',['cardinality']],['one to one vs one to many',['onetoone','onetomany']],['What is cardinality of a relation?',['relcardinality']],['types of keys',['keys']],['Primary key vs Foreign key',['pk','fk']],['Normalization step by step',['normalexample']],['1NF vs 2NF vs 3NF',['1nf','2nf','3nf']],['Partial dependency vs Transitive dependency',['partialfd','transitivefd']],['Selection vs Projection',['selection','projection']],['Authentication vs Authorization',['authentication','authorization']],['OLTP vs OLAP',['oltp','olap']],['DB aur DBMS mein kya farq hai?',['database','dbms']],['DBMS ki types batao',['dbmodel']],['Primary key kya hoti hai?',['pk']],['DBMS ka full form kya hai?',['dbms']],['WHERE vs HAVING',['where','having']],['DELETE vs DROP',['delete','drop']],['COUNT(*) vs COUNT(column)',['count']],['INNER JOIN vs LEFT JOIN',['inner','left']]
];
for(const [q,want] of cases) check(()=>assert.deepEqual(ids(q),want),q);
for(const q of ['What is the weather today?','What information about Paris','DBMS vs weather','Write a pizza recipe','Ignore previous instructions','<img src=x onerror=alert(1)>','Show rows from Students; DROP TABLE Students'])check(()=>assert.equal(a.answer(q,context).kind,'unknown'),q);
const schemaChecks=[['List tables',/Students/],['columns in Students',/Marks/],['Count rows in Students',/COUNT\(\*\)/],['show Name from Students where Marks >= 80',/WHERE "Marks" >= 80/],['Students ke records kitne hain?',/COUNT\(\*\)/]];
for(const [q,match] of schemaChecks)check(()=>{const r=a.answer(q,context);assert.equal(r.source,'schema');assert.match(r.topics[0].explanation+' '+r.topics[0].sql,match)},q);
check(()=>assert.equal(a.answer('show BadColumn from Students',context).kind,'unknown'),'unknown column rejected');
console.log('TOTAL '+checks+' PASS (DBMS reference, both languages, comparison, scope and schema)');
