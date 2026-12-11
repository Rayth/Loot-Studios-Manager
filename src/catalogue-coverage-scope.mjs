import {explicitScaleLabels,statueTitle} from './organisation-policy.mjs';
import {aliasKey,deliveryAlias} from './model-aliases.mjs';
// Shared by routine and historical completion. A missing scale is not a
// wildcard. Unknown aggregate scope requires actual archive inspection.
export const coveredCatalogueRow=r=>['direct-evidence','bulk-variant-present'].includes(r.status)&&Array.isArray(r.matchingFiles)&&r.matchingFiles.length>0&&r.matchingFiles.every(k=>typeof k==='string'&&k.length>0);
const validMaterial=c=>['Resin','FDM'].includes(c.material);
const validVariant=c=>typeof c.variant==='string'&&c.variant.length>0&&!c.variant.includes('(review)');
// Broad legacy individual deliveries can satisfy a narrower category only
// through their actually classified members, never by a reversed wildcard.
const narrowsPresupported=(c,x)=>['Presupported Solid','Presupported Hollow'].includes(c.variant)&&x.variant==='Presupported'&&['solid','hollow'].includes(x.field)&&x.field===c.field;
function variantScope(c,x){
 if(c.variant==='Aggregate')return c.field==null||c.field==='all';
 if(c.field==='slicer')return x.field==='slicer'&&(c.variant==='Lychee'||c.variant==='Chitubox'?c.variant===x.variant:true);
 return c.variant===x.variant||c.variant==='Presupported'&&['Presupported Solid','Presupported Hollow'].includes(x.variant)||narrowsPresupported(c,x);
}
function scaleScope(source,c,rows){
 const labels=explicitScaleLabels(source.filename);
 if(labels.length>1||c.scale!=null&&labels.length===1&&labels[0]!==c.scale&&!(c.scale==='Bust'&&/(?:^|[_ -])Bust(?:[_ .-]|$)/i.test(source.filename)))return [];
 if(c.scale!=null)return rows.filter(r=>r.context.scale===c.scale||r.context.scale===null&&(statueTitle(r.context.model)&&c.scale==='Statue'||explicitScaleLabels(r.filename).length===1&&explicitScaleLabels(r.filename)[0]===c.scale));
 if(c.scale!==null)return [];
 if(labels.length===1)return rows.filter(r=>r.context.scale===labels[0]||r.context.scale===null&&explicitScaleLabels(r.filename).length===1&&explicitScaleLabels(r.filename)[0]===labels[0]);
 const unscaled=rows.filter(r=>r.context.scale===null&&!explicitScaleLabels(r.filename).length);
 if(unscaled.length)return unscaled;
 // Historical single-model category All archives without a scale label
 // can describe the entire named model, not an arbitrary unscaled prop.
 // Require an exact delivery alias, a single model in the named group, and
 // every advertised context for that model; no fuzzy or cross-group match.
 if(c.kind==='category-archive'&&c.variant==='Aggregate'&&c.field==='all'&&!/(?:^|[_ -])Prop(?:[_ .-]|$)/i.test(source.filename)&&rows.length&&new Set(rows.map(r=>r.context.modelId)).size===1){
  const name=aliasKey(deliveryAlias(source.filename.replace(/^All[_ -]+/i,'')));
  if(name&&rows.some(r=>aliasKey(deliveryAlias(r.filename))===name||aliasKey(r.context.model)===name)&&rows.every(r=>r.context.scale!=null||explicitScaleLabels(r.filename).length===1))return rows;
 }
 return [];
}
export function catalogueAlternativeContexts(source,audit){
 if(source.selection==='selected'||!source.contexts?.length||source.contexts.some(c=>!['individual','category-archive','bundle-archive'].includes(c.kind)))return null;
 const individual=audit.filter(r=>r.context.kind==='individual');
 const groups=source.contexts.filter(c=>c.kind==='category-archive'&&c.group);
 const required=[];
 for(const c of source.contexts){
  if(c.kind==='individual'){
   const rows=individual.filter(r=>r.id===source.id&&JSON.stringify(r.context)===JSON.stringify(c));
   if(rows.length!==1||!rows.every(coveredCatalogueRow))return null;required.push(...rows);continue;
  }
  if(!validVariant(c)||c.kind==='category-archive'&&!c.group)return null;
  // Bundle-wide scale-less aliases only inherit a matching explicit named
  // category scope, never every individual delivery in the bundle.
  if(c.kind==='bundle-archive'&&c.scale===null){if(!groups.some(g=>g.material===c.material&&g.variant===c.variant&&g.scale===c.scale&&g.field===c.field))return null;continue;}
  if(!validMaterial(c)&&!(c.material===null&&c.kind==='category-archive'&&c.group))return null;
  const pool=individual.filter(r=>(c.kind==='bundle-archive'||c.group===r.context.group)&&(c.material===null||c.material===r.context.material));
  // An unspecified material is limited to an explicitly named group with
  // fully identified individual material contexts.
  if(!pool.length||pool.some(r=>!validMaterial(r.context)))return null;
  const scope=scaleScope(source,c,pool).filter(r=>variantScope(c,r.context));
  if(!scope.length||!scope.every(coveredCatalogueRow))return null;
  for(const row of scope){
   if(!narrowsPresupported(c,row.context)){required.push(row);continue;}
   const matchingFiles=row.concreteVariantFiles?.[c.variant];
   if(!Array.isArray(matchingFiles)||!matchingFiles.length||matchingFiles.some(k=>typeof k!=='string'||!k.length||!row.matchingFiles.includes(k)))return null;
   required.push({...row,matchingFiles,concreteVariant:c.variant});
  }
 }
 return required.length?[...new Map(required.map(r=>[JSON.stringify([r.id,r.context,r.concreteVariant??null]),{id:r.id,context:r.context,matchingFiles:r.matchingFiles,...(r.concreteVariant?{concreteVariant:r.concreteVariant}:{})}])).values()]:null;
}

// Recover a narrow category delivery when all its individual catalogue entries
// are present, but broad Supported entries lack the requested concrete variant.
// This is permission to inspect the actual archive, not to infer its contents.
export function concreteCategoryRecoveryScope(source,audit){
 if(source.selection!=='alternative'||source.contexts.length!==1||!/^\w.*\.(zip|7z|rar)$/i.test(source.filename))return null;
 const c=source.contexts[0];if(c.kind!=='category-archive'||!c.group||!validMaterial(c)||!c.scale||!['Presupported Solid','Presupported Hollow'].includes(c.variant)||c.field!==(c.variant==='Presupported Solid'?'solid':'hollow'))return null;
 const pool=audit.filter(r=>r.context.kind==='individual'&&r.context.group===c.group&&r.context.material===c.material);
 const scope=scaleScope(source,c,pool).filter(r=>variantScope(c,r.context));
 if(!scope.length||!scope.every(coveredCatalogueRow)||!scope.some(r=>narrowsPresupported(c,r.context)&&!r.concreteVariantFiles?.[c.variant]?.length)||!scope.some(r=>r.context.variant===c.variant||r.concreteVariantFiles?.[c.variant]?.length))return null;
 return [...new Set(scope.map(r=>r.id))].sort();
}
