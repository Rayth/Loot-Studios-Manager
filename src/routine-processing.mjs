import {isAccountedExclusion,isVerifiedEmptyMember} from './organisation-policy.mjs';
import {deferredReferenceTransfers} from './reference-defer.mjs';
import {createHash} from 'node:crypto';
const hash=plan=>createHash('sha256').update(JSON.stringify(plan)).digest('hex');
// One reviewed queue item only. All filesystem operations are the existing
// staging primitives, with fresh queue guards at every phase boundary.
export function canRecoverRoutine(destinations,/** @type {{allowOptionalReview?:boolean,plan?:{bundle:string,rows:{id:string,filename:string,selection:string}[]}|null}} */ {allowOptionalReview=false,plan=null}={}){
 const rows=destinations.results;
 if(!Array.isArray(rows)||rows.length!==destinations.filesVerified)return false;
 const accounted=r=>r.destinationStatus==='planned'&&r.status==='classified'||isAccountedExclusion(r,rows);
 if(!allowOptionalReview)return rows.every(accounted);
 // In routine partial mode an unresolved member is not an authority to
 // publish, but it cannot prevent fetching other independently audited
 // official fallbacks. All extracted identities remain bound to the base
 // plan. MissingVariantPlan independently validates the exact target scope.
 if(!plan||destinations.bundle!==plan.bundle||destinations.planHash!==hash(plan)||destinations.coverageVerified!==false||destinations.publicationPerformed!==false)return false;
 const sources=new Map(plan.rows.filter(s=>s.selection==='selected').map(s=>[s.id,s]));
 const seen=new Set();
 return rows.every(r=>{
  const key=r.fileKey??r.extractedName,source=sources.get(r.sourceId);
  if(!key||seen.has(key)||!source||source.filename!==r.sourceFilename||!Number.isSafeInteger(r.bytes)||!(r.bytes>0&&/^[a-f0-9]{64}$/.test(r.sha256??'')||isVerifiedEmptyMember(r)))return false;
  seen.add(key);return accounted(r)||r.destinationStatus==='review';
 });
}
export async function runRoutineReview(plan,transfer,{signal,guard,findExtractions,extract,prepare,review,recover,compare,allowPartial=false,progress=()=>{}}){
 const report={schemaVersion:1,bundle:plan.bundle,planHash:hash(plan),stagingDirectory:transfer.stagingDirectory,plan,transfers:transfer,extraction:null,destinations:null,audit:null,finalReview:null,stage:'transfer',status:'held',coverageVerified:false,publicationPerformed:false,managementUpdated:false,cleanupPerformed:false};
 const timing=[];report.reviewTiming=timing;const boundary=async stage=>{timing.push({stage,at:new Date().toISOString()});report.stage=stage;if(signal?.aborted)throw Error('Stop requested; verified staging retained.');await guard();if(signal?.aborted)throw Error('Stop requested; verified staging retained.');progress(stage);};
 try{
  const deferred=transfer.failed?deferredReferenceTransfers(plan,transfer):null;
  if(transfer.bundle!==plan.bundle||transfer.planHash!==report.planHash||transfer.publicationPerformed!==false||transfer.coverageVerified!==false||transfer.selected!==plan.rows.filter(r=>r.selection==='selected').length||!transfer.selected||((transfer.verified!==transfer.selected||transfer.failed!==0)&&!deferred?.length&&!(allowPartial&&transfer.verified>0&&Array.isArray(transfer.results)&&transfer.results.length===transfer.selected&&transfer.results.every(r=>['verified-transfer','failed'].includes(r.status))))||transfer.notAttempted!==0)throw Error('Initial transfers incomplete or incompatible; staging retained.'+(Array.isArray(transfer.results)?' '+transfer.results.filter(r=>r.status==='failed').slice(0,5).map(r=>r.filename+': '+(r.reason??'failed verification')).join('; '):''));
  if(deferred?.length)report.deferredReferences=deferred;
  await boundary('extraction-selection');const dirs=await findExtractions(transfer.stagingDirectory);if(dirs.length>1)throw Error('Multiple existing extractions; select manually using the individual review workflow.');
  await boundary('extraction');report.extraction=dirs.length?{extractionDirectory:dirs[0].directory,reused:true}:await extract(transfer.stagingDirectory);
  await boundary('destination-and-coverage');let prepared=await prepare(transfer.stagingDirectory,report.extraction.extractionDirectory);report.destinations=prepared.destinations;report.audit=prepared.audit;
  // Diagnostic comparison is a separate child trial. Its content must not
  // silently become part of the publication plan or relax classification gates.
  if(compare&&prepared.destinations.reviewCount>0){
   await boundary('classification-comparison');let compared;try{compared=await compare(prepared,boundary);}catch(e){if(!allowPartial||signal?.aborted)throw e;await guard();compared={evidence:{status:'comparison-retained',blocked:true,error:String(e.message??e).replace(/https?:\/\/[^\s]+/g,'[URL redacted]')}};}
   report.classificationComparison=compared?.evidence??compared;
   if(compared?.prepared){const next=compared.prepared;const d=next.destinations,a=next.audit;
    if(!d||!a||d.bundle!==plan.bundle||d.planHash!==report.planHash||d.libraryRoot!==prepared.destinations.libraryRoot||d.stagingDirectory!==prepared.destinations.stagingDirectory||d.extractionDirectory!==prepared.destinations.extractionDirectory||d.filesVerified!==prepared.destinations.filesVerified||a.bundle!==d.bundle||a.planHash!==d.planHash||a.reviewCount!==d.reviewCount||a.planned!==d.planned||d.publicationPerformed!==false||a.publicationPerformed!==false)throw Error('Incompatible resolved comparison destinations.');
    prepared=next;report.destinations=d;report.audit=a;
   }
   if(report.classificationComparison?.blocked&&!allowPartial)throw Error('Classification comparison could not be safely completed; staging retained. '+(report.classificationComparison.error??''));
  }
  // Partial routine recovery fetches audited independent candidates; unresolved
  // members remain in the base evidence and cannot be published by this stage.
  if(recover&&(prepared.audit.coverage?.fallbackCandidates?.length||allowPartial&&prepared.audit.coverage?.alternativeRecoveryScopes?.length)&&canRecoverRoutine(prepared.destinations,{allowOptionalReview:allowPartial,plan})){
   await boundary('missing-variant-recovery');let recovered;try{recovered=await recover(prepared,boundary);}catch(e){if(!allowPartial||signal?.aborted)throw e;await guard();recovered={evidence:{status:'recovery-retained',error:String(e.message??e).replace(/https?:\/\/[^\s]+/g,'[URL redacted]')}};}
   report.recovery=recovered.evidence;
   if(recovered.integrated){prepared=recovered.integrated;report.destinations=prepared.destinations;report.audit=prepared.audit;}
  }
  await boundary('final-review');report.finalReview=await review(prepared.destinations,prepared.audit);
  await boundary('review-complete');
  const final=report.finalReview;const reasons=[];if(final.reviewCount||(prepared.destinations.excluded??0)>(prepared.destinations.results??[]).filter(r=>isAccountedExclusion(r,prepared.destinations.results)).length)reasons.push('Classification review or excluded content requires examination.');if(final.coverage.fallbackCandidates.length)reasons.push('Missing variant recovery required.');if(final.dependencyCounts.unverified)reasons.push('Unresolved slicer dependencies.');if(!final.libraryComparison.complete||final.libraryComparison.matches.length)reasons.push('Existing library comparison requires review.');if(Object.entries(final.existingDestinationCounts).some(([k,v])=>!['absent','identical'].includes(k)&&v>0))reasons.push('Destination conflicts require review.');
  if(final.coverage.untestedAlternatives?.length)reasons.push('Alternative archives remain untested.');if(final.coverage.counts?.['downloaded-needs-review']||final.coverage.counts?.['missing-or-unclassified'])reasons.push('Unresolved individual, reference or supplementary content.');if(deferred?.length)reasons.push(`${deferred.length} official reference PNG(s) returned repeated HTTP 404; deferred for recovery, not declared permanently unavailable.`);if(final.crossBundle?.required&&!final.crossBundle.complete)reasons.push('Cross-bundle review outstanding.');if(final.issues?.some(x=>x.includes('Confirm supplementary content')))reasons.push('Supplementary content availability requires confirmation.');
  report.reviewReasons=reasons;report.status=reasons.length?'review-required':'staged-review-ready';
 }catch(e){report.status=signal?.aborted?'stopped':'held';report.error=String(e.message||e).replace(/(https?:\/\/[^\s?#]+)[?#][^\s]*/g,'$1 [redacted]');}
 timing.push({stage:'review-return',at:new Date().toISOString()});return report;
}
