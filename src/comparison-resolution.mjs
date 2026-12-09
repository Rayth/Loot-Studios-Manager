import {reviewedSupportVariant} from './reviewed-support-variant.mjs';
import {compareClassificationMembers} from './classification-comparison.mjs';
import {variantOf} from './file-classification.mjs';
import {memberLabel,officialAliases,prefixLength,aliasKey} from './model-aliases.mjs';
import {planFileDestinations} from './file-destinations.mjs';
import {auditFileDestinations} from './coverage-audit.mjs';
import {statueTitle,sharedVariation} from './organisation-policy.mjs';
const leaf=p=>p.split('/').at(-1), folders=p=>p.split('/').slice(0,-1).join('/');
const key=r=>JSON.stringify([r.sourceId,r.originalPath]);
const unique=a=>[...new Set(a)];
const scaleLabels=p=>unique([...String(p).matchAll(/\d+\s*mm/gi)].map(m=>`${parseInt(m[0])} mm`));
const allowedReasons=new Set(['Multiple possible model identities','Model identity not confirmed by filename or individual context','Conflicting or ambiguous official delivery folder identity','Scale absent or conflicting','Conflicting support labels in archive path','Print variant not confirmed','Print variant conflicts with delivery context']);
// Only apply fresh, independently verified comparison evidence. A hash match
// alone is insufficient: require the same member basename, a unique supplier
// identity and agreement between the bulk delivery and individual contexts.
// Numerical and support labels describe supplier delivery intent, not a mesh
// measurement or a physical support analysis. Preserve both when a leaf differs.
export async function resolveComparison(plan,base,scope,target,checked,record,options={}){
 const comparison=compareClassificationMembers(plan,base,scope,target,checked);
 const candidates=new Map(plan.rows.map(r=>[r.id,r]));
 const matches=new Map(comparison.rows.map(r=>[key(r),r]));
 const resolutions=[];
 let results=base.results.map(r=>{
  const m=matches.get(key(r));if(!m||r.destinationStatus!=='review'||m.matchingModelIds.length!==1||r.reasons?.some(x=>!allowedReasons.has(x)))return r;
  const source=candidates.get(r.sourceId);if(!source||source.selection!=='selected')return r;
  const bulk=source.contexts.some(c=>c.kind==='bundle-archive'||c.kind==='category-archive');
  const direct=source.contexts.some(c=>c.kind==='individual');
  const namingOnly=!r.reasons?.length&&r.destinationReasons?.length===1&&r.destinationReasons[0]==='Filename model alias not confirmed for readable name';
  if(!r.reasons?.length&&!namingOnly||!bulk&&!direct)return r;
  const bulkScales=unique(source.contexts.map(c=>c.scale).filter(Boolean));
  const dirScales=scaleLabels(folders(r.originalPath));
  const dirVariant=variantOf(folders(r.originalPath),r.kind);
  const compatible=m.matches.flatMap(match=>match.contexts.filter(c=>{
   if(c.kind!=='individual'||c.modelId!==m.matchingModelIds[0]||(r.supplierModelId??r.modelId)&&(r.supplierModelId??r.modelId)!==c.modelId||leaf(match.originalPath)!==leaf(r.originalPath)||!source.contexts.every(s=>!s.material||s.material===c.material)||!source.contexts.every(s=>!s.group||s.group===c.group))return false;
   const exactFolder=r.originalPath.split('/').slice(0,-1).some(p=>aliasKey(p)===aliasKey(match.filename.replace(/\.[^.]+$/,'')));
   const individualScales=scaleLabels(folders(match.originalPath)),archiveScales=scaleLabels(match.filename);
   const individualVariant=variantOf(folders(match.originalPath),r.kind),archiveVariant=variantOf(match.filename,r.kind);
   const agrees=v=>v===c.variant||v==='Presupported'&&c.variant.startsWith('Presupported');
   if(direct){
    // A verified selected individual source can establish its own official
    // context; for contradictory support words require an unlabelled leaf
    // and the explicit Unsupported delivery, never override a supported leaf.
    const reviewed=reviewedSupportVariant(c,source,r);
    if(reviewed&&namingOnly&&match.sourceId===source.id&&match.originalPath===r.originalPath&&exactFolder&&r.archiveCRCVerified===true&&/^[a-f0-9]{8}$/i.test(r.crc32??'')&&r.crc32===r.expectedCRC32&&r.material===c.material&&r.variant===reviewed&&r.scale===c.scale&&(r.scale!==null||!archiveScales.length&&!scaleLabels(r.originalPath).length))return true;
    if(match.sourceId!==source.id||match.originalPath!==r.originalPath||!source.contexts.some(s=>JSON.stringify(s)===JSON.stringify(c))||!exactFolder||(!r.scale&&!(r.scale===null&&c.scale===null&&!archiveScales.length&&!scaleLabels(r.originalPath).length))||r.material!==c.material||r.variant!==c.variant)return false;
    const conflict=r.reasons?.length===1&&r.reasons[0]==='Conflicting support labels in archive path'&&c.variant==='Unsupported'&&dirVariant===null&&archiveVariant===null&&variantOf(leaf(r.originalPath),r.kind)===null;
    return (c.scale===r.scale||c.scale==null&&(statueTitle(c.model)&&r.scale==='Statue'||archiveScales.length===1&&archiveScales[0]===r.scale&&scaleLabels(r.originalPath).every(s=>s===r.scale)))&&(namingOnly&&agrees(archiveVariant)&&agrees(dirVariant)||namingOnly&&c.variant==='Unsupported'&&/nocuts?|onepiece/i.test(aliasKey(match.filename))&&dirVariant==='Unsupported'||conflict);
   }
   if(!bulk||!source.proposedCoverage.includes(match.sourceId)&&!(exactFolder&&candidates.get(match.sourceId)?.selection==='selected'))return false;
   // Bust is an explicit supplier scale, not a numerical figure height.
   // Require the exact individual folder, declared Bust source and model,
   // and matching variant and member hash before accepting misleading labels.
   if(c.scale==='Bust')return bulkScales.length===1&&bulkScales[0]==='Bust'&&/\bbust$/i.test(c.model)&&exactFolder&&/bust/i.test(match.filename)&&/bust/i.test(folders(match.originalPath))&&agrees(dirVariant)&&agrees(individualVariant)&&agrees(archiveVariant);
   const scale=c.scale??(archiveScales.length===1?archiveScales[0]:null);
   if(c.scale===null&&!scale&&!bulkScales.length&&!dirScales.length&&!individualScales.length&&!archiveScales.length&&!scaleLabels(r.originalPath).length&&!scaleLabels(match.originalPath).length)return exactFolder&&agrees(dirVariant)&&agrees(individualVariant)&&agrees(archiveVariant);
   if(!scale||bulkScales.length!==1||bulkScales[0]!==scale||dirScales.length!==1||dirScales[0]!==scale||individualScales.length!==1||individualScales[0]!==scale||archiveScales.length!==1||archiveScales[0]!==scale)return false;
   return agrees(dirVariant)&&agrees(individualVariant)&&agrees(archiveVariant);
  }).map(c=>({match,c})));
  const contexts=unique(compatible.map(x=>JSON.stringify(x.c)));if(contexts.length!==1||!compatible.length)return r;
  const rawContext=compatible[0].c,c={...rawContext,variant:reviewedSupportVariant(rawContext,source,r)??rawContext.variant};const label=memberLabel(leaf(r.originalPath));let aliases=officialAliases(c,plan).filter(a=>prefixLength(label,[a])>0);
  if(!aliases.length&&/^Unnamed[ _-]+/i.test(label)){const stripped=label.replace(/^Unnamed[ _-]+/i,'');aliases=officialAliases(c,plan).filter(a=>prefixLength(stripped,[a])>0).map(a=>'Unnamed '+a);}
  // Independently matched members may have typos or abbreviated names.
  // Keep the original descriptive stem when no exact alias is proven.
  // For a confirmed title variation, a root-model alias can identify its part.
  if(!aliases.length){const refs=plan.rows.filter(a=>a.contexts.every(x=>x.kind==='reference')&&a.contexts.some(x=>x.modelId===c.modelId)).flatMap(a=>a.contexts);const root=refs.find(x=>x.modelId!==c.modelId&&x.group===c.group&&['throne','mounted','mount','mout','statue','statueonepiece','onepiece'].some(s=>aliasKey(c.model)===aliasKey(x.model)+s));if(root)aliases=officialAliases(root,plan).flatMap(a=>[a,a+' Statue']).filter(a=>prefixLength(label,[a])>0);}
  const scale=reviewedSupportVariant(rawContext,source,r)?r.scale:c.scale??(statueTitle(c.model)?'Statue':scaleLabels(compatible[0].match.filename)[0]??null);if(scale===null&&c.scale!==null)return r;
  const proof={type:'verified-individual-archive-member',basePlanHash:comparison.basePlanHash,comparisonPlanHash:comparison.comparisonPlanHash,sourceId:r.sourceId,originalPath:r.originalPath,bytes:r.bytes,sha256:r.sha256,priorReasons:r.reasons,matchingModelId:c.modelId,material:c.material,scale,variant:c.variant,matches:compatible.map(x=>({sourceId:x.match.sourceId,filename:x.match.filename,originalPath:x.match.originalPath})),scaleLabelConflict:scaleLabels(leaf(r.originalPath)).some(s=>s!==scale),supportLabelConflict:r.reasons?.includes('Conflicting support labels in archive path')||r.reasons?.includes('Print variant conflicts with delivery context'),physicalGeometryVerified:false};
  resolutions.push(proof);
  const variation=sharedVariation(plan,c.modelId);const merged=variation?.variation&&(!variation.variation.startsWith('Statue')||scale==='Statue');
  return {...r,modelId:merged?variation.root.modelId:c.modelId,model:merged?variation.root.model:c.model,group:c.group,...(merged?{supplierModelId:c.modelId,modelVariation:variation.variation}:{}),material:c.material,scale,variant:c.variant,role:'print',status:'classified',reasons:[],evidence:[...(r.evidence??[]),'Exact verified individual archive member and corroborating supplier delivery context',...(merged?['Official shared reference and explicit model variation titles']:[])],confirmedFilenameAliases:aliases,classificationComparisonEvidence:proof};
 });
 // A shared official reference alone is not evidence of a common model.
 // Extend the approved variation policy only for exact root-title suffixes
 // corroborated by every independently verified individual variant archive.
 const sharedVariations=[];
 for(const r of results.filter(x=>x.status==='review'&&x.role==='reference'&&x.referenceModels?.length===2)){
  const ref=candidates.get(r.sourceId);const refs=ref?.contexts??[];
  if(refs.length!==2||refs.some(c=>c.kind!=='reference')||ref.selection!=='selected'||r.originalPath!==ref.filename||JSON.stringify(refs)!==JSON.stringify(r.referenceModels)||!refs[0].group||refs[0].group!==refs[1].group)continue;
  const [root,child]=[...refs].sort((a,b)=>aliasKey(a.model).length-aliasKey(b.model).length);
  const rootKey=aliasKey(root.model),childKey=aliasKey(child.model);if(!childKey.startsWith(rootKey)||root.modelId===child.modelId)continue;
  const suffix=childKey.slice(rootKey.length),variation=suffix==='throne'?'Throne Variant':['mounted','mount','mout'].includes(suffix)?'Mounted':null;if(!variation)continue;
  const memberLabelPattern=variation==='Throne Variant'?/throne/i:/mounted/i;
  const declared=plan.rows.filter(a=>a.contexts.some(c=>c.kind==='individual'&&c.modelId===child.modelId));
  const verified=comparison.archives.filter(a=>a.contexts.some(c=>c.modelId===child.modelId));
  // Every child delivery must have been independently checked, and every
  // member must already have a matching classified bulk placement. No extra
  // members may be discarded or assumed covered from the shared image.
  if(!declared.length||verified.length!==declared.length||declared.some(a=>!verified.some(v=>v.id===a.id))||!results.some(x=>x.status==='classified'&&x.role==='print'&&x.modelId===root.modelId)||verified.some(a=>!a.memberEvidence.length||a.contexts.some(c=>c.modelId!==child.modelId||c.group!==root.group)||!a.memberEvidence.some(m=>memberLabelPattern.test(memberLabel(leaf(m.originalPath))))||(variation==='Mounted'&&a.memberEvidence.some(m=>!memberLabelPattern.test(memberLabel(leaf(m.originalPath)))))||a.memberEvidence.some(m=>!results.some(x=>x.status==='classified'&&x.modelId===child.modelId&&x.classificationComparisonEvidence?.matches.some(y=>y.sourceId===a.id&&y.originalPath===m.originalPath)&&x.bytes===m.bytes&&x.sha256===m.sha256))))continue;
  const childRows=results.filter(x=>x.modelId===child.modelId);if(!childRows.length||childRows.some(x=>x.status!=='classified'||!x.classificationComparisonEvidence||base.results.find(b=>key(b)===key(x))?.destinationStatus==='planned'))continue;
  const proof={type:'verified-shared-model-variation',referenceId:ref.id,referenceSHA256:r.sha256,rootModelId:root.modelId,supplierModelId:child.modelId,rootModel:root.model,supplierModel:child.model,variation,verifiedCandidateIds:verified.map(a=>a.id),comparisonPlanHash:comparison.comparisonPlanHash};
  sharedVariations.push(proof);
  results=results.map(x=>key(x)===key(r)?{...x,modelId:root.modelId,model:root.model,group:root.group,role:'reference',status:'classified',reasons:[],referenceModelIds:[root.modelId,child.modelId],evidence:[...(x.evidence??[]),'Verified shared reference and independently corroborated model variation'],sharedVariationEvidence:proof}:x.modelId===child.modelId?{...x,supplierModelId:child.modelId,modelId:root.modelId,model:root.model,group:root.group,modelVariation:variation,...(variation==='Throne Variant'?{confirmedFilenameAliases:[...new Set([...officialAliases(root,plan).filter(a=>prefixLength(memberLabel(leaf(x.originalPath)),[a])>0),...(x.confirmedFilenameAliases??[]).filter(a=>!/(?:throne)$/i.test(aliasKey(a)))])]}:{}),evidence:[...(x.evidence??[]),'Verified shared reference and independently corroborated model variation'],sharedVariationEvidence:proof}:x);
 }
 const next=planFileDestinations({...base,results,resolveRedundantMembers:true},record);
 // Never alter any previously approved placement or silently accept a newly
 // introduced collision. A review for the affected file remains a review.
 for(const [i,r] of base.results.entries())if(r.destinationStatus==='planned'&&(next.results[i].destinationStatus!=='planned'||next.results[i].proposedPath!==r.proposedPath))throw Error('Comparison would change a previously planned placement.');
 const audit=await auditFileDestinations(plan,next,record,options);
 return {comparison,resolution:{schemaVersion:1,classificationChanged:resolutions.length>0||sharedVariations.length>0||next.excluded>base.excluded,resolutions,sharedVariations,plannedBefore:base.planned,plannedAfter:next.planned,reviewBefore:base.reviewCount,reviewAfter:next.reviewCount,physicalGeometryVerified:false,publicationPerformed:false},destinations:next,audit};
}
