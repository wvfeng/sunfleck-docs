"""Exercise cache invalidation across incremental builds without an SDK."""
import gzip
import importlib.util
import json
from pathlib import Path
import tempfile
import unittest

source = Path(__file__).resolve().parents[1] / 'site/tools/bundle.py'
spec = importlib.util.spec_from_file_location('bundle', source)
bundle = importlib.util.module_from_spec(spec)
spec.loader.exec_module(bundle)


class AssetGraph(unittest.TestCase):
    def setUp(self):
        temp = tempfile.TemporaryDirectory()
        self.addCleanup(temp.cleanup)
        self.runtime = Path(temp.name)
        self.web = self.runtime / 'web'
        self.web.mkdir()
        for name in ('sunfleck.wasm', 'sunfleck.js', 'font.otf', 'mono.ttf', 'full.otf',
                     'host.js', 'renderer.js', 'text-input.js', 'inspector.js'):
            (self.runtime / name).write_bytes(name.encode())
        (self.runtime / 'coverage.json').write_text('{"characters":"abc"}')

    def build(self, config='Release'):
        bundle.bundle(self.runtime, self.web, self.runtime, self.runtime / 'full.otf', config)
        result = json.loads((self.web / 'resources.json').read_text(encoding='utf-8'))
        self.assertIn(result['entry'], (self.web / 'index.html').read_text(encoding='utf-8'))
        for item in result['files']:
            self.assertEqual(bundle.digest((self.web / item['path']).read_bytes()), item['sha256'])
        return result

    def test_incremental_upgrade(self):
        for name in ('sunfleck.data', 'sunfleck.data.gz', 'main.js', 'sunfleck.wasm', 'index.html.gz'):
            (self.web / name).write_bytes(b'old')
        original = self.build()
        self.assertEqual(original, self.build())
        self.assertEqual({p.name for p in self.web.iterdir()}, {'assets', 'index.html', 'resources.json'})

        (self.runtime / 'renderer.js').write_bytes(b'new renderer')
        scripts = self.build()
        self.assertNotEqual(original['entry'], scripts['entry'])
        self.assertEqual(original['payloads'], scripts['payloads'])
        self.assertFalse((self.web / original['entry']).exists())

        wasm = b'updated Wasm'
        (self.runtime / 'sunfleck.wasm').write_bytes(wasm)
        updated = self.build()
        self.assertNotEqual(scripts['entry'], updated['entry'])
        self.assertEqual(scripts['payloads']['font'], updated['payloads']['font'])
        parts = updated['payloads']['wasm']['parts']
        self.assertEqual(gzip.decompress(b''.join((self.web / p['path']).read_bytes() for p in parts)), wasm)
        self.assertNotEqual(scripts['payloads']['wasm']['parts'], parts)

    def test_inspector_is_only_in_debug_graph(self):
        debug = self.build('Debug')
        inspector = (self.web / debug['entry']).with_name('inspector.js')
        self.assertTrue(inspector.exists())
        release = self.build()
        self.assertNotEqual(debug['entry'], release['entry'])
        self.assertFalse(inspector.exists())
        self.assertFalse((self.web / release['entry']).with_name('inspector.js').exists())


if __name__ == '__main__':
    unittest.main()
