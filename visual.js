/* Logical SELECT visualization: actual SQLite previews, not optimizer execution order. */
'use strict';
(function(root){
 function plan(sql,objects){
  if(typeof sql!=='string'||sql.length>25000)throw Error('Choose one SELECT query (maximum 25,000 characters).');
  const ts=root.sqlCompletion.tokens(sql),low=t=>String(t?.value||'').toLowerCase(),word=(t,v)=>t?.kind==='word'&&low(t)===v;
  const fail=()=>{throw Error('Choose a SELECT with regular tables, one explicit JOIN, or a simple nested SELECT. CTEs, compound queries, derived tables and more complex forms are not supported.')};
  if(!word(ts[0],'select')||ts.some(t=>t.kind==='comment'||!t.closed))fail();
  if(ts.at(-1)?.value===';'&&ts.at(-1).kind==='punct')ts.pop();
  if(!ts.length||ts.some(t=>t.kind==='punct'&&t.value===';'))fail();
  const end=ts.at(-1).end,query=sql.slice(ts[0].start,end),marks=[],nested=[],stack=[];let depth=0;
  for(let i=1;i<ts.length;i++){
   const t=ts[i],v=low(t);
   if(t.kind==='punct'&&v==='('){stack.push(i);depth++;continue}
   if(t.kind==='punct'&&v===')'){const k=stack.pop();depth--;if(depth<0)fail();if(word(ts[k+1],'select'))nested.push({start:ts[k+1].start,end:t.start,depth});continue}
   if(t.kind!=='word')continue;
   if(['union','intersect','except','over','window','returning','with'].includes(v)||v==='select'&&depth===0)fail();
   if(['random','randomblob','changes','total_changes','last_insert_rowid','current_date','current_time','current_timestamp','date','time','datetime','julianday','unixepoch','strftime'].includes(v))throw Error('Time-dependent or changing expressions are not supported by the visualizer.');
   if(depth!==0)continue;
   if(['from','where','having','limit','offset'].includes(v))marks.push({name:v,start:t.start,body:t.end,index:i});
   if(['group','order'].includes(v)&&word(ts[i+1],'by')){marks.push({name:v+' by',start:t.start,body:ts[i+1].end,index:i});i++}
  }
  if(depth!==0||!marks.length||marks[0].name!=='from')fail();
  const order=['from','where','group by','having','order by','limit','offset'];
  if(marks.some((m,i)=>i&&order.indexOf(m.name)<=order.indexOf(marks[i-1].name)))fail();
  const parts={};for(let i=0;i<marks.length;i++){const m=marks[i];parts[m.name]=sql.slice(m.body,marks[i+1]?.start??end).trim();if(!parts[m.name])fail()}
  if(parts.offset&&!parts.limit)fail();
  const fromMark=marks[0],fromEnd=marks[1]?.start??end,ft=ts.filter(t=>t.start>=fromMark.body&&t.end<=fromEnd);
  const ident=t=>t&&['word','id'].includes(t.kind),quote=n=>'"'+n.replaceAll('"','""')+'"';
  function relation(tokens){
   if(!ident(tokens[0])||!(tokens.length===1||tokens.length===2&&ident(tokens[1])||tokens.length===3&&word(tokens[1],'as')&&ident(tokens[2])))fail();
   const object=objects.find(o=>o.type==='table'&&o.name.toLowerCase()===low(tokens[0]));
   if(!object||/^CREATE\s+VIRTUAL\s+TABLE/i.test(object.sql||''))throw Error('Choose regular tables in your current workspace.');
   return {object,alias:tokens.length>1?tokens.at(-1).value:object.name,raw:sql.slice(tokens[0].start,tokens.at(-1).end)};
  }
  let joinAt=-1,d=0;
  for(let i=0;i<ft.length;i++){const t=ft[i];if(t.kind==='punct'&&t.value==='(')d++;else if(t.kind==='punct'&&t.value===')')d--;else if(!d&&word(t,'join')){if(joinAt>=0)fail();joinAt=i}}
  let left,right,joinKind,condition,joinStart,joinSQL;
  if(joinAt<0)left=relation(ft);
  else{
   joinStart=joinAt;
   while(joinStart>0&&ft[joinStart-1].kind==='word'&&['inner','left','right','full','outer','cross','natural'].includes(low(ft[joinStart-1])))joinStart--;
   joinKind=ft.slice(joinStart,joinAt).map(t=>low(t)).join(' ')||'inner';
   if(!['inner','left','left outer','right','right outer','full','full outer','cross','natural','natural inner','natural left','natural left outer','natural right','natural right outer','natural full','natural full outer'].includes(joinKind))fail();
   left=relation(ft.slice(0,joinStart));
   let boundary=ft.findIndex((t,i)=>i>joinAt&&(word(t,'on')||word(t,'using')));
   if(boundary<0)boundary=ft.length;
   right=relation(ft.slice(joinAt+1,boundary));
   if(low({value:left.alias})===low({value:right.alias}))throw Error('Give the two sources different aliases, including for SELF JOIN.');
   condition=boundary<ft.length?sql.slice(ft[boundary].start,ft.at(-1).end):'';
   if(!condition&&!joinKind.includes('natural')&&joinKind!=='cross')throw Error('Specify an ON or USING condition for the JOIN.');
   joinSQL=parts.from;
  }
  const object=left.object;
  let projection=sql.slice(ts[0].end,fromMark.start).trim(),distinct=word(ts[1],'distinct');
  if(distinct)projection=sql.slice(ts[1].end,fromMark.start).trim();
  if(!projection)fail();
  const source=' FROM '+parts.from,where=parts.where?' WHERE '+parts.where:'',group=parts['group by']?' GROUP BY '+parts['group by']:'',having=parts.having?' HAVING '+parts.having:'',sort=parts['order by']?' ORDER BY '+parts['order by']:'';
  const aggregate=ts.some((t,i)=>{
   if(nested.some(n=>t.start>=n.start&&t.end<=n.end))return false;
   if(t.kind!=='word'||ts[i+1]?.kind!=='punct'||ts[i+1].value!=='(')return false;
   const n=low(t);
   if(['count','sum','avg','total','group_concat','string_agg'].includes(n))return true;
   if(!['min','max'].includes(n))return false;
   // SQLite MIN/MAX with multiple arguments are scalar functions.
   let d=0;for(let j=i+1;j<ts.length;j++){const v=ts[j];if(v.kind!=='punct')continue;if(v.value==='(')d++;else if(v.value===')'){d--;if(d===0)return true}else if(v.value===','&&d===1)return false}
   return false;
  });
  let groupCount='__group_rows';while(query.toLowerCase().includes(groupCount.toLowerCase())||[left.object,right?.object].filter(Boolean).some(o=>o.columns?.some(c=>c.name.toLowerCase()===groupCount.toLowerCase())))groupCount+='_';
  const countExpr=', COUNT(*) AS "'+groupCount+'"';
  const stages=[],add=(name,description,sql)=>stages.push({name,description,sql});
  if(right){
   add('LEFT SOURCE','Read the left source: '+left.object.name+' as '+left.alias+'.','SELECT * FROM '+left.raw);
   add('RIGHT SOURCE','Read the right source: '+right.object.name+' as '+right.alias+'.','SELECT * FROM '+right.raw);
   const title=(left.object.name===right.object.name?'SELF / ':'')+joinKind.toUpperCase()+' JOIN';
   const explanation=joinKind.includes('full')?'Keep matching pairs and unmatched rows from both sides, filling missing columns with NULL.':joinKind.includes('left')?'Keep matching pairs and every left row, filling missing right columns with NULL.':joinKind.includes('right')?'Keep matching pairs and every right row, filling missing left columns with NULL.':joinKind==='cross'?'Form the Cartesian product (subject to any explicit join condition).':'Keep pairs satisfying the join condition; unmatched rows are omitted.';
   // Mark presence independently of nullable data values. Rewriting only ordinary ON joins
   // avoids changing USING/NATURAL column coalescing or exposing extra columns in final results.
   if(!joinKind.includes('natural')&&(!condition||/^ON\b/i.test(condition))&&!/\b(?:rowid|_rowid_|oid)\b/i.test(condition)){
    let marker='__visual_present';while(query.toLowerCase().includes(marker)||[left.object,right.object].some(o=>o.columns?.some(c=>c.name.toLowerCase()===marker)))marker+='_';
    const wrap=r=>'(SELECT *, 1 AS '+quote(marker)+' FROM '+quote(r.object.name)+') AS '+quote(r.alias);
    const fields=r=>(r.object.columns||[]).map(c=>quote(r.alias)+'.'+quote(c.name)+' AS '+quote(r.alias+'.'+c.name));
    const l=quote(left.alias)+'.'+quote(marker),r=quote(right.alias)+'.'+quote(marker);
    const status="CASE WHEN "+l+" IS NULL THEN 'RIGHT ONLY' WHEN "+r+" IS NULL THEN 'LEFT ONLY' ELSE 'MATCHED' END AS "+quote('__visual_match');
    add(title,explanation+' Each row is labeled by actual source presence, not by whether a data column happens to contain NULL.','SELECT '+[status,...fields(left),...fields(right)].join(', ')+' FROM '+wrap(left)+' '+joinKind.toUpperCase()+' JOIN '+wrap(right)+(condition?' '+condition:''));
   }else add(title,explanation+' USING / NATURAL or rowid joins show SQLite’s combined output without synthetic match labels.','SELECT *'+source);
   stages.at(-1).join={left:left.alias,right:right.alias,kind:joinKind,condition:condition||'(implicit)'};
  }else add('FROM','Read rows from the source table. The preview is not a guaranteed physical scan order.','SELECT *'+source);
  // A nested SELECT may depend on outer aliases. Attempt standalone preview on the same snapshot;
  // if it cannot run independently, show a truthful explanation instead of invented rows.
  const independent=nested.sort((a,b)=>b.depth-a.depth||a.start-b.start);
  if(independent.length>2)throw Error('Visualize up to two nested SELECT expressions at a time.');
  for(const sub of independent){add('SUBQUERY','Preview the inner SELECT independently if possible. A correlated subquery depends on the outer row; a standalone preview may be unavailable. This does not imply the optimizer executes it only once.',sql.slice(sub.start,sub.end));stages.at(-1).subquery=true;}

  if(where)add('WHERE','Keep only rows satisfying the condition. NULL/unknown conditions do not pass.','SELECT *'+source+where);
  const grouped=Boolean(group||aggregate);
  if(grouped){
   add('GROUP BY','Preview the groups and their projected values, with an extra count of contributing rows. Without GROUP BY an aggregate query has one implicit group.','SELECT '+projection+countExpr+source+where+group);
   if(having)add('HAVING','Keep groups that satisfy the group condition. The extra count is for teaching only.','SELECT '+projection+countExpr+source+where+group+having);
  }else if(having)fail();
  const selected='SELECT '+projection+source+where+group+having;
  add('SELECT','Return the selected columns or expressions. For grouped queries, return one result row per surviving group.',selected);
  const unique='SELECT '+(distinct?'DISTINCT ':'')+projection+source+where+group+having;
  if(distinct)add('DISTINCT','Remove duplicate result rows.',unique);
  if(sort)add('ORDER BY','Sort the result by the requested expressions. Equal sort keys can appear in any order.',unique+sort);
  if(parts.limit)add('LIMIT / OFFSET','Skip or keep the requested number of rows. Without ORDER BY, the chosen rows are not guaranteed.',query);
  add('RESULT','Execute the exact original SELECT on the same read-only snapshot. This is the final query output, not a physical execution plan.',query);
  if(stages.length>14)throw Error('Too many visualization stages. Simplify the query.');
  return stages;
 }
 root.sqlVisualPlan=plan;
 if(typeof document==='undefined')return;
 const $=id=>document.getElementById(id),panel=$('visualPanel');if(!panel)return;
 let stages=[],current=0;
 function clear(){panel.hidden=true;stages=[];current=0;$('visualError').textContent=''}
 function draw(){
  const item=stages[current],nav=$('visualSteps');nav.replaceChildren();
  stages.forEach((s,i)=>{const b=button((i+1)+'. '+s.name,()=>{current=i;draw()});b.className='visual-step'+(i===current?' current':'');b.setAttribute('aria-pressed',String(i===current));nav.append(b)});
  $('visualTitle').textContent=item.name;$('visualDescription').textContent=item.description;$('visualSQL').textContent=item.sql;
  $('visualPosition').textContent='Step '+(current+1)+' of '+stages.length;
  $('visualPrevious').disabled=current===0;$('visualNext').disabled=current===stages.length-1;
  const result=item.result;$('visualRows').replaceChildren();$('visualJoinDiagram').replaceChildren();$('visualJoinDiagram').hidden=!item.join;
  if(item.join){const j=item.join;const diagram=$('visualJoinDiagram');const l=el('div',j.left,'join-source'),r=el('div',j.right,'join-source'),mid=el('div',j.kind.toUpperCase()+' JOIN','join-middle');diagram.append(l,mid,r,el('p',j.condition,'join-condition'));}
  if(result.error){$('visualRows').append(el('p',(item.subquery?'Standalone subquery preview unavailable. It may require an outer row. ':'Preview unavailable: ')+result.error,'muted'));$('visualCount').textContent='';return}
  const grid=table(result.columns,result.rows);if(item.join&&result.columns[0]==='__visual_match'){for(const tr of grid.querySelectorAll('tbody tr')){const cell=tr.firstElementChild;cell.classList.add('join-match',cell.textContent==='MATCHED'?'matched':cell.textContent==='LEFT ONLY'?'left-only':'right-only')}}$('visualRows').append(grid);$('visualCount').textContent=result.rows.length+' row(s) shown'+(result.truncated?' · preview limited to 50 rows':'')+' · values may be shortened';
 }
 $('visualize').onclick=()=>action(async()=>{
  clear();panel.hidden=false;$('visualBody').hidden=true;
  try{
   const q=$('query'),sql=q.selectionStart!==q.selectionEnd?q.value.slice(q.selectionStart,q.selectionEnd):q.value;
   const p=plan(sql,state?.objects||[]);$('visualError').textContent='Preparing read-only previews…';
   const r=await api('visualize',{queries:p.map(x=>x.sql)});
   if(!Array.isArray(r.results)||r.results.length!==p.length)throw Error('Unexpected preview response.');
   if(r.results.at(-1).error)throw Error('Original SQL: '+r.results.at(-1).error);
   stages=p.map((s,i)=>({...s,result:r.results[i]}));current=0;$('visualError').textContent='';$('visualBody').hidden=false;draw();
  }catch(e){$('visualError').textContent=e.message}
  panel.scrollIntoView({block:'nearest'});
 });
 $('visualPrevious').onclick=()=>{if(current>0){current--;draw()}};
 $('visualNext').onclick=()=>{if(current<stages.length-1){current++;draw()}};
 $('visualClose').onclick=clear;
 root.sqlVisual={clear};
})(typeof window==='undefined'?globalThis:window);
