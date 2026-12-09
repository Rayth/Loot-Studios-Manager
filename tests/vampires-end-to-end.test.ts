import {requireValue} from './require-value.ts';
import test from 'node:test';
import assert from 'node:assert/strict';
import {readFileSync} from 'node:fs';
import {createHash} from 'node:crypto';
import {describeMembers} from '../src/archive-inspection.mjs';
import {classifyExtracted} from '../src/file-classification.mjs';
import {planFileDestinations} from '../src/file-destinations.mjs';
import {auditFileDestinations} from '../src/coverage-audit.mjs';
import {finalContentReview,slicerPolicy} from '../src/final-content-review.mjs';
import {classificationComparisonScope,classificationComparisonPlan} from '../src/classification-comparison.mjs';
import {resolveComparison} from '../src/comparison-resolution.mjs';
import {integrateClassifications} from '../src/recovered-integration.mjs';
import {missingVariantPlan} from '../src/variant-recovery.mjs';
import {safeRoutineSubset,routineCoverage} from '../src/routine-partial.mjs';
import {verifiedCompletion} from '../src/coverage-completion.mjs';
import {combineRoutineSuccessor} from '../src/routine-replay.mjs';
import {fullyAccounted,sameDuplicatePlacement} from '../src/organisation-policy.mjs';
const f: typeof import("./fixtures/vampires-panshaw-v104.json")=JSON.parse(readFileSync(new URL('./fixtures/vampires-panshaw-v104.json',import.meta.url),'utf8'));
const live: typeof import("./fixtures/vampires-panshaw-v105.json")=JSON.parse(readFileSync(new URL('./fixtures/vampires-panshaw-v105.json',import.meta.url),'utf8'));
const {plan,extraction}=f;
const record={url:plan.bundle,title:'Vampires in Panshaw',category:'Fantasy',releaseDate:'2020-09',journey:null};
const hash=(x:unknown)=>createHash('sha256').update(JSON.stringify(x)).digest('hex');
const options={legacyInventory:{bundles:[]},inspect:async()=>({status:'absent'})};
const scan=async()=>({complete:true,issueCount:0,matches:[],issues:[]});
const inspect=(p,e)=>({...e,issues:p.issues,results:p.rows.filter(r=>r.selection==='selected').map(r=>({...r,...describeMembers([],r,p)}))});
async function replay(){
 let d=planFileDestinations(classifyExtracted(inspect(plan,extraction),extraction,plan,{routine:true,catalogue:record}),record);
 const scope=classificationComparisonScope(plan,d),target=classificationComparisonPlan(plan,scope);
 const archives=live.comparisonArchives.filter(x=>scope.candidateIds.includes(x.id));assert.equal(scope.candidateIds.length,archives.length);
 const members=archives.flatMap(a=>a.memberEvidence.map(m=>({...m,sourceId:a.id})));
 const checked={bundle:plan.bundle,planHash:hash(target),coverageVerified:false,publicationPerformed:false,libraryRoot:d.libraryRoot,stagingDirectory:d.stagingDirectory+'-comparison',extractionDirectory:d.extractionDirectory+'-comparison',results:members,filesVerified:members.length};
 const compared=await resolveComparison(plan,d,scope,target,checked,record,options);d=compared.destinations;
 assert.equal(d.reviewCount,0);assert.equal(d.planned,321); // 322 incl placeholder
 const a=await auditFileDestinations(plan,d,record,options),recovery=missingVariantPlan(plan,a);assert(recovery);assert.equal(recovery.recoveryScope.candidateIds.length,4);
 const rr=live.recoveredRows;assert.deepEqual([...new Set(rr.map(x=>x.sourceId))].sort(),recovery.recoveryScope.candidateIds);
 const e={...extraction,planHash:hash(recovery),stagingDirectory:rr[0].sourceStagingDirectory,extractionDirectory:rr[0].sourceExtractionDirectory,results:rr.map(r=>Object.fromEntries(['sourceId','sourceFilename','sourceSHA256','originalPath','extractedName','kind','bytes','sha256','crc32','archiveCRCVerified','expectedCRC32'].map(k=>[k,r[k]]))),filesVerified:rr.length,issues:recovery.issues};
 const rec=classifyExtracted(inspect(recovery,e),e,recovery,{routine:true,catalogue:record});
 const integrated=await integrateClassifications(plan,a,d,recovery,rec,record,options);return integrated.destinations;
}
async function complete(d){const a=await auditFileDestinations(plan,d,record,options);const review=await finalContentReview(d,a,{scan});const c=routineCoverage(plan,d,review,live.supplementaryObservation);return {a,review,c,subset:safeRoutineSubset(d,review,{audit:a})};}
function assertComplete(d,result){const {a,review,c,subset}=result;assert.equal(d.filesVerified,326);assert.equal(d.planned,325);assert.equal(d.excluded,1);assert.equal(d.reviewCount,0);assert(fullyAccounted(d));assert.equal(review.dependencyCounts.selfContainedByFormat,48);assert.equal(review.dependencyCounts.unverified,0);assert.equal(review.dependencyCounts.functionallyTested,0);assert.equal(a.coverage.fallbackCandidates.length,0);assert.equal(subset.planned,325);assert.equal(subset.withheld.length,0);assert.equal(c.complete,true,JSON.stringify(c.missingContent));assert.equal(c.missingContent.length,0);assert.equal(c.sources.length,221);assert.equal(c.sources.filter(x=>x.status==='alternative-not-required').length,22);assert.equal(c.optionalRecovery.length,2);assert(verifiedCompletion(c,d.bundle,d.planHash,d.results.filter(r=>r.destinationStatus==='planned')));for(const p of live.previousPlacements)assert(d.results.some(r=>r.destinationStatus==='planned'&&r.proposedPath===p.proposedPath&&r.bytes===p.bytes&&r.sha256===p.sha256),p.proposedPath);}
test('Vampires original live extraction through actual comparison and fallback evidence to completed coverage',async()=>{const d=await replay();assertComplete(d,await complete(d));});
test('Vampires latest actual report: full final review, 221 receipts and successor preserve 277 files and add exactly 48',async()=>{const d=live.fullDestinations;const result=await complete(d);assertComplete(d,result);const rows=d.results.filter(r=>r.destinationStatus==='planned').map(r=>({...r,sourceDirectory:r.sourceExtractionDirectory??d.extractionDirectory,action:'copy-new'}));const paths=new Set(live.previousPlacements.map(r=>r.proposedPath));const old={bundle:d.bundle,bundlePath:d.bundlePath,libraryRoot:d.libraryRoot,rows:rows.filter(r=>paths.has(r.proposedPath)),outstanding:{completion:{policy:'routine-v2'}}};const next=combineRoutineSuccessor({...old,rows,planHash:d.planHash,coverageVerified:true,outstanding:{completion:result.c}},{bundle:d.bundle,bundleCompleted:false},old);assert.equal(next.rows.length,325);assert.equal(next.rows.filter(r=>r.priorPermanent&&r.action==='reuse-identical').length,277);assert.equal(next.rows.filter(r=>!r.priorPermanent&&r.variant==='Chitubox').length,48);assert(verifiedCompletion(next.outstanding.completion,d.bundle,d.planHash,next.rows));});
test('CHITUBOX policy is format-level only and never accepts unrelated, unclassified or FDM content',()=>{const r=live.fullDestinations.results.find(r=>r.kind==='Chitubox');assert.equal(slicerPolicy(r).status,'self-contained-by-format');assert.equal(slicerPolicy(r).functionalTested,false);for(const change of [{kind:'printable'},{material:'FDM'},{status:'review'},{variant:'Unsupported'},{role:'reference'},{originalPath:'unknown.chitubox2'},{originalPath:'unknown.ctb'}])assert.equal(slicerPolicy({...r,...change}).status,'unverified');});
test('CHITUBOX same-placement duplicates may be accounted for; different bytes, placement or material never are',()=>{const r=live.fullDestinations.results.find(r=>r.kind==='Chitubox');const second={...r,sourceId:'1'.repeat(24),extractedName:'999999.chitubox',fileKey:'other',originalPath:'other/'+requireValue(r).originalPath.split('/').at(-1)};assert(sameDuplicatePlacement(r,second));for(const change of [{sha256:'0'.repeat(64)},{proposedPath:requireValue(r).proposedPath+'other'},{material:'FDM'},{originalPath:'different.chitubox'}])assert(!sameDuplicatePlacement(r,{...second,...change}));});
test('verified empty unknown printable member is held separately while valid members publish; invalid metadata still fails closed',async()=>{
 const e=extraction.results.find(r=>r.bytes===0);const path='Empty_32mm.stl';const empty={...e,originalPath:path,extractedName:'999998.stl'};
 const input={...extraction,results:[...extraction.results,empty],filesVerified:extraction.results.length+1};
 const classified=classifyExtracted(inspect(plan,input),input,plan,{routine:true,catalogue:record});const row=classified.results.find(r=>r.extractedName===empty.extractedName);assert.equal(row.status,'review');assert.match(row.reasons[0],/zero-byte/);
 const d=planFileDestinations(classified,record);const a=await auditFileDestinations(plan,d,record,options);const review=await finalContentReview(d,a,{scan});const sub=safeRoutineSubset(d,review,{audit:a});assert(sub.planned>0);assert(sub.withheld.some(r=>r.extractedName===empty.extractedName));assert(!sub.results.some(r=>r.extractedName===empty.extractedName));assert(sub.retainedComparisonScopes.includes(d.extractionDirectory));
 const c=routineCoverage(plan,d,review,live.supplementaryObservation);assert.equal(c.complete,false);assert(c.missingContent.some(r=>r.originalPath===path));
 const invalid={...d,results:d.results.map(r=>r.extractedName===empty.extractedName?{...r,sha256:'wrong'}:r)};await assert.rejects(auditFileDestinations(plan,invalid,record,options),/Invalid verified fingerprint/);
 const forced=planFileDestinations({...classified,results:[{...classified.results.find(r=>r.kind==='printable'&&r.status==='classified'),bytes:0,sha256:requireValue(e).sha256}]},record);assert.equal(forced.reviewCount,1);assert.match(forced.results[0].destinationReasons[0],/Zero-byte/);
});
test('selected aggregate containing only exact redundant printable members is accounted for; a changed member remains recovery',async()=>{
 const d=structuredClone(live.fullDestinations);const p=structuredClone(plan);const canonical=d.results.find(r=>r.kind==='Chitubox');const id='f'.repeat(24);p.rows.push({id,filename:'Duplicate_32mm.zip',host:'old-dls.loot-studios.com',contexts:[{kind:'category-archive',group:requireValue(canonical).group,material:'Resin',scale:requireValue(canonical).scale,variant:'Chitubox',field:'slicer'}],selection:'selected',proposedCoverage:[]});p.counts.selected++;p.counts.candidates++;
 const duplicate={...canonical,sourceId:id,sourceFilename:'Duplicate_32mm.zip',extractedName:'999999.chitubox',fileKey:'base:999999.chitubox',originalPath:'other/'+requireValue(canonical).originalPath.split('/').at(-1),destinationStatus:'excluded',duplicateOf:requireValue(canonical).fileKey,publicationChecks:[]};
 d.results.push(duplicate);d.planHash=hash(p);d.filesVerified++;d.excluded++;
 const a=await auditFileDestinations(p,d,record,options);const review=await finalContentReview(d,a,{scan});const c=routineCoverage(p,d,review,live.supplementaryObservation);assert.equal(c.complete,true,JSON.stringify(c.missingContent));assert.equal(requireValue(c.sources.find(r=>r.id===id)).status,'verified-source');
 const bad={...d,results:d.results.map(r=>r===duplicate?{...r,sha256:'0'.repeat(64)}:r)};const b=routineCoverage(p,bad,review,live.supplementaryObservation);assert.equal(b.complete,false);assert(b.missingContent.some(r=>r.id===id));
});
