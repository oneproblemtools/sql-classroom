/* Teacher tools: local class register, curated question bank, explicit report archive. */
'use strict';
(()=>{
 const KEY='sqlclass-teacher-register-v1',N=(tag,text,cls)=>el(tag,text,cls);
 function add(p,tag,text,cls){const n=N(tag,text,cls);p.append(n);return n}
 function btn(p,label,fn){const b=button(label,fn);b.type='button';p.append(b);return b}
 function field(p,label,tag='input',id=''){const l=add(p,'label',label),n=add(l,tag);if(id)n.id=id;n.setAttribute('aria-label',label);return n}
 const csv=v=>{let s=String(v??'');if(/^\s*[=+\-@\t\r\n]/.test(s))s="'"+s;return '"'+s.replaceAll('"','""')+'"'};
 function mount(parent){
  let raw=null,model={classes:[],reports:[]},blocked=false;
  try{raw=localStorage.getItem(KEY);if(raw!==null){const parsed=JSON.parse(raw);if(!Array.isArray(parsed.classes)||!Array.isArray(parsed.reports)||parsed.classes.length>30||parsed.reports.length>30||parsed.classes.some(c=>typeof c.id!=='string'||typeof c.name!=='string'||typeof c.section!=='string'||!Array.isArray(c.students)||c.students.length>200||c.students.some(s=>typeof s.roll!=='string'||typeof s.name!=='string'))||parsed.reports.some(r=>typeof r.assignmentId!=='string'||!Array.isArray(r.rows)))throw Error('Invalid local register');model=parsed}}
  catch{blocked=true}
  let selected='',assignment=null,grades=[];
  const box=add(parent,'details',undefined,'teacher-box');box.open=true;add(box,'summary','Class & section register');
  add(box,'p','Local only. Use fictional or authorized student names and roll numbers; no contact details needed. This is not an encrypted school records system.','muted');
  const msg=add(box,'p',blocked?'Stored register could not be read. Export or repair browser storage before changing it.':'','muted');msg.id='teacherRegisterMessage';msg.setAttribute('role','status');
  function commit(next){if(blocked)throw Error('Local register unavailable.');if(localStorage.getItem(KEY)!==raw)throw Error('Another window changed the register. Export current work and reload.');const encoded=JSON.stringify(next);if(encoded.length>1500000)throw Error('Local register size limit reached. Export reports first.');localStorage.setItem(KEY,encoded);raw=encoded;model=next}
  function safe(fn){try{fn();msg.textContent='Saved locally.'}catch(e){msg.textContent=e.message}}
  const cf=add(box,'div',undefined,'teacher-fields'),name=field(cf,'Class name','input','teacherClassName'),section=field(cf,'Section','input','teacherSection');name.maxLength=80;section.maxLength=40;
  btn(box,'Add class',()=>safe(()=>{const n=name.value.trim(),s=section.value.trim();if(!n||!s||n.length>80||s.length>40)throw Error('Enter class and section.');if(model.classes.length>=30)throw Error('Maximum 30 classes.');if(model.classes.some(c=>c.name.toLowerCase()===n.toLowerCase()&&c.section.toLowerCase()===s.toLowerCase()))throw Error('Class and section already exist.');if(grades.length)throw Error('Save/export and clear current results before changing class.');const id=crypto.randomUUID();commit({...model,classes:[...model.classes,{id,name:n,section:s,students:[]}]});selected=id;name.value='';section.value='';draw()}));
  const pick=field(box,'Active class','select','teacherClass');const rf=add(box,'div',undefined,'teacher-fields'),roll=field(rf,'Student roll number','input','teacherRosterRoll'),student=field(rf,'Student name','input','teacherRosterName');roll.maxLength=80;student.maxLength=120;
  function current(){return model.classes.find(c=>c.id===selected)}
  btn(box,'Add student',()=>safe(()=>{const c=current(),r=roll.value.trim(),n=student.value.trim();if(!c||!r||!n||r.length>80||n.length>120)throw Error('Choose a class and enter roll number and name.');if(c.students.length>=200)throw Error('Maximum 200 students per class.');if(c.students.some(x=>x.roll.toLowerCase()===r.toLowerCase()))throw Error('Roll number already exists in this class.');if(grades.length)throw Error('Save/export and clear current results before changing roster.');commit({...model,classes:model.classes.map(x=>x.id===c.id?{...x,students:[...x.students,{roll:r,name:n}]}:x)});roll.value='';student.value='';draw()}));
  const roster=add(box,'div',undefined,'teacher-roster');roster.id='teacherRoster';
  pick.onchange=()=>{if(grades.length){pick.value=selected;msg.textContent='Save/export and clear current results before switching classes.';return}selected=pick.value;draw()};
  const archive=add(box,'div');archive.id='teacherArchive';
  const resultBox=add(parent,'div',undefined,'teacher-box');resultBox.id='teacherClassReport';
  function draw(){
   pick.replaceChildren(new Option('Unassigned / ad hoc grading',''),...model.classes.map(c=>new Option(c.name+' — '+c.section,c.id)));pick.value=selected;
   roster.replaceChildren();const c=current();if(c){add(roster,'p',c.students.length+' registered students','muted');for(const s of c.students){const row=add(roster,'div',undefined,'dash-line');add(row,'span',s.roll+' — '+s.name);btn(row,'Remove',()=>safe(()=>{if(grades.length)throw Error('Save/export and clear current results first.');if(!confirm('Remove this student from the roster? Saved reports remain unchanged.'))return;commit({...model,classes:model.classes.map(x=>x.id===c.id?{...x,students:x.students.filter(v=>v.roll!==s.roll)}:x)});draw()}))}}
   else add(roster,'p','Select a class to track registered and missing submissions.','muted');
   archive.replaceChildren();add(archive,'h3','Saved class reports');
   if(!model.reports.length)add(archive,'p','No saved reports.','muted');
   for(const r of model.reports.slice().reverse()){const row=add(archive,'div',undefined,'dash-line');add(row,'span',r.title+' — '+r.className+' · '+r.rows.length+' roster/result rows');btn(row,'CSV',()=>exportReport(r));btn(row,'JSON',()=>download(new Blob([JSON.stringify(r,null,2)],{type:'application/json'}),'sqlclass-class-report.json'));btn(row,'Delete saved report',()=>safe(()=>{if(!confirm('Delete this local saved report? Export it first if needed.'))return;commit({...model,reports:model.reports.filter(x=>x!==r)});draw()}))}
   renderReport();
  }
  function report(){
   if(!assignment)return null;const c=current(),max=assignment.questions.reduce((n,q)=>n+q.marks,0),by=new Map(grades.map(g=>[g.roll,g]));
   const rows=c?c.students.map(s=>{const g=by.get(s.roll);return {roll:s.roll,name:s.name,status:g?'Graded':'Not submitted',marks:g?.total??null,max}}):grades.map(g=>({roll:g.roll,name:g.student,status:'Graded',marks:g.total,max}));
   return {format:'sqlclass-class-report-v1',assignmentId:assignment.assignmentId,title:assignment.title,classId:c?.id||'',className:c?c.name+' — '+c.section:'Unassigned',savedAt:new Date().toISOString(),rows,details:grades.map(g=>({roll:g.roll,total:g.total,results:g.results.map(x=>({id:x.id,marks:x.marks,maxMarks:x.maxMarks,automatic:x.override?.automatic??x.marks,review:x.override||null}))}))};
  }
  function exportReport(r){download(new Blob([[['Roll','Student','Status','Marks','Maximum'],...r.rows.map(x=>[x.roll,x.name,x.status,x.marks,x.max])].map(a=>a.map(csv).join(',')).join('\r\n')],{type:'text/csv;charset=utf-8'}),'sqlclass-class-report.csv')}
  function renderReport(){resultBox.replaceChildren();add(resultBox,'h3','Class report');const r=report();if(!r){add(resultBox,'p','Create or load a validated teacher key to start grading.','muted');return}
   const done=r.rows.filter(x=>x.status==='Graded'),avg=done.length?done.reduce((n,x)=>n+x.marks,0)/done.length:null;
   add(resultBox,'p',r.className+' · '+r.title);add(resultBox,'p',done.length+' graded · '+(r.rows.length-done.length)+' not submitted · Mean marks: '+(avg===null?'—':avg.toFixed(2)),'muted');
   if(r.rows.length)resultBox.append(table(['Roll','Student','Status','Marks','Maximum'],r.rows.map(x=>[x.roll,x.name,x.status,x.marks===null?'—':x.marks,x.max])));
   btn(resultBox,'Export class report CSV',()=>exportReport(r));btn(resultBox,'Save class report locally',()=>safe(()=>{const old=model.reports.find(x=>x.assignmentId===r.assignmentId&&x.classId===r.classId);if(old&&!confirm('Replace saved report for this assignment and class?'))return;if(!old&&model.reports.length>=30)throw Error('Maximum 30 saved reports. Export existing reports before managing storage.');commit({...model,reports:[...model.reports.filter(x=>x!==old),r]});draw()}));
   add(resultBox,'p','Saved reports are local snapshots, not re-imported grades. Keep the private key separately.','muted');
  }
  draw();
  return {context(){return selected},assignment(a){assignment=a;grades=[];renderReport()},results(_report,a,g){assignment=a||null;grades=g;pick.disabled=grades.length>0;renderReport()},verifyStudent(g){const c=current();if(!c)return;const s=c.students.find(x=>x.roll===g.roll);if(!s)throw Error('Roll number is not registered in this class.');if(s.name.toLowerCase()!==g.student.trim().toLowerCase())throw Error('Submission name does not match the registered roll number.');},bank(p,onAdd){
   const d=add(p,'details',undefined,'teacher-box');add(d,'summary','Add from guided question bank');const fields=add(d,'div',undefined,'teacher-fields'),ds=field(fields,'Bank dataset','select','teacherBankDataset'),lv=field(fields,'Bank difficulty','select','teacherBankLevel'),q=field(fields,'Bank question','select','teacherBankQuestion'),marks=field(fields,'Question marks','input','teacherBankMarks');marks.type='number';marks.min='1';marks.max='100';marks.value='2';const note=add(d,'p','Loading question catalog...','muted');note.id='teacherBankMessage';let items=[],datasets={};
   function filter(){q.replaceChildren(...items.filter(e=>e.dataset===ds.value&&(lv.value==='all'||e.level===lv.value)).map(e=>new Option(e.id+'. '+e.topic,String(e.id))));describe()}
   function describe(){const e=items.find(x=>String(x.id)===q.value);note.textContent=e?e.question:'No matching question.'}
   ds.onchange=lv.onchange=filter;q.onchange=describe;
   const b=btn(d,'Add selected question',async()=>{if(b.disabled)return;const e=items.find(x=>String(x.id)===q.value),n=Number(marks.value);if(!e||!Number.isInteger(n)||n<1||n>100){note.textContent='Select a question and integer marks from 1 to 100.';return}b.disabled=true;try{if(await onAdd(e,datasets[e.dataset],n))note.textContent='Added question '+e.id+' with '+n+' marks. Review private reference SQL.'}catch(err){note.textContent=err.message}finally{b.disabled=false}});b.disabled=true;
   Promise.all(['practice.json','datasets.json'].map(f=>fetch('./'+f).then(r=>{if(!r.ok)throw Error('Question catalog unavailable');return r.json()}))).then(([i,data])=>{items=i;datasets=data;ds.replaceChildren(new Option('College','college'),...Object.entries(data).map(([k,v])=>new Option(v.title,k)));lv.replaceChildren(...['all','Beginner','Intermediate','Advanced'].map(x=>new Option(x==='all'?'All levels':x,x)));filter();b.disabled=false}).catch(e=>note.textContent=e.message);
  }};
 }
 window.sqlTeacher={mount};
})();
