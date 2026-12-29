"""Pack only the supplied characters into independent lossless native WebP sets.

JSON input: {"actors":{"cid":{"views":{"front":"file.png","back":"...","side":"..."},
"clips":{"idle_s":["file.png",...],...}}}}. Paths relative to manifest.
Optional lobby: 2048x1024 sheet. Optional mounts: directory of approved
<species>-mounted.json, .png and -mask.png files in the PixelLab recipe layout.
"""
import argparse
import hashlib
import json
import math
from pathlib import Path
import re
from PIL import Image

C = 192
KEYS = {f'{k}_{d}' for k in ('idle', 'run', 'atk') for d in 'sen'}
VIEWS = {'front', 'back', 'side'}
PETS = ('dragon', 'fox', 'phoenix')


def read(p):
    return json.loads(p.read_text(encoding='utf-8'))


def webp(path, im):
    """Preserve even the RGB values of fully transparent pixels."""
    assert max(im.size) <= 4096
    im = im.convert('RGBA')
    im.save(path, lossless=True, exact=True, method=6)
    with Image.open(path) as decoded:
        assert decoded.convert('RGBA').tobytes() == im.tobytes(), path


def mount(folder, cid, species, dest):
    key = species+'-mounted'
    old = read(folder/(key+'.json'))
    meta = {k: old[k] for k in ('species','ride_stage','cw','ch','anchor','scale')}
    actor = old['actors'][cid]
    assert meta['cw'] == meta['ch'] == 256 and meta['species'] == species
    clips = ['idle_e','move_e','cast_e']
    if actor.get('shared_flight_cycle'):
        assert actor['idle_e'] == actor['move_e'] == actor['cast_e']
        clips = clips[:1]
    for suffix in ('','-mask'):
        sheet = Image.new('RGBA', (13*256, len(clips)*256))
        with Image.open(folder/(key+suffix+'.png')) as src:
            for row,clip in enumerate(clips):
                assert len(actor[clip]) == len(actor['mouth_frames'][clip]) == 13
                for i,(x,y) in enumerate(actor[clip]):
                    cell = src.crop((x,y,x+256,y+256))
                    assert cell.getbbox() and 0<=x<=src.width-256 and 0<=y<=src.height-256
                    sheet.paste(cell,(i*256,row*256))
        webp(dest/(species+suffix+'.webp'),sheet)
    for row,clip in enumerate(clips):
        actor[clip] = [[i*256,row*256] for i in range(13)]
    if len(clips)==1:
        actor['cast_e'] = actor['move_e'] = actor['idle_e']
    return dict(meta,actor=actor)


def write_actor(assets, cid, views, clips, lobby=None, mounts=None):
    assert re.fullmatch(r'[a-z][a-z0-9_]*',cid)
    assert set(views)==VIEWS and set(clips)==KEYS
    root = assets/'heroes'/cid
    root.mkdir(parents=True,exist_ok=True)
    meta = root/'hero.json'
    old = read(meta) if meta.exists() else {}
    if old:
        assert {k:len(v) for k,v in clips.items()} == {k:len(v) for k,v in old['clips'].items()}
    cells = []
    def add(im):
        assert im.size==(C,C) and im.getbbox()
        i=len(cells)
        cells.append(im)
        return [i%8*C,i//8*C]
    data = dict(old,cw=C,ch=C,k=2,frames={k:[*add(v),C,C] for k,v in views.items()},
                clips={k:[add(im) for im in row] for k,row in clips.items()})
    assert all(len(row)>1 for row in clips.values())
    sheet = Image.new('RGBA',(8*C,math.ceil(len(cells)/8)*C))
    for i,im in enumerate(cells):
        sheet.paste(im,(i%8*C,i//8*C))
    webp(root/'battle.webp',sheet)
    if lobby:
        with Image.open(lobby) as im:
            assert im.size==(2048,1024)
            webp(root/'lobby.webp',im)
    if mounts:
        data['mounts'] = {s:mount(mounts,cid,s,root) for s in PETS}
    data['hashes'] = {f.stem:hashlib.sha256(f.read_bytes()).hexdigest()[:16] for f in sorted(root.glob('*.webp'))}
    meta.write_text(json.dumps(data,separators=(',',':'))+'\n',encoding='utf-8')
    print(cid, len(cells), 'cells', sum(p.stat().st_size for p in root.glob('*.webp')), 'bytes',flush=True)


def pack(manifest,assets):
    base=manifest.parent
    def load(name):
        with Image.open(base/name) as im:
            return im.convert('RGBA')
    for cid,src in read(manifest)['actors'].items():
        views={k:load(p) for k,p in src['views'].items()}
        clips={k:[load(p) for p in row] for k,row in src['clips'].items()}
        write_actor(assets,cid,views,clips,*(base/src[k] if src.get(k) else None for k in ('lobby','mounts')))


if __name__=='__main__':
    p=argparse.ArgumentParser()
    p.add_argument('manifest',type=Path)
    p.add_argument('--assets',type=Path,default=Path(__file__).resolve().parents[1]/'web/assets')
    a=p.parse_args()
    pack(a.manifest.resolve(),a.assets.resolve())
