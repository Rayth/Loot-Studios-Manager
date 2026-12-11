import test from 'node:test';
import assert from 'node:assert/strict';
import {createHash} from 'node:crypto';
import {auditCandidates} from '../src/coverage-audit.mjs';
import {catalogueAlternativeContexts} from '../src/catalogue-coverage-scope.mjs';
import {routineCoverage} from '../src/routine-partial.mjs';
import {assessCompletion,completionTargets,verifiedCompletion} from '../src/coverage-completion.mjs';

const hash=(x:unknown)=>createHash('sha256').update(JSON.stringify(x)).digest('hex');
// Reproduce the Orconspiracy legacy catalogue pattern: the individual
// archive says Supported, but the category and verified STL paths say Solid.
// Synthetic fingerprints, paths and IDs; no owner library data in the fixture.
function fixture(variant='Presupported Solid'){
 const bundle='https://app.lootstudios.com/bundle/coverage-test/',field=variant==='Presupported Hollow'?'hollow':'solid';
 const material='Resin',scale='32 mm',group='Heroes';
 const members=['Merric','Natasha','Orianna'].map((model,i)=>({id:String(i+1).repeat(24),filename:`${model}_32mm_Supported.zip`,selection:'fallback',contexts:[{kind:'individual',modelId:String(i+1),model,group,material,scale,variant:'Presupported',field}],proposedCoverage:[]}));
 const bulk={id:'a'.repeat(24),filename:'DownloadAll_32mm.zip',selection:'selected',contexts:[{kind:'bundle-archive',group:null,material,scale,variant:'Aggregate',field:'all'}],proposedCoverage:members.map(r=>r.id)};
 const alternative={id:'b'.repeat(24),filename:`Heroes_32mm_Supported_${field}.zip`,selection:'alternative',contexts:[{kind:'category-archive',group,material,scale,variant,field}],proposedCoverage:[]};
 const plan={bundle,modelCount:members.length,rows:[bulk,...members,alternative],issues:[]};
 const planHash=hash(plan);
 const results=members.flatMap(({contexts:[c]})=>['Body','Base'].map(part=>({sourceId:bulk.id,originalPath:`DownloadAll_32mm/1 - Heroes/Heroes_32mm_Supported_${field}/${c.model}_32mm_Supported/32mm_${c.model}_${part}_Supported.stl`,proposedPath:`library/${c.model}/${part}.stl`,extractedName:`${c.model}_${part}.stl`,modelId:c.modelId,model:c.model,group,material,scale,role:'print',variant,bytes:123,sha256:hash([c.model,part]),status:'classified',destinationStatus:'planned'})));
 const dest={bundle,planHash,results,reviewCount:0,planned:results.length};
 const review={bundle,planHash,dependencyCounts:{unverified:0},libraryComparison:{complete:true,matches:[],issueCount:0},crossBundle:{required:false,complete:false,candidates:[]}};
 const supplementary={bundle,planHash,complete:true,controlCount:0};
 return {plan,dest,review,supplementary,alternative};
}
const evaluate=(f:ReturnType<typeof fixture>)=>routineCoverage(f.plan,f.dest,f.review,f.supplementary);
const historical=(f:ReturnType<typeof fixture>)=>assessCompletion(f.plan,f.dest,{...f.review,coverage:auditCandidates(f.plan,f.dest)},f.supplementary);
const missing=(f:ReturnType<typeof fixture>)=>evaluate(f).missingContent.some(r=>r.id===f.alternative.id);
for(const variant of ['Presupported Solid','Presupported Hollow'])test(`generic individual ${variant} requires actual concrete variant evidence in both completion paths`,()=>{
 const f=fixture(variant),c=evaluate(f),h=historical(f);
 assert.equal(c.complete,true,JSON.stringify(c.missingContent));assert.equal(h.complete,true,JSON.stringify(h.reasons));
 const source=c.sources.find(r=>r.id===f.alternative.id);assert.equal(source?.status,'alternative-not-required');assert.equal(source?.contexts?.length,3);assert.equal(source?.contexts?.reduce((n,r)=>n+r.matchingFiles.length,0),6);assert.ok(source?.contexts?.every(r=>r.concreteVariant===variant));
 assert.deepEqual(completionTargets(f.plan,f.dest),[]);assert.equal(verifiedCompletion(c,f.plan.bundle,f.dest.planHash,f.dest.results),true);assert.equal(verifiedCompletion(h,f.plan.bundle,f.dest.planHash,f.dest.results),true);
 // Ordinary audits retain the existing schema, without new inferred evidence.
 assert.equal(catalogueAlternativeContexts(f.alternative,auditCandidates(f.plan,f.dest).rows),null);
});
test('wrong concrete variant and generic-only members never satisfy narrower catalogue coverage',()=>{
 for(const variant of ['Presupported Hollow','Presupported']){const f=fixture();f.dest.results=f.dest.results.map(r=>r.modelId==='2'?{...r,variant}:r);assert.equal(missing(f),true);assert.equal(historical(f).complete,false);assert.ok(completionTargets(f.plan,f.dest).includes(f.alternative.id));}
});
test('missing, wrong-scope, unclassified or invalid-fingerprint members cannot establish a concrete variant',()=>{
 for(const change of [{group:'Enemies'},{scale:'75 mm'},{material:'FDM'},{modelId:'other'},{role:'reference'},{sourceId:'unrelated'},{status:'review'},{destinationStatus:'review'},{bytes:0},{sha256:'bad'}]){const f=fixture();f.dest.results=f.dest.results.map(r=>r.modelId==='2'?{...r,...change}:r);
 assert.equal(missing(f),true,JSON.stringify(change));assert.ok(completionTargets(f.plan,f.dest).includes(f.alternative.id),JSON.stringify(change));}
 const f=fixture();f.dest.results=f.dest.results.filter(r=>r.modelId!=='2');f.dest.planned=f.dest.results.length;assert.equal(missing(f),true);
});
test('a solid delivery does not enlarge the scope of a separate hollow category',()=>{
 const f=fixture();const c=f.alternative.contexts[0];const hollow={...f.alternative,id:'c'.repeat(24),filename:'Heroes_32mm_Supported_Hollow.zip',contexts:[{...c,variant:'Presupported Hollow',field:'hollow'}]};
 const narrow={id:'d'.repeat(24),filename:'Natasha_32mm_Supported_Hollow.zip',selection:'fallback',contexts:[{...f.plan.rows[2].contexts[0],variant:'Presupported Hollow',field:'hollow'}],proposedCoverage:[]};f.plan.rows.push(hollow,narrow);f.plan.rows[0].proposedCoverage.push(narrow.id);f.dest.results.push({...f.dest.results[2],variant:'Presupported Hollow',originalPath:'Natasha_Hollow_Supported.stl',proposedPath:'library/Natasha/Hollow.stl',extractedName:'Natasha_Hollow.stl'});f.dest.planned=f.dest.results.length;f.dest.planHash=f.review.planHash=f.supplementary.planHash=hash(f.plan);
 assert.equal(evaluate(f).complete,true);assert.equal(historical(f).complete,true);
});
test('selected category still requires direct placement, despite matching legacy catalogue coverage',()=>{
 const f=fixture();f.alternative.selection='selected';f.dest.planHash=f.review.planHash=f.supplementary.planHash=hash(f.plan);
 assert.equal(missing(f),true);assert.equal(historical(f).complete,false);assert.ok(completionTargets(f.plan,f.dest).includes(f.alternative.id));assert.match(evaluate(f).missingContent.find(r=>r.id===f.alternative.id)?.reason??'',/^Selected printable/);
});

test('mixed narrow category is targeted for real recovery, not treated as covered',async()=>{
 const {alternativeRecoveryScopes}=await import('../src/coverage-audit.mjs');const {missingVariantPlan}=await import('../src/variant-recovery.mjs');
 const f=fixture();f.dest.results=f.dest.results.map(r=>r.modelId==='2'?{...r,variant:'Presupported Hollow'}:r);
 const scopes=alternativeRecoveryScopes(f.plan,f.dest);assert.deepEqual(scopes,[{id:f.alternative.id,coverageIds:f.plan.rows.slice(1,4).map(r=>r.id)}]);
 const audit={bundle:f.plan.bundle,planHash:f.dest.planHash,coverageVerified:false,publicationPerformed:false,previewOnly:true,coverage:{...auditCandidates(f.plan,f.dest,{includeConcreteVariants:true}),alternativeRecoveryScopes:scopes}};
 assert.equal(missing(f),true);assert.equal(missingVariantPlan(f.plan,audit),null);const target=missingVariantPlan(f.plan,audit,{allowSelectedMissing:true});assert.ok(target);assert.deepEqual(target.recoveryScope.candidateIds,[f.alternative.id]);assert.deepEqual(target.rows.find(r=>r.id===f.alternative.id)?.proposedCoverage,scopes[0].coverageIds);
 assert.throws(()=>missingVariantPlan(f.plan,{...audit,coverage:{...audit.coverage,alternativeRecoveryScopes:[{...scopes[0],coverageIds:scopes[0].coverageIds.slice(1)}]}},{allowSelectedMissing:true}),/Invalid category recovery candidate/);
 assert.deepEqual(alternativeRecoveryScopes(f.plan,{...f.dest,results:f.dest.results.filter(r=>r.modelId!=='2')}),[]);
 const complete=fixture();assert.deepEqual(alternativeRecoveryScopes(complete.plan,complete.dest),[]);
 // Verified alternative members satisfy the archive only after inspection;
 // no change to the generic model's existing hollow placement is required.
 const rows=f.dest.results.filter(r=>r.modelId==='1').map(r=>({...r,sourceId:f.alternative.id,originalPath:r.originalPath.replace('DownloadAll_32mm/1 - Heroes/',''),extractedName:'alt-'+r.extractedName,proposedPath:'alt/'+r.proposedPath}));
 f.dest.results.push(...rows);f.dest.planned=f.dest.results.length;assert.equal(evaluate(f).complete,true);
});

test('targeted category archive identifies a generic supported member by verified explicit delivery, not a contradictory hollow member',async()=>{
 const {alternativeRecoveryScopes}=await import('../src/coverage-audit.mjs');const {missingVariantPlan}=await import('../src/variant-recovery.mjs');const {classifyExtracted}=await import('../src/file-classification.mjs');
 const f=fixture();f.dest.results=f.dest.results.map(r=>r.modelId==='2'?{...r,variant:'Presupported Hollow'}:r);
 const audit={bundle:f.plan.bundle,planHash:f.dest.planHash,coverageVerified:false,publicationPerformed:false,previewOnly:true,coverage:{...auditCandidates(f.plan,f.dest,{includeConcreteVariants:true}),alternativeRecoveryScopes:alternativeRecoveryScopes(f.plan,f.dest)}};
 const target=missingVariantPlan(f.plan,audit,{allowSelectedMissing:true});const src=target.rows.find(r=>r.id===f.alternative.id);const sha256=hash('verified archive');const originalPath='Merric_32mm_Supported/32mm_Merric_Supported.stl';
 const file={sourceId:src.id,sourceFilename:src.filename,sourceSHA256:sha256,originalPath,extractedName:'000001.stl',bytes:123,sha256:hash('member'),crc32:'12345678',expectedCRC32:'12345678',archiveCRCVerified:true};const inspection={bundle:f.plan.bundle,libraryRoot:'E:\\STL',stagingDirectory:'E:\\STL\\_Downloads\\stl-trial-test',planHash:hash(target),results:[{...src,sha256,modelCandidates:f.plan.rows.slice(1,4).map(r=>r.contexts[0])}],issues:[]};const extraction={extractionDirectory:inspection.stagingDirectory+'\\extracted-test',results:[file,{...file,originalPath:'Merric_32mm_Supported_Hollow/32mm_Merric_Hollow_Supported.stl',extractedName:'000002.stl',sha256:hash('hollow')}]};
 const out=classifyExtracted(inspection,extraction,target,{routine:true});assert.equal(out.results[0].status,'classified',JSON.stringify(out.results[0]));assert.equal(out.results[0].variant,'Presupported Solid');assert.equal(out.results[1].status,'review');
});
