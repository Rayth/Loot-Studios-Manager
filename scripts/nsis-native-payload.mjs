// Use the locked builder's existing APP_BUILD_DIR branch rather than embed an
// archive extracted by nsis7z (or substitute the unrelated nsisunz plug-in).
// Keep the builder's x64 defines, disk-size estimate, archive size guard and
// ordinary signed-uninstaller generation. No dependency source is modified.
import {join,resolve} from 'node:path';
import {canonicalDirectory} from './nsis-toolset.mjs';
import {hashFile} from './verify-release.mjs';
export function nativePayloadOptions(root,pkg,{checkDirectory=canonicalDirectory,checkArchive=hashFile}={}){
 const nsis=pkg.build?.nsis;
 if(nsis?.differentialPackage!==false||nsis.useZip===true||nsis.perMachine!==false||nsis.packElevateHelper!==false||nsis.script!=null)throw Error('Native payload requires the reviewed full per-user installer configuration.');
 const appDir=join(root,'release','win-unpacked');
 const archive=join(root,'release',`${pkg.name}-${pkg.version}-x64.nsis.7z`);
 let used=0;
 return {configure:async options=>{
  if(!Array.isArray(options)||options.length!==2)throw Error('Unexpected locked builder options.');
  const [defines,commands]=options;
  if(++used!==1||!defines||!commands||typeof defines.APP_64!=='string'||resolve(defines.APP_64)!==resolve(archive)||defines.COMPRESSION_METHOD!=='7z'||commands.SetCompressor!=='zlib'||!/^\d+$/.test(defines.APP_64_UNPACKED_SIZE)||!/^\d+$/.test(String(defines.ESTIMATED_SIZE))||['APP_32','APP_ARM64','APP_PACKAGE_URL','APP_PACKAGE_STORE_FILE','APP_BUILD_DIR','ZIP_COMPRESSION'].some(k=>k in defines))throw Error('Unexpected native payload build defines.');
  await checkDirectory(appDir);const actual=await checkArchive(archive);if(!actual.size)throw Error('Missing builder staging archive.');
  // The native compiler embeds files directly. Retain APP_64 for the existing
  // architecture/registry guards and the builder's conservative size check.
  defines.APP_BUILD_DIR=appDir;
  console.log('Using native NSIS file embedding; full installer only (no differential package).');
  return false; // do not abort the ordinary builder pipeline
 },assertUsed:()=>{if(used!==1)throw Error('Native payload configuration hook was not invoked exactly once.');}};
}
export function rewriteNativeExtraction(source){
 const original='  !ifdef APP_BUILD_DIR\n    File /r "${APP_BUILD_DIR}\\*.*"\n  !else';
 if(source.split(original).length!==2)throw Error('Unreviewed native NSIS extraction branch.');
 // Retain the existing updater cache copy; fail closed before registration if
 // the native File instruction or output-directory reset reports a write error.
 const replacement=[
  '  !ifdef APP_BUILD_DIR',
  '    ClearErrors',
  '    File /r "${APP_BUILD_DIR}\\*.*"',
  '    ${If} ${Errors}',
  '      SetErrorLevel 2',
  '      Quit',
  '    ${EndIf}',
  '    SetOutPath $INSTDIR',
  '    ${If} ${Errors}',
  '      SetErrorLevel 2',
  '      Quit',
  '    ${EndIf}',
  '    !insertmacro copyFile "$EXEPATH" "$LOCALAPPDATA\\${APP_INSTALLER_STORE_FILE}"',
  '  !else'
 ].join('\n');
 return source.replace(original,replacement);
}
export const approvedPluginNames=Object.freeze(['System.dll','StdUtils.dll','UAC.dll','nsDialogs.dll','nsExec.dll']);
export function assertApprovedPlugins(embedded,components){
 for(const scope of ['installer','uninstaller']){
  const rows=embedded.filter(x=>x.scope===scope&&/^\$PLUGINSDIR[\\/].+\.dll$/i.test(x.member));
  if(rows.length<4||rows.length>approvedPluginNames.length||rows.some(x=>!approvedPluginNames.some(name=>x.member.split(/[\\/]/).at(-1).toLowerCase()===name.toLowerCase())))throw Error(`Unexpected ${scope} plug-in set: ${rows.length} members.`);
  for(const name of approvedPluginNames){
   const hits=rows.filter(x=>x.member.split(/[\\/]/).at(-1).toLowerCase()===name.toLowerCase());const expected=components[name];
   // nsExec can disappear if no retained template operation needs it.
   if(name==='nsExec.dll'&&hits.length===0)continue;
   if(hits.length!==1||!expected||hits[0].size!==expected.size||hits[0].sha256!==expected.sha256||hits[0].matches?.length!==1)throw Error(`Missing or changed ${scope} plug-in: ${name}.`);
  }
 }
}

export function assertNoUnapprovedPayloadComponents(files){
 if(files.some(x=>/(?:^|[\\/])(?:WinShell\.dll|nsis7z\.dll|nsisunz\.dll|elevate\.exe)$/i.test(x.path)))throw Error('Unexpected unapproved component in application payload.');
}
