import {createHash} from 'node:crypto';
import {aliasKey,deliveryAlias,memberLabel,prefixLength,officialAliases} from './model-aliases.mjs';
import {memberKind} from './archive-inspection.mjs';
const hash=p=>createHash('sha256').update(JSON.stringify(p)).digest('hex');
const stem=p=>p.replace(/\.[^.]+$/,'');
const leaf=p=>p.split('/').at(-1);
const scaleLabels=p=>[...String(p).matchAll(/\d+\s*mm/gi)].map(m=>`${parseInt(m[0])} mm`);
const printKind=k=>['printable','Lychee','Chitubox'].includes(k);
const isArchive=r=>/\.(zip|7z|rar)$/i.test(r.filename);
const individual=r=>r.contexts.filter(c=>c.kind==='individual'&&c.modelId&&c.model);
const fileKey=r=>JSON.stringify([r.sourceId,r.originalPath]);
const fp=r=>`${r.bytes}:${r.sha256}`;
const validFingerprint=r=>Number.isSafeInteger(r.bytes)&&r.bytes>0&&/^[a-f0-9]{64}$/.test(r.sha256??'');
// This stage collects evidence only. An individual URL can itself be mislabeled.
// Never promote a guessed identity, discard a member or allow publication here.
export function classificationComparisonScope(plan,report,{maxCandidates=64}={}){
 if(!report||report.bundle!==plan.bundle||report.planHash!==hash(plan)||report.coverageVerified!==false||report.publicationPerformed!==false||!Array.isArray(report.results)||report.results.length!==report.filesVerified)throw Error('Classification comparison requires freshly verified base evidence.');
 const byId=new Map(plan.rows.map(r=>[r.id,r]));if(byId.size!==plan.rows.length)throw Error('Duplicate supplier candidate identity.');
 const rows=[];const ids=new Set();
 for(const f of report.results.filter(r=>r.destinationStatus==='review'&&printKind(memberKind(r.originalPath)))){
  const source=byId.get(f.sourceId);if(!source||source.selection!=='selected'||!validFingerprint(f))throw Error('Unverified comparison source.');
  const allowed=new Set(source.proposedCoverage??[]);const pool=plan.rows.filter(r=>isArchive(r)&&individual(r).length&&(allowed.has(r.id)||r.id===source.id));
  const folders=new Set(f.originalPath.split('/').slice(0,-1).map(aliasKey));
  const exact=pool.filter(r=>folders.has(aliasKey(stem(r.filename))));
  // A null-scale individual archive can be selected separately even when its
  // identical member also occurs in a bulk archive. Include only exact
  // delivery-folder matches to already verified selected sources.
  if(!exact.length)for(const r of plan.rows)if(r.selection==='selected'&&isArchive(r)&&individual(r).length&&folders.has(aliasKey(stem(r.filename)))&&source.contexts.some(c=>c.kind==='bundle-archive'||c.kind==='category-archive')&&individual(r).every(c=>source.contexts.every(s=>(!s.material||s.material===c.material)&&(!s.group||s.group===c.group))))exact.push(r);
  const scales=new Set([...scaleLabels(f.originalPath),...source.contexts.map(c=>c.scale).filter(Boolean)]);
  const conflictScale=f.reasons?.includes('Scale absent or conflicting')&&scales.size>1;
  const conflictVariant=f.reasons?.includes('Conflicting support labels in archive path')||f.reasons?.includes('Print variant conflicts with delivery context');
  let candidates=exact;
  if(!exact.length||conflictScale||conflictVariant){
   const exactAliases=new Set(exact.map(r=>aliasKey(deliveryAlias(r.filename))));
   const label=memberLabel(leaf(f.originalPath));
   const exactVariants=new Set(exact.flatMap(r=>individual(r).map(c=>c.variant)));
   // For scale conflicts, deliberately include the counterpart from the other
   // labelled scale, even when it is proposed under a different bulk archive.
   const expanded=conflictScale?plan.rows.filter(r=>isArchive(r)&&individual(r).length):pool;
   const more=expanded.filter(r=>individual(r).some(c=>(!scales.size||scales.has(c.scale))&&(!f.modelId||f.modelId===c.modelId)&&(!exactVariants.size||conflictVariant||exactVariants.has(c.variant))&&(exactAliases.has(aliasKey(deliveryAlias(r.filename)))||prefixLength(label,officialAliases(c,plan))>0)&&(!conflictVariant||c.variant!=='Lychee'&&c.variant!=='Chitubox')));
   candidates=[...new Map([...exact,...more].map(r=>[r.id,r])).values()];
  }
  const candidateIds=candidates.map(r=>r.id).sort();for(const id of candidateIds)if(byId.get(id).selection!=='selected')ids.add(id);
  rows.push({sourceId:f.sourceId,originalPath:f.originalPath,bytes:f.bytes,sha256:f.sha256,reasons:f.reasons??[],candidateIds});
 }
 const candidateIds=[...ids].sort();
 if(!Number.isSafeInteger(maxCandidates)||maxCandidates<1||maxCandidates>128)throw Error('Invalid comparison candidate limit.');
 return {schemaVersion:1,bundle:plan.bundle,basePlanHash:hash(plan),rows,candidateIds,status:candidateIds.length>maxCandidates?'scope-too-large':candidateIds.length?'ready':'no-additional-candidates',maxCandidates};
}
export function classificationComparisonPlan(plan,scope){
 if(scope.bundle!==plan.bundle||scope.basePlanHash!==hash(plan)||scope.status!=='ready'||!scope.candidateIds.length||scope.candidateIds.length>scope.maxCandidates)throw Error('Invalid comparison scope.');
 const target=new Set(scope.candidateIds);const rows=plan.rows.map(r=>({...r,selection:target.has(r.id)?'selected':'alternative'}));
 if(target.size!==scope.candidateIds.length||rows.filter(r=>r.selection==='selected').length!==target.size||plan.rows.some(r=>target.has(r.id)&&(r.selection==='selected'||!isArchive(r)||!individual(r).length)))throw Error('Comparison requires distinct individual archive candidates.');
 return {...plan,rows,counts:{candidates:rows.length,selected:target.size,fallback:0,alternative:rows.length-target.size},comparisonScope:{basePlanHash:scope.basePlanHash,candidateIds:scope.candidateIds},issues:[...plan.issues,'Classification comparison only; no publication or removal authorised.']};
}
export function compareClassificationMembers(plan,base,scope,comparisonPlan,comparison){
 const fresh=classificationComparisonScope(plan,base,{maxCandidates:scope.maxCandidates});
 if(JSON.stringify(fresh)!==JSON.stringify(scope))throw Error('Incompatible verified comparison evidence.');
 const baseOnly=scope.status==='no-additional-candidates'&&!scope.candidateIds.length&&comparisonPlan==null&&comparison==null;
 if(baseOnly)comparison={results:[],stagingDirectory:null,extractionDirectory:null};
 else if(hash(classificationComparisonPlan(plan,fresh))!==hash(comparisonPlan)||comparison.bundle!==plan.bundle||comparison.planHash!==hash(comparisonPlan)||comparison.coverageVerified!==false||comparison.publicationPerformed!==false||comparison.libraryRoot!==base.libraryRoot||comparison.stagingDirectory===base.stagingDirectory||!Array.isArray(comparison.results)||comparison.results.length!==comparison.filesVerified)throw Error('Incompatible verified comparison evidence.');
 const ids=new Set(scope.candidateIds),byId=new Map(plan.rows.map(r=>[r.id,r]));const seen=new Set();
 for(const r of comparison.results){const key=fileKey(r);if(!ids.has(r.sourceId)||!validFingerprint(r)||seen.has(key))throw Error('Invalid comparison member identity.');seen.add(key);}
 for(const id of ids)if(!comparison.results.some(r=>r.sourceId===id))throw Error('Comparison archive has no verified members.');
 const sources=[...base.results.filter(r=>individual(byId.get(r.sourceId)??{contexts:[]}).length),...comparison.results];
 const rows=scope.rows.map(f=>{const matches=sources.filter(r=>f.candidateIds.includes(r.sourceId)&&fp(r)===fp(f)&&memberKind(r.originalPath)===memberKind(f.originalPath)).map(r=>({sourceId:r.sourceId,filename:byId.get(r.sourceId).filename,originalPath:r.originalPath,contexts:individual(byId.get(r.sourceId)),bytes:r.bytes,sha256:r.sha256}));const modelIds=[...new Set(matches.flatMap(m=>m.contexts.map(c=>c.modelId)))];return {...f,matches,matchingModelIds:modelIds,status:matches.length===0?'no-exact-match':modelIds.length>1?'multiple-model-matches':'single-model-match-review-required'};});
 const archives=scope.candidateIds.map(id=>{const members=comparison.results.filter(r=>r.sourceId===id);const hashes=members.map(fp).sort();return {id,filename:byId.get(id).filename,contexts:individual(byId.get(id)),members:members.length,bytes:members.reduce((n,r)=>n+r.bytes,0),memberSetSHA256:hash(hashes),memberEvidence:members.map(r=>({originalPath:r.originalPath,bytes:r.bytes,sha256:r.sha256,kind:r.kind,classificationStatus:r.status,reasons:r.reasons}))};});
 const equivalentArchives=[];for(let i=0;i<archives.length;i++)for(let j=i+1;j<archives.length;j++)if(archives[i].memberSetSHA256===archives[j].memberSetSHA256)equivalentArchives.push({candidateIds:[archives[i].id,archives[j].id],memberSetSHA256:archives[i].memberSetSHA256});
 return {schemaVersion:1,bundle:plan.bundle,basePlanHash:scope.basePlanHash,comparisonPlanHash:baseOnly?null:hash(comparisonPlan),stagingDirectory:comparison.stagingDirectory,extractionDirectory:comparison.extractionDirectory,scope,rows,archives,equivalentArchives,counts:Object.fromEntries(['no-exact-match','multiple-model-matches','single-model-match-review-required'].map(k=>[k,rows.filter(r=>r.status===k).length])),coverageVerified:false,publicationPerformed:false,classificationChanged:false,cleanupPerformed:false};
}
