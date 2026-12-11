import test from 'node:test';
import assert from 'node:assert/strict';
import {mkdtempSync, mkdirSync, symlinkSync, realpathSync, rmSync, readFileSync} from 'node:fs';
import {tmpdir} from 'node:os';
import {join, dirname} from 'node:path';
import {createCanonicalTestTemp, prepareCiTemp} from '../scripts/prepare-ci-temp.mjs';

test('CI fixture temp root resolves aliases before creating isolated directories',()=>{
 const root=mkdtempSync(join(realpathSync.native(tmpdir()),'stl-ci-temp-test-'));
 try {
  const actual=join(root,'actual'), alias=join(root,'alias');
  mkdirSync(actual);symlinkSync(actual,alias,process.platform==='win32'?'junction':'dir');
  const a=createCanonicalTestTemp(alias),b=createCanonicalTestTemp(alias);
  assert.equal(dirname(a),realpathSync.native(actual));assert.equal(a,realpathSync.native(a));assert.notEqual(a,b);
 }finally{rmSync(root,{recursive:true,force:true});}
});
test('both hosted build workflows prepare canonical temp before executing all tests',()=>{
 for(const name of ['installer-safety.yml','release-preparation.yml']){
  const workflow=readFileSync(new URL('../.github/workflows/'+name,import.meta.url),'utf8');
  assert.match(workflow,/run: node scripts\/prepare-ci-temp\.mjs\s+- run: npm ci --ignore-scripts --engine-strict --no-audit --no-fund --registry=https:\/\/registry\.npmjs\.org\/\s+- run: npm test/);
 }
 assert.throws(()=>prepareCiTemp({}),/Only the hosted Windows build job/);
 assert.throws(()=>prepareCiTemp({GITHUB_ACTIONS:'true',RUNNER_ENVIRONMENT:'self-hosted',RUNNER_OS:'Windows',GITHUB_ENV:'unused'}),/Only the hosted Windows build job/);
});

test('hosted workflows use Node 24-native first-party action releases',()=>{
 for(const name of ['installer-safety.yml','release-preparation.yml']){
  const workflow=readFileSync(new URL('../.github/workflows/'+name,import.meta.url),'utf8');
  for(const [action,major] of [['checkout',6],['setup-node',6],['upload-artifact',6]]){
   assert.ok(workflow.includes(`uses: actions/${action}@v${major}`));
  }
  assert.doesNotMatch(workflow,/uses: actions\/(checkout|setup-node|upload-artifact|download-artifact)@v4\b/);
  assert.match(workflow,/node-version: '24'\s+package-manager-cache: false/);
  if(name==='installer-safety.yml')assert.match(workflow,/uses: actions\/download-artifact@v7/);
 }
});
