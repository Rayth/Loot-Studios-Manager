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

import {directCompiler,parseBuildArgs,withNativeCompiler,smokeArguments} from '../scripts/build-win.mjs';
test('native NSIS backport selects Bin compiler and explicit NSISDIR without passing arguments through cmd',()=>{
 const bundle=join('cache with spaces','nsis@1.2.1','nsis-bundle-3.12-abc12');
 assert.deepEqual(directCompiler(bundle,'1.2.1',undefined,{}),{path:join(bundle,'windows','Bin','makensis.exe'),env:{NSISDIR:join(bundle,'windows')}});
 for(const v of [undefined,'0.0.0','1.2.0','latest'])assert.throws(()=>directCompiler(bundle,v,undefined,{}),/Unreviewed/);
 assert.throws(()=>directCompiler(bundle,'1.2.1',{},{}),/Unreviewed/);
 for(const key of nsisOverrides)assert.throws(()=>directCompiler(bundle,'1.2.1',undefined,{[key]:'override'}),/Unreviewed/);
});
test('native compiler backport is scoped to one build and restores the original resolver on success and failure',async()=>{
 const original=async()=>({path:'makensis.cmd'});const plugins=()=>('plugins');const elevate=()=>('elevate');
 const module={getMakeNsisPath:original,getNsisPluginsPath:plugins,getNsisElevatePath:elevate};
 const bundle=join('cache','bundle');
 await withNativeCompiler(module,bundle,async()=>{assert.notEqual(module.getMakeNsisPath,original);assert.deepEqual(await module.getMakeNsisPath('1.2.1'),directCompiler(bundle,'1.2.1'));assert.equal(module.getNsisPluginsPath,plugins);assert.equal(module.getNsisElevatePath,elevate);});
 assert.equal(module.getMakeNsisPath,original);
 await assert.rejects(withNativeCompiler(module,bundle,async()=>{throw Error('compile failed');}),/compile failed/);assert.equal(module.getMakeNsisPath,original);
 await assert.rejects(withNativeCompiler(Object.freeze(module),bundle,async()=>{assert.fail('must not run');}),/incompatible/);
});
test('Windows build wrapper permits only x64 installer or directory builds without publishing',()=>{
 for(const target of ['nsis','dir'])assert.equal(parseBuildArgs(['--win',target,'--x64','--publish','never']),target);
 for(const args of [[],['--win','nsis','--x64','--publish','always'],['--win','portable','--x64','--publish','never'],['--win','nsis','--arm64','--publish','never'],['--win','nsis','--x64','--publish','never','--config']])assert.throws(()=>parseBuildArgs(args),/reviewed unsigned/);
 const pkg=read('package.json');for(const key of ['dist:win','pack:win'])assert.match(pkg.scripts[key],/node scripts\/build-win\.mjs --win (?:nsis|dir) --x64 --publish never/);
});

test('native preflight uses a quoted -XOutFile argument with spaces and refuses unsafe path text',()=>{
 const output=join('folder with spaces','quoted output setup.exe');
 assert.deepEqual(smokeArguments(output),['-WX','-INPUTCHARSET','UTF8',`-XOutFile "${output}"`,'-XName "Stage 6B quoted argument smoke test"','-']);
 assert.throws(()=>smokeArguments('bad"path'),/Unsafe/);assert.match(smokeArguments('path$test')[3],/path\$\$test/);
});
test('installer builds cannot succeed without using the reviewed native resolver',async()=>{
 const original=async()=>({path:'makensis.cmd'}),module={getMakeNsisPath:original};
 await assert.rejects(withNativeCompiler(module,'bundle',async()=>{}, {requireInvocation:true}),/did not use/);assert.equal(module.getMakeNsisPath,original);
 await withNativeCompiler(module,'bundle',async()=>{await module.getMakeNsisPath('1.2.1');},{requireInvocation:true});assert.equal(module.getMakeNsisPath,original);
});
