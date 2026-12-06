import {createHash} from 'node:crypto';
import {buildDownloadPlan} from './download-plan.mjs';
import {supplementaryObservation} from './coverage-completion.mjs';
const hash=x=>createHash('sha256').update(JSON.stringify(x)).digest('hex');
// Never merge snapshots, use cached URLs, or substitute a historical plan for
// current supplier evidence. Require two successive ready observations of the
// exact expected plan. A mismatch gets one bounded fresh navigation and retry.
export async function captureReassessmentCatalogue(url,expectedHash,{read,reload,pause,guard=()=>{},attempts=8,interval=800}){
 const observations=[];let latest=null;
 for(let pass=0;pass<2;pass++){
  if(pass){guard();await reload();guard();}
  let previous=null,consecutive=0;
  for(let i=0;i<attempts;i++){
   guard();const raw=await read();guard();
   if(raw?.error&&raw.error!=='Bundle viewer metadata not available yet.')throw Error(raw.error);
   if(raw&&!raw.error){
    const plan=buildDownloadPlan(raw,url),supplementary=supplementaryObservation(raw,plan),planHash=hash(plan),ready=raw.supplementary_observation?.ready===true;
    const signature=hash({plan,supplementary});
    consecutive=ready&&signature===previous?consecutive+1:ready?1:0;previous=ready?signature:null;
    const referenceSources=plan.rows.filter(r=>r.contexts.some(c=>c.kind==='reference')).length;
    observations.push({pass:pass+1,attempt:i+1,ready,planHash,modelCount:plan.modelCount,candidates:plan.rows.length,referenceSources,missingReferenceCandidates:plan.issues.filter(s=>s.startsWith('Reference image candidate unavailable:')).length,...(raw.referenceShapes?{referenceShapes:raw.referenceShapes}:{})});
    latest={plan,supplementary,matched:ready&&consecutive>=2&&planHash===expectedHash,stable:ready&&consecutive>=2,observations};
    if(latest.matched)return latest;
   }else{previous=null;consecutive=0;latest=null;observations.push({pass:pass+1,attempt:i+1,ready:false,metadataUnavailable:true});}
   if(i+1<attempts)await pause(interval);
  }
 }
 if(!latest)throw Error('Bundle viewer metadata unavailable after bounded reassessment capture.');
 return latest;
}
// Report lost source identity and role, without signed URLs or file contents.
export function catalogueChangeDetails(plan,baseline,assessment){
 const prior=baseline.outstanding?.coverage?.rows??[];
 const removed=assessment.noLongerAdvertised.map(id=>{
  const contexts=prior.filter(r=>r.id===id),files=baseline.files.filter(f=>f.sourceId===id);
  return {id,filename:contexts[0]?.filename??null,kinds:[...new Set([...contexts.map(r=>r.context?.kind),...files.map(f=>f.role==='print'?'print':f.role)].filter(Boolean))],permanentFiles:files.length};
 });
 const previousReferenceIds=new Set(prior.filter(r=>r.context?.kind==='reference').map(r=>r.id));
 const currentReferenceSources=plan.rows.filter(r=>r.contexts.some(c=>c.kind==='reference')).length;
 return {added:assessment.added.length,removed:removed.length,previousReferenceSources:previousReferenceIds.size,currentReferenceSources,removedReferenceSources:removed.filter(r=>r.kinds.includes('reference')).length,removedPermanentFiles:removed.reduce((n,r)=>n+r.permanentFiles,0),removedSources:removed,missingReferenceCandidates:plan.issues.filter(s=>s.startsWith('Reference image candidate unavailable:'))};
}
