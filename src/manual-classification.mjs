import {createHash,randomUUID} from 'node:crypto';
import {readFileSync,writeFileSync,renameSync,existsSync,readdirSync} from 'node:fs';
import {join,win32} from 'node:path';
import {memberLabel,prefixLength,officialAliases,aliasKey} from './model-aliases.mjs';
import {explicitScaleLabels} from './organisation-policy.mjs';
import {recordedReviewPath,verifiedReviewPath} from './review-file-access.mjs';
import {reviewedSupportVariant} from './reviewed-support-variant.mjs';
const hash=x=>createHash('sha256').update(JSON.stringify(x)).digest('hex');
const variants=['Unsupported','Presupported','Presupported Solid','Presupported Hollow','Ready to Slice','Lychee','Chitubox','3MF'];
const fingerprint=r=>hash([r.sourceId,r.sourceSHA256,r.originalPath,r.bytes,r.sha256]);
const printable=r=>/\.(stl|obj|3mf|lys|chitubox|chitu)$/i.test(r.originalPath??'')&&r.role!=='reference'&&r.role!=='supplement';
// Model identity is independent of component naming. An explicitly labelled
// FDM unsupported member must have a unique official model/scale context,
// corroborated by another verified delivery. No fuzzy model matching.
const crcVerified=x=>x.archiveCRCVerified===true&&/^[A-Fa-f0-9]{8}$/.test(x.crc32??'')&&x.crc32===x.expectedCRC32&&/^[a-f0-9]{24}$/.test(x.sourceId??'')&&/^[a-f0-9]{64}$/.test(x.sourceSHA256??'')&&/^[a-f0-9]{64}$/.test(x.sha256??'')&&Number.isSafeInteger(x.bytes)&&x.bytes>0;
const contextKey=x=>JSON.stringify([x.modelId,x.model,x.group??null,x.material,x.scale,x.variant]);
function bulkModelPeers(plan,r,rows,source){
 const parts=(r.originalPath??'').split('/'),folder=parts.at(-2)??'',leaf=parts.at(-1)??'';
 if(!source||source.id!==r.sourceId||source.filename!==r.sourceFilename||!source.contexts?.length||!crcVerified(r)||!/\.stl$/i.test(leaf)||!/(?:^|[_ -])UnSupported(?:\/|$)/i.test(r.originalPath)||!/[_ -]FDM$/i.test(folder)||/(?:^|[_ -])Resin(?:[_ .-]|$)/i.test(leaf)||!source.contexts.every(c=>['bundle-archive','category-archive'].includes(c.kind)&&c.variant==='Aggregate'))return [];
 const label=memberLabel(leaf),folderKey=aliasKey(memberLabel(folder)),scales=[...explicitScaleLabels(r.originalPath),...explicitScaleLabels(source.filename)],matches=[];
 if(/supported|readytoslice/.test(r.originalPath.replace(/[^a-z0-9]/gi,'').toLowerCase().replace(/unsupported|nosupport(?:ed|s)?/g,'')))return [];
 // Index official contexts and aliases once per distinct model, not per part.
 const deliveries=new Map(plan.rows.map(p=>[p.id,p])),contexts=plan.rows.flatMap(p=>p.contexts.filter(c=>c.kind==='individual')),identities=new Map(),seen=new Set();
 for(const c of contexts){if(c.material!=='FDM'||(c.scale!==null&&!/^([1-9]\d* mm|Epic Scale|Bust|Statue)$/.test(c.scale??''))||source.contexts.some(s=>s.group&&s.group!==c.group||s.scale&&s.scale!==c.scale)||scales.some(v=>v!==c.scale)||c.scale===null&&explicitScaleLabels(source.filename).length)continue;
  const k=contextKey({...c,variant:'Unsupported'});if(seen.has(k))continue;seen.add(k);
  const aliases=officialAliases(c,plan);if(aliases.some(a=>aliasKey(a)===folderKey)&&prefixLength(label,aliases))identities.set(k,{...c,variant:'Unsupported'});
 }
 if(new Set([...identities.values()].map(c=>JSON.stringify([c.modelId,c.model,c.group??null]))).size!==1)return [];
 for(const x of rows){if(x.sourceId===r.sourceId||x.status!=='classified'||x.role!=='print'||x.material!=='FDM'||x.variant!=='Unsupported'||!crcVerified(x)||!x.modelId||!(/\.stl$/i.test(x.originalPath))||!identities.has(contextKey(x)))continue;
  const p=deliveries.get(x.sourceId);if(!p||p.filename!==x.sourceFilename||p.selection!=='selected'||!p.contexts.some(c=>c.kind==='bundle-archive'||c.kind==='category-archive'||c.kind==='individual'&&c.modelId===x.modelId))continue;
  matches.push(x);
 }
 return new Set(matches.map(contextKey)).size===1?matches:[];
}
// Component matching is only a read-only geometry diagnostic. Token order and
// common side abbreviations may differ between independently exported STLs.
// If only one component label matches after stripping a quantity annotation,
// offer it as an explicitly labelled comparison candidate, never as a duplicate.
function componentLabel(x,plan){const tokens=memberLabel(win32.basename(x.originalPath)).split(/[\s-]+/).filter(Boolean),n=prefixLength(tokens.join(' '),officialAliases(x,plan));if(!n)return null;
 const part=tokens.slice(n).filter((t,i)=>i!==0||t.toLowerCase()!=='prop').map(t=>t.toLowerCase()).map(t=>({l:'left',r:'right'}[t]??t));
 if(!part.length)return null;const counts=[],plain=part.map(t=>{const m=t.match(/^(\d+x|x\d+)(.*)$/);if(!m)return t;counts.push(m[1].replace('x',''));return m[2];}).filter(Boolean);
 return {exact:[...part].sort().join('|'),plain:plain.sort().join('|'),quantity:counts.sort().join('|')};}
export function bulkPeerCandidates(plan,r,rows,source){const peers=bulkModelPeers(plan,r,rows,source),labels=peers.map(x=>({x,a:componentLabel({...r,modelId:x.modelId,model:x.model,material:x.material},plan),b:componentLabel(x,plan)}));const exact=labels.filter(({a,b})=>a&&b&&a.exact===b.exact);if(exact.length)return exact.map(({x})=>x);
 const candidates=labels.filter(({a,b})=>a&&b&&a.plain&&a.plain===b.plain&&!!a.quantity!==!!b.quantity);return candidates.length===1?candidates.map(({x})=>x):[];}
function bulkPeerChoice(plan,r,rows,source){
 const matches=bulkModelPeers(plan,r,rows,source).map(x=>({modelId:x.modelId,model:x.model,group:x.group??null,material:x.material,scale:x.scale,variant:x.variant}));
 const unique=[...new Map(matches.map(c=>[JSON.stringify(c),c])).values()];return unique.length===1?unique[0]:null;
}
export function classificationChoices(plan,r,rows=[]){
 if(!printable(r)||!/^[a-f0-9]{64}$/.test(r.sha256??'')||!/^[a-f0-9]{64}$/.test(r.sourceSHA256??'')||!Number.isSafeInteger(r.bytes)||r.bytes<1)return [];
 const source=plan.rows.find(s=>s.id===r.sourceId);if(!source)return [];
 const scopes=source.contexts.filter(c=>['individual','category-archive','bundle-archive'].includes(c.kind));
 const all=plan.rows.flatMap(s=>s.contexts.filter(c=>c.kind==='individual'));
 const entries=all.filter(c=>scopes.some(s=>s.kind==='individual'?s.modelId===c.modelId:s.kind==='category-archive'?s.group===c.group:true));
 const choices=[];for(const c of entries){if(c.scale===null&&(explicitScaleLabels(r.originalPath).length||explicitScaleLabels(source.filename).length))continue;if(!['Resin','FDM'].includes(c.material)||(c.scale!==null&&!/^([1-9]\d* mm|Epic Scale|Bust|Statue)$/.test(c.scale??'')))continue;
  const reviewed=crcVerified(r)?reviewedSupportVariant(c,source,r):null;
  const vv=reviewed?[reviewed]:c.variant==='Aggregate'?variants:c.variant==='Slicer (review)'?['Lychee','Chitubox']:c.variant==='Presupported'?['Presupported','Presupported Solid','Presupported Hollow','Lychee','Chitubox']:[c.variant];
  for(const variant of vv){const ext=win32.extname(r.originalPath).toLowerCase();if(!variants.includes(variant)||ext==='.lys'&&variant!=='Lychee'||['.chitu','.chitubox'].includes(ext)&&variant!=='Chitubox'||ext==='.3mf'&&variant!=='3MF'||['.stl','.obj'].includes(ext)&&['Lychee','Chitubox','3MF'].includes(variant))continue;
   if(!scopes.some(s=>(s.kind==='individual'?s.modelId===c.modelId:s.kind==='category-archive'?s.group===c.group:true)&&(!s.material||s.material===c.material||s.kind!=='individual')&&(!s.scale||s.scale===c.scale)&&(!s.variant||s.variant==='Aggregate'||s.variant===variant||reviewed===variant&&JSON.stringify(s)===JSON.stringify(c)||s.variant==='Presupported'&&(variant.startsWith('Presupported')||['Lychee','Chitubox'].includes(variant))||s.variant==='Slicer (review)'&&['Lychee','Chitubox'].includes(variant))))continue;
   const choice={modelId:c.modelId,model:c.model,group:c.group??null,material:c.material,scale:c.scale,variant};if(!choices.some(x=>JSON.stringify(x)===JSON.stringify(choice)))choices.push(choice);
  }
 }
 const peer=bulkPeerChoice(plan,r,rows,source);if(peer&&!choices.some(x=>JSON.stringify(x)===JSON.stringify(peer)))choices.push(peer);
 return choices;
}
function defaultAlias(plan,r,rows){const label=memberLabel(win32.basename(r.originalPath)),tokens=label.split(/[\s-]+/).filter(Boolean);const choices=classificationChoices(plan,r,rows);const preferred=choices.filter(c=>c.modelId===(r.supplierModelId??r.modelId));const n=Math.max(0,...(preferred.length?preferred:choices).map(c=>prefixLength(label,officialAliases(c,plan))));const source=plan.rows.find(s=>s.id===r.sourceId),reviewed=source?.contexts.find(c=>reviewedSupportVariant(c,source,r));const statuePrefix=reviewed&&/\(statue\)\s*$/i.test(reviewed.model)&&tokens[0]?.toLowerCase()==='statue'&&aliasKey(tokens[1])===aliasKey(reviewed.model.split(/\s+/)[0]);return n?tokens.slice(0,n+(tokens[n]?.toLowerCase()==='prop'?1:0)).join(' '):statuePrefix?tokens.slice(0,2).join(' '):label.replace(/\b(?:Hollow|Solid)\b/gi,'').trim();}
export function reviewClassificationRows(plan,dest,{downloadRoot}={}){return (dest?.results??[]).filter(r=>r.destinationStatus==='review'&&printable(r)).map(r=>{const source=plan.rows.find(s=>s.id===r.sourceId),peer=source&&bulkPeerChoice(plan,r,dest.results,source);return {key:fingerprint(r),filename:r.originalPath,source:r.sourceFilename,extractedName:r.extractedName,stagedPath:recordedReviewPath(dest,r,downloadRoot),reason:(r.destinationReasons??r.reasons??[]).join('; '),modelId:r.supplierModelId??r.modelId??peer?.modelId,material:r.material??peer?.material,scale:r.scale??peer?.scale,variant:r.variant??peer?.variant,alias:defaultAlias(plan,r,dest.results),choices:classificationChoices(plan,r,dest.results)};}).filter(r=>r.choices.length);}
// Only a current editable classification row can authorize a file action.
// Renderer input is a fingerprint, not a filesystem path.
export async function resolveClassificationFile(plan,dest,key,downloadRoot){
 const choices=reviewClassificationRows(plan,dest).filter(r=>r.key===key);
 const matches=dest.results.filter(r=>r.destinationStatus==='review'&&printable(r)&&fingerprint(r)===key);
 if(choices.length!==1||matches.length!==1)throw Error('Classification evidence changed or is ambiguous. Reopen Resolve files.');
 return verifiedReviewPath(dest,matches[0],downloadRoot);
}
export function validateClassificationDecisions(plan,dest,requests){if(!Array.isArray(requests)||!requests.length||requests.length>1000)throw Error('Select one or more files to resolve.');const rows=reviewClassificationRows(plan,dest),seen=new Set();return requests.map(req=>{const row=rows.find(r=>r.key===req.key);if(!row||seen.has(req.key))throw Error('Classification evidence changed or duplicated.');seen.add(req.key);const choice=row.choices.find(c=>['modelId','material','scale','variant'].every(k=>c[k]===req[k]));if(!choice)throw Error('Choose an advertised model, material, scale and variant.');const alias=String(req.alias??'').trim();if(alias.length<1||alias.length>180||/[\\/\x00-\x1f]/.test(alias)||!prefixLength(memberLabel(win32.basename(row.filename)),[alias]))throw Error('Alias must match the start of the source filename.');return {key:req.key,...choice,alias};});}
export function applyClassificationDecisions(plan,report,decisions=[]){
 const byKey=new Map(decisions.map(d=>[d.key,d]));
 const results=report.results.map(r=>{const exact=byKey.get(fingerprint(r));if(!exact)return r;
  // Cross-bundle decisions are usable only for the exact individual delivery,
  // with freshly verified member CRC, official identity and unchanged context.
  if(exact.sharedFromBundle){const source=plan.rows.find(s=>s.id===r.sourceId);if(!crcVerified(r)||r.role!=='print'||!['classified','review'].includes(r.status)||r.modelId!==exact.modelId||r.model!==exact.model||['material','scale','variant'].some(k=>r[k]!=null&&r[k]!==exact[k])||!source||source.filename!==r.sourceFilename||source.contexts.length!==1||source.contexts[0].kind!=='individual'||!['modelId','model','group','material','scale'].every(k=>(source.contexts[0][k]??null)===(exact[k]??null)))return r;}
  const chosen=classificationChoices(plan,r,report.results).find(c=>['modelId','material','scale','variant'].every(k=>c[k]===exact[k]));if(!chosen||typeof exact.alias!=='string'||!prefixLength(memberLabel(win32.basename(r.originalPath)),[exact.alias]))return r;
  const {supplierModelId,modelVariation,sharedVariationEvidence,classificationComparisonEvidence,...base}=r;return {...base,...chosen,role:'print',status:'classified',confirmedFilenameAliases:[exact.alias],reasons:[],evidence:[...(r.evidence??[]),'User-confirmed classification bound to verified source and member SHA-256',...(exact.sharedFromBundle?['Reused exact individual supplier classification from another bundle']:[])]};
 });return {...report,results,classified:results.filter(r=>r.status==='classified').length,reviewCount:results.filter(r=>r.status==='review').length,excluded:results.filter(r=>r.status==='excluded').length};
}
function location(root,bundle,libraryRoot){return join(root,'classification-'+hash([libraryRoot,bundle])+'.json');}
export function loadClassificationDecisions(root,bundle,libraryRoot){const p=location(root,bundle,libraryRoot);if(!existsSync(p))return [];const d=JSON.parse(readFileSync(p,'utf8'));if(d.bundle!==bundle||d.libraryRoot!==libraryRoot||!Array.isArray(d.decisions))throw Error('Classification record identity mismatch.');return d.decisions;}
// Existing per-bundle decisions remain authoritative. Other bundle records
// are only a source of exact member decisions, not fuzzy or global aliases.
// Conflicting shared choices remain unresolved. Ignore invalid unrelated records.
export function loadReusableClassificationDecisions(root,bundle,libraryRoot){
 const local=loadClassificationDecisions(root,bundle,libraryRoot),shared=new Map(),ambiguous=new Set();
 if(!existsSync(root))return local;
 for(const e of readdirSync(root,{withFileTypes:true})){if(!e.isFile()||!/^classification-[a-f0-9]{64}\.json$/.test(e.name))continue;
  const path=join(root,e.name);try{const d=JSON.parse(readFileSync(path,'utf8'));if(d.schemaVersion!==1||d.bundle===bundle||d.libraryRoot!==libraryRoot||typeof d.bundle!=='string'||location(root,d.bundle,libraryRoot)!==path||!Array.isArray(d.decisions))continue;
   for(const v of d.decisions){if(!/^[a-f0-9]{64}$/.test(v.key??'')||typeof v.alias!=='string'||v.alias.length>180||/[\\/\x00-\x1f]/.test(v.alias)||!v.alias.trim()||!v.modelId||typeof v.model!=='string')continue;
    const before=shared.get(v.key);if(before&&(['modelId','model','group','material','scale','variant','alias'].some(k=>before[k]!==v[k])))ambiguous.add(v.key);else shared.set(v.key,{...v,sharedFromBundle:d.bundle});
   }
  }catch{/* Do not use a malformed unrelated record. */}
 }
 const result=new Map([...shared].filter(([k])=>!ambiguous.has(k)));for(const d of local)result.set(d.key,d);return [...result.values()];
}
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
