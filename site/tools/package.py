"""Package a complete static documentation site with reproducible hashes and gzip."""
import gzip
import hashlib
import json
from pathlib import Path
import sys
import tarfile
import zipfile

def harfbuzz_license(ports):
    for license_file in Path(ports).glob('harfbuzz/harfbuzz-*/COPYING'):
        try:
            return license_file.read_bytes()
        except PermissionError:
            pass
    for archive in Path(ports).glob('harfbuzz*.tar.*'):
        with tarfile.open(archive) as source:
            for entry in source:
                root, _, name = entry.name.partition('/')
                if root.startswith('harfbuzz-') and name == 'COPYING' and entry.isfile():
                    return source.extractfile(entry).read()
    raise ValueError('Missing HarfBuzz license in the Emscripten port cache')


def package(site, output, ports):
    site, output = Path(site).resolve(), Path(output).resolve()
    (site / 'licenses/HarfBuzz.txt').write_bytes(harfbuzz_license(ports))
    resources = json.loads((site / 'resources.json').read_text(encoding='utf-8'))
    if resources['version'] != 2 or not resources['entry'].startswith('assets/'):
        raise ValueError('Rebuild the documentation target before packaging')
    required = ['index.html', resources['entry'], 'DEPLOYMENT.txt', 'nginx.example.conf',
                'licenses/OFL-CJK.txt', 'licenses/OFL-Mono.txt', 'licenses/SheenBidi-LICENSE.txt',
                'licenses/Microsoft-Fluent-System-Icons-LICENSE.txt', 'licenses/Sunfleck-LICENSE.txt', 'licenses/FreeType.txt',
                'licenses/HarfBuzz.txt', 'licenses/Emscripten.txt']
    for name in required:
        if not (site / name).is_file():
            raise ValueError(f'Missing required asset: {name}')
    # Never sweep stale chunks or unversioned outputs from earlier builds into a ZIP.
    files = {site / name for name in required} | set((site / 'licenses').glob('*.txt'))
    for item in resources['files']:
        file = (site / item['path']).resolve()
        if site not in file.parents or hashlib.sha256(file.read_bytes()).hexdigest() != item['sha256']:
            raise ValueError(f'Unexpected or stale build artifact: {file}')
        files.add(file)
    manifest = []
    for file in sorted(files):
        data = file.read_bytes()
        manifest.append({'path': file.relative_to(site).as_posix(), 'bytes': len(data), 'sha256': hashlib.sha256(data).hexdigest()})
        if file.suffix in ('.html', '.js', '.txt'):
            compressed = file.with_name(file.name + '.gz')
            compressed.write_bytes(gzip.compress(data, mtime=0))
            files.add(compressed)
    resources['files'] = manifest
    (site / 'resources.json').write_text(json.dumps(resources, ensure_ascii=False, indent=2), encoding='utf-8')
    files.add(site / 'resources.json')
    output.parent.mkdir(parents=True, exist_ok=True)
    with zipfile.ZipFile(output, 'w', zipfile.ZIP_DEFLATED) as archive:
        for file in sorted(files):
            archive.write(file, file.relative_to(site))
    print(f'{len(manifest)} assets; {output.stat().st_size} bytes: {output}')

if __name__ == '__main__':
    package(*sys.argv[1:])
