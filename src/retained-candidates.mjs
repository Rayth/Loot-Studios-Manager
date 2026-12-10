import {lstat,realpath,readdir,readFile,copyFile,writeFile} from 'node:fs/promises';
import {constants} from 'node:fs';
import {join,basename,dirname} from 'node:path';
import {createHash} from 'node:crypto';
import {safeTrialRoots,createTrialDirectory,stagedName} from './download-engine.mjs';
import {findRecoveryTrials,reuseVerified} from './download-recovery.mjs';
const hash=p=>createHash('sha256').update(JSON.stringify(p)).digest('hex');
const eq=(a,b)=>typeof a==='string'&&typeof b==='string'&&(process.platform==='win32'?a.toLowerCase()===b.toLowerCase():a===b);
async function checkpoint(dir,roots){
 const s=await lstat(dir);if(!s.isDirectory()||s.isSymbolicLink()||!eq(dirname(dir),roots.downloadRoot)||!eq(await realpath(dir),dir)||!/^stl-trial-[A-Za-z0-9]+$/.test(basename(dir)))throw Error('Unsafe retained trial.');
 const p=join(dir,'recovery-checkpoint.json'),st=await lstat(p);if(!st.isFile()||st.isSymbolicLink()||st.nlink!==1||st.size>16*1024*1024||!eq(await realpath(p),p))throw Error('Unsafe retained checkpoint.');
 const d=JSON.parse(await readFile(p,'utf8'));if(d.schemaVersion!==1||!eq(d.stagingDirectory,dir)||!eq(d.libraryRoot,roots.libraryRoot)||d.publicationPerformed!==false||d.coverageVerified!==false||!Array.isArray(d.results)||d.selected!==d.results.length||new Set(d.results.map(r=>r.id)).size!==d.results.length)throw Error('Invalid retained checkpoint.');return d;
}
// Use the existing verified delivery bytes, not an arbitrary filename or a
// stale signed URL. A separate targeted trial has its own checkpoint, and
// the broader diagnostic trial is preserved for later complete cleanup.
export async function stageRetainedCandidates(target,options){
 const roots=await safeTrialRoots(options.downloadRoot,options.libraryRoot),selected=target.rows.filter(r=>r.selection==='selected');if(!selected.length||new Set(selected.map(r=>r.id)).size!==selected.length)throw Error('Invalid retained recovery scope.');
 const matches=await findRecoveryTrials(roots.downloadRoot,roots.libraryRoot,target);if(matches.length>1||matches.some(r=>r.legacy))throw Error('Ambiguous targeted recovery trial.');
 if(matches.length){const prior=matches[0],cp=await checkpoint(prior.directory,roots);if(prior.verified!==selected.length)throw Error('Incomplete targeted recovery trial retained.');for(const row of selected)if(!await reuseVerified(row,cp.results.find(r=>r.id===row.id),prior.directory,options))throw Error('Targeted recovery archive unavailable.');return {directory:prior.directory,reused:true,transferred:0,copied:0};}
 const eligible=[];for(const e of await readdir(roots.downloadRoot,{withFileTypes:true})){if(!e.isDirectory()||!/^stl-trial-[A-Za-z0-9]+$/.test(e.name))continue;const dir=join(roots.downloadRoot,e.name);try{const cp=await checkpoint(dir,roots);if(cp.bundle===target.bundle)eligible.push({dir,cp});}catch{/* unrecognised or incomplete checkpoints are not adopted */}}
 const sources=[];for(const row of selected){const candidates=[];for(const {dir,cp} of eligible){const r=cp.results.find(x=>x.id===row.id&&x.filename===row.filename&&x.stagedName===stagedName(row)&&x.status==='verified-transfer');if(!r)continue;try{const v=await reuseVerified(row,r,dir,options);if(v)candidates.push({dir,record:v});}catch{/* cleaned or altered bytes cannot be reused */}}
  if(!candidates.length)throw Error('No verified retained archive: '+row.filename);if(new Set(candidates.map(c=>c.record.sha256)).size!==1)throw Error('Conflicting retained archive versions: '+row.filename);sources.push({row,...candidates[0]});}
 const directory=await createTrialDirectory(roots.downloadRoot,roots.libraryRoot),results=[];
 for(const s of sources){options.progress?.({filename:s.row.filename});await copyFile(join(s.dir,stagedName(s.row)),join(directory,stagedName(s.row)),constants.COPYFILE_EXCL);const verified=await reuseVerified(s.row,s.record,directory,options);if(!verified)throw Error('Copied retained archive failed verification.');results.push({...verified,retainedFrom:s.dir});}
 const cp={schemaVersion:1,bundle:target.bundle,startedAt:new Date().toISOString(),stagingDirectory:directory,libraryRoot:roots.libraryRoot,planHash:hash(target),selected:selected.length,coverageVerified:false,publicationPerformed:false,issues:target.issues,results};await writeFile(join(directory,'recovery-checkpoint.json'),JSON.stringify(cp,null,2)+'\n',{flag:'wx'});
 return {directory,reused:false,transferred:0,copied:results.length,sourceDirectories:[...new Set(sources.map(s=>s.dir))]};
}

// For a newly authorised routine plan with no compatible checkpoint, seed a
// separate trial with matching verified delivery identities. Never rebind an
// incompatible old report, carry failed/partial evidence over, or overwrite
// its archives. Fresh classification uses only the new plan and its contexts.
export async function seedRoutineTrial(target,options){
 const roots=await safeTrialRoots(options.downloadRoot,options.libraryRoot),selected=target.rows.filter(r=>r.selection==='selected');
 if(target.recoveryScope||target.comparisonScope||target.completionScope||target.updateScope||!selected.length||new Set(selected.map(r=>r.id)).size!==selected.length)throw Error('Invalid routine staging scope.');
 const eligible=[];const {diagnosticTrialCleaned}=await import('./diagnostic-cleanup.mjs');
 for(const e of await readdir(roots.downloadRoot,{withFileTypes:true})){
  options.guard?.();if(!e.isDirectory()||!/^stl-trial-[A-Za-z0-9]+$/.test(e.name))continue;const dir=join(roots.downloadRoot,e.name);
  try{const cp=await checkpoint(dir,roots);if(cp.bundle===target.bundle&&!(await diagnosticTrialCleaned(dir,cp)))eligible.push({dir,cp});}catch{/* Unknown or cleaned trials remain untouched. */}
 }
 const sources=[];
 for(const row of selected){options.guard?.();const candidates=[];for(const {dir,cp} of eligible){const r=cp.results.find(x=>x.id===row.id&&x.filename===row.filename&&x.stagedName===stagedName(row)&&x.status==='verified-transfer');if(!r)continue;try{options.progress?.({filename:row.filename});const v=await reuseVerified(row,r,dir,options);if(v)candidates.push({dir,record:v});}catch{/* Invalid bytes are never reused. */}}
  // If retained copies disagree, obtain the currently advertised delivery
  // instead of arbitrarily choosing an older version.
  if(candidates.length&&new Set(candidates.map(c=>c.record.sha256)).size===1)sources.push({row,...candidates[0]});
 }
 if(!sources.length)return null;
 options.guard?.();const directory=await createTrialDirectory(roots.downloadRoot,roots.libraryRoot),results=[];
 for(const s of sources){options.guard?.();options.progress?.({filename:s.row.filename});await copyFile(join(s.dir,stagedName(s.row)),join(directory,stagedName(s.row)),constants.COPYFILE_EXCL);const verified=await reuseVerified(s.row,s.record,directory,options);if(!verified)throw Error('Copied routine archive failed verification.');results.push({...verified,retainedFrom:s.dir});}
 options.guard?.();const cp={schemaVersion:1,bundle:target.bundle,startedAt:new Date().toISOString(),stagingDirectory:directory,libraryRoot:roots.libraryRoot,planHash:hash(target),selected:selected.length,coverageVerified:false,publicationPerformed:false,issues:target.issues,results};await writeFile(join(directory,'recovery-checkpoint.json'),JSON.stringify(cp,null,2)+'\n',{flag:'wx'});
 return {directory,verified:results.length,selected:selected.length,legacy:false,seeded:true};
}

// Reuse every compatible diagnostic comparison from the earlier catalogue.
// Match the actual comparison plan hash (not merely its source IDs). Preserve
// all diagnostic archives; this operation only validates them.
export async function recheckLegacyComparisons(plan,options){
 const {classificationComparisonPlan}=await import('./classification-comparison.mjs');
 const {completionComparisonPlan}=await import('./coverage-completion.mjs');
 const {findExtractionReports,classifyRecoveryTrial,extractRecoveryTrial}=await import('./download-recovery.mjs');
 const roots=await safeTrialRoots(options.downloadRoot,options.libraryRoot),members=new Map(),planHashes=[],directories=[];
 const seen=new Set();
 for(const entry of await readdir(roots.downloadRoot,{withFileTypes:true})){
  if(!entry.isDirectory()||!/^stl-trial-[A-Za-z0-9]+$/.test(entry.name))continue;
  const directory=join(roots.downloadRoot,entry.name);let cp;try{cp=await checkpoint(directory,roots);}catch{continue;}
  if(cp.bundle!==plan.bundle||!cp.results.length||cp.selected>128)continue;
  const {diagnosticTrialCleaned}=await import('./diagnostic-cleanup.mjs');if(await diagnosticTrialCleaned(directory,cp))continue;
  const ids=cp.results.map(r=>r.id).sort();let target;
  try{target=classificationComparisonPlan(plan,{bundle:plan.bundle,basePlanHash:hash(plan),candidateIds:ids,status:'ready',maxCandidates:128});}catch{continue;}
  if(hash(target)!==cp.planHash){try{target=completionComparisonPlan(plan,ids);}catch{continue;}if(hash(target)!==cp.planHash)continue;}
  if(seen.has(cp.planHash))throw Error('Multiple compatible legacy comparison trials; retain for review.');seen.add(cp.planHash);
  if(cp.results.some(r=>r.status!=='verified-transfer')){if(target.completionScope)continue;throw Error('Legacy comparison trial is incomplete; retain for review.');}
  options.guard?.();
  const found=await findExtractionReports(target,directory,options);if(found.length>1)throw Error('Multiple legacy comparison extractions; retain for review.');
  const extraction=found.length?found[0].directory:(await extractRecoveryTrial(target,directory,options)).extractionDirectory;
  const checked=await classifyRecoveryTrial(target,directory,extraction,options);options.guard?.();
  for(const m of checked.results){const k=JSON.stringify([m.sourceId,m.originalPath]),old=members.get(k);if(old&&(old.sha256!==m.sha256||old.bytes!==m.bytes))throw Error('Conflicting legacy comparison member fingerprints.');if(!old)members.set(k,m);}
  planHashes.push(cp.planHash);directories.push(extraction);
 }
 return {members:[...members.values()],planHashes,directories};
}

// Additive publication consumes the freshly verified bytes from the same
// Update click. No stale cached delivery, ambiguity or second network fetch.
export async function stageFreshComparisonCandidates(plan,ids,batches,options){
 const {completionComparisonPlan}=await import('./coverage-completion.mjs');const target=completionComparisonPlan(plan,ids),roots=await safeTrialRoots(options.downloadRoot,options.libraryRoot),sources=[];
 if(!Array.isArray(batches)||!batches.length)throw Error('Fresh model comparison evidence required.');
 for(const row of target.rows.filter(r=>r.selection==='selected')){
  const found=batches.filter(b=>Array.isArray(b.ids)&&b.ids.includes(row.id));if(found.length!==1)throw Error('Missing or ambiguous fresh update source.');const batch=found[0],dir=batch.stagingDirectory,cp=await checkpoint(dir,roots),batchPlan=completionComparisonPlan(plan,batch.ids);
  if(cp.bundle!==plan.bundle||cp.planHash!==hash(batchPlan)||cp.selected!==batch.ids.length||cp.results.some(r=>!batch.ids.includes(r.id)))throw Error('Fresh comparison checkpoint mismatch.');options.guard?.();const record=await reuseVerified(row,cp.results.find(r=>r.id===row.id),dir,options);if(!record)throw Error('Fresh update archive is not verified.');sources.push({row,dir,record});
 }
 const shared=sources[0].dir;if(sources.every(s=>s.dir===shared)&&hash(target)===(await checkpoint(shared,roots)).planHash)return {directory:shared,reused:true,transferred:0,copied:0,results:sources.map(s=>s.record)};
 const directory=await createTrialDirectory(roots.downloadRoot,roots.libraryRoot),results=[];for(const s of sources){options.guard?.();await copyFile(join(s.dir,stagedName(s.row)),join(directory,stagedName(s.row)),constants.COPYFILE_EXCL);const verified=await reuseVerified(s.row,s.record,directory,options);if(!verified)throw Error('Copied fresh update archive failed verification.');results.push({...verified,retainedFrom:s.dir});}
 const cp={schemaVersion:1,bundle:target.bundle,startedAt:new Date().toISOString(),stagingDirectory:directory,libraryRoot:roots.libraryRoot,planHash:hash(target),selected:ids.length,coverageVerified:false,publicationPerformed:false,issues:target.issues,results};await writeFile(join(directory,'recovery-checkpoint.json'),JSON.stringify(cp,null,2)+'\n',{flag:'wx'});return {directory,reused:false,transferred:0,copied:results.length,results};
}
