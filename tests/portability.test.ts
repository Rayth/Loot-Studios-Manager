import test from 'node:test';
import assert from 'node:assert/strict';
import {mkdtemp,mkdir,readFile,writeFile,readdir,rm,symlink,rename,lstat,link} from 'node:fs/promises';
import {readFileSync} from 'node:fs';
import {tmpdir} from 'node:os';
import {join} from 'node:path';
import {execFileSync} from 'node:child_process';
import {normalizeRoot,validateSettings,loadSettings,saveSettings,inspectSettings} from '../src/settings.mjs';
import {windowsPathsOverlap,validateStorageLocations,inspectStorageDirectory,checkStorageAvailability,resolveProtectedStoragePaths} from '../src/storage-policy.mjs';
import {ensureStorageDirectory} from '../src/library-initialisation.mjs';
import {withLibraryLock,libraryLockName} from '../src/library-operation-lock.mjs';
const example={schemaVersion:1,libraryRoot:'E:\\STL',downloadRoot:'E:\\STL\\_Downloads',enableAdvancedDiagnostics:true};
async function fixture(fn:(dir:string)=>Promise<void>){const dir=await mkdtemp(join(tmpdir(),'stlm-portability-'));try{await fn(dir);}finally{await rm(dir,{recursive:true,force:true});}}
test('storage paths retain spaces, Unicode, alternate drives and case-insensitive comparisons',()=>{
 const root='F:\\3D Prints\\模型 Éléments';assert.equal(normalizeRoot(root+'\\'),root);assert.equal(validateSettings({schemaVersion:1,libraryRoot:root}).downloadRoot,root+'\\_Downloads');
 assert.equal(windowsPathsOverlap(root,root.toUpperCase()+'\\Child'),true);assert.equal(windowsPathsOverlap(root,root+' Extra'),false);assert.equal(windowsPathsOverlap(root,'G:\\3D Prints'),false);assert.equal(windowsPathsOverlap('F:\\',root),true);
 assert.equal(validateStorageLocations(example,['C:\\Apps\\Manager','C:\\Users\\Example\\AppData\\Roaming\\Manager']).libraryRoot,example.libraryRoot);
});
test('unsafe Windows aliases and unsupported namespace paths fail closed',()=>{
 for(const path of ['E:\\Models\\NUL','E:\\Models\\COM1.txt','E:\\Models\\LPT².foo','E:\\Models\\trailing.','E:\\Models\\trailing ','E:\\Models\\..\\other','E:\\Models\\.\\other','E:\\Models\\bad\u0001','\\\\server\\share','\\\\?\\E:\\Models','E:relative','E:\\Models\\x:stream'])assert.throws(()=>normalizeRoot(path),undefined,path);
 assert.equal(normalizeRoot('E:\\Models\\Console'), 'E:\\Models\\Console');
});
test('installation and profile overlap rejected in both directions without rejecting sibling names',()=>{
 const protectedPath='C:\\Users\\Example\\AppData\\Roaming\\STL Library Manager';
 for(const root of [protectedPath,protectedPath+'\\Models','C:\\Users\\Example','C:\\'])assert.throws(()=>validateStorageLocations({schemaVersion:1,libraryRoot:root},[protectedPath]),/overlap/);
 assert.throws(()=>validateStorageLocations({...example,downloadRoot:protectedPath+'\\downloads'},[protectedPath]),/overlap/);
 assert.throws(()=>validateStorageLocations({...example,downloadRoot:'C:\\Users\\Example\\AppData'},[protectedPath]),/overlap/);
 assert.doesNotThrow(()=>validateStorageLocations({...example,downloadRoot:protectedPath+' Backup'},[protectedPath]));
});
test('missing settings are a clean first run, not damaged preferences',()=>fixture(async dir=>{assert.deepEqual(inspectSettings(dir),{state:'missing',settings:null});assert.equal(loadSettings(dir),null);assert.deepEqual(await readdir(dir),[]);}));
test('corrupted JSON opens recoverable state, then preserves exact bytes when settings are explicitly saved',()=>fixture(async dir=>{
 const path=join(dir,'settings.json'),old=Buffer.from('{"schemaVersion":1,');await writeFile(path,old);await writeFile(join(dir,'catalogue-sentinel.json'),'catalogue');
 assert.deepEqual(inspectSettings(dir),{state:'invalid',settings:null});assert.throws(()=>loadSettings(dir));assert.deepEqual(await readFile(path),old);assert.equal((await readdir(dir)).length,2);
 saveSettings(example,dir);assert.deepEqual(loadSettings(dir),example);const backups=(await readdir(dir)).filter(n=>n.startsWith('settings-recovery-'));assert.equal(backups.length,1);assert.deepEqual(await readFile(join(dir,backups[0])),old);assert.equal(await readFile(join(dir,'catalogue-sentinel.json'),'utf8'),'catalogue');
}));
test('unsupported schema is preserved and an invalid replacement cannot change it',()=>fixture(async dir=>{
 const path=join(dir,'settings.json'),old=Buffer.from('{"schemaVersion":99,"custom":"retain"}');await writeFile(path,old);assert.equal(inspectSettings(dir).state,'invalid');assert.throws(()=>saveSettings({...example,libraryRoot:'relative'},dir));assert.deepEqual(await readFile(path),old);assert.deepEqual(await readdir(dir),['settings.json']);saveSettings(example,dir);const backup=(await readdir(dir)).find(n=>n.startsWith('settings-recovery-'));assert.ok(backup);assert.deepEqual(await readFile(join(dir,backup)),old);
}));
test('valid legacy settings retain schema, paths and diagnostic preference without recovery backups',()=>fixture(async dir=>{
 const path=join(dir,'settings.json');await writeFile(path,'\uFEFF'+JSON.stringify({schemaVersion:1,libraryRoot:'F:\\Models'}));const old=loadSettings(dir);assert.equal(old?.downloadRoot,'F:\\Models\\_Downloads');assert.equal(old?.enableAdvancedDiagnostics,false);assert.equal(inspectSettings(dir).state,'ready');saveSettings(example,dir);assert.deepEqual(await readdir(dir),['settings.json']);assert.deepEqual(loadSettings(dir),example);
}));
test('unsafe settings destination directory or oversized file cannot be overwritten',()=>fixture(async dir=>{
 const path=join(dir,'settings.json');await mkdir(path);await writeFile(join(path,'retain'),'retain');assert.equal(inspectSettings(dir).state,'unreadable');assert.throws(()=>saveSettings(example,dir));assert.equal(await readFile(join(path,'retain'),'utf8'),'retain');await rm(path,{recursive:true});const bytes=Buffer.alloc(1024*1024+1,65);await writeFile(path,bytes);assert.equal(inspectSettings(dir).state,'unreadable');assert.throws(()=>saveSettings(example,dir));assert.deepEqual(await readFile(path),bytes);
}));
test('separate Unicode storage paths are inspected without writing, and disconnected staging is not silently recreated',()=>fixture(async dir=>{
 const libraryRoot=join(dir,'3D 模型'),downloadRoot=join(dir,'Temporary Éléments');await mkdir(libraryRoot);await mkdir(downloadRoot);await writeFile(join(libraryRoot,'manifest.json'),'sentinel');await checkStorageAvailability({libraryRoot,downloadRoot});assert.deepEqual(await readdir(downloadRoot),[]);const offline=join(dir,'offline');await rename(downloadRoot,offline);await assert.rejects(checkStorageAvailability({libraryRoot,downloadRoot}),/unavailable/);await assert.rejects(lstat(downloadRoot),{code:'ENOENT'});assert.equal(await readFile(join(libraryRoot,'manifest.json'),'utf8'),'sentinel');await rename(offline,downloadRoot);await checkStorageAvailability({libraryRoot,downloadRoot});
}));
test('missing library blocks even when staging still exists and does not create a replacement library',()=>fixture(async dir=>{
 const libraryRoot=join(dir,'missing'),downloadRoot=join(dir,'downloads');await mkdir(downloadRoot);await writeFile(join(downloadRoot,'checkpoint.json'),'retain');await assert.rejects(checkStorageAvailability({libraryRoot,downloadRoot}),/unavailable/);await assert.rejects(lstat(libraryRoot),{code:'ENOENT'});assert.equal(await readFile(join(downloadRoot,'checkpoint.json'),'utf8'),'retain');
}));
test('Windows path case differences allowed, canonical redirection and wrong object types blocked',async()=>{
 const path='D:\\Prints';const inspect=async()=>({isDirectory:()=>true,isSymbolicLink:()=>false});await inspectStorageDirectory(path,{inspect,canonical:async()=>path.toUpperCase(),platform:'win32'});await assert.rejects(inspectStorageDirectory(path,{inspect,canonical:async()=> 'D:\\Different',platform:'win32'}),/redirected/);await assert.rejects(inspectStorageDirectory(path,{inspect:async()=>({isDirectory:()=>false,isSymbolicLink:()=>false}),canonical:async()=>path,platform:'win32'}),/regular/);
});
test('redirected storage and descendants rejected during inspection and directory creation',()=>fixture(async dir=>{
 const actual=join(dir,'real'),alias=join(dir,'alias');await mkdir(actual);await mkdir(join(actual,'child'));await symlink(actual,alias,process.platform==='win32'?'junction':'dir');await assert.rejects(inspectStorageDirectory(alias),/redirected/);await assert.rejects(inspectStorageDirectory(join(alias,'child')),/redirected/);await assert.rejects(ensureStorageDirectory(join(alias,'new')));assert.deepEqual(await readdir(actual),['child']);
}));
test('abrupt process exit retains lock and prior data, cooperating restart cannot enter until offline recovery',()=>fixture(async dir=>{
 const path=join(dir,'inventory.json');await writeFile(path,'retain');const moduleURL=new URL('../src/library-operation-lock.mjs',import.meta.url).href;execFileSync(process.execPath,['--input-type=module','-e',`import {acquireLibraryLock} from ${JSON.stringify(moduleURL)}; await acquireLibraryLock(${JSON.stringify(dir)});process.exit(0);`]);await assert.rejects(withLibraryLock(dir,async()=>{throw Error('must not enter');}),/operation locked/);assert.equal(await readFile(path,'utf8'),'retain');assert.deepEqual(await readdir(join(dir,libraryLockName)),[]);
}));
test('dashboard routes storage recovery through Settings and checks storage before catalogue mutations',()=>{
 const main=readFileSync(new URL('../desktop/main.mjs',import.meta.url),'utf8'),ui=readFileSync(new URL('../desktop/renderer.js',import.meta.url),'utf8');assert.match(main,/const startupState=await dashboardSettings\(\)/);assert.match(main,/if\(settings\)await assertStorageReady\(settings\);return settings\?await withLibraryLock/);assert.match(main,/handle\('settings:get',dashboardSettings\)/);assert.match(main,/validateStorageLocations\(value,await protectedStoragePaths\(\)\);await inspectStorageDirectory/);assert.match(ui,/if\(s.storageIssue\)\{selectPage\('settings'\)/);
});

import {destination} from '../src/catalogue.ts';
test('canonical application directory aliases are protected as well as configured paths',async()=>{
 const paths=await resolveProtectedStoragePaths(['C:\\App Alias'],{canonical:async()=> 'D:\\Actual App'});assert.deepEqual(paths,['C:\\App Alias','D:\\Actual App']);assert.throws(()=>validateStorageLocations({schemaVersion:1,libraryRoot:'D:\\Actual App\\Models'},paths),/overlap/);
});
test('destination planning supports a Unicode storage root and retains the conservative long-path limit',()=>{
 const row={url:'https://app.lootstudios.com/bundle/example/',bundle:'Example',category:'Fantasy',release_date:'2025-01'};const root='F:\\3D 模型';assert.ok(destination(root,row).startsWith(root+'\\'));assert.throws(()=>destination('F:\\'+ 'a'.repeat(230),row),/247-character limit/);
});
test('linked settings file is not followed or replaced',()=>fixture(async dir=>{
 const target=join(dir,'original.json'),alias=join(dir,'settings.json');await writeFile(target,'private original');
 // Windows NTFS supports hard links without the file symlink privilege.
 if(process.platform==='win32')await link(target,alias);else await symlink(target,alias,'file');
 assert.equal(inspectSettings(dir).state,'unreadable');assert.throws(()=>saveSettings(example,dir));assert.equal(await readFile(target,'utf8'),'private original');const st=await lstat(alias);assert.ok(st.isSymbolicLink()||st.nlink>1);
}));
