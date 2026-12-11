"""Private core assembly, exact source and acceptance binding regressions."""
import copy
import importlib.util
import json
from pathlib import Path
import subprocess
import tempfile
import unittest
from unittest.mock import patch
import zipfile

ROOT = Path(__file__).resolve().parents[1]
SPEC = importlib.util.spec_from_file_location('private_candidate', ROOT/'scripts/prepare-private-candidate.py')
m = importlib.util.module_from_spec(SPEC); SPEC.loader.exec_module(m)
RECORD = json.loads((ROOT/'STAGE6B-CORRECTED-INSTALLER-ACCEPTANCE.json').read_text(encoding='utf-8'))


class PrivateCandidateTests(unittest.TestCase):
    def setUp(self):
        tmp = tempfile.TemporaryDirectory(); self.addCleanup(tmp.cleanup); self.root = Path(tmp.name)

    def archive(self, name, rows):
        p = self.root/name
        with zipfile.ZipFile(p,'x') as z:
            for n, b in rows.items(): z.writestr(n,b)
        return p

    def historical(self):
        r=RECORD
        return {'schemaVersion':1,'state':'reviewed-v26-upgrade-passed','sourceCommit':r['sourceCommit'],
            'runId':r['runId'],'version':r['version'],'candidateSha256':r['installer']['sha256'],
            'legacySha256':m.LEGACY_HASH,'environment':'github-hosted-windows','cases':copy.deepcopy(m.HISTORICAL_CASES),
            'operations':[
              {'operation':'installer','case':'reviewed-v26-install','exitCode':0},
              {'operation':'installer','case':'reviewed-v26-to-v27-upgrade','exitCode':0},
              {'operation':'candidate-payload-verified','case':'reviewed-v26-to-v27-upgrade','files':92},
              {'operation':'uninstaller-launcher','case':'reviewed-v26-upgrade-uninstall','exitCode':0,'waitedForTree':True},
              {'operation':'uninstaller-postconditions','case':'reviewed-v26-upgrade-uninstall','elapsedMs':10,'polls':1,'final':{
                  'complete':True,'installKeyPresent':False,'uninstallKeyPresent':False,'directoryPresent':False,'shortcutsPresent':0}}]}

    def test_manual_acceptance_exact_binary_commit_run_and_seven_checks(self):
        m.verify_manual(RECORD)
        for field, value in [('runId','1'),('sourceCommit','0'*40),('installerSha256','0'*64),('status','pending'),('checks',{})]:
            r=copy.deepcopy(RECORD);r['manualAcceptance'][field]=value
            with self.subTest(field=field), self.assertRaisesRegex(ValueError,'manual acceptance'): m.verify_manual(r)
        with self.assertRaisesRegex(ValueError,'manual acceptance'): m.verify_manual({**RECORD,'manualAcceptancePending':True})

    def test_historical_report_binding_and_removal_requirements(self):
        good=self.historical()
        for i,field,value in [(0,None,None),(1,'sourceCommit','0'*40),(2,'legacySha256','a'*64),(3,'candidateSha256','a'*64),(4,'cases',[]),(5,'runId','1')]:
            s=copy.deepcopy(good)
            if field:s[field]=value
            p=self.archive(f'h{i}.zip',{'installer-safety.json':json.dumps(s)})
            r=copy.deepcopy(RECORD);r['historicalUpgrade']['artifact']['sha256']=m.base.file_row(p)['sha256']
            if field:
                with self.assertRaisesRegex(ValueError,'Historical upgrade identity'): m.verify_historical(r,p)
            else: m.verify_historical(r,p)
        for i in range(3):
            s=copy.deepcopy(good)
            if i==0:s['operations'][2]['files']=91
            elif i==1:s['operations'][3]['exitCode']=2
            else:s['operations'][4]['final']['directoryPresent']=True
            p=self.archive(f'op{i}.zip',{'installer-safety.json':json.dumps(s)})
            r=copy.deepcopy(RECORD);r['historicalUpgrade']['artifact']['sha256']=m.base.file_row(p)['sha256']
            with self.assertRaises(ValueError): m.verify_historical(r,p)
        with self.assertRaisesRegex(ValueError,'Artifact hash mismatch'):m.verify_historical(RECORD,p)

    def test_candidate_byte_and_payload_checks(self):
        b=b'private test fixture';r=copy.deepcopy(RECORD);r['installer']={**r['installer'],'size':len(b),'sha256':m.base.digest(b)}
        prod={'files':[{'path':'app','size':10,'sha256':'a'*64}]}
        data={'sourceCommit':r['sourceCommit'],'version':r['version'],'payload':prod['files'],
              'files':{'candidate':{'name':r['installer']['path'],'size':len(b),'sha256':m.base.digest(b)}}}
        for i,(d,content,extra,ok) in enumerate([(data,b,{},True),({**data,'sourceCommit':'0'*40},b,{},False),(data,b'x'*len(b),{},False),({**data,'payload':[]},b,{},False),(data,b,{'extra':'x'},False)]):
            p=self.archive(f'c{i}.zip',{'candidate.exe':content,'inputs.json':json.dumps(d),'installer-safety-guest.ps1':'fixture',**extra})
            with zipfile.ZipFile(p) as z:
                out=self.root/f'candidate{i}.exe'
                if ok:
                    m.candidate_bytes(z,r,prod,out);self.assertEqual(out.read_bytes(),b)
                    with self.assertRaises(FileExistsError):m.candidate_bytes(z,r,prod,out)
                else:
                    with self.assertRaises(ValueError):m.candidate_bytes(z,r,prod,out)

    def test_exact_source_uses_reviewed_commit_not_working_tree(self):
        repo=self.root/'repo';repo.mkdir()
        def git(*args):return subprocess.check_output(['git','-C',str(repo),*args]).decode().strip()
        git('init','-q');git('config','user.name','Synthetic Test');git('config','user.email','test@example.invalid');git('config','core.autocrlf','false');git('config','commit.gpgsign','false')
        r=copy.deepcopy(RECORD)
        # Use accepted historical input fixture for the exact promoted graph;
        # current package files may subsequently carry a beta version.
        pkg=json.loads((ROOT/'tests/fixtures/beta-native/package.json').read_text());pkg['build'].pop('npmRebuild');pkg['build']['nativeModules']={'npmRebuild':False};pkg['build']['win']['sign']=False
        (repo/'package.json').write_text(json.dumps(pkg),encoding='utf-8')
        (repo/'package-lock.json').write_bytes((ROOT/'tests/fixtures/beta-native/package-lock.json').read_bytes())
        (repo/'app.txt').write_text('accepted',encoding='utf-8');git('add','.');git('commit','-qm','accepted');r['sourceCommit']=git('rev-parse','HEAD')
        for n,k in [('package.json','packageSha256'),('package-lock.json','lockSha256')]:r[k]=m.base.file_row(repo/n)['sha256']
        (repo/'app.txt').write_text('changed',encoding='utf-8');(repo/'keep-these').mkdir();(repo/'keep-these/private.txt').write_text('private fixture',encoding='utf-8')
        out=self.root/'source.zip';m.exact_source(repo,r,out)
        with zipfile.ZipFile(out) as z:
            self.assertEqual(z.read('STL-Library-Manager/app.txt'),b'accepted');self.assertNotIn('STL-Library-Manager/keep-these/private.txt',z.namelist())
        with self.assertRaisesRegex(ValueError,'already exists'):m.exact_source(repo,r,out)
        with self.assertRaisesRegex(ValueError,'manifest/lock hash mismatch'):m.exact_source(repo,{**r,'lockSha256':'0'*64},self.root/'wrong.zip')

    def test_private_manifest_does_not_satisfy_release_asset_gate(self):
        out=self.root/'private';out.mkdir();(out/'asset.zip').write_bytes(b'fixture')
        report=m.write_manifest(out,{'publicationAllowed':False},RECORD,['asset.zip'])
        self.assertFalse(report['publicationAllowed']);self.assertTrue(report['blockers'])
        self.assertEqual(report['assets']['asset.zip'],m.base.file_row(out/'asset.zip'))
        self.assertFalse((out/'RELEASE-MANIFEST.json').exists());self.assertTrue((out/'PRIVATE-CANDIDATE-MANIFEST.json').exists())
        self.assertIn(m.base.file_row(out/'PRIVATE-CANDIDATE-MANIFEST.json')['sha256'],(out/'SHA256SUMS.txt').read_text())

    def test_assemble_never_stages_before_review(self):
        out=self.root/'uncreated'
        with self.assertRaisesRegex(ValueError,'four evidence archives'):m.assemble(self.root,{},self.root/'missing.zip',RECORD,out)
        self.assertFalse(out.exists())


if __name__ == '__main__':unittest.main()
