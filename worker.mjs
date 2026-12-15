import initSQLite from './vendor/index.mjs';
import {Engine} from './engine.mjs';
import {check as checkPractice} from './practice-check.mjs';
import {requestAssessment} from './assessment.mjs';
import {openStore} from './storage.mjs';
const ready=(async()=>{const sqlite=await initSQLite();const response=await fetch('./assets/college.sqlite');if(!response.ok)throw Error('Sample database unavailable. Reopen the app while online.');const engine=new Engine(sqlite,new Uint8Array(await response.arrayBuffer()),await openStore());await engine.init();return engine;})();
const catalog=()=>fetch('./lessons.json').then(r=>{if(!r.ok)throw Error('Lesson catalog unavailable');return r.json()});
async function request(engine,path,data){
 await engine.store.assertCurrent();
 const libraryCatalog=engine.store.catalog();
 if(data.libraryEpoch!==undefined&&data.libraryEpoch!==libraryCatalog.epoch&&path!=='state')throw Object.assign(Error('Another window switched databases. Reload before continuing.'),{code:'SQLCLASSROOM_CONFLICT'});
 if(path==='library-list')return libraryCatalog;
 if(path==='library-templates'){const r=await fetch('./datasets.json');if(!r.ok)throw Error('Dataset catalog unavailable.');const data=await r.json();return Object.fromEntries(Object.entries(data).map(([k,{setup,...d}])=>[k,d]));}
 if(path==='library-create'||path==='library-switch'){
  engine.committed();let id=data.id,candidate,meta,saved;
  const create=path==='library-create';
  if(create){
   if(typeof data.name!=='string'||!data.name.trim()||data.name.length>60||/[\x00-\x1f]/.test(data.name))throw Error('Enter a database name (1–60 characters).');
   const response=await fetch('./datasets.json');if(!response.ok)throw Error('Dataset catalog unavailable.');const datasets=await response.json();
   if(!['blank','college'].includes(data.template)&&!Object.hasOwn(datasets,data.template))throw Error('Invalid template.');
   const dataset=Object.hasOwn(datasets,data.template)?datasets[data.template]:null;
   id=crypto.randomUUID();
   candidate=engine.open(data.template==='college'?engine.base:null);
   meta={name:dataset?dataset.title:data.template==='college'?'College workspace':'Empty workspace',history:[],dark:!!engine.meta.dark,snapshot:null,recovery:[]};
   try{
    if(data.template==='college'){const response=await fetch('./book.json');if(!response.ok)throw Error('Sample catalog unavailable.');candidate.exec('BEGIN;\n'+(await response.json()).setup+'\nCOMMIT;');meta.bookInitialized=true;}
    else if(dataset){candidate.exec('BEGIN;\n'+dataset.setup+'\nCOMMIT;');if(candidate.selectValue('PRAGMA foreign_key_check')!=null||candidate.selectValue('PRAGMA quick_check')!=='ok')throw Error('Template integrity check failed.');}
    else candidate.exec('CREATE TABLE __initialize(x); DROP TABLE __initialize;');
    const bytes=engine.c.sqlite3_js_db_export(candidate.pointer);
    await engine.store.change(id,data.name.trim(),{bytes,meta},undefined,data.template);
   }catch(e){candidate.close();throw e}
  }else{
   if(id===libraryCatalog.active)return engine.state();
   saved=await engine.store.getTarget(id);candidate=engine.open(saved.bytes);meta=saved.meta;
   try{await engine.store.change(id,null,null,saved.revision||'legacy')}catch(e){candidate.close();throw e}
  }
  const old=engine.db;engine.db=candidate;engine.meta=meta;old.close();return engine.state();
 }

 if(path==='erd')return engine.erd();
 if(path==='visualize')return engine.visualize(data.queries);
 if(path==='recovery-list')return {points:engine.recoveryList()};
 if(path==='recovery-restore')return engine.recover(data.id);
 if(path==='integrity')return {result:engine.db.selectArrays('PRAGMA quick_check').map(r=>r[0])};
 if(['run','workspace','restore-samples','book-expand','book-add'].includes(path))await engine.checkpoint();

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
    await engine.checkpoint();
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
 if(path==='practice-check'){const response=await fetch('./practice.json');if(!response.ok)throw Error('Practice catalog unavailable');const exercise=(await response.json()).find(x=>x.id===data.id);if(!exercise)throw Error('Unknown exercise.');const dataset=exercise.dataset||'college';if(dataset==='college')return checkPractice(engine,exercise,data.sql);const r=await fetch('./datasets.json');if(!r.ok)throw Error('Dataset catalog unavailable');const fixture=(await r.json())[dataset];const clear='DROP TABLE Enrollments; DROP TABLE Courses; DROP TABLE Students; DROP TABLE Departments; ';return checkPractice(engine,exercise,data.sql,clear+fixture.setup,fixture.variant);}
 if(path!=='lesson-run')return engine.request(path,data);
 const lesson=(await catalog()).find(l=>l.id===data.lesson),example=lesson?.examples[data.example];
 if(!Number.isInteger(data.example)||!example)throw Error('Unknown lesson example.');
 const demo=new Engine(engine.s,engine.base,{read:async()=>null,write:async()=>{}});
 try{await demo.init();return demo.execute(example.sql)}finally{demo.db?.close()}
}
let stale=null,queue=Promise.resolve();self.onmessage=e=>{const {id,path,data}=e.data;queue=queue.then(async()=>{try{if(stale)throw stale;const result=await request(await ready,path,data);self.postMessage({id,result});}catch(err){if(['SQLCLASSROOM_CONFLICT','SQLCLASSROOM_STORAGE'].includes(err.code))stale=err;self.postMessage({id,error:err.message||String(err),code:err.code});}});};
