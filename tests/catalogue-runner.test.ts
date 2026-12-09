import test from 'node:test';
import assert from 'node:assert/strict';
import { scanAttempt, canRetryCatalogue, wheelParameters, inputFailure } from '../src/catalogue-runner.mjs';
const rows=Array.from({length:134},(_,i)=>({url:`https://app.lootstudios.com/bundle/model-${i}/`,title:`Model ${i}`}));
const snap=(count:number,extra:object={})=>({ownedSelected:true,bundlesSelected:true,extraFilterCount:0,challenge:false,bottom:true,nextPage:false,loadMore:false,totalCandidates:[134],rows:rows.slice(0,count),...extra});
const local={urls:rows.map(r=>r.url),names:{}};
const wait=async()=>{};
const motion={performed:true,before:{top:0},after:{top:100}};
test('complete loaded catalogue needs no more scroll or retry',async()=>{
 const fail=async()=>{throw new Error('Unexpected scroll');};
 const r=await scanAttempt({inspect:async()=>snap(134),scroll:fail,wheel:fail,wait,local});
 assert.equal(r.result.verified,true);assert.equal(r.result.knownCount,134);assert.equal(canRetryCatalogue(r.result,r.last),false);
});
test('stalled first page remains unverified and qualifies for bounded retry',async()=>{
 const r=await scanAttempt({inspect:async()=>snap(12),scroll:async()=>motion,wheel:async()=>motion,wait,local});
 assert.equal(r.result.count,12);assert.equal(r.result.verified,false);assert.equal(r.progress.samples,9);assert.equal(canRetryCatalogue(r.result,r.last),true);
});
test('wheel mode collects newly loaded cards without mixing prior attempts',async()=>{
 let n=12;const r=await scanAttempt({inspect:async()=>snap(n),scroll:async()=>motion,wheel:async(_s,up)=>{if(!up)n=Math.min(134,n+12);return motion;},wait,local,mode:'wheel'});
 assert.equal(r.result.verified,true);assert.equal(r.result.count,134);assert.equal(r.progress.mode,'wheel');
});
test('wheel unavailable falls back to DOM scrolling',async()=>{
 let n=12;let dom=0;const r=await scanAttempt({inspect:async()=>snap(n,{bottom:n===134}),scroll:async()=>{dom++;n=134;return motion;},wheel:async()=>({performed:false}),wait,local,mode:'wheel'});
 assert.equal(dom,1);assert.equal(r.result.verified,true);
});
test('challenge, extra filter and explicit pagination prevent retry and scrolling',async()=>{
 for(const extra of [{challenge:true},{extraFilterCount:1},{nextPage:true},{loadMore:true},{ownedSelected:false},{bundlesSelected:false}]){
  const fail=async()=>{throw new Error('Unexpected scroll');};const r=await scanAttempt({inspect:async()=>snap(12,extra),scroll:fail,wheel:fail,wait,local,mode:'wheel'});
  assert.equal(r.result.verified,false);assert.equal(canRetryCatalogue(r.result,r.last),false);
 }
});
test('wheel fallback only produces bounded viewport input',()=>{
 assert.equal(wheelParameters({width:0,height:800}),null);assert.equal(wheelParameters({width:NaN,height:800}),null);
 const p=wheelParameters({width:1200,height:811});assert.ok(p);assert.equal(p.type,'mouseWheel');assert.equal(p.x,864);assert.ok(p.y>0&&p.y<811);assert.ok(p.deltaY>0);const up=wheelParameters({width:1200,height:811},true);assert.ok(up);assert.ok(up.deltaY<0);
});

test('hidden render fallback requests frames without affecting verification',async()=>{
 let n=12;let painted=0;
 const r=await scanAttempt({inspect:async()=>snap(n),scroll:async()=>motion,wheel:async()=>({performed:false}),paint:async()=>{painted++;n=Math.min(134,n+12);return {performed:true,method:'paint'};},wait,local,mode:'wheel'});
 assert.equal(painted,11);assert.equal(r.result.verified,true);assert.equal(r.result.count,134);
});
test('hidden render fallback is not invoked for a security challenge',async()=>{
 const fail=async()=>{throw new Error('Unexpected action');};
 const r=await scanAttempt({inspect:async()=>snap(12,{challenge:true}),scroll:fail,wheel:fail,paint:fail,wait,local,mode:'wheel'});
 assert.equal(r.result.verified,false);
});
test('input errors identify the failing stage without disclosing raw messages',()=>{
 const r=inputFailure('dispatch',new Error('Supplier operation timed out. secret=https://example.com/?token=xyz'));
 assert.equal(r.code,'timeout');assert.equal(r.stage,'dispatch');assert.ok(!JSON.stringify(r).includes('secret'));
 assert.equal(inputFailure('attach',new Error('Requested protocol version is not supported')).code,'unsupported');
 assert.equal(inputFailure('attach',new Error('DevTools disabled')).code,'disabled-or-denied');
});
