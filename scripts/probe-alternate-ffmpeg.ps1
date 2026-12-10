# Test only on a fresh hosted Windows VM, never on a user's PC or library.
param([Parameter(Mandatory)][string]$InputDirectory,[Parameter(Mandatory)][string]$OutputDirectory)
$ErrorActionPreference = 'Stop'
if ($env:GITHUB_ACTIONS -cne 'true' -or $env:RUNNER_ENVIRONMENT -cne 'github-hosted' -or $env:RUNNER_OS -cne 'Windows' -or $env:GITHUB_EVENT_NAME -cne 'workflow_dispatch' -or $env:GITHUB_REPOSITORY -cne 'Rayth/STL-Library-Manager') { throw 'Only the dedicated hosted Windows workflow is supported.' }
$expectedInput = Join-Path $env:RUNNER_TEMP 'alternate-ffmpeg-input'
$expectedOutput = Join-Path $env:RUNNER_TEMP 'alternate-ffmpeg-evidence'
if ([IO.Path]::GetFullPath($InputDirectory) -ine $expectedInput -or [IO.Path]::GetFullPath($OutputDirectory) -ine $expectedOutput) { throw 'Unexpected probe directories.' }
if (Test-Path -LiteralPath $OutputDirectory) { throw 'Evidence directory must be fresh.' }
New-Item -ItemType Directory -Path $OutputDirectory | Out-Null
$report = [ordered]@{schemaVersion=1;state='running';candidateRun='48452161169';candidateCommit='3ba8dec60c1244721c2df76d25a59861c14e6faf';candidateSha256='f6f846c39c109b4bf2a601d2370519690cc6a3910e6564471cb368292ede182d';electronVersion='45.6.1';originalDllSha256='cd214d64bfe65edeee5c6ea292779724f700ae278f21c6d327c117af87202385';alternateZipSha256='efc62d5b97290331b2edde98c6d818b4d53b645a4274f7e24c640908bf16dfc8';payloadChecks=0;cases=@();limitations='Startup and observed loaded modules only; no media decoding, source rebuild, modified-source binary test, standard-user acceptance, patent clearance or public release approval.'}
function Assert-True($condition,[string]$message) { if (-not $condition) { throw $message } }
function Sha([string]$path) { (Get-FileHash -LiteralPath $path -Algorithm SHA256).Hash.ToLowerInvariant() }
function Save-Report { $report | ConvertTo-Json -Depth 8 | Set-Content -LiteralPath (Join-Path $OutputDirectory 'alternate-ffmpeg-probe.json') -Encoding utf8 }
function Test-Startup([string]$label,[string]$dir,[string]$expectedHash) {
  $exe = Join-Path $dir 'STL Library Manager.exe'
  $dll = Join-Path $dir 'ffmpeg.dll'
  Assert-True ((Sha $dll) -ceq $expectedHash) 'Unexpected probe DLL hash.'
  $probeProfile = Join-Path $work "profile-$label"
  New-Item -ItemType Directory -Path $probeProfile | Out-Null
  $p = $null
  $case = [ordered]@{name=$label;status='failed';dllSha256=$expectedHash;windowTitle=$null;ffmpegLoadedFromCopy=$false;moduleInspectionErrors=@()}
  try {
    # Start only the application copy, with a separate empty profile for each case.
    $p = Start-Process -FilePath $exe -WorkingDirectory $dir -Environment @{APPDATA=$probeProfile} -PassThru
    $deadline = [DateTime]::UtcNow.AddSeconds(60)
    do {
      Start-Sleep -Milliseconds 500
      $p.Refresh()
      Assert-True (-not $p.HasExited) "Application exited during $label startup."
      $case.windowTitle = $p.MainWindowTitle
    } until (($p.MainWindowHandle -ne 0 -and $p.MainWindowTitle -ceq 'STL Library Manager') -or [DateTime]::UtcNow -ge $deadline)
    Assert-True ($p.MainWindowHandle -ne 0 -and $p.MainWindowTitle -ceq 'STL Library Manager') "Expected application window not observed ($label)."
    Start-Sleep -Seconds 5
    $p.Refresh()
    Assert-True (-not $p.HasExited -and $p.MainWindowTitle -ceq 'STL Library Manager') "Application window did not remain open ($label)."
    # Delay-loaded FFmpeg may not be used at startup. Record, rather than infer, loading.
    foreach ($child in @(Get-Process -Name 'STL Library Manager' -ErrorAction SilentlyContinue)) {
      try {
        if ($child.Path -ine $exe) { continue }
        $modules = @($child.Modules)
      } catch { $case.moduleInspectionErrors += $_.Exception.Message; continue }
      foreach ($module in $modules) {
        if ($module.ModuleName -ieq 'ffmpeg.dll') {
          Assert-True ($module.FileName -ieq $dll) 'FFmpeg loaded from an unexpected path.'
          $case.ffmpegLoadedFromCopy = $true
        }
      }
    }
    Assert-True ((Sha $dll) -ceq $expectedHash) 'Probe DLL changed during execution.'
    $case.status='passed'
  } finally {
    if ($p -and -not $p.HasExited) { & taskkill.exe /PID $p.Id /T /F | Out-Null }
    # Only terminate any remaining processes whose executable is this disposable copy.
    foreach ($child in @(Get-Process -Name 'STL Library Manager' -ErrorAction SilentlyContinue)) {
      if ($child.Path -ieq $exe) { Stop-Process -Id $child.Id -Force -ErrorAction Stop }
    }
    $report.cases += $case
    Save-Report
  }
}
try {
  Save-Report
  $work = Join-Path $env:RUNNER_TEMP ('stl-ffmpeg-probe-' + [guid]::NewGuid().ToString('N'))
  New-Item -ItemType Directory -Path $work | Out-Null
  $install = Join-Path $env:LOCALAPPDATA 'Programs\STL Library Manager'
  $actualProfile = Join-Path $env:APPDATA 'STL Library Manager'
  Assert-True (-not (Test-Path -LiteralPath $install) -and -not (Test-Path -LiteralPath $actualProfile)) 'VM is not clean.'
  $candidate=Join-Path $InputDirectory 'candidate.exe'
  Assert-True ((Sha $candidate) -ceq $report.candidateSha256) 'Accepted installer hash mismatch.'
  $inputs=Get-Content -Raw -LiteralPath (Join-Path $InputDirectory 'inputs.json') | ConvertFrom-Json
  Assert-True ($inputs.sourceCommit -ceq $report.candidateCommit -and $inputs.files.candidate.sha256 -ceq $report.candidateSha256 -and @($inputs.payload).Count -eq 92) 'Unexpected accepted candidate metadata.'
  $installer=Start-Process -FilePath $candidate -ArgumentList '/S /currentuser' -PassThru
  Assert-True ($installer.WaitForExit(180000)) 'Installer timed out; discard VM.'
  Assert-True ($installer.ExitCode -eq 0) 'Accepted installer failed.'
  $seen=[System.Collections.Generic.HashSet[string]]::new([StringComparer]::OrdinalIgnoreCase)
  foreach ($row in $inputs.payload) {
    $rel=[string]$row.path
    Assert-True ($rel -match '^[^\\/:]+(?:/[^\\/:]+)*$' -and @($rel.Split('/') | Where-Object { $_ -in @('.','..') }).Count -eq 0 -and $seen.Add($rel)) 'Unsafe or duplicate payload path.'
    $file=Join-Path $install $rel
    $item=Get-Item -LiteralPath $file -Force
    Assert-True (-not $item.PSIsContainer -and -not ($item.Attributes -band [IO.FileAttributes]::ReparsePoint) -and $item.Length -eq $row.size -and (Sha $file) -ceq $row.sha256) "Installed payload mismatch: $rel"
    $report.payloadChecks++
  }
  Assert-True ((Sha (Join-Path $install 'ffmpeg.dll')) -ceq $report.originalDllSha256) 'Original DLL mismatch.'
  $zip=Join-Path $work 'ffmpeg-v45.6.1-win32-x64.zip'
  Invoke-WebRequest -Uri 'https://github.com/electron/electron/releases/download/v45.6.1/ffmpeg-v45.6.1-win32-x64.zip' -OutFile $zip -TimeoutSec 120
  Assert-True ((Sha $zip) -ceq $report.alternateZipSha256) 'Official alternate archive checksum mismatch.'
  Add-Type -AssemblyName System.IO.Compression.FileSystem
  $archive=[IO.Compression.ZipFile]::OpenRead($zip)
  $alternate=Join-Path $work 'ffmpeg.dll'
  try {
    $members=@($archive.Entries | Where-Object { $_.FullName -ceq 'ffmpeg.dll' })
    Assert-True ($members.Count -eq 1 -and $members[0].Length -gt 0 -and $members[0].Length -lt 10000000) 'Unexpected alternate DLL archive member.'
    [IO.Compression.ZipFileExtensions]::ExtractToFile($members[0],$alternate,$false)
  } finally { $archive.Dispose() }
  $report.alternateDllSha256=Sha $alternate
  $report.alternateDllSize=(Get-Item -LiteralPath $alternate).Length
  Assert-True ($report.alternateDllSha256 -cne $report.originalDllSha256) 'Alternate DLL unexpectedly identical to original.'
  # Never modify the installed payload; use independent test copies.
  $baseline=Join-Path $work 'baseline'; $replacement=Join-Path $work 'replacement'
  Copy-Item -LiteralPath $install -Destination $baseline -Recurse
  Copy-Item -LiteralPath $install -Destination $replacement -Recurse
  Copy-Item -LiteralPath $alternate -Destination (Join-Path $replacement 'ffmpeg.dll') -Force
  Test-Startup 'original' $baseline $report.originalDllSha256
  Test-Startup 'alternate' $replacement $report.alternateDllSha256
  Assert-True ((Sha (Join-Path $install 'ffmpeg.dll')) -ceq $report.originalDllSha256) 'Original installed DLL changed.'
  $report.state='startup-passed-not-release-approval'
} catch {
  $report.state='failed'; $report.error=$_.Exception.Message
  throw
} finally { Save-Report }
