import {createHash} from 'node:crypto';
import {win32,relative,sep,join,isAbsolute} from 'node:path';
import {readFile,lstat,realpath,statfs} from 'node:fs/promises';
import {ownerReferenceExceptions,unresolvedCatalogueIssues} from './owner-reference-exceptions.mjs';
import {filesHash,verifiedCompletion,completionComparisonPlan} from './coverage-completion.mjs';
import {alternateMemberRows} from './alternate-members.mjs';
import {inspectManagementRecord,readLegacyReconciliationInputs} from './publication-records.mjs';
import {permanentRecoveryBaseline} from './staging-cleanup.mjs';
import {inspectExistingPath} from './coverage-audit.mjs';
import {fingerprint} from './archive-extraction.mjs';
const hash=x=>createHash('sha256').update(JSON.stringify(x)).digest('hex');
const same=(a,b)=>JSON.stringify(a)===JSON.stringify(b);
const eq=(a,b)=>typeof a==='string'&&typeof b==='string'&&(process.platform==='win32'?a.toLowerCase()===b.toLowerCase():a===b);
const sha=s=>/^[a-f0-9]{64}$/.test(s??'');
// Stage 54B first increment: promote an already verified partial record only
// if the exact prior catalogue is unchanged and all known missing members
// can be recovered. Do not requeue bulk files or waive other reasons.
export function targetedIncrementalScope(plan,baseline,supplementary){
 const e=baseline.outstanding?.completion;
 if(!baseline.recoveryBaselineVerified||baseline.bundleCompleted||baseline.bundle!==plan.bundle||baseline.planHash!==hash(plan)||!e||e.complete||e.bundle!==plan.bundle||e.planHash!==baseline.planHash||!supplementary?.complete||supplementary.bundle!==plan.bundle||supplementary.planHash!==baseline.planHash||unresolvedCatalogueIssues(plan).length)return null;
 const {evidenceSHA256,...body}=e;if(hash(body)!==evidenceSHA256||!same(e.sourceIds,plan.rows.map(r=>r.id))||!Array.isArray(e.missingContent)||!e.missingContent.length||!Array.isArray(e.reasons)||!Array.isArray(e.sources))return null;
 const missing=e.missingContent;
 if(missing.some(m=>!sha(m.sha256)||!Number.isSafeInteger(m.bytes)||m.bytes<1||!m.originalPath||!(/\.stl$/i.test(m.originalPath))||!plan.rows.some(r=>r.id===m.id&&r.filename===m.filename&&r.contexts.length===1&&r.contexts[0].kind==='individual')))return null;
 const ids=[...new Set(missing.map(m=>m.id))].sort();if(ids.length>32||ids.some(id=>e.sources.some(s=>s.id===id)))return null;
 const allowed=new Set(missing.flatMap(m=>['Unaccounted member: '+m.filename+' / '+m.originalPath,'Incomplete archive comparison: '+m.filename]));
 if(ownerReferenceExceptions(plan).length)allowed.add('Supplier catalogue has unresolved links.');
 if(e.reasons.some(r=>!allowed.has(r))||e.sourceIds.some(id=>!ids.includes(id)&&e.sources.filter(s=>s.id===id).length!==1)||e.sources.some(s=>!e.sourceIds.includes(s.id)))return null;
 return {bundle:plan.bundle,planHash:baseline.planHash,ids,missing,target:completionComparisonPlan(plan,ids)};
}
// Use already-published canonical placements to classify additional exact
// supplier-context files, with a deterministic non-overwriting name.
export function planIncrementalMembers(plan,baseline,oldPlan,checked,record,supplementary){
 const scope=targetedIncrementalScope(plan,baseline,supplementary);if(!scope||checked.planHash!==hash(scope.target)||checked.results.some(r=>!scope.ids.includes(r.sourceId))||!same(oldPlan.outstanding,baseline.outstanding)||oldPlan.planHash!==baseline.planHash||oldPlan.bundle!==baseline.bundle||oldPlan.rows.length!==baseline.filesVerified||filesHash(oldPlan.rows)!==baseline.outstanding.completion.filesSHA256)throw Error('Incremental recovery scope changed.');
 const base={bundle:plan.bundle,libraryRoot:baseline.libraryRoot,bundlePath:baseline.bundlePath,planHash:baseline.planHash,results:oldPlan.rows.map(r=>({...r,status:'classified',destinationStatus:'planned',modelPath:r.role==='print'?win32.dirname(win32.dirname(win32.dirname(win32.dirname(r.proposedPath)))):win32.dirname(r.proposedPath)})),filesVerified:oldPlan.rows.length,planned:oldPlan.rows.length,reviewCount:0,excluded:0};
 const additions=alternateMemberRows(plan,base,checked,record,scope.missing);
 // All members of each targeted individual archive must be either accounted
 // for against a prior placement or newly recovered; no unknown extras.
 if(checked.results.length!==additions.length)throw Error('Mixed already-published and missing members require a separate cleanup-aware recovery path.');
 const sources=[];
 for(const id of scope.ids){const source=plan.rows.find(r=>r.id===id),ctx=source.contexts[0],members=checked.results.filter(r=>r.sourceId===id),matched=[];
  if(!members.length)throw Error('Targeted archive empty.');const used=new Set();for(const m of members){if(m.status!=='classified'||m.role!=='print'||m.modelId!==ctx.modelId||m.material!==ctx.material||m.scale!==ctx.scale||m.variant!==ctx.variant||!/\.stl$/i.test(m.originalPath))throw Error('Unresolved targeted archive member.');const r=[...additions,...base.results].find(r=>(r.supplierModelId??r.modelId)===ctx.modelId&&r.material===ctx.material&&r.scale===ctx.scale&&r.variant===ctx.variant&&r.sha256===m.sha256&&r.bytes===m.bytes&&!used.has(r.proposedPath));if(!r)throw Error('Targeted archive has an unaccounted member.');used.add(r.proposedPath);matched.push({originalPath:m.originalPath,bytes:m.bytes,sha256:m.sha256,placements:[r.proposedPath]});}
  sources.push({id,filename:source.filename,status:'members-accounted',members:members.length,matched});
 }
 const rows=[...oldPlan.rows,...additions];const previous=baseline.outstanding.completion;
 const completionBody={...previous,filesSHA256:filesHash(rows),sources:previous.sourceIds.map(id=>previous.sources.find(s=>s.id===id)??sources.find(s=>s.id===id)),exceptions:[...previous.exceptions.filter(e=>e.type!=='owner-confirmed-unavailable-reference'),...ownerReferenceExceptions(plan)],missingContent:[],supplementary,reasons:[],complete:true};delete completionBody.evidenceSHA256;
 const completion={...completionBody,evidenceSHA256:hash(completionBody)};verifiedCompletion(completion,plan.bundle,baseline.planHash,rows);
 return {scope,additions,completion};
}
// Build a successor publication journal. Previous files are rehashed in place,
// and the original immutable publication record remains as provenance.
export async function prepareIncrementalPublication(plan,baseline,checked,record,supplementary,options){
 const current=await permanentRecoveryBaseline(baseline.recordPath,options);if(current.recordSHA256!==baseline.recordSHA256||current.manifestSHA256!==baseline.manifestSHA256||!same(current.managementHashes,baseline.managementHashes))throw Error('Permanent baseline changed.');
 const fp=await fingerprint(baseline.recordPath);if(fp.sha256!==baseline.recordSHA256)throw Error('Prior publication changed.');const raw=await readFile(baseline.recordPath);if(createHash('sha256').update(raw).digest('hex')!==baseline.recordSHA256)throw Error('Prior publication changed during read.');
 const old=JSON.parse(raw.toString('utf8')).approvedPlan,{additions,completion}=planIncrementalMembers(plan,baseline,old,checked,record,supplementary);
 const rows=old.rows.map(r=>({...r,action:'reuse-identical',priorPermanent:true}));
 for(const r of additions){const targetParts=relative(options.libraryRoot,r.proposedPath).split(sep);if(isAbsolute(relative(options.libraryRoot,r.proposedPath))||targetParts.includes('..')||!eq(join(options.libraryRoot,...targetParts),r.proposedPath))throw Error('Invalid incremental destination.');const p=join(checked.extractionDirectory,r.extractedName),fp=await fingerprint(p);if(fp.bytes!==r.bytes||fp.sha256!==r.sha256)throw Error('Incremental staged member changed.');const existing=await inspectExistingPath(options.libraryRoot,targetParts,r);if(!['absent','identical'].includes(existing.status))throw Error('Incremental destination conflict: '+r.proposedPath);
  rows.push({fileKey:'incremental:'+r.sourceId+':'+r.extractedName,extractedName:r.extractedName,sourceDirectory:checked.extractionDirectory,originalPath:r.originalPath,sourceId:r.sourceId,sourceSHA256:r.sourceSHA256,modelId:r.modelId,model:r.model,group:r.group,...(r.supplierModelId?{supplierModelId:r.supplierModelId}:{}),...(r.modelVariation?{modelVariation:r.modelVariation}:{}),material:r.material,scale:r.scale,variant:r.variant,role:r.role,proposedPath:r.proposedPath,targetParts,bytes:r.bytes,sha256:r.sha256,action:existing.status==='identical'?'reuse-identical':'copy-new'});
 }
 verifiedCompletion(completion,plan.bundle,baseline.planHash,rows);
 const bytesToCopy=rows.filter(r=>r.action==='copy-new').reduce((n,r)=>n+r.bytes,0);const s=await statfs(options.libraryRoot,{bigint:true});if(s.bavail*s.bsize<BigInt(bytesToCopy)+1024n**3n)throw Error('Insufficient incremental publication space.');
 const {policyExcluded,redundantSources,retainedComparisonScopes,...outstanding}=old.outstanding;
 const prior={recordPath:baseline.recordPath,recordSHA256:baseline.recordSHA256,manifestSHA256:baseline.manifestSHA256,transactionId:baseline.transactionId,filesVerified:baseline.filesVerified,bytesVerified:baseline.bytesVerified};
 const body={schemaVersion:1,bundle:plan.bundle,planHash:baseline.planHash,libraryRoot:baseline.libraryRoot,downloadRoot:options.downloadRoot,bundlePath:baseline.bundlePath,supplierCatalogueSnapshot:plan,...(old.layout?{layout:old.layout}:{}),incrementalPrior:prior,incrementalTargetPlanHash:checked.planHash,stagingDirectory:checked.stagingDirectory,extractionDirectory:checked.extractionDirectory,rows,bytesToCopy,coverageVerified:true,publicationPerformed:false,inventoryUpdated:false,cleanupPerformed:false,status:'organised-coverage-verified',outstanding:{...outstanding,completion}};
 return {...body,approvalToken:hash(body)};
}
