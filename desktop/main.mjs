import {checkApplicationUpdate,officialReleasesPage} from '../src/application-updates.mjs';
import {checkStorageAvailability,validateStorageLocations,inspectStorageDirectory,resolveProtectedStoragePaths} from '../src/storage-policy.mjs';
import {readSupportReport,saveSupportReport} from '../src/support-report.mjs';
import {withLibraryLock} from '../src/library-operation-lock.mjs';
import {assertEvidenceBounds} from '../src/evidence-limits.mjs';
import {ensureStorageDirectory} from '../src/library-initialisation.mjs';
import {auditLibraryRebuild} from '../src/library-rebuild-audit.mjs';
import {cleanupVerifiedDiagnostics} from '../src/diagnostic-cleanup.mjs';
import {isStandalone,isPreferred,replacementMapping,resolveSupersessionReview} from '../src/bundle-supersession.mjs';
import {modelUpdateScope,modelUpdateFallbackIds,expandModelUpdateScope,compareModelUpdate,existingArchiveUpdateIds} from '../src/model-update-verification.mjs';
import {additiveScope,prepareAdditiveUpdate} from '../src/additive-supplier-update.mjs';
import {readUpdateBaseline,compareSupplierUpdate,probeDelivery,compareRemoteHeaders,loadUpdateReport,saveUpdateReport,summarizeUpdateReport,updateError} from '../src/supplier-updates.mjs';
import {createStatePublisher,reassessmentSummary} from '../src/ui-progress.mjs';
import {readProcessingReviews,applyProcessingReviews,writeReviewCheckpoint} from '../src/processing-review.mjs';
import {targetedIncrementalScope,prepareIncrementalPublication} from '../src/incremental-recovery.mjs';
import {stageRetainedCandidates,recheckLegacyComparisons,stageFreshComparisonCandidates,seedRoutineTrial} from '../src/retained-candidates.mjs';
import {prepareCoverageOnlyPublication,legacyCompletionTargets} from '../src/legacy-coverage-recovery.mjs';
import {integrateAlternateMembers} from '../src/alternate-members.mjs';
import {singleModelLayout,verifyNewLayout} from '../src/single-model-layout.mjs';
import {auditFileDestinations} from '../src/coverage-audit.mjs';
import {completionTargets,completionComparisonPlan,assessCompletion,supplementaryObservation,reassessPermanentCatalogue} from '../src/coverage-completion.mjs';
import {createHash,randomUUID} from 'node:crypto';
import {queueTargets,chooseAutomaticTrial,runQueue} from '../src/queue-runner.mjs';
import {reviewClassificationRows,resolveClassificationFile,recoveryReviewDetails,validateClassificationDecisions,loadReusableClassificationDecisions,saveClassificationDecisions} from '../src/manual-classification.mjs';
import {prepareRoutineSuccessor} from '../src/routine-replay.mjs';
import {routineCoverage,safeRoutineSubset} from '../src/routine-partial.mjs';
import {finishRoutineReview} from '../src/routine-completion.mjs';
import {runRoutineReview} from '../src/routine-processing.mjs';
import {queueReadiness,assertQueueSelection,dashboardQueueRows,assertRoutineReady} from '../src/queue-readiness.mjs';
import {prepareCleanupExecution,applyCleanupExecution,existingCleanupExecution} from '../src/cleanup-execution.mjs';
import {previewStagingCleanup,permanentRecoveryBaseline} from '../src/staging-cleanup.mjs';
import {applyManagementReconciliation,resumeManagementReconciliation,readActiveTransaction,activeTransactionPath,prepareDestinationTransaction,applyDestinationTransaction,resumeDestinationTransaction,applySupersessionTransaction,resumeSupersessionTransaction,commitCatalogueEnrollment,resumeCatalogueEnrollment} from '../src/management-transaction.mjs';
import {previewManagementReconciliation} from '../src/management-reconciliation.mjs';
import {readPublicationJournal,recordPublication} from '../src/publication-records.mjs';
import {destination} from '../src/catalogue.ts';
import {preparePublication,publishVerified} from '../src/publication.mjs';
import {missingVariantPlan} from '../src/variant-recovery.mjs';
import {classificationComparisonScope,classificationComparisonPlan} from '../src/classification-comparison.mjs';
import {resolveComparison} from '../src/comparison-resolution.mjs';
import {knownCatalogue,missingKnown,needsVisibleFallback,assertSyncBaseline,prepareSync,savedPlanContext,snapshotFingerprint,savedBundleRows,assertLegacyPresence} from '../src/library-sync.mjs';
import {findRecoveryTrials,runRecoveryTrial,inspectRecoveryTrial,extractRecoveryTrial,findExtractionReports,classifyRecoveryTrial,planRecoveryDestinations,auditRecoveryDestinations,integrateRecoveryTrials,finalReviewTrial,prepareRoutineReview} from '../src/download-recovery.mjs';
import {privatePlan,assertTrialStatus,createTrialDirectory} from '../src/download-engine.mjs';
import {captureReassessmentCatalogue,catalogueChangeDetails} from '../src/reassessment-capture.mjs';
import {refreshRoutinePlan,refreshRoutineDelivery} from '../src/routine-plan-refresh.mjs';
import {planScript as basePlanScript, buildDownloadPlan, assertSavedPlanEligibility} from '../src/download-plan.mjs';
import { validateIpcArguments, ipcReadOnly, ipcQueueControl } from '../src/ipc-policy.mjs';
import { requireBundledSevenZip, bundledSevenZipVersion } from '../src/bundled-seven-zip.mjs';
import { assertNtfsStorage } from '../src/windows-prerequisites.mjs';
import { app, BrowserWindow, session, ipcMain, dialog, Menu, Notification, shell, clipboard } from 'electron';
import { existsSync, statSync, mkdirSync, readFileSync, writeFileSync } from 'node:fs';
import { join, dirname, basename, win32 } from 'node:path';
import { fileURLToPath, pathToFileURL } from 'node:url';
import { settingsDirectory, loadSettings, saveSettings, inspectSettings } from '../src/settings.mjs';
import { SUPPLIER_HOME, SUPPLIER_PARTITION, allowedSupplierNavigation, publicPage } from '../src/browser-policy.mjs';
import { AUTH_PROBE, classifyAuth, awaitRoutineConnection } from '../src/auth-status.mjs';
import { catalogueScript, bundleScript, bundleUrl, classificationFilters } from '../src/supplier-catalogue.mjs';
import { scanAttempt, canRetryCatalogue, wheelParameters, inputFailure } from '../src/catalogue-runner.mjs';
import { legacyRecords, loadSnapshot, saveSnapshot, snapshotSummary } from '../src/catalogue-store.mjs';
import { catalogueMetadataScript, catalogueMetadataReport } from '../src/catalogue-metadata.mjs';
import { filteredSample, filterEvidence, membershipReport } from '../src/filter-evidence.mjs';
import { cardDateEvidence, approvedCoverURL } from '../src/catalogue-classification.mjs';
const here=dirname(fileURLToPath(import.meta.url));
const uiFile=join(here,'index.html');
const applicationIcon=join(here,'..','assets','icon.png');
let dashboard=null,browser=null,supplierSession=null,quitting=false,notice='',busy=false,auth='checking',authSince=Date.now(),generation=0,checking=false,authTimer=null, reviewedPlan=null,trialController=null,activeBatch=null;
// Keep the original per-user data directory and instance lock after the display-name change.
app.setName('STL Library Manager');
if(process.platform==='win32') app.setAppUserModelId('org.stllibrarymanager.desktop');
mkdirSync(settingsDirectory(),{recursive:true});
app.setPath('userData',settingsDirectory());
if(!app.requestSingleInstanceLock()) { app.quit(); } else {
 app.on('second-instance',()=>{if(dashboard){dashboard.show();dashboard.focus();}});
 app.on('before-quit',()=>{quitting=true;statePublisher.dispose();trialController?.abort();clearInterval(authTimer);});
 app.on('window-all-closed',()=>app.quit());
 app.whenReady().then(start).catch(e=>{dialog.showErrorBox('Startup failed',e.message);app.quit();});
}
function assertDashboard(event){if(!dashboard||event.sender!==dashboard.webContents||event.senderFrame?.url!==pathToFileURL(uiFile).href||event.senderFrame!==dashboard.webContents.mainFrame)throw new Error('Untrusted IPC sender.');}
let privilegedRequest=false;
const archiveChannels=new Set(['catalogue:process-queue','catalogue:process-saved','catalogue:update-saved','catalogue:deep-verify-saved','catalogue:clean-completed-staging','catalogue:queue-run-next','catalogue:queue-process-next','catalogue:download-trial','catalogue:recover-variants','catalogue:integrate-variants','catalogue:final-review','catalogue:publish-verified','catalogue:inspect-trial','catalogue:extract-trial','catalogue:classify-trial','catalogue:destination-trial','catalogue:coverage-trial','catalogue:preview-cleanup','catalogue:apply-cleanup']);
function handle(channel,fn){ipcMain.handle(channel,async(event,...args)=>{assertDashboard(event);validateIpcArguments(channel,args);if(activeBatch&&!ipcQueueControl(channel))throw Error('Queue processing is active. Pause or stop it before using other tools.');if(ipcQueueControl(channel))return fn(...args);if(ipcReadOnly(channel)){if(channel.startsWith('catalogue:')){const settings=loadSettings();if(settings)await assertStorageReady(settings);}return fn(...args);}if(privilegedRequest)throw Error('Another application operation is active.');privilegedRequest=true;try{if(archiveChannels.has(channel))requireSevenZip();const settings=channel.startsWith('catalogue:')?loadSettings():null;if(settings)await assertStorageReady(settings);return settings?await withLibraryLock(settings.libraryRoot,()=>fn(...args)):await fn(...args);}finally{privilegedRequest=false;}});}

function requireSevenZip(){const vendor=join(app.getAppPath(),'vendor','7zip');return requireBundledSevenZip({directory:app.isPackaged?join(process.resourcesPath,'7zip'):vendor,manifestPath:join(vendor,'manifest.json')});}
function archivePrerequisite(){try{requireSevenZip();return {ready:true,version:bundledSevenZipVersion};}catch(e){return {ready:false,message:e.message};}}
function protectedStoragePaths(){return resolveProtectedStoragePaths([app.getPath('userData'),app.isPackaged?dirname(app.getPath('exe')):app.getAppPath()]);}
async function assertStorageReady(settings){validateStorageLocations(settings,await protectedStoragePaths());await checkStorageAvailability(settings);await assertNtfsStorage(settings);}
async function dashboardSettings(){
 const result=inspectSettings();
 if(result.state==='invalid')return {recoveryRequired:true,storageIssue:'Saved settings are invalid. Select your existing library and download folders, then save. The original settings file will be backed up.'};
 if(result.state==='unreadable')return {recoveryRequired:true,storageIssue:'Saved settings cannot be read safely. Check access to the application data folder and restart; the original file will not be replaced if unsafe.'};
 if(!result.settings)return null;
 try{await assertStorageReady(result.settings);return result.settings;}catch(e){return {...result.settings,storageIssue:e.message};}
}

function browserState(){return {created:!!browser&&!browser.isDestroyed(),visible:!!browser&&!browser.isDestroyed()&&browser.isVisible(),loading:!!browser&&!browser.isDestroyed()&&browser.webContents.isLoading(),page:browser&&!browser.isDestroyed()?publicPage(browser.webContents.getURL()):'Not opened',notice,busy:busy||!!activeBatch,auth,batch:activeBatch?{paused:activeBatch.paused,stopping:activeBatch.stopped,index:activeBatch.index,total:activeBatch.total,title:activeBatch.title}:null};}
const statePublisher=createStatePublisher(browserState,state=>{if(!quitting&&dashboard&&!dashboard.isDestroyed()&&!dashboard.webContents.isDestroyed())dashboard.webContents.send('browser:state',state);});
function sendState(){if(!quitting&&dashboard&&!dashboard.isDestroyed()&&!dashboard.webContents.isDestroyed())statePublisher.publish();}
function resetAuth(){generation++;auth='checking';authSince=Date.now();sendState();}
function setAuth(next){if(next==='sign-in-required'||next==='error')reviewedPlan=null;if(auth!==next){auth=next;sendState();}}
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
 browser=new BrowserWindow({icon:applicationIcon,title:'STL Library Manager — Supplier browser',width:1200,height:850,show:false,autoHideMenuBar:true,webPreferences:{session:supplierSession,nodeIntegration:false,contextIsolation:true,sandbox:true,webSecurity:true,backgroundThrottling:false,devTools:false}});
 browser.removeMenu();browser.setMenuBarVisibility(false);
 const wc=browser.webContents;
 wc.setWindowOpenHandler(()=>{notice='A popup was blocked. If login requires another provider, report this before continuing.';setAuth('unverified');sendState();return {action:'deny'};});
 const restrict=(event,url)=>{if(!allowedSupplierNavigation(event.url??url)){event.preventDefault();notice='Navigation outside the supported supplier domains was blocked.';setAuth('unverified');sendState();}};
 wc.on('will-navigate',restrict);wc.on('will-redirect',restrict);wc.on('will-frame-navigate',(event,details)=>{const main=event.isMainFrame??details?.isMainFrame;if(main)restrict(event,details?.url);});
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
async function navigate(b,url){if(!allowedSupplierNavigation(url))throw Error('Unapproved supplier navigation.');await timed(b.loadURL(url),30000);if(b.isDestroyed())throw new Error('Supplier browser closed.');}
async function evalPage(b,script){if(b.isDestroyed()||!allowedSupplierNavigation(b.webContents.getURL()))throw new Error('Supplier navigation not verified.');const evidence=await timed(b.webContents.executeJavaScript(script),5000);if(b.isDestroyed()||!allowedSupplierNavigation(b.webContents.getURL()))throw Error('Supplier navigation changed during evidence capture.');return assertEvidenceBounds(evidence);}
function localInventory(){const settings=loadSettings();const empty={urls:[],names:{},records:new Map(),available:false};if(!settings)return empty;if(existsSync(activeTransactionPath(settings.libraryRoot)))throw Error('Active management transaction: resume it in Review before other catalogue operations.');const p=win32.join(settings.libraryRoot,'Loot Studios','_Management','inventory.json');if(!existsSync(p))return empty;const doc=JSON.parse(readFileSync(p,'utf8').replace(/^\uFEFF/,''));const records=legacyRecords(doc);return {urls:[...records.keys()],names:Object.fromEntries([...records].map(([u,r])=>[u,r.title])),records,available:true};}
function currentSnapshot(){const settings=loadSettings();return settings?snapshotSummary(loadSnapshot(settingsDirectory(),settings.libraryRoot)):null;}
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
async function scanCatalogueAttempt(b,local,visible=false){
 
 try{
 await prepareCatalogue(b,visible);
 let paintUnavailable=false;
 const options={inspect:()=>evalPage(b,catalogueScript()),scroll:()=>evalPage(b,catalogueScript('scroll')),wheel:(sample,up)=>visible?visibleWheel(b,sample,up):wheelScroll(b,sample,up),wait:delay,local};
 const first=await scanAttempt({...options,mode:'dom'});let final=first;
 if(canRetryCatalogue(first.result,first.last)){
  notice='Catalogue loading stalled. Retrying with browser-input scrolling; login is retained.';sendState();
  await prepareCatalogue(b,visible);
  final=await scanAttempt({...options,mode:'wheel',paint:visible?undefined:async sample=>{if(paintUnavailable)return {performed:false,method:'paint',code:'previous-failure'};const r=await hiddenPaint(b,sample);if(!r.performed)paintUnavailable=true;return r;}});
 }
 const scan={...final.result,rows:final.result.rows.map(r=>({...r,legacyStatus:local.records.get(r.url)?.legacyStatus??null})),localAvailable:local.available};
 if(scan.verified){try{const evidence=await evalPage(b,catalogueMetadataScript());scan.catalogueMetadata=catalogueMetadataReport(evidence,scan.rows.map(r=>r.url),local.records);scan.cardDates=cardDateEvidence(evidence,scan.rows.map(r=>r.url));scan.catalogueMetadata.parsedReleaseMonths=scan.cardDates.confirmed;}catch{scan.catalogueMetadata={error:'Catalogue metadata diagnostic could not be read.'};}}
 if(scan.diagnostics)scan.diagnostics.scanProgress={...final.progress,visibleDiagnostic:visible,retried:final!==first,initialAttempt:final!==first?first.progress:undefined};
 return {scan,last:final.last};
 }finally{if(visible&&!b.isDestroyed())b.hide();}
}
// The ownership baseline remains separate from all filtered diagnostic scans.
// Commit only after every supplier filter and the complete baseline are validated.
async function scanClassificationFilters(b,baseline,local){
 const urls=baseline.rows.map(r=>r.url);
  const evidence=[];let warning='';
  try{
   for(const filter of classificationFilters){
    if(quitting){warning='Baseline changed; run a new Owned scan.';break;}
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
  return report;
}
async function syncCatalogue(){
 const settings=loadSettings();if(!settings)throw new Error('Save a library storage location first.');
 return withSupplier(async b=>{
 const root=settings.libraryRoot;
 if(existsSync(join(activeTransactionPath(root),'catalogue-ready.json')))await resumeCatalogueEnrollment(root);
 const local=localInventory(),previous=loadSnapshot(settingsDirectory(),root),known=knownCatalogue(local,previous);reviewedPlan=null;
 notice='Scanning owned bundles in background.';sendState();
 let attempt=await scanCatalogueAttempt(b,known);let visibleFallback=false;
 if(needsVisibleFallback(attempt.scan,attempt.last,known)){visibleFallback=true;notice='Catalogue incomplete or below saved count. Retrying with visible browser automatically; please leave it focused.';sendState();attempt=await scanCatalogueAttempt(b,known,true);}
 const scan=attempt.scan;const summary={observed:scan.count,reported:scan.expected,known:known.urls.length,missing:missingKnown(scan,known).length,visibleFallback,diagnostics:scan.diagnostics};
 try{assertSyncBaseline(scan,known);}catch(e){notice=e.message;return {...summary,saved:false,warning:e.message};}
 if(!scan.cardDates?.complete){notice='Catalogue date evidence incomplete. Saved catalogue retained.';return {...summary,saved:false,warning:notice};}
 const report=await scanClassificationFilters(b,scan,known);
 if(!report.complete||report.warning){notice='Classification filters incomplete. Saved catalogue retained.';return {...summary,saved:false,warning:notice,filters:report};}
 if(quitting||JSON.stringify(loadSettings())!==JSON.stringify(settings)||snapshotFingerprint(loadSnapshot(settingsDirectory(),root))!==snapshotFingerprint(previous))throw new Error('Library changed during synchronisation.');
 const prepared=prepareSync(scan,report,localInventory(),previous,root);
 const enrolled=await commitCatalogueEnrollment(prepared.data,settings,{previousSnapshot:previous});
 saveSnapshot(settingsDirectory(),root,enrolled.data);
 notice=`Catalogue synchronised and classified. ${enrolled.added.length} bundles added to the download queue.`;return {...summary,...prepared.summary,reviewCount:enrolled.data.rows.filter(r=>r.metadataReviewRequired&&r.legacyStatus!=='excluded').length,enrolled:enrolled.added.length,enrollmentHeld:enrolled.held,initialised:enrolled.initialised,managementUpdated:enrolled.managementUpdated,counts:enrolled.counts,saved:true};
 });
}

function planScript(url){const settings=loadSettings();const cover=settings&&loadSnapshot(settingsDirectory(),settings.libraryRoot)?.rows.find(r=>r.url===url)?.coverURL;return basePlanScript(url,approvedCoverURL(cover));}
function savedContext(raw){const settings=loadSettings();if(!settings)throw new Error('Save library storage settings first.');const snapshot=loadSnapshot(settingsDirectory(),settings.libraryRoot);const context=savedPlanContext(snapshot,raw);if(context.record.legacyStatus==='excluded'){const i=legacyQueueEvidence(settings).inv.bundles.find(r=>bundleUrl(r.url)===context.record.url);if(i?.desktop_exclusion_managed===true&&i.status!=='excluded')context.record={...context.record,legacyStatus:'pending'};}return {...context,settings,snapshot};}
async function previewBundle(raw){const url=bundleUrl(raw),{record}=savedContext(url);if(record.legacyStatus==='excluded'||localInventory().records.get(url)?.legacyStatus==='excluded')throw new Error('This bundle is excluded.');return withSupplier(async b=>{b.hide();await navigate(b,url);let data;for(let i=0;i<12;i++){data=await evalPage(b,bundleScript(url));if(!data.error)break;await delay(800);}if(data.error)throw new Error(data.error);await navigate(b,SUPPLIER_HOME);notice='Bundle metadata preview finished. No downloads.';return data;});}
async function previewDownloadPlan(raw){
 const url=bundleUrl(raw),{settings,record,fingerprint}=savedContext(url);
 assertSavedPlanEligibility(record,localInventory().records.get(url),url);
 reviewedPlan=null;
 return withSupplier(async b=>{b.hide();await navigate(b,url);let data;for(let i=0;i<12;i++){data=await evalPage(b,planScript(url));if(!data?.error||data.error!=='Bundle viewer metadata not available yet.')break;await delay(800);}if(!data||data.error)throw new Error(data?.error||'Bundle evidence unavailable.');const plan=buildDownloadPlan(data,url);await navigate(b,SUPPLIER_HOME);reviewedPlan={fingerprint,settings,plan};notice='Read-only download plan prepared. No transfers or file changes.';return plan;});
}
function legacyQueueEvidence(settings){const mg=win32.join(settings.libraryRoot,'Loot Studios','_Management');const read=name=>JSON.parse(readFileSync(win32.join(mg,name),'utf8').replace(/^\uFEFF/,''));return {inv:read('inventory.json'),q:read('processing-queue.json'),missing:read('missing-content-register.json')};}
function assertLegacyReady(settings,url,legacy,evidence){
 if(!legacy)return;
 const {inv,q,missing}=evidence??legacyQueueEvidence(settings);
 const i=inv.bundles.filter(r=>bundleUrl(r.url)===url),entries=q.entries.filter(r=>bundleUrl(r.url)===url);
 if(activeBatch?.routineReplay?.bundle===url&&i.length===1&&entries.length===1&&i[0].desktop_publication_record===activeBatch.routineReplay.recordPath&&entries[0].desktop_publication_record===activeBatch.routineReplay.recordPath)return;
 if(i.length!==1||entries.length!==1||i[0].status!=='pending'||entries[0].status!=='pending'||entries[0].queue_state!=='ready'||(i[0].queue_state&&i[0].queue_state!=='ready')||missing.recovery_queue.some(r=>bundleUrl(r.url)===url)||['bundle','category','release_date','bundle_path'].some(k=>i[0][k]!==entries[0][k]))throw new Error('Legacy inventory and queue do not confirm this bundle is ready.');
}
function reviewAwareQueue(data,settings,evidence,retryUrl=activeBatch?.retryUrl??null,replay=activeBatch?.routineReplay??null){const report=applyProcessingReviews(queueReadiness(data,settings,evidence),readProcessingReviews(join(settingsDirectory(),'Queue Runs'),settings),retryUrl);if(!replay||replay.bundle!==retryUrl)return report;const old=evidence.inv.bundles.find(r=>r.url===retryUrl),row=report.rows.find(r=>r.url===retryUrl);if(!old||!row||old.desktop_publication_record!==replay.recordPath||old.desktop_publication_record_sha256!==replay.recordSHA256||!['recovery','completed'].includes(row.state))return report;const {previewSHA256,...body}=report;const rows=body.rows.map(r=>r===row?{...r,state:'ready',reasons:[]}:r),counts={...body.counts,[row.state]:body.counts[row.state]-1,ready:body.counts.ready+1};const next={...body,rows,counts,next:rows.find(r=>r.state==='ready')??null};return {...next,previewSHA256:createHash('sha256').update(JSON.stringify(next)).digest('hex')};}
function previewRoutineQueue(retryUrl=activeBatch?.retryUrl??null,replay=activeBatch?.routineReplay??null){
 if(busy)throw Error('Wait for the current operation to finish.');
 const settings=loadSettings();if(!settings)throw Error('Save library storage settings first.');
 if(existsSync(activeTransactionPath(settings.libraryRoot)))throw Error('Resume the active management transaction before routine queue processing.');
 return reviewAwareQueue(loadSnapshot(settingsDirectory(),settings.libraryRoot),settings,legacyQueueEvidence(settings),retryUrl,replay);
}
function assertSelection(report,token,url,explicit=false){if(explicit){if(report.previewSHA256!==token)throw Error('Queue changed.');return assertRoutineReady(report,url);}return assertQueueSelection(report,token,url);}
async function prepareNextRoutinePlan(url,token,explicit=false){
 const before=previewRoutineQueue();assertSelection(before,token,url,explicit);const plan=await previewDownloadPlan(url);
 try{assertSelection(previewRoutineQueue(),token,url,explicit);if(!reviewedPlan||reviewedPlan.plan!==plan)throw Error('Reviewed plan invalidated.');reviewedPlan.routineQueueToken=token;reviewedPlan.explicitSelection=explicit;}catch(e){reviewedPlan=null;throw e;}
 return plan;
}
async function inspectTrial(raw,extract=false,classify=false,planDestination=false,auditCoverage=false){
 const url=bundleUrl(raw),review=reviewedPlan,{settings,record,fingerprint}=savedContext(url),legacy=localInventory().records.get(url);
 if(busy||!review||review.plan.bundle!==url||fingerprint!==review.fingerprint||JSON.stringify(settings)!==JSON.stringify(review.settings))throw Error('Generate a fresh download plan before inspecting staging.');
 assertSavedPlanEligibility(record,legacy,url);assertLegacyPresence(record,legacy);assertTrialStatus(record,legacy);assertLegacyReady(settings,url,legacy);
 const sevenZip=requireSevenZip();
 if(!existsSync(sevenZip)||!statSync(sevenZip).isFile())throw Error('7-Zip is required for archive inspection.');
 busy=true;sendState();try{
 const matches=(await findRecoveryTrials(settings.downloadRoot,settings.libraryRoot,review.plan)).filter(m=>!m.legacy&&m.verified===m.selected);
 if(!matches.length)throw Error('No fully verified compatible staging trial found. No downloads started.');
 if(matches.length>8)throw Error('Too many matching trials; review staging manually.');
 const choice=await dialog.showMessageBox(dashboard,{type:'question',buttons:['Cancel',...matches.map((m,i)=>`${classify?'Classify':extract?'Extract':'Inspect'} trial ${i+1}`)],defaultId:0,cancelId:0,message:classify?'Classify existing extracted files?':extract?'Extract verified staged content?':'Inspect verified staged content?',detail:matches.map((m,i)=>`${i+1}. ${m.directory}`).join('\n')+(classify?'\nReuse existing extraction; no downloads, extraction or publication.':extract?'\nExtract to a new isolated staging folder only. No downloads or publication.':'\nRead-only inspection; no download, extraction or publication.')});
 if(choice.response===0)return {cancelled:true};const chosen=matches[choice.response-1];if(!chosen)throw Error('Invalid staging choice.');
 if(classify){const dirs=await findExtractionReports(review.plan,chosen.directory,settings);if(!dirs.length||dirs.length>8)throw Error('No compatible extraction reports, or too many to select safely.');const selection=await dialog.showMessageBox(dashboard,{type:'question',buttons:['Cancel',...dirs.map((_,i)=>`Classify extraction ${i+1}`)],defaultId:0,cancelId:0,message:'Select verified extraction',detail:dirs.map((d,i)=>`${i+1}. ${d.directory} (${d.files} files)`).join('\n')});if(selection.response===0)return {cancelled:true};const selected=dirs[selection.response-1];if(!selected)throw Error('Invalid extraction choice.');const options={...settings,sevenZip,progress:r=>{notice='Revalidating extracted file: '+r.filename;sendState();}};if(auditCoverage){let legacyInventory;try{legacyInventory=legacyQueueEvidence(settings).inv;}catch{}const report=await auditRecoveryDestinations(review.plan,chosen.directory,selected.directory,record,{...options,legacyInventory});notice=`Coverage audit: ${report.coverage.fallbackCandidates.length} fallback candidates; ${report.dependencyChecks.length} dependency checks; no publication.`;return report;}if(planDestination){const report=await planRecoveryDestinations(review.plan,chosen.directory,selected.directory,record,options);notice=`Destination preview: ${report.planned} planned; ${report.reviewCount} for review; ${report.dependencyChecks} dependency checks outstanding.`;return report;}const report=await classifyRecoveryTrial(review.plan,chosen.directory,selected.directory,options);notice=`Classification complete: ${report.classified} classified; ${report.reviewCount} for review; ${report.excluded} excluded. Coverage remains unverified.`;return report;}
 const result=await (extract?extractRecoveryTrial:inspectRecoveryTrial)(review.plan,chosen.directory,{...settings,sevenZip,progress:r=>{notice=(r.member?'Extracting '+r.member:'Inspecting staged file: '+r.filename);sendState();}});notice=extract?'Extraction verified; coverage remains unverified.':'Archive inspection complete; coverage remains unverified.';return result;
 }finally{busy=false;sendState();}
}
async function recoverMissingVariants(raw){
 const audit=await inspectTrial(raw,false,true,true,true);
 if(audit.cancelled)return audit;
 const base=reviewedPlan;
 if(!base||base.plan.bundle!==bundleUrl(raw))throw Error('Base plan changed during audit.');
 const target=missingVariantPlan(base.plan,audit);
 if(!target)return {noMissingVariants:true,baseAudit:audit,coverageVerified:false,publicationPerformed:false};
 return downloadTrial(raw,{audit,target});
}
async function integrateMissingVariants(raw,suppliedAudit=null,finalReview=false,publish=false){
 const audit=suppliedAudit??await inspectTrial(raw,false,true,true,true);if(audit.cancelled)return audit;
 const review=reviewedPlan,{settings,record,fingerprint}=savedContext(raw);
 if(busy||!review||review.plan.bundle!==bundleUrl(raw)||review.fingerprint!==fingerprint||JSON.stringify(review.settings)!==JSON.stringify(settings))throw Error('Base plan changed during audit.');
 const target=missingVariantPlan(review.plan,audit);if(!target)throw Error('No missing-variant recovery scope for this base extraction.');
 const sevenZip=requireSevenZip();
 busy=true;sendState();try{
 const matches=(await findRecoveryTrials(settings.downloadRoot,settings.libraryRoot,target)).filter(m=>!m.legacy&&m.verified===m.selected);
 if(!matches.length||matches.length>8)throw Error('No compatible fully verified recovery trial, or too many matches. No downloads started.');
 const choice=await dialog.showMessageBox(dashboard,{type:'question',buttons:['Cancel',...matches.map((_,i)=>`Integrate recovery ${i+1}`)],defaultId:0,cancelId:0,message:'Select recovered variant staging',detail:matches.map((m,i)=>`${i+1}. ${m.directory}`).join('\n')+'\nOnly recovered archives will be extracted if necessary. No permanent library changes.'});
 if(choice.response===0)return {cancelled:true};const selected=matches[choice.response-1];if(!selected)throw Error('Invalid recovery choice.');
 const options={...settings,sevenZip,progress:r=>{notice=r.member?'Extracting recovered member: '+r.member:'Verifying integrated content: '+r.filename;sendState();}};
 let legacyInventory;try{legacyInventory=legacyQueueEvidence(settings).inv;}catch{}
 const dirs=await findExtractionReports(target,selected.directory,settings);let extractionDirectory;
 if(dirs.length>8)throw Error('Too many recovery extractions; review staging manually.');
 if(dirs.length===1)extractionDirectory=dirs[0].directory;
 else if(dirs.length){const c=await dialog.showMessageBox(dashboard,{type:'question',buttons:['Cancel',...dirs.map((_,i)=>`Reuse extraction ${i+1}`)],defaultId:0,cancelId:0,message:'Select existing recovered extraction',detail:dirs.map((m,i)=>`${i+1}. ${m.directory}`).join('\n')});if(c.response===0)return {cancelled:true};extractionDirectory=dirs[c.response-1]?.directory;if(!extractionDirectory)throw Error('Invalid extraction choice.');}
 else {if(finalReview)throw Error('Integrate recovered variants before final review. No extraction started.');const extracted=await extractRecoveryTrial(target,selected.directory,options);extractionDirectory=extracted.extractionDirectory;}
 const result=await integrateRecoveryTrials(review.plan,audit,audit.stagingDirectory,audit.extractionDirectory,target,selected.directory,extractionDirectory,record,{...options,legacyInventory});
 if(finalReview){const final=await finalReviewTrial(result.destinations,result.audit,{...options,progress:r=>{notice=`Comparing existing library: ${r.entries} entries, ${r.hashed} hashes`;sendState();}});notice=`Final review: ${final.libraryComparison.matches.length} library matches; ${final.dependencyCounts.unverified} unresolved slicer checks; no publication.`;return publish?await confirmPublication(result.destinations,final,review,settings):final;}
 notice=`Integrated preview: ${result.baseFiles} original + ${result.recoveredFiles} recovered; ${result.reviewCount} reviews; no publication.`;return result;
 }finally{busy=false;sendState();}
}
async function reviewFinalContent(raw,publish=false){
 const audit=await inspectTrial(raw,false,true,true,true);if(audit.cancelled)return audit;
 const review=reviewedPlan,{settings,record,fingerprint}=savedContext(raw);
 if(busy||!review||review.plan.bundle!==bundleUrl(raw)||review.fingerprint!==fingerprint||JSON.stringify(review.settings)!==JSON.stringify(settings))throw Error('Base plan changed during audit.');
 if(missingVariantPlan(review.plan,audit))return integrateMissingVariants(raw,audit,true,publish);
 const sevenZip=requireSevenZip();
 busy=true;sendState();try{
 const report=await planRecoveryDestinations(review.plan,audit.stagingDirectory,audit.extractionDirectory,record,{...settings,sevenZip,progress:r=>{notice='Revalidating '+r.filename;sendState();}});
 const result=await finalReviewTrial(report,audit,{...settings,progress:r=>{notice=`Comparing existing library: ${r.entries} entries, ${r.hashed} hashes`;sendState();}});
 notice=`Final review: ${result.libraryComparison.matches.length} library matches; ${result.dependencyCounts.unverified} unresolved slicer checks; no publication.`;return publish?await confirmPublication(report,result,review,settings):result;
 }finally{busy=false;sendState();}
}
async function confirmPublication(report,final,review,settings){
 const plan=await preparePublication(report,final,settings);
 const choice=await dialog.showMessageBox(dashboard,{type:'warning',buttons:['Cancel','Copy verified files'],defaultId:0,cancelId:0,message:'Publish verified files to permanent library?',detail:`${plan.bundlePath}\n${plan.rows.length} files; ${plan.bytesToCopy} bytes to copy.\nCoverage is NOT verified. This does not mark the bundle completed or update inventory. All staging remains intact. Existing differing files will not be overwritten.\n\n${plan.rows.map(r=>r.action+' — '+r.proposedPath).join('\n')}`});
 if(choice.response!==1)return {cancelled:true};
 const {record,settings:current,fingerprint}=savedContext(report.bundle),legacy=localInventory().records.get(report.bundle);
 if(reviewedPlan!==review||fingerprint!==review.fingerprint||JSON.stringify(current)!==JSON.stringify(settings))throw Error('Reviewed catalogue or settings changed.');
 assertSavedPlanEligibility(record,legacy,report.bundle);assertLegacyPresence(record,legacy);assertTrialStatus(record,legacy);assertLegacyReady(settings,report.bundle,legacy);
 const result=await publishVerified(plan,plan.approvalToken,{progress:r=>{notice='Publishing verified file: '+r.proposedPath;sendState();}});notice=`Publication verified: ${result.filesVerified} files; coverage still outstanding. Inventory unchanged.`;return result;
}
async function savePublicationRecord(){
 const settings=loadSettings();if(!settings||busy)throw Error('Storage settings and idle application required.');
 busy=true;sendState();try{
 const selected=await dialog.showOpenDialog(dashboard,{title:'Select completed publication journal',defaultPath:settings.downloadRoot,properties:['openFile'],filters:[{name:'Publication journal',extensions:['jsonl']}]});if(selected.canceled)return {cancelled:true};
 const receipt=selected.filePaths[0],evidence=await readPublicationJournal(receipt,settings),{record,fingerprint}=savedContext(evidence.plan.bundle);const legacy=localInventory().records.get(record.url);
 assertSavedPlanEligibility(record,legacy,record.url);assertLegacyPresence(record,legacy);assertTrialStatus(record,legacy);assertLegacyReady(settings,record.url,legacy);
 const expectedBundlePath=destination(settings.libraryRoot,{url:record.url,bundle:record.title,category:record.category,release_date:record.releaseDate,journey:record.journey});
 const choice=await dialog.showMessageBox(dashboard,{type:'question',buttons:['Cancel','Verify and record'],defaultId:0,cancelId:0,message:'Save permanent publication record?',detail:`${expectedBundlePath}\n${evidence.result.filesVerified} files will be rehashed. Save a durable management record only; legacy inventory, coverage and staging remain unchanged.`});if(choice.response!==1)return {cancelled:true};
 if(JSON.stringify(loadSettings())!==JSON.stringify(settings)||savedContext(record.url).fingerprint!==fingerprint)throw Error('Settings or catalogue changed.');assertLegacyReady(settings,record.url,localInventory().records.get(record.url));
 const result=await recordPublication(receipt,{...settings,expectedBundlePath,catalogue:record,expectedJournalSHA256:evidence.journalSHA256,progress:r=>{notice='Rechecking permanent file: '+r.proposedPath;sendState();}});notice=`Management record verified: ${result.filesVerified} files. Coverage and legacy inventory unchanged.`;return result;
 }finally{busy=false;sendState();}
}
async function previewReconciliation(apply=false){
 const settings=loadSettings();if(!settings||busy)throw Error('Storage settings and idle application required.');busy=true;sendState();try{
 const selected=await dialog.showOpenDialog(dashboard,{title:'Select permanent publication record',defaultPath:join(settings.libraryRoot,'Loot Studios','_Management','Desktop Manager','Publication Records'),properties:['openFile'],filters:[{name:'Publication record',extensions:['json']}]});if(selected.canceled)return {cancelled:true};
 const path=selected.filePaths[0],match=/^([a-z0-9-]+)-publication-[a-f0-9-]{36}\.json$/.exec(basename(path));if(!match)throw Error('Select a permanent publication record.');
 const {record,fingerprint}=savedContext('https://app.lootstudios.com/bundle/'+match[1]+'/');const expectedBundlePath=destination(settings.libraryRoot,{url:record.url,bundle:record.title,category:record.category,release_date:record.releaseDate,journey:record.journey});
 const report=await previewManagementReconciliation(path,{...settings,expectedBundlePath,catalogue:record,progress:r=>{notice='Reconciliation: verifying '+r.proposedPath;sendState();}},record);
 if(JSON.stringify(loadSettings())!==JSON.stringify(settings)||savedContext(record.url).fingerprint!==fingerprint)throw Error('Settings or catalogue changed.');if(!apply){notice='Reconciliation preview prepared; no management files modified.';return report;}
 const choice=await dialog.showMessageBox(dashboard,{type:'warning',buttons:['Cancel','Apply management updates'],defaultId:0,cancelId:0,message:'Apply partial-completion management updates?',detail:`${record.title}\n${report.filesVerified} verified files. Inventory and queue: pending → partially-completed. Add recovery entry and desktop manifest. Backups retained. Do not run legacy PowerShell scripts or another manager during this transaction. No cleanup or completion.\nApproval: ${report.previewSHA256}`});if(choice.response!==1)return {cancelled:true};
 if(JSON.stringify(loadSettings())!==JSON.stringify(settings)||savedContext(record.url).fingerprint!==fingerprint)throw Error('Settings or catalogue changed.');const result=await applyManagementReconciliation(path,{...settings,expectedBundlePath,catalogue:record},record,report.previewSHA256);reviewedPlan=null;notice='Management transaction verified; coverage and staging remain outstanding.';return result;
 }finally{busy=false;sendState();}
}
async function previewCleanup(mode='preview'){
 const settings=loadSettings();if(!settings||busy)throw Error('Storage settings and idle application required.');busy=true;sendState();try{
 const selected=await dialog.showOpenDialog(dashboard,{title:'Select reconciled publication record',defaultPath:join(settings.libraryRoot,'Loot Studios','_Management','Desktop Manager','Publication Records'),properties:['openFile'],filters:[{name:'Publication record',extensions:['json']}]});if(selected.canceled)return {cancelled:true};
 const path=selected.filePaths[0],match=/^([a-z0-9-]+)-publication-[a-f0-9-]{36}\.json$/.exec(basename(path));if(!match)throw Error('Select a permanent publication record.');
 const {record,fingerprint}=savedContext('https://app.lootstudios.com/bundle/'+match[1]+'/');const expectedBundlePath=destination(settings.libraryRoot,{url:record.url,bundle:record.title,category:record.category,release_date:record.releaseDate,journey:record.journey});
 const sevenZip=requireSevenZip();const options={...settings,expectedBundlePath:legacyQueueEvidence(settings).inv.bundles.find(r=>bundleUrl(r.url)===record.url)?.bundle_path??expectedBundlePath,catalogue:record,sevenZip,progress:r=>{notice='Cleanup: '+(r.member??r.path??r.proposedPath);sendState();}};
 if(mode==='baseline'){const result=await permanentRecoveryBaseline(path,options);notice='Permanent recovery baseline verified without staged content.';return result;}
 if(mode==='apply'){
  const prior=await existingCleanupExecution(path,options);if(!prior&&(!existsSync(sevenZip)||!statSync(sevenZip).isFile()))throw Error('7-Zip is required for cleanup archive verification.');
  const prepared=prior??await prepareCleanupExecution(path,options),summary=prior??prepared.preview;
  const choice=await dialog.showMessageBox(dashboard,{type:'warning',buttons:['Cancel',prior?'Resume / verify cleanup':'Delete verified temporary files'],defaultId:0,cancelId:0,message:prior?'Resume or verify recorded cleanup?':'Delete only verified redundant staging files?',detail:`${record.title}\n${summary.candidateFiles} files, ${summary.candidateBytes} bytes. Permanent library and management evidence retained. Bundle remains partially completed; future recovery uses permanent provenance, not deleted files. Full recovery downloads will be added later. Do not run another manager or legacy scripts concurrently.\nApproval: ${prepared.approvalToken}`});if(choice.response!==1)return {cancelled:true};
  if(JSON.stringify(loadSettings())!==JSON.stringify(settings)||savedContext(record.url).fingerprint!==fingerprint)throw Error('Settings or catalogue changed.');const result=await applyCleanupExecution(path,options,prepared.approvalToken);notice='Verified temporary content cleanup finished; permanent records retained.';return result;
 }
 if(!existsSync(sevenZip)||!statSync(sevenZip).isFile())throw Error('7-Zip is required for cleanup archive verification.');
 const result=await previewStagingCleanup(path,options);
 if(JSON.stringify(loadSettings())!==JSON.stringify(settings)||savedContext(record.url).fingerprint!==fingerprint)throw Error('Settings or catalogue changed.');notice='Cleanup preview verified; no files deleted.';return result;
 }finally{busy=false;sendState();}
}
async function changeBundleExclusion(raw,exclude){
 const settings=loadSettings(),url=bundleUrl(raw);if(!settings||busy||activeBatch||typeof exclude!=='boolean')throw Error('Idle application and saved storage settings required.');
 const queue=previewRoutineQueue(),row=queue.rows.find(r=>r.url===url);if(row?.state!==(exclude?'ready':'excluded'))throw Error('Only pending bundles can be excluded or excluded bundles included.');
 busy=true;sendState();try{
 const snapshot=loadSnapshot(settingsDirectory(),settings.libraryRoot),options={exclusionAction:{url,exclude}};
 const p=await prepareDestinationTransaction(snapshot,settings,options);
 const choice=await dialog.showMessageBox(dashboard,{type:'question',buttons:['Cancel',exclude?'Exclude':'Include'],defaultId:0,cancelId:0,message:(exclude?'Exclude ':'Include ')+row.title+'?',detail:exclude?'Remove this bundle from the local processing queue. Existing files and staging are retained.':'Restore this bundle to the pending queue after verifying its destination. No downloads or directory moves. Close other library managers and legacy scripts first.'});if(choice.response!==1)return {cancelled:true};
 if(JSON.stringify(loadSettings())!==JSON.stringify(settings)||snapshotFingerprint(loadSnapshot(settingsDirectory(),settings.libraryRoot))!==snapshotFingerprint(snapshot))throw Error('Settings or catalogue changed.');
 const result=await applyDestinationTransaction(snapshot,settings,p.previewSHA256,options);reviewedPlan=null;notice=row.title+(exclude?' excluded.':' included in pending queue.');return {status:exclude?'excluded':'pending',transactionVerified:result.transactionVerified};
 }finally{busy=false;sendState();}
}
async function destinationReconciliation(apply=false,resume=false){
 const settings=loadSettings();if(!settings||busy)throw Error('Storage settings and idle application required.');busy=true;sendState();try{
 const snapshot=loadSnapshot(settingsDirectory(),settings.libraryRoot);if(!snapshot)throw Error('Saved catalogue required.');const active=existsSync(activeTransactionPath(settings.libraryRoot));if(!resume&&active)throw Error('Resume the active management transaction first.');if(resume&&!existsSync(join(activeTransactionPath(settings.libraryRoot),'destination-ready.json')))throw Error('No prepared destination transaction; use the appropriate management recovery action.');
 const report=resume?null:await prepareDestinationTransaction(snapshot,settings);if(!apply)return report;if(report&&!report.changes.length)throw Error('No eligible destination changes.');
 const choice=await dialog.showMessageBox(dashboard,{type:'warning',buttons:['Cancel',resume?'Resume destination transaction':'Apply metadata updates'],defaultId:0,cancelId:0,message:resume?'Resume interrupted metadata transaction?':'Apply pending destination metadata updates?',detail:resume?'Only exact before/after document hashes accepted. No directory moves or downloads. Close legacy scripts first.':`${report.changes.length} pending entries. No existing directories or manifests will be moved. Backups retained. Close legacy scripts first.\n${report.changes.map(c=>c.title+': '+c.after+(c.categoryAfter?' (category: '+c.categoryAfter+')':'')).join('\n')}\nApproval: ${report.previewSHA256}`});if(choice.response!==1)return {cancelled:true};
 if(JSON.stringify(loadSettings())!==JSON.stringify(settings)||JSON.stringify(loadSnapshot(settingsDirectory(),settings.libraryRoot))!==JSON.stringify(snapshot))throw Error('Settings or catalogue changed.');const result=resume?await resumeDestinationTransaction(snapshot,settings):await applyDestinationTransaction(snapshot,settings,report.previewSHA256);reviewedPlan=null;notice='Destination management transaction verified; no directories moved.';return result;
 }finally{busy=false;sendState();}
}
async function resumeReconciliation(){
 const settings=loadSettings();if(!settings||busy)throw Error('Storage settings and idle application required.');busy=true;sendState();try{
 if(existsSync(join(activeTransactionPath(settings.libraryRoot),'catalogue-ready.json'))){const result=await resumeCatalogueEnrollment(settings.libraryRoot);notice='Catalogue management transaction recovered. Scan for new bundles to refresh the saved catalogue.';return result;}
 if(existsSync(join(activeTransactionPath(settings.libraryRoot),'supersession-ready.json'))){const choice=await dialog.showMessageBox(dashboard,{type:'warning',buttons:['Cancel','Resume transaction'],defaultId:0,cancelId:0,message:'Resume interrupted standalone supersession?',detail:'Replacement files and management hashes are rechecked before redundant files are removed.'});if(choice.response!==1)return {cancelled:true};const result=await resumeSupersessionTransaction(settings.libraryRoot);notifySupersession(result);return result;}
 const d=await readActiveTransaction(settings.libraryRoot),{record,fingerprint}=savedContext(d.bundle),expectedBundlePath=destination(settings.libraryRoot,{url:record.url,bundle:record.title,category:record.category,release_date:record.releaseDate,journey:record.journey});
 const choice=await dialog.showMessageBox(dashboard,{type:'warning',buttons:['Cancel','Resume transaction'],defaultId:0,cancelId:0,message:'Resume interrupted management transaction?',detail:`${record.title}\nOnly exact before or after hashes are accepted. Backups are retained. Close legacy scripts first. No staging cleanup.`});if(choice.response!==1)return {cancelled:true};
 if(JSON.stringify(loadSettings())!==JSON.stringify(settings)||savedContext(record.url).fingerprint!==fingerprint)throw Error('Settings or catalogue changed.');const result=await resumeManagementReconciliation({...settings,expectedBundlePath,catalogue:record},record);reviewedPlan=null;notice='Management transaction recovered and verified.';return result;
 }finally{busy=false;sendState();}
}
async function runNextRoutine(url,token,finish=false,automatic=false){
 if(automatic&&(!activeBatch||activeBatch.stopped))throw Error('Queue stopped.');
 if(automatic){if(browser&&!browser.isDestroyed()&&browser.webContents.getURL()!==SUPPLIER_HOME){busy=true;try{await navigate(browser,SUPPLIER_HOME);}finally{busy=false;void checkAuth();}}await awaitRoutineConnection({state:()=>({auth,busy,quitting:quitting||activeBatch?.stopped}),probe:checkAuth,wait:delay});}
 const plan=await prepareNextRoutinePlan(url,token,automatic),review=reviewedPlan;
 // Returning to My Loots starts a fresh asynchronous authentication probe.
 // Do not enter the next supplier operation until that probe confirms login.
 notice='Waiting for supplier session verification after plan generation.';sendState();
 try {
  await awaitRoutineConnection({state:()=>({auth,busy,quitting:quitting||automatic&&activeBatch?.stopped}),probe:checkAuth,wait:delay});
  if(reviewedPlan!==review||!review||review.plan!==plan||review.routineQueueToken!==token)throw Error('Reviewed plan invalidated during session verification.');
  assertSelection(previewRoutineQueue(),token,url,automatic);
 }catch(e){if(reviewedPlan===review)reviewedPlan=null;throw e;}
 return downloadTrial(url,null,true,finish,automatic);
}
async function downloadTrial(raw,missing=null,routine=false,finish=false,automatic=false){
 const url=bundleUrl(raw),review=reviewedPlan,settings=loadSettings();
 if(!review||review.plan.bundle!==url||!settings||JSON.stringify(settings)!==JSON.stringify(review.settings))throw new Error('Generate a fresh download plan for this bundle first.');
 const {record,fingerprint}=savedContext(url),legacy=localInventory().records.get(url);
 if(fingerprint!==review.fingerprint)throw new Error('Saved catalogue changed. Review a new plan.');
 assertSavedPlanEligibility(record,legacy,url);assertLegacyPresence(record,legacy);if(activeBatch?.routineReplay?.bundle!==url)assertTrialStatus(record,legacy);assertLegacyReady(settings,url,legacy);if(legacy)assertRoutineReady(reviewAwareQueue(loadSnapshot(settingsDirectory(),settings.libraryRoot),settings,legacyQueueEvidence(settings)),url);
 if(routine&&(!review.routineQueueToken||missing))throw Error('Routine run requires the approved next queue selection.');
 const sevenZip=requireSevenZip();
 if(!existsSync(sevenZip)||!statSync(sevenZip).isFile())throw new Error('Bundled archive tool is unavailable. Reinstall STL Library Manager.');
 if(!existsSync(settings.downloadRoot)||!statSync(settings.downloadRoot).isDirectory())throw new Error('Choose an existing temporary download folder in Settings.');
 return withSupplier(async b=>{b.hide();notice='Refreshing download plan before trial.';sendState();await navigate(b,url);let data,fresh;
 const guardPlan=()=>{if(quitting||automatic&&(!activeBatch||activeBatch.stopped)||reviewedPlan!==review||JSON.stringify(loadSettings())!==JSON.stringify(settings)||snapshotFingerprint(loadSnapshot(settingsDirectory(),settings.libraryRoot))!==review.fingerprint||existsSync(activeTransactionPath(settings.libraryRoot)))throw Error('Session, queue, settings or management transaction changed.');if(review.routineQueueToken)assertSelection(reviewAwareQueue(loadSnapshot(settingsDirectory(),settings.libraryRoot),settings,legacyQueueEvidence(settings)),review.routineQueueToken,url,review.explicitSelection);};
 if(routine&&automatic&&!missing){
  const refreshed=await refreshRoutinePlan(url,review.plan,{read:()=>evalPage(b,planScript(url)),reload:()=>navigate(b,url),pause:delay,guard:guardPlan});guardPlan();fresh=refreshed.fresh;data=refreshed.raw;review.plan=fresh.plan;
  if(refreshed.changed){notice='Supplier plan refreshed automatically; checking compatible staged downloads.';sendState();}
 }else{
  for(let i=0;i<12;i++){data=await evalPage(b,planScript(url));if(!data?.error||data.error!=='Bundle viewer metadata not available yet.')break;await delay(800);}
  if(!data||data.error)throw new Error(data?.error||'Bundle evidence unavailable.');fresh=privatePlan(data,url);
  if(JSON.stringify(fresh.plan)!==JSON.stringify(review.plan))throw new Error('Supplier download plan changed. Generate and review a new plan.');
 }
 if(missing){const target=missingVariantPlan(fresh.plan,missing.audit);if(!target||JSON.stringify(target)!==JSON.stringify(missing.target))throw Error('Recovery selection changed.');if(target.rows.some(r=>r.selection==='selected'&&!fresh.urls.has(r.id)))throw Error('Missing approved delivery URL for recovery candidate.');fresh.plan=target;}
 const phaseTiming=[{stage:'staging-discovery',at:new Date().toISOString()}],archiveValidationCache=new Map();
 const matches=await findRecoveryTrials(settings.downloadRoot,settings.libraryRoot,fresh.plan);
 if(matches.length>8)throw new Error('Too many matching staging trials. Review temporary folders before recovery.');
 const replay=activeBatch?.routineReplay??null;const expectedBundlePath=replay?.bundlePath??(finish?destination(settings.libraryRoot,{url:record.url,bundle:record.title,category:record.category,release_date:record.releaseDate,journey:record.journey}):null);
 const automaticCompletionNotice=finish?`\nThis run also authorises automatic publication to ${expectedBundlePath}, inventory/manifest/recovery updates with backups, and deletion of verified redundant staging content only. No further routine write or cleanup prompts. Unresolved content stays in recovery; conflicts or failed checks stop processing. Close legacy scripts and other library managers before continuing.`:'';
 let recovery=null;
 if(automatic){if(!activeBatch||activeBatch.stopped)throw Error('Queue stopped.');recovery=chooseAutomaticTrial(matches);if(!recovery&&routine&&!missing){guardPlan();recovery=await seedRoutineTrial(fresh.plan,{...settings,sevenZip,archiveValidationCache,guard:guardPlan,progress:r=>{notice='Revalidating retained delivery: '+r.filename;sendState();}});guardPlan();if(recovery){notice=`Reused ${recovery.verified} compatible staged deliveries; fetching remaining sources.`;sendState();}}}
 else if(matches.length){const choice=await dialog.showMessageBox(dashboard,{type:'question',buttons:['Cancel',...matches.map((m,i)=>`Reuse trial ${i+1} (${m.verified}/${m.selected})`)],defaultId:0,cancelId:0,message:missing?'Reuse missing-variant recovery trial?':'Reuse existing staged downloads?',detail:matches.map((m,i)=>`${i+1}. ${m.directory} — ${m.verified}/${m.selected} previously verified${m.legacy?' (older report; confirm this belongs to the selected library)':''}`).join('\n')+(routine?'\nAfter transfers, automatically extract and review this bundle only. '+(finish?automaticCompletionNotice:'No publication or cleanup.'):'')+'\nAll recorded files will be checked again. Incomplete files with verified resume metadata can resume; others are retained and restarted.'+(finish?'':' No permanent library changes.')});if(choice.response===0)return {cancelled:true};recovery=matches[choice.response-1];if(!recovery)throw new Error('Invalid recovery selection.');}
 else {const confirmation=await dialog.showMessageBox(dashboard,{type:'question',buttons:['Cancel',finish?'Process bundle':'Download to staging'],defaultId:0,cancelId:0,message:`Download ${fresh.plan.counts.selected} ${missing?'missing variant':'selected'} files for ${record.title}?`,detail:`Temporary folder: ${settings.downloadRoot}\nA new trial directory will be created. ${finish?'':'No model files will be organised or removed. '}${missing?'Only these audited fallback candidates will be transferred:\n'+fresh.plan.rows.filter(r=>r.selection==='selected').map(r=>r.filename).join('\n'):(routine?'After initial transfers, automatically extract and review this bundle only. Audited missing individual archives may be downloaded after separate approval. '+(finish?automaticCompletionNotice:'No publication, inventory changes or cleanup.')+'\n\nSelected files:\n'+fresh.plan.rows.filter(r=>r.selection==='selected').map(r=>r.filename).join('\n'):'Only the initial selected candidates will be transferred; bulk coverage remains unverified.')}`});if(confirmation.response!==1)return {cancelled:true};}
 let authorization=finish&&routine?Object.freeze({mode:automatic?'confirmed-queue-item':'confirmed-single-bundle',bundle:url,planHash:createHash('sha256').update(JSON.stringify(fresh.plan)).digest('hex'),libraryRoot:settings.libraryRoot,downloadRoot:settings.downloadRoot,bundlePath:expectedBundlePath}):null;
 if(quitting||snapshotFingerprint(loadSnapshot(settingsDirectory(),settings.libraryRoot))!==review.fingerprint||JSON.stringify(loadSettings())!==JSON.stringify(settings))throw new Error('Session or settings changed.');
 const currentLegacy=localInventory().records.get(url);assertLegacyPresence(record,currentLegacy);if(activeBatch?.routineReplay?.bundle!==url)assertTrialStatus(record,currentLegacy);assertLegacyReady(settings,url,currentLegacy);if(currentLegacy)assertRoutineReady(reviewAwareQueue(loadSnapshot(settingsDirectory(),settings.libraryRoot),settings,legacyQueueEvidence(settings)),url);if(review.routineQueueToken)assertSelection(reviewAwareQueue(loadSnapshot(settingsDirectory(),settings.libraryRoot),settings,legacyQueueEvidence(settings)),review.routineQueueToken,url,review.explicitSelection);if(automatic&&activeBatch?.stopped)throw Error('Queue stopped.');const dir=recovery?.directory??await createTrialDirectory(settings.downloadRoot,settings.libraryRoot);
 trialController=new AbortController();if(automatic&&activeBatch?.stopped)trialController.abort();try{phaseTiming.push({stage:'initial-transfer',at:new Date().toISOString()});const transferOptions={archiveValidationCache,deferReference404:routine,retryMissingReferences:!!replay,downloadRoot:settings.downloadRoot,libraryRoot:settings.libraryRoot,adopt:!!recovery,sevenZip,signal:trialController.signal,refreshDelivery:async row=>{notice='Refreshing expired delivery metadata: '+row.filename;sendState();await navigate(b,url);let latest;for(let i=0;i<12;i++){latest=await evalPage(b,planScript(url));if(!latest?.error||latest.error!=='Bundle viewer metadata not available yet.')break;await delay(800);}if(!latest||latest.error)throw new Error('Refresh unavailable.');const updated=privatePlan(latest,url);if(routine&&automatic&&!missing){guardPlan();return refreshRoutineDelivery(review.plan,updated,row.id);}if(JSON.stringify(updated.plan)!==JSON.stringify(review.plan))throw new Error('Plan changed.');return updated.urls.get(row.id);},browserFetcher:(url,init)=>supplierSession.fetch(url,{...init,credentials:'include'}),onFallback:row=>{notice='Trying authenticated browser-session transfer: '+row.filename;sendState();},progress:p=>{notice=`Downloading ${p.index}/${p.count}: ${p.filename} | ${(p.bytes/1048576).toFixed(1)} MiB${p.total?' / '+(p.total/1048576).toFixed(1)+' MiB':''} | ${(p.bytesPerSecond/1048576).toFixed(2)} MiB/s`;sendState();}};const report=await runRecoveryTrial(fresh,dir,transferOptions);phaseTiming.push({stage:'initial-transfer-finished',at:new Date().toISOString()});notice='Staging trial finished. No library publication.';
 if(missing){const result={schemaVersion:1,bundle:url,baseStagingDirectory:missing.audit.stagingDirectory,baseExtractionDirectory:missing.audit.extractionDirectory,basePlanHash:missing.audit.planHash,recoveryScope:fresh.plan.recoveryScope,transfers:report,inspection:null,coverageVerified:false,publicationPerformed:false};
 if(report.verified===report.selected&&!trialController.signal.aborted){notice='Inspecting recovered variant archives.';sendState();try{result.inspection=await inspectRecoveryTrial(fresh.plan,dir,{...settings,sevenZip,progress:r=>{notice='Inspecting recovered file: '+r.filename;sendState();}});}catch(e){result.inspectionError=e.message;}}
 notice='Missing variant recovery finished. Original staging preserved; no publication.';return result;}
 if(routine){
 const guard=()=>{if(quitting||automatic&&activeBatch?.stopped||JSON.stringify(loadSettings())!==JSON.stringify(settings)||snapshotFingerprint(loadSnapshot(settingsDirectory(),settings.libraryRoot))!==review.fingerprint||existsSync(activeTransactionPath(settings.libraryRoot)))throw Error('Session, settings or management transaction changed.');assertSelection(reviewAwareQueue(loadSnapshot(settingsDirectory(),settings.libraryRoot),settings,legacyQueueEvidence(settings)),review.routineQueueToken,url,review.explicitSelection);};
 const {createPlanningFingerprintCache}=await import('../src/planning-fingerprint-cache.mjs');const planningCache=createPlanningFingerprintCache();const {inspectExistingPath}=await import('../src/coverage-audit.mjs');
 const options={...settings,sevenZip,deferReference404:true,allowPartial:automatic&&finish,signal:trialController.signal,archiveValidationCache,inspectionCache:new Map(),reuseRetainedExtractions:!!replay,planningFingerprint:planningCache.verify,inspect:(root,parts,row)=>inspectExistingPath(root,parts,row,{readFingerprint:planningCache.verify}),catalogue:record,classificationDecisions:loadReusableClassificationDecisions(settingsDirectory(),url,settings.libraryRoot),legacyInventory:legacyQueueEvidence(settings).inv,resolveOverlap:(dest,final)=>resolveSupersessionReview(dest,final,record,{...settings,supplierPlan:fresh.plan,legacyInventory:legacyQueueEvidence(settings).inv}),progress:r=>{notice=r.member?'Extracting '+r.member:r.filename?'Verifying '+r.filename:`Comparing existing library: ${r.entries??0} entries`;sendState();}};
 let revalidateResolvedBase;
 let comparedCandidateIds=new Set(),comparisonMembers=[],comparisonChecks=[];
 const result=await runRoutineReview(fresh.plan,report,{allowPartial:automatic&&finish,signal:trialController.signal,guard,findExtractions:dir=>findExtractionReports(fresh.plan,dir,options),extract:dir=>extractRecoveryTrial(fresh.plan,dir,options),prepare:(dir,extraction)=>prepareRoutineReview(fresh.plan,dir,extraction,record,options),review:(dest,audit)=>finalReviewTrial(dest,audit,options),compare:automatic&&finish?async(prepared,boundary)=>{
 const scope=classificationComparisonScope(fresh.plan,prepared.destinations,{maxCandidates:128});
 if(scope.status==='no-additional-candidates'){
  await boundary('comparison-existing-members');const resolved=await resolveComparison(fresh.plan,prepared.destinations,scope,null,null,record,options);
  revalidateResolvedBase=async base=>{const {planFileDestinations}=await import('../src/file-destinations.mjs');const original=planFileDestinations(base,record);await boundary('comparison-revalidation');const again=await resolveComparison(fresh.plan,original,scope,null,null,record,options);if(JSON.stringify(again.resolution)!==JSON.stringify(resolved.resolution))throw Error('Comparison resolution changed during recovery integration.');return again.destinations;};
  return {evidence:{status:'existing-members-compared',scope,classificationChanged:resolved.resolution.classificationChanged,comparison:resolved.comparison,resolution:resolved.resolution},prepared:{destinations:resolved.destinations,audit:resolved.audit}};
 }
 if(scope.status!=='ready')return {status:scope.status,scope,classificationChanged:false};
 const target=classificationComparisonPlan(fresh.plan,scope);
 comparedCandidateIds=new Set(scope.candidateIds);
 const evidence={status:'comparison-planned',scope,classificationChanged:false,comparisonPlanHash:createHash('sha256').update(JSON.stringify(target)).digest('hex')};
 if(target.rows.some(r=>r.selection==='selected'&&!fresh.urls.has(r.id)))return {...evidence,blocked:true,error:'Missing approved comparison delivery URL.'};
 const prior=await findRecoveryTrials(settings.downloadRoot,settings.libraryRoot,target);
 if(prior.length>1||prior.some(m=>m.legacy))return {...evidence,blocked:true,error:'Ambiguous comparison staging trial; select manually.'};
 await boundary('comparison-transfer');const child=prior[0]?.directory??await createTrialDirectory(settings.downloadRoot,settings.libraryRoot);
 evidence.stagingDirectory=child;
 const transfer=await runRecoveryTrial({...fresh,plan:target},child,{...transferOptions,adopt:prior.length===1,deferReference404:false});
 evidence.transfers=transfer;
 if(transfer.verified!==scope.candidateIds.length||transfer.failed!==0||transfer.notAttempted!==0)return {...evidence,status:'transfer-incomplete',blocked:true,error:'One or more comparison archives could not be verified.'};
 await boundary('comparison-extraction');const dirs=await findExtractionReports(target,child,options);
 if(dirs.length>1)return {...evidence,blocked:true,error:'Multiple comparison extractions; select manually.'};
 const extraction=dirs.length?{extractionDirectory:dirs[0].directory,reused:true}:await extractRecoveryTrial(target,child,options);
 evidence.extractionDirectory=extraction.extractionDirectory;
 await boundary('comparison-member-verification');const checked=await classifyRecoveryTrial(target,child,extraction.extractionDirectory,options);
 comparisonMembers=checked.results;comparisonChecks.push(checked);
 await boundary('comparison-analysis');const resolved=await resolveComparison(fresh.plan,prepared.destinations,scope,target,checked,record,options);
 // The second pass in recovery integration must not revert to unresolved
 // classifications. Revalidate the separate trial from disk, then regenerate
 // the same evidence against the freshly verified base extraction.
 revalidateResolvedBase=async base=>{
  const {planFileDestinations}=await import('../src/file-destinations.mjs');
  const original=planFileDestinations(base,record);await boundary('comparison-revalidation');
  const rechecked=await classifyRecoveryTrial(target,child,extraction.extractionDirectory,options);
  const again=await resolveComparison(fresh.plan,original,scope,target,rechecked,record,options);
  if(JSON.stringify(again.resolution)!==JSON.stringify(resolved.resolution))throw Error('Comparison resolution changed during recovery integration.');
  return again.destinations;
 };
 return {evidence:{...evidence,status:'comparison-verified',classificationChanged:resolved.resolution.classificationChanged,comparison:resolved.comparison,resolution:resolved.resolution},prepared:{destinations:resolved.destinations,audit:resolved.audit}};
 }:undefined,recover:async(prepared,boundary)=>{
 const deferCandidateIds=automatic&&finish?prepared.audit.coverage.fallbackCandidates.filter(id=>comparedCandidateIds.has(id)):[];
 const target=missingVariantPlan(fresh.plan,prepared.audit,{allowSelectedMissing:automatic&&finish,deferCandidateIds});if(!target){if(automatic)return {evidence:{status:deferCandidateIds.length?'comparison-reuse-required':'selected-delivery-recovery-required',existingComparisonCandidates:deferCandidateIds}};throw Error('Missing-variant audit changed.');}
 // Do not abandon unrelated recovery just because another candidate has
 // already been attempted in a separate comparison trial. The deferred
 // candidates retain their outstanding coverage and comparison evidence.
 if(target.rows.some(r=>r.selection==='selected'&&!fresh.urls.has(r.id)))throw Error('Missing approved delivery URL for fallback.');
 const candidates=target.rows.filter(r=>r.selection==='selected');
 const prior=await findRecoveryTrials(settings.downloadRoot,settings.libraryRoot,target);
 if(prior.length>1||prior.some(m=>m.legacy))return {evidence:{status:'manual-recovery-selection-required',candidateIds:target.recoveryScope.candidateIds}};
 const choice=automatic?{response:1}:await dialog.showMessageBox(dashboard,{type:'question',buttons:['Cancel recovery',prior.length?'Reuse verified recovery trial':'Download missing variants'],defaultId:0,cancelId:0,message:`Recover ${candidates.length} missing individual archive(s)?`,detail:candidates.map(r=>r.filename).join('\n')+(prior.length?'\nReuse '+prior[0].directory:'')+'\nOnly audited missing variants.'+(finish?' The previously authorised routine finalization will follow if all checks pass.':' No publication or cleanup.')});
 if(choice.response!==1)return {evidence:{status:'cancelled',candidateIds:target.recoveryScope.candidateIds}};
 await boundary('recovery-transfer');const child=prior[0]?.directory??await createTrialDirectory(settings.downloadRoot,settings.libraryRoot);
 const recoveredTransfer=await runRecoveryTrial({...fresh,plan:target},child,{...transferOptions,adopt:prior.length===1});
 const evidence={status:'transfer-incomplete',candidateIds:target.recoveryScope.candidateIds,transfers:recoveredTransfer};
 if(recoveredTransfer.notAttempted!==0||(!automatic||!recoveredTransfer.verified)&&(recoveredTransfer.verified!==candidates.length||recoveredTransfer.failed!==0))return {evidence};
 await boundary('recovery-extraction');const dirs=await findExtractionReports(target,child,options);
 if(dirs.length>1)return {evidence:{...evidence,status:'manual-extraction-selection-required'}};
 const extraction=dirs.length?{extractionDirectory:dirs[0].directory,reused:true}:await extractRecoveryTrial(target,child,options);
 await boundary('recovery-integration');const integrated=await integrateRecoveryTrials(fresh.plan,prepared.audit,dir,prepared.destinations.extractionDirectory,target,child,extraction.extractionDirectory,record,{...options,resolveBase:revalidateResolvedBase,deferCandidateIds});
 return {evidence:{...evidence,status:'integrated',extractionDirectory:extraction.extractionDirectory,recoveredFiles:integrated.recoveredFiles},integrated};
 },progress:stage=>{notice='Routine processing: '+stage;sendState();}});
 if(finish){
 phaseTiming.push({stage:'review-returned',at:new Date().toISOString()});
 result.supplementaryObservation=supplementaryObservation(data,fresh.plan);
 // Apply the final single-model policy only after all variants and identities
 // have been reviewed. Preserve the original bundle path in the approval.
 if(!replay&&result.stage==='review-complete'&&result.destinations?.reviewCount===0&&!result.finalReview?.coverage?.fallbackCandidates?.length&&(!automatic||routineCoverage(fresh.plan,result.destinations,result.finalReview,result.supplementaryObservation).complete)){
  try{guard();const flattened=singleModelLayout(fresh.plan,result.destinations,record);
   if(flattened.layout){await verifyNewLayout(settings.libraryRoot,record,flattened,legacyQueueEvidence(settings).inv);result.destinations=flattened;result.audit=await auditFileDestinations(fresh.plan,flattened,record,options);result.finalReview=await finalReviewTrial(flattened,result.audit,options);if(authorization)authorization=Object.freeze({...authorization,bundlePath:flattened.bundlePath});}
  }catch(e){result.stage='layout-review';result.status='held';result.error=e.message;}
 }
 // Bulk-first catalogue verification; compare only unresolved archive scopes.
 // Reuse verified targeted comparisons, and retain any previous diagnostic trials.
 if(automatic&&result.stage==='review-complete'){
  try{guard();const original=result.destinations,originalReview=result.finalReview;
   // Keep original evidence for the in-app resolver; only safe rows are authorised.
   result.fullDestinations=original;result.fullFinalReview=originalReview;
   const subset=safeRoutineSubset(original,originalReview,{audit:result.audit,retainAll:original.reviewCount>0||originalReview.coverage.fallbackCandidates.length>0||report.results.some(r=>r.status==='failed'&&!r.referenceNotFound)});
   if(subset){
    result.destinations=subset;result.audit=await auditFileDestinations(fresh.plan,subset,record,options);result.finalReview=await finalReviewTrial(subset,result.audit,options);
    const completion=routineCoverage(fresh.plan,{...original,results:[...subset.results,...subset.withheld.map(r=>({...r,destinationStatus:'review'}))],planned:subset.planned},result.finalReview,result.supplementaryObservation);
    if(!completion.complete||completion.optionalRecovery.some(r=>r.originalPath))subset.retainedComparisonScopes=[...new Set([...subset.retainedComparisonScopes,...original.results.map(r=>r.sourceExtractionDirectory??original.extractionDirectory)])];
    result.finalReview.completion=completion;
    result.reviewReasons=[...new Set([...completion.reasons,...completion.missingContent.map(x=>x.originalPath?x.originalPath+': '+x.reason:x.filename?x.filename+': '+x.reason:x.reason),...completion.optionalRecovery.map(x=>x.originalPath?x.originalPath+': '+x.reason:x.filename?x.filename+': '+x.reason:x.reason)])];
   }
  }catch(e){result.status='held';result.stage='partial-publication-preview';result.error=e.message;}
 }
 const {archiveValidationCache:discardArchiveCache,inspectionCache,planningFingerprint,inspect,reuseRetainedExtractions,...verifiedOptions}=options;
 const commitOptions={...verifiedOptions,catalogue:record,expectedBundlePath:result.destinations?.bundlePath??expectedBundlePath,progress:r=>{notice='Routine verification: '+(r.member??r.proposedPath??r.path??r.filename??'');sendState();}};
 const guardRecordedStep=()=>{if(quitting||trialController.signal.aborted||automatic&&activeBatch?.stopped||JSON.stringify(loadSettings())!==JSON.stringify(settings)||snapshotFingerprint(loadSnapshot(settingsDirectory(),settings.libraryRoot))!==review.fingerprint||existsSync(activeTransactionPath(settings.libraryRoot)))throw Error('Session, settings or transaction changed.');};
 const guardRecorded=()=>{guardRecordedStep();const current=reviewAwareQueue(loadSnapshot(settingsDirectory(),settings.libraryRoot),settings,legacyQueueEvidence(settings));const state=current.rows.find(r=>r.url===url)?.state;const entry=legacyQueueEvidence(settings).inv.bundles.find(r=>bundleUrl(r.url)===url);if(!['recovery','completed'].includes(state)&&!(state==='held'&&entry?.desktop_coverage_review_required===true&&entry.desktop_publication_record))throw Error('Bundle is not committed in management records.');};
 phaseTiming.push({stage:'commit-start',at:new Date().toISOString()});
 const completed=await finishRoutineReview(result,{signal:trialController.signal,guardPending:guard,guardRecorded,progress:stage=>{notice='Routine processing: '+stage;sendState();},
 prepare:async(d,f)=>{const p=await preparePublication(d,f,{...commitOptions,supplierPlan:fresh.plan});return replay?prepareRoutineSuccessor(p,replay,commitOptions):p;},
 authorization,
 publish:p=>publishVerified(p,p.approvalToken,commitOptions),
 record:async p=>{const journal=await readPublicationJournal(p.receiptPath,commitOptions);return recordPublication(p.receiptPath,{...commitOptions,expectedJournalSHA256:journal.journalSHA256});},
 previewManagement:m=>previewManagementReconciliation(m.recordPath,commitOptions,record),
 applyManagement:(m,p)=>applyManagementReconciliation(m.recordPath,commitOptions,record,p.previewSHA256),
 prepareCleanup:m=>prepareCleanupExecution(m.recordPath,commitOptions),
 applyCleanup:(m,p)=>applyCleanupExecution(m.recordPath,commitOptions,p.approvalToken)});
 phaseTiming.push({stage:'commit-finished',at:new Date().toISOString()});
 if(completed.bundleCompleted&&completed.cleanupPerformed&&!trialController.signal.aborted){phaseTiming.push({stage:'diagnostic-cleanup-start',at:new Date().toISOString()});completed.diagnosticCleanup=await cleanupCompletedDiagnostics(completed.managementRecord.recordPath,fresh.plan,{...commitOptions,guardStep:guardRecordedStep},guardRecorded,trialController.signal);phaseTiming.push({stage:'diagnostic-cleanup-finished',at:new Date().toISOString()});try{guardRecorded();completed.supersessions=await supersedeCompletedBundle(settings,url,result.fullFinalReview??result.finalReview);}catch(e){completed.supersessionError=updateError(e);notice='Supersession review: '+completed.supersessionError;sendState();if(existsSync(activeTransactionPath(settings.libraryRoot))){completed.status='needs-review';completed.error='Supersession transaction interrupted; resume it in Review.';}}}
 phaseTiming.push({stage:'routine-return',at:new Date().toISOString()});completed.phaseTiming=phaseTiming;completed.planningReuse={...planningCache.statistics};notice=`Routine run ${completed.status} (${completed.stage}); coverage ${completed.coverageVerified?'verified':'unverified'}.`;return completed;
 }
 notice=`Routine run ${result.status}; no permanent library or management changes.`;return result;
 }
 return report;}catch{throw new Error('Trial interrupted or report write failed. Inspect the staging directory: '+dir);}finally{trialController=null;reviewedPlan=null;}
 });
}
async function processQueue(limit,selected=null,routineReplay=null){
 if(activeBatch||busy)throw Error('Another operation is active.');
 const settings=loadSettings(),retryUrl=selected===null?null:bundleUrl(selected),initial=previewRoutineQueue(retryUrl,routineReplay);
 if(auth!=='connected')throw Error('Connect Loot Studios first.');
 const targets=queueTargets(initial,limit,selected===null?null:bundleUrl(selected));
 if(!targets.length)return {schemaVersion:1,status:'finished',requested:0,attempted:0,recordedRecovery:0,needsReview:0,results:[]};
 const scope=JSON.stringify(settings),snapshotHash=snapshotFingerprint(loadSnapshot(settingsDirectory(),settings.libraryRoot));
 const batch={stopped:false,paused:false,index:0,total:targets.length,title:'',retryUrl,routineReplay};activeBatch=batch;
 const runId=randomUUID(),runDir=join(settingsDirectory(),'Queue Runs',runId);
 try{
  mkdirSync(runDir,{recursive:true});
  writeFileSync(join(runDir,'started.json'),JSON.stringify({schemaVersion:1,runId,settings,targets:targets.map(({url,title})=>({url,title}))},null,2),{flag:'wx'});
  const result=await runQueue(targets,{fresh:()=>{if(JSON.stringify(loadSettings())!==scope||snapshotFingerprint(loadSnapshot(settingsDirectory(),settings.libraryRoot))!==snapshotHash)throw Error('Settings or saved catalogue changed during queue run.');return previewRoutineQueue();},
   process:async(row,token)=>{const startedAt=new Date().toISOString(),start=Date.now();const report=await runNextRoutine(row.url,token,true,true);return {...report,queueTiming:{startedAt,finishedAt:new Date().toISOString(),elapsedMs:Date.now()-start,...(routineReplay?.baselineVerificationMs!=null?{initialPermanentBaselineMs:routineReplay.baselineVerificationMs}:{})}};},
   waitBoundary:async()=>{while(batch.paused&&!batch.stopped&&!quitting)await delay(250);},stopped:()=>batch.stopped||quitting,
   progress:p=>{Object.assign(batch,p);notice=`Queue ${p.index}/${p.total}: ${p.title}`;sendState();},
   checkpoint:(entry,report)=>{const path=join(runDir,`${String(batch.index).padStart(4,'0')}-${randomUUID()}.json`);writeFileSync(path,JSON.stringify({entry,report:report??null},null,2),{flag:'wx'});writeReviewCheckpoint(runDir,entry,path);try{if(dashboard&&!dashboard.isDestroyed()&&!dashboard.webContents.isDestroyed())dashboard.webContents.send('catalogue:queue-changed',{rows:classificationRows(),summary:currentSnapshot()});}catch{/* receipt remains authoritative; refresh after batch */}return path;}});
  const receipt={...result,runId,runDirectory:runDir};writeFileSync(join(runDir,'finished.json'),JSON.stringify(receipt,null,2),{flag:'wx'});notice=`Queue ${result.status}: ${result.attempted}/${result.requested} attempted; ${result.completed??0} completed; ${result.recordedRecovery} recorded for recovery.`;return receipt;
 }finally{if(!quitting&&browser&&!browser.isDestroyed()&&browser.webContents.getURL()!==SUPPLIER_HOME){busy=true;try{await navigate(browser,SUPPLIER_HOME);}catch{/* The finished receipt remains valid; reconnect before next run. */}finally{busy=false;}}activeBatch=null;reviewedPlan=null;sendState();void checkAuth();}
}
function classificationReviewEvidence(raw){
 const url=bundleUrl(raw),settings=loadSettings();if(!settings||busy||activeBatch)throw Error('Finish the current operation first.');const row=previewRoutineQueue().rows.find(r=>r.url===url);if(!row||!['review','recovery','held'].includes(row.state))throw Error('Bundle has no unresolved classification review.');
 const candidate=readProcessingReviews(join(settingsDirectory(),'Queue Runs'),settings).get(url);if(!candidate)throw Error('No saved classification review. Retry the bundle first.');
 const r=JSON.parse(readFileSync(candidate.evidencePath,'utf8')).report;const dest=r?.fullDestinations??r?.destinations;if(!dest||r.bundle!==url||dest.libraryRoot!==settings.libraryRoot||dest.planHash!==createHash('sha256').update(JSON.stringify(r.plan)).digest('hex'))throw Error('Classification review evidence mismatch.');return {settings,url,plan:r.plan,dest,report:r};
}
async function getClassificationReview(raw){const {settings,plan,dest,report}=classificationReviewEvidence(raw);busy=true;sendState();try{const {reviewSTLGeometry}=await import('../src/stl-geometry-review.mjs');return {files:reviewClassificationRows(plan,dest,settings),...recoveryReviewDetails(report),geometryComparisons:await reviewSTLGeometry(plan,dest,settings)};}finally{busy=false;sendState();}}
async function classificationFileAction(raw,key,action){
 const {settings,plan,dest}=classificationReviewEvidence(raw);
 const path=await resolveClassificationFile(plan,dest,key,settings.downloadRoot);
 if(JSON.stringify(loadSettings())!==JSON.stringify(settings)||quitting)throw Error('Settings changed. Reopen Resolve files.');
 if(action==='location')shell.showItemInFolder(path);
 else if(action==='open'){const error=await shell.openPath(path);if(error)throw Error('Unable to open the extracted file: '+error);}
 else if(action==='copy')clipboard.writeText(path);
 else throw Error('Invalid review file action.');
 return {requested:true};
}
function setClassificationReview(raw,requests){const {settings,url,plan,dest}=classificationReviewEvidence(raw);const decisions=validateClassificationDecisions(plan,dest,requests);saveClassificationDecisions(settingsDirectory(),url,settings.libraryRoot,decisions);return {saved:decisions.length};}
async function recoverOptionalContent(url){
 const settings=loadSettings(),entry=legacyQueueEvidence(settings).inv.bundles.find(e=>bundleUrl(e.url)===url&&e.status==='completed');
 if(!entry?.desktop_publication_record)throw Error('Verified completed bundle required.');
 return withSupplier(async b=>{const controller=new AbortController();trialController=controller;const guard=()=>{if(quitting||controller.signal.aborted||JSON.stringify(loadSettings())!==JSON.stringify(settings)||existsSync(activeTransactionPath(settings.libraryRoot)))throw Error('Optional recovery stopped or settings changed.');};
 const runDir=join(settingsDirectory(),'Queue Runs',randomUUID());mkdirSync(runDir,{recursive:true});const evidencePath=join(runDir,'optional-recovery.json'),result={schemaVersion:1,bundle:url,status:'retained-for-recovery',evidencePath};
 try{guard();const baseline=await permanentRecoveryBaseline(entry.desktop_publication_record,{...settings,expectedBundlePath:entry.bundle_path}),previous=JSON.parse(readFileSync(baseline.recordPath,'utf8')).approvedPlan.supplierCatalogueSnapshot;
 if(!previous||baseline.outstanding.completion?.policy!=='routine-v2')throw Error('Optional recovery requires routine coverage evidence.');
 b.hide();await navigate(b,url);const refreshed=await refreshRoutinePlan(url,previous,{read:()=>evalPage(b,planScript(url)),reload:()=>navigate(b,url),pause:delay,guard});const {fresh,raw}=refreshed,plan=fresh.plan;
 const ids=plan.rows.filter(r=>r.contexts.every(c=>['reference','supplement'].includes(c.kind))&&baseline.outstanding.completion.optionalRecovery.some(t=>t.id===r.id)&&fresh.urls.has(r.id)).map(r=>r.id);
 if(!ids.length){result.limitation='No directly downloadable missing asset identified; supplementary viewer evidence retained.';return result;}
 const options={...settings,expectedBundlePath:baseline.bundlePath,catalogue:savedContext(url).record,sevenZip:requireSevenZip(),signal:controller.signal,allowPartial:true,browserFetcher:(u,init)=>supplierSession.fetch(u,{...init,credentials:'include'}),progress:r=>{notice='Optional recovery: '+(r.filename??r.member??'verifying');sendState();}};
 // Independent optional sources avoid one unavailable asset preventing other recovery.
 for(const id of ids){guard();const currentEntry=legacyQueueEvidence(settings).inv.bundles.find(e=>bundleUrl(e.url)===url),current=await permanentRecoveryBaseline(currentEntry.desktop_publication_record,options);const old=JSON.parse(readFileSync(current.recordPath,'utf8')).approvedPlan.supplierCatalogueSnapshot;
 const scope=additiveScope(old,plan,current.outstanding.completion,[id]);if(!scope)continue;const dir=await createTrialDirectory(settings.downloadRoot,settings.libraryRoot);const transfer=await runRecoveryTrial({...fresh,plan:scope.target},dir,{...options,deferReference404:true,retryMissingReferences:true});if(transfer.verified!==1||transfer.failed)continue;
 const extracted=await extractRecoveryTrial(scope.target,dir,options),checked=await classifyRecoveryTrial(scope.target,dir,extracted.extractionDirectory,options);guard();const p=await prepareAdditiveUpdate(plan,old,current,checked,options.catalogue,supplementaryObservation(raw,plan),[id],options);guard();const published=await publishVerified(p,p.approvalToken,options);const journal=await readPublicationJournal(published.receiptPath,options);const record=await recordPublication(published.receiptPath,{...options,expectedJournalSHA256:journal.journalSHA256});const preview=await previewManagementReconciliation(record.recordPath,options,options.catalogue);await applyManagementReconciliation(record.recordPath,options,options.catalogue,preview.previewSHA256);const clean=await prepareCleanupExecution(record.recordPath,options);await applyCleanupExecution(record.recordPath,options,clean.approvalToken);result.recovered=(result.recovered??0)+1;
 }result.status=result.recovered?'completed':'retained-for-recovery';result.limitation=`${result.recovered??0} optional sources recovered; unresolved items remain in Review.`;return result;
 }catch(e){result.error=updateError(e);return result;}finally{writeFileSync(evidencePath,JSON.stringify(result,null,2),{flag:'wx'});trialController=null;try{await navigate(b,SUPPLIER_HOME);}catch{}sendState();}});
}
async function processSavedBundle(raw){
 const url=bundleUrl(raw),report=previewRoutineQueue(),row=report.rows.find(r=>r.url===url);
 if(!row||row.state==='excluded')throw Error('Bundle is excluded or not in the saved Owned catalogue.');
 if(row.state==='completed'&&!row.optionalRecovery?.length)throw Error('Use Update for completed bundles.');
 if(row.state==='recovery'){const settings=loadSettings(),entry=legacyQueueEvidence(settings).inv.bundles.find(r=>r.url===url);if(entry?.desktop_routine_recovery===true){const start=Date.now();const baseline=await permanentRecoveryBaseline(entry.desktop_publication_record,{...settings,expectedBundlePath:entry.bundle_path});return processQueue(1,url,{...baseline,baselineVerificationMs:Date.now()-start});}}
 if(row.state==='completed'&&row.optionalRecovery?.length)return recoverOptionalContent(url);
 if(row.state==='ready'||row.state==='review'&&row.processingReview===true)return processQueue(1,url);
 // Reassess desktop-managed records without downloading the original bundles.
 if(['recovery','held'].includes(row.state)){
  const settings=loadSettings(),entry=legacyQueueEvidence(settings).inv.bundles.find(r=>bundleUrl(r.url)===url),path=entry?.desktop_publication_record;
  if(typeof path==='string'&&path){return withSupplier(async b=>{
   const baseline=await permanentRecoveryBaseline(path,{...settings,expectedBundlePath:entry.bundle_path,progress:r=>{notice='Verifying permanent file: '+r.proposedPath;sendState();}});
   b.hide();await navigate(b,url);const capture=await captureReassessmentCatalogue(url,baseline.planHash,{read:()=>evalPage(b,planScript(url)),reload:()=>navigate(b,url),pause:delay,guard:()=>{if(quitting)throw Error('Reassessment stopped.');}});const plan=capture.plan,assessment=reassessPermanentCatalogue(plan,baseline,capture.supplementary);
   const {record,fingerprint}=savedPlanContext(loadSnapshot(settingsDirectory(),settings.libraryRoot),url);
   let supplementary=capture.supplementary;
   const runId=randomUUID(),runDirectory=join(settingsDirectory(),'Queue Runs',runId);mkdirSync(runDirectory,{recursive:true});const evidencePath=join(runDirectory,'reassessment.json');
   const result={schemaVersion:1,status:'permanent-catalogue-reassessed',bundle:url,baseline,assessment,catalogueCapture:{matched:capture.matched,stable:capture.stable,observations:capture.observations},currentPlan:plan,catalogueChanges:catalogueChangeDetails(plan,baseline,assessment),publicationPerformed:false,managementUpdated:false,cleanupPerformed:false,bundleCompleted:baseline.bundleCompleted,evidencePath};
   const scope=targetedIncrementalScope(plan,baseline,supplementary);
   if(!capture.matched){result.status='needs-review';result.stage='catalogue-reassessment';result.bundleCompleted=baseline.bundleCompleted;result.error=capture.stable?'Supplier catalogue changed after repeated fresh captures; incremental change recovery requires review.':'Supplier catalogue capture did not stabilise; no recovery attempted.';const changes=result.catalogueChanges;result.reviewReasons=[`Catalogue sources added: ${changes.added}; no longer advertised: ${changes.removed}.`,`Reference sources: ${changes.previousReferenceSources} previously, ${changes.currentReferenceSources} currently.`,`Verified permanent files affected by removed sources: ${changes.removedPermanentFiles}.`];}
   else if(scope||!baseline.bundleCompleted&&!baseline.outstanding?.completion){
    trialController=new AbortController();const options={...settings,catalogue:record,expectedBundlePath:baseline.bundlePath,sevenZip:requireSevenZip(),progress:r=>{notice='Incremental recovery: '+(r.member??r.filename??r.proposedPath??r.path??'verifying');sendState();}};
    const guard=()=>{if(quitting||trialController.signal.aborted||JSON.stringify(loadSettings())!==JSON.stringify(settings)||snapshotFingerprint(loadSnapshot(settingsDirectory(),settings.libraryRoot))!==fingerprint||existsSync(activeTransactionPath(settings.libraryRoot)))throw Error('Incremental recovery stopped or session changed; retained evidence is safe.');};
    try{
     guard();let checked=null,comparison=null;
     if(scope){
      result.stage='retained-archive-reuse';result.recovery=await stageRetainedCandidates(scope.target,options);guard();
      const dir=result.recovery.directory,dirs=await findExtractionReports(scope.target,dir,options);if(dirs.length>1)throw Error('Ambiguous targeted extraction.');const extraction=dirs.length?{extractionDirectory:dirs[0].directory,reused:true}:await extractRecoveryTrial(scope.target,dir,options);result.extraction=extraction;guard();
      checked=await classifyRecoveryTrial(scope.target,dir,extraction.extractionDirectory,options);guard();
     }else if(baseline.planHash===assessment.planHash){
      result.stage='legacy-coverage-reassessment';comparison=await recheckLegacyComparisons(plan,{...options,guard});guard();
      result.recovery={transferred:0,copied:0,comparisonPlanHashes:comparison.planHashes,comparisonDirectories:comparison.directories,comparisonMembers:comparison.members.length};
      const ids=legacyCompletionTargets(plan,baseline,comparison);
      if(ids.length){
       if(ids.length>128)throw Error('Additional archive comparison scope exceeds the automatic recovery limit; review required.');
       result.stage='legacy-archive-comparison';
       const target=completionComparisonPlan(plan,ids);
       // Acquire delivery URLs only from a new, stable capture; never store signed URLs in evidence.
       const readFresh=async()=>{let raw;await navigate(b,url);const c=await captureReassessmentCatalogue(url,baseline.planHash,{read:async()=>{raw=await evalPage(b,planScript(url));return raw;},reload:()=>navigate(b,url),pause:delay,guard});if(!c.matched||JSON.stringify(c.plan)!==JSON.stringify(plan))throw Error('Supplier catalogue changed before targeted comparison.');const fresh=privatePlan(raw,url);if(JSON.stringify(fresh.plan)!==JSON.stringify(plan)||ids.some(id=>!fresh.urls.has(id)))throw Error('Targeted delivery evidence incomplete.');return fresh;};
       const fresh=await readFresh();guard();
       const existing=chooseAutomaticTrial(await findRecoveryTrials(settings.downloadRoot,settings.libraryRoot,target));
       const dir=existing?.directory??await createTrialDirectory(settings.downloadRoot,settings.libraryRoot);guard();
       const transfer=await runRecoveryTrial({...fresh,plan:target},dir,{...options,adopt:!!existing,signal:trialController.signal,deferReference404:false,browserFetcher:(url,init)=>supplierSession.fetch(url,{...init,credentials:'include'}),refreshDelivery:async row=>(await readFresh()).urls.get(row.id)});
       result.recovery.targetedComparison={ids,directory:dir,transfer};result.recovery.transferred=transfer.downloaded;guard();
       if(transfer.verified!==ids.length||transfer.failed||transfer.notAttempted)throw Error('Targeted comparison transfer incomplete; verified staging retained.');
       const dirs=await findExtractionReports(target,dir,options);if(dirs.length>1)throw Error('Multiple targeted comparison extractions.');
       const extraction=dirs.length?dirs[0].directory:(await extractRecoveryTrial(target,dir,options)).extractionDirectory;guard();
       const verified=await classifyRecoveryTrial(target,dir,extraction,options);guard();
       comparison={members:[...comparison.members,...verified.results],planHashes:[...comparison.planHashes,verified.planHash],directories:[...comparison.directories,extraction]};
       Object.assign(result.recovery,{comparisonPlanHashes:comparison.planHashes,comparisonDirectories:comparison.directories,comparisonMembers:comparison.members.length});
      }
     }else throw Error('Supplier catalogue changed; incremental change recovery requires review.');
     await navigate(b,url);const latest=await captureReassessmentCatalogue(url,assessment.planHash,{read:()=>evalPage(b,planScript(url)),reload:()=>navigate(b,url),pause:delay,guard});result.finalCatalogueCapture={matched:latest.matched,stable:latest.stable,observations:latest.observations};if(!latest.matched||JSON.stringify(latest.plan)!==JSON.stringify(plan)){result.finalCurrentPlan=latest.plan;throw Error('Supplier catalogue changed or did not stabilise before publication.');}supplementary=latest.supplementary;guard();
     result.stage='incremental-preview';let p;
     if(scope)p=await prepareIncrementalPublication(plan,baseline,checked,record,supplementary,options);
     else{const rechecked=await prepareCoverageOnlyPublication(plan,baseline,supplementary,comparison,options);result.coverageAssessment=rechecked.assessment;if(!rechecked.publicationPlan)throw Error(rechecked.assessment.reasons.join('; ')||'Legacy coverage remains unresolved.');p=rechecked.publicationPlan;}
     guard();
     result.stage='incremental-publication';result.publication=await publishVerified(p,p.approvalToken,options);result.publicationPerformed=true;guard();
     const journal=await readPublicationJournal(result.publication.receiptPath,options);result.managementRecord=await recordPublication(result.publication.receiptPath,{...options,expectedJournalSHA256:journal.journalSHA256});guard();
     result.stage='incremental-management';const preview=await previewManagementReconciliation(result.managementRecord.recordPath,options,record);guard();result.managementTransaction=await applyManagementReconciliation(result.managementRecord.recordPath,options,record,preview.previewSHA256);result.managementUpdated=result.managementTransaction.transactionVerified===true;result.bundleCompleted=result.managementTransaction.bundleCompleted===true;result.coverageVerified=result.managementTransaction.coverageVerified===true;result.filesVerified=result.managementTransaction.filesVerified;result.newFiles=p.rows.length-baseline.filesVerified;guard();
     result.stage='incremental-cleanup';const cleanup=await prepareCleanupExecution(result.managementRecord.recordPath,options);guard();result.cleanup=await applyCleanupExecution(result.managementRecord.recordPath,options,cleanup.approvalToken);result.cleanupPerformed=result.cleanup.cleanupVerified===true;result.bytesRemoved=result.cleanup.bytesRemoved;result.stage='routine-finished';result.status=result.bundleCompleted&&result.cleanupPerformed?'completed':'needs-review';if(result.status==='completed'){guard();result.diagnosticCleanup=await cleanupCompletedDiagnostics(result.managementRecord.recordPath,plan,options,guard,trialController.signal);result.bytesRemoved+=result.diagnosticCleanup.bytesRemoved??0;guard();result.supersessions=await supersedeCompletedBundle(settings,url);}
    }catch(e){result.status='needs-review';result.error=String(e.message||e).replace(/(https?:\/\/[^\s?#]+)[?#][^\s]*/g,'$1 [redacted]');}finally{trialController=null;}
   }else result.limitation=baseline.bundleCompleted?'Permanent files verified and supplier catalogue reassessed; changed-catalogue integration is not implemented.':'No eligible retained-STL recovery scope. Other missing-content and changed-catalogue recovery still require further implementation.';
   writeFileSync(evidencePath,JSON.stringify(result,null,2),{flag:'wx'});notice='Permanent recovery: '+result.status;try{await navigate(b,SUPPLIER_HOME);}catch{/* receipt retained */}return reassessmentSummary(result);
  });}
 }

 return {schemaVersion:1,status:'review-required',bundle:url,state:row.state,reasons:row.reasons,publicationPerformed:false,managementUpdated:false,cleanupPerformed:false,limitation:'This historical record requires reconciliation before recovery. No files changed.'};
}
// Only complete desktop publications can participate. The metadata prefilter
// avoids rehashing unrelated bundles; the transaction independently verifies
// both full publications and all physical files before committing.
function notifySupersession(r){const msg=`${r.removedTitle} superseded by ${r.replacementTitle}: ${r.filesRemoved} redundant files removed (${(r.bytesRemoved/1048576).toFixed(2)} MiB). ${r.reason}`;notice=msg;sendState();try{if(Notification.isSupported())new Notification({icon:applicationIcon,title:'Standalone bundle superseded',body:msg}).show();}catch{/* durable receipt and UI status remain */}}
async function supersedeCompletedBundle(settings,url,review=null){
 const initial=legacyQueueEvidence(settings).inv.bundles,entry=initial.find(r=>r.url===url);if(!entry||entry.status!=='completed'||!entry.desktop_publication_record||!isStandalone(entry.category)&&!isPreferred(entry.category))return [];
 const base=await readUpdateBaseline(settings.libraryRoot,entry),pairs=[],results=[];
 const known=new Set(isPreferred(entry.category)?(review?.libraryComparison?.retainedOverlaps??[]).map(r=>r.url):[]);
 const retain=(other,reason)=>{if(known.has(other.url)){results.push({status:'retained-for-review',sourceUrl:other.url,replacementUrl:url,reason});notice='Standalone retained for review: '+reason;sendState();}};
 for(const other of initial){if(other.url===url||!(isStandalone(entry.category)?isPreferred(other.category):isStandalone(other.category)))continue;
  if(other.status!=='completed'||!other.desktop_publication_record){retain(other,'Standalone has no completed desktop publication to verify; no files removed.');continue;}
  try{const candidate=await readUpdateBaseline(settings.libraryRoot,other);if(replacementMapping(isStandalone(entry.category)?base.files:candidate.files,isStandalone(entry.category)?candidate.files:base.files))pairs.push({source:isStandalone(entry.category)?url:other.url,replacement:isStandalone(entry.category)?other.url:url});else retain(other,'Complete byte-identical replacement of standalone content not established; no files removed.');}catch(e){retain(other,updateError(e));}
 }
 if(isStandalone(entry.category)&&pairs.length>1){notice='Multiple verified replacement bundles; standalone retained for review.';sendState();return [];}
 for(const pair of pairs){if(quitting||trialController?.signal.aborted||JSON.stringify(loadSettings())!==JSON.stringify(settings)||existsSync(activeTransactionPath(settings.libraryRoot)))throw Error('Supersession stopped or transaction requires review.');
  const latest=legacyQueueEvidence(settings).inv.bundles,source=latest.find(r=>r.url===pair.source),replacement=latest.find(r=>r.url===pair.replacement);try{const r=await applySupersessionTransaction(settings.libraryRoot,source,replacement);if(r){results.push(r);notifySupersession(r);}}catch(e){if(existsSync(activeTransactionPath(settings.libraryRoot)))throw e;const reason=updateError(e);results.push({status:'retained-for-review',sourceUrl:pair.source,replacementUrl:pair.replacement,reason});notice='Standalone retained for review: '+reason;sendState();}
 }return results;
}
// A successful publication is not downgraded solely because an unrelated
// diagnostic trial cannot be cleaned. Unknown bytes stay in staging and the
// detailed reason is retained in the operation receipt.
async function cleanupCompletedDiagnostics(recordPath,plan,options,guard,signal){
 try{guard?.();notice='Verifying redundant diagnostic staging';sendState();return await cleanupVerifiedDiagnostics(recordPath,plan,{...options,guard,signal,progress:x=>{notice='Cleaning verified staging: '+(x.filename??x.member??'checking');sendState();}});}
 catch(e){return {status:'retained-for-review',deleted:0,bytesRemoved:0,retained:[{reason:updateError(e)}]};}
}
async function runLibraryRebuildAudit(){
 const settings=loadSettings();if(!settings||busy||activeBatch||existsSync(activeTransactionPath(settings.libraryRoot)))throw Error('Save storage settings and finish any active operation or transaction first.');
 const snapshot=loadSnapshot(settingsDirectory(),settings.libraryRoot),fingerprint=snapshotFingerprint(snapshot);if(!snapshot)throw Error('Scan for new bundles before auditing.');
 busy=true;const controller=new AbortController();trialController=controller;notice='Preparing local library audit.';sendState();
 const runDir=join(settingsDirectory(),'Queue Runs',randomUUID()),evidencePath=join(runDir,'library-rebuild-audit.json');let report;
 let lastGuard=0;const guard=force=>{if(quitting||controller.signal.aborted)throw Error('Library audit stopped.');if(force!==true&&Date.now()-lastGuard<500)return;lastGuard=Date.now();if(JSON.stringify(loadSettings())!==JSON.stringify(settings)||snapshotFingerprint(loadSnapshot(settingsDirectory(),settings.libraryRoot))!==fingerprint||existsSync(activeTransactionPath(settings.libraryRoot)))throw Error('Library audit settings/catalogue or transaction changed.');};
 try{mkdirSync(runDir,{recursive:true});report=await auditLibraryRebuild({libraryRoot:settings.libraryRoot,snapshot,guard,progress:x=>{notice=`Auditing ${x.index}/${x.total}: ${x.title} — ${x.files} local files hashed`;sendState();},expectedDestination:(e,o)=>o?destination(settings.libraryRoot,{url:e.url,bundle:o.title,category:o.category,release_date:o.releaseDate,journey:o.journey}):null});guard(true);}
 catch(e){report={schemaVersion:1,kind:'library-rebuild-audit',status:controller.signal.aborted?'stopped':'needs-review',error:updateError(e),previewOnly:true,publicationPerformed:false,managementUpdated:false,cleanupPerformed:false};}
 finally{try{writeFileSync(evidencePath,JSON.stringify({...report,evidencePath},null,2),{flag:'wx'});}finally{trialController=null;busy=false;notice='Local library audit '+(report?.status??'failed');sendState();}}
 const {bundles,managementHashes,...summary}=report;return {...summary,evidencePath};
}
async function cleanCompletedStaging(){
 const settings=loadSettings();if(!settings||busy||activeBatch||settings.enableAdvancedDiagnostics!==true)throw Error('Enable Advanced Diagnostics and wait for the current operation.');
 const choice=await dialog.showMessageBox(dashboard,{type:'question',buttons:['Cancel','Clean verified staging'],defaultId:0,cancelId:0,message:'Clean redundant staging for completed desktop bundles?',detail:'No supplier downloads or permanent library changes. Only fully verified redundant payloads are removed; unknown or incomplete trials and all management evidence are retained. Close other library managers and legacy scripts first.'});if(choice.response!==1)return {status:'cancelled'};
 if(busy||activeBatch||JSON.stringify(loadSettings())!==JSON.stringify(settings))throw Error('Settings or application state changed.');busy=true;const controller=new AbortController();trialController=controller;sendState();
 const guard=()=>{if(quitting||controller.signal.aborted||JSON.stringify(loadSettings())!==JSON.stringify(settings)||existsSync(activeTransactionPath(settings.libraryRoot)))throw Error('Diagnostic cleanup stopped or settings changed.');};
 const runDir=join(settingsDirectory(),'Queue Runs',randomUUID()),evidencePath=join(runDir,'diagnostic-cleanup.json');const result={schemaVersion:1,status:'completed',deleted:0,bytesRemoved:0,checked:0,legacySkipped:0,retained:[],bundles:[],evidencePath};
 try{mkdirSync(runDir,{recursive:true});guard();const report=await loadUpdateReport(settingsDirectory(),settings.libraryRoot);for(const entry of legacyQueueEvidence(settings).inv.bundles.filter(e=>e.status==='completed')){guard();if(!entry.desktop_publication_record){result.legacySkipped++;continue;}try{const b=await readUpdateBaseline(settings.libraryRoot,entry),plan=b.verifiedPlan??report?.rows?.find(r=>r.url===entry.url&&r.recordSHA256===b.recordSHA256)?.verifiedPlan;if(!plan)throw Error('No verified catalogue snapshot; retained.');const r=await cleanupCompletedDiagnostics(entry.desktop_publication_record,plan,{...settings,expectedBundlePath:entry.bundle_path,sevenZip:requireSevenZip()},guard,controller.signal);result.checked++;result.deleted+=r.deleted??0;result.bytesRemoved+=r.bytesRemoved??0;result.bundles.push(r);if(r.retained?.length)result.retained.push({bundle:entry.url,reason:r.retained.map(x=>x.reason).join('; ')});}catch(e){result.retained.push({bundle:entry.url,reason:updateError(e)});}}if(result.retained.length)result.status='retained-for-review';}
 catch(e){result.status=controller.signal.aborted?'stopped':'needs-review';result.error=updateError(e);}finally{try{writeFileSync(evidencePath,JSON.stringify(result,null,2),{flag:'wx'});}finally{trialController=null;busy=false;sendState();}}
 return {...result,limitation:`${result.checked} completed desktop bundles checked; ${result.legacySkipped} legacy bundles skipped; ${result.deleted} redundant temporary files removed (${(result.bytesRemoved/1048576).toFixed(2)} MiB). ${result.retained.length} bundles retained for review.`};
}
// User-triggered, single completed bundle only. No ownership refresh or other bundle visits.
async function checkBundleUpdate(b,url,settings,entry,baseline,controller){
 const snapshot=loadSnapshot(settingsDirectory(),settings.libraryRoot),fp=snapshotFingerprint(snapshot),previous=await loadUpdateReport(settingsDirectory(),settings.libraryRoot),r=savedContext(url).record;
 const guard=()=>{if(quitting||controller.signal.aborted||JSON.stringify(loadSettings())!==JSON.stringify(settings)||snapshotFingerprint(loadSnapshot(settingsDirectory(),settings.libraryRoot))!==fp||existsSync(activeTransactionPath(settings.libraryRoot)))throw Error('Update check stopped or settings changed.');};
 const report={schemaVersion:1,libraryRoot:settings.libraryRoot,checkedAt:new Date().toISOString(),newCount:0,rows:previous?.rows?.filter(x=>x.url!==url)??[],complete:false,scope:'single-bundle',selectedBundle:url};
 let row;
  try{b.hide();guard();notice=`Checking supplier update: ${r.title}`;sendState();row={...(previous?.rows?.find(x=>x.url===r.url)??{}),url:r.url,title:r.title,status:'needs-review',checkedAt:new Date().toISOString()};delete row.error;delete row.change;delete row.remote;delete row.capture;
   try{const old=previous?.rows?.find(x=>x.url===r.url&&x.recordSHA256===baseline.recordSHA256);let raw;
    await navigate(b,r.url);const capture=await captureReassessmentCatalogue(r.url,baseline.planHash,{read:async()=>{raw=await evalPage(b,planScript(r.url));return raw;},reload:()=>navigate(b,r.url),pause:delay,guard});guard();
    row.recordSHA256=baseline.recordSHA256;row.verifiedPlan=baseline.verifiedPlan??old?.verifiedPlan??null;row.headerBaseline=old?.headerBaseline??{};row.capture={matched:capture.matched,stable:capture.stable,observations:capture.observations};
    if(!capture.stable)throw Error('Catalogue did not stabilise; no changes accepted.');
    const change=compareSupplierUpdate(capture.plan,baseline,capture.supplementary,{verifiedPlan:row.verifiedPlan});row.change=change;row.status=change.status;row.observedPlan=capture.plan;row.supplementary=capture.supplementary;
    if(capture.matched&&capture.supplementary.complete)row.verifiedPlan=capture.plan;
    // Cheap remote metadata check: selected deliveries plus unresolved reference exceptions. No archive body downloaded.
    const fresh=privatePlan(raw,r.url),exceptions=(baseline.outstanding.completion?.sources??[]).filter(x=>x.status==='unavailable-reference-exception').map(x=>x.id);
    const ids=modelUpdateScope(capture.plan,baseline).references;const headers={};
    for(const id of ids){guard();if(!fresh.urls.has(id))continue;const timeout=AbortSignal.timeout(12000);headers[id]=await probeDelivery(fresh.urls.get(id),(url,init)=>supplierSession.fetch(url,{...init,credentials:'include'}),AbortSignal.any([controller.signal,timeout]));}
    guard();row.remote={...compareRemoteHeaders(row.headerBaseline,headers,exceptions),headers,probed:ids.length,unavailable:Object.values(headers).filter(h=>h.status!==200).length};
    // First observed HEAD value is a comparison anchor, not historical content proof. Do not overwrite anchors for detected changes.
    for(const [id,h] of Object.entries(headers))if(h.status===200&&!row.headerBaseline[id]&&capture.matched)row.headerBaseline[id]=h;
    change.targetIds=[...new Set([...change.targetIds,...row.remote.changed,...row.remote.possibleRestored])];if(row.status==='unchanged'&&(row.remote.changed.length||row.remote.possibleRestored.length))row.status='possible-content-change';
   }catch(e){guard();row.status='needs-review';row.error=updateError(e);}
   report.complete=true;return {report,row};
  }finally{if(row){if(!report.complete){row.status='needs-review';row.error='Selected bundle check interrupted.';}report.rows.push(row);await saveUpdateReport(settingsDirectory(),settings.libraryRoot,report);}}
}
async function updateSavedBundle(raw,deep=false){
 const url=bundleUrl(raw),settings=loadSettings();if(!settings||busy||activeBatch)throw Error('Save storage settings and wait for the current operation.');
 const decision=previewRoutineQueue().rows.find(r=>r.url===url);if(decision?.state!=='completed')throw Error('Only a completed, included owned bundle can be updated.');
 const entry=legacyQueueEvidence(settings).inv.bundles.find(e=>bundleUrl(e.url)===url&&e.status==='completed');if(!entry)throw Error('Completed desktop bundle required.');
 if(!entry.desktop_publication_record)return {status:'needs-review',bundle:url,limitation:'Legacy bundle has no verified desktop publication baseline. Complete legacy verification during the planned library rebuild before updating. No files changed.'};
 return withSupplier(async b=>{const controller=new AbortController();trialController=controller;const guard=()=>{if(quitting||controller.signal.aborted||JSON.stringify(loadSettings())!==JSON.stringify(settings)||existsSync(activeTransactionPath(settings.libraryRoot)))throw Error('Update stopped or settings changed.');};
  try{guard();const baseline=await readUpdateBaseline(settings.libraryRoot,entry);guard();if(deep)return await stageSupplierUpdate(b,url,true,settings,entry,baseline,null,null,controller);
   const {report,row}=await checkBundleUpdate(b,url,settings,entry,baseline,controller);guard();
   if(row.status==='needs-review')return {bundle:url,status:'needs-review',error:row.error??'Supplier catalogue or supplementary scope requires review.',publicationPerformed:false,managementUpdated:false,cleanupPerformed:false};
   const comparison=await verifyModelUpdate(b,url,settings,entry,baseline,report,row,controller);
   if(comparison.additiveIds?.length){guard();row.change.targetIds=comparison.additiveIds;row.status='verified-additions';const applied=await stageSupplierUpdate(b,url,false,settings,entry,baseline,report,row,controller,comparison.batches,comparison.existingArchiveProof);if(applied.status==='completed'){guard();applied.supersessions=await supersedeCompletedBundle(settings,url);}return {...applied,primarySources:comparison.primarySources,fallbackSources:comparison.fallbackSources,comparisonEvidencePath:comparison.evidencePath};}
   if(comparison.status==='unchanged'){guard();comparison.supersessions=await supersedeCompletedBundle(settings,url);}
   return comparison;

  }finally{if(trialController===controller)trialController=null;try{await navigate(b,SUPPLIER_HOME);}catch{}sendState();}
 });
}
// Fresh model-content verification is the normal Update action. The separate
// supplier update primitive allows independently verified additions and exact-member revisions.
async function verifyModelUpdate(b,url,settings,entry,baseline,report,row,controller){
 const guard=()=>{if(quitting||controller.signal.aborted||JSON.stringify(loadSettings())!==JSON.stringify(settings)||existsSync(activeTransactionPath(settings.libraryRoot)))throw Error('Update stopped or settings changed.');};
 const runDir=join(settingsDirectory(),'Queue Runs',randomUUID());mkdirSync(runDir,{recursive:true});const evidencePath=join(runDir,'model-update.json'),result={schemaVersion:1,bundle:url,status:'needs-review',evidencePath,publicationPerformed:false,managementUpdated:false,cleanupPerformed:false,batches:[]};
 try{guard();const verified=await permanentRecoveryBaseline(entry.desktop_publication_record,{...settings,expectedBundlePath:entry.bundle_path});if(verified.recordSHA256!==baseline.recordSHA256)throw Error('Publication changed since scan.');result.filesVerified=verified.filesVerified;
  let raw;const readFresh=async()=>{guard();await navigate(b,url);const c=await captureReassessmentCatalogue(url,row.change.planHash,{read:async()=>{raw=await evalPage(b,planScript(url));return raw;},reload:()=>navigate(b,url),pause:delay,guard});if(!c.stable||!c.matched||!c.supplementary.complete&&baseline.outstanding?.completion?.policy!=='routine-v2'||JSON.stringify(c.plan)!==JSON.stringify(row.observedPlan))throw Error('Supplier catalogue changed during content verification.');const fresh=privatePlan(raw,url);if(JSON.stringify(fresh.plan)!==JSON.stringify(c.plan))throw Error('Capture identity changed.');return {fresh,c};};
  let {fresh,c}=await readFresh();let scope=modelUpdateScope(c.plan,verified);result.scope=scope;const members=[],transfers=[];
  if(!scope.print.length)throw Error('No verified model archive scope.');
  const fetchPhase=async(selected,phase)=>{selected=c.plan.rows.filter(r=>selected.includes(r.id)).map(r=>r.id);for(let offset=0;offset<selected.length;offset+=256){guard();const ids=selected.slice(offset,offset+256);if(ids.some(id=>!fresh.urls.has(id)))throw Error('Missing delivery URL.');const target=completionComparisonPlan(c.plan,ids),dir=await createTrialDirectory(settings.downloadRoot,settings.libraryRoot),batch={ids,phase,stagingDirectory:dir};result.batches.push(batch);
   const options={...settings,expectedBundlePath:verified.bundlePath,catalogue:savedContext(url).record,sevenZip:requireSevenZip(),signal:controller.signal,deferReference404:true,classificationDecisions:loadReusableClassificationDecisions(settingsDirectory(),url,settings.libraryRoot),progress:x=>{notice='Comparing model update: '+(x.filename??x.member??'working');sendState();},browserFetcher:(url,init)=>supplierSession.fetch(url,{...init,credentials:'include'}),refreshDelivery:async r=>{const n=await readFresh();return n.fresh.urls.get(r.id);}};
   const transfer=await runRecoveryTrial({...fresh,plan:target},dir,options);batch.transfer=transfer;transfers.push(...transfer.results);guard();if(transfer.notAttempted||transfer.results.some(t=>t.status!=='verified-transfer'&&!(scope.references.includes(t.id)&&t.referenceNotFound?.attempts?.length===3)))throw Error('One or more model or reference sources could not be verified. Staging retained.');
   if(transfer.verified){const extracted=await extractRecoveryTrial(target,dir,options);batch.extractionDirectory=extracted.extractionDirectory;const checked=await classifyRecoveryTrial(target,dir,extracted.extractionDirectory,options);members.push(...checked.results);}
   ({fresh,c}=await readFresh());
  }};
  await fetchPhase(scope.ids,'primary');
  result.fallbackIds=[];for(;;){const fallbackIds=modelUpdateFallbackIds(c.plan,verified,scope,members);if(!fallbackIds.length)break;result.fallbackIds.push(...fallbackIds);scope=expandModelUpdateScope(scope,fallbackIds);result.scope=scope;await fetchPhase(fallbackIds,'targeted-fallback');}
  guard();const compared=compareModelUpdate(c.plan,verified,scope,members,transfers);result.comparison=compared;result.status=compared.status;result.newMembers=compared.newMembers.length;result.replacementMembers=compared.replacementMembers.length;result.unobservedFiles=compared.unobserved.length;result.missingReferencesStillUnavailable=compared.deferred.length;
  if(result.status==='unchanged'){guard();result.diagnosticCleanup=await cleanupCompletedDiagnostics(verified.recordPath,c.plan,{...settings,expectedBundlePath:verified.bundlePath,sevenZip:requireSevenZip()},guard,controller.signal);result.cleanupPerformed=result.diagnosticCleanup.status==='completed';result.bytesRemoved=result.diagnosticCleanup.bytesRemoved??0;result.limitation='Fresh model content matches all recorded permanent model files. Existing references retained. '+(result.cleanupPerformed?'Verified redundant staging cleaned.':'Some diagnostic staging retained for review.');}
  else {result.limitation='Verified model differences or unresolved catalogue scope require review; existing permanent files preserved.';const added=row.change.added??[],candidateIds=[...new Set([...added.filter(r=>scope.ids.includes(r.id)).map(r=>r.id),...compared.newMembers.filter(m=>scope.references.includes(m.sourceId)).map(m=>m.sourceId)])];const old=baseline.verifiedPlan??row.verifiedPlan??(row.capture.matched?c.plan:null);
   if(!compared.issues.length&&!compared.unobserved.length&&!compared.replacementMembers.length&&compared.newMembers.length&&compared.newMembers.every(m=>candidateIds.includes(m.sourceId))&&additiveScope(old,c.plan,verified.outstanding.completion,candidateIds))result.additiveIds=candidateIds;
   else {const ids=existingArchiveUpdateIds(c.plan,verified,scope,members,transfers);if(ids.length&&ids.length<=256){const proof={scope,members,transfers};if(Buffer.byteLength(JSON.stringify(proof))<=4*1024*1024){result.additiveIds=ids;result.existingArchiveProof=proof;}}}
  }
 }catch(e){result.status='needs-review';result.error=updateError(e);}finally{writeFileSync(evidencePath,JSON.stringify(result,null,2),{flag:'wx'});row.contentVerification={status:result.status,evidencePath,filesVerified:result.filesVerified,newMembers:result.newMembers,replacementMembers:result.replacementMembers,unobservedFiles:result.unobservedFiles};row.status=result.status;await saveUpdateReport(settingsDirectory(),settings.libraryRoot,report);}
 return {status:result.status,bundle:url,filesVerified:result.filesVerified,newMembers:result.newMembers,replacementMembers:result.replacementMembers,unobservedFiles:result.unobservedFiles,missingReferencesStillUnavailable:result.missingReferencesStillUnavailable,limitation:result.limitation,error:result.error,evidencePath,additiveIds:result.additiveIds,existingArchiveProof:result.existingArchiveProof,batches:result.batches.map(({phase,ids,stagingDirectory})=>({phase,ids,stagingDirectory})),primarySources:result.batches.filter(x=>x.phase==='primary').reduce((n,x)=>n+x.ids.length,0),fallbackSources:result.fallbackIds?.length??0,diagnosticCleanup:result.diagnosticCleanup,bytesRemoved:result.bytesRemoved,publicationPerformed:false,managementUpdated:false,cleanupPerformed:result.cleanupPerformed};
}
async function stageSupplierUpdate(b,url,deep,settings,entry,baseline,report,row,controller,comparedBatches=null,existingArchiveProof=null){
 if(!deep&&(!row?.change?.targetIds?.length||row.recordSHA256!==baseline.recordSHA256||!row.capture?.stable||row.status==='needs-review'))throw Error('Run a fresh update check first; no verified target scope.');
 if(deep){const approval=await dialog.showMessageBox(dashboard,{type:'question',buttons:['Cancel','Deep verify'],defaultId:0,cancelId:0,message:'Download every advertised source for deep verification?',detail:'Fresh staging only; no permanent changes.'});if(approval.response!==1)return {status:'cancelled',bundle:url};}if(controller.signal.aborted)return {status:'cancelled',bundle:url};
 const guard=()=>{if(quitting||controller.signal.aborted||JSON.stringify(loadSettings())!==JSON.stringify(settings)||existsSync(activeTransactionPath(settings.libraryRoot)))throw Error('Update staging stopped or settings changed.');};
  const runDir=join(settingsDirectory(),'Queue Runs',randomUUID());mkdirSync(runDir,{recursive:true});const evidencePath=join(runDir,'supplier-update.json');const result={schemaVersion:1,bundle:url,status:'needs-review',stage:'supplier-update-staging',publicationPerformed:false,managementUpdated:false,cleanupPerformed:false,evidencePath};
  try{guard();const verified=await permanentRecoveryBaseline(entry.desktop_publication_record,{...settings,expectedBundlePath:entry.bundle_path});guard();if(verified.recordSHA256!==baseline.recordSHA256)throw Error('Publication changed since scan.');let raw;
   const readFresh=async(expected)=>{await navigate(b,url);const c=await captureReassessmentCatalogue(url,expected,{read:async()=>{raw=await evalPage(b,planScript(url));return raw;},reload:()=>navigate(b,url),pause:delay,guard});if(!c.stable||!c.supplementary.complete&&baseline.outstanding?.completion?.policy!=='routine-v2')throw Error('Catalogue not stable or supplementary scope incomplete.');const fresh=privatePlan(raw,url);if(JSON.stringify(fresh.plan)!==JSON.stringify(c.plan))throw Error('Capture identity changed.');return {fresh,c};};
   const expected=deep?baseline.planHash:row.change.planHash;const {fresh,c}=await readFresh(expected);if(!deep&&(!c.matched||c.plan.rows.length!==row.observedPlan.rows.length))throw Error('Supplier plan changed since update check.');
   const ids=deep?c.plan.rows.map(r=>r.id):row.change.targetIds;if(!ids.length||ids.length>256||ids.some(id=>!fresh.urls.has(id)))throw Error('Target scope exceeds 256 sources or delivery URLs are incomplete.');const target=completionComparisonPlan(c.plan,ids);result.currentPlan=c.plan;result.targetIds=ids;
   const options={...settings,expectedBundlePath:verified.bundlePath,catalogue:savedContext(url).record,sevenZip:requireSevenZip(),signal:controller.signal,classificationDecisions:loadReusableClassificationDecisions(settingsDirectory(),url,settings.libraryRoot),progress:x=>{notice='Supplier update verification: '+(x.filename??x.member??'working');sendState();},browserFetcher:(url,init)=>supplierSession.fetch(url,{...init,credentials:'include'}),refreshDelivery:async r=>{const n=await readFresh(createHash('sha256').update(JSON.stringify(c.plan)).digest('hex'));if(!n.c.matched)throw Error('Supplier catalogue changed during transfer.');return n.fresh.urls.get(r.id);}};
   let dir;if(deep){dir=await createTrialDirectory(settings.downloadRoot,settings.libraryRoot);result.stagingDirectory=dir;result.transfer=await runRecoveryTrial({...fresh,plan:target},dir,{...options,deferReference404:false});guard();if(result.transfer.verified!==ids.length||result.transfer.failed||result.transfer.notAttempted)throw Error('Some sources could not be verified. Staging retained.');}
   else{const staged=await stageFreshComparisonCandidates(c.plan,ids,comparedBatches,{...options,guard});dir=staged.directory;result.stagingDirectory=dir;result.transfer=staged;}
   result.stage='supplier-update-transfer-validation';if(!Array.isArray(result.transfer.results)||result.transfer.results.length!==ids.length||ids.some(id=>result.transfer.results.filter(r=>r.id===id&&r.status==='verified-transfer').length!==1))throw Error('Verified update transfer results are missing or incomplete; staging retained.');
   result.stage='supplier-update-extraction';const dirs=await findExtractionReports(target,dir,options);if(dirs.length>1)throw Error('Ambiguous fresh update extraction.');const extracted=dirs.length?{extractionDirectory:dirs[0].directory}:await extractRecoveryTrial(target,dir,options);const checked=await classifyRecoveryTrial(target,dir,extracted.extractionDirectory,options);guard();result.extractionDirectory=extracted.extractionDirectory;result.members=checked.results.map(m=>({...m,matchingPermanent:verified.files.filter(f=>f.sha256===m.sha256&&f.bytes===m.bytes&&(f.supplierModelId??f.modelId)===(m.supplierModelId??m.modelId)&&f.role===m.role&&f.material===m.material&&f.scale===m.scale&&f.variant===m.variant).map(f=>({path:f.path,modelId:f.modelId,material:f.material,scale:f.scale,variant:f.variant}))}));result.sourceComparisons=ids.map(id=>{const previousHashes=[...new Set(verified.files.filter(f=>f.sourceId===id).map(f=>f.sourceSHA256))],download=result.transfer.results.find(r=>r.id===id);return {id,previousHashes,currentSHA256:download?.sha256??null,status:previousHashes.length===1&&download?.sha256===previousHashes[0]?'byte-identical':previousHashes.length?'bytes-differ':'no-prior-archive-hash'};});const last=await readFresh(createHash('sha256').update(JSON.stringify(c.plan)).digest('hex'));if(!last.c.matched)throw Error('Supplier catalogue changed after verification.');result.filesVerified=verified.filesVerified;result.newMembers=result.members.filter(m=>!m.matchingPermanent.length).length;result.status='staged-for-review';result.limitation='Verified comparison staged. Unverified replacement, removal or ambiguous scope requires review.';
   const oldPlan=baseline.verifiedPlan??row?.verifiedPlan??(c.matched&&expected===verified.planHash?c.plan:null),scope=!deep?(existingArchiveProof?{ids}:additiveScope(oldPlan,c.plan,verified.outstanding.completion,ids)):null;
   if(scope){guard();result.stage='supplier-update-publication-preview';const p=await prepareAdditiveUpdate(c.plan,oldPlan,verified,checked,options.catalogue,last.c.supplementary,ids,options,existingArchiveProof);guard();result.stage='supplier-update-publication';result.publication=await publishVerified(p,p.approvalToken,options);result.publicationPerformed=true;guard();const journal=await readPublicationJournal(result.publication.receiptPath,options);result.managementRecord=await recordPublication(result.publication.receiptPath,{...options,expectedJournalSHA256:journal.journalSHA256});guard();result.stage='supplier-update-management';const preview=await previewManagementReconciliation(result.managementRecord.recordPath,options,options.catalogue);guard();result.managementTransaction=await applyManagementReconciliation(result.managementRecord.recordPath,options,options.catalogue,preview.previewSHA256);result.managementUpdated=result.managementTransaction.transactionVerified===true;result.filesVerified=result.managementTransaction.filesVerified;result.newFiles=p.rows.length-verified.filesVerified;result.updatedFiles=p.rows.filter(r=>r.action==='replace-verified').length;if(result.updatedFiles)result.backupDirectory=join(settings.libraryRoot,'Loot Studios','_Management','Desktop Manager','Model Update Backups',p.approvalToken);guard();result.stage='supplier-update-cleanup';const clean=await prepareCleanupExecution(result.managementRecord.recordPath,options);guard();result.cleanup=await applyCleanupExecution(result.managementRecord.recordPath,options,clean.approvalToken);result.cleanupPerformed=result.cleanup.cleanupVerified===true;result.status=result.managementUpdated&&result.cleanupPerformed?'completed':'needs-review';delete result.limitation;if(result.status==='completed'){result.diagnosticCleanup=await cleanupCompletedDiagnostics(result.managementRecord.recordPath,c.plan,options,guard,controller.signal);const updatedEntry=legacyQueueEvidence(settings).inv.bundles.find(e=>bundleUrl(e.url)===url);const updated=await readUpdateBaseline(settings.libraryRoot,updatedEntry);const updatedRow={...row,status:'unchanged',recordSHA256:updated.recordSHA256,verifiedPlan:c.plan,observedPlan:c.plan,headerBaseline:{},change:{...compareSupplierUpdate(c.plan,updated,last.c.supplementary,{verifiedPlan:c.plan}),targetIds:[]},remote:{changed:[],possibleRestored:[]},lastAppliedAt:new Date().toISOString()};report.rows=report.rows.map(r=>r.url===url?updatedRow:r);await saveUpdateReport(settingsDirectory(),settings.libraryRoot,report);}}

  }catch(e){result.status='needs-review';result.error=updateError(e);}finally{writeFileSync(evidencePath,JSON.stringify(result,null,2),{flag:'wx'});}
  return {status:result.status,stage:result.stage,filesVerified:result.filesVerified,newMembers:result.newMembers,error:result.error,limitation:result.limitation,evidencePath,publicationPerformed:result.publicationPerformed,managementUpdated:result.managementUpdated,cleanupPerformed:result.cleanupPerformed,newFiles:result.newFiles,updatedFiles:result.updatedFiles,backupDirectory:result.backupDirectory,diagnosticCleanup:result.diagnosticCleanup};
}
function classificationRows(){const settings=loadSettings();if(!settings)return [];const data=loadSnapshot(settingsDirectory(),settings.libraryRoot);const local=localInventory();let evidence=null;try{if(local.available)evidence=legacyQueueEvidence(settings);}catch{}const rows=savedBundleRows(data,local.records,(url,old)=>{if(!evidence)throw new Error('Legacy queue unavailable.');assertLegacyReady(settings,url,old,evidence);});if(!data)return rows;try{return dashboardQueueRows(rows,reviewAwareQueue(data,settings,evidence,null));}catch(e){return dashboardQueueRows(rows,null,e.message);}}

async function start(){
 Menu.setApplicationMenu(null);
 const startupState=await dashboardSettings();
 const startupSettings=startupState&&!startupState.storageIssue?startupState:null;
 if(startupSettings&&existsSync(join(activeTransactionPath(startupSettings.libraryRoot),'catalogue-ready.json')))try{await withLibraryLock(startupSettings.libraryRoot,()=>resumeCatalogueEnrollment(startupSettings.libraryRoot));}catch(e){notice='Catalogue management recovery needs review: '+e.message;}
 supplierSession=session.fromPartition(SUPPLIER_PARTITION);
 supplierSession.setPermissionRequestHandler((_wc,_permission,callback)=>callback(false));supplierSession.setPermissionCheckHandler(()=>false);
 supplierSession.on('will-download',e=>{e.preventDefault();notice='Unrequested browser downloads are blocked; use the controlled staging trial.';sendState();});
 dashboard=new BrowserWindow({icon:applicationIcon,title:'STL Library Manager',width:1050,height:740,minWidth:760,minHeight:550,autoHideMenuBar:true,webPreferences:{preload:join(here,'preload.cjs'),nodeIntegration:false,contextIsolation:true,sandbox:true,webSecurity:true,devTools:!app.isPackaged}});
 dashboard.removeMenu();dashboard.setMenuBarVisibility(false);
 dashboard.webContents.setWindowOpenHandler(()=>({action:'deny'}));dashboard.webContents.on('will-navigate',e=>e.preventDefault());dashboard.webContents.on('will-redirect',e=>e.preventDefault());dashboard.webContents.on('will-frame-navigate',e=>e.preventDefault());
 dashboard.on('close',()=>{quitting=true;trialController?.abort();});dashboard.on('closed',()=>{dashboard=null;app.quit();});
 handle('support:export',async()=>{
  const picked=await dialog.showOpenDialog(dashboard,{title:'Choose a private JSON diagnostic report',defaultPath:join(settingsDirectory(),'Queue Runs'),properties:['openFile'],filters:[{name:'JSON reports',extensions:['json']}]});
  if(picked.canceled||!picked.filePaths.length)return {cancelled:true};
  let report;try{report=await readSupportReport(picked.filePaths[0]);report.applicationVersion=app.getVersion();}catch{throw Error('Unable to summarise the selected report. Choose a valid, recognised JSON diagnostic report under 64 MiB.');}
  const confirm=await dialog.showMessageBox(dashboard,{type:'info',title:'Sanitised support summary',message:'Only recognised diagnostic counts, status codes and verification flags will be saved.',detail:'Names, paths, URLs, hashes, credentials and free-text errors are omitted. The original is unchanged. Review the exported JSON before sharing.',buttons:['Save summary','Cancel'],defaultId:1,cancelId:1});
  if(confirm.response!==0)return {cancelled:true};
  const target=await dialog.showSaveDialog(dashboard,{title:'Save sanitised support summary',defaultPath:join(app.getPath('documents'),'stl-manager-support.json'),filters:[{name:'JSON reports',extensions:['json']}]});
  if(target.canceled||!target.filePath)return {cancelled:true};
  try{await saveSupportReport(target.filePath,report);}catch{throw Error('Unable to save a new support summary. Choose a new JSON filename in a writable folder; existing files are never replaced.');}
  return {saved:true};
 });
 handle('app:version',()=>app.getVersion());
 handle('app:update-check',()=>checkApplicationUpdate(app.getVersion(),false));
 handle('app:update-check-beta',()=>checkApplicationUpdate(app.getVersion(),true));
 handle('app:open-releases',async()=>{await shell.openExternal(officialReleasesPage);return {opened:true};});
 handle('settings:get',dashboardSettings);
 handle('settings:prerequisites',archivePrerequisite);
 handle('settings:choose',async()=>{const r=await dialog.showOpenDialog(dashboard,{properties:['openDirectory','createDirectory']});return r.canceled?null:r.filePaths[0];});
 handle('settings:save',async(value)=>{if(busy||activeBatch)throw new Error('Wait for the current browser operation to finish.');reviewedPlan=null;const validated=validateStorageLocations(value,await protectedStoragePaths());await inspectStorageDirectory(validated.libraryRoot);await assertNtfsStorage(validated);await ensureStorageDirectory(validated.downloadRoot);await assertStorageReady(validated);const data=saveSettings(validated);return {...data,existingInventory:existsSync(win32.join(data.libraryRoot,'Loot Studios','_Management','inventory.json'))};});
 handle('catalogue:sync',syncCatalogue);
 handle('catalogue:audit-library-rebuild',runLibraryRebuildAudit);
 handle('catalogue:clean-completed-staging',()=>cleanCompletedStaging());
 handle('catalogue:update-saved',url=>updateSavedBundle(url));
 handle('catalogue:deep-verify-saved',url=>{if(loadSettings()?.enableAdvancedDiagnostics!==true)throw Error('Enable Advanced Diagnostics first.');return updateSavedBundle(url,true);});
 handle('catalogue:preview',previewBundle);
 handle('catalogue:plan',previewDownloadPlan);
 handle('catalogue:queue-preview',previewRoutineQueue);
 handle('catalogue:process-queue',limit=>processQueue(limit));
 handle('catalogue:process-saved',processSavedBundle);
 handle('catalogue:change-exclusion',changeBundleExclusion);
 handle('catalogue:queue-pause',()=>{if(activeBatch){activeBatch.paused=true;sendState();}return {paused:!!activeBatch?.paused};});
 handle('catalogue:queue-resume',()=>{if(activeBatch){activeBatch.paused=false;sendState();}return {resumed:!!activeBatch};});
 handle('catalogue:destination-reconciliation',()=>destinationReconciliation(false));
 handle('catalogue:apply-destination-reconciliation',()=>destinationReconciliation(true));
 handle('catalogue:resume-destination-reconciliation',()=>destinationReconciliation(true,true));
 handle('catalogue:queue-next-plan',prepareNextRoutinePlan);
 handle('catalogue:queue-run-next',(url,token)=>runNextRoutine(url,token,false));
 handle('catalogue:queue-process-next',(url,token)=>runNextRoutine(url,token,true));
 handle('catalogue:download-trial',raw=>downloadTrial(raw));
 handle('catalogue:recover-variants',raw=>recoverMissingVariants(raw));
 handle('catalogue:integrate-variants',raw=>integrateMissingVariants(raw));
 handle('catalogue:final-review',raw=>reviewFinalContent(raw));
 handle('catalogue:record-publication',savePublicationRecord);
 handle('catalogue:preview-reconciliation',()=>previewReconciliation(false));
 handle('catalogue:apply-reconciliation',()=>previewReconciliation(true));
 handle('catalogue:resume-reconciliation',resumeReconciliation);
 handle('catalogue:preview-cleanup',()=>previewCleanup());
 handle('catalogue:recovery-baseline',()=>previewCleanup('baseline'));
 handle('catalogue:apply-cleanup',()=>previewCleanup('apply'));
 handle('catalogue:publish-verified',raw=>reviewFinalContent(raw,true));
 handle('catalogue:inspect-trial',raw=>inspectTrial(raw));
 handle('catalogue:extract-trial',raw=>inspectTrial(raw,true));
 handle('catalogue:classify-trial',raw=>inspectTrial(raw,false,true));
 handle('catalogue:destination-trial',raw=>inspectTrial(raw,false,true,true));
 handle('catalogue:coverage-trial',raw=>inspectTrial(raw,false,true,true,true));
 handle('catalogue:cancel-trial',()=>{if(activeBatch)activeBatch.stopped=true;trialController?.abort();sendState();return {requested:!!trialController||!!activeBatch};});
 handle('catalogue:saved',currentSnapshot);
 handle('catalogue:classification-rows',classificationRows);
 handle('catalogue:classification-review',getClassificationReview);
 handle('catalogue:save-classification-review',setClassificationReview);
 handle('catalogue:review-file-location',(url,key)=>classificationFileAction(url,key,'location'));
 handle('catalogue:review-file-open',(url,key)=>classificationFileAction(url,key,'open'));
 handle('catalogue:review-file-copy',(url,key)=>classificationFileAction(url,key,'copy'));
 handle('browser:state',browserState);
 handle('browser:open',async()=>{if(busy)throw new Error('Wait for the current browser operation to finish.');reviewedPlan=null;const b=ensureBrowser();b.show();b.focus();if(!allowedSupplierNavigation(b.webContents.getURL())&&!busy)return loadSupplier(true);void checkAuth();return browserState();});
 handle('browser:hide',()=>{browser?.hide();void checkAuth();return browserState();});
 handle('browser:probe',()=>{reviewedPlan=null;return loadSupplier(false);});
 handle('browser:disconnect',async()=>{if(busy)throw new Error('Wait for the browser operation to finish.');const r=await dialog.showMessageBox(dashboard,{type:'warning',buttons:['Cancel','Disconnect'],defaultId:0,cancelId:0,message:'Clear the saved Loot Studios browser session?'});if(r.response!==1)return browserState();if(browser){browser.destroy();browser=null;}generation++;reviewedPlan=null;await supplierSession.clearStorageData();await supplierSession.clearCache();supplierSession.flushStorageData();notice='Supplier session cleared.';setAuth('sign-in-required');sendState();return browserState();});
 await dashboard.loadFile(uiFile);
 authTimer=setInterval(()=>{if(auth!=='error')void checkAuth();},2000);
 // New installations require an explicit connection; returning users keep automatic session verification.
 if(startupSettings)void loadSupplier(false).catch(()=>{setAuth('error');});else setAuth('sign-in-required');
}
