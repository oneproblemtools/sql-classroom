import initSQLite from './vendor/index.mjs';
import {Engine} from './engine.mjs';
import {check as checkPractice} from './practice-check.mjs';
import {requestAssessment} from './assessment.mjs';
import {openStore} from './storage.mjs';
const ready=(async()=>{const sqlite=await initSQLite();const response=await fetch('./assets/college.sqlite');if(!response.ok)throw Error('Sample database unavailable. Reopen the app while online.');const engine=new Engine(sqlite,new Uint8Array(await response.arrayBuffer()),await openStore());await engine.init();return engine;})();
const catalog=()=>fetch('./lessons.json').then(r=>{if(!r.ok)throw Error('Lesson catalog unavailable');return r.json()});
async function request(engine,path,data){
 if(path==='restore-samples'){
  engine.committed();
  const r=await fetch('./book.json');if(!r.ok)throw Error('Sample catalog unavailable.');const tables=(await r.json()).sampleTables;
  const names=new Map(engine.state().objects.map(o=>[o.name.toLowerCase(),o.type]));
  const conflicts=tables.filter(t=>names.get(t.name.toLowerCase())==='view');
  if(conflicts.length)throw Error('Cannot restore: a view uses the sample name '+conflicts.map(t=>t.name).join(', ')+'. Rename it first. Existing data unchanged.');
  const missing=tables.filter(t=>!names.has(t.name.toLowerCase()));
  if(!missing.length)return {state:engine.state(),restored:[]};
  const old=engine.db, candidate=engine.open(engine.bytes());
  try{
   candidate.exec('BEGIN; PRAGMA defer_foreign_keys=ON;');
   for(const t of missing){candidate.exec(t.create);const sql='INSERT INTO "'+t.name+'" VALUES ('+t.rows[0].map(()=>'?').join(',')+')';for(const row of t.rows)candidate.exec({sql,bind:row});}
   if(candidate.selectValue('PRAGMA foreign_key_check')!=null)throw Error('Foreign key conflicts with existing records. Nothing restored; existing data preserved.');
   candidate.exec('COMMIT');engine.db=candidate;await engine.save();
  }catch(e){engine.db=old;candidate.close();throw e;}
  old.close();return {state:engine.state(),restored:missing.map(t=>t.name)};
 }
 if(['book-expand','book-auto','book-add','book-run','book-check'].includes(path)){
  const r=await fetch('./book.json');if(!r.ok)throw Error('Textbook catalog unavailable');const book=await r.json();
  if(path==='book-expand'){
   engine.committed();
   const names=new Set(engine.state().objects.filter(o=>o.type==='table').map(o=>o.name.toLowerCase()));
   if(!['emp','dept','salgrade'].every(n=>names.has(n)))throw Error('Add the original textbook tables first.');
   if(engine.db.selectValue('SELECT COUNT(*) FROM SALGRADE WHERE HISAL>=10000'))throw Error('Extra grades already exist or overlap. No rows added.');
   const result=engine.execute('PRAGMA foreign_keys=ON; BEGIN;\n'+book.extraSetup+'\nCOMMIT;');
   if(result.error){if(engine.transaction())engine.execute('ROLLBACK;');throw Error('No extra rows added: '+result.error.message)}
   await engine.save();return engine.state();
  }
  if(path==='book-auto'){
   const names=new Set(engine.state().objects.map(o=>o.name.toLowerCase()));
   if(engine.meta.name!=='College workspace'||!['students','departments','courses','enrollments'].every(n=>names.has(n))||engine.transaction())return engine.state();
   if(engine.meta.bookInitialized&&data.reset!==true)return engine.state();
   if(!['emp','dept','salgrade'].some(n=>names.has(n))){
    const result=engine.execute('BEGIN;\n'+book.setup+'\nCOMMIT;');
    if(result.error){if(engine.transaction())engine.execute('ROLLBACK;');throw Error('Textbook auto-add stopped safely: '+result.error.message)}
   }
   engine.meta.bookInitialized=true;await engine.save();return engine.state();
  }
  if(path==='book-add'){
   engine.committed();const result=engine.execute('BEGIN;\n'+book.setup+'\nCOMMIT;');
   if(result.error){if(engine.transaction())engine.execute('ROLLBACK;');throw Error('No textbook tables added: '+result.error.message)}
   await engine.save();return engine.state();
  }
  const item=book.examples.find(e=>e.id===data.id);if(!item)throw Error('Unknown textbook exercise.');
  if(path==='book-check'){if(item.kind!=='select')throw Error('Use Run sample solution for this demonstration.');return checkPractice(engine,item,data.sql,book.setup,book.variant)}
  const demo=new Engine(engine.s,engine.base,{read:async()=>null,write:async()=>{}});
  try{await demo.init();demo.db.exec(book.setup);return demo.execute(item.solution)}finally{demo.db?.close()}
 }
 if(path.startsWith('assessment-'))return requestAssessment(engine,path,data,async()=>{const r=await fetch('./practice.json');if(!r.ok)throw Error('Practice catalog unavailable');return r.json()});
 if(path==='practice-check'){const response=await fetch('./practice.json');if(!response.ok)throw Error('Practice catalog unavailable');const exercise=(await response.json()).find(x=>x.id===data.id);if(!exercise)throw Error('Unknown exercise.');return checkPractice(engine,exercise,data.sql);}
 if(path!=='lesson-run')return engine.request(path,data);
 const lesson=(await catalog()).find(l=>l.id===data.lesson),example=lesson?.examples[data.example];
 if(!Number.isInteger(data.example)||!example)throw Error('Unknown lesson example.');
 const demo=new Engine(engine.s,engine.base,{read:async()=>null,write:async()=>{}});
 try{await demo.init();return demo.execute(example.sql)}finally{demo.db?.close()}
}
let stale=null,queue=Promise.resolve();self.onmessage=e=>{const {id,path,data}=e.data;queue=queue.then(async()=>{try{if(stale)throw stale;const result=await request(await ready,path,data);self.postMessage({id,result});}catch(err){if(err.code==='SQLCLASSROOM_CONFLICT')stale=err;self.postMessage({id,error:err.message||String(err),code:err.code});}});};
