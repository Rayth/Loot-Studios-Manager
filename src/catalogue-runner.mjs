import { summarizeScan } from './supplier-catalogue.mjs';

// A single attempt never combines evidence across reloads or accounts.
export function canRetryCatalogue(result,last){
 return !result.verified && !!last && !last.error && !last.challenge && last.ownedSelected && last.bundlesSelected && last.extraFilterCount===0 && !last.nextPage && !last.loadMore && Number.isInteger(result.expected) && result.count<result.expected;
}
export function wheelParameters(viewport,up=false){
 const {width,height}=viewport??{};
 if(!Number.isFinite(width)||!Number.isFinite(height)||width<2||height<2) return null;
 return {type:'mouseWheel',x:Math.floor(width*.72),y:Math.floor(height*.7),deltaX:0,deltaY:(up?-1:1)*Math.max(200,Math.floor(height*.85))};
}
// Browser input is bounded to an ordinary scroll gesture on My Loots. No
// navigation, credentials, network interception or arbitrary debugger commands.
// Keep only fixed, non-sensitive error categories in exported diagnostics.
export function inputFailure(stage,error){
 const msg=String(error?.message??'').toLowerCase();
 const code=/timed out|timeout/.test(msg)?'timeout':/not supported|unsupported/.test(msg)?'unsupported':/not available|no target|target closed|destroyed/.test(msg)?'target-unavailable':/already attached|already in use/.test(msg)?'already-attached':/disabled|not allowed|denied|not permitted/.test(msg)?'disabled-or-denied':/invalid|parameter/.test(msg)?'invalid-argument':'other';
 return {performed:false,method:'wheel',stage,code,reason:'Browser input unavailable'};
}
/**
 * @typedef {{url:string,title:string}} CatalogueCard
 * @typedef {{ownedSelected:boolean,bundlesSelected:boolean,extraFilterCount:number,challenge:boolean,bottom:boolean,nextPage:boolean,loadMore:boolean,totalCandidates:number[],rows:CatalogueCard[],error?:string}} CatalogueSample
 * @typedef {{performed:boolean,before?:{top:number},after?:{top:number},method?:string}} CatalogueMotion
 * @param {{inspect:()=>Promise<CatalogueSample>,scroll:()=>Promise<CatalogueMotion>,wheel:(sample:CatalogueSample,up:boolean)=>Promise<CatalogueMotion>,paint?:(sample:CatalogueSample)=>Promise<CatalogueMotion>,wait:(ms:number)=>Promise<void>,local:{urls:string[],names:Record<string,string>},mode?:string,maxSamples?:number}} options
 */
export async function scanAttempt({inspect,scroll,wheel,paint,wait,local,mode='dom',maxSamples=140}){
 const samples=[],moves=[];let previous=-1,stable=0;
 for(let i=0;i<maxSamples;i++){
  const sample=await inspect();if(sample.error)throw new Error(sample.error);samples.push(sample);
  if(sample.challenge||sample.extraFilterCount>0)break;
  if(!sample.ownedSelected||!sample.bundlesSelected){if(i<4){await wait(800);continue;}break;}
  const result=summarizeScan(samples,local.urls,local.names);
  if(result.verified)break;
  stable=result.count===previous?stable+1:0;previous=result.count;
  if(sample.nextPage||sample.loadMore)break;
  if(sample.bottom&&stable>=8)break;
  if(mode==='wheel'){
   // Re-enter the bottom intersection if the page has stalled there.
   if(sample.bottom&&stable>0&&stable%2===0){moves.push(await wheel(sample,true));await wait(700);}
   const motion=await wheel(sample,false);moves.push(motion);await wait(sample.bottom?1800:900);
   if(!motion.performed||(!sample.bottom&&motion.before?.top===motion.after?.top)){moves.push(await scroll());await wait(700);}
   if(paint){moves.push(await paint(sample));await wait(300);}
  }else{
   moves.push(await scroll());await wait(sample.bottom?1800:750);
   if(stable>=8&&!sample.bottom&&moves.slice(-5).every(x=>!x.performed||x.before?.top===x.after?.top))break;
  }
 }
 const result=summarizeScan(samples,local.urls,local.names);
 return {result,last:samples.at(-1),progress:{mode,samples:samples.length,scrollAttempts:moves.length,first:moves.slice(0,3),last:moves.slice(-5),uniqueCounts:samples.map(x=>new Set((x.rows||[]).map(r=>r.url)).size)}};
}
