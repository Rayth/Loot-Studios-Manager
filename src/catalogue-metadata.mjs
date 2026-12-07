import { approvedCoverURL } from './bundle-cover-url.mjs';
// Read-only diagnostic for the observed My Loots card structure. No request
// interception, credentials, storage inspection, or raw HTML is returned.
export function inspectCatalogueMetadata(approveCover=approvedCoverURL){
 const origin='https://app.lootstudios.com';
 if(location.origin!==origin||!/^\/my-loots\/?$/.test(location.pathname))return {error:'Not on My Loots.'};
 if(/just a moment|attention required|access denied|verify you are human/i.test(document.title)||document.querySelector('#challenge-form,#cf-challenge-running,iframe[src*="challenges.cloudflare.com"],input[type="password"]'))return {error:'Supplier page not verified.'};
 const text=e=>(e?.innerText||e?.textContent||'').replace(/\s+/g,' ').trim();
 const visible=e=>e.getClientRects().length>0&&getComputedStyle(e).visibility!=='hidden'&&getComputedStyle(e).display!=='none';
 const classes=e=>[...(e?.classList||[])].filter(c=>/^[a-z0-9_-]{1,60}$/i.test(c)).slice(0,40);
 const canonical=a=>{try{const u=new URL(a.href);return u.origin===origin&&/^\/bundle\/[a-z0-9-]+\/?$/.test(u.pathname)?u.origin+u.pathname.replace(/\/?$/,'/'):null;}catch{return null;}};
 const taxonomy=/^(?:subscriptions?|freebies?|loot rewards?|bonus bundles?|welcome packs?|special projects?|fantasy|sci[- ]?fi|science fiction|journey to (?:valhalla|[áa]lfheim|nidavellir))$/i;
 const month='(?:Jan(?:uary)?|Feb(?:ruary)?|Mar(?:ch)?|Apr(?:il)?|May|Jun(?:e)?|Jul(?:y)?|Aug(?:ust)?|Sep(?:t(?:ember)?)?|Oct(?:ober)?|Nov(?:ember)?|Dec(?:ember)?)';
 const date=new RegExp('^(?:(?:original release(?: date)?|release date|launch date|released(?: on)?|launch|release|published|updated)\\s*:?\\s*)?(?:20\\d{2}[-/]\\d{1,2}(?:[-/]\\d{1,2})?(?:T\\d{2}:\\d{2}:\\d{2}(?:\\.\\d{1,3})?(?:Z|[+-]\\d{2}:\\d{2})?)?|\\d{1,2}[-/.]\\d{1,2}[-/.]20\\d{2}|(?:\\d{1,2}(?:st|nd|rd|th)?\\s+)?'+month+'\\s+(?:\\d{1,2}(?:st|nd|rd|th)?,?\\s+)?20\\d{2}|'+month+'\\s+20\\d{2})$','i');
 const dateFragment=new RegExp('(?:\\b20\\d{2}[-/.]\\d{1,2}(?:[-/.]\\d{1,2})?\\b|\\b\\d{1,2}[-/.]\\d{1,2}[-/.](?:20\\d{2}|\\d{2})\\b|\\b\\d{1,2}[-/.]20\\d{2}\\b|\\b(?:\\d{1,2}(?:st|nd|rd|th)?[\\s,./-]+)?'+month+'\\.?[\\s,./-]+(?:\\d{1,2}(?:st|nd|rd|th)?[\\s,./-]+)?20\\d{2}\\b|\\b20\\d{2}[\\s,./-]+'+month+'\\b)','gi');
 const dateOrTax=v=>taxonomy.test(v)||date.test(v);
 const relevantName=n=>/^(?:data-[a-z0-9_-]*(?:date|launch|release|year|month|categor|theme|tax|type|journey|sort|group|publish)[a-z0-9_-]*|datetime|itemprop)$/i.test(n)&&!/token|secret|auth|session|cookie|password|email|user|account|nonce|signature|key|credential/i.test(n);
 const attrs=e=>Array.from(e.attributes||[]).filter(a=>relevantName(a.name)).slice(0,20).map(a=>{const v=a.value.trim();return {name:a.name,value:dateOrTax(v)||/^\d{1,13}$/.test(v)||/^(?:datePublished|dateCreated|dateModified|releaseDate|genre|category)$/i.test(v)?v:null};});
 const filters=[...document.querySelectorAll('.lootsFilterActual .compChipLabel')].filter(visible).map(text);
 if(filters.length!==1||filters[0].toLowerCase()!=='owned'||!document.querySelector('.toggleBundle.active'))return {error:'Owned-only Bundles filter not confirmed.'};
 const filterControls=[...document.querySelectorAll('label,span,p,div,button')].filter(e=>visible(e)&&taxonomy.test(text(e))&&!e.closest('.listingItem,header,footer,nav')&&!Array.from(e.children||[]).some(c=>taxonomy.test(text(c)))).slice(0,30).map(e=>({label:text(e),tag:e.tagName,classes:classes(e),parentClasses:classes(e.parentElement),grandparentClasses:classes(e.parentElement?.parentElement),attributes:attrs(e),parentAttributes:e.parentElement?attrs(e.parentElement):[]}));
 const cards=[];for(const card of document.querySelectorAll('.lootsDisplayCont .listingItem')){
  const urls=[...new Set([...card.querySelectorAll('a[href]')].map(canonical).filter(Boolean))];if(urls.length!==1)continue;
  const elements=[card,...card.querySelectorAll('*')];const labels=[],attributes=[],dateFragments=[];
  for(const e of elements){
   const t=text(e);if(t.length<=100&&dateOrTax(t)&&visible(e)&&!Array.from(e.children||[]).some(c=>text(c)===t)&&labels.length<20)labels.push({text:t,tag:e.tagName,classes:classes(e),parentClasses:classes(e.parentElement)});
   if(t.length<=160&&visible(e)&&!Array.from(e.children||[]).some(c=>text(c)===t)){for(const m of t.matchAll(dateFragment)){const value=m[0];if(!dateFragments.some(d=>d.text===value)&&dateFragments.length<10)dateFragments.push({text:value,tag:e.tagName,classes:classes(e),parentClasses:classes(e.parentElement),context:/\b(?:updated|modified)\b/i.test(t)?'update':/\b(?:release|released|launch|launched)\b/i.test(t)?'release-label':'unlabelled'});}}
   const a=attrs(e);if(a.length&&attributes.length<24)attributes.push({tag:e.tagName,classes:classes(e),attributes:a});
  }
  const releaseLabels=elements.filter(e=>classes(e).includes('bndDate')&&visible(e)).map(text).filter(t=>/^[A-Za-z]+,?\s+20\d{2}$/.test(t));
  const coverURLs=new Set();for(const node of card.querySelectorAll('.listingItemImage.bundle-image')){
   const images=[...node.querySelectorAll('img')];if(node.tagName==='IMG')images.unshift(node);
   for(const img of images){
    // currentSrc represents the actually selected responsive resource. If a
    // lazy-loaded placeholder is not an official image, try the declared URL.
    const candidates=[img.currentSrc,img.getAttribute?.('data-src'),img.getAttribute?.('data-lazy-src'),img.src,img.getAttribute?.('src')];
    const cover=candidates.map(raw=>approveCover(raw,origin)).find(Boolean);if(cover)coverURLs.add(cover);
   }
   // Some older cards use a CSS background rather than an img element.
   if(!images.length||!coverURLs.size){const bg=getComputedStyle(node).backgroundImage??'';for(const match of bg.matchAll(/url\(["']?([^"')]+)["']?\)/g)){const cover=approveCover(match[1],origin);if(cover)coverURLs.add(cover);}}
  }
  cards.push({url:urls[0],classes:classes(card),labels,attributes,dateFragments,releaseLabels,...(coverURLs.size===1?{coverURL:[...coverURLs][0]}:{})});
 }
 return {cardCount:cards.length,filterControls,cards};
}
export const catalogueMetadataScript=()=>`(${inspectCatalogueMetadata.toString()})(${approvedCoverURL.toString()})`;
// Choose representative card diagnostics using existing categories only as
// sample-selection labels, not as evidence of a supplier classification.
export function catalogueMetadataReport(evidence,verifiedUrls,legacy){
 if(evidence?.error)return {error:evidence.error};
 if(!Array.isArray(evidence?.cards))return {error:'Catalogue card metadata unavailable.'};
 const allowed=new Set(verifiedUrls);const cards=evidence.cards.filter(c=>allowed.has(c.url));
 const selected=new Map();for(const c of cards.slice(0,3))selected.set(c.url,c);
 const categories=new Set();for(const c of cards){const category=legacy.get(c.url)?.category;if(category&&!categories.has(category)){categories.add(category);selected.set(c.url,c);}if(selected.size>=12)break;}
 return {cardCount:cards.length,verifiedBundleCount:allowed.size,cardsWithLabels:cards.filter(c=>c.labels.length).length,cardsWithDateFragments:cards.filter(c=>c.dateFragments?.length).length,dateFormats:[...new Set(cards.flatMap(c=>(c.dateFragments||[]).map(d=>d.text.replace(/\d/g,'#'))))].slice(0,30),cardsWithAttributes:cards.filter(c=>c.attributes.length).length,filterControls:evidence.filterControls||[],samples:[...selected.values()].map(c=>({...c,sampleCategory:legacy.get(c.url)?.category??null})),note:'Sample categories are from the legacy inventory, not supplier evidence. Attribute values outside the diagnostic allowlist are omitted. Dates are candidates only, not confirmed original release dates.'};
}
