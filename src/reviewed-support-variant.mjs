import {aliasKey} from './model-aliases.mjs';
import {configuredSupportVariant} from './printer-configuration.mjs';
import {variantOf} from './file-classification.mjs';
// A review-labelled solid/hollow link is not a new print variant. Only the
// exact selected individual Resin archive and a corroborating printable
// member may establish its concrete variant. Never extend aggregate coverage.
export function reviewedSupportVariant(context,source,member){
 if(source?.selection==='selected'&&source.id===member?.sourceId&&member.sourceFilename===source.filename){const configured=configuredSupportVariant(context,source,member);if(configured)return configured;}
 const field=context?.field,expected=field==='solid'?'Presupported Solid':field==='hollow'?'Presupported Hollow':null;
 if(!expected||context.kind!=='individual'||context.material!=='Resin'||context.variant!==expected+' (review)'||!context.modelId||!context.model||source?.selection!=='selected'||source.contexts?.length!==1||JSON.stringify(source.contexts[0])!==JSON.stringify(context)||member?.sourceId!==source.id||member.sourceFilename!=null&&member.sourceFilename!==source.filename||!Number.isSafeInteger(member.bytes)||member.bytes<1||!/^[a-f0-9]{64}$/.test(member.sha256??'')||! /\.(?:zip|rar|7z)$/i.test(source.filename)||! /\.(?:stl|obj)$/i.test(member.originalPath??''))return null;
 const stem=source.filename.replace(/\.[^.]+$/,''),labels=stem.split(/[_ .-]+/).map(x=>x.toLowerCase());
 if(!labels.includes(field)||labels.includes(field==='solid'?'hollow':'solid')||!member.originalPath.split('/').slice(0,-1).some(p=>aliasKey(p)===aliasKey(stem))||variantOf(member.originalPath,'printable')!==expected)return null;
 return expected;
}
