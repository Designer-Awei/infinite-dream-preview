"""Per-character native sprites, lossless compression and update boundaries."""
from pathlib import Path
from PIL import Image
import json,re,hashlib

ROOT = Path(__file__).resolve().parents[1]
A = ROOT/'web/assets'
data = (ROOT/'web/js/data.js').read_text()
ids = set(re.findall(r'"([a-z][a-z0-9_]+)"',re.search(r'CHAR_ORDER\s*=\s*\[(.*?)\]',data,re.S).group(1)))
assert ids == {p.name for p in (A/'heroes').iterdir() if p.is_dir()}
assert not list(A.glob('girls*')) and not list((A/'pets').glob('*-mounted*'))
n=0
for cid in sorted(ids):
    root=A/'heroes'/cid
    m=json.loads((root/'hero.json').read_text())
    assert m['cw']==m['ch']==192 and m['k']==2
    assert set(m['frames'])=={'front','back','side'}
    assert set(m['clips'])=={f'{k}_{d}' for k in ('idle','run','atk') for d in 'sen'}
    assert set(m['mounts'])=={'dragon','fox','phoenix'}
    keys={'battle','lobby',*m['mounts'],*(k+'-mask' for k in m['mounts'])}
    assert keys==set(m['hashes'])=={p.stem for p in root.glob('*.webp')}
    for key in keys:
        raw=(root/(key+'.webp')).read_bytes()
        assert raw[12:16]==b'VP8L', (cid,key)
        assert hashlib.sha256(raw).hexdigest()[:16]==m['hashes'][key]
    assert Image.open(root/'lobby.webp').size==(2048,1024)
    for species,meta in m['mounts'].items():
        actor=meta['actor']
        with Image.open(root/(species+'.webp')) as a, Image.open(root/(species+'-mask.webp')) as mask:
            assert a.size==mask.size and max(a.size)<=4096
            assert meta['cw']==meta['ch']==256 and meta['anchor']==[128,232]
            for k in ('idle_e','move_e','cast_e'):
                assert len(actor[k])==len(actor['mouth_frames'][k])==13
                for x,y in actor[k]:
                    assert x%256==y%256==0 and 0<=x<=a.width-256 and 0<=y<=a.height-256
            if species=='phoenix':
                assert actor['shared_flight_cycle'] and actor['idle_e']==actor['move_e']==actor['cast_e']
    atlas=Image.open(root/'battle.webp').convert('RGBA')
    assert max(atlas.size)<=4096 and atlas.width%192==atlas.height%192==0
    def cell(x,y):
        assert x%192==y%192==0 and 0<=x<=atlas.width-192 and 0<=y<=atlas.height-192
        f=atlas.crop((x,y,x+192,y+192))
        b=f.getbbox()
        assert b and min(b[0],b[1],192-b[2],192-b[3])>0
        return f.tobytes()
    for x,y,w,h in m['frames'].values():
        assert w==h==192
        cell(x,y)
    for key,positions in m['clips'].items():
        assert len({cell(*p) for p in positions})>1,(cid,key)
        if cid=='qwen':assert len(positions)=={'run':8,'atk':6,'idle':4}[key.split('_')[0]]
        n+=len(positions)
print('PASS',len(ids),'actors',n,'native battle frames, per-actor lossless WebP')
