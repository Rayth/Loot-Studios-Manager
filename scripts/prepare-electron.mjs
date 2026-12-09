// Electron >=42 installs its distribution lazily. Materialise the locked
// npm package's own copy before packaging so legal verification has an
// independent reference, even on a fresh CI runner.
import {readFile} from 'node:fs/promises';
import {execFileSync} from 'node:child_process';
import {join,dirname,resolve} from 'node:path';
import {fileURLToPath,pathToFileURL} from 'node:url';
import {hashFile} from './verify-release.mjs';
const root=dirname(dirname(fileURLToPath(import.meta.url)));
export async function lockedElectronVersion(projectRoot){
 const lock=JSON.parse(await readFile(join(projectRoot,'package-lock.json'),'utf8'));
 const expected=lock.packages?.['node_modules/electron']?.version;
 const installed=JSON.parse(await readFile(join(projectRoot,'node_modules','electron','package.json'),'utf8'));
 if(typeof expected!=='string'||!expected||installed.name!=='electron'||installed.version!==expected)throw Error('Installed Electron package differs from the lockfile. Run npm ci before building.');
 return expected;
}
export async function verifyElectronInputs(projectRoot){
 const expected=await lockedElectronVersion(projectRoot);
 const dist=join(projectRoot,'node_modules','electron','dist');
 const version=(await readFile(join(dist,'version'),'utf8')).trim().replace(/^v/,'');
 if(version!==expected)throw Error('Electron distribution version differs from the lockfile.');
 for(const name of ['electron.exe','LICENSE','LICENSES.chromium.html']){
  const file=await hashFile(join(dist,name));
  if(!file.size)throw Error(`Empty Electron distribution input: ${name}`);
 }
 return expected;
}
export async function prepareElectron({projectRoot=root}={}){
 if(process.platform!=='win32'||process.arch!=='x64')throw Error('Prepare the Windows x64 Electron distribution on Windows x64.');
 await lockedElectronVersion(projectRoot);
 // Direct invocation of the locally installed, locked package's install-electron
 // entrypoint. Never use npx to acquire a new package from the registry.
 const env={...process.env,ELECTRON_INSTALL_PLATFORM:'win32',ELECTRON_INSTALL_ARCH:'x64'};
 // Disallow an alternate extracted distribution or remote replacement checksums.
 for(const key of Object.keys(env))if(['electron_override_dist_path','electron_use_remote_checksums','npm_config_electron_use_remote_checksums'].includes(key.toLowerCase()))delete env[key];
 execFileSync(process.execPath,[join(projectRoot,'node_modules','electron','install.js')],{cwd:projectRoot,env,stdio:'inherit',windowsHide:true,timeout:600000});
 const version=await verifyElectronInputs(projectRoot);
 console.log(`Prepared Electron ${version} x64 and independent upstream licence inputs.`);
}
if(process.argv[1]&&import.meta.url===pathToFileURL(resolve(process.argv[1])).href)prepareElectron().catch(e=>{console.error('Electron build preparation failed:',e.message);process.exitCode=1;});
