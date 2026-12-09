import {win32} from 'node:path';
import {lstat,realpath} from 'node:fs/promises';
import {normalizeRoot,validateSettings} from './settings.mjs';
const key=p=>win32.normalize(p).toLowerCase();
const within=(p,b)=>p===b||p.startsWith(b.endsWith('\\')?b:b+'\\');
export function windowsPathsOverlap(a,b){a=key(normalizeRoot(a));b=key(normalizeRoot(b));return within(a,b)||within(b,a);}
// Prevent installation/profile overlap without banning the intended _Downloads
// subfolder of a library. No migration or relocation of existing records.
export function validateStorageLocations(value,protectedPaths=[]){
 const settings=validateSettings(value);
 for(const path of protectedPaths){
  if(!path)continue;
  for(const root of [settings.libraryRoot,settings.downloadRoot])if(windowsPathsOverlap(root,path))throw Error('Storage folders cannot overlap the application installation or local application data. Choose a separate folder.');
 }
 return settings;
}
// Protect both the configured and canonical locations of application data and
// executable directories (e.g. a redirected profile or short-name alias).
/**
 * @param {string[]} paths
 * @param {{canonical?: (path: string) => Promise<string>}} [options]
 */
export async function resolveProtectedStoragePaths(paths,{canonical=realpath}={}){
 const result=[];for(const path of paths){if(!path)continue;result.push(path,await canonical(path));}return [...new Set(result)];
}
// Read-only checks: an absent drive is never recreated by a processing request.
/**
 * @typedef {{isDirectory: () => boolean, isSymbolicLink: () => boolean}} DirectoryInspection
 * @param {string} path
 * @param {{inspect?: (path: string) => Promise<DirectoryInspection>, canonical?: (path: string) => Promise<string>, platform?: NodeJS.Platform}} [options]
 */
export async function inspectStorageDirectory(path,{inspect=lstat,canonical=realpath,platform=process.platform}={}){
 const equal=(a,b)=>platform==='win32'?a.toLowerCase()===b.toLowerCase():a===b;
 let st,actual;try{st=await inspect(path);actual=await canonical(path);}catch(e){throw Error('Storage folder unavailable. Reconnect the drive or check Settings before retrying.',{cause:e});}
 if(!st.isDirectory()||st.isSymbolicLink()||!equal(actual,path))throw Error('Storage folder is not a regular, non-redirected directory. Check Settings.');
 return st;
}
/**
 * @param {{libraryRoot: string, downloadRoot: string}} settings
 * @param {Parameters<typeof inspectStorageDirectory>[1]} [options]
 */
export async function checkStorageAvailability(settings,options={}){
 await inspectStorageDirectory(settings.libraryRoot,options);await inspectStorageDirectory(settings.downloadRoot,options);
}
