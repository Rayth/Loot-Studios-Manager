import hashlib
import importlib.util
import io
import json
from pathlib import Path
import subprocess
import tarfile
import tempfile
import unittest
from unittest.mock import patch

ROOT=Path(__file__).resolve().parents[1]
spec=importlib.util.spec_from_file_location('collector',ROOT/'scripts/collect-chromium-source.py')
m=importlib.util.module_from_spec(spec);spec.loader.exec_module(m)


def fixture():
    data=b'hello\n';h=m.git_id('blob',data)
    root=m.git_id('tree',b'100644 file\0'+bytes.fromhex(h))
    return data,root,[{'path':'file','type':'blob','mode':'100644','sha':h,'size':len(data)}]


class ChromiumSourceTests(unittest.TestCase):
    def test_exact_tree_and_blob(self):
        data,root,rows=fixture()
        self.assertEqual(m.verify_tree(rows,root),{'file':rows[0]})
        with patch.object(m,'get',return_value=data): self.assertEqual(m.raw_blob('file',rows[0]['sha'],len(data)),data)
        with patch.object(m,'get',return_value=b'bad'),self.assertRaises(ValueError): m.raw_blob('file',rows[0]['sha'])

    def test_tree_mismatch_and_duplicate(self):
        _,root,rows=fixture()
        for corrupt in [rows+rows,[{**rows[0],'sha':'0'*40}],[{**rows[0],'mode':'100755'}],[]]:
            with self.assertRaises(ValueError): m.verify_tree(corrupt,root)

    def test_git_tree_order_and_nested_gitlink(self):
        _,_,rows=fixture();h=rows[0]['sha'];link='1'*40
        sub=m.git_id('tree',b'160000 external\0'+bytes.fromhex(link))
        root=m.git_id('tree',b'100644 a.txt\0'+bytes.fromhex(h)+b'40000 a\0'+bytes.fromhex(sub))
        rows=[{**rows[0],'path':'a.txt'},{'path':'a','type':'tree','mode':'040000','sha':sub},{'path':'a/external','type':'commit','mode':'160000','sha':link}]
        self.assertEqual(len(m.verify_tree(rows,root)),3)
        with self.assertRaises(ValueError): m.verify_tree(rows[:1]+rows[2:],root)

    def test_unsafe_paths_and_modes(self):
        _,root,rows=fixture()
        for name in ['../file','/file','C:/file','a\\b','a//b','a/./b','a\0b','a\nb']:
            with self.assertRaises(ValueError): m.verify_tree([{**rows[0],'path':name}],root)
        with self.assertRaises(ValueError): m.verify_tree([{**rows[0],'mode':'120000'}],root)

    def test_truncated_tree_and_correct_collection(self):
        data,root,rows=fixture()
        with patch.object(m,'get',return_value=json.dumps({'sha':root,'truncated':True,'tree':rows}).encode()),self.assertRaises(ValueError): m.collect_tree('source',root)
        with patch.object(m,'get',return_value=json.dumps({'sha':root,'truncated':False,'tree':rows}).encode()),patch.object(m,'raw_blob',return_value=data):
            files,links,report=m.collect_tree('source',root)
        self.assertEqual(files,[('source/file','100644',data)]);self.assertEqual(links,{});self.assertEqual(report['files'],1)

    def test_archive_determinism_and_no_overwrite(self):
        with tempfile.TemporaryDirectory() as tmp:
            a,b=Path(tmp)/'a.tar.gz',Path(tmp)/'b.tar.gz';entries=[('file','100644',b'abc'),('build.sh','100755',b'test')]
            m.make_tar(a,entries);m.make_tar(b,list(reversed(entries)))
            self.assertEqual(a.read_bytes(),b.read_bytes())
            with self.assertRaises(FileExistsError): m.make_tar(a,entries)
            with tarfile.open(a) as t: self.assertEqual(t.getmember('build.sh').mode,0o755)

    def test_flat_tree_from_archive_matches_real_git(self):
        with tempfile.TemporaryDirectory() as tmp:
            root=Path(tmp);repo=root/'repo';repo.mkdir()
            def git(*args): return subprocess.check_output(['git','-C',str(repo),*args]).decode().strip()
            git('init','-q');(repo/'a').mkdir();(repo/'a'/'file').write_bytes(b'hello');(repo/'a.txt').write_bytes(b'other');(repo/'z').write_bytes(b'shell');git('add','.');git('update-index','--chmod=+x','z')
            tree=git('write-tree');archive=root/'source.tar.gz'
            m.make_tar(archive,[('a/file','100644',b'hello'),('a.txt','100644',b'other'),('z','100755',b'shell')]);self.assertEqual(m.flat_tree(m.archive_entries(archive)),tree)
            with self.assertRaises(ValueError): m.flat_tree({'a':('100644','0'*40),'a/x':('100644','1'*40)})

    def test_external_commit_and_tracked_archive_proof(self):
        with tempfile.TemporaryDirectory() as tmp:
            root=Path(tmp);repo=root/'repo';repo.mkdir()
            def git(*args): return subprocess.check_output(['git','-C',str(repo),*args]).decode().strip()
            git('init','-q');(repo/'file').write_bytes(b'data');(repo/'.gitattributes').write_text('file export-ignore\n');git('add','.');git('-c','user.email=test@example.invalid','-c','user.name=Test','commit','-qm','fixture')
            commit=git('rev-parse','HEAD');tree=git('rev-parse','HEAD^{tree}');archive=root/'source.tar.gz'
            # Production uses only the pinned HTTPS repositories. Substitute a local fixture fetch for the unit test.
            original=subprocess.check_output
            def local_fetch(args,**kwargs):
                if 'fetch' in args:
                    args=list(args);args[args.index('protocol.file.allow=never')]='protocol.file.allow=always'
                return original(args,**kwargs)
            with patch.object(m.subprocess,'check_output',side_effect=local_fetch): r=m.external_archive('fixture',str(repo),commit,archive)
            self.assertEqual(r['tree'],tree);self.assertEqual(m.git_id('commit',(root/'source.tar.gz.commit').read_bytes()),commit);self.assertEqual(m.flat_tree(m.archive_entries(archive)),tree)
            self.assertIn('file',m.archive_entries(archive))

    def test_offline_collection_verifier_rejects_rehashed_wrong_source(self):
        with tempfile.TemporaryDirectory() as tmp:
            out=Path(tmp);data,tree,rows=fixture()
            external_tree=m.git_id('tree',b'100644 file\0'+bytes.fromhex(m.git_id('blob',data)))
            raw=('tree '+external_tree+'\n\nfixture\n').encode();commit=m.git_id('commit',raw)
            eigen='third_party/eigen3';eigen_tree=m.git_id('tree',b'100644 file\0'+bytes.fromhex(rows[0]['sha'])+b'160000 src\0'+bytes.fromhex(commit))
            trees={eigen:eigen_tree,'other':tree};external={eigen+'/src':('https://example.invalid/eigen',commit),'third_party/hunspell_dictionaries':('https://example.invalid/dicts',commit)};axe=('https://example.invalid/axe',commit)
            m.make_tar(out/'chromium-scoped-source.tar.gz',[(eigen+'/file','100644',data),('other/file','100644',data)])
            records=[]
            for path,(url,c) in {**external,'axe-core-upstream':axe}.items():
                name=m.external_name(path);m.make_tar(out/name,[('file','100644',data)]);(out/(name+'.commit')).write_bytes(raw);records.append({'path':path,'url':url,'commit':c,'tree':external_tree,'files':1,'archive':name})
            (out/'SOURCE-INDEX.md').write_text('not release approval')
            report={'schemaVersion':1,'status':'scoped-source-collected-not-release-approval','publicationAllowed':False,'candidateCommit':m.CANDIDATE,'installerSha256':m.INSTALLER,'chromiumCommit':m.CHROMIUM,'electronCommit':m.ELECTRON,'scope':[{'path':p,'tree':h} for p,h in trees.items()],'external':records,'metadataBlobs':{}}
            def refresh():
                report['archives']=[{'path':p.name,'size':p.stat().st_size,'sha256':m.file_hash(p)} for p in out.glob('*.tar.gz')];(out/'chromium-source-review.json').write_text(json.dumps(report));(out/'SHA256SUMS.txt').write_text(''.join(f'{m.file_hash(p)}  {p.name}\n' for p in sorted(out.iterdir()) if p.name!='SHA256SUMS.txt'))
            with patch.object(m,'TREES',trees),patch.object(m,'FILES',{}),patch.object(m,'EXTERNAL',external),patch.object(m,'AXE_ORIGINAL',axe):
                refresh();self.assertEqual(m.verify_collection(out)['status'],report['status'])
                (out/'chromium-scoped-source.tar.gz').unlink();m.make_tar(out/'chromium-scoped-source.tar.gz',[(eigen+'/file','100644',data),('other/file','100644',b'wrong')]);refresh()
                with self.assertRaisesRegex(ValueError,'Archived scoped Git tree mismatch'): m.verify_collection(out)

    def test_wrong_retained_artifact_refused(self):
        with tempfile.TemporaryDirectory() as tmp:
            p=Path(tmp)/'bad.zip';p.write_bytes(b'bad')
            with self.assertRaises(ValueError): m.inspect_runtime(p,p)

    def test_pins_and_read_only_workflow(self):
        self.assertEqual(len(m.TREES),21);self.assertEqual(len(m.EXTERNAL),2)
        for p,h in {**m.TREES,**m.FILES}.items(): self.assertRegex(h,r'^[a-f0-9]{40}$');m.safe_path(p)
        text=(ROOT/'.github/workflows/chromium-source-evidence.yml').read_text()
        self.assertIn('contents: read',text);self.assertIn('actions: read',text);self.assertIn('persist-credentials: false',text)
        for forbidden in ['contents: write','gh release','npm run dist','signpath','git push']:
            self.assertNotIn(forbidden,text.lower())

if __name__=='__main__': unittest.main()
