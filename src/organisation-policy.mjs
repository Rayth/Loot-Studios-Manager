import {aliasKey} from './model-aliases.mjs';
// Owner-approved exclusions are narrowly scoped to verified Windows thumbnail
// cache members, not arbitrary files or directories outside the staging trial.
export const isWindowsMetadataPath=p=>typeof p==='string'&&p.split('/').at(-1).toLowerCase()==='thumbs.db';
export const isMetadataExclusion=r=>r?.status==='excluded'&&r.role==='windows-metadata'&&r.destinationStatus==='excluded'&&isWindowsMetadataPath(r.originalPath)&&!r.proposedPath;
export function fullyAccounted(report){return Array.isArray(report.results)&&report.results.length===report.filesVerified&&report.reviewCount===0&&report.planned+report.excluded===report.filesVerified&&report.results.filter(isMetadataExclusion).length===report.excluded;}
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
export function accountedSourceRows(plan){const exclusions=plan.outstanding?.policyExcluded??[];if(!Array.isArray(exclusions))throw Error('Invalid excluded metadata evidence.');const keys=new Set(plan.rows.map(r=>r.fileKey));for(const r of exclusions){if(r.role!=='windows-metadata'||!isWindowsMetadataPath(r.originalPath)||!/^\d{6}\.db$/.test(r.extractedName)||!Number.isSafeInteger(r.bytes)||r.bytes<1||!/^[a-f0-9]{64}$/.test(r.sha256)||!/^[a-f0-9]{64}$/.test(r.sourceSHA256)||!/^[a-f0-9]{24}$/.test(r.sourceId)||keys.has(r.fileKey)||r.proposedPath!==undefined||![r.extractedName,'base:'+r.extractedName,'recovery:'+r.extractedName].includes(r.fileKey))throw Error('Invalid excluded metadata evidence.');keys.add(r.fileKey);}return [...plan.rows,...exclusions];}
