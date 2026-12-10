// Pin the modern toolset supported by the locked electron-builder 26.18.0.
// This module runs only in build tooling, never in the installed application.
import {createRequire} from 'node:module';
import {spawnSync} from 'node:child_process';
import {lstat,readFile,realpath,readdir} from 'node:fs/promises';
import {join,resolve} from 'node:path';
import {pathToFileURL} from 'node:url';
import {hashFile} from './verify-release.mjs';
export const nsisToolset=Object.freeze({version:'1.2.1',compilerVersion:'3.12',builderVersion:'26.18.0',label:'nsis@1.2.1',archive:'nsis-bundle-3.12.tar.gz',archiveSha256:'56997fdefe25e7928a1a68b4583d08b240b66cf660234053b20131a74cc082f4',compiler:'windows/Bin/makensis.exe',notice:'LICENSE'});
export const nsisOverrides=['ELECTRON_BUILDER_NSIS_DIR','ELECTRON_BUILDER_NSIS_RESOURCES_DIR','CUSTOM_NSIS_RESOURCES'];
export const experimentalBuilderVersion='27.0.0-alpha.17';
export function assertNsisConfiguration(pkg,lock,env=process.env){
 const builder=lock.packages?.['node_modules/electron-builder']?.version;
 const experimental=builder===experimentalBuilderVersion&&env.STL_BETA_NATIVE_CANDIDATE==='1'&&env.GITHUB_ACTIONS==='true'&&env.RUNNER_ENVIRONMENT==='github-hosted'&&env.RUNNER_OS==='Windows'&&env.GITHUB_REPOSITORY?.toLowerCase()==='rayth/stl-library-manager'&&env.GITHUB_EVENT_NAME==='workflow_dispatch';
 if(pkg.build?.toolsets?.nsis!==nsisToolset.version||(!experimental&&builder!==nsisToolset.builderVersion)||lock.packages?.['node_modules/app-builder-lib']?.version!==builder)throw Error('Unreviewed NSIS toolset or electron-builder version.');
 if(experimental&&(pkg.build?.nativeModules?.npmRebuild!==false||'npmRebuild' in pkg.build||pkg.build.win?.sign!==false||pkg.build.publish!==null||pkg.devDependencies?.['electron-builder']!==experimentalBuilderVersion||pkg.overrides?.['@electron/rebuild@4.2.1']?.['node-gyp']!=='13.2.0'||lock.packages?.['node_modules/node-gyp']?.version!=='13.2.0'))throw Error('Unreviewed experimental NSIS build configuration.');
 if(nsisOverrides.some(k=>env[k])||pkg.build.nsis?.customNsisBinary||pkg.build.nsis?.customNsisResources)throw Error('Custom NSIS toolset override refused.');
}
export function assertCompilerVersion(version){if(!/^v?3\.12(?:$|[ .+_-])/.test(version))throw Error(`Unexpected NSIS compiler version: ${version}`);}
export async function canonicalDirectory(dir){const st=await lstat(dir);if(!st.isDirectory()||st.isSymbolicLink()||(await realpath(dir)).toLowerCase()!==resolve(dir).toLowerCase())throw Error('Unsafe NSIS toolset directory.');}
// The v26.18.0 downloader stores the archive next to its extracted folder,
// under the release name. Check the exact archive hash even on cache hits.
export async function validateCachedNsis(cache){
 const parent=join(cache,nsisToolset.label);await canonicalDirectory(parent);
 const archive=await hashFile(join(parent,nsisToolset.archive));
 if(archive.sha256!==nsisToolset.archiveSha256)throw Error('NSIS archive SHA-256 mismatch.');
 const candidates=(await readdir(parent,{withFileTypes:true})).filter(e=>/^nsis-bundle-3\.12-[a-z0-9]{5}$/.test(e.name));
 if(candidates.length!==1||!candidates[0].isDirectory()||candidates[0].isSymbolicLink())throw Error(`Expected one canonical NSIS extraction; found ${candidates.length}.`);
 const bundle=join(parent,candidates[0].name);await canonicalDirectory(bundle);await canonicalDirectory(join(bundle,'windows'));await canonicalDirectory(join(bundle,'windows','Bin'));
 await hashFile(join(bundle,'makensis.cmd'));await hashFile(join(bundle,nsisToolset.compiler));await hashFile(join(bundle,nsisToolset.notice));
 return {bundle,archive};
}
export async function resolvePinnedNsis({projectRoot,download=false,cache}={}){
 const pkg=JSON.parse(await readFile(join(projectRoot,'package.json'),'utf8'));const lock=JSON.parse(await readFile(join(projectRoot,'package-lock.json'),'utf8'));
 assertNsisConfiguration(pkg,lock);
 const require=createRequire(join(projectRoot,'package.json'));
 const experimental=lock.packages['node_modules/electron-builder']?.version===experimentalBuilderVersion;
 const tools=experimental?await import(pathToFileURL(require.resolve('app-builder-lib/internal')).href):require('app-builder-lib/out/util/electronGet.js');
 const {downloadBuilderToolset}=tools;
 const selectedCache=cache??(experimental?await tools.cacheDirectoryOverrideAllowed.value:tools.getCacheDirectory({allowEnvVarOverride:true}));
 // Use the exact locked builder's downloader, independent of its batch-file launcher.
 const downloaded=download?await downloadBuilderToolset({releaseName:nsisToolset.label,filenameWithExt:nsisToolset.archive,checksums:{[nsisToolset.archive]:nsisToolset.archiveSha256}}):null;
 const result=await validateCachedNsis(selectedCache);
 if(downloaded&&resolve(downloaded).toLowerCase()!==resolve(result.bundle).toLowerCase())throw Error('Downloaded NSIS bundle does not match pinned cache.');
 if(download){
  const r=spawnSync(join(result.bundle,nsisToolset.compiler),['/VERSION'],{encoding:'utf8',windowsHide:true,shell:false,timeout:120000,env:{...process.env,NSISDIR:join(result.bundle,'windows')}});
  if(r.error||r.status!==0)throw Error(`NSIS compiler version check failed: ${r.error?.message??r.status}`);
  assertCompilerVersion(r.stdout.trim());
 }
 return result;
}
