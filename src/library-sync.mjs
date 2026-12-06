import {createHash} from 'node:crypto';
import {buildSnapshot} from './catalogue-store.mjs';
import {enrichCatalogue,enrichmentSummary} from './catalogue-classification.mjs';
import {bundleUrl} from './supplier-catalogue.mjs';
export function knownCatalogue(local,previous){
 const names={...Object.fromEntries((previous?.rows??[]).map(r=>[r.url,r.title])),...local.names};
 return {...local,names,urls:[...new Set([...local.urls,...(previous?.rows??[]).map(r=>r.url)])]};
}
export function missingKnown(scan,known){const seen=new Set((scan?.rows??[]).map(r=>bundleUrl(r.url)));return known.urls.filter(u=>!seen.has(bundleUrl(u)));}
export function needsVisibleFallback(scan,last,known){
 return !!last&&!last.error&&!last.challenge&&last.ownedSelected&&last.bundlesSelected&&last.extraFilterCount===0&&(!scan.verified||missingKnown(scan,known).length>0);
}
export function assertSyncBaseline(scan,known){
 if(!scan?.verified)throw new Error('Catalogue coverage is incomplete. Saved catalogue retained.');
 if(missingKnown(scan,known).length)throw new Error('Previously known bundles are missing. Check the signed-in account; saved catalogue retained.');
}
export function prepareSync(scan,report,local,previous,root,now=new Date().toISOString()){
 const known=knownCatalogue(local,previous);assertSyncBaseline(scan,known);
 if(previous?.rows?.some(r=>r.metadataSource==='legacy-inventory'&&!local.records.has(r.url)))throw new Error('Legacy inventory records are missing. Restore or reconcile them before synchronising.');
 const data=buildSnapshot(scan,local.records,now,previous);
 const enriched=enrichCatalogue(data,scan,report,root,now);
 return {data:enriched,summary:{...enrichmentSummary(enriched),newCount:scan.rows.filter(r=>!known.urls.includes(r.url)).length}};
}
export function snapshotFingerprint(data){return data?createHash('sha256').update(JSON.stringify(data)).digest('hex'):null;}
export function savedPlanContext(data,raw){const url=bundleUrl(raw);const record=data?.rows?.find(r=>r.url===url);if(!record)throw new Error('Bundle not in saved catalogue. Scan for new bundles first.');return {record,fingerprint:snapshotFingerprint(data)};}
export function savedBundleRows(data,legacy,ready){return (data?.rows??[]).map(r=>{
 const old=legacy.get(r.url);const status=old?.legacyStatus??r.legacyStatus;let state='pending';
 if(status==='excluded'||r.legacyStatus==='excluded'&&!old?.exclusionManaged)state='excluded';else if(status==='completed')state='completed';else if(status==='partially-completed')state='recovery';else if(r.legacyStatus&&r.legacyStatus!=='pending'&&!old?.exclusionManaged)state='held';else if(r.metadataReviewRequired||!r.category||!r.releaseDate)state='review';else if(old||r.metadataSource==='legacy-inventory'){try{if(!old||old.legacyStatus!=='pending')throw Error();ready(r.url,old);}catch{state='held';}}
 return {...r,legacyStatus:status??null,state};
 });}

export function assertLegacyPresence(record,legacy){if(record?.metadataSource==='legacy-inventory'&&!legacy)throw new Error('Legacy inventory record unavailable. Restore or reconcile it before downloading.');}
