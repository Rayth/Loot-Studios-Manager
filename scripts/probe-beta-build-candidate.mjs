// Diagnostic-only resolution of a narrowly scoped major-version override.
// Never modifies the working package/lock, installs dependencies, or builds.
import {createHash} from 'node:crypto';
import {isDeepStrictEqual} from 'node:util';
import {spawnSync} from 'node:child_process';
import {mkdirSync,readFileSync,writeFileSync} from 'node:fs';
import {dirname,join,resolve,relative,isAbsolute} from 'node:path';
import {fileURLToPath} from 'node:url';
import {auditIsClean} from './diagnose-release.mjs';
import {assertLockedReleaseVersion} from './release-version.mjs';

const here=fileURLToPath(import.meta.url);
export const candidatePins=Object.freeze({builder:'27.0.0-alpha.17',rebuild:'4.2.1',gyp:'13.2.0',electron:'45.6.1',typescript:'5.9.3',nodeTypes:'24.19.4'});
const sha=b=>createHash('sha256').update(b).digest('hex');
const normalizedSha=b=>sha(b.toString('utf8').replaceAll('\r\n','\n'));
const baselineHashes=Object.freeze({package:'2ad9589872fe3f7dd8ee19e7f135dddaf28fc8cbe599abde5fafb0b766af5712',lock:'08c9aabed5d1dade32cc53757b7ec70b66fd349c95fe783d626377ace97993d0'});
const exactRegistry='https://registry.npmjs.org/';
const lockNames=['electron','electron-builder','app-builder-lib','@electron/rebuild','node-gyp','tar','glob','minimatch','typescript','@types/node'];
const hasNonempty=(o,k)=>o[k]&&Object.keys(o[k]).length>0;
const entries=(lock,name)=>Object.entries(lock.packages??{}).filter(([p])=>p===`node_modules/${name}`||p.endsWith(`/node_modules/${name}`));
export function candidateManifest(pkg,lock){
 assertLockedReleaseVersion(pkg,lock);
 if(['dependencies','optionalDependencies','peerDependencies','overrides','workspaces'].some(k=>hasNonempty(pkg,k))||lock.packages?.['node_modules/electron-builder']?.version!=='26.18.0'||lock.packages?.['node_modules/@electron/rebuild']?.version!==candidatePins.rebuild||lock.packages?.['node_modules/node-gyp']?.version!=='12.4.0')throw Error('Unexpected baseline dependency structure; refresh audit before experiment.');
 const exact={'electron':candidatePins.electron,'typescript':candidatePins.typescript,'@types/node':candidatePins.nodeTypes};
 if(Object.keys(pkg.devDependencies??{}).sort().join(',')!=='@types/node,electron,electron-builder,typescript'||Object.entries(exact).some(([name,v])=>lock.packages?.[`node_modules/${name}`]?.version!==v))throw Error('Unexpected runtime or compiler pin.');
 const candidate=structuredClone(pkg);
 candidate.devDependencies={...exact,'electron-builder':candidatePins.builder};
 candidate.overrides={[`@electron/rebuild@${candidatePins.rebuild}`]:{'node-gyp':candidatePins.gyp}};
 return candidate;
}
export function verifyCandidateLock(pkg,baseline,candidate,lock){
 assertLockedReleaseVersion(candidate,lock);
 if(lock.lockfileVersion!==3||!lock.packages||Object.keys(lock.packages).length<2)throw Error('Invalid candidate lockfile.');
 if(!isDeepStrictEqual(candidateManifest(pkg,baseline),candidate))throw Error('Unexpected candidate manifest.');
 const root=lock.packages[''];
 if(['dependencies','optionalDependencies','peerDependencies','workspaces'].some(k=>hasNonempty(root,k))||Object.keys(root.devDependencies??{}).length!==4||Object.entries(candidate.devDependencies).some(([k,v])=>root.devDependencies?.[k]!==v))throw Error('Candidate root dependency declaration mismatch.');
 for(const [path,r] of Object.entries(lock.packages)){
  if(!path)continue;
  if(!path.startsWith('node_modules/')||path.split('/').some(p=>p==='.'||p==='..'||!p)||r.dev!==true||r.link||typeof r.version!=='string'||typeof r.resolved!=='string'||!r.resolved.startsWith(exactRegistry)||!/^sha512-[A-Za-z0-9+/]+={0,2}$/.test(r.integrity??''))throw Error(`Unreviewed candidate lock entry: ${path}`);
  const url=new URL(r.resolved);if(url.origin!=='https://registry.npmjs.org'||url.username||url.password||url.search||url.hash)throw Error(`Unreviewed registry URL: ${path}`);
 }
 for(const [name,expected] of Object.entries({'electron':candidatePins.electron,'typescript':candidatePins.typescript,'@types/node':candidatePins.nodeTypes,'electron-builder':candidatePins.builder,'app-builder-lib':candidatePins.builder,'@electron/rebuild':candidatePins.rebuild,'node-gyp':candidatePins.gyp})){
  const found=entries(lock,name);
  if(!found.length||found.some(([,r])=>r.version!==expected))throw Error(`Candidate did not resolve exact ${name}@${expected}.`);
 }
 // Do not silently substitute runtime distribution or compiler package bytes.
 for(const name of ['electron','typescript','@types/node']){
  const key=`node_modules/${name}`,a=baseline.packages[key],b=lock.packages[key];
  if(!b||['version','resolved','integrity'].some(k=>a[k]!==b[k]))throw Error(`Changed locked identity: ${name}`);
 }
 return lockNames.flatMap(name=>entries(lock,name).map(([path,r])=>({name,path,version:r.version,dev:r.dev===true,integrity:r.integrity})));
}
const readInputs=root=>({package:readFileSync(join(root,'package.json')),lock:readFileSync(join(root,'package-lock.json'))});
const hashes=inputs=>({package:sha(inputs.package),lock:sha(inputs.lock)});
const equal=(a,b)=>a.package===b.package&&a.lock===b.lock;
const json=(path,data)=>writeFileSync(path,JSON.stringify(data,null,2)+'\n',{flag:'wx'});
export function runCandidateExperiment({root,output,npmCli,sourceCommit,invoke=spawnSync}){
 if(!/^[a-f0-9]{40}$/.test(sourceCommit))throw Error('Invalid source identity.');
 const rel=relative(resolve(root),resolve(output));
 if(rel===''||(!isAbsolute(rel)&&rel!=='..'&&!rel.startsWith('..\\')&&!rel.startsWith('../')))throw Error('Experiment output must be outside checkout.');
 const original=readInputs(root),before=hashes(original);
 if(normalizedSha(original.package)!==baselineHashes.package||normalizedSha(original.lock)!==baselineHashes.lock)throw Error('Baseline differs from accepted locked audit; refresh audit before experiment.');
 mkdirSync(output);const cwd=join(output,'candidate');mkdirSync(cwd);
 const pkg=JSON.parse(original.package),baseline=JSON.parse(original.lock);
 const candidate=candidateManifest(pkg,baseline);
 json(join(cwd,'package.json'),candidate);
 writeFileSync(join(cwd,'package-lock.json'),original.lock,{flag:'wx'});
 const summary={schemaVersion:1,sourceCommit,version:pkg.version,pins:candidatePins,baselinePackageSha256:before.package,baselineLockSha256:before.lock,status:'candidate-not-accepted',publicationAllowed:false,promotionAllowed:false,originalFilesUnchanged:false,node:process.version,platform:process.platform,arch:process.arch,results:[],dependencies:[],nativeBuildPerformed:false,limitations:['Cross-major node-gyp override is experimental and outside the declared Electron Rebuild range.','Electron-builder 27 prerelease changes installer internals; existing reviewed Windows build hooks are not compatible as written.','No package installation, dependency execution, native build, runtime identity verification or release approval.']};
 const run=(name,args)=>{
  const result=invoke(process.execPath,[npmCli,...args],{cwd,encoding:'utf8',timeout:240000,maxBuffer:32*1024*1024,windowsHide:true});
  writeFileSync(join(output,name+'.json'),result.stdout??'',{flag:'wx'});
  writeFileSync(join(output,name+'.stderr.txt'),(result.stderr??'')+(result.error?'\n'+result.error.message:''),{flag:'wx'});
  summary.results.push({name,exitCode:result.status,error:result.error?.message??null});
  return result;
 };
 try{
  const resolution=run('resolution',['install','--package-lock-only','--ignore-scripts','--no-audit','--no-fund','--engine-strict','--registry='+exactRegistry,'--json']);
  if(resolution.status!==0||resolution.error)throw Error('Candidate resolution failed.');
  const resolved=readInputs(cwd),resolvedHashes=hashes(resolved);
  const actual=JSON.parse(resolved.package);
  summary.dependencies=verifyCandidateLock(pkg,baseline,actual,JSON.parse(resolved.lock));
  summary.candidatePackageSha256=resolvedHashes.package;summary.candidateLockSha256=resolvedHashes.lock;
  const audit=run('audit',['audit','--package-lock-only','--ignore-scripts','--include=dev','--audit-level=moderate','--registry='+exactRegistry,'--json']);
  if(!equal(resolvedHashes,hashes(readInputs(cwd))))throw Error('Audit modified the candidate input files.');
  try{summary.vulnerabilities=JSON.parse(audit.stdout??'').metadata?.vulnerabilities??null;}catch{summary.vulnerabilities=null;}
  if(audit.error||!auditIsClean(audit.status,audit.stdout??''))throw Error('Candidate audit is not clean.');
  summary.status='audit-clean-experiment-native-migration-required';
 }catch(error){summary.error=error instanceof Error?error.message:String(error);}
 finally{
  summary.originalFilesUnchanged=equal(before,hashes(readInputs(root)));
  if(!summary.originalFilesUnchanged){summary.status='candidate-not-accepted';summary.error='Original package or lock changed.';}
  json(join(output,'summary.json'),summary);
 }
 return summary;
}
function main(){
 if(!process.env.RUNNER_TEMP||process.env.RUNNER_ENVIRONMENT!=='github-hosted'||process.platform!=='win32')throw Error('Hosted Windows experiment only.');
 const root=dirname(dirname(here));
 const npmCli=join(dirname(process.execPath),'node_modules','npm','bin','npm-cli.js');
 const summary=runCandidateExperiment({root,output:join(process.env.RUNNER_TEMP,'beta-build-candidate'),npmCli,sourceCommit:process.env.GITHUB_SHA??''});
 console.log(JSON.stringify(summary,null,2));
 if(summary.status!=='audit-clean-experiment-native-migration-required')process.exitCode=1;
}
if(process.argv[1]&&resolve(process.argv[1])===resolve(here))main();
