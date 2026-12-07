import {createHash,randomUUID} from 'node:crypto';
import {readFileSync,writeFileSync,renameSync,existsSync} from 'node:fs';
import {join,win32} from 'node:path';
import {memberLabel,prefixLength} from './model-aliases.mjs';
import {explicitScaleLabels} from './organisation-policy.mjs';
const hash=x=>createHash('sha256').update(JSON.stringify(x)).digest('hex');
const variants=['Unsupported','Presupported','Presupported Solid','Presupported Hollow','Ready to Slice','Lychee','Chitubox','3MF'];
const fingerprint=r=>hash([r.sourceId,r.sourceSHA256,r.originalPath,r.bytes,r.sha256]);
const printable=r=>/\.(stl|obj|3mf|lys|chitubox|chitu)$/i.test(r.originalPath??'')&&r.role!=='reference'&&r.role!=='supplement';
export function classificationChoices(plan,r){
 if(!printable(r)||!/^[a-f0-9]{64}$/.test(r.sha256??'')||!/^[a-f0-9]{64}$/.test(r.sourceSHA256??'')||!Number.isSafeInteger(r.bytes)||r.bytes<1)return [];
 const source=plan.rows.find(s=>s.id===r.sourceId);if(!source)return [];
 const scopes=source.contexts.filter(c=>['individual','category-archive','bundle-archive'].includes(c.kind));
 const all=plan.rows.flatMap(s=>s.contexts.filter(c=>c.kind==='individual'));
 const entries=all.filter(c=>scopes.some(s=>s.kind==='individual'?s.modelId===c.modelId:s.kind==='category-archive'?s.group===c.group:true));
 const choices=[];for(const c of entries){if(c.scale===null&&(explicitScaleLabels(r.originalPath).length||explicitScaleLabels(source.filename).length))continue;if(!['Resin','FDM'].includes(c.material)||(c.scale!==null&&!/^([1-9]\d* mm|Epic Scale|Bust|Statue)$/.test(c.scale??'')))continue;
  const vv=c.variant==='Aggregate'?variants:c.variant==='Slicer (review)'?['Lychee','Chitubox']:c.variant==='Presupported'?['Presupported','Presupported Solid','Presupported Hollow','Lychee','Chitubox']:[c.variant];
  for(const variant of vv){const ext=win32.extname(r.originalPath).toLowerCase();if(!variants.includes(variant)||ext==='.lys'&&variant!=='Lychee'||['.chitu','.chitubox'].includes(ext)&&variant!=='Chitubox'||ext==='.3mf'&&variant!=='3MF'||['.stl','.obj'].includes(ext)&&['Lychee','Chitubox','3MF'].includes(variant))continue;
   if(!scopes.some(s=>(s.kind==='individual'?s.modelId===c.modelId:s.kind==='category-archive'?s.group===c.group:true)&&(!s.material||s.material===c.material||s.kind!=='individual')&&(!s.scale||s.scale===c.scale)&&(!s.variant||s.variant==='Aggregate'||s.variant===variant||s.variant==='Presupported'&&(variant.startsWith('Presupported')||['Lychee','Chitubox'].includes(variant))||s.variant==='Slicer (review)'&&['Lychee','Chitubox'].includes(variant))))continue;
   const choice={modelId:c.modelId,model:c.model,group:c.group??null,material:c.material,scale:c.scale,variant};if(!choices.some(x=>JSON.stringify(x)===JSON.stringify(choice)))choices.push(choice);
  }
 }
 return choices;
}
export function reviewClassificationRows(plan,dest){return (dest?.results??[]).filter(r=>r.destinationStatus==='review'&&printable(r)).map(r=>({key:fingerprint(r),filename:r.originalPath,source:r.sourceFilename,reason:(r.destinationReasons??r.reasons??[]).join('; '),modelId:r.supplierModelId??r.modelId,material:r.material,scale:r.scale,variant:r.variant,alias:memberLabel(win32.basename(r.originalPath)).replace(/\b(?:Hollow|Solid)\b/gi,'').trim(),choices:classificationChoices(plan,r)})).filter(r=>r.choices.length);}
export function validateClassificationDecisions(plan,dest,requests){if(!Array.isArray(requests)||!requests.length||requests.length>1000)throw Error('Select one or more files to resolve.');const rows=reviewClassificationRows(plan,dest),seen=new Set();return requests.map(req=>{const row=rows.find(r=>r.key===req.key);if(!row||seen.has(req.key))throw Error('Classification evidence changed or duplicated.');seen.add(req.key);const choice=row.choices.find(c=>['modelId','material','scale','variant'].every(k=>c[k]===req[k]));if(!choice)throw Error('Choose an advertised model, material, scale and variant.');const alias=String(req.alias??'').trim();if(alias.length<1||alias.length>180||/[\\/\x00-\x1f]/.test(alias)||!prefixLength(memberLabel(win32.basename(row.filename)),[alias]))throw Error('Alias must match the start of the source filename.');return {key:req.key,...choice,alias};});}
export function applyClassificationDecisions(plan,report,decisions=[]){const results=report.results.map(r=>{const exact=decisions.find(d=>d.key===fingerprint(r));const chosen=exact&&classificationChoices(plan,r).find(c=>['modelId','material','scale','variant'].every(k=>c[k]===exact[k]));if(!chosen)return r;const {supplierModelId,modelVariation,sharedVariationEvidence,classificationComparisonEvidence,...base}=r;return {...base,...chosen,role:'print',status:'classified',confirmedFilenameAliases:[exact.alias],reasons:[],evidence:[...(r.evidence??[]),'User-confirmed classification bound to verified source and member SHA-256']};});return {...report,results,classified:results.filter(r=>r.status==='classified').length,reviewCount:results.filter(r=>r.status==='review').length,excluded:results.filter(r=>r.status==='excluded').length};}
function location(root,bundle,libraryRoot){return join(root,'classification-'+hash([libraryRoot,bundle])+'.json');}
export function loadClassificationDecisions(root,bundle,libraryRoot){const p=location(root,bundle,libraryRoot);if(!existsSync(p))return [];const d=JSON.parse(readFileSync(p,'utf8'));if(d.bundle!==bundle||d.libraryRoot!==libraryRoot||!Array.isArray(d.decisions))throw Error('Classification record identity mismatch.');return d.decisions;}
export function saveClassificationDecisions(root,bundle,libraryRoot,decisions){const p=location(root,bundle,libraryRoot),map=new Map(loadClassificationDecisions(root,bundle,libraryRoot).map(d=>[d.key,d]));for(const d of decisions)map.set(d.key,d);const tmp=p+'.'+randomUUID()+'.tmp';writeFileSync(tmp,JSON.stringify({schemaVersion:1,bundle,libraryRoot,decisions:[...map.values()]},null,2),{flag:'wx'});renameSync(tmp,p);return map.size;}

// Recovery details are read-only and distinct from editable classification rows.
// Older RC1 receipts did not retain explicit withholding reasons.
export function recoveryReviewDetails(report){
 const dest=report.fullDestinations??report.destinations;
 const blocked=new Map((report.finalReview?.dependencies??[]).filter(r=>r.status!=='self-contained-by-format').map(r=>[r.fileKey,'Slicer dependency verification: '+(r.basis??'Unverified slicer format or dependencies')]));
 for(const x of report.audit?.existingDestinations??[])if(!['absent','identical'].includes(x.status))blocked.set(x.fileKey??x.extractedName,'Destination conflict: '+x.status);
 for(const m of report.finalReview?.libraryComparison?.matches??[])for(const r of m.matchingFiles??[])blocked.set(r.fileKey,'Cross-bundle identical file requires review');
 for(const m of report.finalReview?.crossBundle?.candidates??[])for(const r of dest?.results??[])if(r.modelId===m.modelId)blocked.set(r.fileKey??r.extractedName,'Cross-bundle model identity requires review');
 const withheld=report.destinations?.withheld??dest?.results?.filter(r=>r.destinationStatus==='review'||blocked.has(r.fileKey??r.extractedName)).map(r=>({...r,withheldReason:blocked.get(r.fileKey??r.extractedName)}))??[];
 const completion=report.finalReview?.completion;
 return {withheld:withheld.map(r=>({filename:r.originalPath,source:r.sourceFilename,reason:r.withheldReason||[...new Set([...(r.reasons??[]),...(r.destinationReasons??[])].filter(x=>x!=='File classification requires review'))].join('; ')||(r.publicationChecks?.length?'Slicer dependency verification withheld in this run; retry to recheck.':'Unresolved file placement'),kind:r.kind,model:r.model,material:r.material,scale:r.scale,variant:r.variant})),missingContent:(completion?.missingContent??[]).filter(r=>!r.originalPath),optionalRecovery:(completion?.optionalRecovery??[]).filter(r=>!r.originalPath)};
}
