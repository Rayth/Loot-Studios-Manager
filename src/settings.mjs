import { readFileSync, writeFileSync, mkdirSync, renameSync, unlinkSync, lstatSync } from 'node:fs';
import { join, win32 } from 'node:path';
import { homedir } from 'node:os';
import { randomUUID } from 'node:crypto';
export function settingsDirectory(platform=process.platform, env=process.env, home=homedir()) {
  return platform==='win32' ? win32.join(env.APPDATA || win32.join(home,'AppData','Roaming'),'STL Library Manager') : join(env.XDG_CONFIG_HOME || join(home,'.config'),'stl-library-manager');
}
export function normalizeRoot(value) {
  if(typeof value!=='string'||!value.trim()||value.includes('\0'))throw new Error('Select an absolute Windows storage folder.');
  const raw=value.replace(/\//g,'\\');
  if(!/^[A-Za-z]:\\/.test(raw)||/[<>"|?*\x00-\x1f]/.test(raw)||raw.slice(2).includes(':'))throw new Error('Select a local Windows drive folder.');
  // Win32 aliases trailing dots/spaces and reserves device names even with extensions.
  for(const component of raw.slice(3).split('\\').filter(Boolean)){
    if(component==='.'||component==='..'||/[. ]$/.test(component)||/^(?:CON|PRN|AUX|NUL|COM[1-9¹²³]|LPT[1-9¹²³]|CONIN\$|CONOUT\$)(?:\.|$)/i.test(component))throw Error('Select a storage folder without reserved or ambiguous Windows path components.');
  }
  const result=win32.normalize(raw); return result.length>3?result.replace(/\\+$/,''):result;
}
export function validateSettings(value) {
  if(!value||value.schemaVersion!==1)throw new Error('Unsupported settings format.');
  const libraryRoot=normalizeRoot(value.libraryRoot);
  const downloadRoot=normalizeRoot(value.downloadRoot||win32.join(libraryRoot,'_Downloads'));
  const l=libraryRoot.toLowerCase(),d=downloadRoot.toLowerCase();
  const within=(p,b)=>p===b||p.startsWith(b.endsWith('\\')?b:b+'\\');
  if(within(l,d)||within(d,win32.join(libraryRoot,'Loot Studios').toLowerCase()))throw new Error('Temporary downloads cannot contain the library or be inside its Loot Studios permanent folder.');
  if(value.enableAdvancedDiagnostics!==undefined&&typeof value.enableAdvancedDiagnostics!=='boolean')throw new Error('Invalid diagnostic preference.');
  return {schemaVersion:1,libraryRoot,downloadRoot,enableAdvancedDiagnostics:value.enableAdvancedDiagnostics===true};
}
// Keep strict reads for processing guards. Recovery is an explicit settings UI path.
function readSettingsBytes(dir){
  const path=join(dir,'settings.json');let st;
  try{st=lstatSync(path);}catch(e){if(e.code==='ENOENT')return null;throw e;}
  if(!st.isFile()||st.isSymbolicLink()||st.nlink!==1)throw Error('Settings file is not a safe regular file.');
  if(st.size>1024*1024)throw Error('Settings file exceeds the supported size; preserve it for manual review.');
  const bytes=readFileSync(path);const after=lstatSync(path);
  if(['dev','ino','size','mtimeMs','ctimeMs','nlink'].some(k=>st[k]!==after[k])||bytes.length!==st.size)throw Error('Settings file changed while reading.');
  return bytes;
}
const decode=bytes=>validateSettings(JSON.parse(bytes.toString('utf8').replace(/^\uFEFF/,'')));
export function loadSettings(dir=settingsDirectory()) {
  const bytes=readSettingsBytes(dir);return bytes===null?null:decode(bytes);
}
export function inspectSettings(dir=settingsDirectory()){
  let bytes;try{bytes=readSettingsBytes(dir);}catch{return {state:'unreadable',settings:null};}
  if(bytes===null)return {state:'missing',settings:null};
  try{return {state:'ready',settings:decode(bytes)};}catch{return {state:'invalid',settings:null};}
}
export function saveSettings(value,dir=settingsDirectory()) {
  const data=validateSettings(value);mkdirSync(dir,{recursive:true});
  const original=readSettingsBytes(dir);let invalid=false;
  if(original!==null)try{decode(original);}catch{invalid=true;}
  const temp=join(dir,`settings-${randomUUID()}.tmp`);
  try{
    writeFileSync(temp,JSON.stringify(data,null,2)+'\n',{flag:'wx'});
    const current=readSettingsBytes(dir);
    if(original===null?current!==null:current===null||!current.equals(original))throw Error('Settings changed; retry without replacing the existing file.');
    if(invalid)writeFileSync(join(dir,`settings-recovery-${randomUUID()}.json`),original,{flag:'wx'});
    renameSync(temp,join(dir,'settings.json'));
  }finally{try{unlinkSync(temp);}catch(e){if(e.code!=='ENOENT')throw e;}}
  return data;
}
