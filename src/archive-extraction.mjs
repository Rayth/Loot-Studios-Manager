import {spawn} from 'node:child_process';
import {createHash} from 'node:crypto';
import {createReadStream,createWriteStream} from 'node:fs';
import {lstat,realpath,statfs,writeFile,mkdtemp} from 'node:fs/promises';
import {join,extname,dirname} from 'node:path';
import {Transform} from 'node:stream';
import {pipeline} from 'node:stream/promises';
import {crc32} from 'node:zlib';
import {memberKind} from './archive-inspection.mjs';
const equal=(a,b)=>process.platform==='win32'?a.toLowerCase()===b.toLowerCase():a===b;
const crcHex=n=>n.toString(16).padStart(8,'0').toUpperCase();
async function assertDir(dir,parent){const s=await lstat(dir);if(!s.isDirectory()||s.isSymbolicLink()||!equal(await realpath(dir),dir)||parent&&!equal(dirname(dir),parent))throw Error('Unsafe extraction directory.');}
async function regular(path){const s=await lstat(path);if(!s.isFile()||s.isSymbolicLink()||s.nlink!==1||!equal(await realpath(path),path))throw Error('Unsafe extraction file.');return s;}
export async function fingerprint(path){const s=await regular(path),hash=createHash('sha256');let bytes=0,crc=0;for await(const b of createReadStream(path)){bytes+=b.length;hash.update(b);crc=crc32(b,crc);}if(bytes!==s.size)throw Error('File size changed during verification.');return {bytes,sha256:hash.digest('hex'),crc32:crcHex(crc)};}
async function checkSpace(dir,bytes){const s=await statfs(dir,{bigint:true});if(s.bavail*s.bsize<BigInt(bytes)+1024n**3n)throw Error('Insufficient extraction disk space (1 GiB reserve).');}
// 7-Zip never writes archive-controlled paths to disk. Each member is streamed
// individually to a generated filename, using an exact literal include filter.
// A failed extraction leaves its isolated output directory for review.
export function openArchiveMember(archive,ext,member,sevenZip){
 const child=spawn(sevenZip,['x','-so','-bd','-y','-spd','-ssc','-t'+ext.slice(1),'-i!'+member.path,'--',archive],{windowsHide:true,stdio:['ignore','pipe','pipe']});
 child.stderr.resume();let timer;const completion=new Promise((resolve,reject)=>{child.once('error',()=>reject(Error('7-Zip extraction could not start.')));child.once('close',code=>code===0?resolve():reject(Error('7-Zip member extraction failed.')));timer=setTimeout(()=>{child.kill();reject(Error('7-Zip member extraction timed out.'));},600000);});
 // Mark rejection handled even before pipeline finishes.
 completion.catch(()=>{});completion.finally(()=>clearTimeout(timer)).catch(()=>{});
 return {stream:child.stdout,completion,stop:()=>child.kill()};
}
async function writeVerified(source,dest,expected){
 const hash=createHash('sha256');let bytes=0,crc=0;
 const guard=new Transform({transform(chunk,_enc,cb){bytes+=chunk.length;if(bytes>expected.bytes)return cb(Error('Extracted member exceeds listed size.'));hash.update(chunk);crc=crc32(chunk,crc);cb(null,chunk);}});
 const writing=pipeline(source.stream,guard,createWriteStream(dest,{flags:'wx'}));try{await Promise.all([writing,source.completion]);}catch(e){source.stop?.();source.stream.destroy();await Promise.allSettled([writing,source.completion]);throw e;}
 const sha256=hash.digest('hex'),actualCRC=crcHex(crc);
 if(bytes!==expected.bytes||expected.crc32&&actualCRC!==expected.crc32||expected.sha256&&sha256!==expected.sha256)throw Error('Extracted member size, CRC or SHA-256 mismatch.');
 const reread=await fingerprint(dest);if(reread.bytes!==bytes||reread.sha256!==sha256||reread.crc32!==actualCRC)throw Error('Extracted file changed during verification.');
 return {...reread,archiveCRCVerified:expected.crc32!=null};
}
function outputName(index,original){const ext=extname(original).toLowerCase();return String(index).padStart(6,'0')+(/^[.][a-z0-9]{1,12}$/.test(ext)?ext:'.bin');}
export async function extractInspectedTrial(inspection,{sevenZip,openMember=openArchiveMember,space=checkSpace,progress=()=>{}}={}){
 const dir=inspection.stagingDirectory;await assertDir(dir);if(inspection.coverageVerified!==false||inspection.publicationPerformed!==false||inspection.extractionPerformed!==false)throw Error('Invalid inspection scope.');
 const total=inspection.results.reduce((n,r)=>n+(r.members?r.uncompressedBytes:r.bytes),0);if(!Number.isSafeInteger(total)||total<1)throw Error('Invalid extraction size.');await space(dir,total);
 const extractionDirectory=await mkdtemp(join(dir,'extracted-'));await assertDir(extractionDirectory,dir);const results=[];let index=0;
 const base={schemaVersion:1,bundle:inspection.bundle,libraryRoot:inspection.libraryRoot,stagingDirectory:dir,extractionDirectory,planHash:inspection.planHash,startedAt:new Date().toISOString(),coverageVerified:false,publicationPerformed:false};
 try{
  for(const record of inspection.results){await assertDir(dir);await assertDir(extractionDirectory,dir);if(!/^[a-f0-9]{24}\.(zip|rar|7z|png|pdf|jpg|jpeg|webp)$/.test(record.stagedName))throw Error('Invalid staged filename.');const archive=join(dir,record.stagedName);const before=await fingerprint(archive);if(before.sha256!==record.sha256||before.bytes!==record.bytes)throw Error('Staged source changed since inspection.');
   const members=record.members??[{path:record.filename,bytes:record.bytes,kind:memberKind(record.filename),sha256:record.sha256}];
   for(const member of members){await assertDir(extractionDirectory,dir);const name=outputName(++index,member.path),destination=join(extractionDirectory,name);progress({filename:record.filename,member:member.path,index});const source=record.members?openMember(archive,extname(archive),member,sevenZip):{stream:createReadStream(archive),completion:Promise.resolve()};const verified=await writeVerified(source,destination,member);results.push({sourceId:record.id,sourceFilename:record.filename,sourceSHA256:record.sha256,originalPath:member.path,extractedName:name,kind:member.kind,...verified,expectedCRC32:member.crc32??null});}
   const after=await fingerprint(archive);if(after.sha256!==record.sha256||after.bytes!==record.bytes)throw Error('Staged source changed during extraction.');
  }
  const bytes=results.reduce((n,r)=>n+r.bytes,0);if(bytes!==total)throw Error('Extracted total differs from inspection.');const counts={};for(const r of results)counts[r.kind]=(counts[r.kind]??0)+1;
  const report={...base,finishedAt:new Date().toISOString(),extractionPerformed:true,extractionVerified:true,filesVerified:results.length,bytesVerified:bytes,archiveCRCVerified:results.filter(r=>r.archiveCRCVerified).length,counts,results,verifiedSourceIds:inspection.results.map(r=>r.id),...(inspection.emptyArchiveSources?.length?{emptyArchiveSources:inspection.emptyArchiveSources}:{}),issues:inspection.issues};await assertDir(extractionDirectory,dir);await writeFile(join(extractionDirectory,'extraction-report.json'),JSON.stringify(report,null,2)+'\n',{flag:'wx'});return report;
 }catch(e){await assertDir(extractionDirectory,dir);await writeFile(join(extractionDirectory,'extraction-failure.json'),JSON.stringify({...base,extractionPerformed:true,extractionVerified:false,filesVerified:results.length,results,reason:'Extraction or verification failed; temporary files retained.'},null,2)+'\n',{flag:'wx'}).catch(()=>{});throw Error(`Extraction stopped; temporary files retained in ${extractionDirectory}. ${e.message}`);}
}
