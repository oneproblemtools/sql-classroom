const fs=require('node:fs'),path=require('node:path'),http=require('node:http'),crypto=require('node:crypto'),assert=require('node:assert/strict');
const pw=require(process.env.PLAYWRIGHT_MODULE||'playwright'),root=path.resolve(__dirname,'..');
const files=new Map(),mime={'.html':'text/html','.js':'text/javascript','.mjs':'text/javascript','.json':'application/json','.wasm':'application/wasm','.css':'text/css','.png':'image/png','.pdf':'application/pdf','.webmanifest':'application/manifest+json'};
const oldSW=fs.readFileSync(path.join(root,'sw.js'),'utf8'),oldVersion=oldSW.match(/const VERSION="([^"]+)"/)[1],nextVersion=oldVersion+'.qa';
const hash=b=>crypto.createHash('sha256').update(b).digest('hex');
const oldHTML=fs.readFileSync(path.join(root,'index.html'),'utf8'),nextHTML=oldHTML.replaceAll(oldVersion,nextVersion);
const hashes=JSON.parse(oldSW.match(/const ASSET_HASHES=(\{.*?\});\r?\n/)[1]);
hashes['./']=hash(nextHTML);hashes['./index.html']=hash(nextHTML);
const manifest=JSON.stringify(hashes),nextCache='sql-classroom-'+nextVersion+'-'+hash(manifest).slice(0,12);
const nextSW=oldSW.replace(/^const VERSION=.*?;\r?\n/,'const VERSION='+JSON.stringify(nextVersion)+';const CACHE='+JSON.stringify(nextCache)+';const ASSET_HASHES='+manifest+';\n');
let next=false;
const server=http.createServer((q,r)=>{
 const pathname=new URL(q.url,'http://localhost').pathname,f=path.resolve(root,pathname.slice(1)||'index.html');
 if(!f.startsWith(root+path.sep))return r.writeHead(403).end();
 let data;try{if(next&&path.basename(f)==='sw.js')data=nextSW;else if(next&&path.basename(f)==='index.html')data=nextHTML;else {if(!files.has(f))files.set(f,fs.readFileSync(f));data=files.get(f);}}catch{return r.writeHead(404).end()}
 r.setHeader('Content-Type',mime[path.extname(f)]||'application/octet-stream');r.setHeader('Cache-Control','no-store');r.end(data);
});
let n=0;const pass=s=>{console.log('PASS '+s);n++};
const ready=p=>p.waitForFunction(()=>document.querySelector('#notice')?.textContent.includes('Ready. Your practice database'),null,{timeout:45000});
const run=(p,sql)=>p.evaluate(sql=>classroomRequest('run',{sql,dialect:'sqlite'}),sql);
const message=(p,pattern)=>p.waitForFunction(pattern=>document.querySelector('#updateReadyMessage').textContent.includes(pattern),pattern,{timeout:45000});
(async()=>{let b,c;try{
 await new Promise(resolve=>server.listen(0,'127.0.0.1',resolve));const url='http://127.0.0.1:'+server.address().port+'/';
 const opts={headless:true};if(process.env.BROWSER_EXE)opts.executablePath=process.env.BROWSER_EXE;
 b=await pw.chromium.launch(opts);c=await b.newContext();const p=await c.newPage(),errors=[];p.on('pageerror',err=>errors.push(err.message));
 await p.goto(url);await ready(p);await p.waitForFunction(()=>document.querySelector('#offlineStatus')?.textContent==='Offline cache ready',null,{timeout:60000});
 assert.equal(await p.locator('#updateAction').isVisible(),false);pass('no update button before verified update');
 assert.equal((await run(p,"CREATE TABLE update_probe(v TEXT); INSERT INTO update_probe VALUES ('persisted');")).error,null);
 await p.locator('#query').fill('SELECT v FROM update_probe;');
 next=true;await p.locator('#openSettings').click();await p.locator('#checkUpdates').click();await p.locator('#updateRestart').waitFor({timeout:60000});pass('verified next version exposes real restart button');
 assert.equal((await run(p,"BEGIN; INSERT INTO update_probe VALUES ('uncommitted');")).error,null);
 await p.locator('#closeSettings').click();await p.locator('#updateAction').click();await message(p,'COMMIT or ROLLBACK');assert.ok(await p.locator('#settingsDialog.quick-update').isVisible());assert.equal((await p.evaluate(()=>classroomRequest('state'))).transaction,true);pass('open transaction prevents activation');
 assert.equal((await run(p,'ROLLBACK;')).error,null);
 // Prevent draft persistence temporarily, exercise actual storage safeguard.
 await p.locator('#closeSettings').click();
 await p.evaluate(()=>{window.__realSetItem=Storage.prototype.setItem;Storage.prototype.setItem=function(){throw Error('QA quota')};});
 await p.locator('#query').fill('SELECT v FROM update_probe; -- draft');
 await p.locator('#openSettings').click();
 await p.locator('#updateRestart').click();await message(p,'save or export');pass('unsaved draft blocks restart');
 await p.evaluate(()=>{Storage.prototype.setItem=window.__realSetItem;delete window.__realSetItem});
 await p.locator('#closeSettings').click();await p.locator('#query').fill('SELECT v FROM update_probe; -- preserved draft');await p.locator('#openSettings').click();
 const two=await c.newPage();await two.goto(url,{waitUntil:'domcontentloaded'});
 await p.locator('#updateRestart').click();await message(p,'Close all other SQL Classroom windows');await two.close();pass('second app window blocks activation');
 // Restore the new cache after intentionally damaging it, without disturbing current cache.
 const damaged=await p.evaluate(async cache=>{const c=await caches.open(cache);return c.delete(new URL('./engine.mjs',location.href).href)},nextCache);assert.equal(damaged,true);
 await c.setOffline(true);await p.locator('#updateRestart').click();await message(p,'incomplete');
 assert.equal(await p.locator('meta[name=classroom-version]').getAttribute('content'),oldVersion);pass('incomplete waiting cache cannot activate offline');
 await c.setOffline(false);
 const repair=await p.evaluate(async()=>{const r=await navigator.serviceWorker.getRegistration();return new Promise((res,rej)=>{const m=new MessageChannel(),timer=setTimeout(()=>rej(Error('repair timeout')),45000);m.port1.onmessage=e=>{clearTimeout(timer);res(e.data)};r.waiting.postMessage({type:'offline-repair'},[m.port2])})});
 assert.deepEqual(repair.missing,[]);pass('waiting cache repair succeeds online');
 await p.locator('#closeSettings').click();await c.setOffline(true);await p.locator('#updateAction').click();
 await p.waitForFunction(v=>document.querySelector('meta[name=classroom-version]')?.content===v,nextVersion,{timeout:60000});
 await ready(p);await p.waitForFunction(()=>document.querySelector('#offlineStatus')?.textContent==='Offline cache ready',null,{timeout:60000});
 assert.equal(await p.locator('#query').inputValue(),'SELECT v FROM update_probe; -- preserved draft');
 assert.deepEqual((await run(p,'SELECT v FROM update_probe;')).results[0].rows,[['persisted']]);pass('verified offline restart reloads new version, preserves data and draft');
 assert.equal(await p.locator('#updateAction').isVisible(),false);assert.deepEqual(errors,[]);pass('no stale update button or browser errors');
 console.log('TOTAL '+n+' PASS');
 }catch(e){console.error(e);process.exitCode=1}finally{if(c)await c.close();if(b)await b.close();server.close()}})();
