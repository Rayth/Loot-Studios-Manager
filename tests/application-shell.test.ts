import test from 'node:test';
import assert from 'node:assert/strict';
import {readFileSync} from 'node:fs';
import {settingsDirectory} from '../src/settings.mjs';
const read=(name:string)=>readFileSync(new URL('../'+name,import.meta.url),'utf8');
const html=read('desktop/index.html'),css=read('desktop/style.css'),renderer=read('desktop/renderer.js'),main=read('desktop/main.mjs');
test('display branding preserves the original user data location and lock',()=>{
 assert.match(html,/<title>Loot Studios Library Manager<\/title>/);
 assert.match(main,/app\.setName\('Loot Studios Library Manager'\)/);
 assert.ok(main.indexOf("app.setPath('userData',settingsDirectory())")<main.indexOf('app.requestSingleInstanceLock()'));
 assert.equal(settingsDirectory('win32',{APPDATA:'C:\\Users\\Test\\AppData\\Roaming'}),'C:\\Users\\Test\\AppData\\Roaming\\STL Library Manager');
});
test('navigation has six icons and a separate Library above Settings',()=>{
 const nav=html.match(/<nav\b[\s\S]*?<\/nav>/)?.[0]||'';
 assert.equal((nav.match(/class="nav-icon"/g)||[]).length,6);
 assert.ok(nav.indexOf('id="navCollection"')<nav.indexOf('id="navSettings"'));
 assert.match(html,/<div id="collectionPage" hidden>/);
 assert.match(renderer,/\['navCollection','collection'\]/);
 assert.match(renderer,/\['collection','collectionPage','navCollection'\]/);
});
test('connection controls are global with explicit status styles',()=>{
 const header=html.match(/<header\b[\s\S]*?<\/header>/)?.[0]||'';
 for(const id of ['connectionBanner','connectionTitle','connectionMessage','bannerLogin'])assert.ok(header.includes(`id="${id}"`));
 assert.equal((html.match(/id="connectionBanner"/g)||[]).length,1);
 assert.match(css,/\.connection\[data-auth="connected"\] \.status-dot\{background:#4ade80\}/);
 assert.match(renderer,/\$\('bannerLogin'\)\.hidden=state==='connected'/);
 assert.match(renderer,/on\('bannerLogin',async\(\)=>\{clearPlan\(\);browserState\(await api\.openBrowser\(\)\);\}/);
});
test('application shell keeps scrolling within content',()=>{
 assert.match(css,/html,body\{height:100%;overflow:hidden\}/);
 assert.match(css,/\.layout\{flex:1 1 auto;min-height:0;/);
 assert.match(css,/main\{min-height:0;overflow-y:auto;overflow-x:hidden;/);
 assert.match(renderer,/\$\('mainContent'\)\.scrollTop=0/);
});
