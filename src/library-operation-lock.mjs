import {mkdir,lstat,realpath,rmdir} from 'node:fs/promises';
import {join,resolve} from 'node:path';
// Cooperative, cross-process lock. Never remove another process's marker,
// even after a crash. Explicit offline recovery is documented in README.
export const libraryLockName='.stl-library-manager-operation.lock';
const equal=(a,b)=>process.platform==='win32'?a.toLowerCase()===b.toLowerCase():a===b;
export async function acquireLibraryLock(root){
 const path=resolve(root),base=await lstat(path);
 if(!base.isDirectory()||base.isSymbolicLink()||!equal(await realpath(path),path))throw Error('Unsafe or redirected library root.');
 const marker=join(path,libraryLockName);
 try{await mkdir(marker);}catch(e){if(e.code==='EEXIST')throw Error('Library operation locked. Close other manager instances; see README for offline stale-lock recovery.');throw e;}
 const owned=await lstat(marker);
 if(!owned.isDirectory()||owned.isSymbolicLink()||!equal(await realpath(marker),marker))throw Error('Library lock identity could not be established.');
 let released=false;
 return async()=>{if(released)return;const current=await lstat(marker),parent=await lstat(path);
  if(!current.isDirectory()||current.isSymbolicLink()||current.dev!==owned.dev||current.ino!==owned.ino||current.birthtimeMs!==owned.birthtimeMs||parent.dev!==base.dev||parent.ino!==base.ino||!equal(await realpath(marker),marker))throw Error('Library lock identity changed; marker retained for review.');
  await rmdir(marker);released=true; // never recursive, never deletes files
 };
}
export async function withLibraryLock(root,fn){const release=await acquireLibraryLock(root);try{return await fn();}finally{await release();}}
