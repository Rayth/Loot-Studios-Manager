import {fullyAccounted,isAccountedExclusion} from './organisation-policy.mjs';
import {blockingMissingCoverage} from './reference-defer.mjs';
// Controlled handoff from fresh, in-process routine review to the existing
// publication, management and cleanup primitives. Completion requires proof.
export async function finishRoutineReview(report,{signal,guardPending,guardRecorded,prepare,approve,authorization,publish,record,previewManagement,applyManagement,prepareCleanup,applyCleanup,progress=()=>{}}){
 const result={...report,publication:null,managementRecord:null,managementTransaction:null,cleanup:null,bundleCompleted:false};
 const timing=[];result.commitTiming=timing;const boundary=async(stage,guard)=>{timing.push({stage,at:new Date().toISOString()});result.stage=stage;if(signal?.aborted)throw Error('Stop requested; use retained receipts to resume any unfinished stage.');await guard();if(signal?.aborted)throw Error('Stop requested; use retained receipts to resume any unfinished stage.');progress(stage);};
 const confirm=async(kind,plan,guard)=>{
  if(authorization){
   // In-memory authorization originates from a controlled single-bundle or queue launch,
   // never from a renderer-provided plan or a saved blanket permission.
   const token=kind==='management'?plan?.previewSHA256:plan?.approvalToken;
   if(!plan||plan.bundle!==authorization.bundle||plan.libraryRoot!==authorization.libraryRoot||! /^[a-f0-9]{64}$/.test(token??'')||
      (kind==='publication'&&(plan.planHash!==authorization.planHash||plan.bundlePath!==authorization.bundlePath||plan.downloadRoot!==authorization.downloadRoot))||
      (kind==='management'&&(plan.bundlePath!==authorization.bundlePath||plan.recordSHA256!==result.managementRecord?.recordSHA256))||
      (kind==='cleanup'&&(plan.downloadRoot!==authorization.downloadRoot||plan.recordSHA256!==result.managementRecord?.recordSHA256||plan.transactionId!==result.managementTransaction?.transactionId)))throw Error('Automatic routine authorization scope mismatch: '+kind);
  }else if(typeof approve!=='function'||!await approve(kind,plan)){result.status='approval-declined';return false;}
  await boundary(kind,guard);return true;
 };
 const fail=(msg)=>{throw Error(msg);};
 const bound=(r,flag)=>{if(!r||r.bundle!==report.bundle||r[flag]!==true||r.filesVerified!==expectedFiles||r.bytesVerified!==total||r.coverageVerified!==complete||r.bundleCompleted!==(['transactionVerified','cleanupVerified'].includes(flag)&&complete))fail('Incompatible '+flag+' receipt; inspect durable records before continuing.');};
 let total,complete=false,expectedFiles=report.destinations?.planned;
 try{
  // The publication primitive independently checks every file and all review gates.
  if(report.stage!=='review-complete'||!['review-required','staged-review-ready'].includes(report.status)||report.coverageVerified!==false||report.publicationPerformed!==false||report.managementUpdated!==false||report.cleanupPerformed!==false)return result;
  const d=report.destinations,f=report.finalReview;
  if(!d||!f||d.bundle!==report.bundle||f.bundle!==report.bundle||d.planHash!==report.planHash||f.planHash!==report.planHash||!fullyAccounted(d)||!d.planned||f.filesVerified!==d.filesVerified||f.planned!==d.planned||f.reviewCount!==0||f.completion?.policy!=='routine-v2'&&f.coverage?.fallbackCandidates?.length||f.dependencyCounts?.unverified!==0||!f.libraryComparison?.complete||f.libraryComparison.matches?.length||f.crossBundle?.candidates?.length||f.completion?.policy!=='routine-v2'&&(blockingMissingCoverage(f.coverage)||f.coverage?.counts?.['downloaded-needs-review'])||Object.entries(f.existingDestinationCounts??{}).some(([k,v])=>!['absent','identical'].includes(k)&&v>0))return result;
  if(authorization){
   if(!['confirmed-single-bundle','confirmed-queue-item'].includes(authorization.mode)||authorization.bundle!==report.bundle||authorization.planHash!==report.planHash||authorization.libraryRoot!==d.libraryRoot||authorization.bundlePath!==d.bundlePath||!authorization.downloadRoot)fail('Automatic routine authorization does not match reviewed bundle.');
   result.completionAuthorization={mode:authorization.mode,bundle:authorization.bundle,planHash:authorization.planHash,libraryRoot:authorization.libraryRoot,bundlePath:authorization.bundlePath,downloadRoot:authorization.downloadRoot};
  }
  total=d.results.filter(r=>!isAccountedExclusion(r,d.results)).reduce((n,r)=>n+r.bytes,0);if(!Number.isSafeInteger(total)||total<1)fail('Invalid reviewed byte count.');
  await boundary('publication-preview',guardPending);const p=await prepare(d,f);complete=p.coverageVerified===true;if(p.routineReplay){expectedFiles=p.rows.length;total=p.rows.reduce((n,r)=>n+r.bytes,0);}
  if(!await confirm('publication',p,guardPending))return result;
  result.publication=await publish(p);bound(result.publication,'publicationVerified');result.publicationPerformed=true;
  await boundary('publication-record',guardPending);result.managementRecord=await record(result.publication);bound(result.managementRecord,'managementRecordVerified');
  await boundary('management-preview',guardPending);const m=await previewManagement(result.managementRecord);
  if(!await confirm('management',m,guardPending))return result;
  result.managementTransaction=await applyManagement(result.managementRecord,m);bound(result.managementTransaction,'transactionVerified');if(result.managementTransaction.inventoryUpdated!==true||result.managementTransaction.queueUpdated!==true||result.managementTransaction.manifestWritten!==true||result.managementTransaction.recoveryRegisterUpdated!==true||result.managementTransaction.recordSHA256!==result.managementRecord.recordSHA256)fail('Management transaction incomplete or mismatched.');result.managementUpdated=true;
  await boundary('cleanup-preview',guardRecorded);const c=await prepareCleanup(result.managementRecord);
  if(!await confirm('cleanup',c,guardRecorded))return result;
  result.cleanup=await applyCleanup(result.managementRecord,c);bound(result.cleanup,'cleanupVerified');if(result.cleanup.cleanupPerformed!==true||result.cleanup.recoveryBaselineVerified!==true||result.cleanup.recordSHA256!==result.managementRecord.recordSHA256||result.cleanup.transactionId!==result.managementTransaction.transactionId)fail('Cleanup receipt mismatch.');result.cleanupPerformed=true;
  result.stage='routine-finished';result.status=complete?'completed':result.managementTransaction.coverageReviewRequired?'needs-review':'partially-completed';result.coverageVerified=complete;result.bundleCompleted=complete;if(complete)result.reviewReasons=[];
 }catch(e){result.status=signal?.aborted?'stopped':'held';result.error=String(e.message||e).replace(/(https?:\/\/[^\s?#]+)[?#][^\s]*/g,'$1 [redacted]');}
 timing.push({stage:'commit-return',at:new Date().toISOString()});return result;
}
