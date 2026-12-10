// Evidence-only: copy the exact shipped legal resources and corresponding
// source into a separate downloadable directory. No publication or legal approval.
import {createHash} from 'node:crypto';
import {readFile,writeFile,mkdir,lstat,realpath} from 'node:fs/promises';
import {join,dirname,resolve} from 'node:path';
import {fileURLToPath,pathToFileURL} from 'node:url';
import {hashFile} from './verify-release.mjs';
import {assertReleaseVersion} from './release-version.mjs';
const root=dirname(dirname(fileURLToPath(import.meta.url)));
export const thirdPartyPaths=Object.freeze([
 'LICENSE.electron.txt','LICENSES.chromium.html',
 ...['License.txt','Source-License.txt','copying.txt','7z2606-src.7z'].map(n=>'resources/legal/7zip/'+n),
 ...['NSIS-3.12-COPYING.txt','UAC-LICENSE.txt','StdUtils-LGPL.txt','StdUtils-LGPL-CLARIFICATION.txt','StdUtils-README.txt','StdUtils.2018-10-27.Sources.tar'].map(n=>'resources/legal/nsis/'+n)
]);
export const distributionPaths=Object.freeze([...thirdPartyPaths,'resources/legal/LICENSE.txt','resources/legal/THIRD-PARTY-NOTICES.md']);
const sha=bytes=>createHash('sha256').update(bytes).digest('hex');
const validRow=r=>r&&Number.isSafeInteger(r.size)&&r.size>0&&/^[a-f0-9]{64}$/.test(r.sha256);
const same=(a,b)=>validRow(a)&&validRow(b)&&a.size===b.size&&a.sha256===b.sha256;
function exact(rows,path){const found=rows.filter(r=>r.path===path);if(found.length!==1||!validRow(found[0]))throw Error(`Missing or ambiguous verified legal material: ${path}`);return found[0];}
export function distributionRows(report){
 if(report?.schemaVersion!==1||!Array.isArray(report.files)||!Array.isArray(report.thirdPartyNotices)||report.thirdPartyNotices.length!==thirdPartyPaths.length)throw Error('Unexpected production legal evidence.');
 if(new Set(report.files.map(r=>String(r.path).toLowerCase())).size!==report.files.length)throw Error('Ambiguous production inventory.');
 return distributionPaths.map(path=>{
  const row=exact(report.files,path);
  if(thirdPartyPaths.includes(path)&&!same(row,exact(report.thirdPartyNotices,path)))throw Error(`Legal evidence mismatch: ${path}`);
  return {path,size:row.size,sha256:row.sha256};
 });
}
async function regularDirectory(dir){const s=await lstat(dir);if(!s.isDirectory()||s.isSymbolicLink()||(await realpath(dir)).toLowerCase()!==resolve(dir).toLowerCase())throw Error(`Unsafe distribution directory: ${dir}`);}
export async function prepareDistributionMaterials({projectRoot=root,sourceCommit=process.env.GITHUB_SHA}={}){
 if(!/^[a-f0-9]{40}$/.test(sourceCommit??''))throw Error('Invalid distribution source commit.');
 const release=join(projectRoot,'release'),unpacked=join(release,'win-unpacked'),evidence=join(release,'evidence');
 for(const dir of [release,unpacked,evidence])await regularDirectory(dir);
 const report=JSON.parse(await readFile(join(evidence,'production-files.json'),'utf8'));
 const pkg=JSON.parse(await readFile(join(projectRoot,'package.json'),'utf8'));
 const version=assertReleaseVersion(pkg.version);
 const name=`STL-Library-Manager-${version}-Windows-x64-Setup.exe`;
 if(report.version!==version||report.installer?.path!==name||!same(report.installer,await hashFile(join(release,name))))throw Error('Distribution installer identity mismatch.');
 const rows=distributionRows(report),data=[];
 // Validate all inputs before creating the output. Only fixed paths are used.
 for(const row of rows){const file=join(unpacked,...row.path.split('/'));await regularDirectory(dirname(file));if(!same(row,await hashFile(file)))throw Error(`Distribution material mismatch: ${row.path}`);const bytes=await readFile(file);if(!same(row,{size:bytes.length,sha256:sha(bytes)}))throw Error(`Distribution material changed: ${row.path}`);data.push({row,bytes});}
 const output=join(release,'distribution-materials');await mkdir(output);await regularDirectory(output);
 for(const {row,bytes} of data){const file=join(output,...row.path.split('/'));await mkdir(dirname(file),{recursive:true});await regularDirectory(dirname(file));await writeFile(file,bytes,{flag:'wx'});if(!same(row,await hashFile(file)))throw Error(`Distribution copy mismatch: ${row.path}`);}
 const manifest={schemaVersion:1,status:'verified-materials-not-release-approval',version:pkg.version,sourceCommit,installer:report.installer,files:rows};
 const json=JSON.stringify(manifest,null,2)+'\n';await writeFile(join(output,'distribution-materials.json'),json,{flag:'wx'});await writeFile(join(evidence,'distribution-materials.json'),json,{flag:'wx'});
 console.log(`Verified ${rows.length} separate distribution materials; publication and legal review remain manual.`);return manifest;
}
if(process.argv[1]&&import.meta.url===pathToFileURL(resolve(process.argv[1])).href)prepareDistributionMaterials().catch(e=>{console.error(e.message);process.exitCode=1;});
