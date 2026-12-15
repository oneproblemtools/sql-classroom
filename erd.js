/* ERD: declared schema only. No data reads, no inferred joins. */
'use strict';
(function(root){
 const lower=s=>String(s).toLowerCase();
 function relationships(tables){
  const by=new Map(tables.map(t=>[lower(t.name),t])),out=[];
  for(const child of tables){
   const groups=new Map();
   for(const f of child.foreign){if(!groups.has(f[0]))groups.set(f[0],[]);groups.get(f[0]).push(f)}
   for(const [id,rows] of groups){rows.sort((a,b)=>a[1]-b[1]);const parent=by.get(lower(rows[0][2])),pk=parent?.columns.filter(c=>c.pk).sort((a,b)=>a.pk-b.pk)||[];
    const pairs=rows.map(f=>({from:f[3],to:f[4]??pk[f[1]]?.name??'(unresolved PK)'}));
    const names=new Set(pairs.map(p=>lower(p.from))),required=pairs.every(p=>child.columns.some(c=>lower(c.name)===lower(p.from)&&c.notnull));
    const childPK=child.columns.filter(c=>c.pk).map(c=>c.name),keys=[...child.unique,childPK].filter(k=>k.length);
    const unique=keys.some(k=>k.every(n=>names.has(lower(n))));
    out.push({id:child.name+'#'+id,child:child.name,parent:parent?.name||rows[0][2],resolved:!!parent&&pairs.every(p=>parent.columns.some(c=>lower(c.name)===lower(p.to))),pairs,required,unique,onUpdate:rows[0][5],onDelete:rows[0][6]});
   }
  }return out;
 }
 root.sqlERDModel={relationships};
 if(typeof document==='undefined')return;
 const $=id=>document.getElementById(id),panel=$('erdPanel'),canvas=$('erdCanvas'),focus=$('erdFocus');
 if(!panel)return;
 let model=null,relations=[],zoom=1,svg=null,dimensions=[1,1],revision=0;
 const NS='http://www.w3.org/2000/svg';
 function node(tag,attrs={},text){const e=document.createElementNS(NS,tag);for(const [k,v] of Object.entries(attrs))e.setAttribute(k,String(v));if(text!==undefined)e.textContent=text;return e}
 function clipped(s,n){s=String(s);return s.length>n?s.slice(0,n-1)+'…':s}
 function clear(){model=null;relations=[];svg=null;canvas.replaceChildren();$('erdRelations').replaceChildren();$('erdColumns').replaceChildren();$('erdExport').disabled=true}
 function invalidate(){revision++;if(!panel.hidden){clear();$('erdNotice').textContent='Workspace changed. Refresh diagram to read the current schema.'}}
 function palette(){const dark=document.body.classList.contains('dark');return dark?{bg:'#101923',paper:'#1a2634',head:'#27445e',ink:'#e6edf6',muted:'#b1c0d0',edge:'#8db8df',border:'#4a6278',key:'#85d5bc'}:{bg:'#f1f5f9',paper:'#ffffff',head:'#205c83',ink:'#172c40',muted:'#536678',edge:'#436f9a',border:'#a8bed0',key:'#087a68'}}
 function setZoom(z){zoom=Math.min(1.8,Math.max(.35,z));if(svg){svg.setAttribute('width',Math.round(dimensions[0]*zoom));svg.setAttribute('height',Math.round(dimensions[1]*zoom))}$('erdZoom').textContent=Math.round(zoom*100)+'%'}
 function draw(){
  if(!model)return;
  const selected=focus.value?model.tables.find(t=>t.name===focus.value):null;
  const relevant=selected?relations.filter(r=>r.child===selected.name||r.parent===selected.name):relations;
  const included=selected?new Set([selected.name,...relevant.flatMap(r=>[r.child,r.parent])]):null;
  const visible=model.tables.filter(t=>!included||included.has(t.name));
  const tables=(selected?[selected,...visible.filter(t=>t!==selected)]:visible).slice(0,16),ids=new Set(tables.map(t=>t.name));
  const edges=relevant.filter(r=>r.resolved&&ids.has(r.child)&&ids.has(r.parent)).slice(0,40);
  $('erdNotice').textContent=(model.foreignKeys?'Foreign key enforcement is ON.':'Foreign key enforcement is OFF; existing rows may violate declared keys.')+' '+model.tables.length+' table(s), '+relations.length+' declared foreign key(s).'+(visible.length>16?' Diagram shows the first 16 tables; choose a focus table for others.':'')+(relevant.filter(r=>r.resolved&&ids.has(r.child)&&ids.has(r.parent)).length>40?' First 40 connectors shown. Use a focused diagram.':'')+' Cardinality is based on declared keys; unique-key one-to-one assumes compatible comparisons/collations.';
  if(!tables.length){canvas.replaceChildren(el('p','No regular tables in this workspace.','empty'));$('erdRelations').replaceChildren();$('erdColumns').replaceChildren();svg=null;$('erdExport').disabled=true;return}
  const c=palette(),W=300,gap=140+edges.length*3,margin=28,rowGap=65+edges.length*5,positions=new Map(),groups=[];
  let y=margin+rowGap;
  for(let i=0;i<tables.length;i+=2){
   const pair=tables.slice(i,i+2),heights=pair.map(t=>42+Math.min(12,t.columns.length)*23+(t.columns.length>12?23:0)+8),h=Math.max(...heights);
   pair.forEach((t,j)=>positions.set(t.name,{x:margin+j*(W+gap),y,w:W,h:heights[j],table:t,ends:[]}));
   groups.push(pair);y+=h+rowGap;
  }
  const width=margin*2+(tables.length===1?W:2*W+gap),height=y-rowGap+margin;dimensions=[width,height];
  svg=node('svg',{xmlns:NS,viewBox:'0 0 '+width+' '+height,width,height,role:'img','aria-label':'Entity relationship diagram'});
  svg.append(node('title',{},'SQL Classroom — declared database relationships'),node('rect',{width,height,fill:c.bg}));
  const lines=node('g',{fill:'none',stroke:c.edge,'stroke-width':1.5,'stroke-linejoin':'round','stroke-linecap':'round'});
  const boxes=node('g',{'font-family':'system-ui, sans-serif'});
  for(const r of edges){positions.get(r.child).ends.push({r,side:'child'});positions.get(r.parent).ends.push({r,side:'parent'})}
  function anchor(p,r,side){const i=p.ends.findIndex(e=>e.r===r&&e.side===side);return p.x+24+(p.w-48)*(i+1)/(p.ends.length+1)}
  function endSymbol(x,y,optional,many){
   // Top-entry connector: crow's foot nearest entity, circle/bar farther away.
   if(many){lines.append(node('path',{d:'M'+(x-7)+' '+(y-1)+' L'+x+' '+(y-12)+' L'+(x+7)+' '+(y-1)}))}
   else lines.append(node('path',{d:'M'+(x-7)+' '+(y-6)+' H'+(x+7)}));
   if(optional)lines.append(node('circle',{cx:x,cy:y-21,r:4,fill:c.bg}));
   else lines.append(node('path',{d:'M'+(x-7)+' '+(y-21)+' H'+(x+7)}));
  }
  edges.forEach((r,i)=>{const a=positions.get(r.child),b=positions.get(r.parent),ax=anchor(a,r,'child'),bx=anchor(b,r,'parent'),ay=a.y-36-i*5,by=b.y-36-i*5,lane=margin+W+35+i*3;
   const path=a.y===b.y?'M'+ax+' '+a.y+' V'+ay+' H'+bx+' V'+b.y:'M'+ax+' '+a.y+' V'+ay+' H'+lane+' V'+by+' H'+bx+' V'+b.y;
   const line=node('path',{d:path,'data-child':r.child,'data-parent':r.parent});line.append(node('title',{},r.child+' → '+r.parent));lines.append(line);endSymbol(ax,a.y,true,!r.unique);endSymbol(bx,b.y,!r.required,false);
  });
  for(const p of positions.values()){
   const t=p.table,fks=new Set(t.foreign.map(f=>lower(f[3]))),single=new Set(t.unique.filter(k=>k.length===1).map(k=>lower(k[0])));
   const g=node('g',{'data-table':t.name});g.append(node('title',{},t.name),node('rect',{x:p.x,y:p.y,width:p.w,height:p.h,rx:7,fill:c.paper,stroke:c.border}),node('rect',{x:p.x,y:p.y,width:p.w,height:34,rx:7,fill:c.head}),node('rect',{x:p.x,y:p.y+25,width:p.w,height:9,fill:c.head}),node('text',{x:p.x+12,y:p.y+22,fill:'#fff','font-size':14,'font-weight':700},clipped(t.name,34)));
   t.columns.slice(0,12).forEach((col,i)=>{const yy=p.y+49+i*23,tags=[col.pk?'PK'+(t.columns.filter(x=>x.pk).length>1?col.pk:''):'',fks.has(lower(col.name))?'FK':'',single.has(lower(col.name))?'UQ':''].filter(Boolean).join('/');
    if(i)g.append(node('path',{d:'M'+p.x+' '+(yy-16)+' H'+(p.x+p.w),stroke:c.border,'stroke-opacity':.45}));
    const text=node('text',{x:p.x+10,y:yy,fill:c.key,'font-size':10,'font-weight':700},tags);g.append(text,node('text',{x:p.x+75,y:yy,fill:c.ink,'font-size':12},clipped(col.name,19)),node('text',{x:p.x+p.w-10,y:yy,fill:c.muted,'font-size':10,'text-anchor':'end'},clipped(col.type||'ANY',11)));
   });
   if(t.columns.length>12)g.append(node('text',{x:p.x+12,y:p.y+49+12*23,fill:c.muted,'font-size':11},'+'+(t.columns.length-12)+' columns — see structure'));
   boxes.append(g);
  }
  svg.append(lines,boxes);canvas.replaceChildren(svg);$('erdExport').disabled=false;setZoom(zoom);
  const list=$('erdRelations');list.replaceChildren();
  for(const r of relevant){const div=el('div',undefined,'erd-relation');div.dataset.child=r.child;div.dataset.parent=r.parent;
   div.append(el('strong',r.child+' → '+r.parent),el('p',r.pairs.map(p=>p.from+' → '+p.to).join(' · ')),el('p',(r.resolved?(r.required?'Each child: one parent':'Each child: zero or one parent')+' · Each parent: zero or '+(r.unique?'one (unique child key)':'many children'):'Referenced table or columns unavailable')+' · ON DELETE '+r.onDelete+' · ON UPDATE '+r.onUpdate,'muted'));list.append(div)}
  if(!relevant.length)list.append(el('p','No declared foreign keys in this view.','muted'));
  const detail=$('erdColumns');detail.replaceChildren();
  for(const t of selected?[selected]:tables){const d=document.createElement('details'),summary=el('summary',t.name+' ('+t.columns.length+' columns)');d.append(summary);
   const fks=new Set(t.foreign.map(f=>lower(f[3])));d.append(table(['Column','Type','Keys','Required'],t.columns.map(col=>[col.name,col.type||'ANY',[col.pk?'PK '+col.pk:'',fks.has(lower(col.name))?'FK':'',col.generated?'Generated':''].filter(Boolean).join(', '),col.notnull?'Yes':'No (nullable)'])));
   if(t.unique.length)d.append(el('p','Unique keys: '+t.unique.map(k=>'('+k.join(', ')+')').join(' · '),'muted'));detail.append(d);if(selected)d.open=true}
 }
 async function refreshDiagram(){panel.hidden=false;const req=++revision;clear();$('erdNotice').textContent='Reading schema…';try{const data=await api('erd');if(req!==revision)return;model=data;relations=relationships(model.tables);const old=focus.value;focus.replaceChildren(new Option('All tables',''),...model.tables.map(t=>new Option(t.name,t.name)));if(model.tables.some(t=>t.name===old))focus.value=old;else if(model.tables.length>16)focus.value=model.tables[0].name;draw();if(svg)setZoom(Math.min(1,canvas.clientWidth/dimensions[0]));}catch(e){if(req===revision)$('erdNotice').textContent=e.message}}
 $('openERD').onclick=()=>{if(document.body.classList.contains('workspace-open'))$('closeWorkspace').click();action(async()=>{await refreshDiagram();panel.scrollIntoView({block:'start'})})};
 $('erdRefresh').onclick=()=>action(refreshDiagram);
 $('erdClose').onclick=()=>{revision++;panel.hidden=true;clear()};
 focus.onchange=()=>{draw();if(svg)setZoom(Math.min(1,canvas.clientWidth/dimensions[0]))};
 $('erdMinus').onclick=()=>setZoom(zoom-.15);$('erdPlus').onclick=()=>setZoom(zoom+.15);$('erdFit').onclick=()=>{if(svg)setZoom(Math.min(1,canvas.clientWidth/dimensions[0]))};
 $('erdExport').onclick=()=>{if(!svg)return;const copy=svg.cloneNode(true);copy.setAttribute('width',dimensions[0]);copy.setAttribute('height',dimensions[1]);const url=URL.createObjectURL(new Blob([new XMLSerializer().serializeToString(copy)],{type:'image/svg+xml'}));const a=document.createElement('a');a.href=url;a.download='sql-classroom-erd.svg';document.body.append(a);a.click();a.remove();setTimeout(()=>URL.revokeObjectURL(url),1000)};
 root.sqlERD={invalidate};$('erdExport').disabled=true;
})(typeof window==='undefined'?globalThis:window);
