import {createHash} from 'node:crypto';
// A failed official image is not a successful transfer or a permanent absence
// determination. Only a PNG referenced by the exact reviewed model(s) qualifies.
const digest=s=>createHash('sha256').update(s).digest('hex').slice(0,24);
export function isReferenceCandidate(row){return row?.host==='assets.loot-studios.com'&&/^[a-f0-9]{24}$/.test(row.id)&&/\.png$/i.test(row.filename)&&Array.isArray(row.contexts)&&row.contexts.length>0&&row.contexts.every(c=>c.kind==='reference'&&c.modelId&&c.model);}
export function reference404Evidence(row,result){
 const e=result?.referenceNotFound;
 if(!isReferenceCandidate(row)||!result||result.id!==row.id||result.filename!==row.filename||result.status!=='failed'||result.httpStatus!==404||result.bytes!==0||!e||e.status!=='deferred-reference-not-found'||e.bundleSourceId!==row.id||!Array.isArray(e.attempts)||JSON.stringify(e.attempts)!==JSON.stringify([{transport:'direct',httpStatus:404},{transport:'refreshed-direct',httpStatus:404},{transport:'authenticated-session',httpStatus:404}])||!Number.isFinite(Date.parse(e.checkedAt)))return null;
 try{const u=new URL(e.url);if(u.protocol!=='https:'||u.hostname!==row.host||u.username||u.password||u.port||u.search||u.hash||digest(u.origin+u.pathname)!==row.id||decodeURIComponent(u.pathname.split('/').at(-1))!==row.filename)return null;}catch{return null;}
 return e;
}
export function deferredReferenceTransfers(plan,transfer){
 const rows=plan.rows.filter(r=>r.selection==='selected');
 if(!Array.isArray(transfer.results)||transfer.results.length!==rows.length||transfer.selected!==rows.length||transfer.notAttempted!==0||new Set(transfer.results.map(r=>r.id)).size!==rows.length)return null;
 const records=new Map(transfer.results.map(r=>[r.id,r]));const missing=[];let verified=0;
 for(const row of rows){const r=records.get(row.id);if(!r||r.filename!==row.filename)return null;if(r.status==='verified-transfer'){if(!Number.isSafeInteger(r.bytes)||r.bytes<1||!/^[a-f0-9]{64}$/.test(r.sha256??''))return null;verified++;continue;}const evidence=reference404Evidence(row,r);if(!evidence)return null;missing.push({id:row.id,filename:row.filename,contexts:row.contexts,evidence});}
 if(verified!==transfer.verified||missing.length!==transfer.failed||!verified)return null;return missing;
}
// For publication, a missing reference must remain an outstanding coverage row,
// with an exact bound 404 record. Nothing else is excused by this policy.
export function blockingMissingCoverage(coverage){
 const count=coverage?.counts?.['missing-or-unclassified']??0;if(!Array.isArray(coverage?.rows))return !!count;
 const missing=coverage.rows.filter(r=>r.status==='missing-or-unclassified');
 return missing.length!==count||missing.some(r=>!coverageReferenceEvidence(r));
}
export function coverageReferenceEvidence(r){
 if(r?.status!=='missing-or-unclassified'||r.context?.kind!=='reference'||r.selection!=='selected'||!r.referenceNotFound||r.matchingFiles?.length!==0)return null;
 return reference404Evidence({id:r.id,filename:r.filename,host:'assets.loot-studios.com',contexts:[r.context]},{id:r.id,filename:r.filename,status:'failed',httpStatus:404,bytes:0,referenceNotFound:r.referenceNotFound});
}
