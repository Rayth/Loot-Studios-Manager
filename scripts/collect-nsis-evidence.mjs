// Read-only inspection of the exact local toolset and packaged installer. Not a licence approval.
import {readFile,readdir,mkdir,mkdtemp,writeFile,lstat,realpath,rm} from 'node:fs/promises';
import {spawnSync} from 'node:child_process';
import {join,relative,resolve,dirname,basename} from 'node:path';
import {fileURLToPath,pathToFileURL} from 'node:url';
import {hashFile,nsisCoreNotice,assertNsisCoreNotice} from './verify-release.mjs';
import {tmpdir} from 'node:os';
import {resolvePinnedNsis,nsisToolset,nsisOverrides,assertCompilerVersion} from './nsis-toolset.mjs';
import {assertNoWinShell} from './nsis-shortcut-templates.mjs';
import {assertApprovedPlugins,assertNoUnapprovedPayloadComponents} from './nsis-native-payload.mjs';
const root=dirname(dirname(fileURLToPath(import.meta.url)));
export const expectedBundles=[nsisToolset.label];
export function relevantToolFile(name){return /\.(?:dll|exe|nsh|nsi|chm|zip|7z|cmd|bin)$/i.test(name)||/^(?:copying|licen[cs]e|notice|copyright|readme|authors|source|version)(?:[._ -].*)?$/i.test(name);}
async function walk(dir,visit){const st=await lstat(dir);if(!st.isDirectory()||st.isSymbolicLink()||(await realpath(dir)).toLowerCase()!==resolve(dir).toLowerCase())throw Error('Redirected toolset directory refused.');for(const e of await readdir(dir,{withFileTypes:true})){const p=join(dir,e.name);if(e.isSymbolicLink())throw Error('Redirected toolset entry refused.');if(e.isDirectory())await walk(p,visit);else if(e.isFile())await visit(p);else throw Error('Unexpected toolset entry.');}}
export function compilerRelativePath(files){const candidates=files.filter(row=>row.path.toLowerCase()===nsisToolset.compiler.toLowerCase());if(candidates.length!==1)throw Error(`Expected exactly one Windows native compiler; found ${candidates.length}.`);return candidates[0].path;}
export {assertCompilerVersion};
function run(exe,args,env=process.env){const r=spawnSync(exe,args,{encoding:'utf8',timeout:120000,maxBuffer:32*1024*1024,windowsHide:true,shell:false,env});if(r.error||r.status!==0)throw Error(`Inspection command failed (${r.status??r.error?.message}): ${r.stderr??''}`);return r.stdout;}
// Parse only archive members after 7-Zip's technical-listing separator.
// Never execute the installer, the nested uninstaller or an extracted DLL.
export function embeddedMembers(listing,{nested=false,payloadFiles=[]}={}){
 const lines=listing.split(/\r?\n/);const separator=lines.findIndex(x=>x==='----------');
 if(separator<0)throw Error('No technical archive member list.');
 const members=lines.slice(separator+1).filter(x=>x.startsWith('Path = ')).map(x=>x.slice(7));
 const plugins=[],payloadDlls=[];
 const expected=new Map((nested?[]:payloadFiles).filter(f=>/\.dll$/i.test(f.path)).map(f=>[f.path.toLowerCase(),f]));
 for(const member of members.filter(x=>/\.dll$/i.test(x))){
  if(/^\$PLUGINSDIR[\\/][A-Za-z0-9_.-]+\.dll$/i.test(member)){plugins.push(member);continue;}
  const path=member.replace(/^\$INSTDIR[\\/]/i,'').replaceAll('\\','/');const row=expected.get(path.toLowerCase());
  if(!row||path!==row.path)throw Error(`Unexpected DLL member path: ${member}`);
  payloadDlls.push({member,...row});expected.delete(path.toLowerCase());
 }
 if(expected.size)throw Error('Missing native application DLL members: '+[...expected.keys()].join(', '));
 if(payloadFiles.length&&members.some(x=>/^\$PLUGINSDIR[\\/]app-.*\.(?:7z|zip)$/i.test(x)))throw Error('Unexpected embedded application archive.');
 if(new Set(plugins.map(x=>x.toLowerCase())).size!==plugins.length)throw Error('Duplicate embedded plug-in member.');
 // Native File /r embedding writes the nested uninstaller at the archive root.
 // The older archive-extraction layout used $R0. Recognize only those two
 // exact locations, with exactly one outer member and none in the nested list.
 const uninstallers=members.filter(x=>/^(?:\$R0[\\/])?Uninstall STL Library Manager\.exe$/i.test(x));
 if(!plugins.length||(!nested&&uninstallers.length!==1)||nested&&uninstallers.length)throw Error('Incomplete or ambiguous installer member list.');
 return {plugins,payloadDlls,uninstaller:nested?null:uninstallers[0]};
}
export function matchingPluginInputs(member,actual,bundles){
 const name=member.split(/[\\/]/).at(-1).toLowerCase();
 return bundles.flatMap(b=>b.files.filter(f=>f.path.toLowerCase().endsWith('/x86-unicode/'+name)&&f.sha256===actual.sha256&&f.size===actual.size).map(f=>({bundle:b.label,path:f.path})));
}
async function inspectEmbedded({seven,installer,listing,output,bundles,errors,payloadFiles}){
 const temporary=await mkdtemp(join(tmpdir(),'stl-nsis-inspect-'));const artifacts=[],nativePayloadDlls=[];
 try{
  async function extractOne(archive,member){
   const destination=await mkdtemp(join(temporary,'member-'));
   run(seven,['e','-aos','-spd','-o'+destination,'--',archive,member]);
   const entries=await readdir(destination);const name=member.split(/[\\/]/).at(-1);
   if(entries.length!==1||entries[0].toLowerCase()!==name.toLowerCase())throw Error('Unexpected extracted member set: '+member);
   const file=join(destination,entries[0]);return {file,...await hashFile(file)};
  }
  async function plugins(archive,scope,members){
   for(const member of members){try{const {file,...actual}=await extractOne(archive,member);const matches=matchingPluginInputs(member,actual,bundles);artifacts.push({scope,member,...actual,matches});if(matches.length!==1)errors.push(`${scope} ${member}: expected one exact x86-unicode cache match, found ${matches.length}.`);}catch(e){errors.push(`${scope} ${member}: ${e.message}`);}}
  }
  const outer=embeddedMembers(listing,{payloadFiles});await plugins(installer,'installer',outer.plugins);
  for(const row of outer.payloadDlls){try{const {file,...actual}=await extractOne(installer,row.member);if(actual.size!==row.size||actual.sha256!==row.sha256)throw Error('Native application DLL differs from production evidence.');nativePayloadDlls.push({path:row.path,member:row.member,...actual});}catch(e){errors.push(`${row.member}: ${e.message}`);}}
  try{const {file,...actual}=await extractOne(installer,outer.uninstaller);artifacts.push({scope:'installer',member:outer.uninstaller,...actual});const innerListing=run(seven,['l','-slt','--',file]);await writeFile(join(output,'uninstaller-listing.txt'),innerListing);const inner=embeddedMembers(innerListing,{nested:true});await plugins(file,'uninstaller',inner.plugins);}catch(e){errors.push('Nested uninstaller inspection incomplete: '+e.message);}
 }catch(e){errors.push('Embedded installer inspection incomplete: '+e.message);}
 finally{await rm(temporary,{recursive:true,force:true});}
 return {embedded:artifacts,nativePayloadDlls};
}
export async function collect({projectRoot=root,cache}={}){
 const pkg=JSON.parse(await readFile(join(projectRoot,'package.json'),'utf8'));const lock=JSON.parse(await readFile(join(projectRoot,'package-lock.json'),'utf8'));
 const release=join(projectRoot,'release'),report=JSON.parse(await readFile(join(release,'evidence','production-files.json'),'utf8'));
 const name=`STL-Library-Manager-${pkg.version}-Windows-x64-Setup.exe`,installer=join(release,name),binary=await hashFile(installer);
 if(report.version!==pkg.version||report.installer?.path!==name||binary.sha256!==report.installer.sha256||binary.size!==report.installer.size)throw Error('Installer does not match verified production evidence.');
 const seven=join(release,'win-unpacked','resources','7zip','7z.exe');const tool=await hashFile(seven);const dll=await hashFile(join(dirname(seven),'7z.dll'));
 for(const [path,actual] of [['resources/7zip/7z.exe',tool],['resources/7zip/7z.dll',dll]]){const row=report.files.find(x=>x.path===path);if(!row||row.sha256!==actual.sha256)throw Error('Bundled 7-Zip does not match production evidence.');}
 const output=await mkdtemp(join(release,'evidence','nsis-review-'));const errors=[],bundles=[];
 let listing='';try{listing=run(seven,['l','-slt','--',installer]);await writeFile(join(output,'installer-listing.txt'),listing);}catch(e){errors.push(e.message);}
 let toolsetArchive=null;
 try{
  if(nsisOverrides.some(k=>process.env[k]))throw Error('Custom NSIS toolset override present.');
  const {bundle:dir,archive}=await resolvePinnedNsis({projectRoot,cache});toolsetArchive=archive;
  const label=nsisToolset.label,files=[],notices=[];
  async function capture(file){const rel=relative(dir,file).replaceAll('\\','/');if(!relevantToolFile(basename(file)))return;const row={path:rel,...await hashFile(file)};files.push(row);if(/^(?:copying|licen[cs]e|notice|copyright|readme|authors|version)(?:[._ -].*)?$/i.test(basename(file))&&row.size<=2*1024*1024&&!/\.(?:exe|dll|zip|7z|chm)$/i.test(file)){const out=`nsis-1.2.1-notice-${notices.length+1}.txt`;await writeFile(join(output,out),await readFile(file),{flag:'wx'});notices.push({...row,evidence:out});}}
  // Only the Windows inputs and root-level bundle metadata are relevant.
  for(const entry of await readdir(dir,{withFileTypes:true})){if(entry.isFile())await capture(join(dir,entry.name));else if(entry.isSymbolicLink())throw Error('Redirected root toolset entry refused.');}
  await walk(join(dir,'windows'),capture);
  const compilerPath=compilerRelativePath(files);const version=run(join(dir,compilerPath),['/VERSION'],{...process.env,NSISDIR:join(dir,'windows')}).trim();assertCompilerVersion(version);
  bundles.push({label,compilerPath,compilerVersion:version,files,notices});
 }catch(e){errors.push('Modern NSIS toolset evidence incomplete: '+e.message);}
 const coreMatches=bundles.flatMap(b=>b.notices.filter(n=>n.path==='LICENSE'&&n.sha256===nsisCoreNotice.sha256&&n.size===nsisCoreNotice.size));
 if(coreMatches.length!==1)errors.push('Captured NSIS core LICENSE does not match the pinned NSIS 3.12 notice.');
 try{assertNsisCoreNotice(report.thirdPartyNotices?.find(n=>n.path===nsisCoreNotice.path)??{});}catch(e){errors.push(e.message);}
 try{const source=join(release,'win-unpacked','resources','legal','nsis','StdUtils.2018-10-27.Sources.tar');await writeFile(join(output,'stdutils-source-listing.txt'),run(seven,['l','-slt','--',source]));}catch(e){errors.push('StdUtils source inventory incomplete: '+e.message);}
 const {embedded,nativePayloadDlls}=listing?await inspectEmbedded({seven,installer,listing,output,bundles,errors,payloadFiles:report.files}):{embedded:[],nativePayloadDlls:[]};
 try{assertNoWinShell(embedded);assertNoUnapprovedPayloadComponents(report.files);const accepted=JSON.parse(await readFile(join(projectRoot,'legal','nsis','accepted-3.12-components.json'),'utf8'));assertApprovedPlugins(embedded,accepted.components);}catch(e){errors.push(e.message);}
 const elevate=report.files.find(f=>f.path==='resources/elevate.exe');
 const elevateMatches=elevate?bundles.flatMap(b=>b.files.filter(f=>f.path==='elevate.exe'&&f.sha256===elevate.sha256&&f.size===elevate.size).map(f=>({bundle:b.label,path:f.path}))):[];
 if(elevate&&pkg.build.nsis.packElevateHelper===false)errors.push('Unexpected packaged elevation helper.');
 if(elevate&&elevateMatches.length!==1)errors.push('Installed elevate.exe does not match exactly one cached input.');
 const summary={schemaVersion:2,toolset:{...nsisToolset,builderVersion:lock.packages['node_modules/electron-builder']?.version},toolsetArchive,embedded,nativePayloadDlls,coreNoticeMatches:coreMatches,elevate:elevate?{...elevate,matches:elevateMatches}:null,status:'requires-manual-licence-review',version:pkg.version,installer:{name,...binary},electronBuilder:lock.packages['node_modules/electron-builder']?.version,expectedBundles,bundles,listingCollected:!!listing,errors,limitations:['7-Zip may be unable to inspect some nested NSIS members; any extraction or matching errors require review.','Binary matches establish cache provenance, not corresponding-source or licence compliance. The archive checksum does not independently prove every extracted cache file is identical to the archive.','Licence notices and corresponding source obligations must be mapped to the actual embedded components; no automatic legal approval.']};
 await writeFile(join(output,'nsis-review.json'),JSON.stringify(summary,null,2)+'\n');console.log(`NSIS review evidence: ${output}\nManual review still required.`);return {output,summary};
}
if(process.argv[1]&&import.meta.url===pathToFileURL(resolve(process.argv[1])).href){if(process.platform!=='win32'){console.error('Run on the Windows build machine.');process.exitCode=1;}else collect().then(({summary})=>{if(summary.errors.length)process.exitCode=1;}).catch(e=>{console.error(e.message);process.exitCode=1;});}
