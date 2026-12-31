#!/usr/bin/env python3
"""Check the ten offline Baku strips, transparent margins and smooth loop seams."""
from PIL import Image
from pathlib import Path
import json
base=Path(__file__).resolve().parents[1]/'web/assets/critters'
m=json.loads((base/'critters.json').read_text())
clips={k:v for k,v in m.items() if k.startswith('baku')}
assert len(clips)==10
stats={}
for k,v in clips.items():
 im=Image.open(base/(k+'.png')).convert('RGBA');w,h,n,ox,oy=[v[x] for x in ['w','h','n','fps','ox','oy'] if x!='fps']
 assert im.size==(w*n,h)
 fs=[im.crop((i*w,0,(i+1)*w,h)) for i in range(n)]
 assert all(f.getbbox() and f.getbbox()[0]>=1 and f.getbbox()[1]>=1 and f.getbbox()[2]<=w-1 and f.getbbox()[3]<=h-1 for f in fs), k
 pix=[list(f.getchannel('A').getdata()) for f in fs]
 overlaps=[]
 for i in range(n):
  a,b=pix[i],pix[(i+1)%n]
  overlaps.append(sum(x>0 and y>0 for x,y in zip(a,b))/max(1,sum(x>0 or y>0 for x,y in zip(a,b))))
 unique=len({f.tobytes() for f in fs})
 assert unique>=n*.9
 stats[k]={'n':n,'unique':unique,'adjacentAlphaIoUMin':round(min(overlaps[:-1]),3),'loopSeam':round(overlaps[-1],3),'anchor':(ox,oy)}
 assert min(overlaps[:-1])>.68,(k,stats[k])
 if k in ('baku','baku_float','baku_dash','baku_sleep'):assert overlaps[-1]>.83,(k,stats[k])
 # All rows include the original logical ground anchor; union trim preserves it.
 assert 0<=ox<w and 0<=oy<h
assert sum(x['n'] for x in stats.values())==156
print(json.dumps(stats,ensure_ascii=False,indent=2))
print('PASS all atlas strips: dimensions, transparent edges, frame uniqueness and loop seams')
