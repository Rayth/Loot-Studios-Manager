// A finite, ordered batch of eligible bundle URLs. Each item is freshly checked
// before any work; never retry a failed item inside the same run.
/**
 * @template {{url:string,state:string}} T
 * @param {{rows:T[]}} report
 * @param {unknown} limit Input is validated before selection.
 * @param {string|null} [selected]
 * @returns {T[]}
 */
export function queueTargets(report,limit,selected=null){
 if(!Number.isSafeInteger(limit)||limit<0)throw Error('Bundle count must be a non-negative whole number (0 = all).');
 if(!report||!Array.isArray(report.rows))throw Error('Queue readiness unavailable.');
 const ready=report.rows.filter(r=>r.state==='ready');
 if(selected!==null){const row=ready.find(r=>r.url===selected);if(!row)throw Error('Selected bundle is not eligible for first-time processing.');return [row];}
 return limit===0?ready:ready.slice(0,limit);
}
export function chooseAutomaticTrial(matches){
 if(matches.length>1||matches.some(r=>r.legacy))throw Error('Multiple or legacy staging trials require manual selection in Advanced Tools.');
 return matches[0]??null;
}
export function batchDisposition(report){
 if(report?.stage==='routine-finished'&&['completed','partially-completed','needs-review'].includes(report.status)&&report.publicationPerformed===true&&report.managementUpdated===true&&report.cleanupPerformed===true&&report.publication?.publicationVerified===true&&report.managementTransaction?.transactionVerified===true&&report.cleanup?.cleanupVerified===true&&report.cleanup?.recoveryBaselineVerified===true)return report.status==='completed'?(report.bundleCompleted===true&&report.coverageVerified===true&&report.managementTransaction.bundleCompleted===true&&report.cleanup.bundleCompleted===true?'completed':'stop'):report.status==='needs-review'?(report.managementTransaction.coverageReviewRequired===true?'needs-review':'stop'):'recorded-recovery';
 // Only a known pre-publication review outcome can be skipped. An exception,
 // stop, or uncertain write/cleanup state halts the queue.
 if(report?.stage==='review-complete'&&['review-required','staged-review-ready'].includes(report.status)&&report.publicationPerformed===false&&report.managementUpdated===false&&report.cleanupPerformed===false&&!report.publication&&!report.managementRecord&&!report.managementTransaction&&!report.cleanup)return 'needs-review';
 return 'stop';
}
export async function runQueue(targets,{fresh,process,checkpoint=async()=>{},waitBoundary=async()=>{},stopped=()=>false,progress=()=>{}}){
 const results=[];let status='finished';
 for(const target of targets){
  if(stopped()){status='stopped';break;}
  try{
   await waitBoundary();if(stopped()){status='stopped';break;}
   const current=await fresh();const row=current.rows.find(r=>r.url===target.url);
   if(row?.state!=='ready'){const entry={url:target.url,title:target.title,status:'no-longer-eligible',reasons:row?.reasons??[]};await checkpoint(entry);results.push(entry);continue;}
   progress({index:results.length+1,total:targets.length,title:target.title,url:target.url});
   const report=await process(row,current.previewSHA256);const disposition=batchDisposition(report);
   const entry={url:target.url,title:target.title,status:disposition,stage:report?.stage??null,error:report?.error??null,reviewReasons:report?.reviewReasons??[],...(report?.supersessions?.length?{supersessions:report.supersessions}:{}),...(report?.supersessionError?{supersessionError:report.supersessionError}:{}),filesVerified:report?.publication?.filesVerified??0,bytesRemoved:(report?.cleanup?.bytesRemoved??0)+(report?.diagnosticCleanup?.bytesRemoved??0),publicationPerformed:report?.publicationPerformed===true,managementUpdated:report?.managementUpdated===true,cleanupPerformed:report?.cleanupPerformed===true,bundleCompleted:report?.bundleCompleted===true};
   const evidencePath=await checkpoint(entry,report);if(evidencePath)entry.evidencePath=evidencePath;results.push(entry);
   if(disposition==='stop'){status=stopped()?'stopped':'blocked';break;}
  }catch(e){results.push({url:target.url,title:target.title,status:'blocked',error:String(e.message||e).replace(/(https?:\/\/[^\s?#]+)[?#][^\s]*/g,'$1 [redacted]')});status=stopped()?'stopped':'blocked';break;}
 }
 return {schemaVersion:1,status,requested:targets.length,attempted:results.length,completed:results.filter(r=>r.status==='completed').length,recordedRecovery:results.filter(r=>r.status==='recorded-recovery').length,needsReview:results.filter(r=>r.status==='needs-review').length,results};
}
