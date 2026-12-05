import {findRecoveryTrials,runRecoveryTrial} from '../src/download-recovery.mjs';
import {privatePlan,assertTrialStatus,createTrialDirectory} from '../src/download-engine.mjs';
import {planScript, buildDownloadPlan, assertPlanEligibility} from '../src/download-plan.mjs';
import { app, BrowserWindow, session, ipcMain, dialog, Menu } from 'electron';
import { existsSync, statSync, mkdirSync, readFileSync } from 'node:fs';
import { join, dirname, win32 } from 'node:path';
import { fileURLToPath, pathToFileURL } from 'node:url';
import { settingsDirectory, loadSettings, saveSettings, normalizeRoot } from '../src/settings.mjs';
import { SUPPLIER_HOME, SUPPLIER_PARTITION, allowedSupplierNavigation, publicPage } from '../src/browser-policy.mjs';
import { AUTH_PROBE, classifyAuth } from '../src/auth-status.mjs';
import { catalogueScript, bundleScript, bundleUrl, classificationFilters } from '../src/supplier-catalogue.mjs';
import { scanAttempt, canRetryCatalogue, wheelParameters, inputFailure } from '../src/catalogue-runner.mjs';
import { legacyRecords, buildSnapshot, loadSnapshot, saveSnapshot, snapshotSummary } from '../src/catalogue-store.mjs';
import { classificationScript, classifyRow } from '../src/classification.mjs';
import { catalogueMetadataScript, catalogueMetadataReport } from '../src/catalogue-metadata.mjs';
import { filteredSample, filterEvidence, membershipReport } from '../src/filter-evidence.mjs';
import { cardDateEvidence, enrichCatalogue, enrichmentSummary } from '../src/catalogue-classification.mjs';
const here=dirname(fileURLToPath(import.meta.url));
const uiFile=join(here,'index.html');
let dashboard=null,browser=null,supplierSession=null,quitting=false,notice='',busy=false,auth='checking',authSince=Date.now(),generation=0,checking=false,authTimer=null, lastScan=null,lastFilterReport=null,reviewedPlan=null,trialController=null;
app.setName('STL Library Manager');
if(!app.requestSingleInstanceLock()) { app.quit(); } else {
 mkdirSync(settingsDirectory(),{recursive:true});
 app.setPath('userData',settingsDirectory());
 app.on('second-instance',()=>{if(dashboard){dashboard.show();dashboard.focus();}});
 app.on('before-quit',()=>{quitting=true;trialController?.abort();clearInterval(authTimer);});
 app.on('window-all-closed',()=>app.quit());
 app.whenReady().then(start).catch(e=>{dialog.showErrorBox('Startup failed',e.message);app.quit();});
}
function assertDashboard(event){if(!dashboard||event.sender!==dashboard.webContents||event.senderFrame?.url!==pathToFileURL(uiFile).href||event.senderFrame!==dashboard.webContents.mainFrame)throw new Error('Untrusted IPC sender.');}
function handle(channel,fn){ipcMain.handle(channel,async(event,...args)=>{assertDashboard(event);return fn(...args);});}
function browserState(){return {created:!!browser&&!browser.isDestroyed(),visible:!!browser&&!browser.isDestroyed()&&browser.isVisible(),loading:!!browser&&!browser.isDestroyed()&&browser.webContents.isLoading(),page:browser&&!browser.isDestroyed()?publicPage(browser.webContents.getURL()):'Not opened',notice,busy,auth};}
function sendState(){if(dashboard&&!dashboard.isDestroyed()&&!dashboard.webContents.isDestroyed())dashboard.webContents.send('browser:state',browserState());}
function resetAuth(){generation++;auth='checking';authSince=Date.now();sendState();}
function setAuth(next){if(next==='sign-in-required'||next==='error')lastScan=null;if(auth!==next){auth=next;sendState();}}
async function checkAuth(){
 if(quitting||checking||busy||!browser||browser.isDestroyed())return;
 const wc=browser.webContents,epoch=generation,url=wc.getURL();
 if(wc.isLoadingMainFrame())return;
 if(!allowedSupplierNavigation(url)){if(!busy&&Date.now()-authSince>=10000)setAuth('unverified');return;}
 checking=true;
 let timeout;
 try {
   const evidence=await Promise.race([wc.executeJavaScript(AUTH_PROBE),new Promise((_,reject)=>{timeout=setTimeout(()=>reject(new Error('Probe timed out')),4000);})]);
   if(quitting||epoch!==generation||!browser||browser.isDestroyed()||browser.webContents!==wc||wc.getURL()!==url)return;
   let next=classifyAuth(url,evidence);
   if(next==='checking'&&Date.now()-authSince>=10000)next='unverified';
   // A temporarily hidden menu or SPA loading state must not be reported as a confirmed logout.
   setAuth(next);
 }catch{if(!quitting&&epoch===generation&&Date.now()-authSince>=10000)setAuth('unverified');}
 finally{clearTimeout(timeout);checking=false;}
}
function ensureBrowser(){if(browser&&!browser.isDestroyed())return browser;
 browser=new BrowserWindow({title:'Loot Studios - STL Library Manager',width:1200,height:850,show:false,autoHideMenuBar:true,webPreferences:{session:supplierSession,nodeIntegration:false,contextIsolation:true,sandbox:true,webSecurity:true,backgroundThrottling:false,devTools:false}});
 browser.removeMenu();browser.setMenuBarVisibility(false);
 const wc=browser.webContents;
 wc.setWindowOpenHandler(()=>{notice='A popup was blocked. If login requires another provider, report this before continuing.';setAuth('unverified');sendState();return {action:'deny'};});
 const restrict=(event,url)=>{if(!allowedSupplierNavigation(event.url??url)){event.preventDefault();notice='Navigation outside the supported supplier domains was blocked.';setAuth('unverified');sendState();}};
 wc.on('will-navigate',restrict);wc.on('will-redirect',restrict);
 wc.on('did-start-navigation',(event,detailsOrUrl,isInPlace,isMainFrame)=>{const details=typeof detailsOrUrl==='object'&&detailsOrUrl!==null?detailsOrUrl:event;const main=details.isMainFrame??isMainFrame;const same=details.isSameDocument??details.isInPlace??isInPlace;if(main&&!same){notice='';resetAuth();}});
 wc.on('did-start-loading',sendState);
 wc.on('did-stop-loading',()=>{sendState();void checkAuth();});
 wc.on('did-navigate',()=>{sendState();void checkAuth();});
 wc.on('did-navigate-in-page',(event,detailsOrUrl,isMainFrame)=>{const details=typeof detailsOrUrl==='object'&&detailsOrUrl!==null?detailsOrUrl:event;if(details.isMainFrame??isMainFrame){resetAuth();void checkAuth();}});
 wc.on('did-fail-load',(_e,code,_desc,_url,isMainFrame)=>{if(isMainFrame&&code!==-3){notice='Supplier page failed to load (code '+code+').';setAuth('error');sendState();}});
 browser.on('show',sendState);browser.on('hide',sendState);
 browser.on('close',e=>{if(!quitting){e.preventDefault();browser.hide();void checkAuth();}});
 browser.on('closed',()=>{browser=null;generation++;sendState();});
 return browser;
}
async function loadSupplier(visible){
 if(busy)throw new Error('A browser operation is already running.');busy=true;notice='';resetAuth();const b=ensureBrowser();if(visible)b.show();else b.hide();sendState();
 let timeout;
 try{await Promise.race([b.loadURL(SUPPLIER_HOME),new Promise((_,reject)=>{timeout=setTimeout(()=>reject(new Error('Load timed out')),30000);})]);}
 catch{if(!quitting){if(!notice)notice='Supplier page could not be loaded. Open the browser or retry the check.';if(!b.isDestroyed()&&b.webContents.isLoading())b.webContents.stop();setAuth('error');}}
 finally{clearTimeout(timeout);busy=false;sendState();}
 if(auth!=='error')void checkAuth();return browserState();
}

const delay=ms=>new Promise(resolve=>setTimeout(resolve,ms));
async function timed(promise,ms){let timer;try{return await Promise.race([promise,new Promise((_,reject)=>{timer=setTimeout(()=>reject(new Error('Supplier operation timed out.')),ms);})]);}finally{clearTimeout(timer);}}
async function withSupplier(fn){
 if(busy)throw new Error('A browser operation is already running.');
 if(auth!=='connected')throw new Error('Connect Loot Studios before scanning.');
 busy=true;notice='Read-only supplier operation in progress.';sendState();
 const b=ensureBrowser();
 try{return await fn(b);}finally{busy=false;sendState();void checkAuth();}
}
async function navigate(b,url){await timed(b.loadURL(url),30000);if(b.isDestroyed())throw new Error('Supplier browser closed.');}
async function evalPage(b,script){if(b.isDestroyed()||!allowedSupplierNavigation(b.webContents.getURL()))throw new Error('Supplier navigation not verified.');return timed(b.webContents.executeJavaScript(script),5000);}
function localInventory(){const settings=loadSettings();const empty={urls:[],names:{},records:new Map(),available:false};if(!settings)return empty;const p=win32.join(settings.libraryRoot,'Loot Studios','_Management','inventory.json');if(!existsSync(p))return empty;const doc=JSON.parse(readFileSync(p,'utf8').replace(/^\uFEFF/,''));const records=legacyRecords(doc);return {urls:[...records.keys()],names:Object.fromEntries([...records].map(([u,r])=>[u,r.title])),records,available:true};}
function currentSnapshot(){const settings=loadSettings();return settings?snapshotSummary(loadSnapshot(settingsDirectory(),settings.libraryRoot)):null;}
async function importCatalogue(){
 if(busy||auth!=='connected')throw new Error('Connect Loot Studios and wait for scanning to finish.');
 const settings=loadSettings();if(!settings)throw new Error('Save a library storage location first.');
 const scan=lastScan;if(browser?.isVisible())throw new Error('Hide the supplier browser and run a fresh Owned scan before importing.');if(!scan?.verified)throw new Error('Run a complete verified Owned scan first.');
 const root=settings.libraryRoot;const local=localInventory();const data=buildSnapshot(scan,local.records,new Date().toISOString(),loadSnapshot(settingsDirectory(),root));
 busy=true;sendState();try{
 const confirmation=await dialog.showMessageBox(dashboard,{type:'question',buttons:['Cancel','Import catalogue'],defaultId:1,cancelId:0,message:`Save ${data.rows.length} owned bundles to this application's catalogue?`,detail:`Library: ${root}\nExisting inventory, queue and model files will not be changed. The previous application catalogue for this storage location will be replaced.`});
 if(confirmation.response!==1)return {cancelled:true};
 if(lastScan!==scan||loadSettings()?.libraryRoot!==root||auth!=='connected')throw new Error('Scan or storage selection changed; scan again.');
 return {cancelled:false,...saveSnapshot(settingsDirectory(),root,data)};
 }finally{busy=false;sendState();void checkAuth();}
}
async function prepareCatalogue(b,visible=false){
 if(visible){b.show();b.focus();}else b.hide();await navigate(b,SUPPLIER_HOME);await delay(1500);
 for(const action of ['bundles','owned']){const result=await evalPage(b,catalogueScript(action));if(result.error)throw new Error(result.error);if(result.performed)await delay(1500);}
}
function isCatalogueUrl(raw){try{const u=new URL(raw);return u.origin==='https://app.lootstudios.com'&&/^\/my-loots\/?$/.test(u.pathname);}catch{return false;}}
async function wheelScroll(b,sample,up,filter=null){
 const params=wheelParameters(sample.diagnostics?.viewport,up),before=sample.diagnostics?.scroll;
 if(!params||b.isDestroyed()||!isCatalogueUrl(b.webContents.getURL())||!sample.ownedSelected||!sample.bundlesSelected||sample.challenge||sample.extraFilterCount)return {performed:false,method:'wheel',reason:'Page or viewport not confirmed'};
 let dbg,attached=false,stage='inspect';
 try{
  const raw=await evalPage(b,catalogueScript('inspect',filter));
  const live=filter?filteredSample(filter,raw):raw;
  if(live.error||live.challenge||!live.ownedSelected||!live.bundlesSelected||live.extraFilterCount||!isCatalogueUrl(b.webContents.getURL()))return {performed:false,method:'wheel',reason:'Page state changed'};
  stage='attach';dbg=b.webContents.debugger;
  if(dbg.isAttached())return {performed:false,method:'wheel',stage,code:'already-attached',reason:'Debugger already in use'};
  dbg.attach();attached=true;
  stage='dispatch';await timed(dbg.sendCommand('Input.dispatchMouseEvent',params),3000);
  await delay(450);
  stage='inspect-after';const current=await evalPage(b,catalogueScript('inspect',filter));
  return {performed:true,method:'wheel',up,before,after:current.diagnostics?.scroll};
 }catch(e){return inputFailure(stage,e);}
 finally{if(attached)try{if(dbg.isAttached())dbg.detach();}catch{}}
}
// Request a rendered frame without making the native supplier window visible.
// Images stay in memory only; only success/timeout status is returned.
async function hiddenPaint(b,sample){
 if(b.isDestroyed()||!isCatalogueUrl(b.webContents.getURL())||sample.challenge||!sample.ownedSelected||!sample.bundlesSelected||sample.extraFilterCount)return {performed:false,method:'paint',code:'page-unverified'};
 try{const frame=await timed(b.webContents.capturePage({x:0,y:0,width:1,height:1},{stayHidden:true}),2500);return {performed:!frame.isEmpty(),method:'paint',code:frame.isEmpty()?'empty-frame':'frame-captured'};}
 catch(e){return {...inputFailure('capture',e),method:'paint'};}
}
async function visibleWheel(b,sample,up){
 const params=wheelParameters(sample.diagnostics?.viewport,up);
 if(!params||b.isDestroyed()||!b.isVisible()||!b.isFocused()||!isCatalogueUrl(b.webContents.getURL())||sample.challenge||!sample.ownedSelected||!sample.bundlesSelected||sample.extraFilterCount)return {performed:false,method:'native-wheel',code:'window-or-page-unverified'};
 try{const live=await evalPage(b,catalogueScript());if(live.error||live.challenge||!live.ownedSelected||!live.bundlesSelected||live.extraFilterCount||!b.isVisible()||!b.isFocused()||!isCatalogueUrl(b.webContents.getURL()))return {performed:false,method:'native-wheel',code:'page-changed'};
  b.webContents.sendInputEvent({type:'mouseWheel',x:params.x,y:params.y,deltaX:0,deltaY:-params.deltaY,canScroll:true});await delay(450);
  const current=await evalPage(b,catalogueScript());return {performed:true,method:'native-wheel',before:sample.diagnostics?.scroll,after:current.diagnostics?.scroll};
 }catch(e){return {...inputFailure('native-dispatch',e),method:'native-wheel'};}
}
async function scanCatalogue(currentOnly,visible=false){lastScan=null;return withSupplier(async b=>{
 const local=localInventory();
 try{
 if(!currentOnly)await prepareCatalogue(b,visible);
 let paintUnavailable=false;
 const options={inspect:()=>evalPage(b,catalogueScript()),scroll:()=>evalPage(b,catalogueScript('scroll')),wheel:(sample,up)=>visible?visibleWheel(b,sample,up):wheelScroll(b,sample,up),wait:delay,local};
 const first=await scanAttempt({...options,mode:'dom'});let final=first;
 if(!currentOnly&&canRetryCatalogue(first.result,first.last)){
  notice='Catalogue loading stalled. Retrying with browser-input scrolling; login is retained.';sendState();
  await prepareCatalogue(b,visible);
  final=await scanAttempt({...options,mode:'wheel',paint:visible?undefined:async sample=>{if(paintUnavailable)return {performed:false,method:'paint',code:'previous-failure'};const r=await hiddenPaint(b,sample);if(!r.performed)paintUnavailable=true;return r;}});
 }
 lastScan={...final.result,rows:final.result.rows.map(r=>({...r,legacyStatus:local.records.get(r.url)?.legacyStatus??null})),localAvailable:local.available};
 if(lastScan.verified){try{const evidence=await evalPage(b,catalogueMetadataScript());lastScan.catalogueMetadata=catalogueMetadataReport(evidence,lastScan.rows.map(r=>r.url),local.records);lastScan.cardDates=cardDateEvidence(evidence,lastScan.rows.map(r=>r.url));lastScan.catalogueMetadata.parsedReleaseMonths=lastScan.cardDates.confirmed;}catch{lastScan.catalogueMetadata={error:'Catalogue metadata diagnostic could not be read.'};}}
 if(lastScan.diagnostics)lastScan.diagnostics.scanProgress={...final.progress,visibleDiagnostic:visible,retried:final!==first,initialAttempt:final!==first?first.progress:undefined};
 if(!lastScan.verified&&canRetryCatalogue(final.result,final.last))lastScan.warning+=' Try Test visible scan (no manual scrolling), or open the supplier browser, scroll through all owned bundles, hide it and use Scan current page. Do not disconnect unless sign-in is actually required.';
 notice='Catalogue preview finished. No library changes.';return lastScan;
 }finally{if(visible&&!b.isDestroyed())b.hide();}
 });}
// The ownership baseline remains separate from all filtered diagnostic scans.
// No supplier category is persisted until the user validates the evidence.
async function scanClassificationFilters(){
 lastFilterReport=null;
 if(busy||auth!=='connected'||!lastScan?.verified||browser?.isVisible())throw new Error('Run a verified hidden Owned scan first.');
 const baseline=lastScan, urls=baseline.rows.map(r=>r.url), local=localInventory();
 return withSupplier(async b=>{
  const evidence=[];let warning='';
  try{
   for(const filter of classificationFilters){
    if(quitting||lastScan!==baseline){warning='Baseline changed; run a new Owned scan.';break;}
    notice=`Checking catalogue filter: ${filter} (${evidence.length+1}/${classificationFilters.length}).`;sendState();
    await prepareCatalogue(b,false);
    const start=await evalPage(b,catalogueScript());
    if(start.error||start.challenge||!start.ownedSelected||!start.bundlesSelected||start.extraFilterCount!==0||start.activeFilters?.length!==1){warning='Owned-only baseline filter not confirmed.';break;}
    const action=await evalPage(b,catalogueScript('filter-on',filter));
    if(!action.performed){warning=`${filter}: ${action.reason||'Filter could not be selected'}.`;break;}
    let ready=false;
    for(let i=0;i<15;i++){
     await delay(500);const raw=await evalPage(b,catalogueScript('inspect',filter));
     if(raw.error||raw.challenge)break;
     if(raw.exactFilter&&raw.ownedSelected&&raw.bundlesSelected){ready=true;break;}
    }
    if(!ready){warning=`${filter}: active filter could not be confirmed.`;break;}
    await delay(1800);
    let paintUnavailable=false;
    const options={inspect:async()=>filteredSample(filter,await evalPage(b,catalogueScript('inspect',filter))),scroll:()=>evalPage(b,catalogueScript('scroll',filter)),wheel:(sample,up)=>wheelScroll(b,sample,up,filter),paint:async sample=>{if(paintUnavailable)return {performed:false,method:'paint',code:'previous-failure'};const r=await hiddenPaint(b,sample);if(!r.performed)paintUnavailable=true;return r;},wait:delay,local,mode:'wheel'};
    const attempt=await scanAttempt(options);
    // Confirm the final filter and reported total again after the page settles.
    await delay(1200);const raw=await evalPage(b,catalogueScript('inspect',filter));
    const stable=!raw.error&&!raw.challenge&&raw.exactFilter&&raw.ownedSelected&&raw.bundlesSelected&&raw.bottom&&!raw.nextPage&&!raw.loadMore&&raw.totalCandidates?.length===1&&raw.totalCandidates[0]===attempt.result.expected&&new Set((raw.rows||[]).map(r=>r.url)).size===attempt.result.count&&raw.rows.every(r=>attempt.result.rows.some(x=>x.url===r.url));
    evidence.push(filterEvidence(filter,{...attempt.result,verified:attempt.result.verified&&stable},raw,urls));
    if(raw.error||raw.challenge||!raw.exactFilter){warning=`${filter}: supplier page state changed. Check the browser.`;break;}
    const off=await evalPage(b,catalogueScript('filter-off',filter));
    if(!off.performed){warning=`${filter}: could not restore Owned-only filter.`;break;}
    let restored=false;for(let i=0;i<15;i++){await delay(500);const r=await evalPage(b,catalogueScript());if(r.error||r.challenge)break;if(r.ownedSelected&&r.bundlesSelected&&r.extraFilterCount===0&&r.activeFilters?.length===1){restored=true;break;}}
    if(!restored){warning=`${filter}: Owned-only filter restoration not confirmed.`;break;}
   }
  }catch{warning='Filter diagnostic stopped after a supplier operation failed. Completed evidence retained in this report.';}
  notice=warning||'Filter diagnostic finished. No saved classification changes.';
  const report={...membershipReport(evidence,urls),warning};
  if(report.complete&&!warning&&lastScan===baseline)lastFilterReport={scan:baseline,report};
  return report;
 });
}
async function previewBundle(raw){const url=bundleUrl(raw);if(!lastScan?.rows.some(r=>r.url===url))throw new Error('Select a bundle from the current owned-filter scan.');if(localInventory().records.get(url)?.legacyStatus==='excluded')throw new Error('This bundle is excluded in the existing inventory.');return withSupplier(async b=>{b.hide();await navigate(b,url);let data;for(let i=0;i<12;i++){data=await evalPage(b,bundleScript(url));if(!data.error)break;await delay(800);}if(data.error)throw new Error(data.error);await navigate(b,SUPPLIER_HOME);notice='Bundle metadata preview finished. No downloads.';return data;});}

// A saved catalogue is not proof of current ownership. Require a fresh complete
// scan of exactly the imported set before enriching any of its rows.
function classificationContext(){
 const settings=loadSettings();if(!settings)throw new Error('Save a library storage location first.');
 const root=settings.libraryRoot,data=loadSnapshot(settingsDirectory(),root),scan=lastScan;
 if(!data||!scan?.verified||scan.rows.length!==data.rows.length||!data.rows.every(r=>scan.rows.some(s=>s.url===r.url)))throw new Error('Run a verified Owned scan and import it before classifying bundles.');
 if(browser?.isVisible())throw new Error('Hide the supplier browser before classifying.');
 return {root,data,scan};
}
async function applyCatalogueClassification(){
 if(busy||auth!=='connected')throw new Error('Connect Loot Studios and wait for scanning to finish.');
 const {root,data,scan}=classificationContext();
 const verified=lastFilterReport;if(!verified||verified.scan!==scan)throw new Error('Run all seven category and theme filters against this Owned scan first.');
 const enriched=enrichCatalogue(data,scan,verified.report,root);const summary=enrichmentSummary(enriched);
 busy=true;sendState();try{
 const result=await dialog.showMessageBox(dashboard,{type:'question',buttons:['Cancel','Save classification'],defaultId:1,cancelId:0,message:`Save classification checks for ${summary.count} bundles?`,detail:`${summary.datesConfirmed} catalogue release months parsed; ${summary.categoryResolved} category destinations resolved. Uncertain entries remain flagged. Legacy inventory and model files will not be changed.`});
 if(result.response!==1)return {cancelled:true};
 if(lastScan!==scan||lastFilterReport!==verified||loadSettings()?.libraryRoot!==root||auth!=='connected'||quitting)throw new Error('Catalogue or library changed; scan again.');
 saveSnapshot(settingsDirectory(),root,enriched);return {cancelled:false,...summary};
 }finally{busy=false;sendState();void checkAuth();}
}
async function previewDownloadPlan(raw){
 const url=bundleUrl(raw);if(!lastScan?.verified||!lastScan.rows.some(r=>r.url===url))throw new Error('Run a complete verified Owned scan first.');
 const settings=loadSettings();if(!settings)throw new Error('Save library storage settings first.');
 const record=loadSnapshot(settingsDirectory(),settings.libraryRoot)?.rows.find(r=>r.url===url);
 assertPlanEligibility(lastScan,record,localInventory().records.get(url),url);
 return withSupplier(async b=>{b.hide();await navigate(b,url);let data;for(let i=0;i<12;i++){data=await evalPage(b,planScript(url));if(!data?.error||data.error!=='Bundle viewer metadata not available yet.')break;await delay(800);}if(!data||data.error)throw new Error(data?.error||'Bundle evidence unavailable.');const plan=buildDownloadPlan(data,url);await navigate(b,SUPPLIER_HOME);reviewedPlan={scan:lastScan,settings,plan};notice='Read-only download plan prepared. No transfers or file changes.';return plan;});
}
function assertLegacyReady(settings,url,legacy){
 if(!legacy)return;
 const mg=win32.join(settings.libraryRoot,'Loot Studios','_Management');
 const read=name=>JSON.parse(readFileSync(win32.join(mg,name),'utf8').replace(/^\uFEFF/,''));
 const inv=read('inventory.json'),q=read('processing-queue.json'),missing=read('missing-content-register.json');
 const i=inv.bundles.filter(r=>bundleUrl(r.url)===url),entries=q.entries.filter(r=>bundleUrl(r.url)===url);
 if(i.length!==1||entries.length!==1||i[0].status!=='pending'||entries[0].status!=='pending'||entries[0].queue_state!=='ready'||(i[0].queue_state&&i[0].queue_state!=='ready')||missing.recovery_queue.some(r=>bundleUrl(r.url)===url)||['bundle','category','release_date','bundle_path'].some(k=>i[0][k]!==entries[0][k]))throw new Error('Legacy inventory and queue do not confirm this bundle is ready.');
}
async function downloadTrial(raw){
 const url=bundleUrl(raw),review=reviewedPlan,settings=loadSettings();
 if(!review||review.plan.bundle!==url||review.scan!==lastScan||!settings||JSON.stringify(settings)!==JSON.stringify(review.settings))throw new Error('Generate a fresh download plan for this bundle first.');
 const record=loadSnapshot(settingsDirectory(),settings.libraryRoot)?.rows.find(r=>r.url===url),legacy=localInventory().records.get(url);
 assertPlanEligibility(lastScan,record,legacy,url);assertTrialStatus(record,legacy);assertLegacyReady(settings,url,legacy);
 const sevenZip=win32.join(process.env.ProgramFiles||'C:\\Program Files','7-Zip','7z.exe');
 if(!existsSync(sevenZip)||!statSync(sevenZip).isFile())throw new Error('Stage 50C requires 7-Zip installed at '+sevenZip);
 if(!existsSync(settings.downloadRoot)||!statSync(settings.downloadRoot).isDirectory())throw new Error('Choose an existing temporary download folder in Settings.');
 return withSupplier(async b=>{b.hide();notice='Refreshing download plan before trial.';sendState();await navigate(b,url);let data;
 for(let i=0;i<12;i++){data=await evalPage(b,planScript(url));if(!data?.error||data.error!=='Bundle viewer metadata not available yet.')break;await delay(800);}
 if(!data||data.error)throw new Error(data?.error||'Bundle evidence unavailable.');const fresh=privatePlan(data,url);
 if(JSON.stringify(fresh.plan)!==JSON.stringify(review.plan))throw new Error('Supplier download plan changed. Generate and review a new plan.');
 const matches=await findRecoveryTrials(settings.downloadRoot,settings.libraryRoot,fresh.plan);
 if(matches.length>8)throw new Error('Too many matching staging trials. Review temporary folders before recovery.');
 let recovery=null;
 if(matches.length){const choice=await dialog.showMessageBox(dashboard,{type:'question',buttons:['Cancel',...matches.map((m,i)=>`Reuse trial ${i+1} (${m.verified}/${m.selected})`)],defaultId:0,cancelId:0,message:'Reuse existing staged downloads?',detail:matches.map((m,i)=>`${i+1}. ${m.directory} — ${m.verified}/${m.selected} previously verified${m.legacy?' (older report; confirm this belongs to the selected library)':''}`).join('\n')+'\nAll recorded files will be checked again. Incomplete files without reliable resume metadata are retained and restarted. No permanent library changes.'});if(choice.response===0)return {cancelled:true};recovery=matches[choice.response-1];if(!recovery)throw new Error('Invalid recovery selection.');}
 else {const confirmation=await dialog.showMessageBox(dashboard,{type:'question',buttons:['Cancel','Download to staging'],defaultId:0,cancelId:0,message:`Download ${fresh.plan.counts.selected} selected files for ${record.title}?`,detail:`Temporary folder: ${settings.downloadRoot}\nA new trial directory will be created. No model files will be organised or removed. Only the initial selected candidates will be transferred; bulk coverage remains unverified.`});if(confirmation.response!==1)return {cancelled:true};}
 if(quitting||lastScan!==review.scan||JSON.stringify(loadSettings())!==JSON.stringify(settings))throw new Error('Session or settings changed.');
 assertTrialStatus(record,localInventory().records.get(url));assertLegacyReady(settings,url,localInventory().records.get(url));const dir=recovery?.directory??await createTrialDirectory(settings.downloadRoot,settings.libraryRoot);
 trialController=new AbortController();try{const report=await runRecoveryTrial(fresh,dir,{downloadRoot:settings.downloadRoot,libraryRoot:settings.libraryRoot,adopt:!!recovery,sevenZip,signal:trialController.signal,progress:p=>{notice=`Downloading ${p.index}/${p.count}: ${p.filename} | ${(p.bytes/1048576).toFixed(1)} MiB${p.total?' / '+(p.total/1048576).toFixed(1)+' MiB':''} | ${(p.bytesPerSecond/1048576).toFixed(2)} MiB/s`;sendState();}});notice='Staging trial finished. No library publication.';return report;}catch{throw new Error('Trial interrupted or report write failed. Inspect the staging directory: '+dir);}finally{trialController=null;reviewedPlan=null;}
 });
}
function classificationRows(){const settings=loadSettings();if(!settings)return [];const data=loadSnapshot(settingsDirectory(),settings.libraryRoot);return data?.rows.map(r=>({url:r.url,title:r.title,category:r.category,releaseDate:r.releaseDate,journey:r.journey??null,legacyStatus:r.legacyStatus,metadataReviewRequired:r.metadataReviewRequired,classification:r.classification??null}))??[];}
async function classifyBundles(raw=null){
 if(busy||auth!=='connected')throw new Error('Connect Loot Studios and wait for the browser to become idle.');
 const {root,data,scan}=classificationContext();
 const candidates=raw===null?data.rows.filter(r=>r.metadataReviewRequired&&!r.classification&&r.legacyStatus!=='excluded').slice(0,10):data.rows.filter(r=>r.url===bundleUrl(raw)&&r.legacyStatus!=='excluded');
 if(raw!==null&&!candidates.length)throw new Error('Select a non-excluded bundle from the imported catalogue.');
 if(!candidates.length)return {checked:0,remaining:data.rows.filter(r=>r.metadataReviewRequired).length,unattempted:0,warning:'No unchecked review entries. Individual checks remain available.'};
 return withSupplier(async b=>{b.hide();let checked=0,warning='';
  for(const row of candidates){
   if(quitting||lastScan!==scan||loadSettings()?.libraryRoot!==root){warning='Catalogue or library changed. Scan again.';break;}
   notice=`Checking release and category metadata (${checked+1} / ${candidates.length}).`;sendState();
   try{await navigate(b,row.url);let evidence;
    for(let i=0;i<12;i++){evidence=await evalPage(b,classificationScript(row.url));if(evidence.blocked||evidence.ready)break;await delay(800);}
    if(!evidence?.ready||evidence.blocked){warning='Supplier page could not be verified. Check the browser before retrying.';break;}
    const result=classifyRow(row,evidence,root);
    if(lastScan!==scan||loadSettings()?.libraryRoot!==root||quitting){warning='Catalogue or library changed. Scan again.';break;}
    data.rows=data.rows.map(r=>r.url===row.url?result:r);saveSnapshot(settingsDirectory(),root,data);checked++;
   }catch{warning='Classification check failed; previous saved checks were retained. Retry the affected bundle.';break;}
  }
  if(!warning){try{await navigate(b,SUPPLIER_HOME);}catch{warning='Checks saved, but the supplier catalogue could not be reopened.';}}
  notice=warning||'Classification checks saved. No legacy files changed.';
  return {checked,remaining:data.rows.filter(r=>r.metadataReviewRequired).length,unattempted:data.rows.filter(r=>r.metadataReviewRequired&&!r.classification&&r.legacyStatus!=='excluded').length,warning};
 });
}

async function start(){
 Menu.setApplicationMenu(null);
 supplierSession=session.fromPartition(SUPPLIER_PARTITION);
 supplierSession.setPermissionRequestHandler((_wc,_permission,callback)=>callback(false));supplierSession.setPermissionCheckHandler(()=>false);
 supplierSession.on('will-download',e=>{e.preventDefault();notice='Unrequested browser downloads are blocked; use the controlled staging trial.';sendState();});
 dashboard=new BrowserWindow({title:'STL Library Manager',width:1050,height:740,minWidth:760,minHeight:550,autoHideMenuBar:true,webPreferences:{preload:join(here,'preload.cjs'),nodeIntegration:false,contextIsolation:true,sandbox:true,webSecurity:true}});
 dashboard.removeMenu();dashboard.setMenuBarVisibility(false);
 dashboard.webContents.setWindowOpenHandler(()=>({action:'deny'}));dashboard.webContents.on('will-navigate',e=>e.preventDefault());dashboard.webContents.on('will-redirect',e=>e.preventDefault());
 dashboard.on('close',()=>{quitting=true;trialController?.abort();});dashboard.on('closed',()=>{dashboard=null;app.quit();});
 handle('settings:get',()=>loadSettings());
 handle('settings:choose',async()=>{const r=await dialog.showOpenDialog(dashboard,{properties:['openDirectory','createDirectory']});return r.canceled?null:r.filePaths[0];});
 handle('settings:save',(value)=>{if(busy)throw new Error('Wait for the current browser operation to finish.');lastScan=null;const root=normalizeRoot(value?.libraryRoot);if(!existsSync(root)||!statSync(root).isDirectory())throw new Error('Select an existing library directory.');const data=saveSettings(value);return {...data,existingInventory:existsSync(win32.join(data.libraryRoot,'Loot Studios','_Management','inventory.json'))};});
 handle('catalogue:scan',()=>scanCatalogue(false));
 handle('catalogue:current',()=>scanCatalogue(true));
 handle('catalogue:visible',()=>scanCatalogue(false,true));
 handle('catalogue:preview',previewBundle);
 handle('catalogue:plan',previewDownloadPlan);
 handle('catalogue:download-trial',downloadTrial);
 handle('catalogue:cancel-trial',()=>{trialController?.abort();return {requested:!!trialController};});
 handle('catalogue:saved',currentSnapshot);
 handle('catalogue:import',importCatalogue);
 handle('catalogue:classification-rows',classificationRows);
 handle('catalogue:filter-evidence',scanClassificationFilters);
 handle('catalogue:apply-classification',applyCatalogueClassification);
 handle('catalogue:classify',classifyBundles);
 handle('browser:state',browserState);
 handle('browser:open',async()=>{if(busy)throw new Error('Wait for the current browser operation to finish.');lastScan=null;const b=ensureBrowser();b.show();b.focus();if(!allowedSupplierNavigation(b.webContents.getURL())&&!busy)return loadSupplier(true);void checkAuth();return browserState();});
 handle('browser:hide',()=>{browser?.hide();void checkAuth();return browserState();});
 handle('browser:probe',()=>{lastScan=null;return loadSupplier(false);});
 handle('browser:disconnect',async()=>{if(busy)throw new Error('Wait for the browser operation to finish.');const r=await dialog.showMessageBox(dashboard,{type:'warning',buttons:['Cancel','Disconnect'],defaultId:0,cancelId:0,message:'Clear the saved Loot Studios browser session?'});if(r.response!==1)return browserState();if(browser){browser.destroy();browser=null;}generation++;lastScan=null;await supplierSession.clearStorageData();await supplierSession.clearCache();supplierSession.flushStorageData();notice='Supplier session cleared.';setAuth('sign-in-required');sendState();return browserState();});
 await dashboard.loadFile(uiFile);
 authTimer=setInterval(()=>{if(auth!=='error')void checkAuth();},2000);
 // No user action needed, even on first launch. Never reveal the supplier window automatically.
 void loadSupplier(false).catch(()=>{setAuth('error');});
}
