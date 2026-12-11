"""Non-publishing assembly of one accepted historical candidate. Python is CI-only.
Never install or execute candidate binaries; no credentials or publishing operations.
"""
import argparse
import hashlib
import io
import json
import re
import shutil
import subprocess
import tarfile
import zipfile
from collections import Counter
from pathlib import Path, PurePosixPath

VERSION = '1.0.20'
COMMIT = 'ffef92d2a7ce81493b5b8041d3c8fa6f486c34e3'
RUN = '48540719708'
NAME = f'STL-Library-Manager-{VERSION}'
INSTALLER = {'path': NAME+'-Windows-x64-Setup.exe', 'size': 162123501,
             'sha256': '73f2900f47e1b201aa297e54869521f7d74594aada799f313dde3a835b652cd7'}
ARTIFACTS = {
    'candidate': (16403496743, '425a6a9cecbbfc6c35c8c4c34b5b2462f8404257ca12407199c351baca4ed7e5'),
    'build': (16404176033, 'f51b760ef2440892a0698be4f962fcb99b67077c1b382ad7361192fe1a122d41'),
    'safety': (16404440336, '704a86fdda40a89c7259f9f75032df475bddb5d2de26551337a7291b60f6ad4b'),
    'materials': (16404475026, 'ade6d12526c251266eec0bb388966d9e7bc4485efd7293012d54590a107f1e00'),
    'runtime': (16357549484, 'c3e79a02def2adbe8a65463e9edf9a52c1bc6ebe7a39c201d4e4d2c46674ffc0'),
}
RUNTIME = {'electron': '45.6.1', 'chromium': '156.0.8078.129', 'node': '24.23.0',
           'electronBuilder': '26.18.0', 'nsis': '3.12', 'nsisToolset': '1.2.1', 'sevenZip': '26.06',
           'electronCommit': '5be310e6f2e0fe786f6496fb7cfbf113f99c8139',
           'chromiumCommit': '1a2e4e6fe632976b81792a677a258fff32de7c05',
           'ffmpegBaseCommit': '9db86ce5b5b454dfc96c435f9f0723012980c37f',
           'ffmpegPatchedTree': '3e26900e9b80e2bd58d37dc8cd36d5e83c4c8416',
           'ffmpegSha256': '7e700613cfdf5df4a610aa46b45f955efb5212c0813278dfd6d2b2cb79241630',
           'ffmpegSize': 1675776, 'ffmpegArchiveSha256': 'efc62d5b97290331b2edde98c6d818b4d53b645a4274f7e24c640908bf16dfc8', 'ffmpegBranding': 'Chromium', 'proprietaryCodecs': False}
SOURCE_HASHES = {
    'electron-v45.6.1-source.tar.gz': '8a67af3cba3490c97a06ac487c41f635a852a088f084c1994594848e0b7d8be1',
    'ffmpeg-electron-v45.6.1-patched-source.tar.gz': 'cd7321a7adfb8f67fcd5e0eae1c4415d190e4ab0b28bf3600ed3c605b5d20a3e',
}
LEGAL = ['LICENSE.electron.txt', 'LICENSES.chromium.html'] + [
    'resources/legal/7zip/'+n for n in ['License.txt','Source-License.txt','copying.txt','7z2606-src.7z']] + [
    'resources/legal/nsis/'+n for n in ['NSIS-3.12-COPYING.txt','UAC-LICENSE.txt','StdUtils-LGPL.txt',
    'StdUtils-LGPL-CLARIFICATION.txt','StdUtils-README.txt','StdUtils.2018-10-27.Sources.tar']] + [
    'resources/legal/LICENSE.txt','resources/legal/THIRD-PARTY-NOTICES.md']
# The tested application commit is not the workflow commit. Only these exact
# non-shipped paths may differ. A future code/build change requires fresh acceptance.
ALLOWED_DIFF = {'RELEASE-AUDIT.md','RUNTIME-LICENCE-REVIEW.md','STAGE6B.md',
    'STAGE6B-LICENSING-DECISION.md','STAGE6C.md','RELEASING.md',
    'STAGE6C-SOURCE-INDEX.md','STAGE6C-RELEASE-NOTES.md',
    '.github/workflows/stage6c-release-dry-run.yml','.github/workflows/release-preparation.yml',
    'scripts/stage6c-release-dry-run.py','tests/test_stage6c_release_dry_run.py'}
BLOCKERS = ['Stage 6A dependency audit unresolved; no current passing audit',
    'Stage 6B Chromium/LGPL/MPL corresponding-source scope and build/relinking review unresolved',
    'Stage 6C hosted preparation acceptance pending until reviewed',
    'Stage 6D unsigned; signing deferred without waiver', 'Stage 6E and later public release acceptance pending']


def require(condition, message):
    if not condition:
        raise ValueError(message)


def digest(data):
    return hashlib.sha256(data).hexdigest()


def file_row(path):
    require(path.is_file() and not path.is_symlink(), 'Missing or unsafe asset: '+path.name)
    with path.open('rb') as stream:
        h = hashlib.file_digest(stream, 'sha256').hexdigest()
    return {'size': path.stat().st_size, 'sha256': h}


def check_bytes(data, row):
    require(len(data) == row['size'] and digest(data) == row['sha256'], 'File identity mismatch: '+row.get('path','asset'))


def verified_zip(path, expected):
    require(file_row(path)['sha256'] == expected, 'Artifact hash mismatch: '+path.name)
    z = zipfile.ZipFile(path)
    try:
        # ZipInfo.filename may be normalized by Python on Windows (or truncated
        # at NUL on any platform). Validate the original central-directory name
        # before using normalized lookups or reading member contents.
        names = []
        for entry in z.infolist():
            n = entry.orig_filename
            p = PurePosixPath(n)
            require(n == entry.filename and bool(p.parts) and not p.is_absolute() and
                    '..' not in p.parts and '\\' not in n and ':' not in n and '\x00' not in n,
                    'Unsafe ZIP path')
            names.append(n)
        require(len(names) == len({n.casefold() for n in names}), 'Ambiguous ZIP paths')
        require(z.testzip() is None, 'ZIP CRC failure')
        return z
    except BaseException:
        z.close()
        raise


def read_json(z, name):
    return json.loads(z.read(name).decode('utf-8-sig'))


def rows_by_path(rows):
    require(isinstance(rows, list), 'Invalid file inventory')
    result = {}
    seen = set()
    for row in rows:
        n = row['path']
        require(n.casefold() not in seen and isinstance(row['size'], int) and row['size'] >= 0 and
                re.fullmatch('[0-9a-f]{64}', row['sha256']), 'Invalid or duplicate inventory row')
        seen.add(n.casefold()); result[n] = row
    return result


def verify_installer_evidence(build, safety, materials, *, version, commit, run, installer, runtime):
    """Verify candidate-bound installer, installed payload and legal evidence; no publication approval."""
    prod = read_json(build, 'production-files.json')
    require(prod['schemaVersion'] == 1 and prod['version'] == version and prod['installer'] == installer, 'Production identity mismatch')
    rows = rows_by_path(prod['files'])
    require(len(rows) == 92, 'Unexpected production inventory count')
    ff = prod['runtimeFFmpeg']
    require(rows['ffmpeg.dll']['sha256'] == ff['sha256'] == runtime['ffmpegSha256'] and
            rows['ffmpeg.dll']['size'] == ff['size'] == runtime['ffmpegSize'] and
            ff['sourceCommit'] == runtime['electronCommit'] and ff['ffmpegBaseCommit'] == runtime['ffmpegBaseCommit'] and
            ff['electronVersion'] == runtime['electron'] and ff['archiveSha256'] == runtime['ffmpegArchiveSha256'] and ff['buildArgs']=='build/args/ffmpeg.gn' and ff['platform']=='win32' and ff['arch']=='x64' and ff['proprietaryCodecs'] is False and ff['ffmpegBranding'] == 'Chromium', 'Alternate FFmpeg mismatch')
    d = read_json(materials, 'distribution-materials.json')
    require(d == read_json(build, 'distribution-materials.json') and d['sourceCommit'] == commit and
            d['version'] == version and d['installer'] == installer and d['status'] == 'verified-materials-not-release-approval', 'Distribution identity mismatch')
    dr = rows_by_path(d['files']); notices = rows_by_path(prod['thirdPartyNotices'])
    require(set(dr) == set(LEGAL) and set(notices) == set(LEGAL[:12]), 'Missing or unexpected legal materials')
    require(set(n for n in materials.namelist() if not n.endswith('/')) == set(LEGAL + ['distribution-materials.json']), 'Unexpected materials archive contents')
    for n in LEGAL:
        require(dr[n] == rows[n] and (n not in notices or notices[n] == dr[n]), 'Legal inventory mismatch: '+n)
        check_bytes(materials.read(n), dr[n])
    s = read_json(safety, 'installer-safety.json')
    require(s['schemaVersion'] == 1 and s['sourceCommit'] == commit and s['version'] == version and s['candidateSha256'] == installer['sha256'] and str(s['runId']) == run and s['state'] == 'automated-cases-passed', 'Safety identity mismatch')
    require(Counter(c['status'] for c in s['cases']) == {'passed':23,'not-run':2} and len({c['name'] for c in s['cases']}) == 25, 'Safety counts mismatch')
    require({c['name'] for c in s['cases'] if c['status']=='not-run'} == {'legacy-install-and-upgrade','non-administrator-token'}, 'Unexpected skipped cases')
    checks = [o for o in s['operations'] if o['operation']=='candidate-payload-verified']
    require(len(checks)==4 and all(o['files']==92 for o in checks) and len({o['case'] for o in checks})==4, 'Installed payload checks mismatch')
    nsis_names = [n for n in build.namelist() if re.fullmatch(r'nsis-review-[A-Za-z0-9]+/nsis-review.json', n)]
    require(len(nsis_names)==1,'Missing or ambiguous NSIS review')
    ns = read_json(build, nsis_names[0]); sp = read_json(build,'shortcut-probe.json')
    require(ns['installer']=={'name':installer['path'],'size':installer['size'],'sha256':installer['sha256']} and ns['version']==version and ns['electronBuilder']==runtime['electronBuilder'] and not ns['errors'] and len(ns['nativePayloadDlls'])==7 and ns['elevate'] is None and ns['toolset']['compilerVersion']==runtime['nsis'] and ns['toolset']['version']==runtime['nsisToolset'], 'NSIS evidence mismatch')
    plugins=[x for x in ns['embedded'] if x['member'].lower().endswith('.dll')]
    require(Counter(x['member'].split('\\')[-1].lower() for x in plugins)=={n:2 for n in ['system.dll','stdutils.dll','uac.dll','nsdialogs.dll','nsexec.dll']} and all(len(x['matches'])==1 for x in plugins),'NSIS embedded plug-in mismatch')
    for x in ns['nativePayloadDlls']:
        require(x['size']==rows[x['path']]['size'] and x['sha256']==rows[x['path']]['sha256'],'Native embedded DLL mismatch')
    require(sp['state']=='passed' and sp['sourceCommit']==commit and str(sp['runId'])==run,'Shortcut evidence mismatch')
    return prod, d


def verify_evidence(build, safety, materials, runtime):
    prod, d = verify_installer_evidence(build, safety, materials, version=VERSION, commit=COMMIT, run=RUN, installer=INSTALLER, runtime=RUNTIME)
    prefix='runtime-source/'
    report = dict(line.split('=',1) for line in runtime.read(prefix+'runtime-source-review.txt').decode().splitlines())
    for key, expected in {'electron_commit':RUNTIME['electronCommit'],'chromium_commit':RUNTIME['chromiumCommit'],
        'ffmpeg_base_commit':RUNTIME['ffmpegBaseCommit'],'ffmpeg_patched_tree':RUNTIME['ffmpegPatchedTree'],
        'patches_applied':'5','ffmpeg_dll_sha256':'cd214d64bfe65edeee5c6ea292779724f700ae278f21c6d327c117af87202385'}.items():
        require(report[key]==expected, 'Historical source provenance mismatch: '+key)
    for n, h in SOURCE_HASHES.items():
        require(digest(runtime.read(prefix+n)) == h, 'Pinned runtime source mismatch: '+n)
    sums = {}
    for line in runtime.read(prefix+'SHA256SUMS.txt').decode().splitlines():
        h,n=line.split('  ',1)
        require(n not in sums and re.fullmatch('[A-Za-z0-9_.-]+',n) and re.fullmatch('[0-9a-f]{64}',h),'Invalid runtime checksum inventory')
        sums[n]=h
    require(len(sums)==11 and set(sums)=={n[len(prefix):] for n in runtime.namelist() if n.startswith(prefix) and not n.endswith('/') and n!=prefix+'SHA256SUMS.txt'}, 'Runtime inventory mismatch')
    for n,h in sums.items():
        require(digest(runtime.read(prefix+n))==h,'Runtime source material mismatch: '+n)
    return prod, d


def verify_candidate(z, production, destination):
    data = read_json(z,'inputs.json')
    require(data['version']==VERSION and data['sourceCommit']==COMMIT and data['files']['candidate']=={'name':INSTALLER['path'],'size':INSTALLER['size'],'sha256':INSTALLER['sha256']} and data['payload']==production['files'], 'Candidate inputs mismatch')
    require(set(n for n in z.namelist() if not n.endswith('/'))=={'candidate.exe','inputs.json','installer-safety-guest.ps1'}, 'Unexpected candidate inputs')
    with z.open('candidate.exe') as src, destination.open('xb') as out:
        shutil.copyfileobj(src,out)
    require(file_row(destination)=={'size':INSTALLER['size'],'sha256':INSTALLER['sha256']},'Candidate binary mismatch')


def git(root,*args):
    return subprocess.check_output(['git','-C',str(root),*args])


def check_source(root, output, workflow_commit):
    require(re.fullmatch('[0-9a-f]{40}',workflow_commit) and git(root,'rev-parse','HEAD').decode().strip()==workflow_commit, 'Workflow checkout mismatch')
    subprocess.run(['git','-C',str(root),'merge-base','--is-ancestor',COMMIT,workflow_commit],check=True)
    require(not git(root,'status','--porcelain','--untracked-files=all'), 'Dirty workflow checkout')
    changes=set(git(root,'diff','--no-renames','--name-only','-z',COMMIT,workflow_commit).decode().strip('\0').split('\0'))-{''}
    require(changes <= ALLOWED_DIFF, 'Shipped or unreviewed source changed since accepted candidate')
    subprocess.run(['git','-C',str(root),'archive','--format=zip','--prefix=STL-Library-Manager/','-o',str(output),COMMIT],check=True)
    with zipfile.ZipFile(output) as z:
        require(z.comment.decode()==COMMIT and z.testzip() is None,'Source ZIP commit mismatch')
        pkg=read_json(z,'STL-Library-Manager/package.json'); lock=read_json(z,'STL-Library-Manager/package-lock.json')
        require(pkg['version']==lock['version']==lock['packages']['']['version']==VERSION and pkg['license']=='GPL-3.0-only' and pkg['build']['publish'] is None and pkg['build']['downloadAlternateFFmpeg'] is True and pkg['build']['toolsets']['nsis']==RUNTIME['nsisToolset'] and lock['packages']['node_modules/electron']['version']==RUNTIME['electron'] and lock['packages']['node_modules/electron-builder']['version']==RUNTIME['electronBuilder'],'Source version or configuration mismatch')
    return sorted(changes)


def make_zip(path, files):
    with zipfile.ZipFile(path,'x',compression=zipfile.ZIP_DEFLATED,compresslevel=6) as z:
        for name,data in sorted(files.items()):
            info=zipfile.ZipInfo(name,(1980,1,1,0,0,0)); info.compress_type=zipfile.ZIP_DEFLATED
            z.writestr(info,data)
    with zipfile.ZipFile(path) as z:
        require(z.testzip() is None and set(z.namelist())==set(files),'Generated ZIP integrity failure')
        for n,b in files.items():
            require(z.read(n)==b,'Generated ZIP member mismatch')


def native_versions(installer, production, temporary):
    # Inspect exactly one named NSIS member without executing either executable.
    seven=Path(r'C:\Program Files\7-Zip\7z.exe')
    require(seven.is_file(),'Hosted 7-Zip unavailable')
    exe=temporary/'STL Library Manager.exe'
    with exe.open('xb') as out:
        subprocess.run([str(seven),'x','-so','-y',str(installer),exe.name],stdout=out,stderr=subprocess.PIPE,check=True)
    row=rows_by_path(production['files'])[exe.name]
    require(file_row(exe)=={'size':row['size'],'sha256':row['sha256']},'Native app executable identity mismatch')
    script="$ErrorActionPreference='Stop'; @($args | ForEach-Object { $v=(Get-Item -LiteralPath $_).VersionInfo; [pscustomobject]@{product=$v.ProductName;version=$v.ProductVersion;fileVersion=$v.FileVersion} }) | ConvertTo-Json -Compress"
    # Use env variables instead of interpolating paths into PowerShell source.
    import os
    env={**os.environ,'STL_DRY_INSTALLER':str(installer),'STL_DRY_APP':str(exe)}
    script=script.replace('$args','@($env:STL_DRY_INSTALLER,$env:STL_DRY_APP)')
    info=json.loads(subprocess.check_output(['pwsh','-NoProfile','-NonInteractive','-Command',script],env=env))
    require(len(info)==2 and all(x['product']=='STL Library Manager' and x['version'] in (VERSION,VERSION+'.0') and x['fileVersion'] in (VERSION,VERSION+'.0') for x in info),'Native PE metadata mismatch')
    return {'installer':info[0],'application':info[1]}


def write_checksums(output, assets):
    rows={n:file_row(output/n) for n in sorted(assets)}
    return rows


def verify_final(output, manifest):
    require(json.loads((output/'RELEASE-MANIFEST.json').read_text(encoding='utf-8'))==manifest and manifest.get('publicationAllowed') is False,'Release manifest identity or approval mismatch')
    expected=set(manifest['assets'])|{'RELEASE-MANIFEST.json','SHA256SUMS.txt'}
    require({p.name for p in output.iterdir()}==expected,'Unexpected distribution asset set')
    require(all(file_row(output/n)==r for n,r in manifest['assets'].items()),'Distribution asset changed')
    sums=''.join(f"{file_row(output/n)['sha256']}  {n}\n" for n in sorted(expected-{'SHA256SUMS.txt'}))
    require((output/'SHA256SUMS.txt').read_text()==sums,'Final checksum manifest mismatch')


def assemble(root, inputs, output, review, workflow_commit):
    from contextlib import ExitStack
    with ExitStack() as stack:
        archives={n:stack.enter_context(verified_zip(inputs/(n+'.zip'),h)) for n,(_,h) in ARTIFACTS.items()}
        prod,dist=verify_evidence(*(archives[n] for n in ('build','safety','materials','runtime')))
        output.mkdir(); temp=output.parent/'native-inspection'; temp.mkdir()
        installer=output/INSTALLER['path']; verify_candidate(archives['candidate'],prod,installer)
        changes=check_source(root,output/(NAME+'-Source.zip'),workflow_commit)
        versions=native_versions(installer,prod,temp)
        make_zip(output/(NAME+'-Third-Party-Materials.zip'),{n:archives['materials'].read(n) for n in LEGAL+['distribution-materials.json']})
        rt=archives['runtime']; prefix='runtime-source/'
        for n in SOURCE_HASHES:
            (output/n).write_bytes(rt.read(prefix+n))
        with tarfile.open(fileobj=io.BytesIO(rt.read(prefix+'electron-v45.6.1-source.tar.gz')),mode='r:gz') as tar:
            gn=tar.extractfile('electron-v45.6.1/build/args/ffmpeg.gn').read()
            require(b'ffmpeg_branding = "Chromium"' in gn and b'proprietary_codecs = false' in gn and b'is_component_ffmpeg = true' in gn,'Alternate build configuration mismatch')
        make_zip(output/(NAME+'-Runtime-Build-Materials.zip'),{**{n:rt.read(prefix+n) for n in ['chromium-DEPS','electron-DEPS','electron-all.gn','electron-release.gn','ffmpeg-patch-order.txt','ffmpeg-patch-stat.txt','ffmpeg-source-tree.txt']},'electron-ffmpeg.gn':gn})
        for source,target in [('STAGE6C-SOURCE-INDEX.md','SOURCE-INDEX.md'),('STAGE6C-RELEASE-NOTES.md','RELEASE-NOTES.md')]:
            b=(root/source).read_bytes(); require(f'v{VERSION}'.encode() in b and COMMIT.encode() in b,'Versioned release document mismatch'); (output/target).write_bytes(b)
        # The workflow generates this lockfile graph from the accepted source, not the current checkout.
        sbom=inputs/'SBOM.cdx.json'; sb=json.loads(sbom.read_text(encoding='utf-8-sig'))
        require(sb['bomFormat']=='CycloneDX' and sb['metadata']['component']['purl']=='pkg:npm/stl-library-manager@'+VERSION and sb['metadata']['component']['version']==VERSION,'SBOM identity mismatch')
        shutil.copyfile(sbom,output/'SBOM.cdx.json')
        assets=write_checksums(output,[p.name for p in output.iterdir()])
        manifest={'schemaVersion':1,'status':'dry-run-only-not-release-approval','publicationAllowed':False,
            'version':VERSION,'proposedTag':'v'+VERSION,'sourceCommit':COMMIT,'workflowCommit':workflow_commit,
            'historicalRun':RUN,'installer':INSTALLER,'runtime':RUNTIME,'nativeVersions':versions,'changesSinceCandidate':changes,
            'inputArtifacts':{n:{'id':i,'sha256':h} for n,(i,h) in ARTIFACTS.items()},
            'legalInventory':dist['files'],'hostedSafety':{'passed':23,'notRun':2,'installedFileChecks':368},
            'signingStatus':'unsigned','blockers':BLOCKERS,'assets':assets}
        (output/'RELEASE-MANIFEST.json').write_text(json.dumps(manifest,indent=2)+'\n',encoding='utf-8')
        sums=''.join(f"{file_row(output/n)['sha256']}  {n}\n" for n in sorted(set(assets)|{'RELEASE-MANIFEST.json'}))
        (output/'SHA256SUMS.txt').write_text(sums,encoding='utf-8')
        verify_final(output,manifest)
        for n in ('RELEASE-MANIFEST.json','SHA256SUMS.txt','SOURCE-INDEX.md','RELEASE-NOTES.md','SBOM.cdx.json'):
            shutil.copyfile(output/n,review/n)


def main():
    p=argparse.ArgumentParser(); p.add_argument('--root',type=Path,required=True);p.add_argument('--inputs',type=Path,required=True);p.add_argument('--output',type=Path,required=True);p.add_argument('--review',type=Path,required=True);p.add_argument('--workflow-commit',required=True); a=p.parse_args()
    require(a.review.is_dir() and not any(a.review.iterdir()),'Review directory must be empty')
    try:
        assemble(a.root,a.inputs,a.output,a.review,a.workflow_commit)
    except Exception as e:
        (a.review/'status.json').write_text(json.dumps({'status':'failed','publicationAllowed':False,'error':str(e)},indent=2)+'\n',encoding='utf-8');raise
    (a.review/'status.json').write_text(json.dumps({'status':'assembled-and-verified-not-release-approval','publicationAllowed':False},indent=2)+'\n',encoding='utf-8')


if __name__=='__main__':
    main()
