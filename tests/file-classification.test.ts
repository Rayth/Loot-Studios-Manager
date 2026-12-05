import test from 'node:test';import assert from 'node:assert/strict';import {classifyExtracted} from '../src/file-classification.mjs';
const bundle='https://app.lootstudios.com/bundle/galjin-the-long-lived/';
const candidate={modelId:'8472',model:'Galjin, the Long Lived',group:'Galjin,  the Long-Lived'};
const archive={id:'a',filename:'All_75mm_Galjin.zip',contexts:[{kind:'bundle-archive',material:'Resin',scale:'75 mm',variant:'Aggregate'}],modelCandidates:[candidate]};
const plan={bundle,rows:[{filename:'75mm_Galjin_Supported_LYCHEE.zip',contexts:[{kind:'individual',...candidate}]}]};
function run(path:string,opts:any={}){const source=opts.source??archive;return classifyExtracted({bundle,results:[source],issues:[]},{results:[{sourceId:source.id,originalPath:path,sha256:opts.sha256??'f'.repeat(64)}]},opts.plan??plan).results[0];}
test('legacy aggregate STL unsupported, solid and hollow distinguished',()=>{for(const [folder,expected] of [['NoSupports','Unsupported'],['Supported_Solid','Presupported Solid'],['Supported_Hollow','Presupported Hollow']]){const r=run(`75mm_Galjin_${folder}/75mm_Galjin_Base.stl`);assert.equal(r.status,'classified');assert.equal(r.modelId,'8472');assert.equal(r.material,'Resin');assert.equal(r.scale,'75 mm');assert.equal(r.variant,expected);}});
test('actual Lychee extension overrides generic SLICER folder',()=>{assert.equal(run('75mm_Galjin_Supported_SLICER/75mm_Galjin_Supported.lys').variant,'Lychee');assert.equal(run('75mm_Galjin_Supported_SLICER/75mm_Galjin_Supported.chitubox').variant,'Chitubox');});
test('Lychee Lite excluded without deleting anything',()=>{assert.equal(run('75mm_Galjin_Supported.lyt').status,'excluded');});
test('Galjin user approved alias requires exact bundle path and SHA256',()=>{const path='75mm_Galjin_Supported_Solid/75mm_RunicDruid_Base_Supported.stl',sha256='b9b68ad9604e3c2469465ba5574408f0bc0267f17036de25775dae4f0f39e1d9';assert.equal(run(path,{sha256}).status,'classified');assert.match(run(path,{sha256}).evidence[0],/User verified/);assert.equal(run(path).status,'review');assert.equal(run(path,{sha256,plan:{...plan,bundle:'https://app.lootstudios.com/bundle/other/'}}).status,'review');});
test('unrelated basename in single model aggregate is not automatically assigned',()=>{assert.equal(run('75mm_Galjin_Supported_Solid/75mm_OtherModel_Supported.stl').status,'review');});
test('conflicting scales require review',()=>{assert.equal(run('32mm_Galjin_NoSupports/32mm_Galjin.stl').status,'review');});
test('official reference is associated with model without print variant',()=>{const r=run('JN2210BC03-render-resin.png',{source:{id:'b',contexts:[{kind:'reference',...candidate}]}});assert.equal(r.status,'classified');assert.equal(r.role,'reference');assert.equal(r.modelId,'8472');assert.equal(r.variant,null);});
test('material ambiguity and FDM slicer mismatch require review',()=>{assert.equal(run('75mm_Galjin_Supported.lys',{source:{...archive,contexts:[{...archive.contexts[0],material:'FDM'}]}}).status,'review');assert.equal(run('75mm_Galjin_Supported.stl',{source:{...archive,contexts:[archive.contexts[0],{...archive.contexts[0],material:'FDM'}]}}).status,'review');});
test('Headsplitter shortened supplier filename resolves official name and group',()=>{const c={modelId:'8363',model:'Headsplitter Freebie',group:'NPCs'};const r=run('All_Headsplitter_75mm/Headsplitter_75mm_UnSupported/Headsplitter_75mm_Base.stl',{source:{...archive,modelCandidates:[c]},plan:{...plan,rows:[]}});assert.equal(r.status,'classified');assert.equal(r.group,'NPCs');assert.equal(r.modelId,'8363');assert.equal(r.variant,'Unsupported');});
test('multiple matching model identities not guessed',()=>{assert.equal(run('75mm_Galjin_Supported.stl',{source:{...archive,modelCandidates:[candidate,{...candidate,modelId:'other'}]},plan:{...plan,rows:[...plan.rows,{filename:'75mm_Galjin_Supported.zip',contexts:[{kind:'individual',modelId:'other'}]}]}}).status,'review');});
test('nested archives and supplementary content remain for review',()=>{assert.equal(run('Galjin.zip').status,'review');assert.equal(run('guide.pdf',{source:{id:'b',contexts:[{kind:'supplement'}]}}).status,'review');});
test('contradictory unsupported and supported paths are held',()=>{assert.equal(run('75mm_Galjin_NoSupports/75mm_Galjin_Supported.stl').status,'review');});

test('live Galjin legacy short filenames resolve without short individual archive alias',()=>{
 const fullPlan={bundle,rows:[{filename:'GaljinTheLongLived_75mm_LYCHEE.zip',contexts:[{kind:'individual',...candidate}]}]};
 for(const scale of [32,75]){
  const source={...archive,filename:`All_${scale}mm_Galjin.zip`,contexts:[{...archive.contexts[0],scale:`${scale} mm`}]};
  const names=[['Supported_Solid','Base_Supported.stl','Presupported Solid'],['Supported_Solid','Supported.stl','Presupported Solid'],['NoSupports','Base.stl','Unsupported'],['NoSupports','.stl','Unsupported'],['Supported_LYCHEE','Supported.lys','Lychee']];
  if(scale===75)names.push(['Supported_Hollow','Base_Hollow_Supported.stl','Presupported Hollow'],['Supported_Hollow','Hollow_Supported.stl','Presupported Hollow']);
  for(const [folder,suffix,expected] of names){const path=`${scale}mm_Galjin_${folder}/${scale}mm_Galjin${suffix.startsWith('.')?'':'_'}${suffix}`;const result=run(path,{source,plan:fullPlan});assert.equal(result.status,'classified',path);assert.equal(result.variant,expected);assert.equal(result.modelId,'8472');assert.match(result.evidence[0],/Bundle-scoped/);}
 }
});
test('short Galjin alias is restricted to bundle, source, candidate and exact stem',()=>{
 const fullPlan={bundle,rows:[]};const path='75mm_Galjin_NoSupports/75mm_Galjin.stl';
 assert.equal(run(path,{plan:{...fullPlan,bundle:'https://app.lootstudios.com/bundle/other/'}}).status,'review');
 assert.equal(run(path,{plan:fullPlan,source:{...archive,filename:'Other.zip'}}).status,'review');
 assert.equal(run(path,{plan:fullPlan,source:{...archive,modelCandidates:[{...candidate,modelId:'other'}]}}).status,'review');
 assert.equal(run('75mm_Galjin_NoSupports/75mm_GaljinOther.stl',{plan:fullPlan}).status,'review');
 assert.equal(run('75mm_Galjin_Supported_Solid/75mm_RunicDruid_Supported.stl',{plan:fullPlan}).status,'review');
});
