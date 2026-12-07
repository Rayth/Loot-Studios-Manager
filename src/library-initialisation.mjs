import {win32,dirname} from 'node:path';
import {lstat,realpath,mkdir} from 'node:fs/promises';
import {bundleUrl} from './supplier-catalogue.mjs';
import {destination} from './catalogue.ts';
import {queueReadiness} from './queue-readiness.mjs';
import {inspectAbsent} from './destination-reconciliation.mjs';

export const emptyManagement=()=>({inv:{schema_version:1,supplier:'loot-studios',bundles:[]},q:{schema_version:1,entries:[]},missing:{schema_version:1,items:[],recovery_queue:[]}});
const key=p=>win32.normalize(p).toLowerCase();
const overlaps=(a,b)=>key(a)===key(b)||key(a).startsWith(key(b)+'\\')||key(b).startsWith(key(a)+'\\');
const order=(a,b)=>(a.release_date||'9999').localeCompare(b.release_date||'9999')||(a.bundle||'').localeCompare(b.bundle||'')||a.url.localeCompare(b.url);
// Only verified, classified owned rows may enter the pending queue. Never
// overwrite a committed row or infer that existing on-disk content is verified.
export async function planCatalogueEnrollment(snapshot,settings,evidence,{inspect=inspectAbsent}={}){
 if(snapshot?.schemaVersion!==1||snapshot.supplier!=='loot-studios'||!Array.isArray(snapshot.rows)||snapshot.reportedTotal!==snapshot.rows.length)throw Error('Complete classified Owned catalogue required.');
 const next=structuredClone(evidence);queueReadiness(snapshot,settings,next);
 const existing=new Set(next.inv.bundles.map(r=>bundleUrl(r.url))),paths=next.inv.bundles.filter(r=>r.bundle_path).map(r=>({url:bundleUrl(r.url),path:r.bundle_path}));
 const candidates=[],held=[];
 for(const row of snapshot.rows){const url=bundleUrl(row.url);if(existing.has(url))continue;
  if(row.legacyStatus!=null&&row.legacyStatus!=='pending'){held.push({url,reason:'Previously recorded non-pending status has no management record.'});continue;}
  if(row.metadataReviewRequired||!row.classification||row.classification.reasons?.length||!row.title||!row.category||!row.releaseDate){held.push({url,reason:'Supplier classification requires review.'});continue;}
  try{const target=destination(settings.libraryRoot,{url,bundle:row.title,category:row.category,release_date:row.releaseDate,journey:row.journey});if(key(target)!==key(row.classification.proposedPath??''))throw Error('Classified destination not confirmed.');candidates.push({row,url,target});}catch(e){held.push({url,reason:e.message});}
 }
 const added=[];const mg=win32.join(settings.libraryRoot,'Loot Studios','_Management');
 for(const {row,url,target} of candidates){
  if([...paths,...candidates.filter(c=>c.url!==url).map(c=>({url:c.url,path:c.target}))].some(p=>p.url!==url&&overlaps(p.path,target))){held.push({url,reason:'Destination overlaps another bundle.'});continue;}
  const id=url.split('/').at(-2),manifest=id+'-manifest.json';if(next.inv.bundles.some(r=>r.id===id||r.manifest===manifest)){held.push({url,reason:'Inventory identity or manifest collision.'});continue;}let reason=null;
  for(const p of [target,win32.join(mg,manifest),win32.join(mg,'Desktop Manager','Manifests',manifest)]){const state=await inspect(settings.libraryRoot,p);if(state!=='absent'){reason='Existing or unsafe destination requires review: '+p;break;}}
  if(reason){held.push({url,reason});continue;}
  const entry={id,url,bundle:row.title,category:row.category,release_date:row.releaseDate,bundle_path:target,manifest,status:'pending',queue_state:'ready',...(row.journey?{journey:row.journey}:{})};
  next.inv.bundles.push(entry);next.q.entries.push(structuredClone(entry));added.push(url);
 }
 if(added.length)next.q.entries.sort(order);
 const addedSet=new Set(added),heldMap=new Map(held.map(x=>[x.url,x.reason]));
 const data={...snapshot,rows:snapshot.rows.map(r=>addedSet.has(r.url)?{...r,legacyStatus:'pending'}:heldMap.has(r.url)?{...r,metadataReviewRequired:true,classification:{...r.classification,reasons:[...new Set([...(r.classification?.reasons??[]),heldMap.get(r.url)])]}}:r)};
 const readiness=queueReadiness(data,settings,next);if(added.some(u=>readiness.rows.find(r=>r.url===u)?.state!=='ready'))throw Error('New inventory records did not pass queue readiness.');
 return {data,next,added,held,counts:readiness.counts};
}
// Create the configured download path, checking every ancestor before creation.
// Existing folders and contents are never modified.
export async function ensureStorageDirectory(path){
 try{const st=await lstat(path);const actual=await realpath(path);const equal=process.platform==='win32'?actual.toLowerCase()===path.toLowerCase():actual===path;if(!st.isDirectory()||st.isSymbolicLink()||!equal)throw Error('Unsafe or redirected storage directory: '+path);}
 catch(e){if(e.code!=='ENOENT')throw e;const parent=dirname(path);if(parent===path)throw e;await ensureStorageDirectory(parent);await mkdir(path);await ensureStorageDirectory(path);}
}
