import {supplierObservation} from './supplier-observations.mjs';
// Owner-confirmed unavailable asset, scoped to the exact supplier bundle and
// model identity. A newly advertised reference is not waived by this exception.
const approved=[{bundle:'https://app.lootstudios.com/bundle/torzadur-clan/',modelId:'9079',model:'Torzadür Brazier',checkedAt:'2026-12-06',basis:'Owner manually verified that the official reference image is missing.'}];
export function ownerReferenceExceptions(plan){
 const observation=supplierObservation(plan);
 const recorded=(observation?.unadvertisedReferences??[]).map(e=>({...e,bundle:observation.bundle,checkedAt:observation.checkedAt,basis:observation.basis,planHash:observation.planHash}));
 return [...approved,...recorded].filter(e=>e.bundle===plan.bundle&&plan.issues.includes('Reference image candidate unavailable: '+e.model)&&plan.rows.some(r=>r.contexts.some(c=>c.kind==='individual'&&c.modelId===e.modelId&&c.model===e.model))&&!plan.rows.some(r=>r.contexts.some(c=>c.kind==='reference'&&c.modelId===e.modelId))).map(e=>({...e,type:'owner-confirmed-unavailable-reference',officialURL:null,reason:'No verified reference image candidate is advertised in the reviewed catalogue.'}));
}
export const unresolvedCatalogueIssues=plan=>plan.issues.filter(x=>/^(Unverified |No verified print archive candidate:|Reference image candidate unavailable:|Unclassified aggregate group:|Supplementary viewer link)/.test(x)&&!ownerReferenceExceptions(plan).some(e=>x==='Reference image candidate unavailable: '+e.model));
