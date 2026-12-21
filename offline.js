'use strict';
(()=>{
 const $=id=>document.getElementById(id),version=document.querySelector('meta[name="classroom-version"]').content;
 const status=$('offlineStatus'),detail=$('offlineDetail'),update=$('updateStatus'),storage=$('storageStatus');
 let registration=null,checking=false,checkingUpdate=false;
 function text(el,value){el.textContent=value}
 function workerMessage(worker,type){return new Promise((resolve,reject)=>{
  const channel=new MessageChannel();const timer=setTimeout(()=>{channel.port1.close();reject(Error('Offline verification unavailable.'))},15000);
  channel.port1.onmessage=e=>{clearTimeout(timer);channel.port1.close();e.data?.error?reject(Error(e.data.error)):resolve(e.data)};
  try{worker.postMessage({type},[channel.port2])}catch(e){clearTimeout(timer);channel.port1.close();reject(e)}
 })}
 function updateState(){
  const waiting=registration?.waiting,installing=registration?.installing;
  text(update,waiting?'Update ready. Save your work, close all SQL Classroom windows and reopen the app.':installing?'Downloading and verifying app update…':'No downloaded update waiting.');
  $('updateReady').hidden=!waiting;
  $('updateAction').hidden=!waiting;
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
 function openSettings(from){opener=from;if(!settings.open)settings.showModal();storageInfo();updateState();if(from===$('updateAction'))$('updateReady').focus();}
 $('updateReady').tabIndex=-1;
 $('openSettings').onclick=()=>openSettings($('openSettings'));
 $('updateAction').onclick=()=>openSettings($('updateAction'));
 $('closeSettings').onclick=()=>settings.close();
 settings.addEventListener('close',()=>{(opener&&!opener.hidden?opener:$('openSettings')).focus();opener=null;});
 window.addEventListener('online',()=>{verify();checkUpdate()});window.addEventListener('offline',()=>verify());
 if(!('serviceWorker' in navigator)){text(status,'Offline cache unavailable');text(detail,'This browser does not support service workers.');$('checkUpdates').disabled=true;$('verifyOffline').disabled=true;return}
 navigator.serviceWorker.addEventListener('controllerchange',()=>verify());
 navigator.serviceWorker.register('./sw.js',{updateViaCache:'none'}).then(reg=>{
  registration=reg;updateState();
  function observe(w){if(!w)return;w.addEventListener('statechange',()=>{updateState();if(w.state==='activated')verify();if(w.state==='redundant'&&!reg.waiting){text(update,'Update could not be verified. The previous version is unchanged.');if(!reg.active){text(status,'Offline cache unavailable');text(detail,'App files could not be verified. Reconnect and reopen.')}}})}
  reg.addEventListener('updatefound',()=>{observe(reg.installing);updateState()});
  observe(reg.installing);
  return navigator.serviceWorker.ready;
 }).then(()=>verify()).catch(()=>{text(status,'Offline cache unavailable');text(detail,'Could not prepare offline files. Reconnect and reopen the app.')});
 storageInfo();
})();