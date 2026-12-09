// Test infrastructure only. Do not resolve or relax application storage paths.
import {appendFileSync, lstatSync, mkdtempSync, realpathSync} from 'node:fs';
import {tmpdir} from 'node:os';
import {join, resolve} from 'node:path';
import {pathToFileURL} from 'node:url';

export function createCanonicalTestTemp(base = tmpdir()) {
  const canonical = realpathSync.native(base);
  if (!lstatSync(canonical).isDirectory()) throw Error('Test temp root is not a directory.');
  const created = mkdtempSync(join(canonical, 'stl-ci-tests-'));
  const result = realpathSync.native(created);
  if (/[\r\n]/.test(result)) throw Error('Invalid test temp path.');
  return result;
}

export function prepareCiTemp(env = process.env) {
  if (env.GITHUB_ACTIONS !== 'true' || env.RUNNER_ENVIRONMENT !== 'github-hosted' || env.RUNNER_OS !== 'Windows' || !env.GITHUB_ENV) throw Error('Only the hosted Windows build job may prepare CI temp.');
  const root = createCanonicalTestTemp();
  appendFileSync(env.GITHUB_ENV, `TEMP=${root}\nTMP=${root}\nTMPDIR=${root}\n`, 'utf8');
  return root;
}

if (process.argv[1] && import.meta.url === pathToFileURL(resolve(process.argv[1])).href) {
  console.log('Canonical test temporary directory: ' + prepareCiTemp());
}
