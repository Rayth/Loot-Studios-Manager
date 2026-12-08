import {approvedSupplementURL} from './bundle-cover-url.mjs';
import {ownerAdvertisedReference,nonApplicableEmptyAggregate,validNonApplicableReceipt} from './supplier-observations.mjs';
import {ownerReferenceExceptions,unresolvedCatalogueIssues} from './owner-reference-exceptions.mjs';
import {createHash} from 'node:crypto';
import {auditCandidates} from './coverage-audit.mjs';
import {coverageReferenceEvidence} from './reference-defer.mjs';
import {isAccountedExclusion,isDuplicateExclusion,isWindowsMetadataPath,explicitScaleLabels,statueTitle} from './organisation-policy.mjs';
const hash=x=>createHash('sha256').update(JSON.stringify(x)).digest('hex');
const fp=r=>Number.isSafeInteger(r.bytes)&&r.bytes>0&&/^[a-f0-9]{64}$/.test(r.sha256??'');
const identity=r=>[r.sourceId,r.originalPath,r.proposedPath??r.path,r.bytes,r.sha256,r.modelId,r.supplierModelId??null,r.material,r.scale,r.variant,r.role];
export const filesHash=rows=>hash(rows.map(identity));
const leaf=p=>p.split('/').at(-1);
// Null-scale group aggregates must have explicit member labels or an
// independently matched named placement. Never let a null-scale bundle-wide
// context act as a wildcard for arbitrary models or print variants.
function aggregateScale(c,r,member){if(c.scale)return c.scale===r.scale;if(c.scale===null&&r.scale===null)return !explicitScaleLabels(member.originalPath).length;if(c.kind!=='category-archive'||!c.group||c.group!==r.group)return false;const labels=explicitScaleLabels(member.originalPath);if(r.scale==='Statue')return !labels.length&&/(?:^|[\s_/-])statue(?:[\s_/-]|\.|$)/i.test(member.originalPath);if(r.scale==='Bust')return /(?:^|[\s_/-])bust(?:[\s_/-]|\.|$)/i.test(member.originalPath);return labels.length===1&&labels[0]===r.scale;}
const matches=(c,r,source,member)=>c.kind==='individual'?r.role==='print'&&(r.supplierModelId??r.modelId)===c.modelId&&r.material===c.material&&(c.scale?r.scale===c.scale:r.scale===null&&!explicitScaleLabels(source.filename).length&&!explicitScaleLabels(member.originalPath).length?true:statueTitle(c.model)?r.scale==='Statue':explicitScaleLabels(source.filename).length===1&&explicitScaleLabels(source.filename)[0]===r.scale&&explicitScaleLabels(member.originalPath).length===1&&explicitScaleLabels(member.originalPath)[0]===r.scale)&&(c.variant==='Aggregate'?c.field==='all'&&['Unsupported','Presupported','Presupported Solid','Presupported Hollow','Ready to Slice','Lychee','Chitubox','3MF'].includes(r.variant):c.variant==='Presupported'?['Presupported','Presupported Solid','Presupported Hollow'].includes(r.variant):c.variant==='Slicer (review)'?['Lychee','Chitubox'].includes(r.variant):r.variant===c.variant):['bundle-archive','category-archive'].includes(c.kind)?r.role==='print'&&!!c.material&&c.material===r.material&&aggregateScale(c,r,member)&&(c.kind==='bundle-archive'||c.group===r.group)&&(c.variant==='Aggregate'||c.variant===r.variant||c.variant==='Presupported'&&['Presupported Solid','Presupported Hollow','Presupported'].includes(r.variant)):false;
// Catalogue completeness is not byte equivalence with every alternative delivery.
// Recompute coverage from freshly verified, planned placements and accounted
// redundant members. A fallback must match the original selected bulk scope.
function catalogueAudit(plan,dest){return auditCandidates(plan,{...dest,results:dest.results.filter(r=>fp(r)&&(r.destinationStatus==='planned'||isDuplicateExclusion(r,dest.results)))}).rows;}
function catalogueCovered(source,audit){
 if(source.selection==='selected'||!source.contexts.length||source.contexts.some(c=>!['individual','category-archive','bundle-archive'].includes(c.kind)))return null;
 const individual=audit.filter(r=>r.context.kind==='individual');
 const covered=r=>['direct-evidence','bulk-variant-present'].includes(r.status)&&r.matchingFiles.length>0&&r.matchingFiles.every(k=>typeof k==='string'&&k.length>0);
 const groups=source.contexts.filter(c=>c.kind==='category-archive'&&c.group);
 const required=[];
 for(const c of source.contexts){
  if(c.kind==='individual'){
   const rows=individual.filter(r=>r.id===source.id&&JSON.stringify(r.context)===JSON.stringify(c));
   if(rows.length!==1||!rows.every(covered))return null;required.push(...rows);continue;
  }
  const groupScope=individual.filter(r=>r.context.group===c.group);
  const mixed=c.kind==='category-archive'&&!!c.group&&!c.material&&!!c.scale&&groupScope.length>0&&groupScope.every(r=>['Resin','FDM'].includes(r.context.material)&&r.context.scale&&r.context.variant&&!r.context.variant.includes('(review)'))&&new Set(groupScope.map(r=>r.context.material)).size>1;
  if((!c.material&&!mixed)||!c.variant||c.variant.includes('(review)'))return null;
  // Some category aggregate URLs also appear in the bundle-wide controls
  // without a scale. Use their explicit named group scope, not a wildcard.
  if(c.kind==='bundle-archive'&&!c.scale){if(!groups.some(g=>g.material===c.material&&g.variant===c.variant&&g.scale===c.scale))return null;continue;}
  if(c.kind==='category-archive'&&!c.group)return null;
  const scope=individual.filter(r=>{const x=r.context;return (mixed||x.material===c.material)&&(c.kind==='bundle-archive'||x.group===c.group)&&(c.scale===null||c.scale===x.scale||(x.scale===null&&((statueTitle(x.model)&&c.scale==='Statue')||explicitScaleLabels(r.filename).length===1&&explicitScaleLabels(r.filename)[0]===c.scale)))&&(c.variant==='Aggregate'||c.variant===x.variant);});
  if(!scope.length||!scope.every(covered))return null;required.push(...scope);
 }
 const contexts=[...new Map(required.map(r=>[JSON.stringify([r.id,r.context]),{id:r.id,context:r.context,matchingFiles:r.matchingFiles}])).values()];
 return contexts.length?{id:source.id,filename:source.filename,status:'catalogue-covered',members:contexts.length,contexts,basis:'Verified model/material/scale/variant catalogue coverage; alternative archive bytes and component equivalence not tested.'}:null;
}
export function completionTargets(plan,destinations,already=[]){
 const present=new Set([...destinations.results.map(r=>r.sourceId),...already.map(r=>r.sourceId)]),audit=catalogueAudit(plan,destinations);
 return plan.rows.filter(r=>!present.has(r.id)&&r.contexts.some(c=>['individual','bundle-archive','category-archive'].includes(c.kind))&&!catalogueCovered(r,audit)&&!nonApplicableEmptyAggregate(plan,r,audit)).map(r=>r.id).sort();
}
export function completionComparisonPlan(plan,ids){const target=new Set(ids);if(!ids.length||target.size!==ids.length||ids.length>256||plan.rows.filter(r=>target.has(r.id)).length!==ids.length)throw Error('Invalid coverage comparison scope.');const rows=plan.rows.map(r=>({...r,selection:target.has(r.id)?'selected':'alternative'}));return {...plan,rows,counts:{candidates:rows.length,selected:ids.length,fallback:0,alternative:rows.length-ids.length},completionScope:{basePlanHash:hash(plan),candidateIds:ids},issues:[...plan.issues,'Completion comparison only; retain unaccounted content.']};}
export function assessCompletion(plan,dest,review,supplementary,comparison=[]){
 const rows=dest.results.filter(r=>r.destinationStatus==='planned'),reasons=[],sources=[],missingContent=[];
 if(dest.planHash!==hash(plan)||dest.bundle!==plan.bundle||review.planHash!==dest.planHash||review.bundle!==dest.bundle)throw Error('Completion plan binding mismatch.');
 if(!Array.isArray(plan.rows)||new Set(plan.rows.map(r=>r.id)).size!==plan.rows.length||!rows.length||rows.some(r=>!fp(r))||dest.reviewCount!==0||dest.planned!==rows.length||dest.results.some(r=>r.destinationStatus!=='planned'&&!isAccountedExclusion(r,dest.results)))reasons.push('Unresolved file classification.');
 if(!review.libraryComparison?.complete||review.libraryComparison?.issueCount>0||review.libraryComparison?.matches?.length||review.dependencyCounts?.unverified!==0||review.crossBundle?.required&&!review.crossBundle.complete)reasons.push('Library or dependency review outstanding.');
 if(!supplementary?.complete||supplementary.bundle!==plan.bundle||supplementary.planHash!==dest.planHash)reasons.push('Supplier supplementary scope not confirmed.');
 const unresolved=unresolvedCatalogueIssues(plan);
 if(unresolved.length){reasons.push('Supplier catalogue has unresolved links.');}
 if(!plan.modelCount||new Set(plan.rows.flatMap(r=>r.contexts.filter(c=>c.kind==='individual').map(c=>c.modelId))).size!==plan.modelCount)reasons.push('Individual model catalogue not established.');
 const coverage=review.coverage?.rows??[];const exceptions=ownerReferenceExceptions(plan),catalogue=catalogueAudit(plan,dest);
 for(const c of plan.rows){const direct=dest.results.filter(r=>r.sourceId===c.id),members=comparison.filter(r=>r.sourceId===c.id);const contexts=coverage.filter(r=>r.id===c.id);const expectedContexts=c.contexts.filter(x=>['individual','reference','supplement'].includes(x.kind));if(contexts.length!==expectedContexts.length||expectedContexts.some(x=>contexts.filter(y=>JSON.stringify(y.context)===JSON.stringify(x)).length!==1)){reasons.push('Coverage context mismatch: '+c.filename);continue;}
  if(direct.length&&!members.length){if(direct.some(r=>!fp(r)||r.destinationStatus!=='planned'&&!isAccountedExclusion(r,dest.results))||contexts.some(r=>r.status!=='direct-evidence'))reasons.push('Unresolved direct content: '+c.filename);else sources.push({id:c.id,filename:c.filename,status:'verified-source',members:direct.length});continue;}
  if(!members.length){
   const accounted=catalogueCovered(c,catalogue);
   if(accounted){sources.push(accounted);continue;}
   const nonApplicable=!direct.length&&!unresolved.length&&supplementary?.complete&&nonApplicableEmptyAggregate(plan,c,catalogue);
   if(nonApplicable&&validNonApplicableReceipt(nonApplicable,plan.bundle,dest.planHash,rows)){sources.push(nonApplicable);continue;}
   const ownerEvidence=c.contexts.every(x=>x.kind==='reference')?contexts.map(x=>ownerAdvertisedReference(plan,c,x.context)):[];
   const sole=contexts.every(x=>supplementary?.soleReferenceSources?.some(a=>a.modelId===x.context.modelId&&a.id===c.id));
   const ownerConfirmed=ownerEvidence.length>0&&ownerEvidence.every(Boolean);
   const eligible=c.contexts.length>0&&c.contexts.every(x=>x.kind==='reference')&&contexts.length===c.contexts.length&&contexts.every(x=>coverageReferenceEvidence(x))&&(sole||ownerConfirmed);
   if(eligible){const exception={id:c.id,filename:c.filename,models:contexts.map(x=>({modelId:x.context.modelId,model:x.context.model})),evidence:contexts.map(coverageReferenceEvidence),...(sole?{basis:'All advertised official render URLs for these model IDs point to this source; fresh metadata and authenticated-session checks returned 404.'}:{ownerEvidence,basis:'Owner confirmed official reference unavailable for the exact reviewed catalogue; all selected image attempts returned 404.'})};exceptions.push(exception);sources.push({id:c.id,filename:c.filename,status:'unavailable-reference-exception',members:0});continue;}
   reasons.push('Unverified source: '+c.filename);if(c.contexts.some(x=>x.kind==='reference'||x.kind==='supplement'))missingContent.push({id:c.id,filename:c.filename,reason:'Advertised required asset is absent from planned files.'});continue;
  }
  if(direct.length&&(direct.some(r=>!fp(r)||r.destinationStatus!=='planned'&&!isAccountedExclusion(r,dest.results))||contexts.some(r=>r.status!=='direct-evidence'))){reasons.push('Unresolved direct content: '+c.filename);continue;}
  const matched=[],used=new Set();const redundant=dest.results.filter(r=>isDuplicateExclusion(r,dest.results));
  for(const m of members){if(!fp(m)){reasons.push('Invalid comparison fingerprint: '+c.filename);continue;}if(isWindowsMetadataPath(m.originalPath))continue;
   const compatible=r=>r.bytes===m.bytes&&r.sha256===m.sha256&&r.originalPath.split('.').at(-1).toLowerCase()===m.originalPath.split('.').at(-1).toLowerCase()&&c.contexts.some(ctx=>matches(ctx,r,c,m));
   const candidates=rows.filter(r=>compatible(r)&&!used.has(r.proposedPath));let chosen=candidates.find(r=>leaf(r.originalPath)===leaf(m.originalPath))??candidates[0];
   // A repeated source member may reuse a target only if the original
   // publication has independently accounted for that same redundant member.
   const duplicate=chosen?null:redundant.find(r=>compatible(r)&&leaf(r.originalPath)===leaf(m.originalPath)&&used.has(r.proposedPath)&&!used.has('duplicate:'+r.sourceId+':'+r.originalPath));
   if(duplicate){chosen=duplicate;used.add('duplicate:'+duplicate.sourceId+':'+duplicate.originalPath);}
   if(!chosen){reasons.push('Unaccounted member: '+c.filename+' / '+m.originalPath);missingContent.push({id:c.id,filename:c.filename,originalPath:m.originalPath,bytes:m.bytes,sha256:m.sha256,reason:'No identical permanent placement in the official delivery context.'});continue;}
   used.add(chosen.proposedPath);matched.push({originalPath:m.originalPath,bytes:m.bytes,sha256:m.sha256,placements:[chosen.proposedPath]});
  }
  if(matched.length!==members.filter(m=>!isWindowsMetadataPath(m.originalPath)).length||!matched.length||c.contexts.filter(x=>x.kind==='individual').some(ctx=>!matched.some(m=>rows.some(r=>m.placements.includes(r.proposedPath)&&matches(ctx,r,c,m)))))reasons.push('Incomplete archive comparison: '+c.filename);else sources.push({id:c.id,filename:c.filename,status:'members-accounted',members:members.length,matched});
 }
 const body={schemaVersion:1,bundle:plan.bundle,planHash:dest.planHash,filesSHA256:filesHash(rows),sourceIds:plan.rows.map(r=>r.id),sources,exceptions,missingContent,supplementary:supplementary??null,reasons:[...new Set(reasons)],...(unresolved.length?{unresolvedCatalogueIssues:unresolved}:{}),complete:reasons.length===0&&sources.length===plan.rows.length};return {...body,evidenceSHA256:hash(body)};
}
export function verifiedCompletion(evidence,bundle,planHash,rows){if(!evidence||evidence.complete!==true)return false;if(evidence.policy==='routine-v2'){const {evidenceSHA256,...body}=evidence;if(hash(body)!==evidenceSHA256||evidence.bundle!==bundle||evidence.planHash!==planHash||evidence.filesSHA256!==filesHash(rows)||evidence.reasons?.length!==0||evidence.missingContent?.length!==0||!Array.isArray(evidence.optionalRecovery)||!Array.isArray(evidence.sourceIds)||!evidence.sourceIds.length||new Set(evidence.sourceIds).size!==evidence.sourceIds.length||!Array.isArray(evidence.sources)||new Set(evidence.sources.map(s=>s.id)).size!==evidence.sources.length||evidence.sources.some(s=>!evidence.sourceIds.includes(s.id)||!((s.status==='verified-source'&&s.members>0)||(s.status==='catalogue-covered'&&s.members>0&&Array.isArray(s.contexts)&&s.contexts.length===s.members&&s.contexts.every(c=>Array.isArray(c.matchingFiles)&&c.matchingFiles.length>0))||(s.status==='alternative-not-required'&&s.members===0)||validNonApplicableReceipt(s,bundle,planHash,rows)))||evidence.sourceIds.some(id=>!evidence.sources.some(s=>s.id===id)&&!evidence.optionalRecovery.some(r=>r.id===id))||!rows.some(r=>r.role==='print'))throw Error('Invalid routine completion evidence.');return true;}const {evidenceSHA256,...body}=evidence;if(hash(body)!==evidenceSHA256||evidence.bundle!==bundle||evidence.planHash!==planHash||evidence.filesSHA256!==filesHash(rows)||evidence.reasons?.length!==0||evidence.missingContent?.length!==0||evidence.supplementary?.complete!==true||evidence.supplementary.bundle!==bundle||evidence.supplementary.planHash!==planHash||!Array.isArray(evidence.sources)||!Array.isArray(evidence.sourceIds)||!evidence.sourceIds.length||new Set(evidence.sourceIds).size!==evidence.sourceIds.length||evidence.sources.length!==evidence.sourceIds.length||evidence.sourceIds.some(id=>evidence.sources.filter(s=>s.id===id&&(['verified-source','members-accounted'].includes(s.status)&&s.members>0||s.status==='catalogue-covered'&&s.members>0&&Array.isArray(s.contexts)&&s.contexts.length===s.members&&s.contexts.every(c=>c.context?.kind==='individual'&&Array.isArray(c.matchingFiles)&&c.matchingFiles.length>0&&c.matchingFiles.every(k=>typeof k==='string'&&k.length>0))||s.status==='unavailable-reference-exception'&&s.members===0&&evidence.exceptions?.some(e=>e.id===id&&e.evidence?.length&&e.models?.length)||validNonApplicableReceipt(s,bundle,planHash,rows))).length!==1))throw Error('Invalid completion evidence.');return true;}
// Preserve the legacy partial status for compatibility, but distinguish a
// coverage review from actual missing content in the queue and register.
export function needsCoverageReview(evidence){if(!evidence||evidence.complete===true)return false;const {evidenceSHA256,...body}=evidence;if(hash(body)!==evidenceSHA256||!Array.isArray(evidence.missingContent)||!Array.isArray(evidence.reasons)||!evidence.reasons.length)throw Error('Invalid incomplete coverage evidence.');return evidence.policy==='routine-v2'?false:evidence.missingContent.length===0;}
export const finalStatus=complete=>complete?'completed':'partially-completed';
// The absence decision is limited to the fully loaded official bundle page's
// advertised controls. Non-direct viewer controls are not treated as absence.
export function supplementaryObservation(raw,plan){const observation=raw?.supplementary_observation;const known=new Set(plan.rows.map(r=>r.id));const linkId=url=>{try{const u=new URL(url);if(u.protocol!=='https:'||u.username||u.password||u.port||!(['assets.loot-studios.com','old-dls.loot-studios.com','new-dls.loot-studios.com'].includes(u.hostname)||approvedSupplementURL(url)))return null;return hashPath(u.origin+u.pathname);}catch{return null;}};const hashPath=s=>createHash('sha256').update(s).digest('hex').slice(0,24);const unresolvedControls=(observation?.controls??[]).filter(c=>!c.url||!known.has(linkId(c.url))).map(c=>({text:c.text,location:(()=>{try{const u=new URL(c.url);return u.protocol==='https:'&&!u.username&&!u.password&&['app.lootstudios.com','assets.loot-studios.com','old-dls.loot-studios.com','new-dls.loot-studios.com'].includes(u.hostname)?u.origin+u.pathname:null;}catch{return null;}})()}));const unresolved=unresolvedControls.map(c=>c.text);const soleReferenceSources=[];for(const g of raw?.groups??[])for(const m of g.items??[]){const urls=[...(m.assets?.render?.resin??[]),...(m.assets?.render?.fdm??[])];const ids=[...new Set(urls.map(linkId))];if(m.miniId&&ids.length===1&&ids[0]&&plan.rows.some(r=>r.id===ids[0]&&r.contexts.some(c=>c.kind==='reference'&&c.modelId===String(m.miniId))))soleReferenceSources.push({modelId:String(m.miniId),id:ids[0]});}const complete=raw?.url===plan.bundle&&observation?.ready===true&&Array.isArray(observation.controls)&&!unresolved.length&&!plan.issues.some(s=>s.includes('Supplementary viewer link'));return {bundle:plan.bundle,planHash:hash(plan),complete,basis:'Fully loaded bundle page: supplementary download links and controls inspected; no unsupported viewer control may be ignored.',advertisedSupplementIds:plan.rows.filter(r=>r.contexts.some(c=>c.kind==='supplement')).map(r=>r.id),controlCount:observation?.controls?.length??null,soleReferenceSources,unresolved,unresolvedControls};}
export function reassessPermanentCatalogue(plan,baseline,supplementary){
 if(plan.bundle!==baseline.bundle||baseline.recoveryBaselineVerified!==true)throw Error('Verified permanent baseline required.');
 const known=new Set([...baseline.files.map(r=>r.sourceId),...(baseline.outstanding?.coverage?.rows??[]).map(r=>r.id),...(baseline.outstanding?.coverage?.untestedAlternatives??[]).map(r=>r.id),...(baseline.outstanding?.completion?.sourceIds??[])]),current=new Set(plan.rows.map(r=>r.id));
 const added=plan.rows.filter(r=>!known.has(r.id)),noLongerAdvertised=[...known].filter(id=>!current.has(id)),required=plan.rows.filter(r=>!baseline.files.some(f=>f.sourceId===r.id)&&!baseline.outstanding?.completion?.sources?.some(s=>s.id===r.id&&(['members-accounted','unavailable-reference-exception'].includes(s.status)||['catalogue-covered','non-applicable-empty-aggregate'].includes(s.status)&&baseline.planHash===hash(plan))));
 return {schemaVersion:1,bundle:plan.bundle,planHash:hash(plan),previousPlanHash:baseline.planHash??null,planChanged:baseline.planHash!==hash(plan),added,noLongerAdvertised,unverifiedSources:required,supplementary,permanentFilesVerified:baseline.filesVerified,sameSourceIdDoesNotProveUnchangedBytes:true,publicationPerformed:false,managementUpdated:false,cleanupPerformed:false};
}
