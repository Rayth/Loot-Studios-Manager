import test from 'node:test';
import assert from 'node:assert/strict';
import {readFile} from 'node:fs/promises';
const script=()=>readFile(new URL('../scripts/collect-runtime-source.sh',import.meta.url),'utf8');
test('runtime source collection pins the exact accepted candidate and source graph',async()=>{
 const text=await script();
 for(const sha of ['5be310e6f2e0fe786f6496fb7cfbf113f99c8139','1a2e4e6fe632976b81792a677a258fff32de7c05','9db86ce5b5b454dfc96c435f9f0723012980c37f','a88ef7adc9994f0dd062fc5f2c8bbe9a3b150bea','cd214d64bfe65edeee5c6ea292779724f700ae278f21c6d327c117af87202385'])assert.ok(text.includes(sha));
 assert.match(text,/git hash-object/);assert.match(text,/rev-parse FETCH_HEAD/);assert.match(text,/git .*apply --check/);assert.match(text,/git .*apply --index/);assert.match(text,/write-tree/);assert.match(text,/sha256sum --strict -c/);assert.match(text,/Official FFmpeg DLL differs/);assert.match(text,/source-collected-not-release-approval/);
});
test('runtime source evidence is a separate read-only workflow, never a publication or build',async()=>{
 const text=await readFile(new URL('../.github/workflows/runtime-source-evidence.yml',import.meta.url),'utf8');assert.match(text,/workflow_dispatch/);assert.match(text,/contents: read/);assert.match(text,/persist-credentials: false/);assert.match(text,/collect-runtime-source\.sh/);assert.match(text,/if: always\(\)/);assert.match(text,/stage6b-runtime-source-evidence-/);assert.doesNotMatch(text,/contents: write|gh release create|npm run dist:win|signpath/);
});
test('alternate runtime probe pins the accepted installer and official alternate archive, tests only disposable copies',async()=>{
 const text=await readFile(new URL('../scripts/probe-alternate-ffmpeg.ps1',import.meta.url),'utf8');
 for(const sha of ['f6f846c39c109b4bf2a601d2370519690cc6a3910e6564471cb368292ede182d','cd214d64bfe65edeee5c6ea292779724f700ae278f21c6d327c117af87202385','efc62d5b97290331b2edde98c6d818b4d53b645a4274f7e24c640908bf16dfc8'])assert.ok(text.includes(sha));
 assert.match(text,/github-hosted/);assert.match(text,/Installed payload mismatch/);assert.match(text,/Copy-Item -LiteralPath \$install -Destination \$replacement/);assert.match(text,/Copy-Item -LiteralPath \$alternate -Destination \(Join-Path \$replacement 'ffmpeg.dll'\)/);assert.match(text,/Test-Startup 'original'/);assert.match(text,/Test-Startup 'alternate'/);assert.match(text,/Original installed DLL changed/);assert.match(text,/renderer-health-passed-not-release-approval/);assert.match(text,/ffmpegLoadedFromCopy/);
});
test('alternate runtime workflow consumes only the fixed previous run, without building, signing or publishing',async()=>{
 const text=await readFile(new URL('../.github/workflows/runtime-alternate-probe.yml',import.meta.url),'utf8');assert.match(text,/run-id: 48452161169/);assert.match(text,/name: stage6b-test-inputs-1/);assert.match(text,/actions: read/);assert.match(text,/windows-2025/);assert.match(text,/persist-credentials: false/);assert.match(text,/if: always\(\)/);assert.doesNotMatch(text,/contents: write|gh release create|npm run dist:win|signpath/);
});
test('alternate probe persists primary evidence before cleanup and handles disappearing processes',async()=>{
 const text=await readFile(new URL('../scripts/probe-alternate-ffmpeg.ps1',import.meta.url),'utf8');
 assert.match(text,/\$report\.cases \+= \$case\s+Save-Report\s+try/);
 assert.match(text,/\$case\.error=\$_\.Exception\.Message; \$case\.errorStack=\$_\.ScriptStackTrace/);
 assert.match(text,/finally \{\s*# Save primary evidence before cleanup[^\n]*\s+Save-Report/);
 assert.match(text,/cleanupErrors/);assert.match(text,/Get-CopyProcesses/);assert.match(text,/\$child\.Path -ieq \$exe/);
 assert.match(text,/\$child\.Kill\(\)/);assert.doesNotMatch(text,/taskkill\.exe|Stop-Process -Id/);
 assert.match(text,/TotalSeconds -ge 5/);assert.match(text,/RedirectStandardOutput/);assert.match(text,/RedirectStandardError/);
 assert.match(text,/launchExitCode/);assert.match(text,/7e700613cfdf5df4a610aa46b45f955efb5212c0813278dfd6d2b2cb79241630/);
 assert.match(text,/Both startup cases must pass/);
});

test('alternate probe exercises the real packaged renderer and requires graceful shutdown before passing',async()=>{
 const text=await readFile(new URL('../scripts/probe-alternate-ffmpeg.ps1',import.meta.url),'utf8');
 assert.match(text,/--force-renderer-accessibility/);assert.match(text,/Add-Type -AssemblyName UIAutomationClient/);assert.match(text,/\$savedEnvironment/);assert.doesNotMatch(text,/Start-Process[^\n]* -Environment /);assert.match(text,/AutomationElement\]::FromHandle/);assert.match(text,/InvokePattern/);
 assert.match(text,/Bundled 7-Zip 26\.06 — ready/);assert.match(text,/v1\.0\.20/);assert.match(text,/Get started/);
 assert.match(text,/Invoke-RendererButton \$case \$exe 'Library Management'/);assert.match(text,/Collection overview/);assert.match(text,/Invoke-RendererButton \$case \$exe 'Settings'/);
 assert.match(text,/Save-ActiveLogs \$case[\s\S]*CloseMainWindow\(\)/);assert.match(text,/Assert-True \(\$case\.ffmpegLoadedFromCopy\)/);assert.match(text,/gracefulShutdown=\$true[\s\S]*status='passed'/);
 assert.doesNotMatch(text,/--remote-debugging-port|--no-sandbox|--disable-web-security/);
});

 test('graceful shutdown retains the dashboard handle before closure and requires a real numeric zero exit code',async()=>{
 const text=await readFile(new URL('../scripts/probe-alternate-ffmpeg.ps1',import.meta.url),'utf8');
 const shutdown=text.slice(text.indexOf("$case.phase='graceful-shutdown'"),text.indexOf("$case.gracefulShutdown=$true"));
 assert.match(shutdown,/\[System\.Diagnostics\.Process\]::GetProcessById\(\[int\]\$case\.windowPid\)/);
 assert.match(shutdown,/\$dashboardHandle=\$main\.Handle[\s\S]*CloseMainWindow\(\)[\s\S]*WaitForExit\(15000\)[\s\S]*\$case\.dashboardExitCode=\$main\.PSBase\.ExitCode/);
 assert.match(shutdown,/\$null -ne \$case\.dashboardExitCode -and \$case\.dashboardExitCode -is \[int\]/);
 assert.match(shutdown,/\$case\.dashboardExitCode -eq 0/);
 assert.match(shutdown,/finally \{ \$main\.Dispose\(\) \}/);
 assert.match(shutdown,/Child processes remained after ordinary shutdown/);
 assert.doesNotMatch(shutdown,/Kill\(|Stop-Process|\$main=Get-Process/);
});
