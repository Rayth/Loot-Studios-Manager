import test from 'node:test';
import assert from 'node:assert/strict';
import {readFileSync} from 'node:fs';
import {mkdtemp,mkdir,writeFile,readFile,rm} from 'node:fs/promises';
import {join} from 'node:path';
import {tmpdir} from 'node:os';
import {createHash} from 'node:crypto';
import {prepare} from '../scripts/prepare-installer-sandbox.mjs';
import {compilerRelativePath} from '../scripts/collect-nsis-evidence.mjs';
const read=(p:string)=>readFileSync(new URL('../'+p,import.meta.url),'utf8');
test('installer CI is manual, builds and tests on separate hosted Windows VMs and cannot publish or sign',()=>{
 const s=read('.github/workflows/installer-safety.yml');assert.match(s,/workflow_dispatch:/);assert.doesNotMatch(s,/pull_request:|push:|self-hosted|secrets\.|signpath\/|contents: write/);assert.equal((s.match(/runs-on: windows-2025/g)||[]).length,2);assert.match(s,/github\.event\.repository\.default_branch/);assert.match(s,/persist-credentials: false/);assert.match(s,/npm ci --ignore-scripts --engine-strict --no-audit --no-fund --registry=https:\/\/registry\.npmjs\.org\/\s+- run: npm test\s+- run: npm run typecheck/);assert.match(s,/npm run dist:win/);assert.match(s,/needs: build/);assert.match(s,/permissions: \{\}/);assert.match(s,/actions\/download-artifact@v7/);assert.match(s,/-GitHubHosted/);assert.match(s,/status -eq 'not-run'/);assert.match(s,/if: always\(\)/);
});
test('guest retains Sandbox guard and checks hosted runner and exact reviewed source identity',()=>{
 const s=read('scripts/installer-safety-guest.ps1');assert.match(s,/param\(\[switch\]\$GitHubHosted\)/);for(const k of ['GITHUB_ACTIONS','RUNNER_ENVIRONMENT','RUNNER_OS','GITHUB_EVENT_NAME','GITHUB_REPOSITORY','GITHUB_SHA','GITHUB_RUN_ID','RUNNER_TEMP','WDAGUtilityAccount'])assert.ok(s.includes(k),k);assert.match(s,/sourceCommit -cne \$env:GITHUB_SHA/);assert.match(s,/\$inputInfo\.files\.legacy/);assert.match(s,/Use a fresh CI evidence directory/);assert.match(s,/Candidate hash mismatch/);assert.match(s,/Existing install/);assert.match(s,/Existing profile/);assert.match(s,/Existing registration/);assert.match(s,/Not-Run 'legacy-install-and-upgrade'/);
});
test('CI preparation records exact commit, preserves hash and refuses legacy or malformed source identity',async()=>{
 const root=await mkdtemp(join(tmpdir(),'stl-ci-input-'));try{const name='STL-Library-Manager-1.0.20-Windows-x64-Setup.exe';const bytes=Buffer.from('test artifact');const hash=createHash('sha256').update(bytes).digest('hex');await mkdir(join(root,'release','evidence'),{recursive:true});await mkdir(join(root,'scripts'));await writeFile(join(root,'package.json'),JSON.stringify({version:'1.0.20'}));await writeFile(join(root,'release',name),bytes);await mkdir(join(root,'release','win-unpacked'));await writeFile(join(root,'release','win-unpacked','fixture.exe'),bytes);await writeFile(join(root,'scripts','installer-safety-guest.ps1'),'fixture');await writeFile(join(root,'release','evidence','production-files.json'),JSON.stringify({version:'1.0.20',installer:{path:name,size:bytes.length,sha256:hash},files:[{path:'fixture.exe',size:bytes.length,sha256:hash}]}));await assert.rejects(prepare({projectRoot:root,sourceCommit:'invalid'}),/Invalid CI source/);await assert.rejects(prepare({projectRoot:root,sourceCommit:'a'.repeat(40),legacy:'bad'}),/Invalid CI source/);const r=await prepare({projectRoot:root,sourceCommit:'a'.repeat(40)});const info=JSON.parse(await readFile(join(r.input,'inputs.json'),'utf8'));assert.equal(info.sourceCommit,'a'.repeat(40));assert.equal(info.files.candidate.sha256,hash);assert.equal(info.files.legacy,undefined);assert.deepEqual(info.payload,[{path:'fixture.exe',size:bytes.length,sha256:hash}]);assert.deepEqual(await readFile(join(r.input,'candidate.exe')),bytes);}finally{await rm(root,{recursive:true,force:true});}
});
test('NSIS collector selects actual NSIS 3.12 Bin compiler, not the root launcher stub',()=>{
 const actual=[{path:'windows/makensis.exe'},{path:'windows/Bin/makensis.exe'}];assert.equal(compilerRelativePath(actual),actual[1].path);assert.throws(()=>compilerRelativePath([{path:'windows/makensis.exe'}]),/found 0/);assert.throws(()=>compilerRelativePath([...actual,{path:'WINDOWS/BIN/MAKENSIS.EXE'}]),/found 2/);
});
