import test from 'node:test';import assert from 'node:assert/strict';
import {cardReleaseMonth,cardDateEvidence,validateMembership,enrichCatalogue,enrichmentSummary} from '../src/catalogue-classification.mjs';
import {classificationFilters} from '../src/supplier-catalogue.mjs';
import {buildSnapshot} from '../src/catalogue-store.mjs';
const root='E:\\STL';const url=(s:string)=>`https://app.lootstudios.com/bundle/${s}/`;
const a=url('example'),b=url('other');
const fragment=(text:string,classes=['listingItemCont'],context='unlabelled')=>({text,classes,context});
function evidence(memberships:string[][],urls=[a,b]){return {complete:true,warning:'',baselineCount:urls.length,rows:urls.map((url,i)=>({url,membership:memberships[i]})),filters:classificationFilters.map(filter=>{const count=memberships.filter(m=>m.includes(filter)).length;return {filter,verified:true,activeFilters:[filter,'Owned'],observed:count,reportedTotal:count,unexpectedCount:0};})};}
function fixture(urls=[a,b]){const scan={verified:true,ownedSelected:true,bundlesSelected:true,nextPage:false,loadMore:false,expected:urls.length,count:urls.length,rows:urls.map((url,i)=>({url,title:'Bundle '+i})),cardDates:{complete:true,confirmed:urls.length,rows:urls.map(url=>({url,releaseDate:'2020-09'}))}};return {scan,data:buildSnapshot(scan,new Map(),'now')};}
test('card month parser recognises observed comma format and ignores unrelated numeric fragments',()=>{assert.equal(cardReleaseMonth({dateFragments:[fragment('December, 2026')]}),'2026-12');assert.equal(cardReleaseMonth({dateFragments:[fragment('0 April, 2026'),fragment('April, 2026',['bndDate'])]}),'2026-04');assert.equal(cardReleaseMonth({releaseLabels:['September, 2020'],dateFragments:[fragment('1 September, 2020')]}),'2020-09');});
test('unknown date, ambiguous dates and update dates are not guessed',()=>{for(const card of [{dateFragments:[fragment('05/06/2022')]},{dateFragments:[fragment('0 April, 2026')]},{dateFragments:[fragment('May, 2020'),fragment('June, 2020')]},{dateFragments:[fragment('May, 2020',['listingItemCont'],'update')]},{dateFragments:[fragment('May, 2020',['unrelated'])]},{releaseLabels:['May, 2020','June, 2020']}] )assert.equal(cardReleaseMonth(card),null);});
test('card date evidence requires exact unique baseline coverage',()=>{const card={url:a,dateFragments:[fragment('December, 2026')]};assert.equal(cardDateEvidence({cards:[card]},[a]).confirmed,1);assert.equal(cardDateEvidence({cards:[card]},[a,b]).complete,false);assert.equal(cardDateEvidence({cards:[card,card]},[a,b]).complete,false);assert.equal(cardDateEvidence({cards:[card,{...card,url:b}]},[a]).complete,false);});
test('complete filter memberships classify subscriptions by their single confirmed theme and other categories directly',()=>{const {scan,data}=fixture();const e=enrichCatalogue(data,scan,evidence([['Subscription','Fantasy'],['Loot Reward','Sci-fi']]),root);assert.deepEqual(e.rows.map(r=>r.category),['Fantasy','Loot Rewards']);assert.equal(e.rows[0].releaseDate,'2020-09');assert.equal(e.rows[0].metadataReviewRequired,false);assert.equal(e.rows[0].legacyStatus,null);assert.equal(e.rows[0].metadataSource,'supplier-catalogue');assert.equal(enrichmentSummary(e).datesConfirmed,2);});
test('unassigned and overlapping categories remain unresolved for fresh users; no automatic bonus inference',()=>{const {scan,data}=fixture();const e=enrichCatalogue(data,scan,evidence([['Fantasy'],['Freebie','Special Projects']]),root);assert.deepEqual(e.rows.map(r=>r.category),[null,null]);assert.ok(e.rows.every(r=>r.metadataReviewRequired));assert.equal(enrichmentSummary(e).unresolved.length,2);});
test('existing explicit Viking and Journey rules override supplier category and distinguish provenance',()=>{const urls=[url('vikings-free-pack'),url('fafnir-corruption-incarnate')];const {scan,data}=fixture(urls);const e=enrichCatalogue(data,scan,evidence([['Special Projects'],['Special Projects']],urls),root);assert.deepEqual(e.rows.map(r=>r.category),['Freebies','Special Projects']);assert.equal(e.rows[1].journey,'Journey to Nidavellir');assert.equal(e.rows[1].classification.proposedPath,'E:\\STL\\Loot Studios\\Special Projects\\Journeys\\Journey to Nidavellir\\Bundle 1');assert.equal(e.rows[0].classification.diagnostics.categorySource,'explicit-destination-rule');});
test('legacy completed and excluded records are preserved, conflicts flagged rather than overwritten',()=>{const {scan,data}=fixture();data.rows[0]={...data.rows[0],category:'Fantasy',releaseDate:'2020-08',legacyStatus:'completed',metadataSource:'legacy-inventory',metadataReviewRequired:false};data.rows[1]={...data.rows[1],category:'Welcome Packs',releaseDate:'2020-09',legacyStatus:'excluded',metadataSource:'legacy-inventory',metadataReviewRequired:false};const e=enrichCatalogue(data,scan,evidence([['Freebie'],['Welcome Pack']],),root);assert.equal(e.rows[0].category,'Fantasy');assert.equal(e.rows[0].releaseDate,'2020-08');assert.equal(e.rows[0].legacyStatus,'completed');assert.equal(e.rows[0].metadataReviewRequired,true);assert.equal(e.rows[1].legacyStatus,'excluded');assert.equal(data.rows[0].metadataReviewRequired,false);});
test('incomplete or inconsistent filter reports cannot be saved',()=>{for(const mutate of [(r:any)=>r.complete=false,(r:any)=>r.warning='not restored',(r:any)=>r.filters[0].verified=false,(r:any)=>r.filters[0].reportedTotal=9,(r:any)=>r.rows[1].url=a,(r:any)=>r.rows[1].membership.push('invalid'),(r:any)=>r.filters[0].activeFilters=['Owned','Fantasy']]){const r=evidence([['Subscription','Fantasy'],['Loot Reward']]);mutate(r);assert.throws(()=>validateMembership(r,[a,b]));}});
test('fresh ownership mismatch and incomplete date coverage cannot be saved',()=>{const {scan,data}=fixture();const report=evidence([['Subscription','Fantasy'],['Loot Reward']]);assert.throws(()=>enrichCatalogue(data,{...scan,verified:false},report,root));assert.throws(()=>enrichCatalogue(data,{...scan,cardDates:{...scan.cardDates,complete:false}},report,root));assert.throws(()=>enrichCatalogue({...data,rows:[data.rows[0]]},scan,report,root));});
test('compatible catalogue classification survives reimport without creating completion status',()=>{const {scan,data}=fixture();const e=enrichCatalogue(data,scan,evidence([['Subscription','Fantasy'],['Freebie']]),root);const next=buildSnapshot(scan,new Map(),'next',e);assert.equal(next.rows[0].metadataSource,'supplier-catalogue');assert.equal(next.rows[0].legacyStatus,null);assert.equal(next.rows[0].category,'Fantasy');});

// Exact, user-approved destination rules from the live classification review.
const approved=[
 ['izatal-bahamut-breath-weapon-head','Bonus Bundles',['Fantasy']],
 ['shadow-court-book-nook','Freebies',['Fantasy']],
 ['free-mini-pack-4','Freebies',['Fantasy']],
 ['faustus-avatar-of-pride','Loot Rewards',['Fantasy']],
 ['canholder-of-wrath','Loot Rewards',['Fantasy']],
 ['eve-fargrace-freebie','Freebies',['Fantasy']],
 ['legend-of-the-five-rings-iuchiban-and-daigotsu','Freebies',['Fantasy']],
 ['galjin-the-long-lived','Freebies',['Freebie','Special Projects']],
 ['headsplitter','Freebies',['Freebie','Special Projects']]
] as const;
test('all nine approved destinations resolve for a fresh user with no legacy inventory',()=>{
 const urls=approved.map(([id])=>url(id));const {scan,data}=fixture(urls);
 const e=enrichCatalogue(data,scan,evidence(approved.map(x=>[...x[2]]),urls),root);
 assert.deepEqual(e.rows.map(r=>r.category),approved.map(x=>x[1]));
 assert.ok(e.rows.every(r=>!r.metadataReviewRequired&&r.legacyStatus===null&&r.classification.diagnostics.categorySource==='explicit-destination-rule'));
 assert.deepEqual(enrichmentSummary(e),{count:9,coversConfirmed:0,datesConfirmed:9,categoryResolved:9,reviewCount:0,unresolved:[]});
 for(let i=0;i<approved.length;i++)assert.equal(e.rows[i].classification.proposedPath,`E:\\STL\\Loot Studios\\${approved[i][1]}\\2020\\09 Bundle ${i}`);
});
test('approved rules are exact matches and never guess other uncategorised or conflicting bundles',()=>{
 const urls=[url('free-mini-pack-40'),url('headsplitter-other'),url('unknown-bonus'),url('unknown-subscription')];const {scan,data}=fixture(urls);
 const e=enrichCatalogue(data,scan,evidence([['Fantasy'],['Freebie','Special Projects'],[],['Subscription']],urls),root);
 assert.ok(e.rows.every(r=>r.category===null&&r.metadataReviewRequired&&r.classification.diagnostics.categorySource==='unresolved'));
});
test('approved categories cannot hide missing dates or overwrite conflicting saved legacy metadata',()=>{
 const urls=[url('free-mini-pack-4'),url('headsplitter')];const {scan,data}=fixture(urls);
 scan.cardDates.rows[0].releaseDate=null;
 Object.assign(data.rows[1],{category:'Special Projects',releaseDate:'2020-09',metadataSource:'legacy-inventory',legacyStatus:'completed',metadataReviewRequired:false});
 const e=enrichCatalogue(data,scan,evidence([[],['Freebie','Special Projects']],urls),root);
 assert.equal(e.rows[0].category,'Freebies');assert.equal(e.rows[0].releaseDate,null);assert.equal(e.rows[0].metadataReviewRequired,true);
 assert.equal(e.rows[1].category,'Special Projects');assert.equal(e.rows[1].legacyStatus,'completed');assert.equal(e.rows[1].metadataReviewRequired,true);
 assert.ok(e.rows[1].classification.reasons.includes('Supplier category differs from saved category'));
});
test('WordPress listing cover survives verified card evidence, enrichment and saved catalogue rescan',()=>{
 const {scan,data}=fixture();const cover='https://app.lootstudios.com/wp-content/uploads/2026/07/Banner_Capa_Bundle_Tidal_1280x720_2.jpg';
 scan.cardDates=cardDateEvidence({cards:[{url:a,releaseLabels:['August, 2026'],coverURL:cover},{url:b,releaseLabels:['August, 2026']}]},[a,b]);
 const enriched=enrichCatalogue(data,scan,evidence([['Subscription','Fantasy'],['Freebie']]),root);
 assert.equal(enriched.rows[0].coverURL,cover);assert.equal(enrichmentSummary(enriched).coversConfirmed,1);
 const next=buildSnapshot(scan,new Map(),'next',enriched);assert.equal(next.rows[0].coverURL,cover);
});
