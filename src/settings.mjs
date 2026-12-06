import { readFileSync, writeFileSync, mkdirSync, renameSync, unlinkSync } from 'node:fs';
import { join, win32 } from 'node:path';
import { homedir } from 'node:os';
import { randomUUID } from 'node:crypto';
export function settingsDirectory(platform=process.platform, env=process.env, home=homedir()) {
  return platform==='win32' ? win32.join(env.APPDATA || win32.join(home,'AppData','Roaming'),'STL Library Manager') : join(env.XDG_CONFIG_HOME || join(home,'.config'),'stl-library-manager');
}
export function normalizeRoot(value) {
  if(typeof value!=='string'||!value.trim()||value.includes('\0'))throw new Error('Select an absolute Windows storage folder.');
  const raw=value.replace(/\//g,'\\');
  if(!/^[A-Za-z]:\\/.test(raw)||/[<>"|?*]/.test(raw)||raw.slice(2).includes(':'))throw new Error('Select a local Windows drive folder.');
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
export function loadSettings(dir=settingsDirectory()) {
  let text;try{text=readFileSync(join(dir,'settings.json'),'utf8');}catch(e){if(e.code==='ENOENT')return null;throw e;}
  return validateSettings(JSON.parse(text.replace(/^\uFEFF/,'')));
}
export function saveSettings(value,dir=settingsDirectory()) {
  const data=validateSettings(value);mkdirSync(dir,{recursive:true});
  const temp=join(dir,`settings-${randomUUID()}.tmp`);
  try{writeFileSync(temp,JSON.stringify(data,null,2)+'\n',{flag:'wx'});renameSync(temp,join(dir,'settings.json'));}finally{try{unlinkSync(temp);}catch(e){if(e.code!=='ENOENT')throw e;}}
  return data;
}
