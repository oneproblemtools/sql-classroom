/* Offline projects, interview practice, printable resources and bilingual reference. */
'use strict';
(()=>{
const panel=document.getElementById('studyPanel'), mode=document.getElementById('studyMode');
let catalog=null,active='projects',chosen={},generation=0,keys=new Map(),storageError=false;
const make=(tag,value,cls)=>el(tag,value,cls);
const attach=(parent,tag,value,cls)=>{const n=make(tag,value,cls);parent.append(n);return n};
function btn(parent,label,fn,cls=''){const b=button(label,fn);b.type='button';if(cls)b.className=cls;parent.append(b);return b}
function label(parent,title,tag,id){const l=attach(parent,'label',title,'assess-field');const n=attach(l,tag);n.id=id;n.setAttribute('aria-label',title);return n}
const keyName='sqlclass-study-v1';
let progress={};
try{const p=JSON.parse(localStorage.getItem(keyName)||'{}');if(p&&typeof p==='object'&&!Array.isArray(p))progress=p}catch{storageError=true}
function save(p){try{localStorage.setItem(keyName,JSON.stringify(p));progress=p;return true}catch{storageError=true;return false}}
function open(){for(const [m,p] of [['learnMode','learnPanel'],['practiceMode','practicePanel'],['guidedMode','guidedPanel'],['testMode','testPanel'],['teacherMode','teacherPanel'],['dashboardMode','dashboardPanel'],['studyMode','studyPanel']]){document.getElementById(p).hidden=m!=='studyMode';const b=document.getElementById(m);b.classList.toggle('mode-active',m==='studyMode');b.setAttribute('aria-pressed',String(m==='studyMode'))}render()}
function foot(out){if(storageError)attach(out,'p','Local progress storage is unavailable. Your current work is still visible; export important SQL separately.','lesson-error')}
function render(){
 const token=++generation;panel.replaceChildren();panel.classList.add('study-body');
 attach(panel,'h2','Projects & resources');attach(panel,'p','Apply SQL to realistic fictional scenarios, prepare for interviews, and revise with printable resources.','muted');
 const nav=attach(panel,'nav',undefined,'study-tabs');nav.setAttribute('aria-label','Study resources');
 for(const [id,name] of [['projects','Real-world projects'],['interview','Interview prep'],['worksheets','Worksheets'],['reference','Urdu & dialects']]){
 const b=btn(nav,name,()=>{active=id;render()});b.classList.toggle('mode-active',active===id);b.setAttribute('aria-pressed',String(active===id))}
 const out=attach(panel,'section',undefined,'study-content');
 if(!catalog){attach(out,'p','Loading study resources.','muted');fetch('./study.json').then(r=>{if(!r.ok)throw Error('Study resources unavailable');return r.json()}).then(data=>{catalog=data;if(token===generation)render()}).catch(e=>{if(token===generation)out.replaceChildren(make('p',e.message,'lesson-error'))});return}
 if(active==='projects'||active==='interview')lab(out,active==='projects'?catalog.projects:catalog.interviews,token);
 else if(active==='worksheets')worksheets(out);
 else reference(out);
 foot(out);
}
function selectGroup(parent,groups,id){
 const select=label(parent,'Choose a scenario','select',id);
 select.append(...groups.map(g=>new Option(g.title+' · '+g.level,g.id)));
 if(groups.some(g=>g.id===chosen[id]))select.value=chosen[id];
 select.onchange=()=>{chosen[id]=select.value;render()};
 return groups.find(g=>g.id===select.value)||groups[0];
}
function lab(out,groups,token){
 const g=selectGroup(out,groups,'studyScenario');
 attach(out,'h3',g.title);attach(out,'p',g.description);
 const message=attach(out,'p','Each answer is evaluated on fresh sample databases (original and altered). Your workspace is never modified.','muted');message.setAttribute('role','status');
 const details=attach(out,'details');attach(details,'summary','Database schema and starting data');attach(details,'pre',g.setup,'lesson-code');
 const done=Array.isArray(progress[g.id])?progress[g.id].filter(i=>Number.isInteger(i)&&i>=0&&i<g.questions.length):[];
 const count=attach(out,'p',new Set(done).size+' / '+g.questions.length+' tasks solved','study-progress');
 const fields=[],notes=[],checks=[];
 for(const [i,q] of g.questions.entries()){
 const card=attach(out,'article',undefined,'study-task');attach(card,'h3','Task '+(i+1)+' · '+(q.kind==='mutation'?'Data change':'Query result'));attach(card,'p',q.prompt);if(q.ordered)attach(card,'p','Required ordering is checked.','muted');
 const sql=label(card,'Your SQL','textarea','studyAnswer'+i);sql.rows=3;sql.spellcheck=false;sql.setAttribute('autocapitalize','off');fields.push(sql);
 const actions=attach(card,'div',undefined,'lesson-toolbar'),status=attach(card,'p',done.includes(i)?'Previously solved.':'','muted');status.setAttribute('role','status');notes.push(status);
 const check=btn(actions,'Check answer',async()=>{if(check.disabled)return;check.disabled=true;status.textContent='Checking two fixtures…';try{
 if(!sql.value.trim())throw Error('Enter your SQL before checking.');
 let key=keys.get(g.id);if(!key){key=await api('assessment-create',{title:g.title,dataset:'empty',setup:g.setup,variant:g.variant,questions:[...g.questions]});keys.set(g.id,key)}
 const result=await api('assessment-grade',{key,submission:{assignmentId:key.assignment.assignmentId,student:'Practice learner',roll:'local-practice',answers:g.questions.map((_,idx)=>i===idx?sql.value:'')}});if(token!==generation)return;
 const r=result.results[i];status.className=r.correct?'lesson-success':'lesson-error';status.textContent=r.reason+' ('+r.fixturesPassed+'/'+r.fixturesTotal+' fixtures)';
 if(r.correct){const next=[...new Set([...done,i])];done.splice(0,done.length,...next);save({...progress,[g.id]:next});count.textContent=done.length+' / '+g.questions.length+' tasks solved';if(storageError)message.textContent='Progress could not be saved locally.'}
 }catch(e){status.className='lesson-error';status.textContent=e.message}finally{check.disabled=false}},'primary');checks.push(check);
 const hint=attach(card,'details');attach(hint,'summary','Hint');attach(hint,'p',q.hint);
 const sol=attach(card,'details');attach(sol,'summary','Review model SQL');attach(sol,'pre',q.solution,'lesson-code');btn(sol,'Copy model SQL',async()=>{try{await navigator.clipboard.writeText(q.solution);status.textContent='Copied.'}catch{status.textContent='Select and copy the SQL text manually.'}});
 }
 if(active==='interview'){
 const guide=attach(out,'section',undefined,'study-task');attach(guide,'h3','Interview concepts');
 for(const [q,a] of [['WHERE vs HAVING?','WHERE filters individual rows; HAVING filters the aggregated groups.'],['INNER vs LEFT JOIN?','INNER keeps matched rows. LEFT includes every left row, using NULL for unmatched right columns.'],['Primary key vs foreign key?','A primary key identifies a row. A foreign key references a key in another (or the same) table.'],['Why use an index?','An index can improve reads and ordering, but costs space and can slow writes. Inspect query plans rather than assuming every index is useful.'],['What is a transaction?','A set of operations treated as one unit, committed or rolled back.'],['What is normalization?','Organize data to reduce unnecessary duplication and update anomalies using appropriate dependencies and keys.']]){const d=attach(guide,'details');attach(d,'summary',q);attach(d,'p',a)}
 }
 btn(out,'Reset solved-task progress for this scenario',()=>{if(confirm('Clear saved progress for this scenario?')){const next={...progress};delete next[g.id];if(save(next))render();else message.textContent='Could not clear saved progress.'}});
}
function worksheets(out){
 const g=selectGroup(out,[...catalog.projects,...catalog.interviews],'worksheetScenario');
 const toolbar=attach(out,'div',undefined,'lesson-toolbar study-print-controls');
 const toggle=attach(toolbar,'label','Include model answers '),check=attach(toggle,'input');check.type='checkbox';
 const styleChoice=label(toolbar,'Print resource','select','worksheetType');styleChoice.append(new Option('Scenario worksheet','worksheet'),new Option('SQL cheat sheet','cheat'));
 const print=attach(out,'article',undefined,'study-print-sheet');print.id='studyPrintSheet';
 function build(){
 print.replaceChildren();attach(print,'h2',styleChoice.value==='cheat'?'SQL Classroom — SQL cheat sheet':g.title+' — worksheet');
 attach(print,'p','Prepared for students by Muhammad Asif · SQL Classroom by Ateliq','muted');
 if(styleChoice.value==='cheat'){
 for(const [topic,sql,,eng] of catalog.topics){const card=attach(print,'section',undefined,'study-print-question');attach(card,'strong',topic);attach(card,'p',eng);attach(card,'pre',sql,'lesson-code')}
 }else{
 attach(print,'p','Name: ________________________   Roll no: __________   Date: __________');
 attach(print,'p',g.description);attach(print,'h3','Starting tables and data');attach(print,'pre',g.setup,'lesson-code');
 g.questions.forEach((q,i)=>{const card=attach(print,'section',undefined,'study-print-question');attach(card,'h3','Q'+(i+1)+' · '+q.marks+' marks');attach(card,'p',q.prompt);if(check.checked)attach(card,'pre',q.solution,'lesson-code');else for(let n=0;n<3;n++)attach(card,'div',' ','answer-line')});
 }
 }
 check.onchange=styleChoice.onchange=build;build();
 btn(toolbar,'Print / save as PDF',()=>{document.body.classList.add('study-print');try{window.print()}finally{document.body.classList.remove('study-print')}},'primary');
 attach(out,'p','Use the browser print dialog to select paper or Save as PDF. Model answers are excluded unless selected.','muted');
}
function reference(out){
 attach(out,'h3','SQL explained in simple Urdu / آسان اردو');attach(out,'p','Examples use the interview lab schema. Explanations are available offline.','muted');
 const search=label(out,'Search SQL topic','input','studyUrduSearch'),cards=attach(out,'div',undefined,'study-reference-grid');
 function filter(){cards.replaceChildren();const q=search.value.trim().toLowerCase();for(const [topic,sql,urdu,eng] of catalog.topics){if(q&&![topic,sql,urdu,eng].some(s=>s.toLowerCase().includes(q)))continue;const c=attach(cards,'article',undefined,'study-task');attach(c,'h3',topic);const p=attach(c,'p',urdu,'study-urdu');p.dir='rtl';p.lang='ur';attach(c,'p',eng,'muted');attach(c,'pre',sql,'lesson-code')}if(!cards.children.length)attach(cards,'p','No matching topic.','muted')}
 search.oninput=filter;filter();
 attach(out,'h3','SQL dialect quick reference');attach(out,'p','These are illustrative syntax patterns, not a feature guarantee for every server version. Only SQLite executes in this application; other dialects are learning references.','muted');
 const wrap=attach(out,'div',undefined,'study-dialect-scroll');wrap.tabIndex=0;wrap.setAttribute('aria-label','Scrollable dialect comparison');wrap.append(table(['Concept','SQLite (runs here)','MySQL','PostgreSQL','SQL Server','Oracle'],catalog.dialects));
 attach(out,'p','Use an actual server and its version-specific documentation for non-SQLite syntax. TRUNCATE, GRANT and REVOKE are not executed in SQLite.','muted');
}
mode.onclick=open;
})();