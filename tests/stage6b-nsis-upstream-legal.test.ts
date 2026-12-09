import test from 'node:test';
import assert from 'node:assert/strict';
import {readFileSync} from 'node:fs';
import {createHash} from 'node:crypto';
import {upstreamInputs,verifyUpstream,parseMembers,isNotice,classifyMatches} from '../scripts/collect-nsis-upstream-legal.mjs';
const read=(p:string)=>readFileSync(new URL('../'+p,import.meta.url),'utf8');
const accepted=JSON.parse(read('legal/nsis/accepted-3.12-components.json'));
test('legal evidence inputs pin every accepted distributed component to the reviewed upstream archives',()=>{
 assert.deepEqual(upstreamInputs.flatMap(i=>i.components).sort(),Object.keys(accepted.components).sort());
 assert.equal(upstreamInputs.length,6);for(const i of upstreamInputs){assert.match(i.url,/^https:\/\//);assert.match(i.sha256,/^[a-f0-9]{64}$/);}
 assert.equal(accepted.candidateSha256,'ee953bc176198878047acb295fd1fadeb4131261199174db1889c5f574bff89f');
});
test('upstream archive verification requires exact pinned bytes',()=>{const b=Buffer.from('fixture');const input={id:'fixture',sha256:createHash('sha256').update(b).digest('hex')};assert.equal(verifyUpstream(b,input),b);assert.throws(()=>verifyUpstream(Buffer.from('tampered'),input),/hash mismatch/);});
test('technical listing requires exact safe unique relative member paths',()=>{const listing=(p:string,extra='')=>`Path = archive.zip\r\n----------\r\nPath = ${p}\r\nSize = 5\r\n${extra}\r\n`;assert.deepEqual(parseMembers(listing('Plugins\\x86-unicode\\Test.dll')),[{path:'Plugins\\x86-unicode\\Test.dll',size:5,directory:false}]);for(const p of ['../bad','C:\\file','/absolute','x/*','x/../file'])assert.throws(()=>parseMembers(listing(p)),/Unsafe/);assert.throws(()=>parseMembers(listing('x','Encrypted = +')),/encrypted/);assert.throws(()=>parseMembers(listing('x')+'\r\nPath = X\r\nSize = 5\r\n'),/ambiguous/);});
test('notice collection selects relevant files without treating DLLs as legal notices',()=>{for(const p of ['docs/LICENSE.txt','readme.md','src/LGPL.txt'])assert.ok(isNotice(p,'stdutils'));assert.ok(isNotice('src/elevate.c','elevate'));assert.ok(!isNotice('LICENSE.dll','stdutils'));assert.ok(!isNotice('other.c','uac'));});
test('binary matching uses name, size and hash and rebuilt elevate remains subject to source review',()=>{const input=upstreamInputs.find(x=>x.id==='winshell')!;const e=accepted.components['WinShell.dll'];assert.equal(classifyMatches(input,accepted.components,[{path:'Unicode/WinShell.dll',...e}])[0].status,'binary-match');assert.equal(classifyMatches(input,accepted.components,[{path:'Unicode/other.dll',...e}])[0].status,'no-binary-match');assert.equal(classifyMatches(input,accepted.components,[{path:'WinShell.dll',...e,size:e.size+1}])[0].status,'no-binary-match');assert.equal(classifyMatches(upstreamInputs.find(x=>x.id==='elevate')!,accepted.components,[])[0].status,'rebuilt-source-review-required');});
test('upstream legal workflow is isolated, manual, read-only and does not build or distribute an installer',()=>{const s=read('.github/workflows/nsis-legal-evidence.yml');assert.match(s,/workflow_dispatch:/);assert.match(s,/contents: read/);assert.match(s,/runs-on: windows-2025/);assert.match(s,/if: always\(\)/);assert.doesNotMatch(s,/dist:win|signpath\/|contents: write|pull_request:|push:|self-hosted/);});
