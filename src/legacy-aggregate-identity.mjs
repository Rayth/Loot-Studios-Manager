import {aliasKey,memberLabel,prefixLength} from './model-aliases.mjs';
import {explicitScaleLabels,isAccountedExclusion} from './organisation-policy.mjs';
// Legacy aggregate-only single-model deliveries have no individual supplier IDs.
// Require the official title, URL slug, exact archive stem and member filename
// to agree. Do not fabricate a supplier ID or infer from an arbitrary folder.
const issue='Legacy aggregate-only bundle: identify models and coverage from verified archive contents.';
const aggregate=c=>c.kind==='bundle-archive'&&c.variant==='Aggregate'&&c.field==='all'&&['Resin','FDM'].includes(c.material)&&(c.scale===null||!!c.scale);
function legacyPlan(plan){return plan.modelCount===0&&plan.issues?.includes(issue)&&plan.rows.length>0&&plan.rows.every(s=>s.contexts.length>0&&s.contexts.every(c=>aggregate(c)||c.kind==='supplement'));}
const slugOf=plan=>new URL(plan.bundle).pathname.match(/^\/bundle\/([a-z0-9-]+)\/$/)?.[1];
const archiveLabel=name=>memberLabel(name).replace(/^All\s+/i,'').trim();
export function legacyAggregateIdentity(plan,source,file,catalogue){
 if(!legacyPlan(plan)||catalogue?.url!==plan.bundle||catalogue.metadataReviewRequired||typeof catalogue.title!=='string')return null;
 const slug=slugOf(plan),label=catalogue.title,key=aliasKey(label);if(!slug||key.length<5||key!==aliasKey(slug))return null;
 const original=plan.rows.find(s=>s.id===source.id);if(!original||original.selection!=='selected'||source.filename!==original.filename||original.contexts.length!==1||!aggregate(original.contexts[0])||JSON.stringify(source.contexts)!==JSON.stringify(original.contexts)||!/^All[_ -]/i.test(source.filename)||aliasKey(archiveLabel(source.filename))!==key)return null;
 const scale=original.contexts[0].scale;const scales=explicitScaleLabels(source.filename);if(scale===null?scales.length!==0||explicitScaleLabels(file.originalPath).length!==0:scales.length!==1||scales[0]!==scale)return null;
 if(file.archiveCRCVerified!==true||!Number.isSafeInteger(file.bytes)||file.bytes<1||! /^[a-f0-9]{64}$/.test(file.sha256??'')||! /^[a-f0-9]{64}$/.test(file.sourceSHA256??'')||file.sourceFilename!==source.filename)return null;
 const parts=file.originalPath.split('/');if(parts.length<2||aliasKey(parts[0])!==aliasKey(source.filename.replace(/\.[^.]+$/,'')))return null;
 if(!prefixLength(memberLabel(parts.at(-1)),[label]))return null;
 return {modelId:'legacy-aggregate:'+slug,model:label,group:null};
}
export function legacyAggregateCoverage(plan,dest){
 if(!legacyPlan(plan))return false;
 const archives=plan.rows.filter(s=>s.contexts.some(aggregate));if(!archives.length||archives.some(s=>s.selection!=='selected'||s.contexts.length!==1||!aggregate(s.contexts[0])))return false;
 const prints=dest.results.filter(r=>r.role==='print'&&r.destinationStatus==='planned'&&r.status==='classified');if(!prints.length||new Set(prints.map(r=>r.modelId)).size!==1)return false;
 const model=prints[0].model,catalogue={url:plan.bundle,title:model};
 for(const source of archives){const members=dest.results.filter(r=>r.sourceId===source.id);if(!members.some(r=>prints.includes(r)))return false;
  for(const r of members){if(isAccountedExclusion(r,dest.results)&&r.role==='windows-metadata')continue;if(['image','documentation'].includes(r.kind))continue;if(!legacyAggregateIdentity(plan,source,r,catalogue)||r.modelId!==prints[0].modelId||r.model!==model||r.role!=='print'||r.material!==source.contexts[0].material||r.scale!==source.contexts[0].scale||!r.evidence?.includes('Verified legacy aggregate title, archive and member identity')||!(prints.includes(r)||isAccountedExclusion(r,dest.results)))return false;}
 }
 return true;
}
