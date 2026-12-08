import {createHash,randomUUID} from 'node:crypto';
import {readFileSync,writeFileSync,renameSync,existsSync} from 'node:fs';
import {join,win32} from 'node:path';
import {memberLabel,prefixLength,officialAliases,aliasKey} from './model-aliases.mjs';
import {explicitScaleLabels} from './organisation-policy.mjs';
const hash=x=>createHash('sha256').update(JSON.stringify(x)).digest('hex');
const variants=['Unsupported','Presupported','Presupported Solid','Presupported Hollow','Ready to Slice','Lychee','Chitubox','3MF'];
const fingerprint=r=>hash([r.sourceId,r.sourceSHA256,r.originalPath,r.bytes,r.sha256]);
const printable=r=>/\.(stl|obj|3mf|lys|chitubox|chitu)$/i.test(r.originalPath??'')&&r.role!=='reference'&&r.role!=='supplement';
// A bulk-only unsupported variant may be absent from the individual catalogue.
// Offer only a uniquely identified official FDM model with a separately verified
// same-component placement at an unambiguous scale. Never invent a model or scale.
export function bulkPeerCandidates(plan,r,rows,source){
 const verified=x=>x.archiveCRCVerified===true&&/^[A-Fa-f0-9]{8}$/.test(x.crc32??'')&&x.crc32===x.expectedCRC32&&/^[a-f0-9]{24}$/.test(x.sourceId??'')&&/^[a-f0-9]{64}$/.test(x.sourceSHA256??'')&&/^[a-f0-9]{64}$/.test(x.sha256??'')&&Number.isSafeInteger(x.bytes)&&x.bytes>0;
 if(!source||source.id!==r.sourceId||source.filename!==r.sourceFilename||!source.contexts?.length||!verified(r)||!/_FDM\.stl$/i.test(r.originalPath)||!/(?:^|[_ -])UnSupported(?:\/|$)/i.test(r.originalPath)||!/_FDM$/i.test(r.originalPath.split('/').at(-2)??'')||!source.contexts.every(c=>['bundle-archive','category-archive'].includes(c.kind)&&c.variant==='Aggregate'))return [];
 const part=(x,c)=>{const tokens=memberLabel(win32.basename(x.originalPath)).split(/[\s-]+/).filter(Boolean),n=prefixLength(tokens.join(' '),officialAliases(c,plan));return n?aliasKey(tokens.slice(n).join(' ').replace(/^Prop(?:\s+|$)/i,'')):null;};
 const matches=[];for(const x of rows){if(x.sourceId===r.sourceId||x.status!=='classified'||x.role!=='print'||x.material!=='FDM'||x.variant!=='Unsupported'||!verified(x)||!x.modelId||!x.scale||!(/\.stl$/i.test(x.originalPath)))continue;
  if(!plan.rows.some(p=>p.id===x.sourceId&&p.filename===x.sourceFilename&&p.selection==='selected'&&p.contexts.some(c=>c.kind==='bundle-archive'||c.kind==='category-archive'||c.kind==='individual'&&c.modelId===x.modelId))||!plan.rows.some(p=>p.contexts.some(c=>c.kind==='individual'&&c.modelId===x.modelId&&c.model===x.model&&c.group===x.group&&c.material==='FDM'&&c.scale===x.scale)))continue;
  if(source.contexts.some(c=>c.group&&c.group!==x.group||c.scale&&c.scale!==x.scale)||explicitScaleLabels(r.originalPath).some(v=>v!==x.scale))continue;
  const folder=aliasKey(memberLabel(r.originalPath.split('/').at(-2))),aliases=officialAliases(x,plan);
  if(!aliases.some(a=>aliasKey(a)===folder)||!part(r,x)||part(r,x)!==part(x,x))continue;
  matches.push(x);
 }
 return matches;
}
function bulkPeerChoice(plan,r,rows,source){
 const matches=bulkPeerCandidates(plan,r,rows,source).map(x=>({modelId:x.modelId,model:x.model,group:x.group??null,material:x.material,scale:x.scale,variant:x.variant}));
 const unique=[...new Map(matches.map(c=>[JSON.stringify(c),c])).values()];return unique.length===1?unique[0]:null;
}
export function classificationChoices(plan,r,rows=[]){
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
 const peer=bulkPeerChoice(plan,r,rows,source);if(peer&&!choices.some(x=>JSON.stringify(x)===JSON.stringify(peer)))choices.push(peer);
 return choices;
}
function defaultAlias(plan,r,rows){const label=memberLabel(win32.basename(r.originalPath)),tokens=label.split(/[\s-]+/).filter(Boolean);const choices=classificationChoices(plan,r,rows);const preferred=choices.filter(c=>c.modelId===(r.supplierModelId??r.modelId));const n=Math.max(0,...(preferred.length?preferred:choices).map(c=>prefixLength(label,officialAliases(c,plan))));return n?tokens.slice(0,n+(tokens[n]?.toLowerCase()==='prop'?1:0)).join(' '):label.replace(/\b(?:Hollow|Solid)\b/gi,'').trim();}
export function reviewClassificationRows(plan,dest){return (dest?.results??[]).filter(r=>r.destinationStatus==='review'&&printable(r)).map(r=>{const source=plan.rows.find(s=>s.id===r.sourceId),peer=source&&bulkPeerChoice(plan,r,dest.results,source);return {key:fingerprint(r),filename:r.originalPath,source:r.sourceFilename,reason:(r.destinationReasons??r.reasons??[]).join('; '),modelId:r.supplierModelId??r.modelId??peer?.modelId,material:r.material??peer?.material,scale:r.scale??peer?.scale,variant:r.variant??peer?.variant,alias:defaultAlias(plan,r,dest.results),choices:classificationChoices(plan,r,dest.results)};}).filter(r=>r.choices.length);}
export function validateClassificationDecisions(plan,dest,requests){if(!Array.isArray(requests)||!requests.length||requests.length>1000)throw Error('Select one or more files to resolve.');const rows=reviewClassificationRows(plan,dest),seen=new Set();return requests.map(req=>{const row=rows.find(r=>r.key===req.key);if(!row||seen.has(req.key))throw Error('Classification evidence changed or duplicated.');seen.add(req.key);const choice=row.choices.find(c=>['modelId','material','scale','variant'].every(k=>c[k]===req[k]));if(!choice)throw Error('Choose an advertised model, material, scale and variant.');const alias=String(req.alias??'').trim();if(alias.length<1||alias.length>180||/[\\/\x00-\x1f]/.test(alias)||!prefixLength(memberLabel(win32.basename(row.filename)),[alias]))throw Error('Alias must match the start of the source filename.');return {key:req.key,...choice,alias};});}
export function applyClassificationDecisions(plan,report,decisions=[]){const results=report.results.map(r=>{const exact=decisions.find(d=>d.key===fingerprint(r));const chosen=exact&&classificationChoices(plan,r,report.results).find(c=>['modelId','material','scale','variant'].every(k=>c[k]===exact[k]));if(!chosen)return r;const {supplierModelId,modelVariation,sharedVariationEvidence,classificationComparisonEvidence,...base}=r;return {...base,...chosen,role:'print',status:'classified',confirmedFilenameAliases:[exact.alias],reasons:[],evidence:[...(r.evidence??[]),'User-confirmed classification bound to verified source and member SHA-256']};});return {...report,results,classified:results.filter(r=>r.status==='classified').length,reviewCount:results.filter(r=>r.status==='review').length,excluded:results.filter(r=>r.status==='excluded').length};}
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
