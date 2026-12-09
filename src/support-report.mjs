// A separate, deliberately lossy export. Never use this as processing evidence.
import {open,writeFile,lstat} from 'node:fs/promises';
import {extname} from 'node:path';
export const SUPPORT_INPUT_LIMIT=64*1024*1024;
const counters=['filesVerified','newFiles','newMembers','filesRemoved','bytesRemoved','bytesVerified','bytes','selected','verified','failed','notAttempted','planned','reviewCount','excluded','copied','reused','deleted','checked','legacySkipped','candidateFiles','candidateBytes','absentAfterIntent','attempted','requested','completed','recordedRecovery','needsReview','modelCount','primarySources','fallbackSources','ready','held','recovery','pending','unverified','unobservedFiles','missingReferencesStillUnavailable','transferredBytes','elapsedMs','filesHashed','legacyInventoried','desktopVerified','unresolved','candidates','fallback','alternative'];
const flags=['publicationPerformed','managementUpdated','cleanupPerformed','bundleCompleted','coverageVerified','cleanupVerified','transactionVerified','previewOnly','complete','reused','blocked','cancelled','recordReused'];
const statuses=new Set(['completed','complete','needs-review','held','stopped','failed','unchanged','retained-for-review','review-required','staged-review-ready','partial','pending','ready','recovery','excluded','verified-transfer','comparison-retained','recovery-retained','cancelled','recorded-recovery','verified-additions']);
const stages=new Set(['transfer','extraction-selection','extraction','destination-and-coverage','classification-comparison','missing-variant-recovery','final-review','review-complete','layout-review','partial-publication-preview','routine-finished','catalogue-reassessment','retained-archive-reuse','legacy-coverage-reassessment','legacy-archive-comparison','incremental-preview','incremental-publication','incremental-management','incremental-cleanup','supplier-update-publication-preview','supplier-update-publication','supplier-update-management','supplier-update-cleanup','publication-preview','publication','management-record','management-preview','management','cleanup-preview','cleanup','staging-discovery','initial-transfer','review-returned','commit-start','commit-finished','diagnostic-cleanup-start','routine-return']);
const groups=['transfers','extraction','destinations','audit','finalReview','coverage','counts','dependencyCounts','existingDestinationCounts','classificationComparison','publication','managementRecord','managementTransaction','cleanup','diagnosticCleanup','recovery','planningReuse','queueTiming'];
const lists=['results','rows','bundles','issues','reviewReasons','missingContent','optionalRecovery','fallbackCandidates','retained','deferredReferences','geometryComparisons','untestedAlternatives'];
const obj=x=>x!==null&&typeof x==='object'&&!Array.isArray(x);
const own=(x,k)=>Object.hasOwn(x,k)?x[k]:undefined;
/**
 * @typedef {{[key:string]:number|boolean|string|SupportSummary|undefined}} SupportSummary
 * @typedef {{format:string,schemaVersion:number,notice:string,summary:SupportSummary,runs?:SupportSummary[],omittedRuns?:number}} SupportReport
 * @returns {SupportSummary}
 */
function summary(x,depth=0){
 /** @type {SupportSummary} */
 const out={};if(!obj(x))return out;
 for(const k of counters){const v=own(x,k);if(Number.isSafeInteger(v)&&v>=0)out[k]=v;}
 for(const k of flags){const v=own(x,k);if(typeof v==='boolean')out[k]=v;}
 for(const [k,values] of [['status',statuses],['stage',stages]]){const v=own(x,k);if(typeof v==='string')out[k]=values.has(v)?v:'other';}
 if(typeof own(x,'error')==='string'&&x.error.length)out.hasError=true;
 if(typeof own(x,'limitation')==='string'&&x.limitation.length)out.hasLimitation=true;
 for(const k of lists){const v=own(x,k);if(Array.isArray(v))out[k+'Count']=v.length;}
 if(depth<3)for(const k of groups){const v=own(x,k);if(obj(v)){const s=summary(v,depth+1);if(Object.keys(s).length)out[k]=s;}}
 return out;
}
/** @returns {SupportReport} */
export function createSupportReport(raw){
 if(!obj(raw))throw Error('Select a JSON diagnostic report containing an object.');
 const info=summary(raw);
 if(!Object.keys(info).length)throw Error('No recognised diagnostic fields were found.');
 /** @type {SupportReport} */
 const result={format:'stl-library-manager-support-summary',schemaVersion:1,notice:'Sanitised summary only; not verification or recovery evidence. Review before sharing.',summary:info};
 // Batch reports: fixed positional summaries, never names, paths or IDs.
 const runs=own(raw,'results');if(Array.isArray(runs)&&runs.some(x=>obj(x)&&('stage' in x||'bundleCompleted' in x))){result.runs=runs.slice(0,100).map(x=>summary(x));result.omittedRuns=Math.max(0,runs.length-100);}
 return result;
}
export async function readSupportReport(path){
 if(extname(path).toLowerCase()!=='.json')throw Error('Select a JSON report.');
 const before=await lstat(path);if(!before.isFile()||before.isSymbolicLink()||before.size>SUPPORT_INPUT_LIMIT)throw Error('Select a regular JSON report of at most 64 MiB.');
 const file=await open(path,'r');try{
  const stat=await file.stat();if(!stat.isFile()||stat.size>SUPPORT_INPUT_LIMIT||stat.dev!==before.dev||stat.ino!==before.ino)throw Error('Report changed or exceeds the size limit.');
  const buffer=Buffer.alloc(stat.size+1);let offset=0;while(offset<buffer.length){const {bytesRead}=await file.read(buffer,offset,buffer.length-offset,offset);if(!bytesRead)break;offset+=bytesRead;}
  if(offset!==stat.size)throw Error('Report changed while reading.');
  const after=await file.stat();if(after.size!==stat.size||after.mtimeMs!==stat.mtimeMs)throw Error('Report changed while reading.');
  let data;try{data=JSON.parse(buffer.subarray(0,offset).toString('utf8').replace(/^\uFEFF/,''));}catch{throw Error('The selected file is not a valid JSON report.');}
  return createSupportReport(data);
 }finally{await file.close();}
}
export async function saveSupportReport(path,report){
 if(extname(path).toLowerCase()!=='.json')throw Error('Choose a new .json support report filename.');
 // Exclusive creation: even a race or mistaken selection cannot replace evidence.
 await writeFile(path,JSON.stringify(report,null,2)+'\n',{flag:'wx',mode:0o600});
}
