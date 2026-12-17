const {test}=require('node:test'),assert=require('node:assert/strict'),a=require('../assistant.js');
const ctx={workspaceId:'college',libraryEpoch:'a',name:'College',objects:[{name:'Students',type:'table',columns:[{name:'Name',type:'TEXT'},{name:'Marks',type:'INTEGER'}]}]};
const phrases=[
 ['Primary key kya hoti hai?','pk'],['foreign key kia hoti ha?','fk'],['DBMS kya hai?','dbms'],['SQLite ko samjhao','sqlite'],['GROUP BY samjhao','groupby'],['Normalization kya hai?','normalization'],['1NF kya hai?','1nf'],['kya hai SQL?','sql'],['WHERE kaise kaam karta hai','where'],['DML batao','dml'],['SELECT kya hai?','select'],['3NF kya hoti hai?','3nf']
];
for(const [q,id] of phrases)test(q,()=>{const r=a.answer(q,ctx);assert.equal(r.kind,'answer');assert.equal(r.language,'roman');assert.equal(r.topics[0].id,id);assert.match(r.message,/Offline/);assert.notEqual(r.topics[0].explanation,a.answer(r.topics[0].title,ctx).topics[0]?.explanation);});
for(const [q,ids] of [['INNER JOIN aur LEFT JOIN mein kya farq hai?',['inner','left']],['primary key aur foreign key main farq kya hai?',['pk','fk']],['DDL or DML mein farq hai?',['ddl','dml']]])test(q,()=>assert.deepEqual(a.answer(q,ctx).topics.map(t=>t.id),ids));
test('All original topic explanations have a Roman Urdu translation',()=>assert.equal(a.romanTopicCount,a.topicCount));
test('English selected accepts Roman question and answers in English',()=>assert.match(a.answer('Primary key kya hoti hai?',ctx,null,'english').topics[0].explanation,/identifies each row uniquely/));
test('Roman Urdu selected translates English question',()=>assert.match(a.answer('What is a foreign key?',ctx,null,'roman').topics[0].explanation,/refer karti hai/));
test('English by default',()=>assert.equal(a.answer('What is a primary key?',ctx).language,undefined));
const schema=[
 ['Students ke records kitne hain?','SELECT COUNT(*) AS "row_count" FROM "Students";'],
 ['Students ke sab records dikhao','SELECT * FROM "Students";'],
 ['Students se Name, Marks dikhao','SELECT "Name", "Marks" FROM "Students";'],
 ['Students mein Marks ka average batao','SELECT AVG("Marks") AS "average" FROM "Students";'],
 ['Students mein Marks 80 se zyada walay records dikhao','SELECT * FROM "Students" WHERE "Marks" > 80;'],
 ['Students main Marks 80 se kam wale rows batao','SELECT * FROM "Students" WHERE "Marks" < 80;']
];
for(const [q,sql] of schema)test(q,()=>{const r=a.answer(q,ctx);assert.equal(r.language,'roman');assert.equal(r.source,'schema');assert.equal(r.topics[0].sql,sql);});
test('tables and columns metadata',()=>{assert.match(a.answer('Tables dikhao',ctx).topics[0].explanation,/Students/);assert.match(a.answer('Students ke columns dikhao',ctx).topics[0].explanation,/Marks/);});
test('Tutor Roman framing preserves original diagnostic',()=>{const r=a.answer('last error samjhao',ctx,{title:'Table not found',explanation:'Check spelling',tip:'Review'});assert.equal(r.source,'tutor');assert.match(r.topics[0].explanation,/Check spelling/);});
for(const q of ['weather kya hai?','cricket samjhao','Students ke sab records dikhao; DROP TABLE Students','Students se Name, Missing dikhao','Students mein Marks 80 se zyada walay records dikhao; DELETE FROM Students','Primary key kya hai aur pizza batao','<script>SQL kya hai</script>'])test('Reject '+q,()=>assert.equal(a.answer(q,ctx).kind,'unknown'));
test('English schema literal containing Urdu cue remains English and exact',()=>assert.equal(a.answer("show rows from Students where Name = 'hai'",ctx).topics[0].sql,`SELECT * FROM "Students" WHERE "Name" = 'hai';`));
const entries=Array.from({length:22},(_,i)=>({q:'Question '+i,lang:'auto',result:{private:'not stored'}}));
test('History last 20 only, no stored answer or tutor payload',()=>{const raw=a.encodeHistory(ctx,entries);assert.doesNotMatch(raw,/private|result/);const e=a.decodeHistory(ctx,raw);assert.equal(e.length,20);assert.equal(e[0].q,'Question 2');});
test('History reload preserves language',()=>assert.deepEqual(a.decodeHistory(ctx,a.encodeHistory(ctx,[{q:'PK kya hai?',lang:'roman'}])),[{q:'PK kya hai?',lang:'roman'}]));
for(const changed of [{...ctx,workspaceId:'other'},{...ctx,libraryEpoch:'b'},{...ctx,name:'Other'},{...ctx,objects:[]}])test('History does not cross '+JSON.stringify(changed).slice(0,80),()=>assert.deepEqual(a.decodeHistory(changed,a.encodeHistory(ctx,entries)),[]));
for(const raw of ['<script>','{}','{"version":2}',null,'x'.repeat(128001)])test('Invalid history is ignored '+String(raw).slice(0,12),()=>assert.deepEqual(a.decodeHistory(ctx,raw),[]));
test('Overlong or invalid language entries are omitted',()=>assert.deepEqual(a.decodeHistory(ctx,a.encodeHistory(ctx,[{q:'x'.repeat(501),lang:'auto'},{q:'ok',lang:'invalid'},{q:'okay',lang:'english'}])),[{q:'okay',lang:'english'}]));
test('Metadata larger than storage budget not persisted',()=>assert.equal(a.encodeHistory({...ctx,objects:[{name:'X'.repeat(100001),type:'table',columns:[]}]},entries),null));
