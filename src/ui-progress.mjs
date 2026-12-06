// Coalesce UI-only notices. Structural state changes bypass the progress limit.
export function createStatePublisher(read,emit,{interval=250,now=Date.now,schedule=setTimeout,cancel=clearTimeout}={}){
 let last=null,lastKey=null,lastTime=-Infinity,timer=null;
 function clear(){if(timer!==null){cancel(timer);timer=null;}}
 function publish(){const state=read(),serialized=JSON.stringify(state);const {notice,...structural}=state,key=JSON.stringify(structural);if(serialized===last){clear();return;}const elapsed=now()-lastTime;if(key!==lastKey||elapsed>=interval){clear();last=serialized;lastKey=key;lastTime=now();emit(state);return;}if(timer===null)timer=schedule(()=>{timer=null;publish();},Math.max(0,interval-elapsed));}
 return {publish,dispose:clear};
}
// Complete evidence remains on disk; only the routine outcome crosses IPC.
export function reassessmentSummary(result){const out={schemaVersion:result.schemaVersion,status:result.status,bundle:result.bundle};for(const k of ['stage','error','limitation','filesVerified','newFiles','bytesRemoved','publicationPerformed','managementUpdated','cleanupPerformed','bundleCompleted','coverageVerified','evidencePath'])if(result[k]!==undefined)out[k]=result[k];if(out.filesVerified===undefined&&Number.isSafeInteger(result.baseline?.filesVerified))out.filesVerified=result.baseline.filesVerified;const reasons=result.coverageAssessment?.reasons??result.reviewReasons;if(Array.isArray(reasons))out.reviewReasons=reasons.filter(v=>typeof v==='string');const issues=result.coverageAssessment?.completion?.unresolvedCatalogueIssues;if(Array.isArray(issues)&&issues.length)out.unresolvedCatalogueIssues=issues;return out;}
