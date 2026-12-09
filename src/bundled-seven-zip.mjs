import {join} from 'node:path';
import {lstatSync,realpathSync,readFileSync} from 'node:fs';
import {execFileSync} from 'node:child_process';
import {createHash} from 'node:crypto';
import {parseSevenZipVersion,supportedSevenZipVersion} from './seven-zip-policy.mjs';
export const bundledSevenZipVersion='26.06';
export const bundleFiles=['7z.exe','7z.dll'];
export const bundledManifestName='manifest.json';
export const sha256=bytes=>createHash('sha256').update(bytes).digest('hex');
export function validateBundledManifest(manifest){
 if(manifest?.schemaVersion!==1||manifest.version!==bundledSevenZipVersion||manifest.arch!=='x64'||!manifest.files||Object.keys(manifest.files).length!==bundleFiles.length||!bundleFiles.every(f=>/^[a-f0-9]{64}$/.test(manifest.files[f])))throw Error('Invalid bundled archive-tool manifest.');
 return manifest;
}
// The manifest is inside the integrity-protected app ASAR, not beside the executables.
// The runtime never searches PATH, user storage or a system 7-Zip installation.
/**
 * @param {{directory?: string, manifestPath?: string, inspect?: typeof lstatSync,
 * canonical?: typeof realpathSync, read?: typeof readFileSync,
 * execute?: (file: string, args: string[], options: {cwd: string, windowsHide: boolean, timeout: number, maxBuffer: number, encoding: 'utf8'}) => string}} [options]
 */
export function requireBundledSevenZip({directory,manifestPath,inspect=lstatSync,canonical=realpathSync,read=readFileSync,execute=execFileSync}={}){
 const failure=()=>Error(`Bundled 7-Zip ${bundledSevenZipVersion} is missing, damaged or incompatible. Reinstall STL Library Manager from its trusted installer (source builds: run npm run prepare:7zip). Existing library files are unchanged.`);
 try{
  if(!directory||!manifestPath)throw failure();
  const same=(a,b)=>process.platform==='win32'?a.toLowerCase()===b.toLowerCase():a===b;
  const dir=inspect(directory);if(!dir.isDirectory()||dir.isSymbolicLink()||!same(canonical(directory),directory))throw failure();
  const manifest=validateBundledManifest(JSON.parse(read(manifestPath,'utf8')));
  for(const name of bundleFiles){const path=join(directory,name),st=inspect(path);if(!st.isFile()||st.isSymbolicLink()||st.nlink!==1||st.size<1||st.size>32*1024*1024||!same(canonical(path),path))throw failure();const bytes=read(path);if(bytes.length!==st.size||sha256(bytes)!==manifest.files[name])throw failure();}
  const exe=join(directory,'7z.exe');const output=execute(exe,['i'],{cwd:directory,windowsHide:true,timeout:10000,maxBuffer:1024*1024,encoding:'utf8'});const version=parseSevenZipVersion(output);
  if(version!==manifest.version||!supportedSevenZipVersion(version)||!/^7-Zip[^\r\n]*\(x64\)/m.test(output))throw failure();
  // The full command-line distribution must provide all archive formats we already handle.
  if(!['7z','zip','Rar','Rar5'].every(format=>new RegExp(`^\\s*[^\\r\\n]*\\s${format}\\s`,'m').test(output)))throw failure();
  return exe;
 }catch{throw failure();}
}
