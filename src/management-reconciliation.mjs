import {verifiedCompletion,finalStatus,needsCoverageReview} from './coverage-completion.mjs';
import {createHash} from 'node:crypto';
import {join,extname} from 'node:path';
import {lstat} from 'node:fs/promises';
import {inspectManagementRecord,readLegacyReconciliationInputs} from './publication-records.mjs';
import {bundleUrl} from './supplier-catalogue.mjs';
const sha=x=>createHash('sha256').update(JSON.stringify(x)).digest('hex');
const equal=(a,b)=>process.platform==='win32'&&typeof a==='string'&&typeof b==='string'?a.toLowerCase()===b.toLowerCase():a===b;
const names=['inventory.json','processing-queue.json','missing-content-register.json'];
const unique=(rows,label)=>{if(!Array.isArray(rows))throw Error('Invalid '+label+' array.');const seen=new Set();for(const r of rows){const u=bundleUrl(r.url);if(seen.has(u))throw Error('Duplicate URL in '+label+'.');seen.add(u);}return seen;};
// Generate a deterministic, read-only proposal. Do not fabricate a legacy PS manifest.
export function reconciliationProposal(evidence,inputs,catalogue,output){
 const {record,recordPath,recordSHA256,filesVerified,bytesVerified}=evidence;
 const inv=inputs[names[0]].document,q=inputs[names[1]].document,missing=inputs[names[2]].document;
 unique(inv.bundles,'inventory');unique(q.entries,'queue');unique(missing.recovery_queue,'recovery queue');
 if(q.schema_version!==1||missing.schema_version!==1||!Array.isArray(missing.items))throw Error('Unsupported legacy management schema.');
 const complete=verifiedCompletion(record.approvedPlan?.outstanding?.completion,record.bundle,record.planHash,record.approvedPlan?.rows),status=finalStatus(complete),coverageReview=needsCoverageReview(record.approvedPlan?.outstanding?.completion);
 const url=record.bundle,slug=new URL(url).pathname.split('/')[2];
 if(catalogue.url!==url||catalogue.legacyStatus!=='pending'||catalogue.metadataReviewRequired||record.status!==(complete?'organised-coverage-verified':'organised-pending-coverage')||record.coverageVerified!==complete)throw Error('Pending catalogue record required.');
 const old=inv.bundles.find(r=>bundleUrl(r.url)===url),queued=q.entries.find(r=>bundleUrl(r.url)===url);
 if(!old||!queued||old.status!=='pending'||queued.status!=='pending'||queued.queue_state!=='ready'||(old.queue_state&&old.queue_state!=='ready')||missing.recovery_queue.some(r=>bundleUrl(r.url)===url))throw Error('Legacy inventory and queue are not ready for reconciliation.');
 if(old.id!==slug||queued.id!==slug||old.manifest!==slug+'-manifest.json'||queued.manifest!==old.manifest||['bundle','category','release_date','bundle_path'].some(k=>old[k]!==queued[k])||old.bundle!==catalogue.title||old.category!==catalogue.category||old.release_date!==catalogue.releaseDate||!equal(old.bundle_path,record.bundlePath))throw Error('Legacy identity or destination mismatch.');
 if(inv.bundles.some(r=>r!==old&&(equal(r.bundle_path,old.bundle_path)||r.manifest===old.manifest)))throw Error('Legacy destination or manifest collision.');
 if(missing.items.some(r=>bundleUrl(r.url)===url&&r.recovery_status!=='recovered'))throw Error('Existing unresolved missing-content records require explicit merge review.');
 const rows=record.approvedPlan.rows,unresolved=record.approvedPlan.outstanding;
 if(rows.length!==filesVerified||rows.reduce((n,r)=>n+r.bytes,0)!==bytesVerified||!unresolved?.coverage||!Array.isArray(unresolved.issues))throw Error('Publication provenance or coverage evidence missing.');
 const formats={},variants={},models=new Map();for(const r of rows){const ext=extname(r.proposedPath).toLowerCase();formats[ext]=(formats[ext]??0)+1;models.set(r.modelId,r.model);if(r.role==='print'){if(!['Resin','FDM'].includes(r.material)||!['32 mm','75 mm','Epic Scale','Bust','Statue'].includes(r.scale)||typeof r.variant!=='string')throw Error('Invalid print variant metadata.');const v=((variants[r.material]??={})[r.scale]??=[]);if(!v.includes(r.variant))v.push(r.variant);}}
 const desktopManifest={schemaVersion:1,format:'desktop-publication-manifest',supplier:'loot-studios',bundle:url,bundlePath:record.bundlePath,libraryRoot:record.libraryRoot,publicationRecordPath:recordPath,publicationRecordSHA256:recordSHA256,planHash:record.planHash,status,coverageVerified:complete,bundleCompleted:complete,...(coverageReview?{coverageReviewRequired:true}:{}),filesVerified,bytesVerified,files:rows.map(r=>({fileKey:r.fileKey,sourceId:r.sourceId,sourceSHA256:r.sourceSHA256,originalPath:r.originalPath,modelId:r.modelId,model:r.model,group:r.group,...(r.supplierModelId?{supplierModelId:r.supplierModelId}:{}),...(r.modelVariation?{modelVariation:r.modelVariation}:{}),...(r.referenceModelIds?{referenceModelIds:r.referenceModelIds}:{}),...(r.classificationComparisonEvidence?{classificationComparisonEvidence:r.classificationComparisonEvidence}:{}),...(r.sharedVariationEvidence?{sharedVariationEvidence:r.sharedVariationEvidence}:{}),role:r.role,material:r.material,scale:r.scale,variant:r.variant,path:r.proposedPath,bytes:r.bytes,sha256:r.sha256})),outstanding:unresolved};
 const management=join(record.libraryRoot,'Loot Studios','_Management');const manifestPath=join(management,'Desktop Manager','Manifests',slug+'-manifest.json');
 const metadata={status,queue_state:coverageReview?'coverage-review':status,...(coverageReview?{desktop_coverage_review_required:true}:{}),desktop_manifest:manifestPath,desktop_publication_record:recordPath,desktop_publication_record_sha256:recordSHA256,desktop_recovery_required:!complete&&!coverageReview,coverage_verified:complete};
 const nextInventory={...old,...metadata,models:[...new Set(models.values())],storage_bytes:bytesVerified,formats,available_variants:variants,reference_images:rows.filter(r=>r.role==='reference').map(r=>r.proposedPath),issues:unresolved.completion?.reasons??unresolved.issues};
 const nextQueue={...queued,...metadata};
 // Coverage uncertainty is not evidence of a missing printable asset. Record a recovery task, not fabricated missing items.
 const recoveryEntry=complete||coverageReview?null:{id:slug,bundle:old.bundle,url,release_date:old.release_date,bundle_path:old.bundle_path,status:'partially-completed',desktop_manifest:manifestPath,desktop_publication_record:recordPath,desktop_recovery_required:true,coverage_verified:false,reason:'Complete supplier coverage remains unverified.',coverage:unresolved.coverage,issues:unresolved.issues,...(unresolved.completion?{completion:unresolved.completion}:{})};
 const after={...inv,bundles:inv.bundles.map(r=>r===old?nextInventory:r)},afterQ={...q,entries:q.entries.map(r=>r===queued?nextQueue:r)},afterMissing={...missing,recovery_queue:complete||coverageReview?missing.recovery_queue:[...missing.recovery_queue,recoveryEntry]};
 const documents=[after,afterQ,afterMissing];
 if(output){output.documents=Object.fromEntries(names.map((n,i)=>[n,documents[i]]));output.manifest=desktopManifest;}
 return {schemaVersion:1,bundle:url,libraryRoot:record.libraryRoot,bundlePath:record.bundlePath,recordPath,recordSHA256,filesVerified,bytesVerified,legacyInputs:names.map((name,i)=>({name,sha256:inputs[name].sha256,proposedDocumentSHA256:sha(documents[i])})),inventory:{before:old,after:nextInventory,totalBefore:inv.bundles.length,totalAfter:after.bundles.length},queue:{before:queued,after:nextQueue,totalBefore:q.entries.length,totalAfter:afterQ.entries.length},recovery:{entry:recoveryEntry,before:missing.recovery_queue.length,after:afterMissing.recovery_queue.length,missingItemsBefore:missing.items.length,missingItemsAfter:afterMissing.items.length},manifest:{path:manifestPath,format:desktopManifest.format,sha256:sha(desktopManifest),files:desktopManifest.files.length},legacyManifestPath:join(management,old.manifest),coverageVerified:complete,bundleCompleted:complete,...(coverageReview?{coverageReviewRequired:true}:{}),inventoryUpdated:false,queueUpdated:false,manifestWritten:false,cleanupPerformed:false,previewOnly:true,legacyRecoveryCompatible:false};
}
export async function previewManagementReconciliation(recordPath,options,catalogue){
 const evidence=await inspectManagementRecord(recordPath,options),inputs=await readLegacyReconciliationInputs(options.libraryRoot);const proposal=reconciliationProposal(evidence,inputs,catalogue);
 for(const p of [proposal.legacyManifestPath,proposal.manifest.path]){try{await lstat(p);throw Error('Existing manifest requires review; no overwrite: '+p);}catch(e){if(e.code!=='ENOENT')throw e;}}
 const again=await readLegacyReconciliationInputs(options.libraryRoot);if(names.some(n=>again[n].sha256!==inputs[n].sha256))throw Error('Legacy management inputs changed during preview.');
 return {...proposal,previewSHA256:sha(proposal)};
}
