import {aliasKey} from './model-aliases.mjs';
// Owner-approved exclusions are narrowly scoped to verified Windows thumbnail
// cache members, not arbitrary files or directories outside the staging trial.
export const isWindowsMetadataPath=p=>typeof p==='string'&&p.split('/').at(-1).toLowerCase()==='thumbs.db';
// Exact supplier placeholder, never an arbitrary empty document or mesh.
export const emptySHA256='e3b0c44298fc1c149afbf4c8996fb92427ae41e4649b934ca495991b7852b855';
export const isVerifiedEmptyMember=r=>r?.bytes===0&&r.sha256===emptySHA256&&r.archiveCRCVerified===true&&r.expectedCRC32==='00000000'&&r.crc32==='00000000';
export const isEmptySupplierPlaceholder=r=>typeof r?.originalPath==='string'&&r.originalPath.split('/').at(-1).toLowerCase()==='there are no files that would go in this folder.txt'&&r.bytes===0&&r.sha256===emptySHA256&&/^\d{6}\.txt$/.test(r.extractedName??'');
export const isPolicyExcludedSource=r=>r?.role==='windows-metadata'?isWindowsMetadataPath(r.originalPath)&&/^\d{6}\.db$/.test(r.extractedName??'')&&Number.isSafeInteger(r.bytes)&&r.bytes>0&&/^[a-f0-9]{64}$/.test(r.sha256??''):r?.role==='supplier-empty-placeholder'&&isEmptySupplierPlaceholder(r);
export const isMetadataExclusion=r=>r?.status==='excluded'&&r.destinationStatus==='excluded'&&!r.proposedPath&&(r.role==='windows-metadata'&&isWindowsMetadataPath(r.originalPath)||r.role==='supplier-empty-placeholder'&&isEmptySupplierPlaceholder(r)&&r.archiveCRCVerified===true&&r.expectedCRC32==='00000000'&&r.crc32==='00000000');
// Redundant archive members may share a single placement only with exact
// identity, basename, complete verified fingerprints and self-contained format.
// The full provenance is retained and independently checked during cleanup.
const rowKey=r=>r.fileKey??r.extractedName;
export function sameDuplicatePlacement(a,b){
 const common=a!==b&&a.role===b.role&&!!a.modelId&&typeof a.proposedPath==='string'&&a.proposedPath===b.proposedPath&&['modelId','supplierModelId','modelVariation','model','group','material','scale','variant','bytes','sha256'].every(k=>a[k]===b[k])&&Number.isSafeInteger(a.bytes)&&a.bytes>0&&/^[a-f0-9]{64}$/.test(a.sha256??'')&&[a,b].every(r=>/^[a-f0-9]{24}$/.test(r.sourceId??'')&&/^[a-f0-9]{64}$/.test(r.sourceSHA256??''))&&rowKey(a)!==rowKey(b)&&(a.sourceId!==b.sourceId||a.originalPath!==b.originalPath);
 if(!common)return false;
 const extensions=ext=>[a,b].every(r=>new RegExp('^\\d{6}\\.('+ext+')$','i').test(r.extractedName??'')&&new RegExp('\\.('+ext+')$','i').test(r.originalPath??''));
 if(a.role==='print')return !!a.material&&(a.scale===null||!!a.scale)&&!!a.variant&&extensions('stl|lys|chitubox|3mf')&&a.originalPath.split('/').at(-1)===b.originalPath.split('/').at(-1);
 if(a.role==='reference')return extensions('png|jpg|jpeg|webp')&&a.originalPath.split('.').at(-1).toLowerCase()===b.originalPath.split('.').at(-1).toLowerCase();
 if(a.role==='supplement')return a.modelId==='@bundle-supplement'&&extensions('pdf')&&a.originalPath.split('/').at(-1).toLowerCase()===b.originalPath.split('/').at(-1).toLowerCase();
 return false;
}
export function isDuplicateExclusion(r,rows){return r?.status==='classified'&&r.destinationStatus==='excluded'&&typeof r.duplicateOf==='string'&&rows.filter(b=>b.destinationStatus==='planned'&&rowKey(b)===r.duplicateOf&&sameDuplicatePlacement(r,b)).length===1;}
export const isAccountedExclusion=(r,rows)=>isMetadataExclusion(r)||isDuplicateExclusion(r,rows);
export function fullyAccounted(report){return Array.isArray(report.results)&&report.results.length===report.filesVerified&&report.reviewCount===0&&report.planned+report.excluded===report.filesVerified&&report.results.filter(r=>isAccountedExclusion(r,report.results)).length===report.excluded;}
export const statueTitle=s=>/\bstatue(?:\s+one\s*piece)?$/i.test(s??'');
// Same explicit scale parser used by classification and the coverage audit.
export const explicitScaleLabels=s=>[...new Set([...String(s??'').matchAll(/(?:\d+\s*mm|epic[ _-]*scale)/gi)].map(m=>m[0].toLowerCase().startsWith('epic')?'Epic Scale':`${parseInt(m[0])} mm`))];
// Same official image, same official group, one exact root title and only
// explicit Statue/One Piece suffixes. Never merge unrelated shared images,
// accessories, busts, or fuzzy matches. Supplier IDs remain distinct.
export function sharedVariation(plan,modelId){
 // Keep the previously owner-confirmed Fafnir exception exact and independent.
 if(['8456','8536'].includes(modelId))return null;
 const matches=[];
 for(const source of plan.rows){const refs=source.contexts.filter(c=>c.kind==='reference');if(refs.length<2||refs.length!==source.contexts.length||!refs.some(c=>c.modelId===modelId)||new Set(refs.map(c=>c.modelId)).size!==refs.length||new Set(refs.map(c=>c.group)).size!==1||!refs[0].group)continue;
 const roots=refs.filter(root=>refs.every(r=>r===root||/\s(?:statue(?:\s+one\s+piece)?|one\s+piece)$/i.test(r.model)&&['statue','onepiece','statueonepiece'].some(s=>aliasKey(r.model)===aliasKey(root.model)+s)));
 if(roots.length!==1)continue;const root=roots[0];const member=refs.find(r=>r.modelId===modelId);const suffix=aliasKey(member.model).slice(aliasKey(root.model).length);matches.push({root,ids:refs.map(r=>r.modelId),variation:({'statue':'Statue','onepiece':'One Piece','statueonepiece':'Statue One Piece'})[suffix]??null,sourceId:source.id});
 }
 return matches.length===1?matches[0]:null;
}

// Durable exclusion evidence is bound to the original publication approval.
export function accountedSourceRows(plan){const exclusions=plan.outstanding?.policyExcluded??[];if(!Array.isArray(exclusions))throw Error('Invalid excluded metadata evidence.');const keys=new Set(plan.rows.map(r=>r.fileKey));for(const r of exclusions){if(!isPolicyExcludedSource(r)||!/^[a-f0-9]{64}$/.test(r.sourceSHA256)||!/^[a-f0-9]{24}$/.test(r.sourceId)||keys.has(r.fileKey)||r.proposedPath!==undefined||![r.extractedName,'base:'+r.extractedName,'recovery:'+r.extractedName].includes(r.fileKey))throw Error('Invalid excluded metadata evidence.');keys.add(r.fileKey);}const duplicates=plan.outstanding?.redundantSources??[];if(!Array.isArray(duplicates))throw Error('Invalid redundant source evidence.');for(const r of duplicates){const target=plan.rows.filter(b=>b.fileKey===r.duplicateOf&&sameDuplicatePlacement(r,b));if(keys.has(r.fileKey)||target.length!==1||![r.extractedName,'base:'+r.extractedName,'recovery:'+r.extractedName].includes(r.fileKey))throw Error('Invalid redundant source evidence.');keys.add(r.fileKey);}return [...plan.rows,...exclusions,...duplicates];}

// Diagnostic trials with partially imported members are deliberately retained.
// Previously published rows need no original staging after incremental recovery.
export function cleanupSourceRows(plan){return accountedSourceRows(plan).filter(r=>!r.priorPermanent&&!plan.outstanding?.retainedComparisonScopes?.includes(r.sourceDirectory));}
