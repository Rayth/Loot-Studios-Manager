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
