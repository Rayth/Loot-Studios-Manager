// The official Windows x64 alternate FFmpeg artifact for the locked Electron
// release, reviewed by the disposable startup and renderer-health probe.
// Fail closed on changes; a new Electron release needs its own reviewed pins.
export const alternateFFmpeg=Object.freeze({
 electronVersion:'45.6.1',platform:'win32',arch:'x64',
 path:'ffmpeg.dll',size:1675776,
 sha256:'7e700613cfdf5df4a610aa46b45f955efb5212c0813278dfd6d2b2cb79241630',
 archive:'ffmpeg-v45.6.1-win32-x64.zip',
 archiveSha256:'efc62d5b97290331b2edde98c6d818b4d53b645a4274f7e24c640908bf16dfc8',
 sourceCommit:'5be310e6f2e0fe786f6496fb7cfbf113f99c8139',
 ffmpegBaseCommit:'9db86ce5b5b454dfc96c435f9f0723012980c37f',
 buildArgs:'build/args/ffmpeg.gn',ffmpegBranding:'Chromium',proprietaryCodecs:false
});
export function assertAlternateFFmpegConfig(pkg,lock){
 if(pkg.build?.downloadAlternateFFmpeg!==true||lock.packages?.['node_modules/electron']?.version!==alternateFFmpeg.electronVersion)throw Error('Unreviewed Electron/alternate FFmpeg configuration.');
}
export function assertAlternateFFmpeg(actual){
 if(actual?.size!==alternateFFmpeg.size||actual.sha256!==alternateFFmpeg.sha256)throw Error('Packaged alternate FFmpeg DLL differs from the reviewed official Windows x64 binary.');
 return {...alternateFFmpeg};
}
