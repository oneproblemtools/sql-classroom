const fs=require('fs'),path=require('path'),http=require('http'),assert=require('assert/strict');
const pw=require(process.env.PLAYWRIGHT_MODULE||'playwright'),root=path.resolve(__dirname,'..'),book=JSON.parse(fs.readFileSync(path.join(root,'book.json')));
const mime={'.html':'text/html','.js':'text/javascript','.mjs':'text/javascript','.json':'application/json','.wasm':'application/wasm','.css':'text/css','.png':'image/png','.pdf':'application/pdf','.webmanifest':'application/manifest+json'};
const server=http.createServer((q,r)=>{const p=path.resolve(root,new URL(q.url,'http://localhost').pathname.slice(1)||'index.html');if(!p.startsWith(root+path.sep))return r.writeHead(403).end();fs.readFile(p,(e,b)=>{if(e)return r.writeHead(404).end();r.setHeader('Content-Type',mime[path.extname(p)]||'application/octet-stream');r.end(b)})});
let n=0;const pass=s=>{console.log('PASS '+s);n++};
const ready=async p=>{await p.waitForFunction(()=>document.querySelector('#notice')?.textContent.includes('Ready. Your practice database'),null,{timeout:45000});await p.waitForFunction(()=>document.querySelector('#bookChoice').options.length===35)};
(async()=>{let browser,context;try{
 await new Promise(r=>server.listen(0,'127.0.0.1',r));const url='http://127.0.0.1:'+server.address().port+'/';
 const browserType=process.env.BROWSER||'chromium';browser=await pw[browserType].launch({headless:true,...(process.env.BROWSER_EXE?{executablePath:process.env.BROWSER_EXE}:{})});
 context=await browser.newContext({viewport:{width:1440,height:900}});const p=await context.newPage(),errors=[];p.on('pageerror',e=>errors.push(e.message));
 await p.goto(url);await ready(p);
 await p.locator('#bookDetails summary').first().click();
 for(const item of book.examples){
  await p.locator('#bookChoice').selectOption(String(item.id));assert.equal(await p.locator('#bookSolutionPanel').isVisible(),false);
  await p.locator('#bookSolution').click();
  assert.equal(await p.locator('#bookSolutionText').textContent(),item.oracleSolution);
  assert.equal(await p.locator('#bookSolutionProvenance').textContent(),item.solutionProvenance);
  assert.equal(await p.locator('#bookSQLiteText').isVisible(),false);
  assert.equal(await p.locator('#bookSQLiteText').textContent(),item.solution);
  pass('Oracle display matches catalog, SQLite reference separate: '+item.id);
 }
 const select=async id=>p.locator('#bookChoice').selectOption(String(id));
 await select(20);await p.locator('#bookSolution').click();assert.match(await p.locator('#bookSolutionText').textContent(),/\(\+\)/);
 await p.locator('#bookSQLiteDetails summary').click();assert.match(await p.locator('#bookSQLiteText').textContent(),/LEFT JOIN/);pass('legacy outer join visible; translated LEFT JOIN separately available');
 const state=await p.evaluate(()=>classroomRequest('state'));
 await select(23);await p.locator('#bookAnswer').fill(book.examples[22].oracleSolution);await p.locator('#bookCheck').click();
 await p.waitForFunction(()=>document.querySelector('#bookFeedback').textContent.includes('Correct on both practice datasets.'));
 assert.match(await p.locator('#bookSolutionText').textContent(),/> ANY/);assert.ok(await p.locator('#bookSolutionPanel').isVisible());pass('Check answer shows Oracle-style ANY solution');
 await select(24);await p.locator('#bookLoad').click();assert.equal(await p.locator('#query').inputValue(),book.examples[23].oracleSolution);
 assert.equal(await p.locator('#sqlDialect').inputValue(),'auto');assert.deepEqual((await p.evaluate(()=>classroomRequest('state'))).history,state.history);pass('Load retains exact catalog SQL without executing');
 await select(29);await p.locator('#bookRun').click();await p.waitForFunction(()=>document.querySelector('#bookFeedback').textContent.includes('DESC TRAINING'));
 assert.match(await p.locator('#bookFeedback').innerText(),/NUMBER PRIMARY KEY/);assert.match(await p.locator('#bookFeedback').innerText(),/VARCHAR2/);
 assert.ok(!(await p.evaluate(()=>classroomRequest('state'))).objects.some(o=>o.name==='TRAINING'));pass('Oracle DDL executes only in isolated sample');
 await p.setViewportSize({width:390,height:844});assert.ok(await p.evaluate(()=>document.documentElement.scrollWidth<=innerWidth));pass('Chapter 8 mobile layout has no overflow');
 await p.waitForFunction(()=>document.querySelector('#offlineStatus')?.textContent==='Offline cache ready',null,{timeout:60000});
 await context.setOffline(true);await p.reload();await ready(p);await p.locator('#bookDetails summary').first().click();await select(24);await p.locator('#bookSolution').click();assert.match(await p.locator('#bookSolutionText').textContent(),/> ALL/);
 await p.locator('#bookRun').click();await p.waitForFunction(()=>document.querySelector('#bookFeedback').querySelector('table'));assert.equal(await p.locator('#bookFeedback .lesson-error').count(),0);pass('Chapter 8 Oracle solution and output remain available offline');
 assert.deepEqual(errors,[]);pass('No browser JavaScript errors');console.log('TOTAL '+n+' PASS');
 }catch(e){console.error(e);process.exitCode=1}finally{if(context)await context.close();if(browser)await browser.close();server.close()}})();
