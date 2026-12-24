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
await p.addInitScript(()=>{Object.defineProperty(navigator,'getInstalledRelatedApps',{configurable:true,value:async()=>[]});window.addEventListener('beforeinstallprompt',e=>{if(e.isTrusted){e.preventDefault();e.stopImmediatePropagation()}},true)});
await p.goto(u);await ready(p);await p.locator('#installApp').click();assert.ok(await p.locator('#installPanel').isVisible());assert.match(await p.locator('#installFor').innerText(),engine==='webkit'?/iPhone/:/Android/);assert.equal(await p.locator('#installSteps li').count(),2);assert.equal(await p.locator('select#installPlatform').count(),0);assert.equal(await p.locator('#installCopy').isVisible(),false);pass(engine+' detected-device two-step fallback, no selector');
assert.match(await p.locator('#installSteps').innerText(),engine==='webkit'?/Safari.*Share.*Add to Home Screen/s:/Chrome.*Install app/s);await p.locator('#installOptions summary').click();assert.ok(await p.locator('#installCopy').isVisible());assert.equal(await p.locator('#installWindows').isVisible(),false);await p.locator('#installDone').click();assert.equal(await p.locator('#installPanel').isVisible(),false);pass('only optional advanced controls; one action closes');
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
 await p.locator('#installApp').click();await p.waitForFunction(()=>window.__called===true);assert.ok(await p.locator('#installPanel').isVisible());assert.match(await p.locator('#installMessage').innerText(),/cancelled/);await p.locator('#installDone').click();pass('one-click native prompt and cancellation fallback (simulated)');
 await p.evaluate(()=>{const e=new Event('beforeinstallprompt',{cancelable:true});e.prompt=async()=>{window.__accepted=true;dispatchEvent(new Event('appinstalled'))};e.userChoice=Promise.resolve({outcome:'accepted'});dispatchEvent(e)});await p.locator('#installApp').click();await p.waitForFunction(()=>window.__accepted===true);assert.equal(await p.locator('#installPanel').isVisible(),false);assert.equal(await p.locator('.install-bar').isVisible(),false);pass('one-click accepted prompt, no dialog, installed action hidden (simulated)');
 }finally{await c.close()}
}
for(const [os,ua,pattern] of [['Windows','Windows NT 10.0',/Chrome or Edge/],['macOS','Macintosh; Intel Mac OS X 10_15_7',/Add to Dock/],['Linux','X11; Linux x86_64',/supports web apps/]]){
 c=await b.newContext({viewport:{width:1280,height:800},userAgent:'Mozilla/5.0 ('+ua+') AppleWebKit/537.36'});
 try{const p=await c.newPage();await p.addInitScript(os=>{Object.defineProperty(navigator,'platform',{configurable:true,value:os});Object.defineProperty(navigator,'userAgentData',{configurable:true,value:{platform:os}});Object.defineProperty(navigator,'getInstalledRelatedApps',{configurable:true,value:async()=>[]});window.addEventListener('beforeinstallprompt',e=>{if(e.isTrusted){e.preventDefault();e.stopImmediatePropagation()}},true)},os);
 await p.goto(u);await ready(p);await p.locator('#installApp').click();assert.match(await p.locator('#installSteps').innerText(),pattern);
 assert.equal(await p.locator('#installCopy').isVisible(),false);assert.equal(await p.locator('#installWindows').isVisible(),false);const size=await p.locator('#installPanel').evaluate(e=>({w:e.getBoundingClientRect().width,h:e.getBoundingClientRect().height,sw:e.scrollWidth,cw:e.clientWidth}));assert.ok(size.w<=402&&size.h<400&&size.sw<=size.cw+1,JSON.stringify(size));
 await p.locator('#installOptions summary').click();assert.equal(await p.locator('#installWindows').isVisible(),os==='Windows');await p.locator('#installDone').click();pass(os+' compact manual fallback; old ZIP behind optional details');
 }finally{await c.close()}
}
console.log('TOTAL '+n+' PASS')
}catch(e){console.error('FAIL '+e.stack);process.exitCode=1}finally{if(b)await b.close();server.close()}})();