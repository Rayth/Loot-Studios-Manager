import {concreteCategoryRecoveryScope} from './catalogue-coverage-scope.mjs';
import {reviewedSupportVariant} from './reviewed-support-variant.mjs';
import {statueTitle,isMetadataExclusion,isVerifiedEmptyMember,explicitScaleLabels} from './organisation-policy.mjs';
import {lstat,realpath} from 'node:fs/promises';
import {join,win32} from 'node:path';
import {fingerprint} from './archive-extraction.mjs';
const equal=(a,b)=>process.platform==='win32'?a.toLowerCase()===b.toLowerCase():a===b;
const uniq=a=>[...new Set(a)];
const matchesVariant=(expected,actual)=>expected===actual||expected==='Presupported'&&['Presupported Solid','Presupported Hollow','Presupported'].includes(actual)||expected==='Slicer (review)'&&['Lychee','Chitubox'].includes(actual);
// Generic supplier SLICER links are projects, never supported STL meshes.
const concreteVariants=new Set(['Unsupported','Presupported','Presupported Solid','Presupported Hollow','Ready to Slice','Lychee','Chitubox','3MF']);
// A model's own All archive may also be the category/bundle All archive.
// Aggregate is a delivery scope, never a physical print variant. Accept only
// a classified concrete variant from that exact source. Separate advertised
// individual variants still receive their own independent coverage checks.
// Do not infer an untested aggregate from a different archive.
const matchesContextVariant=(ctx,r,source)=>ctx.variant==='Aggregate'?ctx.field==='all'&&r.sourceId===source.id&&concreteVariants.has(r.variant):ctx.field==='slicer'?(ctx.variant==='Lychee'||ctx.variant==='Chitubox'?r.variant===ctx.variant:['Lychee','Chitubox'].includes(r.variant)):matchesVariant(ctx.variant,r.variant)||reviewedSupportVariant(ctx,source,r)===r.variant&&r.variant!=null;
// Null supplier scale is not a wildcard. For direct, classified individual
// members only, accept an explicit scale corroborated by both the official
// archive filename and the member path. Never use this to infer bulk coverage
// or to override a specified or conflicting scale. Statue retains its existing
// separately approved rule. This asserts delivery naming, not mesh dimensions.
function matchesScale(ctx,r,c){
 if(r.scale===ctx.scale)return r.scale!==null||(!explicitScaleLabels(c.filename).length&&!explicitScaleLabels(r.originalPath).length&&!explicitScaleLabels(r.sourceFilename).length);
 if(ctx.scale!=null||r.sourceId!==c.id)return false;
 if(r.scale==='Statue'&&statueTitle(ctx.model))return true;
 const archive=explicitScaleLabels(c.filename),member=explicitScaleLabels(r.originalPath);
 return archive.length===1&&member.length===1&&archive[0]===r.scale&&member[0]===r.scale&&r.sourceFilename===c.filename;
}
// Presence of a class is not proof of archive equivalence or completeness.
/**
 * @typedef {{status:string,bundleSourceId:string,url:string,checkedAt:string,attempts:{transport:string,httpStatus:number}[]}} DeferredReferenceEvidence
 * @typedef {{id:string, filename:string, selection:string, context:import('./download-plan.mjs').DeliveryContext, status:string, referenceNotFound?:DeferredReferenceEvidence|null, matchingFiles:string[], concreteVariantFiles?:Record<string,string[]>, note:string}} CoverageRow
 * @typedef {{rows:CoverageRow[], counts:Record<string,number>, fallbackCandidates:string[], untestedAlternatives:{id:string,filename:string,contexts:import('./download-plan.mjs').DeliveryContext[]}[], alternativeRecoveryScopes?:{id:string,coverageIds:string[]}[]}} CoverageAudit
 */
/** @returns {CoverageAudit} */
export function auditCandidates(plan,report,{includeConcreteVariants=false}={}){
 if(plan.bundle!==report.bundle||!Array.isArray(plan.rows)||!Array.isArray(report.results))throw Error('Coverage evidence belongs to another bundle.');
 const classified=report.results.filter(r=>r.status==='classified');
 const rows=plan.rows.flatMap(c=>c.contexts.filter(x=>['individual','reference','supplement'].includes(x.kind)).map(ctx=>{
  const direct=report.results.filter(r=>r.sourceId===c.id);
  const aggregateIds=plan.rows.filter(r=>r.selection==='selected'&&r.proposedCoverage.includes(c.id)).map(r=>r.id);
  const matching=classified.filter(r=>ctx.kind==='individual'?r.role==='print'&&(r.supplierModelId??r.modelId)===ctx.modelId&&r.material===ctx.material&&matchesScale(ctx,r,c)&&matchesContextVariant(ctx,r,c)&&(r.sourceId===c.id||aggregateIds.includes(r.sourceId)):ctx.kind==='reference'?r.role==='reference'&&(r.modelId===ctx.modelId||r.referenceModelIds?.includes(ctx.modelId))&&r.sourceId===c.id:r.sourceId===c.id&&r.role==='supplement');
  const status=matching.some(r=>r.sourceId===c.id)?'direct-evidence':direct.length?'downloaded-needs-review':matching.length?'bulk-variant-present':ctx.kind==='individual'?'fallback-needed':'missing-or-unclassified';
  const deferred=report.deferredReferences?.find(d=>d.id===c.id&&d.filename===c.filename&&d.contexts.some(x=>JSON.stringify(x)===JSON.stringify(ctx)));
  const referenceNotFound=status==='missing-or-unclassified'&&ctx.kind==='reference'?deferred?.evidence:null;
  // Only the completion callers supply planned or independently accounted
  // members. Record exact concrete variant evidence separately from the broad
  // Presupported catalogue match; never infer solid/hollow from the label.
  const concreteVariantFiles=includeConcreteVariants&&ctx.kind==='individual'&&ctx.variant==='Presupported'?Object.fromEntries(['Presupported Solid','Presupported Hollow'].map(variant=>[variant,matching.filter(r=>r.variant===variant&&r.group===ctx.group&&Number.isSafeInteger(r.bytes)&&r.bytes>0&&/^[a-f0-9]{64}$/.test(r.sha256??'')).map(r=>r.fileKey??r.extractedName).filter(k=>typeof k==='string'&&k.length>0)])):null;
  return {id:c.id,filename:c.filename,selection:c.selection,context:ctx,status,...(concreteVariantFiles?{concreteVariantFiles}:{}),...(referenceNotFound?{referenceNotFound}:{}),matchingFiles:matching.map(r=>r.fileKey??r.extractedName),note:referenceNotFound?'Official selected image returned repeated HTTP 404; retain unresolved reference for future recovery.':status==='bulk-variant-present'?'Variant present; individual archive equivalence and component coverage not verified.':status==='direct-evidence'?'Classified source content present; dependencies and complete component scope not established.':status==='fallback-needed'?'No matching classified variant from proposed bulk source; inspect individual archive.':'Review source content or missing delivery.'};
 }));
 return {rows,counts:Object.fromEntries(['direct-evidence','bulk-variant-present','downloaded-needs-review','fallback-needed','missing-or-unclassified'].map(k=>[k,rows.filter(r=>r.status===k).length])),fallbackCandidates:uniq(rows.filter(r=>r.status==='fallback-needed').map(r=>r.id)),untestedAlternatives:plan.rows.filter(r=>r.selection==='alternative'&&!r.contexts.some(c=>['individual','reference','supplement'].includes(c.kind))).map(r=>({id:r.id,filename:r.filename,contexts:r.contexts}))};
}
// Scope uses the same classified members as the initial fallback audit.
// All actual placements and dependencies are still verified after integration.
export function alternativeRecoveryScopes(plan,report){
 const audit=auditCandidates(plan,report,{includeConcreteVariants:true}).rows;
 const present=new Set(report.results.map(r=>r.sourceId));
 return plan.rows.filter(r=>!present.has(r.id)).flatMap(r=>{const coverageIds=concreteCategoryRecoveryScope(r,audit);return coverageIds?[{id:r.id,coverageIds}]:[];});
}
export function duplicateGroups(rows){const hashes=new Map();for(const r of rows){if(!/^[a-f0-9]{64}$/.test(r.sha256)||!Number.isSafeInteger(r.bytes)||r.bytes<1)throw Error('Invalid verified fingerprint');const key=r.sha256+':'+r.bytes;const group=hashes.get(key)??[];group.push(r);hashes.set(key,group);}return [...hashes.values()].filter(g=>g.length>1).map(g=>({sha256:g[0].sha256,bytes:g[0].bytes,files:g.map(r=>({extractedName:r.extractedName,...(r.fileKey?{fileKey:r.fileKey,sourceExtractionDirectory:r.sourceExtractionDirectory}:{}),originalPath:r.originalPath,proposedPath:r.proposedPath,modelId:r.modelId,material:r.material,scale:r.scale,variant:r.variant})),disposition:'retain-pending-review'}));}
// No mkdir, link following, overwrite or deletion. Reject non-canonical paths.
export async function inspectExistingPath(root,segments,expected,{readFingerprint=fingerprint}={}){
 if(!Array.isArray(segments)||!segments.length||segments.some(s=>typeof s!=='string'||!s||s==='.'||s==='..'||/[\\/:\x00-\x1f]/.test(s)||/[ .]$/.test(s)))throw Error('Unsafe destination components');
 let p=root;try{const st=await lstat(root);if(!st.isDirectory()||st.isSymbolicLink()||!equal(await realpath(root),root))return {status:'unsafe-or-unreadable'};
 for(let i=0;i<segments.length;i++){p=join(p,segments[i]);let st;try{st=await lstat(p);}catch(e){if(e.code==='ENOENT')return {status:'absent'};throw e;}
  if(st.isSymbolicLink()||!equal(await realpath(p),p))return {status:'unsafe-or-unreadable'};
  if(i<segments.length-1){if(!st.isDirectory())return {status:'path-conflict'};continue;}
  if(!st.isFile()||st.nlink!==1)return {status:'unsafe-or-unreadable'};
  if(st.size!==expected.bytes)return {status:'different',bytes:st.size};
  const actual=await readFingerprint(p,{crc:false});return {status:actual.sha256===expected.sha256?'identical':'different',bytes:actual.bytes,sha256:actual.sha256};
 }
 }catch{return {status:'unsafe-or-unreadable'};}
}
const modelKey=s=>String(s??'').normalize('NFKD').replace(/\p{M}/gu,'').toLowerCase().replace(/\bfreebie\b/g,'').replace(/[^a-z0-9]/g,'');
// Legacy metadata is a lead, not proof of duplicate bytes. No arbitrary paths
// from legacy inventory are opened. Unindexed and pending bundles remain open.
export function crossBundleLeads(report,record,inventory){
 const required=['Freebies','Loot Rewards'].includes(record.category)||record.url.endsWith('/3d-printing-hero-exclusive-bundle/');
 const models=[...new Map(report.results.filter(r=>r.modelId&&r.model).map(r=>[r.modelId,r.model])).entries()];
 const candidates=[];for(const b of Array.isArray(inventory?.bundles)?inventory.bundles:[]){if(!b.url||b.url===report.bundle)continue;for(const [modelId,model] of models){const key=modelKey(model);if(!key)continue;const names=uniq([...(Array.isArray(b.models)?b.models.filter(x=>typeof x==='string'):[]),...(Array.isArray(b.model_locations)?b.model_locations.map(x=>x?.model).filter(x=>typeof x==='string'):[])]);for(const name of names.filter(n=>modelKey(n)===key))candidates.push({modelId,model,otherBundle:b.bundle,otherUrl:b.url,otherModel:name,status:b.status,evidence:'Legacy model-name match only; compare supplier IDs and actual hashes'});}}
 return {required,legacyInventoryAvailable:Array.isArray(inventory?.bundles),candidates,complete:false,note:required?'Cross-bundle review is outstanding even when no indexed match is found. Pending and unindexed bundles may contain overlapping models.':'Cross-bundle equality is not established by this audit.'};
}
export async function auditFileDestinations(plan,report,record,{legacyInventory,inspect=inspectExistingPath,progress=()=>{}}={}){
 const coverage=auditCandidates(plan,report),scopes=alternativeRecoveryScopes(plan,report);if(scopes.length)Object.assign(coverage,auditCandidates(plan,report,{includeConcreteVariants:true}),{alternativeRecoveryScopes:scopes});const duplicates=duplicateGroups(report.results.filter(r=>!isMetadataExclusion(r)&&!(r.destinationStatus==='review'&&isVerifiedEmptyMember(r)))),existing=[];
 for(const r of report.results.filter(r=>r.destinationStatus==='planned')){const relative=win32.relative(report.libraryRoot,r.proposedPath);if(!relative||win32.isAbsolute(relative)||relative.split('\\').includes('..')||!relative.startsWith('Loot Studios\\'))throw Error('Destination outside configured supplier library');progress({filename:r.finalName});existing.push({extractedName:r.extractedName,...(r.fileKey?{fileKey:r.fileKey,sourceExtractionDirectory:r.sourceExtractionDirectory}:{}),proposedPath:r.proposedPath,...await inspect(report.libraryRoot,relative.split('\\'),r)});}
 const dependencies=report.results.filter(r=>r.publicationChecks?.length).map(r=>({extractedName:r.extractedName,...(r.fileKey?{fileKey:r.fileKey,sourceExtractionDirectory:r.sourceExtractionDirectory}:{}),originalPath:r.originalPath,proposedPath:r.proposedPath,kind:r.kind,status:'unverified',reason:'Project must be verified self-contained or dependencies preserved; do not rename or publish yet.'}));
 return {schemaVersion:1,bundle:report.bundle,libraryRoot:report.libraryRoot,stagingDirectory:report.stagingDirectory,extractionDirectory:report.extractionDirectory,planHash:report.planHash,auditedAt:new Date().toISOString(),filesVerified:report.filesVerified,planned:report.planned,reviewCount:report.reviewCount,coverage,duplicateGroups:duplicates,existingDestinations:existing,existingDestinationCounts:Object.fromEntries(['absent','identical','different','path-conflict','unsafe-or-unreadable'].map(k=>[k,existing.filter(r=>r.status===k).length])),dependencyChecks:dependencies,crossBundle:crossBundleLeads(report,record,legacyInventory),issues:report.issues,coverageVerified:false,existingDestinationChecked:existing.length===report.planned,publicationPerformed:false,previewOnly:true};
}
