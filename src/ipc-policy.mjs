import {bundleUrl} from './supplier-catalogue.mjs';
import {validateSettings} from './settings.mjs';
const readOnly=new Set(['app:version','settings:get','settings:prerequisites','catalogue:saved','catalogue:classification-rows']);
const queueControl=new Set(['browser:state','catalogue:cancel-trial','catalogue:queue-pause','catalogue:queue-resume']);
const none=new Set([...readOnly,...queueControl,'app:update-check','app:update-check-beta','app:open-releases','settings:choose','support:export','catalogue:sync','catalogue:audit-library-rebuild','catalogue:clean-completed-staging','catalogue:queue-preview','catalogue:destination-reconciliation','catalogue:apply-destination-reconciliation','catalogue:resume-destination-reconciliation','catalogue:record-publication','catalogue:preview-reconciliation','catalogue:apply-reconciliation','catalogue:resume-reconciliation','catalogue:preview-cleanup','catalogue:recovery-baseline','catalogue:apply-cleanup','browser:open','browser:hide','browser:probe','browser:disconnect']);
const bundle=new Set(['catalogue:update-saved','catalogue:deep-verify-saved','catalogue:preview','catalogue:plan','catalogue:process-saved','catalogue:download-trial','catalogue:recover-variants','catalogue:integrate-variants','catalogue:final-review','catalogue:publish-verified','catalogue:inspect-trial','catalogue:extract-trial','catalogue:classify-trial','catalogue:destination-trial','catalogue:coverage-trial','catalogue:classification-review']);
const reviewFile=new Set(['catalogue:review-file-location','catalogue:review-file-open','catalogue:review-file-copy']);
const token=new Set(['catalogue:queue-next-plan','catalogue:queue-run-next','catalogue:queue-process-next']);
export const ipcReadOnly=channel=>readOnly.has(channel);
export const ipcQueueControl=channel=>queueControl.has(channel);
const plain=v=>v!==null&&typeof v==='object'&&!Array.isArray(v)&&[Object.prototype,null].includes(Object.getPrototypeOf(v));
const short=(v,max=4096)=>typeof v==='string'&&v.length>0&&v.length<=max;
export function validateIpcArguments(channel,args){
 const fail=()=>{throw Error('Invalid application request.');};
 if(!Array.isArray(args))fail();
 if(none.has(channel)){if(args.length!==0)fail();return;}
 if(bundle.has(channel)||token.has(channel)||reviewFile.has(channel)||channel==='catalogue:change-exclusion'||channel==='catalogue:save-classification-review'){
  if(args.length!==(bundle.has(channel)?1:2)||!short(args[0],2048))fail();bundleUrl(args[0]);
  if((token.has(channel)||reviewFile.has(channel))&&!(typeof args[1]==='string'&&/^[a-f0-9]{64}$/.test(args[1])))fail();
  if(channel==='catalogue:change-exclusion'&&typeof args[1]!=='boolean')fail();
  if(channel==='catalogue:save-classification-review'){
   if(!Array.isArray(args[1])||!args[1].length||args[1].length>1000)fail();
   for(const d of args[1])if(!plain(d)||Object.keys(d).some(k=>!['key','modelId','material','scale','variant','alias'].includes(k))||!short(d.key,128)||!short(d.modelId,250)||!short(d.material,250)||!(d.scale===null||short(d.scale,250))||!short(d.variant,250)||!short(d.alias,180))fail();
  }return;
 }
 if(channel==='catalogue:process-queue'){if(args.length!==1||!Number.isSafeInteger(args[0])||args[0]<0)fail();return;}
 if(channel==='settings:save'){const v=args[0];if(args.length!==1||!plain(v)||Object.keys(v).some(k=>!['schemaVersion','libraryRoot','downloadRoot','enableAdvancedDiagnostics'].includes(k))||!short(v.libraryRoot)||!(v.downloadRoot===undefined||v.downloadRoot===''||short(v.downloadRoot)))fail();validateSettings(v);return;}
 fail();
}
