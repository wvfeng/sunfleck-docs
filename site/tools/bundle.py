"""Build one cache-safe module graph and independently cacheable binary parts."""
import gzip
import hashlib
import json
from pathlib import Path
import re
import sys

ROOT = Path(__file__).resolve().parents[1]
PART_SIZE = 512 * 1024
LEGACY = {'main.js', 'sunfleck.js', 'sunfleck.data', 'sunfleck.wasm', 'host.js',
          'text-input.js', 'renderer.js', 'blue-marble.jpg'}


def digest(data):
    return hashlib.sha256(data).hexdigest()


def write(path, data):
    if not path.exists() or path.read_bytes() != data:
        path.parent.mkdir(parents=True, exist_ok=True)
        path.write_bytes(data)


def bundle(runtime, web, sdk, full_font, config):
    runtime, web, sdk = map(Path, (runtime, web, sdk))
    manifest = web / 'resources.json'
    previous = json.loads(manifest.read_text(encoding='utf-8')) if manifest.exists() else {}
    files = {}

    def asset(name, data):
        item = {'path': name, 'bytes': len(data), 'sha256': digest(data)}
        write(web / name, data)
        files[name] = item
        return item

    def payload(name, file):
        raw = file.read_bytes()
        # Split after compression so every host serves the same bounded bytes,
        # even when it doesn't support gzip_static or byte ranges.
        packed = gzip.compress(raw, compresslevel=6, mtime=0)
        parts = []
        for offset in range(0, len(packed), PART_SIZE):
            chunk = packed[offset:offset + PART_SIZE]
            parts.append(asset(f'assets/{name}-{digest(chunk)[:20]}.bin', chunk))
        return {'bytes': len(raw), 'parts': parts}

    payloads = {
        'wasm': payload('wasm', runtime / 'sunfleck.wasm'),
        'font': payload('font', runtime / 'font.otf'),
        'mono': payload('mono', runtime / 'mono.ttf'),
        'fallback': payload('fallback', Path(full_font)),
    }
    image = (ROOT / 'assets/images/blue-marble.jpg').read_bytes()
    picture = asset(f'assets/blue-marble-{digest(image)[:20]}.jpg', image)
    characters = json.loads((runtime / 'coverage.json').read_text(encoding='utf-8'))['characters']
    catalog = {'payloads': payloads, 'image': picture['path'], 'characters': characters}
    modules = {name: (sdk / name).read_bytes() for name in ['host.js', 'renderer.js', 'text-input.js']}
    if config == 'Debug':
        modules['inspector.js'] = (sdk / 'inspector.js').read_bytes()
    modules['sunfleck.js'] = (runtime / 'sunfleck.js').read_bytes()
    modules['main.js'] = (ROOT / 'main.js').read_bytes()
    modules['assets.js'] = ('export default ' + json.dumps(catalog, ensure_ascii=False, separators=(',', ':')) + ';\n').encode()
    # All relative imports, including the optional inspector, inherit the same
    # directory. An update to any dependency changes the URL of the entrypoint.
    graph = {name: digest(data) for name, data in modules.items()}
    version = digest(json.dumps(graph, sort_keys=True).encode())[:20]
    base = f'assets/{version}/'
    for name, data in modules.items():
        asset(base + name, data)
    entry = base + 'main.js'
    html = (ROOT / 'index.html').read_text(encoding='utf-8')
    if html.count("import('./main.js')") != 1 or html.count('<!-- modulepreload -->') != 1:
        raise ValueError('Expected one documentation entrypoint and preload list')
    preload = '\n'.join(f'  <link rel="modulepreload" href="./{base}{name}">'
                        for name in modules if name != 'inspector.js')
    html = html.replace("import('./main.js')", f"import('./{entry}')").replace('<!-- modulepreload -->', preload)
    asset('index.html', html.encode())
    result = {'version': 2, 'entry': entry, 'payloads': payloads, 'files': list(files.values())}
    write(manifest, json.dumps(result, indent=2).encode())

    # Prune only known generated assets in this build tree. Never traverse paths
    # supplied by the previous manifest or delete deployment-specific files.
    old = LEGACY | {item['path'] for item in previous.get('files', [])
                    if re.fullmatch(r'assets/(?:[a-f0-9]{20}/[\w-]+\.js|[\w-]+-[a-f0-9]{20}\.(?:bin|jpg))', item['path'])}
    for name in old - files.keys():
        path = web / name
        if web.resolve() in path.resolve().parents:
            path.unlink(missing_ok=True)
            Path(str(path) + '.gz').unlink(missing_ok=True)
    # A debug build may follow a packaged release in the same directory.
    (web / 'index.html.gz').unlink(missing_ok=True)
    initial = sum(part['bytes'] for key in ('wasm', 'font', 'mono') for part in payloads[key]['parts'])
    print(f'{entry}: {initial:,} compressed startup bytes, at most {PART_SIZE:,} bytes per request')


if __name__ == '__main__':
    bundle(*sys.argv[1:])
