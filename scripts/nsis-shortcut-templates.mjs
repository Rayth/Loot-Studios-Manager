// Build-only template overlay: exact locked upstream files, temporary copy only.
import {createHash} from 'node:crypto';
import {cp,mkdtemp,readFile,writeFile,rm,readdir} from 'node:fs/promises';
import {join} from 'node:path';
import {tmpdir} from 'node:os';
import {rewriteNativeExtraction} from './nsis-native-payload.mjs';
export const reviewedTemplates=Object.freeze([
 {path:'include/installer.nsh',blob:'300ef3dd699d0f5a081b1934fcc22dbe12025bdb',counts:{SetLnkAUMI:5,UninstShortcut:2,UninstAppUserModelId:0}},
 {path:'uninstaller.nsh',blob:'c3f4f11982689baa220de5051bbf144adbd9accc',counts:{SetLnkAUMI:0,UninstShortcut:2,UninstAppUserModelId:1}}
]);
const replacements=Object.freeze({SetLnkAUMI:'STL_SetShortcutAppId',UninstShortcut:'STL_UnpinShortcut',UninstAppUserModelId:'STL_ClearAppDestinations'});
export function gitBlob(bytes){return createHash('sha1').update(`blob ${bytes.length}\0`).update(bytes).digest('hex');}
export function rewriteShortcutCalls(source,counts){
 const found={SetLnkAUMI:0,UninstShortcut:0,UninstAppUserModelId:0};
 const text=source.replace(/^(\s*)WinShell::(SetLnkAUMI|UninstShortcut|UninstAppUserModelId)( +[^\r\n]+)$/gm,(_line,indent,method,args)=>{
  const valid=method==='SetLnkAUMI'?/^ "\$(?:newStartMenuLink|newDesktopLink)" "\$\{APP_ID\}"$/:method==='UninstShortcut'?/^ "\$(?:oldStartMenuLink|oldDesktopLink)"$/:/^ "\$\{APP_ID\}"$/;
  if(!valid.test(args))throw Error('Unexpected WinShell call arguments.');
  found[method]++;return `${indent}!insertmacro ${replacements[method]}${args}`;
 });
 for(const key of Object.keys(found))if(found[key]!==counts[key])throw Error(`Unexpected WinShell call count: ${key}.`);
 if(/WinShell::/i.test(text))throw Error('Unreviewed WinShell reference remains.');
 return '!include "${BUILD_RESOURCES_DIR}\\nsis-shortcuts.nsh"\n'+text;
}
export function verifiedRewrite(bytes,record){
 // npm ships the locked source files; refuse any modification, rather than
 // silently applying a fuzzy patch to different installer logic.
 if(gitBlob(bytes)!==record.blob)throw Error(`Unreviewed NSIS template bytes: ${record.path}`);
 const text=rewriteShortcutCalls(bytes.toString('utf8'),record.counts);
 return record.path==='include/installer.nsh'?rewriteNativeExtraction(text):text;
}
async function assertNoCalls(dir){for(const entry of await readdir(dir,{withFileTypes:true})){const path=join(dir,entry.name);if(entry.isSymbolicLink())throw Error('Linked template input refused.');if(entry.isDirectory())await assertNoCalls(path);else if(/\.ns[hi]$/i.test(entry.name)&&/WinShell::/i.test(await readFile(path,'utf8')))throw Error('Unexpected WinShell template reference: '+entry.name);}}
// The candidate uses the same strict rewrite with an isolated copy, but a
// separate ESM path adapter instead of mutating a CommonJS export.
export async function prepareShortcutOverlay(source,overlay,records=reviewedTemplates){
 await cp(source,overlay,{recursive:true,errorOnExist:true,force:false,verbatimSymlinks:true});
 for(const record of records){const file=join(overlay,record.path);await writeFile(file,verifiedRewrite(await readFile(file),record));}
 await assertNoCalls(overlay);
}
export async function withShortcutTemplates(module,build){
 const descriptor=Object.getOwnPropertyDescriptor(module,'nsisTemplatesDir');
 if(!descriptor?.writable||typeof descriptor.value!=='string')throw Error('Locked NSIS template resolver incompatible.');
 const temp=await mkdtemp(join(tmpdir(),'stl-nsis-templates-'));
 try{
  const overlay=join(temp,'nsis');await prepareShortcutOverlay(descriptor.value,overlay);
  module.nsisTemplatesDir=overlay;
  if(module.nsisTemplatesDir!==overlay)throw Error('Cannot activate reviewed shortcut template overlay.');
  return await build();
 }finally{Object.defineProperty(module,'nsisTemplatesDir',descriptor);await rm(temp,{recursive:true,force:true});}
}
export function assertNoWinShell(embedded){if(embedded.some(x=>/(?:^|[\\/])winshell\.dll$/i.test(x.member)))throw Error('Unexpected WinShell DLL in installer or uninstaller.');}
