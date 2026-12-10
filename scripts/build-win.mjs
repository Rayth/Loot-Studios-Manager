// Temporary, build-only backport of electron-builder PR #10676 for v26.18.0.
// cross-spawn >=7.1.0 intentionally doubles quotes for .cmd/.bat arguments;
// makensis.cmd forwards those quotes incorrectly for NSIS -X arguments.
// Keep the security-patched cross-spawn and run the real NSIS compiler directly.
import {createRequire} from 'node:module';
import {readFile,mkdtemp,rm} from 'node:fs/promises';
import {spawnSync} from 'node:child_process';
import {tmpdir} from 'node:os';
import {join,dirname,resolve} from 'node:path';
import {fileURLToPath,pathToFileURL} from 'node:url';
import {nsisToolset,nsisOverrides,resolvePinnedNsis,assertNsisConfiguration} from './nsis-toolset.mjs';
import {hashFile} from './verify-release.mjs';
import {withShortcutTemplates} from './nsis-shortcut-templates.mjs';
import {assertAlternateFFmpegConfig} from './runtime-ffmpeg.mjs';
import {nativePayloadOptions} from './nsis-native-payload.mjs';
import {assertLockedReleaseVersion} from './release-version.mjs';
const root=dirname(dirname(fileURLToPath(import.meta.url)));
export function parseBuildArgs(args){
 if(args.length!==5||args[0]!=='--win'||!['nsis','dir'].includes(args[1])||args[2]!=='--x64'||args[3]!=='--publish'||args[4]!=='never')throw Error('Only reviewed unsigned Windows x64 build targets are supported.');
 return args[1];
}
export function directCompiler(bundle,version,customBinary,env=process.env){
 if(version!==nsisToolset.version||customBinary!=null||nsisOverrides.some(k=>env[k]))throw Error('Unreviewed NSIS compiler request refused.');
 return {path:join(bundle,nsisToolset.compiler),env:{NSISDIR:join(bundle,'windows')}};
}
// Replace only this one CommonJS export for the lifetime of the build. Do not
// change node_modules files, plug-in resolution, elevate resolution or spawn.
export async function withNativeCompiler(toolsets,bundle,build,{requireInvocation=false}={}){
 const descriptor=Object.getOwnPropertyDescriptor(toolsets,'getMakeNsisPath');
 if(!descriptor?.writable||typeof descriptor.value!=='function')throw Error('Locked builder compiler resolver is incompatible with reviewed backport.');
 let calls=0;
 const native=async (version,customBinary)=>{const compiler=directCompiler(bundle,version,customBinary);calls++;return compiler;};
 toolsets.getMakeNsisPath=native;
 if(toolsets.getMakeNsisPath!==native)throw Error('Unable to install native NSIS compiler backport.');
 try{const result=await build();if(requireInvocation&&calls===0)throw Error('Installer build did not use the reviewed native compiler resolver.');return result;}finally{Object.defineProperty(toolsets,'getMakeNsisPath',descriptor);}
}
// Exercise the same quoted -X argument shape that failed in the hosted build.
// This compiles a disposable tiny installer; it is never executed or published.
export function smokeArguments(output){
 if(/["\r\n\0]/.test(output))throw Error('Unsafe NSIS smoke-test output path.');
 const escaped=output.replaceAll('$',()=> '$$');
 return ['-WX','-INPUTCHARSET','UTF8',`-XOutFile "${escaped}"`,'-XName "Stage 6B quoted argument smoke test"','-'];
}
export async function smokeNativeCompiler(compiler){
 const temporary=await mkdtemp(join(tmpdir(),'stl nsis native smoke '));
 try{
  const output=join(temporary,'quoted output setup.exe');
  const result=spawnSync(compiler.path,smokeArguments(output),{input:'Section\n  DetailPrint "Stage 6B compiler smoke test"\nSectionEnd\n',encoding:'utf8',shell:false,windowsHide:true,timeout:120000,env:{...process.env,...compiler.env}});
  if(result.error||result.status!==0)throw Error(`Native NSIS quoted-argument smoke test failed: ${result.error?.message??result.status}\n${result.stdout??''}\n${result.stderr??''}`);
  const binary=await hashFile(output);if(binary.size<2||(await readFile(output)).subarray(0,2).toString()!=='MZ')throw Error('Native NSIS smoke test did not generate an executable.');
  console.log('Native NSIS quoted-argument smoke test passed.');
 }finally{await rm(temporary,{recursive:true,force:true});}
}
export async function buildWindows(args){
 const target=parseBuildArgs(args);
 if(process.platform!=='win32')throw Error('Build on a Windows machine.');
 const pkg=JSON.parse(await readFile(join(root,'package.json'),'utf8'));
 const lock=JSON.parse(await readFile(join(root,'package-lock.json'),'utf8'));
 assertLockedReleaseVersion(pkg,lock);
 assertNsisConfiguration(pkg,lock);
 assertAlternateFFmpegConfig(pkg,lock);
 const require=createRequire(join(root,'package.json'));
 for(const name of ['electron-builder','app-builder-lib']){
  const installed=JSON.parse(await readFile(join(root,'node_modules',name,'package.json'),'utf8'));
  if(installed.version!==nsisToolset.builderVersion)throw Error(`Unreviewed installed ${name} version.`);
 }
 const {bundle}=await resolvePinnedNsis({projectRoot:root,download:true});
 const toolsets=require('app-builder-lib/out/toolsets/windows.js');
 const compiler=directCompiler(bundle,nsisToolset.version,null);
 console.log(`Using native NSIS compiler ${compiler.path} (NSISDIR=${compiler.env.NSISDIR}); batch wrapper bypassed.`);
 if(target==='nsis')await smokeNativeCompiler(compiler);
 await withNativeCompiler(toolsets,bundle,async()=>{
  const {build,createTargets,Platform}=require('electron-builder');
  const native=target==='nsis'?nativePayloadOptions(root,pkg):null;
  const run=async()=>{const result=await build({projectDir:root,targets:createTargets([Platform.WINDOWS],target,'x64'),publish:'never',...(native?{effectiveOptionComputed:native.configure}:{})});native?.assertUsed();return result;};
  if(target==='nsis')return withShortcutTemplates(require('app-builder-lib/out/targets/nsis/nsisUtil.js'),run);
  return run();
 },{requireInvocation:target==='nsis'});
}
if(process.argv[1]&&import.meta.url===pathToFileURL(resolve(process.argv[1])).href){buildWindows(process.argv.slice(2)).catch(e=>{console.error(e);process.exitCode=1;});}
