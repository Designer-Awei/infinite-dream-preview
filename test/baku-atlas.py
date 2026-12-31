#!/usr/bin/env python3
"""Check five native Baku strips, packed clip ranges, clear margins and loop seams."""
from PIL import Image
from pathlib import Path
import json
base=Path(__file__).resolve().parents[1]/'web/assets/critters'
m=json.loads((base/'critters.json').read_text())
clips={k:v for k,v in m.items() if k.startswith('baku')}
assert set(clips)=={'baku','baku_float','baku_breath','baku_dash','baku_sleep'}
assert {p.stem for p in base.glob('baku*.png')}==set(clips)
stats={};phases={}
loops={'idle','float','dash','sleep'}
def overlap(a,b):
 a=set(a);b=set(b)
 return len(a&b)/max(1,len(a|b))
for k,v in clips.items():
 im=Image.open(base/(k+'.png')).convert('RGBA');w,h,n,ox,oy=[v[x] for x in ('w','h','n','ox','oy')]
 assert im.size==(w*n,h)
 fs=[im.crop((i*w,0,(i+1)*w,h)) for i in range(n)]
 assert all(f.getbbox() and f.getbbox()[0]>=1 and f.getbbox()[1]>=1 and f.getbbox()[2]<=w-1 and f.getbbox()[3]<=h-1 for f in fs), k
 pix=[{(x-ox,y-oy) for y in range(h) for x in range(w) if f.getpixel((x,y))[3]>0} for f in fs]
 used=[]
 for name,c in v['clips'].items():
  start,count=c['start'],c['n']
  assert count and c['fps']>0
  used.extend(range(start,start+count))
  frames=fs[start:start+count];masks=pix[start:start+count]
  assert len(frames)==count
  unique=len({f.tobytes() for f in frames})
  adj=[overlap(a,b) for a,b in zip(masks,masks[1:])]
  seam=overlap(masks[-1],masks[0])
  assert unique>=count*.9 and min(adj)>.68,(name,unique,min(adj))
  if name in loops:assert seam>.83,(name,seam)
  stats[name]={'atlas':k,'n':count,'unique':unique,'adjacentAlphaIoUMin':round(min(adj),3),'loopSeam':round(seam,3),'anchor':(ox,oy)}
  phases[name]=masks
 assert used==list(range(n)),(k,used,'ranges must cover every packed frame once')
 assert 0<=ox<w and 0<=oy<h
assert sum(x['n'] for x in stats.values())==98
transition={a+'→'+b:round(overlap(phases[a][-1],phases[b][0]),3) for a,b in [
 ('inhale','breath'),('wind','dash'),('sleep_enter','sleep'),('sleep','wake'),('wake','idle')]}
# Skill launch intentionally jumps from wind compression to dash stretch;
# the other sequences remain naturally joined through common world anchor.
assert transition['inhale→breath']>.75 and transition['sleep_enter→sleep']>.83
assert transition['sleep→wake']>.75 and transition['wake→idle']>.83
print(json.dumps({'phases':stats,'transitions':transition},ensure_ascii=False,indent=2))
print('PASS five physical strips, 98 native frames and exact packed ranges/alpha/loop boundaries')
