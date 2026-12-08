import {lstat,realpath} from 'node:fs/promises';
import {fingerprint} from './archive-extraction.mjs';
const eq=(a,b)=>process.platform==='win32'?a.toLowerCase()===b.toLowerCase():a===b;
async function stamp(p){const s=await lstat(p,{bigint:true});if(!s.isFile()||s.isSymbolicLink()||s.nlink!==1n||!eq(await realpath(p),p))throw Error('Unsafe planning fingerprint path');return [s.dev,s.ino,s.size,s.mtimeNs,s.ctimeNs];}
const same=(a,b)=>a.every((v,i)=>v===b[i]);
// This cache is strictly for repeated read-only planning in the same routine
// invocation. All publication, management and deletion primitives still use
// freshly computed fingerprints. No persistent metadata-only verification.
export function createPlanningFingerprintCache(read=fingerprint){const cache=new Map();const statistics={hits:0,hashed:0,bytesAvoided:0};
 const verify=async(path,options={})=>{const before=await stamp(path),key=path+'\0'+(options.crc!==false?'crc':'sha'),old=cache.get(key);if(before[1]!==0n&&before[3]!=null&&before[4]!=null&&old&&same(old.stamp,before)){statistics.hits++;statistics.bytesAvoided+=old.result.bytes;return {...old.result};}const result=await read(path,options);const after=await stamp(path);if(!same(before,after)||BigInt(result.bytes)!==after[2])throw Error('File changed during planning verification');statistics.hashed++;if(after[1]!==0n&&after[3]!=null&&after[4]!=null)cache.set(key,{stamp:after,result:{...result}});return result;};
 return {verify,statistics};}
