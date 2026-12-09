import {fileURLToPath,pathToFileURL} from 'node:url';
import {dirname,join,resolve} from 'node:path';
import {mkdir,mkdtemp,readFile,writeFile,readdir,lstat,realpath,rm,copyFile} from 'node:fs/promises';
import {constants} from 'node:fs';
import {tmpdir} from 'node:os';
import {execFileSync} from 'node:child_process';
import {sha256,bundledSevenZipVersion,requireBundledSevenZip,bundleFiles} from '../src/bundled-seven-zip.mjs';
const root=dirname(dirname(fileURLToPath(import.meta.url)));
// Immutable upstream releases. MSI SHA-256 published by the official SourceForge project;
// source archive SHA-256 published by the official ip7z GitHub release.
export const artifacts={
 msi:{name:'7z2606-x64.msi',url:'https://www.7-zip.org/a/7z2606-x64.msi',sha256:'6dc822569e777d9a3ecd5ffcbc22b55600af87e6c5d9810a64e8566cf5a4af9f'},
 source:{name:'7z2606-src.7z',url:'https://github.com/ip7z/7zip/releases/download/26.06/7z2606-src.7z',sha256:'e0364d39e8208557d939472c9a12d02ed1c12f45ca402e3b408bcaa63b36dd93'}
};
export function verifyArtifact(bytes,artifact){if(!bytes.length||bytes.length>16*1024*1024||sha256(bytes)!==artifact.sha256)throw Error(`Upstream SHA-256 mismatch: ${artifact.name}. No packaging permitted.`);return bytes;}
async function safeDirectory(path){await mkdir(path,{recursive:true});const st=await lstat(path);if(!st.isDirectory()||st.isSymbolicLink()||(await realpath(path)).toLowerCase()!==path.toLowerCase())throw Error('Unsafe or redirected build directory.');}
async function fetchPinned(artifact,cache){const path=join(cache,artifact.name);try{const st=await lstat(path);if(!st.isFile()||st.isSymbolicLink()||st.nlink!==1||st.size>16*1024*1024)throw Error('Unsafe cached archive.');return verifyArtifact(await readFile(path),artifact);}catch(e){if(e.code!=='ENOENT')throw e;}
 const response=await fetch(artifact.url,{signal:AbortSignal.timeout(120000)});if(!response.ok||!response.body||new URL(response.url).protocol!=='https:')throw Error(`Unable to download ${artifact.name} from the official release.`);let size=0;const chunks=[];for await(const chunk of response.body){size+=chunk.length;if(size>16*1024*1024)throw Error('Upstream archive exceeds size limit.');chunks.push(chunk);}const bytes=verifyArtifact(Buffer.concat(chunks),artifact);await writeFile(path,bytes,{flag:'wx'});return bytes;
}
async function findFiles(directory,depth=0){if(depth>12)throw Error('Unexpected MSI directory structure.');const files=[];for(const entry of await readdir(directory,{withFileTypes:true})){const path=join(directory,entry.name);if(entry.isSymbolicLink())throw Error('Unexpected link in MSI extraction.');if(entry.isDirectory())files.push(...await findFiles(path,depth+1));else if(entry.isFile())files.push(path);else throw Error('Unexpected MSI entry.');}return files;}
export async function prepare(){
 if(process.platform!=='win32'||process.arch!=='x64')throw Error('Prepare the bundled Windows x64 archive tool on Windows x64.');
 const cache=join(root,'.build-cache','7zip');await safeDirectory(cache);
 const msi=await fetchPinned(artifacts.msi,cache),source=await fetchPinned(artifacts.source,cache);
 const temp=await realpath(await mkdtemp(join(tmpdir(),'stl-7zip-build-')));
 try{
  const installer=join(temp,artifacts.msi.name),extracted=join(temp,'extracted'),sourcePath=join(temp,artifacts.source.name);await writeFile(installer,msi,{flag:'wx'});await writeFile(sourcePath,source,{flag:'wx'});await mkdir(extracted);
  // Administrative image extraction only: no product installation or modification of the user's 7-Zip.
  const systemRoot=process.env.SystemRoot;if(!systemRoot||!/^\w:\\/.test(systemRoot))throw Error('Windows system directory unavailable.');
  execFileSync(join(systemRoot,'System32','msiexec.exe'),['/a',installer,'/qn','/norestart',`TARGETDIR=${extracted}`],{cwd:temp,windowsHide:true,timeout:120000,stdio:'pipe'});
  const files=await findFiles(extracted);const exact=name=>{const matches=files.filter(p=>p.split(/[\\/]/).at(-1).toLowerCase()===name.toLowerCase());if(matches.length!==1)throw Error(`Expected exactly one ${name} in verified MSI.`);return matches[0];};
  const candidate=join(temp,'tool');await mkdir(candidate);const manifest={schemaVersion:1,version:bundledSevenZipVersion,arch:'x64',files:{}};
  for(const name of bundleFiles){const input=exact(name);const bytes=await readFile(input);await copyFile(input,join(candidate,name),constants.COPYFILE_EXCL);manifest.files[name]=sha256(bytes);}
  const manifestPath=join(candidate,'manifest.json');await writeFile(manifestPath,JSON.stringify(manifest,null,2)+'\n',{flag:'wx'});
  const exe=requireBundledSevenZip({directory:candidate,manifestPath});
  // Retain the binary-distribution notice verbatim, plus source licences from the verified archive.
  const binaryNotice=await readFile(exact('License.txt'));if(binaryNotice.length<100||!binaryNotice.toString('utf8').includes('GNU'))throw Error('Missing binary-distribution licence.');await writeFile(join(candidate,'License.txt'),binaryNotice,{flag:'wx'});
  for(const [member,name] of [['License.txt','Source-License.txt'],['copying.txt','copying.txt']]){const bytes=execFileSync(exe,['x','-so','-spd','-y','--',sourcePath,`DOC/${member}`],{cwd:candidate,windowsHide:true,timeout:30000,maxBuffer:1024*1024});if(bytes.length<100||!bytes.toString('utf8').includes('GNU'))throw Error(`Missing upstream licence: ${name}`);await writeFile(join(candidate,name),bytes,{flag:'wx'});}
  // Native build smoke test: verify list/test/stream extraction of both writable archive formats.
  const sample=Buffer.from('STL Library Manager archive preparation smoke test\n');const samplePath=join(temp,'probe.txt');await writeFile(samplePath,sample,{flag:'wx'});
  const run=args=>execFileSync(exe,args,{cwd:temp,windowsHide:true,timeout:30000,maxBuffer:1024*1024});
  for(const format of ['zip','7z']){const archive=join(temp,`probe.${format}`);run(['a','-t'+format,'-y','--',archive,'probe.txt']);run(['t','-t'+format,'-y','--',archive]);const listed=run(['l','-slt','-sccUTF-8','-t'+format,'--',archive]);if(!listed.toString('utf8').includes('Path = probe.txt'))throw Error('Bundled archive listing smoke test failed.');const extracted=run(['x','-so','-bd','-y','-spd','-ssc','-t'+format,'-i!probe.txt','--',archive]);if(!extracted.equals(sample))throw Error('Bundled archive extraction smoke test failed.');}
  await copyFile(sourcePath,join(candidate,artifacts.source.name),constants.COPYFILE_EXCL);
  // Never overwrite unrelated files. A fresh build may reuse identical generated assets only.
  const vendor=join(root,'vendor','7zip');await safeDirectory(vendor);const names=[...bundleFiles,'manifest.json','License.txt','Source-License.txt','copying.txt',artifacts.source.name];if((await readdir(vendor)).some(name=>!names.includes(name)))throw Error('Unexpected files in generated vendor/7zip; inspect before rebuilding.');
  for(const name of names){const bytes=await readFile(join(candidate,name)),target=join(vendor,name);try{await writeFile(target,bytes,{flag:'wx'});}catch(e){if(e.code!=='EEXIST')throw e;const st=await lstat(target);if(!st.isFile()||st.isSymbolicLink()||st.nlink!==1||st.size!==bytes.length||sha256(await readFile(target))!==sha256(bytes))throw Error(`Generated ${name} differs; inspect and remove only the generated vendor/7zip folder before retrying.`);}}
  requireBundledSevenZip({directory:vendor,manifestPath:join(vendor,'manifest.json')});console.log(`Verified and prepared 7-Zip ${bundledSevenZipVersion} x64, licences and corresponding source.`);
 }finally{await rm(temp,{recursive:true,force:true});}
}
if(process.argv[1]&&pathToFileURL(resolve(process.argv[1])).href===import.meta.url)prepare().catch(e=>{console.error('7-Zip build preparation failed:',e.message);process.exitCode=1;});
