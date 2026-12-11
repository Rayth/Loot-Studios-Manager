"""Reusable, offline verification of a promoted v27 candidate's retained evidence.

The caller must supply a separately reviewed/pinned record, never derive trust
from a downloaded archive. This is evidence validation, not legal, security
or publication approval. No executable is run or installed.
"""
import argparse
from contextlib import ExitStack
import importlib.util
import json
import re
from pathlib import Path

spec = importlib.util.spec_from_file_location('historical_release', Path(__file__).with_name('stage6c-release-dry-run.py'))
base = importlib.util.module_from_spec(spec)
spec.loader.exec_module(base)
require = base.require
RUNTIME = {**base.RUNTIME, 'electronBuilder': '27.0.0-alpha.17'}
PAYLOAD_CASES = {'fresh-candidate-install', 'silent-same-version-upgrade',
                 'ordinary-uninstall-and-reinstall', 'interrupted-upgrade-quarantine-and-reinstall'}
REMOVAL_CASES = {'ordinary-uninstall-and-reinstall', 'prepare-interruption-fresh-target'}


def verify_audit(audit):
    counts = audit.get('metadata', {}).get('vulnerabilities', {})
    require(audit.get('auditReportVersion') == 2 and audit.get('vulnerabilities') == {} and
            set(counts) == {'info', 'low', 'moderate', 'high', 'critical', 'total'} and
            all(type(v) is int and v == 0 for v in counts.values()) and 'error' not in audit,
            'Installed dependency audit not zero findings')


def verify_removal(safety):
    checks = [o for o in safety['operations'] if o['operation'] == 'uninstaller-postconditions']
    require(len(checks) == 2 and {o['case'] for o in checks} == REMOVAL_CASES,
            'Missing or duplicate removal observations')
    expected = {'complete': True, 'installKeyPresent': False, 'uninstallKeyPresent': False,
                'directoryPresent': False, 'shortcutsPresent': 0}
    for o in checks:
        require(o['final'] == expected and type(o['elapsedMs']) is int and 0 <= o['elapsedMs'] <= 31000
                and type(o['polls']) is int and o['polls'] >= 1, 'Uninstall postconditions not verified')


def verify_migration(m, commit):
    require(m['schemaVersion'] == 1 and m['sourceCommit'] == commit and m['scope'] == 'promoted-build'
            and m['builderVersion'] == RUNTIME['electronBuilder'] and m['publicationAllowed'] is False
            and m['promotionAllowed'] is False and m['templateLoads'] == 1 and m['updaterMarkerRemoved'] is True
            and m['status'] == 'built-awaiting-output-and-native-safety-verification'
            and m['templateModuleSha256'] == 'a9b365bf02cc290bbf18282acdff8178c1941b74bafe993456b3d071011fa216'
            and m['installSection'] == {'path': 'installSection.nsh', 'blob': 'ba85784c5ccb3b2390fa9931df17e5d6d20e37e4'}
            and m['templates'] == [
                {'path': 'include/installer.nsh', 'blob': 'b6dcc0d5b9c6634efd02b5a323096e424164ea35', 'counts': {'SetLnkAUMI': 5, 'UninstShortcut': 2, 'UninstAppUserModelId': 0}},
                {'path': 'uninstaller.nsh', 'blob': '5288b27e1eea057d4df42d0c15307dc59bd0b127', 'counts': {'SetLnkAUMI': 0, 'UninstShortcut': 2, 'UninstAppUserModelId': 1}}],
            'Unexpected promoted native migration identity')


def verify(record, inputs):
    require(record['schemaVersion'] == 1 and record['publicationAllowed'] is False and
            record['status'] == 'promoted-build-accepted-not-release-approval', 'Expected reviewed evidence pin record')
    version, commit, run, installer = (record[n] for n in ('version','sourceCommit','runId','installer'))
    match = re.fullmatch(r'(0|[1-9]\d{0,4})\.(0|[1-9]\d{0,4})\.(0|[1-9]\d{0,4})(?:-beta\.([1-9]\d{0,4}))?', version)
    require(match and all(int(x) <= 65535 for x in match.groups() if x is not None) and
            re.fullmatch('[0-9a-f]{40}', commit) and re.fullmatch('[1-9][0-9]*', run) and
            installer['path'] == f'STL-Library-Manager-{version}-Windows-x64-Setup.exe' and
            type(installer['size']) is int and installer['size'] > 0 and re.fullmatch('[0-9a-f]{64}', installer['sha256']),
            'Invalid candidate identity')
    require(set(inputs) == set(record['artifacts']) == {'build', 'safety', 'materials'}, 'Expected three retained evidence archives')
    with ExitStack() as stack:
        z = {n: stack.enter_context(base.verified_zip(inputs[n], record['artifacts'][n]['sha256'])) for n in inputs}
        prod, dist = base.verify_installer_evidence(z['build'], z['safety'], z['materials'],
            version=version, commit=commit, run=run, installer=installer, runtime=RUNTIME)
        verify_audit(base.read_json(z['build'], 'npm-audit.json'))
        safety = base.read_json(z['safety'], 'installer-safety.json')
        require(safety['environment'] == 'github-hosted-windows' and safety['cases'] == record['safetyCases'] and
                {o['case'] for o in safety['operations'] if o['operation'] == 'candidate-payload-verified'} == PAYLOAD_CASES,
                'Unexpected native safety cases')
        verify_removal(safety)
        migration = base.read_json(z['build'], 'v27-native-migration.json')
        verify_migration(migration, commit)
        require(migration == record['migration'] and prod['runtimeFFmpeg'] == record['runtimeFFmpeg'], 'Reviewed runtime/migration record mismatch')
        require(z['build'].read('distribution-materials.json') == z['materials'].read('distribution-materials.json'), 'Distribution manifest bytes differ')
        return {'status':'evidence-verified-not-release-approval','publicationAllowed':False,'sourceCommit':commit,'runId':run,
                'installer':installer,'auditFindings':0,'safetyPassed':23,'safetyNotRun':2,
                'installedFileChecks':368,'productionFiles':len(prod['files']),'distributionMaterials':len(dist['files'])}


def main():
    p = argparse.ArgumentParser(description=__doc__)
    p.add_argument('--record', type=Path, required=True)
    for name in ('build','safety','materials'): p.add_argument('--'+name, type=Path, required=True)
    a = p.parse_args()
    result = verify(json.loads(a.record.read_text(encoding='utf-8')), {n:getattr(a,n) for n in ('build','safety','materials')})
    print(json.dumps(result, indent=2))


if __name__ == '__main__': main()
