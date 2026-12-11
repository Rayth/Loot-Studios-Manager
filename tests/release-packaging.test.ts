import test from 'node:test';
import assert from 'node:assert/strict';
import {readFileSync,existsSync} from 'node:fs';
const read=(path:string)=>readFileSync(new URL('../'+path,import.meta.url));
const pkg=JSON.parse(read('package.json').toString());
const main=read('desktop/main.mjs').toString();
test('stable release installer is isolated from user library and preserves app data',()=>{
 assert.equal(pkg.version,'1.0.20');
 assert.equal(pkg.build.nsis.deleteAppDataOnUninstall,false);
 assert.equal(pkg.build.nsis.perMachine,false);
 assert.equal(pkg.build.publish,null);
 assert.match(pkg.scripts['dist:win'],/--publish never/);
 assert.deepEqual(pkg.build.win.target,[{target:'nsis',arch:['x64']}]);
 assert.match(main,/app\.setPath\('userData',settingsDirectory\(\)\)/);
});
test('release packages runtime but not tests, reports or development notes',()=>{
 assert.deepEqual(pkg.build.files,['desktop/**/*','src/**/*','assets/icon.png','assets/icon.ico','assets/logo.png','package.json','LICENSE.txt','PRIVACY.md','THIRD-PARTY-NOTICES.md','!src/cli.ts','vendor/7zip/manifest.json','USER-GUIDE.md','SECURITY.md','COPYRIGHT.md','BRANDING.md','CODE-SIGNING.md']);
 assert.equal(pkg.build.asar,true);
 assert.ok(existsSync(new URL('../'+pkg.main,import.meta.url)));
});
test('application icon is a valid multiresolution Windows icon and is wired to windows and notifications',()=>{
 const ico=read('assets/icon.ico'),png=read('assets/icon.png');
 assert.equal(ico.readUInt16LE(0),0);assert.equal(ico.readUInt16LE(2),1);
 const count=ico.readUInt16LE(4);assert.ok(count>=6);
 const widths=[];for(let i=0;i<count;i++){const off=6+i*16; widths.push(ico[off]||256);assert.ok(ico.readUInt32LE(off+12)+ico.readUInt32LE(off+8)<=ico.length);}
 for(const size of [16,32,48,256])assert.ok(widths.includes(size));
 assert.equal(png.subarray(0,8).toString('hex'),'89504e470d0a1a0a');assert.equal(png.readUInt32BE(16),256);assert.equal(png.readUInt32BE(20),256);
 assert.equal(pkg.build.win.icon,'assets/icon.ico');for(const key of ['installerIcon','uninstallerIcon','installerHeaderIcon'])assert.equal(pkg.build.nsis[key],pkg.build.win.icon);
 assert.equal([...main.matchAll(/new BrowserWindow\(\{icon:applicationIcon/g)].length,2);
 assert.match(main,/new Notification\(\{icon:applicationIcon/);
 assert.ok(main.includes(`app.setAppUserModelId('${pkg.build.appId}')`));
});

test('stable release identifies the independent project without adding runtime dependencies or publication credentials',()=>{
 assert.equal(pkg.author.name,'Ryan Morrison');
 assert.equal(pkg.private,true);
 assert.deepEqual(Object.keys(pkg.dependencies??{}),[]);
 assert.equal(pkg.build.publish,null);
 assert.equal(pkg.build.appId,'org.stllibrarymanager.desktop');
 assert.equal(pkg.build.win.artifactName,'STL-Library-Manager-${version}-Windows-${arch}-Setup.${ext}');
 assert.equal(pkg.build.nativeModules.npmRebuild,false);assert.equal(pkg.build.npmRebuild,undefined);assert.equal(pkg.build.win.sign,false);
});
test('package lock and release version are synchronised without changing the dependency declarations',()=>{
 const lock=JSON.parse(read('package-lock.json').toString());assert.equal(lock.version,pkg.version);assert.equal(lock.packages[''].version,pkg.version);assert.deepEqual(lock.packages[''].devDependencies,pkg.devDependencies);
});
