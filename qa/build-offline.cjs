// Rebuild the exact byte manifest after any offline application asset changes.
const fs=require('node:fs'),path=require('node:path'),crypto=require('node:crypto');
const root=path.join(__dirname,'..'),sw=path.join(root,'sw.js'),original=fs.readFileSync(sw,'utf8');
const old=JSON.parse(original.match(/const ASSET_HASHES=(\{.*?\});\r?\n/)[1]);
const version=fs.readFileSync(path.join(root,'index.html'),'utf8').match(/<meta name="classroom-version" content="([^"]+)"/)[1];
const sha=b=>crypto.createHash('sha256').update(b).digest('hex');
const keys=[...new Set([...Object.keys(old),'./universal-compat.mjs','./oracle-functions.mjs','./mysql-compat.mjs','./postgresql-compat.mjs','./sqlserver-compat.mjs','./cross-dialect.mjs','./oracle-advanced.mjs','./plsql-education.mjs','./universal-sdk.mjs'])].sort();
const hashes=Object.fromEntries(keys.map(k=>[k,sha(fs.readFileSync(path.join(root,k==='./'?'index.html':k.slice(2))))]));
const manifest=JSON.stringify(hashes),header='const VERSION='+JSON.stringify(version)+';const CACHE='+JSON.stringify('sql-classroom-'+version+'-'+sha(manifest).slice(0,12))+';const ASSET_HASHES='+manifest+';';
const updated=original.replace(/^const VERSION=.*?;\r?\n/,header+'\n');
if(!/^const VERSION=/.test(original))throw Error('Invalid service worker header');
if(process.argv.includes('--check')){if(updated!==original)throw Error('Offline assets or manifest changed. Run node qa/build-offline.cjs.');}
else fs.writeFileSync(sw,updated);
console.log('Built '+keys.length+' exact offline hashes: '+version);
