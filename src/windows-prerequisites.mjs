import {win32} from 'node:path';
import {execFile} from 'node:child_process';
import {promisify} from 'node:util';
import {normalizeRoot} from './settings.mjs';
// DriveInfo uses Windows volume APIs. No interpolated user path or network access;
// only validated drive letters are embedded in the fixed script.
export function storageDriveLetters(settings){return [...new Set([settings.libraryRoot,settings.downloadRoot].map(p=>normalizeRoot(p).slice(0,1).toUpperCase()))];}
/**
 * @param {{libraryRoot: string, downloadRoot: string}} settings
 * @param {{platform?: NodeJS.Platform, env?: NodeJS.ProcessEnv,
 * execute?: (file: string, args: string[], options: {windowsHide: boolean, timeout: number, maxBuffer: number, encoding: 'utf8'}) => Promise<{stdout: string}>}} [options]
 */
export async function assertNtfsStorage(settings,{platform=process.platform,env=process.env,execute=promisify(execFile)}={}){
 if(platform!=='win32')throw Error('STL Library Manager requires Windows 11 x64 and local NTFS storage.');
 const drives=storageDriveLetters(settings),root=env.SystemRoot;
 if(!root||!/^\w:\\/.test(root))throw Error('Windows system directory unavailable; cannot verify storage filesystem.');
 const cmd=drives.map(d=>`$d=[System.IO.DriveInfo]::new('${d}:\\'); if (!$d.IsReady) { throw 'Drive unavailable' }; [Console]::WriteLine($d.Name.Substring(0,1).ToUpperInvariant()+'|'+$d.DriveType+'|'+$d.DriveFormat)`).join('; ');
 let stdout;try{({stdout}=await execute(win32.join(root,'System32','WindowsPowerShell','v1.0','powershell.exe'),['-NoProfile','-NonInteractive','-EncodedCommand',Buffer.from(`$ErrorActionPreference='Stop'; ${cmd}`,'utf16le').toString('base64')],{windowsHide:true,timeout:10000,maxBuffer:16384,encoding:'utf8'}));}catch{throw Error('Unable to verify the storage filesystem. Reconnect the correct local drive and try again.');}
 const lines=stdout.trim().split(/\r?\n/);if(lines.length!==drives.length||!drives.every(d=>lines.some(line=>new RegExp(`^${d}\\|(?:Fixed|Removable)\\|NTFS$`,'i').test(line))))throw Error('Both storage folders must be on local NTFS drives. Network drives and exFAT/FAT32 are not supported.');
}
