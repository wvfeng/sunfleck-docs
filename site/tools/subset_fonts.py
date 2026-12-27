"""Build the documentation site's two native OpenType fonts and check their coverage."""
import argparse
import hashlib
import html
from io import BytesIO
import json
from pathlib import Path
import re
import unicodedata

try:
    import fontTools
    from fontTools import subset
    from fontTools.ttLib import TTFont
    from fontTools.varLib.instancer import instantiateVariableFont
except ImportError as error:
    raise SystemExit("Install site/tools/requirements-fonts.txt with the build Python.") from error


SITE = Path(__file__).resolve().parents[1]
ASCII = set(range(0x20, 0x7F))
# The renderer inserts a password mask, an ellipsis and a missing-character box.
UI = "•…□"
INPUT = ("\u00a0\u3000０１２３４５６７８９"
         "，。！？：；、（）【】《》「」『』“”‘’—–·×±−→←↑↓￥¥€℃‰")


def site_characters(pages):
    # pages.inc includes generated API rows, tutorials and expanded templates.
    # The host and example models supply additional strings at run time.
    sources = [pages, SITE / "application.inc", SITE / "main.cpp", SITE / "main.js"]
    sources.extend(p for p in (SITE / "content").rglob("*")
                   if p.suffix in {".cpp", ".fleck", ".xml"})
    required = ASCII.union(map(ord, UI))
    for source in sources:
        text = source.read_text(encoding="utf-8-sig")
        text = html.unescape(text)
        text = re.sub(r"\\u([0-9a-fA-F]{4})", lambda m: chr(int(m[1], 16)), text)
        required.update(ord(c) for c in set(text) if unicodedata.category(c) not in {"Cc", "Cf", "Cs"})
    return required


def require_characters(label, required, available):
    missing = sorted(required.difference(available))
    if missing:
        sample = ", ".join(f"U+{code:04X}" for code in missing[:12])
        raise ValueError(f"{label}: {len(missing)} missing characters ({sample})")


def rename(font, family):
    # Assign distinct family names to these modified fonts. Keep the original
    # copyright, version and OFL metadata, including the license URL.
    postscript = family.replace(" ", "") + "-Regular"
    names = font["name"]
    for key, value in {1: family, 2: "Regular", 3: postscript,
                       4: family + " Regular", 6: postscript}.items():
        names.removeNames(nameID=key)
        names.setName(value, key, 3, 1, 0x409)
    if "CFF " in font:
        cff = font["CFF "].cff
        cff.fontNames[0] = postscript
        cff.topDictIndex[0].FamilyName = family
        cff.topDictIndex[0].FullName = family + " Regular"


def make_subset(source, codes, family):
    options = subset.Options()
    options.name_IDs.extend([13, 14])
    options.notdef_outline = True
    # Use one packing algorithm even when optional uharfbuzz is installed.
    options.harfbuzz_repacker = False
    sub = subset.Subsetter(options=options)
    sub.populate(unicodes=codes)
    sub.subset(source)
    if "fvar" in source:
        # The site uses the font's default instance. Freeze it after subsetting
        # so the large original variable glyph set need not be instantiated.
        defaults = {axis.axisTag: axis.defaultValue for axis in source["fvar"].axes}
        instantiateVariableFont(source, defaults, inplace=True)
    rename(source, family)
    data = BytesIO()
    source.save(data)
    return data.getvalue()


def prepare(path, target, required, mono, check):
    original = path.read_bytes()
    with TTFont(BytesIO(original), recalcTimestamp=False) as source:
        cmap = source.getBestCmap()
        require_characters(path.name, ASCII if mono else required, cmap)
        # Mono falls back to the UI face for Chinese glyphs.
        codes = required.union(map(ord, INPUT)).intersection(cmap)
        widths = {code: source["hmtx"][cmap[code]][0] for code in codes}
        notices = {key: source["name"].getDebugName(key) for key in (0, 13, 14)}
        family = "Sunfleck Docs Mono" if mono else "Sunfleck Docs UI"
        data = target.read_bytes() if check else make_subset(source, codes, family)

    # Inspect the actual serialized bytes, just as the Wasm host will load them.
    with TTFont(BytesIO(data)) as font:
        if font.flavor or not ("glyf" in font or "CFF " in font) or "fvar" in font:
            raise ValueError(f"{target.name}: expected a static OpenType font")
        cmap = font.getBestCmap()
        require_characters(target.name, codes, cmap)
        for code, width in widths.items():
            if font["hmtx"][cmap[code]][0] != width:
                raise ValueError(f"{target.name}: advance changed at U+{code:04X}")
        for key, value in notices.items():
            if value and font["name"].getDebugName(key) != value:
                raise ValueError(f"{target.name}: lost original name record {key}")
        characters = "".join(map(chr, sorted(cmap)))
    print(f"{target.name}: {len(characters)} characters, {len(original)} -> {len(data)} bytes")
    hashes = {
        "sourceSha256": hashlib.sha256(original).hexdigest(),
        "sha256": hashlib.sha256(data).hexdigest(),
    }
    return data, characters, hashes


def main():
    parser = argparse.ArgumentParser(description=__doc__)
    parser.add_argument("--pages", required=True, type=Path, help="Generated pages.inc")
    parser.add_argument("--cjk", required=True, type=Path)
    parser.add_argument("--mono", required=True, type=Path)
    parser.add_argument("--output-dir", required=True, type=Path)
    parser.add_argument("--check", action="store_true", help="Validate existing outputs without writing them")
    args = parser.parse_args()
    required = site_characters(args.pages)
    output = args.output_dir
    coverage = output / "coverage.json"
    sources = {p.resolve() for p in (args.cjk, args.mono, args.pages)}
    if any((output / name).resolve() in sources for name in ("font.otf", "mono.ttf", "coverage.json")):
        parser.error("Use a separate output directory to preserve the original fonts and pages.")
    manifest = {"fontTools": fontTools.__version__}
    files = {}
    for original, name, key, mono in [(args.cjk, "font.otf", "characters", False),
                                      (args.mono, "mono.ttf", "monoCharacters", True)]:
        target = output / name
        files[target], manifest[key], manifest[name] = prepare(original, target, required, mono, args.check)
    if args.check:
        if json.loads(coverage.read_text(encoding="utf-8")) != manifest:
            raise ValueError(f"{coverage}: stale coverage or mismatched font files")
        return
    output.mkdir(parents=True, exist_ok=True)
    for target, data in files.items():
        target.write_bytes(data)
    coverage.write_bytes((json.dumps(manifest, ensure_ascii=False, sort_keys=True) + "\n").encode("utf-8"))


if __name__ == "__main__":
    main()
