// Prepare a disposable Windows Sandbox run. Never execute installer tests on the host.
import {readFile, mkdir, mkdtemp, copyFile, writeFile, realpath, lstat} from 'node:fs/promises';
import {join, dirname, resolve} from 'node:path';
import {fileURLToPath,pathToFileURL} from 'node:url';
import {hashFile} from './verify-release.mjs';
const root=dirname(dirname(fileURLToPath(import.meta.url)));
export const xmlEscape=s=>s.replaceAll('&','&amp;').replaceAll('<','&lt;').replaceAll('>','&gt;').replaceAll('"','&quot;').replaceAll("'",'&apos;');
export function sandboxConfig(input,output){
 if(!input||!output||input.toLowerCase()===output.toLowerCase())throw Error('Separate sandbox input and evidence folders required.');
 return `<Configuration>\n  <Networking>Disable</Networking>\n  <ClipboardRedirection>Disable</ClipboardRedirection>\n  <PrinterRedirection>Disable</PrinterRedirection>\n  <AudioInput>Disable</AudioInput>\n  <VideoInput>Disable</VideoInput>\n  <VGpu>Disable</VGpu>\n  <MappedFolders>\n    <MappedFolder><HostFolder>${xmlEscape(input)}</HostFolder><SandboxFolder>C:\\STL-TestInput</SandboxFolder><ReadOnly>true</ReadOnly></MappedFolder>\n    <MappedFolder><HostFolder>${xmlEscape(output)}</HostFolder><SandboxFolder>C:\\STL-TestEvidence</SandboxFolder><ReadOnly>false</ReadOnly></MappedFolder>\n  </MappedFolders>\n  <LogonCommand><Command>powershell.exe -NoProfile -ExecutionPolicy RemoteSigned -File C:\\STL-TestInput\\installer-safety-guest.ps1</Command></LogonCommand>\n</Configuration>\n`;
}
export async function prepare({projectRoot=root, legacy, sourceCommit}={}){
 if(sourceCommit!==undefined&&(!/^[a-f0-9]{40}$/.test(sourceCommit)||legacy))throw Error('Invalid CI source identity or legacy input.');
 const pkg=JSON.parse(await readFile(join(projectRoot,'package.json'),'utf8'));
 const release=join(projectRoot,'release');
 const report=JSON.parse(await readFile(join(release,'evidence','production-files.json'),'utf8'));
 const name=`STL-Library-Manager-${pkg.version}-Windows-x64-Setup.exe`;
 if(report.version!==pkg.version||report.installer?.path!==name)throw Error('Build and verify this candidate first.');
 const binary=await hashFile(join(release,name));if(binary.sha256!==report.installer.sha256||binary.size!==report.installer.size)throw Error('Installer differs from production evidence.');
 const parent=join(projectRoot,'.build-cache');await mkdir(parent,{recursive:true});
 if((await realpath(parent)).toLowerCase()!==resolve(parent).toLowerCase()||(await lstat(parent)).isSymbolicLink())throw Error('Unsafe test preparation path.');
 const run=await mkdtemp(join(parent,'installer-sandbox-'));const input=join(run,'input'),output=join(run,'evidence');await mkdir(input);await mkdir(output);
 await copyFile(join(release,name),join(input,'candidate.exe'));await copyFile(join(projectRoot,'scripts','installer-safety-guest.ps1'),join(input,'installer-safety-guest.ps1'));
 const files={candidate:{name, ...binary}};
 if(legacy){const old=await hashFile(resolve(legacy));await copyFile(resolve(legacy),join(input,'legacy.exe'));files.legacy={name:'legacy.exe',...old};}
 await writeFile(join(input,'inputs.json'),JSON.stringify({version:pkg.version,files,...(sourceCommit?{sourceCommit}:{})},null,2));
 const config=join(run,'installer-safety.wsb');await writeFile(config,sandboxConfig(input,output));return {config,input,output};
}
if(process.argv[1]&&import.meta.url===pathToFileURL(resolve(process.argv[1])).href){
 if(process.platform!=='win32'){console.error('Prepare and launch this on a Windows host with Windows Sandbox enabled.');process.exitCode=1;}
 else prepare({legacy:process.argv[2]}).then(({config,output})=>console.log(`Open this Windows Sandbox configuration (not the installer):\n${config}\nEvidence will appear in:\n${output}`)).catch(e=>{console.error(e.message);process.exitCode=1;});
}
