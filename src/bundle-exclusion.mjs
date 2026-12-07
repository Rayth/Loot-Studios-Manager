import {win32} from 'node:path';
import {bundleUrl} from './supplier-catalogue.mjs';
import {destination} from './catalogue.ts';
import {queueReadiness} from './queue-readiness.mjs';
import {inspectAbsent} from './destination-reconciliation.mjs';
const key=p=>win32.normalize(p).toLowerCase();
const overlaps=(a,b)=>key(a)===key(b)||key(a).startsWith(key(b)+'\\')||key(b).startsWith(key(a)+'\\');
// Only unpublished, committed inventory entries can be removed from or restored to the queue.
// No filename, model, manifest or download data is deleted by this transaction.
export async function exclusionProposal(snapshot,settings,evidence,action,{inspect=inspectAbsent}={}){
 const url=bundleUrl(action?.url),exclude=action?.exclude;if(typeof exclude!=='boolean')throw Error('Invalid exclusion action.');
 const before=queueReadiness(snapshot,settings,evidence),decision=before.rows.find(r=>r.url===url),saved=snapshot.rows.find(r=>r.url===url);
 if(!decision||decision.state!==(exclude?'ready':'excluded'))throw Error('Only ready pending bundles may be excluded; only excluded bundles may be included.');
 const i=evidence.inv.bundles.find(r=>bundleUrl(r.url)===url),q=evidence.q.entries.find(r=>bundleUrl(r.url)===url),id=url.split('/').at(-2);
 if(i?.desktop_supersession)throw Error('Superseded content is retained in its replacement bundle; cannot include it again.');
 if(!i||i.id!==id||i.manifest!==id+'-manifest.json'||i.status!==(exclude?'pending':'excluded')||i.queue_state!==(exclude?'ready':'excluded')||[i,q].filter(Boolean).some(r=>r.desktop_manifest||r.desktop_publication_record||r.desktop_recovery_required||r.models?.length||r.model_locations?.length||r.storage_bytes>0)||evidence.missing.items.some(r=>bundleUrl(r.url)===url)||evidence.missing.recovery_queue.some(r=>bundleUrl(r.url)===url))throw Error('Existing publication, missing-content or inconsistent management evidence requires review.');
 if(q&&(['id','bundle','category','release_date','bundle_path','manifest'].some(k=>i[k]!==q[k])||q.status!==i.status||q.queue_state!==i.queue_state))throw Error('Inventory and queue disagree.');
 if(!saved||saved.metadataReviewRequired||saved.title!==i.bundle||saved.category!==i.category||saved.releaseDate!==i.release_date)throw Error('Bundle metadata must be confirmed before changing exclusion.');
 const target=destination(settings.libraryRoot,{url,bundle:saved.title,category:saved.category,release_date:saved.releaseDate,journey:saved.journey});
 const checks=[];if(!exclude){
  const base=win32.join(settings.libraryRoot,'Loot Studios'),mg=win32.join(base,'_Management');
  if(!key(i.bundle_path).startsWith(key(base)+'\\')||key(i.bundle_path).startsWith(key(mg)+'\\'))throw Error('Unsafe excluded bundle path.');
  for(const other of before.rows.filter(r=>r.url!==url))for(const p of [other.savedPath,other.proposedPath].filter(Boolean))if(overlaps(target,p)||overlaps(i.bundle_path,p))throw Error('Bundle destination overlaps another bundle.');
  for(const p of new Set([i.bundle_path,target,win32.join(mg,i.manifest),win32.join(mg,'Desktop Manager','Manifests',i.manifest)])){const status=await inspect(settings.libraryRoot,p);checks.push({path:p,status});if(status!=='absent')throw Error('Existing or unsafe path requires review: '+p);}
 }
 const next=structuredClone(evidence),row=next.inv.bundles.find(r=>bundleUrl(r.url)===url);row.status=exclude?'excluded':'pending';row.queue_state=exclude?'excluded':'ready';row.desktop_exclusion_managed=true;
 if(exclude){row.exclusion_reason='Excluded by local library owner.';}else{delete row.exclusion_reason;delete row.excluded_date;row.bundle_path=target;}
 // Excluded entries are absent from the processing queue, consistent with imported legacy exclusions.
 next.q.entries=next.q.entries.filter(r=>bundleUrl(r.url)!==url);if(!exclude){const compare=(a,b)=>(a.release_date||'9999').localeCompare(b.release_date||'9999')||(a.bundle||'').localeCompare(b.bundle||'')||a.url.localeCompare(b.url);const at=next.q.entries.findIndex(r=>compare(row,r)<0);next.q.entries.splice(at<0?next.q.entries.length:at,0,structuredClone(row));}
 const after=queueReadiness(snapshot,settings,next),expected=exclude?'excluded':'ready';if(after.rows.find(r=>r.url===url)?.state!==expected)throw Error('Result would not be '+expected+'; resolve readiness first.');
 const proposal={schemaVersion:1,type:'bundle-exclusion',libraryRoot:settings.libraryRoot,queuePreviewSHA256:before.previewSHA256,countsBefore:before.counts,countsAfter:after.counts,changes:[{url,title:i.bundle,exclude,before:i.bundle_path,after:row.bundle_path,checks}],held:[],nextAfter:after.next,previewOnly:true,managementUpdated:false,directoriesRenamed:false};return {proposal,next};
}
