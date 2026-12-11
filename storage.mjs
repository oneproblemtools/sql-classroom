// IndexedDB stores committed data and a revision atomically. Older records remain readable.
const CONFLICT='Another tab has saved newer changes. Your last action was NOT saved. Copy any SQL you need, then reload this tab before continuing.';
const revisionOf=v=>v===undefined?null:(typeof v.revision==='string'?v.revision:'legacy');
export async function openStore(){
 const db=await new Promise((resolve,reject)=>{const r=indexedDB.open('SQLClassroom-v1',1);r.onupgradeneeded=()=>r.result.createObjectStore('workspace');r.onsuccess=()=>resolve(r.result);r.onerror=()=>reject(r.error);});
 let revision=null;
 return {
 read:()=>new Promise((resolve,reject)=>{const tx=db.transaction('workspace','readonly'),r=tx.objectStore('workspace').get('active');r.onsuccess=()=>{revision=revisionOf(r.result);resolve(r.result)};r.onerror=()=>reject(r.error);}),
 write:value=>new Promise((resolve,reject)=>{
   const tx=db.transaction('workspace','readwrite'),store=tx.objectStore('workspace'),r=store.get('active');
   let conflict=false;const next=crypto.randomUUID();
   tx.oncomplete=()=>{revision=next;resolve()};
   tx.onabort=()=>{if(conflict){const e=Error(CONFLICT);e.code='SQLCLASSROOM_CONFLICT';reject(e)}else reject(tx.error||Error('Local storage failed. Your last action was not saved.'))};
   r.onsuccess=()=>{if(revisionOf(r.result)!==revision){conflict=true;tx.abort();return}store.put({...value,revision:next},'active')};
 })
 };
}
