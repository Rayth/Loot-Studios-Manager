import {sameDuplicatePlacement} from './organisation-policy.mjs';
import {memberLabel} from './model-aliases.mjs';
import {printerConfiguration,uncutConfiguration} from './printer-configuration.mjs';
import {win32 as path} from 'node:path';
import {safeName,destination} from './catalogue.ts';
const compact=s=>String(s??'').normalize('NFKD').replace(/\p{M}/gu,'').toLowerCase().replace(/[^a-z0-9]/g,'');
const component=s=>{if(typeof s!=='string'||!s.trim()||/[\\/\x00-\x1f]/.test(s)||/^\.{1,2}$/.test(s.trim()))throw Error('Invalid path component');return safeName(s);};
const materials=new Set(['Resin','FDM']);
const variants=new Set(['Unsupported','Presupported','Presupported Solid','Presupported Hollow','Ready to Slice','Lychee','Chitubox','3MF']);
const galjin='https://app.lootstudios.com/bundle/galjin-the-long-lived/';
const head='https://app.lootstudios.com/bundle/headsplitter/';
const fafnir='https://app.lootstudios.com/bundle/fafnir-corruption-incarnate/';
function printName(r,bundle,model){
 const leaf=path.basename(r.originalPath),ext=path.extname(leaf);if(!/^\.(stl|obj|3mf|lys|chitubox|chitu)$/i.test(ext))throw Error('Unsupported print extension');
 let raw=memberLabel(leaf);
 const aliases=[r.model,model,...(r.confirmedFilenameAliases??[])];
 if(bundle===head&&r.modelId==='8363')aliases.push('Headsplitter');
 if(bundle===galjin&&r.modelId==='8472'){aliases.push('Galjin');if(r.evidence?.some(e=>e.startsWith('User verified Galjin RunicDruid alias, exact path and SHA-256')))aliases.push('RunicDruid');}
 // Official Fafnir individual delivery filenames establish this short alias.
 if(bundle===fafnir&&r.modelId==='8456'&&compact(r.model)==='fafnircorruptionincarnate'&&/^(?:All_(32|75)mm_FafnirCorruptionIncarnate|Fafnir_(32|75)mm_(?:NoSupports|Supported_(?:Solid|Hollow|LYCHEE)))\.zip$/i.test(r.sourceFilename??'')&&/^Fafnir_(32|75)mm_/i.test(leaf)&&! /one[ _-]*piece/i.test(leaf))aliases.push('Fafnir');
 if(bundle===fafnir&&r.modelId==='8456'&&r.supplierModelId==='8536'&&r.modelVariation==='One Piece'&&compact(r.model)==='fafnircorruptionincarnate'&&r.sourceFilename==='Fafnir_32mm_OnePiece.zip'&&r.evidence?.includes('Individual supplier download context')&&r.sourceId==='ee552a10e5e02ef03de8e97b'&&r.material==='Resin'&&r.scale==='32 mm'&&r.variant==='Unsupported'&&/^(?:32mm_)?Fafnir(?:[ _-]|\.)/i.test(leaf))aliases.push('Fafnir OnePiece','Fafnir One Piece','Fafnir Corruption Incarnate One Piece','Fafnir');
 // Compare only a leading complete alias, allowing spaces, punctuation and compressed words.
 const tokens=raw.split(/[\s-]+/).filter(Boolean);let used=0;
 for(let i=1;i<=tokens.length;i++)if(aliases.some(a=>compact(a)===compact(tokens.slice(0,i).join(' '))))used=i;
 if(!used&&!r.evidence?.includes('Verified delivery context permits original component filename')){const proof=r.classificationComparisonEvidence;if(!proof||proof.type!=='verified-individual-archive-member'||proof.sourceId!==r.sourceId||proof.originalPath!==r.originalPath||proof.sha256!==r.sha256||proof.bytes!==r.bytes||proof.matchingModelId!==(r.supplierModelId??r.modelId)||proof.material!==r.material||proof.scale!==r.scale||proof.variant!==r.variant||!proof.matches?.length)throw Error('Filename model alias not confirmed for readable name');}
 let rest=tokens.slice(used).join(' ').replace(/\b(LArm|RArm|LHand|RHand|LWing|RWing|Holow)\b/g,x=>({LArm:'Left Arm',RArm:'Right Arm',LHand:'Left Hand',RHand:'Right Hand',LWing:'Left Wing',RWing:'Right Wing',Holow:'Hollow'})[x]).replace(/([a-z])([A-Z])/g,'$1 $2').replace(/\bBase([ABC])\b/g,'Base $1').trim();
 // Preserve hollow/solid distinctions even when supplied in the filename.
 rest=rest.replace(/\s+(Hollow|Solid)\b/gi,' - $1');
 if(bundle===fafnir&&r.modelId==='8456'&&r.supplierModelId==='8536'&&r.modelVariation==='One Piece'){rest=rest.replace(/\bone[ -]*piece\b/gi,'').trim();rest='One Piece'+(rest?' - '+rest:'');}
 if(bundle!==fafnir&&r.modelVariation&&r.supplierModelId&&r.evidence?.includes('Official shared reference and explicit model variation titles')){rest=rest.replace(/^(?:statue[ -]*)?(?:one[ -]*piece[ -]*|nocut[ -]*)?/i,'').trim();rest=r.modelVariation+(rest?' - '+rest:'');}
 if(r.sharedVariationEvidence?.type==='verified-shared-model-variation'&&r.supplierModelId&&r.evidence?.includes('Verified shared reference and independently corroborated model variation')){
  if(r.modelVariation==='Mounted')rest=rest.replace(/^Mounted(?:\s+|$)/i,'').trim();
  rest=r.modelVariation+(rest?' - '+rest:'');
 }
 return component(model+(rest?' - '+rest:'')+ext);
}
export function planFileDestinations(report,record){
 if(report.bundle!==record.url||record.metadataReviewRequired||!report.libraryRoot||!Array.isArray(report.results))throw Error('Verified catalogue and classification must agree');
 const bundlePath=destination(report.libraryRoot,{url:record.url,bundle:record.title,category:record.category,release_date:record.releaseDate,journey:record.journey});
 const results=report.results.map(r=>{
  const row={...r,finalName:null,proposedPath:null,destinationStatus:r.status==='excluded'?'excluded':'review',destinationReasons:[],publicationChecks:[]};
  if(r.status==='excluded')return row;
  if(r.status!=='classified'){row.destinationReasons.push('File classification requires review');return row;}
  try{
   if(r.bytes===0)throw Error('Zero-byte content cannot be published');
   if(!r.modelId||!r.model)throw Error('Official model identity required');
   const model=component(r.model),group=r.group&&compact(r.group)!==compact(r.model)?component(r.group):null;
   const legacySingle=r.modelId?.startsWith('legacy-aggregate:')&&r.evidence?.includes('Verified legacy aggregate title, archive and member identity')&&compact(r.model)===compact(record.title)&&!group;
   const modelPath=legacySingle?bundlePath:path.join(bundlePath,...(group?[group]:[]),model);
   let target=modelPath,filename;
   if(r.role==='supplement'&&r.modelId==='@bundle-cover'&&r.model==='Bundle Cover'&&r.evidence?.includes('Official My Loots card cover')){const ext=path.extname(r.originalPath).toLowerCase();if(!/\.(png|jpe?g|webp)$/i.test(ext))throw Error('Invalid bundle cover format');target=bundlePath;filename='Bundle Cover'+ext;}else if(r.role==='supplement'&&r.modelId==='@bundle-supplement'&&(r.evidence?.includes('Official supplementary PDF delivery')||r.evidence?.includes('Official embedded model printing or assembly guide; verified same-folder model context'))){if(!/\.pdf$/i.test(r.originalPath))throw Error('Invalid supplementary file format');target=path.join(bundlePath,'Supplementary');filename=component(path.basename(r.originalPath));}else if(r.role==='supplement'&&r.modelId==='@bundle-supplement'&&r.evidence?.includes('Official statblocks archive; complete verified original delivery retained')){if(!/\.zip$/i.test(r.originalPath)||r.sha256!==r.sourceSHA256||r.sourceFilename!==r.originalPath)throw Error('Invalid supplementary archive evidence');target=path.join(bundlePath,'Supplementary');filename=component(path.basename(r.originalPath));}else if(r.role==='reference'){
    const ext=path.extname(r.originalPath);if(!/^\.(png|jpg|jpeg|webp|tif|tiff)$/i.test(ext))throw Error('Invalid reference extension');// A material-specific embedded render is separate from the official primary image.
    // Use a stable content suffix only when several distinct FDM renders exist.
    const distinct=r.referenceLabel==='FDM'&&report.results.some(x=>x!==r&&x.role==='reference'&&x.modelId===r.modelId&&x.referenceLabel==='FDM'&&x.sha256!==r.sha256);
    filename=component(model+(r.archiveReferenceMaterial?' - Archive '+r.archiveReferenceMaterial+' - '+r.sha256.slice(0,12):r.referenceLabel==='FDM'?' - FDM'+(distinct?' - '+r.sha256.slice(0,12):''):'')+ext);
   }else if(r.role==='print'){
    if(!materials.has(r.material)||(r.scale!==null&&!/^([1-9]\d* mm|Epic Scale|Bust|Statue)$/.test(r.scale??''))||!variants.has(r.variant))throw Error('Invalid material, scale or print variant');
    const uncut=uncutConfiguration(r),printer=r.evidence?.includes('Explicit supplier printer configuration retained')?(printerConfiguration(r.originalPath,r.model,r.confirmedFilenameAliases??[])??[]).map(component):[];
    target=path.join(modelPath,r.material,...(r.scale===null?[]:[r.scale]),r.variant,...(uncut?[uncut]:[]),...printer);filename=printName(r,report.bundle,model);
    // Do not strip a component suffix that an overlong confirmed alias may
    // have swallowed. Keep supplier component names for generic uncut sets;
    // existing explicitly identified model variations retain their names.
    if(uncut&&!r.modelVariation){filename=component(path.basename(r.originalPath));}
    if(['Lychee','Chitubox','3MF'].includes(r.variant))row.publicationChecks.push('Verify slicer dependencies and safe renaming before publication');
   }else throw Error('Supplementary scope requires review');
   const proposed=path.join(target,filename);if(proposed.length>247)throw Error('Proposed path exceeds 247-character limit');
   if(!proposed.toLowerCase().startsWith(bundlePath.toLowerCase()+'\\'))throw Error('Destination escapes bundle root');
   row.modelPath=['@bundle-cover','@bundle-supplement'].includes(r.modelId)?bundlePath:modelPath;row.finalName=filename;row.proposedPath=proposed;row.destinationStatus='planned';
  }catch(e){row.destinationReasons.push(e.message);}
  return row;
 });
 const files=new Map(),models=new Map();for(const r of results.filter(r=>r.destinationStatus==='planned')){const key=r.proposedPath.toLowerCase();const list=files.get(key)??[];list.push(r);files.set(key,list);const mk=r.modelPath.toLowerCase()+(r.role==='supplement'?':'+r.modelId:'');const group=models.get(mk)??[];group.push(r);models.set(mk,group);}
 function flag(r,reason){r.destinationStatus='review';r.destinationReasons.push(reason);}
 for(const list of files.values())if(list.length>1){
  // Prefer an already planned placement when re-planning after comparison.
  const prior=list.filter(r=>report.results.find(x=>(x.fileKey??x.extractedName)===(r.fileKey??r.extractedName))?.destinationStatus==='planned');
  const independentlyDelivered=list.filter(r=>!r.mixedMaterialEvidence&&list.some(x=>x.mixedMaterialEvidence?.sourceId===r.sourceId));
  const directAsset=list.filter(r=>!r.embeddedAssetEvidence&&['reference','supplement'].includes(r.role)&&!r.referenceLabel);
  const canonical=directAsset.length===1?directAsset[0]:independentlyDelivered.length===1?independentlyDelivered[0]:prior.length===1?prior[0]:list[0];
  if((report.resolveRedundantMembers===true||list.some(r=>r.duplicateOf))&&list.every(r=>r===canonical||sameDuplicatePlacement(r,canonical))){for(const r of list)if(r!==canonical){r.destinationStatus='excluded';r.duplicateOf=canonical.fileKey??canonical.extractedName;r.publicationChecks=[];r.destinationReasons=['Byte-identical redundant source member; retain provenance and verify permanent target before cleanup'];}}
  else {
   // A manual, fingerprint-bound decision may retain a distinct STL export
   // alongside the independently classified canonical placement. Never overwrite
   // or discard the existing file, even if a geometric diagnostic matches.
   const manual=r=>r.evidence?.includes('User-confirmed classification bound to verified source and member SHA-256');
   const originals=list.filter(r=>!manual(r)),alternate=list.filter(manual),base=originals[0];
   const distinct=originals.length===1&&alternate.length>0&&base.role==='print'&&base.variant==='Unsupported'&&/\.stl$/i.test(base.originalPath)&&alternate.every(r=>r.role==='print'&&r.variant==='Unsupported'&&/\.stl$/i.test(r.originalPath)&&r.sourceId!==base.sourceId&&['modelId','model','group','material','scale','variant'].every(k=>r[k]===base[k])&&/^[a-f0-9]{64}$/.test(r.sha256)&&r.sha256!==base.sha256);
   const paths=distinct?alternate.map(r=>path.join(path.dirname(r.proposedPath),component(path.basename(r.finalName,path.extname(r.finalName))+' - Alternate '+r.sha256.slice(0,12)+path.extname(r.finalName)))):[];
   if(distinct&&new Set(paths.map(p=>p.toLowerCase())).size===paths.length&&paths.every(p=>p.length<=247&&!files.has(p.toLowerCase()))){for(const [i,r] of alternate.entries()){r.proposedPath=paths[i];r.finalName=path.basename(paths[i]);r.evidence=[...(r.evidence??[]),'Retain distinct supplier STL export alongside canonical file; no geometry-based deletion'];files.set(paths[i].toLowerCase(),[r]);}}
   else for(const r of list)flag(r,'Case-insensitive destination collision; compare hashes and dependencies before resolving');
  }
 }
 for(const list of models.values())if(new Set(list.map(r=>r.modelId)).size>1)for(const r of list)flag(r,'Different official models share destination folder');
 return {schemaVersion:1,bundle:report.bundle,libraryRoot:report.libraryRoot,stagingDirectory:report.stagingDirectory,extractionDirectory:report.extractionDirectory,planHash:report.planHash,bundlePath,plannedAt:new Date().toISOString(),filesVerified:report.filesVerified,...(report.resolveRedundantMembers===true?{resolveRedundantMembers:true}:{}),planned:results.filter(r=>r.destinationStatus==='planned').length,reviewCount:results.filter(r=>r.destinationStatus==='review').length,excluded:results.filter(r=>r.destinationStatus==='excluded').length,dependencyChecks:results.filter(r=>r.publicationChecks.length).length,results,...(report.deferredReferences?.length?{deferredReferences:report.deferredReferences}:{}),issues:report.issues,coverageVerified:false,existingDestinationChecked:false,publicationPerformed:false,previewOnly:true};
}
