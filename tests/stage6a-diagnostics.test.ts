import test from 'node:test';
import assert from 'node:assert/strict';
import {readFileSync} from 'node:fs';
import {auditIsClean,diagnosticCommands} from '../scripts/diagnose-release.mjs';
import {parseStableVersion} from '../scripts/probe-release-dependencies.mjs';
const read=(p:string)=>readFileSync(new URL('../'+p,import.meta.url),'utf8');
test('release diagnostics require an actual successful audit with no moderate-or-higher vulnerabilities',()=>{
 const clean=JSON.stringify({metadata:{vulnerabilities:{info:0,low:0,moderate:0,high:0,critical:0,total:0}}});
 assert.equal(auditIsClean(0,clean),true);
 for(const output of ['', '{}','{"error":{"message":"registry unavailable"}}','{"metadata":{"vulnerabilities":{"moderate":0,"high":0}}}','{"metadata":{"vulnerabilities":{"moderate":0,"high":1,"critical":0}}}'])assert.equal(auditIsClean(0,output),false);
 for(const status of [1,2,null])assert.equal(auditIsClean(status,clean),false);
});
test('diagnostic collection retains strict release checks and does not invoke package installation',()=>{
 assert.deepEqual(diagnosticCommands.map(c=>c.args[0]),['audit','ls','run']);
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
