import test from 'node:test';
import assert from 'node:assert/strict';
import {readFileSync} from 'node:fs';
import {mkdtemp,mkdir,writeFile,rm} from 'node:fs/promises';
import {join,dirname} from 'node:path';
import {tmpdir} from 'node:os';
import {payloadPolicy,renderPayloadInclude} from '../scripts/installer-payload.mjs';
import {verifyThirdPartyNotices,hashFile} from '../scripts/verify-release.mjs';
const read=(p:string)=>readFileSync(new URL('../'+p,import.meta.url),'utf8');
const pkg=JSON.parse(read('package.json'));
test('installer safety hooks retain assisted GPL installer and standard user policy',()=>{
 assert.equal(pkg.build.nsis.include,'assets/installer-safety.nsh');assert.equal(pkg.build.nsis.allowElevation,false);assert.equal(pkg.build.nsis.allowToChangeInstallationDirectory,false);assert.equal(pkg.build.nsis.oneClick,false);assert.equal(pkg.build.nsis.deleteAppDataOnUninstall,false);assert.equal(pkg.build.afterPack,'scripts/after-pack.cjs');
 const guard=read(pkg.build.nsis.include).replace(/\r\n/g,'\n');for(const hook of ['customInit','customInstallMode','customUnInit','customUnInstall','customRemoveFiles','customUnInstallCheck'])assert.ok(guard.includes('!macro '+hook+'\n'));
 assert.ok(guard.includes('$LOCALAPPDATA\\Programs\\${APP_FILENAME}'));assert.ok(guard.includes('ReadRegStr $0 HKLM'));assert.ok(guard.includes('${OrIf} ${isDeleteAppData}'));assert.ok(guard.includes('0x400'));assert.ok(guard.includes('StrCpy $isForceCurrentInstall "1"'));assert.doesNotMatch(guard,/RMDir\s+\/r/i);
});
test('installer payload policy admits exact packaged files and parent directories only',()=>{
 const policy=payloadPolicy(['STL Library Manager.exe','resources/app.asar','resources/legal/7zip/License.txt']);
 assert.ok(policy.files.includes('resources/app.asar'));assert.ok(policy.directories.includes('resources/legal/7zip'));assert.ok(!policy.files.includes('resources/legal'));assert.equal(policy.directories[0],'');
 const script=renderPayloadInclude(policy);assert.match(script,/Delete "\$INSTDIR\\resources\\app\.asar"/);assert.match(script,/RMDir "\$INSTDIR\\resources\\legal\\7zip"/);assert.ok(script.indexOf('RMDir "$INSTDIR\\resources\\legal\\7zip"')<script.indexOf('RMDir "$INSTDIR\\resources\\legal"'));assert.doesNotMatch(script,/RMDir\s+\/r|Delete\s+[^\n]*\*/i);
 assert.match(script,/\$STLKind == 16/);assert.match(script,/\$STLKind == 0/);assert.match(script,/Call \$\{Prefix\}STLCheckDirectory/);
});
test('unsafe, ambiguous and model-file payload paths fail closed',()=>{
 for(const bad of ['../escape','resources/../escape','C:/absolute','/absolute','resources/a$foo','resources/a"b','resources/CON.txt','resources/trailing.','resources/trailing ','resources/file.stl','tests/fixture.json','node_modules/x.js','resources\\other'])assert.throws(()=>payloadPolicy([bad]),/Unsafe|Unexpected/);
 for(const list of [['a','A'],['resources/x','Resources/y'],['resources','resources/file']])assert.throws(()=>payloadPolicy(list),/Ambiguous|Conflicting/);
});
test('third-party notice verifier rejects missing or changed upstream notice bytes',async()=>{
 const d=await mkdtemp(join(tmpdir(),'stl-stage6b-'));
 try{
  const inputs=[['node_modules/electron/dist/LICENSE','LICENSE.electron.txt'],['node_modules/electron/dist/LICENSES.chromium.html','LICENSES.chromium.html'],...['License.txt','Source-License.txt','copying.txt','7z2606-src.7z'].map(n=>['vendor/7zip/'+n,'resources/legal/7zip/'+n])];
  const map=new Map<string,{sha256:string,size:number}>();for(const [input,path] of inputs){const f=join(d,input);await mkdir(dirname(f),{recursive:true});await writeFile(f,'notice '+path);map.set(path,await hashFile(f));}
  const must=(p:string)=>{const f=map.get(p);if(!f)throw Error('Missing production file');return f;};
  assert.equal((await verifyThirdPartyNotices({projectRoot:d,must})).length,6);
  for(const [,path] of inputs){const saved=map.get(path)!;map.set(path,{...saved,sha256:'0'.repeat(64)});await assert.rejects(verifyThirdPartyNotices({projectRoot:d,must}),/Third-party notice mismatch/);map.delete(path);await assert.rejects(verifyThirdPartyNotices({projectRoot:d,must}),/Missing production file/);map.set(path,saved);}
 }finally{await rm(d,{recursive:true,force:true});}
});

test('v26 crash-reporting DLL is admitted only at its historical root path',()=>{
 const policy=payloadPolicy(['STL Library Manager_wer.dll','STL Library Manager.exe','resources/app.asar']);
 assert.ok(policy.files.includes('electron_wer.dll'));
 assert.ok(policy.files.includes('STL Library Manager_wer.dll'));
 assert.ok(!policy.files.includes('resources/electron_wer.dll'));
 assert.ok(!policy.files.includes('unknown_wer.dll'));
 const script=renderPayloadInclude(policy);
 assert.ok(script.includes('Delete "$INSTDIR\\electron_wer.dll"'));
 assert.doesNotMatch(script,/RMDir\s+\/r|Delete\s+[^\n]*\*/i);
});
test('dedicated historical upgrade validates pinned v26 bytes and real new payload without replacing ordinary safety checks',()=>{
 const workflow=read('.github/workflows/installer-safety.yml');
 const guest=read('scripts/installer-safety-guest.ps1');
 assert.match(workflow,/if: inputs\.reviewed_v26_upgrade/);
 assert.match(workflow,/run-id: 48540719708/);
 assert.match(workflow,/STL_REVIEWED_V26_UPGRADE: '1'/);
 assert.match(guest,/\$reviewedV26Upgrade = \$GitHubHosted -and/);
 assert.match(guest,/73f2900f47e1b201aa297e54869521f7d74594aada799f313dde3a835b652cd7/);
 assert.match(guest,/0d3c5c17829ae216d0646c66baf236b21502a4b96525405f1bf23b042b660baa/);
 assert.match(guest,/Installed; Assert-CandidatePayload; Assert-ShortcutIdentity; Preserve-Data/);
 assert.match(guest,/Historical DLL remained after upgrade/);
 assert.match(workflow,/Historical upgrade exact payload verification missing/);
 assert.match(workflow,/Required exact installed payload verification missing/);
});
