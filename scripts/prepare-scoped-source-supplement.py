"""Offline, fixed-candidate Stage 6C source supplement. Never publish or rebuild.

The historical dry-run manifest remains immutable. Its asset hashes are carried
forward as historical evidence, not presented as newly verified binary bytes.
"""
import argparse
import importlib.util
import json
from pathlib import Path
import tempfile
import zipfile
import shutil


def sibling(name, filename):
    spec = importlib.util.spec_from_file_location(name, Path(__file__).with_name(filename))
    module = importlib.util.module_from_spec(spec)
    spec.loader.exec_module(module)
    return module


dry = sibling('dry_run', 'stage6c-release-dry-run.py')
collector = sibling('chromium_collector', 'collect-chromium-source.py')
BASE = (16417648060, '4d7461027b16743eae8f938fc6a90d725c5932165440fc469c09472357260b3d')
SCOPE = (16426324759, '6abd4ed958a2831c4b5b5bc9b13f24f4f79d765207b3777a8e1c443e8a09643b')
NAME = dry.NAME + '-Chromium-Scoped-Source.zip'
BASE_FILES = {'RELEASE-MANIFEST.json', 'RELEASE-NOTES.md', 'SBOM.cdx.json', 'SHA256SUMS.txt', 'SOURCE-INDEX.md', 'status.json'}
META = 'scoped-source-integration.json'


def verify_base(z):
    dry.require(set(z.namelist()) == BASE_FILES, 'Unexpected historical review inventory')
    status = dry.read_json(z, 'status.json')
    m = dry.read_json(z, 'RELEASE-MANIFEST.json')
    dry.require(status == {'status':'assembled-and-verified-not-release-approval','publicationAllowed':False}, 'Historical dry run not accepted')
    dry.require(m['schemaVersion'] == 1 and m['publicationAllowed'] is False and m['status'] == 'dry-run-only-not-release-approval' and m['version'] == dry.VERSION and m['sourceCommit'] == dry.COMMIT and m['installer'] == dry.INSTALLER and m['historicalRun'] == dry.RUN and m['runtime'] == dry.RUNTIME and m['workflowCommit'] == '7482da23bbe2d2a20b28c379b91b89bb06373726', 'Historical candidate identity mismatch')
    assets = m['assets']
    dry.require(len(assets) == 9 and assets[dry.INSTALLER['path']] == {k:dry.INSTALLER[k] for k in ('size','sha256')}, 'Historical asset inventory mismatch')
    expected = {n:r['sha256'] for n,r in assets.items()}
    expected['RELEASE-MANIFEST.json'] = dry.digest(z.read('RELEASE-MANIFEST.json'))
    sums = ''.join(f'{expected[n]}  {n}\n' for n in sorted(expected))
    dry.require(z.read('SHA256SUMS.txt').decode().replace('\r\n','\n') == sums, 'Historical checksum inventory mismatch')
    for n in BASE_FILES - {'status.json','SHA256SUMS.txt','RELEASE-MANIFEST.json'}:
        dry.check_bytes(z.read(n), assets[n])
    return m


def scope_files(z, directory):
    # Fixed input digest, raw ZIP-name validation and direct copy to flat paths.
    expected = {'chromium-scoped-source.tar.gz','chromium-source-review.json','SOURCE-INDEX.md','SHA256SUMS.txt'} | {collector.external_name(p)+s for p in {**collector.EXTERNAL,'axe-core-upstream':collector.AXE_ORIGINAL} for s in ('','.commit')}
    dry.require(set(z.namelist()) == {'chromium-source/'+n for n in expected}|{'chromium-source.log'}, 'Unexpected scoped artifact inventory')
    directory.mkdir()
    for n in sorted(expected):
        with z.open('chromium-source/'+n) as source, (directory/n).open('xb') as dest:
            shutil.copyfileobj(source,dest)
    return collector.verify_collection(directory)


def pack(directory, target):
    # All source archives already compressed; preserve exact contents and avoid
    # extracting upstream TAR paths, symlinks or running upstream code.
    with zipfile.ZipFile(target,'x',compression=zipfile.ZIP_STORED) as z:
        for p in sorted(directory.iterdir()):
            info=zipfile.ZipInfo(p.name,(1980,1,1,0,0,0))
            info.create_system=3; info.external_attr=0o100644<<16
            with p.open('rb') as source, z.open(info,'w') as dest:
                shutil.copyfileobj(source,dest)
    with zipfile.ZipFile(target) as z:
        dry.require(z.testzip() is None and set(z.namelist())=={p.name for p in directory.iterdir()}, 'Supplement ZIP inventory mismatch')
        for p in directory.iterdir():
            dry.check_bytes(z.read(p.name),dry.file_row(p))


def prepare(base, scope, output):
    dry.require(not output.exists(), 'Supplement output already exists')
    with dry.verified_zip(base,BASE[1]) as b, dry.verified_zip(scope,SCOPE[1]) as s, tempfile.TemporaryDirectory() as tmp:
        historical=verify_base(b)
        directory=Path(tmp)/'source'
        report=scope_files(s,directory)
        dry.require(report['candidateCommit']==historical['sourceCommit'] and report['installerSha256']==historical['installer']['sha256'] and report['electronCommit']==historical['runtime']['electronCommit'] and report['chromiumCommit']==historical['runtime']['chromiumCommit'], 'Scoped source does not match candidate')
        output.mkdir()
        pack(directory,output/NAME)
        record={
            'schemaVersion':1,'status':'scoped-source-supplement-verified-not-release-approval','publicationAllowed':False,
            'version':dry.VERSION,'sourceCommit':dry.COMMIT,'installer':dry.INSTALLER,
            'historicalDryRun':{'runId':48571642171,'artifactId':BASE[0],'artifactSha256':BASE[1], 'manifestSha256':dry.digest(b.read('RELEASE-MANIFEST.json'))},
            'scopedCollection':{'runId':48593129969,'artifactId':SCOPE[0],'artifactSha256':SCOPE[1], 'chromiumCommit':collector.CHROMIUM,'electronCommit':collector.ELECTRON},
            'historicalAssetsNotReverified':historical['assets'],
            'supplementAsset':{'path':NAME,**dry.file_row(output/NAME)},
            'sourceArchives':report['archives'],
            'outstanding':report['blockers']+['Final release assembly, source availability, dependency audit, signing and public acceptance remain open.'],
        }
        (output/META).write_text(json.dumps(record,indent=2)+'\n',encoding='utf-8')
        (output/'SHA256SUMS.txt').write_text(''.join(f"{dry.file_row(output/n)['sha256']}  {n}\n" for n in sorted([NAME,META])),encoding='utf-8')
        print(record['status'])
        return record


if __name__=='__main__':
    p=argparse.ArgumentParser(description=__doc__)
    p.add_argument('--base',type=Path,required=True);p.add_argument('--scope',type=Path,required=True);p.add_argument('--output',type=Path,required=True)
    a=p.parse_args();prepare(a.base,a.scope,a.output)
