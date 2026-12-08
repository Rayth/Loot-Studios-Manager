import {createHash} from 'node:crypto';
import {readFile,lstat,realpath} from 'node:fs/promises';
import {join,dirname,basename,relative,isAbsolute,sep} from 'node:path';
import {bulkPeerCandidates} from './manual-classification.mjs';
const sha=b=>createHash('sha256').update(b).digest('hex');
const eq=(a,b)=>process.platform==='win32'?a.toLowerCase()===b.toLowerCase():a===b;
const inside=(root,p)=>{const r=relative(root,p);return !!r&&!isAbsolute(r)&&r.split(sep).every(x=>x!== '..'&&x!=='.');};
const maxBytes=64*1024**2;
// Exact oriented triangle multiset: cyclic permutations and facet ordering do
// not change it. Do not round coordinates, ignore winding, align, rescale, or
// infer geometric equivalence from dimensions/volume alone. Binary STL only.
export function binarySTLGeometry(b){
 if(!Buffer.isBuffer(b)||b.length<84||b.length>maxBytes)throw Error('Unsupported STL size');
 const count=b.readUInt32LE(80);if(!count||84+50*count!==b.length)throw Error('Not a supported binary STL');
 const lo=[Infinity,Infinity,Infinity],hi=[-Infinity,-Infinity,-Infinity],facets=[];let area=0,volume=0,degenerate=0,attributes=0;
 for(let i=0;i<count;i++){
  const p=84+i*50;const v=[0,1,2].map(j=>[0,1,2].map(k=>{const n=b.readFloatLE(p+12+12*j+4*k);if(!Number.isFinite(n))throw Error('Non-finite STL coordinate');lo[k]=Math.min(lo[k],n);hi[k]=Math.max(hi[k],n);return n===0?0:n;}));
  const keys=v.map(a=>{const buf=Buffer.allocUnsafe(12);a.forEach((n,k)=>buf.writeFloatLE(n,k*4));return buf.toString('hex');});
  const rotations=[keys.join(''),[keys[1],keys[2],keys[0]].join(''),[keys[2],keys[0],keys[1]].join('')];facets.push(rotations.sort()[0]);
  const [a,c,d]=v,u=c.map((n,k)=>n-a[k]),w=d.map((n,k)=>n-a[k]);const cross=[u[1]*w[2]-u[2]*w[1],u[2]*w[0]-u[0]*w[2],u[0]*w[1]-u[1]*w[0]],ar=Math.hypot(...cross)/2;area+=ar;if(ar===0)degenerate++;
  volume+=(a[0]*cross[0]+a[1]*cross[1]+a[2]*cross[2])/6;if(b.readUInt16LE(p+48)!==0)attributes++;
 }
 const h=createHash('sha256');for(const f of facets.sort())h.update(f,'hex');
 return {triangles:count,min:lo,max:hi,dimensions:hi.map((n,k)=>n-lo[k]),surfaceArea:area,signedVolume:volume,degenerateTriangles:degenerate,nonzeroAttributes:attributes,orientedTriangleSHA256:h.digest('hex')};
}
export function compareSTLGeometry(a,b){const left=binarySTLGeometry(a),right=binarySTLGeometry(b);return {status:sha(a)===sha(b)?'byte-identical':left.orientedTriangleSHA256===right.orientedTriangleSHA256&&left.triangles===right.triangles?'exact-oriented-triangles':'different-triangulation-or-geometry',left,right,automaticDeletion:false,limitation:'Matching oriented triangles ignores stored normals, headers and attributes. Different triangle sets may describe the same surface; no approximate equivalence or automatic deletion.'};}
async function verifiedBytes(path,row){const s=await lstat(path,{bigint:true});if(!s.isFile()||s.isSymbolicLink()||s.nlink!==1n||s.size!==BigInt(row.bytes)||s.size>BigInt(maxBytes)||!eq(await realpath(path),path))throw Error('File unavailable, unsafe or outside comparison size limit');const bytes=await readFile(path),after=await lstat(path,{bigint:true});if(['dev','ino','size','mtimeNs','ctimeNs'].some(k=>s[k]!==after[k])||bytes.length!==row.bytes||sha(bytes)!==row.sha256)throw Error('File changed or fingerprint mismatch');return bytes;}
// Read-only diagnostics for uniquely corroborated bulk members. Never used as
// deletion evidence, never compare arbitrary renderer-supplied filesystem paths.
export async function reviewSTLGeometry(plan,dest,{libraryRoot,downloadRoot,limit=12}={}){
 if(dest.libraryRoot!==libraryRoot||dest.bundle!==plan.bundle||!inside(libraryRoot,dest.bundlePath))return [];
 const out=[];for(const r of dest.results.filter(x=>x.destinationStatus==='review'&&/\.stl$/i.test(x.originalPath))){if(out.length>=limit)break;const source=plan.rows.find(x=>x.id===r.sourceId);if(!source)continue;
  const peers=bulkPeerCandidates(plan,r,dest.results,source).filter(x=>x.destinationStatus==='planned'&&inside(dest.bundlePath,x.proposedPath));if(peers.length!==1)continue;const p=peers[0],dir=r.sourceExtractionDirectory??dest.extractionDirectory;
  const result={filename:r.originalPath,existingPath:p.proposedPath,existingOriginalPath:p.originalPath,sourceSHA256:r.sha256,existingSHA256:p.sha256,automaticDeletion:false};
  try{if(!inside(downloadRoot,dir)||!eq(dirname(dirname(dir)),downloadRoot)||!/^stl-trial-[A-Za-z0-9]+$/.test(basename(dirname(dir)))||!/^extracted-[A-Za-z0-9]+$/.test(basename(dir))||!/^\d{6}\.stl$/i.test(r.extractedName))throw Error('Invalid staged comparison scope');
   const a=await verifiedBytes(join(dir,r.extractedName),r),b=await verifiedBytes(p.proposedPath,p);out.push({...result,...compareSTLGeometry(a,b)});
  }catch(e){out.push({...result,status:'not-verified',reason:e.message});}
 }
 return out;
}
