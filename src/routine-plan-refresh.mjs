import {createHash} from 'node:crypto';
import {captureReassessmentCatalogue} from './reassessment-capture.mjs';
import {privatePlan} from './download-engine.mjs';
const hash=plan=>createHash('sha256').update(JSON.stringify(plan)).digest('hex');
// A normal queue action authorises the current supplier plan for this specific
// bundle. Require stable, ready metadata; do not reuse a partial capture or
// cached delivery URLs. Advanced/manual approvals remain bound to their plan.
export async function refreshRoutinePlan(url,previous,{read,reload,pause,guard=()=>{},attempts=8,interval=800}){
 if(previous?.bundle!==url)throw Error('Routine plan belongs to another bundle.');
 let raw;
 const capture=await captureReassessmentCatalogue(url,hash(previous),{read:async()=>{raw=await read();return raw;},reload,pause,guard,attempts,interval});
 guard();
 if(!capture.stable)throw Error('Supplier catalogue did not stabilise; no incomplete plan accepted.');
 const fresh=privatePlan(raw,url);
 if(hash(fresh.plan)!==hash(capture.plan))throw Error('Supplier plan changed during validation.');
 return {fresh,raw,changed:!capture.matched,observations:capture.observations};
}
// Refresh just the authorised source during an expired transfer. Unrelated
// supplier changes are handled on the next full plan capture, not by mutating
// the already authorised plan or its evidence midway through publication.
export function refreshRoutineDelivery(plan,updated,id){
 const before=plan.rows.find(r=>r.id===id),after=updated.plan.rows.find(r=>r.id===id);
 if(updated.plan.bundle!==plan.bundle||!before||!after||before.filename!==after.filename||before.host!==after.host||JSON.stringify(before.contexts)!==JSON.stringify(after.contexts)||!updated.urls.has(id))throw Error('Authorised delivery source changed; retain staging for recovery.');
 return updated.urls.get(id);
}
