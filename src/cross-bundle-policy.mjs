// A verified independent bundle need not wait for pending catalogue entries.
// Name matches are leads only; preserve them for later comparison. Any real
// matching file, incomplete scan or unknown scope remains blocking.
export function resolveNoExistingMatch(review,libraryComparison){
 if(!review||review.required!==true||!Array.isArray(review.candidates)||!libraryComparison||libraryComparison.complete!==true||libraryComparison.issueCount!==0||!Array.isArray(libraryComparison.matches)||libraryComparison.matches.length)return review;
 if(review.candidates.some(c=>c?.evidence!=='Legacy model-name match only; compare supplier IDs and actual hashes'))return review;
 return {...review,complete:true,candidates:[],deferredCandidates:review.candidates,disposition:'no-existing-file-match',note:'Complete local file fingerprint comparison found no existing match. Future bundle overlap review remains deferred; no file was removed.'};
}
