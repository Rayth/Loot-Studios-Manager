import {spawn} from 'node:child_process';
import {createHash} from 'node:crypto';
import {createReadStream,createWriteStream} from 'node:fs';
import {lstat,realpath,statfs,writeFile,mkdtemp,readdir,readFile} from 'node:fs/promises';
import {join,extname,dirname,basename} from 'node:path';
import {Transform} from 'node:stream';
import {pipeline} from 'node:stream/promises';
import {crc32} from 'node:zlib';
import {memberKind} from './archive-inspection.mjs';
const equal=(a,b)=>process.platform==='win32'?a.toLowerCase()===b.toLowerCase():a===b;
const crcHex=n=>n.toString(16).padStart(8,'0').toUpperCase();
async function assertDir(dir,parent){const s=await lstat(dir);if(!s.isDirectory()||s.isSymbolicLink()||!equal(await realpath(dir),dir)||parent&&!equal(dirname(dir),parent))throw Error('Unsafe extraction directory.');}
async function regular(path){const s=await lstat(path);if(!s.isFile()||s.isSymbolicLink()||s.nlink!==1||!equal(await realpath(path),path))throw Error('Unsafe extraction file.');return s;}
export async function fingerprint(path,{crc=true}={}){const s=await regular(path),hash=createHash('sha256');let bytes=0,checksum=0;for await(const b of createReadStream(path)){bytes+=b.length;hash.update(b);if(crc)checksum=crc32(b,checksum);}const after=await regular(path);if(bytes!==s.size||['dev','ino','size','mtimeMs','ctimeMs'].some(k=>s[k]!==after[k]))throw Error('File changed during verification.');return {bytes,sha256:hash.digest('hex'),...(crc?{crc32:crcHex(checksum)}:{})};}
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
// Search only recognised, isolated extraction scopes for verified member bytes.
// A newly inspected archive remains the authority: source ID, SHA-256, member
// path, size and CRC must agree. Conflicting historical fingerprints are not
// reused. No old path is ever changed or removed by this optimization.
async function retainedMemberIndex(inspection,downloadRoot){
 const index=new Map(),conflicts=new Set();if(!downloadRoot||!equal(dirname(inspection.stagingDirectory),downloadRoot))return index;
 await assertDir(downloadRoot);const expected=new Map();for(const source of inspection.results)for(const m of source.members??[])if(/^[A-Fa-f0-9]{8}$/.test(m.crc32??''))expected.set(JSON.stringify([source.id,source.sha256,m.path,m.bytes,m.crc32]),source.filename);
 for(const t of await readdir(downloadRoot,{withFileTypes:true})){if(!t.isDirectory()||!/^stl-trial-[A-Za-z0-9]+$/.test(t.name))continue;const trial=join(downloadRoot,t.name);try{await assertDir(trial,downloadRoot);for(const e of await readdir(trial,{withFileTypes:true})){if(!e.isDirectory()||!/^extracted-[A-Za-z0-9]+$/.test(e.name))continue;const dir=join(trial,e.name);try{await assertDir(dir,trial);const path=join(dir,'extraction-report.json'),st=await regular(path);if(st.size>16*1024**2)continue;const doc=JSON.parse(await readFile(path,'utf8'));if(doc.schemaVersion!==1||doc.bundle!==inspection.bundle||!equal(doc.libraryRoot??'',inspection.libraryRoot)||!equal(doc.stagingDirectory??'',trial)||!equal(doc.extractionDirectory??'',dir)||doc.extractionPerformed!==true||doc.extractionVerified!==true||doc.publicationPerformed!==false||doc.coverageVerified!==false||!Array.isArray(doc.results)||doc.filesVerified!==doc.results.length||doc.bytesVerified!==doc.results.reduce((n,r)=>n+r.bytes,0)||new Set(doc.results.map(r=>r.extractedName)).size!==doc.results.length||new Set(doc.results.map(r=>JSON.stringify([r.sourceId,r.originalPath]))).size!==doc.results.length)continue;
 for(const r of doc.results){const k=JSON.stringify([r.sourceId,r.sourceSHA256,r.originalPath,r.bytes,r.expectedCRC32]);if(!expected.has(k)||expected.get(k)!==r.sourceFilename||r.archiveCRCVerified!==true||r.crc32!==r.expectedCRC32||!/^\d{6}\.[a-z0-9]{1,12}$/.test(r.extractedName)||!/^[a-f0-9]{64}$/.test(r.sha256)||conflicts.has(k))continue;const p=join(dir,r.extractedName);try{const stat=await regular(p);if(stat.size!==r.bytes)continue;}catch{continue;}const prev=index.get(k);if(prev&&prev.sha256!==r.sha256){index.delete(k);conflicts.add(k);continue;}if(!prev)index.set(k,{path:p,sha256:r.sha256});}
 }catch{/* retain malformed or incomplete evidence */}}}catch{/* unsafe trial not adopted */}}
 return index;
}
/**
 * @typedef {{path: string, bytes: number, kind: string, crc32?: string|null, sha256?: string}} ExtractionMember
 * @typedef {{stream: import('node:stream').Readable, completion: Promise<unknown>, stop?: () => unknown}} MemberStream
 * @param {{stagingDirectory: string, bundle: string, libraryRoot: string, planHash: string, coverageVerified: boolean, publicationPerformed: boolean, extractionPerformed: boolean, results: {id: string, filename: string, stagedName: string, bytes: number, sha256: string, members?: ExtractionMember[], uncompressedBytes?: number}[]}} inspection
 * @param {{sevenZip?: string, openMember?: (archive: string, ext: string, member: ExtractionMember, sevenZip?: string) => MemberStream, space?: (dir: string, bytes: number) => Promise<void>, progress?: (event: {filename: string, member: string, index: number}) => void, reuseRetainedExtractions?: boolean, downloadRoot?: string, signal?: AbortSignal}} [options]
 */
export async function extractInspectedTrial(inspection,{sevenZip,openMember=openArchiveMember,space=checkSpace,progress=()=>{},reuseRetainedExtractions=false,downloadRoot,signal}={}){
 const dir=inspection.stagingDirectory;await assertDir(dir);if(inspection.coverageVerified!==false||inspection.publicationPerformed!==false||inspection.extractionPerformed!==false)throw Error('Invalid inspection scope.');
 const retained=reuseRetainedExtractions?await retainedMemberIndex(inspection,downloadRoot):new Map();let reusedMembers=0,reusedBytes=0;
 const total=inspection.results.reduce((n,r)=>n+(r.members?r.uncompressedBytes:r.bytes),0);if(!Number.isSafeInteger(total)||total<1)throw Error('Invalid extraction size.');await space(dir,total);
 const extractionDirectory=await mkdtemp(join(dir,'extracted-'));await assertDir(extractionDirectory,dir);const results=[];let index=0;
 const base={schemaVersion:1,bundle:inspection.bundle,libraryRoot:inspection.libraryRoot,stagingDirectory:dir,extractionDirectory,planHash:inspection.planHash,startedAt:new Date().toISOString(),coverageVerified:false,publicationPerformed:false};
 try{
  for(const record of inspection.results){await assertDir(dir);await assertDir(extractionDirectory,dir);if(!/^[a-f0-9]{24}\.(zip|rar|7z|png|pdf|jpg|jpeg|webp)$/.test(record.stagedName))throw Error('Invalid staged filename.');const archive=join(dir,record.stagedName);const before=await fingerprint(archive,{crc:false});if(before.sha256!==record.sha256||before.bytes!==record.bytes)throw Error('Staged source changed since inspection.');
   const members=record.members??[{path:record.filename,bytes:record.bytes,kind:memberKind(record.filename),sha256:record.sha256}];
   for(const member of members){await assertDir(extractionDirectory,dir);const name=outputName(++index,member.path),destination=join(extractionDirectory,name);progress({filename:record.filename,member:member.path,index});if(signal?.aborted)throw Error('Stop requested; retained extraction is safe.');let reuse=retained.get(JSON.stringify([record.id,record.sha256,member.path,member.bytes,member.crc32]));if(reuse){try{const fp=await fingerprint(reuse.path);if(fp.bytes!==member.bytes||fp.sha256!==reuse.sha256||fp.crc32!==member.crc32)reuse=null;}catch{reuse=null;}}
    const source=reuse?{stream:createReadStream(reuse.path),completion:Promise.resolve()}:record.members?openMember(archive,extname(archive),member,sevenZip):{stream:createReadStream(archive),completion:Promise.resolve()};const verified=await writeVerified(source,destination,reuse?{...member,sha256:reuse.sha256}:member);if(reuse){reusedMembers++;reusedBytes+=verified.bytes;}results.push({sourceId:record.id,sourceFilename:record.filename,sourceSHA256:record.sha256,originalPath:member.path,extractedName:name,kind:member.kind,...verified,expectedCRC32:member.crc32??null});}
   const after=await fingerprint(archive,{crc:false});if(after.sha256!==record.sha256||after.bytes!==record.bytes)throw Error('Staged source changed during extraction.');
  }
  const bytes=results.reduce((n,r)=>n+r.bytes,0);if(bytes!==total)throw Error('Extracted total differs from inspection.');const counts={};for(const r of results)counts[r.kind]=(counts[r.kind]??0)+1;
  const report={...base,finishedAt:new Date().toISOString(),extractionPerformed:true,extractionVerified:true,filesVerified:results.length,bytesVerified:bytes,archiveCRCVerified:results.filter(r=>r.archiveCRCVerified).length,counts,results,...(reuseRetainedExtractions?{retainedExtractionReuse:{members:reusedMembers,bytes:reusedBytes}}:{}),verifiedSourceIds:inspection.results.map(r=>r.id),...(inspection.emptyArchiveSources?.length?{emptyArchiveSources:inspection.emptyArchiveSources}:{}),issues:inspection.issues};await assertDir(extractionDirectory,dir);await writeFile(join(extractionDirectory,'extraction-report.json'),JSON.stringify(report,null,2)+'\n',{flag:'wx'});return report;
 }catch(e){await assertDir(extractionDirectory,dir);await writeFile(join(extractionDirectory,'extraction-failure.json'),JSON.stringify({...base,extractionPerformed:true,extractionVerified:false,filesVerified:results.length,results,reason:'Extraction or verification failed; temporary files retained.'},null,2)+'\n',{flag:'wx'}).catch(()=>{});throw Error(`Extraction stopped; temporary files retained in ${extractionDirectory}. ${e.message}`);}
}
