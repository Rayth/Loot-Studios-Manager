import test from 'node:test';
import assert from 'node:assert/strict';
import {readFileSync} from 'node:fs';
import {join} from 'node:path';
import {nativePayloadOptions,rewriteNativeExtraction,approvedPluginNames,assertApprovedPlugins,assertNoUnapprovedPayloadComponents} from '../scripts/nsis-native-payload.mjs';
import {embeddedMembers} from '../scripts/collect-nsis-evidence.mjs';
import {validatePayloadManifest} from '../scripts/prepare-installer-sandbox.mjs';
const read=(p:string)=>readFileSync(new URL('../'+p,import.meta.url),'utf8');
const pkg=JSON.parse(read('package.json'));
const root=join(process.cwd(),'fixture with spaces');
const archive=join(root,'release',`${pkg.name}-${pkg.version}-x64.nsis.7z`);
const defines=()=>({APP_64:archive,COMPRESSION_METHOD:'7z',APP_64_UNPACKED_SIZE:'20',ESTIMATED_SIZE:20});
const commands=()=>({SetCompressor:'zlib'});
const checks={checkDirectory:async(p:string)=>assert.equal(p,join(root,'release','win-unpacked')),checkArchive:async(p:string)=>{assert.equal(p,archive);return {size:100,sha256:'a'.repeat(64)};}};
test('native embedding selects the exact unpacked x64 payload and retains architecture, compression and size guards',async()=>{
 const hook=nativePayloadOptions(root,pkg,checks);const d=defines();const c=commands();assert.equal(await hook.configure([d,c]),false);
 assert.deepEqual(d,{...defines(),APP_BUILD_DIR:join(root,'release','win-unpacked')});assert.deepEqual(c,commands());assert.doesNotThrow(hook.assertUsed);
 await assert.rejects(hook.configure([defines(),commands()]),/Unexpected/);assert.throws(hook.assertUsed,/exactly once/);
 assert.match(read('scripts/build-win-v27-candidate.mjs'),/effectiveOptionComputed:native\.configure/);
});
test('native payload hook fails closed for absent invocation, differential, web, other architecture, zip or foreign staging paths',async()=>{
 assert.throws(nativePayloadOptions(root,pkg,checks).assertUsed,/not invoked/);
 for(const nsis of [{differentialPackage:true},{useZip:true},{perMachine:true},{packElevateHelper:true},{script:'custom.nsi'}])assert.throws(()=>nativePayloadOptions(root,{...pkg,build:{...pkg.build,nsis:{...pkg.build.nsis,...nsis}}},checks),/reviewed full/);
 for(const change of [{APP_64:'other.7z'},{APP_32:'ia32'},{APP_ARM64:'arm64'},{APP_PACKAGE_URL:'web'},{APP_BUILD_DIR:'foreign'},{ZIP_COMPRESSION:null},{COMPRESSION_METHOD:'zip'}])await assert.rejects(nativePayloadOptions(root,pkg,checks).configure([{...defines(),...change},commands()]),/Unexpected/);
 await assert.rejects(nativePayloadOptions(root,pkg,checks).configure([defines(),{SetCompressor:'lzma'}]),/Unexpected/);
});
test('native extraction branch retains exact file embedding and cache copy but stops before registration on write errors',()=>{
 const native='  !ifdef APP_BUILD_DIR\n    File /r "${APP_BUILD_DIR}\\*.*"\n  !else';
 const template=native+'\n    !insertmacro extractEmbeddedAppPackage\n  !endif';const result=rewriteNativeExtraction(template);
 assert.match(result,/ClearErrors\n    File \/r/);assert.match(result,/File \/r[^\n]+\n    \$\{If\} \$\{Errors\}\n      SetErrorLevel 2\n      Quit/);assert.match(result,/SetOutPath \$INSTDIR/);assert.ok(result.includes('!insertmacro copyFile "$EXEPATH" "$LOCALAPPDATA\\${APP_INSTALLER_STORE_FILE}"'));
 assert.ok(result.includes('!insertmacro extractEmbeddedAppPackage'));assert.throws(()=>rewriteNativeExtraction('changed'),/Unreviewed/);assert.throws(()=>rewriteNativeExtraction(native+'\n'+native),/Unreviewed/);
});
test('native installer listing distinguishes exact production DLL paths from plug-ins and rejects missing, duplicate or unexpected members',()=>{
 const payloadFiles=[{path:'resources/7zip/7z.dll',sha256:'a'.repeat(64),size:1},{path:'ffmpeg.dll',sha256:'b'.repeat(64),size:2}];
 const base='----------\nPath = $PLUGINSDIR\\System.dll\nPath = Uninstall STL Library Manager.exe\n';
 const native=base+'Path = resources\\7zip\\7z.dll\nPath = $INSTDIR\\ffmpeg.dll\n';
 const parsed=embeddedMembers(native,{payloadFiles});assert.deepEqual(parsed.plugins,['$PLUGINSDIR\\System.dll']);assert.equal(parsed.payloadDlls.length,2);assert.equal(parsed.uninstaller,'Uninstall STL Library Manager.exe');
 assert.throws(()=>embeddedMembers(base,{payloadFiles}),/Missing native/);assert.throws(()=>embeddedMembers(native+'Path = ffmpeg.dll\n',{payloadFiles}),/Unexpected DLL/);assert.throws(()=>embeddedMembers(native+'Path = other.dll\n',{payloadFiles}),/Unexpected DLL/);assert.throws(()=>embeddedMembers(native+'Path = $PLUGINSDIR\\app-64.7z\n',{payloadFiles}),/Unexpected embedded/);
 assert.throws(()=>embeddedMembers('----------\nPath = $PLUGINSDIR\\System.dll\nPath = ffmpeg.dll\n',{nested:true,payloadFiles}),/Unexpected DLL/);
});
test('only the five reviewed plug-in binaries are accepted in each executable scope',()=>{
 const components=JSON.parse(read('legal/nsis/accepted-3.12-components.json')).components;
 const embedded=['installer','uninstaller'].flatMap(scope=>approvedPluginNames.map(name=>({scope,member:'$PLUGINSDIR\\'+name,...components[name],matches:[{path:name}]})));
 assert.doesNotThrow(()=>assertApprovedPlugins(embedded,components));
 assert.doesNotThrow(()=>assertApprovedPlugins(embedded.filter(x=>!x.member.endsWith('nsExec.dll')),components));
 for(const name of ['WinShell.dll','nsis7z.dll','nsisunz.dll','elevate.exe'])assert.throws(()=>assertNoUnapprovedPayloadComponents([{path:'resources/'+name}]),/Unexpected unapproved/);
 for(const name of ['WinShell.dll','nsis7z.dll','nsisunz.dll','other.dll'])assert.throws(()=>assertApprovedPlugins([...embedded,{scope:'installer',member:'$PLUGINSDIR\\'+name}],components),/Unexpected/);
 assert.throws(()=>assertApprovedPlugins(embedded.slice(1),components),/Missing or changed/);assert.throws(()=>assertApprovedPlugins([{...embedded[0],sha256:'bad'},...embedded.slice(1)],components),/changed/);
});
test('candidate manifest rejects unsafe paths, invalid hashes or sizes and ambiguous duplicates',()=>{
 const row={path:'resources/7zip/7z.dll',size:0,sha256:'a'.repeat(64)};assert.deepEqual(validatePayloadManifest([row]),[row]);
 for(const rows of [[],[{...row,path:'../other.dll'}],[{...row,sha256:'bad'}],[{...row,size:-1}],[row,{...row,path:'Resources/7zip/7z.dll'}]])assert.throws(()=>validatePayloadManifest(rows));
 const guest=read('scripts/installer-safety-guest.ps1');assert.match(guest,/Hash-At \$item\.FullName\) -ceq \$row\.sha256/);assert.match(guest,/Missing installed payload files/);assert.match(guest,/Unexpected installed candidate file/);assert.match(guest,/candidate-payload-verified/);assert.match(read('.github/workflows/installer-safety.yml'),/Required exact installed payload verification missing/);
});

test('native uninstaller listing accepts the observed root member and the legacy $R0 layout without allowing ambiguous or foreign paths',()=>{
 const listing='----------\nPath = $PLUGINSDIR\\System.dll\nPath = Uninstall STL Library Manager.exe\n';
 assert.equal(embeddedMembers(listing).uninstaller,'Uninstall STL Library Manager.exe');
 const legacy=listing.replace('Path = Uninstall','Path = $R0\\Uninstall');
 assert.equal(embeddedMembers(legacy).uninstaller,'$R0\\Uninstall STL Library Manager.exe');
 for(const duplicate of ['Uninstall STL Library Manager.exe','$R0\\Uninstall STL Library Manager.exe'])assert.throws(()=>embeddedMembers(listing+'Path = '+duplicate+'\n'),/Incomplete or ambiguous/);
 for(const foreign of ['resources\\Uninstall STL Library Manager.exe','$PLUGINSDIR\\Uninstall STL Library Manager.exe','Other Uninstall STL Library Manager.exe'])assert.throws(()=>embeddedMembers(listing.replace('Uninstall STL Library Manager.exe',foreign)),/Incomplete or ambiguous/);
 for(const inner of [listing,legacy])assert.throws(()=>embeddedMembers(inner,{nested:true}),/Incomplete or ambiguous/);
});
