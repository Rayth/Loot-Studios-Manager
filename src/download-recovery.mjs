import {isReferenceCandidate,reference404Evidence} from './reference-defer.mjs';
import {createHash,randomUUID} from 'node:crypto';
import {lstat,realpath,readdir,readFile,writeFile,rename} from 'node:fs/promises';
import {basename,dirname,join,extname} from 'node:path';
import {safeTrialRoots,stagedName,transfer,validateFile,usablePartial,approvedUrl} from './download-engine.mjs';
const checkpoint='recovery-checkpoint.json', reportName='trial-report.json';
const selectedRows=plan=>plan.rows.filter(r=>r.selection==='selected');
const planHash=plan=>createHash('sha256').update(JSON.stringify(plan)).digest('hex');
const pathEqual=(a,b)=>process.platform==='win32'?a.toLowerCase()===b.toLowerCase():a===b;
async function info(path){try{return await lstat(path);}catch(e){if(e.code==='ENOENT')return null;throw e;}}
async function regular(path){const st=await info(path);if(!st)return null;if(!st.isFile()||st.isSymbolicLink()||st.nlink!==1||!pathEqual(await realpath(path),path))throw Error('Unsafe staging file or link.');return st;}
async function readJSON(path){const st=await regular(path);if(!st)return null;if(st.size>16*1024*1024)throw Error('Staging record too large.');return JSON.parse(await readFile(path,'utf8'));}
async function saveJSON(dir,name,data){const path=join(dir,name);await regular(path);const tmp=join(dir,`${name}-${randomUUID()}.tmp`);await writeFile(tmp,JSON.stringify(data,null,2)+'\n',{flag:'wx'});await rename(tmp,path);}
async function safeDir(dir,roots){const st=await lstat(dir);if(!st.isDirectory()||st.isSymbolicLink()||!/^stl-trial-[A-Za-z0-9]+$/.test(basename(dir))||!pathEqual(dirname(dir),roots.downloadRoot)||!pathEqual(await realpath(dir),dir))throw Error('Unsafe recovery directory.');}
function compatible(doc,plan,roots,dir){if(!doc||doc.schemaVersion!==1||doc.bundle!==plan.bundle||typeof doc.stagingDirectory!=='string'||!pathEqual(doc.stagingDirectory,dir)||doc.publicationPerformed!==false||doc.coverageVerified!==false||!Array.isArray(doc.results))return false;
 if(doc.libraryRoot!=null&&(!pathEqual(doc.libraryRoot,roots.libraryRoot)||doc.planHash!==planHash(plan)))return false;
 const rows=selectedRows(plan),byId=new Map(rows.map(r=>[r.id,r]));if(doc.selected!==rows.length||new Set(doc.results.map(r=>r.id)).size!==doc.results.length)return false;
 return doc.results.every(r=>{const row=byId.get(r.id);return row&&row.filename===r.filename&&['verified-transfer','failed'].includes(r.status)&&(r.status!=='verified-transfer'||(r.stagedName===stagedName(row)&&Number.isSafeInteger(r.bytes)&&r.bytes>0&&/^[a-f0-9]{64}$/.test(r.sha256)));});}
// Allow only a single newly advertised cover to extend a previously bound
// full plan. Every existing source, context, selection and issue must match.
function withoutCover(plan){if(plan.recoveryScope||plan.completionScope||plan.comparisonScope||plan.updateScope)return null;const covers=plan.rows.filter(r=>r.selection==='selected'&&r.contexts.length===1&&r.contexts[0].kind==='supplement'&&r.contexts[0].asset==='bundle-cover');if(covers.length!==1)return null;const cover=covers[0];if(plan.rows.some(r=>r.id!==cover.id&&r.proposedCoverage?.includes(cover.id)))return null;return {...plan,counts:{...plan.counts,candidates:plan.counts.candidates-1,selected:plan.counts.selected-1},rows:plan.rows.filter(r=>r.id!==cover.id)};}
async function prior(dir,roots,plan){await safeDir(dir,roots);const cp=await readJSON(join(dir,checkpoint));const doc=cp??await readJSON(join(dir,reportName));if(!compatible(doc,plan,roots,dir)){const previous=withoutCover(plan);if(!doc?.libraryRoot||!previous||!compatible(doc,previous,roots,dir))throw Error('Existing staging report is incompatible with this plan or library.');}return doc;}
export async function findRecoveryTrials(downloadRoot,libraryRoot,plan){const roots=await safeTrialRoots(downloadRoot,libraryRoot);const matches=[];for(const entry of await readdir(roots.downloadRoot,{withFileTypes:true})){if(!entry.isDirectory()||!/^stl-trial-[A-Za-z0-9]+$/.test(entry.name))continue;const dir=join(roots.downloadRoot,entry.name);try{const doc=await prior(dir,roots,plan);const {diagnosticTrialCleaned}=await import('./diagnostic-cleanup.mjs');if(await diagnosticTrialCleaned(dir,doc))continue;matches.push({directory:dir,verified:doc.results.filter(r=>r.status==='verified-transfer').length,selected:doc.selected,legacy:doc.libraryRoot==null,startedAt:typeof doc.startedAt==='string'?doc.startedAt.slice(0,40):null});}catch{/* Never adopt an unrecognised, malformed or linked directory. */}}return matches.sort((a,b)=>a.directory.localeCompare(b.directory));}
async function hashFile(path){const {fingerprint}=await import('./archive-extraction.mjs');return (await fingerprint(path,{crc:false})).sha256;}
export async function reuseVerified(row,previous,dir,{sevenZip,verify=validateFile,archiveValidationCache=null}={}){if(previous?.status!=='verified-transfer')return null;const name=stagedName(row),path=join(dir,name);const st=await regular(path);if(!st||st.size!==previous.bytes||await hashFile(path)!==previous.sha256)throw Error('Previously verified file missing or changed; retained for review.');const cacheKey=JSON.stringify([extname(name),previous.bytes,previous.sha256]);let verification;if(archiveValidationCache?.has(cacheKey)){verification=archiveValidationCache.get(cacheKey);}else{verification=await verify(path,extname(name),sevenZip);if(await hashFile(path)!==previous.sha256)throw Error('Previously verified file changed during validation.');archiveValidationCache?.set(cacheKey,verification);}return {id:row.id,filename:row.filename,stagedName:name,status:'verified-transfer',bytes:previous.bytes,sha256:previous.sha256,verification,reused:true};}
// Do not truncate or remove old partials. A transfer without a trusted HTTP
// validator must restart from byte zero. Preserve orphaned final files too.
async function retain(path){if(!await regular(path))return false;const dest=path+'.retained-'+randomUUID();await rename(path,dest);return true;}
/**
 * @typedef {{id: string, filename: string, selection: string, contexts: object[], proposedCoverage?: string[]}} RecoveryDeliveryRow
 * @typedef {{filename: string, bytes: number, total: number|null, bytesPerSecond: number, resumedBytes: number, index: number, count: number}} RecoveryProgress
 * @typedef {(url: string, init: RequestInit) => Promise<Response>} DeliveryFetcher
 * @typedef {{downloadRoot?: string, libraryRoot?: string, adopt?: boolean, signal?: AbortSignal, sevenZip?: string, checkSpace?: (dir: string, needed?: number) => Promise<void>, verify?: (path: string, ext: string, sevenZip?: string) => Promise<string>, fetcher?: DeliveryFetcher, browserFetcher?: DeliveryFetcher, progress?: (progress: RecoveryProgress) => void, refreshDelivery?: (row: RecoveryDeliveryRow) => Promise<string|null>, onFallback?: (row: RecoveryDeliveryRow) => void, deferReference404?: boolean, retryMissingReferences?: boolean, allowPartial?: boolean, archiveValidationCache?: Map<string,string>}} RecoveryTransferOptions
 * @param {Parameters<typeof import('./download-engine.mjs').runTrial>[0]} privateData
 * @param {string} dir
 * @param {RecoveryTransferOptions} [options]
 */
export async function runRecoveryTrial(privateData,dir,{downloadRoot,libraryRoot,adopt=false,...options}={}){
 const attemptStartedAt=new Date().toISOString();const {plan,urls}=privateData,roots=await safeTrialRoots(downloadRoot,libraryRoot);await safeDir(dir,roots);const rows=selectedRows(plan);if(!rows.length||new Set(rows.map(r=>r.id)).size!==rows.length)throw Error('Invalid selected delivery set.');
 const old=adopt?await prior(dir,roots,plan):null;
 if(!adopt&&(await readdir(dir)).length)throw Error('New trial directory is not empty.');
 const previous=new Map((old?.results??[]).map(r=>[r.id,r]));const records=new Map(previous),results=[];
 const base={schemaVersion:1,bundle:plan.bundle,startedAt:old?.startedAt??new Date().toISOString(),stagingDirectory:dir,libraryRoot:roots.libraryRoot,planHash:planHash(plan),selected:rows.length,coverageVerified:false,publicationPerformed:false,issues:plan.issues.filter(x=>!x.includes('No transfer or publication is authorised')).concat('Archive coverage is unverified; no permanent publication authorised.')};
 // Preserve prior evidence in the checkpoint until each file has been evaluated.
 const save=()=>saveJSON(dir,checkpoint,{...base,results:[...records.values()]});await save();
 let retainedPartials=0,reused=0,downloaded=0,resumed=0,resumedBytes=0,browserDownloads=0;
 for(const [i,row] of rows.entries()){
  if(options.signal?.aborted)break;
  let result;const before=previous.get(row.id);
  try{
   result=await reuseVerified(row,before,dir,options);
   if(result){reused++;}
   else {const name=stagedName(row);if(await regular(join(dir,name)))throw Error('Unrecorded final staged file; retained for review.');if(options.deferReference404&&!options.retryMissingReferences&&reference404Evidence(row,before)){result={...before};}else {const resume=await usablePartial(row,dir,before);if(!resume&&await retain(join(dir,name+'.part')))retainedPartials++;const transferOptions={...options,enableResume:true,progress:p=>options.progress?.({...p,index:i+1,count:rows.length})};result=await transfer(row,urls.get(row.id),dir,{...transferOptions,resume});if(result.restartedPartial)retainedPartials++;
   // An ordinary 404 is retried only for an exact official reference PNG,
   // using refreshed supplier metadata and the authenticated session. No
   // printable archive, missing URL, or transient failure is excused.
   if(result.status==='failed'&&!options.signal?.aborted&&result.httpStatus===404&&options.deferReference404&&isReferenceCandidate(row)&&options.refreshDelivery&&options.browserFetcher){
    let refreshed=null;try{const u=approvedUrl(await options.refreshDelivery(row));if(createHash('sha256').update(u.origin+u.pathname).digest('hex').slice(0,24)===row.id)refreshed=u;}catch{}
    if(refreshed&&!options.signal?.aborted){
     result=await transfer(row,refreshed.href,dir,transferOptions);
     if(result.status==='failed'&&result.httpStatus===404&&!options.signal?.aborted){
      options.onFallback?.(row);result=await transfer(row,refreshed.href,dir,{...transferOptions,fetcher:options.browserFetcher});result.transport='browser-session';if(result.status==='verified-transfer')browserDownloads++;
      if(result.status==='failed'&&result.httpStatus===404&&result.bytes===0&&!options.signal?.aborted)result.referenceNotFound={status:'deferred-reference-not-found',bundleSourceId:row.id,url:refreshed.origin+refreshed.pathname,checkedAt:new Date().toISOString(),attempts:[{transport:'direct',httpStatus:404},{transport:'refreshed-direct',httpStatus:404},{transport:'authenticated-session',httpStatus:404}]};
     }
    }
   }
   if(result.status==='failed'&&!options.signal?.aborted&&result.httpStatus===410&&options.refreshDelivery){
    let refreshed=null;try{refreshed=await options.refreshDelivery(row);}catch{/* Changed plans require a new review; never silently adopt. */}
    if(refreshed){try{const u=approvedUrl(refreshed);if(createHash('sha256').update(u.origin+u.pathname).digest('hex').slice(0,24)!==row.id)refreshed=null;}catch{refreshed=null;}}
    if(refreshed&&!options.signal?.aborted){const partialResume=await usablePartial(row,dir,result);if(!partialResume&&await retain(join(dir,name+'.part')))retainedPartials++;result=await transfer(row,refreshed,dir,{...transferOptions,resume:partialResume});if(result.restartedPartial)retainedPartials++;result.refreshed=true;urls.set(row.id,refreshed);}
   }
   if(result.status==='failed'&&!options.signal?.aborted&&options.browserFetcher&&([401,403].includes(result.httpStatus)||result.browserEligible)){
    // The authenticated Chromium session may legitimately deliver the same approved URL.
    // Do not bypass a challenge or retry a rejected response indefinitely.
    const direct=result;const partialResume=await usablePartial(row,dir,direct);if(!partialResume&&await retain(join(dir,name+'.part')))retainedPartials++;
    options.onFallback?.(row);result=await transfer(row,urls.get(row.id),dir,{...transferOptions,fetcher:options.browserFetcher,resume:partialResume});if(result.restartedPartial)retainedPartials++;result.transport='browser-session';if(result.status==='verified-transfer')browserDownloads++;
   }
   if(result.status==='verified-transfer'){downloaded++;if(result.resumedBytes){resumed++;resumedBytes+=result.resumedBytes;}}}}

  }catch{result={id:row.id,filename:row.filename,status:'failed',bytes:0,reason:'Existing staging file could not be safely revalidated; retained for review.'};}
  results.push(result);
  // Keep historical successful evidence for a failed recheck, allowing repair
  // and subsequent retry without silently demoting or overwriting that file.
  if(!(before?.status==='verified-transfer'&&result.status==='failed'))records.set(row.id,result);
  await save();
 }
 const report={...base,attemptStartedAt,finishedAt:new Date().toISOString(),results,verified:results.filter(r=>r.status==='verified-transfer').length,failed:results.filter(r=>r.status==='failed').length,notAttempted:rows.length-results.length,reused,downloaded,retainedPartials,resumed,resumedBytes,browserDownloads};await saveJSON(dir,reportName,report);return report;
}

// Read-only archive inspection, bound to the reviewed plan and existing verified checkpoint.
/**
 * @typedef {{path: string, bytes: number, crc32: string|null, directory: boolean}} ListedMember
 * @typedef {{id:string, filename:string, stagedName:string, bytes:number, sha256:string, contexts:object[], members?: (ListedMember & {kind:string})[], counts?: Record<string,number>, modelCandidates?: {modelId:string, model:string, group:string|null}[], memberCount?:number, uncompressedBytes?:number, verifiedSupplementArchive?:boolean, archiveMemberCount?:number}} InspectedSource
 * @typedef {{schemaVersion:number,bundle:string,libraryRoot:string,stagingDirectory:string,planHash:string,inspectedAt:string,filesInspected:number,archivesInspected:number,archiveMembers:number,results:InspectedSource[],emptyArchiveSources?:string[],deferredReferences?:{id:string,filename:string,contexts:object[],evidence:unknown}[],issues:string[],coverageVerified:boolean,extractionPerformed:boolean,publicationPerformed:boolean}} InspectionReport
 * @param {Parameters<typeof selectedRows>[0]} plan
 * @param {string} dir
 * @param {{downloadRoot?:string,libraryRoot?:string,sevenZip?:string,verify?:(path:string,ext:string,sevenZip?:string)=>Promise<string>,list?:(path:string,ext:string,sevenZip?:string)=>Promise<ListedMember[]>,deferReference404?:boolean,allowPartial?:boolean,progress?:(row:RecoveryDeliveryRow)=>void,inspectionCache?:Map<string,InspectionReport>|null,archiveValidationCache?:Map<string,string>|null,signal?:AbortSignal,openMember?:any}} [options]
 * @returns {Promise<InspectionReport>}
 */
export async function inspectRecoveryTrial(plan,dir,{downloadRoot,libraryRoot,sevenZip,verify=validateFile,list,deferReference404=false,allowPartial=false,progress=()=>{},inspectionCache=null,archiveValidationCache=null,signal,openMember}={}){
 const roots=await safeTrialRoots(downloadRoot,libraryRoot);const old=await prior(dir,roots,plan);
 if(old.libraryRoot==null)throw Error('Revalidate this older trial through download recovery first.');
 const rows=selectedRows(plan),records=new Map(old.results.map(r=>[r.id,r]));
 const deferredReferences=[],failedSources=[];for(const row of rows){const r=records.get(row.id);if(r?.status==='verified-transfer')continue;const e=deferReference404&&reference404Evidence(row,r);if(await regular(join(dir,stagedName(row))))throw Error('All required transfers must be verified before inspection; unverified final staged file retained.');if(e)deferredReferences.push({id:row.id,filename:row.filename,contexts:row.contexts,evidence:e});else if(allowPartial&&r?.status==='failed')failedSources.push(row.id);else throw Error('All required transfers must be verified before inspection.');}
 const cacheKey=JSON.stringify([dir,planHash(plan),allowPartial,deferReference404,old.results]);
 const cached=inspectionCache?.get(cacheKey);
 if(cached){
  // Revalidate actual archive bytes on every reuse; only the expensive 7-Zip
  // test and listing are reused. Never trust file timestamps alone.
  for(const row of rows){if(failedSources.includes(row.id)||deferredReferences.some(r=>r.id===row.id))continue;await safeDir(dir,roots);const previous=records.get(row.id),p=join(dir,stagedName(row)),st=await regular(p);progress(row);if(!st||st.size!==previous.bytes||await hashFile(p)!==previous.sha256)throw Error('Cached inspection source changed; retained for review.');}
  return structuredClone(cached);
 }
 const {listArchive,describeMembers}=await import('./archive-inspection.mjs');const results=[],emptyArchiveSources=[];
 for(const row of rows){if(deferredReferences.some(r=>r.id===row.id)||failedSources.includes(row.id))continue;progress(row);await safeDir(dir,roots);const record=await reuseVerified(row,records.get(row.id),dir,{sevenZip,verify,archiveValidationCache});const path=join(dir,record.stagedName),ext=extname(path);const archive=['.zip','.rar','.7z'].includes(ext);let detail={};if(archive){let entries;try{const printable=allowPartial&&row.contexts.every(c=>['bundle-archive','category-archive','individual'].includes(c.kind));entries=printable?await (await import('./archive-extraction.mjs')).listExpandedArchive(path,ext,sevenZip,{list:list??listArchive,openMember,signal}):await (list??listArchive)(path,ext,sevenZip);}catch(e){if(!allowPartial||e.message!=='Archive has no files.'||!row.contexts.every(c=>['bundle-archive','category-archive','individual'].includes(c.kind)))throw e;if(await hashFile(path)!==record.sha256)throw Error('Empty archive changed during inspection.');emptyArchiveSources.push(row.id);continue;}const described=describeMembers(entries,row,plan);detail=row.contexts.length===1&&row.contexts[0].kind==='supplement'&&row.contexts[0].asset==='statblocks-archive'&&row.host==='app.lootstudios.com'&&ext==='.zip'?{verifiedSupplementArchive:true,archiveMemberCount:described.memberCount}:described;}
 if(await hashFile(path)!==record.sha256)throw Error('Staged file changed during inspection.');results.push({...record,contexts:row.contexts,...detail});}
 const report={schemaVersion:1,bundle:plan.bundle,libraryRoot:roots.libraryRoot,stagingDirectory:dir,planHash:planHash(plan),inspectedAt:new Date().toISOString(),filesInspected:results.length,archivesInspected:results.filter(r=>r.members).length,archiveMembers:results.reduce((n,r)=>n+(r.memberCount??0),0),results,...(emptyArchiveSources.length?{emptyArchiveSources}:{}),...(deferredReferences.length?{deferredReferences}:{}),issues:plan.issues.filter(x=>!x.includes('No transfer or publication is authorised')),coverageVerified:false,extractionPerformed:false,publicationPerformed:false};
 if(inspectionCache)inspectionCache.set(cacheKey,structuredClone(report));
 return report;
}

export async function extractRecoveryTrial(plan,dir,options={}){
 const inspection=await inspectRecoveryTrial(plan,dir,options);
 const {extractInspectedTrial}=await import('./archive-extraction.mjs');
 return extractInspectedTrial(inspection,options);
}

// Reuse only reports in a real, isolated extraction directory. Reconcile each
// record with a fresh archive listing, then re-hash every extracted file.
export async function findExtractionReports(plan,dir,options={}){
 const roots=await safeTrialRoots(options.downloadRoot,options.libraryRoot);await prior(dir,roots,plan);const matches=[];
 const verified=options.allowPartial?new Set((await prior(dir,roots,plan)).results.filter(r=>r.status==='verified-transfer').map(r=>r.id)):null;
 for(const e of await readdir(dir,{withFileTypes:true})){if(!e.isDirectory()||!/^extracted-[A-Za-z0-9]+$/.test(e.name))continue;const path=join(dir,e.name);try{if(!pathEqual(await realpath(path),path))continue;const doc=await readJSON(join(path,'extraction-report.json'));if(options.allowPartial&&doc?.results?.some(r=>r.kind==='nested archive'&&plan.rows.find(s=>s.id===r.sourceId)?.contexts.every(c=>['bundle-archive','category-archive','individual'].includes(c.kind))))continue;if(doc?.extractionVerified===true&&doc.bundle===plan.bundle&&doc.planHash===planHash(plan)&&doc.extractionDirectory===path&&doc.stagingDirectory===dir&&pathEqual(doc.libraryRoot,roots.libraryRoot)&&doc.publicationPerformed===false&&doc.coverageVerified===false&&(!verified||new Set([...(doc.verifiedSourceIds??doc.results.map(r=>r.sourceId)),...(doc.emptyArchiveSources??[])]).size===verified.size&&[...(doc.verifiedSourceIds??doc.results.map(r=>r.sourceId)),...(doc.emptyArchiveSources??[])].every(id=>verified.has(id))&&doc.results.every(r=>verified.has(r.sourceId))))matches.push({directory:path,files:doc.filesVerified});}catch{}}
 return matches;
}
export async function inspectAndClassifyRecoveryTrial(plan,dir,extractionDirectory,options={}){
 const matches=await findExtractionReports(plan,dir,options);if(!matches.some(m=>m.directory===extractionDirectory))throw Error('No compatible verified extraction report.');
 const inspection=await inspectRecoveryTrial(plan,dir,options),doc=await readJSON(join(extractionDirectory,'extraction-report.json'));if(JSON.stringify([...(inspection.emptyArchiveSources??[])].sort())!==JSON.stringify([...(doc.emptyArchiveSources??[])].sort()))throw Error('Empty archive inspection evidence changed.');
 const {fingerprint}=await import('./archive-extraction.mjs');const {classifyExtracted}=await import('./file-classification.mjs');
 const expected=new Map();for(const r of inspection.results)for(const m of r.members??[{path:r.filename,bytes:r.bytes,crc32:null}])expected.set(JSON.stringify([r.id,m.path]),{source:r,member:m});
 if(!Array.isArray(doc.results)||doc.results.length!==expected.size||doc.filesVerified!==expected.size)throw Error('Extraction report does not match archive member count.');
 const names=new Set();let bytes=0;for(const r of doc.results){const key=JSON.stringify([r.sourceId,r.originalPath]),e=expected.get(key);if(!e||JSON.stringify(r.nestedChain??null)!==JSON.stringify(e.member.nestedChain??null)||(r.leafPath??null)!==(e.member.leafPath??null)||r.sourceFilename!==e.source.filename||r.sourceSHA256!==e.source.sha256||r.bytes!==e.member.bytes||!/^\d{6}\.[a-z0-9]{1,12}$/.test(r.extractedName)||names.has(r.extractedName)||!pathEqual(await realpath(extractionDirectory),extractionDirectory))throw Error('Extraction record does not match verified source.');
 const actual=await (options.planningFingerprint??fingerprint)(join(extractionDirectory,r.extractedName));if(actual.bytes!==r.bytes||actual.sha256!==r.sha256||actual.crc32!==r.crc32||e.member.crc32&&actual.crc32!==e.member.crc32||!e.source.members&&actual.sha256!==e.source.sha256)throw Error('Extracted file changed or failed source verification.');
 expected.delete(key);names.add(r.extractedName);bytes+=r.bytes;options.progress?.({filename:r.originalPath});}
 if(expected.size||bytes!==doc.bytesVerified)throw Error('Extraction report totals differ from source.');
 let result=classifyExtracted(inspection,doc,plan,{routine:options.allowPartial===true,catalogue:options.catalogue??null});if(options.classificationDecisions?.length){const {applyClassificationDecisions}=await import('./manual-classification.mjs');result=applyClassificationDecisions(plan,result,options.classificationDecisions);
 if(options.allowPartial){const {corroborateEmbeddedAssets}=await import('./corroborated-members.mjs');const results=corroborateEmbeddedAssets(result.results,plan,new Map(inspection.results.map(r=>[r.id,r])));if(results.some((r,i)=>r!==result.results[i]))result={...result,results,resolveRedundantMembers:true,classified:results.filter(r=>r.status==='classified').length,reviewCount:results.filter(r=>r.status==='review').length,excluded:results.filter(r=>r.status==='excluded').length};}
}await saveJSON(extractionDirectory,'classification-report.json',result);return {classification:result,inspection};
}
export async function classifyRecoveryTrial(plan,dir,extractionDirectory,options={}){return (await inspectAndClassifyRecoveryTrial(plan,dir,extractionDirectory,options)).classification;}
export async function planRecoveryDestinations(plan,dir,extractionDirectory,record,options={}){
 const report=await classifyRecoveryTrial(plan,dir,extractionDirectory,{...options,catalogue:record});
 const {planFileDestinations}=await import('./file-destinations.mjs');
 const result=planFileDestinations(report,record);await saveJSON(extractionDirectory,'destination-plan.json',result);return result;
}
export async function auditRecoveryDestinations(plan,dir,extractionDirectory,record,options={}){
 const report=await planRecoveryDestinations(plan,dir,extractionDirectory,record,options);
 const {auditFileDestinations}=await import('./coverage-audit.mjs');
 const result=await auditFileDestinations(plan,report,record,options);await saveJSON(extractionDirectory,'coverage-audit.json',result);return result;
}

// Revalidate both separately bound trials before combining their classifications.
export async function integrateRecoveryTrials(plan,baseAudit,baseDir,baseExtraction,recoveryPlan,recoveryDir,recoveryExtraction,record,options={}){
 let base=await classifyRecoveryTrial(plan,baseDir,baseExtraction,{...options,catalogue:record});
 if(options.resolveBase)base=await options.resolveBase(base);
 const recovered=await classifyRecoveryTrial(recoveryPlan,recoveryDir,recoveryExtraction,options);
 const {integrateClassifications}=await import('./recovered-integration.mjs');
 const result=await integrateClassifications(plan,baseAudit,base,recoveryPlan,recovered,record,options);
 await saveJSON(baseExtraction,'integrated-recovery-plan.json',result);
 return result;
}

export async function finalReviewTrial(report,audit,options={}){
 const roots=await safeTrialRoots(options.downloadRoot,options.libraryRoot);await safeDir(report.stagingDirectory,roots);
 const dir=report.extractionDirectory;if(!pathEqual(dirname(dir),report.stagingDirectory)||!/^extracted-[A-Za-z0-9]+$/.test(basename(dir))||!pathEqual(await realpath(dir),dir))throw Error('Unsafe final review directory.');
 const {finalContentReview}=await import('./final-content-review.mjs');let result=await finalContentReview(report,audit,options);if(options.resolveOverlap)result=await options.resolveOverlap(report,result);
 await safeDir(report.stagingDirectory,roots);if(!pathEqual(await realpath(dir),dir))throw Error('Final review directory changed.');await saveJSON(dir,'final-content-review.json',result);return result;
}

// Prepare both outputs from one freshly validated classification, retaining the audit.
export async function prepareRoutineReview(plan,dir,extractionDirectory,record,options={}){
 const destinations=await planRecoveryDestinations(plan,dir,extractionDirectory,record,options);
 const {auditFileDestinations}=await import('./coverage-audit.mjs');
 const audit=await auditFileDestinations(plan,destinations,record,options);
 await saveJSON(extractionDirectory,'coverage-audit.json',audit);
 return {destinations,audit};
}
