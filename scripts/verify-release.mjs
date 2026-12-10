import {createHash} from 'node:crypto';
import {createReadStream} from 'node:fs';
import {lstat, readdir, readFile, mkdir, writeFile, realpath} from 'node:fs/promises';
import {join, relative, resolve, dirname} from 'node:path';
import {fileURLToPath, pathToFileURL} from 'node:url';
import {createRequire} from 'node:module';
import {validateBundledManifest} from '../src/bundled-seven-zip.mjs';
import {artifacts} from './prepare-7zip.mjs';
import {assertAlternateFFmpeg,assertAlternateFFmpegConfig} from './runtime-ffmpeg.mjs';
const root=dirname(dirname(fileURLToPath(import.meta.url)));
const require=createRequire(import.meta.url);
const slash=s=>s.replaceAll('\\','/');
export async function hashFile(file){const st=await lstat(file);if(!st.isFile()||st.isSymbolicLink()||st.nlink!==1)throw Error(`Unsafe artifact: ${file}`);const hash=createHash('sha256');for await(const chunk of createReadStream(file))hash.update(chunk);return {size:st.size,sha256:hash.digest('hex')};}
async function regularDirectory(dir){const st=await lstat(dir);if(!st.isDirectory()||st.isSymbolicLink()||(await realpath(dir)).toLowerCase()!==resolve(dir).toLowerCase())throw Error(`Unsafe artifact directory: ${dir}`);}
export async function inventory(directory){await regularDirectory(directory);const files=[];async function walk(dir){for(const entry of await readdir(dir,{withFileTypes:true})){const path=join(dir,entry.name);if(entry.isDirectory()){await regularDirectory(path);await walk(path);}else {if(!entry.isFile())throw Error(`Unexpected package entry: ${path}`);files.push({path:slash(relative(directory,path)),...await hashFile(path)});}}}await walk(directory);return files.sort((a,b)=>a.path.localeCompare(b.path));}
export function assertArchiveEntries(entries,pkg){const paths=entries.map(s=>slash(s).replace(/^\/+/,''));const allowedRoots=new Set(['desktop','src','assets','vendor','package.json',...pkg.build.files.filter(x=>!x.includes('/')&&!x.includes('*'))]);for(const path of paths){if(!path||!allowedRoots.has(path.split('/')[0])||path.split('/').some(s=>s==='..')||path==='src/cli.ts'||(path.startsWith('vendor/')&&!['vendor/7zip','vendor/7zip/manifest.json'].includes(path)))throw Error(`Unexpected application archive entry: ${path}`);}for(const name of [pkg.main,'desktop/index.html','desktop/preload.cjs','desktop/renderer.js','package.json','vendor/7zip/manifest.json'])if(!paths.includes(name))throw Error(`Missing application archive entry: ${name}`);}
// ASAR listPackage returns host-native paths with a leading separator. Its
// extractFile lookup also expects host-native separators (not portable paths).
// Keep canonical names for policy checks, but use the exact listed relative
// name for extraction. Never fall back to an external manifest or disk file.
export function archiveExtractor(entries,adapter,archive){
 const names=new Map();
 for(const entry of entries){
  const native=entry.replace(/^[/\\]+/,'');
  const canonical=slash(native);
  if(names.has(canonical))throw Error(`Ambiguous application archive entry: ${canonical}`);
  names.set(canonical,native);
 }
 return name=>{
  const native=names.get(name);
  if(native===undefined)throw Error(`Missing application archive entry: ${name}`);
  return adapter.extractFile(archive,native);
 };
}
export function verifyBundledTool(extract,must){
 const manifest=validateBundledManifest(JSON.parse(extract('vendor/7zip/manifest.json').toString()));
 for(const [name,hash] of Object.entries(manifest.files))if(must('resources/7zip/'+name).sha256!==hash)throw Error(`Bundled tool mismatch: ${name}`);
}
// electron-builder may exclude extraResources from app.asar. Legal resources must
// exist outside the archive; if a duplicate is present inside, verify it as well.
const legalDocuments=['LICENSE.txt','PRIVACY.md','THIRD-PARTY-NOTICES.md','USER-GUIDE.md','SECURITY.md','COPYRIGHT.md','BRANDING.md','CODE-SIGNING.md'];
export async function verifyLegalResources({projectRoot,must,entries,extract}){
 const paths=new Set(entries.map(s=>slash(s).replace(/^\/+/,'')));
 for(const name of legalDocuments){
  const original=await readFile(join(projectRoot,name));
  const expected=await hashFile(join(projectRoot,name));
  if(!expected.size||must('resources/legal/'+name).sha256!==expected.sha256)throw Error(`Legal document mismatch: legal/${name}`);
  if(paths.has(name)&&!Buffer.from(extract(name)).equals(original))throw Error(`Packed legal notice mismatch: ${name}`);
 }
}
// Compare shipped third-party notices byte-for-byte with the build inputs, not
// just their presence. NSIS stub/plugin licences require a separate review.
// Exact bytes from NSIS-Dev/nsis tag v312, COPYING (Git blob 2eb41cc7dae4348be02a1b26b5b308b46f1f94d2).
// The upstream nsis@1.2.1 combine script copies that file to its root LICENSE.
export const nsisCoreNotice={path:'resources/legal/nsis/NSIS-3.12-COPYING.txt',size:15488,sha256:'6cc665347be5c84b76bf0fd6f85fbb0c33261e89b3408aa3e3e55dbe95e12d89'};
export function assertNsisCoreNotice(actual){
 if(actual.size!==nsisCoreNotice.size||actual.sha256!==nsisCoreNotice.sha256)throw Error('NSIS core notice mismatch.');
 return {path:nsisCoreNotice.path,size:actual.size,sha256:actual.sha256};
}
export async function verifyNsisCoreNotice({must}){return assertNsisCoreNotice(must(nsisCoreNotice.path));}
export async function verifyThirdPartyNotices({projectRoot,must}){
 const inputs=[
  ['node_modules/electron/dist/LICENSE','LICENSE.electron.txt'],
  ['node_modules/electron/dist/LICENSES.chromium.html','LICENSES.chromium.html'],
  ...['License.txt','Source-License.txt','copying.txt','7z2606-src.7z'].map(name=>['vendor/7zip/'+name,'resources/legal/7zip/'+name])
 ];
 const verified=[];
 for(const [input,path] of inputs){
  const expected=await hashFile(join(projectRoot,input));
  const actual=must(path);
  if(!expected.size||actual.size!==expected.size||actual.sha256!==expected.sha256)throw Error(`Third-party notice mismatch: ${path}`);
  verified.push({path,...expected});
 }
 return verified;
}
export async function verifyRelease({projectRoot=root,asar}={}){const pkg=JSON.parse(await readFile(join(projectRoot,'package.json'),'utf8'));const release=join(projectRoot,'release'),unpacked=join(release,'win-unpacked');await regularDirectory(release);const files=await inventory(unpacked);const byPath=new Map(files.map(f=>[f.path,f]));const must=name=>{const f=byPath.get(name);if(!f||!f.size)throw Error(`Missing production file: ${name}`);return f;};for(const name of ['STL Library Manager.exe','LICENSE.electron.txt','LICENSES.chromium.html','resources/app.asar','resources/7zip/7z.exe','resources/7zip/7z.dll','resources/legal/7zip/License.txt','resources/legal/7zip/Source-License.txt','resources/legal/7zip/copying.txt','resources/legal/7zip/7z2606-src.7z'])must(name);for(const item of pkg.build.extraResources.filter(r=>r.from.endsWith('.md')||r.from==='LICENSE.txt')){if(must('resources/'+item.to).sha256!==(await hashFile(join(projectRoot,item.from))).sha256)throw Error(`Legal document mismatch: ${item.to}`);}
 assertAlternateFFmpegConfig(pkg,JSON.parse(await readFile(join(projectRoot,'package-lock.json'),'utf8')));
 const runtimeFFmpeg=assertAlternateFFmpeg(must('ffmpeg.dll'));
 if(must('resources/legal/7zip/7z2606-src.7z').sha256!==artifacts.source.sha256)throw Error('Bundled source archive mismatch.');
 const archive=join(unpacked,'resources','app.asar');const adapter=asar??require('@electron/asar');const entries=adapter.listPackage(archive);assertArchiveEntries(entries,pkg);const extract=archiveExtractor(entries,adapter,archive);const packed=JSON.parse(extract('package.json').toString());if(packed.version!==pkg.version||packed.name!==pkg.name||packed.license!==pkg.license)throw Error('Packed identity mismatch.');verifyBundledTool(extract,must);await verifyLegalResources({projectRoot,must,entries,extract});
 const {verifyComponentLegal,assertNoElevationHelper}=await import('./nsis-component-legal.mjs');
 assertNoElevationHelper(files);
 const thirdPartyNotices=await verifyThirdPartyNotices({projectRoot,must});
 thirdPartyNotices.push(await verifyNsisCoreNotice({projectRoot,must}),...await verifyComponentLegal({projectRoot,must}));
 const {payloadPolicy,renderPayloadInclude}=await import('./installer-payload.mjs');
 const policy=payloadPolicy(files.map(f=>f.path));
 const generated=await readFile(join(projectRoot,'assets','stage6b-payload.generated.nsh'),'utf8');
 if(generated!==renderPayloadInclude(policy))throw Error('Installer payload allowlist does not match the final unpacked artifact.');
 const installer=`STL-Library-Manager-${pkg.version}-Windows-x64-Setup.exe`;const binary=await hashFile(join(release,installer));if(!binary.size)throw Error('Empty installer.');return {schemaVersion:1,version:pkg.version,installer:{path:installer,...binary},files,thirdPartyNotices,runtimeFFmpeg};}
async function main(){const report=await verifyRelease();const output=join(root,'release','evidence');await mkdir(output,{recursive:true});await regularDirectory(output);for(const [name,data] of [['production-files.json',JSON.stringify(report,null,2)+'\n'],['SHA256SUMS.txt',`${report.installer.sha256}  ${report.installer.path}\n`]]){const path=join(output,name);try{await hashFile(path);}catch(e){if(e.code!=='ENOENT')throw e;}await writeFile(path,data);}console.log(`Verified unpacked application (${report.files.length} files) and hashed ${report.installer.path}.`);}
if(process.argv[1]&&import.meta.url===pathToFileURL(resolve(process.argv[1])).href)main().catch(e=>{console.error(e.message);process.exitCode=1;});
