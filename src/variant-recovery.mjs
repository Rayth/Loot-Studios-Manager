import {createHash} from 'node:crypto';
const hash=plan=>createHash('sha256').update(JSON.stringify(plan)).digest('hex');
// Only main-process, freshly revalidated audit evidence may be used here.
// The unchanged base plan remains the identity of the initial staging trial.
export function missingVariantPlan(plan,audit,{allowSelectedMissing=false,deferCandidateIds=[]}={}){
 if(!audit||audit.bundle!==plan.bundle||audit.planHash!==hash(plan)||audit.coverageVerified!==false||audit.publicationPerformed!==false||audit.previewOnly!==true||!Array.isArray(audit.coverage?.fallbackCandidates)||!Array.isArray(audit.coverage?.rows))throw Error('Recovery audit is not compatible with the reviewed base plan.');
 const requested=[...new Set(audit.coverage.fallbackCandidates)].sort();
 if(!Array.isArray(deferCandidateIds)||new Set(deferCandidateIds).size!==deferCandidateIds.length||deferCandidateIds.some(id=>!requested.includes(id))||deferCandidateIds.length&&!allowSelectedMissing)throw Error('Invalid deferred comparison candidate scope.');
 const candidates=requested.filter(id=>!(allowSelectedMissing&&plan.rows.some(r=>r.id===id&&r.selection==='selected'&&audit.coverage.rows.some(a=>a.id===id&&a.status==='fallback-needed'))));
 if(!candidates.length)return null;
 const byId=new Map(plan.rows.map(r=>[r.id,r]));
 if(byId.size!==plan.rows.length)throw Error('Duplicate candidate identity.');
 for(const id of candidates){const r=byId.get(id);if(!/^[a-f0-9]{24}$/.test(id)||!r||r.selection!=='fallback'||!r.contexts.some(c=>c.kind==='individual')||!audit.coverage.rows.some(a=>a.id===id&&a.status==='fallback-needed'&&r.contexts.some(c=>c.kind==='individual'&&JSON.stringify(c)===JSON.stringify(a.context))))throw Error('Recovery candidate is not an audited individual fallback.');}
 const ids=candidates.filter(id=>!deferCandidateIds.includes(id));
 if(!ids.length)return null;
 const target=new Set(ids);
 // Do not change contexts, filenames or source IDs. Unselected rows remain
 // available for classification aliases, but never participate in transfers.
 const rows=plan.rows.map(r=>({...r,selection:target.has(r.id)?'selected':'alternative'}));
 return {...plan,rows,counts:{candidates:rows.length,selected:ids.length,fallback:0,alternative:rows.length-ids.length},recoveryScope:{basePlanHash:hash(plan),candidateIds:ids,...(deferCandidateIds.length?{deferredComparisonIds:[...deferCandidateIds].sort()}: {})},issues:[...plan.issues,'Targeted missing-variant recovery only; original staging and full coverage remain separate.']};
}
