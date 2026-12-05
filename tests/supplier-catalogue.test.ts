import test from 'node:test';import assert from 'node:assert/strict';import {bundleUrl,mergeRows,summarizeScan,catalogueScript,bundleScript} from '../src/supplier-catalogue.mjs';
const a='https://app.lootstudios.com/bundle/example/',b='https://app.lootstudios.com/bundle/other/';
const row={url:a,title:'Example'};const sample={ownedSelected:true,bundlesSelected:true,rows:[row],totalCandidates:[1],bottom:true,nextPage:false,loadMore:false,empty:false,challenge:false};
test('bundle URL validation restricts exact origin and paths',()=>{assert.equal(bundleUrl(a.slice(0,-1)),a);for(const u of ['https://app.lootstudios.com.evil.test/bundle/example/','https://app.lootstudios.com/bundle/example/?token=x','https://app.lootstudios.com/my-loots/','http://app.lootstudios.com/bundle/example/'])assert.throws(()=>bundleUrl(u));});
test('duplicates merge with a nonempty title preferred',()=>{assert.deepEqual(mergeRows([{url:a,title:''},{url:a.slice(0,-1),title:'Example'}]),[row]);});
test('matching total and selected filters permit count validation',()=>{const r=summarizeScan([sample],[a,b]);assert.equal(r.verified,true);assert.equal(r.knownCount,1);assert.equal(r.notSeen,1);});
test('missing or conflicting totals remain unverified',()=>{for(const totalCandidates of [[],[2],[1,2]])assert.equal(summarizeScan([{...sample,totalCandidates}]).verified,false);});
test('unselected Owned or Bundles filters cannot verify coverage',()=>{assert.equal(summarizeScan([{...sample,ownedSelected:false}]).count,0);assert.equal(summarizeScan([{...sample,bundlesSelected:false}]).verified,false);});
test('pagination, more items, scroll position or challenge prevent verification',()=>{for(const extra of [{nextPage:true},{loadMore:true},{bottom:false},{challenge:true}])assert.equal(summarizeScan([{...sample,...extra}]).verified,false);});
test('empty verified catalogue needs explicit empty-state evidence',()=>{assert.equal(summarizeScan([{...sample,rows:[],totalCandidates:[0],empty:true}]).verified,true);assert.equal(summarizeScan([{...sample,rows:[],totalCandidates:[0]}]).verified,false);});
test('only owned samples contribute and stale rows deduplicate',()=>{const r=summarizeScan([{...sample,ownedSelected:false,rows:[{url:b,title:'Other'}]},sample,sample]);assert.equal(r.count,1);assert.equal(r.newCount,1);});
test('probe source is executable and no caller-provided actions can be injected',()=>{for(const action of ['inspect','bundles','owned','scroll'])assert.doesNotThrow(()=>new Function('return '+catalogueScript(action)));assert.throws(()=>catalogueScript('arbitrary'));assert.doesNotThrow(()=>new Function('return '+bundleScript(a)));});
import {runInNewContext} from 'node:vm';
test('model preview reads variant keys but never exposes signed URLs',()=>{
 const signed='https://new-dls.loot-studios.com/sample.zip?v=PRIVATE-SIGNATURE';
 const doc={title:'Example',querySelector:()=>null,querySelectorAll:()=>[]};
 const ctx={location:{origin:'https://app.lootstudios.com',pathname:'/bundle/example/'},document:doc,DOMParser:class{parseFromString(s:string){return {body:{textContent:s}}}},allGroups:[{title:'Heroes',items:[{miniId:123,title:'Hero',has_resin:true,has_fdm:false,links:[{material:'resin',scale:'32mm',solid:signed}],assets:{render:{resin:['https://assets.loot-studios.com/image.png']}}}]}]};
 const result=runInNewContext(bundleScript(a),ctx);assert.equal(result.modelCount,1);assert.equal(result.models[0].links[0].variants[0],'solid');assert.equal(result.models[0].referenceCount,1);assert.ok(!JSON.stringify(result).includes('PRIVATE-SIGNATURE'));assert.ok(!JSON.stringify(result).includes('https://'));
});
test('legacy aggregate-only preview is accepted without inventing individual models',()=>{
 const ctx={location:{origin:'https://app.lootstudios.com',pathname:'/bundle/example/'},document:{title:'Example',querySelector:()=>null,querySelectorAll:()=>[]},DOMParser:class{parseFromString(s:string){return {body:{textContent:s}}}},allGroups:[{title:'All Bundle',items:[{title:'All Bundle',is_all_bundle:true,links:[{all:'https://example.test/archive.zip'}]}]}]};
 const result=runInNewContext(bundleScript(a),ctx);assert.equal(result.aggregateOnly,true);assert.equal(result.modelCount,0);assert.equal(runInNewContext(bundleScript(b),ctx).error,'Unexpected bundle page.');
});

test('plain result counts and Owned chip with nested labels are recognised',()=>{
 const mk=(tag:string,txt:string,cls:string[]=[]):any=>({tagName:tag,innerText:txt,textContent:txt,children:[],parentElement:null,classList:cls,getClientRects:()=>[{}],getAttribute:()=>null,matches:(s:string)=>s.split(',').some(x=>cls.includes(x.slice(1))),closest:()=>null,querySelector:()=>null,querySelectorAll:()=>[]});
 const parent=(p:any,...children:any[])=>{p.children=children;for(const c of children)c.parentElement=p;return p;};
 const owned=mk('SPAN','Owned'),chip=parent(mk('DIV','Owned ×'),owned),crumb=parent(mk('DIV','My Loots / Owned ×'),chip);
 const bundle=mk('SPAN','Bundles'),active=parent(mk('DIV','Bundles',['active']),bundle),tabs=parent(mk('DIV','Bundles Miniatures Terrain'),active,mk('DIV','Miniatures'),mk('DIV','Terrain'));
 const count=mk('P','134 results'),scope=parent(mk('MAIN','My Loots / Owned × 134 results Bundles Miniatures Terrain'),crumb,tabs,count);
 scope.querySelectorAll=(sel:string)=>sel==='a[href]'?[]:[crumb,chip,owned,tabs,active,bundle,...tabs.children.slice(1),count];
 const ctx={location:{origin:'https://app.lootstudios.com',pathname:'/my-loots/'},document:{body:scope,title:'My Loots',querySelector:(sel:string)=>sel==='main,[role="main"]'?scope:null,querySelectorAll:()=>[],scrollingElement:{scrollTop:0,scrollHeight:800}},innerHeight:800,getComputedStyle:()=>({visibility:'visible',display:'block',cursor:'default',backgroundColor:'transparent'})};
 const result=runInNewContext(catalogueScript(),ctx);assert.equal(result.ownedSelected,true);assert.equal(result.bundlesSelected,true);assert.deepEqual(Array.from(result.totalCandidates),[134]);assert.equal(result.diagnostics.ownedChip,true);
 const action=runInNewContext(catalogueScript('owned'),ctx);assert.equal(action.performed,false);assert.equal(action.reason,'Already selected');
 active.classList.length=0;const unknown=runInNewContext(catalogueScript(),ctx);assert.equal(unknown.bundlesSelected,false);assert.equal(summarizeScan([unknown]).verified,false);
});
test('unverified scan reports observed total but does not accept unconfirmed Owned rows',()=>{const r=summarizeScan([{...sample,ownedSelected:false,totalCandidates:[134]}]);assert.equal(r.expected,134);assert.equal(r.count,0);assert.equal(r.verified,false);});

// Live structural diagnostics supplied by the user, rather than a guessed breadcrumb.
test('supplier custom Owned chip and Bundles toggle confirm active filters',()=>{
 const mk=(tag:string,txt:string,cls:string[]=[]):any=>({tagName:tag,innerText:txt,textContent:txt,children:[],parentElement:null,classList:cls,getClientRects:()=>[{}],getAttribute:()=>null,matches:(s:string)=>s.split(',').some(x=>cls.includes(x.slice(1))),closest:()=>null,querySelector:()=>null,querySelectorAll:()=>[],contains:()=>false});
 const parent=(p:any,...children:any[])=>{p.children=children;for(const c of children)c.parentElement=p;return p;};
 const label=mk('SPAN','Owned',['compChipLabel','tx-sml']);
 const inner=parent(mk('DIV','Owned',['cont','row','round']),label);
 const chip=parent(mk('DIV','Owned',['compChip','selectLyt']),inner);
 const filters=parent(mk('DIV','Owned Fantasy',['lootsFilterActual']),chip);
 const crumb=parent(mk('DIV','My Loots / Owned Fantasy Clear filters'),filters);
 const bundle=mk('P','Bundles',['tx-sml']);
 const toggle=parent(mk('DIV','Bundles',['toggleBundle','active']),bundle);
 const tabs=parent(mk('DIV','Bundles Miniatures Terrain',['theToggle']),toggle,mk('DIV','Miniatures'),mk('DIV','Terrain'));
 const count=mk('P','134 results');
 const scope=parent(mk('MAIN','My Loots / Owned Fantasy Clear filters 134 results Bundles Miniatures Terrain'),crumb,tabs,count);
 const anchor=mk('A','Example');anchor.href=a;
 scope.querySelectorAll=(sel:string)=>sel==='a[href]'?[anchor]:[crumb,filters,chip,inner,label,tabs,toggle,bundle,...tabs.children.slice(1),count];
 const ctx={URL,location:{origin:'https://app.lootstudios.com',pathname:'/my-loots/'},document:{body:scope,title:'My Loots',querySelector:(sel:string)=>sel==='main,[role="main"]'?scope:null,querySelectorAll:()=>[],scrollingElement:{scrollTop:0,scrollHeight:800}},innerHeight:800,getComputedStyle:()=>({visibility:'visible',display:'block',cursor:'auto',backgroundColor:'transparent'})};
 const result=runInNewContext(catalogueScript(),ctx);assert.equal(result.ownedSelected,true);assert.equal(result.bundlesSelected,true);assert.equal(result.diagnostics.ownedChip,true);assert.equal(summarizeScan([result]).count,1);assert.equal(summarizeScan([result]).verified,false);
 assert.equal(runInNewContext(catalogueScript('owned'),ctx).reason,'Already selected');
 assert.equal(runInNewContext(catalogueScript('bundles'),ctx).reason,'Already selected');
 // The same label in a non-active filter container is not proof of selection.
 filters.classList.length=0;assert.equal(runInNewContext(catalogueScript(),ctx).ownedSelected,false);
 filters.classList.push('lootsFilterActual');toggle.classList.pop();assert.equal(runInNewContext(catalogueScript(),ctx).bundlesSelected,false);
});
test('samples without both active filters never contribute rows',()=>{const r=summarizeScan([{...sample,bundlesSelected:false,rows:[{url:b,title:'Other'}]},sample]);assert.equal(r.count,1);assert.equal(r.verified,true);});
test('additional catalogue filters prevent full catalogue verification',()=>{const r=summarizeScan([{...sample,extraFilterCount:1}]);assert.equal(r.verified,false);assert.match(r.warning,/Additional catalogue filters/);});

// Fixture matches the observed repeated card links, custom active filter and
// action label. The fixture is not a copy of the supplier's live HTML.
function scrollFixture(nested=false,stuck=false){
 const mk=(tag:string,txt:string,cls:string[]=[]):any=>({tagName:tag,innerText:txt,textContent:txt,children:[],parentElement:null,classList:cls,scrollTop:0,scrollHeight:0,clientHeight:0,getClientRects:()=>[{}],getAttribute:()=>null,matches:(s:string)=>s.split(',').some(x=>cls.includes(x.slice(1))),closest:()=>null,querySelector:()=>null,querySelectorAll(sel:string){const desc=(e:any):any[]=>e.children.flatMap((c:any)=>[c,...desc(c)]);return desc(this).filter(e=>sel==='a[href]'?e.tagName==='A':sel.startsWith('h1,h2')?/^H[1-6]$/.test(e.tagName):true);},contains(e:any){return e===this||this.children.some((c:any)=>c.contains(e));}});
 const parent=(p:any,...children:any[])=>{p.children=children;for(const c of children)c.parentElement=p;return p;};
 const owned=parent(mk('DIV','Owned',['lootsFilterActual']),parent(mk('DIV','Owned',['compChip']),mk('SPAN','Owned',['compChipLabel'])));
 const tabs=parent(mk('DIV','Bundles Miniatures Terrain',['theToggle']),parent(mk('DIV','Bundles',['toggleBundle','active']),mk('P','Bundles')),mk('P','Miniatures'),mk('P','Terrain'));
 const link=mk('A','View east'),imageLink=mk('A','');link.href=a;imageLink.href=a;
 const other=mk('A','View east');other.href=b;
 const card=parent(mk('DIV','Example View east'),imageLink,mk('H3','Example'),link);
 const card2=parent(mk('DIV','View east'),other);
 const results=parent(mk('DIV','Example View east View east',['results']),card,card2);
 const count=mk('P','134 results');const scope=parent(mk('MAIN','Owned Bundles Miniatures Terrain 134 results'),owned,tabs,count,results);
 const root={scrollTop:0,scrollHeight:2782,clientHeight:811,scrollTo(opts:any){if(!stuck)this.scrollTop=opts.top;}};
 if(stuck)Object.defineProperty(root,'scrollTop',{get:()=>0,set:()=>{}});
 if(nested){results.scrollHeight=2782;results.clientHeight=811;results.scrollTo=function(o:any){this.scrollTop=o.top;};}
 let fallback=0;other.scrollIntoView=()=>{fallback++;};
 const ctx={URL,location:{origin:'https://app.lootstudios.com',pathname:'/my-loots/'},document:{body:scope,title:'My Loots',querySelector:(sel:string)=>sel==='main,[role="main"]'?scope:null,querySelectorAll:()=>[],scrollingElement:root},innerHeight:811,getComputedStyle:(e:any)=>({visibility:'visible',display:'block',cursor:'auto',backgroundColor:'transparent',overflowY:nested&&e===results?'auto':'visible'})};
 return {ctx,root,results,getFallback:()=>fallback};
}
test('repeated card links pick their own heading and discard View east',()=>{const {ctx}=scrollFixture();const result=runInNewContext(catalogueScript(),ctx);const r=summarizeScan([result]);assert.equal(r.count,2);assert.equal(r.rows[0].title,'Example');assert.equal(r.rows[1].title,'');assert.equal(r.verified,false);});
test('inventory name supplies reliable title for known bundle',()=>{const r=summarizeScan([{...sample,rows:[{url:a,title:'View east'}]}],[a],{[a]:'Official Saved Name'});assert.equal(r.rows[0].title,'Official Saved Name');assert.equal(r.verified,true);});
test('document scroll requests an immediate nonzero movement',()=>{const {ctx,root}=scrollFixture();const r=runInNewContext(catalogueScript('scroll'),ctx);assert.equal(r.target,'document');assert.equal(r.before.top,0);assert.equal(r.after.top,689);assert.equal(root.scrollTop,689);});
test('nested catalogue scrolling takes precedence over document',()=>{const {ctx,root,results}=scrollFixture(true);const r=runInNewContext(catalogueScript('scroll'),ctx);assert.equal(r.target,'nested');assert.equal(r.after.top,689);assert.equal(results.scrollTop,689);assert.equal(root.scrollTop,0);});
test('stalled scrolling is reported and last card fallback attempted',()=>{const f=scrollFixture(false,true);const r=runInNewContext(catalogueScript('scroll'),f.ctx);assert.equal(r.after.top,0);assert.equal(r.fallback,true);assert.equal(f.getFallback(),1);});
