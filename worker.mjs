import initSQLite from './vendor/index.mjs';
import {Engine} from './engine.mjs';
import {check as checkPractice} from './practice-check.mjs';
import {requestAssessment} from './assessment.mjs';
import {openStore} from './storage.mjs';
const ready=(async()=>{const sqlite=await initSQLite();const response=await fetch('./assets/college.sqlite');if(!response.ok)throw Error('Sample database unavailable. Reopen the app while online.');const engine=new Engine(sqlite,new Uint8Array(await response.arrayBuffer()),await openStore());await engine.init();return engine;})();
const catalog=()=>fetch('./lessons.json').then(r=>{if(!r.ok)throw Error('Lesson catalog unavailable');return r.json()});
async function request(engine,path,data){
 if(path.startsWith('assessment-'))return requestAssessment(engine,path,data,async()=>{const r=await fetch('./practice.json');if(!r.ok)throw Error('Practice catalog unavailable');return r.json()});
 if(path==='practice-check'){const response=await fetch('./practice.json');if(!response.ok)throw Error('Practice catalog unavailable');const exercise=(await response.json()).find(x=>x.id===data.id);if(!exercise)throw Error('Unknown exercise.');return checkPractice(engine,exercise,data.sql);}
 if(path!=='lesson-run')return engine.request(path,data);
 const lesson=(await catalog()).find(l=>l.id===data.lesson),example=lesson?.examples[data.example];
 if(!Number.isInteger(data.example)||!example)throw Error('Unknown lesson example.');
 const demo=new Engine(engine.s,engine.base,{read:async()=>null,write:async()=>{}});
 try{await demo.init();return demo.execute(example.sql)}finally{demo.db?.close()}
}
let stale=null,queue=Promise.resolve();self.onmessage=e=>{const {id,path,data}=e.data;queue=queue.then(async()=>{try{if(stale)throw stale;const result=await request(await ready,path,data);self.postMessage({id,result});}catch(err){if(err.code==='SQLCLASSROOM_CONFLICT')stale=err;self.postMessage({id,error:err.message||String(err),code:err.code});}});};
