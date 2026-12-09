// Coalesce UI-only notices. Structural state changes bypass the progress limit.
/**
 * @template {{notice?:string}} State
 * @template [Timer=ReturnType<typeof setTimeout>]
 * @param {()=>State} read
 * @param {(state:State)=>void} emit
 * @param {{interval?:number,now?:()=>number,schedule?:(fn:()=>void,ms:number)=>Timer,cancel?:(timer:Timer)=>void}} [options]
 */
export function createStatePublisher(read,emit,{interval=250,now=Date.now,schedule=setTimeout,cancel=clearTimeout}={}){
 let last=null,lastKey=null,lastTime=-Infinity,timer=null;
 function clear(){if(timer!==null){cancel(timer);timer=null;}}
 function publish(){const state=read(),serialized=JSON.stringify(state);const {notice,...structural}=state,key=JSON.stringify(structural);if(serialized===last){clear();return;}const elapsed=now()-lastTime;if(key!==lastKey||elapsed>=interval){clear();last=serialized;lastKey=key;lastTime=now();emit(state);return;}if(timer===null)timer=schedule(()=>{timer=null;publish();},Math.max(0,interval-elapsed));}
 return {publish,dispose:clear};
}
// Complete evidence remains on disk; only the routine outcome crosses IPC.
/**
 * @typedef {{schemaVersion:number,status:string,bundle:string,stage?:string,error?:string,limitation?:string,filesVerified?:number,newFiles?:number,bytesRemoved?:number,publicationPerformed?:boolean,managementUpdated?:boolean,cleanupPerformed?:boolean,bundleCompleted?:boolean,coverageVerified?:boolean,evidencePath?:string,supersessions?:unknown,supersessionError?:string,diagnosticCleanup?:unknown,catalogueCapture?:{matched:boolean,stable:boolean,attempts:number},catalogueChanges?:Record<string,unknown>,reviewReasons?:string[],unresolvedCatalogueIssues?:unknown[]}} ReassessmentSummary
 * @returns {ReassessmentSummary}
 */
export function reassessmentSummary(result){/** @type {ReassessmentSummary} */ const out={schemaVersion:result.schemaVersion,status:result.status,bundle:result.bundle};for(const k of ['stage','error','limitation','filesVerified','newFiles','bytesRemoved','publicationPerformed','managementUpdated','cleanupPerformed','bundleCompleted','coverageVerified','evidencePath','supersessions','supersessionError','diagnosticCleanup'])if(result[k]!==undefined)out[k]=result[k];if(out.filesVerified===undefined&&Number.isSafeInteger(result.baseline?.filesVerified))out.filesVerified=result.baseline.filesVerified;if(result.catalogueCapture){out.catalogueCapture={matched:result.catalogueCapture.matched,stable:result.catalogueCapture.stable,attempts:result.catalogueCapture.observations.length};}if(result.catalogueChanges){const {removedSources,missingReferenceCandidates,...counts}=result.catalogueChanges;out.catalogueChanges=counts;}const reasons=result.coverageAssessment?.reasons??result.reviewReasons;if(Array.isArray(reasons))out.reviewReasons=reasons.filter(v=>typeof v==='string');const issues=result.coverageAssessment?.completion?.unresolvedCatalogueIssues;if(Array.isArray(issues)&&issues.length)out.unresolvedCatalogueIssues=issues;return out;}
