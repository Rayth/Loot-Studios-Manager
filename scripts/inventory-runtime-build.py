"""Bounded source-build metadata investigation. Never execute DEPS, hooks or builds."""
import argparse
import ast
import base64
import hashlib
import json
from pathlib import Path
import re
import tarfile
import urllib.request
import zipfile
import io

RUNTIME_SHA = 'c3e79a02def2adbe8a65463e9edf9a52c1bc6ebe7a39c201d4e4d2c46674ffc0'
ELECTRON_SHA = '8a67af3cba3490c97a06ac487c41f635a852a088f084c1994594848e0b7d8be1'
CHROMIUM = '1a2e4e6fe632976b81792a677a258fff32de7c05'
ELECTRON = '5be310e6f2e0fe786f6496fb7cfbf113f99c8139'
NODE = '77ab945455a12bfcef0b1dc6c4a0b1dc6c76cee5'
INSTALLER = '73f2900f47e1b201aa297e54869521f7d74594aada799f313dde3a835b652cd7'
CHROMIUM_DEPS = 'a88ef7adc9994f0dd062fc5f2c8bbe9a3b150bea'
ROOT_FILES = {
 '.gitmodules':'6614a9fa45c1425851cb1f73c7b83817eb0e9341',
 'docs/windows_build_instructions.md':'224fe5df98bcdb612e1682791957327ea06b5b8a',
 'tools/clang/scripts/update.py':'d40f426d6de9dbc53a253b72a742c003ec320a2a',
 'build/vs_toolchain.py':'8bcba3e3f871dfe90e4e98c8141349cea9bb3720',
 'build/config/compiler/pgo/pgo.gni':'4f9a7b0f30a92b0bbe293f846d50de9a85d32dd8',
 'build/config/siso/configure_siso.py':'cb0ce6aadd79bf1e0fa88f3da6b0b82ffee366e5',
 'build/config/win/visual_studio_version.gni':'bd411669389525e8f03eb329a4cf700ad89b62f3',
 'build/toolchain/win/setup_toolchain.py':'e7651ec9f8b538d0eca24b74fef7cd40771da72e',
 'build/config/BUILDCONFIG.gn':'bc4236a4e7080b005e18bacea92fe1d5d71b5cb1',
}
PUBLIC_RECURSIVE = {
 'src/third_party/angle', 'src/third_party/dawn', 'src/third_party/instrumented_libs',
 'src/third_party/openscreen/src', 'src/third_party/devtools-frontend/src',
 'src/third_party/webpagereplay',
}
PRIVATE_RECURSIVE = {'src/clank','src/components/optimization_guide/internal','src/ios_internal'}
TAG_PINS = {'src':CHROMIUM, 'src/third_party/electron_node':NODE}


def require(ok, message):
    if not ok: raise ValueError(message)


def sha(data): return hashlib.sha256(data).hexdigest()
def blob(data): return hashlib.sha1(f'blob {len(data)}\0'.encode()+data).hexdigest()
def file_sha(path):
    with path.open('rb') as f: return hashlib.file_digest(f,'sha256').hexdigest()


def parse_deps(data):
    """Literal-only subset observed in exact root manifests. Reject unknown syntax."""
    env = {}
    def value(n):
        if isinstance(n, ast.Constant) and type(n.value) in (str,int,bool,type(None)):
            return n.value
        if isinstance(n, (ast.List,ast.Tuple)): return [value(x) for x in n.elts]
        if isinstance(n, ast.Dict):
            result={}
            for k,v in zip(n.keys,n.values):
                require(k is not None,'Dictionary unpacking not supported')
                key=value(k);require(isinstance(key,str) and key not in result,'Duplicate or invalid key')
                result[key]=value(v)
            return result
        if isinstance(n,ast.BinOp) and isinstance(n.op,ast.Add):
            a,b=value(n.left),value(n.right)
            require(isinstance(a,str) and isinstance(b,str),'Only string concatenation supported')
            return a+b
        if (isinstance(n,ast.Call) and isinstance(n.func,ast.Name) and n.func.id in ('Var','Str')
                and len(n.args)==1 and not n.keywords):
            key=value(n.args[0]); require(isinstance(key,str),'Invalid Var/Str')
            if n.func.id=='Str': return key
            require(key in env.get('vars',{}),'Unresolved variable: '+key)
            return env['vars'][key]
        raise ValueError('Unsupported DEPS expression: '+type(n).__name__)
    for s in ast.parse(data.decode('utf-8')).body:
        require(isinstance(s,ast.Assign) and len(s.targets)==1 and isinstance(s.targets[0],ast.Name),'Unsupported DEPS statement')
        name=s.targets[0].id;require(name not in env,'Duplicate assignment: '+name)
        env[name]=value(s.value)
    require(isinstance(env.get('deps'),dict),'Missing deps mapping')
    return env


def inventory(env, root=False):
    rows=[]
    for path, declaration in sorted(env['deps'].items()):
        d={'url':declaration} if isinstance(declaration,str) else declaration
        require(isinstance(d,dict),'Unsupported dependency: '+path)
        kind=d.get('dep_type','git')
        row={'path':path,'kind':kind,'declaration':d,'condition':d.get('condition','true')}
        if kind=='git':
            url=d.get('url','')
            url=re.sub(r'\{([a-zA-Z_][a-zA-Z0-9_]*)\}', lambda match: str(env.get('vars',{}).get(match[1],match[0])),url)
            repo,sep,rev=url.rpartition('@')
            require(sep and repo.startswith('https://') and rev,'Unpinned Git declaration: '+path)
            row.update(repository=repo,declaredRevision=rev,resolvedCommit=rev if re.fullmatch('[0-9a-f]{40}',rev) else TAG_PINS.get(path) if root else None)
        elif kind not in ('cipd','gcs'): raise ValueError('Unknown dependency type: '+kind)
        rows.append(row)
    return {'dependencies':rows,'variables':env.get('vars',{}),'hooks':env.get('hooks',[]),
            'preDepsHooks':env.get('pre_deps_hooks',[]),'recursiveDependencies':env.get('recursedeps',[]),
            'gnArgs':env.get('gclient_gn_args',[]),'otherDeclarations':{k:v for k,v in env.items() if k not in ('deps','vars','hooks','pre_deps_hooks','recursedeps','gclient_gn_args')}}


def write(path,data):
    path.parent.mkdir(parents=True,exist_ok=True)
    with path.open('xb') as f:f.write(data)


def json_bytes(obj): return (json.dumps(obj,indent=2,sort_keys=True)+'\n').encode()


def read_retained(path):
    require(file_sha(path)==RUNTIME_SHA,'Retained runtime artifact hash mismatch')
    with zipfile.ZipFile(path) as z:
        e=z.read('runtime-source/electron-v45.6.1-source.tar.gz')
        c=z.read('runtime-source/chromium-DEPS')
        d=z.read('runtime-source/electron-DEPS')
    require(sha(e)==ELECTRON_SHA and blob(c)==CHROMIUM_DEPS,'Pinned runtime source mismatch')
    return e,c,d


def electron_evidence(e, electron_deps, output):
    prefix='electron-v45.6.1/'
    with tarfile.open(fileobj=io.BytesIO(e),mode='r:gz') as t:
        members={m.name:m for m in t.getmembers()}
        def read(p):
            m=members[prefix+p];require(m.isfile(),'Expected regular Electron file: '+p)
            return t.extractfile(m).read()
        require(read('DEPS')==electron_deps,'Electron DEPS differs from verified archive')
        paths=['DEPS','patches/config.json','script/apply_all_patches.py','build/args/release.gn','build/args/all.gn','build/args/ffmpeg.gn','docs/development/build-instructions-gn.md','docs/development/build-instructions-windows.md','build/pgo_profiles/README.md','script/pgo/download-profiles.py','package.json','yarn.lock','build/pgo_profiles/win-x64.pgo.txt','build/pgo_profiles/v8-builtins.pgo.txt']
        for p in paths:write(output/'electron'/p,read(p))
        profiles=[]
        for target in ('win-x64','v8-builtins'):
            name,h=read('build/pgo_profiles/'+target+'.pgo.txt').decode().split()
            require(re.fullmatch(r'[a-zA-Z0-9._-]+',name) and re.fullmatch('[0-9a-f]{64}',h),'Invalid profile pin')
            profiles.append({'target':target,'filename':name,'sha256':h,'url':'https://dev-cdn-experimental.electronjs.org/pgo/'+name,'retrievalVerified':False})
        patches=[]
        for config in json.loads(read('patches/config.json')):
            directory=config['patch_dir'].removeprefix('src/electron/')
            order=read(directory+'/.patches').decode().splitlines()
            files=[]
            for name in order:
                if not name.strip():continue
                require(re.fullmatch(r'[a-zA-Z0-9_.-]+\.patch',name),'Unexpected patch name')
                data=read(directory+'/'+name)
                files.append({'name':name,'sha256':sha(data)})
            patches.append({'repo':config['repo'],'directory':directory,'order':files})
    return profiles,patches


def fetch(url,limit=4*1024*1024):
    # URLs are derived only from verified root declarations or fixed constants.
    with urllib.request.urlopen(urllib.request.Request(url,headers={'User-Agent':'STL-Library-Manager-build-inventory'}),timeout=45) as r:
        require(r.geturl().startswith('https://'),'Insecure metadata redirect')
        data=r.read(limit+1);require(len(data)<=limit,'Metadata too large');return data


def recursive_metadata(row):
    repo=row['repository']; commit=row['resolvedCommit']
    require(row['path'] in PUBLIC_RECURSIVE and re.fullmatch('[0-9a-f]{40}',commit or ''),'Unexpected recursive dependency')
    require(repo.startswith(('https://chromium.googlesource.com/','https://dawn.googlesource.com/')),'Unexpected recursive host')
    url=repo+'/+/'+commit
    data=base64.b64decode(fetch(url+'/DEPS?format=TEXT'),validate=False)
    listing=fetch(url+'/?format=JSON')
    require(listing.startswith(b")]}'"),'Invalid Gitiles tree listing')
    entries=json.loads(listing.split(b'\n',1)[1])['entries']
    match=[x for x in entries if x['name']=='DEPS' and x['type']=='blob']
    require(len(match)==1 and match[0]['id']==blob(data),'Recursive DEPS blob mismatch')
    return data


def generate(runtime,output,collect=False):
    e,c,d=read_retained(runtime)
    output.mkdir(parents=True,exist_ok=False)
    write(output/'chromium'/'DEPS',c)
    electron=inventory(parse_deps(d),root=True);chromium=inventory(parse_deps(c),root=True)
    profiles,patches=electron_evidence(e,d,output)
    require(set(chromium['recursiveDependencies'])==PUBLIC_RECURSIVE|PRIVATE_RECURSIVE,'Recursive scope changed')
    report={'schemaVersion':1,'status':'build-inventory-incomplete-not-release-approval','publicationAllowed':False,
      'candidateInstallerSha256':INSTALLER,'electronCommit':ELECTRON,'chromiumCommit':CHROMIUM,'nodeCommit':NODE,
      'scope':'Declared dependency inventory; not evaluated gclient graph or complete corresponding source',
      'electron':electron,'chromium':chromium,'profiles':profiles,'patchSeries':patches,
      'recursiveMetadata':[],'rootMetadata':[],'limitations':['Conditions and platform substitutions are not evaluated; variables reflect each file defaults, not the merged gclient environment.','CIPD tags, GCS generations, hook downloads and recursive manifests are not resolved to a complete Windows x64 closure.','No source checkout, patch application, GN generation, compilation or relinking performed.']}
    errors=[]
    for path,expected in ROOT_FILES.items():
        row={'path':path,'gitBlob':expected,'status':'not-retrieved'}
        if collect:
            try:
                data=fetch(f'https://raw.githubusercontent.com/chromium/chromium/{CHROMIUM}/{path}')
                require(blob(data)==expected,'Root metadata blob mismatch')
                write(output/'chromium'/path,data);row.update(status='verified',sha256=sha(data))
            except Exception as ex:row.update(status='failed',error=str(ex));errors.append(path)
        report['rootMetadata'].append(row)
    for row in chromium['dependencies']:
        if row['path'] not in PUBLIC_RECURSIVE|PRIVATE_RECURSIVE:continue
        item={'path':row['path'],'commit':row['resolvedCommit'],'condition':row['condition'],'status':'not-retrieved'}
        if row['path'] in PRIVATE_RECURSIVE:item['status']='private-conditional-not-requested'
        elif collect:
            try:
                data=recursive_metadata(row)
                write(output/'recursive'/row['path']/'DEPS',data)
                item.update(status='retrieved-pinned-endpoint-blob-checked',sha256=sha(data),gitBlob=blob(data))
                try:item['inventory']=inventory(parse_deps(data))
                except ValueError as ex:item.update(parseStatus='requires-review',parseError=str(ex))
            except Exception as ex:item.update(status='failed',error=str(ex));errors.append(row['path'])
        report['recursiveMetadata'].append(item)
    report['metadataCollectionErrors']=errors
    write(output/'BUILD-INVENTORY.json',json_bytes(report))
    checks=''.join(f'{file_sha(p)}  {p.relative_to(output).as_posix()}\n' for p in sorted(output.rglob('*')) if p.is_file())
    write(output/'SHA256SUMS.txt',checks.encode())
    return report


if __name__=='__main__':
    p=argparse.ArgumentParser(description=__doc__);p.add_argument('--runtime',type=Path,required=True);p.add_argument('--output',type=Path,required=True);p.add_argument('--collect-metadata',action='store_true');a=p.parse_args()
    r=generate(a.runtime,a.output,a.collect_metadata)
    print(r['status']);print('Electron declarations:',len(r['electron']['dependencies']),'Chromium declarations:',len(r['chromium']['dependencies']))
    if r['metadataCollectionErrors']:raise SystemExit('Metadata collection incomplete: '+', '.join(r['metadataCollectionErrors']))
