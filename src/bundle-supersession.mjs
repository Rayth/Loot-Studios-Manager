import {join,relative,isAbsolute,sep} from 'node:path';
import {createHash} from 'node:crypto';
import {lstat,realpath,readdir} from 'node:fs/promises';
import {fingerprint} from './archive-extraction.mjs';
import {resolveNoExistingMatch} from './cross-bundle-policy.mjs';
import {bundleUrl} from './supplier-catalogue.mjs';
import {printerConfiguration,uncutConfiguration,uncutDestination} from './printer-configuration.mjs';
const standalone=new Set(['Freebies','Loot Rewards']);
const preferred=new Set(['Fantasy','Sci-Fi','Special Projects','Bonus Bundles','Welcome Packs']);
export const isStandalone=c=>standalone.has(c);
export const isPreferred=c=>preferred.has(c);
const name=s=>String(s??'').normalize('NFKD').replace(/\p{M}/gu,'').toLowerCase().replace(/\bfreebie\b|\b(?:loot )?reward\b/g,'').replace(/[^a-z0-9]/g,'');
const id=r=>String(r.supplierModelId??r.modelId??'');
const pathOf=r=>r.proposedPath??r.path;
const pathKey=p=>process.platform==='win32'?p.toLowerCase():p;
const eq=(a,b)=>typeof a==='string'&&typeof b==='string'&&pathKey(a)===pathKey(b);
const valid=r=>Number.isSafeInteger(r.bytes)&&r.bytes>0&&/^[a-f0-9]{64}$/.test(r.sha256??'')&&typeof pathOf(r)==='string';
export function relativeParts(root,p){if(!isAbsolute(root)||!isAbsolute(p))throw Error('Absolute supersession paths required.');const rel=relative(root,p),a=rel.split(sep);if(!rel||isAbsolute(rel)||a.some(s=>!s||s==='.'||s==='..'||/[\\/:<>"|?*\x00-\x1f]/.test(s)||/[ .]$/.test(s))||!eq(join(root,...a),p))throw Error('Unsafe supersession path: '+p);return a;}
export function bundleParts(root,p,category){const a=relativeParts(root,p);if(a.length<3||a[0]!=='Loot Studios'||a[1]!==category||!standalone.has(category)&&!preferred.has(category))throw Error('Unsafe supplier bundle scope.');return a;}
const sameBytes=(a,b)=>valid(a)&&valid(b)&&a.bytes===b.bytes&&a.sha256===b.sha256;
// Names alone or a shared generic base cannot establish identity. Distinct
// IDs require identical official render bytes and normalized model name.
function identityEvidence(a,b,source,target){if(!id(a)||!id(b))return false;if(id(a)===id(b))return true;if(!name(a.model)||name(a.model)!==name(b.model))return false;
 return source.some(s=>s.role==='reference'&&id(s)===id(a)&&s.sourceId&&target.some(t=>t.role==='reference'&&id(t)===id(b)&&t.sourceId&&sameBytes(s,t)));}
export function compatibleSupersessionFile(a,b,source,target){return sameBytes(a,b)&&a.role===b.role&&a.material===b.material&&a.scale===b.scale&&a.variant===b.variant&&(a.modelVariation??null)===(b.modelVariation??null)&&(printerConfiguration(a.originalPath,a.model)?.[0]??null)===(printerConfiguration(b.originalPath,b.model)?.[0]??null)&&(uncutConfiguration(a)??uncutDestination(a))===(uncutConfiguration(b)??uncutDestination(b))&&identityEvidence(a,b,source,target);}
export function replacementMapping(source,target){if(!Array.isArray(source)||!source.length||!source.some(r=>r.role==='print')||!Array.isArray(target)||!target.length||source.some(r=>!valid(r))||target.some(r=>!valid(r))||new Set(source.map(r=>pathKey(pathOf(r)))).size!==source.length||new Set(target.map(r=>pathKey(pathOf(r)))).size!==target.length)return null;
 const mapped=[],used=new Set();for(const a of source){const matches=target.filter(b=>!used.has(pathKey(pathOf(b)))&&compatibleSupersessionFile(a,b,source,target));if(matches.length!==1)return null;const b=matches[0];used.add(pathKey(pathOf(b)));mapped.push({source:pathOf(a),replacement:pathOf(b),bytes:a.bytes,sha256:a.sha256,modelId:id(a),replacementModelId:id(b),material:a.material??null,scale:a.scale??null,variant:a.variant??null,role:a.role});}return mapped;
}
async function canonicalDir(p){const s=await lstat(p);if(!s.isDirectory()||s.isSymbolicLink()||!eq(await realpath(p),p))throw Error('Unsafe supersession directory: '+p);}
export async function exactBundleFiles(root,base,category,files,{allowMissing=false}={}){
 const parts=bundleParts(root,base,category);await canonicalDir(root);let p=root;for(const s of parts){p=join(p,s);await canonicalDir(p);}
 return exactTree(base,files.map(f=>({...f,relative:relativeParts(base,pathOf(f))})),{allowMissing});
}
// Validate every entry, including unrecorded extra files and junctions. No recursive deletion.
export async function exactTree(base,files,{allowMissing=false}={}){
 const expected=new Map(files.map(f=>[pathKey(join(base,...f.relative)),f]));if(expected.size!==files.length)throw Error('Duplicate supersession paths.');const found=new Set(),dirs=[],allowedDirs=new Set([pathKey(base)]);for(const f of files)for(let i=1;i<f.relative.length;i++)allowedDirs.add(pathKey(join(base,...f.relative.slice(0,i))));
 const walk=async(p,depth)=>{if(depth>64)throw Error('Supersession path depth limit.');await canonicalDir(p);if(!allowedDirs.has(pathKey(p)))throw Error('Unrecorded directory prevents supersession: '+p);dirs.push(p);for(const e of await readdir(p,{withFileTypes:true})){const q=join(p,e.name);if(e.isDirectory()&&!e.isSymbolicLink()){await walk(q,depth+1);continue;}const f=expected.get(pathKey(q));if(!f||!e.isFile()||e.isSymbolicLink())throw Error('Unrecorded or unsafe content prevents supersession: '+q);await verifyExactFile(q,f);found.add(pathKey(q));}};await walk(base,0);if(!allowMissing&&found.size!==expected.size)throw Error('Standalone bundle has missing files.');return {found,dirs};
}
export async function verifyExactFile(p,f){const s=await lstat(p);if(!s.isFile()||s.isSymbolicLink()||s.nlink!==1||!eq(await realpath(p),p)||s.size!==f.bytes)throw Error('Unsafe or changed supersession file: '+p);const a=await fingerprint(p);if(a.bytes!==f.bytes||a.sha256!==f.sha256)throw Error('Supersession file fingerprint changed: '+p);}
const overlaps=(root,p)=>{try{relativeParts(root,p);return true;}catch{return false;}};
const eligible=e=>e.status==='completed'&&e.queue_state==='completed'&&e.coverage_verified===true&&typeof e.desktop_publication_record==='string'&&!e.desktop_supersession;
async function verifiedEntry(entry,options){if(!eligible(entry))throw Error('Completed desktop publication required.');bundleParts(options.libraryRoot,entry.bundle_path,entry.category);const load=options.verifyBaseline??(await import('./staging-cleanup.mjs')).permanentRecoveryBaseline;const b=await load(entry.desktop_publication_record,{...options,expectedBundlePath:entry.bundle_path,includeSupplierCatalogueSnapshot:true});if(b.bundle!==bundleUrl(entry.url)||b.bundleCompleted!==true||b.coverageVerified!==true||b.recordSHA256!==entry.desktop_publication_record_sha256||!eq(b.bundlePath,entry.bundle_path))throw Error('Supersession publication mismatch.');return b;}
// Direct official reference URLs can differ across bundles. Prove each source
// independently against its own approved catalogue; the image itself must be
// the complete delivered bytes, with the same official model, name and group.
// This exception cannot apply to archives, embedded renders or supersession.
function officialDirectReference(row,plan,url){
 if(!plan||plan.bundle!==url||!Array.isArray(plan.rows)||row.role!=='reference'||row.supplierModelId&&row.supplierModelId!==row.modelId||row.referenceModelIds?.some(x=>x!==row.modelId)||!row.modelId||!row.model||!/^[a-f0-9]{24}$/.test(row.sourceId??'')||row.sourceSHA256!==row.sha256||!/^([a-f0-9]{64})$/.test(row.sha256??'')||!/\.(png|jpe?g|webp)$/i.test(row.originalPath??'')||row.originalPath.includes('/')||row.originalPath.includes('\\'))return false;
 const s=plan.rows.find(s=>s.id===row.sourceId);return !!s&&s.filename===row.originalPath&&s.selection==='selected'&&s.contexts.length===1&&s.contexts[0].kind==='reference'&&['modelId','model','group'].every(k=>(s.contexts[0][k]??null)===(row[k]??null));
}
const planMatches=(plan,expected)=>typeof expected==='string'&&!!plan&&createHash('sha256').update(JSON.stringify(plan)).digest('hex')===expected;
function sharedReference(f,c,prior,record,supplierPlan){return f.role==='reference'&&c.role==='reference'&&id(f)===id(c)&&f.model===c.model&&(f.group??null)===(c.group??null)&&f.originalPath===c.originalPath&&officialDirectReference(f,prior.supplierCatalogueSnapshot,prior.bundle)&&officialDirectReference(c,supplierPlan,record.url);}
// Allow only verified cross-category overlaps through normal publication.
// Full duplicates are candidates for post-commit supersession; partial but
// proven overlaps remain independent. Unknown/legacy matches still block.
export async function resolveSupersessionReview(report,review,record,options){
 const lib=review.libraryComparison;if(!lib?.complete||lib.issueCount||!lib.matches?.length||!Array.isArray(options.legacyInventory?.bundles))return review;
 const current=report.results.filter(r=>r.destinationStatus==='planned'&&r.status==='classified'),entries=options.legacyInventory.bundles;const explained=[],candidates=[],retained=[];
 const supplierPlan=planMatches(options.supplierPlan,report.planHash)?options.supplierPlan:null;
 const grouped=new Map(),shared=[];for(const m of lib.matches){const owners=entries.filter(e=>e.url!==record.url&&typeof e.bundle_path==='string'&&overlaps(e.bundle_path,m.path));if(owners.length!==1)continue;const other=owners[0];if(!(isStandalone(record.category)&&isPreferred(other.category)||isPreferred(record.category)&&isStandalone(other.category)||isPreferred(record.category)&&isPreferred(other.category))||!eligible(other))continue;const rows=grouped.get(other)??[];rows.push(m);grouped.set(other,rows);}
 for(const [other,matches] of grouped){try{const prior=await verifiedEntry(other,options);
  if(isPreferred(record.category)&&isPreferred(other.category)){
   const referenceCatalogue=planMatches(prior.supplierCatalogueSnapshot,prior.planHash)?supplierPlan:null;
   // Shared supplier deliveries (e.g. a reusable bust base) are legitimate
   // independent contents of regular bundles. Exact source and model identity
   // plus freshly verified permanent bytes are required; never supersede them.
   for(const m of matches){const f=prior.files.find(f=>eq(pathOf(f),m.path)&&sameBytes(f,m));if(!f||!f.sourceId||!f.sourceSHA256||!['print','reference'].includes(f.role))continue;
    const relevant=current.filter(c=>Array.isArray(m.matchingFiles)&&m.matchingFiles.length?m.matchingFiles.some(k=>k.fileKey===(c.fileKey??c.extractedName)):sameBytes(c,m));
    if(relevant.length&&relevant.every(c=>id(c)===id(f)&&compatibleSupersessionFile(f,c,prior.files,current)&&(c.sourceId===f.sourceId&&c.sourceSHA256===f.sourceSHA256&&c.originalPath===f.originalPath||sharedReference(f,c,prior,record,referenceCatalogue)))){explained.push(m);shared.push({path:m.path,sourceId:f.sourceId,modelId:id(f),otherUrl:other.url,reason:'Verified shared official delivery or independently advertised identical direct reference retained; no supersession or deletion'});}
   }continue;
  }
  const source=isStandalone(record.category)?current:prior.files,target=isStandalone(record.category)?prior.files:current;
  // Only release scan matches whose exact placement and supplier identity is proven.
  const known=matches.filter(m=>{const f=prior.files.find(f=>eq(pathOf(f),m.path)&&sameBytes(f,m));if(!f)return false;const relevant=Array.isArray(m.matchingFiles)&&m.matchingFiles.length?m.matchingFiles.map(k=>current.find(c=>(c.fileKey??c.extractedName)===k.fileKey)):current.filter(c=>sameBytes(c,m));return relevant.length>0&&relevant.every(c=>c&&compatibleSupersessionFile(f,c,prior.files,current));});
  explained.push(...known);const map=replacementMapping(source,target);if(map)candidates.push({sourceUrl:isStandalone(record.category)?record.url:other.url,replacementUrl:isStandalone(record.category)?other.url:record.url});else if(known.length)retained.push({url:other.url,reason:'Partial overlap; unique or ambiguous content retained.'});
 }catch(e){retained.push({url:other.url,reason:String(e.message||e)});}}
 // A verified new preferred delivery can be published independently even when
 // a known standalone match cannot yet be proven safe to supersede. Require
 // an exact inventory owner, a catalogue/name lead and a verified current
 // source; never use this as deletion evidence or for unrelated overlaps.
 const deferredStandaloneMatches=[];
 if(isPreferred(record.category)&&supplierPlan){
  for(const m of lib.matches.filter(m=>!explained.includes(m))){
   const owners=entries.filter(e=>e.url!==record.url&&typeof e.bundle_path==='string'&&overlaps(e.bundle_path,m.path));
   if(owners.length!==1||!isStandalone(owners[0].category)||!Array.isArray(m.matchingFiles)||!m.matchingFiles.length)continue;
   const owner=owners[0];try{bundleParts(options.libraryRoot,owner.bundle_path,owner.category);}catch{continue;}
   const relevant=m.matchingFiles.map(k=>current.find(c=>(c.fileKey??c.extractedName)===k.fileKey));
   if(!relevant.every(c=>{
    if(!c||!sameBytes(c,m)||!['print','reference'].includes(c.role)||!c.modelId||!c.model||!review.crossBundle?.candidates?.some(k=>k.modelId===c.modelId&&k.otherUrl===owner.url&&k.evidence==='Legacy model-name match only; compare supplier IDs and actual hashes'&&name(k.otherModel)===name(c.model)))return false;
    if(c.role==='reference')return officialDirectReference(c,supplierPlan,record.url);
    const source=supplierPlan.rows.find(r=>r.id===c.sourceId);if(!source||source.filename!==c.sourceFilename||!/^[a-f0-9]{64}$/.test(c.sourceSHA256??'')||c.archiveCRCVerified!==true||c.crc32!==c.expectedCRC32||!(/^[A-F0-9]{8}$/).test(c.crc32??''))return false;
    return supplierPlan.rows.filter(r=>r.id===source.id||source.proposedCoverage?.includes(r.id)).some(r=>r.contexts.some(ctx=>ctx.kind==='individual'&&ctx.modelId===id(c)&&name(ctx.model)===name(c.model)&&ctx.group===c.group&&ctx.material===c.material&&ctx.scale===c.scale&&(ctx.variant===c.variant||ctx.variant==='Presupported'&&['Presupported Solid','Presupported Hollow'].includes(c.variant))));
   }))continue;
   deferredStandaloneMatches.push(m);retained.push({url:owner.url,reason:'Known standalone overlap; independently verified preferred delivery may publish. Standalone removal still requires complete replacement verification.',path:m.path});
  }
 }
 const remaining=lib.matches.filter(m=>!explained.includes(m)&&!deferredStandaloneMatches.includes(m)),libraryComparison={...lib,matches:remaining,verifiedCrossBundleMatches:explained,verifiedSharedSupplierMatches:shared,retainedOverlaps:retained,...(deferredStandaloneMatches.length?{deferredStandaloneMatches}: {})};
 let crossBundle=resolveNoExistingMatch(review.crossBundle,libraryComparison);
 // Do not let an unrelated remaining file match hold a verified preferred
 // model merely because its old standalone title was indexed. Actual
 // unexplained matches to that model continue to block. No deletion authority
 // is granted by deferring these name-only leads.
 if(isPreferred(record.category)&&crossBundle?.candidates?.length&&remaining.every(m=>Array.isArray(m.matchingFiles)&&m.matchingFiles.length&&m.matchingFiles.every(k=>current.some(c=>(c.fileKey??c.extractedName)===k.fileKey)))){
  const blocked=new Set(remaining.flatMap(m=>m.matchingFiles.flatMap(k=>current.filter(c=>(c.fileKey??c.extractedName)===k.fileKey).flatMap(c=>[c.modelId,id(c)]))));
  const deferred=crossBundle.candidates.filter(c=>c.evidence==='Legacy model-name match only; compare supplier IDs and actual hashes'&&!blocked.has(c.modelId)&&current.some(r=>r.modelId===c.modelId)&&entries.some(e=>e.url===c.otherUrl&&isStandalone(e.category)));
  if(deferred.length){const pending=crossBundle.candidates.filter(c=>!deferred.includes(c));crossBundle={...crossBundle,candidates:pending,complete:pending.length===0,deferredCandidates:[...(crossBundle.deferredCandidates??[]),...deferred],disposition:'preferred-model-overlap-checked',note:'Verified library scan has no unexplained match for these preferred models; standalone deletion requires complete independent supersession verification.'};}
 }
 if(deferredStandaloneMatches.length&&crossBundle.complete)crossBundle={...crossBundle,disposition:'preferred-publication-standalone-retained',note:'Independently verified preferred delivery may publish; standalone deletion is not authorised by this review.'};
 return {...review,libraryComparison,crossBundle,supersessionCandidates:candidates};
}
// Re-evaluate after normal publication and cleanup, not from a stale UI plan.
export async function prepareSupersession(root,source,replacement,options={}){
 if(!isStandalone(source.category)||!isPreferred(replacement.category)||source.url===replacement.url||!eligible(source)||!eligible(replacement))throw Error('Supersession priority or completed records invalid.');
 const a=await verifiedEntry(source,{...options,libraryRoot:root}),b=await verifiedEntry(replacement,{...options,libraryRoot:root});
 if(overlaps(a.bundlePath,b.bundlePath)||overlaps(b.bundlePath,a.bundlePath)||eq(a.bundlePath,b.bundlePath))throw Error('Overlapping bundle destinations.');
 const mappings=replacementMapping(a.files,b.files);if(!mappings)return null;await exactBundleFiles(root,a.bundlePath,source.category,a.files);await exactBundleFiles(root,b.bundlePath,replacement.category,b.files);
 return {source:{url:source.url,title:source.bundle,category:source.category,path:a.bundlePath,recordPath:a.recordPath,recordSHA256:a.recordSHA256,manifestPath:a.manifestPath,manifestSHA256:a.manifestSHA256},replacement:{url:replacement.url,title:replacement.bundle,category:replacement.category,path:b.bundlePath,recordPath:b.recordPath,recordSHA256:b.recordSHA256,manifestPath:b.manifestPath,manifestSHA256:b.manifestSHA256},mappings,bytes:mappings.reduce((n,r)=>n+r.bytes,0)};
}
