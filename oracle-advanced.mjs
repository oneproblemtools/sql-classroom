// Bounded Oracle advanced SQL translations and explicitly session-only sequences.
import {tokenize} from './oracle-compat.mjs';
import {looksLikePLSQL,planPLSQL} from './plsql-education.mjs';
const fail=m=>{throw Error('Oracle compatibility: '+m)};
const up=t=>t?.kind==='word'?t.text.toUpperCase():t?.text;
const qi=s=>'"'+s.replaceAll('"','""')+'"';
const lit=s=>"'"+s.replaceAll("'","''")+"'";
const eq=(a,b)=>a.toUpperCase()===b.toUpperCase();
const plain=t=>t?.kind==='word'&&/^[A-Za-z_][A-Za-z0-9_]{0,63}$/.test(t.text)&&!t.text.toUpperCase().startsWith('__SC_');
const trim=t=>t.at(-1)?.text===';'?t.slice(0,-1):t.slice();
const has=(t,w)=>t.some(x=>up(x)===w);
const seen=(t,i,a,b)=>up(t[i])===a&&up(t[i+1])===b;
const seqNotes=['Educational session-only sequence. Values are local safe integers, not exported or saved; reload or workspace change resets the sequence. NEXTVAL is nontransactional; DML use and Oracle cache/cycle semantics are not supported.'];
const result=(sql,notes,extra={})=>({kind:'translated',dialect:'oracle',sql,notes,...extra});
class P{
 constructor(t){this.t=t;this.i=0}
 v(n=0){return up(this.t[this.i+n])}take(s){if(this.v()===s){this.i++;return true}return false}need(s){if(!this.take(s))fail('Expected '+s+' near '+(this.v()??'end of statement')+'.')}
 id(){const x=this.t[this.i++];if(!plain(x))fail('Expected an ordinary unquoted identifier.');return x.text}
 int(max=Number.MAX_SAFE_INTEGER){const x=this.t[this.i++];if(x?.kind!=='number'||!/^\d+$/.test(x.text)||Number(x.text)<1||Number(x.text)>max||!Number.isSafeInteger(Number(x.text)))fail('Expected an integer in 1..'+max+'.');return Number(x.text)}
 literal(){const x=this.t[this.i++];if(x?.kind==='number'&&/^\d+(?:\.\d+)?$/.test(x.text))return x.text;if(x?.kind==='string'&&x.text!=="''")return lit(x.text.slice(1,-1).replaceAll("''","'"));fail('Expected a nonempty string or nonnegative decimal literal.')}
 text(){const x=this.t[this.i++];if(x?.kind!=='string'||x.text==="''")fail('Expected nonempty text label.');return x.text.slice(1,-1).replaceAll("''","'")}
 list(){const a=[this.id()];while(this.take(','))a.push(this.id());return a}
 end(){if(this.i!==this.t.length)fail('Unsupported trailing syntax near '+this.v()+'.')}
}
function distinct(names){if(new Set(names.map(x=>x.toUpperCase())).size!==names.length)fail('Duplicate source or result names.')}
function order(p,allowed){if(!p.take('ORDER'))return '';p.need('BY');const a=[];do{const x=p.id();if(!allowed.some(c=>eq(c,x)))fail('ORDER BY must refer to an output column.');const dir=p.take('ASC')?' ASC':p.take('DESC')?' DESC':'';a.push(qi(x)+dir)}while(p.take(','));return ' ORDER BY '+a.join(', ')}
export function oracleAdvancedClues(t){
 if(looksLikePLSQL(t))return true;
 if(seen(t,0,'CREATE','SEQUENCE')||seen(t,0,'DROP','SEQUENCE'))return true;
 if(up(t[0])!=='SELECT')return false;
 return t.some((x,i)=>seen(t,i,'CONNECT','BY')||seen(t,i,'START','WITH')||x.text==='.'&&['NEXTVAL','CURRVAL'].includes(up(t[i+1]))&&t.some((_,j)=>seen(t,j,'FROM','DUAL'))||
 ['PIVOT','UNPIVOT'].includes(up(x))&&x.kind==='word'&&['(','INCLUDE','EXCLUDE'].includes(up(t[i+1])));
}
function sequence(t,sql){
 const p=new P(t);
 if(p.take('CREATE')){p.need('SEQUENCE');const name=p.id();let start=1,step=1;const seen=new Set();while(p.i<t.length){let k=p.v();if(seen.has(k))fail('Duplicate sequence option.');seen.add(k);if(p.take('START')){p.need('WITH');start=p.int()}else if(p.take('INCREMENT')){p.need('BY');step=p.int()}else if(p.take('NOCACHE')||p.take('NOCYCLE')){}else fail('Only START WITH, positive INCREMENT BY, NOCACHE and NOCYCLE are supported.')}return {kind:'sequence',dialect:'oracle',sql,action:'create',name,start,step,notes:seqNotes}}
 if(p.take('DROP')){p.need('SEQUENCE');const name=p.id();p.end();return {kind:'sequence',dialect:'oracle',sql,action:'drop',name,notes:seqNotes}}
 p.need('SELECT');const name=p.id();p.need('.');const action=p.v();if(!['NEXTVAL','CURRVAL'].includes(action))fail('Only direct sequence NEXTVAL/CURRVAL is supported.');p.i++;let alias=name+'.'+action;if(p.take('AS'))alias=p.id();p.need('FROM');p.need('DUAL');p.end();return {kind:'sequence',dialect:'oracle',sql,action:action.toLowerCase(),name,alias,notes:seqNotes};
}
function hierarchy(t){
 const p=new P(t);p.need('SELECT');const columns=p.list();distinct(columns);const levelAlias=columns.length===1&&eq(columns[0],'LEVEL')&&p.take('AS')?p.id():null;p.need('FROM');const table=p.id();
 if(eq(table,'DUAL')){if(columns.length!==1||!eq(columns[0],'LEVEL'))fail('Number series supports SELECT LEVEL only.');p.need('CONNECT');p.need('BY');p.need('LEVEL');p.need('<=');const n=p.int(10000);const o=order(p,[levelAlias||'LEVEL']);p.end();return result('WITH RECURSIVE "__sc_levels"("LEVEL") AS (SELECT 1 UNION ALL SELECT "LEVEL"+1 FROM "__sc_levels" WHERE "LEVEL"<'+n+') SELECT "LEVEL"'+(levelAlias?' AS '+qi(levelAlias):'')+' FROM "__sc_levels"'+o+';',['CONNECT BY LEVEL translated to a bounded recursive CTE (1..10,000).'])}
 if(levelAlias)fail('Only number-series LEVEL supports an alias.');p.need('START');p.need('WITH');const parent=p.id();p.need('IS');p.need('NULL');p.need('CONNECT');p.need('BY');p.take('NOCYCLE');p.need('PRIOR');const key=p.id();p.need('=');const other=p.id();if(!eq(parent,other)||eq(key,parent)||[key,parent].some(x=>eq(x,'LEVEL')))fail('Use START WITH parent IS NULL CONNECT BY PRIOR id = parent with different ID and parent columns.');if(!columns.some(x=>eq(x,'LEVEL')))fail('Include LEVEL in the projection to view the hierarchy.');const o=order(p,columns);p.end();
 const real=columns.filter(x=>!eq(x,'LEVEL'));for(const x of [key,parent])if(!real.some(y=>eq(x,y)))real.push(x);const fields=real.map(qi),depth=qi('__sc_level'),cte=qi('__sc_tree');const projection=columns.map(x=>eq(x,'LEVEL')?depth+' AS '+qi(x):qi(x));
 const sql='WITH RECURSIVE '+cte+'('+fields.concat(depth).join(', ')+') AS (SELECT '+fields.join(', ')+',1 FROM main.'+qi(table)+' WHERE '+qi(parent)+' IS NULL UNION ALL SELECT '+fields.map(x=>'c.'+x).join(', ')+',t.'+depth+'+1 FROM main.'+qi(table)+' c JOIN '+cte+' t ON c.'+qi(parent)+'=t.'+qi(key)+') SELECT '+projection.join(', ')+' FROM '+cte+o+';';
 return result(sql,['Guarded parent-child hierarchy: root parent IS NULL, one unique non-NULL integer ID per row and integer/NULL parent. No ORDER SIBLINGS or path pseudocolumns. Output order is unspecified unless ORDER BY is supplied.'],{kind:'hierarchy',table,key,parent});
}
function pivot(t){
 const p=new P(t);p.need('SELECT');p.need('*');p.need('FROM');p.need('(');p.need('SELECT');const fields=p.list();distinct(fields);p.need('FROM');const table=p.id();p.need(')');
 if(p.take('PIVOT')){
  if(fields.length!==3)fail('PIVOT requires exactly group, pivot key and measure columns in the source SELECT.');p.need('(');const agg=p.v();if(!['SUM','AVG','MIN','MAX','COUNT'].includes(agg))fail('Supported PIVOT aggregates: SUM, AVG, MIN, MAX, COUNT.');p.i++;p.need('(');const measure=p.id();p.need(')');p.need('FOR');const key=p.id();p.need('IN');p.need('(');
  if(eq(key,measure)||!fields.some(x=>eq(x,key))||!fields.some(x=>eq(x,measure)))fail('PIVOT key and measure must be different source columns.');const group=fields.find(x=>!eq(x,key)&&!eq(x,measure)),items=[];do{const v=p.literal();p.need('AS');items.push({v,alias:p.id()});if(items.length>32)fail('PIVOT supports at most 32 values.')}while(p.take(','));p.need(')');p.need(')');distinct([group,...items.map(x=>x.alias)]);if(new Set(items.map(x=>x.v)).size!==items.length)fail('Duplicate PIVOT value.');const o=order(p,[group,...items.map(x=>x.alias)]);p.end();
  return result('SELECT src.'+qi(group)+' AS '+qi(group)+', '+items.map(x=>agg+'(CASE WHEN src.'+qi(key)+' = '+x.v+' THEN src.'+qi(measure)+' END) AS '+qi(x.alias)).join(', ')+' FROM '+qi(table)+' src GROUP BY src.'+qi(group)+o+';',['PIVOT translated to conditional aggregation for one grouping column and literal pivot values. SQLite affinity and collation apply.']);
 }
 p.need('UNPIVOT');let include=false;if(p.take('INCLUDE')){p.need('NULLS');include=true}else if(p.take('EXCLUDE'))p.need('NULLS');p.need('(');const val=p.id();p.need('FOR');const label=p.id();p.need('IN');p.need('(');const items=[];do{const col=p.id();p.need('AS');items.push({col,label:p.text()});if(items.length>32)fail('UNPIVOT supports at most 32 measures.')}while(p.take(','));p.need(')');p.need(')');distinct(items.map(x=>x.col));if(items.some(x=>!fields.some(f=>eq(f,x.col))))fail('UNPIVOT measures must be source columns.');const group=fields.filter(x=>!items.some(i=>eq(x,i.col)));if(group.length!==1||items.length<2)fail('UNPIVOT requires one retained grouping column and at least two measures.');distinct([group[0],val,label]);const o=order(p,[group[0],val,label]);p.end();
 const sql=items.map(x=>'SELECT src.'+qi(group[0])+' AS '+qi(group[0])+', '+lit(x.label)+' AS '+qi(label)+', src.'+qi(x.col)+' AS '+qi(val)+' FROM '+qi(table)+' src'+(include?'':' WHERE src.'+qi(x.col)+' IS NOT NULL')).join(' UNION ALL ')+o+';';
 return result(sql,['UNPIVOT translated to UNION ALL. '+(include?'NULL measures included.':'NULL measures excluded.')+' Measures should have compatible types; SQLite does not enforce Oracle datatype groups.']);
}
export function planOracleAdvanced(original,{dialect='oracle'}={}){
 const all=tokenize(original);if(!oracleAdvancedClues(all))return null;if(looksLikePLSQL(all))return planPLSQL(original);
 const t=trim(all);if(t.some(x=>x.text===';'))fail('Plan one advanced statement at a time.');
 if(seen(t,0,'CREATE','SEQUENCE')||seen(t,0,'DROP','SEQUENCE')||t.some((x,i)=>x.text==='.'&&['NEXTVAL','CURRVAL'].includes(up(t[i+1]))))return sequence(t,original);
 if(t.some((_,i)=>seen(t,i,'CONNECT','BY')||seen(t,i,'START','WITH')))return hierarchy(t);
 if(has(t,'PIVOT')||has(t,'UNPIVOT'))return pivot(t);return null;
}
export function validateHierarchy(db,plan){
 const table='main.'+qi(plan.table),key=qi(plan.key),parent=qi(plan.parent);
 if(!db.selectValue("SELECT count(*) FROM main.sqlite_schema WHERE type='table' AND name=? COLLATE NOCASE",[plan.table]))fail('Hierarchy source must be a local table.');
 if(db.selectValue('SELECT EXISTS(SELECT 1 FROM '+table+' WHERE typeof('+key+")<>'integer' OR ("+parent+" IS NOT NULL AND typeof("+parent+")<>'integer'))"))fail('Hierarchy ID must be non-NULL integer and parent integer or NULL.');
 if(db.selectValue('SELECT EXISTS(SELECT 1 FROM '+table+' GROUP BY '+key+' HAVING COUNT(*)>1)'))fail('Hierarchy IDs must be unique.');
}
const sequences=new WeakMap();
export function applySequence(db,plan,inTransaction=false){
 let map=sequences.get(db);if(!map){map=new Map();sequences.set(db,map)}const name=plan.name.toUpperCase(),s=map.get(name);
 if(plan.action==='create'){if(inTransaction)fail('COMMIT or ROLLBACK before creating a session sequence.');if(s||db.selectValue('SELECT count(*) FROM sqlite_schema WHERE name=? COLLATE NOCASE',[plan.name]))fail('Sequence or schema object already exists.');if(map.size>=64)fail('Session sequence limit is 64.');map.set(name,{next:plan.start,step:plan.step,current:null});return null}
 if(!s)fail('Unknown session sequence '+plan.name+'.');
 if(plan.action==='drop'){if(inTransaction)fail('COMMIT or ROLLBACK before dropping a session sequence.');map.delete(name);return null}
 if(plan.action==='currval'){if(s.current===null)fail('CURRVAL is undefined until NEXTVAL is called in this session.');return s.current}
 if(plan.action==='nextval'){if(!Number.isSafeInteger(s.next))fail('Sequence reached the safe integer limit.');s.current=s.next;s.next+=s.step;return s.current}fail('Invalid sequence action.');
}
