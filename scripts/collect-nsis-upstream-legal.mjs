// Evidence-only review of the exact inputs pinned in electron-builder-binaries
// nsis@1.2.1, packages/nsis/assets/nsis-windows.sh and nsis-elevate.sh.
// Never install or execute a downloaded component. Never approve redistribution.
import {readFile,writeFile,mkdir,mkdtemp,rm,realpath} from 'node:fs/promises';
import {execFileSync} from 'node:child_process';
import {createHash} from 'node:crypto';
import {join,dirname,resolve} from 'node:path';
import {tmpdir} from 'node:os';
import {fileURLToPath,pathToFileURL} from 'node:url';
import {requireBundledSevenZip} from '../src/bundled-seven-zip.mjs';
const root=dirname(dirname(fileURLToPath(import.meta.url)));
const hash=bytes=>createHash('sha256').update(bytes).digest('hex');
const maxArchive=16*1024*1024,maxMember=2*1024*1024;
export const upstreamInputs=Object.freeze([
 {id:'nsis-core',file:'nsis-3.12.zip',url:'https://sourceforge.net/projects/nsis/files/NSIS%203/3.12/nsis-3.12.zip/download',sha256:'56581f90db321581c5381193d796fffcf2d24b2f8fed2160a6c6a3baa67f2c4f',components:['System.dll','nsDialogs.dll','nsExec.dll']},
 {id:'stdutils',file:'StdUtils.2018-10-27.zip',url:'https://github.com/lordmulder/stdutils/releases/download/1.14/StdUtils.2018-10-27.zip',sha256:'3ffe893dc7477fdb1cac551a86ae017509e1f2d0ebdc7185fd0fbaf20870688c',components:['StdUtils.dll']},
 {id:'uac',file:'UAC.zip',url:'https://nsis.sourceforge.io/mediawiki/images/8/8f/UAC.zip',sha256:'20e3192af5598568887c16d88de59a52c2ce4a26e42c5fb8bee8105dcbbd1760',components:['UAC.dll']},
 {id:'winshell',file:'WinShell.zip',url:'https://nsis.sourceforge.io/mediawiki/images/5/54/WinShell.zip',sha256:'34e111f8aacf64c540d848fd06b9d6f3e2c10cb825ec9329a01d1141973e749b',components:['WinShell.dll']},
 {id:'nsis7z',file:'Nsis7z_19.00.7z',url:'https://nsis.sourceforge.io/mediawiki/images/6/69/Nsis7z_19.00.7z',sha256:'6f2f3730049926f40442ee0c8b7d3e3dee7ace544d82467ff8059ea3f4201c58',components:['nsis7z.dll']},
 {id:'elevate',file:'elevate-1.3.0-redist.7z',url:'https://code.kliu.org/misc/elevate/elevate-1.3.0-redist.7z',sha256:'b1b3f070353a0eadee2cea3a575049d10df9763ff24e39313da4cec9455382e1',components:['elevate.exe'],rebuilt:true}
]);
export function verifyUpstream(bytes,input){if(!bytes.length||bytes.length>maxArchive||hash(bytes)!==input.sha256)throw Error(`Pinned archive hash mismatch: ${input.id}`);return bytes;}
export function parseMembers(listing){
 const marker=/^----------\s*$/m;const match=marker.exec(listing);if(!match)throw Error('Missing technical listing separator.');
 const rows=[];const seen=new Set();for(const block of listing.slice(match.index+match[0].length).trim().split(/\r?\n\s*\r?\n/)){
  if(!block.trim())continue;const lines=block.split(/\r?\n/);const values=Object.fromEntries(lines.map(l=>{const i=l.indexOf(' = ');return i<0?['','']:[l.slice(0,i),l.slice(i+3)];}));
  const path=values.Path;const directory=values.Folder==='+'||/^D/i.test(values.Attributes??'');const size=directory&&!values.Size?0:Number(values.Size);if(!path||(!directory||values.Size)&&!/^\d+$/.test(values.Size??'')||!Number.isSafeInteger(size))throw Error('Malformed archive member.');
  const normalized=path.replaceAll('\\','/').replace(/\/$/,'');if(!normalized||/[\x00-\x1f:*?"<>|]/.test(normalized)||normalized.split('/').some(s=>!s||s==='.'||s==='..')||seen.has(normalized.toLowerCase()))throw Error('Unsafe or ambiguous archive member.');
  seen.add(normalized.toLowerCase());if(values['Symbolic Link']||values['Hard Link']||values.Encrypted==='+')throw Error('Linked or encrypted archive member.');
  rows.push({path,size,directory});
 }
 if(!rows.length||rows.length>10000)throw Error('Unexpected archive member count.');return rows;
}
export function isNotice(path,id){const p=path.replaceAll('\\','/'),leaf=p.split('/').at(-1);return /(?:^|[._ -])(?:licen[cs]e|copying|copyright|notice|readme|authors|credits|lgpl|gpl|changes|changelog)(?:$|[._ -])/i.test(leaf)&&! /\.(?:exe|dll|zip|7z|chm|pdf|png|jpg|ico)$/i.test(leaf)||id==='elevate'&&/\.(?:c|h|rc|vcproj|sln)$/i.test(leaf);}
export function classifyMatches(input,expected,candidates){return input.components.map(name=>{const e=expected[name];if(!e)throw Error(`Missing accepted component: ${name}`);const matching=candidates.filter(c=>c.path.replaceAll('\\','/').split('/').at(-1).toLowerCase()===name.toLowerCase()&&c.size===e.size&&c.sha256===e.sha256);return {name,expected:e,matches:matching,status:input.rebuilt?'rebuilt-source-review-required':matching.length?'binary-match':'no-binary-match'};});}
async function download(input){
 const r=await fetch(input.url,{signal:AbortSignal.timeout(120000)});if(!r.ok||!r.body||new URL(r.url).protocol!=='https:')throw Error(`Upstream request failed: ${r.status}`);let size=0;const chunks=[];for await(const chunk of r.body){size+=chunk.length;if(size>maxArchive)throw Error('Upstream archive exceeds limit.');chunks.push(chunk);}return verifyUpstream(Buffer.concat(chunks),input);
}
export async function collect(){
 if(process.platform!=='win32')throw Error('Use the dedicated Windows evidence workflow.');
 const accepted=JSON.parse(await readFile(join(root,'legal','nsis','accepted-3.12-components.json'),'utf8'));
 const directory=join(root,'vendor','7zip');const seven=requireBundledSevenZip({directory,manifestPath:join(directory,'manifest.json')});
 const out=join(root,'release','evidence','nsis-upstream-legal');await mkdir(dirname(out),{recursive:true});await mkdir(out);
 const temp=await realpath(await mkdtemp(join(tmpdir(),'stl-nsis-upstream-')));
 const results=[];const errors=[];const run=(args,maxBuffer=4*1024*1024)=>execFileSync(seven,args,{cwd:temp,windowsHide:true,timeout:120000,maxBuffer,shell:false});
 try{for(const input of upstreamInputs){const result={id:input.id,url:input.url,expectedSha256:input.sha256,archiveVerified:false,notices:[],components:[],status:'review-required'};results.push(result);
 try{
  const bytes=await download(input);result.archiveVerified=true;result.archiveSize=bytes.length;result.archiveSha256=hash(bytes);const archive=join(temp,input.file);await writeFile(archive,bytes,{flag:'wx'});
  const listing=run(['l','-slt','-sccUTF-8','--',archive],16*1024*1024).toString('utf8');const members=parseMembers(listing);result.memberCount=members.length;
  // Publish only relative member metadata, not archive binaries or local filesystem paths.
  await writeFile(join(out,`${input.id}-members.json`),JSON.stringify(members,null,2)+'\n',{flag:'wx'});
  const candidates=[];let noticeCount=0,noticeBytes=0;
  for(const m of members){if(m.directory)continue;const leaf=m.path.replaceAll('\\','/').split('/').at(-1);const binary=input.components.some(n=>n.toLowerCase()===leaf.toLowerCase());const notice=isNotice(m.path,input.id);if(!binary&&!notice)continue;
   if(m.size>maxMember){if(binary)throw Error('Candidate binary exceeds limit.');continue;}
   const data=run(['x','-so','-bd','-y','-spd','-ssc',`-i!${m.path}`,'--',archive],maxMember+1024);if(data.length!==m.size)throw Error('Archive member size mismatch.');const row={path:m.path,size:data.length,sha256:hash(data)};
   if(binary)candidates.push(row);
   if(notice&&data.length){noticeCount++;noticeBytes+=data.length;if(noticeCount>200||noticeBytes>8*1024*1024)throw Error('Notice collection exceeds limit.');const file=`${input.id}-notice-${noticeCount}.txt`;await writeFile(join(out,file),data,{flag:'wx'});result.notices.push({...row,evidence:file});}
  }
  result.components=classifyMatches(input,accepted.components,candidates);result.binaryCandidates=candidates;
  if(result.components.some(c=>c.status==='no-binary-match'))throw Error('One or more accepted binaries do not match this upstream archive.');
 }catch(e){result.error=String(e.message).slice(0,1000);errors.push(`${input.id}: ${result.error}`);}}
 }finally{await rm(temp,{recursive:true,force:true});}
 const report={schemaVersion:1,status:'requires-manual-licence-review',accepted,reviewSourceCommit:process.env.GITHUB_SHA??null,results,errors,limitations:['No upstream component executable was executed.','Archive membership and binary hashes are evidence, not permission to redistribute.','Elevate is rebuilt by upstream; source archive provenance is not a reproducible binary match.','Corresponding source, downstream modifications, copyright notices, and LGPL/CPL obligations still require review.']};
 await writeFile(join(out,'upstream-legal-review.json'),JSON.stringify(report,null,2)+'\n',{flag:'wx'});console.log(`Upstream legal evidence collected: ${errors.length} unresolved collection/matching errors; manual review required.`);return report;
}
if(process.argv[1]&&import.meta.url===pathToFileURL(resolve(process.argv[1])).href)collect().then(r=>{if(r.errors.length)process.exitCode=1;}).catch(e=>{console.error(e.message);process.exitCode=1;});
