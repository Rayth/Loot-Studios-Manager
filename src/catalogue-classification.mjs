import { bundleUrl, classificationFilters } from './supplier-catalogue.mjs';
import { classifyRow, releaseMonth } from './classification.mjs';
import { destinationRule } from './destination-rules.mjs';

const unique=a=>[...new Set(a)];
const exactMonth=s=>typeof s==='string'&&/^[A-Za-z]+,?\s+20\d{2}$/.test(s.trim())?releaseMonth(s.replace(',', '')):null;
// The live catalogue uses Month, YYYY beneath each card title. Prefer its
// date element; fallback only to card-local fragments in the observed container.
// Do not infer release dates from numeric prefixes, file names or sorting.
export function cardReleaseMonth(card){
 const fragments=card?.dateFragments||[];
 const explicit=(card?.releaseLabels||[]).map(exactMonth);
 const primary=fragments.filter(d=>d.classes?.includes('bndDate')&&d.context!=='update');
 const fallback=fragments.filter(d=>d.classes?.includes('listingItemCont')&&d.context!=='update');
 const values=explicit.length?explicit:primary.length?primary.map(d=>exactMonth(d.text)):fallback.map(d=>exactMonth(d.text)).filter(Boolean);
 const dates=unique(values.filter(Boolean));
 return values.some(v=>!v)||dates.length!==1?null:dates[0];
}
export function approvedCoverURL(raw){try{const u=new URL(raw);return u.protocol==='https:'&&u.hostname==='assets.loot-studios.com'&&!u.username&&!u.password&&!u.port&&!u.search&&!u.hash&&/\.(png|jpe?g|webp)$/i.test(u.pathname)?u.href:null;}catch{return null;}}
export function cardDateEvidence(raw,urls){
 const expected=new Set(urls.map(bundleUrl));const seen=new Set();const rows=[];
 if(!Array.isArray(raw?.cards))return {complete:false,rows:[],confirmed:0};
 for(const c of raw.cards){const url=bundleUrl(c.url);if(!expected.has(url)||seen.has(url))return {complete:false,rows:[],confirmed:0};seen.add(url);const coverURL=approvedCoverURL(c.coverURL);rows.push({url,releaseDate:cardReleaseMonth(c),...(coverURL?{coverURL}:{})});}
 return {complete:seen.size===expected.size,rows,confirmed:rows.filter(r=>r.releaseDate).length};
}
// Verify the exact same owned baseline and every filter count before deriving
// category membership. A partial filter scan must never imply non-membership.
export function validateMembership(report,urls){
 const expected=new Set(urls.map(bundleUrl));
 if(expected.size!==urls.length||!report?.complete||report.warning||report.baselineCount!==expected.size||report.filters?.length!==classificationFilters.length||report.rows?.length!==expected.size)throw new Error('Complete verified category and theme scans are required.');
 const rows=new Map();for(const r of report.rows){const url=bundleUrl(r.url);if(!expected.has(url)||rows.has(url)||!Array.isArray(r.membership)||unique(r.membership).length!==r.membership.length||r.membership.some(f=>!classificationFilters.includes(f)))throw new Error('Invalid filter membership evidence.');rows.set(url,r.membership);}
 for(const f of classificationFilters){const matches=report.filters.filter(x=>x.filter===f);const r=matches[0];const count=[...rows.values()].filter(m=>m.includes(f)).length;if(matches.length!==1||!r.verified||r.unexpectedCount!==0||r.reportedTotal!==count||r.observed!==count||r.activeFilters?.length!==2||!r.activeFilters.includes('Owned')||!r.activeFilters.includes(f))throw new Error('Incomplete or inconsistent filter: '+f);}
 return rows;
}
export function enrichCatalogue(data,scan,report,root,now=new Date().toISOString()){
 const urls=scan.rows.map(r=>r.url);if(!scan.verified||scan.expected!==urls.length||data.rows.length!==urls.length||!data.rows.every(r=>urls.includes(r.url)))throw new Error('Verified catalogue baseline differs from saved catalogue.');
 const memberships=validateMembership(report,urls);const dates=scan.cardDates;
 if(!dates?.complete||dates.rows.length!==urls.length||new Set(dates.rows.map(r=>r.url)).size!==urls.length||dates.rows.some(r=>!memberships.has(r.url)))throw new Error('Full catalogue card date evidence is required.');
 const dateMap=new Map(dates.rows.map(r=>[r.url,r.releaseDate]));const coverMap=new Map(dates.rows.map(r=>[r.url,approvedCoverURL(r.coverURL)]));
 const rows=data.rows.map(row=>{
  const membership=memberships.get(row.url);const category=membership.filter(f=>classificationFilters.slice(0,5).includes(f));const themes=membership.filter(f=>classificationFilters.slice(5).includes(f));const releaseDate=dateMap.get(row.url);
  const result=classifyRow(row,{url:row.url,ready:true,blocked:false,release:releaseDate?[releaseDate]:[],categories:category,themes,journeys:[],diagnostics:{source:'verified-owned-catalogue',membership,cardReleaseMonth:releaseDate}},root,now);
  // Keep existing explicit overrides distinguishable from independent supplier evidence.
  const override=destinationRule(row.url);
  result.classification.diagnostics.categorySource=override?'explicit-destination-rule':result.classification.observed.category?'supplier-filter':'unresolved';
  // The current membership does not prove saved Journey membership. The
  // known exact-slug rules and already saved reviewed values are preserved.
  if(result.metadataSource!=='legacy-inventory')result.metadataSource=result.category&&result.releaseDate?'supplier-catalogue':'owned-catalogue';
  const coverURL=coverMap.get(row.url);if(coverURL)result.coverURL=coverURL;
  return result;
 });
 return {...data,rows};
}
export function enrichmentSummary(data){
 const rows=data.rows;return {count:rows.length,coversConfirmed:rows.filter(r=>approvedCoverURL(r.coverURL)).length,datesConfirmed:rows.filter(r=>r.classification?.observed?.releaseDate).length,categoryResolved:rows.filter(r=>r.classification?.observed?.category).length,reviewCount:rows.filter(r=>r.metadataReviewRequired&&r.legacyStatus!=='excluded').length,unresolved:rows.filter(r=>!r.classification?.observed?.category||!r.classification?.observed?.releaseDate||r.metadataReviewRequired).map(r=>({url:r.url,title:r.title,category:r.category,releaseDate:r.releaseDate,membership:r.classification?.diagnostics?.membership,reasons:r.classification?.reasons}))};
}
