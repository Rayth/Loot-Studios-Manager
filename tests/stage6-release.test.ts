import test from 'node:test';
import assert from 'node:assert/strict';
import {readFileSync} from 'node:fs';
import {mkdtemp,writeFile,mkdir,rm,symlink,link} from 'node:fs/promises';
import {join} from 'node:path';
import {tmpdir} from 'node:os';
import {createHash} from 'node:crypto';
import {assertArchiveEntries,hashFile,inventory,verifyRelease,verifyLegalResources} from '../scripts/verify-release.mjs';
const read=(p:string)=>readFileSync(new URL('../'+p,import.meta.url),'utf8');
const pkg=JSON.parse(read('package.json'));
const required=['desktop/main.mjs','desktop/index.html','desktop/preload.cjs','desktop/renderer.js','package.json','vendor/7zip/manifest.json'];
async function withTemp(fn:(dir:string)=>Promise<void>){const d=await mkdtemp(join(tmpdir(),'stl-stage6-'));try{await fn(d);}finally{await rm(d,{recursive:true,force:true});}}
test('production archive contains required runtime entries, allows duplicate legal notices, excludes development and unexpected vendor content',()=>{
 assert.doesNotThrow(()=>assertArchiveEntries(required,pkg));assert.doesNotThrow(()=>assertArchiveEntries(required.map(p=>'\\'+p.replaceAll('/','\\')),pkg));
 for(const entry of ['tests/fixture.json','node_modules/surprise/index.js','src/cli.ts','vendor/7zip/7z.exe','.env','desktop/../private.txt'])assert.throws(()=>assertArchiveEntries([...required,entry],pkg),/Unexpected/);
 assert.doesNotThrow(()=>assertArchiveEntries([...required,'LICENSE.txt','COPYRIGHT.md','BRANDING.md','CODE-SIGNING.md'],pkg));
 for(const entry of required)assert.throws(()=>assertArchiveEntries(required.filter(p=>p!==entry),pkg),/Missing/);
});
test('release evidence hashes actual bytes and produces deterministic relative paths',()=>withTemp(async d=>{await mkdir(join(d,'resources'));await writeFile(join(d,'resources','app.asar'),'synthetic');await writeFile(join(d,'a.exe'),'installer');const rows=await inventory(d);assert.deepEqual(rows.map(r=>r.path),['a.exe','resources/app.asar']);assert.equal(rows[0].sha256,createHash('sha256').update('installer').digest('hex'));assert.equal(rows[0].size,9);await writeFile(join(d,'a.exe'),'changed');assert.notEqual((await hashFile(join(d,'a.exe'))).sha256,rows[0].sha256);}));
test('release inventory rejects multiply linked and redirected artifacts',()=>withTemp(async d=>{await writeFile(join(d,'a'),'x');await link(join(d,'a'),join(d,'b'));await assert.rejects(inventory(d),/Unsafe artifact/);await rm(join(d,'b'));if(process.platform!=='win32'){await symlink(join(d,'a'),join(d,'alias'));await assert.rejects(inventory(d),/Unexpected package entry/);}}));
test('missing installer runtime or legal file prevents artifact verification',()=>withTemp(async d=>{await writeFile(join(d,'package.json'),JSON.stringify(pkg));await mkdir(join(d,'release','win-unpacked'),{recursive:true});await assert.rejects(verifyRelease({projectRoot:d}),/Missing production file/);}));
test('standard installation avoids ordinary arbitrary destination selection, preserves app data and does not auto-launch',()=>{assert.equal(pkg.build.nsis.allowToChangeInstallationDirectory,false);assert.equal(pkg.build.nsis.deleteAppDataOnUninstall,false);assert.equal(pkg.build.nsis.perMachine,false);assert.equal(pkg.build.nsis.runAfterFinish,false);assert.equal(pkg.build.publish,null);assert.match(pkg.scripts['dist:win'],/--publish never && npm run verify:release/);});
test('release workflow is manual, read-only, uses exact source archive and gates signing on audit result',()=>{const workflow=read('.github/workflows/release-preparation.yml');assert.match(workflow,/workflow_dispatch:/);assert.doesNotMatch(workflow,/pull_request_target:|contents: write|gh release create|--publish always/);for(const command of ['npm ci','npm test','npm run typecheck','npm audit --include=dev --audit-level=moderate','npm run dist:win','npm sbom --package-lock-only','git archive --format=zip'])assert.ok(workflow.includes(command));assert.match(workflow,/inputs\.sign && needs\.build\.outputs\.audit-ok == 'true'/);assert.match(workflow,/needs\.build\.outputs\.typecheck-ok == 'true'/);assert.match(workflow,/environment: signpath-production/);assert.match(workflow,/secrets\.SIGNPATH_API_TOKEN/);assert.match(workflow,/Get-AuthenticodeSignature/);assert.match(workflow,/Get-FileHash/);assert.match(read('CODE-SIGNING.md'),/Approval and production certificates are not yet available/);});

test('mandatory external legal resources are verified even when electron-builder omits every ASAR legal duplicate',()=>withTemp(async d=>{
 const names=['LICENSE.txt','PRIVACY.md','THIRD-PARTY-NOTICES.md','USER-GUIDE.md','SECURITY.md','COPYRIGHT.md','BRANDING.md','CODE-SIGNING.md'];
 const files=new Map<string,{size:number,sha256:string}>();
 for(const name of names){await writeFile(join(d,name),read(name));files.set('resources/legal/'+name,await hashFile(join(d,name)));}
 const must=(name:string)=>{const f=files.get(name);if(!f||!f.size)throw Error(`Missing production file: ${name}`);return f;};
 const base={projectRoot:d,must,entries:required,extract:()=>{throw Error('Attempted to extract absent legal duplicate');}};
 await verifyLegalResources(base);
 for(const name of names){const path='resources/legal/'+name;const saved=files.get(path)!;files.delete(path);await assert.rejects(verifyLegalResources(base),/Missing production file/);files.set(path,{...saved,sha256:'0'.repeat(64)});await assert.rejects(verifyLegalResources(base),/Legal document mismatch/);files.set(path,saved);}
 await verifyLegalResources({...base,entries:[...required,'\\LICENSE.txt','COPYRIGHT.md'],extract:(name:string)=>Buffer.from(read(name))});
 await assert.rejects(verifyLegalResources({...base,entries:[...required,'LICENSE.txt'],extract:()=>Buffer.from('modified licence')}),/Packed legal notice mismatch/);
}));
