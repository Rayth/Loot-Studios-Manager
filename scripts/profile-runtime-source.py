"""Conservative Windows x64 declaration triage and bounded public source probes.
Not gclient, a build graph, source closure, or release approval. Never runs hooks.
"""
import argparse
import ast
import collections
import importlib.util
import json
from pathlib import Path, PurePosixPath
import re
import urllib.parse
import urllib.request
import zipfile

spec = importlib.util.spec_from_file_location('inventory', Path(__file__).with_name('inventory-runtime-build.py'))
m = importlib.util.module_from_spec(spec)
spec.loader.exec_module(m)
INPUT_SHA = '55e094d6c09a6ad3286eca23b1b7b2a74e42d3a1dcacf365b34543548fd68acb'
PLATFORM = dict(host_os='win', host_cpu='x64', checkout_win=True, checkout_x64=True,
                **{f'checkout_{x}':False for x in ('linux','mac','android','ios','chromeos','fuchsia','arm','arm64','x86','mips','mips64','ppc','s390','riscv64')})
# Explicit scenario overrides, not a claim of actual merged gclient variables.
OVERRIDES = dict(build_with_chromium=True, dawn_standalone=False, checkout_src_internal=False,
                 checkout_src_internal_infra=False, checkout_google_internal=False,
                 checkout_instrumented_libraries=False, checkout_angle_internal=False,
                 checkout_pgo_profiles=False, checkout_openxr=False, checkout_clang_tidy=True)
CORE_PATHS = {'src','src/third_party/electron_node','src/third_party/nan','src/v8',
              'src/third_party/ffmpeg','src/third_party/eigen3/src','src/third_party/hunspell_dictionaries',
              'src/third_party/angle','src/third_party/dawn','src/third_party/openscreen/src',
              'src/third_party/devtools-frontend/src','src/third_party/depot_tools',
              'src/third_party/skia','src/third_party/boringssl/src'}
UNKNOWN = object()

def evaluate(condition, env):
    """Tri-state AST interpreter; unknowns never become false via truthiness."""
    missing=set()
    def truth(v): return v if type(v) is bool else UNKNOWN
    def expr(s, active):
        if s == 'true': return True
        if s == 'false': return False
        try: return walk(ast.parse(s,mode='eval').body, active)
        except (SyntaxError, RecursionError, ValueError): return UNKNOWN
    def walk(n, active):
        if isinstance(n,ast.Constant) and type(n.value) in (bool,str,int):
            if isinstance(n.value,str) and '{' in n.value:
                names=re.findall(r'\{([a-zA-Z_]\w*)\}',n.value)
                if any(k not in env or not isinstance(env[k],str) for k in names):
                    missing.update(k for k in names if k not in env or not isinstance(env[k],str));return UNKNOWN
                return re.sub(r'\{([a-zA-Z_]\w*)\}',lambda x:env[x[1]],n.value)
            return n.value
        if isinstance(n,ast.Name):
            k=n.id
            if k not in env or k in active: missing.add(k);return UNKNOWN
            v=env[k]
            if isinstance(v,str) and (v in ('True','False') or k.startswith(('checkout_','download_','skip_')) and k not in ('checkout_configuration','checkout_fuchsia_boot_images','checkout_fuchsia_internal_images')):
                return expr(v,active|{k})
            return v
        if isinstance(n,ast.UnaryOp) and isinstance(n.op,ast.Not):
            v=truth(walk(n.operand,active));return UNKNOWN if v is UNKNOWN else not v
        if isinstance(n,ast.BoolOp) and isinstance(n.op,(ast.And,ast.Or)):
            vals=[truth(walk(x,active)) for x in n.values]
            decisive=False if isinstance(n.op,ast.And) else True
            return decisive if decisive in vals else UNKNOWN if UNKNOWN in vals else not decisive
        if isinstance(n,ast.Compare) and len(n.ops)==1 and isinstance(n.ops[0],(ast.Eq,ast.NotEq)):
            a,b=walk(n.left,active),walk(n.comparators[0],active)
            if UNKNOWN in (a,b):return UNKNOWN
            return (a==b) if isinstance(n.ops[0],ast.Eq) else (a!=b)
        return UNKNOWN
    result=truth(expr(condition,set()))
    return ('unknown' if result is UNKNOWN else 'selected' if result else 'not-selected'),sorted(missing)

def load_evidence(path):
    m.require(m.file_sha(path)==INPUT_SHA,'Wrong hosted inventory artifact')
    with zipfile.ZipFile(path) as z:
        entries=[x for x in z.infolist() if not x.is_dir()]
        names=[x.orig_filename for x in entries]
        m.require(len(set(n.casefold() for n in names))==len(names),'Duplicate ZIP entry')
        for x in entries:
            n=x.orig_filename;p=PurePosixPath(n)
            m.require(n==x.filename and not p.is_absolute() and '..' not in p.parts and '\\' not in n and ':' not in n and '\x00' not in n,'Unsafe ZIP path')
        m.require(z.testzip() is None,'ZIP CRC mismatch')
        prefix='build-inventory/'
        checks={}
        for line in z.read(prefix+'SHA256SUMS.txt').decode().splitlines():
            h, sep, n=line.partition('  ')
            m.require(sep and re.fullmatch('[0-9a-f]{64}',h) and n not in checks,'Invalid checksum row')
            checks[n]=h
        m.require(set(names)=={prefix+n for n in checks}|{prefix+'SHA256SUMS.txt','build-inventory.log'},'Unexpected evidence inventory')
        for n,h in checks.items():m.require(m.sha(z.read(prefix+n))==h,'Evidence hash mismatch: '+n)
        r=json.loads(z.read(prefix+'BUILD-INVENTORY.json'))
        m.require(r['candidateInstallerSha256']==m.INSTALLER and r['electronCommit']==m.ELECTRON and r['chromiumCommit']==m.CHROMIUM and r['nodeCommit']==m.NODE and r['publicationAllowed'] is False and not r['metadataCollectionErrors'],'Unexpected candidate or evidence status')
        m.require(m.blob(z.read(prefix+'chromium/DEPS'))==m.CHROMIUM_DEPS,'Wrong Chromium DEPS')
        for p,h in m.ROOT_FILES.items():m.require(m.blob(z.read(prefix+'chromium/'+p))==h,'Wrong root metadata: '+p)
        for scope in ('electron','chromium'):
            m.require(m.inventory(m.parse_deps(z.read(prefix+scope+'/DEPS')),root=True)==r[scope],'Root inventory differs from raw DEPS')
        for item in r['recursiveMetadata']:
            if item['path'] in m.PUBLIC_RECURSIVE:
                raw=z.read(prefix+'recursive/'+item['path']+'/DEPS')
                m.require(m.blob(raw)==item['gitBlob'] and m.inventory(m.parse_deps(raw))==item['inventory'],'Nested inventory mismatch')
        m.require({i['path'] for i in r['recursiveMetadata']}==m.PUBLIC_RECURSIVE|m.PRIVATE_RECURSIVE,'Recursive scope mismatch')
        return r

def make_profile(r):
    scopes=[('electron',r['electron'],'selected'),('chromium',r['chromium'],'selected')]
    rootstates={x['path']:evaluate(x['condition'],r['chromium']['variables']|PLATFORM|OVERRIDES)[0] for x in r['chromium']['dependencies']}
    scopes.extend((x['path'],x['inventory'],rootstates[x['path']]) for x in r['recursiveMetadata'] if 'inventory' in x)
    rows=[];hooks=[];recursion=[]
    for name,inv,parent in scopes:
        env=inv['variables']|PLATFORM|OVERRIDES
        for row in inv['dependencies']:
            state,unknown=evaluate(row['condition'],env)
            state='not-selected' if parent=='not-selected' else 'unknown' if parent=='unknown' and state=='selected' else state
            rows.append(dict(row,scope=name,scenarioState=state,unknownVariables=unknown))
        for hook in inv['hooks']+inv['preDepsHooks']:
            state,unknown=evaluate(hook.get('condition','true'),env)
            if parent=='not-selected':state='not-selected'
            elif parent=='unknown' and state=='selected':state='unknown'
            hooks.append(dict(scope=name,scenarioState=state,unknownVariables=unknown,declaration=hook))
        recursion.append(dict(scope=name,parentState=parent,recursiveDeclarations=inv['recursiveDependencies'],relativePaths=inv['otherDeclarations'].get('use_relative_paths',False)))
    counts=dict(collections.Counter(x['scenarioState'] for x in rows))
    core=[dict(path='src/electron',repository='https://github.com/electron/electron',resolvedCommit=m.ELECTRON)]+[x for x in rows if x['scope'] in ('electron','chromium') and x['path'] in CORE_PATHS]
    m.require(len(core)==len(CORE_PATHS)+1 and all(re.fullmatch('[0-9a-f]{40}',x['resolvedCommit'] or '') for x in core),'Core probe scope mismatch')
    deeper=[]
    for scope in recursion[2:]:
        for path in scope['recursiveDeclarations']:
            matches=[x for x in rows if x['scope']==scope['scope'] and x['path']==path]
            deeper.append(dict(scope=scope['scope'],path=path,scenarioState=matches[0]['scenarioState'] if len(matches)==1 else 'unknown'))
            if len(matches)==1 and matches[0]['scenarioState']=='selected' and matches[0]['kind']=='git' and matches[0]['resolvedCommit']:
                core.append(dict(matches[0],path=scope['scope']+'/'+path))
    return dict(schemaVersion=1,status='windows-source-profile-incomplete-not-release-approval',publicationAllowed=False,
                candidateInstallerSha256=m.INSTALLER,inputArtifactSha256=INPUT_SHA,platform=PLATFORM,scenarioOverrides=OVERRIDES,
                counts=counts,declarations=rows,hooks=hooks,recursiveScope=recursion,deeperRecursiveDeclarations=deeper,coreProbePlan=core,profiles=r['profiles'],
                limitations=['Scenario only: file-local variables plus explicit overrides, not gclient variable inheritance, checkout resolution, or GN linkage.','Counts include overlapping and relative dependency declarations, not unique repositories or linked components.','Unknown expressions and uncollected deeper recursive manifests remain unresolved; not-selected is not a licence exclusion.','No CIPD instances, GCS downloads, hooks, generated inputs, full source, or relinking verified.'])

def probe_commit(row):
    url=urllib.parse.urlsplit(row['repository']);commit=row['resolvedCommit']
    m.require(url.scheme=='https' and not url.username and not url.password and not url.query and not url.fragment and re.fullmatch('[0-9a-f]{40}',commit),'Unsafe probe target')
    if url.netloc=='github.com':
        repo=url.path.removesuffix('.git').strip('/')
        m.require(re.fullmatch(r'[\w.-]+/[\w.-]+',repo),'Unsafe GitHub repository')
        endpoint='https://api.github.com/repos/'+repo+'/commits/'+commit
        data=json.loads(m.fetch(endpoint));actual=data['sha']
    else:
        m.require(url.netloc in ('chromium.googlesource.com','dawn.googlesource.com','boringssl.googlesource.com','skia.googlesource.com'),'Unapproved Gitiles host')
        endpoint=row['repository'].rstrip('/')+'/+/'+commit+'?format=JSON'
        raw=m.fetch(endpoint);m.require(raw.startswith(b")]}'\n"),'Invalid Gitiles response');actual=json.loads(raw.split(b'\n',1)[1])['commit']
    m.require(actual==commit,'Source endpoint commit mismatch')
    return dict(path=row['path'],commit=commit,endpoint=endpoint,status='commit-metadata-verified')

def probe_profile(row):
    expected='https://dev-cdn-experimental.electronjs.org/pgo/'+row['filename']
    m.require(row['url']==expected and re.fullmatch('[a-zA-Z0-9._-]+',row['filename']),'Invalid profile target')
    with urllib.request.urlopen(urllib.request.Request(expected,method='HEAD',headers={'User-Agent':'STL-Library-Manager-source-profile'}),timeout=30) as response:
        m.require(response.geturl().startswith('https://') and 200<=response.status<300,'Profile HEAD failed')
        return dict(target=row['target'],url=expected,status='head-reachable-not-content-verified',contentLength=response.headers.get('Content-Length'),expectedSha256=row['sha256'])

def generate(input_path,output,probe=False):
    r=make_profile(load_evidence(input_path));results=[]
    if probe:
        for row in r['coreProbePlan']:
            try:results.append(probe_commit(row))
            except Exception as e:results.append(dict(path=row['path'],status='probe-failed',error=str(e)))
        for row in r['profiles']:
            try:results.append(probe_profile(row))
            except Exception as e:results.append(dict(target=row['target'],status='probe-failed',error=str(e)))
    r['probeResults']=results
    r['probeFailures']=sum(x['status']=='probe-failed' for x in results)
    output.mkdir(parents=True,exist_ok=False)
    m.write(output/'WINDOWS-SOURCE-PROFILE.json',m.json_bytes(r))
    m.write(output/'SHA256SUMS.txt',(m.file_sha(output/'WINDOWS-SOURCE-PROFILE.json')+'  WINDOWS-SOURCE-PROFILE.json\n').encode())
    return r

if __name__=='__main__':
    p=argparse.ArgumentParser(description=__doc__);p.add_argument('--inventory',type=Path,required=True);p.add_argument('--output',type=Path,required=True);p.add_argument('--probe',action='store_true');a=p.parse_args()
    r=generate(a.inventory,a.output,a.probe)
    print(r['status']);print(r['counts']);print('Probe failures:',r['probeFailures'])
    if r['probeFailures']:raise SystemExit('One or more availability probes failed; review retained diagnostics')
