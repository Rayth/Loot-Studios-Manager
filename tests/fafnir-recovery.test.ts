import test from 'node:test';
import assert from 'node:assert/strict';
import {createHash} from 'node:crypto';
import {classifyExtracted} from '../src/file-classification.mjs';
import {planFileDestinations} from '../src/file-destinations.mjs';
import {auditCandidates} from '../src/coverage-audit.mjs';
import {missingVariantPlan} from '../src/variant-recovery.mjs';
import {runRoutineReview,canRecoverRoutine} from '../src/routine-processing.mjs';
const bundle='https://app.lootstudios.com/bundle/fafnir-corruption-incarnate/';
const model='Fafnir, Corruption Incarnate';
const main={modelId:'8456',model,group:model};
const one={modelId:'8536',model:model+' One piece',group:model};
const ref={id:'8145d926c09b7de48af3fb5b',filename:'JN2210DC01-render-resin.png',contexts:[{kind:'reference',...main},{kind:'reference',...one}],selection:'selected',proposedCoverage:[]};
const child={id:'ee552a10e5e02ef03de8e97b',filename:'Fafnir_32mm_OnePiece.zip',contexts:[{kind:'individual',...one,material:'Resin',scale:'32 mm',variant:'Unsupported',field:'unsupported'}],selection:'fallback',proposedCoverage:[]};
const normal={id:'09fe3a75bca4c1d8dff797df',filename:'Fafnir_32mm_NoSupports.zip',contexts:[{kind:'individual',...main,material:'Resin',scale:'32 mm',variant:'Unsupported',field:'unsupported'}],selection:'fallback',proposedCoverage:[]};
const bulk={id:'5ab5786916a1c9157df95b38',filename:'All_32mm_FafnirCorruptionIncarnate.zip',contexts:[{kind:'bundle-archive',material:'Resin',scale:'32 mm',variant:'Aggregate'}],modelCandidates:[main,one],selection:'selected',proposedCoverage:[normal.id,child.id]};
const plan={bundle,modelCount:2,counts:{candidates:4,selected:2,fallback:2,alternative:0},rows:[bulk,ref,normal,child],issues:[],previewOnly:true};
const planHash=createHash('sha256').update(JSON.stringify(plan)).digest('hex');
const record={url:bundle,title:model,category:'Special Projects',releaseDate:'2022-12'};
const file=(source:any,originalPath:string,n=1)=>({sourceId:source.id,sourceFilename:source.filename,originalPath,extractedName:String(n).padStart(6,'0')+'.'+originalPath.split('.').at(-1),sha256:'a'.repeat(64),bytes:1});
const classify=(sources:any[],files:any[],p:any=plan)=>classifyExtracted({bundle:p.bundle,libraryRoot:'E:\\STL',planHash,results:sources,issues:[]},{results:files},p);
const dest=(sources:any[],files:any[],p:any=plan)=>planFileDestinations(classify(sources,files,p),record);
const original=()=>dest([bulk,ref],[file(bulk,'Fafnir_32mm_NoSupports/Fafnir_32mm_Base_1.stl'),file(ref,ref.filename,2)]);
test('owner-confirmed shared Fafnir reference is classified once for both supplier IDs',()=>{const r=original();assert.equal(r.planned,2);assert.equal(r.reviewCount,0);const [mesh,img]=r.results;assert.equal(img.modelId,'8456');assert.deepEqual(img.referenceModelIds,['8456','8536']);assert.equal(img.modelPath,mesh.modelPath);assert.match(img.proposedPath,/Fafnir Corruption Incarnate\.png$/);assert.match(mesh.finalName,/Base 1\.stl$/);});
test('unconfirmed shared references stay held outside the exact Fafnir source',()=>{for(const s of [{...ref,id:'f'.repeat(24)},{...ref,contexts:[...ref.contexts,{kind:'reference',modelId:'123',model:'Other',group:model}]}]){assert.equal(classify([s],[file(s,s.filename)]).results[0].status,'review');}assert.equal(classify([ref],[file(ref,ref.filename)],{...plan,bundle:'https://app.lootstudios.com/bundle/other/'}).results[0].status,'review');});
test('one-piece archive uses same model directory but preserves source ID and variation in filename',()=>{const r=dest([bulk,ref,child],[file(bulk,'Fafnir_32mm_NoSupports/Fafnir_32mm_Base_1.stl'),file(ref,ref.filename,2),file(child,'Fafnir_32mm_OnePiece/Fafnir_32mm_OnePiece.stl',3)]);assert.equal(r.planned,3);assert.equal(r.reviewCount,0);const mesh=r.results[2];assert.equal(mesh.modelId,'8456');assert.equal(mesh.supplierModelId,'8536');assert.equal(mesh.modelPath,r.results[0].modelPath);assert.equal(mesh.finalName,'Fafnir Corruption Incarnate - One Piece.stl');assert.equal(mesh.variant,'Unsupported');});
test('reference covers both entries but multipart STL cannot satisfy one-piece delivery',()=>{const r=original();const coverage=auditCandidates(plan,r);assert.deepEqual(coverage.counts,{'direct-evidence':2,'bulk-variant-present':1,'downloaded-needs-review':0,'fallback-needed':1,'missing-or-unclassified':0});assert.deepEqual(coverage.fallbackCandidates,[child.id]);const p=missingVariantPlan(plan,{bundle,planHash,coverage,coverageVerified:false,publicationPerformed:false,previewOnly:true});assert.deepEqual(p.rows.filter(x=>x.selection==='selected').map(x=>x.id),[child.id]);});
test('one-piece source closes only its own supplier coverage',()=>{const r=dest([bulk,ref,child],[file(bulk,'Fafnir_32mm_NoSupports/Fafnir_32mm_Base_1.stl'),file(ref,ref.filename,2),file(child,'Fafnir_OnePiece.stl',3)]);assert.equal(r.planned,3);const coverage=auditCandidates(plan,r);assert.deepEqual(coverage.fallbackCandidates,[]);assert.equal(coverage.counts['direct-evidence'],3);assert.equal(coverage.counts['bulk-variant-present'],1);});
test('one-piece unexpected material or scale is not canonicalised',()=>{const s={...child,contexts:[{...child.contexts[0],scale:'75 mm'}]};const r=classify([s],[file(s,'Fafnir_75mm_OnePiece.stl')]).results[0];assert.notEqual(r.modelId,'8456');assert.equal(r.supplierModelId,undefined);});
test('routine recovery runs only from fully planned evidence, integrates before final review',async()=>{const d=original(),coverage=auditCandidates(plan,d);const calls:string[]=[];const transfer={bundle,planHash,stagingDirectory:'trial',selected:2,verified:2,failed:0,notAttempted:0,publicationPerformed:false,coverageVerified:false};const merged=dest([bulk,ref,child],[file(bulk,'Fafnir_32mm_NoSupports/Fafnir_32mm_Base_1.stl'),file(ref,ref.filename,2),file(child,'Fafnir_OnePiece.stl',3)]);const final={reviewCount:0,coverage:auditCandidates(plan,merged),dependencyCounts:{unverified:0},libraryComparison:{complete:true,matches:[]},existingDestinationCounts:{absent:3}};const options={guard:()=>{},findExtractions:async()=>[{directory:'existing'}],extract:async()=>{throw Error('unexpected extraction');},prepare:async()=>({destinations:d,audit:{coverage}}),recover:async(_prepared:any,boundary:any)=>{calls.push('recover');await boundary('recovery-transfer');return {evidence:{status:'integrated'},integrated:{destinations:merged,audit:{coverage:final.coverage}}};},review:async(d:any)=>{assert.equal(d.planned,3);calls.push('review');return final;}};const r=await runRoutineReview(plan,transfer,options);assert.deepEqual(calls,['recover','review']);assert.equal(r.recovery.status,'integrated');assert.equal(r.status,'staged-review-ready');assert.equal(r.publicationPerformed,false);});
test('unexpected classification blocks automatic fallback even when missing candidates exist',()=>{const d=original();assert.equal(canRecoverRoutine(d),true);assert.equal(canRecoverRoutine({...d,results:[...d.results.slice(0,1),{...d.results[1],status:'review',destinationStatus:'review'}]}),false);});
test('actual scale-first Fafnir one-piece archive preserves all eight component names',()=>{
 const parts=['Base','Body','ClosedLeftWing','ClosedMouthHead','ClosedRightWing','OpenLeftWing','OpenMouthHead','OpenRightWing'];
 const labels=['Base','Body','Closed Left Wing','Closed Mouth Head','Closed Right Wing','Open Left Wing','Open Mouth Head','Open Right Wing'];
 const r=dest([bulk,ref,child],[file(bulk,'Fafnir_32mm_NoSupports/Fafnir_32mm_Base_1.stl'),file(ref,ref.filename,2),...parts.map((part,i)=>file(child,`Fafnir_32mm_OnePiece/32mm_Fafnir_${part}_OnePiece.stl`,i+3))]);
 assert.equal(r.planned,10);assert.equal(r.reviewCount,0);
 assert.deepEqual(r.results.slice(2).map(x=>x.finalName),labels.map(x=>`Fafnir Corruption Incarnate - One Piece - ${x}.stl`));
 assert.ok(r.results.every(x=>x.modelPath===r.results[0].modelPath));
 assert.equal(new Set(r.results.map(x=>x.proposedPath.toLowerCase())).size,10);
 assert.deepEqual(auditCandidates(plan,r).fallbackCandidates,[]);
});
test('scale-first alias is confined to the verified one-piece delivery identity',()=>{
 const report=classify([child],[file(child,'Fafnir_32mm_OnePiece/32mm_Fafnir_Base_OnePiece.stl')]);
 const row=report.results[0];assert.equal(planFileDestinations(report,record).planned,1);
 for(const changes of [{sourceId:'f'.repeat(24)},{sourceFilename:'other.zip'},{supplierModelId:'123'},{modelVariation:null},{scale:'75 mm'},{originalPath:'75mm_Fafnir_Base_OnePiece.stl'}]){
  const r=planFileDestinations({...report,results:[{...row,...changes}]},record);assert.equal(r.reviewCount,1,JSON.stringify(changes));
 }
});

import {singleModelLayout,validateSingleModelLayout} from '../src/single-model-layout.mjs';
test('Fafnir normal and one-piece IDs form one undated model directory',()=>{const before=dest([bulk,ref,child],[file(bulk,'Fafnir_32mm_NoSupports/Fafnir_32mm_Base_1.stl'),file(ref,ref.filename,2),file(child,'Fafnir_OnePiece.stl',3)]),r=singleModelLayout(plan,before,record);assert.equal(r.bundlePath,'E:\\STL\\Loot Studios\\Special Projects\\Journeys\\Journey to Nidavellir\\Fafnir Corruption Incarnate');assert.ok(r.layout);assert.ok(r.results.every(x=>x.modelPath===r.bundlePath));assert.ok(r.results[0].proposedPath.startsWith(r.bundlePath+'\\Resin\\32 mm\\Unsupported\\'));assert.equal(r.results[1].proposedPath,r.bundlePath+'\\Fafnir Corruption Incarnate.png');assert.equal(validateSingleModelLayout(r.libraryRoot,record,r.layout,r.results,r.planHash),r.bundlePath);assert.equal(singleModelLayout(plan,original(),record).layout,undefined);});
