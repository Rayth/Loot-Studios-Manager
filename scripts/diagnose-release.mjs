// Diagnostic collection only: never installs packages, edits the lockfile,
// or publishes. Each run creates a new directory; prior evidence is retained.
import {spawnSync} from 'node:child_process';
import {mkdirSync,mkdtempSync,readFileSync,writeFileSync} from 'node:fs';
import {dirname,join,resolve} from 'node:path';
import {fileURLToPath} from 'node:url';
export const diagnosticCommands=[
 {name:'npm-audit',args:['audit','--include=dev','--audit-level=moderate','--json']},
 {name:'dependency-tree',args:['ls','electron','electron-builder','app-builder-lib','@electron/rebuild','node-gyp','tar','glob','minimatch','typescript','@types/node','--all','--json']},
 {name:'typecheck',args:['run','typecheck']},
 {name:'typecheck-tests',args:['run','typecheck:tests'],advisory:true}
];
/** @param {number|null} status @param {string} stdout */
export function auditIsClean(status,stdout){
 if(status!==0)return false;
 try{const doc=JSON.parse(stdout),v=doc.metadata?.vulnerabilities;return !doc.error&&!!v&&['moderate','high','critical'].every(k=>Number.isSafeInteger(v[k])&&v[k]===0);}catch{return false;}
}
/** @param {string} root @param {string} npmCli */
export function collectReleaseDiagnostics(root,npmCli){
 if(!npmCli)throw Error('Run this script through npm run diagnose:release.');
 const parent=join(root,'stage6a-diagnostics');mkdirSync(parent,{recursive:true});const output=mkdtempSync(join(parent,'run-'));
 const pkg=JSON.parse(readFileSync(join(root,'package.json'),'utf8')),lock=JSON.parse(readFileSync(join(root,'package-lock.json'),'utf8'));
 const results=[];
 for(const command of diagnosticCommands){
  const result=spawnSync(process.execPath,[npmCli,...command.args],{cwd:root,encoding:'utf8',timeout:120000,maxBuffer:32*1024*1024,windowsHide:true});
  const stdout=result.stdout??'',stderr=result.stderr??'';
  writeFileSync(join(output,command.name+(command.name.startsWith('typecheck')?'.txt':'.json')),stdout,{flag:'wx'});
  writeFileSync(join(output,command.name+'.stderr.txt'),stderr+(result.error?'\n'+result.error.message:''),{flag:'wx'});
  results.push({name:command.name,advisory:command.advisory===true,exitCode:result.status,signal:result.signal,error:result.error?.code??null,passed:!result.error&&(command.name==='npm-audit'?auditIsClean(result.status,stdout):result.status===0)});
 }
 const lockedDependencies=Object.entries(lock.packages??{}).filter(([p])=>/(?:^|\/)(?:electron|electron-builder|app-builder-lib|@electron\/rebuild|node-gyp|tar|glob|minimatch|typescript|@types\/node)$/.test(p)).map(([path,record])=>({path,version:record.version,dev:record.dev===true}));
 const summary={version:pkg.version,node:process.version,platform:process.platform,arch:process.arch,lockfileVersion:lock.lockfileVersion,lockedDependencies,results,passed:results.filter(r=>!r.advisory).every(r=>r.passed),allChecksPassed:results.every(r=>r.passed)};
 writeFileSync(join(output,'summary.json'),JSON.stringify(summary,null,2)+'\n',{flag:'wx'});return {output,summary};
}
if(process.argv[1]&&resolve(fileURLToPath(import.meta.url))===resolve(process.argv[1])){
 try{const {output,summary}=collectReleaseDiagnostics(dirname(dirname(fileURLToPath(import.meta.url))),process.env.npm_execpath??'');console.log('Release diagnostics:',output);for(const r of summary.results)console.log(`${r.name}: ${r.passed?'PASS':'NOT PASSED'}${r.advisory?' (advisory)':''} (exit ${r.exitCode})`);process.exitCode=summary.passed?0:1;}catch(e){console.error(e.message);process.exitCode=1;}
}
