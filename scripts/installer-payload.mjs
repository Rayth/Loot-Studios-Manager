// Generate a narrow, build-specific allowlist from electron-builder's actual unpacked payload.
// Never use this list as permission to delete arbitrary contents of a directory.
import {inventory,hashFile,nsisCoreNotice,assertNsisCoreNotice} from './verify-release.mjs';
import {assertAlternateFFmpeg} from './runtime-ffmpeg.mjs';
import {installComponentLegal} from './nsis-component-legal.mjs';
import {resolvePinnedNsis,nsisToolset,canonicalDirectory} from './nsis-toolset.mjs';
import {mkdir,writeFile,lstat,copyFile,readFile} from 'node:fs/promises';
import {join,dirname} from 'node:path';
import {constants} from 'node:fs';
import {fileURLToPath} from 'node:url';
const root=dirname(dirname(fileURLToPath(import.meta.url)));
// Historical v26 builds retained Electron's crash-reporting DLL name.
// v27 renames it to the product name. Admit only this exact old root file;
// the current payload inventory must still match the new name byte for byte.
const optionalFiles=['electron_wer.dll','uninstallerIcon.ico','resources/elevate.exe','resources/package-type','resources/legal/nsis/NSIS-3.04-COPYING.txt'];
export function payloadPolicy(paths){
 const files=new Set(),dirs=new Set(['']);const seen=new Set();
 for(const path of [...paths,...optionalFiles]){
  if(typeof path!=='string'||!path.split('/').every(s=>/^[A-Za-z0-9_ .@+-]+$/.test(s)&&s!=='.'&&s!=='..'&&!s.endsWith('.')&&!s.endsWith(' ')&&!/^(?:con|prn|aux|nul|com[1-9]|lpt[1-9])(?:\.|$)/i.test(s)))throw Error(`Unsafe installer payload path: ${path}`);
  if(/\.(?:stl|obj|3mf|chitubox|lys)$/i.test(path)||/^(?:tests|node_modules|vendor|_Downloads|Loot Studios)(?:\/|$)/i.test(path))throw Error(`Unexpected installer payload: ${path}`);
  const lower=path.toLowerCase();if(seen.has(lower)){if(optionalFiles.includes(path)&&files.has(path))continue;throw Error(`Ambiguous installer payload: ${path}`);}seen.add(lower);files.add(path);
  const parts=path.split('/');parts.pop();while(parts.length){dirs.add(parts.join('/'));parts.pop();}
 }
 const sortedDirs=[...dirs].sort((a,b)=>a.split('/').length-b.split('/').length||a.localeCompare(b));
 const all=new Set([...files].map(x=>x.toLowerCase()));for(const d of dirs)if(all.has(d.toLowerCase()))throw Error(`Conflicting installer payload path: ${d}`);
 if(new Set([...dirs].map(x=>x.toLowerCase())).size!==dirs.size)throw Error('Ambiguous installer payload directory.');
 return {files:[...files].sort(),directories:sortedDirs};
}
const nsisPath=path=>path?'\\'+path.replaceAll('/','\\'):'';
export function renderPayloadInclude(policy){
 const matches=[...policy.files.map(p=>[nsisPath(p),0]),...policy.directories.filter(Boolean).map(p=>[nsisPath(p),16])];
 const lines=['; Generated from the unpacked build; do not edit.','!macro STLAllowedPayload',...matches.flatMap(([p,type])=>[`  \${If} $STLRelative == "${p}"`,`  \${AndIf} $STLKind == ${type}`,'    StrCpy $STLAllowed 1','  ${EndIf}']), '  ${If} $STLRelative == "\\${UNINSTALL_FILENAME}"','  ${AndIf} $STLKind == 0','    StrCpy $STLAllowed 1','  ${EndIf}','!macroend','!macro STLCheckPayloadDirectories Prefix',...policy.directories.map(p=>`  StrCpy $STLDirectory "${nsisPath(p)}"\n  Call \${Prefix}STLCheckDirectory`),'!macroend','!macro STLRemovePayload',...policy.files.flatMap(p=>[`  Delete "$INSTDIR${nsisPath(p)}"`,`  IfFileExists "$INSTDIR${nsisPath(p)}" 0 +2`,'    Call un.STLRefuse']),'  Delete "$INSTDIR\\${UNINSTALL_FILENAME}"',...policy.directories.filter(Boolean).reverse().map(p=>`  RMDir "$INSTDIR${nsisPath(p)}"`),'  RMDir "$INSTDIR"','!macroend'];
 return lines.join('\n')+'\n';
}
export async function afterPack(context){
 if(context.electronPlatformName!=='win32')throw Error('Only Windows installer payloads are supported.');
 // The builder injects the alternate DLL during Electron preparation, before afterPack.
 assertAlternateFFmpeg(await hashFile(join(context.appOutDir,'ffmpeg.dll')));
 console.log('Verified official alternate FFmpeg DLL (Chromium branding, proprietary codecs disabled).');
 // Install the modern core notice before generating the exact payload policy.
 // Keep only the old notice's exact path in the policy for safe upgrades.
 const {bundle}=await resolvePinnedNsis({projectRoot:root,download:true});
 const source=join(bundle,nsisToolset.notice);assertNsisCoreNotice(await hashFile(source));
 const destination=join(context.appOutDir,nsisCoreNotice.path);
 await mkdir(dirname(destination),{recursive:true});await canonicalDirectory(dirname(destination));
 await copyFile(source,destination,constants.COPYFILE_EXCL);assertNsisCoreNotice(await hashFile(destination));
 const accepted=JSON.parse(await readFile(join(root,'legal','nsis','accepted-3.12-components.json'),'utf8'));
 for(const name of ['StdUtils.dll','UAC.dll']){
  const actual=await hashFile(join(bundle,'windows','Plugins','x86-unicode',name));
  const expected=accepted.components[name];if(actual.size!==expected.size||actual.sha256!==expected.sha256)throw Error(`Reviewed NSIS component changed: ${name}`);
 }
 await installComponentLegal(root,context.appOutDir);
 const rows=await inventory(context.appOutDir);const policy=payloadPolicy(rows.map(r=>r.path));
 const include=join(root,'assets','stage6b-payload.generated.nsh');
 const evidence=join(root,'.build-cache','stage6b');await mkdir(evidence,{recursive:true});
 // Generated build-only files; refuse links or unusual pre-existing targets.
 for(const [path,data] of [[include,renderPayloadInclude(policy)],[join(evidence,'payload.json'),JSON.stringify(policy,null,2)+'\n']]){
  try{const st=await lstat(path);if(!st.isFile()||st.isSymbolicLink()||st.nlink!==1)throw Error('Unsafe generated installer policy path.');}catch(e){if(e.code!=='ENOENT')throw e;}
  await writeFile(path,data);
 }
 console.log(`Prepared installer allowlist for ${policy.files.length} file paths.`);
}
