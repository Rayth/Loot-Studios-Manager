import {replayKey} from './routine-replay.mjs';
import {validateAdditiveSuccessor,archiveUpdateKey} from './additive-supplier-update.mjs';
import {validateSingleModelLayout} from './single-model-layout.mjs';
import {accountedSourceRows} from './organisation-policy.mjs';
import {verifiedCompletion} from './coverage-completion.mjs';
import {lstat,realpath,readFile,mkdir,open,link,unlink} from 'node:fs/promises';
import {join,relative,isAbsolute,sep,basename,dirname} from 'node:path';
import {createHash,randomUUID} from 'node:crypto';
import {inspectExistingPath} from './coverage-audit.mjs';
import {bundleUrl} from './supplier-catalogue.mjs';
const hash=x=>createHash('sha256').update(JSON.stringify(x)).digest('hex');
const eq=(a,b)=>typeof a==='string'&&typeof b==='string'&&(process.platform==='win32'?a.toLowerCase()===b.toLowerCase():a===b);
const same=(a,b)=>JSON.stringify(a)===JSON.stringify(b);
const safe=s=>typeof s==='string'&&s!=='.'&&s!=='..'&&!!s&&!/[\\/:<>"|?*\x00-\x1f]/.test(s)&&!/[ .]$/.test(s)&&!/^(con|prn|aux|nul|com[1-9]|lpt[1-9])(?:\.|$)/i.test(s);
const sha=s=>typeof s==='string'&&/^[a-f0-9]{64}$/.test(s);
const journalName=/^publication-[a-f0-9]{8}-[a-f0-9]{4}-[a-f0-9]{4}-[a-f0-9]{4}-[a-f0-9]{12}\.jsonl$/;
function parts(root,p){if(!isAbsolute(root)||typeof p!=='string'||!isAbsolute(p))throw Error('Absolute path required.');const a=relative(root,p).split(sep);if(!a.every(safe)||!eq(join(root,...a),p))throw Error('Path outside approved root.');return a;}
async function dir(p){const st=await lstat(p);if(!st.isDirectory()||st.isSymbolicLink()||!eq(await realpath(p),p))throw Error('Unsafe directory: '+p);}
async function dirs(root,a,create=false){await dir(root);let p=root;for(const s of a){if(!safe(s))throw Error('Unsafe directory component.');p=join(p,s);try{await dir(p);}catch(e){if(!create||e.code!=='ENOENT')throw e;try{await mkdir(p);}catch(e){if(e.code!=='EEXIST')throw e;}await dir(p);}}return p;}
async function boundedFile(p){const st=await lstat(p);if(!st.isFile()||st.isSymbolicLink()||st.nlink!==1||!eq(await realpath(p),p)||st.size>64*1024*1024)throw Error('Unsafe or oversized record: '+p);const data=await readFile(p,'utf8');if(Buffer.byteLength(data)!==st.size)throw Error('Record changed or invalid UTF-8.');return data;}
function sourceScope(root,p){const a=parts(root,p);if(a.length!==2||!/^stl-trial-[A-Za-z0-9]+$/.test(a[0])||!/^extracted-[A-Za-z0-9]+$/.test(a[1]))throw Error('Invalid extraction scope.');return a;}

// Successor records preserve the exact verified prior placements and bind
// them to the immutable earlier publication record, not deleted staging.
export async function verifyIncrementalPrior(plan){
 const prior=plan.incrementalPrior,archiveUpdate=plan.supplierUpdate?.mode==='existing-archive-content',replacements=plan.rows.filter(r=>r.action==='replace-verified');if(replacements.length&&(!prior||!archiveUpdate))throw Error('Replacement requires exact supplier revision proof.');if(!prior){if(plan.rows.some(r=>r.priorPermanent))throw Error('Unbound prior permanent rows.');return null;}
 const root=await dirs(plan.libraryRoot,['Loot Studios','_Management','Desktop Manager','Publication Records']);
 if(!eq(dirname(prior.recordPath),root)||! /^[a-z0-9-]+-publication-[a-f0-9-]{36}\.json$/.test(basename(prior.recordPath))||!sha(prior.recordSHA256)||!sha(prior.manifestSHA256)||!Number.isSafeInteger(prior.filesVerified)||prior.filesVerified<1||prior.filesVerified>plan.rows.length||(replacements.length?plan.coverageOnly===true:((prior.filesVerified===plan.rows.length)!==(plan.coverageOnly===true)))||plan.coverageVerified!==true&&!plan.routineReplay)throw Error('Invalid incremental prior scope.');
 const raw=await boundedFile(prior.recordPath);if(createHash('sha256').update(raw).digest('hex')!==prior.recordSHA256)throw Error('Prior publication record changed.');const r=JSON.parse(raw),old=r.approvedPlan;
 if(!old||r.bundle!==plan.bundle||(!plan.supplierUpdate&&!plan.routineReplay&&r.planHash!==plan.planHash)||!eq(r.bundlePath,plan.bundlePath)||!eq(r.libraryRoot,plan.libraryRoot)||r.publicationVerified!==true||r.coverageVerified!==(plan.supplierUpdate?true:plan.routineReplay?.previousComplete===true)||r.filesVerified!==prior.filesVerified||r.bytesVerified!==prior.bytesVerified||old.rows?.length!==prior.filesVerified||old.rows.reduce((n,x)=>n+x.bytes,0)!==prior.bytesVerified)throw Error('Prior publication identity mismatch.');
 const {approvalToken,...body}=old;if(!sha(approvalToken)||hash(body)!==approvalToken)throw Error('Prior publication approval mismatch.');
 for(const [i,x] of old.rows.entries()){const expected={...x,action:'reuse-identical',priorPermanent:true};if(!(archiveUpdate&&plan.rows[i]?.action==='replace-verified')&&!same(plan.rows[i],expected))throw Error('Prior permanent placement changed.');}
 if(plan.routineReplay){if(old.outstanding?.completion?.policy!=='routine-v2'||plan.outstanding?.completion?.policy!=='routine-v2'||plan.routineReplay.previousComplete&&plan.coverageVerified!==true||plan.rows.slice(old.rows.length).some(x=>x.priorPermanent||x.fileKey!==replayKey(x)||!plan.outstanding.retainedComparisonScopes?.includes(x.sourceDirectory)))throw Error('Invalid routine replay mapping.');}else if(plan.rows.slice(old.rows.length).some(x=>x.priorPermanent||x.fileKey!==(archiveUpdate?archiveUpdateKey(x):'incremental:'+x.sourceId+':'+x.extractedName)||!eq(x.sourceDirectory,plan.extractionDirectory)))throw Error('Invalid incremental source mapping.');
 if(plan.supplierUpdate)validateAdditiveSuccessor(old,plan);
 if(archiveUpdate){const bp=parts(plan.libraryRoot,plan.bundlePath);for(const row of plan.rows){const target=parts(plan.libraryRoot,row.proposedPath);if(!same(target,row.targetParts)||target.length<=bp.length||!bp.every((x,i)=>eq(x,target[i])))throw Error('Archive update placement outside verified bundle.');}}
 return r;
}

// Select only an original, completed Stage 51F journal; never accept a pasted summary.
export async function readPublicationJournal(receiptPath,{libraryRoot,downloadRoot}){
 await dir(libraryRoot);const a=parts(downloadRoot,receiptPath);if(a.length!==3||!journalName.test(a[2]))throw Error('Select a publication journal in the configured staging directory.');await dirs(downloadRoot,sourceScope(downloadRoot,dirname(receiptPath)));
 const raw=await boundedFile(receiptPath);if(!raw.endsWith('\n'))throw Error('Incomplete publication journal.');const events=raw.trimEnd().split('\n').map(s=>JSON.parse(s));const first=events[0],last=events.at(-1),plan=first?.plan,result=last?.result;
 if(first?.event!=='approved-plan'||last?.event!=='publication-verified'||!plan||!result||plan.schemaVersion!==1||result.schemaVersion!==1)throw Error('Completed publication journal required.');
 const {approvalToken,...body}=plan;if(!sha(approvalToken)||hash(body)!==approvalToken||result.approvalToken!==approvalToken||!sha(plan.planHash)||!eq(plan.libraryRoot,libraryRoot)||!eq(plan.downloadRoot,downloadRoot)||!eq(plan.extractionDirectory,dirname(receiptPath))||!eq(plan.stagingDirectory,dirname(plan.extractionDirectory))||!eq(result.receiptPath,receiptPath)||!eq(result.libraryRoot,libraryRoot)||!eq(result.bundlePath,plan.bundlePath)||result.bundle!==plan.bundle||bundleUrl(plan.bundle)!==plan.bundle||result.planHash!==plan.planHash)throw Error('Journal approval or storage binding mismatch.');
 accountedSourceRows(plan);await verifyIncrementalPrior(plan);
 const complete=verifiedCompletion(plan.outstanding?.completion,plan.bundle,plan.planHash,plan.rows);
 if(plan.status!==(complete?'organised-coverage-verified':'organised-pending-coverage')||result.status!==plan.status||plan.publicationPerformed!==false||plan.coverageVerified!==complete||plan.inventoryUpdated!==false||plan.cleanupPerformed!==false||result.publicationPerformed!==true||result.publicationVerified!==true||result.coverageVerified!==complete||result.bundleCompleted!==false||result.inventoryUpdated!==false||result.cleanupPerformed!==false||!same(plan.outstanding,result.outstanding))throw Error('Unexpected publication status or outstanding evidence.');
 if(!Array.isArray(plan.rows)||!plan.rows.length||!Array.isArray(result.results)||result.filesVerified!==plan.rows.length||result.results.length!==plan.rows.length||events.length!==2+2*plan.rows.length)throw Error('Journal file count mismatch.');
 const bp=parts(libraryRoot,plan.bundlePath);if(bp[0]!=='Loot Studios'||!['Fantasy','Sci-Fi','Freebies','Loot Rewards','Bonus Bundles','Welcome Packs','Special Projects'].includes(bp[1])||bp.length<3)throw Error('Invalid bundle scope.');
 const keys=new Set(),paths=new Set();let bytes=0,copied=0;
 for(let i=0;i<plan.rows.length;i++){const r=plan.rows[i],v=result.results[i],start=events[1+i*2],{event,...verified}=events[2+i*2];const dest=parts(libraryRoot,r.proposedPath);if(dest.length<=bp.length||!bp.every((s,j)=>eq(s,dest[j]))||!same(dest,r.targetParts)||!sha(r.sha256)||!sha(r.sourceSHA256)||!/^[a-f0-9]{24}$/.test(r.sourceId??'')||!Number.isSafeInteger(r.bytes)||r.bytes<1||!/^\d{6}\.[a-z0-9]{1,12}$/.test(r.extractedName)||typeof r.originalPath!=='string'||!r.originalPath||!r.modelId||!r.model||!['copy-new','reuse-identical','replace-verified'].includes(r.action)||keys.has(r.fileKey)||paths.has(r.proposedPath.toLowerCase()))throw Error('Invalid or duplicate journal row.');
 sourceScope(downloadRoot,r.sourceDirectory);if(r.priorPermanent){if(!plan.incrementalPrior||r.action!=='reuse-identical')throw Error('Invalid prior permanent binding.');}else if(plan.routineReplay&&r.fileKey===replayKey(r)){if(!plan.outstanding.retainedComparisonScopes?.includes(r.sourceDirectory))throw Error('Invalid routine replay source binding.');}else if(plan.supplierUpdate?.mode==='existing-archive-content'&&(r.action==='replace-verified'||r.fileKey===archiveUpdateKey(r))){if(!plan.incrementalPrior||!eq(r.sourceDirectory,plan.extractionDirectory))throw Error('Invalid archive update source binding.');}else if(r.fileKey==='incremental:'+r.sourceId+':'+r.extractedName){if(!plan.incrementalPrior||!eq(r.sourceDirectory,plan.extractionDirectory))throw Error('Invalid incremental source binding.');}else if(r.fileKey==='comparison:'+r.sourceId+':'+r.extractedName){if(eq(r.sourceDirectory,plan.extractionDirectory)||!plan.outstanding?.retainedComparisonScopes?.includes(r.sourceDirectory))throw Error('Invalid comparison source binding.');}else if(![r.extractedName,'base:'+r.extractedName,'recovery:'+r.extractedName].includes(r.fileKey)||((r.fileKey.startsWith('recovery:'))===eq(r.sourceDirectory,plan.extractionDirectory)))throw Error('Invalid source binding.');
 const expected={fileKey:r.fileKey,originalPath:r.originalPath,sourceDirectory:r.sourceDirectory,extractedName:r.extractedName,proposedPath:r.proposedPath,bytes:r.bytes,sha256:r.sha256,status:r.action==='replace-verified'?'replaced-verified':r.action==='copy-new'?'copied-verified':'reused-verified'};
 if(start.event!=='file-start'||start.fileKey!==r.fileKey||start.path!==r.proposedPath||start.action!==r.action||event!=='file-verified'||!same(verified,expected)||!same(v,expected))throw Error('Journal file verification mismatch.');
 keys.add(r.fileKey);paths.add(r.proposedPath.toLowerCase());bytes+=r.bytes;if(r.action!=='reuse-identical')copied++;
 }
 if((result.replaced??0)!==plan.rows.filter(r=>r.action==='replace-verified').length||!Number.isSafeInteger(bytes)||bytes!==result.bytesVerified||copied!==result.copied||plan.rows.length-copied!==result.reused||plan.bytesToCopy!==plan.rows.filter(r=>r.action!=='reuse-identical').reduce((n,r)=>n+r.bytes,0))throw Error('Journal totals mismatch.');
 for(const r of plan.rows.filter(r=>r.action==='replace-verified'))await (await import('./publication.mjs')).verifyRevisionBackup(plan,r);
 return {plan,result,journalSHA256:createHash('sha256').update(raw).digest('hex')};
}
export async function verifyPermanentRecord(evidence,{libraryRoot,expectedBundlePath,catalogue,progress=()=>{}}){
 if((!eq(evidence.plan.bundlePath,expectedBundlePath)&&!(catalogue&&evidence.plan.layout&&eq(evidence.plan.layout.previousBundlePath,expectedBundlePath)&&eq(validateSingleModelLayout(libraryRoot,catalogue,evidence.plan.layout,evidence.plan.rows,evidence.plan.planHash),evidence.plan.bundlePath)))||!eq(evidence.plan.libraryRoot,libraryRoot))throw Error('Catalogue destination differs from publication.');
 for(const row of evidence.plan.rows){progress(row);const found=await inspectExistingPath(libraryRoot,parts(libraryRoot,row.proposedPath),row);if(found.status!=='identical')throw Error('Permanent verification failed: '+row.proposedPath+' ('+found.status+')');}
 return {filesVerified:evidence.result.filesVerified,bytesVerified:evidence.result.bytesVerified};
}
export async function recordPublication(receiptPath,options){
 const evidence=await readPublicationJournal(receiptPath,options);if(options.expectedJournalSHA256!==evidence.journalSHA256)throw Error('Publication journal changed after approval.');const verified=await verifyPermanentRecord(evidence,options);
 const {plan,result,journalSHA256}=evidence;const slug=new URL(plan.bundle).pathname.split('/')[2];if(!/^[a-z0-9-]+$/.test(slug))throw Error('Invalid bundle identity.');
 const root=await dirs(options.libraryRoot,['Loot Studios','_Management','Desktop Manager','Publication Records'],true);
 const recordPath=join(root,slug+'-'+basename(receiptPath,'.jsonl')+'.json');
 const record=publicationRecordBody(evidence,receiptPath,verified);
 const data=JSON.stringify(record,null,2)+'\n';let reused=false;
 try{if(await boundedFile(recordPath)!==data)throw Error('Conflicting permanent management record; no overwrite.');reused=true;}catch(e){if(e.code!=='ENOENT')throw e;const tmp=join(root,'.record-'+randomUUID()+'.tmp');const fd=await open(tmp,'wx');try{await fd.writeFile(data);await fd.sync();}finally{await fd.close();}try{await dir(root);await link(tmp,recordPath);}finally{await unlink(tmp);}if(await boundedFile(recordPath)!==data)throw Error('Saved management record verification failed.');}
 return {...verified,bundle:plan.bundle,recordPath,journalSHA256,recordSHA256:createHash('sha256').update(data).digest('hex'),recordReused:reused,managementRecordVerified:true,coverageVerified:plan.coverageVerified,bundleCompleted:false,inventoryUpdated:false,cleanupPerformed:false,status:plan.status};
}

function publicationRecordBody({plan,result,journalSHA256},receiptPath,verified){return {schemaVersion:1,supplier:'loot-studios',bundle:plan.bundle,libraryRoot:plan.libraryRoot,bundlePath:plan.bundlePath,planHash:plan.planHash,status:plan.status,coverageVerified:plan.coverageVerified,bundleCompleted:false,legacyInventoryUpdated:false,cleanupPerformed:false,publicationVerified:true,filesVerified:verified.filesVerified,bytesVerified:verified.bytesVerified,journalSHA256,receiptPath,approvedPlan:plan,publication:result};}
export async function inspectManagementRecord(recordPath,options){
 const root=await dirs(options.libraryRoot,['Loot Studios','_Management','Desktop Manager','Publication Records']);
 const a=parts(root,recordPath);if(a.length!==1||! /^[a-z0-9-]+-publication-[a-f0-9]{8}-[a-f0-9]{4}-[a-f0-9]{4}-[a-f0-9]{4}-[a-f0-9]{12}\.json$/.test(a[0]))throw Error('Select a permanent publication record.');
 const raw=await boundedFile(recordPath),record=JSON.parse(raw),evidence=await readPublicationJournal(record.receiptPath,options);
 const slug=new URL(evidence.plan.bundle).pathname.split('/')[2];if(a[0]!==slug+'-'+basename(record.receiptPath,'.jsonl')+'.json')throw Error('Management record filename mismatch.');
 const verified=await verifyPermanentRecord(evidence,options);
 if(raw!==JSON.stringify(publicationRecordBody(evidence,record.receiptPath,verified),null,2)+'\n')throw Error('Management record differs from verified publication journal.');
 return {record,recordPath,recordSHA256:createHash('sha256').update(raw).digest('hex'),...verified};
}
export async function readLegacyReconciliationInputs(libraryRoot,{hashOnly=false}={}){
 const root=await dirs(libraryRoot,['Loot Studios','_Management']);const names=['inventory.json','processing-queue.json','missing-content-register.json'];const inputs={};
 for(const name of names){const raw=await boundedFile(join(root,name));inputs[name]={sha256:createHash('sha256').update(raw).digest('hex'),...(hashOnly?{}:{document:JSON.parse(raw.replace(/^\uFEFF/,''))})};}
 return inputs;
}
