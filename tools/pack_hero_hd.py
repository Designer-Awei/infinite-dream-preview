"""Merge native 192px hero frame sources into the only gameplay hero atlas.

Input JSON: {"actors": {"cid": {"views": {"front":"file.png","back":"file.png","side":"file.png"},
"clips": {"idle_s":["file.png",...], ...}}}}. Paths relative to manifest. Images are native
192x192 RGBA, not 96px upscales. Only run after visual approval. Existing actors not in
the input are copied pixel-for-pixel (including metadata). World units remain 96x96.
"""
import argparse,json,math
from pathlib import Path
from PIL import Image
C=192; COLS=20; KEYS={f'{k}_{d}' for k in ('idle','run','atk') for d in 'sen'}
VIEWS={'front','back','side'}
def validate(m):
    assert m['cw']==m['ch']==C and m['k']==2
    assert set(m['frames'])==set(m['clips'])
    for cid in m['frames']:
        assert set(m['frames'][cid])==VIEWS and set(m['clips'][cid])==KEYS,cid
        assert all(len(x)>1 for x in m['clips'][cid].values()),cid
def load(p):
    im=Image.open(p).convert('RGBA')
    assert im.size==(C,C) and im.getbbox(),p
    return im
def pack(manifest,assets):
    doc=json.loads(manifest.read_text()); sources=doc['actors']; images={}; meta=assets/'girls_hd.json'; atlas=assets/'girls_hd.png'
    if meta.exists():
        old=json.loads(meta.read_text());validate(old)
        with Image.open(atlas) as f:
            f=f.convert('RGBA')
            crop=lambda p:f.crop((p[0],p[1],p[0]+C,p[1]+C))
            for cid in old['frames']:
                images[cid]={'views':{k:crop(p) for k,p in old['frames'][cid].items()},'clips':{k:[crop(p) for p in ps] for k,ps in old['clips'][cid].items()}}
    for cid,src in sources.items():
        assert set(src['views'])==VIEWS and set(src['clips'])==KEYS,cid
        views={k:load(manifest.parent/p) for k,p in src['views'].items()}
        clips={k:[load(manifest.parent/p) for p in ps] for k,ps in src['clips'].items()}
        assert all(len(fs)>1 for fs in clips.values())
        if cid in images:
            assert {k:len(v) for k,v in clips.items()}=={k:len(v) for k,v in images[cid]['clips'].items()},f'Existing frame counts changed: {cid}'
        images[cid]={'views':views,'clips':clips}
    cells=[]; out={'cw':C,'ch':C,'k':2,'frames':{},'clips':{}}
    def add(im):
        n=len(cells);cells.append(im);return [(n%COLS)*C,(n//COLS)*C]
    for cid,src in images.items():
        out['frames'][cid]={k:[*add(im),C,C] for k,im in src['views'].items()}
        out['clips'][cid]={k:[add(im) for im in fs] for k,fs in src['clips'].items()}
    validate(out); res=Image.new('RGBA',(min(len(cells),COLS)*C,math.ceil(len(cells)/COLS)*C))
    assert max(res.size)<=4096,'Atlas exceeded 4096; implement atlas pages before adding more actors'
    for i,im in enumerate(cells):res.paste(im,((i%COLS)*C,(i//COLS)*C))
    assert not (assets/'girls.png').exists() and not (assets/'girls.json').exists(),'Legacy runtime asset forbidden'
    res.save(atlas,optimize=True);meta.write_text(json.dumps(out,separators=(',',':')))
    print('native heroes',list(images),'atlas',res.size)
if __name__=='__main__':
    p=argparse.ArgumentParser();p.add_argument('manifest',type=Path);p.add_argument('--assets',type=Path,default=Path(__file__).resolve().parents[1]/'web/assets');a=p.parse_args();pack(a.manifest.resolve(),a.assets.resolve())
