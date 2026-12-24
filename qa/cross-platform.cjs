const fs=require('fs'),path=require('path'),http=require('http'),assert=require('assert/strict');
const pw=require(process.env.PLAYWRIGHT_MODULE||'playwright'),root=path.resolve(__dirname,'..');
const mime={'.html':'text/html','.js':'text/javascript','.mjs':'text/javascript','.wasm':'application/wasm','.json':'application/json','.webmanifest':'application/manifest+json','.css':'text/css','.png':'image/png','.pdf':'application/pdf'};
const server=http.createServer((q,r)=>{let u=new URL(q.url,'http://localhost');if(!u.pathname.startsWith('/sql-classroom/'))return r.writeHead(404).end();let f=path.resolve(root,u.pathname.slice('/sql-classroom/'.length)||'index.html');if(!f.startsWith(root+path.sep))return r.writeHead(403).end();fs.readFile(f,(e,b)=>{if(e)return r.writeHead(404).end();r.setHeader('Content-Type',mime[path.extname(f)]||'application/octet-stream');r.end(b)})});
let n=0;function pass(s){n++;console.log('PASS '+s)}
const req=(p,r,d={})=>p.evaluate(([r,d])=>classroomRequest(r,d),[r,d]);
async function run(p,sql){const r=await req(p,'run',{sql});assert.equal(r.error,null,JSON.stringify(r.error));return r.results.filter(x=>x.columns).map(x=>({columns:x.columns,rows:x.rows}))}
async function ready(p){await p.waitForFunction(()=>document.querySelector('#notice')?.textContent.includes('Ready. Your practice database'),null,{timeout:45000})}
(async()=>{let b,c;try{
const live=process.env.SQLCLASSROOM_URL;let u=live;if(!live){await new Promise(r=>server.listen(0,'127.0.0.1',r));u='http://127.0.0.1:'+server.address().port+'/sql-classroom/'}
const browser=process.env.BROWSER||'chromium',device=process.env.DEVICE||'desktop';
b=await pw[browser].launch({headless:true,...(process.env.BROWSER_EXE?{executablePath:process.env.BROWSER_EXE}:{})});
c=await b.newContext(device==='desktop'?{viewport:{width:1440,height:900}}:pw.devices[device]);
const p=await c.newPage(),errors=[];p.on('pageerror',e=>errors.push(e.message));p.on('dialog',d=>d.accept());await p.addInitScript(()=>window.addEventListener('beforeinstallprompt',e=>{if(e.isTrusted){e.preventDefault();e.stopImmediatePropagation()}},true));await p.goto(u);await ready(p);assert.ok(await p.evaluate(()=>isSecureContext));pass('Cold start '+process.platform+' '+browser+' '+device);
const counts='SELECT (SELECT COUNT(*) FROM EMP),(SELECT COUNT(*) FROM DEPT),(SELECT COUNT(*) FROM SALGRADE),(SELECT COUNT(*) FROM Students)';
assert.deepEqual((await run(p,counts))[0].rows,[[14,4,5,7]]);assert.equal((await req(p,'state')).objects.length,7);pass('Seven tables and original records');
const [lessons,exercises,book]=await p.evaluate(async()=>Promise.all(['lessons.json','practice.json','book.json'].map(f=>fetch('./'+f).then(r=>r.json()))));
assert.equal(lessons.length,62);assert.equal(exercises.length,86);assert.equal(book.examples.filter(x=>!x.printedSql).length,35);assert.ok(book.examples.some(x=>x.printedSql));
const version=(await req(p,'state')).version;
for(const l of lessons)for(const [i,e] of l.examples.entries()){let r=await req(p,'lesson-run',{lesson:l.id,example:i});assert.equal(r.error,null,JSON.stringify(r.error));let a=r.results.filter(x=>x.columns).map(x=>({columns:x.columns,rows:x.rows}));if(e.sql.trim()==='SELECT sqlite_version() AS Engine_Version;')assert.deepEqual(a,[{columns:['Engine_Version'],rows:[[version]]}]);else if(e.sql.includes('EXPLAIN QUERY PLAN'))assert.match(a[0].rows[0][3],/SEARCH Students USING INDEX idx_students_city/);else assert.deepEqual(a,e.preview);pass('Lesson '+l.id+' example '+(i+1))}
for(const e of exercises){let r=await req(p,'practice-check',{id:e.id,sql:e.solution});assert.equal(r.correct,true,JSON.stringify(r));assert.equal(r.fixturesPassed,2);pass('Guided '+e.id)}
for(const e of book.examples){let r=await req(p,'book-run',{id:e.id});assert.equal(r.error,null,e.title);pass('Book sample '+e.id);if(e.kind==='select'){let g=await req(p,'book-check',{id:e.id,sql:e.solution});assert.equal(g.correct,true,e.title);assert.equal(g.fixturesPassed,2);pass('Book grading '+e.id)}}
let a=await req(p,'assessment-builtin');let g=await req(p,'assessment-test',{submission:{assignmentId:a.assignmentId,student:'QA Student',roll:'QA001',answers:[exercises[0].solution,exercises[1].solution,exercises[14].solution,'UPDATE Students SET Marks=Marks+5 WHERE Marks<60;','CREATE TABLE LabNotes (Note_ID INTEGER PRIMARY KEY, Note TEXT NOT NULL);']}});assert.equal(g.total,12);pass('Built-in test');
for(const id of ['learnMode','guidedMode','testMode','teacherMode','practiceMode']){await p.locator('#'+id).click();assert.ok(await p.evaluate(()=>document.documentElement.scrollWidth<=innerWidth),id);pass('Responsive '+id)}
await p.locator('#installApp').click();assert.ok(await p.locator('#installPanel').isVisible());await p.locator('#installClose').click();pass('Install options');
await req(p,'book-expand');assert.deepEqual((await run(p,counts))[0].rows,[[30,8,8,7]]);pass('Extra data');
await run(p,'CREATE TABLE CrossQA(id INTEGER PRIMARY KEY); INSERT INTO CrossQA VALUES(42);');await p.reload();await ready(p);assert.deepEqual((await run(p,'SELECT * FROM CrossQA'))[0].rows,[[42]]);pass('Data persists');
await p.waitForFunction(()=>document.querySelector('#offlineStatus')?.textContent.includes('Offline cache ready')&&!!navigator.serviceWorker.controller,null,{timeout:30000});pass('Service worker active');
if(live)await c.setOffline(true);else await new Promise(r=>{server.close(r);server.closeAllConnections?.()});
await p.reload();await ready(p);assert.deepEqual((await run(p,'SELECT * FROM CrossQA'))[0].rows,[[42]]);assert.deepEqual((await run(p,counts))[0].rows,[[30,8,8,7]]);pass('Offline reload and queries');assert.equal((await req(p,'book-check',{id:1,sql:book.examples[0].solution})).correct,true);pass('Offline grading');
assert.equal(await p.evaluate(async()=>{let r=await fetch('./SQL_Classroom_Student_Guide.pdf');return r.ok&&new TextDecoder().decode((await r.arrayBuffer()).slice(0,4))==='%PDF'}),true);pass('Offline PDF');
assert.deepEqual(errors,[]);pass('No page errors');console.log('TOTAL '+n+' PASS')
}catch(e){console.error('FAIL '+e.stack);process.exitCode=1}finally{if(c)await c.close();if(b)await b.close();if(server.listening)server.close()}})();