// Durable pre-publication review state comes from queue run receipts, never
// from speculative changes to the legacy inventory. A committed status wins.
import {readdirSync,readFileSync,existsSync,writeFileSync,renameSync,statSync} from 'node:fs';
import {join,win32,basename} from 'node:path';
import {createHash,randomUUID} from 'node:crypto';
import {bundleUrl} from './supplier-catalogue.mjs';
const hash=v=>createHash('sha256').update(JSON.stringify(v)).digest('hex');
const rootKey=v=>typeof v==='string'?win32.normalize(v).toLowerCase():null;
const read=p=>JSON.parse(readFileSync(p,'utf8'));
const checkpointName=/^\d{4,}-[0-9a-f-]{36}\.json$/i;
function reviewEntry(entry){return entry?.status==='recorded-recovery'&&entry.stage==='routine-finished'&&entry.publicationPerformed===true||entry?.status==='needs-review'&&entry.stage==='review-complete'&&entry.publicationPerformed===false&&entry.managementUpdated===false&&entry.cleanupPerformed===false&&entry.bundleCompleted===false;}
export function writeReviewCheckpoint(dir,entry,path){
 const name=basename(path);if(!checkpointName.test(name))throw Error('Invalid review report name.');
 const target=join(dir,'review-'+name),temp=join(dir,'review-'+randomUUID()+'.tmp');
 writeFileSync(temp,JSON.stringify({...entry,evidencePath:path},null,2),{flag:'wx'});renameSync(temp,target);
}
export function readProcessingReviews(runsRoot,settings){
 const result=new Map();if(!existsSync(runsRoot))return result;
 for(const d of readdirSync(runsRoot,{withFileTypes:true})){
  if(!d.isDirectory()||!/^[0-9a-f-]{36}$/i.test(d.name))continue;
  const dir=join(runsRoot,d.name),start=join(dir,'started.json');if(!existsSync(start))continue;
  const started=read(start);if(started.schemaVersion!==1||rootKey(started.settings?.libraryRoot)!==rootKey(settings.libraryRoot))continue;
  const allowed=new Set((started.targets??[]).map(r=>bundleUrl(r.url)));
  const finished=join(dir,'finished.json');let entries;
  if(existsSync(finished)){const receipt=read(finished);entries=receipt.results??[];}
  else{
   // Small checkpoints avoid reopening large reports. Recover a report written
   // immediately before interruption, even if its small index was not saved.
   entries=readdirSync(dir).filter(n=>checkpointName.test(n)).map(n=>{const p=join(dir,n),small=join(dir,'review-'+n);if(existsSync(small))return read(small);const r=read(p);return {...r.entry,evidencePath:p};});
  }
  for(const e of entries){if(!reviewEntry(e)||!allowed.has(bundleUrl(e.url)))continue;
   const url=bundleUrl(e.url),path=e.evidencePath;const name=typeof path==='string'?win32.basename(path):'';if(!checkpointName.test(name)||!existsSync(join(dir,name)))continue;
   const candidate={url,reasons:Array.isArray(e.reviewReasons)&&e.reviewReasons.length?e.reviewReasons.filter(v=>typeof v==='string'):['Processing requires review.'],evidencePath:join(dir,name),runId:d.name};
   // Run directories are UUIDs; use the evidence file's recorded write time
   // to select the latest applicable review rather than UUID ordering.
   const stamp=readFileTimestamp(join(dir,name));const prior=result.get(url);
   if(!prior||stamp>prior.stamp||stamp===prior.stamp&&candidate.evidencePath>prior.evidencePath)result.set(url,{...candidate,stamp});
  }
 }
 return result;
}
const readFileTimestamp=p=>statSync(p).mtimeMs;
export function applyProcessingReviews(report,reviews,retryUrl=null){
 if(!reviews?.size)return report;
 const rows=report.rows.map(row=>{
  const r=reviews.get(row.url);if(!r||row.state!=='ready'||row.url===retryUrl)return row;
  return {...row,state:'review',reasons:r.reasons,processingReview:true,reviewEvidencePath:r.evidencePath};
 });
 const count=rows.filter(r=>r.state==='review').length;if(!count)return report;
 const {previewSHA256,...base}=report;const body={...base,rows,counts:{...report.counts,ready:report.counts.ready-count,held:report.counts.held+count},next:rows.find(r=>r.state==='ready')??null};return {...body,previewSHA256:hash(body)};
}
