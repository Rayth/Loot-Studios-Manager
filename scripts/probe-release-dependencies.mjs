// Resolution experiment only. No lifecycle scripts or candidate code execution.
// The original project files and installed node_modules are never modified.
import {spawnSync} from 'node:child_process';
import {mkdirSync,mkdtempSync,readFileSync,writeFileSync,copyFileSync} from 'node:fs';
import {dirname,join,resolve} from 'node:path';
import {fileURLToPath} from 'node:url';
import {createHash} from 'node:crypto';
/** Accept npm's scalar or singleton array JSON output, fail closed on ambiguity.
 * @param {string} stdout
 * @returns {string|null}
 */
export function parseStableVersion(stdout){
 const value=parse(stdout);
 const version=Array.isArray(value)&&value.length===1?value[0]:value;
 return typeof version==='string'&&/^\d+\.\d+\.\d+$/.test(version)?version:null;
}
function main(){
const root=dirname(dirname(fileURLToPath(import.meta.url)));
const npmCli=process.env.npm_execpath;
if(!npmCli)throw Error('Run through npm run probe:release-dependencies');
const original=['package.json','package-lock.json'];
const hash=path=>createHash('sha256').update(readFileSync(path)).digest('hex');
const before=original.map(name=>hash(join(root,name)));
const parent=join(root,'stage6a-diagnostics');mkdirSync(parent,{recursive:true});
const output=mkdtempSync(join(parent,'dependency-probe-'));
function run(cwd,name,args){
 const r=spawnSync(process.execPath,[npmCli,...args],{cwd,encoding:'utf8',timeout:180000,maxBuffer:32*1024*1024,windowsHide:true});
 writeFileSync(join(cwd,name+'.txt'),r.stdout??'');writeFileSync(join(cwd,name+'.stderr.txt'),(r.stderr??'')+(r.error?'\n'+r.error.message:''));
 return {exitCode:r.status,error:r.error?.code??null,stdout:r.stdout??''};
}
const stable=run(output,'latest-stable',['view','electron-builder','dist-tags.latest','--json']);
const stableVersion=stable.exitCode===0&&!stable.error?parseStableVersion(stable.stdout):null;
const candidates=[{name:'stable',version:stableVersion},{name:'alpha',version:'27.0.0-alpha.17'}];
const results=[];
for(const {name,version} of candidates){
 if(typeof version!=='string'||(name==='stable'?!/^\d+\.\d+\.\d+$/.test(version):version!=='27.0.0-alpha.17')){results.push({name,status:'unresolved'});continue;}
 const cwd=join(output,name);mkdirSync(cwd);
 for(const file of original)copyFileSync(join(root,file),join(cwd,file));
 const manifest=JSON.parse(readFileSync(join(cwd,'package.json'),'utf8'));
 manifest.devDependencies['electron-builder']=version;
 writeFileSync(join(cwd,'package.json'),JSON.stringify(manifest,null,2)+'\n');
 console.log('Resolving',name,version,'without installing or running dependencies');
 const install=run(cwd,'resolution',['install','--package-lock-only','--ignore-scripts','--no-audit','--no-fund']);
 if(install.exitCode!==0||install.error){results.push({name,version,status:'resolution-failed',exitCode:install.exitCode});continue;}
 const audit=run(cwd,'audit',['audit','--package-lock-only','--include=dev','--audit-level=moderate','--json']);
 const report=parse(audit.stdout),v=report?.metadata?.vulnerabilities;
 const clean=audit.exitCode===0&&!audit.error&&!report?.error&&v&&['moderate','high','critical'].every(k=>v[k]===0);
 results.push({name,version,status:clean?'audit-clean-candidate':'audit-not-clean',auditExitCode:audit.exitCode,vulnerabilities:v??null});
}
const unchanged=original.every((name,i)=>hash(join(root,name))===before[i]);
writeFileSync(join(output,'summary.json'),JSON.stringify({version:'1.0.19',originalFilesUnchanged:unchanged,results,notice:'Resolution evidence only. No runtime or native build validation. Do not promote candidate automatically.'},null,2)+'\n');
console.log('Dependency evidence:',output);console.log(JSON.stringify(results,null,2));
if(!unchanged||!results.some(r=>r.status==='audit-clean-candidate'))process.exitCode=1;
}
/** @param {string} s */
function parse(s){try{return JSON.parse(s)}catch{return null}}
if(process.argv[1]&&resolve(fileURLToPath(import.meta.url))===resolve(process.argv[1]))main();
