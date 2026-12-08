import {createHash} from 'node:crypto';
import {lstat,realpath,readdir,readFile,open,unlink} from 'node:fs/promises';
import {join,dirname,basename,extname} from 'node:path';
import {safeTrialRoots,stagedName} from './download-engine.mjs';
import {findExtractionReports,inspectAndClassifyRecoveryTrial} from './download-recovery.mjs';
import {completionComparisonPlan} from './coverage-completion.mjs';
import {classificationComparisonPlan} from './classification-comparison.mjs';
import {fingerprint,openArchiveMember} from './archive-extraction.mjs';
import {isWindowsMetadataPath} from './organisation-policy.mjs';
import {permanentRecoveryBaseline} from './staging-cleanup.mjs';
import {reference404Evidence} from './reference-defer.mjs';
import {readLegacyReconciliationInputs} from './publication-records.mjs';
import {activeTransactionPath} from './management-transaction.mjs';
const hash=x=>createHash('sha256').update(JSON.stringify(x)).digest('hex');
const eq=(a,b)=>typeof a==='string'&&typeof b==='string'&&(process.platform==='win32'?a.toLowerCase()===b.toLowerCase():a===b);
const same=(a,b)=>JSON.stringify(a)===JSON.stringify(b);
const valid=f=>Number.isSafeInteger(f?.bytes)&&f.bytes>0&&/^[a-f0-9]{64}$/.test(f.sha256??'');
const matches=(a,b)=>valid(a)&&valid(b)&&a.bytes===b.bytes&&a.sha256===b.sha256;
const identity=f=>f.supplierModelId??f.modelId;
const trialName=/^stl-trial-[A-Za-z0-9]+$/;
const extractionName=/^extracted-[A-Za-z0-9]+$/;
const outputName=/^\d{6}\.[a-z0-9]{1,12}$/;
const knownEvidence=new Set(['recovery-checkpoint.json','trial-report.json','extraction-report.json','classification-report.json','destination-plan.json','coverage-audit.json','final-content-review.json','integrated-recovery-plan.json','diagnostic-cleanup-ready.json','diagnostic-cleanup-completed.json']);
async function directory(p){const s=await lstat(p);if(!s.isDirectory()||s.isSymbolicLink()||!eq(await realpath(p),p))throw Error('Unsafe diagnostic directory: '+p);}
async function read(p,optional=false){try{const s=await lstat(p);if(!s.isFile()||s.isSymbolicLink()||s.nlink!==1||s.size>64*1024*1024||!eq(await realpath(p),p))throw Error('Unsafe diagnostic receipt.');const b=await readFile(p);if(b.length!==s.size)throw Error('Diagnostic receipt changed.');return JSON.parse(b.toString('utf8'));}catch(e){if(optional&&e.code==='ENOENT')return null;throw e;}}
async function durable(p,value){const f=await open(p,'wx');try{await f.writeFile(JSON.stringify(value,null,2)+'\n');await f.sync();}finally{await f.close();}}
async function absent(p){try{await lstat(p);return false;}catch(e){if(e.code==='ENOENT')return true;throw e;}}
async function state(c){await directory(dirname(c.path));try{if(!matches(c,await fingerprint(c.path,{crc:false})))throw Error('Diagnostic content changed: '+c.path);return 'present';}catch(e){if(e.code==='ENOENT')return 'absent';throw e;}}
// Capture a change detector around the fresh SHA-256 replacement check.
// This never establishes replacement identity: only the full hash above does.
// Unreliable filesystem identities fall back to a fresh SHA-256 on each use.
async function replacementStamp(p){const s=await lstat(p,{bigint:true});if(!s.isFile()||s.isSymbolicLink()||s.nlink!==1n||!eq(await realpath(p),p))throw Error('Unsafe permanent replacement: '+p);return [s.dev,s.ino,s.size,s.mtimeNs,s.ctimeNs];}
const sameStamp=(a,b)=>a.every((v,i)=>v===b[i]);
const reliableStamp=s=>s[1]!==0n&&s[3]!=null&&s[4]!=null;
async function verifiedReplacement(r){const before=await replacementStamp(r.path);if(!matches(r,await fingerprint(r.path,{crc:false})))throw Error('Permanent replacement changed.');const after=await replacementStamp(r.path);if(!sameStamp(before,after))throw Error('Permanent replacement changed during verification.');return {r,stamp:after};}
async function checkReplacementChange(proof){const {r,stamp}=proof,now=await replacementStamp(r.path);if(!sameStamp(stamp,now))throw Error('Permanent replacement changed during cleanup: '+r.path);if(!reliableStamp(stamp)&&!matches(r,await fingerprint(r.path,{crc:false})))throw Error('Permanent replacement changed during cleanup: '+r.path);}

// Exact source-member provenance is strongest (also covers supplementary
// material that required a separate publication classification). Otherwise
// require an independently classified identical model/variant or reference.
export function diagnosticReplacement(m,files){
 if(!valid(m))return null;
 if(m.role==='windows-metadata'&&m.status==='excluded'&&isWindowsMetadataPath(m.originalPath))return {metadata:true};
 const exact=files.filter(f=>matches(f,m)&&f.sourceId===m.sourceId&&f.sourceSHA256===m.sourceSHA256&&f.originalPath===m.originalPath&&['print','reference','supplement'].includes(f.role));
 const compatible=files.filter(f=>matches(f,m)&&m.status==='classified'&&['print','reference','supplement'].includes(m.role)&&f.role===m.role&&identity(f)===identity(m)&&f.material===m.material&&f.scale===m.scale&&f.variant===m.variant&&(f.modelVariation??null)===(m.modelVariation??null));
 const f=exact[0]??compatible[0];return f?{path:f.path,bytes:f.bytes,sha256:f.sha256}:null;
}
// Report byte matches separately from verified model/variant identity. A
// match here is evidence for review, never an alternative deletion authority.
export function describeUnresolvedDiagnosticMember(m,files){
 const exactBytes=files.filter(f=>matches(f,m));
 return {sourceId:m.sourceId,sourceFilename:m.sourceFilename,originalPath:m.originalPath,bytes:m.bytes,sha256:m.sha256,classification:{status:m.status,role:m.role,modelId:identity(m)??null,model:m.model??null,material:m.material??null,scale:m.scale??null,variant:m.variant??null,reasons:m.reasons??[]},reason:exactBytes.length?'identical-bytes-unresolved-placement':'no-permanent-byte-match',sameByteMatches:exactBytes.map(f=>({path:f.path,role:f.role,modelId:identity(f)??null,model:f.model??null,material:f.material??null,scale:f.scale??null,variant:f.variant??null}))};
}
function resolvePlan(plan,cp){
 if(cp.planHash===hash(plan))return plan;
 const ids=cp.results.map(r=>r.id),printFirst=[...ids.filter(id=>plan.rows.find(r=>r.id===id)?.contexts.some(c=>['individual','category-archive','bundle-archive'].includes(c.kind))),...ids.filter(id=>!plan.rows.find(r=>r.id===id)?.contexts.some(c=>['individual','category-archive','bundle-archive'].includes(c.kind)))];for(const ordered of [ids,[...ids].sort(),printFirst]){for(const make of [()=>completionComparisonPlan(plan,ordered),()=>classificationComparisonPlan(plan,{bundle:plan.bundle,basePlanHash:hash(plan),candidateIds:ordered,status:'ready',maxCandidates:128})]){try{const target=make();if(hash(target)===cp.planHash)return target;}catch{}}}return null;
}
async function stable(baseline,options,step=false){(step?(options.guardStep??options.guard):options.guard)?.();if(options.signal?.aborted)throw Error('Cleanup stopped.');const current=await readLegacyReconciliationInputs(options.libraryRoot,{hashOnly:true});if(baseline.managementHashes.some(x=>current[x.name]?.sha256!==x.sha256)||!await absent(activeTransactionPath(options.libraryRoot)))throw Error('Management changed during diagnostic cleanup.');}
async function memberHash(source,expected){const h=createHash('sha256');let n=0;try{for await(const b of source.stream){n+=b.length;if(n>expected.bytes)throw Error('Archive member exceeds expected size.');h.update(b);}await source.completion;if(n!==expected.bytes||h.digest('hex')!==expected.sha256)throw Error('Archive member differs from verified replacement.');}catch(e){source.stop?.();source.stream.destroy();await Promise.allSettled([source.completion]);throw e;}}
async function audit(target,trial,cp,baseline,options){
 const found=await findExtractionReports(target,trial,options);if(found.length!==1)throw Error('Exactly one verified extraction is required; staging retained.');
 const extraction=found[0].directory;await directory(extraction);
 const {classification:checked,inspection}=await inspectAndClassifyRecoveryTrial(target,trial,extraction,options),candidates=[],bindings=[];
 const byId=new Map(inspection.results.map(r=>[r.id,r])),unresolved=[];
 for(const m of checked.results){const replacement=diagnosticReplacement(m,baseline.files);if(!replacement){unresolved.push(describeUnresolvedDiagnosticMember(m,baseline.files));continue;}if(!outputName.test(m.extractedName)||!byId.has(m.sourceId))throw Error('Unbound diagnostic extraction.');const path=join(extraction,m.extractedName);candidates.push({path,bytes:m.bytes,sha256:m.sha256,sourceId:m.sourceId});bindings.push({sourceId:m.sourceId,originalPath:m.originalPath,bytes:m.bytes,sha256:m.sha256,replacement});}
 if(unresolved.length){const error=Error('Unique or unresolved diagnostic member: '+unresolved[0].originalPath+(unresolved.length>1?' (+'+(unresolved.length-1)+' more)':''));error.unresolvedMembers=unresolved;throw error;}
 for(const r of inspection.results){options.guard?.();const path=join(trial,r.stagedName),bound=bindings.filter(x=>x.sourceId===r.id);if(r.stagedName!==stagedName(r)||!valid(r))throw Error('Invalid diagnostic delivery.');const listed=r.members??[{path:r.filename,bytes:r.bytes}];if(!listed.length||listed.length!==bound.length)throw Error('Unaccounted or empty diagnostic delivery.');for(const m of listed){const a=bound.filter(x=>x.originalPath===m.path&&x.bytes===m.bytes);if(a.length!==1)throw Error('Diagnostic archive member mismatch.');if(r.members)await memberHash((options.openMember??openArchiveMember)(path,extname(path),m,options.sevenZip),a[0]);else if(!matches(r,a[0]))throw Error('Direct asset differs from permanent content.');}if(!matches(r,await fingerprint(path,{crc:false})))throw Error('Diagnostic archive changed during audit.');candidates.push({path,bytes:r.bytes,sha256:r.sha256,sourceId:r.id});}
 if(!candidates.length)throw Error('No redundant diagnostic payload.');
 const known=new Set(candidates.map(c=>c.path));for(const dir of [trial,extraction])for(const item of await readdir(dir,{withFileTypes:true})){const p=join(dir,item.name);if(eq(p,extraction)||known.has(p)||item.isFile()&&(knownEvidence.has(item.name)||eq(dir,extraction)&&/^publication-[a-f0-9-]{36}\.jsonl$/i.test(item.name)))continue;throw Error('Unrecognised diagnostic content retained: '+item.name);}
 return {schemaVersion:1,bundle:baseline.bundle,libraryRoot:baseline.libraryRoot,recordSHA256:baseline.recordSHA256,manifestSHA256:baseline.manifestSHA256,trial,extraction,planHash:cp.planHash,checkpointHash:hash(cp),candidates,bindings};
}
async function validateReady(ready,baseline,trial,cp){
 const {receiptHash,...body}=ready;if(receiptHash!==hash(body)||ready.schemaVersion!==1||ready.bundle!==baseline.bundle||!eq(ready.libraryRoot,baseline.libraryRoot)||ready.recordSHA256!==baseline.recordSHA256||ready.manifestSHA256!==baseline.manifestSHA256||!eq(ready.trial,trial)||!eq(dirname(ready.extraction),trial)||!extractionName.test(basename(ready.extraction))||ready.planHash!==cp.planHash||ready.checkpointHash!==hash(cp)||!Array.isArray(ready.candidates)||!Array.isArray(ready.bindings)||!ready.candidates.length)throw Error('Diagnostic cleanup journal does not match current verified publication.');
 const extracted=await read(join(ready.extraction,'extraction-report.json'));if(extracted.planHash!==cp.planHash||extracted.bundle!==baseline.bundle||!eq(extracted.stagingDirectory,trial)||!eq(extracted.extractionDirectory,ready.extraction)||!eq(extracted.libraryRoot,baseline.libraryRoot)||extracted.extractionVerified!==true||extracted.results?.length!==ready.bindings.length)throw Error('Diagnostic extraction receipt mismatch.');
 const names=new Set(),deliveries=cp.results.filter(r=>r.status==='verified-transfer');for(const c of ready.candidates){if(!valid(c)||names.has(c.path)||!deliveries.some(r=>r.id===c.sourceId))throw Error('Invalid diagnostic cleanup candidate.');names.add(c.path);if(eq(dirname(c.path),trial)){const r=deliveries.find(r=>r.id===c.sourceId);if(!eq(c.path,join(trial,stagedName(r)))||!matches(c,r))throw Error('Unbound delivery candidate.');}else if(!eq(dirname(c.path),ready.extraction)||!outputName.test(basename(c.path))||!extracted.results.some(r=>r.extractedName===basename(c.path)&&r.sourceId===c.sourceId&&matches(r,c)&&ready.bindings.some(b=>b.sourceId===r.sourceId&&b.originalPath===r.originalPath&&matches(b,r))))throw Error('Unbound extraction candidate.');}
 for(const b of ready.bindings){if(!valid(b)||!extracted.results.some(r=>r.sourceId===b.sourceId&&r.originalPath===b.originalPath&&matches(r,b))||!deliveries.some(r=>r.id===b.sourceId)||(!b.replacement?.metadata&&!baseline.files.some(f=>eq(f.path,b.replacement?.path)&&matches(f,b)&&matches(f,b.replacement)))||(b.replacement?.metadata&&!isWindowsMetadataPath(b.originalPath)))throw Error('Diagnostic replacement no longer verified.');}
 if(ready.candidates.length!==ready.bindings.length+deliveries.length||deliveries.some(r=>!ready.candidates.some(c=>eq(c.path,join(trial,stagedName(r))))))throw Error('Incomplete cleanup journal.');
}
export async function diagnosticTrialCleaned(trial,cp){const done=await read(join(trial,'diagnostic-cleanup-completed.json'),true);if(!done)return false;const ready=await read(join(trial,'diagnostic-cleanup-ready.json'));if(done.receiptHash!==ready.receiptHash||ready.receiptHash!==hash(Object.fromEntries(Object.entries(ready).filter(([k])=>k!=='receiptHash')))||ready.checkpointHash!==hash(cp)||!eq(ready.trial,trial)||!Array.isArray(ready.candidates))throw Error('Invalid completed diagnostic cleanup receipt.');for(const c of ready.candidates){if(!eq(dirname(c.path),trial)&&(!eq(dirname(c.path),ready.extraction)||!eq(dirname(ready.extraction),trial)))throw Error('Unsafe cleaned candidate.');if(!await absent(c.path))throw Error('Previously cleaned payload reappeared.');}return true;}
// Sweep only an authenticated plan matching an independently verified completed
// desktop publication. No recursive deletion. All failed/unknown/changed
// trials remain intact. A durable approval lists every byte before unlink.
export async function cleanupVerifiedDiagnostics(recordPath,plan,options){
 const roots=await safeTrialRoots(options.downloadRoot,options.libraryRoot),baseline=await permanentRecoveryBaseline(recordPath,options);if(!baseline.bundleCompleted||!baseline.coverageVerified||plan.bundle!==baseline.bundle||hash(plan)!==baseline.planHash||!eq(roots.downloadRoot,options.downloadRoot))throw Error('Completed matching publication required for diagnostic cleanup.');
 const result={status:'completed',bundle:baseline.bundle,deleted:0,bytesRemoved:0,cleaned:[],retained:[]};
 for(const entry of await readdir(roots.downloadRoot,{withFileTypes:true})){if(!entry.isDirectory()||!trialName.test(entry.name))continue;const trial=join(roots.downloadRoot,entry.name);let cp;
  try{await directory(trial);cp=await read(join(trial,'recovery-checkpoint.json'),true);}catch{continue;}
  if(!cp||cp.bundle!==baseline.bundle||cp.schemaVersion!==1||!eq(cp.stagingDirectory,trial)||!eq(cp.libraryRoot,baseline.libraryRoot)||cp.publicationPerformed!==false||cp.coverageVerified!==false||!Array.isArray(cp.results)||!cp.results.length||cp.selected!==cp.results.length||new Set(cp.results.map(r=>r.id)).size!==cp.results.length)continue;
  const target=resolvePlan(plan,cp);if(!target){try{if(await diagnosticTrialCleaned(trial,cp))continue;if((await readdir(trial,{withFileTypes:true})).some(e=>e.isFile()&&/\.(zip|7z|rar|png|pdf|part)$/i.test(e.name)))result.retained.push({trial,reason:'Historical staging plan is not the current verified catalogue; retained.'});}catch(e){result.retained.push({trial,reason:String(e.message??e)});}continue;}
  try{await stable(baseline,options);if(await diagnosticTrialCleaned(trial,cp))continue;const path=join(trial,'diagnostic-cleanup-ready.json');let ready=await read(path,true);
   if(!ready){const verified=cp.results.filter(r=>r.status==='verified-transfer');if(!verified.length||cp.results.some(r=>r.status!=='verified-transfer'&&!reference404Evidence(target.rows.find(x=>x.id===r.id),r)))throw Error('Incomplete diagnostic transfer retained.');if((await Promise.all(verified.map(r=>absent(join(trial,stagedName(r)))))).every(Boolean))continue;const body=await audit(target,trial,cp,baseline,{...options,allowPartial:options.allowPartial===true||baseline.outstanding?.completion?.policy==='routine-v2',deferReference404:true});ready={...body,receiptHash:hash(body)};await stable(baseline,options);await durable(path,ready);}
   await validateReady(ready,baseline,trial,cp);await directory(ready.extraction);
   const replacements=new Map();for(const r of new Map(ready.bindings.filter(b=>b.replacement.path).map(b=>[b.replacement.path,b.replacement])).values())replacements.set(r.path,await verifiedReplacement(r));
   // Index by source and exact member fingerprint. A delivery cannot be
   // removed after any of its verified replacement files has changed.
   const bySource=new Map(),byMember=new Map(),memberKey=x=>JSON.stringify([x.sourceId,x.bytes,x.sha256]);
   for(const b of ready.bindings){if(!b.replacement.path)continue;for(const [index,key] of [[bySource,b.sourceId],[byMember,memberKey(b)]]){if(!index.has(key))index.set(key,new Set());index.get(key).add(b.replacement.path);}}
   // Validate all still-present payloads before the first removal. Missing
   // bytes require their individual durable deletion intent (crash recovery).
   const pending=[];for(const [i,c] of ready.candidates.entries()){const intentPath=join(trial,'diagnostic-cleanup-'+String(i+1).padStart(6,'0')+'.intent.json'),intent={receiptHash:ready.receiptHash,index:i,path:c.path,sha256:c.sha256,bytes:c.bytes},old=await read(intentPath,true),status=await state(c);if(old&&!same(old,intent)||!old&&status==='absent')throw Error('Unexpected diagnostic candidate state: '+c.path);pending.push({c,intentPath,intent,old});}
   await stable(baseline,options);let deleted=0,bytes=0;for(const {c,intentPath,intent,old} of pending){await stable(baseline,options,true);if(await state(c)==='present'){const paths=eq(dirname(c.path),trial)?bySource.get(c.sourceId):byMember.get(memberKey(c));for(const p of paths??[])await checkReplacementChange(replacements.get(p));if(!old)await durable(intentPath,intent);await unlink(c.path);if(!await absent(c.path))throw Error('Diagnostic payload still exists.');deleted++;bytes+=c.bytes;result.deleted++;result.bytesRemoved+=c.bytes;await options.afterDiagnosticDelete?.(c);options.progress?.({filename:basename(c.path)});}}
   await stable(baseline,options);for(const c of ready.candidates)if(!await absent(c.path))throw Error('Cleanup verification failed.');await durable(join(trial,'diagnostic-cleanup-completed.json'),{schemaVersion:1,receiptHash:ready.receiptHash,files:ready.candidates.length,bytes:ready.candidates.reduce((n,c)=>n+c.bytes,0)});result.cleaned.push(trial);
  }catch(e){result.retained.push({trial,reason:String(e.message??e),...(Array.isArray(e.unresolvedMembers)?{unresolvedMembers:e.unresolvedMembers}:{})});if(options.signal?.aborted)break;}
 }
 await permanentRecoveryBaseline(recordPath,options);await stable(baseline,options);if(result.retained.length)result.status='retained-for-review';return result;
}
