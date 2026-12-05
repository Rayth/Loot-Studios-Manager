import {createHash,randomUUID} from 'node:crypto';
import {join,dirname} from 'node:path';
import {lstat,realpath,mkdir,readFile,open,rename,link,unlink} from 'node:fs/promises';
import {inspectManagementRecord,readLegacyReconciliationInputs} from './publication-records.mjs';
import {reconciliationProposal,previewManagementReconciliation} from './management-reconciliation.mjs';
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
 const preview=await previewManagementReconciliation(recordPath,options,catalogue);if(preview.previewSHA256!==approvedPreviewSHA256)throw Error('Reconciliation preview changed; approve a fresh preview.');
 const txRoot=await roots(options.libraryRoot,true),active=activeTransactionPath(options.libraryRoot);try{await mkdir(active);}catch(e){if(e.code==='EEXIST')throw Error('An active management transaction exists. Resume it before applying another.');throw e;}
 // Keep incomplete preparation for inspection rather than silently clearing a reservation.
 const evidence=await inspectManagementRecord(recordPath,options),inputs=await readLegacyReconciliationInputs(options.libraryRoot),{proposal,out}=documents(evidence,inputs,catalogue);
 if(proposal.previewSHA256!==approvedPreviewSHA256)throw Error('Reconciliation inputs changed after reservation; no legacy writes. Inspect Active transaction.');
 const mg=join(options.libraryRoot,'Loot Studios','_Management');const manifestDir=dirname(proposal.manifest.path);await directory(manifestDir,true);
 if(await bytes(proposal.legacyManifestPath,true)!==null||await bytes(proposal.manifest.path,true)!==null)throw Error('Manifest appeared during preparation. No legacy writes.');
 const descriptors=[];for(const name of names){const b=await bytes(join(mg,name));if(hash(b)!==inputs[name].sha256)throw Error('Management inputs changed during preparation.');const next=Buffer.from(json(out.documents[name]));await durable(join(active,name+'.before'),b);await durable(join(active,name+'.after'),next);descriptors.push({name,before:hash(b),after:hash(next)});}
 const mb=Buffer.from(json(out.manifest));await durable(join(active,'manifest.after'),mb);descriptors.push({name:'manifest',before:null,after:hash(mb)});
 const descriptor={schemaVersion:1,id:randomUUID(),libraryRoot:options.libraryRoot,recordPath,recordSHA256:evidence.recordSHA256,previewSHA256:approvedPreviewSHA256,bundle:proposal.bundle,files:descriptors};
 await durable(join(active,'ready.json'),json(descriptor));
 return resumeManagementReconciliation(options,catalogue);
}
export async function readActiveTransaction(root){await roots(root);const active=activeTransactionPath(root);await directory(active);const d=JSON.parse((await bytes(join(active,'ready.json'))).toString('utf8'));if(d.schemaVersion!==1||!eq(d.libraryRoot,root)||! /^[a-f0-9-]{36}$/.test(d.id)||!validHash(d.recordSHA256)||!validHash(d.previewSHA256)||!Array.isArray(d.files)||d.files.length!==4||d.files.some((f,i)=>f.name!==[...names,'manifest'][i]||!validHash(f.after)||(i===3?f.before!==null:!validHash(f.before))))throw Error('Invalid active transaction. Manual review required.');return d;}
export async function resumeManagementReconciliation(options,catalogue){
 const d=await readActiveTransaction(options.libraryRoot),active=activeTransactionPath(options.libraryRoot),mg=join(options.libraryRoot,'Loot Studios','_Management');
 const evidence=await inspectManagementRecord(d.recordPath,options);if(evidence.recordSHA256!==d.recordSHA256||evidence.record.bundle!==d.bundle)throw Error('Publication record changed; transaction retained.');
 const inputs={};for(const name of names){const b=await bytes(join(active,name+'.before'));const f=d.files.find(x=>x.name===name);if(hash(b)!==f.before)throw Error('Transaction backup hash mismatch.');inputs[name]={sha256:f.before,document:JSON.parse(b.toString('utf8').replace(/^\uFEFF/,''))};}
 const {proposal,out}=documents(evidence,inputs,catalogue);if(proposal.previewSHA256!==d.previewSHA256)throw Error('Transaction proposal mismatch.');
 await directory(dirname(proposal.manifest.path));if(await bytes(proposal.legacyManifestPath,true)!==null)throw Error('Legacy manifest conflict; transaction retained.');
 const rows=[];for(const f of d.files){const isManifest=f.name==='manifest',p=isManifest?proposal.manifest.path:join(mg,f.name),b=await bytes(join(active,isManifest?'manifest.after':f.name+'.after')),expected=json(isManifest?out.manifest:out.documents[f.name]);if(hash(b)!==f.after||!b.equals(Buffer.from(expected)))throw Error('Transaction proposed document mismatch.');rows.push({...f,p,b});}
 // Preflight every target before first write. Only exact before or exact after states may resume.
 for(const r of rows)await targetState(r.p,r.before,r.after);
 // Manifest and recovery register before queue and inventory: inventory is the final state transition.
 for(const r of [...rows].reverse()){await atomicWrite(r.p,r.b,r.before,r.after);await options.afterWrite?.(r.name);}
 for(const r of rows)if(await targetState(r.p,r.before,r.after)!=='after')throw Error('Transaction final verification failed.');
 const result={schemaVersion:1,bundle:d.bundle,transactionId:d.id,filesVerified:evidence.filesVerified,bytesVerified:evidence.bytesVerified,status:'partially-completed',inventoryUpdated:true,queueUpdated:true,manifestWritten:true,recoveryRegisterUpdated:true,coverageVerified:false,bundleCompleted:false,cleanupPerformed:false,legacyRecoveryCompatible:false,transactionVerified:true,previewSHA256:d.previewSHA256,recordSHA256:d.recordSHA256,documents:rows.map(({name,p,before,after})=>({name,path:p,beforeSHA256:before,afterSHA256:after})),backupDirectory:join(dirname(active),'Committed-'+d.id)};
 const receipt=join(active,'committed.json');const existing=await bytes(receipt,true);if(existing===null)await durable(receipt,json(result));else if(!existing.equals(Buffer.from(json(result))))throw Error('Transaction receipt mismatch.');await rename(active,result.backupDirectory);return result;
}
