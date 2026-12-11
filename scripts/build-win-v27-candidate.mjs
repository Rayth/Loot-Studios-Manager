// The v27 builder is ESM. Redirect only the exact reviewed NSIS template
// binding in memory during the reviewed build; never patch installed files.
import {registerHooks,createRequire} from 'node:module';
import {readFile,mkdtemp,rm,mkdir,writeFile} from 'node:fs/promises';
import {join,dirname,resolve} from 'node:path';
import {fileURLToPath,pathToFileURL} from 'node:url';
import {tmpdir} from 'node:os';
import {assertHostedCandidate,verifyNativeCandidate,verifyPromotedCandidate,sha256} from './beta-native-candidate.mjs';
import {assertNsisConfiguration,resolvePinnedNsis,experimentalBuilderVersion} from './nsis-toolset.mjs';
import {directCompiler,smokeNativeCompiler} from './build-win.mjs';
import {prepareShortcutOverlay,gitBlob} from './nsis-shortcut-templates.mjs';
import {nativePayloadOptions} from './nsis-native-payload.mjs';
import {assertAlternateFFmpegConfig} from './runtime-ffmpeg.mjs';
import {assertLockedReleaseVersion} from './release-version.mjs';
export const reviewedV27Templates=Object.freeze([
 {path:'include/installer.nsh',blob:'b6dcc0d5b9c6634efd02b5a323096e424164ea35',counts:{SetLnkAUMI:5,UninstShortcut:2,UninstAppUserModelId:0}},
 {path:'uninstaller.nsh',blob:'5288b27e1eea057d4df42d0c15307dc59bd0b127',counts:{SetLnkAUMI:0,UninstShortcut:2,UninstAppUserModelId:1}}
]);
// The upstream v27 installSection writes a marker solely for electron-updater.
// We ship no automatic updater and require installed files to match the exact
// unpacked payload. Remove the reviewed block, not the safety assertion.
export const reviewedV27InstallSection=Object.freeze({path:'installSection.nsh',blob:'ba85784c5ccb3b2390fa9931df17e5d6d20e37e4'});
const updaterMarkerBlock=String.raw`# Self-identify the install method for the auto-updater (parity with the Linux `+'`package-type`'+String.raw` marker).
# This is the only install-time signal that differs between nsis and nsis-web — the app payload itself is
# byte-identical (both targets share one app archive). electron-updater reads this to default
# disableWebInstaller=false for nsis-web installs.
FileOpen $0 "$INSTDIR\resources\package-type" w
!ifdef APP_PACKAGE_URL
  FileWrite $0 "nsis-web"
!else
  FileWrite $0 "nsis"
!endif
FileClose $0
ClearErrors
`;
export function removeV27UpdaterMarker(source){
 const reviewedContext='!insertmacro installApplicationFiles\n\n'+updaterMarkerBlock+'\n!insertmacro registryAddInstallInfo';
 if(source.split(reviewedContext).length!==2)throw Error('Unreviewed v27 updater package marker block.');
 const result=source.replace(reviewedContext,'!insertmacro installApplicationFiles\n\n!insertmacro registryAddInstallInfo');
 if(/package-type/i.test(result))throw Error('Unexpected v27 package marker reference remains.');
 return result;
}
export function verifiedV27InstallSection(bytes){
 if(gitBlob(bytes)!==reviewedV27InstallSection.blob)throw Error('Unreviewed v27 installSection template bytes.');
 return removeV27UpdaterMarker(bytes.toString('utf8'));
}
export function redirectTemplateBinding(source,overlay){
 const pattern=/^export const nsisTemplatesDir = getTemplatePath\(["']nsis["']\);?\r?$/gm;
 if([...source.matchAll(pattern)].length!==1)throw Error('Unreviewed v27 NSIS ESM template binding.');
 return source.replace(pattern,()=>`export const nsisTemplatesDir = ${JSON.stringify(overlay)};`);
}
export function templateLoadHook(moduleUrl,original,overlay,onUse){
 return (url,context,nextLoad)=>{
  const result=nextLoad(url,context);
  if(url!==moduleUrl)return result;
  if(result.format!=='module'||result.source==null)throw Error('Unexpected v27 NSIS module format.');
  const bytes=typeof result.source==='string'?Buffer.from(result.source):Buffer.from(result.source);
  if(!bytes.equals(original))throw Error('V27 NSIS module bytes changed before overlay.');
  const source=redirectTemplateBinding(bytes.toString('utf8'),overlay);onUse();
  return {...result,source};
 };
}
const samePath=(a,b)=>typeof a==='string'&&resolve(a).toLowerCase()===resolve(b).toLowerCase();
export function assertNativeCompiler(actual,expected){
 if(!samePath(actual?.path,expected.path)||!samePath(actual?.env?.NSISDIR,expected.env.NSISDIR)||Object.keys(actual.env??{}).some(k=>k!=='NSISDIR'))throw Error('Upstream v27 compiler selection differs from pinned native NSIS compiler.');
}
export async function buildV27Candidate(root){
 assertHostedCandidate(root);verifyNativeCandidate(root);
 return buildReviewedV27(root,'nsis',{isolated:true});
}
export async function buildReviewedV27(root,target,{isolated=false}={}){
 if(process.platform!=='win32'||process.arch!=='x64'||!['nsis','dir'].includes(target))throw Error('Only reviewed Windows x64 build targets are supported.');
 if(isolated)verifyNativeCandidate(root);else verifyPromotedCandidate(root);
 const pkg=JSON.parse(await readFile(join(root,'package.json'))),lock=JSON.parse(await readFile(join(root,'package-lock.json')));
 assertLockedReleaseVersion(pkg,lock);assertNsisConfiguration(pkg,lock);assertAlternateFFmpegConfig(pkg,lock);
 for(const name of ['electron-builder','app-builder-lib'])if(JSON.parse(await readFile(join(root,'node_modules',name,'package.json'))).version!==experimentalBuilderVersion)throw Error('Unexpected installed v27 builder version.');
 const lib=join(root,'node_modules','app-builder-lib'),modulePath=join(lib,'dist','targets','win','nsis','nsisUtil.js');
 if(target==='dir'){
  const require=createRequire(join(root,'package.json'));
  const {build,createTargets,Platform}=await import(pathToFileURL(require.resolve('electron-builder')).href);
  const result=await build({projectDir:root,targets:createTargets([Platform.WINDOWS],'dir','x64'),publish:'never'});
  verifyPromotedCandidate(root);return result;
 }
 const moduleUrl=pathToFileURL(modulePath).href,original=await readFile(modulePath);
 const temporary=await mkdtemp(join(tmpdir(),'stl-v27-nsis-')),overlay=join(temporary,'nsis');
 let calls=0,hook;const report={schemaVersion:1,sourceCommit:process.env.GITHUB_SHA??null,scope:isolated?'isolated-candidate':'promoted-build',builderVersion:experimentalBuilderVersion,templateModuleSha256:sha256(original),templates:reviewedV27Templates,installSection:reviewedV27InstallSection,updaterMarkerRemoved:false,status:'failed',publicationAllowed:false,promotionAllowed:false};
 try{
  await prepareShortcutOverlay(join(lib,'templates','nsis'),overlay,reviewedV27Templates);
  const installSection=join(overlay,reviewedV27InstallSection.path);
  await writeFile(installSection,verifiedV27InstallSection(await readFile(installSection)));
  report.updaterMarkerRemoved=true;
  // Register before any builder or internal module import. ESM exports are immutable.
  hook=registerHooks({load:templateLoadHook(moduleUrl,original,overlay,()=>{if(++calls!==1)throw Error('Unexpected repeated v27 template load.');})});
  const {bundle}=await resolvePinnedNsis({projectRoot:root,download:true});
  const nsis=await import(pathToFileURL(join(lib,'dist','toolsets','nsis.js')).href);
  const expected=directCompiler(bundle,'1.2.1',null);
  assertNativeCompiler(await nsis.getMakeNsisPath('1.2.1',join(root,'assets'),{debugLogging:false}),expected);
  await smokeNativeCompiler(expected);
  const require=createRequire(join(root,'package.json'));
  const {build,createTargets,Platform}=await import(pathToFileURL(require.resolve('electron-builder')).href);
  const native=nativePayloadOptions(root,pkg);
  await build({projectDir:root,targets:createTargets([Platform.WINDOWS],'nsis','x64'),publish:'never',effectiveOptionComputed:native.configure});
  native.assertUsed();if(calls!==1)throw Error('V27 build did not load the reviewed NSIS template binding.');
  if(!(await readFile(modulePath)).equals(original))throw Error('Installed v27 module was modified.');
  if(isolated)verifyNativeCandidate(root);else verifyPromotedCandidate(root);
  report.status='built-awaiting-output-and-native-safety-verification';
 }catch(e){report.error=e.message;throw e;}
 finally{
  hook?.deregister();report.templateLoads=calls;
  await mkdir(join(root,'release','evidence'),{recursive:true});await writeFile(join(root,'release','evidence','v27-native-migration.json'),JSON.stringify(report,null,2)+'\n');
  await rm(temporary,{recursive:true,force:true});
 }
}
const here=fileURLToPath(import.meta.url);
if(process.argv[1]&&pathToFileURL(resolve(process.argv[1])).href===import.meta.url){
 if(process.argv.length!==2)throw Error('No candidate build options are accepted.');
 buildV27Candidate(dirname(dirname(here))).catch(e=>{console.error(e);process.exitCode=1;});
}
