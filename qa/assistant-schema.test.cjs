const {test}=require('node:test'),assert=require('node:assert/strict'),a=require('../assistant.js');
const cols=(...xs)=>xs.map(([name,type])=>({name,type}));
const ctx={name:'College',workspaceId:'a',libraryEpoch:'e',objects:[
 {name:'Students',type:'table',columns:cols(['Student_ID','INTEGER'],['Name','TEXT'],['City','TEXT'],['Marks','INTEGER'],['Dept_ID','INTEGER'])},
 {name:'Departments',type:'table',columns:cols(['Dept_ID','INTEGER'],['Dept_Name','TEXT'])},
 {name:'High Scores',type:'view',columns:cols(['Student Name','TEXT'],['Marks','INTEGER'])},
 {name:'Odd"Table',type:'table',columns:cols(['x"y','TEXT'])}]};
const sql=q=>a.answer(q,ctx).topics[0]?.sql;
const tests=[
 ['show all students','SELECT * FROM "Students";'],
 ['list Students','SELECT * FROM "Students";'],
 ['SELECT * FROM students;','SELECT * FROM "Students";'],
 ['Show Name, Marks from Students','SELECT "Name", "Marks" FROM "Students";'],
 ['write a SQL query to show all students','SELECT * FROM "Students";'],
 ['show rows from Students where Marks >= 80','SELECT * FROM "Students" WHERE "Marks" >= 80;'],
 ['show rows from Students where City = Lahore','SELECT * FROM "Students" WHERE "City" = \'Lahore\';'],
 ["show rows from Students where Name = 'O''Brien'","SELECT * FROM \"Students\" WHERE \"Name\" = 'O''Brien';"],
 ["show rows from Students where Name = 'x; DROP TABLE Students;'","SELECT * FROM \"Students\" WHERE \"Name\" = 'x; DROP TABLE Students;';"],
 ['show rows from Students where City is null','SELECT * FROM "Students" WHERE "City" IS NULL;'],
 ['show rows from Students where City IS NOT NULL','SELECT * FROM "Students" WHERE "City" IS NOT NULL;'],
 ["show rows from Students where Name LIKE 'A%'","SELECT * FROM \"Students\" WHERE \"Name\" LIKE 'A%';"],
 ['show Name from Students order by Marks DESC limit 5','SELECT "Name" FROM "Students" ORDER BY "Marks" DESC LIMIT 5;'],
 ['show Name from Students where Marks < 90 order by Marks limit 1000','SELECT "Name" FROM "Students" WHERE "Marks" < 90 ORDER BY "Marks" ASC LIMIT 1000;'],
 ['count rows in Students','SELECT COUNT(*) AS "row_count" FROM "Students";'],
 ['how many records in Students where Marks > 80','SELECT COUNT(*) AS "row_count" FROM "Students" WHERE "Marks" > 80;'],
 ['count rows in Students by City','SELECT "City", COUNT(*) AS "row_count" FROM "Students" GROUP BY "City";'],
 ['average Marks from Students group by City order by City','SELECT "City", AVG("Marks") AS "average" FROM "Students" GROUP BY "City" ORDER BY "City" ASC;'],
 ['SUM Marks from Students','SELECT SUM("Marks") AS "sum" FROM "Students";'],
 ['min Marks from Students','SELECT MIN("Marks") AS "min" FROM "Students";'],
 ['maximum Marks from Students','SELECT MAX("Marks") AS "maximum" FROM "Students";'],
 ['count distinct City from Students','SELECT COUNT(DISTINCT "City") AS "count_distinct" FROM "Students";'],
 ['INNER JOIN Students and Departments ON Dept_ID = Dept_ID','SELECT a.*, b.* FROM "Students" AS a INNER JOIN "Departments" AS b ON a."Dept_ID" = b."Dept_ID";'],
 ['LEFT JOIN Students and Departments ON Dept_ID = Dept_ID','SELECT a.*, b.* FROM "Students" AS a LEFT JOIN "Departments" AS b ON a."Dept_ID" = b."Dept_ID";'],
 ['show "Student Name" from "High Scores"','SELECT "Student Name" FROM "High Scores";'],
 ['show "x""y" from "Odd""Table"','SELECT "x""y" FROM "Odd""Table";'],
];
for(const [q,x] of tests)test(q,()=>{const r=a.answer(q,ctx);assert.equal(r.source,'schema');assert.equal(sql(q),x);assert.equal(r.kind,'answer');});
const rejects=[
 'show * from Missing','show missing from Students','show rows from Students where Missing = 10',
 'show rows from Students where Marks = NULL','show rows from Students limit 0','show rows from Students limit 1001',
 'join Students and Departments','join Students and Students on Dept_ID = Dept_ID','join Students and Departments on Marks = Missing',
 'show rows from Students; DROP TABLE Students','show rows from Students where Name = \'x\'; DELETE FROM Students;',
 'show * from Students WHERE Marks > 80 OR 1=1','show * from Students where Marks = (SELECT 1)',
 'select * from Students union select * from Departments','delete Students','update Students set Marks = 99','drop table Students',
 'average Name from Students','count rows in Students order by Marks','show * from Students group by City',
 'show rows from Students where Marks = 1 --comment','show rows from Students where City = \'unclosed',
];
for(const q of rejects)test('Reject: '+q,()=>{const r=a.answer(q,ctx);assert.notEqual(r.kind,'answer',JSON.stringify(r));assert.ok(!r.topics.some(t=>t.sql));});
test('table list metadata',()=>{const r=a.answer('List tables',ctx);assert.match(r.topics[0].explanation,/Students \(table, 5 visible columns\)/);assert.match(r.topics[0].explanation,/High Scores \(view/);});
test('views only',()=>{const r=a.answer('List views',ctx);assert.match(r.topics[0].explanation,/High Scores/);assert.doesNotMatch(r.topics[0].explanation,/Students/);});
test('describe table and types',()=>assert.match(a.answer('describe table Students',ctx).topics[0].explanation,/Marks — INTEGER/));
test('quoted object',()=>assert.match(a.answer('columns in "High Scores"',ctx).topics[0].explanation,/Student Name — TEXT/));
test('empty schema',()=>assert.match(a.answer('List tables',{name:'Blank',objects:[]}).topics[0].explanation,/No tables/));
test('unavailable schema',()=>assert.match(a.answer('List tables').message,/No active schema/));
test('switch schema, no stale name',()=>assert.match(a.answer('show all students',{name:'Blank',objects:[]}).message,/not found/));
test('metadata only',()=>{const s=a.readContext({...ctx,history:['PRIVATE'],objects:[{name:'X',type:'table',sql:'PRIVATE',rows:['PRIVATE'],columns:[{name:'X',type:'TEXT',value:'PRIVATE'}]}]});assert.doesNotMatch(JSON.stringify(s),/PRIVATE/);});
test('limits bounded',()=>{const s=a.readContext({objects:Array.from({length:210},(_,i)=>({name:'T'+i,type:'table',columns:Array.from({length:260},(_,j)=>({name:'c'+j}))}))});assert.equal(s.objects.length,200);assert.equal(s.objects[0].columns.length,256);assert.ok(s.truncated);});
test('tutor no prior feedback',()=>assert.match(a.answer('Explain last error',ctx).message,/No recent SQL Tutor/));
test('tutor correction preview',()=>{const r=a.answer('Explain last error',ctx,{title:'Table not found',explanation:'Check the table',tip:'Review',correction:'SELECT * FROM "Students";',candidates:['Students']});assert.equal(r.source,'tutor');assert.equal(r.topics[0].sql,'SELECT * FROM "Students";');assert.match(r.topics[0].explanation,/Possible names: Students/);});
test('concept preserved',()=>assert.equal(a.answer('What is a primary key?',ctx).topics[0].id,'pk'));
test('unknown non DB',()=>assert.equal(a.answer('weather today',ctx).kind,'unknown'));
