import test from 'node:test';
import assert from 'node:assert/strict';
import {readFileSync} from 'node:fs';
import {assertReleaseVersion,assertLockedReleaseVersion} from '../scripts/release-version.mjs';
import {auditSummary} from '../scripts/locked-beta-audit.mjs';
const read=(p:string)=>readFileSync(new URL('../'+p,import.meta.url),'utf8');
test('release pipeline accepts canonical stable and beta versions only, within native version bounds',()=>{
 for(const v of ['1.0.20','1.0.21-beta.1','0.0.0','65535.65535.65535-beta.65535'])assert.equal(assertReleaseVersion(v),v);
 for(const v of [null,123,'v1.0.20','01.0.20','1.0.20-beta.0','1.0.20-beta.01','1.0.20-alpha.1','1.0.20+build','1.0.20\n','1.0.20/evil','65536.0.0','1.0.20-beta.65536'])assert.throws(()=>assertReleaseVersion(v),/Unexpected/);
});
test('all three lockfile and manifest version fields must agree before building',()=>{
 const version='1.0.21-beta.1',pkg={version},lock={version,packages:{'':{version}}};
 assert.equal(assertLockedReleaseVersion(pkg,lock),version);
 assert.throws(()=>assertLockedReleaseVersion(pkg,{...lock,version:'1.0.21'}),/disagree/);
 assert.throws(()=>assertLockedReleaseVersion(pkg,{...lock,packages:{}}),/disagree/);
 assert.equal(assertLockedReleaseVersion(JSON.parse(read('package.json')),JSON.parse(read('package-lock.json'))),'1.0.20');
});
test('locked beta audit fails closed for vulnerabilities, bad JSON, audit failures or mutated package files',()=>{
 const before={package:'a'.repeat(64),lock:'b'.repeat(64)};
 const input={sourceCommit:'c'.repeat(40),version:'1.0.20',before,after:before,status:0,stdout:JSON.stringify({metadata:{vulnerabilities:{moderate:0,high:0,critical:0}}})};
 const good=auditSummary(input);assert.equal(good.status,'lockfile-audit-clean-native-acceptance-pending');assert.equal(good.publicationAllowed,false);
 for(const patch of [{status:1},{failed:true},{stdout:'bad'},{stdout:'{}'},{stdout:JSON.stringify({metadata:{vulnerabilities:{moderate:1,high:0,critical:0}}})},{after:{...before,lock:'x'}}]){const bad=auditSummary({...input,...patch});assert.equal(bad.status,'lockfile-audit-blocked');assert.equal(bad.publicationAllowed,false);}
 assert.throws(()=>auditSummary({...input,sourceCommit:'unknown'}),/Invalid source identity/);
});
test('beta evidence workflow is read-only, retains failures, and existing release gate is closed',()=>{
 const audit=read('.github/workflows/beta-dependency-audit.yml'),release=read('.github/workflows/release-preparation.yml');
 assert.match(audit,/if: always\(\)/);assert.match(audit,/node scripts\/locked-beta-audit.mjs/);assert.doesNotMatch(audit,/contents: write|npm ci|npm install|gh release create|dist:win/);
 assert.match(release,/distribution-approved: 'false'/);assert.match(release,/node scripts\/release-version.mjs/);assert.match(release,/needs\.build\.outputs\.distribution-approved == 'true'/);
});
