# Test only on a fresh hosted Windows VM, never on a user's PC or library.
param([Parameter(Mandatory)][string]$InputDirectory,[Parameter(Mandatory)][string]$OutputDirectory)
$ErrorActionPreference = 'Stop'
if ($env:GITHUB_ACTIONS -cne 'true' -or $env:RUNNER_ENVIRONMENT -cne 'github-hosted' -or $env:RUNNER_OS -cne 'Windows' -or $env:GITHUB_EVENT_NAME -cne 'workflow_dispatch' -or $env:GITHUB_REPOSITORY -cne 'Rayth/STL-Library-Manager') { throw 'Only the dedicated hosted Windows workflow is supported.' }
$expectedInput = Join-Path $env:RUNNER_TEMP 'alternate-ffmpeg-input'
$expectedOutput = Join-Path $env:RUNNER_TEMP 'alternate-ffmpeg-evidence'
if ([IO.Path]::GetFullPath($InputDirectory) -ine $expectedInput -or [IO.Path]::GetFullPath($OutputDirectory) -ine $expectedOutput) { throw 'Unexpected probe directories.' }
if (Test-Path -LiteralPath $OutputDirectory) { throw 'Evidence directory must be fresh.' }
New-Item -ItemType Directory -Path $OutputDirectory | Out-Null
$report = [ordered]@{schemaVersion=3;state='running';candidateRun='48452161169';candidateCommit='3ba8dec60c1244721c2df76d25a59861c14e6faf';candidateSha256='f6f846c39c109b4bf2a601d2370519690cc6a3910e6564471cb368292ede182d';electronVersion='45.6.1';originalDllSha256='cd214d64bfe65edeee5c6ea292779724f700ae278f21c6d327c117af87202385';alternateZipSha256='efc62d5b97290331b2edde98c6d818b4d53b645a4274f7e24c640908bf16dfc8';payloadChecks=0;cases=@();limitations='Startup, accessibility-based local renderer navigation, IPC readiness, observed loaded modules and graceful shutdown only; no supplier access, media decoding, source rebuild, modified-source binary test, standard-user acceptance, patent clearance or public release approval.'}
function Assert-True($condition,[string]$message) { if (-not $condition) { throw $message } }
function Sha([string]$path) { (Get-FileHash -LiteralPath $path -Algorithm SHA256).Hash.ToLowerInvariant() }
function Save-Report { $report | ConvertTo-Json -Depth 8 | Set-Content -LiteralPath (Join-Path $OutputDirectory 'alternate-ffmpeg-probe.json') -Encoding utf8 }
# Electron child processes can exit between enumeration and inspection. Only return
# live processes whose executable path is the exact disposable copy.
function Get-CopyProcesses([string]$exe, $case) {
  foreach ($child in @(Get-Process -Name 'STL Library Manager' -ErrorAction SilentlyContinue)) {
    try {
      if (-not $child.HasExited -and $child.Path -ieq $exe) { $child }
    } catch {
      if ($case.processInspectionErrors.Count -lt 30) { $case.processInspectionErrors += $_.Exception.Message }
    }
  }
}
# Observe the real packaged renderer through Windows UI Automation, without enabling
# remote debugging, modifying app.asar, accessing the supplier or changing settings.
function Get-WindowRoot($case,[string]$exe) {
  $window=Get-Process -Id $case.windowPid -ErrorAction Stop
  $window.Refresh()
  Assert-True (-not $window.HasExited -and $window.Path -ieq $exe -and $window.MainWindowHandle -ne 0 -and $window.MainWindowTitle -ceq 'STL Library Manager') 'Expected dashboard process no longer owns its window.'
  [System.Windows.Automation.AutomationElement]::FromHandle($window.MainWindowHandle)
}
function Get-RendererNames($root) {
  $nodes=$root.FindAll([System.Windows.Automation.TreeScope]::Descendants,[System.Windows.Automation.Condition]::TrueCondition)
  foreach ($node in $nodes) {
    try { $name=$node.Current.Name; if ($name) { ($name -replace '\s+',' ').Trim() } } catch [System.Windows.Automation.ElementNotAvailableException] {}
  }
}
function Wait-RendererNames($case,[string]$exe,[string[]]$required) {
  $deadline=[DateTime]::UtcNow.AddSeconds(30)
  do {
    $root=Get-WindowRoot $case $exe
    $names=@(Get-RendererNames $root)
    $case.lastAccessibilityNames=@($names | Select-Object -Unique -First 120)
    Save-Report
    $missing=@($required | Where-Object { $_ -cnotin $names })
    if ($missing.Count -eq 0) { return }
    Start-Sleep -Milliseconds 500
  } while ([DateTime]::UtcNow -lt $deadline)
  throw "Expected renderer accessibility text missing: $($missing -join '; ')"
}
function Invoke-RendererButton($case,[string]$exe,[string]$name) {
  $root=Get-WindowRoot $case $exe
  $nameCondition=[System.Windows.Automation.PropertyCondition]::new([System.Windows.Automation.AutomationElement]::NameProperty,$name)
  $typeCondition=[System.Windows.Automation.PropertyCondition]::new([System.Windows.Automation.AutomationElement]::ControlTypeProperty,[System.Windows.Automation.ControlType]::Button)
  $condition=[System.Windows.Automation.AndCondition]::new($nameCondition,$typeCondition)
  $button=$root.FindFirst([System.Windows.Automation.TreeScope]::Descendants,$condition)
  Assert-True ($null -ne $button -and $button.Current.IsEnabled) "Renderer navigation button not available: $name"
  $pattern=$button.GetCurrentPattern([System.Windows.Automation.InvokePattern]::Pattern)
  $pattern.Invoke()
}
function Save-ActiveLogs($case) {
  $rendererCrash=$false
  foreach ($key in @('stdout','stderr','electronLog')) {
    $source=Join-Path $OutputDirectory $case[$key]
    if (Test-Path -LiteralPath $source) {
      $text=Get-Content -LiteralPath $source -Raw
      $target=Join-Path $OutputDirectory ("$($case.name)-active-$key.txt")
      Set-Content -LiteralPath $target -Value $text -Encoding utf8
      if ($text -match 'Renderer process crashed|Render process gone|renderer process exited unexpectedly') { $rendererCrash=$true }
    }
  }
  $case.activeRendererCrash=$rendererCrash
  Assert-True (-not $rendererCrash) 'Renderer crash reported before shutdown.'
}
function Test-Startup([string]$label,[string]$dir,[string]$expectedHash) {
  $exe = Join-Path $dir 'STL Library Manager.exe'
  $dll = Join-Path $dir 'ffmpeg.dll'
  $probeProfile = Join-Path $work "profile-$label"
  $p = $null
  $case = [ordered]@{name=$label;status='running';phase='prepare';dllSha256=$expectedHash;launchPid=$null;launchExitCode=$null;dashboardExitCode=$null;dashboardHandleRetained=$false;windowPid=$null;windowTitle=$null;ffmpegLoadedFromCopy=$false;rendererChecks=@();lastAccessibilityNames=@();activeRendererCrash=$null;gracefulShutdown=$false;processInspectionErrors=@();moduleInspectionErrors=@();cleanupErrors=@();stdout="$label-stdout.txt";stderr="$label-stderr.txt";electronLog="$label-electron.log"}
  # Persist the case before launch, and preserve the primary exception before cleanup.
  $report.cases += $case
  Save-Report
  try {
    Assert-True ((Sha $dll) -ceq $expectedHash) 'Unexpected probe DLL hash.'
    New-Item -ItemType Directory -Path $probeProfile | Out-Null
    $case.phase='launch'
    # Windows PowerShell 5.1 provides the .NET Framework UI Automation assemblies.
    # Start-Process inherits the temporary process environment; restore immediately.
    $savedEnvironment=@{}
    $launchEnvironment=@{APPDATA=$probeProfile;ELECTRON_ENABLE_LOGGING='1';ELECTRON_LOG_FILE=(Join-Path $OutputDirectory $case.electronLog)}
    foreach ($key in $launchEnvironment.Keys) { $savedEnvironment[$key]=[Environment]::GetEnvironmentVariable($key,'Process') }
    try {
      foreach ($key in $launchEnvironment.Keys) { [Environment]::SetEnvironmentVariable($key,$launchEnvironment[$key],'Process') }
      $p = Start-Process -FilePath $exe -WorkingDirectory $dir -ArgumentList '--enable-logging --force-renderer-accessibility' -RedirectStandardOutput (Join-Path $OutputDirectory $case.stdout) -RedirectStandardError (Join-Path $OutputDirectory $case.stderr) -PassThru
    } finally {
      foreach ($key in $savedEnvironment.Keys) { [Environment]::SetEnvironmentVariable($key,$savedEnvironment[$key],'Process') }
    }
    $case.launchPid=$p.Id
    $case.phase='wait-for-window'
    Save-Report
    $deadline = [DateTime]::UtcNow.AddSeconds(60)
    $stableSince = $null
    do {
      Start-Sleep -Milliseconds 500
      # A launcher or transient child may exit before the actual dashboard appears.
      # Require a live window belonging to this exact executable, stable for 5 seconds.
      try { if ($p.HasExited) { $case.launchExitCode=$p.ExitCode } } catch {
        if ($case.processInspectionErrors.Count -lt 30) { $case.processInspectionErrors += $_.Exception.Message }
      }
      $window = $null
      foreach ($child in @(Get-CopyProcesses $exe $case)) {
        try {
          $child.Refresh()
          if (-not $child.HasExited -and $child.MainWindowHandle -ne 0 -and $child.MainWindowTitle -ceq 'STL Library Manager') { $window=$child; break }
        } catch {
          if ($case.processInspectionErrors.Count -lt 30) { $case.processInspectionErrors += $_.Exception.Message }
        }
      }
      if ($null -eq $window) { $stableSince=$null; $case.windowPid=$null; $case.windowTitle=$null; continue }
      if ($case.windowPid -ne $window.Id -or $null -eq $stableSince) {
        $case.windowPid=$window.Id; $case.windowTitle='STL Library Manager'; $stableSince=[DateTime]::UtcNow
      }
    } until (($null -ne $stableSince -and ([DateTime]::UtcNow - $stableSince).TotalSeconds -ge 5) -or [DateTime]::UtcNow -ge $deadline)
    Assert-True ($null -ne $stableSince -and ([DateTime]::UtcNow - $stableSince).TotalSeconds -ge 5) "Expected application window not observed continuously for five seconds ($label); launch exit code: $($case.launchExitCode)."
    $case.phase='renderer-first-run'
    # These texts are populated by the real application renderer and IPC calls,
    # rather than merely checking for an existing native window title.
    $ready=@('v1.0.20','Get started','Bundled 7-Zip 26.06 — ready. No separate installation required.')
    Wait-RendererNames $case $exe $ready
    $case.rendererChecks += 'first-run-version-and-archive-ipc'
    $case.phase='renderer-navigation'
    Invoke-RendererButton $case $exe 'Library Management'
    Wait-RendererNames $case $exe @('Collection overview')
    $case.rendererChecks += 'library-management-navigation'
    Invoke-RendererButton $case $exe 'Settings'
    Wait-RendererNames $case $exe $ready
    $case.rendererChecks += 'settings-navigation'
    $case.phase='renderer-health'
    Start-Sleep -Seconds 10
    Wait-RendererNames $case $exe $ready
    Save-ActiveLogs $case
    $case.rendererChecks += 'renderer-remained-responsive'
    $case.phase='inspect-modules'
    foreach ($child in @(Get-CopyProcesses $exe $case)) {
      try { $modules = @($child.Modules) } catch { $case.moduleInspectionErrors += $_.Exception.Message; continue }
      foreach ($module in $modules) {
        if ($module.ModuleName -ieq 'ffmpeg.dll') {
          Assert-True ($module.FileName -ieq $dll) 'FFmpeg loaded from an unexpected path.'
          $case.ffmpegLoadedFromCopy = $true
        }
      }
    }
    Assert-True ((Sha $dll) -ceq $expectedHash) 'Probe DLL changed during execution.'
    Assert-True ($case.ffmpegLoadedFromCopy) 'Expected FFmpeg DLL was not observed loaded.'
    $case.phase='graceful-shutdown'
    Save-ActiveLogs $case
    # Open and retain a process handle BEFORE requesting closure. A PID-only
    # Process wrapper may lose access to the exit status once the process exits.
    # Read the underlying .NET property on that same live-acquired object.
    $main=[System.Diagnostics.Process]::GetProcessById([int]$case.windowPid)
    try {
      $dashboardHandle=$main.Handle
      Assert-True ($dashboardHandle -ne [IntPtr]::Zero -and $dashboardHandle -ne [IntPtr](-1)) 'Could not retain dashboard process handle.'
      $case.dashboardHandleRetained=$true
      $main.Refresh()
      Assert-True (-not $main.HasExited -and $main.MainModule.FileName -ieq $exe -and $main.MainWindowHandle -ne 0 -and $main.MainWindowTitle -ceq 'STL Library Manager') 'Dashboard process changed before shutdown.'
      Save-Report
      Assert-True ($main.CloseMainWindow()) 'Could not request ordinary window close.'
      Assert-True ($main.WaitForExit(15000)) 'Dashboard did not exit after ordinary window close.'
      Assert-True ($main.HasExited) 'Dashboard exit was not confirmed.'
      $case.dashboardExitCode=$main.PSBase.ExitCode
      if ($case.launchPid -eq $case.windowPid) { $case.launchExitCode=$case.dashboardExitCode }
      Save-Report
      Assert-True ($null -ne $case.dashboardExitCode -and $case.dashboardExitCode -is [int]) 'Dashboard exit code could not be retrieved from retained process handle.'
      Assert-True ($case.dashboardExitCode -eq 0) "Dashboard exited with code $($case.dashboardExitCode)."
    } finally { $main.Dispose() }
    $deadline=[DateTime]::UtcNow.AddSeconds(10)
    while (@(Get-CopyProcesses $exe $case).Count -gt 0 -and [DateTime]::UtcNow -lt $deadline) { Start-Sleep -Milliseconds 250 }
    Assert-True (@(Get-CopyProcesses $exe $case).Count -eq 0) 'Child processes remained after ordinary shutdown.'
    $case.gracefulShutdown=$true
    $case.phase='startup-complete'
    $case.status='passed'
  } catch {
    $case.status='failed'; $case.error=$_.Exception.Message; $case.errorStack=$_.ScriptStackTrace
  } finally {
    # Save primary evidence before cleanup, even if the process has already disappeared.
    Save-Report
    if ($case.status -eq 'failed' -and $null -eq $case.activeRendererCrash) {
      try { Save-ActiveLogs $case } catch { $case.activeLogError=$_.Exception.Message }
      Save-Report
    }
    try {
      for ($attempt=0; $attempt -lt 3; $attempt++) {
        $remaining=@(Get-CopyProcesses $exe $case)
        if ($remaining.Count -eq 0) { break }
        foreach ($child in $remaining) {
          try {
            if (-not $child.HasExited -and $child.Path -ieq $exe) { $child.Kill(); [void]$child.WaitForExit(3000) }
          } catch {
            # Normal process disappearance is not a cleanup failure. Never kill a
            # replacement PID or an unrelated executable by PID alone.
            $live=Get-Process -Id $child.Id -ErrorAction SilentlyContinue
            if ($live) {
              try { if (-not $live.HasExited -and $live.Path -ieq $exe) { $case.cleanupErrors += $_.Exception.Message } }
              catch { $case.cleanupErrors += $_.Exception.Message }
            }
          }
        }
        Start-Sleep -Milliseconds 250
      }
      if (@(Get-CopyProcesses $exe $case).Count -gt 0) { $case.cleanupErrors += 'Disposable copy still has running processes.' }
    } catch { $case.cleanupErrors += $_.Exception.Message }
    if ($case.cleanupErrors.Count -gt 0 -and $case.status -eq 'passed') {
      $case.status='failed'; $case.phase='cleanup'; $case.error='Unable to confirm clean shutdown of disposable copy.'
    }
    Save-Report
  }
  Assert-True ($case.status -eq 'passed') "Startup probe $label failed in $($case.phase): $($case.error)"
}
try {
  Save-Report
  Add-Type -AssemblyName UIAutomationClient
  Add-Type -AssemblyName UIAutomationTypes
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
  Invoke-WebRequest -Uri 'https://github.com/electron/electron/releases/download/v45.6.1/ffmpeg-v45.6.1-win32-x64.zip' -OutFile $zip -TimeoutSec 120 -UseBasicParsing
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
  Assert-True ($report.alternateDllSha256 -ceq '7e700613cfdf5df4a610aa46b45f955efb5212c0813278dfd6d2b2cb79241630' -and $report.alternateDllSize -eq 1675776) 'Alternate DLL does not match the previously verified member.'
  # Never modify the installed payload; use independent test copies.
  $baseline=Join-Path $work 'baseline'; $replacement=Join-Path $work 'replacement'
  Copy-Item -LiteralPath $install -Destination $baseline -Recurse
  Copy-Item -LiteralPath $install -Destination $replacement -Recurse
  Copy-Item -LiteralPath $alternate -Destination (Join-Path $replacement 'ffmpeg.dll') -Force
  Test-Startup 'original' $baseline $report.originalDllSha256
  Test-Startup 'alternate' $replacement $report.alternateDllSha256
  Assert-True ((Sha (Join-Path $install 'ffmpeg.dll')) -ceq $report.originalDllSha256) 'Original installed DLL changed.'
  Assert-True ($report.cases.Count -eq 2 -and @($report.cases | Where-Object { $_.status -eq 'passed' }).Count -eq 2) 'Both startup cases must pass.'
  $report.state='renderer-health-passed-not-release-approval'
} catch {
  $report.state='failed'; $report.error=$_.Exception.Message
  throw
} finally { Save-Report }
