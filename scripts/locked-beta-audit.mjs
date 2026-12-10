// Read-only npm registry audit of the exact checkout; no npm install, scripts,
// candidate promotion, signing or publication. Full installed audit still required.
import {spawnSync} from 'node:child_process';
import {mkdirSync,readFileSync,writeFileSync} from 'node:fs';
import {join,resolve,dirname} from 'node:path';
import {fileURLToPath} from 'node:url';
import {createHash} from 'node:crypto';
import {auditIsClean} from './diagnose-release.mjs';
import {assertLockedReleaseVersion} from './release-version.mjs';
const here=fileURLToPath(import.meta.url);
const digest=b=>createHash('sha256').update(b).digest('hex');
export function auditSummary({sourceCommit,version,before,after,status,stdout,failed=false}){
 if(!/^[a-f0-9]{40}$/.test(sourceCommit))throw Error('Invalid source identity.');
 const unchanged=before.package===after.package&&before.lock===after.lock;
 let vulnerabilities=null;try{vulnerabilities=JSON.parse(stdout).metadata?.vulnerabilities??null;}catch{}
 const clean=unchanged&&!failed&&auditIsClean(status,stdout);
 return {schemaVersion:1,sourceCommit,version,packageSha256:before.package,lockSha256:before.lock,originalFilesUnchanged:unchanged,auditExitCode:status,vulnerabilities,status:clean?'lockfile-audit-clean-native-acceptance-pending':'lockfile-audit-blocked',publicationAllowed:false};
}
function run(){
 const root=dirname(dirname(here));
 const sourceCommit=process.env.GITHUB_SHA??'';
 if(!/^[a-f0-9]{40}$/.test(sourceCommit)||!process.env.RUNNER_TEMP||process.env.RUNNER_ENVIRONMENT!=='github-hosted'||process.platform!=='win32')throw Error('Only hosted Windows audit workflow supported.');
 const output=join(process.env.RUNNER_TEMP,'beta-locked-audit');mkdirSync(output);
 const read=()=>({package:readFileSync(join(root,'package.json')),lock:readFileSync(join(root,'package-lock.json'))});
 const b=read(),before={package:digest(b.package),lock:digest(b.lock)};
 const version=assertLockedReleaseVersion(JSON.parse(b.package),JSON.parse(b.lock));
 // Resolve npm's JS entry point from the setup-node installation, without shell interpolation.
 const npmCli=join(dirname(process.execPath),'node_modules','npm','bin','npm-cli.js');
 const result=spawnSync(process.execPath,[npmCli,'audit','--package-lock-only','--include=dev','--audit-level=moderate','--json','--ignore-scripts'],{cwd:root,encoding:'utf8',timeout:180000,maxBuffer:32*1024*1024,windowsHide:true});
 const stdout=result.stdout??'';
 writeFileSync(join(output,'npm-audit.json'),stdout,{flag:'wx'});
 writeFileSync(join(output,'npm-audit.stderr.txt'),(result.stderr??'')+(result.error?'\n'+result.error.message:''),{flag:'wx'});
 const a=read(),after={package:digest(a.package),lock:digest(a.lock)};
 const summary=auditSummary({sourceCommit,version,before,after,status:result.status,stdout,failed:!!result.error});
 writeFileSync(join(output,'summary.json'),JSON.stringify({...summary,node:process.version,platform:process.platform,arch:process.arch},null,2)+'\n',{flag:'wx'});
 console.log(JSON.stringify(summary,null,2));
 if(summary.status!=='lockfile-audit-clean-native-acceptance-pending')process.exitCode=1;
}
if(process.argv[1]&&resolve(process.argv[1])===resolve(here))run();
