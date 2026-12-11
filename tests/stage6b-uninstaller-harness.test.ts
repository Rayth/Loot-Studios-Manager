import test from 'node:test';
import assert from 'node:assert/strict';
import {readFileSync} from 'node:fs';
const guest=readFileSync(new URL('../scripts/installer-safety-guest.ps1',import.meta.url),'utf8').replace(/\r\n/g,'\n');
const between=(start:string,end:string)=>{const a=guest.indexOf(start),b=guest.indexOf(end,a+start.length);assert.ok(a>=0&&b>a);return guest.slice(a,b);};
test('negative uninstaller checks use a hash-verified external worker and require its real refusal code',()=>{
 const s=between('function Expect-UninstallRefusal','function Invoke-OrdinaryUninstall');
 assert.match(s,/\$original=Uninstaller/);assert.match(s,/\$worker=Join-Path \$work/);assert.match(s,/Copy-Item -LiteralPath \$original -Destination \$worker/);assert.match(s,/\(Hash-At \$worker\) -ceq \(Hash-At \$original\)/);assert.match(s,/Run-Binary \$worker "\$arguments _\?=\$install" -operation 'uninstaller-worker'/);assert.match(s,/Assert-True \(\$code -eq 2\)/);assert.ok(s.indexOf('Assert-True ($code -eq 2)')<s.indexOf('Remove-Item -LiteralPath $worker'));assert.doesNotMatch(guest,/Expect-Refusal \(Uninstaller\)/);
});
test('ordinary uninstall waits for descendants and verifies payload, both registry keys and preserved data',()=>{
 const s=between('function Invoke-OrdinaryUninstall',"try {\n Save-Report");assert.match(s,/Run-Binary \$original '\/S \/currentuser' -WaitForTree -operation 'uninstaller-launcher'/);for(const p of ['$install','$uninstallKey','$key'])assert.ok(s.includes(`-not (Test-Path -LiteralPath ${p})`));assert.match(s,/Preserve-Data/);assert.match(guest,/Start-Process -FilePath \$path -ArgumentList \$arguments -PassThru -Wait/);assert.doesNotMatch(guest,/Run-Binary \(Uninstaller\)/);
});
test('native report distinguishes upgrade and uninstall operations and retains refusal and preservation assertions',()=>{
 for(const prefix of ['reject-unexpected-file','reject-nested-junction','symbolic-link-specific'])for(const suffix of ['upgrade','uninstall'])assert.ok(guest.includes(`Test-Case '${prefix}-${suffix}'`));assert.match(guest,/operations=@\(\$operations\.ToArray\(\)\)/);assert.match(guest,/case=\$script:currentCase; operation=\$operation; exitCode=\$code/);assert.match(guest,/finally \{ \$script:currentCase=\$null \}/);assert.match(guest,/Expect-UninstallRefusal '\/S \/currentuser --delete-app-data'/);assert.match(guest,/Snapshot \$install\) -ceq \$before/);assert.match(guest,/Snapshot \$saved\) -ceq \$before/);assert.match(guest,/Test-Case 'interrupted-upgrade'/);
});

test('ordinary uninstall observes real removal results after a detached launcher, with a strict finite deadline',()=>{
 const states=between('function Get-UninstallPostconditions','function Wait-UninstallPostconditions');
 for(const path of ['$install','$key','$uninstallKey','$_'])assert.ok(states.includes(`Test-Path -LiteralPath ${path}`));
 assert.match(states,/complete=\(-not \$directoryPresent -and -not \$installKeyPresent -and -not \$uninstallKeyPresent -and \$shortcutsPresent -eq 0\)/);
 const wait=between('function Wait-UninstallPostconditions','function Invoke-OrdinaryUninstall');
 assert.match(wait,/\[Diagnostics.Stopwatch\]::StartNew\(\)/);assert.match(wait,/while \(-not \$state.complete -and \$timer.ElapsedMilliseconds -lt 30000\)/);
 assert.match(wait,/Start-Sleep -Milliseconds 100\s+\$state=Get-UninstallPostconditions \$key \$uninstallKey/);
 assert.match(wait,/operation='uninstaller-postconditions'; initial=\$initial; final=\$state; elapsedMs=\$timer.ElapsedMilliseconds; polls=\$polls/);
 assert.ok(wait.indexOf("Save-Report 'running'")<wait.indexOf('Assert-True $state.complete'));
 assert.doesNotMatch(wait,/Remove-Item|Stop-Process|Run-Binary|taskkill|Invoke-OrdinaryUninstall|Delete\(/);
 const ordinary=between('function Invoke-OrdinaryUninstall',"try {\n Save-Report");
 assert.ok(ordinary.indexOf('Assert-True ($code -eq 0)')<ordinary.indexOf('Wait-UninstallPostconditions $key $uninstallKey'));
 assert.ok(ordinary.indexOf('Wait-UninstallPostconditions $key $uninstallKey')<ordinary.indexOf('Installation directory remained'));
 assert.match(ordinary,/Preserve-Data/);
});
