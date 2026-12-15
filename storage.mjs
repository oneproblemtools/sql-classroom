// Atomic database catalog and per-database revisions in the existing IndexedDB store.
const CONFLICT='Another tab changed this workspace or switched databases. Your last action was NOT saved. Copy SQL and reload.';
const revisionOf=v=>v===undefined?null:(typeof v.revision==='string'?v.revision:'legacy');
const initial=()=>({active:'legacy',epoch:'initial',entries:[{id:'legacy',name:'Original workspace'}]});
const key=id=>id==='legacy'?'active':'db:'+id;
const conflict=()=>Object.assign(Error(CONFLICT),{code:'SQLCLASSROOM_CONFLICT'});
const storageError=()=>Object.assign(Error('Local storage failed. Last action was NOT saved. Reload before continuing.'),{code:'SQLCLASSROOM_STORAGE'});
export async function openStore(){
 const db=await new Promise((resolve,reject)=>{const r=indexedDB.open('SQLClassroom-v1',1);r.onupgradeneeded=()=>r.result.createObjectStore('workspace');r.onsuccess=()=>resolve(r.result);r.onerror=()=>reject(r.error)});
 const tx=(mode,fn)=>new Promise((resolve,reject)=>{const t=db.transaction('workspace',mode),s=t.objectStore('workspace');let result,error;const done=v=>{result=v};const fail=e=>{error=e;try{t.abort()}catch{}};t.oncomplete=()=>resolve(result);t.onabort=()=>reject(error||storageError());try{fn(s,done,fail)}catch(e){fail(e)}});
 let catalog=await tx('readonly',(s,done)=>{const r=s.get('library');r.onsuccess=()=>done(r.result||initial())}),revision=null;
 function check(c){return c.epoch===catalog.epoch&&c.active===catalog.active}
 function checked(mode,fn){return tx(mode,(s,done,fail)=>{const r=s.get('library');r.onsuccess=()=>{const c=r.result||initial();if(!check(c))return fail(conflict());try{fn(s,c,done,fail)}catch(e){fail(e)}}})}
 return {
  catalog:()=>structuredClone(catalog),
  assertCurrent:()=>checked('readonly',(s,c,done,fail)=>{const r=s.get(key(c.active));r.onsuccess=()=>revisionOf(r.result)===revision?done():fail(conflict())}),
  read:()=>checked('readonly',(s,c,done)=>{const r=s.get(key(c.active));r.onsuccess=()=>{revision=revisionOf(r.result);done(r.result)}}),
  write:async value=>{const next=crypto.randomUUID();await checked('readwrite',(s,c,done,fail)=>{const r=s.get(key(c.active));r.onsuccess=()=>{if(revisionOf(r.result)!==revision)return fail(conflict());s.put({...value,revision:next},key(c.active));done()}});revision=next},
  getTarget:async id=>checked('readonly',(s,c,done,fail)=>{if(!c.entries.some(e=>e.id===id))return fail(Error('Database not found.'));const r=s.get(key(id));r.onsuccess=()=>r.result?done(r.result):fail(Error('Database record missing. Existing workspace unchanged.'))}),
  change:async (id,name,value,targetRevision,template)=>{
   const next=await checked('readwrite',(s,c,done,fail)=>{const current=s.get(key(c.active));current.onsuccess=()=>{if(revisionOf(current.result)!==revision)return fail(conflict());
    const r=s.get(key(id));r.onsuccess=()=>{if(value){if(c.entries.length>=10||r.result)return fail(Error('Database limit reached or ID collision.'));if(c.entries.some(e=>e.name.toLowerCase()===name.toLowerCase()))return fail(Error('Choose a unique database name.'));const rev=crypto.randomUUID();s.put({...value,revision:rev},key(id));c.entries.push({id,name,template});targetRevision=rev}
     else if(!r.result||revisionOf(r.result)!==targetRevision)return fail(conflict());
     c.active=id;c.epoch=crypto.randomUUID();s.put(c,'library');done({c,rev:targetRevision})};
   }});
   catalog=next.c;revision=next.rev;
  }
 };
}
