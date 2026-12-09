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
const fixture: typeof import("./fixtures/heros-canholder-v102.json")=JSON.parse(readFileSync(new URL('./fixtures/heros-canholder-v102.json',import.meta.url),'utf8'));
function replay(f=structuredClone(fixture)){
 const {plan,extraction}=f;
 const record={url:plan.bundle,title:'Heros Canholder and Mini Dice Tower',category:'Welcome Packs',releaseDate:'2026-02'};
 const inspection={...extraction,issues:plan.issues,results:plan.rows.filter(r=>r.selection==='selected').map(r=>({...r,...describeMembers([],r,plan)}))};
 const c=classifyExtracted(inspection,extraction,plan,{routine:true,catalogue:record});
 const d=planFileDestinations(c,record);return {plan,record,c,d};
}
test('live Canholder report: mixed aggregate category and bundle contexts account for nine identical FDM members without changing 39 prior placements',async()=>{
 const {plan,record,c,d}=replay();assert.equal(c.results.filter(r=>r.mixedMaterialEvidence).length,9);assert.equal(d.reviewCount,0,JSON.stringify(d.results.filter(r=>r.destinationStatus==='review')));assert.equal(d.planned,39);assert.equal(d.excluded,9);
 const actual=d.results.filter(r=>r.destinationStatus==='planned').map(r=>({sha256:r.sha256,bytes:r.bytes,proposedPath:r.proposedPath}));
 assert.deepEqual(actual.sort((a,b)=>a.proposedPath.localeCompare(b.proposedPath)),fixture.previousPlacements.sort((a,b)=>a.proposedPath.localeCompare(b.proposedPath)));
 const a=await auditFileDestinations(plan,d,record,{legacyInventory:{bundles:[]},inspect:async()=>({status:'absent'})});const review=await finalContentReview(d,a,{scan:async()=>({complete:true,issueCount:0,matches:[],issues:[]})});const coverage=routineCoverage(plan,d,review,fixture.supplementaryObservation);assert.equal(coverage.complete,true,JSON.stringify(coverage.missingContent));assert.equal(safeRoutineSubset(d,review,{audit:a}).withheld.length,0);assert.equal(a.coverage.fallbackCandidates.length,0);
});
test('changed embedded FDM fingerprint is not excluded even when category context is unspecified',()=>{const f=structuredClone(fixture);const r=f.extraction.results.find(r=>r.sourceFilename.startsWith('All_')&&r.originalPath.includes('_FDM/'));requireValue(r).sha256='0'.repeat(64);const {c,d}=replay(f);assert.equal(c.results.filter(r=>r.mixedMaterialEvidence).length,8);assert.equal(d.excluded,8);assert.equal(d.reviewCount,1);});
test('unrelated category scope does not authorize mixed-material duplicate resolution',()=>{const f=structuredClone(fixture);const bulk=f.plan.rows.find(r=>r.filename.startsWith('All_'));requireValue(bulk).contexts.find(c=>c.kind==='category-archive').group='Unrelated model group';const {c,d}=replay(f);assert.equal(c.results.filter(r=>r.mixedMaterialEvidence).length,0);assert(d.reviewCount>0);});
