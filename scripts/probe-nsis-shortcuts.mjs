// Hosted-only isolated runtime probe. No installation, registry or real shortcuts.
import {mkdir,mkdtemp,readFile,writeFile,rm,copyFile} from 'node:fs/promises';
import {join,dirname,resolve} from 'node:path';
import {fileURLToPath,pathToFileURL} from 'node:url';
import {spawnSync} from 'node:child_process';
import {resolvePinnedNsis,nsisToolset} from './nsis-toolset.mjs';
import {hashFile} from './verify-release.mjs';
const root=dirname(dirname(fileURLToPath(import.meta.url)));
export const expectedId='org.stllibrarymanager.desktop';
export function assertProbeEnvironment(env,platform){
 if(platform!=='win32'||env.GITHUB_ACTIONS!=='true'||env.RUNNER_ENVIRONMENT!=='github-hosted'||env.RUNNER_OS!=='Windows'||env.GITHUB_EVENT_NAME!=='workflow_dispatch'||env.GITHUB_REPOSITORY?.toLowerCase()!=='rayth/stl-library-manager'||!(/^[a-f0-9]{40}$/).test(env.GITHUB_SHA??'')||!env.RUNNER_TEMP)throw Error('Shortcut runtime probe requires the dedicated hosted Windows workflow.');
}
export function probeSource(){return `Unicode true\nRequestExecutionLevel user\nSilentInstall silent\nName "STL shortcut probe"\nOutFile "shortcut-probe.exe"\n!define STL_SHORTCUT_PROBE\n!include "nsis-shortcuts.nsh"\nSection\n  CreateShortCut "$EXEDIR\\Probe shortcut.lnk" "$SYSDIR\\notepad.exe"\n  !insertmacro STL_SetShortcutAppId "$EXEDIR\\Probe shortcut.lnk" "${expectedId}"\nSectionEnd\n`;}
export function assertProbeResult(report){
 if(report.trace!=='success|0'||report.exitCode!==0||report.properties?.direct!==expectedId||report.properties?.shell!==expectedId||report.properties?.targetMatches!==true)throw Error('Native shortcut probe failed; inspect shortcut-probe.json.');
}
async function main(){
 assertProbeEnvironment(process.env,process.platform);
 const output=join(root,'release','evidence');await mkdir(output,{recursive:true});
 const report={schemaVersion:1,state:'failed',sourceCommit:process.env.GITHUB_SHA,runId:process.env.GITHUB_RUN_ID,expectedId};
 let temp;
 try{
  temp=await mkdtemp(join(process.env.RUNNER_TEMP,'stl shortcut probe '));
  const {bundle}=await resolvePinnedNsis({projectRoot:root,download:true});
  const compiler=join(bundle,nsisToolset.compiler);
  report.compiler=(await hashFile(compiler)).sha256;
  await copyFile(join(root,'assets','nsis-shortcuts.nsh'),join(temp,'nsis-shortcuts.nsh'));
  report.macroSha256=(await hashFile(join(temp,'nsis-shortcuts.nsh'))).sha256;
  await writeFile(join(temp,'probe.nsi'),probeSource());
  const compile=spawnSync(compiler,['-WX','-INPUTCHARSET','UTF8','probe.nsi'],{cwd:temp,encoding:'utf8',windowsHide:true,timeout:120000,env:{...process.env,NSISDIR:join(bundle,'windows')}});
  report.compile={exitCode:compile.status,stdout:compile.stdout,stderr:compile.stderr};
  if(compile.error||compile.status!==0)throw Error('Probe compilation failed: '+(compile.error?.message??compile.status));
  const exe=join(temp,'shortcut-probe.exe');report.probeSha256=(await hashFile(exe)).sha256;
  const execution=spawnSync(exe,['/S'],{cwd:temp,encoding:'utf8',windowsHide:true,timeout:30000});
  report.exitCode=execution.status;
  try{report.trace=(await readFile(join(temp,'shortcut-trace.txt'),'utf8')).trim();}catch(e){report.traceError=e.message;}
  if(execution.error)throw execution.error;
  const inspect=spawnSync('powershell.exe',['-NoLogo','-NoProfile','-NonInteractive','-File',join(root,'scripts','inspect-probe-shortcut.ps1'),'-Path',join(temp,'Probe shortcut.lnk')],{cwd:temp,encoding:'utf8',windowsHide:true,timeout:30000});
  report.inspection={exitCode:inspect.status,stdout:inspect.stdout,stderr:inspect.stderr};
  if(inspect.error||inspect.status!==0)throw Error('Independent shortcut inspection failed.');
  report.properties=JSON.parse(inspect.stdout.trim().replace(/^\uFEFF/,''));
  assertProbeResult(report);report.state='passed';console.log('Native NSIS shortcut probe passed (direct COM and Shell readback).');
 }catch(e){report.error=e.message;throw e;}
 finally{await writeFile(join(output,'shortcut-probe.json'),JSON.stringify(report,null,2)+'\n');if(temp)await rm(temp,{recursive:true,force:true});}
}
if(process.argv[1]&&import.meta.url===pathToFileURL(resolve(process.argv[1])).href)main().catch(e=>{console.error(e);process.exitCode=1;});
