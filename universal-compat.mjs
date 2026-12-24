// Portable compatibility boundary. The preview/planning API never executes SQL.
// SQLite, Oracle, MySQL, PostgreSQL and SQL Server adapters.
import {tokenize,planSql as oracleToSQLite,planOracle as sqliteToOracle,applyPlan as applyOraclePlan} from './oracle-compat.mjs';
import {mysqlToSQLite,sqliteToMySQL,mysqlClues,validateMySQLLexical} from './mysql-compat.mjs';
import {postgresToSQLite,sqliteToPostgres,postgresClues,validatePostgresLexical} from './postgresql-compat.mjs';
import {planOracleAdvanced,oracleAdvancedClues} from './oracle-advanced.mjs';
import {crossConvert} from './cross-dialect.mjs';
import {sqlServerToSQLite,sqliteToSqlServer,sqlserverClues,validateSqlServerLexical} from './sqlserver-compat.mjs';
export {oracleAdvancedClues,tokenize,mysqlClues,validateMySQLLexical,postgresClues,validatePostgresLexical,sqlserverClues,validateSqlServerLexical};
export const DIALECT_CATALOG=Object.freeze([
 {id:'sqlite',name:'SQLite',available:true,execution:'native'},
 {id:'oracle',name:'Oracle',available:true,execution:'compatibility'},
 {id:'mysql',name:'MySQL',available:true,execution:'compatibility'},
 {id:'postgresql',name:'PostgreSQL',available:true,execution:'compatibility'},
 {id:'sqlserver',name:'Microsoft SQL Server',available:true,execution:'compatibility'}
].map(Object.freeze));
const native=sql=>({kind:'native',sql,notes:[]});
const oraclePlanner=(sql,context={})=>planOracleAdvanced(sql,context)||oracleToSQLite(sql,context);
const adapters=Object.freeze({
 sqlite:Object.freeze({toSQLite:native,fromSQLite:native}),
 oracle:Object.freeze({toSQLite:oraclePlanner,fromSQLite:sqliteToOracle,apply:applyOraclePlan}),
 mysql:Object.freeze({toSQLite:mysqlToSQLite,fromSQLite:sqliteToMySQL}),
 postgresql:Object.freeze({toSQLite:postgresToSQLite,fromSQLite:sqliteToPostgres}),
 sqlserver:Object.freeze({toSQLite:sqlServerToSQLite,fromSQLite:sqliteToSqlServer})
});
export const DIALECTS=Object.freeze(['auto',...Object.keys(adapters)]);
export class DialectError extends Error{
 constructor(message){super('SQL compatibility: '+message);this.name='DialectError';}
}
function adapter(id){
 if(!Object.hasOwn(adapters,id)){
  const entry=DIALECT_CATALOG.find(d=>d.id===id);
  throw new DialectError(entry?entry.name+' adapter is not implemented yet. Nothing executed.':'Unknown SQL dialect: '+id);
 }
 return adapters[id];
}
// Lightweight statement analysis, not a full validating grammar or AST.
// Detection is advisory: common SQL and conflicting clues remain uncertain.
export function analyzeStatement(sql){
 const tokens=tokenize(sql),word=(i,s)=>tokens[i]?.kind==='word'&&tokens[i].text.toUpperCase()===s;
 const evidence={sqlite:new Set(),oracle:new Set(),mysql:new Set(),postgresql:new Set(),sqlserver:new Set()};
 const add=(d,s)=>evidence[d].add(s);
 for(let i=0;i<tokens.length;i++){
  if(tokens[i].kind==='word'){
   const w=tokens[i].text.toUpperCase(),call=tokens[i+1]?.text==='('&&tokens[i-1]?.text!=='.';
   if((i===0&&['PRAGMA','VACUUM'].includes(w))||(call&&['SQLITE_VERSION','LAST_INSERT_ROWID'].includes(w)))add('sqlite',w);
   if((call&&['NVL','NVL2','TO_DATE'].includes(w))||['VARCHAR2','CONNECT_BY_ROOT'].includes(w)||word(i,'MINUS')&&word(i+1,'SELECT')||word(i,'FROM')&&word(i+1,'DUAL'))add('oracle',w);
   if(w==='AUTO_INCREMENT'||word(i,'ON')&&word(i+1,'DUPLICATE')&&word(i+2,'KEY')||word(i,'INSERT')&&word(i+1,'IGNORE'))add('mysql',w);
  }
 }
 if(oracleAdvancedClues(tokens))add('oracle','bounded advanced syntax');
 if(sqlserverClues(tokens))add('sqlserver','T-SQL syntax');
 if(postgresClues(tokens))add('postgresql','PostgreSQL syntax');
 if(mysqlClues(tokens)&&(!postgresClues(tokens)||mysqlClues(tokens.map(t=>t.kind==='word'&&['NOW','CHAR_LENGTH','CHARACTER_LENGTH'].includes(t.text.toUpperCase())?{...t,text:'shared_fn'}:t))))add('mysql','MySQL syntax');
 const candidates=Object.entries(evidence).filter(([,s])=>s.size).map(([dialect,s])=>({dialect,evidence:[...s]}));
 const command=tokens[0]?.kind==='word'?tokens[0].text.toUpperCase():null;
 return {command,tokens,candidates,dialect:candidates.length===1?candidates[0].dialect:'unknown',confidence:candidates.length===1?'suggested':candidates.length?'ambiguous':'undetermined'};
}
export function compatibilityLevel(plan){
 if(plan.kind==='native'||plan.kind==='translated')return plan.kind;
 if(['rebuild','replace-view','truncate','emulated-function','merge','hierarchy'].includes(plan.kind))return 'emulated';
 if(['plsql','sequence'].includes(plan.kind))return 'educational';
 if(['partial','educational','unsupported'].includes(plan.kind))return plan.kind;
 throw new DialectError('Unknown compatibility plan.');
}
// Retain the proven Oracle Auto fallback until additional adapters pass acceptance.
export function planSql(original,{dialect='auto',...context}={}){
 if(dialect==='auto'){const t=tokenize(original);if(oracleAdvancedClues(t)&&!sqlserverClues(t)&&!postgresClues(t)&&!mysqlClues(t)){const advanced=planOracleAdvanced(original,{dialect,...context});if(advanced)return advanced;}if(sqlserverClues(t)){const info=analyzeStatement(original);if(info.candidates.some(x=>x.dialect!=='sqlserver'))throw new DialectError('Mixed dialect clues. Select the intended dialect explicitly.');return sqlServerToSQLite(original);}if(postgresClues(t)){const info=analyzeStatement(original);if(info.candidates.some(x=>x.dialect!=='postgresql'))throw new DialectError('Mixed dialect clues. Select the intended dialect explicitly.');return postgresToSQLite(original);}if(mysqlClues(t)){const analysis=analyzeStatement(original);if(analysis.candidates.some(x=>x.dialect!=='mysql'&&!(x.dialect==='oracle'&&x.evidence.every(v=>v==='FROM'))))throw new DialectError('Mixed dialect clues. Select the intended dialect explicitly.');return mysqlToSQLite(original);}return oracleToSQLite(original,{dialect,...context});}
 return adapter(dialect).toSQLite(original,{dialect,...context});
}
export function planOracle(original){return adapter('oracle').fromSQLite(original)}
export function applyPlan(db,plan,context){return adapter('oracle').apply(db,plan,context)}
// Conversion never executes; external pairs use a bounded portability gate.
export function planConversion(original,{from='auto',to='sqlite',strict=false,...context}={}){
 if(from!=='auto')adapter(from);
 const target=adapter(to);
 if(from==='auto'&&(to!=='sqlite'||strict)){
  const info=analyzeStatement(original);if(info.confidence==='ambiguous')throw new DialectError('Mixed dialect clues. Select the source dialect explicitly.');
  if(info.dialect!=='unknown')from=info.dialect;else if(strict)throw new DialectError('Source dialect is uncertain. Select the source explicitly.');else from='sqlite';
 }
 if(from===to)return {...native(original),report:{from,to,level:'native',route:[from]}};
 if(from==='auto'||!strict&&(from==='sqlite'||to==='sqlite')){const p=to==='sqlite'?planSql(original,{dialect:from,...context}):target.fromSQLite(original,context);return {...p,report:{from,to,level:p.kind==='native'?'native':p.kind==='translated'?'partial':compatibilityLevel(p),route:[from,to]}};}
 return crossConvert(original,{from,to,source:adapter(from),target,context});
}
