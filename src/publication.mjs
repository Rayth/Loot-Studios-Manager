import {verifiedCompletion} from './coverage-completion.mjs';
import {fullyAccounted,isMetadataExclusion,isDuplicateExclusion,accountedSourceRows} from './organisation-policy.mjs';
import {blockingMissingCoverage} from './reference-defer.mjs';
import {lstat,realpath,mkdir,open,copyFile,statfs} from 'node:fs/promises';
import {constants} from 'node:fs';
import {join,dirname,relative,isAbsolute,sep,basename} from 'node:path';
import {createHash,randomUUID} from 'node:crypto';
import {fingerprint} from './archive-extraction.mjs';
import {inspectExistingPath} from './coverage-audit.mjs';
const categories=new Set(['Fantasy','Sci-Fi','Freebies','Loot Rewards','Bonus Bundles','Welcome Packs','Special Projects']);
const equal=(a,b)=>process.platform==='win32'?a.toLowerCase()===b.toLowerCase():a===b;
const hash=x=>createHash('sha256').update(JSON.stringify(x)).digest('hex');
const safeSegment=s=>!!s&&s!=='.'&&s!=='..'&&!/[\\/:<>"|?*\x00-\x1f]/.test(s)&&!/[ .]$/.test(s)&&!/^(con|prn|aux|nul|com[1-9]|lpt[1-9])(?:\.|$)/i.test(s);
function segments(root,p){if(typeof p!=='string'||!isAbsolute(p)||!isAbsolute(root))throw Error('Absolute path required.');const r=relative(root,p),parts=r.split(sep);if(isAbsolute(r)||!parts.every(safeSegment)||!equal(join(root,...parts),p))throw Error('Unsafe or noncanonical path.');return parts;}
async function directory(p){const s=await lstat(p);if(!s.isDirectory()||s.isSymbolicLink()||!equal(await realpath(p),p))throw Error('Unsafe directory: '+p);}
async function parents(root,parts,create=false){await directory(root);let p=root;for(const s of parts){p=join(p,s);try{await directory(p);}catch(e){if(e.code!=='ENOENT')throw e;if(!create)throw e;try{await mkdir(p);}catch(e){if(e.code!=='EEXIST')throw e;}await directory(p);}}return p;}
function sourceParts(downloadRoot,dir){const parts=segments(downloadRoot,dir);if(parts.length!==2||!/^stl-trial-[A-Za-z0-9]+$/.test(parts[0])||!/^extracted-[A-Za-z0-9]+$/.test(parts[1]))throw Error('Source outside verified staging scope.');return parts;}
async function verifySource(downloadRoot,r){const p=await parents(downloadRoot,sourceParts(downloadRoot,r.sourceDirectory));const actual=await fingerprint(join(p,r.extractedName));if(actual.bytes!==r.bytes||actual.sha256!==r.sha256)throw Error('Source fingerprint changed: '+r.extractedName);}
async function checkSpace(root,bytes){const s=await statfs(root,{bigint:true});if(s.bavail*s.bsize<BigInt(bytes)+1024n**3n)throw Error('Insufficient publication disk space (1 GiB reserve).');}
// Build a read-only copy plan from freshly regenerated classification and final review, never renderer-supplied paths.
export async function preparePublication(report,review,{libraryRoot,downloadRoot,space=checkSpace}={}){
 if(!report||!review||report.bundle!==review.bundle||report.planHash!==review.planHash||!equal(report.libraryRoot,libraryRoot)||!equal(review.libraryRoot,libraryRoot)||report.extractionDirectory!==review.extractionDirectory||report.stagingDirectory!==review.stagingDirectory||report.publicationPerformed!==false||review.publicationPerformed!==false||report.coverageVerified!==false||review.coverageVerified!==false)throw Error('Incompatible publication evidence.');
 if(!fullyAccounted(report)||review.planned!==report.planned||review.filesVerified!==report.filesVerified||review.reviewCount!==0||!report.planned)throw Error('Publication trial requires all files planned and classified.');
 if(!review.libraryComparison?.complete||review.libraryComparison.issueCount!==0||review.libraryComparison.matches.length||review.crossBundle?.candidates?.length||review.dependencyCounts?.unverified!==0||review.coverage?.fallbackCandidates?.length||blockingMissingCoverage(review.coverage)||review.coverage?.counts?.['downloaded-needs-review'])throw Error('Unresolved file, scan, duplicate or recovery issue blocks publication.');
 const bundleParts=segments(libraryRoot,report.bundlePath);if(bundleParts[0]!=='Loot Studios'||!categories.has(bundleParts[1])||bundleParts.length<3)throw Error('Unsafe supplier bundle destination.');
 await directory(libraryRoot);await directory(downloadRoot);const within=(root,p)=>{const r=relative(root,p);return !r||(!isAbsolute(r)&&r.split(sep).every(safeSegment));};if(within(downloadRoot,libraryRoot)||within(join(libraryRoot,'Loot Studios'),downloadRoot))throw Error('Unsafe storage scope.');
 const baseParts=sourceParts(downloadRoot,report.extractionDirectory);if(!equal(dirname(report.extractionDirectory),report.stagingDirectory))throw Error('Invalid base staging scope.');await parents(downloadRoot,baseParts);
 const seen=new Set(),keys=new Set(),rows=[],policyExcluded=[],redundantSources=[];
 for(const r of report.results){
  if(isMetadataExclusion(r)){const key=r.fileKey??r.extractedName,sourceDirectory=r.sourceExtractionDirectory??report.extractionDirectory;if(keys.has(key)||!/^[a-f0-9]{24}$/.test(r.sourceId)||!/^[a-f0-9]{64}$/.test(r.sourceSHA256)||!/^[a-f0-9]{64}$/.test(r.sha256)||!Number.isSafeInteger(r.bytes)||r.bytes<1||!/^\d{6}\.db$/.test(r.extractedName)||![r.extractedName,'base:'+r.extractedName,'recovery:'+r.extractedName].includes(key)||((key.startsWith('recovery:'))===equal(sourceDirectory,report.extractionDirectory)))throw Error('Invalid excluded metadata identity.');keys.add(key);const e={fileKey:key,sourceDirectory,extractedName:r.extractedName,sourceId:r.sourceId,sourceSHA256:r.sourceSHA256,originalPath:r.originalPath,bytes:r.bytes,sha256:r.sha256,role:'windows-metadata'};await verifySource(downloadRoot,e);policyExcluded.push(e);continue;}
  if(isDuplicateExclusion(r,report.results)){
   const key=r.fileKey??r.extractedName,sourceDirectory=r.sourceExtractionDirectory??report.extractionDirectory;
   if(keys.has(key)||![r.extractedName,'base:'+r.extractedName,'recovery:'+r.extractedName].includes(key)||((key.startsWith('recovery:'))===equal(sourceDirectory,report.extractionDirectory)))throw Error('Invalid redundant source identity.');keys.add(key);
   const e={fileKey:key,sourceDirectory,extractedName:r.extractedName,sourceId:r.sourceId,sourceSHA256:r.sourceSHA256,originalPath:r.originalPath,bytes:r.bytes,sha256:r.sha256,role:r.role,modelId:r.modelId,model:r.model,group:r.group,material:r.material,scale:r.scale,variant:r.variant,...(r.supplierModelId?{supplierModelId:r.supplierModelId}:{}),...(r.modelVariation?{modelVariation:r.modelVariation}:{}),proposedPath:r.proposedPath,duplicateOf:r.duplicateOf};await verifySource(downloadRoot,e);redundantSources.push(e);continue;
  }
  if(r.destinationStatus!=='planned'||r.status!=='classified'||!/^\d{6}\.[a-z0-9]{1,12}$/.test(r.extractedName)||!Number.isSafeInteger(r.bytes)||r.bytes<1||!/^[a-f0-9]{64}$/.test(r.sha256))throw Error('Invalid planned file.');
  const targetParts=segments(libraryRoot,r.proposedPath);if(targetParts.length<=bundleParts.length||!bundleParts.every((s,i)=>equal(s,targetParts[i]))||r.proposedPath.length>247||basename(r.proposedPath)!==r.finalName)throw Error('File outside planned bundle destination.');
  const key=r.fileKey??r.extractedName,sourceDirectory=r.sourceExtractionDirectory??report.extractionDirectory;
  if(keys.has(key)||seen.has(r.proposedPath.toLowerCase()))throw Error('Duplicate planned identity or destination.');keys.add(key);seen.add(r.proposedPath.toLowerCase());
  if(r.sourceScope==='recovery'){if(key!=='recovery:'+r.extractedName||equal(sourceDirectory,report.extractionDirectory)||!equal(dirname(sourceDirectory),r.sourceStagingDirectory))throw Error('Invalid recovered source identity.');}
  else if(!equal(sourceDirectory,report.extractionDirectory)||r.sourceScope==='base'&&key!=='base:'+r.extractedName)throw Error('Invalid base source identity.');
  const deps=review.dependencies.filter(d=>d.fileKey===key);if(r.publicationChecks?.length&&(deps.length!==1||deps[0].sha256!==r.sha256||deps[0].proposedPath!==r.proposedPath||deps[0].status!=='self-contained-by-format'))throw Error('Slicer dependencies unresolved.');
  const row={fileKey:key,extractedName:r.extractedName,sourceDirectory,originalPath:r.originalPath,sourceId:r.sourceId,sourceSHA256:r.sourceSHA256,modelId:r.modelId,model:r.model,group:r.group,...(r.supplierModelId?{supplierModelId:r.supplierModelId}:{}),...(r.modelVariation?{modelVariation:r.modelVariation}:{}),...(r.referenceModelIds?{referenceModelIds:r.referenceModelIds}:{}),...(r.classificationComparisonEvidence?{classificationComparisonEvidence:r.classificationComparisonEvidence}:{}),...(r.sharedVariationEvidence?{sharedVariationEvidence:r.sharedVariationEvidence}:{}),material:r.material,scale:r.scale,variant:r.variant,role:r.role,proposedPath:r.proposedPath,targetParts,bytes:r.bytes,sha256:r.sha256};
  await verifySource(downloadRoot,row);const existing=await inspectExistingPath(libraryRoot,targetParts,row);if(!['absent','identical'].includes(existing.status))throw Error('Destination conflict: '+r.proposedPath);rows.push({...row,action:existing.status==='identical'?'reuse-identical':'copy-new'});
 }
 const bytes=rows.reduce((n,r)=>n+(r.action==='copy-new'?r.bytes:0),0);if(!Number.isSafeInteger(bytes))throw Error('Invalid publication size.');await space(libraryRoot,bytes);
 const complete=verifiedCompletion(review.completion,report.bundle,report.planHash,rows);
 const plan={schemaVersion:1,bundle:report.bundle,planHash:report.planHash,libraryRoot,downloadRoot,bundlePath:report.bundlePath,stagingDirectory:report.stagingDirectory,extractionDirectory:report.extractionDirectory,rows,bytesToCopy:bytes,coverageVerified:complete,publicationPerformed:false,inventoryUpdated:false,cleanupPerformed:false,status:complete?'organised-coverage-verified':'organised-pending-coverage',outstanding:{coverage:review.coverage,crossBundle:review.crossBundle,issues:review.issues,dependencies:review.dependencies,duplicateGroups:review.duplicateGroups,...(review.completion?{completion:review.completion}:{}),...(policyExcluded.length?{policyExcluded}:{}),...(redundantSources.length?{redundantSources}:{})}};
 accountedSourceRows(plan);return {...plan,approvalToken:hash(plan)};
}
// Explicitly approved trial only. Journal is synced before and after each copy.
// Failures retain all staged data and any already-created files; never overwrite.
export async function publishVerified(plan,approvalToken,{space=checkSpace,progress=()=>{}}={}){
 const {approvalToken:token,...body}=plan;if(token!==approvalToken||hash(body)!==token||plan.publicationPerformed!==false||plan.coverageVerified!==verifiedCompletion(plan.outstanding?.completion,plan.bundle,plan.planHash,plan.rows))throw Error('Publication plan approval mismatch.');
 const {libraryRoot,downloadRoot}=plan;await directory(libraryRoot);await directory(downloadRoot);await parents(downloadRoot,sourceParts(downloadRoot,plan.extractionDirectory));
 for(const r of accountedSourceRows(plan).filter(r=>!plan.rows.includes(r)))await verifySource(downloadRoot,r);
 for(const r of plan.rows){await verifySource(downloadRoot,r);const e=await inspectExistingPath(libraryRoot,r.targetParts,r);if(e.status!==(r.action==='copy-new'?'absent':'identical'))throw Error('Destination changed after approval: '+r.proposedPath);}
 await space(libraryRoot,plan.bytesToCopy);
 const receiptPath=join(plan.extractionDirectory,'publication-'+randomUUID()+'.jsonl');const journal=await open(receiptPath,'wx');const append=async record=>{await journal.writeFile(JSON.stringify(record)+'\n');await journal.sync();};const results=[];
 try{await append({event:'approved-plan',at:new Date().toISOString(),plan});
 for(const r of plan.rows){progress(r);await verifySource(downloadRoot,r);const dest=join(libraryRoot,...r.targetParts);if(!equal(dest,r.proposedPath))throw Error('Invalid destination.');const current=await inspectExistingPath(libraryRoot,r.targetParts,r);if(current.status!==(r.action==='copy-new'?'absent':'identical'))throw Error('Destination changed during publication: '+dest);
  await append({event:'file-start',fileKey:r.fileKey,path:dest,action:r.action});
  if(r.action==='copy-new'){await parents(libraryRoot,r.targetParts.slice(0,-1),true);await copyFile(join(r.sourceDirectory,r.extractedName),dest,constants.COPYFILE_EXCL);const fd=await open(dest,'r+');try{await fd.sync();}finally{await fd.close();}}
  const actual=await fingerprint(dest);if(actual.bytes!==r.bytes||actual.sha256!==r.sha256)throw Error('Published file verification failed: '+dest);await verifySource(downloadRoot,r);
  const row={fileKey:r.fileKey,originalPath:r.originalPath,sourceDirectory:r.sourceDirectory,extractedName:r.extractedName,proposedPath:dest,bytes:actual.bytes,sha256:actual.sha256,status:r.action==='copy-new'?'copied-verified':'reused-verified'};results.push(row);await append({event:'file-verified',...row});
 }
 // Final whole-plan recheck before success.
 for(const r of plan.rows){const e=await inspectExistingPath(libraryRoot,r.targetParts,r);if(e.status!=='identical')throw Error('Final publication verification failed: '+r.proposedPath);}
 const result={schemaVersion:1,bundle:plan.bundle,libraryRoot,bundlePath:plan.bundlePath,planHash:plan.planHash,approvalToken:token,receiptPath,finishedAt:new Date().toISOString(),filesVerified:results.length,copied:results.filter(r=>r.status==='copied-verified').length,reused:results.filter(r=>r.status==='reused-verified').length,bytesVerified:results.reduce((n,r)=>n+r.bytes,0),results,publicationPerformed:true,publicationVerified:true,coverageVerified:plan.coverageVerified,bundleCompleted:false,inventoryUpdated:false,cleanupPerformed:false,status:plan.status,outstanding:plan.outstanding};await append({event:'publication-verified',result});return result;
 }catch(e){await append({event:'publication-stopped',reason:e.message,filesVerified:results.length,coverageVerified:false,inventoryUpdated:false,cleanupPerformed:false}).catch(()=>{});throw Error('Publication stopped; existing files and staging retained. Receipt: '+receiptPath+' — '+e.message);}finally{await journal.close();}
}
