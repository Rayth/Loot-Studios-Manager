import test from 'node:test';
import assert from 'node:assert/strict';
import {readFileSync} from 'node:fs';
import {alternateFFmpeg,assertAlternateFFmpegConfig,assertAlternateFFmpeg} from '../scripts/runtime-ffmpeg.mjs';
const read=(path:string)=>readFileSync(new URL('../'+path,import.meta.url),'utf8');
test('production selects the reviewed official alternative FFmpeg with unchanged Electron lock',()=>{
 const pkg=JSON.parse(read('package.json')),lock=JSON.parse(read('package-lock.json'));
 assert.doesNotThrow(()=>assertAlternateFFmpegConfig(pkg,lock));
 assert.throws(()=>assertAlternateFFmpegConfig({...pkg,build:{...pkg.build,downloadAlternateFFmpeg:false}},lock),/Unreviewed/);
 assert.throws(()=>assertAlternateFFmpegConfig(pkg,{packages:{'node_modules/electron':{version:'45.6.2'}}}),/Unreviewed/);
 assert.equal(alternateFFmpeg.proprietaryCodecs,false);
 assert.equal(alternateFFmpeg.sha256,'7e700613cfdf5df4a610aa46b45f955efb5212c0813278dfd6d2b2cb79241630');
});
test('exact alternate DLL size and SHA are required; default and missing or changed DLLs fail',()=>{
 const exact={size:1675776,sha256:'7e700613cfdf5df4a610aa46b45f955efb5212c0813278dfd6d2b2cb79241630'};
 assert.deepEqual(assertAlternateFFmpeg(exact),alternateFFmpeg);
 for(const bad of [null,{...exact,size:exact.size+1},{...exact,sha256:'0'.repeat(64)},{size:3097600,sha256:'cd214d64bfe65edeee5c6ea292779724f700ae278f21c6d327c117af87202385'}])assert.throws(()=>assertAlternateFFmpeg(bad),/differs/);
});
test('alternate FFmpeg verification runs before payload creation and again during final production verification',()=>{
 assert.match(read('scripts/build-win-v27-candidate.mjs'),/assertAlternateFFmpegConfig\(pkg,lock\)/);
 const hook=read('scripts/installer-payload.mjs');assert.match(hook,/assertAlternateFFmpeg\(await hashFile\(join\(context\.appOutDir,'ffmpeg\.dll'\)\)\)[\s\S]*const rows=await inventory/);
 const verify=read('scripts/verify-release.mjs');assert.match(verify,/const runtimeFFmpeg=assertAlternateFFmpeg\(must\('ffmpeg\.dll'\)\)/);assert.match(verify,/files,thirdPartyNotices,runtimeFFmpeg/);
 const notice=read('THIRD-PARTY-NOTICES.md');for(const pin of [alternateFFmpeg.sha256,alternateFFmpeg.archiveSha256,alternateFFmpeg.sourceCommit,alternateFFmpeg.ffmpegBaseCommit])assert.ok(notice.includes(pin));
});
