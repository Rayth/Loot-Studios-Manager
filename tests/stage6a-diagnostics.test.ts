import test from 'node:test';
import assert from 'node:assert/strict';
import {readFileSync,mkdtempSync,writeFileSync,rmSync} from 'node:fs';
import {tmpdir} from 'node:os';
import {join} from 'node:path';
import {auditIsClean,diagnosticCommands,collectReleaseDiagnostics} from '../scripts/diagnose-release.mjs';
import {parseStableVersion} from '../scripts/probe-release-dependencies.mjs';
const read=(p:string)=>readFileSync(new URL('../'+p,import.meta.url),'utf8');
test('release diagnostics require an actual successful audit with no moderate-or-higher vulnerabilities',()=>{
 const clean=JSON.stringify({metadata:{vulnerabilities:{info:0,low:0,moderate:0,high:0,critical:0,total:0}}});
 assert.equal(auditIsClean(0,clean),true);
 for(const output of ['', '{}','{"error":{"message":"registry unavailable"}}','{"metadata":{"vulnerabilities":{"moderate":0,"high":0}}}','{"metadata":{"vulnerabilities":{"moderate":0,"high":1,"critical":0}}}'])assert.equal(auditIsClean(0,output),false);
 for(const status of [1,2,null])assert.equal(auditIsClean(status,clean),false);
});
test('diagnostic collection retains strict release checks and does not invoke package installation',()=>{
 assert.deepEqual(diagnosticCommands.map(c=>c.args[0]),['audit','ls','run','run']);
 assert.ok(diagnosticCommands[0].args.includes('--include=dev'));assert.ok(diagnosticCommands[0].args.includes('--audit-level=moderate'));
 const pkg=JSON.parse(read('package.json'));assert.equal(pkg.scripts.typecheck,'tsc --noEmit');
 assert.equal(JSON.parse(read('tsconfig.json')).compilerOptions.strict,true);
 assert.equal(pkg.scripts['audit:release'],'npm audit --include=dev --audit-level=moderate');
 assert.match(read('.github/workflows/release-preparation.yml'),/inputs\.sign && needs\.build\.outputs\.audit-ok == 'true' && needs\.build\.outputs\.typecheck-ok == 'true'/);
 assert.match(read('.gitignore'),/^stage6a-diagnostics\/$/m);
});

test('dependency probe accepts stable version returned as scalar or singleton array and rejects ambiguity',()=>{
 for(const value of ['"26.18.0"','["26.18.0"]','[\n  "26.18.0"\n]'])assert.equal(parseStableVersion(value),'26.18.0');
 for(const value of ['', '[]', '["26.18.0","26.18.1"]','"27.0.0-alpha.17"','{"version":"26.18.0"}','[null]','26.18.0','["26.18.0;bad"]'])assert.equal(parseStableVersion(value),null);
});

test('production and test typechecks retain strict options and independent reporting',()=>{
 const pkg=JSON.parse(read('package.json'));
 const production=JSON.parse(read('tsconfig.json'));
 const tests=JSON.parse(read('tsconfig.tests.json'));
 assert.deepEqual(production.include,['src/**/*.ts']);
 assert.equal(production.compilerOptions.strict,true);
 assert.equal(production.compilerOptions.noEmit,true);
 assert.deepEqual(tests,{extends:'./tsconfig.json',include:['tests/**/*.ts']});
 assert.equal(pkg.scripts['typecheck:tests'],'tsc --noEmit -p tsconfig.tests.json');
 assert.equal(pkg.scripts['typecheck:all'],'npm run typecheck && npm run typecheck:tests');
 assert.equal(pkg.scripts.test,'node --test tests/*.test.ts');
 assert.deepEqual(diagnosticCommands.filter(c=>c.name.startsWith('typecheck')), [
  {name:'typecheck',args:['run','typecheck']},
  {name:'typecheck-tests',args:['run','typecheck:tests'],advisory:true}
 ]);
 const workflow=read('.github/workflows/release-preparation.yml');
 assert.match(workflow,/typecheck-ok: \$\{\{ steps\.typecheck\.outcome == 'success' \}\}/);
 assert.match(workflow,/id: typecheck-tests\s+continue-on-error: true/);
 assert.match(workflow,/npm run typecheck:tests/);
 assert.match(workflow,/release\/evidence\/typecheck-tests\.txt/);
 assert.doesNotMatch(workflow,/needs\.build\.outputs\.typecheck-tests/);
 });

test('diagnostic collector reports test failures without clearing required failures',()=>{
 const root=mkdtempSync(join(tmpdir(),'stl-split-diagnostics-'));
 try{
  writeFileSync(join(root,'package.json'),JSON.stringify({version:'1.0.19'}));
  writeFileSync(join(root,'package-lock.json'),JSON.stringify({lockfileVersion:3,packages:{}}));
  const cli=join(root,'mock-npm.cjs');
  for(const mode of ['clean-required','production-fail','audit-fail']){
   writeFileSync(cli,`const args=process.argv.slice(2);const mode=${JSON.stringify(mode)};
   if(args[0]==='audit'){console.log(JSON.stringify({metadata:{vulnerabilities:{moderate:mode==='audit-fail'?1:0,high:0,critical:0}}}));process.exitCode=mode==='audit-fail'?1:0;}
   else if(args[0]==='ls'){console.log('{}');}
   else if(args[1]==='typecheck:tests'){console.log('test typing debt');process.exitCode=2;}
   else if(args[1]==='typecheck'){process.exitCode=mode==='production-fail'?2:0;}
   else{process.exitCode=99;}`);
   const {output,summary}=collectReleaseDiagnostics(root,cli);
   assert.equal(summary.passed,mode==='clean-required');
   assert.equal(summary.allChecksPassed,false);
   const testCheck=summary.results.find(r=>r.name==='typecheck-tests');
   assert.ok(testCheck);assert.equal(testCheck.advisory,true);assert.equal(testCheck.passed,false);
   assert.match(readFileSync(join(output,'typecheck-tests.txt'),'utf8'),/test typing debt/);
   assert.equal(readFileSync(join(output,'typecheck.txt'),'utf8'),'');
  }
 }finally{rmSync(root,{recursive:true,force:true});}
});
