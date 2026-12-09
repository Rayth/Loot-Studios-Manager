// Build-only legal materials for the exact reviewed NSIS 3.12 components.
// The StdUtils source TAR is streamed from its checksum-pinned release ZIP;
// never execute any program or extract arbitrary paths from that ZIP.
import {createHash} from 'node:crypto';
import {execFileSync} from 'node:child_process';
import {mkdir,mkdtemp,readFile,writeFile,rm,realpath,lstat} from 'node:fs/promises';
import {join,dirname} from 'node:path';
import {tmpdir} from 'node:os';
import {requireBundledSevenZip} from '../src/bundled-seven-zip.mjs';
import {upstreamInputs,verifyUpstream} from './collect-nsis-upstream-legal.mjs';
const hash=bytes=>createHash('sha256').update(bytes).digest('hex');
const base='resources/legal/nsis/';
export const notices=Object.freeze([
 {name:'UAC-LICENSE.txt',size:956,sha256:'997fd014643f27a2f240faf9b9b54a98371775c63eb38134829154794f7326fa'},
 {name:'StdUtils-LGPL.txt',size:27032,sha256:'1e7e6bae5a5bde32f1ae5a7c37a082d1ab03cf89354f7f936ac40be9e39a6531'},
 {name:'StdUtils-LGPL-CLARIFICATION.txt',size:2734,sha256:'ae0ab3f49b4473152181c1fe5670435faaca079eda0b261ee31a51a6180bc9e7'},
 {name:'StdUtils-README.txt',size:1380,sha256:'31b67e463c6e5695e9ffaf62dd077d9bd62df34026593c2f29bc9ea87fdac72f'}
]);
export const stdutilsSource=Object.freeze({name:'StdUtils.2018-10-27.Sources.tar',member:'Contrib\\StdUtils\\StdUtils.2018-10-27.Sources.tar',size:972800});
const stdutilsInput=upstreamInputs.find(i=>i.id==='stdutils');
export function assertLegalBytes(bytes,expected){if(bytes.length!==expected.size||expected.sha256&&hash(bytes)!==expected.sha256)throw Error(`NSIS legal material mismatch: ${expected.name}`);return bytes;}
export function assertLegalEntry(actual,expected){if(actual.size!==expected.size||actual.sha256!==expected.sha256)throw Error(`NSIS legal material mismatch: ${expected.path}`);return expected;}
async function safeRead(path,max){const st=await lstat(path);if(!st.isFile()||st.isSymbolicLink()||st.nlink!==1||st.size>max)throw Error(`Unsafe NSIS legal input: ${path}`);return readFile(path);}
async function safeDir(dir){await mkdir(dir,{recursive:true});const st=await lstat(dir);if(!st.isDirectory()||st.isSymbolicLink()||(await realpath(dir)).toLowerCase()!==dir.toLowerCase())throw Error('Unsafe NSIS legal directory.');}
async function archiveBytes(root,{download}){
 const cache=join(root,'.build-cache','nsis-legal');await safeDir(cache);
 const path=join(cache,stdutilsInput.file);
 try{return verifyUpstream(await safeRead(path,16*1024*1024),stdutilsInput);}catch(e){if(e.code!=='ENOENT'||!download)throw e;}
 const response=await fetch(stdutilsInput.url,{signal:AbortSignal.timeout(120000)});
 if(!response.ok||!response.body||new URL(response.url).protocol!=='https:')throw Error('StdUtils upstream download failed.');
 const chunks=[];let size=0;for await(const chunk of response.body){size+=chunk.length;if(size>16*1024*1024)throw Error('StdUtils archive exceeds limit.');chunks.push(chunk);}
 const bytes=verifyUpstream(Buffer.concat(chunks),stdutilsInput);await writeFile(path,bytes,{flag:'wx'});return bytes;
}
export async function legalMaterials(root,{download=false}={}){
 const entries=[];for(const notice of notices){const bytes=assertLegalBytes(await safeRead(join(root,'legal','nsis',notice.name),notice.size),notice);entries.push({path:base+notice.name,bytes});}
 const archive=await archiveBytes(root,{download});
 const vendor=join(root,'vendor','7zip');const seven=requireBundledSevenZip({directory:vendor,manifestPath:join(vendor,'manifest.json')});
 const temp=await realpath(await mkdtemp(join(tmpdir(),'stl-nsis-legal-')));
 try{
  const input=join(temp,stdutilsInput.file);await writeFile(input,archive,{flag:'wx'});
  const data=execFileSync(seven,['x','-so','-bd','-y','-spd','-ssc',`-i!${stdutilsSource.member}`,'--',input],{cwd:temp,windowsHide:true,timeout:120000,maxBuffer:stdutilsSource.size+1024,shell:false});
  entries.push({path:base+stdutilsSource.name,bytes:assertLegalBytes(data,stdutilsSource)});
 }finally{await rm(temp,{recursive:true,force:true});}
 return entries;
}
export async function installComponentLegal(root,appOutDir){
 const entries=await legalMaterials(root,{download:true});for(const entry of entries){const target=join(appOutDir,entry.path);await safeDir(dirname(target));await writeFile(target,entry.bytes,{flag:'wx'});}
}
export async function verifyComponentLegal({projectRoot,must,materials=legalMaterials}){
 const entries=await materials(projectRoot);return entries.map(({path,bytes})=>assertLegalEntry(must(path),{path,size:bytes.length,sha256:hash(bytes)}));
}
export function assertNoElevationHelper(files){if(files.some(f=>f.path.toLowerCase()==='resources/elevate.exe'))throw Error('Unexpected packaged elevation helper.');}
