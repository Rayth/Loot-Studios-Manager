// Supplier-page functions are intentionally self-contained and run only in the
// isolated authenticated Electron renderer. No credential access or file writes.
export const classificationFilters=['Subscription','Loot Reward','Freebie','Welcome Pack','Special Projects','Fantasy','Sci-fi'];
export function cataloguePage(action='inspect',filter=null) {
  if(location.origin!=='https://app.lootstudios.com'||!/^\/my-loots\/?$/.test(location.pathname))return {error:'Not on My Loots.'};
  const visible=e=>!!e&&e.getClientRects().length>0&&getComputedStyle(e).visibility!=='hidden'&&getComputedStyle(e).display!=='none';
  const text=e=>(e?.innerText||e?.textContent||'').replace(/\s+/g,' ').trim();
  const label=e=>(e.getAttribute('aria-label')||text(e)||e.value||'').trim();
  const scope=document.querySelector('main,[role="main"]')||document.body;
  const controls=[...document.querySelectorAll('button,a[href],label,select,input[type="radio"],input[type="checkbox"],[role="button"],[role="tab"],[role="option"],[role="radio"]')].filter(visible);
  const owned=/^owned(?: bundles| loots)?$/i,bundles=/^bundles$/i;
  const all=[...scope.querySelectorAll('button,a,label,span,div,li,p,strong,h1,h2,h3,h4,h5,h6')].filter(visible);
  // Some supplier controls are styled DIVs or SPANs, not semantic buttons.
  const exact=re=>all.filter(e=>re.test(text(e))&&!Array.from(e.children).some(c=>visible(c)&&re.test(text(c))));
  const state=e=>{
    const associated=e.tagName==='LABEL'?e.control:e;
    return !!associated?.checked||['aria-selected','aria-pressed','aria-checked'].some(a=>e.getAttribute(a)==='true')||['page','true'].includes(e.getAttribute('aria-current'))||e.matches('.active,.selected,.is-active,.is-selected,.current,.checked')||['active','selected','checked','on'].includes(e.getAttribute('data-state'))||e.getAttribute('data-active')==='true';
  };
  const chain=(e,n=4)=>{const out=[];for(let i=0;e&&e!==scope&&i<n;i++,e=e.parentElement)out.push(e);return out;};
  const tabGroup=e=>chain(e,6).find(p=>/\bMiniatures\b/i.test(text(p))&&/\bTerrain\b/i.test(text(p))&&/\bBundles\b/i.test(text(p))&&text(p).length<100);
  // Confirm the exact active-filter chip structure observed on My Loots. The
  // surrounding breadcrumb can include additional labels/icons, so do not require
  // its entire text to match a single filter.
  const supplierFilterChip=e=>e.matches('.compChipLabel')&&chain(e,7).some(p=>p.matches('.compChip')&&chain(p,5).some(q=>q!==p&&q.matches('.lootsFilterActual')));
  const supplierOwnedChip=e=>supplierFilterChip(e)&&owned.test(text(e));
  const activeFilters=all.filter(supplierFilterChip).map(text);
  const extraFilterCount=activeFilters.filter(t=>!owned.test(t)).length;
  const exactFilter=!!filter&&activeFilters.length===2&&activeFilters.some(t=>owned.test(t))&&activeFilters.some(t=>t.toLowerCase()===filter.toLowerCase());
  const filtersValid=filter?exactFilter:extraFilterCount===0;
  const ownedChip=e=>supplierOwnedChip(e)||chain(e,5).find(p=>/^My Loots\s*\/\s*Owned(?:\s*[×✕✖x])?(?:\s*[\p{P}\p{S}])?$/iu.test(text(p)));
  const supplierBundleToggle=e=>chain(e,5).find(p=>p.matches('.toggleBundle')&&chain(p,4).some(q=>q!==p&&q.matches('.theToggle')));
  const ownedLabels=exact(/^owned(?: bundles| loots)?(?:\s*[×✕✖x])?$/i),bundleLabels=exact(bundles).filter(e=>supplierBundleToggle(e)||tabGroup(e));
  const matches=(re)=>controls.filter(e=>re.test(label(e))||e.tagName==='SELECT'&&[...e.options].some(o=>re.test(text(o))));
  const oc=matches(owned),bc=matches(bundles).filter(e=>e.tagName==='SELECT'||tabGroup(e)||e.getAttribute('role')==='tab');
  const beforeGroup=e=>{const group=tabGroup(e);const parents=chain(e,4);return group&&parents.includes(group)?parents.slice(0,parents.indexOf(group)):parents;};
  const isSelected=(e,re)=>e.tagName==='SELECT'?re.test(text(e.selectedOptions[0])):beforeGroup(e).some(state);
  const chip=ownedLabels.some(ownedChip);
  const ownedSelected=chip||oc.some(e=>isSelected(e,owned))||ownedLabels.some(e=>chain(e,3).some(state));
  const bundleSelected=bc.some(e=>isSelected(e,bundles))||bundleLabels.some(e=>{const toggle=supplierBundleToggle(e);return toggle?state(toggle):beforeGroup(e).some(state);});
  // Keep visually styled controls distinct from explicit selected-state evidence.
  const candidate=(e)=>e.closest('button,label,[role="button"],[role="tab"],[role="radio"],a[href]')||chain(e,3).find(p=>getComputedStyle(p).cursor==='pointer')||null;
  const activate=(candidates,re,already,labels)=>{
    if(already)return {performed:false,reason:'Already selected'};
    const options=[...new Set([...candidates,...labels.map(candidate).filter(Boolean)])];
    // Prefer the semantic parent if both a parent and its nested label match.
    const unique=options.filter(e=>!options.some(p=>p!==e&&p.contains(e)));
    if(unique.length!==1)return {performed:false,reason:unique.length?'Ambiguous control':'Control not found'};
    const e=unique[0];if(e.disabled||e.getAttribute('aria-disabled')==='true')return {performed:false,reason:'Control disabled'};
    if(e.tagName==='SELECT'){const o=[...e.options].find(x=>re.test(text(x)));if(!o)return {performed:false,reason:'Option not found'};e.value=o.value;e.dispatchEvent(new Event('change',{bubbles:true}));}
    else {if(e.tagName==='A'){const u=new URL(e.href);if(u.origin!==location.origin||!/^\/my-loots\/?$/.test(u.pathname))return {performed:false,reason:'Unexpected navigation target'};}e.click();}
    return {performed:true};
  };
  if(action==='bundles')return activate([...bc,...bundleLabels.map(supplierBundleToggle).filter(Boolean)],bundles,bundleSelected,bundleLabels);
  if(action==='owned')return activate(oc,owned,ownedSelected,ownedLabels.filter(e=>owned.test(text(e))&&!ownedChip(e))); 
  if(action==='filter-on'||action==='filter-off'){
    const challenge=/just a moment|attention required|access denied|verify you are human/i.test(document.title)||document.querySelector('#challenge-form,#cf-challenge-running,iframe[src*="challenges.cloudflare.com"],input[type="password"]');
    if(challenge||!ownedSelected||!bundleSelected||!filter||activeFilters.length!==(action==='filter-on'?1:2)||!(action==='filter-on'?extraFilterCount===0:exactFilter))return {performed:false,reason:'Filter state not confirmed'};
    const candidates=[...new Set(all.filter(e=>text(e).toLowerCase()===filter.toLowerCase()).map(e=>e.closest('.compCheckable')).filter(e=>e&&visible(e)&&!e.closest('.listingItem,header,footer,nav,.lootsFilterActual')))];
    if(candidates.length!==1)return {performed:false,reason:'Unique filter control not found'};
    candidates[0].click();return {performed:true};
  }
  const links=[...scope.querySelectorAll('a[href]')].filter(a=>visible(a)&&!a.closest('header,footer,nav,[role="navigation"],.menu-item'));
  const canonical=a=>{try{const u=new URL(a.href);return u.origin===location.origin&&/^\/bundle\/[a-z0-9-]+\/?$/.test(u.pathname)?u.origin+u.pathname.replace(/\/?$/,'/'):null;}catch{return null;}};
  const bundleLinks=links.filter(a=>canonical(a));
  // The actual scroll container can be nested, and CSS smooth scrolling can
  // remain pending in a hidden window. Use explicit instant element scrolling.
  const root=document.scrollingElement;
  const viewport=e=>e===root?(root.clientHeight||innerHeight):e.clientHeight;
  const metrics=e=>({top:e.scrollTop,height:e.scrollHeight,viewport:viewport(e),bottom:e.scrollTop+viewport(e)>=e.scrollHeight-5});
  const scrollCandidates=[...new Set([...bundleLinks.flatMap(a=>chain(a,30)),scope,document.body])].filter(e=>bundleLinks.length>0&&e!==root&&e.scrollHeight>e.clientHeight+5&&/^(auto|scroll|overlay)$/.test(getComputedStyle(e).overflowY)&&bundleLinks.every(a=>e.contains(a)));
  const target=scrollCandidates[0]||root;
  if(action==='scroll'){
    if(!ownedSelected||!bundleSelected||!filtersValid||/just a moment|attention required|access denied/i.test(document.title)||document.querySelector('#challenge-form,#cf-challenge-running,iframe[src*="challenges.cloudflare.com"]'))return {performed:false,reason:'Filters or page state not confirmed'};
    const before=metrics(target),next=Math.min(before.height-before.viewport,before.top+Math.max(300,Math.floor(before.viewport*.85)));
    if(next>before.top){if(typeof target.scrollTo==='function')target.scrollTo({top:next,behavior:'instant'});else target.scrollTop=next;
      if(target.scrollTop===before.top){target.scrollTop=next;if(target.scrollTop===before.top&&target===root&&typeof window!=='undefined')window.scrollTo({top:next,behavior:'instant'});}}
    // If the page did not move, ask the last card to enter the viewport. This
    // also handles layouts where the browser chooses another scrolling ancestor.
    let fallback=false;
    if(!before.bottom&&target.scrollTop===before.top&&bundleLinks.length){bundleLinks.at(-1).scrollIntoView?.({block:'end',behavior:'instant'});fallback=true;}
    return {performed:true,target:target===root?'document':'nested',before,after:metrics(target),fallback};
  }
  const usable=t=>!!t&&t.length<=250&&!/^(?:view|open|details|learn more|see more|read more|view bundle|view details|download|east|arrow_forward|arrow forward|chevron_right)(?:\s+(?:east|arrow_forward|arrow forward|chevron_right|→|›))?$/i.test(t);
  const clean=t=>String(t??'').replace(/\s+/g,' ').trim();
  const rows=[];for(const a of bundleLinks){const url=canonical(a);let title='';
    // Search a small ancestor chain, never borrow a heading from another card.
    for(const p of chain(a,7)){
      if(p!==a&&[...p.querySelectorAll('a[href]')].some(x=>canonical(x)&&canonical(x)!==url))break;
      const headings=[...p.querySelectorAll('h1,h2,h3,h4,h5,h6,[role="heading"]')].filter(visible).map(text).filter(usable);
      if(headings.length===1){title=headings[0];break;}
      if(headings.length>1)break;
    }
    if(!title)title=[a.getAttribute('aria-label'),a.getAttribute('title'),text(a),a.querySelector('img[alt]')?.alt].map(clean).find(usable)||'';
    rows.push({url,title});}
  const body=text(scope);const plainTotals=all.filter(e=>/^[\d,]+\s+results$/i.test(text(e))).map(e=>Number(text(e).split(/\s/)[0].replace(/,/g,'')));const totals=[...body.matchAll(/\b(?:showing\s+\d+\s*[-–]\s*\d+\s+of\s+([\d,]+)(?:\s+(?:results|bundles))?|([\d,]+)\s+(?:owned\s+)?(?:bundles|results)\s+found|(?:total results|total bundles|results found)\s*:?\s*([\d,]+))\b/gi)].map(m=>Number((m[1]||m[2]||m[3]).replace(/,/g,'')));
  const pagination=[...document.querySelectorAll('.pagination,.woocommerce-pagination,[aria-label*="pagination" i],nav[aria-label*="page" i]')].filter(visible);
  const next=pagination.flatMap(p=>[...p.querySelectorAll('a,button,[role="button"]')]).filter(e=>visible(e)&&(/^(?:next|next page|›|»|>)$/i.test(label(e))||e.getAttribute('rel')==='next')&&!e.disabled&&e.getAttribute('aria-disabled')!=='true'&&!e.closest('.disabled,[disabled]'));
  const more=controls.filter(e=>/^(?:load more|show more)(?: bundles| results)?$/i.test(label(e))&&!e.disabled&&e.getAttribute('aria-disabled')!=='true');
  // Navigation beyond the visible page is intentionally not automated yet.
  const describe=e=>({tag:e.tagName,role:e.getAttribute('role')||'',classes:[...e.classList].filter(c=>/^[a-z0-9_-]{1,60}$/i.test(c)).slice(0,12),selected:state(e),cursor:getComputedStyle(e).cursor,background:getComputedStyle(e).backgroundColor});
  const diagnostics={viewport:{width:typeof innerWidth==='number'?innerWidth:0,height:typeof innerHeight==='number'?innerHeight:0},visibility:document.visibilityState||'unknown',ownedChip:chip,extraFilterCount,ownedLabels:ownedLabels.slice(0,5).map(e=>chain(e,5).map(describe)),bundleLabels:bundleLabels.slice(0,5).map(e=>chain(e,5).map(describe)),anchorCount:links.length,bundleAnchorCount:rows.length,plainTotals:[...new Set(plainTotals)],scroll:metrics(target),documentScroll:metrics(root),scrollTarget:target===root?'document':describe(target),scrollCandidates:scrollCandidates.slice(0,5).map(e=>({...describe(e),...metrics(e)})),cardStructure:bundleLinks.slice(0,2).map(a=>chain(a,6).map(e=>({...describe(e),headingCount:e.querySelectorAll('h1,h2,h3,h4,h5,h6,[role="heading"]').length}))),titlesFound:rows.filter(r=>r.title).length,paginationContainers:pagination.slice(0,5).map(describe),nextControls:next.slice(0,5).map(describe),loadMoreControls:more.slice(0,5).map(describe),pageNumberControls:exact(/^\d{1,3}$/).slice(0,20).map(e=>({...describe(e),number:Number(text(e))}))};
  return {diagnostics,ownedSelected,bundlesSelected:bundleSelected,extraFilterCount,activeFilters,exactFilter,ownedControls:oc.length,bundleControls:bc.length,rows,totalCandidates:[...new Set([...totals,...plainTotals])],nextPage:next.length>0,loadMore:more.length>0,bottom:metrics(target).bottom,empty:/\b(?:no (?:owned )?(?:bundles|loots) (?:found|yet)|you (?:do not|don't) own any (?:bundles|loots))\b/i.test(body),challenge:/just a moment|attention required|access denied/i.test(document.title)||!!document.querySelector('#challenge-form,#cf-challenge-running,iframe[src*="challenges.cloudflare.com"]')};
}
/** @param {string} [action] @param {string|null} [filter] */
export function catalogueScript(action='inspect',filter=null){if(!['inspect','bundles','owned','scroll','filter-on','filter-off'].includes(action)||filter!==null&&!classificationFilters.includes(filter)||action.startsWith('filter-')&&!filter)throw new Error('Unsupported action');return `(${cataloguePage.toString()})(${JSON.stringify(action)},${JSON.stringify(filter)})`;}
export function bundleUrl(raw){if(typeof raw!=='string'||!/^https:\/\/app\.lootstudios\.com\/bundle\/[a-z0-9-]+\/?$/.test(raw))throw new Error('Invalid supplier bundle URL');return raw.endsWith('/')?raw:raw+'/';}
export function mergeRows(rows){const map=new Map();for(const row of rows){const url=bundleUrl(row.url);const raw=typeof row.title==='string'?row.title.trim().slice(0,250):'';const title=/^(?:view|open|details|view bundle|view details|learn more|see more|download)(?:\s+(?:east|arrow_forward|arrow forward|chevron_right|→|›))?$/i.test(raw)?'':raw;if(!map.has(url)||(!map.get(url).title&&title))map.set(url,{url,title});}return [...map.values()];}
export function summarizeScan(samples,localUrls=[],localNames={}){const valid=samples.filter(s=>s&&!s.error&&!s.challenge&&s.ownedSelected&&s.bundlesSelected);const last=samples.at(-1);const rows=mergeRows(valid.flatMap(s=>s.rows||[]));const totals=[...new Set((valid.length?valid:samples.filter(s=>s&&!s.error&&!s.challenge)).flatMap(s=>s.totalCandidates||[]))];const expected=totals.length===1?totals[0]:null;const verified=!!last?.ownedSelected&&!!last?.bundlesSelected&&!last.challenge&&!valid.some(s=>s.extraFilterCount>0)&&last.bottom&&!last.nextPage&&!last.loadMore&&expected!==null&&expected===rows.length&&(rows.length>0||last.empty);const local=new Set(localUrls.map(bundleUrl));const seen=new Set(rows.map(r=>r.url));return {diagnostics:last?.diagnostics??null,rows:rows.map(r=>({...r,title:typeof localNames[r.url]==='string'&&localNames[r.url].trim()?localNames[r.url]:r.title,known:local.has(r.url)})),count:rows.length,expected,verified,ownedSelected:!!last?.ownedSelected,bundlesSelected:!!last?.bundlesSelected,nextPage:!!last?.nextPage,loadMore:!!last?.loadMore,localCount:local.size,knownCount:rows.filter(r=>local.has(r.url)).length,newCount:rows.filter(r=>!local.has(r.url)).length,notSeen:local.size?[...local].filter(u=>!seen.has(u)).length:null,warning:verified?'Reported catalogue total matches the observed owned links. Preview only; no inventory changes.':(!last?.ownedSelected||!last?.bundlesSelected)?'Could not confirm both Bundles and Owned. Open the browser, select Bundles and Owned, then use Scan current page.':valid.some(s=>s.extraFilterCount>0)?'Additional catalogue filters are active. Clear them before scanning the full Owned catalogue. No inventory changes.':'Catalogue coverage is unverified (pagination, count or filter evidence incomplete). No inventory changes.'};}
// Based on the existing LootStudio.Export.js page contract, but returns only a
// bounded preview. Signed links and account data are not returned to the UI.
export function inspectBundlePage(expected){
  if(location.origin!=='https://app.lootstudios.com'||location.pathname.replace(/\/?$/,'/')!==expected)return {error:'Unexpected bundle page.'};
  if(typeof allGroups==='undefined'||!Array.isArray(allGroups)||!allGroups.length)return {error:'Bundle viewer metadata not available yet.'};
  const decode=s=>new DOMParser().parseFromString(String(s??''),'text/html').body.textContent.trim().slice(0,250);
  const groups=allGroups.map(g=>({title:decode(g.title),items:Array.isArray(g.items)?g.items:[]}));
  const models=groups.filter(g=>g.title.toLowerCase()!=='all bundle').flatMap(g=>g.items.filter(m=>m.miniId&&!m.is_all_bundle).map(m=>({id:String(m.miniId),title:decode(m.title),group:g.title,resin:!!m.has_resin,fdm:!!m.has_fdm,links:[m.links].flat(Infinity).filter(l=>l&&typeof l==='object').map(l=>({scale:String(l.scale??'').slice(0,40),material:String(l.material??'').slice(0,40),variants:['all','solid','hollow','slicer','unsupported'].filter(k=>typeof l[k]==='string'&&l[k].startsWith('https://'))})),referenceCount:['resin','fdm'].reduce((n,k)=>n+(Array.isArray(m.assets?.render?.[k])?m.assets.render[k].length:0),0)})));
  const aggregateOnly=groups.length===1&&groups[0].title.toLowerCase()==='all bundle'&&groups[0].items.some(m=>m.is_all_bundle&&[m.links].flat(Infinity).some(l=>l?.all));
  if(!models.length&&!aggregateOnly)return {error:'No individual model metadata or legacy aggregate archive found.'};
  const supplementaryCount=new Set([...document.querySelectorAll('a[href]')].filter(a=>!a.closest('.menu-item')&&(/\.(pdf|zip|rar|7z|epub)(\?|$)/i.test(a.href)||/magazine|statblock|assembly|guide|supplement/i.test(a.textContent))&&!/^https:\/\/(old|new)-dls\.loot-studios\.com\//i.test(a.href)).map(a=>a.href)).size;
  return {title:decode(document.querySelector('h1')?.textContent||document.title),modelCount:models.length,models,groups:groups.map(g=>({title:g.title,count:g.items.length})),aggregateOnly,supplementaryCount};
}
export function bundleScript(url){const path=new URL(bundleUrl(url)).pathname;return `(${inspectBundlePage.toString()})(${JSON.stringify(path)})`;}
