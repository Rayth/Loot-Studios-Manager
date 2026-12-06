import {win32 as path} from 'node:path';
import {createHash} from 'node:crypto';
import {planFileDestinations} from './file-destinations.mjs';
import {fullyAccounted} from './organisation-policy.mjs';
const hash=x=>createHash('sha256').update(JSON.stringify(x)).digest('hex');
const same=(a,b)=>JSON.stringify(a)===JSON.stringify(b);
const key=r=>r.fileKey??r.extractedName;
const fp=r=>Number.isSafeInteger(r.bytes)&&r.bytes>0&&/^[a-f0-9]{64}$/.test(r.sha256??'');
const match=(r,m)=>r.role==='print'&&m.role==='print'&&(r.supplierModelId??r.modelId)===(m.supplierModelId??m.modelId)&&r.material===m.material&&r.scale===m.scale&&r.variant===m.variant;
// Safe narrow integration: standalone STL from a fully verified individual
// source, exact official context, existing sibling placement. Preserve both
// distinct deliveries; never replace or silently discard an existing file.
export function alternateMemberRows(plan,base,checked,record,required){
 if(plan.bundle!==base.bundle||base.planHash!==hash(plan)||checked.bundle!==base.bundle||checked.libraryRoot!==base.libraryRoot||checked.coverageVerified!==false||checked.publicationPerformed!==false||!Array.isArray(checked.results)||checked.results.length!==checked.filesVerified||!fullyAccounted(base))throw Error('Incompatible alternate member evidence.');
 const rows=base.results.filter(r=>r.destinationStatus==='planned'),adds=[],seen=new Set(rows.map(r=>r.proposedPath.toLowerCase()));
 const sourceIds=[...new Set(checked.results.map(r=>r.sourceId))];
 for(const id of sourceIds){
  const source=plan.rows.find(r=>r.id===id),members=checked.results.filter(r=>r.sourceId===id);
  if(!source||source.selection==='selected'||source.contexts.length!==1||source.contexts[0].kind!=='individual'||!members.length)continue;
  const c=source.contexts[0],valid=m=>m.status==='classified'&&m.role==='print'&&m.modelId===c.modelId&&m.model===c.model&&m.group===c.group&&m.material===c.material&&m.scale===c.scale&&m.variant===c.variant&&/\.stl$/i.test(m.originalPath)&&/^\d{6}\.stl$/i.test(m.extractedName)&&fp(m)&&/^[a-f0-9]{64}$/.test(m.sourceSHA256??'')&&m.sourceFilename===source.filename;
  // Do not import a subset of an archive whose scope is not established.
  if(!members.every(valid))continue;
  const pending=members.filter(m=>!rows.some(r=>match(r,m)&&r.sha256===m.sha256&&r.bytes===m.bytes));if(!pending.length)continue;
  if(required&&!pending.every(m=>required.some(r=>r.id===id&&r.originalPath===m.originalPath&&r.bytes===m.bytes&&r.sha256===m.sha256)))continue;
  const proposals=[];
  for(const m of pending){const peers=rows.filter(r=>match(r,m));if(!peers.length||new Set(peers.map(r=>path.dirname(r.proposedPath))).size!==1)break;
   const peer=peers[0],modelPath=peer.modelPath??path.dirname(path.dirname(path.dirname(path.dirname(peer.proposedPath))));
   const candidate=planFileDestinations({...checked,results:[m],filesVerified:1},record).results[0];if(candidate.destinationStatus!=='planned')break;
   const finalName=path.basename(candidate.proposedPath,'.stl')+' - Individual '+m.sha256.slice(0,12)+'.stl',proposedPath=path.join(path.dirname(peer.proposedPath),finalName);
   if(proposedPath.length>247||seen.has(proposedPath.toLowerCase())||proposals.some(r=>r.proposedPath.toLowerCase()===proposedPath.toLowerCase()))break;
   proposals.push({...m,modelId:peer.modelId,model:peer.model,group:peer.group,...(peer.supplierModelId?{supplierModelId:peer.supplierModelId}:{}),...(peer.modelVariation?{modelVariation:peer.modelVariation}:{}),fileKey:'comparison:'+id+':'+m.extractedName,sourceScope:'comparison',sourceExtractionDirectory:checked.extractionDirectory,sourceStagingDirectory:checked.stagingDirectory,sourcePlanHash:checked.planHash,modelPath,proposedPath,finalName,destinationStatus:'planned',destinationReasons:[],publicationChecks:[]});
  }
  if(proposals.length!==pending.length)continue;for(const p of proposals){seen.add(p.proposedPath.toLowerCase());adds.push(p);}
 }
 if(required&&required.some(r=>!adds.some(a=>a.sourceId===r.id&&a.originalPath===r.originalPath&&a.sha256===r.sha256&&a.bytes===r.bytes)))throw Error('Recorded missing comparison members not fully recovered.');
 return adds;
}
export function integrateAlternateMembers(plan,base,checked,record){
 const adds=alternateMemberRows(plan,base,checked,record);if(!adds.length)return base;
 return {...base,results:[...base.results,...adds],planned:base.planned+adds.length,filesVerified:base.filesVerified+adds.length,retainedComparisonScopes:[...new Set([...(base.retainedComparisonScopes??[]),checked.extractionDirectory])]};
}
