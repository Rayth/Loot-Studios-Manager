import { win32 as path } from 'node:path';
export const categories = ['Fantasy','Sci-Fi','Freebies','Loot Rewards','Bonus Bundles','Welcome Packs','Special Projects'] as const;
const excluded = 'https://app.lootstudios.com/bundle/welcome-pack-fantasy/';
const journey = ['fafnir-corruption-incarnate','kragudur-clan','monsters-journey-to-nidavellir','torzadur-clan','wodengar-clan'];
const directSpecial = ['3d-printing-hero-exclusive-bundle','epic-fantasy-chess'];
type Obj = Record<string, unknown>;
export type Row = {url:string; bundle:string; category:string; release_date:string; status:string; bundle_path:string; id?:string; queue_state?:string};
export type Decision = {url:string; bundle:string; category:string; release_date:string; state:string; savedPath:string; proposedPath:string|null; reasons:string[]; reviewFlags:string[]};
function obj(x:unknown, label:string):Obj {if(!x || typeof x!=='object'||Array.isArray(x)) throw new Error(`${label}: expected object`); return x as Obj;}
function arr(x:unknown,label:string):unknown[]{if(!Array.isArray(x)) throw new Error(`${label}: expected array`);return x;}
function str(x:unknown,label:string):string{if(typeof x!=='string'||!x.trim())throw new Error(`${label}: expected nonempty string`);return x;}
export function canonicalUrl(x:unknown):string {const u=str(x,'URL');if(!/^https:\/\/app\.lootstudios\.com\/bundle\/[a-z0-9-]+\/?$/.test(u))throw new Error('Invalid official bundle URL: '+u);return u.endsWith('/')?u:u+'/';}
export function safeName(input:string):string {
  let s=input.normalize('NFKD').replace(/\p{M}/gu,'').replace(/[‘’'"“”]/g,'').replace(/[‐‑‒–—−]/g,'-').replace(/&/g,' and ').replace(/ß/g,'ss').replace(/æ/gi,m=>m==='Æ'?'AE':'ae').replace(/ø/gi,m=>m==='Ø'?'O':'o').replace(/ł/gi,m=>m==='Ł'?'L':'l').replace(/[^\x20-\x7e]/gu,m=>{if(/\p{White_Space}/u.test(m))return ' ';if(/\p{P}/u.test(m))return '';throw new Error('Unsupported non-ASCII character in name: '+input);});
  s=s.replace(/[<>:/\\|?*]/g,' ').replace(/[^A-Za-z0-9 ._-]/g,'').replace(/\s+/g,' ').trim().replace(/^[. ]+|[. ]+$/g,'');
  if(!s||s==='.'||s==='..')throw new Error('Empty or unsafe name: '+input);
  if(/^(CON|PRN|AUX|NUL|COM[0-9]|LPT[0-9])(?:\.|$)/i.test(s))s='_'+s;
  if(s.length>255)throw new Error('Name exceeds 255 characters: '+input);
  return s;
}
function slug(url:string){return canonicalUrl(url).split('/').at(-2)!;}
// User-approved destination override; preserve supplier metadata in source records.
function effectiveCategory(r:Pick<Row,'url'|'category'>):string {return slug(r.url)==='vikings-free-pack'?'Freebies':r.category;}
export function destination(root:string,r:Pick<Row,'url'|'bundle'|'category'|'release_date'>&{journey?:string|null}):string {
  if(!/^[A-Za-z]:\\/.test(root)||path.normalize(root)!==root||root.includes('\u0000'))throw new Error('Expected normalized absolute Windows library root');
  const category=effectiveCategory(r);
  if(!categories.includes(category as typeof categories[number]))throw new Error('Unrecognised category: '+r.category);
  if(!/^\d{4}-(0[1-9]|1[0-2])$/.test(r.release_date))throw new Error('Unconfirmed release month');
  const base=path.join(root,'Loot Studios',category);const name=safeName(r.bundle);const [year,month]=r.release_date.split('-');
  let result:string;
  if(category==='Special Projects'){
    const id=slug(r.url);
    if(journey.includes(id))result=path.join(base,'Journeys','Journey to Nidavellir',name);
    else if(directSpecial.includes(id))result=path.join(base,name);
    else if(r.journey&&['Journey to Valhalla','Journey to Alfheim','Journey to Nidavellir'].includes(r.journey))result=path.join(base,'Journeys',r.journey,name);
    else throw new Error('Unknown Special Projects membership; explicit classification required');
  } else result=path.join(base,year,month+' '+name);
  if(result.length>247)throw new Error('Proposed bundle path exceeds 247-character limit');
  return result;
}
function parseRows(input:unknown,key:string):Row[]{const seen=new Set<string>();return arr(obj(input,key)[key],key).map((v,i)=>{const x=obj(v,key+' '+i);const url=canonicalUrl(x.url);if(seen.has(url))throw new Error('Duplicate URL in '+key+': '+url);seen.add(url);return {url,bundle:str(x.bundle,'bundle'),category:typeof x.category==='string'?x.category:'',release_date:typeof x.release_date==='string'?x.release_date:'',status:str(x.status,'status'),bundle_path:typeof x.bundle_path==='string'?x.bundle_path:'',id:typeof x.id==='string'?x.id:undefined,queue_state:typeof x.queue_state==='string'?x.queue_state:undefined};});}
function sortText(a:string,b:string){return a<b?-1:a>b?1:0;}
export function reconcile(root:string,inventory:unknown,queue:unknown,missing:unknown){
  if(obj(queue,'queue').schema_version!==1||obj(missing,'missing').schema_version!==1)throw new Error('Unsupported queue or missing-content schema');
  const inv=parseRows(inventory,'bundles'), qs=parseRows(queue,'entries');const byUrl=new Map(qs.map(r=>[r.url,r]));const inventoryUrls=new Set(inv.map(r=>r.url));
  const unknownQueue=qs.filter(r=>!inventoryUrls.has(r.url)).map(r=>r.url);
  const ids=new Set<string>();for(const q of qs){if(!q.id||!(/^[a-z0-9]+(?:-[a-z0-9]+)*$/).test(q.id)||ids.has(q.id))throw new Error('Invalid or duplicate queue ID: '+q.id);ids.add(q.id);}
  const missingObj=obj(missing,'missing');const recovery=new Set(arr(missingObj.recovery_queue,'recovery_queue').map(v=>canonicalUrl(obj(v,'recovery row').url)));
  const outstanding=arr(missingObj.items,'items').map(v=>obj(v,'missing item'));
  const decisions:Decision[]=inv.map(r=>{
    const q=byUrl.get(r.url);const d:Decision={url:r.url,bundle:r.bundle,category:effectiveCategory(r),release_date:r.release_date,state:'held',savedPath:r.bundle_path,proposedPath:null,reasons:[],reviewFlags:[]};
    if(r.url===excluded||r.status==='excluded'){d.state='excluded';return d;}
    if(r.status==='completed'){d.state='completed';return d;}
    if(r.status==='partially-completed'||recovery.has(r.url)){d.state='recovery';return d;}
    if(r.status!=='pending'){d.reasons.push('Unrecognised or non-ready inventory status: '+r.status);return d;}
    if(!q){d.reasons.push('Pending inventory entry missing from queue');return d;}
    if(q.status!=='pending'||q.queue_state!=='ready'||(r.queue_state&&r.queue_state!=='ready')){d.reasons.push('Inventory/queue status not ready');return d;}
    if(q.bundle!==r.bundle||q.category!==r.category||q.release_date!==r.release_date||(r.id&&q.id!==r.id)||q.bundle_path!==r.bundle_path){d.reasons.push('Inventory and queue metadata disagree');return d;}
    try{d.proposedPath=destination(root,r);d.state='ready';}catch(e){d.reasons.push((e as Error).message);}
    if(d.category==='Freebies'||slug(r.url)==='3d-printing-hero-exclusive-bundle')d.reviewFlags.push('Cross-bundle duplicate review required before publication');
    return d;
  });
  // Check case-insensitive collisions between proposed paths and all recorded paths.
  const index=new Map<string,Set<string>>();
  for(const d of decisions)for(const p of [d.savedPath,d.proposedPath])if(p){const key=path.normalize(p).toLowerCase();const owners=index.get(key)??new Set<string>();owners.add(d.url);index.set(key,owners);}
  for(const d of decisions)if(d.state==='ready'&&d.proposedPath&&(index.get(path.normalize(d.proposedPath).toLowerCase())?.size??0)>1){d.state='held';d.reasons.push('Case-insensitive destination collision with another catalogue record');}
  decisions.sort((a,b)=>sortText(a.release_date,b.release_date)||sortText(a.bundle,b.bundle)||sortText(a.url,b.url));
  const totals:Record<string,number>={completed:0,ready:0,held:0,recovery:0,excluded:0};for(const d of decisions)totals[d.state]++;
  return {owned:inv.length,queueEntries:qs.length,totals,unknownQueue,missingContentItems:outstanding.length,next:decisions.find(d=>d.state==='ready')??null,decisions};
}
