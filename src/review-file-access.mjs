import {basename,dirname,extname,isAbsolute,join,normalize} from 'node:path';
import {inspectStorageDirectory} from './storage-policy.mjs';
import {fingerprint} from './archive-extraction.mjs';

const equal=(a,b)=>process.platform==='win32'?a.toLowerCase()===b.toLowerCase():a===b;
const extensions=new Set(['.stl','.obj','.3mf','.lys','.chitubox','.chitu']);
// Use the physical extraction directory, never an archive-relative member path.
// Integrated recovery rows may belong to a different trial from the main report.
export function recordedReviewPath(dest,row,downloadRoot){
 const dir=row.sourceExtractionDirectory??dest.extractionDirectory;
 const name=row.extractedName;
 if(typeof downloadRoot!=='string'||typeof dir!=='string'||typeof name!=='string'||typeof row.originalPath!=='string'||!isAbsolute(downloadRoot)||!isAbsolute(dir)||!equal(normalize(dir),dir)||!/^\d{6}\.[a-z0-9]{1,12}$/i.test(name))return null;
 const ext=extname(name).toLowerCase();if(!extensions.has(ext)||extname(row.originalPath).toLowerCase()!==ext)return null;
 const trial=dirname(dir);
 if(!equal(dirname(trial),normalize(downloadRoot))||!/^stl-trial-[A-Za-z0-9]+$/.test(basename(trial))||!/^extracted-[A-Za-z0-9]+$/.test(basename(dir)))return null;
 return join(dir,name);
}
// Verify on every action, including clipboard copying. Missing or altered
// evidence is never substituted with a different file of the same name.
export async function verifiedReviewPath(dest,row,downloadRoot){
 const path=recordedReviewPath(dest,row,downloadRoot);
 if(!path||!Number.isSafeInteger(row.bytes)||row.bytes<=0||! /^[a-f0-9]{64}$/.test(row.sha256??''))throw Error('No safe extracted file location is recorded. Retry the bundle to refresh the review evidence.');
 try{
  await inspectStorageDirectory(downloadRoot);
  await inspectStorageDirectory(dirname(dirname(path)));
  await inspectStorageDirectory(dirname(path));
  const actual=await fingerprint(path,{crc:false});
  if(actual.bytes!==row.bytes||actual.sha256!==row.sha256)throw Error('File fingerprint mismatch.');
 }catch(e){throw Error('The extracted file is missing, changed or unsafe. Retry the bundle to refresh the review evidence.',{cause:e});}
 return path;
}
