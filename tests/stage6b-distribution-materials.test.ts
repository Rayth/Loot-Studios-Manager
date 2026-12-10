import test from 'node:test';
import assert from 'node:assert/strict';
import {mkdtemp,mkdir,readFile,writeFile,rm,realpath} from 'node:fs/promises';
import {tmpdir} from 'node:os';
import {join,dirname} from 'node:path';
import {createHash} from 'node:crypto';
import {distributionPaths,thirdPartyPaths,distributionRows,prepareDistributionMaterials} from '../scripts/prepare-distribution-materials.mjs';
const hash=(b:Buffer)=>createHash('sha256').update(b).digest('hex');
const version='1.0.20',sourceCommit='b'.repeat(40),name=`STL-Library-Manager-${version}-Windows-x64-Setup.exe`;
const fixture=(path:string)=>{const bytes=Buffer.from(path);return {path,size:bytes.length,sha256:hash(bytes)};};
const report=()=>({schemaVersion:1,version,installer:fixture(name),files:distributionPaths.map(fixture),thirdPartyNotices:thirdPartyPaths.map(fixture)});
test('distribution evidence requires each exact source and notice, rejects missing or ambiguous rows',()=>{
 const r=report();assert.equal(distributionRows(r).length,14);assert.equal(thirdPartyPaths.length,12);
 for(const path of distributionPaths){assert.throws(()=>distributionRows({...r,files:r.files.filter(f=>f.path!==path)}),/Missing/);}
 assert.throws(()=>distributionRows({...r,files:[...r.files,{...r.files[0],path:r.files[0].path.toLowerCase()}]}),/Ambiguous/);
 assert.throws(()=>distributionRows({...r,thirdPartyNotices:r.thirdPartyNotices.slice(1)}),/Unexpected/);
 assert.throws(()=>distributionRows({...r,thirdPartyNotices:r.thirdPartyNotices.map((f,i)=>i===0?{...f,sha256:'0'.repeat(64)}:f)}),/mismatch/);
});
async function withFixture(fn:(root:string)=>Promise<void>,candidateVersion=version){const root=await realpath(await mkdtemp(join(tmpdir(),'stl-materials-')));const candidateName=`STL-Library-Manager-${candidateVersion}-Windows-x64-Setup.exe`;try{await mkdir(join(root,'release','evidence'),{recursive:true});await writeFile(join(root,'package.json'),JSON.stringify({version:candidateVersion}));await writeFile(join(root,'release',candidateName),candidateName);for(const path of distributionPaths){const target=join(root,'release','win-unpacked',...path.split('/'));await mkdir(dirname(target),{recursive:true});await writeFile(target,path);}await writeFile(join(root,'release','evidence','production-files.json'),JSON.stringify({...report(),version:candidateVersion,installer:fixture(candidateName)}));await fn(root);}finally{await rm(root,{recursive:true,force:true});}}
test('distribution preparation copies exact files and binds manifest to installer and source commit',()=>withFixture(async root=>{
 const result=await prepareDistributionMaterials({projectRoot:root,sourceCommit});assert.equal(result.sourceCommit,sourceCommit);assert.equal(result.installer.sha256,fixture(name).sha256);assert.equal(result.status,'verified-materials-not-release-approval');
 for(const path of distributionPaths)assert.equal(await readFile(join(root,'release','distribution-materials',...path.split('/')),'utf8'),path);
 assert.deepEqual(JSON.parse(await readFile(join(root,'release','evidence','distribution-materials.json'),'utf8')),result);
 await assert.rejects(prepareDistributionMaterials({projectRoot:root,sourceCommit}),/EEXIST/);
}));
test('distribution preparation refuses changed installer, changed legal resource and malformed source identity',()=>withFixture(async root=>{
 await assert.rejects(prepareDistributionMaterials({projectRoot:root,sourceCommit:'bad'}),/Invalid/);
 await writeFile(join(root,'release',name),'changed');await assert.rejects(prepareDistributionMaterials({projectRoot:root,sourceCommit}),/identity mismatch/);await writeFile(join(root,'release',name),name);
 await writeFile(join(root,'release','win-unpacked',...thirdPartyPaths[0].split('/')),'changed');await assert.rejects(prepareDistributionMaterials({projectRoot:root,sourceCommit}),/material mismatch/);
}));
test('manual installer safety workflow retains legal materials separately and never publishes',async()=>{const workflow=await readFile(new URL('../.github/workflows/installer-safety.yml',import.meta.url),'utf8');assert.match(workflow,/node scripts\/prepare-distribution-materials.mjs/);assert.match(workflow,/stage6b-distribution-materials-/);assert.doesNotMatch(workflow,/contents: write|gh release create|--publish always/);});

test('beta distribution binds exact prerelease filename and version and rejects stable-version substitution',()=>withFixture(async root=>{
 const version='1.0.21-beta.1',name=`STL-Library-Manager-${version}-Windows-x64-Setup.exe`;
 const result=await prepareDistributionMaterials({projectRoot:root,sourceCommit});assert.equal(result.version,version);assert.equal(result.installer.path,name);assert.equal(result.installer.sha256,fixture(name).sha256);
 await writeFile(join(root,'release','evidence','production-files.json'),JSON.stringify({...report(),version:'1.0.21',installer:fixture(name)}));
 await assert.rejects(prepareDistributionMaterials({projectRoot:root,sourceCommit}),/identity mismatch/);
},'1.0.21-beta.1'));
