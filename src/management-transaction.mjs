import {createHash,randomUUID} from 'node:crypto';
import {join,dirname} from 'node:path';
import {lstat,realpath,mkdir,readFile,open,rename,link,unlink} from 'node:fs/promises';
import {inspectManagementRecord,readLegacyReconciliationInputs} from './publication-records.mjs';
import {reconciliationProposal,validateManagementPreview} from './management-reconciliation.mjs';
const names=['inventory.json','processing-queue.json','missing-content-register.json'];
const hash=x=>createHash('sha256').update(x).digest('hex');
const json=x=>JSON.stringify(x,null,2)+'\n';
const eq=(a,b)=>process.platform==='win32'?a.toLowerCase()===b.toLowerCase():a===b;
const validHash=x=>typeof x==='string'&&/^[a-f0-9]{64}$/.test(x);
export const activeTransactionPath=root=>join(root,'Loot Studios','_Management','Desktop Manager','Transactions','Active');
async function directory(p,create=false){try{const s=await lstat(p);if(!s.isDirectory()||s.isSymbolicLink()||!eq(await realpath(p),p))throw Error('Unsafe management directory: '+p);}catch(e){if(!create||e.code!=='ENOENT')throw e;await mkdir(p);await directory(p);}}
async function roots(root,create=false){await directory(root);let p=root;for(const n of ['Loot Studios','_Management','Desktop Manager','Transactions']){p=join(p,n);await directory(p,create);}return p;}
async function bytes(p,absent=false){try{const s=await lstat(p);if(!s.isFile()||s.isSymbolicLink()||s.nlink!==1||s.size>64*1024*1024||!eq(await realpath(p),p))throw Error('Unsafe management file: '+p);const b=await readFile(p);if(b.length!==s.size)throw Error('Management file changed: '+p);return b;}catch(e){if(absent&&e.code==='ENOENT')return null;throw e;}}
async function durable(p,b){const f=await open(p,'wx');try{await f.writeFile(b);await f.sync();}finally{await f.close();}}
const digest=b=>b===null?null:hash(b);
async function targetState(p,before,after){const h=digest(await bytes(p,true));if(h===after)return 'after';if(h===before)return 'before';throw Error('Management conflict; transaction retained: '+p);}
async function atomicWrite(p,b,before,after){await directory(dirname(p));if(await targetState(p,before,after)==='after')return;const tmp=join(dirname(p),'.desktop-txn-'+randomUUID()+'.tmp');await durable(tmp,b);try{await directory(dirname(p));if(await targetState(p,before,after)==='after')return;if(before===null){await link(tmp,p);await unlink(tmp);}else await rename(tmp,p);if(await targetState(p,before,after)!=='after')throw Error('Management write verification failed.');}finally{try{await unlink(tmp);}catch(e){if(e.code!=='ENOENT')throw e;}}}
function documents(evidence,inputs,catalogue){const out={};const proposal=reconciliationProposal(evidence,inputs,catalogue,out);return {proposal:{...proposal,previewSHA256:hash(JSON.stringify(proposal))},out};}
// A fixed active directory is an exclusive, persistent transaction reservation. Before READY, no legacy writes occur.
export async function applyManagementReconciliation(recordPath,options,catalogue,approvedPreviewSHA256){
 const evidence=await inspectManagementRecord(recordPath,options),inputs=await readLegacyReconciliationInputs(options.libraryRoot),{proposal,out}=documents(evidence,inputs,catalogue);const {previewSHA256:unused,...body}=proposal;const preview=await validateManagementPreview(body,inputs,options);if(preview.previewSHA256!==approvedPreviewSHA256)throw Error('Reconciliation preview changed; approve a fresh preview.');
 const txRoot=await roots(options.libraryRoot,true),active=activeTransactionPath(options.libraryRoot);try{await mkdir(active);}catch(e){if(e.code==='EEXIST')throw Error('An active management transaction exists. Resume it before applying another.');throw e;}
 // Keep incomplete preparation for inspection rather than silently clearing a reservation.
 // Recheck the exact record bytes after reservation. The independent resume
 // path still verifies the journal and every permanent file before any writes.
 if(hash(await bytes(recordPath))!==evidence.recordSHA256||proposal.previewSHA256!==approvedPreviewSHA256)throw Error('Reconciliation inputs changed after reservation; no legacy writes. Inspect Active transaction.');
 const mg=join(options.libraryRoot,'Loot Studios','_Management');const manifestDir=dirname(proposal.manifest.path);await directory(manifestDir,true);
 const previousManifest=await bytes(proposal.manifest.path,true),manifestBefore=proposal.incrementalPrior?.manifestSHA256??null;if(await bytes(proposal.legacyManifestPath,true)!==null||digest(previousManifest)!==manifestBefore)throw Error('Manifest appeared or changed during preparation. No legacy writes.');if(previousManifest!==null)await durable(join(active,'manifest.before'),previousManifest);
 const descriptors=[];for(const name of names){const b=await bytes(join(mg,name));if(hash(b)!==inputs[name].sha256)throw Error('Management inputs changed during preparation.');const next=Buffer.from(json(out.documents[name]));await durable(join(active,name+'.before'),b);await durable(join(active,name+'.after'),next);descriptors.push({name,before:hash(b),after:hash(next)});}
 const mb=Buffer.from(json(out.manifest));await durable(join(active,'manifest.after'),mb);descriptors.push({name:'manifest',before:manifestBefore,after:hash(mb)});
 const descriptor={schemaVersion:1,id:randomUUID(),libraryRoot:options.libraryRoot,recordPath,recordSHA256:evidence.recordSHA256,previewSHA256:approvedPreviewSHA256,bundle:proposal.bundle,files:descriptors};
 await durable(join(active,'ready.json'),json(descriptor));
 return resumeManagementReconciliation(options,catalogue);
}
export async function readActiveTransaction(root){await roots(root);const active=activeTransactionPath(root);await directory(active);const d=JSON.parse((await bytes(join(active,'ready.json'))).toString('utf8'));if(d.schemaVersion!==1||!eq(d.libraryRoot,root)||! /^[a-f0-9-]{36}$/.test(d.id)||!validHash(d.recordSHA256)||!validHash(d.previewSHA256)||!Array.isArray(d.files)||d.files.length!==4||d.files.some((f,i)=>f.name!==[...names,'manifest'][i]||!validHash(f.after)||(i===3?f.before!==null&&!validHash(f.before):!validHash(f.before))))throw Error('Invalid active transaction. Manual review required.');return d;}
export async function resumeManagementReconciliation(options,catalogue){
 const d=await readActiveTransaction(options.libraryRoot),active=activeTransactionPath(options.libraryRoot),mg=join(options.libraryRoot,'Loot Studios','_Management');
 const evidence=await inspectManagementRecord(d.recordPath,options);if(evidence.recordSHA256!==d.recordSHA256||evidence.record.bundle!==d.bundle)throw Error('Publication record changed; transaction retained.');
 const inputs={};for(const name of names){const b=await bytes(join(active,name+'.before'));const f=d.files.find(x=>x.name===name);if(hash(b)!==f.before)throw Error('Transaction backup hash mismatch.');inputs[name]={sha256:f.before,document:JSON.parse(b.toString('utf8').replace(/^\uFEFF/,''))};}
 const {proposal,out}=documents(evidence,inputs,catalogue);if(proposal.previewSHA256!==d.previewSHA256||d.files[3].before!==(proposal.incrementalPrior?.manifestSHA256??null))throw Error('Transaction proposal mismatch.');if(d.files[3].before!==null&&hash(await bytes(join(active,'manifest.before')))!==d.files[3].before)throw Error('Prior manifest backup hash mismatch.');
 await directory(dirname(proposal.manifest.path));if(await bytes(proposal.legacyManifestPath,true)!==null)throw Error('Legacy manifest conflict; transaction retained.');
 const rows=[];for(const f of d.files){const isManifest=f.name==='manifest',p=isManifest?proposal.manifest.path:join(mg,f.name),b=await bytes(join(active,isManifest?'manifest.after':f.name+'.after')),expected=json(isManifest?out.manifest:out.documents[f.name]);if(hash(b)!==f.after||!b.equals(Buffer.from(expected)))throw Error('Transaction proposed document mismatch.');rows.push({...f,p,b});}
 // Preflight every target before first write. Only exact before or exact after states may resume.
 for(const r of rows)await targetState(r.p,r.before,r.after);
 // Manifest and recovery register before queue and inventory: inventory is the final state transition.
 for(const r of [...rows].reverse()){await atomicWrite(r.p,r.b,r.before,r.after);await options.afterWrite?.(r.name);}
 for(const r of rows)if(await targetState(r.p,r.before,r.after)!=='after')throw Error('Transaction final verification failed.');
 const result={schemaVersion:1,bundle:d.bundle,transactionId:d.id,filesVerified:evidence.filesVerified,bytesVerified:evidence.bytesVerified,status:proposal.inventory.after.status,inventoryUpdated:true,queueUpdated:true,manifestWritten:true,recoveryRegisterUpdated:true,coverageVerified:proposal.coverageVerified,bundleCompleted:proposal.bundleCompleted,...(proposal.coverageReviewRequired?{coverageReviewRequired:true}:{}),cleanupPerformed:false,legacyRecoveryCompatible:false,transactionVerified:true,previewSHA256:d.previewSHA256,recordSHA256:d.recordSHA256,documents:rows.map(({name,p,before,after})=>({name,path:p,beforeSHA256:before,afterSHA256:after})),backupDirectory:join(dirname(active),'Committed-'+d.id)};
 const receipt=join(active,'committed.json');const existing=await bytes(receipt,true);if(existing===null)await durable(receipt,json(result));else if(!existing.equals(Buffer.from(json(result))))throw Error('Transaction receipt mismatch.');await rename(active,result.backupDirectory);return result;
}

// Metadata-only destination transactions share the existing persistent reservation.
// The missing-content register is a read-only guard, not a write target.
import {previewDestinationReconciliation,destinationDocuments} from './destination-reconciliation.mjs';
import {exclusionProposal} from './bundle-exclusion.mjs';
const destinationNames=names.slice(0,2);
async function destinationInputs(root){const mg=join(root,'Loot Studios','_Management');const raw={};for(const name of names)raw[name]=await bytes(join(mg,name));return raw;}
function decodeDestinationInputs(raw){const parse=name=>JSON.parse(raw[name].toString('utf8').replace(/^\uFEFF/,''));return {inv:parse(names[0]),q:parse(names[1]),missing:parse(names[2])};}
async function destinationProposal(snapshot,settings,raw,options){const evidence=decodeDestinationInputs(raw);let proposal,next;if(options.exclusionAction){({proposal,next}=await exclusionProposal(snapshot,settings,evidence,options.exclusionAction,options));}else{const {previewSHA256:ignored,...p}=await previewDestinationReconciliation(snapshot,settings,evidence,options);proposal=p;next=destinationDocuments(evidence,p.changes);}const bound={...proposal,inputHashes:names.map(name=>({name,sha256:hash(raw[name])}))};const preview={...bound,previewSHA256:hash(JSON.stringify(bound))};return {preview,next};}
export async function prepareDestinationTransaction(snapshot,settings,options={}){const raw=await destinationInputs(options.storageRoot??settings.libraryRoot);return (await destinationProposal(snapshot,settings,raw,options)).preview;}
export async function applyDestinationTransaction(snapshot,settings,approvedPreviewSHA256,options={}){
 const root=options.storageRoot??settings.libraryRoot,raw=await destinationInputs(root),{preview,next}=await destinationProposal(snapshot,settings,raw,options);
 if(preview.previewSHA256!==approvedPreviewSHA256||!preview.changes.length)throw Error('Destination preview changed or has no eligible changes.');
 await roots(root,true);const active=activeTransactionPath(root);try{await mkdir(active);}catch(e){if(e.code==='EEXIST')throw Error('An active management transaction exists. Resume it first.');throw e;}
 const current=await destinationInputs(root);if(names.some(n=>!current[n].equals(raw[n])))throw Error('Management inputs changed; reservation retained for inspection.');
 const files=[];for(const [i,name] of names.entries()){await durable(join(active,name+'.before'),raw[name]);const after=i<2?Buffer.from(json(i===0?next.inv:next.q)):raw[name];if(i<2)await durable(join(active,name+'.after'),after);files.push({name,before:hash(raw[name]),after:hash(after)});}
 const descriptor={schemaVersion:1,type:options.exclusionAction?'bundle-exclusion':'destination-reconciliation',...(options.exclusionAction?{exclusionAction:options.exclusionAction}:{}),id:randomUUID(),libraryRoot:settings.libraryRoot,previewSHA256:approvedPreviewSHA256,files};await durable(join(active,'destination-ready.json'),json(descriptor));
 return resumeDestinationTransaction(snapshot,settings,options);
}
export async function resumeDestinationTransaction(snapshot,settings,options={}){
 const root=options.storageRoot??settings.libraryRoot;await roots(root);const active=activeTransactionPath(root);await directory(active);const d=JSON.parse((await bytes(join(active,'destination-ready.json'))).toString('utf8'));
 if(d.schemaVersion!==1||!['destination-reconciliation','bundle-exclusion'].includes(d.type)||d.libraryRoot!==settings.libraryRoot||! /^[a-f0-9-]{36}$/.test(d.id)||!validHash(d.previewSHA256)||!Array.isArray(d.files)||d.files.length!==3||d.files.some((f,i)=>f.name!==names[i]||!validHash(f.before)||!validHash(f.after))||d.files[2].before!==d.files[2].after)throw Error('Invalid destination transaction; manual review required.');
 const raw={};for(const f of d.files){raw[f.name]=await bytes(join(active,f.name+'.before'));if(hash(raw[f.name])!==f.before)throw Error('Destination transaction backup mismatch.');}
 if(d.type==='bundle-exclusion'&&(!d.exclusionAction||typeof d.exclusionAction.exclude!=='boolean'))throw Error('Invalid exclusion transaction.');
 const {preview,next}=await destinationProposal(snapshot,settings,raw,{...options,exclusionAction:d.type==='bundle-exclusion'?d.exclusionAction:undefined});if(preview.previewSHA256!==d.previewSHA256||!preview.changes.length)throw Error('Destination proposal changed; transaction retained.');
 const mg=join(root,'Loot Studios','_Management'),rows=[];for(const [i,f] of d.files.entries()){const p=join(mg,f.name),b=i<2?await bytes(join(active,f.name+'.after')):raw[f.name];if(hash(b)!==f.after||i<2&&!b.equals(Buffer.from(json(i===0?next.inv:next.q))))throw Error('Destination proposed document mismatch.');rows.push({...f,p,b});}
 for(const r of rows)await targetState(r.p,r.before,r.after);
 for(const r of rows.slice(0,2).reverse()){await targetState(rows[2].p,rows[2].before,rows[2].after);await atomicWrite(r.p,r.b,r.before,r.after);await options.afterWrite?.(r.name);}
 for(const r of rows)if(await targetState(r.p,r.before,r.after)!=='after')throw Error('Destination transaction final verification failed.');
 const result={schemaVersion:1,type:d.type,transactionId:d.id,libraryRoot:d.libraryRoot,previewSHA256:d.previewSHA256,changes:preview.changes,countsBefore:preview.countsBefore,countsAfter:preview.countsAfter,held:preview.held,nextAfter:preview.nextAfter,managementUpdated:true,inventoryUpdated:true,queueUpdated:true,missingContentRegisterUpdated:false,directoriesRenamed:false,transactionVerified:true,documents:rows.map(({name,before,after})=>({name,beforeSHA256:before,afterSHA256:after})),backupDirectory:join(dirname(active),'Destination-Committed-'+d.id)};
 const receipt=join(active,'committed.json'),existing=await bytes(receipt,true);if(existing===null)await durable(receipt,json(result));else if(!existing.equals(Buffer.from(json(result))))throw Error('Destination receipt mismatch.');await rename(active,result.backupDirectory);return result;
}

// Standalone supersession is a separate durable transaction. The entire
// verified source tree is first moved into the same-volume Active directory;
// deletion starts only after both inventory and queue have been committed.
// Exact before/after hashes and a quarantine receipt permit interrupted runs
// to resume without treating missing files as proof of duplication.
export async function applySupersessionTransaction(root,source,replacement,options={}){
 const {prepareSupersession}=await import('./bundle-supersession.mjs');
 const mg=join(root,'Loot Studios','_Management'),raw=await destinationInputs(root),evidence=decodeDestinationInputs(raw);
 const find=(rows,url)=>{const found=rows.filter(r=>r.url===url);if(found.length!==1)throw Error('Missing or ambiguous supersession entry.');return found[0];};
 const a=find(evidence.inv.bundles,source.url),b=find(evidence.inv.bundles,replacement.url);
 if(JSON.stringify(a)!==JSON.stringify(source)||JSON.stringify(b)!==JSON.stringify(replacement)||[a,b].some(r=>{const q=find(evidence.q.entries,r.url);return ['status','queue_state','category','bundle_path','desktop_publication_record','desktop_publication_record_sha256','desktop_manifest','coverage_verified'].some(k=>q[k]!==r[k]);})||evidence.missing.recovery_queue.some(r=>r.url===a.url||r.url===b.url)||evidence.missing.items.some(r=>(r.url===a.url||r.url===b.url)&&r.recovery_status!=='recovered'))throw Error('Inconsistent supersession management records.');
 const plan=await prepareSupersession(root,a,b,options);if(!plan)return null;
 // Do not remove a directory claimed by any other inventory entry.
 const {relativeParts}=await import('./bundle-supersession.mjs');const contains=(x,y)=>{try{relativeParts(x,y);return true;}catch{return eq(x,y);}};
 if(evidence.inv.bundles.some(r=>r.url!==a.url&&typeof r.bundle_path==='string'&&(contains(a.bundle_path,r.bundle_path)||contains(r.bundle_path,a.bundle_path))))throw Error('Standalone bundle destination overlaps another inventory entry.');
 const id=randomUUID(),tombstone={schemaVersion:1,transactionId:id,replacementUrl:b.url,replacementTitle:b.bundle,replacementRecordSHA256:plan.replacement.recordSHA256,sourceRecordSHA256:plan.source.recordSHA256,reason:'Complete verified standalone content is retained in the preferred bundle.',files:plan.mappings.length,bytes:plan.bytes};
 const after=structuredClone(evidence);const row=find(after.inv.bundles,a.url);Object.assign(row,{status:'excluded',queue_state:'excluded',desktop_exclusion_managed:true,desktop_supersession:tombstone,exclusion_reason:'Superseded by '+b.bundle,storage_bytes:0,desktop_recovery_required:false,desktop_coverage_review_required:false});
 // Immutable original publication/manifest paths remain provenance, not a
 // current completed baseline. Excluded entries must not be requeued.
 after.q.entries=after.q.entries.filter(r=>r.url!==a.url);
 await roots(root,true);const active=activeTransactionPath(root);await mkdir(active);const current=await destinationInputs(root);if(names.some(n=>!current[n].equals(raw[n])))throw Error('Supersession inputs changed; preparation retained.');
 const files=[];for(const [i,n] of names.entries()){const next=i<2?Buffer.from(json(i===0?after.inv:after.q)):raw[n];await durable(join(active,n+'.before'),raw[n]);if(i<2)await durable(join(active,n+'.after'),next);files.push({name:n,before:hash(raw[n]),after:hash(next)});}
 const descriptor={schemaVersion:1,type:'bundle-supersession',id,libraryRoot:root,plan,tombstone,files};await durable(join(active,'supersession-ready.json'),json({...descriptor,descriptorSHA256:hash(JSON.stringify(descriptor))}));
 return resumeSupersessionTransaction(root,options);
}
export async function resumeSupersessionTransaction(root,options={}){
 const {bundleParts,relativeParts,exactTree,verifyExactFile,isStandalone,isPreferred}=await import('./bundle-supersession.mjs');const {readdir,rmdir}=await import('node:fs/promises');
 await roots(root);const active=activeTransactionPath(root);await directory(active);const mg=join(root,'Loot Studios','_Management'),qdir=join(active,'quarantine');
 const raw=JSON.parse((await bytes(join(active,'supersession-ready.json'))).toString('utf8')), {descriptorSHA256,...d}=raw,p=d.plan;
 if(d.schemaVersion!==1||d.type!=='bundle-supersession'||!eq(d.libraryRoot,root)||! /^[a-f0-9-]{36}$/.test(d.id)||descriptorSHA256!==hash(JSON.stringify(d))||!isStandalone(p?.source?.category)||!isPreferred(p?.replacement?.category)||p.source.url===p.replacement.url||!Array.isArray(p.mappings)||!p.mappings.length||!Array.isArray(d.files)||d.files.length!==3||d.files.some((f,i)=>f.name!==names[i]||!validHash(f.before)||!validHash(f.after)))throw Error('Invalid supersession transaction.');
 bundleParts(root,p.source.path,p.source.category);bundleParts(root,p.replacement.path,p.replacement.category);
 const mapped=p.mappings.map(m=>{const rel=relativeParts(p.source.path,m.source);relativeParts(p.replacement.path,m.replacement);if(!validHash(m.sha256)||!Number.isSafeInteger(m.bytes)||m.bytes<1)throw Error('Invalid supersession mapping.');return {...m,relative:rel};});if(new Set(mapped.map(m=>m.source.toLowerCase())).size!==mapped.length||new Set(mapped.map(m=>m.replacement.toLowerCase())).size!==mapped.length||mapped.reduce((n,r)=>n+r.bytes,0)!==p.bytes)throw Error('Invalid supersession file totals.');
 // Recheck immutable publication records and manifests on every resume.
 for(const r of [p.source,p.replacement])for(const [path,expected] of [[r.recordPath,r.recordSHA256],[r.manifestPath,r.manifestSHA256]]){if(!validHash(expected)||hash(await bytes(path))!==expected)throw Error('Supersession provenance changed.');}
 const rows=[];for(const f of d.files){const before=await bytes(join(active,f.name+'.before')),after=f.name===names[2]?before:await bytes(join(active,f.name+'.after'));if(hash(before)!==f.before||hash(after)!==f.after)throw Error('Supersession backup changed.');rows.push({...f,p:join(mg,f.name),beforeBytes:before,afterBytes:after});}
 const before=decodeDestinationInputs(Object.fromEntries(rows.map(r=>[r.name,r.beforeBytes]))),after=decodeDestinationInputs(Object.fromEntries(rows.map(r=>[r.name,r.afterBytes])));
 const src=before.inv.bundles.find(r=>r.url===p.source.url),dst=before.inv.bundles.find(r=>r.url===p.replacement.url),next=after.inv.bundles.find(r=>r.url===p.source.url);
 if(!src||!dst||!next||src.bundle_path!==p.source.path||dst.bundle_path!==p.replacement.path||src.category!==p.source.category||dst.category!==p.replacement.category||src.status!=='completed'||dst.status!=='completed'||src.desktop_publication_record_sha256!==p.source.recordSHA256||dst.desktop_publication_record_sha256!==p.replacement.recordSHA256||next.status!=='excluded'||JSON.stringify(next.desktop_supersession)!==JSON.stringify(d.tombstone)||after.q.entries.some(r=>r.url===p.source.url)||JSON.stringify(before.inv.bundles.filter(r=>r.url!==p.source.url))!==JSON.stringify(after.inv.bundles.filter(r=>r.url!==p.source.url))||JSON.stringify(before.q.entries.filter(r=>r.url!==p.source.url))!==JSON.stringify(after.q.entries)||!rows[2].beforeBytes.equals(rows[2].afterBytes))throw Error('Supersession document scope changed.');
 const present=async path=>{try{await lstat(path);return true;}catch(e){if(e.code==='ENOENT')return false;throw e;}};
 for(const r of rows)await targetState(r.p,r.before,r.after);
 const verifyReplacement=async()=>{let dir=root;for(const part of bundleParts(root,p.replacement.path,p.replacement.category)){dir=join(dir,part);await directory(dir);}for(const m of mapped)await verifyExactFile(m.replacement,m);};
 await verifyReplacement();const committedMarker=join(active,'supersession-management-committed.json'),committed=await bytes(committedMarker,true),marker=Buffer.from(json({id:d.id,descriptorSHA256}));if(committed&&!committed.equals(marker))throw Error('Supersession marker mismatch.');
 if(!committed){if(await present(p.source.path)){if(await present(qdir))throw Error('Both source and quarantine exist; review required.');let current=root;for(const part of bundleParts(root,p.source.path,p.source.category)){current=join(current,part);await directory(current);}await exactTree(p.source.path,mapped);await rename(p.source.path,qdir);}if(!await present(qdir))throw Error('Supersession source and quarantine both missing.');await exactTree(qdir,mapped);await options.afterQuarantine?.();for(const r of rows.slice(0,2).reverse()){await targetState(rows[2].p,rows[2].before,rows[2].after);await atomicWrite(r.p,r.afterBytes,r.before,r.after);await options.afterWrite?.(r.name);}for(const r of rows)if(await targetState(r.p,r.before,r.after)!=='after')throw Error('Supersession management commit incomplete.');await durable(committedMarker,marker);}
 else for(const r of rows)if(await targetState(r.p,r.before,r.after)!=='after')throw Error('Supersession committed documents changed.');
 if(await present(p.source.path))throw Error('Standalone path reappeared; quarantine retained.');await verifyReplacement();
 if(await present(qdir)){const tree=await exactTree(qdir,mapped,{allowMissing:true});for(const m of mapped){const f=join(qdir,...m.relative);if(await present(f)){await verifyExactFile(f,m);await unlink(f);await options.afterDelete?.(f);}}for(const dir of tree.dirs.reverse())await rmdir(dir);}
 const result={schemaVersion:1,type:d.type,transactionId:d.id,bundle:p.source.url,removedTitle:p.source.title,replacementUrl:p.replacement.url,replacementTitle:p.replacement.title,reason:d.tombstone.reason,filesRemoved:mapped.length,bytesRemoved:p.bytes,managementUpdated:true,transactionVerified:true,backupDirectory:join(dirname(active),'Supersession-Committed-'+d.id)};
 const receipt=join(active,'committed.json'),prior=await bytes(receipt,true);if(prior===null)await durable(receipt,json(result));else if(!prior.equals(Buffer.from(json(result))))throw Error('Supersession receipt mismatch.');await rename(active,result.backupDirectory);return result;
}

// Catalogue enrolment shares the existing durable management transaction lock.
// The three documents are prepared and hashed before any target write. A
// missing document is legal only when all three are absent on an empty library.
export async function commitCatalogueEnrollment(snapshot,settings,options={}){
 const {emptyManagement,planCatalogueEnrollment}=await import('./library-initialisation.mjs');
 const {readdir}=await import('node:fs/promises');
 const root=options.storageRoot??settings.libraryRoot,base=join(root,'Loot Studios'),mg=join(base,'_Management'),active=activeTransactionPath(root);
 await directory(root);if(await bytes(join(active,'catalogue-ready.json'),true)!==null)await resumeCatalogueEnrollment(root,options);
 try{await lstat(active);throw Error('An active management transaction exists. Resume it first.');}catch(e){if(e.code!=='ENOENT')throw e;}
 // Do not read through redirected directories or reset partially missing metadata.
 for(const p of [base,mg]){try{await directory(p);}catch(e){if(e.code!=='ENOENT')throw e;}}
 const raw={};for(const n of names)raw[n]=await bytes(join(mg,n),true);
 const fresh=names.every(n=>raw[n]===null);
 if(!fresh&&names.some(n=>raw[n]===null))throw Error('Management documents are incomplete. Restore them; no automatic reset.');
 if(fresh){
  if(options.previousSnapshot)throw Error('Saved catalogue exists but management files are missing. Restore them or perform a deliberate clean reset.');
  // Only empty scaffolding from a fresh setup/aborted preparation is accepted.
  for(const [p,allowed] of [[base,['_Management']],[mg,['Desktop Manager']],[join(mg,'Desktop Manager'),['Transactions']],[join(mg,'Desktop Manager','Transactions'),[]]]){
   try{await directory(p);const children=await readdir(p);for(const n of children){if(allowed.includes(n))continue;if(p===join(mg,'Desktop Manager','Transactions')&&/^Catalogue-Preparing-[a-f0-9-]{36}$/.test(n)){await directory(join(p,n));continue;}throw Error('Existing supplier content or management evidence requires review: '+p);}}catch(e){if(e.code!=='ENOENT')throw e;}
  }
 }
 const evidence=fresh?emptyManagement():decodeDestinationInputs(raw);
 const planned=await planCatalogueEnrollment(snapshot,settings,evidence,options);
 if(!fresh&&!planned.added.length)return {...planned,initialised:false,managementUpdated:false};
 const txRoot=await roots(root,true),id=randomUUID(),prep=join(txRoot,'Catalogue-Preparing-'+id);
 await mkdir(prep);
 const docs=[planned.next.inv,planned.next.q,planned.next.missing],files=[];
 for(const [i,n] of names.entries()){const before=raw[n],after=before!==null&&i===2?before:Buffer.from(json(docs[i]));if(before!==null)await durable(join(prep,n+'.before'),before);await durable(join(prep,n+'.after'),after);files.push({name:n,before:digest(before),after:hash(after)});}
 const descriptor={schemaVersion:1,type:'catalogue-enrollment',id,libraryRoot:root,files,initialised:fresh,added:planned.added};
 await durable(join(prep,'catalogue-ready.json'),json(descriptor));
 // Atomic reservation: an existing Active directory must never be replaced.
 try{await lstat(active);throw Error('An active management transaction exists. Resume it first.');}catch(e){if(e.code!=='ENOENT')throw e;}
 await rename(prep,active);
 const receipt=await resumeCatalogueEnrollment(root,options);
 return {...planned,initialised:fresh,managementUpdated:true,transactionId:receipt.transactionId};
}
export async function resumeCatalogueEnrollment(root,options={}){
 const txRoot=await roots(root),active=activeTransactionPath(root);await directory(active);
 const d=JSON.parse((await bytes(join(active,'catalogue-ready.json'))).toString('utf8'));
 if(d.schemaVersion!==1||d.type!=='catalogue-enrollment'||!eq(d.libraryRoot,root)||! /^[a-f0-9-]{36}$/.test(d.id)||typeof d.initialised!=='boolean'||!Array.isArray(d.added)||!Array.isArray(d.files)||d.files.length!==3||d.files.some((f,i)=>f.name!==names[i]||!validHash(f.after)||(d.initialised?f.before!==null:!validHash(f.before))))throw Error('Invalid catalogue enrollment transaction; manual review required.');
 const mg=join(root,'Loot Studios','_Management'),rows=[];
 for(const f of d.files){const before=f.before===null?null:await bytes(join(active,f.name+'.before')),after=await bytes(join(active,f.name+'.after'));if(digest(before)!==f.before||hash(after)!==f.after)throw Error('Catalogue transaction evidence mismatch.');const p=join(mg,f.name);await targetState(p,f.before,f.after);rows.push({...f,p,b:after});}
 for(const r of rows.slice().reverse()){await atomicWrite(r.p,r.b,r.before,r.after);await options.afterWrite?.(r.name);}
 for(const r of rows)if(await targetState(r.p,r.before,r.after)!=='after')throw Error('Catalogue enrolment final verification failed.');
 const result={schemaVersion:1,type:d.type,transactionId:d.id,libraryRoot:root,initialised:d.initialised,added:d.added,managementUpdated:true,transactionVerified:true,backupDirectory:join(txRoot,'Catalogue-Committed-'+d.id)};
 const receipt=join(active,'committed.json'),old=await bytes(receipt,true);if(old===null)await durable(receipt,json(result));else if(!old.equals(Buffer.from(json(result))))throw Error('Catalogue receipt mismatch.');await rename(active,result.backupDirectory);return result;
}
