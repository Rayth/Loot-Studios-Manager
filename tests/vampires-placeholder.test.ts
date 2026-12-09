import test from 'node:test';
import assert from 'node:assert/strict';
import {readFileSync} from 'node:fs';
import {describeMembers} from '../src/archive-inspection.mjs';
import {classifyExtracted} from '../src/file-classification.mjs';
import {planFileDestinations} from '../src/file-destinations.mjs';
import {auditFileDestinations,duplicateGroups} from '../src/coverage-audit.mjs';
import {finalContentReview} from '../src/final-content-review.mjs';
import {isMetadataExclusion} from '../src/organisation-policy.mjs';
import {safeRoutineSubset,routineCoverage} from '../src/routine-partial.mjs';
const f: typeof import("./fixtures/vampires-panshaw-v104.json")=JSON.parse(readFileSync(new URL('./fixtures/vampires-panshaw-v104.json',import.meta.url),'utf8'));
const record={url:f.plan.bundle,title:'Vampires in Panshaw',category:'Fantasy',releaseDate:'2020-09',journey:null};
function classify(extraction=f.extraction){const plan=f.plan;const inspection={...extraction,issues:plan.issues,results:plan.rows.filter(r=>r.selection==='selected').map(r=>({...r,...describeMembers([],r,plan)}))};return classifyExtracted(inspection,extraction,plan,{routine:true,catalogue:record});}
test('Vampires actual report passes destination and coverage audit without publishing the empty placeholder',async()=>{const d=planFileDestinations(classify(),record);const empty=d.results.find(r=>r.bytes===0);assert.equal(d.filesVerified,322);assert.equal(empty.role,'supplier-empty-placeholder');assert(isMetadataExclusion(empty));assert.equal(empty.proposedPath,null);const a=await auditFileDestinations(f.plan,d,record,{legacyInventory:{bundles:[]},inspect:async()=>({status:'absent'})});const review=await finalContentReview(d,a,{scan:async()=>({complete:true,issueCount:0,matches:[],issues:[]})});const subset=safeRoutineSubset(d,review,{audit:a});assert(subset);assert(subset.results.includes(empty));assert(!subset.withheld.includes(empty));assert(subset.planned>0);const coverage=routineCoverage(f.plan,d,review,f.supplementaryObservation);assert(!coverage.missingContent.some(r=>r.originalPath===empty.originalPath));console.log('Vampires replay:',JSON.stringify({planned:d.planned,excluded:d.excluded,review:d.reviewCount,safe:subset.planned,withheld:subset.withheld.length,coverageComplete:coverage.complete,missing:coverage.missingContent.slice(0,5),optional:coverage.optionalRecovery.length}));});
test('unknown empty files and altered placeholder evidence are not policy exclusions',()=>{const e=f.extraction.results.find(r=>r.bytes===0);for(const changes of [{originalPath:'model.stl',extractedName:'000290.stl'},{originalPath:'instructions.txt'},{sha256:'a'.repeat(64)},{archiveCRCVerified:false},{bytes:1}]){const x={...f.extraction,results:[{...e,...changes}],filesVerified:1};const d=planFileDestinations(classify(x),record);assert(!isMetadataExclusion(d.results[0]));}assert.throws(()=>duplicateGroups([{...e,originalPath:'model.stl'}]),/Invalid verified fingerprint/);});
