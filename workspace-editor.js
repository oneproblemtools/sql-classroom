'use strict';
(function(root){
 // Conservative formatting: change whitespace and recognized clause keywords only.
 function format(sql){
  if(sql.length>250000)throw Error('SQL exceeds the editor limit.');
  const ts=root.sqlCompletion.tokens(sql);
  if(!ts.length)return sql;
  // Complex DDL, triggers, comments and nested statements are kept untouched.
  if(ts.some(t=>t.kind==='comment'||!t.closed)||ts.some(t=>t.kind==='word'&&/^(create|alter|drop|trigger|with|pragma)$/i.test(t.value)))return sql;
  const starters=new Set(['select','from','where','having','limit','offset','union','intersect','except','values','set','returning','on','join','inner','left','right','full','cross','natural','order','group']);
  const words=new Set([...starters,'by','as','distinct','asc','desc','outer','and','or','not','null','is','in','between','like','exists','all','insert','into','update','delete','case','when','then','else','end']);
  let result='',depth=0,last=null;
  for(const t of ts){
   const v=t.value.toLowerCase(),raw=sql.slice(t.start,t.end),isWord=t.kind==='word',gap=last?sql.slice(last.end,t.start):'',prev=last?.value.toLowerCase();
   let sep=gap;
   if(last&&/^\s*$/.test(gap)){
    if(depth===0&&last.kind==='punct'&&prev===';')sep='\n\n';
    else if(depth===0&&isWord&&starters.has(v)&&!((v==='join'||v==='outer')&&['inner','left','right','full','cross','natural','outer'].includes(prev))&&!(v==='select'&&['union','intersect','except','all'].includes(prev))&&gap.length)sep='\n';
    else if(gap.length)sep=' ';
   }
   result+=sep+(isWord&&words.has(v)?raw.toUpperCase():raw);
   if(t.kind==='punct'&&v==='(')depth++;
   if(t.kind==='punct'&&v===')')depth=Math.max(0,depth-1);
   last=t;
  }
  return result.trim();
 }
 root.sqlFormat=format;
 if(typeof document==='undefined')return;
 const $=id=>document.getElementById(id),q=$('query'),BASE_KEY='sqlclass-editor-workspace-v1',MAX=250000,MAX_TOTAL=800000;let KEY=BASE_KEY,dbId=null;const initialQuery=q?.value||'';
 if(!q||!$('queryTabs'))return;
 let serial=0;const uid=()=>Date.now().toString(36)+'-'+(++serial).toString(36)+'-'+Math.random().toString(36).slice(2,8);
 const make=(sql='',name='Query')=>({id:uid(),name,sql});
 const fallback=()=>{let t=make(q.value,'Query 1');return {tabs:[t],active:t.id,saved:[]}};
 function valid(x){return x&&typeof x.id==='string'&&typeof x.name==='string'&&typeof x.sql==='string'&&x.sql.length<=MAX}
 function read(){try{const x=JSON.parse(localStorage.getItem(KEY));if(x&&Array.isArray(x.tabs)&&x.tabs.length&&x.tabs.length<=10&&x.tabs.every(valid)&&new Set(x.tabs.map(t=>t.id)).size===x.tabs.length&&Array.isArray(x.saved)&&x.saved.length<=50&&x.saved.every(valid)&&x.tabs.some(t=>t.id===x.active)&&[...x.tabs,...x.saved].reduce((a,t)=>a+t.sql.length,0)<=MAX_TOTAL)return x}catch{}return fallback()}
 let stored=null;try{stored=localStorage.getItem(KEY)}catch{}let model=read(),loading=false,storageOK=true,conflict=false;
 const current=()=>model.tabs.find(t=>t.id===model.active);
 function msg(s){$('editorToolMessage').textContent=s}
 function persist(){try{if(conflict||localStorage.getItem(KEY)!==stored){conflict=true;$('draftStatus').textContent='Newer drafts in another window — copy SQL before reloading';return false}if([...model.tabs,...model.saved].reduce((a,t)=>a+t.sql.length,0)>MAX_TOTAL)throw Error('limit');const next=JSON.stringify(model);if(next!==stored){localStorage.setItem(KEY,next);stored=next}storageOK=true;$('draftStatus').textContent='Drafts saved locally';return true}catch{storageOK=false;$('draftStatus').textContent='Drafts not saved — copy or export SQL';return false}}
 window.addEventListener('storage',e=>{if((e.key===KEY||e.key===null)&&e.newValue!==stored){conflict=true;$('draftStatus').textContent='Newer drafts in another window — copy SQL before reloading'}});
 function capture(){if(loading||dbId===null)return;const t=current();if(t){t.sql=q.value;persist()}}
 function load(){loading=true;q.value=current().sql;q.setSelectionRange(0,0);q.scrollTop=0;q.scrollLeft=0;q.dispatchEvent(new Event('input',{bubbles:true}));root.sqlEditor?.sync();loading=false;renderTabs();persist()}
 function b(text,fn,cls){const e=document.createElement('button');e.type='button';e.textContent=text;if(cls)e.className=cls;e.onclick=fn;return e}
 function renderTabs(){const out=$('queryTabs');out.replaceChildren();for(const t of model.tabs){const group=document.createElement('div');group.className='query-tab'+(t.id===model.active?' active':'');const tab=b(t.name,()=>{if(t.id===model.active)return;capture();model.active=t.id;load()});tab.setAttribute('role','tab');tab.setAttribute('aria-selected',String(t.id===model.active));tab.title=t.name;const close=b('×',()=>{capture();if(t.sql.trim()&&!confirm('Close '+t.name+'? Save the query first if you want to keep it.'))return;const i=model.tabs.indexOf(t);model.tabs.splice(i,1);if(!model.tabs.length)model.tabs.push(make('','Query 1'));if(model.active===t.id){model.active=model.tabs[Math.min(i,model.tabs.length-1)].id;load()}else{renderTabs();persist()}},'tab-close');close.setAttribute('aria-label','Close '+t.name);group.append(tab,close);out.append(group)}}
 function newTab(sql='',name){capture();if(model.tabs.length>=10){msg('Maximum 10 query tabs. Close a tab first.');return}if([...model.tabs,...model.saved].reduce((a,t)=>a+t.sql.length,0)+sql.length>MAX_TOTAL){msg('Local draft size limit reached. Export or remove saved queries.');return}const t=make(sql,name||'Query '+(model.tabs.length+1));model.tabs.push(t);model.active=t.id;load();q.focus()}
 function setText(text,start=0,end=start){if(text.length>MAX){msg('Query exceeds 250,000 characters.');return false}q.value=text;q.setSelectionRange(start,end);q.dispatchEvent(new Event('input',{bubbles:true}));root.sqlEditor?.sync();return true}
 $('exportQueryDrafts').onclick=()=>{capture();const url=URL.createObjectURL(new Blob([JSON.stringify(model,null,2)],{type:'application/json'})),a=document.createElement('a');a.href=url;a.download='sql-classroom-query-drafts.json';document.body.append(a);a.click();a.remove();setTimeout(()=>URL.revokeObjectURL(url),1000);msg('Draft backup exported. SQL files and database backups are separate.')};
 $('newQueryTab').onclick=()=>newTab();$('renameQueryTab').onclick=()=>{const t=current();const name=prompt('Query tab name',t.name);if(name?.trim()){t.name=name.trim().slice(0,60);renderTabs();persist()}};
 $('formatQuery').onclick=()=>{const original=q.value,formatted=format(original);if(original===formatted){msg('No safe formatting changes available. Complex SQL and comments are left unchanged.');return}setText(formatted);msg('SQL formatted. Review before running.')};
 $('saveQueryLocal').onclick=()=>{capture();if(!q.value.trim()){msg('Write a query first.');return}if(model.saved.length>=50){msg('Saved query limit reached. Remove a saved query first.');return}if([...model.tabs,...model.saved].reduce((a,t)=>a+t.sql.length,0)+q.value.length>MAX_TOTAL){msg('Local draft size limit reached.');return}const name=prompt('Save query as',current().name);if(!name?.trim())return;const item=make(q.value,name.trim().slice(0,60));item.favorite=false;model.saved.push(item);msg(persist()?'Query saved locally.':'Query retained for this session; storage failed.');renderLibrary()};
 function renderLibrary(){const out=$('savedQueryList'),term=$('savedQuerySearch').value.trim().toLowerCase();out.replaceChildren();const filtered=model.saved.filter(x=>(x.name+'\n'+x.sql).toLowerCase().includes(term)).sort((a,b)=>Number(!!b.favorite)-Number(!!a.favorite)||a.name.localeCompare(b.name));for(const item of filtered){const row=document.createElement('div');row.className='saved-query-row';const label=b(item.name,()=>newTab(item.sql,item.name));label.title=item.sql;const star=b(item.favorite?'★':'☆',()=>{item.favorite=!item.favorite;persist();renderLibrary()});star.setAttribute('aria-label',(item.favorite?'Remove favourite: ':'Mark favourite: ')+item.name);star.setAttribute('aria-pressed',String(!!item.favorite));const del=b('Remove',()=>{if(!confirm('Remove saved query '+item.name+'?'))return;model.saved=model.saved.filter(x=>x.id!==item.id);persist();renderLibrary()});row.append(label,star,del);out.append(row)}if(!filtered.length)out.textContent='No matching saved queries.'}
 $('savedQuerySearch').oninput=renderLibrary;$('savedQueries').addEventListener('toggle',renderLibrary);
 function find(){const term=$('findText').value;if(!term){msg('Enter text to find.');return}const start=q.selectionEnd,at=q.value.indexOf(term,start),i=at<0?q.value.indexOf(term):at;if(i<0){msg('No match found.');return}q.focus();q.setSelectionRange(i,i+term.length);root.sqlEditor?.sync();msg('Match selected.')}
 $('findNext').onclick=find;
 $('replaceOne').onclick=()=>{const term=$('findText').value;if(!term)return;if(q.value.slice(q.selectionStart,q.selectionEnd)!==term){find();return}const i=q.selectionStart,rep=$('replaceText').value;if(setText(q.value.slice(0,i)+rep+q.value.slice(q.selectionEnd),i+rep.length))msg('One occurrence replaced.')};
 $('replaceAll').onclick=()=>{const term=$('findText').value;if(!term)return;const parts=q.value.split(term),count=parts.length-1;if(!count){msg('No match found.');return}if(!confirm('Replace '+count+' occurrences in this query tab?'))return;if(setText(parts.join($('replaceText').value)))msg(count+' occurrences replaced.')};
 q.addEventListener('input',capture);
 root.sqlWorkspace={capture,activeIdentity:()=>JSON.stringify([dbId,model.active]),replaceActiveSQL(text){return setText(text)},canSwitch(){capture();return !conflict&&storageOK},useDatabase(id){id=id||'legacy';if(dbId===id)return;dbId=id;KEY=id==='legacy'?BASE_KEY:BASE_KEY+':'+id;stored=null;try{stored=localStorage.getItem(KEY)}catch{}q.value=id==='legacy'?initialQuery:'';model=read();conflict=false;storageOK=true;load();renderLibrary()}, openGeneratedQuery(sql,name){const before=model.active;newTab(sql,name);return before!==model.active},openTutorQuery(sql){const before=model.active;newTab(sql,'Tutor suggestion');return before!==model.active},searchHistory(){const term=$('historySearch').value.toLowerCase();for(const e of $('history').querySelectorAll('button'))e.hidden=!(e.title||e.textContent).toLowerCase().includes(term)}};
 $('historySearch').oninput=()=>root.sqlWorkspace.searchHistory();
 $('run').title='Execute SQL (Ctrl + Enter)';$('editorComplete').title='Show suggestions (Ctrl + Space)';
 /* Wait for the active database before loading its drafts. */
})(typeof window==='undefined'?globalThis:window);
