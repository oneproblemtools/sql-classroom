// Deterministic local Oracle classroom functions. No I/O, clock, eval or network.
// Dates are strict Gregorian ISO text without timezone. Unsupported inputs fail.
const nil=x=>x===null||x===undefined||x==='';
const pad=(x,n=2)=>String(x).padStart(n,'0');
const fail=m=>{throw Error('Oracle local function: '+m)};
const months='JAN FEB MAR APR MAY JUN JUL AUG SEP OCT NOV DEC'.split(' ');
const monthNames='JANUARY FEBRUARY MARCH APRIL MAY JUNE JULY AUGUST SEPTEMBER OCTOBER NOVEMBER DECEMBER'.split(' ');
const days='SUNDAY MONDAY TUESDAY WEDNESDAY THURSDAY FRIDAY SATURDAY'.split(' ');
function txt(x){
 if(typeof x!=='string'&&typeof x!=='number'&&typeof x!=='bigint')fail('Expected text or number.');
 const s=String(x);if(s.length>100000)fail('Text exceeds local function limit.');return s;
}
function num(x){
 if(nil(x))return null;
 if(typeof x==='bigint'&&(x>BigInt(Number.MAX_SAFE_INTEGER)||x<BigInt(Number.MIN_SAFE_INTEGER)))fail('NUMBER exceeds exact JavaScript integer range.');
 if(typeof x!=='number'&&!/^[+-]?(?:\d+(?:\.\d*)?|\.\d+)(?:e[+-]?\d+)?$/i.test(txt(x).trim()))fail('Invalid numeric value.');
 const n=Number(x);if(!Number.isFinite(n)||Number.isInteger(n)&&!Number.isSafeInteger(n))fail('Number outside supported precision range.');return n;
}
function integer(x){const n=num(x);if(n===null)return null;return Math.trunc(n)}
function makeDate(y,m,d,h=0,min=0,s=0){
 if(![y,m,d,h,min,s].every(Number.isInteger)||y<1||y>9999||m<1||m>12||d<1||d>31||h<0||h>23||min<0||min>59||s<0||s>59)fail('Invalid Gregorian calendar date.');
 const date=new Date(0);date.setUTCFullYear(y,m-1,d);date.setUTCHours(h,min,s,0);
 if(date.getUTCFullYear()!==y||date.getUTCMonth()!==m-1||date.getUTCDate()!==d)fail('Invalid Gregorian calendar date.');
 return date;
}
function parts(d){return [d.getUTCFullYear(),d.getUTCMonth()+1,d.getUTCDate(),d.getUTCHours(),d.getUTCMinutes(),d.getUTCSeconds()]}
const dayEnd=(y,m)=>[31,y%4===0&&(y%100!==0||y%400===0)?29:28,31,30,31,30,31,31,30,31,30,31][m-1];
function parseISO(x){
 const a=txt(x).match(/^(\d{4})-(\d{2})-(\d{2})(?:[ T](\d{2}):(\d{2}):(\d{2}))?$/);
 if(!a)fail('Use a Gregorian ISO date YYYY-MM-DD or YYYY-MM-DD HH24:MI:SS.');
 return {d:makeDate(...a.slice(1,4).map(Number),...(a[4]?[Number(a[4]),Number(a[5]),Number(a[6])]:[])),time:!!a[4]};
}
function dateText(d,time=false){
 const [y,m,a,h,mi,s]=parts(d);if(y<1||y>9999)fail('Date outside range 0001–9999.');
 return pad(y,4)+'-'+pad(m)+'-'+pad(a)+(time?' '+pad(h)+':'+pad(mi)+':'+pad(s):'');
}
function toDate(value,format){
 if(nil(value)||nil(format))return null;
 let y,m,d,h=0,mi=0,s=0;const v=txt(value),f=txt(format).toUpperCase();let a;
 if(f==='YYYY-MM-DD'&&(a=/^(\d{4})-(\d{2})-(\d{2})$/.exec(v)))[,y,m,d]=a;
 else if(f==='DD-MON-YYYY'&&(a=/^(\d{2})-([A-Za-z]{3})-(\d{4})$/.exec(v))){d=a[1];m=months.indexOf(a[2].toUpperCase())+1;y=a[3]}
 else if(f==='DD/MM/YYYY'&&(a=/^(\d{2})\/(\d{2})\/(\d{4})$/.exec(v)))[,d,m,y]=a;
 else if(f==='MM-DD-YYYY'&&(a=/^(\d{2})-(\d{2})-(\d{4})$/.exec(v)))[,m,d,y]=a;
 else if(f==='YYYYMMDD'&&(a=/^(\d{4})(\d{2})(\d{2})$/.exec(v)))[,y,m,d]=a;
 else if(f==='YYYY-MM-DD HH24:MI:SS'&&(a=/^(\d{4})-(\d{2})-(\d{2}) (\d{2}):(\d{2}):(\d{2})$/.exec(v)))[,y,m,d,h,mi,s]=a;
 else if(f==='DD-MON-YYYY HH24:MI:SS'&&(a=/^(\d{2})-([A-Za-z]{3})-(\d{4}) (\d{2}):(\d{2}):(\d{2})$/.exec(v))){d=a[1];m=months.indexOf(a[2].toUpperCase())+1;y=a[3];h=a[4];mi=a[5];s=a[6]}
 else fail('Unsupported TO_DATE format or mismatching date text.');
 return dateText(makeDate(...[y,m,d,h,mi,s].map(Number)),f.includes('HH24'));
}
const dateFormats=new Set(['YYYY-MM-DD','DD-MON-YYYY','DD/MM/YYYY','MM-DD-YYYY','YYYYMMDD','YYYY','MM','DD','MON','MONTH','DY','DAY','HH24:MI:SS','YYYY-MM-DD HH24:MI:SS','DD-MON-YYYY HH24:MI:SS']);
function toChar(v,f){
 if(nil(v))return null;
 if(f===undefined){if(typeof v==='number'||typeof v==='bigint')return txt(v);fail('TO_CHAR dates require an explicit supported format.')}
 if(nil(f))return null;
 let fmt=txt(f).toUpperCase(),fill=false;if(fmt.startsWith('FM')){fill=true;fmt=fmt.slice(2)}
 if(!dateFormats.has(fmt))fail('Unsupported TO_CHAR format; use a documented ISO/English date model or no format for numbers.');
 const {d}=parseISO(v),[y,m,a,h,mi,s]=parts(d),padded=(x,n)=>fill?x:x.padEnd(n,' ');
 const vals={YYYY:pad(y,4),MM:pad(m),DD:pad(a),MONTH:padded(monthNames[m-1],9),MON:months[m-1],DAY:padded(days[d.getUTCDay()],9),DY:days[d.getUTCDay()].slice(0,3),HH24:pad(h),MI:pad(mi),SS:pad(s)};
 return fmt.replace(/YYYY|MONTH|HH24|MON|DAY|DY|MM|DD|MI|SS/g,k=>vals[k]);
}
function addMonths(v,n){
 if(nil(v)||nil(n))return null;const {d,time}=parseISO(v),[y,m,a,h,mi,s]=parts(d),shift=integer(n);
 if(Math.abs(shift)>120000)fail('Month offset outside local range.');
 const total=y*12+(m-1)+shift,ny=Math.floor(total/12),nm=total-ny*12+1;
 if(ny<1||ny>9999)fail('Result is outside local date range.');
 return dateText(makeDate(ny,nm,a===dayEnd(y,m)?dayEnd(ny,nm):Math.min(a,dayEnd(ny,nm)),h,mi,s),time);
}
function lastDay(v){if(nil(v))return null;const {d,time}=parseISO(v),[y,m,,h,mi,s]=parts(d);return dateText(makeDate(y,m,dayEnd(y,m),h,mi,s),time)}
function monthsBetween(a,b){
 if(nil(a)||nil(b))return null;const p=parts(parseISO(a).d),q=parts(parseISO(b).d),whole=(p[0]-q[0])*12+p[1]-q[1];
 if(p[2]===q[2]||(p[2]===dayEnd(p[0],p[1])&&q[2]===dayEnd(q[0],q[1])))return whole;
 const seconds=x=>x[3]*3600+x[4]*60+x[5];return whole+(p[2]-q[2]+(seconds(p)-seconds(q))/86400)/31;
}
function nextDay(v,day){
 if(nil(v)||nil(day))return null;const {d,time}=parseISO(v),s=txt(day).trim().toUpperCase(),i=days.findIndex(k=>k===s||k.slice(0,3)===s);
 if(i<0)fail('NEXT_DAY requires an English weekday name or three-letter abbreviation.');
 d.setUTCDate(d.getUTCDate()+((i-d.getUTCDay()+7)%7||7));return dateText(d,time);
}
function trunc(v,fmt){
 if(nil(v)||fmt===null||fmt==='')return null;
 if(typeof v==='string'&&/^\d{4}-\d{2}-\d{2}/.test(v)){
  const [y,m,a]=parts(parseISO(v).d),f=fmt===undefined?'DD':txt(fmt).toUpperCase();
  if(['DD','DDD','J'].includes(f))return dateText(makeDate(y,m,a));
  if(['MM','MON','MONTH'].includes(f))return dateText(makeDate(y,m,1));
  if(['YYYY','YEAR','YY'].includes(f))return dateText(makeDate(y,1,1));
  if(f==='Q')return dateText(makeDate(y,Math.floor((m-1)/3)*3+1,1));
  fail('Unsupported TRUNC date format. Use DD, MM, YYYY or Q.');
 }
 const n=num(v),p=fmt===undefined?0:integer(fmt);if(Math.abs(p)>15)fail('TRUNC precision outside supported range (-15 to 15).');
 const factor=10**p,r=Math.trunc(n*factor)/factor;if(!Number.isFinite(r))fail('Numeric truncation overflow.');return r;
}
const chars=x=>Array.from(txt(x));
function substr(v,start,length){
 if(nil(v)||nil(start)||length===null||length==='')return null;
 const a=chars(v),p=integer(start)||1,i=p<0?a.length+p:p-1;
 if(i<0||i>=a.length)return null;const n=length===undefined?a.length:integer(length);if(n<1)return null;return a.slice(i,i+n).join('')||null;
}
function instr(v,needle,start=1,occ=1){
 if([v,needle,start,occ].some(nil))return null;
 const a=chars(v),b=chars(needle),p=integer(start),n=integer(occ);
 if(!p||n<1)fail('INSTR position must be nonzero and occurrence positive.');
 if(a.length*b.length>2000000)fail('INSTR search exceeds local work limit.');
 let count=0;for(let i=p>0?p-1:Math.min(a.length-b.length,a.length+p);p>0?i<=a.length-b.length:i>=0;i+=p>0?1:-1){
  if(b.every((c,j)=>a[i+j]===c)&&++count===n)return i+1;
 }return 0;
}
function padding(v,n,padText=' ',left=false){
 if([v,n,padText].some(nil))return null;const a=chars(v),p=chars(padText),size=integer(n);if(size<1)return null;if(size>100000)fail('Padding exceeds local text limit.');
 if(a.length>=size)return a.slice(0,size).join('');const fill=Array.from({length:size-a.length},(_,i)=>p[i%p.length]).join('');return left?fill+a.join(''):a.join('')+fill;
}
const initcap=v=>nil(v)?null:txt(v).toLowerCase().replace(/(^|[^\p{L}\p{N}])(\p{L})/gu,(_,a,b)=>a+b.toUpperCase());
function mod(a,b){if(nil(a)||nil(b))return null;const x=num(a),y=num(b);return y===0?x:x%y}
export const LOCAL_FUNCTIONS=Object.freeze({
 TO_CHAR:[1,2,toChar],TO_NUMBER:[1,1,num],TO_DATE:[2,2,toDate],
 ADD_MONTHS:[2,2,addMonths],LAST_DAY:[1,1,lastDay],MONTHS_BETWEEN:[2,2,monthsBetween],NEXT_DAY:[2,2,nextDay],
 TRUNC:[1,2,trunc],SUBSTR:[2,3,substr],INSTR:[2,4,instr],LPAD:[2,3,(v,n,p)=>padding(v,n,p,true)],RPAD:[2,3,(v,n,p)=>padding(v,n,p,false)],INITCAP:[1,1,initcap],MOD:[2,2,mod]
});
export const localFunctionName=name=>'SC_ORA_'+name;
export function registerOracleFunctions(db){
 for(const [name,[min,max,fn]] of Object.entries(LOCAL_FUNCTIONS)){
  for(let arity=min;arity<=max;arity++)db.createFunction({name:localFunctionName(name),arity,deterministic:true,directOnly:true,xFunc:(_ctx,...args)=>fn(...args)});
 }
}
