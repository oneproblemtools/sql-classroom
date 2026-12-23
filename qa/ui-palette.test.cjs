const fs=require('fs'),path=require('path'),http=require('http'),assert=require('assert/strict');
const pw=require(process.env.PLAYWRIGHT_MODULE||'playwright'),root=path.resolve(__dirname,'..');
const mime={'.html':'text/html','.js':'text/javascript','.mjs':'text/javascript','.wasm':'application/wasm','.json':'application/json','.webmanifest':'application/manifest+json','.css':'text/css','.png':'image/png','.pdf':'application/pdf'};
const server=http.createServer((q,r)=>{const f=path.resolve(root,new URL(q.url,'http://localhost').pathname.slice(1)||'index.html');if(!f.startsWith(root+path.sep))return r.writeHead(403).end();fs.readFile(f,(e,b)=>{if(e)return r.writeHead(404).end();r.setHeader('Content-Type',mime[path.extname(f)]||'application/octet-stream');r.end(b)})});
let n=0;const pass=s=>{console.log('PASS '+s);n++};
const ready=p=>p.waitForFunction(()=>document.querySelector('#notice')?.textContent.includes('Ready. Your practice database'),null,{timeout:60000});
const checks=async(p,width,dark)=>{
 const res=await p.evaluate(()=>{
 const f=s=>document.querySelector(s),rect=s=>{const r=f(s).getBoundingClientRect();return{x:r.x,y:r.y,right:r.right,bottom:r.bottom,w:r.width,h:r.height}};
 const style=s=>{let e=f(s),cs=getComputedStyle(e),bg=cs.backgroundColor,fg=cs.color;while(bg==='rgba(0, 0, 0, 0)'&&e.parentElement){e=e.parentElement;bg=getComputedStyle(e).backgroundColor}return{bg,fg}};
 const selectors=['.guide-action','.manual-action','#run','#copy','#clear','#openAssistant','#practiceMode','#learnMode','#testMode','#formatQuery'];
 const linear=x=>{x/=255;return x<=.04045?x/12.92:((x+.055)/1.055)**2.4};
 const l=s=>{const rgb=s.match(/[\d.]+/g).slice(0,3).map(Number);return .2126*linear(rgb[0])+.7152*linear(rgb[1])+.0722*linear(rgb[2])};
 return {vw:innerWidth,doc:document.documentElement.scrollWidth,guide:rect('.guide-action'),manual:rect('.manual-action'),bar:rect('.student-guide-inner'),colors:Object.fromEntries(selectors.map(s=>[s,style(s)])),contrast:Object.fromEntries(selectors.map(s=>{const {bg,fg}=style(s),a=l(bg),b=l(fg);return [s,(Math.max(a,b)+.05)/(Math.min(a,b)+.05)]})),surfaces:['.student-guide-bar','.editor .panel-title','.query-tabbar','.editor-tools','.edit-wrap','#editorGutter','.editor .actions','.shortcut-guide'].map(s=>style(s).bg)};
 });
 assert.ok(res.doc<=width+1,JSON.stringify(res));pass(width+'px '+(dark?'dark':'light')+' has no page overflow');
 assert.ok(res.manual.right<=width&&res.guide.right<=width&&(Math.abs(res.guide.y-res.manual.y)<=2?res.manual.x-res.guide.right>=0&&res.manual.x-res.guide.right<=12:width<=780&&res.manual.y>=res.guide.bottom),JSON.stringify(res));pass('resource links grouped side-by-side '+width+'px');
 assert.ok(res.guide.h>=(width<=780?44:32)&&res.manual.h>=(width<=780?44:32));pass('appropriate resource button target size');
 for(const [s,ratio] of Object.entries(res.contrast))assert.ok(ratio>=4.5,s+' contrast '+ratio.toFixed(2)+' '+JSON.stringify(res.colors[s]));
 pass('text contrast >=4.5:1 for 10 key controls');
 assert.ok(new Set(Object.values(res.colors).map(x=>x.bg)).size>=5);assert.ok(new Set(res.surfaces).size>=3);pass('semantic action colors and separate section surfaces');
};
(async()=>{let b;try{const u=process.env.SQLCLASSROOM_URL||await new Promise(r=>server.listen(0,'127.0.0.1',()=>r('http://127.0.0.1:'+server.address().port+'/')));const browser=process.env.BROWSER||'chromium';b=await pw[browser].launch({headless:true,args:["--no-sandbox"],...(process.env.BROWSER_EXE?{executablePath:process.env.BROWSER_EXE}:{})});
 const c=await b.newContext({viewport:{width:1600,height:1000},acceptDownloads:true});const p=await c.newPage(),errs=[];p.on('pageerror',e=>errs.push(e.message));await p.goto(u);await ready(p);assert.equal(await p.locator('meta[name=classroom-version]').getAttribute('content'),'2.3.10');pass('correct release starts');
 await checks(p,1600,false);if(process.env.SCREEN_DIR)await p.screenshot({path:path.join(process.env.SCREEN_DIR,'v221-desktop-light.png')});
 const [file]=await Promise.all([p.waitForEvent('download'),p.locator('.guide-action').click()]);assert.match(file.suggestedFilename(),/Student_Guide\.pdf$/);assert.ok((await fs.promises.stat(await file.path())).size>10000);pass('Student guide downloads actual PDF');
 assert.match(await p.locator('.manual-action').getAttribute('href'),/v2.1.0_Interactive_Manual\.html$/);assert.equal(await p.locator('.manual-action').getAttribute('target'),'_blank');pass('manual retains existing resource link');
 await p.locator('#openSettings').click();await p.locator('#theme').click();await p.locator('#closeSettings').click();await p.waitForFunction(()=>document.body.classList.contains('dark'));await checks(p,1600,true);if(process.env.SCREEN_DIR)await p.screenshot({path:path.join(process.env.SCREEN_DIR,'v221-desktop-dark.png')});
 await p.locator('#openSettings').click();await p.locator('#theme').click();await p.locator('#closeSettings').click();await p.waitForFunction(()=>!document.body.classList.contains('dark'));
 for(const width of [1280,390,320]){await p.setViewportSize({width,height:width>780?800:844});await checks(p,width,false);if(process.env.SCREEN_DIR)await p.screenshot({path:path.join(process.env.SCREEN_DIR,'v221-'+width+'-light.png')});}
 await p.locator('#openSettings').click();await p.locator('#theme').click();await p.locator('#closeSettings').click();await p.waitForFunction(()=>document.body.classList.contains('dark'));await checks(p,320,true);if(process.env.SCREEN_DIR)await p.screenshot({path:path.join(process.env.SCREEN_DIR,'v221-320-dark.png')});await p.locator('#openSettings').click();await p.locator('#theme').click();await p.locator('#closeSettings').click();await p.waitForFunction(()=>!document.body.classList.contains('dark'));
 await p.setViewportSize({width:1600,height:1000});await p.locator('#learnMode').click();assert.ok(await p.locator('#learnPanel').isVisible());await p.locator('#practiceMode').click();assert.ok(await p.locator('#practicePanel').isVisible());pass('learning mode navigation');
 await p.locator('#query').fill('SELECT COUNT(*) AS total FROM Students;');await p.locator('#run').click();await p.waitForFunction(()=>document.querySelector('#results').innerText.includes('total'));assert.match(await p.locator('#results').innerText(),/7/);pass('SQL execution after restyle');
 await p.locator('#openAssistant').click();await p.locator('#assistantQuestion').fill('DB vs DBMS?');await p.locator('#assistantQuestion').press('Enter');await p.waitForFunction(()=>document.querySelector('#assistantLog').innerText.includes('Database Management System'));assert.match(await p.locator('#assistantLog').innerText(),/Database Management System/);if(process.env.SCREEN_DIR)await p.screenshot({path:path.join(process.env.SCREEN_DIR,'v221-assistant-light.png')});pass('Assistant retains DBMS answer');
 assert.deepEqual(errs,[]);pass('no page errors');console.log('TOTAL '+n+' PASS');
}catch(e){console.error(e.stack);process.exitCode=1}finally{await b?.close();server.close()}})();
