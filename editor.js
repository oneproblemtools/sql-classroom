'use strict';
(function(root){
 const keywords='SELECT FROM WHERE JOIN INNER LEFT RIGHT FULL OUTER CROSS NATURAL ON AS DISTINCT ORDER BY GROUP HAVING LIMIT OFFSET ASC DESC AND OR NOT NULL IS IN BETWEEN LIKE EXISTS UNION ALL INTERSECT EXCEPT WITH RECURSIVE CASE WHEN THEN ELSE END CREATE TABLE VIEW INDEX TRIGGER PRIMARY KEY FOREIGN REFERENCES UNIQUE CHECK DEFAULT INTEGER TEXT REAL BLOB NUMERIC INSERT INTO VALUES UPDATE SET DELETE DROP ALTER ADD COLUMN RENAME TO BEGIN COMMIT ROLLBACK SAVEPOINT RELEASE PRAGMA EXPLAIN QUERY PLAN OVER PARTITION ROWS RANGE CURRENT ROW PRECEDING FOLLOWING FILTER RETURNING CONFLICT DO NOTHING WINDOW ABORT ACTION AFTER ANALYZE ATTACH AUTOINCREMENT BEFORE CASCADE COLLATE COLUMN CONSTRAINT DATABASE DEFERRABLE DEFERRED DETACH EACH EXCLUDE EXCLUSIVE FAIL FIRST FOLLOWING GENERATED GLOB GROUPS IF IGNORE IMMEDIATE INITIALLY INSTEAD LAST MATCH MATERIALIZED NO NULLS OF OTHERS PARTITION PLAN RAISE REGEXP REINDEX RESTRICT TEMP TEMPORARY TIES TRANSACTION UNBOUNDED VACUUM VIRTUAL WITHOUT'.split(' ');
 const functions='COUNT SUM AVG MIN MAX ROUND ABS LENGTH LOWER UPPER TRIM SUBSTR REPLACE COALESCE IFNULL NULLIF DATE TIME DATETIME STRFTIME ROW_NUMBER RANK DENSE_RANK LAG LEAD FIRST_VALUE LAST_VALUE TOTAL GROUP_CONCAT TYPEOF CAST RANDOM'.split(' ');
 const lower=x=>x.toLowerCase(),reserved=new Set(keywords.map(lower));
 const quote=name=>/^[A-Za-z_][A-Za-z0-9_$]*$/.test(name)&&!reserved.has(lower(name))?name:'"'+name.replaceAll('"','""')+'"';
 const ident=t=>t&&(t.kind==='word'||t.kind==='id');
 // Lexer, not a SQL parser: strings, comments and quoted identifiers are kept separate.
 function tokens(sql){
  const out=[];let i=0;
  while(i<sql.length){const start=i,ch=sql[i];let kind='punct',value=ch,closed=true;
   if(/\s/.test(ch)){i++;continue}
   if(sql.startsWith('--',i)){kind='comment';i=sql.indexOf('\n',i+2);if(i<0){i=sql.length;closed=false}value=sql.slice(start,i)}
   else if(sql.startsWith('/*',i)){kind='comment';const j=sql.indexOf('*/',i+2);closed=j>=0;i=closed?j+2:sql.length;value=sql.slice(start,i)}
   else if("'\"\x60[".includes(ch)){kind=ch==="'"?'string':'id';const end=ch==='['?']':ch;value='';closed=false;i++;
    while(i<sql.length){if(sql[i]===end){if(end!==']'&&sql[i+1]===end){value+=end;i+=2;continue}i++;closed=true;break}value+=sql[i++]}}
   else if(/[A-Za-z_\u0080-\uFFFF]/.test(ch)){kind='word';i++;while(i<sql.length&&/[A-Za-z0-9_$\u0080-\uFFFF]/.test(sql[i]))i++;value=sql.slice(start,i)}
   else if(/[0-9]/.test(ch)){kind='number';i++;while(i<sql.length&&/[0-9]/.test(sql[i]))i++;value=sql.slice(start,i)}
   else i++;
   out.push({kind,value,start,end:i,closed});
  }return out;
 }
 function suggest(sql,pos,schema,manual=false){
  if(typeof sql!=='string'||sql.length>250000)return {items:[],start:pos,end:pos};
  const all=tokens(sql);const at=all.find(t=>t.start<pos&&(pos<t.end||pos===t.end&&(!t.closed||t.kind==='comment'&&t.value.startsWith('--'))));
  if(at&&(at.kind==='string'||at.kind==='comment'||at.kind==='id'))return {items:[],start:pos,end:pos};
  const word=all.find(t=>t.kind==='word'&&t.start<=pos&&pos<=t.end);
  const start=word?word.start:pos,end=word?word.end:pos,prefix=lower(sql.slice(start,pos));
  const lastSemi=all.filter(t=>t.kind==='punct'&&t.value===';'&&t.end<=start).at(-1)?.end||0;
  const nextSemi=all.find(t=>t.kind==='punct'&&t.value===';'&&t.start>=pos)?.start??sql.length;
  const current=all.filter(t=>t.start>=lastSemi&&t.end<=nextSemi&&t.kind!=='comment');
  const before=current.filter(t=>t.end<=start),prev=before.at(-1),prev2=before.at(-2);
  const qualified=prev?.kind==='punct'&&prev.value==='.'&&ident(prev2);
  if(!manual&&!prefix&&!qualified)return {items:[],start,end};
  const tables=(Array.isArray(schema)?schema:[]).filter(o=>o&&typeof o.name==='string');
  const byName=new Map(tables.map(o=>[lower(o.name),o]));
  // Simple FROM/JOIN/UPDATE/INTO relations and aliases; nested statements are best-effort.
  const refs=new Map();const add=(o,alias)=>{if(o)refs.set(lower(alias||o.name),{o,alias:alias||o.name})};
  let depth=0,fromDepth=-1;
  for(let i=0;i<current.length;i++){
   const t=current[i],v=lower(t.value);
   if(t.kind==='punct'&&t.value==='('){depth++;continue}
   if(t.kind==='punct'&&t.value===')'){depth--;if(depth<fromDepth)fromDepth=-1;continue}
   if(t.kind==='word'&&['where','group','having','order','limit','union','returning','set','values'].includes(v))fromDepth=-1;
   if(t.kind==='word'&&v==='from')fromDepth=depth;
   if(!(t.kind==='word'&&['from','join','update','into'].includes(v)||t.kind==='punct'&&t.value===','&&fromDepth===depth))continue;
   let j=i+1;if(!ident(current[j]))continue;
   let name=current[j++].value;
   if(current[j]?.value==='.'&&ident(current[j+1])){name=current[j+1].value;j+=2}
   const o=byName.get(lower(name));if(!o)continue;
   let alias;if(current[j]?.kind==='word'&&lower(current[j].value)==='as'){if(ident(current[j+1]))alias=current[j+1].value}
   else if(ident(current[j])&&(current[j].kind==='id'||!reserved.has(lower(current[j].value))))alias=current[j].value;
   add(o,alias);
  }
  const candidates=[],seen=new Set();
  function push(label,kind,detail,insert=label,rank=0){
   if(!lower(label).startsWith(prefix))return;const k=kind+'|'+lower(insert);if(seen.has(k))return;seen.add(k);candidates.push({label,kind,detail,insert,rank});
  }
  function cols(o,alias,rank,qualify=false){for(const c of o.columns||[]){if(!c||typeof c.name!=='string')continue;push(c.name,'Column',alias+(c.type?' · '+c.type:''),qualify?quote(alias)+'.'+quote(c.name):quote(c.name),rank)}}
  let contextDepth=0,relationDepth=-1;
  for(const t of before){
   if(t.kind==='punct'&&t.value==='(')contextDepth++;
   else if(t.kind==='punct'&&t.value===')'){contextDepth--;if(contextDepth<relationDepth)relationDepth=-1}
   else if(t.kind==='word'){const v=lower(t.value);if(v==='from')relationDepth=contextDepth;else if(['select','where','group','having','order','limit','union','on','set','values','returning'].includes(v)&&contextDepth===relationDepth)relationDepth=-1}
  }
  const tableContext=prev?.kind==='word'&&['from','join','update','into','table','view','references'].includes(lower(prev.value))||prev?.value===','&&relationDepth===contextDepth;
  if(qualified){const ref=refs.get(lower(prev2.value)),o=ref?.o||byName.get(lower(prev2.value));if(o)cols(o,ref?.alias||o.name,0)}
  else if(tableContext){for(const o of tables)push(o.name,o.type==='view'?'View':'Table','Database object',quote(o.name),0)}
  else {
   const rs=[...refs.values()],counts=new Map();
   for(const {o} of rs)for(const c of o.columns||[])counts.set(lower(c.name),(counts.get(lower(c.name))||0)+1);
   if(rs.length)for(const {o,alias} of rs)for(const c of o.columns||[])push(c.name,'Column',alias+(c.type?' · '+c.type:''),(counts.get(lower(c.name))>1?quote(alias)+'.':'')+quote(c.name),0);
   else for(const o of tables)cols(o,o.name,2);
   for(const o of tables)push(o.name,o.type==='view'?'View':'Table','Database object',quote(o.name),2);
   for(const {alias} of rs)push(alias,'Alias','Query table',quote(alias),1);
   for(const k of keywords)push(k,'Keyword','SQL',k,rs.length?2:0);
   for(const f of functions)push(f,'Function','SQLite',f,1);
  }
  candidates.sort((a,b)=>a.rank-b.rank||a.label.localeCompare(b.label,'en')||a.detail.localeCompare(b.detail,'en'));
  return {start,end,items:candidates.slice(0,10)};
 }
 root.sqlCompletion={tokens,suggest,quote};
 if(typeof document==='undefined')return;
 const q=document.getElementById('query'),gutter=document.getElementById('editorGutter'),lines=document.getElementById('editorLines'),popup=document.getElementById('editorSuggestions'),status=document.getElementById('editorPosition'),hint=document.getElementById('editorHint'),trigger=document.getElementById('editorComplete');
 if(!q||!popup)return;
 let schema=[],list=[],index=0,range=null,composing=false,suppressed=false;
 const sync=()=>{const before=q.value.slice(0,q.selectionStart),row=before.split('\n').length,col=q.selectionStart-before.lastIndexOf('\n'),count=q.value.split('\n').length;status.textContent='Ln '+row+', Col '+col+' · '+count+' line'+(count===1?'':'s');if(lines.childElementCount!==count){const f=document.createDocumentFragment();for(let n=1;n<=count;n++){const x=document.createElement('div');x.textContent=n;f.append(x)}lines.replaceChildren(f)}for(const x of lines.querySelectorAll('.current'))x.classList.remove('current');lines.children[row-1]?.classList.add('current');gutter.scrollTop=q.scrollTop};
 function hide(){popup.hidden=true;popup.replaceChildren();hint.textContent="Ctrl + Space for suggestions";list=[];range=null;q.setAttribute('aria-expanded','false');q.removeAttribute('aria-activedescendant')}
 function select(i){index=(i+list.length)%list.length;[...popup.children].forEach((x,n)=>x.setAttribute('aria-selected',String(n===index)));q.setAttribute('aria-activedescendant','sql-option-'+index);popup.children[index]?.scrollIntoView({block:'nearest',inline:'nearest'})}
 function accept(i){if(!range||!list[i])return;const item=list[i];q.setRangeText(item.insert,range.start,range.end,'end');hide();suppressed=true;q.focus();q.dispatchEvent(new Event('input',{bubbles:true}));suppressed=false;sync()}
 function show(manual=false){sync();if(composing||suppressed||q.selectionStart!==q.selectionEnd){hide();return}const r=suggest(q.value,q.selectionStart,schema,manual);if(!r.items.length){hide();if(manual)hint.textContent='No matching suggestions at this position.';return}
  list=r.items;range=r;popup.replaceChildren();list.forEach((item,i)=>{const opt=document.createElement('div');opt.id='sql-option-'+i;opt.setAttribute('role','option');opt.className='editor-option';const name=document.createElement('strong');name.textContent=item.label;const meta=document.createElement('span');meta.textContent=item.kind+' · '+item.detail;opt.append(name,meta);opt.addEventListener('mousedown',e=>e.preventDefault());opt.addEventListener('click',()=>accept(i));popup.append(opt)});popup.hidden=false;q.setAttribute('aria-expanded','true');hint.textContent='↑ ↓ select · Enter / Tab insert · Esc close';select(0)
 }
 q.addEventListener('input',()=>show());q.addEventListener('scroll',sync);q.addEventListener('click',()=>{hide();sync()});q.addEventListener('select',sync);q.addEventListener('keyup',sync);q.addEventListener('compositionstart',()=>{composing=true;hide()});q.addEventListener('compositionend',()=>{composing=false;show()});
 q.addEventListener('keydown',e=>{if(e.isComposing||composing)return;if((e.ctrlKey||e.metaKey)&&e.code==='Space'){e.preventDefault();e.stopImmediatePropagation();show(true);return}
  if((e.ctrlKey||e.metaKey)&&e.key==='Enter'){hide();return}
  if(!popup.hidden){if(['ArrowDown','ArrowUp','Enter','Tab','Escape'].includes(e.key)&&!e.shiftKey){e.preventDefault();e.stopImmediatePropagation();if(e.key==='Escape')hide();else if(e.key==='ArrowDown')select(index+1);else if(e.key==='ArrowUp')select(index-1);else accept(index);return}if(['ArrowLeft','ArrowRight','Home','End','PageUp','PageDown'].includes(e.key))hide()}
 },true);
 document.addEventListener('pointerdown',e=>{if(e.target!==q&&!popup.contains(e.target)&&!trigger.contains(e.target))hide()});
 q.addEventListener('blur',()=>setTimeout(()=>{if(document.activeElement!==q&&!popup.matches(':hover'))hide()},220));
 trigger.addEventListener('click',()=>{q.focus();show(true)});
 root.sqlEditor={setSchema(objects){schema=Array.isArray(objects)?objects:[];hide()},sync(){hide();sync()},hide};
 sync();
})(typeof window==='undefined'?globalThis:window);
