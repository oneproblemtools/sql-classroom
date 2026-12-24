'use strict';
(()=>{
 const $=id=>document.getElementById(id),version=document.querySelector('meta[name="classroom-version"]').content;
 const status=$('offlineStatus'),detail=$('offlineDetail'),update=$('updateStatus'),storage=$('storageStatus');
 let registration=null,checking=false,checkingUpdate=false,restarting=false,restartWorker=null,activationTimer=null;
 function text(el,value){el.textContent=value}
 function workerMessage(worker,type){return new Promise((resolve,reject)=>{
  const channel=new MessageChannel();const timer=setTimeout(()=>{channel.port1.close();reject(Error('Offline verification unavailable.'))},type==='activate-update'?60000:45000);
  channel.port1.onmessage=e=>{clearTimeout(timer);channel.port1.close();e.data?.error?reject(Object.assign(Error(e.data.error),{workerRejected:true})):resolve(e.data)};
  try{worker.postMessage({type},[channel.port2])}catch(e){clearTimeout(timer);channel.port1.close();reject(e)}
 })}
 function updateState(){
  if(restarting)return;
  const waiting=registration?.waiting,installing=registration?.installing;
  text(update,waiting?'A new version is ready.':installing?'Downloading and verifying app update…':'No downloaded update waiting.');
  $('updateReady').hidden=!waiting;
  $('updateAction').hidden=!waiting;
  $('updateRestart').textContent='Update now';
 }
 async function restartUpdate(){
  if(restarting||!registration?.waiting)return;
  const button=$('updateRestart'),message=$('updateReadyMessage');
  if(!window.sqlUpdateGate?.()||!window.sqlWorkspace?.canSwitch?.()){
   text(message,'Finish current work and save or export any unsaved drafts. Then try again.');button.textContent='Try again';return;
  }
  restarting=true;restartWorker=registration.waiting;button.disabled=true;button.textContent='Updating...';$('closeSettings').disabled=true;
  text(message,'Saving your work and checking the update...');
  let locked=false,activationRequested=false;
  function abort(error){
   clearTimeout(activationTimer);if(locked)window.sqlUpdateClient?.cancel();restarting=false;restartWorker=null;
   button.disabled=false;$('closeSettings').disabled=false;updateState();button.textContent='Try again';text(message,error.message||String(error));
  }
  try{
   if(!window.sqlUpdateClient)throw Error('Database not ready. Wait and retry.');
   await window.sqlUpdateClient.begin();locked=true;
   if(!window.sqlWorkspace.canSwitch())throw Error('Drafts could not be saved. Export them before restarting.');
   if(registration.waiting!==restartWorker)throw Error('The available update changed. Please retry.');
   const current=await workerMessage(restartWorker,navigator.onLine?'offline-repair':'offline-status');
   if(current.missing?.length)throw Error('Downloaded update is incomplete. Reconnect and retry; current version remains unchanged.');
   if(!window.sqlWorkspace.canSwitch())throw Error('Drafts could not be saved. Export them before restarting.');
   activationRequested=true;
   const result=await workerMessage(restartWorker,'activate-update');
   if(!result.accepted)throw Error('Update activation was not accepted.');
   text(message,'Update ready. Restarting...');
   // Controller change can arrive before the reply. Only reload for the exact
   // verified worker, never on an unrelated background activation.
   if(navigator.serviceWorker.controller===restartWorker){location.reload();return;}
   activationTimer=setTimeout(()=>{if(navigator.serviceWorker.controller===restartWorker){location.reload();}else {text(message,'Close the app and reopen it to finish updating. Your saved data is safe.');$('closeSettings').disabled=false;}},20000);
  }catch(error){if(navigator.serviceWorker.controller===restartWorker){location.reload();return;}if(activationRequested&&!error.workerRejected){text(message,'Close the app and reopen it to finish updating. Your saved data is safe.');$('closeSettings').disabled=false;return;}abort(error)}
 }
 async function verify(repair=false){
  if(checking)return;checking=true;$('verifyOffline').disabled=true;
  text(status,'Checking offline files…');text(detail,'Verifying app files.');
  try{
   const controller=navigator.serviceWorker.controller;
   if(!controller){text(status,'Offline cache not verified');text(detail,'Open online and wait for the offline engine to finish preparing.');return}
   const result=await workerMessage(controller,repair?'offline-repair':'offline-status');
   if(result.version!==version){text(status,'Update requires reopening');text(detail,'This window and the offline engine have different versions. Close all app windows and reopen.');return}
   if(result.missing.length){text(status,'Offline cache incomplete');text(detail,result.missing.length+' of '+result.total+' files missing or invalid. Reconnect and verify / repair.')}
   else{text(status,'Offline cache ready');text(detail,result.total+'/'+result.total+' app files verified for '+version+'. SQL data is stored separately.')}
  }catch(e){text(status,'Offline cache not verified');text(detail,e.message)}
  finally{checking=false;$('verifyOffline').disabled=false;updateState()}
 }
 async function checkUpdate(){
  if(checkingUpdate||!registration)return;checkingUpdate=true;$('checkUpdates').disabled=true;
  try{await registration.update();updateState();if(!registration.waiting&&!registration.installing)text(update,'Update check finished. No downloaded update waiting.')}
  catch{text(update,'Could not check online. Your cached version remains available.')}
  finally{checkingUpdate=false;$('checkUpdates').disabled=false}
 }
 async function storageInfo(){
  try{const s=navigator.storage;if(!s){text(storage,'Storage details are unavailable in this browser. Export important backups.');return}
   const persistent=typeof s.persisted==='function'?await s.persisted():false;
   const estimate=typeof s.estimate==='function'?await s.estimate():null;
   const used=estimate&&Number.isFinite(estimate.usage)?' Browser storage used: '+(estimate.usage/1048576).toFixed(1)+' MB.':'';
   text(storage,(persistent?'Persistent storage granted.':'Browser-managed storage; it may be cleared.')+used+' Export important backups.');
  }catch{text(storage,'Storage details are unavailable. Export important backups.')}
 }
 $('verifyOffline').onclick=()=>verify(navigator.onLine);
 $('checkUpdates').onclick=checkUpdate;
 $('protectStorage').onclick=async()=>{try{if(typeof navigator.storage?.persist==='function')await navigator.storage.persist()}catch{}await storageInfo()};
 const settings=$('settingsDialog');let opener=null;
 function openSettings(from){opener=from;const quick=from===$('updateAction');settings.classList.toggle('quick-update',quick);$('settingsHeading').textContent=quick?'Update SQL Classroom':'Settings';if(!settings.open)settings.showModal();if(!quick)storageInfo();updateState();if(quick){$('updateReady').focus();restartUpdate();}}
 $('updateReady').tabIndex=-1;
 $('updateRestart').onclick=restartUpdate;
 $('openSettings').onclick=()=>openSettings($('openSettings'));
 $('updateAction').onclick=()=>openSettings($('updateAction'));
 $('closeSettings').onclick=()=>settings.close();
 settings.addEventListener('cancel',e=>{if(restarting&&$('closeSettings').disabled)e.preventDefault()});
 settings.addEventListener('close',()=>{settings.classList.remove('quick-update');$('settingsHeading').textContent='Settings';(opener&&!opener.hidden?opener:$('openSettings')).focus();opener=null;});
 window.addEventListener('online',()=>{verify();checkUpdate()});window.addEventListener('offline',()=>verify());
 if(!('serviceWorker' in navigator)){text(status,'Offline cache unavailable');text(detail,'This browser does not support service workers.');$('checkUpdates').disabled=true;$('verifyOffline').disabled=true;return}
 navigator.serviceWorker.addEventListener('controllerchange',()=>{if(restarting&&navigator.serviceWorker.controller===restartWorker){clearTimeout(activationTimer);location.reload();return;}verify()});
 navigator.serviceWorker.register('./sw.js',{updateViaCache:'none'}).then(reg=>{
  registration=reg;updateState();
  function observe(w){if(!w)return;w.addEventListener('statechange',()=>{updateState();if(w.state==='activated')verify();if(w.state==='redundant'&&!reg.waiting){text(update,'Update could not be verified. The previous version is unchanged.');if(!reg.active){text(status,'Offline cache unavailable');text(detail,'App files could not be verified. Reconnect and reopen.')}}})}
  reg.addEventListener('updatefound',()=>{observe(reg.installing);updateState()});
  observe(reg.installing);
  return navigator.serviceWorker.ready;
 }).then(()=>verify()).catch(()=>{text(status,'Offline cache unavailable');text(detail,'Could not prepare offline files. Reconnect and reopen the app.')});
 storageInfo();
})();