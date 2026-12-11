import {createHash} from 'node:crypto';
import {planFileDestinations} from './file-destinations.mjs';
import {auditFileDestinations,auditCandidates,alternativeRecoveryScopes} from './coverage-audit.mjs';
import {missingVariantPlan} from './variant-recovery.mjs';
const hash=p=>createHash('sha256').update(JSON.stringify(p)).digest('hex');
// Separate verified extraction roots are retained. Never flatten numbered staging names.
export async function integrateClassifications(plan,baseAudit,base,recoveredPlan,recovered,record,options={}){
 const scopeOptions={allowSelectedMissing:options.allowPartial===true,deferCandidateIds:options.deferCandidateIds??[]};
 const expected=missingVariantPlan(plan,baseAudit,scopeOptions);
 if(!expected||hash(expected)!==hash(recoveredPlan)||base.bundle!==plan.bundle||recovered.bundle!==plan.bundle||base.planHash!==hash(plan)||recovered.planHash!==hash(expected)||base.libraryRoot!==recovered.libraryRoot||base.stagingDirectory!==baseAudit.stagingDirectory||base.extractionDirectory!==baseAudit.extractionDirectory||base.stagingDirectory===recovered.stagingDirectory||base.extractionDirectory===recovered.extractionDirectory)throw Error('Incompatible base and recovery evidence.');
 const tag=(r,p,role)=>{
  if(r.coverageVerified!==false||r.publicationPerformed!==false||!Array.isArray(r.results)||r.results.length!==r.filesVerified)throw Error('Unverified classification scope.');
  const ids=new Set(p.rows.filter(x=>x.selection==='selected').map(x=>x.id)),names=new Set();
  return r.results.map(f=>{if(!ids.has(f.sourceId)||!/^\d{6}\.[a-z0-9]{1,12}$/.test(f.extractedName)||names.has(f.extractedName)||!/^[a-f0-9]{64}$/.test(f.sha256))throw Error('Invalid integrated file identity.');names.add(f.extractedName);return {...f,fileKey:role+':'+f.extractedName,sourceExtractionDirectory:r.extractionDirectory,sourceStagingDirectory:r.stagingDirectory,sourcePlanHash:r.planHash,sourceScope:role};});
 };
 const original=tag(base,plan,'base'),additional=tag(recovered,recoveredPlan,'recovery');
 const freshScopes=alternativeRecoveryScopes(plan,base);const current=missingVariantPlan(plan,{...baseAudit,coverage:{...auditCandidates(plan,base,{includeConcreteVariants:freshScopes.length>0}),alternativeRecoveryScopes:freshScopes}},scopeOptions);if(!current||hash(current)!==hash(expected))throw Error('Missing candidate scope changed during revalidation.');
 const results=[...original,...additional];
 const combined={...base,resolveRedundantMembers:true,filesVerified:results.length,classified:results.filter(r=>r.status==='classified').length,reviewCount:results.filter(r=>r.status==='review').length,excluded:results.filter(r=>r.status==='excluded').length,results,issues:[...new Set([...base.issues,...recovered.issues])]};
 const destinations=planFileDestinations(combined,record);
 const audit=await auditFileDestinations(plan,destinations,record,options);
 return {schemaVersion:1,bundle:plan.bundle,libraryRoot:base.libraryRoot,baseStagingDirectory:base.stagingDirectory,baseExtractionDirectory:base.extractionDirectory,basePlanHash:base.planHash,recoveryStagingDirectory:recovered.stagingDirectory,recoveryExtractionDirectory:recovered.extractionDirectory,recoveryPlanHash:recovered.planHash,recoveryScope:expected.recoveryScope,integratedAt:new Date().toISOString(),baseFiles:original.length,recoveredFiles:additional.length,filesVerified:results.length,planned:destinations.planned,reviewCount:destinations.reviewCount,excluded:destinations.excluded,duplicateGroups:audit.duplicateGroups,coverage:audit.coverage,destinations,audit,coverageVerified:false,publicationPerformed:false,previewOnly:true};
}
