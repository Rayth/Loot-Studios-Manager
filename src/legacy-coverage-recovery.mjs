import {resolveNoExistingMatch} from './cross-bundle-policy.mjs';
import {createHash} from 'node:crypto';
import {readFile,mkdtemp} from 'node:fs/promises';
import {join} from 'node:path';
import {auditCandidates} from './coverage-audit.mjs';
import {coverageReferenceEvidence} from './reference-defer.mjs';
import {assessCompletion,verifiedCompletion,filesHash,completionTargets} from './coverage-completion.mjs';
import {permanentRecoveryBaseline} from './staging-cleanup.mjs';
import {createTrialDirectory} from './download-engine.mjs';
import {compareLibraryFiles} from './final-content-review.mjs';
const hash=x=>createHash('sha256').update(JSON.stringify(x)).digest('hex');
const same=(a,b)=>JSON.stringify(a)===JSON.stringify(b);
// Older desktop publications were intentionally partial, even where all
// catalogue variants were already present. Reassess, never simply relabel.
export function legacyCoverageAssessment(plan,baseline,supplementary,libraryComparison,comparison={members:[],planHashes:[],directories:[]}){
 const blocked=reason=>({eligible:false,reasons:[reason],completion:null});
 if(!baseline.recoveryBaselineVerified||baseline.bundleCompleted||baseline.bundle!==plan.bundle||baseline.planHash!==hash(plan))return blocked('Prior catalogue differs from the current catalogue or permanent baseline is not verified.');
 const prior=baseline.outstanding;if(prior?.completion)return blocked('Prior completion audit exists; use targeted missing-content recovery.');
 if(!Array.isArray(prior?.coverage?.rows)||!Array.isArray(prior.coverage.untestedAlternatives)||!Array.isArray(prior.dependencies)||!prior.crossBundle||!Array.isArray(baseline.files)||baseline.files.length!==baseline.filesVerified)return blocked('Incomplete prior publication evidence.');
 const crossBundle=resolveNoExistingMatch(prior.crossBundle,libraryComparison);
 if(crossBundle.candidates?.length||crossBundle.required&&!crossBundle.complete)return blocked('Cross-bundle supplier identity review remains outstanding.');
 if(!Array.isArray(comparison.members)||!Array.isArray(comparison.planHashes)||!Array.isArray(comparison.directories))return blocked('Invalid retained comparison evidence.');
 const requiredHashes=[...new Set(baseline.files.map(r=>r.classificationComparisonEvidence?.comparisonPlanHash).filter(Boolean))];
 if(requiredHashes.some(h=>!comparison.planHashes.includes(h)))return blocked('Prior classification comparison has not been reverified.');
 if((prior.retainedComparisonScopes??[]).some(p=>!comparison.directories.includes(p)))return blocked('Prior retained comparison scope has not been reverified.');
 const byId=new Map(plan.rows.map(r=>[r.id,r]));
 const rows=baseline.files.map(r=>({...r,sourceFilename:byId.get(r.sourceId)?.filename,proposedPath:r.path,status:'classified',destinationStatus:'planned'}));
 if(!rows.length||rows.some(r=>!byId.has(r.sourceId)||!r.path)||new Set(rows.map(r=>r.path.toLowerCase())).size!==rows.length)return blocked('Prior source or destination identity unresolved.');
 const coverage=auditCandidates(plan,{bundle:plan.bundle,results:rows});
 const oldCoverage=prior.coverage.rows;
 if(coverage.rows.length!==oldCoverage.length||coverage.rows.some(r=>oldCoverage.filter(x=>x.id===r.id&&x.filename===r.filename&&same(x.context,r.context)).length!==1))return blocked('Prior coverage contexts differ from the current catalogue.');
 for(const r of coverage.rows){const old=oldCoverage.find(x=>x.id===r.id&&same(x.context,r.context));if(r.status==='missing-or-unclassified'&&coverageReferenceEvidence(old))r.referenceNotFound=old.referenceNotFound;}
 // Prior publication permitted only resolved slicer dependencies; verify the
 // recorded dependency fingerprints, rather than declaring them tested anew.
 const dependencyRows=rows.filter(r=>/\.(lys|chitubox|chituboxpro|cbddlp|3mf)$/i.test(r.originalPath));
 if(prior.dependencies.some(d=>d.status!=='self-contained-by-format'||!rows.some(r=>r.fileKey===d.fileKey&&r.sha256===d.sha256&&r.path===d.proposedPath))||dependencyRows.some(r=>!prior.dependencies.some(d=>d.fileKey===r.fileKey&&d.sha256===r.sha256&&d.proposedPath===r.path)))return blocked('Prior slicer dependency proof is incomplete.');
 const dest={bundle:plan.bundle,planHash:baseline.planHash,results:rows,filesVerified:rows.length,planned:rows.length,reviewCount:0,excluded:0};
 const review={bundle:plan.bundle,planHash:baseline.planHash,coverage,libraryComparison,dependencyCounts:{unverified:0},crossBundle};
 const completion=assessCompletion(plan,dest,review,supplementary,comparison.members);
 return {eligible:completion.complete,reasons:completion.reasons,completion,coverage,crossBundle,retainedComparisonDirectories:comparison.directories};
}
export async function prepareCoverageOnlyPublication(plan,baseline,supplementary,comparison,options){
 const current=await permanentRecoveryBaseline(baseline.recordPath,options);
 if(current.recordSHA256!==baseline.recordSHA256||current.manifestSHA256!==baseline.manifestSHA256||!same(current.managementHashes,baseline.managementHashes))throw Error('Permanent baseline changed.');
 const raw=await readFile(baseline.recordPath);if(createHash('sha256').update(raw).digest('hex')!==baseline.recordSHA256)throw Error('Prior publication changed.');
 const old=JSON.parse(raw.toString('utf8')).approvedPlan;
 if(!same(old.outstanding,baseline.outstanding)||old.rows.length!==baseline.filesVerified||filesHash(old.rows)!==filesHash(current.files))throw Error('Prior publication placements changed.');
 const libraryComparison=await (options.scan??compareLibraryFiles)(join(options.libraryRoot,'Loot Studios'),current.files,{exclude:[current.bundlePath],progress:options.progress});
 const assessment=legacyCoverageAssessment(plan,current,supplementary,libraryComparison,comparison);
 if(!assessment.eligible)return {assessment,publicationPlan:null};
 const rows=old.rows.map(r=>({...r,action:'reuse-identical',priorPermanent:true}));
 verifiedCompletion(assessment.completion,plan.bundle,baseline.planHash,rows);
 const stagingDirectory=await createTrialDirectory(options.downloadRoot,options.libraryRoot),extractionDirectory=await mkdtemp(join(stagingDirectory,'extracted-'));
 const {policyExcluded,redundantSources,retainedComparisonScopes,...outstanding}=old.outstanding;
 const retained=[...new Set([...(retainedComparisonScopes??[]),...assessment.retainedComparisonDirectories])];
 const prior={recordPath:baseline.recordPath,recordSHA256:baseline.recordSHA256,manifestSHA256:baseline.manifestSHA256,transactionId:baseline.transactionId,filesVerified:baseline.filesVerified,bytesVerified:baseline.bytesVerified};
 const body={schemaVersion:1,bundle:plan.bundle,planHash:baseline.planHash,libraryRoot:baseline.libraryRoot,downloadRoot:options.downloadRoot,bundlePath:baseline.bundlePath,supplierCatalogueSnapshot:plan,...(old.layout?{layout:old.layout}:{}),incrementalPrior:prior,coverageOnly:true,stagingDirectory,extractionDirectory,rows,bytesToCopy:0,coverageVerified:true,publicationPerformed:false,inventoryUpdated:false,cleanupPerformed:false,status:'organised-coverage-verified',outstanding:{...outstanding,crossBundle:assessment.crossBundle,coverage:assessment.coverage,...(retained.length?{retainedComparisonScopes:retained}:{}),completion:assessment.completion}};
 return {assessment,publicationPlan:{...body,approvalToken:hash(body)}};
}

// Only archive scopes not already accounted for by classified permanent files
// or retained comparison members may be selected for additional transfer.
export function legacyCompletionTargets(plan,baseline,comparison={members:[]}){
 if(!baseline.recoveryBaselineVerified||baseline.bundleCompleted||baseline.bundle!==plan.bundle||baseline.planHash!==hash(plan)||baseline.files.length!==baseline.filesVerified)throw Error('Verified unchanged permanent baseline required.');
 const byId=new Map(plan.rows.map(r=>[r.id,r]));
 const results=baseline.files.map(r=>({...r,sourceFilename:byId.get(r.sourceId)?.filename,proposedPath:r.path,status:'classified',destinationStatus:'planned'}));
 if(!results.length||results.some(r=>!byId.has(r.sourceId)))throw Error('Prior source identity unresolved.');
 return completionTargets(plan,{bundle:plan.bundle,planHash:baseline.planHash,results},comparison.members);
}
