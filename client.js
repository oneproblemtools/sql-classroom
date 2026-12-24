'use strict';
// The existing UI uses the same API contract, now backed by a worker.
let worker,pending=new Map(),nextId=0;
function startWorker(){worker=new Worker('./worker.mjs',{type:'module'});worker.onmessage=e=>{const p=pending.get(e.data.id);if(!p)return;pending.delete(e.data.id);clearTimeout(p.timer);if(e.data.error){if(['SQLCLASSROOM_CONFLICT','SQLCLASSROOM_STORAGE'].includes(e.data.code)){const status=document.getElementById('engine'),tx=document.getElementById('transaction');if(status)status.textContent='Reload required - local storage changed or failed';if(tx)tx.textContent='Last action NOT saved';}p.reject(Error(e.data.error));}else p.resolve(e.data.result);};worker.onerror=e=>{for(const p of pending.values()){clearTimeout(p.timer);p.reject(Error('SQLite engine could not start. Check the complete build files.'));}pending.clear();};}
startWorker();
const request=(path,data={},blob=false)=>new Promise((resolve,reject)=>{const id=++nextId,timer=setTimeout(()=>{worker.terminate();for(const p of pending.values()){clearTimeout(p.timer);p.reject(Error('Query engine restarted after timeout. Uncommitted changes were discarded; committed data remains in local storage. Reload the app to refresh the workspace.'));}pending.clear();startWorker();},path.startsWith('assessment-')?180000:path==='state'?30000:15000);pending.set(id,{timer,reject,resolve:r=>resolve(blob?new Blob([r],{type:path==='export-sql'?'text/plain':'application/octet-stream'}):r)});worker.postMessage({id,path,data});});

// Lock new requests while a restart is being checked; the worker state request
// is queued behind no other work. The lock lasts until reload or explicit abort.
let restartLocked=false;
window.classroomRequest=(...args)=>restartLocked?Promise.reject(Error('Update restart is in progress. Please wait.')):request(...args);
window.sqlUpdateClient={
 async begin(){
  if(restartLocked||pending.size)throw Error('Wait for the current database action to finish.');
  restartLocked=true;
  try{
   const state=await request('state');
   if(state.transaction)throw Error('COMMIT or ROLLBACK your open transaction before restarting.');
   return state;
  }catch(error){restartLocked=false;throw error}
 },
 cancel(){restartLocked=false}
};