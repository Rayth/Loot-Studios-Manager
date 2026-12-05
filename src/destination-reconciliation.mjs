import {createHash} from 'node:crypto';
import {win32} from 'node:path';
import {lstat,realpath} from 'node:fs/promises';
import {queueReadiness} from './queue-readiness.mjs';
import {categories} from './catalogue.ts';
const digest=x=>createHash('sha256').update(JSON.stringify(x)).digest('hex');
const reason='Recorded destination differs from approved desktop hierarchy; reconcile metadata first.';
const key=p=>p.toLowerCase();
const within=(a,b)=>key(a)===key(b)||key(a).startsWith(key(b)+'\\');
function segments(root,p){if(typeof p!=='string'||win32.normalize(p)!==p||!within(p,root)||key(p)===key(root))throw Error('Path is outside the configured library or not canonical.');const s=win32.relative(root,p).split('\\');if(s.some(x=>!x||x==='.'||x==='..'||/[<>:"/|?*\x00-\x1f]/.test(x)||/[. ]$/.test(x)||/^(con|prn|aux|nul|com[0-9]|lpt[0-9])(?:\.|$)/i.test(x)))throw Error('Unsafe path component.');return s;}
export async function inspectAbsent(root,p){try{const s=segments(root,p);let current=root;const rs=await lstat(root);if(!rs.isDirectory()||rs.isSymbolicLink()||key(await realpath(root))!==key(root))throw Error('Unsafe library root.');for(const part of s){current=win32.join(current,part);let st;try{st=await lstat(current);}catch(e){if(e.code==='ENOENT')return 'absent';throw e;}if(st.isSymbolicLink()||key(await realpath(current))!==key(current))throw Error('Unsafe or redirected path.');if(current!==p&&!st.isDirectory())throw Error('Non-directory ancestor.');}return 'present';}catch(e){return 'unsafe-or-unreadable: '+e.message;}}
// This stage never renames a directory or writes a management document.
export async function previewDestinationReconciliation(snapshot,settings,evidence,{inspect=inspectAbsent}={}){
 const queue=queueReadiness(snapshot,settings,evidence),root=settings.libraryRoot,base=win32.join(root,'Loot Studios'),mg=win32.join(base,'_Management');
 const changes=[],held=[];
 for(const r of queue.rows.filter(r=>r.state==='held')){
  const issues=[...r.reasons];if(issues.length!==1||issues[0]!==reason||!r.savedPath||!r.proposedPath){held.push({...r,reconciliationReasons:['Not a destination-only discrepancy.']});continue;}
  const id=new URL(r.url).pathname.split('/')[2],i=evidence.inv.bundles.find(x=>x.id===id),q=evidence.q.entries.find(x=>x.id===id),checks=[];
  try{for(const p of [r.savedPath,r.proposedPath]){const s=segments(root,p);if(s[0]!=='Loot Studios'||!categories.includes(s[1])||s.length<3)throw Error('Not a recognised supplier bundle path.');}if(!i||!q||i.status!=='pending'||q.status!=='pending'||i.desktop_manifest||i.desktop_publication_record||i.desktop_recovery_required||i.models?.length||i.storage_bytes>0)throw Error('Existing content or publication metadata requires review.');
   if(within(r.savedPath,r.proposedPath)||within(r.proposedPath,r.savedPath))throw Error('Old and proposed paths overlap.');
   for(const other of queue.rows.filter(x=>x.url!==r.url)){for(const p of [other.savedPath,other.proposedPath].filter(Boolean))if(within(r.proposedPath,p)||within(p,r.proposedPath)||within(r.savedPath,p)||within(p,r.savedPath))throw Error('Bundle path overlaps '+other.title);}
   for(const p of [r.savedPath,r.proposedPath,win32.join(mg,id+'-manifest.json'),win32.join(mg,'Desktop Manager','Manifests',id+'-manifest.json')]){const status=await inspect(root,p);checks.push({path:p,status});if(status!=='absent')throw Error('Existing or unsafe path requires review: '+p);}
   changes.push({url:r.url,title:r.title,before:r.savedPath,after:r.proposedPath,checks});
  }catch(e){held.push({...r,checks,reconciliationReasons:[e.message]});}
 }
 const copy=structuredClone(evidence);for(const c of changes)for(const rows of [copy.inv.bundles,copy.q.entries])rows.find(x=>x.url.replace(/\/$/,'')===c.url.replace(/\/$/,'')).bundle_path=c.after;
 const proposed=queueReadiness(snapshot,settings,copy);
 const report={schemaVersion:1,libraryRoot:root,queuePreviewSHA256:queue.previewSHA256,countsBefore:queue.counts,countsAfter:proposed.counts,changes,held,nextAfter:proposed.next,previewOnly:true,managementUpdated:false,directoriesRenamed:false};return {...report,previewSHA256:digest(report)};
}
