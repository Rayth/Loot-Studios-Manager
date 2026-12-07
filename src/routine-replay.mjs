import {createHash} from 'node:crypto';
import {readFile} from 'node:fs/promises';
import {filesHash,verifiedCompletion} from './coverage-completion.mjs';
import {permanentRecoveryBaseline} from './staging-cleanup.mjs';
const hash=x=>createHash('sha256').update(JSON.stringify(x)).digest('hex');
const sha=x=>createHash('sha256').update(x).digest('hex');
const eq=(a,b)=>typeof a==='string'&&typeof b==='string'&&(process.platform==='win32'?a.toLowerCase()===b.toLowerCase():a===b);
export const replayKey=r=>'replay:'+r.sourceId+':'+r.extractedName+':'+sha(r.sourceDirectory).slice(0,16);
const identity=(a,b)=>['bytes','sha256','modelId','supplierModelId','material','scale','variant','role'].every(k=>(a[k]??null)===(b[k]??null));
export async function prepareRoutineSuccessor(prepared,baseline,options){
 const current=await permanentRecoveryBaseline(baseline.recordPath,options);if(current.recordSHA256!==baseline.recordSHA256||current.manifestSHA256!==baseline.manifestSHA256||JSON.stringify(current.managementHashes)!==JSON.stringify(baseline.managementHashes))throw Error('Routine recovery baseline changed.');
 const raw=await readFile(baseline.recordPath);if(sha(raw)!==baseline.recordSHA256)throw Error('Prior publication changed.');const old=JSON.parse(raw).approvedPlan;
 return combineRoutineSuccessor(prepared,baseline,old);
}
export function combineRoutineSuccessor(prepared,baseline,old){
 if(prepared.bundle!==baseline.bundle||old.bundle!==prepared.bundle||!eq(prepared.bundlePath,old.bundlePath)||!eq(prepared.libraryRoot,old.libraryRoot)||old.outstanding?.completion?.policy!=='routine-v2'||prepared.outstanding?.completion?.policy!=='routine-v2')throw Error('Routine recovery scope mismatch.');
 const rows=old.rows.map(r=>({...r,priorPermanent:true,action:'reuse-identical'})),seen=new Map(rows.map(r=>[r.proposedPath.toLowerCase(),r]));
 for(const r of prepared.rows){const previous=seen.get(r.proposedPath.toLowerCase());if(previous){if(!identity(r,previous)||!eq(r.proposedPath,previous.proposedPath))throw Error('Recovery would replace a verified permanent file: '+r.proposedPath);continue;}const addition={...r,fileKey:replayKey(r)};rows.push(addition);seen.set(r.proposedPath.toLowerCase(),addition);}
 const complete=prepared.coverageVerified===true;if(baseline.bundleCompleted&&!complete)throw Error('Optional recovery cannot downgrade an already completed bundle.');
 const {evidenceSHA256,...completionBody}=prepared.outstanding.completion;completionBody.filesSHA256=filesHash(rows);const completion={...completionBody,evidenceSHA256:hash(completionBody)};if(complete)verifiedCompletion(completion,prepared.bundle,prepared.planHash,rows);
 const {approvalToken,...body}=prepared;const {policyExcluded,redundantSources,...outstanding}=body.outstanding;
 // A replay uses a mixture of permanent and staged rows. Keep all participating
 // archive scopes intact; diagnostic cleanup can later remove verified duplicates.
 const retainedComparisonScopes=[...new Set([...outstanding.retainedComparisonScopes??[],...prepared.rows.map(r=>r.sourceDirectory),...(policyExcluded??[]).map(r=>r.sourceDirectory),...(redundantSources??[]).map(r=>r.sourceDirectory)])];
 const result={...body,rows,bytesToCopy:rows.filter(r=>r.action==='copy-new').reduce((n,r)=>n+r.bytes,0),incrementalPrior:{recordPath:baseline.recordPath,recordSHA256:baseline.recordSHA256,manifestSHA256:baseline.manifestSHA256,transactionId:baseline.transactionId,filesVerified:baseline.filesVerified,bytesVerified:baseline.bytesVerified},routineReplay:{previousComplete:baseline.bundleCompleted===true},...(rows.length===old.rows.length?{coverageOnly:true}:{}),outstanding:{...outstanding,completion,retainedComparisonScopes}};return {...result,approvalToken:hash(result)};
}
