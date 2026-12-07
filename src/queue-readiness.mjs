import {createHash} from 'node:crypto';
import {win32} from 'node:path';
import {bundleUrl} from './supplier-catalogue.mjs';
import {destination} from './catalogue.ts';
const hash=value=>createHash('sha256').update(JSON.stringify(value)).digest('hex');
const key=p=>typeof p==='string'&&p?win32.normalize(p).toLowerCase():null;
const compare=(a,b)=>a<b?-1:a>b?1:0;
function indexed(rows,label){if(!Array.isArray(rows))throw Error(`Invalid ${label} rows.`);const m=new Map();for(const row of rows){const u=bundleUrl(row?.url);if(m.has(u))throw Error(`Duplicate bundle in ${label}: ${u}`);m.set(u,row);}return m;}
export function queueReadiness(snapshot,settings,evidence){
 if(!snapshot||snapshot.supplier!=='loot-studios'||snapshot.reportedTotal!==snapshot.rows?.length)throw Error('A complete saved Owned catalogue is required.');
 if(!evidence||evidence.q?.schema_version!==1||evidence.missing?.schema_version!==1)throw Error('Management documents are unavailable or invalid. Complete a verified Scan for new bundles or restore the existing management records.');
 const owned=indexed(snapshot.rows,'saved catalogue'),inv=indexed(evidence.inv?.bundles,'inventory'),queue=indexed(evidence.q.entries,'processing queue'),recovery=indexed(evidence.missing.recovery_queue,'recovery queue');
 if(!Array.isArray(evidence.missing.items))throw Error('Invalid missing-content register.');
 const missing=new Set(evidence.missing.items.map(r=>bundleUrl(r.url)));
 for(const u of inv.keys())if(!owned.has(u))throw Error('Inventory bundle absent from saved Owned catalogue: '+u);
 for(const u of [...queue.keys(),...recovery.keys(),...missing])if(!inv.has(u))throw Error('Management entry absent from inventory: '+u);
 const paths=new Map();function add(p,u){if(!p)return;const owners=paths.get(p)??new Set();owners.add(u);paths.set(p,owners);}
 for(const [u,i] of inv)add(key(i.bundle_path),u);
 const rows=[];
 for(const [url,r] of owned){const i=inv.get(url),q=queue.get(url),d={url,title:r.title,category:r.category,releaseDate:r.releaseDate,state:'held',reasons:[],savedPath:i?.bundle_path??null,proposedPath:null};rows.push(d);
  const savedStatus=i?.desktop_exclusion_managed===true?i.status:r.legacyStatus;
  if(i?.status==='excluded'||savedStatus==='excluded'){d.state='excluded';if(i?.desktop_supersession){d.supersededBy=i.desktop_supersession.replacementTitle;d.reasons.push('Superseded by '+d.supersededBy);}continue;}
  if(i?.status==='partially-completed'&&i.desktop_coverage_review_required===true&&!recovery.has(url)){d.state='held';d.recoveryRetry=typeof i.desktop_publication_record==='string';d.reasons.push('Published files verified; supplier coverage review outstanding.');continue;}
  if(i?.status==='partially-completed'||recovery.has(url)){d.state='recovery';const rec=recovery.get(url);d.reasons.push(...(rec?.completion?.reasons?.length?rec.completion.reasons:[rec?.reason||'Published bundle requires recovery verification.']));continue;}
  if(i?.status==='completed'){d.state='completed';if(Array.isArray(i.desktop_optional_recovery)&&i.desktop_optional_recovery.length){d.optionalRecovery=i.desktop_optional_recovery;d.reasons=d.optionalRecovery.map(r=>r.filename?`${r.filename}: ${r.reason}`:r.reason);}continue;}
  if(!i){d.reasons.push(...(r.classification?.reasons?.length?r.classification.reasons:['No committed inventory entry; scan and resolve classification before routine processing.']));continue;}
  if(savedStatus!=null&&savedStatus!=='pending'||i.status!=='pending'||!q||q.status!=='pending'||q.queue_state!=='ready'||i.queue_state&&i.queue_state!=='ready')d.reasons.push('Inventory and queue do not confirm pending/ready status.');
  if(missing.has(url))d.reasons.push('Existing missing-content entries require recovery review.');
  if(q&&(['bundle','category','release_date','bundle_path','id','manifest'].some(k=>i[k]!==q[k])||i.id!==url.split('/').at(-2)||i.manifest!==i.id+'-manifest.json'))d.reasons.push('Inventory and queue identity or destination mismatch.');
  if(r.metadataReviewRequired||!r.title||r.title!==i.bundle||r.category!==i.category||r.releaseDate!==i.release_date)d.reasons.push('Saved catalogue and inventory classification do not agree.');
  try{d.proposedPath=destination(settings.libraryRoot,{url,bundle:r.title,category:r.category,release_date:r.releaseDate,journey:r.journey});add(key(d.proposedPath),url);if(key(d.proposedPath)!==key(i.bundle_path))d.reasons.push('Recorded destination differs from approved desktop hierarchy; reconcile metadata first.');}catch(e){d.reasons.push(e.message);}
  if(!d.reasons.length)d.state='ready';
 }
 for(const d of rows)if(d.state==='ready'&&(paths.get(key(d.proposedPath))?.size??0)>1){d.state='held';d.reasons.push('Destination collision with another bundle.');}
 rows.sort((a,b)=>compare(a.releaseDate??'9999',b.releaseDate??'9999')||compare(a.title??'',b.title??'')||compare(a.url,b.url));
 const counts={ready:0,held:0,recovery:0,completed:0,excluded:0};for(const row of rows)counts[row.state]++;
 const report={schemaVersion:1,libraryRoot:settings.libraryRoot,downloadRoot:settings.downloadRoot,owned:rows.length,queueEntries:queue.size,missingContentItems:evidence.missing.items.length,counts,next:rows.find(r=>r.state==='ready')??null,rows,baselineSHA256:hash({snapshot,settings,evidence}),previewOnly:true,transfersPerformed:false,publicationPerformed:false,managementUpdated:false};
 return {...report,previewSHA256:hash(report)};
}
export function assertQueueSelection(report,token,url){if(!report||report.previewSHA256!==token||!report.next||report.next.url!==url)throw Error('Queue changed or no eligible next bundle. Refresh queue preview.');return report.next;}

// Dashboard and routine queue share the same decision rather than deriving a second readiness state.
export function dashboardQueueRows(rows,report,error=null){
 const decisions=new Map((report?.rows??[]).map(r=>[r.url,r]));
 return rows.map(r=>{const d=decisions.get(r.url);if(d)return {...r,state:d.state==='ready'?'pending':d.state,queueReasons:d.reasons,queueEligibilityVerified:true,...(d.supersededBy?{supersededBy:d.supersededBy}:{}),...(d.recoveryRetry?{recoveryRetry:true}:{}),...(d.optionalRecovery?.length?{optionalRecovery:d.optionalRecovery}:{}),...(d.processingReview?{processingReview:true,reviewEvidencePath:d.reviewEvidencePath}:{})};
  return ['pending','held','review'].includes(r.state)?{...r,state:'held',queueEligibilityVerified:false,queueReasons:[error||'Routine queue eligibility unavailable.']}:r;
 });
}
export function assertRoutineReady(report,url){const row=report?.rows?.find(r=>r.url===url);if(row?.state!=='ready')throw Error('Bundle not eligible for routine transfer: '+(row?.reasons?.join('; ')||'Refresh queue readiness.'));return row;}
