"""Assemble exact tested core assets for PRIVATE review only, without building.
Requires an independently reviewed pin record, four hosted evidence ZIPs, the
candidate ZIP and the tested Git commit. No release manifest, upload, executable
launch, signature or licensing approval is produced. Complete runtime source
and SBOM delivery remain separate release gates.
"""
import argparse
from contextlib import ExitStack
import importlib.util
import json
from pathlib import Path
import re
import shutil
import subprocess
import zipfile

spec = importlib.util.spec_from_file_location('promoted', Path(__file__).with_name('verify-promoted-release-evidence.py'))
promoted = importlib.util.module_from_spec(spec)
spec.loader.exec_module(promoted)
base = promoted.base
require = base.require
LEGACY_HASH = base.INSTALLER['sha256']
HISTORICAL_CASES = [{'name': n, 'status': 'passed'} for n in ('reviewed-v26-install', 'reviewed-v26-to-v27-upgrade', 'reviewed-v26-upgrade-uninstall')]
MANUAL_CHECKS = {'existing-install-upgrade', 'settings-library-preserved', 'supplier-browser-and-login', 'library-scan', 'owned-bundle-download-or-update', 'restart-session-persistence', 'separate-standard-user-install'}


def verify_manual(record):
    m = record['manualAcceptance']
    require(record['manualAcceptancePending'] is False and m['status'] == 'maintainer-reported-passed'
            and m['runId'] == record['runId'] and m['sourceCommit'] == record['sourceCommit']
            and m['installerSha256'] == record['installer']['sha256']
            and re.fullmatch(r'\d{4}-\d{2}-\d{2}', m['date'])
            and m['checks'] == dict.fromkeys(MANUAL_CHECKS, 'passed'), 'Missing or mismatched manual acceptance')


def verify_historical(record, archive):
    pin = record['historicalUpgrade']
    require(pin['legacySha256'] == LEGACY_HASH and pin['cases'] == HISTORICAL_CASES
            and pin['installedFileChecks'] == 92, 'Unreviewed historical upgrade pin')
    with base.verified_zip(archive, pin['artifact']['sha256']) as z:
        require(z.namelist() == ['installer-safety.json'], 'Unexpected historical archive contents')
        s = base.read_json(z, 'installer-safety.json')
    require(s['schemaVersion'] == 1 and s['state'] == 'reviewed-v26-upgrade-passed'
            and s['sourceCommit'] == record['sourceCommit'] and str(s['runId']) == record['runId']
            and s['version'] == record['version'] and s['candidateSha256'] == record['installer']['sha256']
            and s['legacySha256'] == LEGACY_HASH and s['environment'] == 'github-hosted-windows'
            and s['cases'] == HISTORICAL_CASES, 'Historical upgrade identity or case mismatch')
    expected_ops = [('installer', 'reviewed-v26-install'), ('installer', 'reviewed-v26-to-v27-upgrade'),
                    ('candidate-payload-verified', 'reviewed-v26-to-v27-upgrade'),
                    ('uninstaller-launcher', 'reviewed-v26-upgrade-uninstall'),
                    ('uninstaller-postconditions', 'reviewed-v26-upgrade-uninstall')]
    ops = s['operations']
    require([(o['operation'], o['case']) for o in ops] == expected_ops and
            all(type(ops[i]['exitCode']) is int and ops[i]['exitCode'] == 0 for i in (0, 1, 3)) and
            ops[3]['waitedForTree'] is True and ops[2]['files'] == 92, 'Historical operations mismatch')
    final = {'complete': True, 'installKeyPresent': False, 'uninstallKeyPresent': False,
             'directoryPresent': False, 'shortcutsPresent': 0}
    require(ops[4]['final'] == final and type(ops[4]['elapsedMs']) is int and 0 <= ops[4]['elapsedMs'] <= 31000
            and type(ops[4]['polls']) is int and ops[4]['polls'] >= 1, 'Historical uninstall postconditions missing')


def verify_review(record, inputs):
    require(set(inputs) == {'build', 'safety', 'materials', 'historical'}, 'Expected four evidence archives')
    summary = promoted.verify(record, {n: inputs[n] for n in ('build', 'safety', 'materials')})
    verify_historical(record, inputs['historical'])
    verify_manual(record)
    return {**summary, 'historicalPassed': 3, 'installedFileChecks': 460, 'manualPassed': 7,
            'manualAcceptanceSource': 'maintainer-reported'}


def candidate_bytes(z, record, production, destination):
    installer = record['installer']
    data = base.read_json(z, 'inputs.json')
    require(data == {'version': record['version'], 'sourceCommit': record['sourceCommit'],
                     'files': {'candidate': {'name': installer['path'], 'size': installer['size'], 'sha256': installer['sha256']}},
                     'payload': production['files']}, 'Candidate test-input identity mismatch')
    require(set(n for n in z.namelist() if not n.endswith('/')) == {'candidate.exe', 'inputs.json', 'installer-safety-guest.ps1'}, 'Unexpected candidate inputs')
    require(z.getinfo('candidate.exe').file_size == installer['size'], 'Candidate size mismatch')
    with z.open('candidate.exe') as source, destination.open('xb') as out:
        shutil.copyfileobj(source, out)
    require(base.file_row(destination) == {k: installer[k] for k in ('size', 'sha256')}, 'Candidate bytes mismatch')


def exact_source(root, record, output):
    commit = record['sourceCommit']
    require(re.fullmatch('[0-9a-f]{40}', commit), 'Invalid tested source commit')
    require(base.git(root, 'cat-file', '-t', commit).strip() == b'commit', 'Not an exact Git commit')
    # Archive the accepted commit, never the current or working-tree files.
    require(not output.exists(), 'Source destination already exists')
    subprocess.run(['git', '-C', str(root), 'archive', '--format=zip', '--prefix=STL-Library-Manager/', '-o', str(output.resolve()), commit], check=True)
    prefix = 'STL-Library-Manager/'
    with zipfile.ZipFile(output) as z:
        require(z.comment == commit.encode() and z.testzip() is None, 'Source archive identity mismatch')
        require(all(n.startswith(prefix) and not n.startswith(prefix+'keep-these/') for n in z.namelist()), 'Unexpected source archive path')
        for n, key in [('package.json', 'packageSha256'), ('package-lock.json', 'lockSha256')]:
            require(base.digest(z.read(prefix+n)) == record[key], 'Tested manifest/lock hash mismatch: '+n)
        pkg = base.read_json(z, prefix+'package.json'); lock = base.read_json(z, prefix+'package-lock.json')
        require(pkg['version'] == lock['version'] == lock['packages']['']['version'] == record['version']
                and pkg['license'] == 'GPL-3.0-only' and pkg['build']['publish'] is None and pkg['build']['win']['sign'] is False
                and pkg['build']['downloadAlternateFFmpeg'] is True and pkg['build']['toolsets']['nsis'] == promoted.RUNTIME['nsisToolset']
                and lock['packages']['node_modules/electron']['version'] == promoted.RUNTIME['electron']
                and lock['packages']['node_modules/electron-builder']['version'] == promoted.RUNTIME['electronBuilder'], 'Tested source configuration mismatch')


BLOCKERS = ['Complete applicable runtime corresponding source and modification/relink materials; review durable recipient delivery.',
            'Generate matching lockfile SBOM and full final asset inventory; verify native PE metadata and signature status.',
            'Accept the actual versioned beta candidate, fresh audit, Windows tests and separate publication approval.']


def write_manifest(output, summary, record, asset_names):
    manifest = {'schemaVersion': 1, 'status': 'private-core-assets-only-not-release-approval', 'publicationAllowed': False,
                'version': record['version'], 'evidence': summary, 'blockers': BLOCKERS,
                'assets': base.write_checksums(output, asset_names)}
    manifest_name = 'PRIVATE-CANDIDATE-MANIFEST.json'
    (output/manifest_name).write_text(json.dumps(manifest, indent=2)+'\n', encoding='utf-8')
    names = sorted(set(asset_names)|{manifest_name})
    sums = ''.join(f"{base.file_row(output/n)['sha256']}  {n}\n" for n in names)
    (output/'SHA256SUMS.txt').write_text(sums, encoding='utf-8')
    require({p.name for p in output.iterdir()} == set(names)|{'SHA256SUMS.txt'} and
            json.loads((output/manifest_name).read_text(encoding='utf-8')) == manifest and
            all(base.file_row(output/n) == r for n, r in manifest['assets'].items()) and
            (output/'SHA256SUMS.txt').read_text(encoding='utf-8') == sums, 'Private asset verification failed')
    return manifest


def assemble(root, inputs, candidate, record, output):
    summary = verify_review(record, inputs)
    with ExitStack() as stack:
        z = stack.enter_context(base.verified_zip(candidate, record['candidateArtifact']['sha256']))
        b = stack.enter_context(base.verified_zip(inputs['build'], record['artifacts']['build']['sha256']))
        m = stack.enter_context(base.verified_zip(inputs['materials'], record['artifacts']['materials']['sha256']))
        production = base.read_json(b, 'production-files.json')
        name = f"STL-Library-Manager-{record['version']}"
        # New private directory only; no overwrite, no deletion on failure.
        output.mkdir()
        installer = record['installer']['path']; source = name+'-Source.zip'; materials = name+'-Third-Party-Materials.zip'
        candidate_bytes(z, record, production, output/installer)
        exact_source(root, record, output/source)
        with zipfile.ZipFile(output/source) as source_zip:
            require(z.read('installer-safety-guest.ps1').replace(b'\r\n', b'\n') == source_zip.read('STL-Library-Manager/scripts/installer-safety-guest.ps1').replace(b'\r\n', b'\n'), 'Tested guest script mismatch')
        base.make_zip(output/materials, {n:m.read(n) for n in base.LEGAL+['distribution-materials.json']})
        return write_manifest(output, summary, record, [installer, source, materials])


def main():
    p = argparse.ArgumentParser(description=__doc__)
    p.add_argument('--record', type=Path, required=True)
    for n in ('build', 'safety', 'materials', 'historical'): p.add_argument('--'+n, type=Path, required=True)
    p.add_argument('--root', type=Path); p.add_argument('--candidate', type=Path); p.add_argument('--output', type=Path)
    a = p.parse_args(); record = json.loads(a.record.read_text(encoding='utf-8'))
    inputs = {n:getattr(a,n) for n in ('build','safety','materials','historical')}
    if any(x is not None for x in (a.root,a.candidate,a.output)):
        require(all(x is not None for x in (a.root,a.candidate,a.output)), 'Assembly requires root, candidate and output together')
        result = assemble(a.root, inputs, a.candidate, record, a.output)
    else: result = verify_review(record, inputs)
    print(json.dumps(result, indent=2))


if __name__ == '__main__': main()
