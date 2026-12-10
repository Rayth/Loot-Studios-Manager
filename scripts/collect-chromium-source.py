"""Stage 6B scoped source evidence. No builds, installs, upstream scripts or publication.
Collect pinned Git trees, not a claim of full Chromium corresponding source.
"""
import argparse
import concurrent.futures
import gzip
import hashlib
import io
import json
import os
from pathlib import Path
import re
import subprocess
import tarfile
import tempfile
import time
import urllib.request
import zipfile

CHROMIUM = '1a2e4e6fe632976b81792a677a258fff32de7c05'
ELECTRON = '5be310e6f2e0fe786f6496fb7cfbf113f99c8139'
CANDIDATE = 'ffef92d2a7ce81493b5b8041d3c8fa6f486c34e3'
INSTALLER = '73f2900f47e1b201aa297e54869521f7d74594aada799f313dde3a835b652cd7'
RUNTIME_ZIP = 'c3e79a02def2adbe8a65463e9edf9a52c1bc6ebe7a39c201d4e4d2c46674ffc0'
ELECTRON_TAR = '8a67af3cba3490c97a06ac487c41f635a852a088f084c1994594848e0b7d8be1'
MATERIALS_ZIP = 'ade6d12526c251266eec0bb388966d9e7bc4485efd7293012d54590a107f1e00'
TREES = {
    'base/third_party/nspr': 'e3f7ff5d46595e39a877f710a90eae85d02573df',
    'third_party/hunspell': 'ce75cb8b899ca0b86dfe0b706edf8fb83f2b3016',
    'third_party/eigen3': '3740f5bfabc637cf9499c32f72e900807852d6e8',
    'third_party/hyphenation-patterns': '34784441814347c7d386326888797dd317993051',
    'net/third_party/mozilla_security_manager':'a1842d8b3092b1b6913eb13caf5fbdf8626332dd',
    'net/third_party/mozilla_win':'70a837066bdd3a89745becabd227314cf7ed1936',
    'url/third_party/mozilla':'473ffe26547fb4ae07bec621dfa01fa1cc10be9d',
    'third_party/axe-core':'98b94c70b8d4c6e39b0271edae8d7e166d98df57',
    'third_party/isimpledom':'a8335fd04de371966e0a18e82264b35355682898',
}
TREES.update({'third_party/rust/chromium_crates_io/vendor/symphonia'+name+'-v0_6': sha for name,sha in {
    '-bundle-flac':'7fe733f5086e278130052a9ea81eb86a8fb8bddc',
    '-bundle-mp3':'4ba7ed1f2544ac407a28c4fcab1f0842840e44ea',
    '-codec-pcm':'88038a6dfbed04cfc415e7f8af86a4bf9af2add8',
    '-codec-vorbis':'5a3ab453f7b384e4564145b2ea63e8bbba1d268e',
    '-common':'a03f761dd1211aeeb2fcb2d9f08196c64eee386e',
    '-core':'1b5e757465451b1e87709d0dcf016dbacf230f2d',
    '-format-isomp4':'961afa84040712e944597d5f022bb04ef752b704',
    '-format-mkv':'a1b11feea0a164203b8fdeb3ad9e385817aab8c3',
    '-format-ogg':'ac997ba32a81c5d6b9c13bd239cbde257224697a',
    '-format-riff':'362a257e27eb3212ae1c7ba287e4fe9977d15b92',
    '-metadata':'3d43b8b57e9f0ce6c7947da4474f9f06590fffbd',
    '':'bef8ed77c0a313a9d130e264568c6e8ac600934c'}.items()})
FILES = {
    'DEPS':'a88ef7adc9994f0dd062fc5f2c8bbe9a3b150bea',
    'LICENSE':'2249a28657f86c645f8978b75babc1bd52aca318',
    'third_party/blink/LICENSE_FOR_ABOUT_CREDITS':'fc77db598d5c89e6b8c8e9edc432c1290bb5ff75',
    'third_party/blink/renderer/BUILD.gn':'703d8e7acaa60506183054b3cf873db017471a04',
    'third_party/blink/renderer/core/BUILD.gn':'056bd22809479eac64251cfc67f37336c4438424',
    'third_party/blink/renderer/platform/BUILD.gn':'6101076273a181fea07fe49ade81946eca6a9b69',
    'components/spellcheck/BUILD.gn':'3d3f51856ce21d6fc41084f378e2fc13b0db8a43',
}
FILES.update({
    'base/BUILD.gn':'9569528f10db05a50e9f5f37ae6eb7828a3f9077',
    'build/config/BUILDCONFIG.gn':'bc4236a4e7080b005e18bacea92fe1d5d71b5cb1',
    'tools/licenses/licenses.py':'07ad95387a8fe01f8a7b9a747f4de2911b506527',
    'third_party/rust/chromium_crates_io/gnrt_config.toml':'1a7fbb295e26a6b7ea39fb0c4d5424b5c231d931',
    'third_party/rust/chromium_crates_io/Cargo.toml':'1f2142d095b58147be30bf41d34b55632dc19230',
    'third_party/rust/chromium_crates_io/Cargo.lock':'821e52a5a35dcefb3873f859211ed13a17f0c6f1',
})
FILES.update({'third_party/rust/symphonia'+name+'/v0_6/BUILD.gn':h for name,h in {
    '':'9ac6cb969a6325e8e19770f9722e1c9ab0b8380f',
    '_core':'37d1b8aaaed8c3a7fe496ab6303fd2ca87e82ab6',
    '_bundle_flac':'806a2b4e198fb0728b1141c91e40428ba19d5e88',
    '_bundle_mp3':'0360d76495c3a8b0cf4e2a43774997c4905625d5',
    '_codec_pcm':'cb0dc635e748af7a216cddae52019ff26c688e1b',
    '_codec_vorbis':'493d9d8e900b9c4fdb96c95c277940183b92686e',
    '_common':'4a93e9e60f05e587c412c5a5347f0c4ff8a630b0',
    '_format_isomp4':'7828cc3d4b7dc5a8eb8637728471b21173a2beff',
    '_format_mkv':'ee3c4b10d2fca7faf9d3a497f80d7536fdf65973',
    '_format_ogg':'d8d1bd9ea2c69cbaf24e45d75df238e976afc9b7',
    '_format_riff':'bb6ee02bc340eb8efa244a507715627654115906',
    '_metadata':'36a058fad5ddc562920b89cf2094484fecb6648f',
}.items()})
EXTERNAL = {
    'third_party/eigen3/src': ('https://chromium.googlesource.com/external/gitlab.com/libeigen/eigen.git','04bfe22876d3bab4260f39491cce7a8df17daa40'),
    'third_party/hunspell_dictionaries': ('https://chromium.googlesource.com/chromium/deps/hunspell_dictionaries.git','cee14e319bb7603a1157bb4d1e216be64ee82b77'),
}
AXE_ORIGINAL = ('https://github.com/dequelabs/axe-core.git','281653df3794f429b71327fe3afa37ca0fadb1c7')
BLINK_TREE = '18d9eef1e0f34cc2a1498d406953af0c803f151f'


def external_name(path):
    return {'third_party/eigen3/src':'eigen-source.tar.gz','third_party/hunspell_dictionaries':'hunspell-dictionaries-source.tar.gz','axe-core-upstream':'axe-core-upstream-source.tar.gz'}[path]


def require(ok, message):
    if not ok: raise ValueError(message)


def sha256(data): return hashlib.sha256(data).hexdigest()
def git_id(kind, data): return hashlib.sha1(f'{kind} {len(data)}\0'.encode()+data).hexdigest()
def file_hash(path):
    with path.open('rb') as f: return hashlib.file_digest(f,'sha256').hexdigest()


def safe_path(name):
    require(isinstance(name,str) and name and not any(c in name for c in '\\:\x00\r\n') and
            all(p not in ('','.','..') for p in name.split('/')), 'Unsafe source path: '+repr(name))
    return name


def verify_tree(rows, root):
    """Reconstruct all Git tree IDs, including executable modes and gitlinks."""
    paths = {}; children = {'':[]}
    for row in rows:
        p = safe_path(row['path']); mode = row['mode']; h = row['sha']
        require(p not in paths and re.fullmatch('[0-9a-f]{40}',h), 'Duplicate/invalid Git entry')
        require((mode,row['type']) in [('040000','tree'),('100644','blob'),('100755','blob'),('160000','commit')], 'Unsupported source mode: '+p)
        paths[p]=row
        parent,_,name=p.rpartition('/')
        children.setdefault(parent,[]).append((name,mode,h))
        if mode=='040000': children.setdefault(p,[])
        elif mode!='160000': require(type(row.get('size')) is int and 0<=row['size']<=32*1024*1024,'Unexpected blob size: '+p)
    for parent,entries in children.items():
        require(not parent or parent in paths and paths[parent]['mode']=='040000','Orphan Git tree')
        raw=b''.join((mode.lstrip('0')+' '+name+'\0').encode()+bytes.fromhex(h) for name,mode,h in sorted(entries,key=lambda x:(x[0]+('/' if x[1]=='040000' else '')).encode()))
        require(git_id('tree',raw)==(paths[parent]['sha'] if parent else root),'Tree hash mismatch: '+parent)
    return paths


def get(url, limit=32*1024*1024):
    require(url.startswith(('https://api.github.com/repos/chromium/chromium/git/trees/','https://raw.githubusercontent.com/chromium/chromium/')), 'Unapproved endpoint')
    for attempt in range(3):
        try:
            with urllib.request.urlopen(urllib.request.Request(url,headers={'User-Agent':'STL-Library-Manager-source-evidence','Accept':'application/json' if 'api.github.com' in url else '*/*'}),timeout=45) as r:
                require(r.geturl().startswith('https://'),'Non-HTTPS redirect')
                b=r.read(limit+1);require(len(b)<=limit,'Response too large');return b
        except (OSError,TimeoutError):
            if attempt==2: raise
            time.sleep(2**attempt)


def raw_blob(path, expected, size=None):
    from urllib.parse import quote
    b=get(f'https://raw.githubusercontent.com/chromium/chromium/{CHROMIUM}/'+quote(safe_path(path),safe='/'))
    require((size is None or len(b)==size) and git_id('blob',b)==expected,'Blob mismatch: '+path)
    return b


def collect_tree(path, root):
    j=json.loads(get('https://api.github.com/repos/chromium/chromium/git/trees/'+root+'?recursive=1'))
    require(j['sha']==root and j['truncated'] is False,'Truncated or wrong Git tree')
    rows=verify_tree(j['tree'],root)
    blobs=[r for r in rows.values() if r['type']=='blob']
    require(len(blobs)<=3000 and sum(r['size'] for r in blobs)<=128*1024*1024,'Unexpected source tree size')
    def fetch(r): return path+'/'+r['path'],r['mode'],raw_blob(path+'/'+r['path'],r['sha'],r['size'])
    with concurrent.futures.ThreadPoolExecutor(max_workers=8) as pool: data=list(pool.map(fetch,blobs))
    links={path+'/'+r['path']:r['sha'] for r in rows.values() if r['mode']=='160000'}
    return data,links,{'path':path,'tree':root,'files':len(blobs),'bytes':sum(r['size'] for r in blobs),'gitlinks':links}


def make_tar(path, entries):
    seen=set()
    with path.open('xb') as out, gzip.GzipFile(fileobj=out,mode='wb',mtime=0,filename='') as gz, tarfile.open(fileobj=gz,mode='w',format=tarfile.PAX_FORMAT) as t:
        for name,mode,data in sorted(entries):
            safe_path(name);require(name not in seen and mode in ('100644','100755'),'Duplicate or unsafe archive member')
            seen.add(name);i=tarfile.TarInfo(name);i.size=len(data);i.mode=int(mode[-3:],8);i.mtime=0;t.addfile(i,io.BytesIO(data))
    with tarfile.open(path,'r:gz') as t:
        expected={n:(m,git_id('blob',b)) for n,m,b in entries}
        for i in t:
            require(i.isfile() and i.name in expected,'Unexpected archive entry')
            m,h=expected.pop(i.name);require(i.mode==int(m[-3:],8) and git_id('blob',t.extractfile(i).read())==h,'Archive bytes mismatch')
        require(not expected,'Missing archive entries')


def external_archive(path, url, commit, destination):
    """Fetch immutable external repo; no checkout, submodules, hooks or build."""
    with tempfile.TemporaryDirectory() as tmp:
        env={**os.environ,'GIT_TERMINAL_PROMPT':'0','GIT_CONFIG_NOSYSTEM':'1','GIT_CONFIG_GLOBAL':'/dev/null'}
        def git(*a): return subprocess.check_output(['git','-C',tmp,'-c','protocol.file.allow=never','-c','core.hooksPath=/dev/null',*a],env=env,timeout=600)
        git('init','-q');git('fetch','--no-tags','--depth=1',url,commit)
        require(git('rev-parse','FETCH_HEAD').decode().strip()==commit,'External revision mismatch')
        tree=git('rev-parse',commit+'^{tree}').decode().strip()
        commit_bytes=git('cat-file','commit',commit)
        require(git_id('commit',commit_bytes)==commit and commit_bytes.startswith(('tree '+tree+'\n').encode()),'External commit object mismatch')
        destination.with_name(destination.name+'.commit').write_bytes(commit_bytes)
        rows={}
        for row in git('ls-tree','-r','-z',commit).split(b'\0'):
            if not row: continue
            meta,name=row.split(b'\t',1);mode,kind,h=meta.decode().split();name=safe_path(name.decode())
            require(kind=='blob' and mode in ('100644','100755','120000'),'Unresolved external gitlink or special file')
            rows[name]=(mode,h)
        # Do not use git archive: export-ignore/export-subst may silently change the source set.
        # Read tracked blobs directly and never check out or follow a supplier symlink.
        proc=subprocess.Popen(['git','-C',tmp,'cat-file','--batch'],stdin=subprocess.PIPE,stdout=subprocess.PIPE,env=env)
        try:
            with destination.open('xb') as f, gzip.GzipFile(fileobj=f,mode='wb',mtime=0,filename='') as gz, tarfile.open(fileobj=gz,mode='w',format=tarfile.PAX_FORMAT) as t:
                for name,(mode,h) in sorted(rows.items()):
                    proc.stdin.write((h+'\n').encode());proc.stdin.flush()
                    fields=proc.stdout.readline().decode().split()
                    require(len(fields)==3 and fields[:2]==[h,'blob'] and 0<=int(fields[2])<=128*1024*1024,'Invalid external blob response')
                    data=proc.stdout.read(int(fields[2]));require(proc.stdout.read(1)==b'\n' and git_id('blob',data)==h,'External blob mismatch')
                    i=tarfile.TarInfo(name);i.mtime=0
                    if mode=='120000':
                        i.type=tarfile.SYMTYPE;i.linkname=data.decode();i.mode=0o777;t.addfile(i)
                    else:
                        i.size=len(data);i.mode=int(mode[-3:],8);t.addfile(i,io.BytesIO(data))
            proc.stdin.close();require(proc.wait(timeout=30)==0,'External cat-file failed')
        finally:
            if proc.poll() is None: proc.kill();proc.wait()
            proc.stdout.close()
        count=len(rows)
        with tarfile.open(destination,'r:gz') as t:
            for i in t:
                if i.isdir(): continue
                require(i.name in rows,'Unexpected external archive entry');mode,h=rows.pop(i.name)
                if mode=='120000': require(i.issym() and git_id('blob',i.linkname.encode())==h,'External symlink mismatch')
                else: require(i.isfile() and i.mode & 0o777 == int(mode[-3:],8) and git_id('blob',t.extractfile(i).read())==h,'External blob mismatch')
        require(not rows,'External archive omitted tracked files')
        return {'path':path,'url':url,'commit':commit,'tree':tree,'files':count}


def inspect_runtime(runtime, materials):
    require(file_hash(runtime)==RUNTIME_ZIP and file_hash(materials)==MATERIALS_ZIP,'Retained input ZIP hash mismatch')
    with zipfile.ZipFile(runtime) as z:
        b=z.read('runtime-source/electron-v45.6.1-source.tar.gz');deps=z.read('runtime-source/chromium-DEPS')
        require(sha256(b)==ELECTRON_TAR and git_id('blob',deps)==FILES['DEPS'],'Runtime source mismatch')
        for p,(_,c) in EXTERNAL.items():
            require(re.search(re.escape("'src/"+p+"':")+r'[^\n]*\n[^\n]*'+c,deps.decode()),'External dependency pin absent: '+p)
        with tarfile.open(fileobj=io.BytesIO(b),mode='r:gz') as t:
            prefix='electron-v45.6.1/'
            def read(n): return t.extractfile(prefix+n).read()
            release=read('build/args/release.gn').decode()
            require('is_component_build = false' in release and 'is_component_ffmpeg = true' in release,'Unexpected linkage config')
            patchdir='patches/chromium/'
            order=read(patchdir+'.patches').decode().splitlines();require(len(order)==len(set(order)) and all(re.fullmatch(r'[A-Za-z0-9_.-]+\.patch',n) for n in order),'Invalid Chromium patch order')
            actual={x.name[len(prefix+patchdir):] for x in t if x.isfile() and x.name.startswith(prefix+patchdir) and x.name.endswith('.patch')}
            require(actual==set(order),'Chromium patch inventory mismatch')
            hits=[]; metadata_hits=[]
            for n in order:
                patch=read(patchdir+n).decode(errors='replace')
                paths=sorted(set(re.findall(r'^diff --git a/(\S+) b/\S+$',patch,re.M)))
                selected=[p for p in paths if any(p==s or p.startswith(s+'/') for s in [*TREES,*EXTERNAL,'third_party/blink'])]
                if selected: hits.append({'patch':n,'paths':selected})
                metadata=[p for p in paths if p in FILES]
                if metadata: metadata_hits.append({'patch':n,'paths':metadata})
    with zipfile.ZipFile(materials) as z:
        d=json.loads(z.read('distribution-materials.json'));notice=z.read('LICENSES.chromium.html')
        require(d['sourceCommit']==CANDIDATE and d['installer']['sha256']==INSTALLER,'Wrong distribution candidate')
        row=next(r for r in d['files'] if r['path']=='LICENSES.chromium.html');require(sha256(notice)==row['sha256'] and len(notice)==row['size'],'Notice mismatch')
    return {'electronChromiumPatchCount':len(order),'scopedPatchHits':hits,'metadataPatchHits':metadata_hits,'noticeSha256':sha256(notice),'blinkTree':BLINK_TREE,'isComponentBuild':False,'isComponentFFmpeg':True},deps


def archive_entries(path):
    """Read archive without extraction; return original tracked file identities."""
    rows={}
    with tarfile.open(path,'r:gz') as t:
        for i in t:
            safe_path(i.name);require(i.name not in rows,'Duplicate archive entry')
            if i.issym(): mode='120000';data=i.linkname.encode()
            else:
                require(i.isfile() and i.mode in (0o644,0o755) and i.size<=128*1024*1024,'Unsafe archive file')
                mode='100'+format(i.mode,'03o');data=t.extractfile(i).read()
            rows[i.name]=(mode,git_id('blob',data))
    return rows


def flat_tree(rows):
    children={'':{}}
    for path,(mode,h) in rows.items():
        safe_path(path);require(mode in ('100644','100755','120000','160000') and re.fullmatch('[a-f0-9]{40}',h),'Invalid archived tree entry')
        parts=path.split('/')
        for i in range(1,len(parts)):
            parent='/'.join(parts[:i-1]);d='/'.join(parts[:i]);name=parts[i-1]
            require(name not in children[parent] or children[parent][name]==('40000',d),'File/directory collision')
            children[parent][name]=('40000',d);children.setdefault(d,{})
        parent='/'.join(parts[:-1]);name=parts[-1];require(name not in children[parent],'Duplicate tree entry');children[parent][name]=(mode,h)
    computed={}
    for parent in sorted(children,key=lambda x:x.count('/')+(1 if x else 0),reverse=True):
        parts=[]
        for name,(mode,h) in sorted(children[parent].items(),key=lambda kv:(kv[0]+('/' if kv[1][0]=='40000' else '')).encode()):
            parts.append((mode+' '+name+'\0').encode()+bytes.fromhex(computed[h] if mode=='40000' else h))
        computed[parent]=git_id('tree',b''.join(parts))
    return computed['']


def verify_collection(output):
    """Reusable Stage 6C input verifier, independent of upstream network access."""
    all_external={**EXTERNAL,'axe-core-upstream':AXE_ORIGINAL}
    names={'chromium-scoped-source.tar.gz','chromium-source-review.json','SOURCE-INDEX.md'}|{external_name(p)+suffix for p in all_external for suffix in ('','.commit')}
    require({p.name for p in output.iterdir()}==names|{'SHA256SUMS.txt'},'Unexpected source evidence files')
    sums={}
    for line in (output/'SHA256SUMS.txt').read_text().splitlines():
        h,n=line.split('  ',1);require(n in names and n not in sums and re.fullmatch('[a-f0-9]{64}',h),'Invalid checksum row');sums[n]=h
    require(set(sums)==names,'Incomplete checksum inventory')
    for n,h in sums.items(): require((output/n).is_file() and not (output/n).is_symlink() and file_hash(output/n)==h,'Evidence checksum mismatch: '+n)
    report=json.loads((output/'chromium-source-review.json').read_text())
    require(report['schemaVersion']==1 and report['status']=='scoped-source-collected-not-release-approval' and report['publicationAllowed'] is False and report['candidateCommit']==CANDIDATE and report['installerSha256']==INSTALLER and report['chromiumCommit']==CHROMIUM and report['electronCommit']==ELECTRON,'Wrong source evidence identity')
    require(report['metadataBlobs']==FILES and {r['path']:r['tree'] for r in report['scope']}==TREES and len(report['scope'])==len(TREES),'Incorrect scoped inventory')
    rows=archive_entries(output/'chromium-scoped-source.tar.gz')
    for path,h in FILES.items(): require(rows.pop(path,None)==('100644',h),'Metadata blob mismatch: '+path)
    for path,root in TREES.items():
        sub={p[len(path)+1:]:v for p,v in rows.items() if p.startswith(path+'/')}
        for p in sub: rows.pop(path+'/'+p)
        if path=='third_party/eigen3': sub['src']=('160000',EXTERNAL[path+'/src'][1])
        require(flat_tree(sub)==root,'Archived scoped Git tree mismatch: '+path)
    require(not rows,'Unexpected scoped archive files')
    external={r['path']:r for r in report['external']};require(set(external)==set(all_external) and len(report['external'])==len(all_external),'Wrong external inventory')
    for path,(url,commit) in all_external.items():
        r=external[path];name=external_name(path)
        require(r['url']==url and r['commit']==commit and r['archive']==name,'External provenance mismatch')
        raw=(output/(name+'.commit')).read_bytes();require(git_id('commit',raw)==commit and raw.startswith(('tree '+r['tree']+'\n').encode()),'External commit proof mismatch')
        files=archive_entries(output/name);require(len(files)==r['files'] and flat_tree(files)==r['tree'],'External source tree mismatch')
    require({r['path']:(r['size'],r['sha256']) for r in report['archives']}=={p.name:(p.stat().st_size,file_hash(p)) for p in output.glob('*.tar.gz')},'Archive report mismatch')
    return report


def collect(output,runtime,materials):
    output.mkdir() # Never overwrite a previous collection.
    facts,deps=inspect_runtime(runtime,materials)
    # Do not represent any scoped base source as Electron-patched if a patch touches it.
    require(not any(not p.startswith('third_party/blink/') for h in facts['scopedPatchHits'] for p in h['paths']), 'Electron patches touch a collected source tree; review and apply in order before packaging')
    entries=[]; records=[];links={}
    for path,root in TREES.items():
        data,gitlinks,record=collect_tree(path,root);entries.extend(data);records.append(record);links.update(gitlinks);print('Verified',path,record['files'],flush=True)
    require(links=={'third_party/eigen3/src':EXTERNAL['third_party/eigen3/src'][1]},'Unexpected scoped gitlinks')
    for path,h in FILES.items(): entries.append((path,'100644',raw_blob(path,h)))
    require(next(b for p,m,b in entries if p=='DEPS')==deps,'DEPS differs from retained evidence')
    make_tar(output/'chromium-scoped-source.tar.gz',entries)
    require(AXE_ORIGINAL[1].encode() in next(b for p,m,b in entries if p=='third_party/axe-core/README.chromium'),'AXE upstream revision absent from pinned metadata')
    external=[]
    for path,(url,commit) in {**EXTERNAL,'axe-core-upstream':AXE_ORIGINAL}.items():
        name=external_name(path)
        row=external_archive(path,url,commit,output/name);row['archive']=name;external.append(row);print('Verified',path,row['files'],flush=True)
    report={'schemaVersion':1,'status':'scoped-source-collected-not-release-approval','publicationAllowed':False,'candidateCommit':CANDIDATE,'installerSha256':INSTALLER,'chromiumCommit':CHROMIUM,'electronCommit':ELECTRON,'scope':records,'external':external,'facts':facts,'metadataBlobs':FILES,'archives':[{'path':p.name,'size':p.stat().st_size,'sha256':file_hash(p)} for p in sorted(output.glob('*.tar.gz'))], 'blockers':['Blink LGPL covered-source and complete build/relinking closure not established; Blink metadata and ordered Electron patch inventory only','Windows linkage and data inclusion not established from credits','Permanent source availability and recipient notices pending','AXE generated build equivalence and other component notice scope and FFmpeg replacement review remain open']}
    (output/'chromium-source-review.json').write_text(json.dumps(report,indent=2)+'\n')
    (output/'SOURCE-INDEX.md').write_text(f"""# Scoped Chromium source evidence — not release approval

Candidate {CANDIDATE}, installer SHA-256 {INSTALLER}. Chromium {CHROMIUM}; Electron {ELECTRON}.

- chromium-scoped-source.tar.gz: original pinned Chromium NSPR, Hunspell, Eigen integration, hyphenation data, five additional Mozilla/AXE trees and twelve Symphonia vendored source trees; associated GN/Cargo/licence metadata. These are upstream base files, not a complete patched Chromium tree.
- eigen-source.tar.gz and hunspell-dictionaries-source.tar.gz: external Git repositories at the exact DEPS revisions. axe-core-upstream-source.tar.gz: original revision from the pinned Chromium README; matching generated build still unverified. The companion .commit files permit independent commit/tree verification.
- chromium-source-review.json: verified revisions, archive hashes and ordered Electron patch-path triage. Retain the separately verified Electron source archive with the entire Chromium patch series. Metadata patches are not applied to this scoped archive.

This evidence is conservative: notice presence does not prove Windows inclusion. Blink LGPL build and relinking closure, other notice entries, FFmpeg replacement, permanent access and recipient notices remain unresolved. No publication approval. No upstream code was built or executed.
""")
    (output/'SHA256SUMS.txt').write_text(''.join(f'{file_hash(p)}  {p.name}\n' for p in sorted(output.iterdir())))
    verify_collection(output)
    print(report['status'],flush=True)


if __name__=='__main__':
    p=argparse.ArgumentParser();p.add_argument('--output',type=Path,required=True);p.add_argument('--runtime',type=Path);p.add_argument('--materials',type=Path);p.add_argument('--verify',action='store_true');a=p.parse_args()
    if a.verify: print(verify_collection(a.output)['status'])
    else:
        if not a.runtime or not a.materials: p.error('--runtime and --materials are required for collection')
        collect(a.output,a.runtime,a.materials)
