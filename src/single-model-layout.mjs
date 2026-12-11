import {win32 as path} from 'node:path';
import {createHash} from 'node:crypto';
import {destination} from './catalogue.ts';
import {fullyAccounted,isMetadataExclusion} from './organisation-policy.mjs';
import {bundleUrl} from './supplier-catalogue.mjs';
import {inspectAbsent} from './destination-reconciliation.mjs';
const hash=x=>createHash('sha256').update(JSON.stringify(x)).digest('hex');
const eq=(a,b)=>typeof a==='string'&&typeof b==='string'&&a.toLowerCase()===b.toLowerCase();
const within=(a,b)=>eq(a,b)||a.toLowerCase().startsWith(b.toLowerCase()+'\\');
const cataloguePath=(root,record,title=record.title)=>destination(root,{url:record.url,bundle:title,category:record.category,release_date:record.releaseDate,journey:record.journey});
// Apply only after all model identities, variants and redundant members have
// been established. A partial extraction containing one model is not enough.
export function singleModelLayout(plan,report,record){
 if(report.results?.some(r=>r.evidence?.includes('Explicit supplier printer configuration retained'))||!fullyAccounted(report)||!report.planned||plan.bundle!==report.bundle||record.url!==report.bundle||report.planHash!==hash(plan))return report;
 const official=[...new Set(plan.rows.flatMap(s=>s.contexts.filter(c=>c.kind==='individual').map(c=>c.modelId)))].sort();
 if(!official.length||official.length!==plan.modelCount||plan.issues.some(x=>/^(No verified print archive candidate:|Unclassified aggregate group:)/.test(x)))return report;
 const rows=report.results.filter(r=>!isMetadataExclusion(r)&&!['@bundle-cover','@bundle-supplement'].includes(r.modelId)),ids=new Set(rows.map(r=>r.modelId)),titles=new Set(rows.map(r=>r.model));
 if(ids.size!==1||titles.size!==1||rows.some(r=>!r.modelId||!r.model||!r.proposedPath||!r.modelPath))return report;
 const modelId=[...ids][0],model=[...titles][0];
 const represented=[...new Set(rows.filter(r=>r.role==='print').map(r=>r.supplierModelId??r.modelId))].sort();
 if(JSON.stringify(official)!==JSON.stringify(represented))return report;
 const previousBundlePath=cataloguePath(report.libraryRoot,record),bundlePath=cataloguePath(report.libraryRoot,record,model);
 if(report.bundlePath!==previousBundlePath)return report;
 const result=report.results.map(r=>{if(isMetadataExclusion(r))return r;const suffix=path.relative(r.modelPath,r.proposedPath);if(!suffix||path.isAbsolute(suffix)||suffix.split('\\').includes('..'))throw Error('Invalid single-model placement.');const proposedPath=path.join(bundlePath,suffix);if(proposedPath.length>247)throw Error('Single-model placement too long.');return {...r,modelPath:bundlePath,proposedPath};});
 const planned=result.filter(r=>r.destinationStatus==='planned');if(new Set(planned.map(r=>r.proposedPath.toLowerCase())).size!==planned.length)throw Error('Single-model layout collision.');
 const layout={schemaVersion:1,type:'single-model',bundle:plan.bundle,planHash:report.planHash,previousBundlePath,bundlePath,modelId,model,officialModelIds:official};
 return {...report,bundlePath,results:result,layout};
}
// Bound to the approved publication rows and the original catalogue identity.
// No rename of existing content; the legacy pending row is updated at commit.
export function validateSingleModelLayout(root,record,layout,rows,planHash){
 if(!layout||layout.schemaVersion!==1||layout.type!=='single-model'||layout.bundle!==record.url||layout.planHash!==planHash||!Array.isArray(rows)||!rows.length||!layout.modelId||!layout.model||layout.previousBundlePath!==cataloguePath(root,record)||layout.bundlePath!==cataloguePath(root,record,layout.model))throw Error('Invalid single-model layout evidence.');
 const represented=[...new Set(rows.filter(r=>r.role==='print').map(r=>r.supplierModelId??r.modelId))].sort();
 if(!represented.length||JSON.stringify(represented)!==JSON.stringify(layout.officialModelIds)||rows.some(r=>r.modelId==='@bundle-supplement'?r.role!=='supplement'||path.dirname(r.proposedPath)!==path.join(layout.bundlePath,'Supplementary')||! /\.pdf$/i.test(r.proposedPath):r.modelId==='@bundle-cover'?r.role!=='supplement'||path.dirname(r.proposedPath)!==layout.bundlePath||!/^Bundle Cover\.(png|jpe?g|webp)$/i.test(path.basename(r.proposedPath)):r.modelId!==layout.modelId||r.model!==layout.model||r.role==='print'&&![path.join(layout.bundlePath,r.material,...(r.scale===null?[]:[r.scale]),r.variant,path.basename(r.proposedPath)),path.join(layout.bundlePath,r.material,...(r.scale===null?[]:[r.scale]),r.variant,'No Cuts',path.basename(r.proposedPath))].includes(r.proposedPath)||r.role==='reference'&&path.dirname(r.proposedPath)!==layout.bundlePath||!['print','reference'].includes(r.role)))throw Error('Single-model layout does not match verified model rows.');
 return layout.bundlePath;
}
export function assertLayoutOwnership(layout,inventory,record){
 if(!layout)return;
 if(!Array.isArray(inventory?.bundles))throw Error('Inventory required for single-model path review.');
 const old=inventory.bundles.filter(r=>bundleUrl(r.url)===record.url);if(old.length!==1||old[0].status!=='pending'||!eq(old[0].bundle_path,layout.previousBundlePath)||old[0].desktop_manifest||old[0].desktop_publication_record||old[0].storage_bytes>0||old[0].models?.length||old[0].model_locations?.length)throw Error('Single-model layout requires an empty pending bundle.');
 for(const other of inventory.bundles.filter(r=>bundleUrl(r.url)!==record.url))if(typeof other.bundle_path==='string'&&(within(other.bundle_path,layout.bundlePath)||within(layout.bundlePath,other.bundle_path)))throw Error('Single-model destination overlaps another bundle: '+other.bundle);
}
export async function verifyNewLayout(root,record,report,inventory,{inspect=inspectAbsent}={}){
 const l=report.layout;if(!l)return;
 validateSingleModelLayout(root,record,l,report.results.filter(r=>r.destinationStatus==='planned'),report.planHash);assertLayoutOwnership(l,inventory,record);
 // Never silently migrate an already published directory. Existing target
 // folders also block automatic renaming, including abandoned prior attempts.
 if(!eq(l.previousBundlePath,l.bundlePath))for(const p of [l.previousBundlePath,l.bundlePath])if(await inspect(root,p)!=='absent')throw Error('Existing or unsafe single-model bundle destination: '+p);
}
