import {win32} from 'node:path';
import {lstatSync,realpathSync} from 'node:fs';
import {execFileSync} from 'node:child_process';
// Conservative release floor: current official release at the security review.
export const minimumSevenZipVersion='26.06';
export function parseSevenZipVersion(output){const m=/^7-Zip(?:\s+\([^\r\n]*\))?\s+(\d{1,3})\.(\d{1,3})(?=\s|$)/m.exec(String(output));return m?`${Number(m[1])}.${m[2].padStart(2,'0')}`:null;}
export function supportedSevenZipVersion(version){if(typeof version!=='string'||!/^\d{1,3}\.\d{1,3}$/.test(version))return false;const [major,minor]=version.split('.').map(Number),[a,b]=minimumSevenZipVersion.split('.').map(Number);return major>a||major===a&&minor>=b;}
let cached;
export function requireSevenZip({env=process.env,inspect=lstatSync,canonical=realpathSync,execute=execFileSync}={}){
 const path=win32.join(env.ProgramFiles||'C:\\Program Files','7-Zip','7z.exe');
 const failure=()=>Error(`7-Zip ${minimumSevenZipVersion} or newer is required. Install the official 64-bit release from https://www.7-zip.org/ in Program Files.`);
 let st,identity;try{st=inspect(path);if(!st.isFile()||st.isSymbolicLink()||st.nlink!==1||canonical(path).toLowerCase()!==path.toLowerCase())throw failure();identity=JSON.stringify([path,st.dev,st.ino,st.size,st.mtimeMs,st.ctimeMs]);}catch{throw failure();}
 if(cached===identity)return path;
 let version;try{version=parseSevenZipVersion(execute(path,['i'],{windowsHide:true,timeout:10000,maxBuffer:1024*1024,encoding:'utf8'}));}catch{throw failure();}
 if(!supportedSevenZipVersion(version))throw failure();cached=identity;return path;
}
