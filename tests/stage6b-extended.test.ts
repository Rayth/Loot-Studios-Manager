import test from 'node:test';
import assert from 'node:assert/strict';
import {readFileSync} from 'node:fs';
import {sandboxConfig,xmlEscape,prepare} from '../scripts/prepare-installer-sandbox.mjs';
import {expectedBundles,relevantToolFile} from '../scripts/collect-nsis-evidence.mjs';
import {mkdtemp,mkdir,writeFile,rm} from 'node:fs/promises';
import {join} from 'node:path';
import {tmpdir} from 'node:os';
import {createHash} from 'node:crypto';
const read=(p:string)=>readFileSync(new URL('../'+p,import.meta.url),'utf8');
test('sandbox config only maps distinct input and evidence directories, with networking off',()=>{
 const config=sandboxConfig('C:\\build & tests\\input','C:\\build & tests\\output');
 assert.equal((config.match(/<MappedFolder>/g)||[]).length,2);assert.match(config,/<Networking>Disable<\/Networking>/);assert.match(config,/<ReadOnly>true<\/ReadOnly>/);assert.match(config,/<ReadOnly>false<\/ReadOnly>/);assert.match(config,/build &amp; tests/);assert.match(config,/<ClipboardRedirection>Disable<\/ClipboardRedirection>/);assert.throws(()=>sandboxConfig('C:\\x','c:\\X'));
 assert.equal(xmlEscape('<>&"\''),'&lt;&gt;&amp;&quot;&apos;');
});
test('sandbox preparation rejects installer bytes different from release evidence',async()=>{
 const root=await mkdtemp(join(tmpdir(),'stl-sandbox-test-'));try{await mkdir(join(root,'release','evidence'),{recursive:true});const name='STL-Library-Manager-1.0.20-Windows-x64-Setup.exe';await writeFile(join(root,'package.json'),JSON.stringify({version:'1.0.20'}));await writeFile(join(root,'release',name),'changed');await writeFile(join(root,'release','evidence','production-files.json'),JSON.stringify({version:'1.0.20',installer:{path:name,sha256:createHash('sha256').update('original').digest('hex'),size:8}}));await assert.rejects(prepare({projectRoot:root}),/differs from production evidence/);}finally{await rm(root,{recursive:true,force:true});}
});
test('native safety harness refuses ordinary host execution and explicitly reports untested scenarios',()=>{
 const s=read('scripts/installer-safety-guest.ps1');assert.match(s,/WDAGUtilityAccount/);assert.match(s,/Refusing to run outside/);assert.match(s,/Expected safety refusal \(2\)/);assert.match(s,/Hash-At/);assert.match(s,/Not-Run 'interrupted-install-or-upgrade'/);assert.match(s,/Not-Run 'symbolic-link-specific'/);assert.doesNotMatch(s,/Remove-Item[^\n]*-Recurse/i);
});
test('NSIS evidence collection identifies pinned legacy toolsets and never marks licensing approved',()=>{
 assert.deepEqual(expectedBundles,['nsis-3.0.4.1','nsis-resources-3.4.1']);for(const x of ['COPYING','License.txt','StdUtils.dll','makensis.exe','source.7z','README.md'])assert.ok(relevantToolFile(x),x);assert.equal(relevantToolFile('unrelated.png'),false);const s=read('scripts/collect-nsis-evidence.mjs');assert.match(s,/requires-manual-licence-review/);assert.match(s,/Installer does not match verified production evidence/);assert.match(s,/ELECTRON_BUILDER_NSIS_RESOURCES_DIR/);
});
