'use strict';
const assert=require('node:assert/strict');
async function disconnect(context,server,page,engine=process.env.BROWSER||'chromium'){
  await page.waitForFunction(()=>!!navigator.serviceWorker.controller&&document.querySelector('#offlineStatus')?.textContent.includes('Offline cache ready'),null,{timeout:60000});
  if(engine!=='webkit'){await context.setOffline(true);return;}
  // Playwright WebKit setOffline can raise an internal navigation error before reaching the service worker.
  // Stop the actual local HTTP server instead: no network response is available for any cached application resource.
  await new Promise((resolve,reject)=>{server.close(e=>e?reject(e):resolve());server.closeAllConnections?.()});
  assert.equal(server.listening,false);
  // Independently prove the origin is down. This runs outside the browser/cache.
  const origin=new URL(page.url()).origin;await assert.rejects(fetch(origin+'/?qa_origin_probe='+Date.now(),{signal:AbortSignal.timeout(5000)}));
}
module.exports={disconnect};
