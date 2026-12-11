import {createHash} from 'node:crypto';
import {isAccountedExclusion,isDuplicateExclusion} from './organisation-policy.mjs';
import {auditCandidates} from './coverage-audit.mjs';
import {nonApplicableEmptyAggregate} from './supplier-observations.mjs';
import {filesHash} from './coverage-completion.mjs';
import {catalogueAlternativeContexts} from './catalogue-coverage-scope.mjs';
import {legacyAggregateCoverage} from './legacy-aggregate-identity.mjs';
const hash=x=>createHash('sha256').update(JSON.stringify(x)).digest('hex');
const key=r=>r.fileKey??r.extractedName;
const optional=c=>['reference','supplement'].includes(c.kind);
// Routine-only policy. An alternative delivery is not an extra required file.
// All advertised individual model contexts still need verified placement evidence.
export function routineCoverage(plan,dest,review,supplementary){
 if(plan.bundle!==dest.bundle||hash(plan)!==dest.planHash||review.planHash!==dest.planHash)throw Error('Routine coverage scope mismatch.');
 const rows=dest.results.filter(r=>r.status==='classified'&&r.destinationStatus==='planned');
 const coverage=auditCandidates(plan,{...dest,results:dest.results.filter(r=>rows.includes(r)||isDuplicateExclusion(r,dest.results))},{includeConcreteVariants:true});
 const reasons=[],missingContent=[],optionalRecovery=[],sources=[];
 for(const c of coverage.rows){if(['direct-evidence','bulk-variant-present'].includes(c.status))continue;const task={id:c.id,filename:c.filename,context:c.context,reason:c.status,...(c.referenceNotFound?{referenceNotFound:c.referenceNotFound}:{})};if(optional(c.context))optionalRecovery.push(task);else missingContent.push(task);}
 const unresolved=dest.results.filter(r=>r.destinationStatus!=='planned'&&!isAccountedExclusion(r,dest.results));
 for(const r of unresolved){if(r.status==='excluded'&&r.role==='policy-excluded'&&/\.lyt$/i.test(r.originalPath))continue;const task={id:r.sourceId,filename:r.sourceFilename,originalPath:r.originalPath,bytes:r.bytes,sha256:r.sha256,reason:r.withheldReason||[...new Set([...(r.reasons??[]),...(r.destinationReasons??[])].filter(x=>x!=='File classification requires review'))].join('; ')||'Unresolved classification'};if(['reference','supplement'].includes(r.role)||['image','documentation'].includes(r.kind)||plan.rows.find(s=>s.id===r.sourceId)?.contexts.every(optional))optionalRecovery.push(task);else missingContent.push(task);}
 for(const issue of plan.issues??[]){if(/^Confirm supplementary content/.test(issue)&&supplementary?.complete&&supplementary.controlCount===0)continue;if(/^Reference image candidate unavailable:|^Supplementary viewer link|^Confirm supplementary content|^Unverified (?:reference|supplement)/i.test(issue))optionalRecovery.push({reason:issue});else if(/^No verified print archive candidate:|^Unverified |^Unclassified aggregate group:/.test(issue))missingContent.push({reason:issue});}
 if(!supplementary?.complete)optionalRecovery.push({reason:'Supplementary availability not confirmed',controls:supplementary?.unresolvedControls??[]});
 const represented=new Set(coverage.rows.filter(r=>r.context.kind==='individual').map(r=>r.context.modelId));if(plan.modelCount===0&&legacyAggregateCoverage(plan,dest)){optionalRecovery.push({reason:'Legacy aggregate-only catalogue: no separately advertised model reference image'});}else if(!plan.modelCount||represented.size!==plan.modelCount)missingContent.push({reason:'Individual model catalogue incomplete'});
 for(const source of plan.rows){
  const contexts=coverage.rows.filter(r=>r.id===source.id),required=source.contexts.some(c=>!optional(c));
  const direct=rows.filter(r=>r.sourceId===source.id&&(!required||r.role==='print'));
  if(missingContent.some(r=>r.id===source.id))continue;
  const nonApplicable=nonApplicableEmptyAggregate(plan,source,coverage.rows);if(nonApplicable){sources.push(nonApplicable);continue;}
  const redundant=dest.results.filter(r=>r.sourceId===source.id&&(!required||r.role==='print')&&isDuplicateExclusion(r,dest.results));
  // Optional assets in a printable archive cannot prove the archive delivered
  // any printable content, nor can they suppress its missing-source check.
  // Selected individual deliveries require their own direct print evidence.
  const requiredContexts=contexts.filter(r=>!optional(r.context));
  const selectedMissing=required&&source.selection==='selected'&&(!direct.length&&!redundant.length||requiredContexts.some(r=>r.status!=='direct-evidence'));
  if(selectedMissing){missingContent.push({id:source.id,filename:source.filename,reason:'Selected printable archive has no verified placement'});continue;}
  if(direct.length||redundant.length)sources.push({id:source.id,filename:source.filename,status:'verified-source',members:direct.length+redundant.length,...(!direct.length?{basis:'All printable source members are accounted for by exact verified placements'}:{})});
  else if(requiredContexts.length&&requiredContexts.every(r=>['direct-evidence','bulk-variant-present'].includes(r.status)))sources.push({id:source.id,filename:source.filename,status:'catalogue-covered',members:requiredContexts.length,contexts:requiredContexts.map(r=>({id:r.id,context:r.context,matchingFiles:r.matchingFiles}))});
  else if(required){
   const alternative=source.selection!=='selected'&&!contexts.length?catalogueAlternativeContexts(source,coverage.rows):null;
   if(alternative){
    if(alternative.some(r=>r.concreteVariant))sources.push({id:source.id,filename:source.filename,status:'alternative-not-required',members:0,contexts:alternative,basis:'Verified concrete print variants within the advertised catalogue scope; alternative archive bytes not compared.'});
    else sources.push({id:source.id,filename:source.filename,status:'alternative-not-required',members:0});
   }else missingContent.push({id:source.id,filename:source.filename,reason:source.selection==='selected'?'Selected printable archive has no verified placement':'Alternative printable archive has unverified catalogue coverage'});
  }
 }
 if(missingContent.length)reasons.push('Printable content requires recovery or classification.');
 if(!rows.some(r=>r.role==='print'))reasons.push('No verified printable content.');
 if(!review.libraryComparison?.complete||review.libraryComparison.issueCount>0||review.libraryComparison.matches?.length||review.dependencyCounts?.unverified||review.crossBundle?.candidates?.length)reasons.push('Library or dependency review outstanding.');
 const body={schemaVersion:1,policy:'routine-v2',bundle:plan.bundle,planHash:dest.planHash,filesSHA256:filesHash(rows),sourceIds:plan.rows.map(r=>r.id),sources,exceptions:[],missingContent,optionalRecovery,supplementary:supplementary??null,reasons,complete:reasons.length===0};return {...body,evidenceSHA256:hash(body)};
}
// Select only individually safe files. Retain entire staging scopes containing
// any unaccounted member (including failed deliveries); never delete a mixed archive.
export function safeRoutineSubset(dest,review,/** @type {{retainAll?:boolean,audit?:{existingDestinations?:{extractedName:string,fileKey?:string,sourceExtractionDirectory?:string,proposedPath:string,status:string}[]}|null}} */ {retainAll=false,audit=null}={}){
 const bad=new Map(review.dependencies.filter(r=>r.status!=='self-contained-by-format').map(r=>[r.fileKey,'Slicer dependency verification: '+(r.basis??'Unverified slicer format or dependencies')]));
 for(const m of review.libraryComparison?.matches??[])for(const r of m.matchingFiles??[])bad.set(r.fileKey,'Cross-bundle identical file requires review');
 if(!review.libraryComparison?.complete||review.libraryComparison.issueCount!==0) return null;
 for(const c of review.crossBundle?.candidates??[])for(const r of dest.results)if(r.modelId===c.modelId)bad.set(key(r),'Cross-bundle model identity requires review');
 for(const r of audit?.existingDestinations??[])if(!['absent','identical'].includes(r.status))bad.set(key(r),'Destination conflict: '+r.status);
 const planned=dest.results.filter(r=>r.destinationStatus==='planned'&&r.status==='classified'&&!bad.has(key(r)));
 const results=dest.results.filter(r=>planned.includes(r)||isAccountedExclusion(r,dest.results)&&(!r.duplicateOf||planned.some(p=>key(p)===r.duplicateOf)));
 if(!planned.length)return null;
 const withheld=dest.results.filter(r=>!results.includes(r)).map(r=>({...r,withheldReason:bad.get(key(r))||(r.duplicateOf?'Redundant member target withheld':null)||[...new Set([...(r.reasons??[]),...(r.destinationReasons??[])].filter(x=>x!=='File classification requires review'))].join('; ')||'Unresolved file classification'}));
 const retained=new Set(dest.retainedComparisonScopes??[]);for(const r of withheld)retained.add(r.sourceExtractionDirectory??dest.extractionDirectory);
 if(retainAll)for(const r of dest.results)retained.add(r.sourceExtractionDirectory??dest.extractionDirectory);
 return {...dest,results,filesVerified:results.length,planned:planned.length,excluded:results.length-planned.length,reviewCount:0,retainedComparisonScopes:[...retained],withheld};
}
