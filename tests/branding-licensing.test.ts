import test from 'node:test';
import assert from 'node:assert/strict';
import {readFileSync} from 'node:fs';
import {settingsDirectory} from '../src/settings.mjs';
import {SUPPLIER_PARTITION} from '../src/browser-policy.mjs';
const read=(path:string)=>readFileSync(new URL('../'+path,import.meta.url));
const text=(path:string)=>read(path).toString('utf8');
const pkg=JSON.parse(text('package.json'));
const html=text('desktop/index.html');

test('public identity is consistent while application and profile identities are unchanged',()=>{
 assert.equal(pkg.name,'stl-library-manager');assert.equal(pkg.productName,'STL Library Manager');assert.equal(pkg.build.productName,pkg.productName);
 assert.equal(pkg.build.appId,'org.stllibrarymanager.desktop');assert.equal(pkg.build.nsis.shortcutName,pkg.productName);assert.equal(pkg.build.nsis.uninstallDisplayName,pkg.productName);
 assert.equal(settingsDirectory('win32',{APPDATA:'D:\\Profiles\\Test'}),'D:\\Profiles\\Test\\STL Library Manager');assert.equal(SUPPLIER_PARTITION,'persist:loot-studios');
 assert.match(text('desktop/main.mjs'),/title:'STL Library Manager — Supplier browser'/);assert.match(html,/<h1>STL Library Manager<\/h1>/);
});
test('approved local wordmark and icon are present in dashboard and package; CSP allows only local images',()=>{
 assert.match(html,/img-src 'self';/);assert.match(html,/class="brand-icon" src="\.\.\/assets\/icon\.png"/);assert.match(html,/class="about-logo" src="\.\.\/assets\/logo\.png"/);
 for(const path of ['assets/logo.png','assets/icon.png','assets/icon.ico'])assert.ok(pkg.build.files.includes(path));
 const logo=read('assets/logo.png');assert.equal(logo.subarray(0,8).toString('hex'),'89504e470d0a1a0a');assert.ok(logo.readUInt32BE(16)>logo.readUInt32BE(20));assert.equal(logo[25],6);
});
test('GPLv3-only licence permits commercial use and redistribution without added restrictions',()=>{
 const licence=text('LICENSE.txt');assert.equal(pkg.license,'GPL-3.0-only');assert.equal(pkg.author.name,'Ryan Morrison');assert.equal(pkg.build.nsis.license,'LICENSE.txt');
 assert.match(licence,/GNU GENERAL PUBLIC LICENSE/);assert.match(licence,/Version 3, 29 June 2007/);assert.match(licence,/You may charge any price or no price/);assert.match(licence,/You may not impose any further restrictions/);assert.match(licence,/Corresponding Source/);
 assert.match(text('COPYRIGHT.md'),/Copyright \(C\) 2026 Ryan Morrison/);assert.match(html,/Developed by Ryan Morrison/);assert.match(html,/Commercial redistribution is permitted by the licence but discouraged/);assert.match(text('BRANDING.md'),/not an additional GPL condition/);
});
test('public documentation and packaged notices identify publisher and preserve separate third-party rights',()=>{
 for(const path of ['LICENSE.txt','PRIVACY.md','THIRD-PARTY-NOTICES.md']){assert.ok(pkg.build.files.includes(path));assert.ok(read(path).length>0);assert.ok(pkg.build.extraResources.some((r:{from:string,to:string})=>r.from===path&&r.to==='legal/'+path));}
 assert.match(text('PRIVACY.md'),/Publisher: Ryan Morrison/);assert.match(text('README.md'),/Commercial redistribution is permitted under GPLv3 but discouraged/);assert.match(text('THIRD-PARTY-NOTICES.md'),/LICENSES\.chromium\.html/);
 assert.match(text('THIRD-PARTY-NOTICES.md'),/7-Zip 26.06 is bundled/);assert.equal(pkg.build.publish,null);
 const lock=JSON.parse(text('package-lock.json'));assert.equal(lock.packages[''].license,pkg.license);
 for(const [name,entry] of Object.entries(lock.packages) as [string,{version:string}][])if(name)assert.ok(text('THIRD-PARTY-NOTICES.md').includes('| `'+name+'` | '+entry.version+' |'));
});
