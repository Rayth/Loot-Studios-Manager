# Only disposable Windows Sandbox or a dedicated GitHub-hosted test VM.
param([switch]$GitHubHosted)
# The additional, fixed historical upgrade test is opt-in via the dedicated
# hosted job. No arbitrary legacy installer is accepted on a hosted runner.
$reviewedV26Upgrade = $GitHubHosted -and $env:STL_REVIEWED_V26_UPGRADE -ceq '1'
$reviewedV26Hash = '73f2900f47e1b201aa297e54869521f7d74594aada799f313dde3a835b652cd7'
$ErrorActionPreference = 'Stop'
if ($GitHubHosted) {
  # Environment markers are an accidental-host-execution guard, not authentication.
  # The reviewed workflow selects a fresh GitHub-hosted runner, never self-hosted.
  if ($env:GITHUB_ACTIONS -cne 'true' -or $env:RUNNER_ENVIRONMENT -cne 'github-hosted' -or $env:RUNNER_OS -cne 'Windows' -or $env:GITHUB_EVENT_NAME -cne 'workflow_dispatch' -or $env:GITHUB_REPOSITORY -ine 'Rayth/STL-Library-Manager' -or $env:GITHUB_SHA -notmatch '^[a-f0-9]{40}$' -or $env:GITHUB_RUN_ID -notmatch '^\d+$' -or -not $env:RUNNER_TEMP) { throw 'Refusing to run outside the dedicated GitHub-hosted installer safety workflow.' }
  $ciRoot = Join-Path $env:RUNNER_TEMP 'stl-installer-safety'
  $inputDir = Join-Path $ciRoot 'input'
  $evidenceDir = Join-Path $ciRoot 'evidence'
  if ($PSScriptRoot -ine $inputDir) { throw 'Unexpected CI input directory.' }
  foreach ($dir in @($ciRoot,$inputDir,$evidenceDir)) {
    $item = Get-Item -LiteralPath $dir -Force
    if (-not $item.PSIsContainer -or ($item.Attributes -band [IO.FileAttributes]::ReparsePoint)) { throw 'Unsafe CI test directory.' }
  }
  if (@(Get-ChildItem -LiteralPath $evidenceDir -Force).Count -ne 0) { throw 'Use a fresh CI evidence directory.' }
} else {
  if ($env:USERNAME -cne 'WDAGUtilityAccount' -or $env:USERPROFILE -notlike 'C:\Users\WDAGUtilityAccount' -or $PSScriptRoot -cne 'C:\STL-TestInput' -or -not (Test-Path 'C:\STL-TestEvidence')) { throw 'Refusing to run outside the prepared Windows Sandbox.' }
  $inputDir = 'C:\STL-TestInput'
  $evidenceDir = 'C:\STL-TestEvidence'
}
$inputInfo = Get-Content -Raw (Join-Path $inputDir 'inputs.json') | ConvertFrom-Json
if ($GitHubHosted -and ($inputInfo.sourceCommit -cne $env:GITHUB_SHA -or $inputInfo.files.legacy)) { throw 'CI inputs are not the reviewed build from this workflow.' }
$reportPath = Join-Path $evidenceDir 'installer-safety.json'
if (Test-Path $reportPath) { throw 'Use a fresh disposable test run.' }
$results = [System.Collections.Generic.List[object]]::new()
$operations = [System.Collections.Generic.List[object]]::new()
$script:currentCase = $null
$install = Join-Path $env:LOCALAPPDATA 'Programs\STL Library Manager'
$profile = Join-Path $env:APPDATA 'STL Library Manager'
$work = Join-Path $env:TEMP ('STL-Safety-' + [guid]::NewGuid().ToString('N'))
$testLibrary = Join-Path $work 'dummy-library'
$uninstallRoot = 'HKCU:\Software\Microsoft\Windows\CurrentVersion\Uninstall'
$identity = [Security.Principal.WindowsIdentity]::GetCurrent()
$admin = ([Security.Principal.WindowsPrincipal]::new($identity)).IsInRole([Security.Principal.WindowsBuiltInRole]::Administrator)
function Save-Report($state) {
  [ordered]@{schemaVersion=1; state=$state; version=$inputInfo.version; candidateSha256=$inputInfo.files.candidate.sha256; legacySha256=$(if ($reviewedV26Upgrade) {$reviewedV26Hash} else {$inputInfo.files.legacy.sha256}); environment=$(if ($GitHubHosted) {'github-hosted-windows'} else {'windows-sandbox'}); sourceCommit=$inputInfo.sourceCommit; runId=$(if ($GitHubHosted) {$env:GITHUB_RUN_ID} else {$null}); elevated=$admin; cases=@($results.ToArray()); operations=@($operations.ToArray()); utc=[DateTime]::UtcNow.ToString('o')} | ConvertTo-Json -Depth 8 | Set-Content -LiteralPath $reportPath -Encoding UTF8
}
function Assert-True([bool]$condition,[string]$message) { if (-not $condition) { throw $message } }
function Run-Binary([string]$path,[string]$arguments,[switch]$WaitForTree,[string]$operation='installer') {
  # NSIS's ordinary uninstall launcher exits before the temporary worker.
  # -Wait waits for descendants; the launcher's code is not the worker's code.
  if ($WaitForTree) {
    $p = Start-Process -FilePath $path -ArgumentList $arguments -PassThru -Wait
  } else {
    $p = Start-Process -FilePath $path -ArgumentList $arguments -PassThru
    if (-not $p.WaitForExit(180000)) { throw 'Installer timed out. Discard this disposable VM; do not retry in place.' }
  }
  $code=$p.ExitCode
  $operations.Add(@{case=$script:currentCase; operation=$operation; exitCode=$code; waitedForTree=[bool]$WaitForTree; utc=[DateTime]::UtcNow.ToString('o')})
  Save-Report 'running'
  return $code
}
function Hash-At($path) { (Get-FileHash -LiteralPath $path -Algorithm SHA256).Hash.ToLowerInvariant() }
function Snapshot($path) {
  if (-not (Test-Path -LiteralPath $path)) { return '<absent>' }
  $all = @(Get-ChildItem -LiteralPath $path -Force -Recurse | Sort-Object FullName)
  foreach ($f in $all) { if ($f.Attributes -band [IO.FileAttributes]::ReparsePoint) { throw 'Unexpected reparse point in snapshot.' } }
  return (($all | ForEach-Object { $rel=$_.FullName.Substring($path.Length); if ($_.PSIsContainer) { "D $rel" } else { "F $rel $(Hash-At $_.FullName)" } }) -join "`n")
}
function Uninstall-Entry {
  $matches = @(Get-ChildItem $uninstallRoot -ErrorAction SilentlyContinue | ForEach-Object { Get-ItemProperty $_.PSPath } | Where-Object { $_.DisplayName -eq 'STL Library Manager' })
  Assert-True ($matches.Count -eq 1) 'Expected exactly one per-user uninstall registration.'
  return $matches[0]
}
function Uninstaller {
  $entry=Uninstall-Entry
  Assert-True ($entry.UninstallString -match '^"([^"\r\n]+)" /currentuser$') 'Unexpected uninstall command.'
  $exe=$Matches[1]
  Assert-True ((Split-Path -Parent $exe) -ieq $install) 'Unexpected uninstaller directory.'
  Assert-True (Test-Path -LiteralPath $exe -PathType Leaf) 'Uninstaller missing.'
  return $exe
}
function Installed {
  Assert-True (Test-Path -LiteralPath (Join-Path $install 'STL Library Manager.exe') -PathType Leaf) 'Application missing.'
  Assert-True (Test-Path -LiteralPath (Join-Path $install 'resources\app.asar') -PathType Leaf) 'ASAR missing.'
  $null=Uninstaller
}
# Verify the complete candidate payload, not only application.exe and app.asar.
# Called after successful candidate installs only (never against a legacy or
# deliberately damaged negative-test installation).
function Assert-CandidatePayload {
  $expected = [System.Collections.Generic.Dictionary[string,object]]::new([StringComparer]::OrdinalIgnoreCase)
  foreach ($row in @($inputInfo.payload)) {
    Assert-True ($row.path -and $row.sha256 -cmatch '^[a-f0-9]{64}$' -and $row.size -ge 0) 'Invalid candidate payload manifest row.'
    Assert-True (-not $expected.ContainsKey([string]$row.path)) 'Duplicate candidate payload manifest path.'
    $expected.Add([string]$row.path,$row)
  }
  Assert-True ($expected.Count -gt 0) 'Missing candidate payload manifest.'
  $count = $expected.Count
  $extra = @('uninstallerIcon.ico', (Split-Path -Leaf (Uninstaller)))
  $pending = [System.Collections.Generic.Stack[string]]::new()
  $pending.Push($install)
  while ($pending.Count -gt 0) {
    $dir = $pending.Pop()
    Assert-True (-not ((Get-Item -LiteralPath $dir -Force).Attributes -band [IO.FileAttributes]::ReparsePoint)) 'Redirected candidate payload directory.'
    foreach ($item in @(Get-ChildItem -LiteralPath $dir -Force)) {
      Assert-True (-not ($item.Attributes -band [IO.FileAttributes]::ReparsePoint)) 'Redirected candidate payload entry.'
      if ($item.PSIsContainer) { $pending.Push($item.FullName); continue }
      $rel = $item.FullName.Substring($install.Length+1).Replace('\','/')
      if ($expected.ContainsKey($rel)) {
        $row = $expected[$rel]
        Assert-True ($rel -ceq $row.path -and $item.Length -eq $row.size -and (Hash-At $item.FullName) -ceq $row.sha256) "Candidate payload mismatch: $rel"
        $null = $expected.Remove($rel)
      } else {
        Assert-True ($extra -ccontains $rel) "Unexpected installed candidate file: $rel"
      }
    }
  }
  Assert-True ($expected.Count -eq 0) ('Missing installed payload files: ' + ($expected.Keys -join ', '))
  $operations.Add(@{case=$script:currentCase;operation='candidate-payload-verified';files=$count;utc=[DateTime]::UtcNow.ToString('o')})
}
# Verify the actual shortcut target and AppUserModelID without launching it.
function Shortcut-Paths {
  @((Join-Path ([Environment]::GetFolderPath('DesktopDirectory')) 'STL Library Manager.lnk'), (Join-Path ([Environment]::GetFolderPath('Programs')) 'STL Library Manager.lnk'))
}
function Assert-ShortcutIdentity {
  $shell = New-Object -ComObject Shell.Application
  $wscript = New-Object -ComObject WScript.Shell
  try {
    $shortcutIndex = 0
    foreach ($path in (Shortcut-Paths)) {
      $location = @('Desktop','Start Menu')[$shortcutIndex]
      $shortcutIndex++
      Assert-True (Test-Path -LiteralPath $path -PathType Leaf) 'Expected application shortcut missing.'
      $shortcut = $wscript.CreateShortcut($path)
      Assert-True ($shortcut.TargetPath -ieq (Join-Path $install 'STL Library Manager.exe')) 'Application shortcut target mismatch.'
      $folder = $shell.NameSpace((Split-Path -Parent $path))
      Assert-True ($null -ne $folder) 'Could not inspect application shortcut folder.'
      $item = $folder.ParseName((Split-Path -Leaf $path))
      Assert-True ($null -ne $item) 'Could not inspect application shortcut.'
      $appId = $item.ExtendedProperty('System.AppUserModel.ID')
      Assert-True ($appId -ceq 'org.stllibrarymanager.desktop') ("Shortcut AppUserModelID mismatch ($location): expected org.stllibrarymanager.desktop; actual '$appId'.")
    }
  } finally {
    $null = [Runtime.InteropServices.Marshal]::ReleaseComObject($wscript)
    $null = [Runtime.InteropServices.Marshal]::ReleaseComObject($shell)
  }
}
function Test-Case([string]$name,[scriptblock]$body) {
  $script:currentCase=$name
  try { & $body; $results.Add(@{name=$name;status='passed'}); Write-Host "PASS $name"; Save-Report 'running' }
  catch { $results.Add(@{name=$name;status='failed';message=$_.Exception.Message}); Save-Report 'failed'; throw }
  finally { $script:currentCase=$null }
}
function Not-Run($name,$reason) { $results.Add(@{name=$name;status='not-run';message=$reason}); Save-Report 'running' }
function Expect-Refusal($exe,$arguments) { $code=Run-Binary $exe $arguments; Assert-True ($code -eq 2) "Expected safety refusal (2), got $code" }
function Expect-UninstallRefusal([string]$arguments='/S /currentuser') {
  $original=Uninstaller
  # Match electron-builder's upgrade invocation: a hash-verified copy outside
  # INSTDIR and the NSIS _?= switch last, unquoted even with spaces.
  $worker=Join-Path $work ('uninstall-worker-'+[guid]::NewGuid().ToString('N')+'.exe')
  Copy-Item -LiteralPath $original -Destination $worker
  Assert-True ((Hash-At $worker) -ceq (Hash-At $original)) 'Uninstaller worker hash mismatch.'
  $code=Run-Binary $worker "$arguments _?=$install" -operation 'uninstaller-worker'
  Assert-True ($code -eq 2) "Expected safety refusal (2) from uninstaller worker, got $code"
  Remove-Item -LiteralPath $worker
}
# A normal NSIS launcher can start a detached temporary uninstaller. Even
# Start-Process -Wait may return before that worker has completed. Observe the
# actual removal results, with a monotonic deadline, never delete leftovers.
function Get-UninstallPostconditions($key,$uninstallKey) {
  $directoryPresent = Test-Path -LiteralPath $install
  $installKeyPresent = Test-Path -LiteralPath $key
  $uninstallKeyPresent = Test-Path -LiteralPath $uninstallKey
  $shortcutsPresent = @(Shortcut-Paths | Where-Object { Test-Path -LiteralPath $_ }).Count
  return @{directoryPresent=$directoryPresent; installKeyPresent=$installKeyPresent; uninstallKeyPresent=$uninstallKeyPresent; shortcutsPresent=$shortcutsPresent; complete=(-not $directoryPresent -and -not $installKeyPresent -and -not $uninstallKeyPresent -and $shortcutsPresent -eq 0)}
}
function Wait-UninstallPostconditions($key,$uninstallKey) {
  $timer=[Diagnostics.Stopwatch]::StartNew()
  $initial=Get-UninstallPostconditions $key $uninstallKey
  $state=$initial
  $polls=1
  while (-not $state.complete -and $timer.ElapsedMilliseconds -lt 30000) {
    Start-Sleep -Milliseconds 100
    $state=Get-UninstallPostconditions $key $uninstallKey
    $polls++
  }
  $timer.Stop()
  $operations.Add(@{case=$script:currentCase; operation='uninstaller-postconditions'; initial=$initial; final=$state; elapsedMs=$timer.ElapsedMilliseconds; polls=$polls; utc=[DateTime]::UtcNow.ToString('o')})
  Save-Report 'running'
  # This is a strict assertion of actual effects, not a successful launcher
  # exit code or an assumed worker exit code. No retries or manual cleanup.
  Assert-True $state.complete 'Ordinary uninstall postconditions were not satisfied within 30 seconds.'
}
function Invoke-OrdinaryUninstall {
  $original=Uninstaller
  $entry=Uninstall-Entry
  $installKeys=@(Get-ChildItem 'HKCU:\Software' | Where-Object { (Get-ItemProperty $_.PSPath -Name InstallLocation -ErrorAction SilentlyContinue).InstallLocation -eq $install })
  Assert-True ($installKeys.Count -eq 1) 'Expected one install registry key before uninstall.'
  $key=$installKeys[0].PSPath
  $uninstallKey=$entry.PSPath
  # Preserve the real user-facing launcher path here. Its exit code alone is
  # insufficient; wait for the complete process tree and inspect its effects.
  $code=Run-Binary $original '/S /currentuser' -WaitForTree -operation 'uninstaller-launcher'
  Assert-True ($code -eq 0) "Uninstall launcher failed ($code)."
  Wait-UninstallPostconditions $key $uninstallKey
  Assert-True (-not (Test-Path -LiteralPath $install)) 'Installation directory remained after ordinary uninstall.'
  Assert-True (-not (Test-Path -LiteralPath $uninstallKey)) 'Uninstall registration remained.'
  Assert-True (-not (Test-Path -LiteralPath $key)) 'Install registration remained.'
  foreach ($path in (Shortcut-Paths)) { Assert-True (-not (Test-Path -LiteralPath $path)) 'Application shortcut remained after ordinary uninstall.' }
  Preserve-Data
}
try {
 Save-Report 'running'
 Assert-True (-not (Test-Path -LiteralPath $install)) 'Existing install; use a fresh sandbox.'
 Assert-True (-not (Test-Path -LiteralPath $profile)) 'Existing profile; use a fresh sandbox.'
 Assert-True (-not (@(Get-ChildItem $uninstallRoot -ErrorAction SilentlyContinue | ForEach-Object {Get-ItemProperty $_.PSPath} | Where-Object {$_.DisplayName -eq 'STL Library Manager'}).Count)) 'Existing registration.'
 New-Item -ItemType Directory -Path $work,$testLibrary,$profile | Out-Null
 $sentinel=Join-Path $testLibrary 'preserve.stl'; Set-Content -LiteralPath $sentinel -Value 'dummy model sentinel'
 $profileSentinel=Join-Path $profile 'preserve.txt'; Set-Content -LiteralPath $profileSentinel -Value 'dummy profile sentinel'
 $libBefore=Snapshot $testLibrary; $profileBefore=Snapshot $profile
 function Preserve-Data { Assert-True ((Snapshot $testLibrary) -ceq $libBefore) 'Dummy library changed.'; Assert-True ((Snapshot $profile) -ceq $profileBefore) 'Dummy profile changed.' }
 $candidate=Join-Path $work 'candidate.exe'; Copy-Item (Join-Path $inputDir 'candidate.exe') $candidate
 Assert-True ((Hash-At $candidate) -ceq $inputInfo.files.candidate.sha256) 'Candidate hash mismatch.'
 if ($reviewedV26Upgrade) {
   Test-Case 'reviewed-v26-install' {
     $old = Join-Path $env:RUNNER_TEMP 'stl-reviewed-v26-input/candidate.exe'
     $item = Get-Item -LiteralPath $old -Force
     Assert-True (-not $item.PSIsContainer -and -not ($item.Attributes -band [IO.FileAttributes]::ReparsePoint) -and $item.Length -eq 162123501 -and (Hash-At $old) -ceq $reviewedV26Hash) 'Historical installer identity mismatch.'
     $legacy = Join-Path $work 'legacy.exe'
     Copy-Item -LiteralPath $old -Destination $legacy
     Assert-True ((Hash-At $legacy) -ceq $reviewedV26Hash) 'Historical installer copy mismatch.'
     Assert-True ((Run-Binary $legacy '/S /currentuser') -eq 0) 'Historical v26 installation failed.'
     Installed; Preserve-Data
     $oldDll = Join-Path $install 'electron_wer.dll'
     Assert-True (Test-Path -LiteralPath $oldDll -PathType Leaf) 'Historical DLL missing.'
     Assert-True ((Hash-At $oldDll) -ceq '0d3c5c17829ae216d0646c66baf236b21502a4b96525405f1bf23b042b660baa') 'Historical DLL identity mismatch.'
     Assert-True (-not (Test-Path -LiteralPath (Join-Path $install 'STL Library Manager_wer.dll'))) 'Historical installer already has new DLL name.'
   }
   Test-Case 'reviewed-v26-to-v27-upgrade' {
     Assert-True ((Run-Binary $candidate '/S /currentuser') -eq 0) 'Historical v26 to v27 upgrade failed.'
     Installed; Assert-CandidatePayload; Assert-ShortcutIdentity; Preserve-Data
     Assert-True (-not (Test-Path -LiteralPath (Join-Path $install 'electron_wer.dll'))) 'Historical DLL remained after upgrade.'
     Assert-True (Test-Path -LiteralPath (Join-Path $install 'STL Library Manager_wer.dll') -PathType Leaf) 'New DLL missing after upgrade.'
   }
   Test-Case 'reviewed-v26-upgrade-uninstall' { Invoke-OrdinaryUninstall }
   Save-Report 'reviewed-v26-upgrade-passed'
   return
 }
 Test-Case 'reject-dummy-library-destination' { Expect-Refusal $candidate "/S /D=$testLibrary"; Preserve-Data }
 Test-Case 'reject-machine-wide' { Expect-Refusal $candidate '/S /allusers'; Preserve-Data }
 Test-Case 'reject-app-data-deletion-install' { Expect-Refusal $candidate '/S --delete-app-data'; Preserve-Data }
 Test-Case 'reject-fresh-nonempty-target' {
   New-Item -ItemType Directory -Path $install -Force | Out-Null
   $unknown=Join-Path $install 'user-owned.txt'; Set-Content -LiteralPath $unknown -Value 'user file'
   $before=Snapshot $install; Expect-Refusal $candidate '/S'; Assert-True ((Snapshot $install) -ceq $before) 'Unexpected target changed.'; Preserve-Data
   Remove-Item -LiteralPath $unknown; [IO.Directory]::Delete($install,$false)
 }
 Test-Case 'reject-root-junction' {
   New-Item -ItemType Directory -Path (Split-Path -Parent $install) -Force | Out-Null
   New-Item -ItemType Junction -Path $install -Target $testLibrary | Out-Null
   Expect-Refusal $candidate '/S'; Preserve-Data; Assert-True ((Get-Item -LiteralPath $install -Force).Attributes -band [IO.FileAttributes]::ReparsePoint) 'Junction changed.'
   [IO.Directory]::Delete($install,$false)
 }
 if ($inputInfo.files.legacy) {
   Test-Case 'legacy-install-and-upgrade' {
     $legacy=Join-Path $work 'legacy.exe'; Copy-Item (Join-Path $inputDir 'legacy.exe') $legacy
     Assert-True ((Hash-At $legacy) -ceq $inputInfo.files.legacy.sha256) 'Legacy hash mismatch.'
     Assert-True ((Run-Binary $legacy '/S /currentuser') -eq 0) 'Legacy install failed.'; Installed; Preserve-Data
     Assert-True ((Run-Binary $candidate '/S /currentuser') -eq 0) 'Legacy upgrade failed.'; Installed; Assert-CandidatePayload; Preserve-Data
   }
   Test-Case 'clean-candidate-install-after-legacy' { Invoke-OrdinaryUninstall; Assert-True ((Run-Binary $candidate '/S /currentuser') -eq 0) 'Clean reinstall failed.'; Installed; Assert-CandidatePayload; Preserve-Data }
 } else {
   Not-Run 'legacy-install-and-upgrade' 'No reviewed legacy installer supplied.'
   Test-Case 'fresh-candidate-install' { Assert-True ((Run-Binary $candidate '/S /currentuser') -eq 0) 'Fresh install failed.'; Installed; Assert-CandidatePayload; Preserve-Data }
 }
 Test-Case 'fresh-shortcut-app-identity' { Assert-ShortcutIdentity; Preserve-Data }
 Test-Case 'silent-same-version-upgrade' { Assert-True ((Run-Binary $candidate '/S /currentuser') -eq 0) 'Silent upgrade failed.'; Installed; Assert-CandidatePayload; Preserve-Data }
 Test-Case 'upgraded-shortcut-app-identity' { Assert-ShortcutIdentity; Preserve-Data }
 Test-Case 'reject-legacy-custom-registry-path' {
   $entry=Uninstall-Entry; $guid=$entry.PSChildName
   # Resolve install key by exact InstallLocation, not by guessing GUID format.
   $keys=@(Get-ChildItem 'HKCU:\Software' | Where-Object { (Get-ItemProperty $_.PSPath -Name InstallLocation -ErrorAction SilentlyContinue).InstallLocation -eq $install })
   Assert-True ($keys.Count -eq 1) 'Could not uniquely identify install registration.'
   $key=$keys[0].PSPath; $before=Snapshot $install
   Set-ItemProperty -LiteralPath $key -Name InstallLocation -Value $testLibrary
   Expect-Refusal $candidate '/S /currentuser'; Preserve-Data; Assert-True ((Snapshot $install) -ceq $before) 'Old installation changed.'
   Assert-True ((Get-ItemProperty -LiteralPath $key).InstallLocation -ceq $testLibrary) 'Legacy registration changed.'
   Set-ItemProperty -LiteralPath $key -Name InstallLocation -Value $install
 }
 # Keep the same unsafe fixture for two independent refusal cases. Never
 # clean up after a failed case or continue in a potentially damaged guest.
 $unknown=Join-Path $install 'resources\user-owned.stl'; Set-Content -LiteralPath $unknown -Value 'user file'
 $before=Snapshot $install
 Test-Case 'reject-unexpected-file-upgrade' {
   Expect-Refusal $candidate '/S /currentuser'; Assert-True ((Snapshot $install) -ceq $before) 'Upgrade changed files.'; Installed; Preserve-Data
 }
 Test-Case 'reject-unexpected-file-uninstall' {
   Expect-UninstallRefusal; Assert-True ((Snapshot $install) -ceq $before) 'Uninstall changed files.'; Installed; Preserve-Data
 }
 Remove-Item -LiteralPath $unknown
 $dir=Join-Path $install 'resources\7zip'; $saved=Join-Path $work 'saved-7zip'
 Move-Item -LiteralPath $dir -Destination $saved
 $before=Snapshot $saved; New-Item -ItemType Junction -Path $dir -Target $testLibrary | Out-Null
 function Preserve-Junction {
   Preserve-Data
   Assert-True ((Get-Item -LiteralPath $dir -Force).Attributes -band [IO.FileAttributes]::ReparsePoint) 'Nested junction changed.'
   Assert-True ((Snapshot $saved) -ceq $before) 'Saved payload changed.'
   Installed
 }
 Test-Case 'reject-nested-junction-upgrade' { Expect-Refusal $candidate '/S /currentuser'; Preserve-Junction }
 Test-Case 'reject-nested-junction-uninstall' { Expect-UninstallRefusal; Preserve-Junction }
 [IO.Directory]::Delete($dir,$false); Move-Item -LiteralPath $saved -Destination $dir; Installed
 Test-Case 'reject-app-data-deletion-uninstall' { $before=Snapshot $install; Expect-UninstallRefusal '/S /currentuser --delete-app-data'; Assert-True ((Snapshot $install) -ceq $before) 'Uninstall changed files.'; Installed; Preserve-Data }
 Test-Case 'ordinary-uninstall-and-reinstall' { Invoke-OrdinaryUninstall; Assert-True ((Run-Binary $candidate '/S /currentuser') -eq 0) 'Reinstall failed.'; Installed; Assert-CandidatePayload; Preserve-Data }
 if ($admin) { Not-Run 'non-administrator-token' 'Test token is elevated; test separately in a standard-user VM.' } else { $results.Add(@{name='non-administrator-token';status='passed'}) }
 # Run a true symbolic-link test if the disposable guest supports creation.
 $linkDir=Join-Path $install 'resources\7zip'; $linkSaved=Join-Path $work 'symlink-saved-7zip'
 Move-Item -LiteralPath $linkDir -Destination $linkSaved
 $created=$false
 try { New-Item -ItemType SymbolicLink -Path $linkDir -Target $testLibrary -ErrorAction Stop | Out-Null; $created=$true } catch { Not-Run 'symbolic-link-specific' 'Symbolic link creation unavailable in this test token.' }
 if ($created) {
   $linkBefore=Snapshot $linkSaved
   function Preserve-SymbolicLink { Preserve-Data; Assert-True ((Get-Item -LiteralPath $linkDir -Force).Attributes -band [IO.FileAttributes]::ReparsePoint) 'Symbolic link changed.'; Assert-True ((Snapshot $linkSaved) -ceq $linkBefore) 'Saved payload changed.'; Installed }
   Test-Case 'symbolic-link-specific-upgrade' { Expect-Refusal $candidate '/S /currentuser'; Preserve-SymbolicLink }
   Test-Case 'symbolic-link-specific-uninstall' { Expect-UninstallRefusal; Preserve-SymbolicLink }
   [IO.Directory]::Delete($linkDir,$false)
 }
 Move-Item -LiteralPath $linkSaved -Destination $linkDir
 Installed
 # Test a real interrupted upgrade before the fresh-install interruption.
 # Capture the complete accepted payload and both exact registry keys first.
 # The old uninstaller deletes those keys only after removing its payload.
 # A newly appearing payload after both keys disappear proves extraction of
 # the replacement has started, not just that the installer process exists.
 $upgradeBefore=Snapshot $install
 $oldEntry=Uninstall-Entry
 $oldUninstallKey=$oldEntry.PSPath
 $oldInstallKeys=@(Get-ChildItem 'HKCU:\Software' | Where-Object { (Get-ItemProperty $_.PSPath -Name InstallLocation -ErrorAction SilentlyContinue).InstallLocation -eq $install })
 Assert-True ($oldInstallKeys.Count -eq 1) 'Expected one install registry key before interrupted upgrade.'
 $oldInstallKey=$oldInstallKeys[0].PSPath
 $upgrade=Start-Process -FilePath $candidate -ArgumentList '/S /currentuser' -PassThru
 $upgradeObserved=$false; $upgradeDeadline=[DateTime]::UtcNow.AddSeconds(150)
 while (-not $upgrade.HasExited -and [DateTime]::UtcNow -lt $upgradeDeadline) {
   if (-not (Test-Path -LiteralPath $oldInstallKey) -and -not (Test-Path -LiteralPath $oldUninstallKey) -and ((Test-Path -LiteralPath (Join-Path $install 'STL Library Manager.exe') -PathType Leaf) -or (Test-Path -LiteralPath (Join-Path $install 'resources\app.asar') -PathType Leaf))) {
     $upgradeObserved=$true; break
   }
   Start-Sleep -Milliseconds 25
   $upgrade.Refresh()
 }
 if ($upgradeObserved -and -not $upgrade.HasExited) {
   Test-Case 'interrupted-upgrade' {
     & "$env:SystemRoot\System32\taskkill.exe" /PID $upgrade.Id /T /F | Out-Null
     Assert-True ($LASTEXITCODE -eq 0) 'Could not interrupt the observed upgrade process tree.'
     Assert-True ($upgrade.WaitForExit(10000)) 'Upgrade process still running.'
     Start-Sleep -Seconds 2
     Preserve-Data
     Assert-True (-not (Test-Path -LiteralPath $oldInstallKey)) 'Upgrade registration already recreated or partially written; stop for review.'
     Assert-True (-not (Test-Path -LiteralPath $oldUninstallKey)) 'Uninstall registration already recreated or partially written; stop for review.'
     $script:partialUpgrade=Snapshot $install
     Assert-True ($script:partialUpgrade -ne '<absent>' -and $script:partialUpgrade.Length -gt 0) 'No interrupted replacement payload to inspect.'
     $operations.Add(@{case=$script:currentCase;operation='interrupted-upgrade-observed';phase='replacement-payload-after-old-registration-removal';exitCode=$upgrade.ExitCode;payloadMatchesOriginal=($script:partialUpgrade -ceq $upgradeBefore);utc=[DateTime]::UtcNow.ToString('o')})
   }
   Test-Case 'interrupted-upgrade-retry-refused' {
     Expect-Refusal $candidate '/S /currentuser'
     Assert-True ((Snapshot $install) -ceq $script:partialUpgrade) 'Retry changed partial replacement files.'
     Assert-True (-not (Test-Path -LiteralPath $oldInstallKey) -and -not (Test-Path -LiteralPath $oldUninstallKey)) 'Retry created registration.'
     Preserve-Data
   }
   Test-Case 'interrupted-upgrade-quarantine-and-reinstall' {
     # Disposable guest only. The installer must never delete an unregistered
     # nonempty target automatically. Preserve the complete partial directory.
     $quarantine=Join-Path (Split-Path -Parent $install) ('STL-Safety-quarantine-'+[guid]::NewGuid().ToString('N'))
     Assert-True (-not (Test-Path -LiteralPath $quarantine)) 'Quarantine already exists.'
     Assert-True (-not ((Get-Item -LiteralPath $install -Force).Attributes -band [IO.FileAttributes]::ReparsePoint)) 'Partial root redirected.'
     Assert-True ((Snapshot $install) -ceq $script:partialUpgrade) 'Partial payload changed before quarantine.'
     [IO.Directory]::Move($install,$quarantine)
     Assert-True ((Snapshot $quarantine) -ceq $script:partialUpgrade) 'Quarantine changed partial payload.'
     Assert-True ((Run-Binary $candidate '/S /currentuser') -eq 0) 'Recovery reinstall failed.'
     Installed; Assert-CandidatePayload; Preserve-Data
     Assert-True ((Snapshot $install) -ceq $upgradeBefore) 'Recovered installed payload differs from pre-upgrade payload.'
     Assert-True ((Snapshot $quarantine) -ceq $script:partialUpgrade) 'Recovery changed quarantined payload.'
   }
 } else {
   if (-not $upgrade.HasExited) { throw 'Upgrade interruption observation timed out; discard the disposable guest.' }
   Assert-True ($upgrade.ExitCode -eq 0) 'Upgrade failed before interruption observation.'
   Installed; Preserve-Data
   Assert-True ((Snapshot $install) -ceq $upgradeBefore) 'Completed upgrade differs from baseline.'
   Not-Run 'interrupted-upgrade' 'Upgrade completed before replacement extraction could be interrupted.'
   Not-Run 'interrupted-upgrade-retry-refused' 'No interrupted replacement to test.'
   Not-Run 'interrupted-upgrade-quarantine-and-reinstall' 'No interrupted replacement to recover.'
 }
 # Interruption is intentionally last. Do not attempt recovery in the damaged guest.
 Test-Case 'prepare-interruption-fresh-target' { Invoke-OrdinaryUninstall; Assert-True (-not (Test-Path -LiteralPath (Join-Path $install 'STL Library Manager.exe'))) 'Application remained.' }
 $p=Start-Process -FilePath $candidate -ArgumentList '/S /currentuser' -PassThru
 $observed=$false; $deadline=[DateTime]::UtcNow.AddSeconds(150)
 while (-not $p.HasExited -and [DateTime]::UtcNow -lt $deadline) {
   if (Test-Path -LiteralPath (Join-Path $install 'STL Library Manager.exe') -PathType Leaf) { $observed=$true; break }
   Start-Sleep -Milliseconds 50
   $p.Refresh()
 }
 if ($observed -and -not $p.HasExited) {
   Test-Case 'interrupted-fresh-install' {
     # Kill only the launched process tree in the disposable guest, never unrelated processes.
     & "$env:SystemRoot\System32\taskkill.exe" /PID $p.Id /T /F | Out-Null
     Assert-True ($LASTEXITCODE -eq 0) 'Could not interrupt the observed installer process tree.'
     Assert-True ($p.WaitForExit(10000)) 'Installer still running.'
     Start-Sleep -Seconds 2; Preserve-Data
   }
 } else {
   if (-not $p.HasExited) { throw 'Interruption observation timed out; close the disposable guest.' }
   Assert-True ($p.ExitCode -eq 0) 'Install failed before interruption observation.'; Preserve-Data
   Not-Run 'interrupted-fresh-install' 'Installer completed before a safe interruption could be observed.'
 }
 Save-Report 'automated-cases-passed'; Write-Host 'Automated cases passed. Review explicit not-run cases before acceptance.'
} catch { Save-Report 'failed'; Write-Host $_.Exception.Message -ForegroundColor Red; throw }
