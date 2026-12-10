import importlib.util
import json
from pathlib import Path
import tempfile
import unittest
from unittest.mock import patch
import zipfile

ROOT=Path(__file__).resolve().parents[1]
spec=importlib.util.spec_from_file_location('supplement',ROOT/'scripts/prepare-scoped-source-supplement.py')
m=importlib.util.module_from_spec(spec);spec.loader.exec_module(m)


def base_fixture(path, *, bad_status=False, bad_candidate=False, bad_sums=False, crlf=False):
    payload={n:b'data' for n in ('SOURCE-INDEX.md','RELEASE-NOTES.md','SBOM.cdx.json')}
    assets={n:{'size':len(b),'sha256':m.dry.digest(b)} for n,b in payload.items()}
    assets[m.dry.INSTALLER['path']]={k:m.dry.INSTALLER[k] for k in ('size','sha256')}
    assets.update({f'asset-{i}':{'size':1,'sha256':'a'*64} for i in range(5)})
    record={'schemaVersion':1,'publicationAllowed':False,'status':'dry-run-only-not-release-approval','version':m.dry.VERSION,'sourceCommit':m.dry.COMMIT if not bad_candidate else '0'*40,'installer':m.dry.INSTALLER,'historicalRun':m.dry.RUN,'runtime':m.dry.RUNTIME,'workflowCommit':'7482da23bbe2d2a20b28c379b91b89bb06373726','assets':assets}
    payload['RELEASE-MANIFEST.json']=json.dumps(record).encode()
    sums={n:r['sha256'] for n,r in assets.items()};sums['RELEASE-MANIFEST.json']=m.dry.digest(payload['RELEASE-MANIFEST.json'])
    payload['SHA256SUMS.txt']=(''.join(f'{sums[n]}  {n}\n' for n in sorted(sums)) if not bad_sums else 'invalid').encode()
    if crlf: payload['SHA256SUMS.txt']=payload['SHA256SUMS.txt'].replace(b'\n',b'\r\n')
    payload['status.json']=json.dumps({'status':'assembled-and-verified-not-release-approval','publicationAllowed':bad_status}).encode()
    m.dry.make_zip(path,payload)
    return record


class SupplementTests(unittest.TestCase):
    def test_base_valid_and_rejects_inconsistent(self):
        with tempfile.TemporaryDirectory() as t:
            for i,opts in enumerate([{}, {'crlf':True},{'bad_status':True},{'bad_candidate':True},{'bad_sums':True}]):
                p=Path(t)/f'{i}.zip'; record=base_fixture(p,**opts)
                with zipfile.ZipFile(p) as z:
                    if i>1:
                        with self.assertRaises(ValueError): m.verify_base(z)
                    else: self.assertEqual(m.verify_base(z),record)

    def test_pack_deterministic_preserves_bytes_and_refuses_overwrite(self):
        with tempfile.TemporaryDirectory() as t:
            p=Path(t); d=p/'files';d.mkdir();(d/'data.tar.gz').write_bytes(b'abc');(d/'SOURCE-INDEX.md').write_bytes(b'index')
            a=p/'a.zip';b=p/'b.zip';m.pack(d,a);m.pack(d,b)
            self.assertEqual(a.read_bytes(),b.read_bytes())
            with zipfile.ZipFile(a) as z: self.assertEqual(z.read('data.tar.gz'),b'abc')
            with self.assertRaises(FileExistsError): m.pack(d,a)

    def test_wrong_input_hash_and_existing_output_fail_closed(self):
        with tempfile.TemporaryDirectory() as t:
            p=Path(t);b=p/'base.zip';base_fixture(b);out=p/'out'
            with self.assertRaises(ValueError): m.prepare(b,b,out)
            self.assertFalse(out.exists());out.mkdir()
            with self.assertRaises(ValueError): m.prepare(b,b,out)

    def test_scope_requires_exact_inventory(self):
        with tempfile.TemporaryDirectory() as t:
            p=Path(t);z=p/'scope.zip';m.dry.make_zip(z,{'chromium-source/extra':b'x'})
            with zipfile.ZipFile(z) as a, self.assertRaises(ValueError): m.scope_files(a,p/'out')
            self.assertFalse((p/'out').exists())

    def test_supplement_candidate_binding_and_historical_hashes(self):
        with tempfile.TemporaryDirectory() as t:
            p=Path(t);b=p/'base.zip';s=p/'scope.zip';record=base_fixture(b);m.dry.make_zip(s,{'dummy':b'data'})
            def fixture(z,d):
                d.mkdir();(d/'source').write_bytes(b'data')
                return {'candidateCommit':m.dry.COMMIT,'installerSha256':m.dry.INSTALLER['sha256'],'electronCommit':m.collector.ELECTRON,'chromiumCommit':m.collector.CHROMIUM,'archives':[],'blockers':['open']}
            with patch.object(m,'BASE',(1,m.dry.file_row(b)['sha256'])),patch.object(m,'SCOPE',(2,m.dry.file_row(s)['sha256'])),patch.object(m,'scope_files',side_effect=fixture):
                out=p/'out';r=m.prepare(b,s,out)
                self.assertEqual(r['historicalAssetsNotReverified'],record['assets']);self.assertFalse(r['publicationAllowed'])
                self.assertEqual(r['supplementAsset']['sha256'],m.dry.file_row(out/m.NAME)['sha256'])
                self.assertEqual(set(x.name for x in out.iterdir()),{m.NAME,m.META,'SHA256SUMS.txt'})
                self.assertIn('not-release-approval',r['status'])
                with patch.object(m,'scope_files',side_effect=lambda z,d:{**fixture(z,d),'candidateCommit':'0'*40}):
                    with self.assertRaises(ValueError): m.prepare(b,s,p/'bad')
                    self.assertFalse((p/'bad').exists())

if __name__=='__main__': unittest.main()
