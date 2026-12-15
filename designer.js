/* Visual table designer. Generates SQL only; never executes it. */
'use strict';
(function(root){
 const lower=s=>String(s).toLowerCase(),types=['INTEGER','TEXT','REAL','NUMERIC','BLOB'],actions=['NO ACTION','RESTRICT','CASCADE','SET NULL','SET DEFAULT'];
 function ident(v){if(typeof v!=='string'||!v.trim()||v.length>120||/[\x00-\x1f\x7f]/.test(v))throw Error('Enter a non-empty identifier (up to 120 characters, no control characters).');return '"'+v.replaceAll('"','""')+'"'}
 function literal(kind,value){
  if(kind==='none')return null;
  if(kind==='null')return 'NULL';
  if(kind==='text'){if(typeof value!=='string'||value.length>1000||value.includes('\0'))throw Error('Text literal must be at most 1,000 characters, without NUL.');return "'"+value.replaceAll("'","''")+"'"}
  if(kind==='number'&&typeof value==='string'&&/^[+-]?(?:\d+(?:\.\d*)?|\.\d+)(?:[eE][+-]?\d+)?$/.test(value)&&Number.isFinite(Number(value))&&value.length<=100)return value;
  throw Error('Enter a valid numeric literal or choose Text / NULL.');
 }
 function targets(schema){const out=[];for(const t of schema.tables||[]){const pk=t.columns.filter(c=>c.pk);const keys=[...t.unique,...(pk.length?[pk.map(c=>c.name)]:[])];for(const k of keys){if(k.length!==1||out.some(x=>x.table===t.name&&x.column===k[0]))continue;out.push({table:t.name,column:k[0]})}}return out}
 function generate(model,schema,objects=[]){
  const mode=model.mode;if(!['create','add'].includes(mode))throw Error('Choose an operation.');
  const name=model.name,tableName=ident(name),existing=(schema.tables||[]).find(t=>lower(t.name)===lower(name));
  if(mode==='create'&&(/^sqlite_/i.test(name)||objects.some(t=>lower(t.name)===lower(name))||existing))throw Error('That table or object name is reserved or already exists.');
  if(mode==='add'&&!existing)throw Error('Select an existing regular table.');
  const cols=model.columns;if(!Array.isArray(cols)||!cols.length||cols.length>32||mode==='add'&&cols.length!==1)throw Error('Use 1–32 columns for a new table, or one column for ALTER TABLE.');
  const names=new Set((mode==='add'?existing.columns:[]).map(c=>lower(c.name))),keys=cols.filter(c=>c.pk),valid=targets(schema),lines=[],foreign=[];
  for(const c of cols){
   const col=ident(c.name),key=lower(c.name);if(names.has(key))throw Error('Duplicate column: '+c.name);names.add(key);
   if(!types.includes(c.type))throw Error('Choose a supported SQLite type.');
   if(mode==='add'&&(c.pk||c.unique))throw Error('SQLite ADD COLUMN cannot add PRIMARY KEY or UNIQUE constraints. Use CREATE TABLE or a reviewed migration.');
   if(c.auto&&!(mode==='create'&&keys.length===1&&c.pk&&c.type==='INTEGER'))throw Error('AUTOINCREMENT requires one INTEGER PRIMARY KEY.');
   const def=literal(c.defaultKind,c.defaultValue);
   if(c.required&&def==='NULL')throw Error('NOT NULL cannot use a NULL default.');
   if(mode==='add'&&c.required&&(def===null||def==='NULL'))throw Error('ADD COLUMN with NOT NULL requires a non-NULL default.');
   let line=col+' '+c.type;
   if(keys.length===1&&c.pk)line+=' PRIMARY KEY'+(c.auto?' AUTOINCREMENT':'');
   if(c.required)line+=' NOT NULL';if(c.unique)line+=' UNIQUE';if(def!==null)line+=' DEFAULT '+def;
   if(c.checkOp){if(!['>','>=','<','<=','=','<>'].includes(c.checkOp)||!['number','text'].includes(c.checkKind))throw Error('Invalid CHECK condition.');line+=' CHECK ('+col+' '+c.checkOp+' '+literal(c.checkKind,c.checkValue)+')'}
   if(c.reference){
    const ref=valid.find(t=>t.table===c.reference.table&&t.column===c.reference.column);
    if(!ref)throw Error('Choose a current single-column primary or unique key.');
    if(!actions.includes(c.onDelete)||!actions.includes(c.onUpdate))throw Error('Invalid foreign key action.');
    if(c.required&&(c.onDelete==='SET NULL'||c.onUpdate==='SET NULL'))throw Error('SET NULL conflicts with NOT NULL.');
    if(mode==='add'&&def!==null&&def!=='NULL')throw Error('Adding a REFERENCES column requires a NULL default when foreign keys are enforced.');
    const clause='REFERENCES '+ident(ref.table)+' ('+ident(ref.column)+') ON DELETE '+c.onDelete+' ON UPDATE '+c.onUpdate;
    if(mode==='add')line+=' '+clause;else foreign.push('FOREIGN KEY ('+col+') '+clause);
   }
   lines.push(line);
  }
  if(keys.length>1)lines.push('PRIMARY KEY ('+keys.map(c=>ident(c.name)).join(', ')+')');
  lines.push(...foreign);
  return mode==='add'?'ALTER TABLE '+ident(existing.name)+' ADD COLUMN '+lines[0]+';':'CREATE TABLE '+tableName+' (\n    '+lines.join(',\n    ')+'\n);';
 }
 root.sqlDesignerModel={generate,targets};
 if(typeof document==='undefined')return;
 const $=id=>document.getElementById(id),panel=$('designerPanel');if(!panel)return;
 let schema=null,objects=[],rows=[],signature='',stale=true,preview='';
 const select=(values)=>{const e=document.createElement('select');for(const v of values)e.add(new Option(Array.isArray(v)?v[1]:v,Array.isArray(v)?v[0]:v));return e};
 const input=(value='')=>{const e=document.createElement('input');e.type='text';e.value=value;e.autocomplete='off';return e};
 const check=()=>{const e=document.createElement('input');e.type='checkbox';return e};
 function label(text,control,cls=''){const l=document.createElement('label');l.className=cls;control.setAttribute("aria-label",text);l.append(document.createTextNode(text),control);return l}
 function dirty(){preview='';$('designerPreview').textContent='Generate SQL to review your design.';$('designerOpenSQL').disabled=true;$('designerCopy').disabled=true;$('designerMessage').textContent=stale?'Schema changed. Refresh table choices before generating.':''}
 function syncMode(){const add=$('designerMode').value==='add';$('designerTableNameLabel').hidden=add;$('designerExistingLabel').hidden=!add;$('designerAddColumn').disabled=add||rows.length>=32;if(add&&rows.length>1){rows.slice(1).forEach(x=>x.wrap.remove());rows=rows.slice(0,1)}for(const x of rows){x.pk.disabled=add;x.unique.disabled=add;x.auto.disabled=add;if(add){x.pk.checked=false;x.unique.checked=false;x.auto.checked=false}}dirty()}
 function row(){
  if(rows.length>=32||$('designerMode').value==='add'&&rows.length)return;
  const wrap=el('div',undefined,'designer-column'),top=el('div',undefined,'designer-row'),more=document.createElement('details');more.className='designer-more';more.append(el('summary','Defaults, CHECK and foreign key'));
  const name=input(),type=select(types),pk=check(),required=check(),unique=check(),auto=check(),remove=button('Remove',()=>{if(rows.length===1){$('designerMessage').textContent='At least one column is required.';return}rows=rows.filter(r=>r.wrap!==wrap);wrap.remove();syncMode()});remove.type='button';
  name.maxLength=120;name.placeholder='Column name';top.append(label('Name',name),label('Type',type),label('PK',pk,'designer-check'),label('NOT NULL',required,'designer-check'),label('UNIQUE',unique,'designer-check'),label('Auto ID',auto,'designer-check'),remove);
  const options=el('div',undefined,'designer-options'),defaultKind=select([['none','No default'],['null','NULL'],['number','Number'],['text','Text']]),defaultValue=input(),checkOp=select([['','No CHECK'],...['>','>=','<','<=','=','<>']]),checkKind=select(['number','text']),checkValue=input(),ref=select([['','No foreign key']]),onDelete=select(actions),onUpdate=select(actions);
  options.append(label('Default',defaultKind),label('Default value',defaultValue),label('CHECK operator',checkOp),label('CHECK value type',checkKind),label('CHECK value',checkValue),label('References key',ref),label('ON DELETE',onDelete),label('ON UPDATE',onUpdate));more.append(options);wrap.append(top,more);$('designerColumns').append(wrap);
  const x={wrap,name,type,pk,required,unique,auto,defaultKind,defaultValue,checkOp,checkKind,checkValue,ref,onDelete,onUpdate};rows.push(x);fillRef(x);
  wrap.addEventListener('input',dirty);wrap.addEventListener('change',dirty);syncMode();
 }
 function fillRef(x){const old=x.ref.value;x.ref.replaceChildren(new Option('No foreign key',''));for(const t of targets(schema||{tables:[]}))x.ref.add(new Option(t.table+' · '+t.column,JSON.stringify(t)));if(old&&![...x.ref.options].some(o=>o.value===old))x.ref.add(new Option('Previously selected key unavailable — reselect',old));x.ref.value=old}
 const sig=s=>JSON.stringify((s?.objects||[]).map(o=>[o.name,o.type,o.sql]));
 async function refreshSchema(){
  stale=true;dirty();
  try{const data=await api('erd');schema=data;objects=state?.objects||[];signature=sig(state);stale=false;
   const old=$('designerExisting').value;$('designerExisting').replaceChildren(new Option('Choose table',''),...schema.tables.map(t=>new Option(t.name,t.name)));if(schema.tables.some(t=>t.name===old))$('designerExisting').value=old;
   rows.forEach(fillRef);$('designerMessage').textContent='Schema ready. Generate SQL when your design is complete.';
  }catch(e){$('designerMessage').textContent=e.message}
 }
 function collect(){return {mode:$('designerMode').value,name:$('designerMode').value==='add'?$('designerExisting').value:$('designerTableName').value,columns:rows.map(x=>({name:x.name.value,type:x.type.value,pk:x.pk.checked,required:x.required.checked,unique:x.unique.checked,auto:x.auto.checked,defaultKind:x.defaultKind.value,defaultValue:x.defaultValue.value,checkOp:x.checkOp.value,checkKind:x.checkKind.value,checkValue:x.checkValue.value,reference:x.ref.value?JSON.parse(x.ref.value):null,onDelete:x.onDelete.value,onUpdate:x.onUpdate.value}))}}
 $('openDesigner').onclick=()=>{if(document.body.classList.contains('workspace-open'))$('closeWorkspace').click();panel.hidden=false;action(async()=>{if(!rows.length)row();await refreshSchema();panel.scrollIntoView({block:'start'})})};
 $('designerClose').onclick=()=>{panel.hidden=true};
 $('designerRefresh').onclick=()=>action(refreshSchema);
 $('designerMode').onchange=()=>{if($('designerMode').value==='add'&&rows.length>1&&!confirm('ADD COLUMN accepts one column. Keep only the first draft column?')){$('designerMode').value='create';return}syncMode()};
 $('designerTableName').oninput=dirty;$('designerExisting').onchange=dirty;$('designerAddColumn').onclick=row;
 $('designerGenerate').onclick=()=>{dirty();try{if(stale||!schema)throw Error('Refresh the current database schema first.');preview=generate(collect(),schema,objects);$('designerPreview').textContent=preview;$('designerOpenSQL').disabled=false;$('designerCopy').disabled=false;$('designerMessage').textContent='SQL generated only. Review and run it yourself.'}catch(e){$('designerMessage').textContent=e.message}};
 $('designerOpenSQL').onclick=()=>{if(preview){const ok=root.sqlWorkspace?.openGeneratedQuery(preview,'Table design');$('designerMessage').textContent=ok?'Opened in a new query tab; not executed.':'No tab available. Copy the SQL instead.'}};
 $('designerCopy').onclick=async()=>{if(!preview)return;try{await navigator.clipboard.writeText(preview);$('designerMessage').textContent='SQL copied.'}catch{$('designerMessage').textContent='Select and copy the preview manually.'}};
 root.sqlDesigner={invalidate(s){if(schema){stale=true;dirty()}}};
 dirty();
})(typeof window==='undefined'?globalThis:window);
