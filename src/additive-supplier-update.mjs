import {createHash} from 'node:crypto';
import {readFile,statfs} from 'node:fs/promises';
import {join,relative,isAbsolute,sep,win32} from 'node:path';
import {filesHash,verifiedCompletion,completionComparisonPlan} from './coverage-completion.mjs';
import {auditCandidates,inspectExistingPath} from './coverage-audit.mjs';
import {planFileDestinations} from './file-destinations.mjs';
import {permanentRecoveryBaseline} from './staging-cleanup.mjs';
import {fingerprint} from './archive-extraction.mjs';
import {compareLibraryFiles,slicerPolicy,requiresSlicerVerification} from './final-content-review.mjs';
import {compareModelUpdate,existingArchiveUpdateIds} from './model-update-verification.mjs';
import {unresolvedCatalogueIssues} from './owner-reference-exceptions.mjs';
const hash=x=>createHash('sha256').update(JSON.stringify(x)).digest('hex');
const same=(a,b)=>JSON.stringify(a)===JSON.stringify(b);
const eq=(a,b)=>typeof a==='string'&&typeof b==='string'&&(process.platform==='win32'?a.toLowerCase()===b.toLowerCase():a===b);
const optional=r=>r.contexts.every(c=>['reference','supplement'].includes(c.kind));
const direct=r=>r.contexts.length===1&&((['individual','reference'].includes(r.contexts[0].kind)&&r.contexts[0].modelId)||(r.contexts[0].kind==='supplement'&&r.contexts[0].asset==='bundle-cover'));
// Only independently advertised additions or restored references qualify. No
// replacement, removal, changed identity, new aggregate or supplementary scope.
export function additiveScope(oldPlan,plan,priorCompletion,ids){
 if(!oldPlan||!plan||oldPlan.bundle!==plan.bundle||!priorCompletion?.complete||priorCompletion.planHash!==hash(oldPlan)||!same(priorCompletion.sourceIds,oldPlan.rows.map(r=>r.id))||!Array.isArray(ids)||!ids.length||new Set(ids).size!==ids.length)return null;
 const old=new Map(oldPlan.rows.map(r=>[r.id,r])),now=new Map(plan.rows.map(r=>[r.id,r]));if(old.size!==oldPlan.rows.length||now.size!==plan.rows.length)return null;
 const changed=hash(oldPlan)!==hash(plan);
 const routine=priorCompletion.policy==='routine-v2';
 if(!routine&&changed&&(priorCompletion.exceptions?.length||priorCompletion.sources.some(s=>s.status==='non-applicable-empty-aggregate')||unresolvedCatalogueIssues(plan).length))return null;
 if(!routine&&!changed&&unresolvedCatalogueIssues(plan).length)return null;
 for(const [id,r] of old){const n=now.get(id);if(!n||r.filename!==n.filename||r.host!==n.host||!same(r.contexts,n.contexts)||r.selection!==n.selection||r.proposedCoverage.some(id=>!n.proposedCoverage.includes(id)))return null;}
 const added=plan.rows.filter(r=>!old.has(r.id));const wanted=new Set(added.map(r=>r.id));
 for(const id of ids)if(old.has(id)){const oldReceipt=priorCompletion.sources.find(s=>s.id===id);if(!(oldReceipt?.status==='unavailable-reference-exception'&&now.get(id)?.contexts.every(c=>c.kind==='reference')||routine&&priorCompletion.optionalRecovery.some(r=>r.id===id)&&optional(now.get(id))))return null;wanted.add(id);}
 if(wanted.size!==ids.length||ids.some(id=>!wanted.has(id)||!now.has(id)||!(direct(now.get(id))||routine&&optional(now.get(id)))))return null;
 if(!added.length&&changed)return null;
 return {ids:[...ids],target:completionComparisonPlan(plan,ids)};
}
// Bind successor to exact approved plans. Ordinary additive updates preserve
// prior files; the same-archive proof has a separate, strict revision path.
export function validateAdditiveSuccessor(old,successor){
 const proof=successor.supplierUpdate;if(!proof||proof.type!=='additive-supplier-update'||hash(proof.previousPlan)!==old.planHash||hash(proof.currentPlan)!==successor.planHash)throw Error('Supplier update plan proof mismatch.');
 if(proof.mode==='existing-archive-content')return validateExistingArchiveSuccessor(old,successor);
 const prior=old.outstanding.completion,completion=successor.outstanding.completion,scope=additiveScope(proof.previousPlan,proof.currentPlan,prior,proof.targetIds);if(!scope||hash(scope.target)!==successor.incrementalTargetPlanHash)throw Error('Unsafe supplier update scope.');
 if(!verifiedCompletion(prior,old.bundle,old.planHash,old.rows)||!verifiedCompletion(completion,successor.bundle,successor.planHash,successor.rows)||!same(completion.sourceIds,proof.currentPlan.rows.map(r=>r.id)))throw Error('Supplier update completion proof mismatch.');
 const additions=successor.rows.slice(old.rows.length),ids=new Set(scope.ids);if(!additions.length||additions.some(r=>!ids.has(r.sourceId))||scope.ids.some(id=>!additions.some(r=>r.sourceId===id)))throw Error('Supplier update source mapping incomplete.');
 for(const s of completion.sources){if(ids.has(s.id)){if(s.status!=='verified-source'||s.members!==additions.filter(r=>r.sourceId===s.id).length)throw Error('Invalid newly verified source.');}else if(!same(s,prior.sources.find(p=>p.id===s.id)))throw Error('Prior coverage receipt changed.');}
 for(const r of additions){const source=proof.currentPlan.rows.find(s=>s.id===r.sourceId);const audit=auditCandidates({...proof.currentPlan,rows:[source]},{bundle:successor.bundle,results:[{...r,status:'classified',destinationStatus:'planned',sourceFilename:source.filename}]});if(!audit.rows.length||audit.rows.some(x=>x.status!=='direct-evidence'))throw Error('New member does not match the advertised source context.');}
 if(prior.policy==='routine-v2'&&!same(completion.optionalRecovery,prior.optionalRecovery.filter(e=>!ids.has(e.id))))throw Error('Prior optional recovery changed.');
 if(!same(completion.exceptions,prior.exceptions.filter(e=>!ids.has(e.id))))throw Error('Prior exceptions changed.');
 return true;
}
const oldBaseline=old=>({...old,files:old.rows.map(r=>({...r,path:r.proposedPath}))});
const memberKey=r=>JSON.stringify([r.sourceId,r.sourceSHA256,r.originalPath,r.bytes,r.sha256,r.modelId,r.supplierModelId??null,r.model,r.group,r.material,r.scale,r.variant,r.role,r.modelVariation??null]);
function existingProof(old,plan,proof,ids){
 if(!proof||!same(existingArchiveUpdateIds(plan,oldBaseline(old),proof.scope,proof.members,proof.transfers),ids)||!ids.length)throw Error('Existing archive addition proof incomplete.');
 return compareModelUpdate(plan,oldBaseline(old),proof.scope,proof.members,proof.transfers);
}
export const archiveUpdateKey=r=>'archive-update:'+hash(memberKey(r));
export const priorFingerprint=r=>({fileKey:r.fileKey,bytes:r.bytes,sha256:r.sha256,sourceSHA256:r.sourceSHA256});
function preservedCompletion(prior,rows){const body={...prior,filesSHA256:filesHash(rows)};delete body.evidenceSHA256;return {...body,evidenceSHA256:hash(body)};}
function validateExistingArchiveSuccessor(old,successor){
 const p=successor.supplierUpdate,ids=p.targetIds,prior=old.outstanding.completion,completion=successor.outstanding.completion;
 if(old.planHash!==successor.planHash||!same(p.previousPlan,p.currentPlan)||!verifiedCompletion(prior,old.bundle,old.planHash,old.rows)||!verifiedCompletion(completion,successor.bundle,successor.planHash,successor.rows)||!same(completion,preservedCompletion(prior,successor.rows))||hash(completionComparisonPlan(p.currentPlan,ids))!==successor.incrementalTargetPlanHash)throw Error('Existing archive completion proof mismatch.');
 const compared=existingProof(old,p.currentPlan,p.comparison,ids),expected=compared.newMembers.map(memberKey).sort(),additions=successor.rows.slice(old.rows.length);
 if(!same(expected,additions.map(memberKey).sort())||additions.some(r=>r.action!=='copy-new'||r.priorPermanent||r.fileKey!==archiveUpdateKey(r)||!eq(r.sourceDirectory,successor.extractionDirectory))||new Set(successor.rows.map(r=>r.proposedPath.toLowerCase())).size!==successor.rows.length||new Set(successor.rows.map(r=>r.fileKey)).size!==successor.rows.length)throw Error('Existing archive addition mapping mismatch.');
 const replacements=compared.replacementMembers;
 // Legacy matched-member receipts contain the previous hash and cannot be
 // carried forward as present-day evidence for an updated member.
 if(replacements.length&&prior.sources.some(s=>s.status==='members-accounted'&&s.matched?.some(m=>replacements.some(r=>m.placements?.includes(r.previous.path)))))throw Error('Legacy archive comparison must be refreshed before replacing model bytes.');
 for(const [i,previous] of old.rows.entries()){const row=successor.rows[i],change=replacements.find(r=>r.previous.path===previous.proposedPath);if(!change){if(!same(row,{...previous,priorPermanent:true,action:'reuse-identical'}))throw Error('Unchanged placement altered.');continue;}
  if(row.action!=='replace-verified'||row.priorPermanent||row.fileKey!==previous.fileKey||row.proposedPath!==previous.proposedPath||!same(row.targetParts,previous.targetParts)||!same(row.replaces,priorFingerprint(previous))||!eq(row.sourceDirectory,successor.extractionDirectory)||memberKey(row)!==memberKey(change.member))throw Error('Verified model revision mapping mismatch.');
 }
 const changes=[...additions,...successor.rows.filter(r=>r.action==='replace-verified')];if(changes.some(r=>!/^\d{6}\.[a-z0-9]{1,12}$/.test(r.extractedName)))throw Error('Invalid fresh update extraction mapping.');const changedKeys=new Set(changes.map(r=>r.fileKey)),expectedDeps=changes.filter(requiresSlicerVerification).map(r=>{const member=[...compared.newMembers,...replacements.map(c=>c.member)].find(m=>memberKey(m)===memberKey(r)),policy=slicerPolicy(member);if(policy.status!=='self-contained-by-format')throw Error('Unverified updated slicer dependencies.');return {fileKey:r.fileKey,sha256:r.sha256,originalPath:r.originalPath,proposedPath:r.proposedPath,...policy};});
 if(!same(successor.outstanding.dependencies,[...old.outstanding.dependencies.filter(d=>!changedKeys.has(d.fileKey)),...expectedDeps]))throw Error('Updated dependency evidence mismatch.');
 if(!successor.outstanding.retainedComparisonScopes?.includes(successor.extractionDirectory))throw Error('Existing archive comparison staging must be retained.');
 return true;
}
export async function prepareAdditiveUpdate(plan,previousPlan,baseline,checked,record,supplementary,ids,options,comparison=null){
 const current=await permanentRecoveryBaseline(baseline.recordPath,options);if(current.recordSHA256!==baseline.recordSHA256||current.manifestSHA256!==baseline.manifestSHA256||!same(current.managementHashes,baseline.managementHashes)||!current.bundleCompleted)throw Error('Permanent update baseline changed.');
 const raw=await readFile(baseline.recordPath);if(createHash('sha256').update(raw).digest('hex')!==baseline.recordSHA256)throw Error('Publication record changed.');const old=JSON.parse(raw).approvedPlan,prior=old.outstanding.completion;
 const scope=comparison?{target:completionComparisonPlan(plan,ids)}:additiveScope(previousPlan,plan,prior,ids);if(!scope||checked.planHash!==hash(scope.target)||prior.policy!=='routine-v2'&&!supplementary?.complete||supplementary?.planHash!==hash(plan))throw Error('Update requires review; additive publication scope not established.');
 const compared=comparison?existingProof(old,plan,comparison,ids):null;
 if(comparison){const expected=[...compared.newMembers,...compared.replacementMembers.map(r=>r.member)];const actual=checked.results.filter(r=>expected.some(m=>memberKey(m)===memberKey(r)&&r.status==='classified'&&r.archiveCRCVerified===true));if(!same(expected.map(memberKey).sort(),actual.map(memberKey).sort()))throw Error('Fresh archive update members changed during staging.');checked={...checked,results:actual};}
 if(!checked.results.length||checked.results.some(r=>r.status!=='classified'||!(['reference','print'].includes(r.role)||r.role==='supplement'&&['@bundle-cover','@bundle-supplement'].includes(r.modelId))||!ids.includes(r.sourceId)||!(/\.(stl|3mf|png|lys|chitubox|jpe?g|webp|pdf)$/i.test(r.originalPath)||r.role==='supplement'&&r.modelId==='@bundle-supplement'&&/\.zip$/i.test(r.originalPath)&&r.sha256===r.sourceSHA256&&r.evidence?.includes('Official statblocks archive; complete verified original delivery retained'))))throw Error('Unresolved or unsupported update archive member.');
 const planned=planFileDestinations(checked,record);if(planned.reviewCount||planned.excluded||planned.planned!==checked.results.length)throw Error('Update destination classification incomplete.');
 const rows=old.rows.map(r=>({...r,priorPermanent:true,action:'reuse-identical'})),keys=new Set(rows.map(r=>r.proposedPath.toLowerCase())),additions=[],replacements=[];
 const layout=old.layout?{...old.layout,planHash:hash(plan)}:null;
 for(const r of planned.results){let target=r.proposedPath;if(layout){if(!['@bundle-cover','@bundle-supplement'].includes(r.modelId)&&(r.modelId!==layout.modelId||r.model!==layout.model||plan.modelCount!==layout.officialModelIds.length))throw Error('New model requires layout reconciliation.');target=win32.join(layout.bundlePath,win32.relative(r.modelPath,r.proposedPath));}else if(!eq(planned.bundlePath,baseline.bundlePath))throw Error('Bundle destination changed.');
  const revision=compared?.replacementMembers.find(c=>memberKey(c.member)===memberKey(r)),priorRow=revision?old.rows.find(p=>p.proposedPath===revision.previous.path):null;
  if(revision&&(!priorRow||!eq(target,priorRow.proposedPath)))throw Error('Revision would change the permanent model destination.');
  if(priorRow)target=priorRow.proposedPath;
  const rel=relative(options.libraryRoot,target),targetParts=rel.split(sep);if(isAbsolute(rel)||targetParts.includes('..')||!eq(join(options.libraryRoot,...targetParts),target)||!target.toLowerCase().startsWith(baseline.bundlePath.toLowerCase()+'\\')||target.length>247||(!priorRow&&keys.has(target.toLowerCase())))throw Error('Update would replace an existing or conflicting file.');keys.add(target.toLowerCase());
  const source=await fingerprint(join(checked.extractionDirectory,r.extractedName));if(source.sha256!==r.sha256||source.bytes!==r.bytes)throw Error('Staged update changed.');const existing=await inspectExistingPath(options.libraryRoot,targetParts,priorRow??r);if(existing.status!==(priorRow?'identical':'absent'))throw Error('Update destination changed or already exists; review required.');
  const row={fileKey:priorRow?priorRow.fileKey:comparison?archiveUpdateKey(r):'incremental:'+r.sourceId+':'+r.extractedName,extractedName:r.extractedName,sourceDirectory:checked.extractionDirectory,originalPath:r.originalPath,sourceId:r.sourceId,sourceSHA256:r.sourceSHA256,modelId:r.modelId,model:r.model,group:r.group,...(r.supplierModelId?{supplierModelId:r.supplierModelId}:{}),...(r.modelVariation?{modelVariation:r.modelVariation}:{}),...(r.referenceModelIds?{referenceModelIds:r.referenceModelIds}:{}),...(r.classificationComparisonEvidence?{classificationComparisonEvidence:r.classificationComparisonEvidence}:{}),...(r.sharedVariationEvidence?{sharedVariationEvidence:r.sharedVariationEvidence}:{}),material:r.material,scale:r.scale,variant:r.variant,role:r.role,proposedPath:target,targetParts,bytes:r.bytes,sha256:r.sha256,action:priorRow?'replace-verified':'copy-new',...(priorRow?{replaces:priorFingerprint(priorRow)}:{})};
  if(priorRow){const i=old.rows.indexOf(priorRow);rows[i]=row;replacements.push(row);}else additions.push(row);
 }
 // Cross-bundle matches remain review-required; no supersession or overwrite.
 const changes=[...additions,...rows.filter(r=>r.action==='replace-verified')];const scan=await compareLibraryFiles(join(options.libraryRoot,'Loot Studios'),changes,{exclude:[baseline.bundlePath],progress:options.progress});if(!scan.complete||scan.issueCount||scan.matches.length)throw Error('Cross-bundle overlap or incomplete library scan requires review.');
 rows.push(...additions);const dest={bundle:plan.bundle,results:rows.map(r=>({...r,status:'classified',destinationStatus:'planned',sourceFilename:plan.rows.find(s=>s.id===r.sourceId)?.filename}))},coverage=auditCandidates(plan,dest);
 for(const id of comparison?[]:ids){const expected=plan.rows.find(r=>r.id===id),matches=coverage.rows.filter(r=>r.id===id);if(matches.length!==expected.contexts.length||matches.some(r=>r.status!=='direct-evidence'))throw Error('New source coverage incomplete.');}
 // Preserve existing evidence, and verify new dependencies by existing format policy.
 const newDeps=changes.filter(requiresSlicerVerification).map(r=>{const classified=planned.results.find(p=>p.sourceId===r.sourceId&&p.extractedName===r.extractedName);const policy=slicerPolicy(classified);if(policy.status!=='self-contained-by-format')throw Error('Unresolved update slicer dependencies: '+r.originalPath);return {fileKey:r.fileKey,sha256:r.sha256,originalPath:r.originalPath,proposedPath:r.proposedPath,...policy};});
 const body={...prior,planHash:hash(plan),sourceIds:plan.rows.map(r=>r.id),sources:plan.rows.map(r=>ids.includes(r.id)?{id:r.id,filename:r.filename,status:'verified-source',members:additions.filter(a=>a.sourceId===r.id).length}:prior.sources.find(s=>s.id===r.id)).filter(Boolean),...(prior.policy==='routine-v2'?{optionalRecovery:prior.optionalRecovery.filter(e=>!ids.includes(e.id))}:{}),exceptions:prior.exceptions.filter(e=>!ids.includes(e.id)),filesSHA256:filesHash(rows),supplementary};delete body.evidenceSHA256;const completion=comparison?preservedCompletion(prior,rows):{...body,evidenceSHA256:hash(body)};verifiedCompletion(completion,plan.bundle,hash(plan),rows);
 const bytesToCopy=changes.reduce((n,r)=>n+r.bytes,0),backupBytes=replacements.reduce((n,r)=>n+r.replaces.bytes,0),space=await statfs(options.libraryRoot,{bigint:true});if(space.bavail*space.bsize<BigInt(bytesToCopy+backupBytes)+1024n**3n)throw Error('Insufficient update publication space.');
 const rechecked=await permanentRecoveryBaseline(baseline.recordPath,options);if(rechecked.recordSHA256!==baseline.recordSHA256||rechecked.manifestSHA256!==baseline.manifestSHA256||!same(rechecked.managementHashes,baseline.managementHashes))throw Error('Permanent baseline changed during update planning.');
 const {policyExcluded,redundantSources,...outstanding}=old.outstanding;const priorBinding={recordPath:baseline.recordPath,recordSHA256:baseline.recordSHA256,manifestSHA256:baseline.manifestSHA256,transactionId:baseline.transactionId,filesVerified:baseline.filesVerified,bytesVerified:baseline.bytesVerified};
 const publication={schemaVersion:1,bundle:plan.bundle,planHash:hash(plan),libraryRoot:baseline.libraryRoot,downloadRoot:options.downloadRoot,bundlePath:baseline.bundlePath,supplierCatalogueSnapshot:plan,...(layout?{layout}:{}),incrementalPrior:priorBinding,supplierUpdate:{type:'additive-supplier-update',previousPlan,currentPlan:plan,targetIds:ids,...(comparison?{mode:'existing-archive-content',comparison}:{})},incrementalTargetPlanHash:checked.planHash,stagingDirectory:checked.stagingDirectory,extractionDirectory:checked.extractionDirectory,rows,bytesToCopy,coverageVerified:true,publicationPerformed:false,inventoryUpdated:false,cleanupPerformed:false,status:'organised-coverage-verified',outstanding:{...outstanding,coverage:comparison?outstanding.coverage:coverage,dependencies:[...outstanding.dependencies.filter(d=>!replacements.some(r=>r.fileKey===d.fileKey)),...newDeps],completion,...(comparison?{retainedComparisonScopes:[...new Set([...(outstanding.retainedComparisonScopes??[]),checked.extractionDirectory])]}:{})}};
 validateAdditiveSuccessor(old,publication);return {...publication,approvalToken:hash(publication)};
}
