// Derive aliases from official individual delivery names, not fuzzy title
// guesses. A complete leading token sequence is required for member names.
export const aliasKey=s=>String(s??'').normalize('NFKD').replace(/\p{M}/gu,'').toLowerCase().replace(/[^a-z0-9]/g,'');
export function memberLabel(s){return String(s??'').replace(/\.[^.]+$/,'').replace(/_/g,' ').replace(/\b(?:\d+\s*mm|Epic[ -]*Scale|FDM|Resin|No\s*Support(?:s|ed)?|Un\s*Supported|Pre\s*Supported|Supported|Ready\s*To\s*Slice|Chitubox|Lychee|Slicer|3MF)\b/gi,' ').trim();}
export function deliveryAlias(filename){return memberLabel(filename).replace(/\b(?:Hollow|Solid)\b/gi,' ').trim();}
export function prefixLength(label,aliases){const tokens=label.split(/[\s-]+/).filter(Boolean);let used=0;for(let i=1;i<=tokens.length;i++)if(aliases.some(a=>aliasKey(a)===aliasKey(tokens.slice(0,i).join(' '))))used=i;return used;}
export function officialAliases(c,plan){const result=[c.model,c.model?.replace(/\bfreebie\b/ig,'')];for(const r of plan.rows){if(r.contexts.some(x=>x.kind==='individual'&&x.modelId===c.modelId))result.push(deliveryAlias(r.filename));}return [...new Map(result.filter(a=>aliasKey(a).length>=3).map(a=>[aliasKey(a),a])).values()];}
