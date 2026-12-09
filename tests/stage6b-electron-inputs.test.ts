import test from 'node:test';
import assert from 'node:assert/strict';
import {readFileSync} from 'node:fs';
import {mkdtemp,mkdir,writeFile,rm} from 'node:fs/promises';
import {join} from 'node:path';
import {tmpdir} from 'node:os';
import {verifyElectronInputs} from '../scripts/prepare-electron.mjs';
const read=(p:string)=>readFileSync(new URL('../'+p,import.meta.url),'utf8');
test('Windows packaging explicitly prepares the locked Electron distribution before building on clean runners',()=>{
 const pkg=JSON.parse(read('package.json'));
 assert.equal(pkg.scripts['prepare:electron'],'node scripts/prepare-electron.mjs');
 for(const key of ['dist:win','pack:win'])assert.match(pkg.scripts[key],/^npm run prepare:7zip && npm run prepare:electron && node scripts\/build-win\.mjs /);
 assert.match(pkg.scripts['dist:win'],/--publish never && npm run verify:release$/);
 const helper=read('scripts/prepare-electron.mjs');
 assert.match(helper,/execFileSync\(process\.execPath,\[join\(projectRoot,'node_modules','electron','install\.js'\)\]/);
 assert.match(helper,/ELECTRON_INSTALL_PLATFORM:'win32',ELECTRON_INSTALL_ARCH:'x64'/);
});
test('Electron preparation fails closed if the lazy distribution is absent, stale, incomplete or mismatched with the lockfile',async()=>{
 const root=await mkdtemp(join(tmpdir(),'stl-electron-inputs-'));
 try{
  const electron=join(root,'node_modules','electron'),dist=join(electron,'dist');
  await mkdir(electron,{recursive:true});
  await writeFile(join(root,'package-lock.json'),JSON.stringify({packages:{'node_modules/electron':{version:'45.6.1'}}}));
  await writeFile(join(electron,'package.json'),JSON.stringify({name:'electron',version:'45.6.1'}));
  await assert.rejects(verifyElectronInputs(root),/ENOENT/);
  await mkdir(dist);await writeFile(join(dist,'version'),'v45.6.0');
  await assert.rejects(verifyElectronInputs(root),/distribution version differs/);
  await writeFile(join(dist,'version'),'v45.6.1');
  await writeFile(join(dist,'electron.exe'),'test binary');
  await assert.rejects(verifyElectronInputs(root),/ENOENT/);
  await writeFile(join(dist,'LICENSE'),'Electron licence');
  await writeFile(join(dist,'LICENSES.chromium.html'),'');
  await assert.rejects(verifyElectronInputs(root),/Empty Electron distribution input/);
  await writeFile(join(dist,'LICENSES.chromium.html'),'Chromium licences');
  assert.equal(await verifyElectronInputs(root),'45.6.1');
  await writeFile(join(electron,'package.json'),JSON.stringify({name:'electron',version:'45.6.2'}));
  await assert.rejects(verifyElectronInputs(root),/differs from the lockfile/);
 }finally{await rm(root,{recursive:true,force:true});}
});
