import {aliasKey} from './model-aliases.mjs';
// The supplier explicitly distinguishes print-bed configurations. Preserve the
// entire relative component hierarchy after the configuration, never flatten
// two variants into a common target. Require a model-labelled configuration
// or an exact generic Large/Small Printers folder within a verified model.
export function printerConfiguration(originalPath,model,aliases=[]){
 const folders=String(originalPath??'').split('/').slice(0,-1),names=[model,...aliases].map(aliasKey).filter(s=>s.length>=3);
 const hits=folders.flatMap((f,i)=>{const m=/^(.*?)(large|small)[ _-]*printers?$/i.exec(f);if(!m)return [];const prefix=aliasKey(m[1]);if(prefix&&!names.some(n=>n===prefix||n.startsWith(prefix)&&prefix.length>=5))return [];return [{index:i,label:m[2].toLowerCase()==='large'?'Large Printers':'Small Printers'}];});
 if(hits.length!==1)return null;return [hits[0].label,...folders.slice(hits[0].index+1)];
}
// A declared print set may deliberately contain solid parts in the hollow
// configuration. The outer supplier delivery identifies the set; preserve
// the explicit component folders instead of reclassifying individual parts.
// This exception is never used for ordinary contradictory archive labels.
export function configuredSupportVariant(context,delivery,member){
 const field=context?.field,expected=field==='hollow'?'Presupported Hollow':field==='solid'?'Presupported Solid':null;
 if(!expected||context.kind!=='individual'||context.material!=='Resin'||context.variant!==expected+' (review)'||!context.modelId||!context.model||!delivery?.contexts?.some(c=>JSON.stringify(c)===JSON.stringify(context))||! /\.(?:zip|rar|7z)$/i.test(delivery.filename??'')||member.archiveCRCVerified!==true||! /^[A-F0-9]{8}$/.test(member.expectedCRC32??'')||member.crc32!==member.expectedCRC32||!Number.isSafeInteger(member.bytes)||member.bytes<1||! /^[a-f0-9]{64}$/.test(member.sha256??'')||! /\.(?:stl|obj)$/i.test(member.originalPath??''))return null;
 const stem=delivery.filename.replace(/\.[^.]+$/,''),tokens=stem.split(/[_ .-]+/).map(s=>s.toLowerCase());if(!tokens.includes(field)||tokens.includes(field==='hollow'?'solid':'hollow'))return null;
 const parts=member.originalPath.split('/'),folder=parts.slice(0,-1).findIndex(p=>aliasKey(p.replace(/\.(?:zip|7z|rar)$/i,''))===aliasKey(stem));
 if(folder<0)return null;
 const configuration=printerConfiguration(parts.slice(folder+1).join('/'),context.model);if(!configuration)return null;
 // Support must be explicit in the component itself, not inferred solely
 // from a set name. An opposite component label is accepted only in a
 // dedicated, explicitly named component subfolder, not a conflicting leaf.
 const component=parts.slice(folder+1).join('/'),label=aliasKey(component),leaf=aliasKey(parts.at(-1));
 if(/unsupported|nosupport|readytoslice/.test(label)||!/supported/.test(label))return null;
 const opposite=field==='hollow'?'solid':'hollow';
 if(label.includes(opposite)&&!configuration.slice(1).some(p=>aliasKey(p).includes('supported'+opposite)||aliasKey(p).includes(opposite+'supported')))return null;
 if(label.includes('hollow')&&label.includes('solid'))return null;
 if(leaf.includes(opposite)&&!configuration.slice(1).some(p=>aliasKey(p).includes(opposite)))return null;
 return expected;
}

// Explicit supplier labels describe an alternative print configuration, not
// a material, scale or support variant. Do not infer it from mesh geometry.
export function uncutConfiguration(row){
 const marked=s=>/(?:^|[\s_./\\-])(?:no[ _-]*cuts?|one[ _-]*piece)(?=$|[\s_./\\-])/i.test(String(s??'').replace(/([a-z0-9])([A-Z])/g,'$1 $2'));
 return row?.role==='print'&&(marked(row.originalPath)||marked(row.sourceFilename)||marked(row.modelVariation))?'No Cuts':null;
}

// Read the fixed configuration segment from an already verified destination.
// This also covers an archive-level label which is absent from its leaf path.
export function uncutDestination(row){
 if(row?.role!=='print'||!row.variant||typeof row.proposedPath!=='string')return null;
 const parts=row.proposedPath.split(/[\\/]/),i=parts.lastIndexOf(row.variant);
 return i>=0&&i<parts.length-2&&parts[i+1]==='No Cuts'?'No Cuts':null;
}
