import copy
import importlib.util
import json
from pathlib import Path
import tempfile
import unittest
from unittest.mock import patch
import zipfile

ROOT = Path(__file__).resolve().parents[1]
SPEC = importlib.util.spec_from_file_location('promoted', ROOT/'scripts/verify-promoted-release-evidence.py')
m = importlib.util.module_from_spec(SPEC)
SPEC.loader.exec_module(m)
RECORD = json.loads((ROOT/'STAGE6A-PRODUCTION-ACCEPTANCE.json').read_text(encoding='utf-8'))


class PromotedEvidenceTests(unittest.TestCase):
    def test_audit_zero_requires_complete_integer_counts(self):
        good = {'auditReportVersion':2,'vulnerabilities':{},'metadata':{'vulnerabilities':dict.fromkeys(['info','low','moderate','high','critical','total'],0)}}
        m.verify_audit(good)
        for key,value in [('low',1),('total',False),('high','0')]:
            bad=copy.deepcopy(good);bad['metadata']['vulnerabilities'][key]=value
            with self.assertRaises(ValueError): m.verify_audit(bad)
        bad=copy.deepcopy(good);del bad['metadata']['vulnerabilities']['low']
        with self.assertRaises(ValueError): m.verify_audit(bad)
        for bad in ({**good,'error':{}},{**good,'vulnerabilities':{'pkg':{}}}):
            with self.assertRaises(ValueError): m.verify_audit(bad)

    def test_removal_postconditions_required_for_both_actual_cases(self):
        final={'complete':True,'installKeyPresent':False,'uninstallKeyPresent':False,'directoryPresent':False,'shortcutsPresent':0}
        good={'operations':[{'operation':'uninstaller-postconditions','case':c,'final':dict(final),'elapsedMs':20,'polls':2} for c in m.REMOVAL_CASES]}
        m.verify_removal(good)
        for key,value in [('complete',False),('installKeyPresent',True),('uninstallKeyPresent',True),('directoryPresent',True),('shortcutsPresent',1)]:
            bad=copy.deepcopy(good);bad['operations'][0]['final'][key]=value
            with self.assertRaises(ValueError): m.verify_removal(bad)
        with self.assertRaises(ValueError): m.verify_removal({'operations':good['operations'][:1]})
        with self.assertRaises(ValueError): m.verify_removal({'operations':[good['operations'][0]]*2})

    def test_migration_exact_template_identity_and_no_approval(self):
        good=RECORD['migration'];m.verify_migration(good,RECORD['sourceCommit'])
        for k,v in [('scope','isolated'),('publicationAllowed',True),('templateLoads',0),('updaterMarkerRemoved',False),('builderVersion','27.0.0'),('templateModuleSha256','a'*64)]:
            with self.assertRaises(ValueError): m.verify_migration({**good,k:v},RECORD['sourceCommit'])
        bad=copy.deepcopy(good);bad['installSection']['blob']='0'*40
        with self.assertRaises(ValueError): m.verify_migration(bad,RECORD['sourceCommit'])

    def test_record_must_be_reviewed_and_candidate_bound(self):
        with self.assertRaisesRegex(ValueError,'reviewed evidence pin'):m.verify({**RECORD,'publicationAllowed':True},{})
        with self.assertRaisesRegex(ValueError,'Invalid candidate identity'):m.verify({**RECORD,'version':'1.0.20-beta.01'},{})
        with self.assertRaisesRegex(ValueError,'three retained'):m.verify(RECORD,{})
        with tempfile.TemporaryDirectory() as temp:
            p=Path(temp)/'bad.zip'
            with zipfile.ZipFile(p,'w') as z:z.writestr('production-files.json','{}')
            with self.assertRaisesRegex(ValueError,'Artifact hash mismatch'):m.verify(RECORD,dict.fromkeys(RECORD['artifacts'],p))

    def test_candidate_verification_never_changes_historical_pins(self):
        self.assertEqual(m.base.RUNTIME['electronBuilder'],'26.18.0')
        self.assertEqual(m.RUNTIME['electronBuilder'],'27.0.0-alpha.17')
        self.assertEqual(m.base.COMMIT,'ffef92d2a7ce81493b5b8041d3c8fa6f486c34e3')
        self.assertFalse(RECORD['publicationAllowed'])
