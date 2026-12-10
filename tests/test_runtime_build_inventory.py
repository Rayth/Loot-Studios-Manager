import importlib.util
import json
from pathlib import Path
import tempfile
import unittest
from unittest.mock import patch
import base64

spec=importlib.util.spec_from_file_location('build_inventory',Path(__file__).resolve().parents[1]/'scripts/inventory-runtime-build.py')
m=importlib.util.module_from_spec(spec);spec.loader.exec_module(m)

class BuildInventoryTests(unittest.TestCase):
    def test_parse_literals_var_and_str(self):
        e=m.parse_deps(b"vars={'base':'https://example.com','rev':Str('abc')}\ndeps={'src/a':Var('base')+'/a@'+Var('rev')}\n")
        self.assertEqual(e['deps']['src/a'],'https://example.com/a@abc')
    def test_never_execute(self):
        for text in [b"import os\ndeps={}",b"deps=__import__('os').system('echo bad')",b"deps={k:v for k,v in []}",b"deps={'a':None,'a':None}",b"deps={}\ndeps={}",b"deps=Var('missing')"]:
            with self.subTest(text=text),self.assertRaises(ValueError):m.parse_deps(text)
    def test_placeholders_preserve_raw_and_conditions(self):
        d={'vars':{'base':'https://example.com'},'deps':{'src/a':{'url':'{base}/a@'+'1'*40,'condition':'checkout_win'}}}
        r=m.inventory(d)['dependencies'][0];self.assertEqual(r['repository'],'https://example.com/a');self.assertEqual(r['declaration'],d['deps']['src/a']);self.assertEqual(r['condition'],'checkout_win')
    def test_tag_only_resolved_for_root(self):
        d={'deps':{'src':'https://example.com/a@156.0.8078.129'}}
        self.assertIsNone(m.inventory(d)['dependencies'][0]['resolvedCommit']);self.assertEqual(m.inventory(d,root=True)['dependencies'][0]['resolvedCommit'],m.CHROMIUM)
    def test_cipd_gcs_exact_declarations(self):
        deps={'a':{'dep_type':'cipd','packages':[{'package':'pkg/${{platform}}','version':'tag:1'}]},'b':{'dep_type':'gcs','objects':[{'sha256sum':'a'*64,'generation':123}]}}
        self.assertEqual([x['declaration'] for x in m.inventory({'deps':deps})['dependencies']],list(deps.values()))
    def test_recursive_blob_validation(self):
        data=b'deps={}\n';row={'path':'src/third_party/angle','repository':'https://chromium.googlesource.com/angle/angle.git','resolvedCommit':'1'*40}
        listing=lambda h:b")]}'\n"+json.dumps({'entries':[{'name':'DEPS','type':'blob','id':h}]}).encode()
        with patch.object(m,'fetch',side_effect=[base64.b64encode(data),listing(m.blob(data))]):self.assertEqual(m.recursive_metadata(row),data)
        with patch.object(m,'fetch',side_effect=[base64.b64encode(data),listing('0'*40)]),self.assertRaises(ValueError):m.recursive_metadata(row)
        with patch.object(m,'fetch') as f,self.assertRaises(ValueError):m.recursive_metadata(dict(row,path='src/clank'))
        f.assert_not_called()
    def test_retained_input_rejects_unknown_zip(self):
        with tempfile.TemporaryDirectory() as t:
            p=Path(t)/'input.zip';p.write_bytes(b'bad')
            with self.assertRaisesRegex(ValueError,'hash mismatch'):m.read_retained(p)
    def test_output_no_overwrite(self):
        with tempfile.TemporaryDirectory() as t:
            p=Path(t)/'x';m.write(p,b'a')
            with self.assertRaises(FileExistsError):m.write(p,b'b')
            self.assertEqual(p.read_bytes(),b'a')
    def test_workflow_nonpublishing(self):
        s=(Path(__file__).resolve().parents[1]/'.github/workflows/runtime-build-inventory.yml').read_text()
        self.assertIn('contents: read',s);self.assertIn('actions: read',s);self.assertIn('16357549484/zip',s);self.assertNotIn('contents: write',s);self.assertNotIn('npm run dist',s);self.assertNotIn('gclient sync',s)
