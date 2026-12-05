import { readFileSync } from 'node:fs';
import { join,resolve } from 'node:path';
import { categories,reconcile } from './catalogue.ts';
import { loadSettings } from './settings.mjs';
function read(file:string){return readFileSync(file,'utf8').replace(/^\uFEFF/,'');}
try {
 const args=process.argv.slice(2);let root:string|undefined,snapshot:string|undefined,category:string|undefined;let all=false,json=false;
 for(let i=0;i<args.length;i++){
  const arg=args[i];if(arg==='--help'){console.log('Usage: npm start -- [--root E:\\STL] [--snapshot DIRECTORY] [--category "Loot Rewards"] [--all] [--json]');process.exit(0);}
  if(arg==='--all')all=true;else if(arg==='--json')json=true;else if(['--root','--snapshot','--category'].includes(arg)){const v=args[++i];if(!v||v.startsWith('--'))throw new Error('Missing value for '+arg);if(arg==='--root')root=v;else if(arg==='--snapshot')snapshot=resolve(v);else category=v;}else throw new Error('Unknown argument: '+arg);
 }
 if(category&&!categories.includes(category as typeof categories[number]))throw new Error('Unknown category: '+category);
 if(!snapshot&&process.platform!=='win32')throw new Error('Use --snapshot DIRECTORY for offline tests on non-Windows systems');
 root=root??(snapshot?'E:\\STL':loadSettings()?.libraryRoot);
 if(!root)throw new Error('Select a library folder in npm run desktop, or pass --root explicitly.');
 const management=snapshot??join(root,'Loot Studios','_Management');
 const required=[snapshot?join(snapshot,'MASTER_INSTRUCTIONS.md'):join(root,'MASTER_INSTRUCTIONS.md'),join(management,'INSTRUCTIONS.md'),join(management,'Scripts','README.md')];
 for(const f of required)if(!read(f).trim())throw new Error('Empty instruction file: '+f);
 const load=(n:string):unknown=>JSON.parse(read(join(management,n+'.json')));
 const report=reconcile(root,load('inventory'),load('processing-queue'),load('missing-content-register'));
 const eligible=report.decisions.filter(d=>d.state==='ready'&&(!category||d.category===category));
 const warnings=['Read-only preview: no scripts, downloads, or library writes.','Approved new naming, Free Viking Pack classification and Special Projects rules differ from saved instructions and PowerShell path logic. Live processing is disabled until reconciled.','Catalogue path checks only; actual filesystem collisions, archive classification and supplier membership are not verified.','Existing completed paths remain unchanged.'];
 if(report.unknownQueue.length)warnings.push('Queue contains URLs not in inventory; inspect before live processing.');
 if(json)console.log(JSON.stringify({...report,next:eligible[0]??null,selectedCategory:category??null,warnings},null,2));
 else {console.log('Loot Studios Library Manager 0.5.5 - READ-ONLY\n');console.log('Owned:',report.owned,'| Queue entries:',report.queueEntries);console.table(report.totals);console.log('Missing-content records:',report.missingContentItems);console.log('Selected category:',category??'All');console.log('Eligible:',eligible.length);console.log('Next:',eligible[0]?.bundle??'None');if(eligible[0])console.log('Destination:',eligible[0].proposedPath);console.table((all?report.decisions.filter(d=>!category||d.category===category):eligible.slice(0,10)).map(d=>({release:d.release_date,bundle:d.bundle,state:d.state,destination:d.proposedPath??d.savedPath,review:d.reasons.concat(d.reviewFlags).join('; ')})));for(const w of warnings)console.log('NOTE:',w);}
} catch(e){console.error('STOP:',(e as Error).message);process.exitCode=1;}
