'use strict';
(()=>{
 const select=$('librarySelect'),message=$('libraryMessage'),template=$('libraryTemplate');let seenEpoch=null,sequence=0,activeName=null,datasets=null;
 function preview(){const d=datasets?.[template.value],out=$('templatePreview');out.textContent=d?d.description+' '+d.tables.length+' tables · '+d.tables.reduce((n,t)=>n+t.rows,0)+' fictional records · '+d.exercises.length+' exercises.':template.value==='college'?'Original College and textbook sample tables.':'Start with no tables.'}
 function exercises(entry){const d=datasets?.[entry?.template],panel=$('datasetPractice'),out=$('datasetExercises');out.replaceChildren();panel.hidden=!d;if(!d)return;
  out.append(el('p','Starter-schema practice. Your changes may alter the results. Review solutions before running.','muted'));
  for(const [i,e] of d.exercises.entries()){const box=el('div',undefined,'dataset-exercise');box.append(el('strong',(i+1)+'. '+e.title),el('p','Hint: '+e.hint,'muted'));const detail=document.createElement('details');detail.append(el('summary','Show solution'),el('pre',e.sql),button('Open solution in query tab',()=>{if(!window.sqlWorkspace?.openGeneratedQuery(e.sql,e.title))notify('No query tab available. Copy the solution instead.',true);else if(document.body.classList.contains('workspace-open'))$('closeWorkspace').click()}));box.append(detail);out.append(box)}
 }
 async function update(s){
  if(s.libraryEpoch===seenEpoch){if(activeName)$('workspaceName').textContent=activeName;return;}
  const request=++sequence;seenEpoch=s.libraryEpoch;
  select.disabled=true;$('librarySwitch').disabled=true;$('libraryCreate').disabled=true;
  try{
   const catalog=await api('library-list');
   if(!datasets){datasets=await api('library-templates');for(const [k,d] of Object.entries(datasets))template.add(new Option(d.title,k));preview()}
   if(request!==sequence)return;
   if(catalog.epoch!==state.libraryEpoch)throw Error('Database selection changed. Reload the app.');
   select.replaceChildren(...catalog.entries.map(e=>new Option(e.name,e.id)));select.value=catalog.active;
   const entry=catalog.entries.find(e=>e.id===catalog.active);activeName=entry?.name||state.name;$('workspaceName').textContent=activeName;exercises(entry);
   message.textContent=catalog.entries.length+' of 10 databases · Local storage';
   select.disabled=false;$('librarySwitch').disabled=false;$('libraryCreate').disabled=catalog.entries.length>=10;
  }catch(e){if(request===sequence){message.textContent=e.message;seenEpoch=null;}}
 }
 function guard(){
  if(state?.transaction)throw Error('COMMIT or ROLLBACK your open transaction before switching databases.');
  if(!window.sqlWorkspace?.canSwitch())throw Error('Drafts are not safely saved. Export drafts and reload before switching.');
 }
 function switched(s){
  active=null;clearDetail();lastResult=null;$('csv').disabled=true;$('results').replaceChildren(el('div','Run a query in this database to view its output.','empty'));
  window.sqlTutor?.clear();window.sqlVisual?.clear();$('erdClose').click();$('designerClose').click();
  refresh(s);notify('Database ready. Other databases are unchanged.');
 }
 template.onchange=preview;
 $('librarySwitch').onclick=()=>action(async()=>{
  try{if(!state||!select.value||select.value===state.workspaceId)return;guard();if(!confirm('Switch to '+select.selectedOptions[0].textContent+'? Each database has independent records, history and snapshots.'))return;switched(await api('library-switch',{id:select.value}))}
  catch(e){message.textContent=e.message;select.value=state.workspaceId;notify(e.message,true)}
 });
 $('libraryCreate').onclick=()=>action(async()=>{
  try{guard();const name=$('libraryName').value.trim();if(!name)throw Error('Enter a database name.');switched(await api('library-create',{name,template:template.value}));$('libraryName').value='';$('libraryCreateBox').open=false}
  catch(e){message.textContent=e.message;notify(e.message,true)}
 });
 window.sqlLibrary={update};select.disabled=true;$('librarySwitch').disabled=true;$('libraryCreate').disabled=true;if(state)update(state);
})();
