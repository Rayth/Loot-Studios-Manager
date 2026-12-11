import test from 'node:test';
import assert from 'node:assert/strict';
import {readFileSync} from 'node:fs';
import {mkdtemp,mkdir,writeFile,readFile,rm} from 'node:fs/promises';
import {tmpdir} from 'node:os';
import {join} from 'node:path';
import {gitBlob,rewriteShortcutCalls,verifiedRewrite,reviewedTemplates,withShortcutTemplates,assertNoWinShell} from '../scripts/nsis-shortcut-templates.mjs';
const read=(p:string)=>readFileSync(new URL('../'+p,import.meta.url),'utf8');
const counts={SetLnkAUMI:1,UninstShortcut:1,UninstAppUserModelId:1};
const source='  CreateShortCut "$newStartMenuLink" "$appExe"\n  WinShell::SetLnkAUMI "$newStartMenuLink" "${APP_ID}"\n  WinShell::UninstShortcut "$oldStartMenuLink"\n  WinShell::UninstAppUserModelId "${APP_ID}"\n  Delete "$oldStartMenuLink"\n';
test('replace only reviewed WinShell calls, retaining shortcut creation and removal',()=>{
 const result=rewriteShortcutCalls(source,counts);
 assert.match(result,/!include "\$\{BUILD_RESOURCES_DIR\}\\nsis-shortcuts\.nsh"/);
 assert.ok(result.includes('!insertmacro STL_SetShortcutAppId "$newStartMenuLink" "${APP_ID}"'));
 assert.ok(result.includes('!insertmacro STL_UnpinShortcut "$oldStartMenuLink"'));
 assert.ok(result.includes('!insertmacro STL_ClearAppDestinations "${APP_ID}"'));
 assert.ok(result.includes('CreateShortCut "$newStartMenuLink" "$appExe"'));
 assert.ok(result.includes('Delete "$oldStartMenuLink"'));
 assert.doesNotMatch(result,/WinShell::/i);
});
test('reject changed upstream templates, unexpected calls, arguments and counts',()=>{
 const bytes=Buffer.from(source);assert.doesNotThrow(()=>verifiedRewrite(bytes,{path:'test',blob:gitBlob(bytes),counts}));
 assert.throws(()=>verifiedRewrite(Buffer.from(source+' '),{path:'test',blob:gitBlob(bytes),counts}),/Unreviewed/);
 assert.throws(()=>rewriteShortcutCalls(source.replace('SetLnkAUMI "$newStartMenuLink','SetLnkAUMI "$other'),counts),/arguments/);
 assert.throws(()=>rewriteShortcutCalls(source+'WinShell::Other\n',counts),/reference/);
 assert.throws(()=>rewriteShortcutCalls(source,{...counts,SetLnkAUMI:2}),/count/);
 assert.equal(reviewedTemplates.length,2);
});
test('template overlay rejects unreviewed input and restores resolver without modifying original',async()=>{
 const dir=await mkdtemp(join(tmpdir(),'stl-test-shortcuts-'));try{
  await mkdir(join(dir,'include'));await writeFile(join(dir,'include','installer.nsh'),source);await writeFile(join(dir,'uninstaller.nsh'),source);
  const module={nsisTemplatesDir:dir};await assert.rejects(withShortcutTemplates(module,async()=>{assert.fail('build must not run');}),/Unreviewed/);
  assert.equal(module.nsisTemplatesDir,dir);assert.equal(await readFile(join(dir,'include','installer.nsh'),'utf8'),source);
 }finally{await rm(dir,{recursive:true,force:true});}
});
test('shortcut operations use standard System COM APIs and retain cleanup',()=>{
 const macros=read('assets/nsis-shortcuts.nsh');for(const name of ['IPersistFile::Load','IPropertyStore::SetValue','IPropertyStore::Commit','IPersistFile::Save','V_SetPointer','System::Free $7','ICustomDestinationList::DeleteList','IApplicationDestinations::RemoveAllDestinations','UnpinShortcut'])assert.ok(macros.includes(name));
 assert.doesNotMatch(macros,/WinShell::/);assert.match(read('scripts/build-win-v27-candidate.mjs'),/prepareShortcutOverlay\(join\(lib,'templates','nsis'\),overlay,reviewedV27Templates\)/);
});
test('both installer scopes reject WinShell, and workflow requires inspection and shortcut identity tests',()=>{
 for(const scope of ['installer','uninstaller'])assert.throws(()=>assertNoWinShell([{scope,member:'$PLUGINSDIR\\WinShell.dll'}]),/Unexpected WinShell/);
 assert.doesNotThrow(()=>assertNoWinShell([{scope:'installer',member:'$PLUGINSDIR\\System.dll'}]));
 const collector=read('scripts/collect-nsis-evidence.mjs');assert.match(collector,/assertNoWinShell\(embedded\)/);
 const workflow=read('.github/workflows/installer-safety.yml');assert.doesNotMatch(workflow,/continue-on-error: true\s+run: npm run review:nsis/);
 for(const label of ['fresh-shortcut-app-identity','upgraded-shortcut-app-identity']){assert.ok(workflow.includes(label));assert.ok(read('scripts/installer-safety-guest.ps1').includes(label));}
});

test('shortcut value uses standard pointer helper and frees both owned buffers',()=>{
 const macros=read('assets/nsis-shortcuts.nsh');
 assert.doesNotMatch(macros,/propsys::InitPropVariantFromString|SHStrDupW|ole32::PropVariantClear/i);
 assert.ok(macros.includes('${V_SetPointer} $5 ${VT_LPWSTR} $7'));
 assert.ok(macros.includes('System::Free $7'));
 assert.ok(macros.includes('System::Free $5'));
 assert.ok(macros.includes("${IPersistFile::Save} $1 '(p0,1).r8'"));
 assert.ok(macros.includes('${If} $8 == "0"'));
 assert.match(read('scripts/installer-safety-guest.ps1'),/Shortcut AppUserModelID mismatch \(\$location\): expected org\.stllibrarymanager\.desktop; actual/);
});

test('isolated native shortcut probe requires exact independent readbacks and hosted execution',async()=>{
 const {assertProbeEnvironment,assertProbeResult,probeSource,expectedId}=await import('../scripts/probe-nsis-shortcuts.mjs');
 const env={GITHUB_ACTIONS:'true',RUNNER_ENVIRONMENT:'github-hosted',RUNNER_OS:'Windows',GITHUB_EVENT_NAME:'workflow_dispatch',GITHUB_REPOSITORY:'Rayth/STL-Library-Manager',GITHUB_SHA:'a'.repeat(40),RUNNER_TEMP:'C:\\temp'};
 assert.doesNotThrow(()=>assertProbeEnvironment(env,'win32'));
 assert.throws(()=>assertProbeEnvironment({...env,RUNNER_ENVIRONMENT:'self-hosted'},'win32'));
 assert.throws(()=>assertProbeEnvironment(env,'linux'));
 const report={trace:'success|0',exitCode:0,properties:{direct:expectedId,shell:expectedId,targetMatches:true}};
 assert.doesNotThrow(()=>assertProbeResult(report));
 for(const properties of [{...report.properties,direct:''},{...report.properties,shell:''},{...report.properties,targetMatches:false}])assert.throws(()=>assertProbeResult({...report,properties}));
 assert.throws(()=>assertProbeResult({...report,trace:'IPropertyStore.SetValue|-1'}));
 assert.match(probeSource(),/!insertmacro STL_SetShortcutAppId "\$EXEDIR\\Probe shortcut\.lnk"/);
 assert.doesNotMatch(probeSource(),/ExecShell|ExecWait|\$DESKTOP|\$SMPROGRAMS/);
 const workflow=read('.github/workflows/installer-safety.yml');assert.ok(workflow.indexOf('node scripts/probe-nsis-shortcuts.mjs')<workflow.indexOf('npm run dist:win'));
});
