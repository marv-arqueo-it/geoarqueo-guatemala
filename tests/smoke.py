"""Verificación local básica: python -m unittest discover -s tests."""
import json
import unittest
from pathlib import Path

ROOT = Path(__file__).resolve().parents[1]

class SmokeTests(unittest.TestCase):
    def test_required_files_exist(self):
        for relative in ['index.html','css/styles.css','js/app.js','data/referencias-demo.json','docs/PLAN.md']:
            self.assertTrue((ROOT / relative).is_file(), relative)

    def test_sample_is_not_published_as_archaeological_sites(self):
        records=json.loads((ROOT/'data/referencias-demo.json').read_text(encoding='utf-8'))
        self.assertTrue(records)
        self.assertTrue(all(item['tipo']=='demostracion' for item in records))
        self.assertEqual(len({item['id'] for item in records}),len(records))

    def test_accessibility_anchors(self):
        html=(ROOT/'index.html').read_text(encoding='utf-8')
        for fragment in ['id="inicio"','id="explorar"','id="catalogo"','id="mision"','id="site-dialog"']:
            self.assertIn(fragment,html)

if __name__ == '__main__':
    unittest.main()
