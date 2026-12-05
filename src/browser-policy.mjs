export const SUPPLIER_HOME='https://app.lootstudios.com/my-loots/';
export const SUPPLIER_PARTITION='persist:loot-studios';
export function allowedSupplierNavigation(raw) {
  try{const u=new URL(raw);return u.protocol==='https:'&&!u.username&&!u.password&&!u.port&&(u.hostname==='lootstudios.com'||u.hostname.endsWith('.lootstudios.com')||u.hostname==='loot-studios.com'||u.hostname.endsWith('.loot-studios.com'));}catch{return false;}
}
export function publicPage(raw){try{const u=new URL(raw);return allowedSupplierNavigation(raw)?u.origin+u.pathname:'Not on supplier page';}catch{return 'Not loaded';}}
