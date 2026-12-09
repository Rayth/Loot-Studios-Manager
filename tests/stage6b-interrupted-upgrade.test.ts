import test from 'node:test';
import assert from 'node:assert/strict';
import {readFileSync} from 'node:fs';
import {verifyNsisCoreNotice,nsisCoreNotice,hashFile} from '../scripts/verify-release.mjs';
import {embeddedMembers,matchingPluginInputs} from '../scripts/collect-nsis-evidence.mjs';
const read=(p:string)=>readFileSync(new URL('../'+p,import.meta.url),'utf8').replace(/\r\n/g,'\n');
test('interrupted upgrade observes replacement after both old registry keys disappear before killing only installer tree',()=>{
 const s=read('scripts/installer-safety-guest.ps1');const segment=s.slice(s.indexOf('$upgradeBefore=Snapshot'),s.indexOf("Test-Case 'prepare-interruption-fresh-target'"));
 assert.match(segment,/\$upgradeBefore=Snapshot \$install/);assert.match(segment,/-not \(Test-Path -LiteralPath \$oldInstallKey\) -and -not \(Test-Path -LiteralPath \$oldUninstallKey\)/);assert.match(segment,/\$upgradeObserved -and -not \$upgrade.HasExited/);assert.match(segment,/taskkill\.exe" \/PID \$upgrade.Id \/T \/F/);assert.match(segment,/replacement-payload-after-old-registration-removal/);assert.match(segment,/\$upgrade.WaitForExit\(10000\)/);assert.match(segment,/Preserve-Data/);assert.match(segment,/Not-Run 'interrupted-upgrade'/);
});
test('interrupted upgrade refuses unsafe retry and quarantines instead of deleting before verifying complete recovery',()=>{
 const s=read('scripts/installer-safety-guest.ps1');const a=s.indexOf("Test-Case 'interrupted-upgrade-retry-refused'"),b=s.indexOf("Test-Case 'interrupted-upgrade-quarantine-and-reinstall'"),c=s.indexOf("Not-Run 'interrupted-upgrade'",b);assert.ok(a>0&&b>a&&c>b);assert.match(s.slice(a,b),/Expect-Refusal \$candidate/);assert.match(s.slice(a,b),/Snapshot \$install\) -ceq \$script:partialUpgrade/);assert.match(s.slice(b,c),/\[IO.Directory\]::Move\(\$install,\$quarantine\)/);assert.match(s.slice(b,c),/Snapshot \$install\) -ceq \$upgradeBefore/);assert.match(s.slice(b,c),/Snapshot \$quarantine\) -ceq \$script:partialUpgrade/);assert.doesNotMatch(s.slice(a,c),/Remove-Item|RemoveDirectory/);
 const workflow=read('.github/workflows/installer-safety.yml');for(const name of ['interrupted-upgrade','interrupted-upgrade-retry-refused','interrupted-upgrade-quarantine-and-reinstall'])assert.ok(workflow.includes(`'${name}'`));assert.match(workflow,/Required native upgrade interruption evidence missing/);
});
test('modern core NSIS notice must match pinned upstream bytes; legacy notice is not substituted',async()=>{
 const pkg=JSON.parse(read('package.json'));assert.equal(pkg.build.toolsets.nsis,'1.2.1');assert.ok(!pkg.build.extraResources.some((r:{from:string})=>r.from==='legal/nsis/NSIS-3.04-COPYING.txt'));
 const {path,...expected}=nsisCoreNotice;assert.equal((await verifyNsisCoreNotice({must:(name:string)=>{assert.equal(name,path);return expected;}})).sha256,expected.sha256);
 await assert.rejects(verifyNsisCoreNotice({must:()=>({...expected,sha256:'0'.repeat(64)})}),/NSIS core notice mismatch/);await assert.rejects(verifyNsisCoreNotice({must:()=>{throw Error('missing');}}),/missing/);
 const legacy=await hashFile(new URL('../legal/nsis/NSIS-3.04-COPYING.txt',import.meta.url));await assert.rejects(verifyNsisCoreNotice({must:()=>legacy}),/NSIS core notice mismatch/);
 const hook=read('scripts/installer-payload.mjs');assert.match(hook,/resolvePinnedNsis\(\{projectRoot:root,download:true\}\)/);assert.ok(hook.indexOf('copyFile(source,destination')<hook.indexOf('inventory(context.appOutDir)'));
});
test('NSIS embedded members are exact safe paths and hashes match Unicode cache candidates only',()=>{
 const listing='Path = setup.exe\r\n----------\r\nPath = $PLUGINSDIR\\System.dll\r\nPath = $R0\\Uninstall STL Library Manager.exe\r\n';const parsed=embeddedMembers(listing);assert.deepEqual(parsed.plugins,['$PLUGINSDIR\\System.dll']);assert.equal(parsed.uninstaller,'$R0\\Uninstall STL Library Manager.exe');assert.throws(()=>embeddedMembers(listing.replace('$PLUGINSDIR','other')),/Unexpected DLL/);assert.throws(()=>embeddedMembers(listing+'Path = $PLUGINSDIR\\system.dll\n'),/Duplicate/);assert.throws(()=>embeddedMembers('Path = fake.exe'),/No technical/);assert.equal(embeddedMembers('----------\nPath = $PLUGINSDIR\\System.dll\n',{nested:true}).uninstaller,null);
 const actual={sha256:'a'.repeat(64),size:42};const bundles=[{label:'nsis',files:[{path:'root/Plugins/x86-unicode/System.dll',...actual},{path:'root/Plugins/x86-ansi/System.dll',...actual}]}];assert.deepEqual(matchingPluginInputs(parsed.plugins[0],actual,bundles),[{bundle:'nsis',path:'root/Plugins/x86-unicode/System.dll'}]);assert.deepEqual(matchingPluginInputs(parsed.plugins[0],{...actual,size:43},bundles),[]);
});
