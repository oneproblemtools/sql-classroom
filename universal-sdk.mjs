// Public, dependency-free planning SDK for browsers and Node ESM.
// Does not execute SQL, connect to servers, or change caller data.
import {DIALECT_CATALOG,DIALECTS,analyzeStatement,planSql,planConversion,compatibilityLevel,tokenize} from './universal-compat.mjs';
import {looksLikePLSQL} from './plsql-education.mjs';
export const SDK_VERSION='0.1.0';
export const catalog=DIALECT_CATALOG;
export const dialects=DIALECTS;
export const capabilities=Object.freeze({
 oracle:Object.freeze(['bounded DQL/DML/DDL','Oracle joins and functions','guarded MERGE/TRUNCATE/table rebuild','CONNECT BY LEVEL','guarded parent-child CONNECT BY','bounded PIVOT/UNPIVOT','session sequence education','anonymous PL/SQL education']),
 sqlite:Object.freeze(['native SQL planning']),
 mysql:Object.freeze(['bounded DQL/DML/DDL/TCL','selected MySQL functions']),
 postgresql:Object.freeze(['bounded DQL/DML/DDL/TCL','selected PostgreSQL functions']),
 sqlserver:Object.freeze(['bounded DQL/DML/DDL/TCL','selected T-SQL functions']),
 conversion:Object.freeze(['20 directed dialect pairs','strict portable subset','preview only'])
});
export function analyze(sql){try{const a=analyzeStatement(sql);if(!a.tokens.length)throw Error('Enter SQL first.');return {ok:true,command:a.command,dialect:a.dialect,confidence:a.confidence,candidates:a.candidates,tokenCount:a.tokens.length}}catch(e){return error(e)}}
const error=e=>({ok:false,status:'unsupported',message:String(e?.message||e),executed:false});
function one(sql,allowBlock=false){const t=tokenize(sql);if(!t.length||t.every(x=>x.text===';'))throw Error('Enter one SQL statement.');if(!(allowBlock&&looksLikePLSQL(t))&&t.some((x,i)=>x.text===';'&&i<t.length-1))throw Error('SDK accepts one SQL statement or one anonymous block.');}
export function plan(sql,{dialect='auto'}={}){
 try{one(sql,['auto','oracle'].includes(dialect));const p=planSql(sql,{dialect});const status=compatibilityLevel(p);return {ok:true,status,dialect:p.dialect||dialect,sql:p.sql,notes:[...p.notes],requiresRuntime:!['native','translated'].includes(p.kind),executed:false}}catch(e){return error(e)}
}
export function convert(sql,{from,to}={}){
 try{one(sql);if(!from||!to||from===to)throw Error('Choose two different source and target dialects.');const p=planConversion(sql,{from,to,strict:true});if(!['native','translated'].includes(p.kind))throw Error('The statement requires local runtime safeguards and is not portable.');return {ok:true,status:p.report?.level||compatibilityLevel(p),sql:p.sql,notes:[...p.notes],report:p.report,executed:false}}catch(e){return error(e)}
}
