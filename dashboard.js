/* Local learning dashboard. Progress is learning activity, not mastery or exam grades. */
'use strict';
(()=>{
 const $=id=>document.getElementById(id),key='sqlclass-attempts-v1',levels=['Beginner','Intermediate','Advanced'];
 const paths=[['SQL foundations',[1,2,3,4,5,6,7,8,9,10,11,12,13,14,15]],['Relational queries',[16,17,18,19,20,21,22,23,24,25,26,27,28]],['Database design & changes',[29,30,31,32,33,34,58,59,60,61,62]],['Advanced analytics',[43,44,45,46,47,48,49,50,51,52,53,54,55,56,57]],['Projects & revision',[35,36,37,38,39,40,41,42]]];
 let lessons=[],exercises=[],ready=false,failed=false,storageWarning=false;
 function read(k,fallback){try{return JSON.parse(localStorage.getItem(k)||JSON.stringify(fallback))}catch{storageWarning=true;return fallback}}
 function ids(k,catalog){const a=read(k,[]);return new Set(Array.isArray(a)?a.filter(n=>Number.isInteger(n)&&catalog.some(x=>x.id===n)):[])}
 function attempts(){const raw=read(key,{}),out={};if(!raw||typeof raw!=='object'||Array.isArray(raw))return out;
 for(const e of exercises){const x=raw[e.id];if(x&&Number.isSafeInteger(x.total)&&x.total>0&&x.total<=1000000&&Number.isSafeInteger(x.correct)&&x.correct>=0&&x.correct<=x.total&&['correct','retry'].includes(x.last)){out[e.id]={total:x.total,correct:x.correct,last:x.last}}}return out}
 function record(id,res){if(!ready||!exercises.some(e=>e.id===id)||typeof res?.correct!=='boolean')return;const data=attempts(),a=data[id]||{total:0,correct:0};if(a.total>=1000000)return;
 data[id]={total:a.total+1,correct:a.correct+(res.correct?1:0),last:res.correct?'correct':'retry'};
 try{localStorage.setItem(key,JSON.stringify(data))}catch{storageWarning=true}if(!$('dashboardPanel').hidden)render();
 }
 const mk=(tag,text,cls)=>{const n=document.createElement(tag);if(text!==undefined)n.textContent=text;if(cls)n.className=cls;return n};
 const add=(p,tag,text,cls)=>{const n=mk(tag,text,cls);p.append(n);return n};
 const btn=(p,text,fn)=>{const b=add(p,'button',text);b.type='button';b.onclick=fn;return b};
 function progress(p,name,n,total){const wrap=add(p,'div',undefined,'dash-progress');const top=add(wrap,'div',undefined,'dash-line');add(top,'strong',name);add(top,'span',n+' / '+total,'muted');const bar=add(wrap,'progress');bar.max=total||1;bar.value=n;bar.setAttribute('aria-label',name+' '+n+' of '+total);return wrap}
 function goLesson(id){$('learnMode').click();window.sqlLessons?.open(id)}
 function goExercise(id){$('guidedMode').click();window.sqlPractice?.open(id)}
 function render(){
 const out=$('dashboardContent');out.replaceChildren();if(!ready){add(out,'p',failed?'Learning catalogs could not load. Reload to retry.':'Loading learning paths...','muted');return}
 const studied=ids('sqlclass-lessons-done',lessons),solved=ids('sqlclass-guided-done',exercises),stats=attempts(),total=Object.values(stats).reduce((n,a)=>n+a.total,0),correct=Object.values(stats).reduce((n,a)=>n+a.correct,0);
 const cards=add(out,'div',undefined,'dash-metrics');
 for(const [name,value,note] of [['Lessons studied',studied.size+'/'+lessons.length,'Self-marked'],['Exercises solved',solved.size+'/'+exercises.length,'Result checked'],['Recorded attempts',String(total),'Since dashboard update'],['Attempt accuracy',total?Math.round(correct/total*100)+'%':'—','Correct / recorded attempts']]){const c=add(cards,'div',undefined,'dash-metric');add(c,'span',name,'muted');add(c,'strong',value);add(c,'small',note,'muted')}
 if(storageWarning)add(out,'p','Some local progress could not be read or saved. Check browser storage settings.','lesson-warning');
 add(out,'p','Study progress belongs to this browser profile, across all databases. Earlier completions are preserved; earlier attempt counts are unknown.','muted');
 add(out,'h3','Recommended next steps');
 const recommendations=add(out,'div',undefined,'dash-recs');
 const next=paths.flatMap(p=>p[1]).map(id=>lessons.find(l=>l.id===id)).find(l=>l&&!studied.has(l.id));
 const retry=exercises.find(e=>stats[e.id]?.last==='retry'&&!solved.has(e.id));
 const practice=retry||levels.flatMap(level=>exercises.filter(e=>e.level===level)).find(e=>!solved.has(e.id));
 if(next){const c=add(recommendations,'div',undefined,'dash-item');add(c,'strong','Continue learning: '+next.title);btn(c,'Open lesson',()=>goLesson(next.id))}
 if(practice){const c=add(recommendations,'div',undefined,'dash-item');add(c,'strong',(retry?'Retry practice: ':'Next practice: ')+practice.topic);btn(c,'Open exercise',()=>goExercise(practice.id))}
 if(!next&&!practice)add(recommendations,'p','All current lessons and guided exercises are complete.');
 add(out,'h3','Structured learning paths');
 for(const [title,list] of paths){const block=add(out,'div',undefined,'dash-item'),ls=list.map(id=>lessons.find(x=>x.id===id)).filter(Boolean),n=ls.filter(x=>studied.has(x.id)).length;progress(block,title,n,ls.length);const first=ls.find(x=>!studied.has(x.id));btn(block,first?'Continue path':'Review path',()=>goLesson((first||ls[0]).id))}
 add(out,'h3','Practice by difficulty');for(const l of levels){const a=exercises.filter(e=>e.level===l);progress(out,l,a.filter(e=>solved.has(e.id)).length,a.length)}
 add(out,'h3','Practice by topic');const topics=new Map();
 for(const e of exercises){let topic=e.dataset!=='college'?'Real-world datasets':e.lesson>=43?'Advanced SQL':e.lesson>=18&&e.lesson<=25?'JOINs':e.lesson>=26&&e.lesson<=28?'Subqueries & sets':e.lesson===16||e.lesson===17||e.lesson===13?'Aggregates & grouping':'SQL foundations & other';if(!topics.has(topic))topics.set(topic,[]);topics.get(topic).push(e)}
 for(const [name,a] of topics){const row=progress(out,name,a.filter(e=>solved.has(e.id)).length,a.length);const t=a.reduce((n,e)=>n+(stats[e.id]?.total||0),0),c=a.reduce((n,e)=>n+(stats[e.id]?.correct||0),0);add(row,'small',t?c+'/'+t+' recorded attempts correct':'No recorded attempts yet','muted')}
 add(out,'h3','Suggested review');const needs=exercises.filter(e=>stats[e.id]?.last==='retry'&&!solved.has(e.id));
 if(!needs.length)add(out,'p','No unsolved exercises with a recent unsuccessful check. Unattempted topics are not classified as weak.','muted');
 for(const e of needs.slice(0,8)){const row=add(out,'div',undefined,'dash-item dash-line');add(row,'span',e.topic+' · '+e.level);btn(row,'Retry',()=>goExercise(e.id))}
 if(needs.length>8)add(out,'p',String(needs.length-8)+' more in Guided practice.','muted');
 }
 $('dashboardMode').onclick=()=>{for(const [m,p] of [['learnMode','learnPanel'],['practiceMode','practicePanel'],['guidedMode','guidedPanel'],['testMode','testPanel'],['teacherMode','teacherPanel'],['dashboardMode','dashboardPanel'],['studyMode','studyPanel']]){$(p).hidden=m!=='dashboardMode';$(m).classList.toggle('mode-active',m==='dashboardMode');$(m).setAttribute('aria-pressed',String(m==='dashboardMode'))}render()};
 window.sqlProgress={record,refresh(){if(!$('dashboardPanel').hidden)render()}};
 window.addEventListener('storage',e=>{if([key,'sqlclass-lessons-done','sqlclass-guided-done'].includes(e.key))window.sqlProgress.refresh()});
 Promise.all(['lessons.json','practice.json'].map(f=>fetch('./'+f).then(r=>{if(!r.ok)throw Error('Catalog unavailable');return r.json()}))).then(([l,e])=>{lessons=l;exercises=e;ready=true;window.sqlProgress.refresh()}).catch(()=>{failed=true;window.sqlProgress.refresh()});
})();
