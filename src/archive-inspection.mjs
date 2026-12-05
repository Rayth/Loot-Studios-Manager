import {execFile} from 'node:child_process';
import {promisify} from 'node:util';
import {extname} from 'node:path';
// Inspection only. Extraction requires a separate central-directory and filesystem validation stage.
function component(s){return !!s&&s!=='.'&&s!=='..'&&!/[<>:"|?*\x00-\x1f]/.test(s)&&!/[. ]$/.test(s)&&! /^(?:con|prn|aux|nul|com[1-9¹²³]|lpt[1-9¹²³])(?:\.|$)/i.test(s)&&s.length<=255;}
export function parseArchiveListing(text,ext){
 const lines=text.replace(/^\uFEFF/,'').split(/\r?\n/),divider=lines.indexOf('----------');
 const expected={'.zip':/^zip$/,'.7z':/^7z$/,'.rar':/^Rar5?$/}[ext];
 if(!expected||divider<0||!lines.slice(0,divider).some(l=>l.startsWith('Type = ')&&expected.test(l.slice(7))))throw Error('Unrecognised archive listing or type.');
 const entries=[],seen=new Map();let fields=new Map(),total=0;
 function flush(){if(!fields.size)return;const f=Object.fromEntries(fields);fields=new Map();
  if(!f.Path||!/^\d+$/.test(f.Size??'')||!Number.isSafeInteger(Number(f.Size)))throw Error('Incomplete archive listing entry.');
  if(f.Encrypted==='+'||Object.entries(f).some(([k,v])=>/link|reparse|stream/i.test(k)&&v!==''&&v!=='-')||/(?:^|\s)[lpsbc][rwxstST-]{9}(?:\s|$)|^[A-Z_]*L[A-Z_]*(?:\s|$)/.test(f.Attributes??'')||/^[lpsbc]/.test(f.Mode??''))throw Error('Unsupported archive entry type.');
  const path=f.Path.replaceAll('\\','/');if(!path.split('/').every(component))throw Error('Unsafe archive member path.');
  const key=path.normalize('NFC').toLowerCase(),directory=f.Folder==='+'||/^D|(?:^|\s)d[rwxstST-]{9}(?:\s|$)/.test(f.Attributes??'');
  if(seen.has(key))throw Error('Duplicate archive member path.');seen.set(key,directory);
  if(f.CRC&&!/^[a-f0-9]{8}$/i.test(f.CRC))throw Error('Invalid archive CRC.');
  const bytes=Number(f.Size);if(!directory){total+=bytes;if(!Number.isSafeInteger(total))throw Error('Archive size exceeds supported range.');}
  entries.push({path,bytes,crc32:f.CRC?.toUpperCase()||null,directory});if(entries.length>100000)throw Error('Archive listing exceeds inspection limit.');
 }
 for(const line of [...lines.slice(divider+1),'']){if(!line){flush();continue;}const m=/^([A-Za-z][A-Za-z0-9 _-]*) = (.*)$/.exec(line);if(!m||fields.has(m[1]))throw Error('Ambiguous archive listing.');fields.set(m[1],m[2]);}
 for(const [key] of seen){let parent=key;while(parent.includes('/')){parent=parent.slice(0,parent.lastIndexOf('/'));if(seen.get(parent)===false)throw Error('Archive file-directory collision.');}}
 if(!entries.some(e=>!e.directory))throw Error('Archive has no files.');return entries;
}
export function memberKind(path){switch(extname(path).toLowerCase()){case '.stl':case '.obj':case '.3mf':return 'printable';case '.chitubox':case '.chitubox2':return 'Chitubox';case '.lys':return 'Lychee';case '.lyt':return 'Lychee Lite (excluded)';case '.pdf':case '.txt':case '.md':return 'documentation';case '.png':case '.jpg':case '.jpeg':case '.webp':return 'image';case '.zip':case '.7z':case '.rar':return 'nested archive';default:return 'review';}}
export async function listArchive(path,ext,sevenZip){let stdout;try{({stdout}=await promisify(execFile)(sevenZip,['l','-slt','-sccUTF-8','-t'+ext.slice(1),'--',path],{windowsHide:true,timeout:600000,maxBuffer:32*1024*1024,encoding:'utf8'}));}catch{throw Error('7-Zip listing failed.');}return parseArchiveListing(stdout,ext);}
export function describeMembers(entries,row,plan){const candidates=new Map();for(const c of [...row.contexts,...plan.rows.filter(r=>row.proposedCoverage.includes(r.id)).flatMap(r=>r.contexts)])if(c.kind==='individual'&&c.modelId)candidates.set(c.modelId,{modelId:c.modelId,model:c.model,group:c.group});const modelCandidates=[...candidates.values()];const counts={};let bytes=0;const members=entries.filter(e=>!e.directory).map(e=>{const kind=memberKind(e.path);counts[kind]=(counts[kind]??0)+1;bytes+=e.bytes;return {...e,kind};});return {memberCount:members.length,uncompressedBytes:bytes,counts,modelCandidates,members};}
