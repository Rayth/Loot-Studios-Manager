import test from 'node:test';
import assert from 'node:assert/strict';
import {readFileSync} from 'node:fs';
import {checkApplicationUpdate,selectApplicationUpdate,officialReleasesAPI,officialReleasesPage} from '../src/application-updates.mjs';
import {validateIpcArguments,ipcReadOnly,ipcQueueControl} from '../src/ipc-policy.mjs';
const sha='a'.repeat(64);
const release=(version:string)=>({tag_name:`v${version}`,draft:false,prerelease:version.includes('-beta.'),published_at:'2026-12-10T00:00:00Z',assets:[`STL-Library-Manager-${version}-Windows-x64-Setup.exe`,`STL-Library-Manager-${version}-Source.zip`,'SHA256SUMS.txt','RELEASE-MANIFEST.json'].map(name=>({name,state:'uploaded',size:1234,digest:`sha256:${sha}`,browser_download_url:'https://untrusted.example/never-follow'}))});
const response=(data:unknown,headers:Record<string,string>={'content-type':'application/json'})=>new Response(JSON.stringify(data),{headers});
test('manual check selects the numerically newest eligible stable, never a downgrade or a draft',()=>{
 const releases=[release('1.0.20'),release('1.0.21'),release('1.0.100'),release('1.0.99'),release('2.0.0-beta.1'),{...release('3.0.0'),draft:true}];
 assert.deepEqual(selectApplicationUpdate(releases,'1.0.20'),{status:'available',currentVersion:'1.0.20',version:'1.0.100',prerelease:false,installerBytes:1234,installerSHA256:sha});
 assert.equal(selectApplicationUpdate(releases,'3.0.0').status,'no-newer-release');
});
test('beta opt-in is per check, numeric beta ordering and stable promotion work',()=>{
 const rs=[release('1.0.21-beta.2'),release('1.0.21-beta.10'),release('1.0.21-beta.1')];
 assert.equal(selectApplicationUpdate(rs,'1.0.20').status,'no-newer-release');
 assert.equal(selectApplicationUpdate(rs,'1.0.21-beta.2',true).version,'1.0.21-beta.10');
 assert.equal(selectApplicationUpdate([...rs,release('1.0.21')],'1.0.21-beta.10').version,'1.0.21');
 assert.equal(selectApplicationUpdate(rs,'1.0.21',true).status,'no-newer-release');
});
test('reject noncanonical tags, inconsistent prerelease flags, unpublished entries and unsupported local versions',()=>{
 const rs=[release('01.0.21'),release('1.0.21-beta.0'),release('1.0.21\n'),{...release('2.0.0'),prerelease:true},{...release('3.0.0'),published_at:''},{...release('4.0.0'),tag_name:'v4.0.0/evil'}];
 assert.equal(selectApplicationUpdate(rs,'1.0.20',true).status,'no-newer-release');
 assert.throws(()=>selectApplicationUpdate([],'1.0.20-dev'),/Unsupported/);
});
test('release metadata needs installer, exact source, checksum and manifest assets without duplicate names',()=>{
 const r=release('1.0.21');for(const i of [0,1,2,3])assert.equal(selectApplicationUpdate([{...r,assets:r.assets.filter((_,j)=>i!==j)}],'1.0.20').status,'incomplete');
 assert.equal(selectApplicationUpdate([{...r,assets:[...r.assets,r.assets[0]]}],'1.0.20').status,'incomplete');
 assert.equal(selectApplicationUpdate([{...r,assets:r.assets.map((a,i)=>i===0?{...a,digest:null}:a)}],'1.0.20').status,'incomplete');
 assert.equal(selectApplicationUpdate([{...r,assets:r.assets.map((a,i)=>i===0?{...a,state:'new'}:a)}],'1.0.20').status,'incomplete');
});
test('newer incomplete release prevents misleading older result; pagination and duplicate release tags fail closed',()=>{
 const r=release('1.0.22');assert.equal(selectApplicationUpdate([release('1.0.21'),{...r,assets:[]}],'1.0.20').status,'incomplete');
 assert.equal(selectApplicationUpdate(Array.from({length:30},(_,i)=>release(`0.0.${i}`)),'1.0.20').status,'incomplete');
 assert.throws(()=>selectApplicationUpdate([r,r],'1.0.20'),/Ambiguous/);
 assert.throws(()=>selectApplicationUpdate({},'1.0.20'),/Unexpected/);
});
test('check uses a single fixed public unauthenticated HTTPS request, does not use remote URLs or expose arbitrary fields',async()=>{
 let calls=0;const r=await checkApplicationUpdate('1.0.20',false,{fetcher:async (url,init)=>{calls++;assert.equal(url,officialReleasesAPI);assert.equal(init.method,'GET');assert.equal(init.redirect,'error');assert.equal(init.credentials,'omit');assert.equal(init.cache,'no-store');assert.ok(init.signal instanceof AbortSignal);assert.equal(Object.hasOwn(init.headers,'Authorization'),false);return response([{...release('1.0.21'),body:'<script>untrusted</script>'}]);}});
 assert.equal(calls,1);assert.equal(r.status,'available');assert.equal(JSON.stringify(r).includes('untrusted'),false);assert.equal(JSON.stringify(r).includes('http'),false);
});
test('invalid installed version makes zero requests; network errors, non-200 and rate limits are safely reported',async()=>{
 assert.equal((await checkApplicationUpdate('dev',false,{fetcher:async()=>{assert.fail('unexpected network request');}})).status,'unsupported-version');
 for(const status of [403,429,404,500,302])assert.equal((await checkApplicationUpdate('1.0.20',false,{fetcher:async()=>new Response('',{status})})).status,[403,429].includes(status)?'rate-limited':'unavailable');
 assert.deepEqual(await checkApplicationUpdate('1.0.20',false,{fetcher:async()=>{throw Error('private details');}}),{status:'unavailable',currentVersion:'1.0.20'});
});
test('malformed, oversized, redirected and non-JSON response metadata is rejected',async()=>{
 for(const r of [response({}),new Response('bad',{headers:{'content-type':'application/json'}}),response([],{'content-type':'text/html'}),response([],{'content-type':'application/json','content-length':'1048577'}),new Response(' '.repeat(1048577),{headers:{'content-type':'application/json'}})])assert.equal((await checkApplicationUpdate('1.0.20',false,{fetcher:async()=>r})).status,'invalid-metadata');
 const redirected=response([]);Object.defineProperty(redirected,'redirected',{value:true});assert.equal((await checkApplicationUpdate('1.0.20',false,{fetcher:async()=>redirected})).status,'unavailable');
});
test('dashboard channels accept no arbitrary URL, versions, arguments or queue control exemptions',()=>{
 for(const channel of ['app:update-check','app:update-check-beta','app:open-releases']){assert.doesNotThrow(()=>validateIpcArguments(channel,[]));assert.throws(()=>validateIpcArguments(channel,['https://evil.example']));assert.equal(ipcReadOnly(channel),false);assert.equal(ipcQueueControl(channel),false);}
 const read=(p:string)=>readFileSync(new URL('../'+p,import.meta.url),'utf8');
 assert.equal(officialReleasesPage,'https://github.com/Rayth/STL-Library-Manager/releases');assert.match(read('desktop/main.mjs'),/shell\.openExternal\(officialReleasesPage\)/);
 assert.match(read('desktop/renderer.js'),/on\('checkAppUpdate',async/);assert.match(read('desktop/index.html'),/id="includeBeta"/);
 assert.doesNotMatch(read('src/application-updates.mjs'),/child_process|writeFile|execFile|browser_download_url|electron-updater/);
});
