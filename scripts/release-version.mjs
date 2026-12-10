// The Windows release pipeline supports only canonical stable and beta versions.
// Do not treat validation of a version as approval of a candidate.
import {readFileSync} from 'node:fs';
import {dirname,resolve,join} from 'node:path';
import {fileURLToPath} from 'node:url';
export function assertReleaseVersion(value){
 const m=typeof value==='string'&&/^(0|[1-9]\d{0,4})\.(0|[1-9]\d{0,4})\.(0|[1-9]\d{0,4})(?:-beta\.([1-9]\d{0,4}))?$/.exec(value);
 if(!m||m[0]!==value||m.slice(1).some(v=>v!==undefined&&Number(v)>65535))throw Error('Unexpected release version.');
 return value;
}
export function assertLockedReleaseVersion(pkg,lock){
 const version=assertReleaseVersion(pkg?.version);
 if(lock?.version!==version||lock?.packages?.['']?.version!==version)throw Error('Package and lockfile release versions disagree.');
 return version;
}
const here=fileURLToPath(import.meta.url);
if(process.argv[1]&&resolve(process.argv[1])===resolve(here)){
 const root=dirname(dirname(here));
 console.log(assertLockedReleaseVersion(JSON.parse(readFileSync(join(root,'package.json'),'utf8')),JSON.parse(readFileSync(join(root,'package-lock.json'),'utf8'))));
}
