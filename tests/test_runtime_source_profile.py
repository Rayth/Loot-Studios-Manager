import importlib.util
from pathlib import Path
import tempfile
import unittest
from unittest.mock import patch
import json

ROOT=Path(__file__).resolve().parents[1]
spec=importlib.util.spec_from_file_location('source_profile',ROOT/'scripts/profile-runtime-source.py')
m=importlib.util.module_from_spec(spec);spec.loader.exec_module(m)

class SourceProfileTests(unittest.TestCase):
    def test_windows_and_nested_conditions(self):
        env=m.PLATFORM|m.OVERRIDES|{'non_git_source':'True','checkout_feature':'checkout_win and non_git_source'}
        for condition,state in [('checkout_feature','selected'),('checkout_linux or checkout_mac','not-selected'),('not build_with_chromium','not-selected'),('host_os == "win" and host_cpu == "x64"','selected'),('checkout_win and unknown','unknown'),('checkout_linux and unknown','not-selected'),('checkout_win or unknown','selected'),('host_os == mac','unknown')]:
            with self.subTest(condition=condition):self.assertEqual(m.evaluate(condition,env)[0],state)
    def test_expression_safety_and_unknowns(self):
        for condition in ['__import__("os").system("echo unsafe")','missing','x','not x','"anything"','[1]','1 + 2','a']:
            with self.subTest(condition=condition):self.assertEqual(m.evaluate(condition,{'x':'literal','a':'a'})[0],'unknown')
        self.assertEqual(m.evaluate('"{cros_boards}" != ""',{'cros_boards':''})[0],'not-selected')
        self.assertEqual(m.evaluate('"{cros_boards}" != ""',{'cros_boards':'test'})[0],'selected')
    def test_bad_input(self):
        with tempfile.TemporaryDirectory() as d:
            p=Path(d)/'wrong.zip';p.write_bytes(b'bad')
            with self.assertRaisesRegex(ValueError,'Wrong hosted inventory'):m.load_evidence(p)
    def test_gitiles_commit_binding(self):
        row={'path':'src','repository':'https://chromium.googlesource.com/chromium/src.git','resolvedCommit':'a'*40}
        data=lambda h:b")]}'\n"+json.dumps({'commit':h}).encode()
        with patch.object(m.m,'fetch',return_value=data('a'*40)) as f:
            self.assertEqual(m.probe_commit(row)['status'],'commit-metadata-verified')
            self.assertIn('a'*40,f.call_args.args[0])
        with patch.object(m.m,'fetch',return_value=data('b'*40)),self.assertRaisesRegex(ValueError,'commit mismatch'):m.probe_commit(row)
    def test_github_binding(self):
        row={'path':'src/electron','repository':'https://github.com/electron/electron','resolvedCommit':'a'*40}
        with patch.object(m.m,'fetch',return_value=json.dumps({'sha':'a'*40}).encode()) as f:
            self.assertEqual(m.probe_commit(row)['commit'],'a'*40)
            self.assertEqual(f.call_args.args[0],'https://api.github.com/repos/electron/electron/commits/'+'a'*40)
    def test_forbidden_probe_host(self):
        with patch.object(m.m,'fetch') as f:
            for url in ['https://chrome-internal.googlesource.com/private','http://github.com/a/b','https://user@github.com/a/b']:
                with self.assertRaises(ValueError):m.probe_commit({'path':'x','repository':url,'resolvedCommit':'a'*40})
            f.assert_not_called()
    def test_profile_url_pin(self):
        with patch.object(m.urllib.request,'urlopen') as f,self.assertRaises(ValueError):m.probe_profile({'filename':'x','url':'https://example.com/x'})
        f.assert_not_called()
    def test_workflow_safety(self):
        s=(ROOT/'.github/workflows/runtime-source-profile.yml').read_text()
        self.assertIn('contents: read',s);self.assertIn('actions: read',s);self.assertIn('16432419515/zip',s);self.assertNotIn('contents: write',s);self.assertNotIn('gclient sync',s);self.assertNotIn('npm run dist',s)
