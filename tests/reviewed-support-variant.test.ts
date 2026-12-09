import {requireValue} from './require-value.ts';
import test from 'node:test';
import assert from 'node:assert/strict';
import {readFileSync} from 'node:fs';
import {classifyExtracted} from '../src/file-classification.mjs';
import {planFileDestinations} from '../src/file-destinations.mjs';
import {classificationComparisonScope} from '../src/classification-comparison.mjs';
import {resolveComparison} from '../src/comparison-resolution.mjs';
import {classificationChoices,reviewClassificationRows,validateClassificationDecisions,applyClassificationDecisions} from '../src/manual-classification.mjs';
import {reviewedSupportVariant} from '../src/reviewed-support-variant.mjs';
import {auditCandidates} from '../src/coverage-audit.mjs';
import {finalContentReview} from '../src/final-content-review.mjs';
import {routineCoverage} from '../src/routine-partial.mjs';
import {verifiedCompletion} from '../src/coverage-completion.mjs';
import {validateIpcArguments} from '../src/ipc-policy.mjs';
const f: typeof import("./fixtures/osohnit-reward-v1013.json")=JSON.parse(readFileSync(new URL('./fixtures/osohnit-reward-v1013.json',import.meta.url),'utf8'));
const {plan,record,fullDestinations:dest}=f;
const pending=dest.results.filter(r=>r.destinationStatus==='review');
const requests=()=>reviewClassificationRows(plan,dest).map(r=>({key:r.key,modelId:r.modelId,material:r.material,scale:r.scale??null,variant:r.variant,alias:r.alias}));
const preserved=d=>{for(const p of f.priorPlacements)assert.ok(d.results.some(r=>r.destinationStatus==='planned'&&r.proposedPath===p.proposedPath&&r.bytes===p.bytes&&r.sha256===p.sha256),p.proposedPath);};
test('recorded Osohnit recovery exposes all 38 editable files with exact unscaled Resin variant and valid IPC payload',()=>{
 assert.equal(pending.length,38);const req=requests();assert.equal(req.length,38);assert(req.every(r=>r.modelId==='8269'&&r.material==='Resin'&&r.scale===null&&r.alias==='Statue Osohnit'));assert.equal(req.filter(r=>r.variant==='Presupported Hollow').length,19);assert.equal(req.filter(r=>r.variant==='Presupported Solid').length,19);validateIpcArguments('catalogue:save-classification-review',[plan.bundle,req]);const decisions=validateClassificationDecisions(plan,dest,req);const d=planFileDestinations(applyClassificationDecisions(plan,dest,decisions),record);assert.equal(d.planned,98);assert.equal(d.reviewCount,0);preserved(d);assert.throws(()=>validateClassificationDecisions(plan,dest,[{...req[0],variant:'Presupported Solid'}]));assert.throws(()=>validateClassificationDecisions(plan,dest,[{...req[0],modelId:'8268'}]));
});
test('reviewed support scope rejects unverified, conflicting, unrelated or non-individual evidence',()=>{
 const r=pending[0],source=plan.rows.find(s=>s.id===r.sourceId),c=requireValue(source).contexts[0];assert.equal(reviewedSupportVariant(c,source,r),'Presupported Hollow');
 for(const member of [{...r,sourceId:'a'.repeat(24)},{...r,sourceFilename:'unrelated.zip'},{...r,originalPath:r.originalPath.replace('Hollow/','Solid/')},{...r,originalPath:r.originalPath.replace('_Supported.stl','_Unsupported.stl')},{...r,originalPath:r.originalPath.replace('_Supported.stl','_Solid_Supported.stl')},{...r,bytes:0},{...r,sha256:'bad'}])assert.equal(reviewedSupportVariant(c,source,member),null);
 assert.equal(reviewedSupportVariant(c,{...source,selection:'fallback'},r),null);assert.equal(reviewedSupportVariant(c,{...source,contexts:[c,c]},r),null);assert.equal(reviewedSupportVariant({...c,field:'solid'},source,r),null);assert.equal(classificationChoices(plan,{...r,archiveCRCVerified:false},dest.results).length,0);assert.equal(classificationChoices(plan,{...r,originalPath:'75mm/'+r.originalPath},dest.results).length,0);
 const wrong={...r,status:'classified',variant:'Presupported Solid'};assert.notEqual(requireValue(auditCandidates(plan,{...dest,results:[wrong]}).rows.find(x=>x.id===r.sourceId)).status,'direct-evidence');
});
test('fresh reward replay resolves all 98 placements automatically, preserves 60 previous paths and achieves complete required coverage',async()=>{
 const inspection={...f.extraction,results:plan.rows.map(p=>({...p,verifiedSupplementArchive:p.contexts.some(c=>c.asset==='statblocks-archive'),bytes:f.extraction.results.find(r=>r.sourceId===p.id)?.bytes,sha256:f.extraction.results.find(r=>r.sourceId===p.id)?.sourceSHA256}))};
 const base=planFileDestinations(classifyExtracted(inspection,f.extraction,plan,{routine:true,catalogue:record}),record);const scope=classificationComparisonScope(plan,base);assert.equal(scope.status,'no-additional-candidates');const {destinations:d,audit}=await resolveComparison(plan,base,scope,null,null,record,{legacyInventory:{bundles:[]},inspect:async()=>({status:'absent'})});assert.equal(d.planned,98);assert.equal(d.reviewCount,0);assert.equal(d.excluded,0);preserved(d);assert.equal(audit.coverage.counts['direct-evidence'],16);assert.equal(audit.coverage.fallbackCandidates.length,0);assert.equal(new Set(d.results.map(r=>r.proposedPath.toLowerCase())).size,98);const review=await finalContentReview(d,audit,{scan:async()=>({complete:true,issueCount:0,matches:[],issues:[]})});const done=routineCoverage(plan,d,review,f.supplementaryObservation);assert.equal(done.complete,true,JSON.stringify(done.missingContent));assert.deepEqual(done.missingContent,[]);assert.equal(verifiedCompletion(done,plan.bundle,d.planHash,d.results),true);
});
