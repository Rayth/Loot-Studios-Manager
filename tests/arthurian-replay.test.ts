import {requireValue} from './require-value.ts';
import test from 'node:test';
import assert from 'node:assert/strict';
import {readFileSync} from 'node:fs';
import {describeMembers} from '../src/archive-inspection.mjs';
import {classifyExtracted} from '../src/file-classification.mjs';
import {planFileDestinations} from '../src/file-destinations.mjs';
import {auditFileDestinations} from '../src/coverage-audit.mjs';
import {finalContentReview} from '../src/final-content-review.mjs';
import {routineCoverage,safeRoutineSubset} from '../src/routine-partial.mjs';
import {canRecoverRoutine} from '../src/routine-processing.mjs';
import {missingVariantPlan} from '../src/variant-recovery.mjs';
import {privatePlan,approvedUrl} from '../src/download-engine.mjs';
import {supplementaryObservation} from '../src/coverage-completion.mjs';
import {resolveNoExistingMatch} from '../src/cross-bundle-policy.mjs';
const f: typeof import("./fixtures/arthurian-collapse-v106.json")=JSON.parse(readFileSync(new URL('./fixtures/arthurian-collapse-v106.json',import.meta.url),'utf8'));
const {plan,extraction}=f;
const record={url:plan.bundle,title:'Arthurian Collapse',category:'Fantasy',releaseDate:'2026-12'};
const opts={legacyInventory:{bundles:[]},inspect:async()=>({status:'absent'})};
const scan=async()=>({complete:true,issueCount:0,matches:[],issues:[]});
function replay(e=extraction){const inspection={...e,results:plan.rows.filter(r=>r.selection==='selected').map(row=>({...row,...describeMembers([],row,plan)}))};return planFileDestinations(classifyExtracted(inspection,e,plan,{routine:true,catalogue:record}),record);}
test('Arthurian actual 721-member extraction: all accounted, 614 permanent placements unchanged, genuine missing coverage remains',async()=>{
 const d=replay();assert.equal(d.filesVerified,721);assert.equal(d.planned,666);assert.equal(d.reviewCount,0);assert.equal(d.excluded,55);
 const placements=d.results.filter(r=>r.destinationStatus==='planned');for(const p of f.previousPlacements)assert(placements.some(r=>r.proposedPath===p.proposedPath&&r.bytes===p.bytes&&r.sha256===p.sha256),p.proposedPath);
 const chests=placements.filter(r=>r.originalPath.includes('KingsChest_32mm_LYCHEE/MordredChest'));assert.equal(chests.length,3);assert(chests.every(r=>r.kind==='Lychee'&&r.model.includes('Chest')));
 const base=placements.filter(r=>r.material==='FDM'&&r.model.includes('Base')&&r.originalPath.includes('BahamutsBase')&&r.kind==='printable'&&r.variant==='Unsupported');const small=base.filter(r=>r.scale==='75 mm'),large=base.filter(r=>r.scale==='Epic Scale');assert.equal(small.length,16);assert.equal(large.length,16);assert.equal(small.filter(r=>large.some(l=>l.sha256===r.sha256&&l.bytes===r.bytes)).length,5);
 assert(canRecoverRoutine(d,{allowOptionalReview:true,plan}));const a=await auditFileDestinations(plan,d,record,opts);const target=missingVariantPlan(plan,a);assert(target);assert.deepEqual(target.rows.filter(r=>r.selection==='selected').map(r=>r.filename).sort(),['Bust_Bases_Supported_Hollow.zip','Bust_Bases_Supported_SLICER.zip','Bust_Bases_UnSupported.zip']);
 const review=await finalContentReview(d,a,{scan});const subset=safeRoutineSubset(d,review,{audit:a});assert.equal(subset.planned,666);const coverage=routineCoverage(plan,d,review,f.supplementaryObservation);assert.equal(coverage.complete,false);assert.deepEqual(coverage.missingContent.map(r=>r.filename).sort(),['All_ArthurianCollapse_Prop.zip','Bust_Bases_Supported_Hollow.zip','Bust_Bases_Supported_SLICER.zip','Bust_Bases_UnSupported.zip']);
});
test('corroborated component groups fail closed if any member is unverified or mismatched',()=>{
 const e=structuredClone(extraction);const row=e.results.find(r=>r.originalPath.includes('KingsChest_32mm_LYCHEE/MordredChest'));requireValue(row).archiveCRCVerified=false;const fdm=e.results.find(r=>r.originalPath.includes('BahamutsBase_FDM/BahamutsBase_75mm_Altar'));requireValue(fdm).originalPath=requireValue(fdm).originalPath.replace('_Altar_','_UnexpectedPart_');const d=replay(e);assert(d.results.filter(r=>r.originalPath.includes('KingsChest_32mm_LYCHEE/MordredChest')).every(r=>r.destinationStatus==='review'));assert(d.results.filter(r=>r.originalPath.includes('BahamutsBase_FDM/BahamutsBase_75mm_')&&r.kind==='printable').every(r=>r.destinationStatus==='review'));
});
test('actual supplementary upload controls are approved, but arbitrary app ZIPs and unsafe URLs are not',()=>{
 const url=plan.bundle;const links=f.supplementaryObservation.unresolvedControls.map(c=>({text:c.text,url:c.location}));const raw={url,groups:[{title:'Heroes',items:[{miniId:'1',title:'Hero',links:[{material:'resin',scale:'32mm',unsupported:'https://new-dls.loot-studios.com/a/Hero.zip'}]}]},{title:'All Bundle',items:[{title:'All Bundle',is_all_bundle:true,links:[{material:'resin',scale:'Prop',all:'https://new-dls.loot-studios.com/a/All_Prop.zip'}]}]}],supplementary_candidates:links,supplementary_observation:{ready:true,controls:links}};const p=privatePlan(raw,url);const supplements=p.plan.rows.filter(r=>r.contexts.some(c=>c.kind==='supplement'));assert.equal(supplements.length,3);assert(supplements.every(r=>r.selection==='selected'&&p.urls.has(r.id)));assert.equal(supplements.filter(r=>r.contexts[0].asset==='statblocks-archive').length,1);assert.equal(requireValue(p.plan.rows.find(r=>r.filename==='All_Prop.zip')).selection,'selected');assert.equal(supplementaryObservation(raw,p.plan).complete,true);
 for(const bad of ['https://app.lootstudios.com/wp-content/uploads/2026/12/random.zip','https://app.lootstudios.com/wp-content/uploads/2026/12/Statblocks.zip?token=bad','https://app.lootstudios.com/wp-content/uploads/2026/12/%2e%2e%2fStatblocks.zip','https://app.lootstudios.com/wp-content/plugins/Statblocks.zip'])assert.throws(()=>approvedUrl(bad));
});
test('name-only cross-bundle lead requires complete scan with no actual matches',()=>{const lead={required:false,complete:false,candidates:[{evidence:'Legacy model-name match only; compare supplier IDs and actual hashes'}]};assert.equal(resolveNoExistingMatch(lead,{complete:true,issueCount:0,matches:[]}).complete,true);for(const s of [{complete:false,issueCount:0,matches:[]},{complete:true,issueCount:1,matches:[]},{complete:true,issueCount:0,matches:[{}]}])assert.equal(resolveNoExistingMatch(lead,s).complete,false);});
test('Arthurian routine review reaches independent bust recovery even when unrelated verified print needs classification',async()=>{
 const {runRoutineReview}=await import('../src/routine-processing.mjs');const d=replay();const row=d.results.find(r=>r.destinationStatus==='planned'&&r.role==='print'&&r.model&&!/bust/i.test(r.model));assert(row);row.destinationStatus='review';row.status='review';d.reviewCount++;d.planned--;
 const a=await auditFileDestinations(plan,d,record,opts);const target=missingVariantPlan(plan,a,{allowSelectedMissing:true});assert(target);assert.equal(canRecoverRoutine(d),false);assert.equal(canRecoverRoutine(d,{allowOptionalReview:true,plan}),true);
 for(const delta of [{sha256:'invalid'},{sourceId:'f'.repeat(24)},{sourceFilename:'wrong.zip'}]){const corrupt={...d,results:d.results.map(r=>r===row?{...r,...delta}:r)};assert.equal(canRecoverRoutine(corrupt,{allowOptionalReview:true,plan}),false);}
 const stages=[],selected=plan.rows.filter(r=>r.selection==='selected').length;let recoveryCalls=0;
 const run=await runRoutineReview(plan,{bundle:plan.bundle,planHash:d.planHash,stagingDirectory:d.stagingDirectory,selected,verified:selected,failed:0,notAttempted:0,publicationPerformed:false,coverageVerified:false},{allowPartial:true,guard:async()=>{},findExtractions:async()=>[{directory:d.extractionDirectory}],prepare:async()=>({destinations:d,audit:a}),recover:async prepared=>{recoveryCalls++;const p=missingVariantPlan(plan,prepared.audit,{allowSelectedMissing:true});assert.deepEqual(p.recoveryScope.candidateIds,target.recoveryScope.candidateIds);return {evidence:{status:'fixture-recovery-retained'}};},review:(d,a)=>finalContentReview(d,a,{scan}),progress:stage=>stages.push(stage)});
 assert.equal(recoveryCalls,1);assert(stages.includes('missing-variant-recovery'));assert.equal(run.status,'review-required');assert.equal(run.publicationPerformed,false);assert.equal(requireValue(run.destinations).results.find(r=>r===row).destinationStatus,'review');
});
