import {bundleUrl} from './supplier-catalogue.mjs';
import {createHash} from 'node:crypto';
import {mkdir,readFile,writeFile,rename,lstat,realpath} from 'node:fs/promises';
import {join,dirname,basename} from 'node:path';
import {randomUUID} from 'node:crypto';
import {approvedUrl} from './download-engine.mjs';
import {reassessPermanentCatalogue,verifiedCompletion} from './coverage-completion.mjs';
const hash=x=>createHash('sha256').update(JSON.stringify(x)).digest('hex');
const digest=x=>createHash('sha256').update(x).digest('hex');
const eq=(a,b)=>process.platform==='win32'?a?.toLowerCase()===b?.toLowerCase():a===b;
const safeError=e=>String(e?.message??e).replace(/https?:\/\/[^\s]+/g,'[URL redacted]').slice(0,500);
// Scan metadata only; never claim that the permanent file bytes were rehashed.
export async function readUpdateBaseline(root,entry){
 const dir=join(root,'Loot Studios','_Management','Desktop Manager','Publication Records'),path=entry.desktop_publication_record;
 if(typeof path!=='string'||!eq(dirname(path),dir)||!/^[a-z0-9-]+-publication-[a-f0-9-]{36}\.json$/.test(basename(path)))throw Error('No desktop publication baseline; verify the legacy bundle separately.');
 const st=await lstat(path);if(!st.isFile()||st.isSymbolicLink()||st.nlink!==1||st.size>64*1024*1024||!eq(await realpath(path),path))throw Error('Unsafe publication record.');
 const raw=await readFile(path);if(raw.length!==st.size||digest(raw)!==entry.desktop_publication_record_sha256)throw Error('Publication record fingerprint mismatch.');
 const record=JSON.parse(raw),p=record.approvedPlan;if(!p||record.bundle!==bundleUrl(entry.url)||!eq(record.libraryRoot,root)||!eq(record.bundlePath,entry.bundle_path)||p.bundle!==record.bundle||p.planHash!==record.planHash||record.publicationVerified!==true||record.coverageVerified!==true||!verifiedCompletion(p.outstanding?.completion,record.bundle,record.planHash,p.rows))throw Error('Completed desktop publication evidence required.');
 const {approvalToken,...body}=p;if(hash(body)!==approvalToken)throw Error('Publication approval mismatch.');
 const snapshot=p.supplierCatalogueSnapshot??p.supplierUpdate?.currentPlan??null;if(snapshot&&(snapshot.bundle!==record.bundle||hash(snapshot)!==record.planHash))throw Error('Publication catalogue snapshot fingerprint mismatch.');
 return {bundle:record.bundle,planHash:record.planHash,verifiedPlan:snapshot,recordSHA256:digest(raw),files:p.rows.map(r=>({...r,path:r.proposedPath})),outstanding:p.outstanding,filesVerified:p.rows.length,bundleCompleted:true,recoveryBaselineVerified:true};
}
export function compareSupplierUpdate(plan,baseline,supplementary,previous=null){
 const a=reassessPermanentCatalogue(plan,baseline,supplementary),old=previous?.verifiedPlan?.bundle===plan.bundle&&hash(previous.verifiedPlan)===baseline.planHash?previous.verifiedPlan:null;
 const priorContexts=old?old.rows.flatMap(r=>r.contexts.map(c=>({id:r.id,context:c}))):[...(baseline.outstanding?.coverage?.rows??[]).map(r=>({id:r.id,context:r.context})),...(baseline.outstanding?.coverage?.untestedAlternatives??[]).flatMap(r=>r.contexts.map(c=>({id:r.id,context:c})))];
 const known=new Set(priorContexts.map(r=>JSON.stringify([r.id,r.context]))),now=plan.rows.flatMap(r=>r.contexts.map(c=>({id:r.id,context:c}))),current=new Set(now.map(r=>JSON.stringify([r.id,r.context])));
 const changedContexts=now.filter(r=>!known.has(JSON.stringify([r.id,r.context]))),removedContexts=priorContexts.filter(r=>!current.has(JSON.stringify([r.id,r.context])));
 const oldModels=new Set(priorContexts.map(r=>r.context?.modelId).filter(Boolean));for(const f of baseline.files)oldModels.add(f.supplierModelId??f.modelId);
 const newModels=[...new Map(now.filter(r=>r.context.modelId&&!oldModels.has(r.context.modelId)).map(r=>[r.context.modelId,{id:r.context.modelId,name:r.context.model}])).values()];
 const ids=[...new Set([...a.added.map(r=>r.id),...(a.planChanged?changedContexts.filter(r=>old||['individual','reference','supplement'].includes(r.context.kind)).map(r=>r.id):[])])];
 return {status:!supplementary?.complete&&baseline.outstanding?.completion?.policy!=='routine-v2'?'needs-review':a.planChanged?'changed':'unchanged',planHash:a.planHash,previousPlanHash:a.previousPlanHash,added:a.added,noLongerAdvertised:a.noLongerAdvertised,newModels,changedContexts:a.planChanged?changedContexts:[],removedContexts:a.planChanged?removedContexts:[],contextBaseline:old?'full-verified-plan':'recorded-coverage-contexts',targetIds:ids,permanentFilesRehashed:false,sameSourceBytesVerified:false};
}
// HEAD only; follow redirects only through the existing delivery-host allowlist.
export async function probeDelivery(raw,fetcher=fetch,signal){
 try{let u=approvedUrl(raw);for(let i=0;i<5;i++){const r=await fetcher(u.href,{method:'HEAD',redirect:'manual',signal,headers:{'Accept-Encoding':'identity'}});await r.body?.cancel();if([301,302,303,307,308].includes(r.status)){const loc=r.headers.get('location');if(!loc)break;u=approvedUrl(new URL(loc,u).href);continue;}if(r.status!==200)return {status:r.status};if(/text\/html|application\/json|text\/plain/i.test(r.headers.get('content-type')||'')||!/^identity$/i.test(r.headers.get('content-encoding')||'identity'))return {status:'unverified'};const size=r.headers.get('content-length'),etag=r.headers.get('etag'),modified=r.headers.get('last-modified');return {status:200,bytes:size&&/^\d+$/.test(size)&&Number.isSafeInteger(Number(size))?Number(size):null,etag:etag?digest(etag):null,lastModified:modified&&Number.isFinite(Date.parse(modified))?new Date(modified).toISOString():null};}}catch{}return {status:'unavailable'};
}
export function compareRemoteHeaders(previous,current,exceptionIds=[]){
 const changed=[],possibleRestored=[];for(const [id,h] of Object.entries(current)){const old=previous?.[id];if(h.status!==200)continue;if(exceptionIds.includes(id))possibleRestored.push(id);if(old?.status===200&&['bytes','etag','lastModified'].some(k=>old[k]!=null&&h[k]!=null&&old[k]!==h[k]))changed.push(id);}return {changed,possibleRestored};
}
export function updateReportPath(dir,root){return join(dir,'Supplier Updates',hash(root.toLowerCase())+'.json');}
export async function loadUpdateReport(dir,root){try{const x=JSON.parse(await readFile(updateReportPath(dir,root),'utf8'));return x.schemaVersion===1&&eq(x.libraryRoot,root)?x:null;}catch(e){if(e.code==='ENOENT')return null;throw e;}}
export async function saveUpdateReport(dir,root,report){const p=updateReportPath(dir,root);await mkdir(dirname(p),{recursive:true});const data=JSON.stringify(report,null,2)+'\n',id=randomUUID(),tmp=p+'.'+id+'.tmp',history=join(dirname(p),'History',hash(root.toLowerCase()));await mkdir(history,{recursive:true});await writeFile(join(history,id+'.json'),data,{flag:'wx'});await writeFile(tmp,data,{flag:'wx'});await rename(tmp,p);}
export function summarizeUpdateReport(report){if(!report)return null;return {checkedAt:report.checkedAt,complete:report.complete,newCount:report.newCount,rows:report.rows.map(({url,title,status,change,error,remote})=>({url,title,status,added:change?.added?.length??0,removed:change?.noLongerAdvertised?.length??0,newModels:change?.newModels?.length??0,targets:change?.targetIds?.length??0,remoteChanged:remote?.changed?.length??0,possibleRestored:remote?.possibleRestored?.length??0,remoteUnavailable:remote?.unavailable??0,error}))};}
export const updateError=safeError;
