// Bounded, read-only educational PL/SQL interpreter. No eval, DB, or host calls.
import {tokenize} from './oracle-compat.mjs';
const fail=m=>{throw Error('Oracle PL/SQL education: '+m);};
const up=t=>t?.kind==='word'?t.text.toUpperCase():t?.text;
const reserved=new Set('DECLARE BEGIN END IF THEN ELSIF ELSE LOOP WHILE FOR IN REVERSE EXIT WHEN NULL TRUE FALSE NUMBER PLS_INTEGER INTEGER VARCHAR2 BOOLEAN CONSTANT DEFAULT DBMS_OUTPUT PUT_LINE'.split(' '));
const numeric=v=>{if(typeof v!=='number'||!Number.isFinite(v)||Math.abs(v)>Number.MAX_SAFE_INTEGER)fail('Expected a bounded NUMBER value.');return v};
const bool=v=>{if(v!==null&&typeof v!=='boolean')fail('Condition must be BOOLEAN.');return v};
const str=v=>v===null?'':typeof v==='boolean'?(v?'TRUE':'FALSE'):String(v);
const bounded=v=>{if(typeof v==='string'&&v.length>4000)fail('Text exceeds 4,000 characters.');return v};
export function looksLikePLSQL(t){const w=up(t[0]);return w==='DECLARE'&&t[1]?.kind==='word'||w==='BEGIN'&&t.length>1&&![';','TRANSACTION','DEFERRED','IMMEDIATE','EXCLUSIVE','TRAN','TRY','CATCH'].includes(up(t[1]))}
function lex(sql){
 const a=tokenize(sql),t=[];
 if(a.length>8000)fail('Block exceeds token limit.');
 for(let i=0;i<a.length;i++){const x=a[i],y=a[i+1];
  if(x.kind==='number'&&/^\d+\.$/.test(x.text)&&y?.kind==='number'&&/^\.\d+$/.test(y.text)&&x.end===y.start){t.push({...x,text:x.text.slice(0,-1)},{kind:'symbol',text:'..'},{...y,text:y.text.slice(1)});i++}
  else if(x.kind==='number'&&/^\d+\.$/.test(x.text)&&y?.text==='.'&&x.end===y.start){t.push({...x,text:x.text.slice(0,-1)},{kind:'symbol',text:'..'});i++}
  else if(x.text==='.'&&y?.kind==='number'&&/^\.\d+$/.test(y.text)&&x.end===y.start){t.push({kind:'symbol',text:'..'},{...y,text:y.text.slice(1)});i++}
  else if(x.text==='.'&&y?.text==='.'){t.push({kind:'symbol',text:'..'});i++}
  else t.push(x);
 }return t;
}
class Parser{
 constructor(sql){this.t=lex(sql);this.i=0;this.depth=0}
 v(i=0){return up(this.t[this.i+i])}
 take(v){if(this.v()===v){this.i++;return true}return false}
 need(v){if(!this.take(v))fail('Expected '+v+' near '+(this.v()??'end of block')+'.')}
 name(){const t=this.t[this.i];if(t?.kind!=='word'||!(/^[A-Za-z_][A-Za-z0-9_]{0,63}$/).test(t.text)||reserved.has(up(t)))fail('Expected a simple variable name near '+(this.v()??'end')+'.');this.i++;return up(t)}
 enter(f){if(++this.depth>40)fail('Nesting exceeds 40 levels.');try{return f()}finally{this.depth--}}
 expr(min=0){return this.enter(()=>{let left=this.atom();for(;;){const op=this.v(),p=({OR:1,AND:2,'=':3,'<>':3,'!=':3,'<':3,'>':3,'<=':3,'>=':3,IS:3,'||':4,'+':4,'-':4,'*':5,'/':5})[op];if(!p||p<min)break;this.i++;if(op==='IS'){const neg=this.take('NOT');this.need('NULL');left={k:'isnull',a:left,neg};continue}left={k:'bin',op,a:left,b:this.expr(p+1)}}return left})}
 atom(){const x=this.t[this.i],v=this.v();if(this.take('(')){const a=this.expr();this.need(')');return a}if(this.take('NOT'))return {k:'un',op:'NOT',a:this.expr(3)};if(this.take('+')||this.take('-'))return {k:'un',op:v,a:this.expr(6)};
 if(this.take('NULL'))return {k:'lit',v:null};if(this.take('TRUE')||this.take('FALSE'))return {k:'lit',v:v==='TRUE'};
 if(x?.kind==='number'&&/^(?:\d+(?:\.\d*)?|\.\d+)(?:e[+-]?\d+)?$/i.test(x.text)){this.i++;return {k:'lit',v:numeric(Number(x.text))}}
 if(x?.kind==='string'){this.i++;return {k:'lit',v:bounded(x.text.slice(1,-1).replaceAll("''","'")||null)}}
 const id=this.name();if(this.take('(')){const a=[];if(!this.take(')')){a.push(this.expr());while(this.take(','))a.push(this.expr());this.need(')')}const arity={ABS:1,MOD:2,UPPER:1,LOWER:1,LENGTH:1,NVL:2,TO_CHAR:1};if(!Object.hasOwn(arity,id)||a.length!==arity[id])fail('Unsupported function or argument count: '+id);return {k:'call',id,a}}
 return {k:'var',id}
 }
 list(stops){return this.enter(()=>{const a=[];while(!stops.includes(this.v())){if(this.v()===undefined)fail('Block is incomplete.');a.push(this.stmt());if(a.length>1000)fail('Too many statements.')}return a})}
 stmt(){
  if(this.take('NULL')){this.need(';');return {k:'noop'}}
  if(this.take('IF')){const branches=[];do{const cond=this.expr();this.need('THEN');branches.push({cond,body:this.list(['ELSIF','ELSE','END'])})}while(this.take('ELSIF'));const other=this.take('ELSE')?this.list(['END']):[];this.need('END');this.need('IF');this.need(';');return {k:'if',branches,other}}
  if(this.take('FOR')){const id=this.name();this.need('IN');const reverse=this.take('REVERSE'),lo=this.expr();this.need('..');const hi=this.expr();this.need('LOOP');const body=this.list(['END']);this.need('END');this.need('LOOP');this.need(';');return {k:'for',id,reverse,lo,hi,body}}
  if(this.take('WHILE')){const cond=this.expr();this.need('LOOP');const body=this.list(['END']);this.need('END');this.need('LOOP');this.need(';');return {k:'while',cond,body}}
  if(this.take('DBMS_OUTPUT')){this.need('.');this.need('PUT_LINE');this.need('(');const a=this.expr();this.need(')');this.need(';');return {k:'print',a}}
  const id=this.name();this.need(':=');const a=this.expr();this.need(';');return {k:'assign',id,a};
 }
 parse(){const decl=[];if(this.take('DECLARE'))while(this.v()!=='BEGIN'){const id=this.name(),type=this.v();if(!['NUMBER','PLS_INTEGER','INTEGER','VARCHAR2','BOOLEAN'].includes(type))fail('Unsupported variable type '+type+'.');this.i++;let size=4000;if(type==='VARCHAR2'){this.need('(');const x=this.t[this.i++];if(x?.kind!=='number'||!/^\d+$/.test(x.text)||Number(x.text)<1||Number(x.text)>4000)fail('VARCHAR2 length must be 1..4000.');size=Number(x.text);this.need(')')}const a=this.take(':=')||this.take('DEFAULT')?this.expr():{k:'lit',v:null};this.need(';');if(decl.some(d=>d.id===id))fail('Duplicate variable '+id);decl.push({id,type,size,a});if(decl.length>100)fail('Too many variables.')}
 this.need('BEGIN');const body=this.list(['END']);this.need('END');this.need(';');this.take('/');if(this.i!==this.t.length)fail('Run one anonymous block at a time. No trailing SQL is allowed.');return {decl,body}}
}
export function planPLSQL(sql){const ast=new Parser(sql).parse();return {kind:'plsql',dialect:'oracle',sql,ast,notes:['Educational anonymous PL/SQL block; no Oracle server and no database access. Supports bounded variables, assignment, IF, FOR/WHILE and DBMS_OUTPUT.PUT_LINE. Numeric and string semantics are simplified.']}}
export function runPLSQL(plan){
 const env=new Map(),output=[];let steps=0,iterations=0;
 const tick=()=>{if(++steps>30000)fail('Block exceeded 30,000 evaluation steps.');};
 const get=id=>{const v=env.get(id);if(!v)fail('Undeclared variable '+id+'.');return v};
 const set=(id,v,init=false)=>{const d=get(id);if(d.readonly&&!init)fail('Loop variable cannot be assigned.');if(v!==null){if(d.type==='BOOLEAN')bool(v);else if(d.type==='VARCHAR2'){if(typeof v!=='string'||v.length>d.size)fail('VARCHAR2 assignment requires text within declared length.');v=v||null}else {numeric(v);if(['PLS_INTEGER','INTEGER'].includes(d.type)&&!Number.isInteger(v))fail('Integer variable requires an integer.');if(d.type==='PLS_INTEGER'&&(v<-2147483648||v>2147483647))fail('PLS_INTEGER out of range.')}}d.value=v};
 function evalExpr(a){tick();if(a.k==='lit')return a.v;if(a.k==='var')return get(a.id).value;if(a.k==='isnull')return (evalExpr(a.a)===null)!==a.neg;if(a.k==='un'){const x=evalExpr(a.a);return x===null?null:a.op==='NOT'?!bool(x):numeric(a.op==='-'?-numeric(x):numeric(x))}
 if(a.k==='call'){const v=a.a.map(evalExpr);if(a.id==='NVL')return v[0]===null?v[1]:v[0];if(v.includes(null))return null;switch(a.id){case 'ABS':return numeric(Math.abs(numeric(v[0])));case 'MOD':{const x=numeric(v[0]),y=numeric(v[1]);return y===0?x:numeric(x%y)}case 'TO_CHAR':return str(v[0]);case 'LENGTH':case 'UPPER':case 'LOWER':if(typeof v[0]!=='string')fail(a.id+' requires text.');return a.id==='LENGTH'?[...v[0]].length:bounded(a.id==='UPPER'?v[0].toUpperCase():v[0].toLowerCase())}}
 if(a.k==='bin'){const x=evalExpr(a.a),op=a.op;if(op==='AND'){if(bool(x)===false)return false;const y=bool(evalExpr(a.b));return y===false?false:x===null||y===null?null:true}if(op==='OR'){if(bool(x)===true)return true;const y=bool(evalExpr(a.b));return y===true?true:x===null||y===null?null:false}
 const y=evalExpr(a.b);if(op==='||')return bounded(str(x)+str(y))||null;if(x===null||y===null)return null;if(['=','<>','!=','<','>','<=','>='].includes(op)){if(typeof x!==typeof y)fail('Compare values of the same type.');if(typeof x==='boolean'&&!['=','<>','!='].includes(op))fail('Unsupported BOOLEAN comparison.');return ({'=':()=>x===y,'<>':()=>x!==y,'!=':()=>x!==y,'<':()=>x<y,'>':()=>x>y,'<=':()=>x<=y,'>=':()=>x>=y})[op]()}
 const l=numeric(x),r=numeric(y);if(op==='/'&&r===0)fail('Division by zero.');return numeric(({'+':()=>l+r,'-':()=>l-r,'*':()=>l*r,'/':()=>l/r})[op]())}fail('Unknown expression.')}
 function loopTick(){if(++iterations>10000)fail('Block exceeded 10,000 loop iterations.');tick()}
 function execute(list){for(const s of list){tick();switch(s.k){case 'noop':break;case 'assign':set(s.id,evalExpr(s.a));break;case 'print':if(output.length>=500)fail('DBMS_OUTPUT exceeds 500 lines.');output.push(bounded(str(evalExpr(s.a))));break;case 'if':{const b=s.branches.find(b=>bool(evalExpr(b.cond))===true);execute(b?b.body:s.other);break}case 'while':while(bool(evalExpr(s.cond))===true){loopTick();execute(s.body)}break;case 'for':{const l=numeric(evalExpr(s.lo)),h=numeric(evalExpr(s.hi));if(!Number.isInteger(l)||!Number.isInteger(h)||l<-2147483648||l>2147483647||h<-2147483648||h>2147483647||h-l>10000)fail('FOR bounds must be bounded integers.');const old=env.get(s.id);env.set(s.id,{type:'PLS_INTEGER',readonly:true,value:null});try{for(let i=s.reverse?h:l;s.reverse?i>=l:i<=h;s.reverse?i--:i++){loopTick();set(s.id,i,true);execute(s.body)}}finally{if(old)env.set(s.id,old);else env.delete(s.id)}break}default:fail('Unsupported statement.')}}}
 for(const d of plan.ast.decl){env.set(d.id,{...d,value:null});set(d.id,evalExpr(d.a),true)}execute(plan.ast.body);return output;
}
