// Explicit, reviewed supplier destination rules. These are not supplier filter
// memberships or account ownership claims. Match only canonical bundle slugs.
const rules = new Map([
 ['vikings-free-pack', {category:'Freebies'}],
 ['epic-fantasy-chess', {category:'Special Projects'}],
 ['3d-printing-hero-exclusive-bundle', {category:'Special Projects'}],
 ['izatal-bahamut-breath-weapon-head', {category:'Bonus Bundles'}],
 ['shadow-court-book-nook', {category:'Freebies'}],
 ['free-mini-pack-4', {category:'Freebies'}],
 ['faustus-avatar-of-pride', {category:'Loot Rewards'}],
 ['canholder-of-wrath', {category:'Loot Rewards'}],
 ['eve-fargrace-freebie', {category:'Freebies'}],
 ['legend-of-the-five-rings-iuchiban-and-daigotsu', {category:'Freebies'}],
 ['galjin-the-long-lived', {category:'Freebies'}],
 ['headsplitter', {category:'Freebies'}],
 ...['fafnir-corruption-incarnate','kragudur-clan','monsters-journey-to-nidavellir','torzadur-clan','wodengar-clan'].map(id=>[id,{category:'Special Projects',journey:'Journey to Nidavellir'}])
]);
export function destinationRule(url){
 if(typeof url!=='string'||!/^https:\/\/app\.lootstudios\.com\/bundle\/[a-z0-9-]+\/?$/.test(url))return null;
 const rule=rules.get(new URL(url).pathname.split('/')[2]);
 return rule?{...rule}:null;
}
