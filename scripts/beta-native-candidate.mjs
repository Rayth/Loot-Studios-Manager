// Hosted-only native experiment. The root checkout and its production lock
// remain unchanged; only the disposable git-archive workspace is configured.
import {createHash} from 'node:crypto';
import {readFileSync,writeFileSync,existsSync,realpathSync,lstatSync} from 'node:fs';
import {join,dirname,resolve,relative,isAbsolute} from 'node:path';
import {fileURLToPath,pathToFileURL} from 'node:url';
import {isDeepStrictEqual} from 'node:util';
import {verifyCandidateLock} from './probe-beta-build-candidate.mjs';
import {assertLockedReleaseVersion} from './release-version.mjs';
export const acceptedCandidate=Object.freeze({sourceCommit:'4215c86f1f7dbaf7a312a19046796db7cb32ddef',artifactSha256:'c0ed7010947c87ce6743d4f895dd3a41d545c8cc491560973be1cf45eb0f861b',packageSha256:'80fb830a0e56a8757dd8821700879711f4b19cada7a8c9cdd0a255ebcfa765b0',lockSha256:'741af0ffb5dceb835322af1931907e28208ca2f9c690edf8f354f69b06ebe00e'});
export const sha256=bytes=>createHash('sha256').update(bytes).digest('hex');
export function assertHostedCandidate(root,env=process.env,platform=process.platform,arch=process.arch){
 if(platform!=='win32'||arch!=='x64'||env.STL_BETA_NATIVE_CANDIDATE!=='1'||env.GITHUB_ACTIONS!=='true'||env.RUNNER_ENVIRONMENT!=='github-hosted'||env.RUNNER_OS!=='Windows'||env.GITHUB_REPOSITORY?.toLowerCase()!=='rayth/stl-library-manager'||env.GITHUB_EVENT_NAME!=='workflow_dispatch'||!env.RUNNER_TEMP||!env.GITHUB_WORKSPACE||!(/^[a-f0-9]{40}$/).test(env.GITHUB_SHA??''))throw Error('Only the dedicated hosted Windows x64 candidate workflow may run.');
 const expected=join(realpathSync(env.RUNNER_TEMP),'stl-beta-native-work');
 const actual=realpathSync(root);
 if(actual.toLowerCase()!==expected.toLowerCase()||lstatSync(root).isSymbolicLink())throw Error('Candidate must be the exact disposable runner workspace.');
 const rel=relative(realpathSync(env.GITHUB_WORKSPACE),actual);
 if(!rel||(!isAbsolute(rel)&&rel!=='..'&&!rel.startsWith('..\\')&&!rel.startsWith('../')))throw Error('Candidate must be outside the repository checkout.');
}
export function migratedManifest(candidate){
 const pkg=structuredClone(candidate);
 if(pkg.build?.npmRebuild!==false||pkg.build.nativeModules!=null||pkg.build.win?.sign!=null||pkg.build.publish!==null)throw Error('Unexpected accepted candidate configuration.');
 delete pkg.build.npmRebuild;
 pkg.build.nativeModules={npmRebuild:false};
 pkg.build.win.sign=false;
 return pkg;
}
export function candidateInputs(root){
 const fixture=join(root,'tests','fixtures','beta-native');
 const bytes=readFileSync(join(fixture,'package.json')),lockBytes=readFileSync(join(fixture,'package-lock.json'));
 if(sha256(bytes)!==acceptedCandidate.packageSha256||sha256(lockBytes)!==acceptedCandidate.lockSha256)throw Error('Accepted candidate input hash mismatch.');
 return {candidate:JSON.parse(bytes),lock:JSON.parse(lockBytes),lockBytes};
}
export function prepareNativeCandidate(root){
 assertHostedCandidate(root);
 if(existsSync(join(root,'node_modules'))||existsSync(join(root,'release')))throw Error('Candidate workspace is not fresh.');
 const {candidate,lock,lockBytes}=candidateInputs(root);
 const packagePath=join(root,'package.json'),lockPath=join(root,'package-lock.json');
 const pkg=JSON.parse(readFileSync(packagePath)),baseline=JSON.parse(readFileSync(lockPath));
 verifyCandidateLock(pkg,baseline,candidate,lock);
 const next=migratedManifest(candidate);
 const packageBytes=Buffer.from(JSON.stringify(next,null,2)+'\n');
 writeFileSync(packagePath,packageBytes);writeFileSync(lockPath,lockBytes);
 return {schemaVersion:1,status:'candidate-prepared-not-release-approval',sourceCommit:process.env.GITHUB_SHA,acceptedCandidate,packageSha256:sha256(packageBytes),lockSha256:sha256(lockBytes),publicationAllowed:false,promotionAllowed:false};
}
export function verifyNativeCandidate(root){
 assertHostedCandidate(root);
 const {candidate,lockBytes}=candidateInputs(root);
 if(!isDeepStrictEqual(JSON.parse(readFileSync(join(root,'package.json'))),migratedManifest(candidate))||!readFileSync(join(root,'package-lock.json')).equals(lockBytes))throw Error('Native candidate manifest or lock changed.');
}
// Production uses the exact accepted dependency graph and build policy.
// Version-only changes must still pass the normal release-version contract.
export function verifyPromotedCandidate(root){
 const {candidate,lock:expectedLock}=candidateInputs(root);
 const pkg=JSON.parse(readFileSync(join(root,'package.json'))),lock=JSON.parse(readFileSync(join(root,'package-lock.json')));
 assertLockedReleaseVersion(pkg,lock);
 const expected=migratedManifest(candidate);expected.version=pkg.version;
 expectedLock.version=pkg.version;expectedLock.packages[''].version=pkg.version;
 if(!isDeepStrictEqual(pkg,expected)||!isDeepStrictEqual(lock,expectedLock))throw Error('Promoted manifest or dependency graph differs from the accepted candidate. Review before building.');
 return {pkg,lock};
}
const here=fileURLToPath(import.meta.url);
if(process.argv[1]&&pathToFileURL(resolve(process.argv[1])).href===import.meta.url){
 const root=dirname(dirname(here));
 if(process.argv.length===3&&process.argv[2]==='prepare')console.log(JSON.stringify(prepareNativeCandidate(root),null,2));
 else if(process.argv.length===3&&process.argv[2]==='verify')verifyNativeCandidate(root);
 else throw Error('Expected prepare or verify.');
}
