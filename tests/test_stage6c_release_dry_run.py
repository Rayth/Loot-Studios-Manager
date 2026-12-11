"""Offline regression checks for the CI-only dry-run preparation code."""
import importlib.util
import json
import tempfile
import subprocess
import unittest
import zipfile
from pathlib import Path
from unittest.mock import patch

ROOT=Path(__file__).resolve().parents[1]
SPEC=importlib.util.spec_from_file_location('stage6c',ROOT/'scripts/stage6c-release-dry-run.py')
m=importlib.util.module_from_spec(SPEC); SPEC.loader.exec_module(m)

class ReleaseDryRunTests(unittest.TestCase):
    def setUp(self):
        self.tmp=tempfile.TemporaryDirectory(); self.addCleanup(self.tmp.cleanup)
        self.root=Path(self.tmp.name)

    def zip(self, name, files):
        path=self.root/name
        with zipfile.ZipFile(path,'w') as z:
            for k,v in files.items(): z.writestr(k,v)
        return path

    def test_pin_required(self):
        p=self.zip('a.zip',{'file':'value'})
        with m.verified_zip(p,m.file_row(p)['sha256']) as z: self.assertEqual(z.read('file'),b'value')
        with self.assertRaisesRegex(ValueError,'Artifact hash mismatch'): m.verified_zip(p,'0'*64)

    def test_reject_traversal_and_case_alias(self):
        for i,items in enumerate([{'../escape':'x'},{'a':'x','A':'y'},{'C:/unsafe':'x'}]):
            with self.subTest(items=items):
                p=self.zip(f'bad{i}.zip',items)
                with self.assertRaises(ValueError): m.verified_zip(p,m.file_row(p)['sha256'])

    def raw_bad_name_zip(self, filename, bad_name):
        # Write a valid name first, then patch both ZIP filename fields with
        # equal-length bytes. ZipFile.writestr sanitizes backslashes on Windows
        # and NUL on every platform; the raw bytes must survive fixture creation.
        good=b'folder/file'; self.assertEqual(len(good),len(bad_name))
        p=self.zip(filename,{good.decode():'synthetic'})
        data=p.read_bytes(); self.assertEqual(data.count(good),2)
        p.write_bytes(data.replace(good,bad_name))
        with zipfile.ZipFile(p) as z:
            self.assertEqual(z.infolist()[0].orig_filename,bad_name.decode())
        return p

    def test_raw_backslash_and_nul_rejected_on_every_platform(self):
        for i,bad in enumerate((b'folder\\file',b'folder\x00file')):
            with self.subTest(bad=bad):
                p=self.raw_bad_name_zip(f'raw{i}.zip',bad)
                with self.assertRaisesRegex(ValueError,'Unsafe ZIP path'):
                    m.verified_zip(p,m.file_row(p)['sha256'])

    def test_normalized_windows_zip_entry_still_rejected(self):
        p=self.raw_bad_name_zip('windows.zip',b'folder\\file')
        original=zipfile.ZipInfo.__init__
        def windows_init(entry,*args,**kwargs):
            original(entry,*args,**kwargs)
            entry.filename=entry.filename.replace('\\','/')
        # Model Windows reader normalization, independently of host OS.
        with patch.object(zipfile.ZipInfo,'__init__',windows_init):
            with zipfile.ZipFile(p) as z:
                self.assertEqual(z.namelist(),['folder/file'])
                self.assertEqual(z.infolist()[0].orig_filename,'folder\\file')
            with self.assertRaisesRegex(ValueError,'Unsafe ZIP path'):
                m.verified_zip(p,m.file_row(p)['sha256'])

    def test_manifest_rows_reject_duplicate_or_invalid_hash(self):
        row={'path':'a','size':1,'sha256':'a'*64}
        self.assertEqual(m.rows_by_path([row]),{'a':row})
        for rows in ([row,{**row,'path':'A'}],[{**row,'sha256':'bad'}],[{**row,'size':-1}]):
            with self.assertRaises(ValueError): m.rows_by_path(rows)

    def test_candidate_requires_exact_identity_and_bytes(self):
        b=b'synthetic installer'; installer={'path':'example.exe','size':len(b),'sha256':m.digest(b)}
        payload=[{'path':'app','size':1,'sha256':'a'*64}]
        record={'version':m.VERSION,'sourceCommit':m.COMMIT,'files':{'candidate':{'name':'example.exe','size':len(b),'sha256':m.digest(b)}},'payload':payload}
        for i,(rec,content,extra,ok) in enumerate([(record,b,{},True),({**record,'sourceCommit':'bad'},b,{},False),(record,b'changed',{},False),(record,b,{'extra':'x'},False),({**record,'payload':[]},b,{},False)]):
            p=self.zip(f'candidate{i}.zip',{'candidate.exe':content,'inputs.json':json.dumps(rec),'installer-safety-guest.ps1':'not executed',**extra})
            with patch.object(m,'INSTALLER',installer),zipfile.ZipFile(p) as z:
                dest=self.root/f'output{i}.exe'
                if ok: m.verify_candidate(z,{'files':payload},dest); self.assertEqual(dest.read_bytes(),b)
                else:
                    with self.assertRaises(ValueError): m.verify_candidate(z,{'files':payload},dest)

    def test_asset_zip_preserves_exact_bytes_and_refuses_overwrite(self):
        p=self.root/'materials.zip'; files={'a.txt':b'\r\n','nested/b':b'\x00\xff'}
        m.make_zip(p,files)
        with zipfile.ZipFile(p) as z: self.assertEqual({n:z.read(n) for n in z.namelist()},files)
        with self.assertRaises(FileExistsError): m.make_zip(p,files)

    def test_final_checksum_binds_every_asset_and_manifest(self):
        out=self.root/'assets';out.mkdir();(out/'asset').write_bytes(b'data')
        manifest={'assets':m.write_checksums(out,['asset']),'publicationAllowed':False}
        (out/'RELEASE-MANIFEST.json').write_text(json.dumps(manifest))
        sums=''.join(f"{m.file_row(out/n)['sha256']}  {n}\n" for n in ['RELEASE-MANIFEST.json','asset'])
        (out/'SHA256SUMS.txt').write_text(sums);m.verify_final(out,manifest)
        (out/'asset').write_bytes(b'wrong')
        with self.assertRaisesRegex(ValueError,'asset changed'):m.verify_final(out,manifest)
        (out/'asset').write_bytes(b'data');(out/'RELEASE-MANIFEST.json').write_text('{}')
        with self.assertRaisesRegex(ValueError,'manifest identity'):m.verify_final(out,manifest)
        (out/'RELEASE-MANIFEST.json').write_text(json.dumps(manifest))
        (out/'SHA256SUMS.txt').write_text('bad')
        with self.assertRaisesRegex(ValueError,'checksum manifest'):m.verify_final(out,manifest)
        (out/'extra').write_bytes(b'x')
        with self.assertRaisesRegex(ValueError,'asset set'):m.verify_final(out,manifest)

    def test_exact_git_archive_and_shipped_source_change_gate(self):
        repo=self.root/'repo';repo.mkdir()
        def git(*args):return subprocess.check_output(['git','-C',str(repo),*args]).decode().strip()
        git('init','-q');git('config','user.name','Synthetic Test');git('config','user.email','test@example.invalid');git('config','core.autocrlf','false');git('config','commit.gpgsign','false')
        for name in ('package.json','package-lock.json'):(repo/name).write_bytes((ROOT/'tests/fixtures/beta-native-baseline'/name).read_bytes())
        (repo/'app.txt').write_text('accepted');git('add','.');git('commit','-qm','accepted');accepted=git('rev-parse','HEAD')
        (repo/'STAGE6C.md').write_text('audit only');git('add','.');git('commit','-qm','audit');head=git('rev-parse','HEAD')
        with patch.object(m,'COMMIT',accepted):
            archive=self.root/'source.zip';self.assertEqual(m.check_source(repo,archive,head),['STAGE6C.md'])
            with zipfile.ZipFile(archive) as z:
                self.assertEqual(z.comment.decode(),accepted);self.assertNotIn('STL-Library-Manager/STAGE6C.md',z.namelist())
            (repo/'app.txt').write_text('changed')
            with self.assertRaisesRegex(ValueError,'Dirty'):m.check_source(repo,self.root/'dirty.zip',head)
            git('add','.');git('commit','-qm','runtime changed');new=git('rev-parse','HEAD')
            with self.assertRaisesRegex(ValueError,'Shipped or unreviewed'):m.check_source(repo,self.root/'changed.zip',new)

    def test_source_and_release_notes_are_explicitly_draft(self):
        for n in ('STAGE6C-SOURCE-INDEX.md','STAGE6C-RELEASE-NOTES.md'):
            content=(ROOT/n).read_text();self.assertIn('v'+m.VERSION,content);self.assertIn(m.COMMIT,content)
        self.assertIn('not approved for publication',(ROOT/'STAGE6C-RELEASE-NOTES.md').read_text())

    def test_workflow_read_only_pinned_artifact_ids_and_no_binary_upload(self):
        y=(ROOT/'.github/workflows/stage6c-release-dry-run.yml').read_text()
        self.assertIn('workflow_dispatch:',y); self.assertIn('contents: read',y); self.assertIn('actions: read',y)
        for name,(i,_) in m.ARTIFACTS.items():self.assertIn(f'{name}:{i}',y)
        for bad in ['contents: write','actions: write','gh release','git push','npm run dist:win','signpath/','/assets/*']:
            self.assertNotIn(bad,y)
        self.assertIn('/review/*',y);self.assertIn('if: always()',y)
        self.assertTrue(m.BLOCKERS)
        existing=(ROOT/'.github/workflows/release-preparation.yml').read_text()
        self.assertIn("distribution-approved: 'false'",existing)
        self.assertIn("needs.build.outputs.distribution-approved == 'true'",existing)
        self.assertIn('node scripts/prepare-distribution-materials.mjs',existing)

if __name__=='__main__': unittest.main()
