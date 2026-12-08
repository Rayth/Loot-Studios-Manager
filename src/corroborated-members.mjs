import {aliasKey,memberLabel,deliveryAlias,prefixLength,officialAliases} from './model-aliases.mjs';
import {explicitScaleLabels} from './organisation-policy.mjs';
const leaf=p=>p.split('/').at(-1), parent=p=>p.split('/').slice(0,-1).join('/');
const verified=r=>r.archiveCRCVerified===true&&r.crc32===r.expectedCRC32&&/^[A-Fa-f0-9]{8}$/.test(r.crc32??'')&&Number.isSafeInteger(r.bytes)&&r.bytes>0&&/^[a-f0-9]{64}$/.test(r.sha256??'');
const print=r=>r.status==='classified'&&r.role==='print'&&verified(r);
const aliases=(r,plan)=>[...officialAliases(r,plan),...(r.confirmedFilenameAliases??[])];
const tokens=p=>memberLabel(leaf(p)).split(/[\s-]+/).filter(Boolean);
const sourceFor=(r,sources)=>sources.get(r.sourceId);
const aggregate=(r,sources)=>sourceFor(r,sources)?.contexts?.every(c=>['bundle-archive','category-archive'].includes(c.kind));
const sameModel=(a,b)=>a.modelId===b.modelId&&a.group===b.group;
const oneModel=rows=>rows.length&&new Set(rows.map(r=>JSON.stringify([r.modelId,r.group]))).size===1?rows[0]:null;
const parts=(r,plan)=>{const t=tokens(r.originalPath),n=prefixLength(t.join(' '),aliases(r,plan));return n?aliasKey(t.slice(n).join(' ')):null;};
// A slicer folder can carry a different supplier alias from its matching mesh
// folders. Accept only a complete one-to-one component set in the same verified
// aggregate, with an exact official folder alias and a consistent leaf prefix.
export function corroboratePrintMembers(rows,plan,sources){
 const confirmed=rows.filter(print), result=rows.map(r=>{
  if(r.status!=='review'||!verified(r)||!aggregate(r,sources)||r.modelId||!['Lychee','Chitubox','printable'].includes(r.kind))return r;
  const source=sourceFor(r,sources), scales=explicitScaleLabels(r.originalPath), mats=[...new Set(source.contexts.map(c=>c.material).filter(Boolean))];
  if(scales.length!==1||mats.length!==1||source.contexts.some(c=>c.scale&&c.scale!==scales[0]))return r;
  const scale=scales[0], name=tokens(r.originalPath), folder=aliasKey(deliveryAlias(parent(r.originalPath).split('/').at(-1)));
  if(['Lychee','Chitubox'].includes(r.kind)){
   const siblings=confirmed.filter(x=>x.sourceId===r.sourceId&&x.kind==='printable'&&x.material===mats[0]&&x.scale===scale&&x.variant==='Unsupported'&&aliases(x,plan).some(a=>aliasKey(a)===folder));
   const m=oneModel(siblings);if(!m||siblings.length<2)return r;
   const set=rows.filter(x=>x.sourceId===r.sourceId&&parent(x.originalPath)===parent(r.originalPath)&&x.kind===r.kind);
   const expected=siblings.map(x=>parts(x,plan));if(expected.some(x=>!x)||new Set(expected).size!==expected.length||set.length!==expected.length||set.some(x=>!verified(x)||x.modelId))return r;
   const choices=[];for(let n=1;n<name.length;n++){const prefix=aliasKey(name.slice(0,n).join(' '));const suffixes=set.map(x=>{const t=tokens(x.originalPath);return aliasKey(t.slice(0,n).join(' '))===prefix?aliasKey(t.slice(n).join(' ')):null;});if(suffixes.every(x=>x&&expected.includes(x))&&new Set(suffixes).size===expected.length)choices.push(name.slice(0,n).join(' '));}
   if(choices.length!==1||confirmed.some(x=>!sameModel(x,m)&&prefixLength(name.join(' '),aliases(x,plan))))return r;
   return {...r,modelId:m.modelId,model:m.model,group:m.group,material:m.material,scale,variant:r.kind,role:'print',status:'classified',reasons:[],confirmedFilenameAliases:[choices[0]],evidence:['Verified aggregate folder alias and complete one-to-one slicer/unsupported component names']};
  }
  // Independently corroborated FDM terrain in a Resin-labelled bulk archive.
  // Preserve its explicit scale even when some components share a digest with
  // a different scale. The full component set, not a single hash, is evidence.
  if(r.kind!=='printable'||!/\.stl$/i.test(r.originalPath)||mats[0]!=='Resin'||!/(?:^|[_ -])FDM$/i.test(parent(r.originalPath).split('/').at(-1))||!/(?:^|[_ -])FDM\.stl$/i.test(leaf(r.originalPath))||!/(?:^|[_ -])UnSupported(?:\/|$)/i.test(r.originalPath))return r;
  const group=rows.filter(x=>x.sourceId===r.sourceId&&parent(x.originalPath)===parent(r.originalPath)&&x.kind==='printable');
  if(group.length<2||group.some(x=>!verified(x)||!/_FDM\.stl$/i.test(x.originalPath)||explicitScaleLabels(x.originalPath).length!==1||explicitScaleLabels(x.originalPath)[0]!==scale))return r;
  const candidates=confirmed.filter(x=>x.sourceId!==r.sourceId&&x.material==='FDM'&&x.scale!==scale&&x.variant==='Unsupported'&&x.kind==='printable'&&aggregate(x,sources)&&aliases(x,plan).some(a=>aliasKey(a)===folder));
  const m=oneModel(candidates);if(!m||new Set(candidates.map(x=>x.scale)).size!==1||candidates.length!==group.length)return r;
  const key=x=>aliasKey(memberLabel(leaf(x.originalPath)));const keys=candidates.map(key);if(new Set(keys).size!==keys.length||group.some(x=>!keys.includes(key(x)))||new Set(group.map(key)).size!==keys.length)return r;
  return {...r,modelId:m.modelId,model:m.model,group:m.group,material:'FDM',scale,variant:'Unsupported',role:'print',status:'classified',reasons:[],confirmedFilenameAliases:aliases(m,plan).filter(a=>prefixLength(name.join(' '),[a])),evidence:['Explicit FDM delivery folder and scale; complete component names corroborated by independently verified FDM aggregate at another scale; preserve both scales']};
 });return result;
}
// Supplier-embedded renders and guides are retained, not treated as the
// canonical separately delivered render. A unique classified same-folder
// printable sibling and a confirmed model alias are required. Identical
// repeats use a stable content-specific name; distinct renders stay separate.
export function corroborateEmbeddedAssets(rows,plan,sources){
 const confirmed=rows.filter(print);
 return rows.map(r=>{
  if(r.status!=='review'||!verified(r)||!['image','documentation'].includes(r.kind)||!sourceFor(r,sources)?.contexts?.every(c=>['individual','bundle-archive','category-archive'].includes(c.kind)))return r;
  const peers=confirmed.filter(x=>x.sourceId===r.sourceId&&parent(x.originalPath)===parent(r.originalPath));
  const m=oneModel(peers);if(!m||r.modelId&&r.modelId!==m.modelId||new Set(peers.map(x=>x.material)).size!==1)return r;
  const names=aliases(m,plan).flatMap(a=>[a,a.replace(/\s*[-–—]?\s*(?:Bust|Prop)\s*$/i,'')]).filter(a=>aliasKey(a).length>=3);
  const label=memberLabel(leaf(r.originalPath));const n=prefixLength(label,names);if(!n)return r;
  const fp=x=>x.bytes===r.bytes&&x.sha256===r.sha256;
  if(r.kind==='image'){
   const known=rows.filter(x=>x.status==='classified'&&x.role==='reference'&&sameModel(x,m)&&fp(x)&&/\.png$/i.test(x.originalPath)&&/\.png$/i.test(r.originalPath));
   if(known.length===1){const x=known[0];return {...r,modelId:m.modelId,model:m.model,group:m.group,role:'reference',status:'classified',reasons:[],referenceLabel:x.referenceLabel,archiveReferenceMaterial:x.archiveReferenceMaterial,evidence:[...x.evidence,'Verified embedded render matches existing official model asset'],embeddedAssetEvidence:{sourceId:x.sourceId,sha256:x.sha256}};}
   if(!/\.(png|jpe?g|webp)$/i.test(r.originalPath))return r;
   return {...r,modelId:m.modelId,model:m.model,group:m.group,role:'reference',status:'classified',reasons:[],archiveReferenceMaterial:m.material,evidence:['Verified model-named render beside classified printable members in official archive']};
  }
  if(!/\.pdf$/i.test(r.originalPath)||!/(?:printing|assembly)[ _-]*guide/i.test(leaf(r.originalPath)))return r;
  return {...r,modelId:'@bundle-supplement',model:'Supplementary',group:null,role:'supplement',status:'classified',reasons:[],evidence:['Official embedded model printing or assembly guide; verified same-folder model context']};
 });
}
