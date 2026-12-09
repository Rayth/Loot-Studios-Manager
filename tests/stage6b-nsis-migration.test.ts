import test from 'node:test';
import assert from 'node:assert/strict';
import {readFileSync} from 'node:fs';
import {mkdtemp,mkdir,writeFile,rm} from 'node:fs/promises';
import {join} from 'node:path';
import {tmpdir} from 'node:os';
import {assertNsisConfiguration,validateCachedNsis,nsisToolset,nsisOverrides} from '../scripts/nsis-toolset.mjs';
import {assertCompilerVersion} from '../scripts/collect-nsis-evidence.mjs';
import {payloadPolicy,renderPayloadInclude} from '../scripts/installer-payload.mjs';
const read=(p:string)=>JSON.parse(readFileSync(new URL('../'+p,import.meta.url),'utf8'));
test('modern NSIS pin is supported by exact locked builder and refuses legacy/custom toolsets',()=>{
 const pkg=read('package.json'),lock=read('package-lock.json');assert.doesNotThrow(()=>assertNsisConfiguration(pkg,lock,{}));
 for(const nsis of [undefined,'0.0.0','latest','1.2.0'])assert.throws(()=>assertNsisConfiguration({...pkg,build:{...pkg.build,toolsets:{nsis}}},lock,{}),/Unreviewed/);
 for(const key of nsisOverrides)assert.throws(()=>assertNsisConfiguration(pkg,lock,{[key]:'test'}),/override refused/);
 assert.throws(()=>assertNsisConfiguration({...pkg,build:{...pkg.build,nsis:{...pkg.build.nsis,customNsisBinary:{url:'test'}}}},lock,{}),/override refused/);
 assert.throws(()=>assertNsisConfiguration(pkg,{packages:{}},{}),/Unreviewed/);
});
test('modern NSIS cache cannot substitute arbitrary archive bytes',async()=>{
 const dir=await mkdtemp(join(tmpdir(),'stl-modern-nsis-'));try{
 const parent=join(dir,nsisToolset.label);await mkdir(parent);await writeFile(join(parent,nsisToolset.archive),'not the pinned archive');await assert.rejects(validateCachedNsis(dir),/archive SHA-256 mismatch/);
 }finally{await rm(dir,{recursive:true,force:true});}
});
test('collector rejects legacy or unreviewed compiler version',()=>{
 for(const version of ['v3.12','v3.12-foo','3.12'])assert.doesNotThrow(()=>assertCompilerVersion(version));
 for(const version of ['v3.04','v3.11','v3.13','v3.120',''])assert.throws(()=>assertCompilerVersion(version),/Unexpected NSIS compiler version/);
});
test('upgrade compatibility permits only exact historical notice, not other legal directory files',()=>{
 const modern='resources/legal/nsis/NSIS-3.12-COPYING.txt',legacy='resources/legal/nsis/NSIS-3.04-COPYING.txt';const policy=payloadPolicy([modern]);assert.ok(policy.files.includes(modern));assert.ok(policy.files.includes(legacy));assert.ok(!policy.files.includes('resources/legal/nsis/other.txt'));assert.match(renderPayloadInclude(policy),/NSIS-3\.04-COPYING\.txt/);assert.throws(()=>payloadPolicy([modern,'resources/legal/nsis/model.stl']),/Unexpected installer payload/);
});
