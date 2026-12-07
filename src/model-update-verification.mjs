import {createHash} from 'node:crypto';
import {reference404Evidence} from './reference-defer.mjs';
import {validNonApplicableReceipt} from './supplier-observations.mjs';
import {isWindowsMetadataPath} from './organisation-policy.mjs';
const hash=p=>createHash('sha256').update(JSON.stringify(p)).digest('hex');
const modelKinds=new Set(['individual','category-archive','bundle-archive']);
const identity=r=>r.supplierModelId??r.modelId;
const refIds=r=>new Set([identity(r),...(r.referenceModelIds??[])].filter(Boolean));
const fp=r=>Number.isSafeInteger(r.bytes)&&r.bytes>0&&/^[a-f0-9]{64}$/.test(r.sha256??'');
export function modelUpdateScope(plan,baseline){
 if(plan.bundle!==baseline.bundle||!Array.isArray(baseline.files)||!Array.isArray(plan.rows))throw Error('Verified bundle baseline required.');
 const print=[],references=[],skipped=[],supplementary=[];
 const prior=baseline.outstanding?.completion?.sources??[],images=new Set(baseline.files.filter(f=>f.role==='reference').flatMap(f=>[...refIds(f)]));
 for(const r of plan.rows){
  if(r.contexts.some(c=>modelKinds.has(c.kind))){
   const receipt=prior.find(s=>s.id===r.id&&s.status==='non-applicable-empty-aggregate');
   if(receipt&&hash(plan)===baseline.planHash&&validNonApplicableReceipt(receipt,plan.bundle,baseline.planHash,baseline.files)){skipped.push({id:r.id,reason:'verified non-applicable variant'});continue;}
   print.push(r.id);
  }else if(r.contexts.every(c=>c.kind==='reference')){
   if(r.contexts.some(c=>!c.modelId||!images.has(c.modelId)))references.push(r.id);else skipped.push({id:r.id,reason:'official reference already retained'});
  }else{supplementary.push(r.id);skipped.push({id:r.id,reason:'not a printable model or missing reference'});}
 }
 return {print,references,supplementary,skipped,ids:[...print,...references]};
}
export function compareModelUpdate(plan,baseline,scope,members,transfers){
 const modelFiles=baseline.files.filter(f=>f.role==='print'),seen=new Set(),issues=[],newMembers=[],matches=[];
 const printIds=new Set(scope.print),refSources=new Set(scope.references),knownExceptions=new Set((baseline.outstanding?.completion?.sources??[]).filter(s=>s.status==='unavailable-reference-exception').map(s=>s.id));
 const deferred=[];
 for(const id of scope.ids){const t=transfers.filter(x=>x.id===id);if(t.length!==1){issues.push('Missing or ambiguous transfer: '+id);continue;}if(t[0].status==='verified-transfer'){if(!members.some(m=>m.sourceId===id&&fp(m)&&!isWindowsMetadataPath(m.originalPath)))issues.push('No verified content: '+id);continue;}if(refSources.has(id)&&knownExceptions.has(id)&&reference404Evidence(plan.rows.find(r=>r.id===id),t[0])){deferred.push(id);continue;}issues.push('Unverified transfer: '+id);}
 const compatible=(f,m)=>fp(f)&&fp(m)&&f.role===m.role&&identity(f)===identity(m)&&f.material===m.material&&f.scale===m.scale&&f.variant===m.variant&&(f.modelVariation??null)===(m.modelVariation??null)&&f.bytes===m.bytes&&f.sha256===m.sha256;
 for(const m of members){if(isWindowsMetadataPath(m.originalPath)&&m.role==='windows-metadata')continue;if(!fp(m)||m.status!=='classified'||!['print','reference'].includes(m.role)||!(m.role==='print'?printIds:refSources).has(m.sourceId)){issues.push('Unresolved archive member: '+m.originalPath);continue;}
  const found=baseline.files.filter(f=>compatible(f,m));if(found.length){for(const f of found)seen.add(f.path);matches.push({sourceId:m.sourceId,originalPath:m.originalPath,paths:found.map(f=>f.path),sha256:m.sha256});}else newMembers.push(m);
 }
 const unobserved=modelFiles.filter(f=>!seen.has(f.path));
 if(!modelFiles.length||!scope.print.length)issues.push('Printable model scope is not established.');
 const catalogueChanged=hash(plan)!==baseline.planHash;
 return {status:issues.length||newMembers.length||unobserved.length||catalogueChanged?'needs-review':'unchanged',catalogueChanged,modelFilesVerified:modelFiles.length,matchedPermanentFiles:seen.size,matchedMembers:matches.length,matches,newMembers,unobserved,issues,deferred,modelSources:scope.print.length,referenceSources:scope.references.length};
}
