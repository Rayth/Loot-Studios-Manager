// Shared by catalogue DOM capture, metadata validation, planning and transfer.
// Only public image paths are approved on the app origin; never general app URLs.
export function approvedCoverURL(raw,base='https://app.lootstudios.com'){
 if(typeof raw!=='string'||!raw.trim())return null;
 try{
  const u=new URL(raw,base);
  if(u.protocol!=='https:'||u.username||u.password||u.port||u.search||u.hash)return null;
  if(u.hostname!=='assets.loot-studios.com'&&!(u.hostname==='app.lootstudios.com'&&u.pathname.startsWith('/wp-content/uploads/')))return null;
  const segments=u.pathname.split('/').slice(1).map(decodeURIComponent);
  if(segments.some(s=>!s||s==='.'||s==='..'||/[\\/\x00-\x1f\x7f]/.test(s)))return null;
  if(!/\.(png|jpe?g|webp)$/i.test(segments.at(-1)))return null;
  return u.href;
 }catch{return null;}
}
// Public supplier magazine/guide PDFs and statblock ZIPs on the same upload
// origin. This is not a general app-origin archive allowlist.
export function approvedSupplementURL(raw){
 if(typeof raw!=='string'||!/^https:\/\/app\.lootstudios\.com\/wp-content\/uploads\/\d{4}\/(?:0[1-9]|1[0-2])\/[^/?#]+$/i.test(raw))return null;
 try{const u=new URL(raw);if(u.protocol!=='https:'||u.hostname!=='app.lootstudios.com'||u.username||u.password||u.port||u.search||u.hash)return null;const leaf=decodeURIComponent(u.pathname.split('/').at(-1));if(!leaf||/[<>:"/\\|?*\x00-\x1f\x7f]/.test(leaf)||/[ .]$/.test(leaf))return null;if(!/\.pdf$/i.test(leaf)&&!/^stat[ _-]*blocks?(?:[ _.-][a-z0-9_-]+)*\.zip$/i.test(leaf))return null;return u.href;}catch{return null;}
}
