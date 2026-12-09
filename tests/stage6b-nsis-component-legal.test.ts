import test from 'node:test';
import assert from 'node:assert/strict';
import {readFileSync} from 'node:fs';
import {createHash} from 'node:crypto';
import {notices,stdutilsSource,assertLegalBytes,verifyComponentLegal,assertNoElevationHelper} from '../scripts/nsis-component-legal.mjs';
import {payloadPolicy} from '../scripts/installer-payload.mjs';
const read=(p:string)=>readFileSync(new URL('../'+p,import.meta.url));
test('reviewed UAC and StdUtils upstream notice bytes are exact and unnormalised',()=>{
 for(const n of notices){const b=read('legal/nsis/'+n.name);assert.equal(assertLegalBytes(b,n),b);const altered=Buffer.from(b);altered[0]^=1;assert.throws(()=>assertLegalBytes(altered,n),/mismatch/);}
 assert.equal(stdutilsSource.size,972800);assert.equal(stdutilsSource.member,'Contrib\\StdUtils\\StdUtils.2018-10-27.Sources.tar');assert.throws(()=>assertLegalBytes(Buffer.alloc(1),stdutilsSource),/mismatch/);
});
test('production component legal verification rejects absent and altered materials',async()=>{
 const entries=[{path:'resources/legal/nsis/StdUtils.2018-10-27.Sources.tar',bytes:Buffer.from('source fixture')},...notices.map(n=>({path:'resources/legal/nsis/'+n.name,bytes:read('legal/nsis/'+n.name)}))];
 const map=new Map(entries.map(e=>[e.path,{size:e.bytes.length,sha256:createHash('sha256').update(e.bytes).digest('hex')}]));
 const must=(p:string)=>{const x=map.get(p);if(!x)throw Error('missing');return x;};const args={projectRoot:'fixture',must,materials:async()=>entries};assert.equal((await verifyComponentLegal(args)).length,5);
 for(const {path} of entries){const old=map.get(path)!;map.set(path,{...old,sha256:'0'.repeat(64)});await assert.rejects(verifyComponentLegal(args),/mismatch/);map.delete(path);await assert.rejects(verifyComponentLegal(args),/missing/);map.set(path,old);}
});
test('new packages exclude elevation helper while exact historical helper path remains upgrade-compatible',()=>{
 const p=JSON.parse(read('package.json').toString());assert.equal(p.build.nsis.packElevateHelper,false);assert.equal(p.build.nsis.perMachine,false);assert.equal(p.build.nsis.allowElevation,false);assertNoElevationHelper([{path:'resources/app.asar'}]);assert.throws(()=>assertNoElevationHelper([{path:'resources/ELEVATE.exe'}]),/Unexpected/);
 const policy=payloadPolicy(['resources/app.asar']);assert.ok(policy.files.includes('resources/elevate.exe'));assert.ok(!policy.files.includes('resources/unknown.exe'));
});
test('component legal resources are placed before allowlist generation and independently verified',()=>{
 const s=read('scripts/installer-payload.mjs').toString();assert.ok(s.indexOf('await installComponentLegal(root,context.appOutDir)')<s.indexOf('const rows=await inventory(context.appOutDir)'));const verifier=read('scripts/verify-release.mjs').toString();assert.match(verifier,/assertNoElevationHelper\(files\)/);assert.match(verifier,/await verifyComponentLegal\(\{projectRoot,must\}\)/);
});
