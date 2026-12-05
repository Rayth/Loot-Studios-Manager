import { bundleUrl } from './supplier-catalogue.mjs';
import { destination } from './catalogue.ts';
const months=['january','february','march','april','may','june','july','august','september','october','november','december'];
const clean=v=>typeof v==='string'?v.trim().replace(/\s+/g,' '):'';
export function releaseMonth(v){
 const s=clean(v).toLowerCase().replace(/^([a-z]+),\s+(20\d{2})$/, '$1 $2');let m=s.match(/^(\d{4})-(0[1-9]|1[0-2])(?:-(0[1-9]|[12]\d|3[01]))?$/);
 if(m){if(+m[1]<2000||+m[1]>2099)return null;if(m[3]&&new Date(Date.UTC(+m[1],+m[2]-1,+m[3])).getUTCMonth()!==+m[2]-1)return null;return m[1]+'-'+m[2];}
 m=s.match(/^(?:(\d{1,2})(?:st|nd|rd|th)?\s+)?([a-z]+)\s+(?:(\d{1,2})(?:st|nd|rd|th)?,?\s+)?(20\d{2})$/);if(!m||m[1]&&m[3])return null;const i=months.findIndex(x=>x===m[2]||x.slice(0,3)===m[2]);if(i<0)return null;const day=m[1]||m[3];if(day&&(+day<1||new Date(Date.UTC(+m[4],i,+day)).getUTCMonth()!==i))return null;return `${m[4]}-${String(i+1).padStart(2,'0')}`;
}
const norm=v=>clean(v).toLowerCase().replace(/[‐‑–—]/g,'-');
const cats=new Map([['subscription','subscription'],['subscriptions','subscription'],['freebie','Freebies'],['freebies','Freebies'],['loot reward','Loot Rewards'],['loot rewards','Loot Rewards'],['bonus bundle','Bonus Bundles'],['bonus bundles','Bonus Bundles'],['welcome pack','Welcome Packs'],['welcome packs','Welcome Packs'],['special project','Special Projects'],['special projects','Special Projects']]);
const themes=new Map([['fantasy','Fantasy'],['sci-fi','Sci-Fi'],['sci fi','Sci-Fi'],['science fiction','Sci-Fi']]);
const journeyIds=new Set(['fafnir-corruption-incarnate','kragudur-clan','monsters-journey-to-nidavellir','torzadur-clan','wodengar-clan']);
const directIds=new Set(['epic-fantasy-chess','3d-printing-hero-exclusive-bundle']);
const unique=a=>[...new Set(a)];
export function classifyEvidence(raw,evidence){
 const url=bundleUrl(raw),id=new URL(url).pathname.split('/')[2];
 if(evidence?.url!==url||evidence?.blocked||!evidence?.ready)throw new Error('Bundle metadata page is not verified.');
 const dates=unique((evidence.release||[]).map(releaseMonth).filter(Boolean));
 const categoryValues=unique((evidence.categories||[]).map(v=>cats.get(norm(v))).filter(Boolean));
 const themeValues=unique((evidence.themes||[]).map(v=>themes.get(norm(v))).filter(Boolean));
 const journeyValues=unique((evidence.journeys||[]).map(v=>norm(v).normalize('NFKD').replace(/\p{M}/gu,'')).map(v=>({'journey to nidavellir':'Journey to Nidavellir','journey to alfheim':'Journey to Alfheim','journey to valhalla':'Journey to Valhalla'})[v]).filter(Boolean));
 const reasons=[];let category=null,journey=null;
 if(id==='vikings-free-pack')category='Freebies';else if(journeyIds.has(id)){category='Special Projects';journey='Journey to Nidavellir';}else if(directIds.has(id))category='Special Projects';
 else if(categoryValues.length===1){category=categoryValues[0];if(category==='subscription')category=themeValues.length===1?themeValues[0]:null;}
 if(!category)reasons.push(categoryValues.length>1?'Conflicting category evidence':'Explicit category or subscription theme not confirmed');
 if(category==='Special Projects'&&!journey&&!directIds.has(id)){if(journeyValues.length===1)journey=journeyValues[0];else reasons.push('Special Projects subgroup not confirmed');}
 const releaseDate=dates.length===1?dates[0]:null;if(!releaseDate)reasons.push(dates.length>1?'Conflicting release months':'Original release month not confirmed');
 return {category,releaseDate,journey,theme:themeValues.length===1?themeValues[0]:null,reasons};
}
// Self-contained supplier renderer probe. Only explicit labels are authoritative.
// Ordinary publication/modified times, arbitrary descriptions, asset codes and
// suggested/related bundles are deliberately not used as release evidence.
export function inspectClassificationPage(expected){
 const url=location.origin+location.pathname.replace(/\/?$/,'/');if(url!==expected)return {url:expected,blocked:true,ready:false};
 const blocked=/just a moment|attention required|access denied|verify you are human/i.test(document.title)||!!document.querySelector('#challenge-form,#cf-challenge-running,iframe[src*="challenges.cloudflare.com"],input[type="password"]');
 if(blocked)return {url,blocked:true,ready:false};
 const scope=document.querySelector('main,[role="main"]')||document.body;
 const text=e=>(e?.innerText||e?.textContent||'').replace(/\s+/g,' ').trim();
 const visible=e=>!!e&&e.getClientRects().length>0&&getComputedStyle(e).visibility!=='hidden'&&getComputedStyle(e).display!=='none';
 const ignored=e=>e.closest('nav,header,footer,aside,[role="navigation"],.listingItem,.related,.related-products,.recommendations,form');
 const out={url,ready:typeof allGroups!=='undefined'&&Array.isArray(allGroups)&&allGroups.length>0,blocked:false,release:[],categories:[],themes:[],journeys:[],diagnostics:{dateCandidates:[],categoryCandidates:[],themeCandidates:[],journeyCandidates:[],classificationClasses:[]}};
 const fields={release:/^(?:original release(?: date)?|release date|launch date|released(?: on)?)\s*:?\s*/i,categories:/^(?:bundle category|category|bundle type)\s*:?\s*/i,themes:/^(?:thematic|theme)\s*:?\s*/i,journeys:/^(?:journey|project|series)\s*:?\s*/i};
 const allowed={release:/^(?:20\d{2}-\d{2}(?:-\d{2})?|(?:\d{1,2}(?:st|nd|rd|th)?\s+)?(?:Jan(?:uary)?|Feb(?:ruary)?|Mar(?:ch)?|Apr(?:il)?|May|Jun(?:e)?|Jul(?:y)?|Aug(?:ust)?|Sep(?:tember)?|Oct(?:ober)?|Nov(?:ember)?|Dec(?:ember)?)\s+(?:\d{1,2}(?:st|nd|rd|th)?,?\s+)?20\d{2})$/i,categories:/^(?:subscriptions?|freebies?|loot rewards?|bonus bundles?|welcome packs?|special projects?)$/i,themes:/^(?:fantasy|sci[- ]fi|science fiction)$/i,journeys:/^journey to (?:valhalla|[áa]lfheim|nidavellir)$/i};
 const put=(k,v)=>{if(typeof v==='string'&&allowed[k].test(v)&&!out[k].includes(v)&&out[k].length<12)out[k].push(v);};
 const elements=[...scope.querySelectorAll('dt,dd,p,span,div,li,th,td,strong,b,time,h1,h2,h3,h4,a')].filter(e=>visible(e)&&!ignored(e));
 for(const e of elements){const t=text(e);if(!t||t.length>150)continue;
  for(const [k,re] of Object.entries(fields)){const match=t.match(re);if(!match)continue;const rest=t.slice(match[0].length).trim();if(rest)put(k,rest);else{put(k,text(e.nextElementSibling));if(e.parentElement&&text(e.parentElement).length<=150)put(k,text(e.parentElement).replace(re,''));}}
  // Diagnostic dates are restricted to recognizable month/date strings only.
  for(const [field,key] of [['release','dateCandidates'],['categories','categoryCandidates'],['themes','themeCandidates'],['journeys','journeyCandidates']])if(allowed[field].test(t)&&out.diagnostics[key].length<12&&!out.diagnostics[key].includes(t))out.diagnostics[key].push(t);
  if(Object.values(allowed).some(re=>re.test(t))||Object.values(fields).some(re=>re.test(t))){const classes=[...e.classList,...(e.parentElement?.classList||[])].filter(c=>/^[a-z0-9_-]{1,50}$/i.test(c)&&/date|launch|release|theme|categor|tax|bundle|journey/i.test(c));for(const c of classes)if(!out.diagnostics.classificationClasses.includes(c)&&out.diagnostics.classificationClasses.length<25)out.diagnostics.classificationClasses.push(c);}
 }
 return out;
}
export function classificationScript(raw){return `(${inspectClassificationPage.toString()})(${JSON.stringify(bundleUrl(raw))})`;}
export function classifyRow(row,evidence,root,now=new Date().toISOString()){
 const found=classifyEvidence(row.url,evidence);const reasons=[...found.reasons];
 // Legacy metadata is authoritative until discrepancies have been reviewed.
 const category=row.category||found.category,releaseDate=row.releaseDate||found.releaseDate,journey=row.journey||found.journey;
 if(row.category&&found.category&&row.category!==found.category)reasons.push('Supplier category differs from saved category');
 if(row.releaseDate&&found.releaseDate&&row.releaseDate!==found.releaseDate)reasons.push('Supplier release month differs from saved release month');
 if(row.journey&&found.journey&&row.journey!==found.journey)reasons.push('Supplier journey differs from saved journey');
 let proposedPath=null;try{proposedPath=destination(root,{url:row.url,bundle:row.title,category,release_date:releaseDate,journey});}catch{reasons.push('Destination path requires review');}
 const legacy=row.metadataSource==='legacy-inventory';
 // An audit must not degrade an established legacy record just because live
 // evidence is absent. A disagreement, however, must remain visible.
 const review=legacy?row.metadataReviewRequired||reasons.some(r=>r.includes('differs')):reasons.length>0||!proposedPath;
 return {...row,category,releaseDate,journey:journey||null,metadataSource:legacy?'legacy-inventory':(category&&releaseDate?'supplier-page':'owned-catalogue'),metadataReviewRequired:!!review,classification:{checkedAt:now,observed:found,proposedPath,reasons,diagnostics:evidence.diagnostics||{}}};
}
