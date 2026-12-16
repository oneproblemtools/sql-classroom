/* Offline SQL tutor. Advice is heuristic, never executed automatically. */
'use strict';
(function(root){
 const low=s=>String(s).toLowerCase();
 const lex=s=>root.sqlCompletion?.tokens(s)||[];
 const word=(t,v)=>t?.kind==='word'&&low(t.value)===v;
 function distance(a,b){a=low(a);b=low(b);if(a.length>80||b.length>80)return 100;const d=Array.from({length:a.length+1},(_,i)=>[i]);for(let j=0;j<=b.length;j++)d[0][j]=j;for(let i=1;i<=a.length;i++)for(let j=1;j<=b.length;j++){d[i][j]=Math.min(d[i-1][j]+1,d[i][j-1]+1,d[i-1][j-1]+Number(a[i-1]!==b[j-1]));if(i>1&&j>1&&a[i-1]===b[j-2]&&a[i-2]===b[j-1])d[i][j]=Math.min(d[i][j],d[i-2][j-2]+1)}return d[a.length][b.length]}
 function closest(name,names){const unique=[...new Map(names.filter(n=>typeof n==='string').map(n=>[low(n),n])).values()];return unique.map(n=>({name:n,d:distance(name,n)})).filter(x=>x.d<=Math.min(3,Math.max(1,Math.floor(name.length/3)))).sort((a,b)=>a.d-b.d||a.name.localeCompare(b.name)).slice(0,4)}
 const quote=n=>root.sqlCompletion?.quote(n)||'"'+n.replaceAll('"','""')+'"';
 function analyze(message,sql='',objects=[]){
  const m=String(message),q=String(sql),l=low(m),ts=lex(q).filter(t=>t.kind!=='comment'),schema=(objects||[]).map(o=>typeof o==='string'?{name:o,columns:[]}:o).filter(o=>o&&typeof o.name==='string');
  const make=(title,explanation,tip,extra={})=>({title,explanation,tip,...extra});
  function corrected(name,replacement,filter=()=>true){const hits=ts.filter((t,i)=>['word','id'].includes(t.kind)&&low(t.value)===low(name)&&filter(t,i));if(hits.length!==1)return undefined;const t=hits[0];return q.slice(0,t.start)+replacement+q.slice(t.end)}
  function relation(i){return ['from','join','into','update','table'].some(v=>word(ts[i-1],v))}
  const first=ts[0]?.kind==='word'?low(ts[0].value):'';
  if(/no such table:/.test(l)){
   const name=m.match(/no such table:\s*([^\r\n]+)/i)?.[1].trim()||'',bare=name.replace(/^main\./i,''),c=closest(bare,schema.map(o=>o.name)),unique=c.length&&(!c[1]||c[0].d<c[1].d);
   return make('Table not found','SQLite cannot find the named table in this workspace. It may be misspelled, deleted, or in another database.','Check Tables & Views. Use Restore sample tables if an original sample table is missing.',{candidates:c.map(x=>x.name),correction:unique?corrected(bare,quote(c[0].name),(_,i)=>relation(i)||ts[i-1]?.value==='.'&&word(ts[i-2],'main')&&relation(i-2)):undefined});
  }
  if(/ambiguous column/.test(l)){
   const name=m.match(/ambiguous column name:\s*([^\r\n]+)/i)?.[1].trim()||'';
   return make('Ambiguous column','More than one source table contains this column, so SQLite cannot decide which one to read.','Use the appropriate table name or alias, for example e.DEPTNO or d.DEPTNO.',{candidates:schema.filter(o=>o.columns?.some(c=>low(c.name)===low(name))).map(o=>o.name+'.'+name).slice(0,6)});
  }
  if(/no such column|has no column named/.test(l)){
   const name=(m.match(/(?:no such column:|has no column named)\s*([^\r\n]+)/i)?.[1]||'').trim(),parts=name.split('.'),bare=parts.at(-1);
   // Only suggest columns from recognized source relations; never guess a text literal.
   const refs=new Map();
   for(let i=0;i<ts.length;i++){if(!relation(i)||!['word','id'].includes(ts[i].kind))continue;const o=schema.find(o=>low(o.name)===low(ts[i].value));if(!o)continue;let a=ts[i+1];if(word(a,'as'))a=ts[i+2];const alias=a&&['word','id'].includes(a.kind)&&!['where','join','inner','left','right','full','cross','natural','on','group','order','having','limit','set','values','returning'].includes(low(a.value))?a.value:o.name;refs.set(low(o.name),o);refs.set(low(alias),o)}
   const sources=parts.length===2?[refs.get(low(parts[0]))].filter(Boolean):[...new Set(refs.values())];
   const c=closest(bare,sources.flatMap(o=>(o.columns||[]).map(c=>c.name)));
   const unique=c.length&&(!c[1]||c[0].d<c[1].d)&&sources.filter(o=>o.columns?.some(x=>low(x.name)===low(c[0].name))).length===1;
   const fix=unique?corrected(bare,quote(c[0].name),(t,i)=>parts.length===2?ts[i-1]?.value==='.'&&low(ts[i-2]?.value)===low(parts[0]):!relation(i)&&ts[i-1]?.value!=='.'&&ts[i+1]?.value!=='.'):undefined;
   return make('Column not found','SQLite cannot find this column in the query sources. It might also be an unquoted text value.','Check the table columns and aliases. Text values use single quotes, for example City = \'Lahore\'.',{candidates:c.map(x=>x.name),correction:fix});
  }
  const rules=[
   [/foreign key constraint/,'Foreign key constraint','A parent record is missing, or another row still refers to the record you tried to change.','Inspect the foreign keys. Add the parent before the child, and review dependent rows before deleting.'],
   [/unique constraint|primary key constraint/,'Duplicate key','The value conflicts with a PRIMARY KEY or UNIQUE rule.','Check existing IDs or unique values before inserting.'],
   [/not null constraint/,'Required value missing','A NOT NULL column received NULL or no default value.','Supply a valid non-NULL value for the required column.'],
   [/check constraint/,'CHECK rule failed','A value does not satisfy a table constraint.','Inspect the table schema to see the actual CHECK rule.'],
   [/misuse of aggregate|misuse of window/,'Aggregate or window function in the wrong place','Aggregate functions summarize rows; window functions operate over a set of rows.','Use HAVING for grouped conditions; use a subquery or CTE to filter window results.'],
   [/already exists/,'Object already exists','A database object with that name already exists.','Inspect the existing object or choose another name. IF NOT EXISTS does not update its structure.'],
   [/transaction|savepoint/,'Transaction state','The requested transaction operation does not match the current transaction state.','Review BEGIN, COMMIT, ROLLBACK and SAVEPOINT. Do not commit changes you have not reviewed.'],
   [/not authorized|authorization denied|readonly|read-only/,'Restricted operation','This SQL operation is not allowed in the current learning mode or local engine.','Guided exercises normally accept read-only queries. Use the appropriate practice mode; some operations remain unsupported.'],
   [/one statement at a time|multiple statements/,'Multiple statements','The exercise expects one SQL statement.','Submit a single query for answer checking.'],
   [/interrupted|time limit|timeout/,'Query time limit','The query took too long for the local learning engine.','Review join conditions, recursive CTE termination and filtering.'],
   [/no such function/,'Function unavailable','SQLite does not recognize this function in the current engine.','Check its spelling and the SQLite dialect reference.'],
   [/wrong number of arguments/,'Function arguments','The number of function arguments is not valid.','Check the function signature and comma placement.'],
   [/datatype mismatch|cannot store/,'Data type mismatch','The supplied value is incompatible with the column or expression.','Inspect the declared data type and use an appropriate value.'],
   [/values for|columns but|values were supplied/,'Column/value count mismatch','The number of inserted values does not match the expected columns.','Specify the target columns and supply one value for each.']
  ];
  for(const [re,t,e,tip] of rules)if(re.test(l))return make(t,e,tip);
  if(/syntax error|incomplete input|unrecognized token/.test(l)){
   if(['grant','revoke','truncate','use','describe','show'].includes(first))return make('SQL dialect difference','This command is not supported in this form by SQLite.','Use the appropriate SQLite equivalent or the dialect lesson. Do not run destructive alternatives without reviewing them.');
   const near=m.match(/near\s+["']([^"']+)["']\s*:/i)?.[1];
   const typos={selec:'SELECT',selct:'SELECT',slect:'SELECT',selcet:'SELECT',selectt:'SELECT',form:'FROM',fro:'FROM',wher:'WHERE',wehre:'WHERE',grop:'GROUP',oder:'ORDER',insrt:'INSERT',updat:'UPDATE',delet:'DELETE',creat:'CREATE'};
   const bad=near&&typos[low(near)]?near:typos[first]?ts[0].value:null;
   if(bad){const fix=corrected(bad,typos[low(bad)]);return make('Possible keyword typo','The SQL keyword may be misspelled.','Review the suggested correction before running it.',{candidates:[typos[low(bad)]],correction:fix})}
   if(word(ts[0],'select')&&word(ts[1],'from'))return make('Missing SELECT expression','SELECT needs a column, expression or * before FROM.','Choose the columns you want to see.',{correction:q.slice(0,ts[1].start)+'* '+q.slice(ts[1].start)});
   if(/incomplete input/.test(l))return make('Incomplete SQL','SQLite reached the end before the statement was complete.','Check closing parentheses, quotes, CASE ... END and unfinished clauses.');
   return make('SQL syntax error','SQLite could not parse the statement. The reported token may be after the real mistake.','Check commas, quotes, parentheses and clause order: SELECT, FROM, WHERE, GROUP BY, HAVING, ORDER BY.');
  }
  return make('Review SQLite message','The local tutor does not recognize this error with confidence.','Read the original SQLite message and inspect the related table or lesson.');
 }
 function warnings(sql,objects=[]){
  const ts=lex(String(sql)).filter(t=>t.kind!=='comment'),out=[];let depth=0,statement=[];
  const each=()=>{if(!statement.length)return;const top=statement.filter(x=>x.depth===0).map(x=>x.t);const kind=low(top[0]?.value||'');
   if((kind==='update'||kind==='delete')&&!top.some(t=>word(t,'where')))out.push('This UPDATE or DELETE has no top-level WHERE clause. It may affect every row.');
   let clause='',lastDepth=0;
   const clauses=new Map();
   for(let i=0;i<statement.length;i++){const item=statement[i],b=item.t,d=item.depth,a=statement[i-1]?.t;
    if(d<lastDepth)for(const k of clauses.keys())if(k>d)clauses.delete(k);
    if(b.kind==='word'&&['select','where','on','having','set','values','from','order','group','returning','limit','when','then','else','end'].includes(low(b.value)))clauses.set(d,low(b.value));
    clause=clauses.get(d)||[...clauses.entries()].filter(([k])=>k<d).sort((a,b)=>b[0]-a[0])[0]?.[1]||'';
    if(['where','on','having','when'].includes(clause)&&word(b,'null')&&a?.kind==='punct'&&['=','!','<','>'].includes(a.value)){out.push('Comparisons with NULL do not return true. For a missing value, use IS NULL or IS NOT NULL.');break}lastDepth=d;
   }
   if(word(top[0],'select')&&top.length>=4&&top[1]?.kind==='word'&&top[2]?.kind==='word'&&word(top[3],'from')){const o=objects.find(o=>low(o.name)===low(top[4]?.value));if(o?.columns?.some(c=>low(c.name)===low(top[1].value))&&o.columns.some(c=>low(c.name)===low(top[2].value)))out.push('Possible missing comma: the second name is treated as an alias. If you want two columns, separate them with a comma.')}
   statement=[];
  };
  for(const t of ts){if(t.kind==='punct'&&t.value===')')depth=Math.max(0,depth-1);if(t.kind==='punct'&&t.value===';'&&depth===0){each();continue}statement.push({t,depth});if(t.kind==='punct'&&t.value==='(')depth++}each();return [...new Set(out)];
 }
 root.sqlFeedback={analyze,explain(m,q,o){const a=analyze(m,q,o);return a.explanation+' '+a.tip+(a.candidates?.length?' Possible names: '+a.candidates.join(', ')+'.':'')},warnings,warning(q,o){return warnings(q,o).join('\n')}};
 if(typeof document==='undefined')return;
 const panel=document.getElementById('sqlTutor');if(!panel)return;
 const $=id=>document.getElementById(id);let correction='';
 function clear(){root.SQLClassroomAssistant?.clearTutor();panel.hidden=true;correction='';$('tutorCorrection').hidden=true;$('tutorCandidates').textContent='';$('tutorStatus').textContent=''}
 function render(error,sql,objects){clear();const list=warnings(sql,objects);if(!error&&!list.length)return;
  const a=error?analyze(error.message,error.sql||sql,objects):makeWarning(list);
  $('tutorTitle').textContent=a.title;$('tutorExplanation').textContent=a.explanation;$('tutorTip').textContent=a.tip;$('tutorCandidates').textContent=a.candidates?.length?'Possible names: '+a.candidates.join(', '):'';
  if(a.correction&&a.correction.length<=250000&&a.correction!==(error?.sql||sql)){correction=a.correction;$('tutorPreview').textContent=correction;$('tutorCorrection').hidden=false}
  panel.hidden=false;
 }
 function makeWarning(list){return {title:'Review your SQL',explanation:list.join('\n'),tip:'These are learning hints, not necessarily errors. Your original query and results remain unchanged.'}}
 $('tutorDismiss').onclick=clear;
 $('tutorOpen').onclick=()=>{if(correction){const ok=root.sqlWorkspace?.openTutorQuery(correction);$('tutorStatus').textContent=ok?'Opened a separate query tab. Review it before running.':'No tab available. Copy the suggestion instead.'}};
 $('tutorCopy').onclick=async()=>{if(!correction)return;try{await navigator.clipboard.writeText(correction);$('tutorStatus').textContent='Suggested SQL copied.'}catch{$('tutorStatus').textContent='Select the preview text and copy it manually.'}};
 root.sqlTutor={render,clear};
})(typeof window==='undefined'?globalThis:window);
