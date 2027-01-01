"""Fail if a static CJK character falls back to a system font, or packaged
WOFF/TTF disagree. FontTools is only needed for this offline build check."""
from pathlib import Path
from fontTools.ttLib import TTFont
from fontTools.pens.recordingPen import RecordingPen
import sys
root=Path(__file__).resolve().parents[1]
fonts=[TTFont(root/'web/assets/font'/f'Cubic_11.{ext}') for ext in ('woff','ttf')]
a,b=[font.getBestCmap() for font in fonts]
assert a.keys()==b.keys(), 'Different WOFF/TTF coverage'
def glyph(font,name):
    p=RecordingPen();font.getGlyphSet()[name].draw(p);return p.value
for c in a:
    assert fonts[0]['hmtx'][a[c]]==fonts[1]['hmtx'][b[c]], f'Different metrics: {chr(c)}'
    assert glyph(fonts[0],a[c])==glyph(fonts[1],b[c]), f'Different outline: {chr(c)}'
used=set()
for r in [root/'web',*[Path(s) for s in sys.argv[1:]]]:
    for p in r.rglob('*'):
        if p.suffix in ('.js','.mjs','.css','.html','.json') and not {'vendor','pixelfx','fxmods'}.intersection(p.parts):
            used.update(ord(c) for c in p.read_text(encoding='utf-8') if 0x3400<=ord(c)<=0x9fff)
missing=used-a.keys()
assert not missing, 'Missing CJK: '+''.join(chr(c) for c in sorted(missing))
print(f'PASS {len(a)} WOFF/TTF matching glyphs; {len(used)} static CJK characters, zero missing')
