import {readFileSync} from 'node:fs';
import {createHash} from 'node:crypto';
const registry=JSON.parse(readFileSync(new URL('./supplier-observations.json',import.meta.url),'utf8'));
const hash=x=>createHash('sha256').update(x).digest('hex');
const planHash=plan=>hash(JSON.stringify(plan));
const same=(a,b)=>JSON.stringify(a)===JSON.stringify(b);
const validDate=x=>typeof x==='string'&&/^\d{4}-\d{2}-\d{2}$/.test(x)&&Number.isFinite(Date.parse(x));
// Evidence is scoped to the exact complete supplier plan, never a filename rule.
// New or changed catalogue content invalidates the observation automatically.
export function supplierObservation(plan,records=registry.observations){
 const matching=records.filter(e=>e.bundle===plan.bundle&&e.planHash===planHash(plan)&&validDate(e.checkedAt)&&typeof e.basis==='string'&&e.basis.length>0);
 return matching.length===1?matching[0]:null;
}
export function ownerAdvertisedReference(plan,row,context){
 const observation=supplierObservation(plan);const matches=observation?.unavailableReferences?.filter(e=>e.id===row.id&&e.filename===row.filename&&e.modelId===context.modelId&&e.model===context.model)??[];
 return matches.length===1?{checkedAt:observation.checkedAt,basis:observation.basis,planHash:observation.planHash}:null;
}
// Strict ZIP subset for directory-only records: reject non-directory entries,
// ambiguous/unsafe paths, ZIP64, encryption, data descriptors, hidden bytes,
// nonzero size/CRC, overlapping members and mismatched central/local headers.
// Unsupported but potentially valid ZIP layouts remain review-required.
export function directoryOnlyZip(record){
 try{
  if(!record||!Number.isSafeInteger(record.bytes)||record.bytes<22||record.bytes>1024*1024||typeof record.zipBase64!=='string'||record.zipBase64.length>1400000||!(/^[a-f0-9]{64}$/).test(record.sha256??''))return null;
  const b=Buffer.from(record.zipBase64,'base64');if(b.toString('base64')!==record.zipBase64||b.length!==record.bytes||hash(b)!==record.sha256)return null;
  const u16=p=>b.readUInt16LE(p),u32=p=>b.readUInt32LE(p),end=b.length-22;
  if(u32(end)!==0x06054b50||u16(end+4)||u16(end+6)||u16(end+20))return null;
  const count=u16(end+10),size=u32(end+12),offset=u32(end+16);if(!count||count>4096||u16(end+8)!==count||offset+size!==end)return null;
  const directories=[],ranges=[],seen=new Set();let p=offset;
  for(let i=0;i<count;i++){
   if(p+46>end||u32(p)!==0x02014b50||u16(p+8)&~0x800||u16(p+10)||u32(p+16)||u32(p+20)||u32(p+24)||u16(p+34))return null;
   const n=u16(p+28),extra=u16(p+30),comment=u16(p+32),attr=u32(p+38),local=u32(p+42),next=p+46+n+extra+comment;
   if(!n||next>end||!(attr&0x10)||attr&0x400||((attr>>>16)&0xf000)!==0&&((attr>>>16)&0xf000)!==0x4000)return null;
   const name=b.subarray(p+46,p+46+n),path=name.toString('utf8');if(!Buffer.from(path).equals(name)||!path.endsWith('/')||path.length>1024||path.slice(0,-1).split('/').some(s=>!s||s==='.'||s==='..'||/[\\<>:"|?*\x00-\x1f]|[ .]$/.test(s)||/^(?:con|prn|aux|nul|com[1-9]|lpt[1-9])(?:\.|$)/i.test(s)))return null;
   const key=path.normalize('NFC').toLowerCase();if(seen.has(key))return null;seen.add(key);
   if(local+30>offset||u32(local)!==0x04034b50||u16(local+6)!==u16(p+8)||u16(local+8)||u32(local+14)||u32(local+18)||u32(local+22)||u16(local+26)!==n)return null;
   const localEnd=local+30+n+u16(local+28);if(localEnd>offset||!b.subarray(local+30,local+30+n).equals(name))return null;
   ranges.push([local,localEnd]);directories.push(path);p=next;
  }
  if(p!==end)return null;ranges.sort((a,b)=>a[0]-b[0]);let pos=0;for(const [start,stop] of ranges){if(start!==pos)return null;pos=stop;}if(pos!==offset)return null;
  return {directories,fileCount:0,uncompressedBytes:0};
 }catch{return null;}
}
// Only explicit category-variant alternatives are eligible. No individual,
// bundle-wide, null-scale, mixed-material, selected or aggregate source may
// become non-applicable just because its archive contains no files.
export function nonApplicableEmptyAggregate(plan,row,audit,observation=supplierObservation(plan)){
 if(!observation||observation.bundle!==plan.bundle||observation.planHash!==planHash(plan)||!validDate(observation.checkedAt)||row.selection!=='alternative'||row.contexts.length!==1||row.proposedCoverage?.length!==0||!Array.isArray(audit))return null;
 const c=row.contexts[0];if(c.kind!=='category-archive'||!c.group||!c.material||!c.scale||!['Unsupported','Presupported Solid','Presupported Hollow','Lychee','Chitubox','Ready to Slice','3MF'].includes(c.variant))return null;
 const entries=observation.emptyAggregates?.filter(e=>e.id===row.id&&e.filename===row.filename&&same(e.contexts,row.contexts))??[];if(entries.length!==1)return null;
 const archive=entries[0],contents=directoryOnlyZip(archive);if(!contents)return null;
 const all=plan.rows.flatMap(r=>r.contexts.filter(x=>x.kind==='individual').map(context=>({id:r.id,context})));
 if(!plan.modelCount||new Set(all.map(r=>r.context.modelId)).size!==plan.modelCount||plan.issues.some(s=>/^(Unverified |No verified print archive candidate:|Unclassified aggregate group:)/.test(s)))return null;
 const group=all.filter(r=>r.context.group===c.group);if(!group.length||group.some(r=>!r.context.modelId||!r.context.material||!r.context.scale||!r.context.variant))return null;
 const scope=group.filter(r=>r.context.material===c.material&&r.context.scale===c.scale);if(!scope.length||new Set(scope.map(r=>r.context.modelId)).size!==new Set(group.map(r=>r.context.modelId)).size)return null;
 const possible=x=>x===c.variant||x==='Aggregate'||x.includes('(review)')||x==='Presupported'&&['Presupported Solid','Presupported Hollow'].includes(c.variant);
 if(scope.some(r=>possible(r.context.variant)))return null;
 // The other advertised individual variants must be independently accounted
 // for. This does not make an empty ZIP proof of any printable content.
 const covered=[];for(const r of scope){const m=audit.filter(a=>a.id===r.id&&same(a.context,r.context));if(m.length!==1||!['direct-evidence','bulk-variant-present'].includes(m[0].status)||!m[0].matchingFiles?.length||m[0].matchingFiles.some(k=>typeof k!=='string'||!k))return null;covered.push({id:r.id,context:r.context,matchingFiles:m[0].matchingFiles});}
 return {id:row.id,filename:row.filename,status:'non-applicable-empty-aggregate',members:0,observation:{bundle:plan.bundle,planHash:observation.planHash,checkedAt:observation.checkedAt,context:c,archive:{bytes:archive.bytes,sha256:archive.sha256,zipBase64:archive.zipBase64,...contents},catalogueScope:covered,basis:archive.basis},basis:'Verified directory-only alternative; no individual model advertises this explicit category/material/scale/variant. Not a missing printable-file exception.'};
}
export function validNonApplicableReceipt(source,bundle,ph,rows){
 const o=source.observation,c=o?.context,archive=directoryOnlyZip(o?.archive);return source.status==='non-applicable-empty-aggregate'&&source.members===0&&o?.bundle===bundle&&o.planHash===ph&&validDate(o.checkedAt)&&c?.kind==='category-archive'&&!!c.group&&!!c.material&&!!c.scale&&!!c.variant&&!!archive&&same(o.archive.directories,archive.directories)&&o.archive.fileCount===0&&o.archive.uncompressedBytes===0&&Array.isArray(o.catalogueScope)&&o.catalogueScope.length>0&&o.catalogueScope.every(a=>a.context?.kind==='individual'&&a.context.group===c.group&&a.context.material===c.material&&a.context.scale===c.scale&&typeof a.context.variant==='string'&&a.context.variant!==c.variant&&a.context.variant!=='Aggregate'&&!(a.context.variant==='Presupported'&&['Presupported Solid','Presupported Hollow'].includes(c.variant))&&!a.context.variant.includes('(review)')&&Array.isArray(a.matchingFiles)&&a.matchingFiles.length>0&&a.matchingFiles.every(k=>rows.some(r=>(r.fileKey??r.extractedName)===k&&(r.supplierModelId??r.modelId)===a.context.modelId&&r.role==='print'&&r.material===c.material&&r.scale===c.scale&&r.variant===a.context.variant)));
}
