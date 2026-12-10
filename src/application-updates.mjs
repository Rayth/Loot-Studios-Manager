// Deliberately metadata-only: no credentials, supplier session, download, execution or install.
export const officialReleasesPage='https://github.com/Rayth/STL-Library-Manager/releases';
export const officialReleasesAPI='https://api.github.com/repos/Rayth/STL-Library-Manager/releases?per_page=30';
const maxBytes=1024*1024, maxReleases=30;
const versionPattern=/^(0|[1-9]\d{0,8})\.(0|[1-9]\d{0,8})\.(0|[1-9]\d{0,8})(?:-beta\.([1-9]\d{0,8}))?$/;
function parseVersion(value){
 if(typeof value!=='string')return null;
 const m=versionPattern.exec(value);if(!m||m[0]!==value)return null;
 return {value,parts:m.slice(1,4).map(Number),beta:m[4]===undefined?null:Number(m[4])};
}
function compare(a,b){for(let i=0;i<3;i++)if(a.parts[i]!==b.parts[i])return a.parts[i]-b.parts[i];return (a.beta??Infinity)===(b.beta??Infinity)?0:a.beta===null?1:b.beta===null?-1:a.beta-b.beta;}
const record=v=>v!==null&&typeof v==='object'&&!Array.isArray(v);
function asset(release,name){const rows=release.assets.filter(a=>record(a)&&a.name===name);return rows.length===1&&rows[0].state==='uploaded'&&Number.isSafeInteger(rows[0].size)&&rows[0].size>0?rows[0]:null;}
/** Select public release metadata only. Asset presence and GitHub digest are not release approval or signature verification. */
export function selectApplicationUpdate(releases,currentVersion,includeBeta=false){
 const current=parseVersion(currentVersion);if(!current||typeof includeBeta!=='boolean')throw Error('Unsupported installed version or update channel.');
 if(!Array.isArray(releases)||releases.length>maxReleases||releases.some(r=>!record(r)))throw Error('Unexpected official release metadata.');
 const eligible=[], incomplete=[], seen=new Set();
 for(const r of releases){
  if(r.draft!==false||typeof r.prerelease!=='boolean'||typeof r.tag_name!=='string'||!r.tag_name.startsWith('v')||typeof r.published_at!=='string'||!Number.isFinite(Date.parse(r.published_at)))continue;
  const v=parseVersion(r.tag_name.slice(1));if(!v||r.prerelease!==(v.beta!==null)||(!includeBeta&&v.beta!==null)||compare(v,current)<=0)continue;
  if(seen.has(v.value))throw Error('Ambiguous official release metadata.');seen.add(v.value);
  if(!Array.isArray(r.assets)||r.assets.length>100){incomplete.push(v);continue;}
  const prefix=`STL-Library-Manager-${v.value}`,installer=asset(r,`${prefix}-Windows-x64-Setup.exe`);
  if(!installer||typeof installer.digest!=='string'||!/^sha256:[a-f0-9]{64}$/.test(installer.digest)||!asset(r,`${prefix}-Source.zip`)||!asset(r,'SHA256SUMS.txt')||!asset(r,'RELEASE-MANIFEST.json')){incomplete.push(v);continue;}
  eligible.push({v,installer});
 }
 eligible.sort((a,b)=>compare(b.v,a.v));incomplete.sort((a,b)=>compare(b,a));
 const best=eligible[0];
 // A full page may hide a newer release; do not claim to have checked every release.
 if(releases.length===maxReleases||(incomplete.length&&(!best||compare(incomplete[0],best.v)>=0)))return {status:'incomplete',currentVersion};
 if(!best)return {status:'no-newer-release',currentVersion};
 return {status:'available',currentVersion,version:best.v.value,prerelease:best.v.beta!==null,installerBytes:best.installer.size,installerSHA256:best.installer.digest.slice(7)};
}
/** No upstream URL, response body, credentials or error text leaves this module. */
export async function checkApplicationUpdate(currentVersion,includeBeta=false,{fetcher=globalThis.fetch,timeoutMs=10000}={}){
 if(!parseVersion(currentVersion)||typeof includeBeta!=='boolean')return {status:'unsupported-version',currentVersion};
 try{
  const response=await fetcher(officialReleasesAPI,{method:'GET',redirect:'error',credentials:'omit',cache:'no-store',headers:{Accept:'application/vnd.github+json','User-Agent':'STL-Library-Manager-update-check','X-GitHub-Api-Version':'2022-11-28'},signal:AbortSignal.timeout(timeoutMs)});
  if(response.status!==200||response.redirected||response.url&&response.url!==officialReleasesAPI){await response.body?.cancel();return {status:response.status===403||response.status===429?'rate-limited':'unavailable',currentVersion};}
  const length=response.headers.get('content-length'),type=response.headers.get('content-type');
  if(length!==null&&(!/^\d+$/.test(length)||Number(length)>maxBytes)||!type||!/^application\/(?:json|vnd\.github\+json)(?:\s*;|$)/i.test(type)||!response.body){await response.body?.cancel();return {status:'invalid-metadata',currentVersion};}
  const reader=response.body.getReader();const chunks=[];let bytes=0;
  try{for(;;){const {value,done}=await reader.read();if(done)break;bytes+=value.byteLength;if(bytes>maxBytes){await reader.cancel();return {status:'invalid-metadata',currentVersion};}chunks.push(Buffer.from(value));}}finally{reader.releaseLock();}
  try{return selectApplicationUpdate(JSON.parse(new TextDecoder('utf-8',{fatal:true}).decode(Buffer.concat(chunks))),currentVersion,includeBeta);}catch{return {status:'invalid-metadata',currentVersion};}
 }catch{return {status:'unavailable',currentVersion};}
}
