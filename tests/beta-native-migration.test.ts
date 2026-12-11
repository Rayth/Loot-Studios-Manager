import test from 'node:test';
import assert from 'node:assert/strict';
import {readFileSync,mkdtempSync,mkdirSync,writeFileSync,rmSync,realpathSync} from 'node:fs';
import {registerHooks} from 'node:module';
import {tmpdir} from 'node:os';
import {fileURLToPath,pathToFileURL} from 'node:url';
import {join} from 'node:path';
import {candidateInputs,migratedManifest,acceptedCandidate,assertHostedCandidate,sha256,verifyPromotedCandidate} from '../scripts/beta-native-candidate.mjs';
import {verifyCandidateLock} from '../scripts/probe-beta-build-candidate.mjs';
import {redirectTemplateBinding,templateLoadHook,assertNativeCompiler,reviewedV27Templates,reviewedV27InstallSection,removeV27UpdaterMarker,verifiedV27InstallSection} from '../scripts/build-win-v27-candidate.mjs';
import {assertNsisConfiguration} from '../scripts/nsis-toolset.mjs';
import {directCompiler} from '../scripts/build-win.mjs';
const root=fileURLToPath(new URL('..',import.meta.url));
const read=(p:string)=>readFileSync(join(root,p));
const baseline=JSON.parse(read('tests/fixtures/beta-native-baseline/package.json').toString()),oldLock=JSON.parse(read('tests/fixtures/beta-native-baseline/package-lock.json').toString());
const env={STL_BETA_NATIVE_CANDIDATE:'1',GITHUB_ACTIONS:'true',RUNNER_ENVIRONMENT:'github-hosted',RUNNER_OS:'Windows',GITHUB_REPOSITORY:'Rayth/STL-Library-Manager',GITHUB_EVENT_NAME:'workflow_dispatch'};
test('retained candidate bytes match the accepted hosted audit and existing production runtime pins',()=>{
 const {candidate,lock,lockBytes}=candidateInputs(root);
 assert.equal(sha256(lockBytes),acceptedCandidate.lockSha256);assert.ok(verifyCandidateLock(baseline,oldLock,candidate,lock).length>0);
 const pkg=migratedManifest(candidate);assert.equal(pkg.build.nativeModules.npmRebuild,false);assert.equal(pkg.build.win.sign,false);assert.equal(pkg.build.publish,null);assert.equal(pkg.build.npmRebuild,undefined);
 const restored=structuredClone(pkg);delete restored.build.nativeModules;delete restored.build.win.sign;restored.build.npmRebuild=false;assert.deepEqual(restored,candidate);
 assert.equal(baseline.devDependencies['electron-builder'],'^26.0.0');assert.equal(oldLock.packages['node_modules/electron-builder'].version,'26.18.0');
});
test('historical isolated entry stays hosted-only; promoted v27 requires reviewed unsigned configuration',()=>{
 const {candidate,lock}=candidateInputs(root),pkg=migratedManifest(candidate);
 assert.throws(()=>assertHostedCandidate(root,{},'win32','x64'),/dedicated hosted/);
 assert.doesNotThrow(()=>assertNsisConfiguration(pkg,lock,{}));
 assert.doesNotThrow(()=>verifyPromotedCandidate(root));
 assert.doesNotThrow(()=>assertNsisConfiguration(pkg,lock,env));
 assert.throws(()=>assertNsisConfiguration({...pkg,build:{...pkg.build,win:{...pkg.build.win,sign:true}}},lock,env),/v27 NSIS build configuration/);
 assert.throws(()=>assertNsisConfiguration(pkg,lock,{...env,ELECTRON_BUILDER_NSIS_DIR:'other'}),/override refused/);
});
test('ESM hook rewrites exactly one reviewed template binding and refuses changed bytes or format',()=>{
 const src='import { getTemplatePath } from "../../../util/pathManager.js";\nexport const nsisTemplatesDir = getTemplatePath("nsis");\nexport const untouched = true;\n';
 const overlay='C:\\test with spaces\\nsis',url='file:///candidate/dist/nsisUtil.js';
 assert.match(redirectTemplateBinding(src,overlay),/export const untouched = true/);
 assert.ok(redirectTemplateBinding(src,overlay).includes(JSON.stringify(overlay)));
 assert.throws(()=>redirectTemplateBinding(src+src,overlay),/Unreviewed/);assert.throws(()=>redirectTemplateBinding('export const nsisTemplatesDir = other();',overlay),/Unreviewed/);
 let calls=0;const hook=templateLoadHook(url,Buffer.from(src),overlay,()=>calls++);
 const other={format:'module',source:'anything'};assert.equal(hook('file:///other.js',{},()=>other),other);assert.equal(calls,0);
 const output=hook(url,{},()=>({format:'module',source:Buffer.from(src)}));assert.equal(calls,1);assert.equal(output.source,redirectTemplateBinding(src,overlay));
 assert.throws(()=>hook(url,{},()=>({format:'module',source:src+'changed'})),/bytes changed/);assert.throws(()=>hook(url,{},()=>({format:'commonjs',source:src})),/format/);
 assert.equal(reviewedV27Templates.length,2);assert.equal(reviewedV27Templates[0].counts.SetLnkAUMI,5);
});
test('candidate verifies upstream native compiler resolution without allowing batch or alternate toolset',()=>{
 const expected=directCompiler(join('cache','nsis'), '1.2.1',null,{});assert.doesNotThrow(()=>assertNativeCompiler(expected,expected));
 assert.throws(()=>assertNativeCompiler({...expected,path:'makensis.cmd'},expected),/differs/);
 assert.throws(()=>assertNativeCompiler({...expected,env:{NSISDIR:'elsewhere'}},expected),/differs/);
 assert.throws(()=>assertNativeCompiler({...expected,env:{...expected.env,OTHER:'1'}},expected),/differs/);
});
function safetyJob(source:string){
 const parts=source.replaceAll('\r\n','\n').split('  safety:\n');
 assert.equal(parts.length,2,'Expected exactly one safety job');
 assert.ok(parts[1].trim().length>0,'Safety job must not be empty');
 // Stop at the next sibling job; compare every byte of the ordinary job.
 const next=parts[1].search(/^  [A-Za-z0-9_-]+:[ \t]*$/m);
 return next<0?parts[1]:parts[1].slice(0,next);
}
test('workflow isolates exact candidate and runs existing native safety only on separate runner',()=>{
 const w=read('tests/fixtures/beta-native-baseline/beta-native-migration.yml').toString().replaceAll('\r\n','\n');
 assert.match(w,/git archive --format=zip/);assert.match(w,/npm.cmd ci --ignore-scripts --engine-strict/);assert.match(w,/vulnerabilities.total -ne 0/);
 assert.match(w,/build-win-v27-candidate','verify-release','collect-nsis-evidence','prepare-distribution-materials'/);
 assert.match(w,/needs: build\s+runs-on: windows-2025/);assert.match(w,/permissions: \{\}/);assert.match(w,/if: always\(\)/);
 assert.doesNotMatch(w,/contents: write|gh release|--publish always|signpath/);
 const old=read('.github/workflows/installer-safety.yml').toString();
 const expected=safetyJob(old).replaceAll('stage6b-test-inputs-','stage6a-beta-native-test-inputs-').replaceAll('stage6b-installer-safety-','stage6a-beta-native-safety-');
 for(const source of [w,w.replaceAll('\n','\r\n')]){
  assert.equal(safetyJob(source),expected);
  assert.equal(safetyJob(source),safetyJob(old.replaceAll('\r\n','\n').replaceAll('\n','\r\n')).replaceAll('stage6b-test-inputs-','stage6a-beta-native-test-inputs-').replaceAll('stage6b-installer-safety-','stage6a-beta-native-safety-'));
 }
 assert.throws(()=>safetyJob('jobs:\n  build:\n'),/exactly one safety job/);
 assert.throws(()=>safetyJob(w+'\n  safety:\n'),/exactly one safety job/);
 assert.notEqual(safetyJob(w.replace('needs: build','needs: other')),expected);
 assert.equal(safetyJob(w+'  another-job:\n    runs-on: windows-2025\n'),expected);
});
test('early regression failures retain diagnostics without allowing candidate build',()=>{
 const w=read('tests/fixtures/beta-native-baseline/beta-native-migration.yml').toString().replaceAll('\r\n','\n');
 const build=w.split('  safety:\n')[0];
 assert.ok(build.indexOf('Initialise migration evidence')<build.indexOf('actions/checkout@v6'));
 assert.ok(build.indexOf('Initialise migration evidence')<build.indexOf('Run baseline regression suite'));
 assert.match(build,/npm\.cmd test \*> "\$evidence\/baseline-tests\.txt"[\s\S]*?\$code = \$LASTEXITCODE[\s\S]*?if \(\$code -ne 0\) \{ throw/);
 assert.match(build,/Retain migration build evidence even if blocked\s+if: always\(\)/);
 assert.match(build,/migration-start\.json/);
 assert.match(build,/if-no-files-found: error/);
 assert.doesNotMatch(build,/continue-on-error:/);
 assert.ok(build.indexOf('Run baseline regression suite')<build.indexOf('Stage tracked source'));

});

test('actual synchronous ESM loader redirects only the disposable module and leaves disk bytes unchanged',async()=>{
 const temporary=realpathSync(mkdtempSync(join(tmpdir(),'stl-esm-test-')));
 const file=join(temporary,'nsisUtil.mjs'),url=pathToFileURL(file).href;
 const source=Buffer.from('const getTemplatePath = x => x;\nexport const nsisTemplatesDir = getTemplatePath("nsis");\nexport const untouched = 7;\n');
 writeFileSync(file,source);let count=0;
 const overlay=join(temporary,'overlay with spaces');
 const hook=registerHooks({load:templateLoadHook(url,source,overlay,()=>count++)});
 try{const module=await import(url);assert.equal(module.nsisTemplatesDir,overlay);assert.equal(module.untouched,7);assert.equal(count,1);assert.deepEqual(readFileSync(file),source);}
 finally{hook.deregister();rmSync(temporary,{recursive:true,force:true});}
});

// Exact upstream context independently checked against the pinned v27 Git blob.
const upstreamMarkerContext=[
 '!insertmacro installApplicationFiles','',
 '# Self-identify the install method for the auto-updater (parity with the Linux `package-type` marker).',
 '# This is the only install-time signal that differs between nsis and nsis-web — the app payload itself is',
 '# byte-identical (both targets share one app archive). electron-updater reads this to default',
 '# disableWebInstaller=false for nsis-web installs.',
 'FileOpen $0 "$INSTDIR\\resources\\package-type" w',
 '!ifdef APP_PACKAGE_URL','  FileWrite $0 "nsis-web"','!else','  FileWrite $0 "nsis"','!endif','FileClose $0','ClearErrors','',
 '!insertmacro registryAddInstallInfo'
].join('\n');
test('v27 removes the exact automatic-updater marker, retaining payload installation and registration',()=>{
 let hash=14695981039346656037n;for(const c of upstreamMarkerContext)hash=BigInt.asUintN(64,(hash^BigInt(c.charCodeAt(0)))*1099511628211n);
 assert.equal(hash.toString(16),'d9c37ae1212dded3');
 const before='SetOutPath $INSTDIR\n',after='\n!insertmacro addStartMenuLink $keepShortcuts\n';
 assert.equal(removeV27UpdaterMarker(before+upstreamMarkerContext+after),before+'!insertmacro installApplicationFiles\n\n!insertmacro registryAddInstallInfo'+after);
 assert.equal(reviewedV27InstallSection.blob,'ba85784c5ccb3b2390fa9931df17e5d6d20e37e4');
 assert.throws(()=>verifiedV27InstallSection(Buffer.from(upstreamMarkerContext)),/Unreviewed v27 installSection template bytes/);
 for(const changed of [upstreamMarkerContext.replace('FileWrite $0 "nsis"','FileWrite $0 "other"'),upstreamMarkerContext+upstreamMarkerContext,'!insertmacro installApplicationFiles\n!insertmacro registryAddInstallInfo'])assert.throws(()=>removeV27UpdaterMarker(changed),/Unreviewed/);
 assert.throws(()=>removeV27UpdaterMarker(upstreamMarkerContext+'\nFileOpen $0 "$INSTDIR\\resources\\package-type" w'),/reference remains/);
});
test('reviewed v27 overlay removes the marker; exact installed payload checks remain mandatory',()=>{
 const candidate=read('scripts/build-win-v27-candidate.mjs').toString();
 assert.match(candidate,/join\(overlay,reviewedV27InstallSection.path\)/);
 assert.match(candidate,/writeFile\(installSection,verifiedV27InstallSection\(await readFile\(installSection\)\)\)/);
 assert.ok(candidate.indexOf('report.updaterMarkerRemoved=true')<candidate.indexOf('hook=registerHooks'));
 assert.match(read('scripts/build-win.mjs').toString(),/return buildReviewedV27\(root,target\)/);
 const guest=read('scripts/installer-safety-guest.ps1').toString();
 assert.match(guest,/\$extra = @\('uninstallerIcon.ico', \(Split-Path -Leaf \(Uninstaller\)\)\)/);
 assert.match(guest,/Unexpected installed candidate file/);
});

// Permit a synchronized canonical version change, not policy or graph drift.
test('promoted input guard permits only synchronized version changes and rejects graph or policy drift',()=>{
 const temporary=mkdtempSync(join(tmpdir(),'stl-promoted-test-'));
 try{
  const fixture=join(temporary,'tests','fixtures','beta-native');
  mkdirSync(fixture,{recursive:true});
  for(const name of ['package.json','package-lock.json'])writeFileSync(join(fixture,name),read('tests/fixtures/beta-native/'+name));
  const pkg=JSON.parse(read('package.json').toString()),lock=JSON.parse(read('package-lock.json').toString());
  const put=(p,l)=>{writeFileSync(join(temporary,'package.json'),JSON.stringify(p));writeFileSync(join(temporary,'package-lock.json'),JSON.stringify(l));};
  put(pkg,lock);assert.doesNotThrow(()=>verifyPromotedCandidate(temporary));
  const next=structuredClone(pkg),nextLock=structuredClone(lock);
  next.version='1.0.21-beta.1';nextLock.version=next.version;nextLock.packages[''].version=next.version;
  put(next,nextLock);assert.doesNotThrow(()=>verifyPromotedCandidate(temporary));
  for(const change of [p=>{p.build.win.sign=true;},p=>{p.build.nsis.deleteAppDataOnUninstall=true;},p=>{p.overrides['@electron/rebuild@4.2.1']['node-gyp']='12.4.0';},p=>{p.build.downloadAlternateFFmpeg=false;}]){
   const bad=structuredClone(pkg);change(bad);put(bad,lock);assert.throws(()=>verifyPromotedCandidate(temporary),/differs/);
  }
  const badLock=structuredClone(lock);badLock.packages['node_modules/node-gyp'].version='12.4.0';put(pkg,badLock);assert.throws(()=>verifyPromotedCandidate(temporary),/differs/);
  put(next,lock);assert.throws(()=>verifyPromotedCandidate(temporary),/disagree/);
 }finally{rmSync(temporary,{recursive:true,force:true});}
});
