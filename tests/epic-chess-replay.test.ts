import {requireValue} from './require-value.ts';
import test from 'node:test';
import assert from 'node:assert/strict';
import {readFileSync} from 'node:fs';
import {describeMembers} from '../src/archive-inspection.mjs';
import {classifyExtracted} from '../src/file-classification.mjs';
import {planFileDestinations} from '../src/file-destinations.mjs';
import {auditFileDestinations} from '../src/coverage-audit.mjs';
import {finalContentReview} from '../src/final-content-review.mjs';
import {classificationComparisonScope,classificationComparisonPlan} from '../src/classification-comparison.mjs';
import {resolveComparison} from '../src/comparison-resolution.mjs';
import {createHash} from 'node:crypto';
import {routineCoverage,safeRoutineSubset} from '../src/routine-partial.mjs';
const f: typeof import("./fixtures/epic-chess-v103.json")=JSON.parse(readFileSync(new URL('./fixtures/epic-chess-v103.json',import.meta.url),'utf8'));
async function replay(f){const {plan,extraction}=f; const record={url:plan.bundle,title:'Epic Fantasy Chess',category:'Special Projects',releaseDate:'2025-10',journey:null};
const inspection={...extraction,issues:plan.issues,results:plan.rows.filter(r=>r.selection==='selected').map(r=>({...r,...describeMembers([],r,plan)}))};
const c=classifyExtracted(inspection,extraction,plan,{routine:true,catalogue:record});
let d=planFileDestinations(c,record); const scope=classificationComparisonScope(plan,d);const target=classificationComparisonPlan(plan,scope);const archives=f.comparisonArchives.filter(x=>scope.candidateIds.includes(x.id)); assert.equal(scope.candidateIds.length,archives.length);const members=archives.flatMap(a=>a.memberEvidence.map(m=>({...m,sourceId:a.id})));const checked={bundle:plan.bundle,planHash:createHash('sha256').update(JSON.stringify(target)).digest('hex'),coverageVerified:false,publicationPerformed:false,libraryRoot:d.libraryRoot,stagingDirectory:d.stagingDirectory+'-comparison',extractionDirectory:d.extractionDirectory+'-comparison',results:members,filesVerified:members.length};d=(await resolveComparison(plan,d,scope,target,checked,record,{legacyInventory:{bundles:[]},inspect:async()=>({status:'absent'})})).destinations;
const a=await auditFileDestinations(plan,d,record,{legacyInventory:{bundles:[]},inspect:async()=>({status:'absent'})});const review=await finalContentReview(d,a,{scan:async()=>({complete:true,issueCount:0,matches:[],issues:[]})});const coverage=routineCoverage(plan,d,review,f.supplementaryObservation);return {d,a,review,coverage};}

test('Epic Fantasy Chess live report and independent comparison evidence: publish 13 missing files without moving any prior placement',async()=>{
 const {d,a,review,coverage}=await replay(structuredClone(f));
 assert.equal(d.filesVerified,256);assert.equal(d.planned,208);assert.equal(d.excluded,48);assert.equal(d.reviewCount,0);
 assert.equal(a.coverage.fallbackCandidates.length,0);assert.equal(coverage.complete,true,JSON.stringify(coverage.missingContent));assert.equal(safeRoutineSubset(d,review,{audit:a}).withheld.length,0);
 for(const p of f.previousPlacements)assert(d.results.some(y=>y.destinationStatus==='planned'&&y.proposedPath===p.proposedPath&&y.sha256===p.sha256&&y.bytes===p.bytes),p.proposedPath);
 assert.equal(d.results.filter(x=>x.destinationStatus==='planned'&&x.variant==='3MF').length,1);
 assert.equal(coverage.sources.filter(x=>x.status==='alternative-not-required').length,3);
});

test('material suffix aliases stay tied to matching material; FDM project exception requires verified CRC',async()=>{
 const {officialAliases,prefixLength}=await import('../src/model-aliases.mjs');
 assert.equal(prefixLength('DarkBishop',officialAliases({model:'Dark Bishop (FDM)',material:'FDM',modelId:'test'},{rows:[]})),1);
 assert.equal(prefixLength('DarkBishop',officialAliases({model:'Dark Bishop (FDM)',material:'Resin',modelId:'test'},{rows:[]})),0);
 const g=structuredClone(f);const file=g.extraction.results.find(x=>x.extractedName==='000227.3mf');requireValue(file).archiveCRCVerified=false;
 const {plan,extraction}=g;const inspection={...extraction,issues:plan.issues,results:plan.rows.filter(r=>r.selection==='selected').map(r=>({...r,...describeMembers([],r,plan)}))};
 const c=classifyExtracted(inspection,extraction,plan,{routine:true});
 assert(c.results.find(x=>x.extractedName==='000227.3mf').reasons.includes('Print variant conflicts with delivery context'));
 assert.equal(c.results.find(x=>x.extractedName==='000017.3mf').status,'review');
});
test('changed embedded board project cannot be accounted for as a duplicate',()=>{
 const g=structuredClone(f);requireValue(g.extraction.results.find(x=>x.extractedName==='000017.3mf')).sha256='0'.repeat(64);
 const {plan,extraction}=g;const inspection={...extraction,issues:plan.issues,results:plan.rows.filter(r=>r.selection==='selected').map(r=>({...r,...describeMembers([],r,plan)}))};
 const c=classifyExtracted(inspection,extraction,plan,{routine:true});assert.equal(c.results.find(x=>x.extractedName==='000017.3mf').status,'review');
});
