const fs=require('fs'),path=require('path'),http=require('http'),assert=require('assert/strict');
const pw=require(process.env.PLAYWRIGHT_MODULE||'playwright'),root=path.resolve(__dirname,'..');
const types={'.html':'text/html','.js':'text/javascript','.mjs':'text/javascript','.wasm':'application/wasm','.json':'application/json','.webmanifest':'application/manifest+json','.css':'text/css','.png':'image/png','.pdf':'application/pdf'};
const server=http.createServer((q,r)=>{const url=new URL(q.url,'http://localhost');let f=path.resolve(root,url.pathname.slice(1)||'index.html');if(!f.startsWith(root+path.sep))return r.writeHead(403).end();fs.readFile(f,(e,b)=>{if(e)return r.writeHead(404).end();r.setHeader('Content-Type',types[path.extname(f)]||'application/octet-stream');r.end(b)})});
let n=0;const pass=s=>{n++;console.log('PASS '+s)};
async function ready(p){await p.waitForFunction(()=>document.querySelector('#notice')?.textContent.includes('Ready. Your practice database'),null,{timeout:45000})}
const req=(p,r,d={})=>p.evaluate(([r,d])=>classroomRequest(r,d),[r,d]);
(async()=>{let b;try{
await new Promise(r=>server.listen(0,'127.0.0.1',r));const u=process.env.SQLCLASSROOM_URL||'http://127.0.0.1:'+server.address().port+'/';
const engine=process.env.BROWSER||'chromium',opts={headless:true};if(process.env.BROWSER_EXE)opts.executablePath=process.env.BROWSER_EXE;
b=await pw[engine].launch(opts);
const profile=engine==='webkit'?pw.devices['iPhone 13']:pw.devices['Pixel 7'];
let c=await b.newContext(profile);
try{const p=await c.newPage(),errors=[];p.on('pageerror',e=>errors.push(e.message));
await p.addInitScript(()=>{Object.defineProperty(navigator,'getInstalledRelatedApps',{configurable:true,value:async()=>[]})});
await p.goto(u);await ready(p);await p.locator('#installApp').click();assert.ok(await p.locator('#installPanel').isVisible());assert.equal(await p.locator('#installPlatform').inputValue(),engine==='webkit'?'ios':'android');pass(engine+' correct phone detection and dialog');
for(const value of ['ios','android','mac','windows','other']){await p.locator('#installPlatform').selectOption(value);assert.equal(await p.locator('#installSteps li').count(),3);assert.ok(await p.locator('#installDone').isVisible());assert.ok(await p.locator('#installCopy').isVisible());assert.ok(await p.locator('#installManual').isVisible()||await p.locator('#installNative').isVisible());assert.equal(await p.locator('#installWindows').isVisible(),value==='windows');}
pass('All five platform selections have actionable controls');
await p.locator('#installPlatform').selectOption('ios');assert.ok(await p.locator('#installManual').isVisible());assert.match(await p.locator('#installSteps').innerText(),/Share.*Add to Home Screen/s);await p.locator('#installManual').click();assert.match(await p.locator('#installMessage').innerText(),/browser menu/);await p.locator('#installDone').click();assert.equal(await p.locator('#installPanel').isVisible(),false);pass('iPhone manual install flow and Done action');
assert.ok(await p.evaluate(()=>document.documentElement.scrollWidth<=innerWidth));pass('Mobile width without overflow');
let r=await req(p,'run',{sql:'SELECT COUNT(*) FROM EMP;'});assert.equal(r.error,null);assert.deepEqual(r.results[0].rows,[[14]]);pass('SQLite SQL executes');
await p.locator('#installApp').click();await p.evaluate(()=>dispatchEvent(new Event('appinstalled')));assert.equal(await p.locator('.install-bar').isVisible(),false);assert.equal(await p.locator('#installPanel').isVisible(),false);pass('Install event hides entire banner and closes dialog');
assert.deepEqual(errors,[]);pass('No page errors');
}finally{await c.close()}
for(const kind of ['standalone','legacy-ios','related','not-installed','unavailable']){
 c=await b.newContext(profile);
 try{const p=await c.newPage();await p.addInitScript(k=>{
  if(k==='standalone'){const real=window.matchMedia.bind(window);window.matchMedia=q=>q==='(display-mode: standalone)'?{matches:true,media:q,addEventListener(){},removeEventListener(){}}:real(q)}
  if(k==='legacy-ios')Object.defineProperty(navigator,'standalone',{configurable:true,value:true});
  Object.defineProperty(navigator,'getInstalledRelatedApps',{configurable:true,value:k==='unavailable'?async()=>{throw Error('not available')}:async()=>k==='related'?[{platform:'webapp',url:'https://oneproblemtools.github.io/sql-classroom/manifest.webmanifest'}]:[]});
 },kind);
 await p.goto(u);await ready(p);let expected=['standalone','legacy-ios','related'].includes(kind);await p.waitForFunction(h=>document.querySelector('.install-bar').hidden===h,expected);assert.equal(await p.locator('.install-bar').isVisible(),!expected);
 await p.reload();await ready(p);await p.waitForFunction(h=>document.querySelector('.install-bar').hidden===h,expected);assert.equal(await p.locator('.install-bar').isVisible(),!expected);pass('Detection '+kind+' on cold launch and reload');
 }finally{await c.close()}
}
if(engine==='chromium'){
 c=await b.newContext(profile);try{const p=await c.newPage();await p.addInitScript(()=>Object.defineProperty(navigator,'getInstalledRelatedApps',{configurable:true,value:async()=>[]}));await p.goto(u);await ready(p);
 await p.evaluate(()=>{const e=new Event('beforeinstallprompt',{cancelable:true});e.prompt=async()=>{window.__called=true};e.userChoice=Promise.resolve({outcome:'dismissed'});dispatchEvent(e)});
 await p.locator('#installApp').click();assert.ok(await p.locator('#installNative').isVisible());await p.locator('#installNative').click();assert.equal(await p.evaluate(()=>window.__called),true);assert.ok(await p.locator('#installManual').isVisible());pass('Direct prompt event and cancellation fallback (simulated)');
 }finally{await c.close()}
}
console.log('TOTAL '+n+' PASS')
}catch(e){console.error('FAIL '+e.stack);process.exitCode=1}finally{if(b)await b.close();server.close()}})();