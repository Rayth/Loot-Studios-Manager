import { bundleUrl, classificationFilters } from './supplier-catalogue.mjs';
// Filter evidence is separate from the ownership import and cannot change it.
export function filterEvidence(filter,result,last,baseline){
 if(!classificationFilters.includes(filter))throw new Error('Unknown filter');
 const expected=new Set(baseline.map(bundleUrl));
 const labels=(last?.activeFilters||[]).map(x=>x.toLowerCase());
 const urls=[...new Set((result?.rows||[]).map(r=>bundleUrl(r.url)))];
 const outside=urls.filter(u=>!expected.has(u));
 const verified=!!result?.verified&&labels.length===2&&labels.includes('owned')&&labels.includes(filter.toLowerCase())&&!outside.length&&urls.length===result.expected;
 return {filter,verified,activeFilters:last?.activeFilters??[],reportedTotal:result?.expected??null,observed:urls.length,unexpectedCount:outside.length,urls:verified?urls:[],reason:verified?null:'Exact filter, reported total, coverage or baseline membership not confirmed'};
}
export function membershipReport(evidence,baseline){
 const complete=classificationFilters.every(f=>evidence.some(e=>e.filter===f&&e.verified));
 const rows=baseline.map(u=>{const url=bundleUrl(u);const membership=evidence.filter(e=>e.verified&&e.urls.includes(url)).map(e=>e.filter);return {url,membership};});
 return {complete,baselineCount:rows.length,filters:evidence.map(({urls,...e})=>e),unassigned:rows.filter(r=>!r.membership.some(x=>classificationFilters.slice(0,5).includes(x))).map(r=>r.url),multipleCategories:rows.filter(r=>r.membership.filter(x=>classificationFilters.slice(0,5).includes(x)).length>1).map(r=>r.url),rows,note:'Read-only supplier filter membership; no release dates inferred, no saved classifications changed.'};
}

// A filtered sample may contribute only when its exact two active chips match.
export function filteredSample(filter,sample){
 const labels=sample?.activeFilters?.map(x=>x.toLowerCase())||[];
 const exact=labels.length===2&&labels.includes('owned')&&labels.includes(filter.toLowerCase());
 return {...sample,ownedSelected:!!sample?.ownedSelected&&exact,extraFilterCount:exact?0:1,empty:!!sample?.empty||exact&&sample?.totalCandidates?.length===1&&sample.totalCandidates[0]===0&&sample.rows?.length===0};
}
