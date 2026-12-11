import test from 'node:test';
import assert from 'node:assert/strict';
import {readFileSync,writeFileSync,mkdirSync,mkdtempSync,rmSync} from 'node:fs';
import {tmpdir} from 'node:os';
import {join} from 'node:path';
import {candidateManifest,verifyCandidateLock,runCandidateExperiment,candidatePins} from '../scripts/probe-beta-build-candidate.mjs';
const read=(p:string)=>readFileSync(new URL('../'+p,import.meta.url));
const pkg=JSON.parse(read('tests/fixtures/beta-native-baseline/package.json').toString()),baseline=JSON.parse(read('tests/fixtures/beta-native-baseline/package-lock.json').toString());
function fixture(){
 const manifest=candidateManifest(pkg,baseline),lock=structuredClone(baseline);
 lock.packages[''].devDependencies={...manifest.devDependencies};
 for(const [name,version] of Object.entries({'electron-builder':candidatePins.builder,'app-builder-lib':candidatePins.builder,'node-gyp':candidatePins.gyp}))lock.packages['node_modules/'+name].version=version;
 // This synthetic lock is used only for identity-contract tests, never for installation or actual audit claims.
 return {manifest,lock};
}
test('candidate is restricted to disposable pinned builder and scoped node-gyp experiment',()=>{
 const before=JSON.stringify(pkg),candidate=candidateManifest(pkg,baseline);
 assert.equal(JSON.stringify(pkg),before);
 assert.equal(candidate.devDependencies.electron,'45.6.1');assert.equal(candidate.devDependencies['electron-builder'],'27.0.0-alpha.17');
 assert.deepEqual(candidate.overrides,{'@electron/rebuild@4.2.1':{'node-gyp':'13.2.0'}});
 assert.deepEqual(candidate.build,pkg.build);assert.deepEqual(candidate.scripts,pkg.scripts);
 assert.throws(()=>candidateManifest({...pkg,overrides:{tar:'8.0.2'}},baseline),/Unexpected baseline/);
});
test('candidate identity checks reject unresolved override, changed Electron, unexpected registry or runtime dependency',()=>{
 const {manifest,lock}=fixture();assert.ok(verifyCandidateLock(pkg,baseline,manifest,lock).some(r=>r.name==='node-gyp'&&r.version==='13.2.0'));
 for(const mutate of [
  l=>{l.packages['node_modules/node-gyp'].version='12.4.0';},
  l=>{l.packages['node_modules/electron'].integrity='sha512-AAAA';},
  l=>{l.packages['node_modules/tar'].resolved='https://example.com/tar.tgz';},
  l=>{l.packages['node_modules/tar'].dev=false;},
  l=>{l.packages['node_modules/@electron/rebuild/node_modules/node-gyp']={...l.packages['node_modules/node-gyp'],version:'12.4.0'};}
 ]){const bad=structuredClone(lock);mutate(bad);assert.throws(()=>verifyCandidateLock(pkg,baseline,manifest,bad));}
});
test('isolated experiment retains successful and blocked audit evidence without modifying original package or lock',()=>{
 const temporary=mkdtempSync(join(tmpdir(),'stl-beta-probe-'));
 try{
  const root=join(temporary,'checkout');mkdirSync(root);for(const p of ['package.json','package-lock.json'])writeFileSync(join(root,p),read('tests/fixtures/beta-native-baseline/'+p));
  for(const mode of ['clean','blocked','resolution-failed','changed-candidate','bad-audit']){
   const output=join(temporary,mode),calls:string[]=[];
   const summary=runCandidateExperiment({root,output,npmCli:'mock-npm',sourceCommit:'a'.repeat(40),invoke:(_exe,args,opts)=>{
    const command=args[1];calls.push(command);assert.equal(opts.cwd,join(output,'candidate'));assert.ok(args.includes('--package-lock-only'));assert.ok(args.includes('--ignore-scripts'));
    if(command==='install'){
     assert.ok(args.includes('--engine-strict'));
     if(mode==='resolution-failed')return {status:1,stdout:'{}',stderr:'failed'};
     const {lock}=fixture();writeFileSync(join(opts.cwd,'package-lock.json'),JSON.stringify(lock));return {status:0,stdout:'{}',stderr:''};
    }
    assert.equal(command,'audit');assert.ok(args.includes('--include=dev'));assert.ok(args.includes('--audit-level=moderate'));
    if(mode==='changed-candidate')writeFileSync(join(opts.cwd,'package-lock.json'),'{}');
    return {status:mode==='blocked'?1:0,stdout:mode==='bad-audit'?'bad':JSON.stringify({metadata:{vulnerabilities:{moderate:0,high:mode==='blocked'?1:0,critical:0}}}),stderr:''};
   }});
   assert.equal(summary.status,mode==='clean'?'audit-clean-experiment-native-migration-required':'candidate-not-accepted');assert.equal(summary.originalFilesUnchanged,true);assert.equal(summary.publicationAllowed,false);assert.equal(summary.promotionAllowed,false);assert.deepEqual(calls,mode==='resolution-failed'?['install']:['install','audit']);
   assert.deepEqual(readFileSync(join(root,'package.json')),read('tests/fixtures/beta-native-baseline/package.json'));assert.deepEqual(readFileSync(join(root,'package-lock.json')),read('tests/fixtures/beta-native-baseline/package-lock.json'));
  }
  assert.throws(()=>runCandidateExperiment({root,output:join(root,'bad'),npmCli:'mock',sourceCommit:'a'.repeat(40)}),/outside checkout/);
 }finally{rmSync(temporary,{recursive:true,force:true});}
});
test('candidate workflow has no publication, install execution or build authority',()=>{
 const workflow=read('tests/fixtures/beta-native-baseline/beta-build-candidate.yml').toString();assert.match(workflow,/contents: read/);assert.match(workflow,/if: always\(\)/);assert.doesNotMatch(workflow,/contents: write|npm ci|dist:win|gh release create/);
 assert.match(read('.github/workflows/release-preparation.yml').toString(),/distribution-approved: 'false'/);
});
