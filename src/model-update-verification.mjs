import {createHash} from 'node:crypto';
import {reference404Evidence} from './reference-defer.mjs';
import {validNonApplicableReceipt} from './supplier-observations.mjs';
import {isMetadataExclusion,isWindowsMetadataPath,explicitScaleLabels,statueTitle} from './organisation-policy.mjs';
import {auditCandidates} from './coverage-audit.mjs';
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
  }else if(r.contexts.length===1&&r.contexts[0].kind==='supplement'&&r.contexts[0].asset==='bundle-cover'){if(!baseline.files.some(f=>f.role==='supplement'&&f.modelId==='@bundle-cover'))references.push(r.id);else skipped.push({id:r.id,reason:'official bundle cover already retained'});
  }else{supplementary.push(r.id);skipped.push({id:r.id,reason:'not a printable model or missing reference'});}
 }
 // Use the normal planner's selected All deliveries first. If the supplier
 // offers no All package, use its selected print routes instead.
 const available=plan.rows.filter(r=>print.includes(r.id));
 const selected=available.filter(r=>r.selection==='selected');
 const aggregate=selected.filter(r=>r.contexts.some(c=>modelKinds.has(c.kind)&&c.variant==='Aggregate'&&c.field==='all'));
 const first=(aggregate.length?aggregate:selected.length?selected:available.filter(r=>r.contexts.some(c=>modelKinds.has(c.kind)&&c.variant==='Aggregate'))).map(r=>r.id);
 // An older/aggregate-only plan can lack explicit selections; fail closed
 // rather than silently conclude that no printable content exists.
 const primary=first.length?first:available.map(r=>r.id);
 return {print:primary,references,supplementary,skipped,ids:[...primary,...references],availablePrint:print};
}
const compatible=(f,m)=>fp(f)&&fp(m)&&f.role===m.role&&identity(f)===identity(m)&&f.material===m.material&&f.scale===m.scale&&f.variant===m.variant&&(f.modelVariation??null)===(m.modelVariation??null)&&f.bytes===m.bytes&&f.sha256===m.sha256;
function variantMatches(c,f){if(c.field==='slicer')return ['Lychee','Lychee Lite','Chitubox','3MF'].includes(f.variant)&&(c.variant==='Slicer (review)'||c.variant==='Presupported'||c.variant===f.variant);if(c.variant==='Aggregate')return c.field==='all';if(c.variant==='Presupported')return ['Presupported','Presupported Solid','Presupported Hollow'].includes(f.variant);return c.variant===f.variant;}
function contextMatches(c,r,f){if(f.role!=='print'||c.material!==f.material||!variantMatches(c,f))return false;if(c.scale!==f.scale){if(c.scale!=null)return false;const labels=explicitScaleLabels(r.filename);if(!(c.kind==='individual'&&f.scale==='Statue'&&statueTitle(c.model))&&!(labels.length===1&&labels[0]===f.scale))return false;}return c.kind==='individual'?c.modelId===identity(f):c.kind==='category-archive'?!!c.group&&c.group===f.group:c.kind==='bundle-archive';}
// Only target missing permanent members and genuinely uncovered catalogue
// contexts. A matching variant alone is not proof that all its components
// match: the hash comparison drives targeted component recovery too.
export function modelUpdateFallbackIds(plan,baseline,scope,members){
 const tried=new Set(scope.ids),eligible=new Set(scope.availablePrint??scope.print),remaining=plan.rows.filter(r=>eligible.has(r.id)&&!tried.has(r.id)),classified=members.filter(m=>m.status==='classified'&&fp(m)&&m.role==='print'),ids=new Set();
 const coverage=auditCandidates({...plan,rows:plan.rows.map(r=>({...r,proposedCoverage:r.proposedCoverage??[]}))},{bundle:plan.bundle,results:classified});
 for(const row of coverage.rows){if(row.context.kind!=='individual'||!['fallback-needed','downloaded-needs-review'].includes(row.status))continue;if(remaining.some(r=>r.id===row.id))ids.add(row.id);}
 // Selected non-bulk deliveries may include an otherwise unrepresented
 // model/scale or group. Never skip those merely because some All exists.
 for(const r of remaining.filter(r=>r.selection==='selected'))if(!r.contexts.some(c=>modelKinds.has(c.kind)&&classified.some(m=>contextMatches(c,r,m))))ids.add(r.id);
 for(const f of baseline.files.filter(f=>f.role==='print'&&!classified.some(m=>compatible(f,m)))){
  const matching=remaining.filter(r=>r.contexts.some(c=>modelKinds.has(c.kind)&&contextMatches(c,r,f)));
  const own=matching.find(r=>r.id===f.sourceId),individual=matching.filter(r=>r.contexts.some(c=>c.kind==='individual'&&contextMatches(c,r,f)));
  if(own&&individual.includes(own))ids.add(own.id);else if(individual.length)for(const r of individual)ids.add(r.id);else if(own)ids.add(own.id);else for(const r of matching.filter(r=>r.contexts.some(c=>c.kind==='category-archive'&&c.variant!=='Aggregate'&&contextMatches(c,r,f))))ids.add(r.id);
 }
 return plan.rows.filter(r=>ids.has(r.id)).map(r=>r.id);
}
export function expandModelUpdateScope(scope,ids){const print=[...new Set([...scope.print,...ids])];return {...scope,print,ids:[...print,...scope.references]};}
export function compareModelUpdate(plan,baseline,scope,members,transfers){
 const modelFiles=baseline.files.filter(f=>f.role==='print'),seen=new Set(),issues=[],newMembers=[],matches=[];
 const printIds=new Set(scope.print),refSources=new Set(scope.references),knownExceptions=new Set((baseline.outstanding?.completion?.sources??[]).filter(s=>s.status==='unavailable-reference-exception').map(s=>s.id));
 const deferred=[];
 for(const r of baseline.outstanding?.completion?.optionalRecovery??[])if(r.id)knownExceptions.add(r.id);
 for(const id of scope.ids){const t=transfers.filter(x=>x.id===id);if(t.length!==1){issues.push('Missing or ambiguous transfer: '+id);continue;}if(t[0].status==='verified-transfer'){if(!members.some(m=>m.sourceId===id&&fp(m)&&!isWindowsMetadataPath(m.originalPath)))issues.push('No verified content: '+id);continue;}if(refSources.has(id)&&knownExceptions.has(id)&&reference404Evidence(plan.rows.find(r=>r.id===id),t[0])){deferred.push(id);continue;}issues.push('Unverified transfer: '+id);}
 for(const m of members){if(isWindowsMetadataPath(m.originalPath)&&m.role==='windows-metadata'||isMetadataExclusion({...m,destinationStatus:'excluded'}))continue;if(!fp(m)||m.status!=='classified'||!((m.role==='print'&&printIds.has(m.sourceId))||(m.role==='reference'&&(refSources.has(m.sourceId)||printIds.has(m.sourceId)))||(m.role==='supplement'&&(m.modelId==='@bundle-cover'&&refSources.has(m.sourceId)||m.modelId==='@bundle-supplement'&&printIds.has(m.sourceId)&&m.evidence?.some(e=>/Official embedded model printing|Byte-identical embedded copy/.test(e)))))){issues.push('Unresolved archive member: '+m.originalPath);continue;}
  const found=baseline.files.filter(f=>compatible(f,m));if(found.length){for(const f of found)seen.add(f.path);matches.push({sourceId:m.sourceId,originalPath:m.originalPath,paths:found.map(f=>f.path),sha256:m.sha256});}else newMembers.push(m);
 }
 const unobserved=modelFiles.filter(f=>!seen.has(f.path));
 if(!modelFiles.length||!scope.print.length)issues.push('Printable model scope is not established.');
 const coverage=auditCandidates({...plan,rows:plan.rows.map(r=>({...r,proposedCoverage:r.proposedCoverage??[]}))},{bundle:plan.bundle,results:members.filter(m=>m.status==='classified'&&fp(m))});
 for(const r of coverage.rows.filter(r=>r.context.kind==='individual'&&!['direct-evidence','bulk-variant-present'].includes(r.status)))issues.push('Unverified advertised model variant: '+r.filename);
 const catalogueChanged=hash(plan)!==baseline.planHash;
 return {status:issues.length||newMembers.length||unobserved.length||catalogueChanged?'needs-review':'unchanged',catalogueChanged,modelFilesVerified:modelFiles.length,matchedPermanentFiles:seen.size,matchedMembers:matches.length,matches,newMembers,unobserved,issues,deferred,modelSources:scope.print.length,referenceSources:scope.references.length};
}
