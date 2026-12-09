import {resolveNoExistingMatch} from './cross-bundle-policy.mjs';
import {lstat,realpath,readdir} from 'node:fs/promises';
import {join,win32,extname} from 'node:path';
import {fingerprint} from './archive-extraction.mjs';
const categories=new Set(['Fantasy','Sci-Fi','Freebies','Loot Rewards','Bonus Bundles','Welcome Packs','Special Projects']);
const same=(a,b)=>process.platform==='win32'?a.toLowerCase()===b.toLowerCase():a===b;
const key=r=>r.fileKey??r.extractedName;
export const requiresSlicerVerification=row=>!!row.publicationChecks?.length||/\.(lys|lyt|chitubox|chitubox2|chituboxpro|chitu|cbddlp|3mf)$/i.test(row.originalPath??'')||['Lychee','Chitubox','3MF'].includes(row.variant)||['Lychee','Chitubox'].includes(row.kind);
export function slicerPolicy(row){
 const ext=extname(row.originalPath).toLowerCase();
 if(row.kind==='Lychee'&&ext==='.lys'&&row.status==='classified'&&row.variant==='Lychee')return {status:'self-contained-by-format',basis:'Official Lychee Export Scene documentation: LYS contains objects and preparation data.',source:'https://docs.mango3d.io/doc/resin-documentation/resin-export/export-scene/',functionalTested:false};
 if(row.kind==='Chitubox'&&ext==='.chitubox'&&row.status==='classified'&&row.role==='print'&&row.material==='Resin'&&row.variant==='Chitubox')return {status:'self-contained-by-format',basis:'Official CHITUBOX documentation identifies the legacy .chitubox project as containing model and support data. Preserve the complete verified project bytes; no functional import test performed.',source:'https://docs.chitubox.com/en-US/chitubox/latest/introduction',functionalTested:false};
 if(row.kind==='printable'&&ext==='.3mf'&&row.status==='classified'&&row.role==='print'&&row.material==='FDM'&&row.variant==='3MF')return {status:'self-contained-by-format',basis:'3MF packages contain model geometry and project resources; publication preserves the complete verified package without unpacking or editing it. Format-level policy, not a slicer import test.',functionalTested:false};
 return {status:'unverified',basis:'Format or dependencies require separate verification.',functionalTested:false};
}
// Read-only traversal of the seven known supplier categories. No arbitrary paths
// from inventory, no traversal through links, and no management/staging scans.
export async function compareLibraryFiles(root,rows,/** @type {{exclude?:string[],progress?:(counts:{entries:number,files:number,hashed:number})=>void,maxEntries?:number,maxHashBytes?:number}} */ {exclude=[],progress=()=>{},maxEntries=500000,maxHashBytes=20*1024**3}={}){
 const bySize=new Map();for(const r of rows){if(!Number.isSafeInteger(r.bytes)||r.bytes<1||!/^([a-f0-9]{64})$/.test(r.sha256))throw Error('Invalid verified fingerprint.');const list=bySize.get(r.bytes)??[];list.push(r);bySize.set(r.bytes,list);}
 const matches=[],issues=[];let entries=0,files=0,hashed=0,hashedBytes=0,stopped=false,issueCount=0;
 const issue=(p,reason)=>{issueCount++;if(issues.length<100)issues.push({path:p,reason});};
 const safe=async(p,dir)=>{const s=await lstat(p);if(s.isSymbolicLink()||!(dir?s.isDirectory():s.isFile())||!same(await realpath(p),p))throw Error('Non-canonical, linked or unexpected entry.');return s;};
 const skip=p=>exclude.some(e=>same(p,e));
 const walk=async(p,depth)=>{if(stopped||skip(p))return;if(depth>64){issue(p,'Depth limit reached');return;}let contents;try{await safe(p,true);contents=await readdir(p,{withFileTypes:true});}catch{issue(p,'Directory unsafe or unreadable');return;}
  for(const e of contents){if(stopped)return;const path=join(p,e.name);if(skip(path))continue;if(++entries>maxEntries){issue(path,'Entry limit reached');stopped=true;return;}if(entries%1000===0)progress({entries,files,hashed});
   if(e.isSymbolicLink()){issue(path,'Link skipped');continue;}if(e.isDirectory()){await walk(path,depth+1);continue;}if(!e.isFile()){issue(path,'Unexpected entry type');continue;}
   try{const s=await lstat(path);if(!s.isFile()||s.isSymbolicLink())throw Error('Unexpected file type');files++;if(!bySize.has(s.size))continue;await safe(path,false);if(s.nlink!==1)throw Error('Hard-linked file');if(hashedBytes+s.size>maxHashBytes){issue(path,'Hash byte limit reached');stopped=true;return;}hashedBytes+=s.size;const actual=await fingerprint(path,{crc:false});hashed++;if(actual.bytes!==s.size)throw Error('File changed');const equal=bySize.get(s.size).filter(r=>r.sha256===actual.sha256);if(equal.length)matches.push({path,bytes:actual.bytes,sha256:actual.sha256,matchingFiles:equal.map(r=>({fileKey:key(r),model:r.model,variant:r.variant,proposedPath:r.proposedPath})),disposition:'retain-pending-review'});
   }catch{issue(path,'Candidate file unsafe, changed or unreadable');}
  }
 };
 try{await safe(root,true);const children=await readdir(root,{withFileTypes:true});for(const e of children){if(categories.has(e.name))await walk(join(root,e.name),1);else if(e.name!=='_Management')issue(join(root,e.name),'Outside recognised supplier categories; not scanned');}}catch(e){issue(root,e.code==='ENOENT'?'Supplier root does not exist':'Supplier root unsafe or unreadable');}
 return {entries,files,hashed,hashedBytes,matches,issues,issueCount,complete:!stopped&&issueCount===0,scope:'Existing recognised supplier category directories only; current bundle excluded.'};
}
export async function finalContentReview(report,audit,{progress=()=>{},scan=compareLibraryFiles}={}){
 if(report.bundle!==audit.bundle||report.planHash!==audit.planHash||report.libraryRoot!==audit.libraryRoot||report.publicationPerformed!==false||audit.publicationPerformed!==false||report.filesVerified!==report.results.length||audit.filesVerified!==report.filesVerified||report.planned!==audit.planned)throw Error('Incompatible final review evidence.');
 const rows=report.results.filter(r=>r.destinationStatus==='planned');
 const dependencies=rows.filter(requiresSlicerVerification).map(r=>({fileKey:key(r),sha256:r.sha256,originalPath:r.originalPath,proposedPath:r.proposedPath,...slicerPolicy(r)}));
 const rel=win32.relative(report.libraryRoot,report.bundlePath).split('\\');if(rel[0]!=='Loot Studios'||!categories.has(rel[1])||rel.length<3||rel.some(s=>!s||s==='..'||s==='.'||/[/:]/.test(s)))throw Error('Unsafe bundle scope.');
 const root=join(report.libraryRoot,'Loot Studios'),exclude=join(report.libraryRoot,...rel);
 progress({entries:0,files:0,hashed:0});
 const library=await scan(root,rows,{exclude:[exclude],progress});
 const duplicates=audit.duplicateGroups.map(g=>{const redundant=report.results.filter(r=>r.duplicateOf&&r.destinationStatus==='excluded'&&r.sha256===g.sha256&&r.bytes===g.bytes);return {...g,disposition:redundant.length?'verified-redundant-source-members':'retain-all-planned-placements',reason:redundant.length?'Identical redundant members share their verified placement; distinct variants remain separate.':'Preserve complete variants and provenance; no automatic duplicate removal.',...(redundant.length?{redundantSources:redundant.map(r=>({fileKey:r.fileKey??r.extractedName,duplicateOf:r.duplicateOf,sourceId:r.sourceId,originalPath:r.originalPath,proposedPath:r.proposedPath}))}:{})};});
 return {schemaVersion:1,bundle:report.bundle,libraryRoot:report.libraryRoot,stagingDirectory:report.stagingDirectory,extractionDirectory:report.extractionDirectory,planHash:report.planHash,reviewedAt:new Date().toISOString(),filesVerified:report.filesVerified,planned:report.planned,reviewCount:report.reviewCount,dependencies,dependencyCounts:{selfContainedByFormat:dependencies.filter(r=>r.status==='self-contained-by-format').length,unverified:dependencies.filter(r=>r.status==='unverified').length,functionallyTested:0},duplicateGroups:duplicates,libraryComparison:library,crossBundle:resolveNoExistingMatch(audit.crossBundle,library),coverage:audit.coverage,existingDestinationCounts:audit.existingDestinationCounts,issues:audit.issues,coverageVerified:false,publicationPerformed:false,previewOnly:true};
}
