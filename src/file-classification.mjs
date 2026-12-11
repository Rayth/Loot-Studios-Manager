import {isVerifiedEmptyMember,isEmptySupplierPlaceholder,isWindowsMetadataPath,statueTitle,sharedVariation,explicitScaleLabels} from './organisation-policy.mjs';
import {officialAliases,memberLabel,prefixLength,aliasKey} from './model-aliases.mjs';
import {memberKind} from './archive-inspection.mjs';
import {corroboratePrintMembers,corroborateEmbeddedAssets} from './corroborated-members.mjs';
import {printerConfiguration,configuredSupportVariant} from './printer-configuration.mjs';
import {legacyAggregateIdentity} from './legacy-aggregate-identity.mjs';
const uniq=a=>[...new Set(a.filter(Boolean))];
const nameOnly=p=>p.split('/').at(-1);
const verifiedDeliveryMember=(file,source)=>file.archiveCRCVerified===true&&/^[A-F0-9]{8}$/.test(file.expectedCRC32??'')&&file.crc32===file.expectedCRC32&&file.bytes>0&&/^[a-f0-9]{64}$/.test(file.sha256??'')&&file.sourceFilename===source.filename&&/^[a-f0-9]{64}$/.test(source.sha256??'')&&file.sourceSHA256===source.sha256;

export const variantOf=(p,kind)=>{
 if(kind==='Lychee'||kind==='Chitubox')return kind;
 if(kind!=='printable')return null;
 if(/\.3mf$/i.test(p))return '3MF';
 const text=p.replace(/[^a-z0-9]/gi,'').toLowerCase();
 if(/unsupported|nosupport(?:ed|s)?/.test(text)){const other=text.replace(/unsupported|nosupport(?:ed|s)?/g,'');if(/supported|readytoslice/.test(other))return null;return 'Unsupported';}
 if(/readytoslice/.test(text))return 'Ready to Slice';
 if(/supported|presupported/.test(text)){if(/hollow/.test(text)&&/solid/.test(text))return null;if(/hollow/.test(text))return 'Presupported Hollow';if(/solid/.test(text))return 'Presupported Solid';return 'Presupported';}
 return null;
};
const fafnirBundle='https://app.lootstudios.com/bundle/fafnir-corruption-incarnate/';
const fafnirModel='Fafnir, Corruption Incarnate';
const fafnirOnePiece=fafnirModel+' One piece';
const approvedGaljin=new Map([
 ['75mm_Galjin_Supported_Solid/75mm_RunicDruid_Base_Supported.stl','b9b68ad9604e3c2469465ba5574408f0bc0267f17036de25775dae4f0f39e1d9'],
 ['75mm_Galjin_Supported_Solid/75mm_RunicDruid_Supported.stl','dec5ad35f410e5ae9adf476a998e3bfe5676f55b82ac927ed026ada5f525f81d']
]);
function identity(file,source,plan,routine=false,knownModels=[]){const direct=source.contexts.filter(c=>['individual','reference'].includes(c.kind));const candidates=[...new Map((direct.length?direct:source.modelCandidates??[]).filter(c=>c.modelId&&c.model).map(c=>[c.modelId,c])).values()];
 if(plan.bundle==='https://app.lootstudios.com/bundle/galjin-the-long-lived/'&&source.filename==='All_75mm_Galjin.zip'&&approvedGaljin.get(file.originalPath)===file.sha256&&candidates.some(c=>c.modelId==='8472'))return {model:candidates.find(c=>c.modelId==='8472'),evidence:'User verified Galjin RunicDruid alias, exact path and SHA-256 (2026-12-05)'};
 if(direct.length&&candidates.length===1)return {model:candidates[0],evidence:'Individual supplier download context'};
 // The legacy bulk files use the shorter supplier model name even when the
 // individual candidates use the full title. Restrict this alias to the known
 // bundle, official model ID, matching bulk archive, scale and member basename.
 const shortGaljin=plan.bundle==='https://app.lootstudios.com/bundle/galjin-the-long-lived/'&&/^All_(32|75)mm_Galjin\.zip$/i.test(source.filename)&&new RegExp(`^${source.filename.match(/^All_(32|75)mm/i)?.[1]}mm_Galjin(?:_Base)?(?:_(?:Supported(?:_Lychee)?|Hollow_Supported|Supported_Hollow))?\\.(?:stl|lys)$`,'i').test(nameOnly(file.originalPath));
 const basename=memberLabel(nameOnly(file.originalPath));
 const matches=candidates.filter(c=>(shortGaljin&&c.modelId==='8472')||prefixLength(basename,officialAliases(c,plan))>0);
 // Exact supplier delivery folder names can expose a conflicting identity;
 // do not assign a model from the leaf alone in that case.
 const folders=new Set(file.originalPath.split('/').slice(0,-1).map(f=>aliasKey(f.replace(/\.(?:zip|7z|rar)$/i,''))));
 const folderRows=plan.rows.filter(r=>folders.has(aliasKey(r.filename.replace(/\.[^.]+$/,''))));
 const folderIds=new Set(folderRows.flatMap(r=>r.contexts.filter(c=>c.kind==='individual'&&candidates.some(m=>m.modelId===c.modelId)).map(c=>c.modelId)));
 // A verified supplier delivery folder is positive evidence in routine mode,
 // but only within the aggregate's advertised coverage. Never use fuzzy
 // matches, a generic category folder or a contradictory leaf identity.
 if(routine&&verifiedDeliveryMember(file,source)&&['printable','Lychee','Chitubox'].includes(memberKind(file.originalPath))){
  const covered=new Set(plan.rows.find(r=>r.id===source.id)?.proposedCoverage??[]);
  const exact=folderRows.filter(r=>covered.has(r.id)||r.selection==='selected'&&source.contexts.some(c=>c.kind==='bundle-archive'||c.kind==='category-archive')).flatMap(r=>r.contexts.filter(c=>c.kind==='individual'&&candidates.some(m=>m.modelId===c.modelId)));
  const ids=new Set(exact.map(c=>c.modelId));
  if(ids.size===1&&folderIds.size===1){const model=candidates.find(m=>ids.has(m.modelId));
   if(matches.length&&!matches.some(m=>m.modelId===model.modelId)||!matches.some(m=>m.modelId===model.modelId)&&knownModels.some(c=>c.id!==model.modelId&&prefixLength(basename,c.aliases)>0))return {model:null,evidence:'Conflicting official delivery folder and filename identity'};
   if(exact.some(c=>source.contexts.some(b=>b.material&&c.material&&b.material!==c.material||b.scale&&c.scale&&b.scale!==c.scale||b.group&&c.group&&b.group!==c.group)))return {model:null,evidence:'Conflicting official delivery folder scope'};
   if(matches.length!==1)return {model,evidence:'Verified official individual delivery folder within aggregate coverage',folderContexts:exact};
  }
 }
 if(matches.length===1&&folderIds.size&&(!folderIds.has(matches[0].modelId)||folderIds.size>1))return {model:null,evidence:'Conflicting or ambiguous official delivery folder identity'};
 if(matches.length===1&&shortGaljin&&matches[0].modelId==='8472')return {model:matches[0],evidence:'Bundle-scoped legacy Galjin short name and official model candidate'};
 if(matches.length===1)return {model:matches[0],evidence:'Archive filename and official download candidate'};
 return {model:null,evidence:matches.length>1?'Multiple possible model identities':'Model identity not confirmed by filename or individual context'};
}
const directStatue=(source,m)=>source.contexts.some(c=>c.kind==='individual'&&c.modelId===m.modelId&&statueTitle(c.model));
export function classifyExtracted(inspection,extraction,plan,/** @type {{routine?:boolean,catalogue?:{url:string,title:string,category?:string,releaseDate?:string,journey?:string|null}|null}} */ {routine=false,catalogue=null}={}){
 const sources=new Map(inspection.results.map(r=>[r.id,r]));const knownModels=routine?[...new Map(plan.rows.flatMap(r=>r.contexts.filter(c=>c.kind==='individual'&&c.modelId&&c.model)).map(c=>[c.modelId+'|'+(c.material??''),c])).values()].map(c=>({id:c.modelId,aliases:officialAliases(c,plan)})):[];let results=extraction.results.map(file=>{
  const source=sources.get(file.sourceId);if(!source)throw Error('Unknown extracted source.');const kind=memberKind(file.originalPath);const row={...file,kind,modelId:null,model:null,group:null,material:null,scale:null,variant:null,role:null,status:'review',reasons:[],evidence:[]};
  if(isEmptySupplierPlaceholder(file)&&file.archiveCRCVerified===true&&file.expectedCRC32==='00000000'&&file.crc32==='00000000')return {...row,status:'excluded',role:'supplier-empty-placeholder',evidence:['Verified empty supplier folder placeholder; not printable or supplementary content']};
  if(isVerifiedEmptyMember(file))return {...row,reasons:['Verified zero-byte archive member has no usable content; retain for recovery']};
  if(isWindowsMetadataPath(file.originalPath))return {...row,status:'excluded',role:'windows-metadata',evidence:['Owner-approved Windows thumbnail cache exclusion']};
  if(kind==='Lychee Lite (excluded)')return {...row,status:'excluded',role:'policy-excluded',evidence:['Lychee Lite excluded by permanent print scope']};
  if(source.contexts.length===1&&source.contexts[0].kind==='supplement'&&source.contexts[0].asset==='bundle-cover'&&kind==='image'&&source.filename===file.originalPath&&/\.(png|jpe?g|webp)$/i.test(file.originalPath))return {...row,modelId:'@bundle-cover',model:'Bundle Cover',role:'supplement',status:'classified',evidence:['Official My Loots card cover']};
  if(routine&&source.contexts.every(c=>c.kind==='supplement')&&kind==='documentation'&&/\.pdf$/i.test(file.originalPath))return {...row,modelId:'@bundle-supplement',model:'Supplementary',role:'supplement',status:'classified',evidence:['Official supplementary PDF delivery']};
  if(routine&&source.contexts.length===1&&source.contexts[0].kind==='supplement'&&source.contexts[0].asset==='statblocks-archive'&&source.verifiedSupplementArchive===true&&source.filename===file.originalPath&&kind==='nested archive'&&/\.zip$/i.test(file.originalPath)&&file.bytes===source.bytes&&file.sha256===source.sha256&&file.sourceSHA256===source.sha256)return {...row,modelId:'@bundle-supplement',model:'Supplementary',role:'supplement',status:'classified',evidence:['Official statblocks archive; complete verified original delivery retained']};
  if(source.contexts.every(c=>c.kind==='supplement'))return {...row,status:'review',role:'supplement',reasons:['Supplementary packaging and scope require separate verification']};
  if(!['printable','Lychee','Chitubox','image','documentation'].includes(kind))return {...row,reasons:['Unsupported or nested archive content requires review']};
  // Owner confirmed the two exact Fafnir supplier entries describe one physical
  // model, not two separate library models. Preserve supplier IDs for coverage.
  const refs=source.contexts.filter(c=>c.kind==='reference');
  if(plan.bundle===fafnirBundle&&kind==='image'&&source.filename==='JN2210DC01-render-resin.png'&&source.id==='8145d926c09b7de48af3fb5b'&&file.originalPath===source.filename&&source.contexts.length===2&&refs.length===2&&refs.some(c=>c.modelId==='8456'&&c.model===fafnirModel&&c.group===fafnirModel)&&refs.some(c=>c.modelId==='8536'&&c.model===fafnirOnePiece&&c.group===fafnirModel))return {...row,modelId:'8456',model:fafnirModel,group:fafnirModel,status:'classified',role:'reference',referenceModelIds:['8456','8536'],evidence:['Owner-confirmed single Fafnir model with shared official reference (2026-12-05)']};
  const shared=refs.length>1?sharedVariation(plan,refs[0].modelId):null;
  if(kind==='image'&&shared?.sourceId===source.id&&file.originalPath===source.filename&&JSON.stringify(source.contexts)===JSON.stringify(plan.rows.find(r=>r.id===source.id)?.contexts))return {...row,modelId:shared.root.modelId,model:shared.root.model,group:shared.root.group,status:'classified',role:'reference',referenceModelIds:shared.ids,evidence:['Official shared reference and explicit model variation titles']};
  if(kind==='image'&&new Set(refs.map(c=>c.modelId)).size>1){
   const official=plan.rows.find(r=>r.id===source.id);
   if(routine&&official?.selection==='selected'&&source.contexts.length===refs.length&&refs.every(c=>c.modelId&&c.model)&&new Set(refs.map(c=>c.modelId)).size===refs.length&&JSON.stringify(official.contexts)===JSON.stringify(source.contexts)&&official.filename===source.filename&&file.originalPath===source.filename&&file.sourceSHA256===source.sha256&&file.sha256===source.sha256&&file.bytes===source.bytes&&file.bytes>0&&/^[a-f0-9]{64}$/.test(file.sha256??'')){
    const ordered=[...refs].sort((a,b)=>String(a.modelId).localeCompare(String(b.modelId),'en'));const primary=ordered[0];
    return {...row,modelId:primary.modelId,model:primary.model,group:primary.group,status:'classified',role:'reference',referenceModelIds:ordered.map(c=>c.modelId),evidence:['Verified shared official reference delivery; one asset associated with all advertised model IDs']};
   }
   return {...row,role:'reference',reasons:['Shared official reference requires verified placement for each listed model'],referenceModels:refs};
  }
  let id=identity(file,source,plan,routine,knownModels);if(!id.model&&routine&&['printable','Lychee','Chitubox'].includes(kind)){const legacy=legacyAggregateIdentity(plan,source,file,catalogue);if(legacy)id={model:legacy,evidence:'Verified legacy aggregate title, archive and member identity'};}if(!id.model)return {...row,reasons:[id.evidence]};const m=id.model;row.modelId=m.modelId;row.model=m.model;row.group=m.group;row.evidence.push(id.evidence);
  const label=memberLabel(nameOnly(file.originalPath));const proven=officialAliases(m,plan).filter(a=>prefixLength(label,[a])>0);if(proven.length)row.confirmedFilenameAliases=proven;
  if(routine&&['printable','Lychee','Chitubox'].includes(kind)&&verifiedDeliveryMember(file,source)){
   const matchingOther=knownModels.some(c=>c.id!==m.modelId&&prefixLength(label,c.aliases)>0);
   const folders=file.originalPath.split('/').slice(0,-1).map(f=>aliasKey(f.replace(/\.(?:zip|7z|rar)$/i,'')));
   const exactDirect=source.contexts.some(c=>c.kind==='individual'&&c.modelId===m.modelId)&&folders.includes(aliasKey(source.filename.replace(/\.[^.]+$/,'')));
   const aliases=officialAliases(m,plan),short=label.split(/[\s-]+/).filter(Boolean)[0];
   const abbreviated=short&&aliasKey(short).length>=3&&aliases.some(a=>aliasKey(a).startsWith(aliasKey(short)));
   // A uniquely named multipart configuration is part of the model, not
   // a different model. Retain original part names rather than guess aliases.
   const configuration=printerConfiguration(file.originalPath,m.model,aliases);
   const folderBound=id.evidence==='Verified official individual delivery folder within aggregate coverage';
   if(!matchingOther&&(folderBound||exactDirect||configuration||source.contexts.some(c=>c.kind==='individual'&&c.modelId===m.modelId)&&abbreviated)){
    if(!proven.length)row.evidence.push('Verified delivery context permits original component filename');
    if(configuration)row.evidence.push('Explicit supplier printer configuration retained');
   }
  }

  if(kind==='image'&&source.contexts.some(c=>c.kind==='reference'))return {...row,status:'classified',role:'reference'};
  if(kind==='image'||kind==='documentation')return {...row,reasons:['Embedded reference or documentation purpose requires review']};
  row.role='print';const context=[...source.contexts.filter(c=>['individual','bundle-archive','category-archive'].includes(c.kind)&&(!c.modelId||c.modelId===m.modelId)),...(id.folderContexts??[])];const mats=uniq(context.map(c=>c.material));const scaleContext=uniq(context.map(c=>c.scale));const pathScales=explicitScaleLabels(file.originalPath);const allScales=uniq([...scaleContext,...pathScales]);
  if(mats.length===1)row.material=mats[0];else row.reasons.push('Material not uniquely confirmed');
  if(allScales.length===1)row.scale=allScales[0];else if(!allScales.length&&statueTitle(m.model)&&directStatue(source,m)){row.scale='Statue';row.evidence.push('Official statue listing without numerical scale');}else if(!allScales.length&&context.length&&context.every(c=>c.scale===null)&&!explicitScaleLabels(source.filename).length&&(!plan.rows.some(s=>s.contexts.some(c=>c.kind==='individual'&&c.modelId===m.modelId&&mats.includes(c.material)&&c.scale!=null))||plan.rows.some(s=>s.contexts.some(c=>c.kind==='individual'&&c.modelId===m.modelId&&mats.includes(c.material)&&c.scale===null)))){row.evidence.push('No scale specified by supplier or archive member');}else row.reasons.push('Scale absent or conflicting');
  const sourcePlanRow=plan.rows.find(r=>r.id===source.id),coverageIds=new Set(sourcePlanRow?.proposedCoverage??[]);
  const configured=routine&&verifiedDeliveryMember(file,source)&&row.evidence.includes('Explicit supplier printer configuration retained')?uniq(plan.rows.filter(r=>r.id===source.id||((source.modelCandidates??[]).some(c=>c.modelId===m.modelId)&&(coverageIds.has(r.id)||r.selection==='selected'))).flatMap(r=>r.contexts.filter(c=>c.kind==='individual'&&c.modelId===m.modelId&&c.material===row.material&&c.scale===row.scale).map(c=>configuredSupportVariant(c,r,file)))):[];
  let v=configured.length===1?configured[0]:variantOf(file.originalPath,kind);
  const categoryVariant=source.contexts.length===1&&source.contexts[0].kind==='category-archive'?source.contexts[0].variant:null;
  if(routine&&v==='Presupported'&&['Presupported Solid','Presupported Hollow'].includes(categoryVariant)&&plan.recoveryScope?.candidateIds?.includes(source.id)&&sourcePlanRow?.selection==='selected'&&sourcePlanRow.proposedCoverage.length&&variantOf(source.filename,kind)===categoryVariant&&verifiedDeliveryMember(file,source)){v=categoryVariant;row.evidence.push('Verified explicit category archive resolves generic Supported member label');}if(configured.length===1)row.evidence.push('Official configured support set; retain explicit component subfolders');const cvs=uniq(context.map(c=>c.variant).filter(x=>x!=='Aggregate'&&!x.includes('(review)')));row.variant=v??(cvs.length===1?cvs[0]:null);
  const pathText=file.originalPath.replace(/[^a-z0-9]/gi,'').toLowerCase();if(/unsupported|nosupport(?:ed|s)?/.test(pathText)&&/supported|readytoslice/.test(pathText.replace(/unsupported|nosupport(?:ed|s)?/g,'')))row.reasons.push('Conflicting support labels in archive path');
  if(!row.variant)row.reasons.push('Print variant not confirmed');
  const fdmProjectInUnsupportedDelivery=routine&&v==='3MF'&&row.material==='FDM'&&context.length>0&&context.every(c=>c.kind==='individual'&&c.material==='FDM'&&c.variant==='Unsupported'&&c.field==='unsupported')&&file.archiveCRCVerified===true;
  if(v&&cvs.length&& !fdmProjectInUnsupportedDelivery&& !cvs.includes(v)&&!(cvs.includes('Presupported')&&v.startsWith('Presupported'))&&!(cvs.includes('Presupported')&&['Lychee','Chitubox'].includes(v)))row.reasons.push('Print variant conflicts with delivery context');
  if(row.material==='Resin'&&row.variant==='3MF')row.reasons.push('3MF in Resin archive requires material review');
  if(row.material==='FDM'&&['Lychee','Chitubox'].includes(row.variant))row.reasons.push('Resin slicer format in FDM archive requires review');
  // Keep one-piece members distinct in coverage and filenames, but in the
  // same canonical model directory. Only the exact individual source qualifies.
  if(plan.bundle===fafnirBundle&&m.modelId==='8536'&&m.model===fafnirOnePiece&&m.group===fafnirModel&&source.id==='ee552a10e5e02ef03de8e97b'&&source.filename==='Fafnir_32mm_OnePiece.zip'&&source.contexts.some(c=>c.kind==='individual'&&c.modelId==='8536'&&c.model===fafnirOnePiece&&c.material==='Resin'&&c.scale==='32 mm'&&c.variant==='Unsupported')&&row.material==='Resin'&&row.scale==='32 mm'&&row.variant==='Unsupported'){
   row.supplierModelId='8536';row.modelId='8456';row.model=fafnirModel;row.modelVariation='One Piece';row.evidence.push('Owner-confirmed Fafnir one-piece variation of the same model (2026-12-05)');
  }
  if(plan.bundle!==fafnirBundle){const variation=sharedVariation(plan,m.modelId);if(variation?.variation&&(!variation.variation.startsWith('Statue')||row.scale==='Statue')){row.supplierModelId=m.modelId;row.modelId=variation.root.modelId;row.model=variation.root.model;row.group=variation.root.group;row.modelVariation=variation.variation;
   if(variation.variation.startsWith('Statue')&&directStatue(source,m)){const aliases=officialAliases(variation.root,plan);const extra=aliases.flatMap(a=>[a,'Statue '+a,a+' Statue',a+' One Piece','Statue '+a+' One Piece']);row.confirmedFilenameAliases=[...new Set([...(row.confirmedFilenameAliases??[]),...extra.filter(a=>prefixLength(label,[a])>0)])];}
   row.evidence.push('Official shared reference and explicit model variation titles');}}
  row.status=row.reasons.length?'review':'classified';return row;
 });
 // A Resin-labelled aggregate may contain an explicitly named FDM delivery
 // folder. Only a freshly verified, independently selected FDM archive with
 // an identical member (including basename) can establish that exception.
 const fdmSources=plan.rows.filter(r=>r.selection==='selected'&&r.contexts.length===1&&r.contexts[0].kind==='individual'&&r.contexts[0].material==='FDM'&&r.contexts[0].variant==='Unsupported'&&/(?:^|[_ -])FDM\.zip$/i.test(r.filename));
 let mixedMaterialResolved=false;
 results=results.map(r=>{
  const bulk=sources.get(r.sourceId);
  // A shared aggregate URL can have both a Resin bundle context and an
  // unlabelled category context. The latter is not conflicting material
  // evidence; require an explicit Resin context and only aggregate contexts.
  // The independent FDM folder, scope, filename and digest checks below still
  // apply, including when the supplier lists distinct Resin and FDM models.
  if(!bulk?.contexts?.length||!bulk.contexts.some(c=>c.material==='Resin')||!bulk.contexts.every(c=>(['bundle-archive','category-archive'].includes(c.kind)||c.kind==='individual'&&c.variant==='Aggregate'&&c.field==='all')&&(c.material==='Resin'||c.material===null&&c.kind==='category-archive'&&c.variant==='Aggregate'&&c.field==='all'&&c.group))||r.kind!=='printable'||! /\.(?:stl|3mf)$/i.test(r.originalPath))return r;
  const folders=r.originalPath.split('/').slice(0,-1).map(aliasKey);
  const possible=fdmSources.filter(d=>folders.includes(aliasKey(d.filename.replace(/\.[^.]+$/,'')))&&bulk.contexts.every(c=>(!c.group||c.group===d.contexts[0].group)&&(!c.modelId||c.modelId===d.contexts[0].modelId)&&c.scale===d.contexts[0].scale)&&(variantOf(r.originalPath,r.kind)==='Unsupported'||routine&&variantOf(r.originalPath,r.kind)==='3MF'&&r.archiveCRCVerified===true||d.contexts[0].scale===null&&variantOf(r.originalPath,r.kind)===null&&!/supported|readytoslice/i.test(r.originalPath.replace(/[^a-z0-9]/gi,''))));
  if(possible.length!==1)return r;
  const d=possible[0],c=d.contexts[0];const match=results.filter(x=>x.sourceId===d.id&&x.status==='classified'&&x.role==='print'&&x.modelId===c.modelId&&x.material==='FDM'&&x.scale===c.scale&&(x.variant===c.variant||routine&&x.variant==='3MF'&&x.archiveCRCVerified===true&&r.archiveCRCVerified===true)&&x.bytes===r.bytes&&x.sha256===r.sha256&&/^[a-f0-9]{64}$/.test(x.sha256??'')&&Number.isSafeInteger(x.bytes)&&x.bytes>0&&nameOnly(x.originalPath)===nameOnly(r.originalPath));
  // Identical repeated components can occur in separate configuration folders.
  // If multiple matches exist, require the exact path after the last delivery folder.
  const relativeMember=p=>{const parts=p.split('/');const folder=aliasKey(d.filename.replace(/\.[^.]+$/,''));const i=parts.slice(0,-1).map(aliasKey).lastIndexOf(folder);return i<0?null:parts.slice(i+1).join('/');};
  const relative=relativeMember(r.originalPath);const exact=match.length>1&&relative!==null?match.filter(x=>relativeMember(x.originalPath)===relative):match;
  if(exact.length!==1)return {...r,status:'review',reasons:['Explicit FDM delivery folder requires identical individual archive member']};
  const x=exact[0];mixedMaterialResolved=true;
  return {...r,modelId:x.modelId,model:x.model,group:x.group,material:x.material,scale:x.scale,variant:x.variant,role:'print',status:'classified',reasons:[],confirmedFilenameAliases:x.confirmedFilenameAliases,evidence:[...(x.evidence??[]),'Verified identical individual FDM member in mixed-material aggregate'],mixedMaterialEvidence:{sourceId:d.id,originalPath:x.originalPath,bytes:x.bytes,sha256:x.sha256}};
 });
 if(routine)results=corroboratePrintMembers(results,plan,sources);
 // Routine embedded assets: reuse only exact verified official deliveries, or
 // a model-named render in an independently corroborated individual folder.
 // Never infer the identity of arbitrary images or documentation.
 let embeddedResolved=false;
 if(routine){
  const originals=results;
  const fingerprint=(a,b)=>a.bytes===b.bytes&&a.sha256===b.sha256&&Number.isSafeInteger(a.bytes)&&a.bytes>0&&/^[a-f0-9]{64}$/.test(a.sha256??'');
  results=originals.map(r=>{
   const source=sources.get(r.sourceId);
   if(r.status!=='review'||!['image','documentation'].includes(r.kind)||!source?.contexts.every(c=>['individual','bundle-archive','category-archive'].includes(c.kind)))return r;
   const leaf=nameOnly(r.originalPath);
   const matching=originals.filter(x=>x.sourceId!==r.sourceId&&x.status==='classified'&&fingerprint(r,x)&&(r.kind==='documentation'&&x.modelId==='@bundle-supplement'&&x.role==='supplement'&&leaf.toLowerCase()===nameOnly(x.originalPath).toLowerCase()||r.kind==='image'&&x.role==='reference'&&r.modelId&&x.modelId===r.modelId&&leaf.split('.').at(-1).toLowerCase()===nameOnly(x.originalPath).split('.').at(-1).toLowerCase()));
   if(matching.length===1){const x=matching[0];embeddedResolved=true;return {...r,modelId:x.modelId,model:x.model,group:x.group,role:x.role,material:x.material,scale:x.scale,variant:x.variant,status:'classified',reasons:[],evidence:[...x.evidence,'Byte-identical embedded copy of verified official asset'],embeddedAssetEvidence:{sourceId:x.sourceId,sha256:x.sha256}};}
   if(r.kind!=='image'||!r.modelId||!r.confirmedFilenameAliases?.some(a=>aliasKey(a)===aliasKey(memberLabel(leaf))))return r;
   const folders=r.originalPath.split('/').slice(0,-1);const parent=folders.join('/');
   const delivery=plan.rows.filter(x=>folders.some(f=>aliasKey(f)===aliasKey(x.filename.replace(/\.[^.]+$/,'')))&&x.contexts.some(c=>c.kind==='individual'&&c.modelId===r.modelId&&c.material==='FDM')&&(x.id===source.id||source.proposedCoverage?.includes(x.id)||plan.rows.find(p=>p.id===source.id)?.proposedCoverage?.includes(x.id)));
   const sibling=originals.some(x=>x.sourceId===r.sourceId&&x.status==='classified'&&x.role==='print'&&x.modelId===r.modelId&&x.material==='FDM'&&x.originalPath.split('/').slice(0,-1).join('/')===parent);
   if(delivery.length!==1||!sibling)return r;
   embeddedResolved=true;return {...r,role:'reference',status:'classified',reasons:[],referenceLabel:'FDM',evidence:[...r.evidence,'Model-named FDM reference in corroborated official delivery folder']};
  });
 }
 if(routine){const before=results;results=corroborateEmbeddedAssets(results,plan,sources);if(results.some((r,i)=>r!==before[i]))embeddedResolved=true;}
 return {schemaVersion:1,bundle:inspection.bundle,libraryRoot:inspection.libraryRoot,stagingDirectory:inspection.stagingDirectory,extractionDirectory:extraction.extractionDirectory,planHash:inspection.planHash,classifiedAt:new Date().toISOString(),filesVerified:results.length,...((mixedMaterialResolved||embeddedResolved)?{resolveRedundantMembers:true}:{}),classified:results.filter(r=>r.status==='classified').length,reviewCount:results.filter(r=>r.status==='review').length,excluded:results.filter(r=>r.status==='excluded').length,results,...(inspection.deferredReferences?.length?{deferredReferences:inspection.deferredReferences}:{}),issues:inspection.issues,coverageVerified:false,publicationPerformed:false};
}
