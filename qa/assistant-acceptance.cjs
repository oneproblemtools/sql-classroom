const fs=require('node:fs'),path=require('node:path'),http=require('node:http'),os=require('node:os'),cp=require('node:child_process'),assert=require('node:assert/strict');
const pw=require(process.env.PLAYWRIGHT_MODULE||'playwright'),root=path.resolve(__dirname,'..'),engine=process.env.BROWSER||'chromium',native=process.env.NATIVE==='1';
const mime={'.html':'text/html','.js':'text/javascript','.mjs':'text/javascript','.wasm':'application/wasm','.json':'application/json','.webmanifest':'application/manifest+json','.css':'text/css','.png':'image/png','.pdf':'application/pdf'};
let blackout=false;const server=http.createServer((q,r)=>{if(blackout){r.writeHead(503).end("QA server unavailable");return;}const f=path.resolve(root,new URL(q.url,'http://localhost').pathname.slice(1)||'index.html');if(!f.startsWith(root+path.sep))return r.writeHead(403).end();fs.readFile(f,(e,b)=>{if(e)return r.writeHead(404).end();r.setHeader('Content-Type',mime[path.extname(f)]||'application/octet-stream');r.end(b)})});
let n=0,proc,dir,b,c,page,diagnostics=[];const pass=s=>{console.log('PASS '+s);n++};
(async()=>{try{
 let u;if(native){dir=fs.mkdtempSync(path.join(os.tmpdir(),'sql-assistant-'));const app=path.resolve(__dirname,'..');proc=cp.spawn(path.join(app,'runtime','python.exe'),['-u',path.join(app,'app.py'),'--no-browser','--port','0','--data-dir',dir],{cwd:app,stdio:['ignore','pipe','pipe']});u=await new Promise((resolve,reject)=>{let s='';const t=setTimeout(()=>reject(Error('Native startup timeout')),20000);proc.stdout.on('data',d=>{s+=d;const m=s.match(/http:\/\/127\.0\.0\.1:\d+\//);if(m){clearTimeout(t);resolve(m[0])}});proc.on('exit',n=>{clearTimeout(t);reject(Error('Native startup exit '+n))})})}else{await new Promise(r=>server.listen(0,'127.0.0.1',r));u='http://127.0.0.1:'+server.address().port+'/'}
 b=await pw[engine].launch({headless:true,...(process.env.BROWSER_EXE?{executablePath:process.env.BROWSER_EXE}:{})});c=await b.newContext({viewport:{width:1440,height:900},reducedMotion:'reduce'});const p=await c.newPage(),errors=[],requests=[];page=p;p.on('pageerror',e=>{errors.push(e.message);diagnostics.push(e.stack)});p.on('console',m=>{if(m.type()==='error')diagnostics.push(m.text())});p.on('request',r=>requests.push(r.url()));
 await p.goto(u);await p.waitForFunction(()=>document.querySelector('#notice')?.textContent.includes('Ready. Your practice database')&&!document.querySelector('#guidedMode').disabled,null,{timeout:60000});if(!native)await p.waitForFunction(()=>document.querySelector('#offlineStatus')?.textContent==='Offline cache ready',null,{timeout:60000});
 assert.equal(await p.evaluate(()=>SQLClassroomAssistant.topicCount),220);pass('assistant assets loaded + existing SQL workspace ready');
 const open=p.locator('#openAssistant'),dialog=p.locator('#assistantDialog'),input=p.locator('#assistantQuestion'),log=p.locator('#assistantLog');const editor=p.locator('#query');
 const armClose=()=>p.evaluate(()=>{window.__qaCloseDone=false;document.querySelector('#assistantDialog').addEventListener('close',()=>{window.__qaCloseDone=true;},{once:true});});
 const waitClose=()=>p.waitForFunction(()=>window.__qaCloseDone===true);
 const closeAssistant=async()=>{await armClose();await p.locator('#assistantClose').click();await waitClose();};
 await editor.fill('SELECT 42 AS OriginalDraft;');const prior=await p.locator('#objects').innerText();
 await open.click();assert.ok(await dialog.isVisible());assert.equal(await p.evaluate(()=>document.activeElement.id),'assistantQuestion');pass('dialog opens and input focused');
 const ask=async q=>{await input.fill(q);await input.press('Enter');return await log.locator('.assistant-exchange').last().innerText()};
 assert.match(await ask('DB vs DBMS?'),/Database[\s\S]*DBMS/);
 assert.match(await log.locator('.assistant-exchange').last().innerText(),/software that creates/);pass('reported DB vs DBMS comparison works');
 assert.match(await ask('Data vs Information'),/Data[\s\S]*Information/);assert.match(await ask('What is a weak entity?'),/identifying owner/);assert.match(await ask('Normalization step by step'),/1NF[\s\S]*2NF[\s\S]*3NF/);pass('theory comparisons and worked example');
 const cats=p.locator('#assistantCategory'),topic=p.locator('#assistantTopic');
 assert.equal(await cats.locator('option').count(),9);const all=new Set();for(let i=0;i<9;i++){await cats.selectOption(String(i));for(const value of await topic.locator('option').evaluateAll(o=>o.map(x=>x.value).filter(Boolean)))all.add(value);}
 assert.ok(all.size>=218);await cats.selectOption('0');await topic.selectOption('dbms');await p.locator('#assistantTopicAsk').click();assert.match(await log.locator('.assistant-exchange').last().innerText(),/Database Management System/);pass('browse nine categories and select a topic');
 assert.match(await ask('DB aur DBMS mein kya farq hai?'),/software hai/);pass('Roman Urdu DBMS comparison');

 requests.length=0;
 assert.match(await ask('What is a primary key?'),/Primary key[\s\S]*uniquely/);assert.match(await ask('WHERE vs HAVING'),/WHERE[\s\S]*HAVING/);pass('concept answer and comparison');
 await p.getByRole('button',{name:'INNER JOIN vs LEFT JOIN',exact:true}).click();assert.match(await log.locator('.assistant-exchange').last().innerText(),/INNER JOIN[\s\S]*LEFT JOIN/);assert.ok(await log.locator('.assistant-sql').count());pass('suggested question and SQL examples');
 assert.match(await ask('What is the weather today?'),/only answer SQL and database questions/);assert.match(await ask('<img src=x onerror=alert(1)>'),/<img src=x onerror=alert\(1\)>/);assert.equal(await log.locator('img').count(),0);pass('scope guard and untrusted text rendered literally');
 assert.equal(requests.filter(x=>x.includes('/api/')||(!x.startsWith(u)&&!x.startsWith('blob:'))).length,0);assert.equal(await editor.inputValue(),'SELECT 42 AS OriginalDraft;');assert.equal(await p.locator('#objects').innerText(),prior);pass('no network/API call, schema or draft mutation while asking');

 assert.match(await p.locator('#assistantSchemaStatus').innerText(),/Active database/);
 assert.match(await ask('List tables'),/Students.*table/);assert.match(await ask('columns in Students'),/Marks.*INTEGER/i);pass('active metadata and column types');
 assert.match(await ask('Count rows in Students'),/COUNT\(\*\) AS "row_count" FROM "Students"/);const countSQL=await log.locator('.assistant-sql').last().innerText();
 assert.match(await ask('Show Name, Marks from Students where Marks >= 80 order by Marks desc limit 5'),/WHERE "Marks" >= 80 ORDER BY "Marks" DESC LIMIT 5/);
 assert.match(await ask('average Marks in Students group by City'),/AVG\("Marks"\).*GROUP BY "City"/);
 assert.match(await ask('LEFT JOIN Students and Departments on Dept_ID = Dept_ID'),/LEFT JOIN "Departments"/);pass('count, filtering, aggregate, explicit join previews');
 assert.match(await ask('Show * from NotFound'),/not found/);assert.match(await ask('show BadColumn from Students'),/not found/);assert.match(await ask('join Students and Departments'),/Specify the exact columns/);pass('missing schema and ambiguous join rejected');
 assert.match(await ask('show rows from Students; DROP TABLE Students'),/Multiple statements are not supported/);assert.equal(await log.locator('.assistant-exchange').last().locator('.assistant-sql').count(),0);
 assert.match(await ask("show rows from Students where Name = 'O''Brien'"),/O''Brien/);pass('statement and literal escaping guard');
 assert.equal(requests.filter(x=>x.includes('/api/')||(!x.startsWith(u)&&!x.startsWith('blob:'))).length,0);
 assert.equal(await editor.inputValue(),'SELECT 42 AS OriginalDraft;');assert.equal(await p.locator('#objects').innerText(),prior);pass('schema answers do not fetch, run or alter the original draft');
 await p.screenshot({path:path.join(__dirname,'assistant-turn3-'+engine+(native?'-native':'')+'-desktop.png')});
 await closeAssistant();
 await editor.fill(countSQL);await editor.focus();assert.equal(await p.evaluate(()=>document.activeElement.id),'query');await editor.press('Control+Enter');await p.waitForFunction(()=>document.querySelector('#results').textContent.includes('row_count'));pass('generated COUNT manually executes successfully');
 await editor.fill('SELECT * FROM Studentz;');await editor.press('Control+Enter');await p.waitForFunction(()=>document.querySelector('#tutorAskAssistant')?.getClientRects().length>0);
 await p.locator('#tutorAskAssistant').click();assert.match(await log.locator('.assistant-exchange').last().innerText(),/Table not found/);assert.match(await log.locator('.assistant-exchange').last().innerText(),/Students/);assert.equal(await editor.inputValue(),'SELECT * FROM Studentz;');pass('existing Tutor diagnosis and correction in assistant, failing draft preserved');
 await closeAssistant();await p.waitForFunction(()=>document.activeElement.id==='tutorAskAssistant');pass('Tutor launcher focus restored');
 await editor.fill('SELECT 42 AS OriginalDraft;');await editor.press('Control+Enter');await p.waitForFunction(()=>document.querySelector('#results').textContent.includes('42'));await open.click();assert.match(await ask('Explain last error'),/No recent SQL Tutor/);await closeAssistant();pass('successful execution clears stale Tutor error');
 await editor.fill('CREATE TABLE "Assistant Scratch" ("Test Name" TEXT, Value INTEGER);');await editor.press('Control+Enter');await p.waitForFunction(()=>document.querySelector('#objects').textContent.includes('Assistant Scratch'));await open.click();assert.match(await ask('columns in "Assistant Scratch"'),/Test Name.*TEXT/i);assert.match(await ask('show "Test Name" from "Assistant Scratch"'),/SELECT "Test Name" FROM "Assistant Scratch"/);await closeAssistant();pass('new custom schema picked up from existing state refresh');
 await editor.fill('DROP TABLE "Assistant Scratch";');p.once('dialog',d=>d.accept());await editor.press('Control+Enter');await p.waitForFunction(()=>!document.querySelector('#objects').textContent.includes('Assistant Scratch'));await open.click();assert.match(await ask('columns in "Assistant Scratch"'),/not found/);assert.equal(await log.locator('.assistant-exchange').count(),1);pass('schema removal clears stale chat and metadata');
 await closeAssistant();await editor.fill('SELECT 42 AS OriginalDraft;');await open.click();

 await p.screenshot({path:path.join(__dirname,'assistant-'+engine+(native?'-native':'')+'-desktop.png')});
 await armClose();await p.keyboard.press('Escape');await waitClose();assert.ok(!(await dialog.isVisible()));assert.equal(await p.evaluate(()=>document.activeElement.id),'openAssistant');pass('Escape closes and restores focus');
 assert.equal(await editor.inputValue(),'SELECT 42 AS OriginalDraft;');await p.waitForFunction(()=>!document.querySelector('#run').disabled);await editor.focus();await editor.press('Control+Enter');await p.waitForFunction(()=>document.querySelector('#results').textContent.includes('42'));pass('SQL execution shortcut works after dialog closes');
 await p.locator('#testMode').click();assert.ok(!(await open.isVisible()));await p.locator('#practiceMode').click();pass('assistant not shown in assessment mode');
 for(const width of [320,390,768]){await p.setViewportSize({width,height:844});await open.click();const sizes=await dialog.evaluate(el=>({w:el.getBoundingClientRect().width,v:innerWidth,h:el.getBoundingClientRect().height,vh:innerHeight,sw:el.scrollWidth,cw:el.clientWidth}));assert.ok(sizes.w<=sizes.v&&sizes.h<=sizes.vh&&sizes.sw<=sizes.cw+1,JSON.stringify(sizes));assert.ok(await p.locator('#assistantSend').isVisible());await closeAssistant();pass(width+'px layout without dialog horizontal overflow')}
 await p.setViewportSize({width:390,height:844});await p.locator('#theme').click();await open.click();assert.ok(await p.evaluate(()=>document.body.classList.contains('dark')));await ask('count rows in Students by City');await p.screenshot({path:path.join(__dirname,'assistant-'+engine+(native?'-native':'')+'-mobile-dark.png')});pass('dark theme + mobile SQL response');
 await p.locator('#assistantClear').click();assert.equal(await log.locator('.assistant-exchange').count(),0);for(let i=0;i<22;i++)await ask('SQL');assert.equal(await log.locator('.assistant-exchange').count(),20);pass('clear and bounded chat memory');
 await p.locator('#assistantClear').click();
 await p.setViewportSize({width:1440,height:900});
 assert.match(await ask('Primary key kya hoti hai?'),/har row.*uniquely identify/);
 assert.match(await ask('INNER JOIN aur LEFT JOIN mein kya farq hai?'),/dono tables.*LEFT JOIN/s);
 assert.match(await ask('Students ke records kitne hain?'),/COUNT\(\*\).*Students/s);
 assert.match(await ask('Students ke columns dikhao'),/Marks/);
 assert.match(await ask('weather kya hai?'),/sirf SQL aur database/);pass('Roman Urdu concept, comparison, schema and scope guard');
 await p.locator('#assistantLanguage').selectOption('roman');
 assert.match(await ask('What is normalization?'),/tables ko is tarah arrange/);
 assert.match(await p.locator('#assistantSuggestions').innerText(),/Primary key kya hoti hai/);
 await p.locator('#assistantLanguage').selectOption('english');
 assert.match(await ask('Primary key kya hoti hai?'),/identifies each row uniquely/);
 await p.locator('#assistantLanguage').selectOption('auto');pass('Language selector, localized chips and auto detection');
 await p.locator('#assistantClear').click();
 await ask('Count rows in Students');const preview=await log.locator('.assistant-sql').last().innerText();
 if(engine==='chromium'){
   await c.grantPermissions(['clipboard-read','clipboard-write'],{origin:new URL(u).origin});
   await log.locator('.assistant-copy').last().click();await p.waitForFunction(()=>document.querySelector('.assistant-sql-status')?.textContent==='SQL copied.');
   assert.equal(await p.evaluate(()=>navigator.clipboard.readText()),preview);pass('Copy SQL uses real clipboard and exact preview');
 }else{
   await p.evaluate(()=>Object.defineProperty(navigator,'clipboard',{configurable:true,value:{writeText:()=>Promise.reject(Error('Clipboard unavailable'))}}));
   await log.locator('.assistant-copy').last().click();await p.waitForFunction(()=>document.querySelector('.assistant-sql-status')?.textContent.includes('Copy it manually'));
   assert.equal(await p.evaluate(()=>getSelection().toString()),preview);pass('Clipboard denied fallback selects exact SQL');
 }
 await closeAssistant();await editor.fill('SELECT 123 AS KeepDraft;');const tabs=p.locator('#queryTabs [role=tab]'),before=await tabs.count(),oldTab=await p.locator('#queryTabs [role=tab][aria-selected=true]').innerText(),oldResults=await p.locator('#results').innerText();
 await open.click();await armClose();await log.locator('.assistant-open-tab').last().click();await waitClose();
 await p.waitForFunction(()=>!document.querySelector('#assistantDialog').open&&document.activeElement.id==='query');
 assert.equal(await tabs.count(),before+1);assert.equal(await editor.inputValue(),preview);assert.equal(await p.locator('#results').innerText(),oldResults);
 await p.getByRole('tab',{name:oldTab,exact:true}).click();assert.equal(await editor.inputValue(),'SELECT 123 AS KeepDraft;');pass('Open in new query tab preserves original draft and does not execute');
 await open.click();await p.locator('#assistantClear').click();await ask('Primary key kya hoti hai?');await ask('Count rows in Students');
 const saved=await p.evaluate(()=>JSON.parse(localStorage.getItem('sqlclass-assistant-history-v1')));
 assert.equal(saved.entries.length,2);assert.ok(!JSON.stringify(saved).includes('Assistant SQL'));assert.ok(!JSON.stringify(saved.entries).includes('explanation'));
 await closeAssistant();await p.reload();await p.waitForFunction(()=>document.querySelector('#notice')?.textContent.includes('Ready. Your practice database'),null,{timeout:60000});await open.click();
 assert.equal(await log.locator('.assistant-exchange').count(),2);assert.match(await log.innerText(),/Primary key kya hoti hai/);assert.match(await log.innerText(),/COUNT\(\*\)/);pass('Local history restores only bounded questions with same active schema after reload');
 await p.locator('#assistantRemember').uncheck();assert.equal(await p.evaluate(()=>localStorage.getItem('sqlclass-assistant-history-v1')),null);
 await ask('What is SQL?');assert.equal(await p.evaluate(()=>localStorage.getItem('sqlclass-assistant-history-v1')),null);
 await closeAssistant();await p.reload();await p.waitForFunction(()=>document.querySelector('#notice')?.textContent.includes('Ready. Your practice database'),null,{timeout:60000});await open.click();
 assert.equal(await log.locator('.assistant-exchange').count(),0);assert.equal(await p.locator('#assistantRemember').isChecked(),false);pass('History opt-out removes stored chat and survives reload');
 await p.locator('#assistantRemember').check();await ask('What is SQL?');await p.locator('#assistantClear').click();assert.equal(await p.evaluate(()=>localStorage.getItem('sqlclass-assistant-history-v1')),null);pass('Clear chat removes persistent history');
 await closeAssistant();await editor.fill('SELECT * FROM Studentz;');await editor.press('Control+Enter');await p.waitForFunction(()=>document.querySelector('#tutorAskAssistant')?.getClientRects().length>0);await p.locator('#tutorAskAssistant').click();assert.match(await log.innerText(),/Table not found/);assert.equal(await p.evaluate(()=>JSON.parse(localStorage.getItem('sqlclass-assistant-history-v1')).entries.length),0);pass('Tutor feedback never persisted');
 await p.locator('#assistantClear').click();await ask('Count rows in Students');await closeAssistant();
 while(await tabs.count()<10)await p.locator('#newQueryTab').click();
 await open.click();await log.locator('.assistant-open-tab').last().click();assert.ok(await dialog.isVisible());assert.equal(await tabs.count(),10);assert.match(await log.locator('.assistant-sql-status').last().innerText(),/No new tab available/);pass('Tab limit respected without overwriting draft');
 await p.screenshot({path:path.join(__dirname,'assistant-turn3-'+engine+(native?'-native':'')+'-desktop.png')});
 await closeAssistant();await p.setViewportSize({width:390,height:844});await open.click();await p.locator('#assistantLanguage').selectOption('roman');await ask('Primary key kya hoti hai?');await p.screenshot({path:path.join(__dirname,'assistant-turn3-'+engine+(native?'-native':'')+'-mobile.png')});await p.locator('#assistantLanguage').selectOption('auto');
 await closeAssistant();
 if(!native){if(engine==="webkit"){blackout=true;}else{await c.setOffline(true);}await p.reload({waitUntil:'load'});await p.waitForFunction(()=>document.querySelector('#notice')?.textContent.includes('Ready. Your practice database'),null,{timeout:60000});await open.click();assert.match(await ask('What is normalization?'),/Normalization/);assert.match(await ask('count rows in Students'),/COUNT\(\*\)/);pass(engine==='webkit'?'PWA cache reload while origin returns 503':'PWA offline reload and answer with internet disconnected');}
 assert.deepEqual(errors,[]);pass('no uncaught JavaScript exceptions');console.log('TOTAL '+n+' PASS');
}catch(e){console.error('FAIL '+e.stack);if(page){console.error('NOTICE',await page.locator('#notice').textContent().catch(()=>'missing'));console.error('DIAGNOSTICS',diagnostics);await page.screenshot({path:'assistant-turn03-native-failure.png'}).catch(()=>{})}process.exitCode=1}finally{await c?.close();await b?.close();if(proc)proc.kill();server.close();if(dir)try{fs.rmSync(dir,{recursive:true,force:true})}catch{}}})();
