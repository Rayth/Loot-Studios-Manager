import { createHash, randomUUID } from 'node:crypto';
import { mkdirSync, readFileSync, writeFileSync, renameSync, unlinkSync } from 'node:fs';
import { join } from 'node:path';
import { normalizeRoot } from './settings.mjs';
import { bundleUrl } from './supplier-catalogue.mjs';

// Application-owned snapshot, never a replacement for the legacy inventory or queue.
const text=(v,n=250)=>typeof v==='string'?v.trim().slice(0,n):'';
const allowedCategories=new Set(['Fantasy','Sci-Fi','Freebies','Loot Rewards','Bonus Bundles','Welcome Packs','Special Projects']);
const statusSet=new Set(['completed','pending','partially-completed','excluded']);
export function legacyRecords(doc){
 if(!Array.isArray(doc?.bundles))throw new Error('Existing inventory format is unsupported.');
 const records=new Map();
 for(const r of doc.bundles){const url=bundleUrl(r.url);if(records.has(url))throw new Error('Duplicate URL in existing inventory.');
  records.set(url,{url,title:text(r.bundle),category:allowedCategories.has(r.category)?r.category:null,releaseDate:/^\d{4}-(0[1-9]|1[0-2])$/.test(r.release_date)?r.release_date:null,legacyStatus:statusSet.has(r.status)?r.status:null,...(r.desktop_exclusion_managed===true?{exclusionManaged:true}:{})});}
 return records;
}
export function buildSnapshot(scan,legacy,now=new Date().toISOString(),previous=null){
 const prior=new Map((previous?.rows||[]).map(r=>[r.url,r]));
 if(!scan?.verified||!scan.ownedSelected||!scan.bundlesSelected||scan.nextPage||scan.loadMore||!Array.isArray(scan.rows)||!Number.isSafeInteger(scan.expected)||scan.expected<0||scan.rows.length!==scan.expected||scan.count!==scan.expected)throw new Error('A complete verified Owned scan is required before importing.');
 const seen=new Set();const rows=scan.rows.map(r=>{
  const url=bundleUrl(r.url);if(seen.has(url))throw new Error('Duplicate URL in scanned catalogue.');seen.add(url);
  const old=legacy.get(url);const observedTitle=text(r.title);const title=old?.title||observedTitle||null;
  // Free Viking Pack destination correction is explicit; do not rewrite supplier metadata.
  const category=old?(url.endsWith('/vikings-free-pack/')?'Freebies':old.category):null;
  const releaseDate=old?.releaseDate??null;
  const fresh={url,title,category,releaseDate,legacyStatus:old?.legacyStatus??null,metadataSource:old?'legacy-inventory':'owned-catalogue',metadataReviewRequired:!title||!category||!releaseDate||!old?.legacyStatus};
  const saved=prior.get(url);if(saved?.coverURL)fresh.coverURL=saved.coverURL;if(saved?.classification&&(!old&&saved.metadataSource!=='legacy-inventory'||old&&saved.category===category&&saved.releaseDate===releaseDate)&&saved.title===title){return {...fresh,category:saved.category,releaseDate:saved.releaseDate,journey:saved.journey??null,metadataSource:old?'legacy-inventory':saved.metadataSource,metadataReviewRequired:saved.metadataReviewRequired,classification:saved.classification};}return fresh;
 });
 return {schemaVersion:1,supplier:'loot-studios',importedAt:now,reportedTotal:scan.expected,rows};
}
function snapshotPath(dir,root){return join(dir,'catalogues',createHash('sha256').update(normalizeRoot(root).toLowerCase()).digest('hex')+'.json');}
export function snapshotSummary(data){return data?{importedAt:data.importedAt,count:data.rows.length,reviewCount:data.rows.filter(r=>r.metadataReviewRequired).length,legacyMatched:data.rows.filter(r=>r.metadataSource==='legacy-inventory').length}:null;}
export function loadSnapshot(dir,root){
 let raw;try{raw=readFileSync(snapshotPath(dir,root),'utf8');}catch(e){if(e.code==='ENOENT')return null;throw e;}
 const d=JSON.parse(raw);if(d.schemaVersion!==1||d.supplier!=='loot-studios'||!Array.isArray(d.rows)||d.reportedTotal!==d.rows.length||typeof d.importedAt!=='string')throw new Error('Saved application catalogue format is unsupported.');
 const seen=new Set();for(const r of d.rows){const url=bundleUrl(r.url);if(url!==r.url||seen.has(url))throw new Error('Invalid saved catalogue URLs.');seen.add(url);}
 return d;
}
export function saveSnapshot(dir,root,data){
 const file=snapshotPath(dir,root);mkdirSync(join(dir,'catalogues'),{recursive:true});const temp=file+'.'+randomUUID()+'.tmp';
 try{writeFileSync(temp,JSON.stringify(data,null,2)+'\n',{flag:'wx'});renameSync(temp,file);}finally{try{unlinkSync(temp);}catch(e){if(e.code!=='ENOENT')throw e;}}
 return snapshotSummary(data);
}
