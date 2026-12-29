"""Production asset policy: every game actor must have full native 192px animation."""
from pathlib import Path
from PIL import Image
import json,re
ROOT=Path(__file__).resolve().parents[1];A=ROOT/'web/assets'
m=json.loads((A/'girls_hd.json').read_text());assert m['cw']==m['ch']==192 and m['k']==2
data=(ROOT/'web/js/data.js').read_text();ids=set(re.findall(r'"([a-z][a-z0-9_]+)"',re.search(r'CHAR_ORDER\s*=\s*\[(.*?)\]',data,re.S).group(1)))
assert ids==set(m['frames'])==set(m['clips'])
a=Image.open(A/'girls_hd.png').convert('RGBA');assert max(a.size)<=4096 and a.width%192==0 and a.height%192==0
keys={f'{k}_{d}' for k in ('idle','run','atk') for d in 'sen'}
n=0
for cid in ids:
 assert set(m['frames'][cid])=={'front','back','side'}
 assert set(m['clips'][cid])==keys
 for view,rect in m['frames'][cid].items():
  x,y,w,h=rect;assert w==h==192 and x%192==y%192==0 and x+192<=a.width and y+192<=a.height
  f=a.crop((x,y,x+192,y+192));assert f.getbbox()
 for key,positions in m['clips'][cid].items():
  assert len(positions)>1
  frames=[]
  for x,y in positions:
   assert x%192==y%192==0 and x+192<=a.width and y+192<=a.height
   f=a.crop((x,y,x+192,y+192));b=f.getbbox();assert b and min(b[0],b[1],192-b[2],192-b[3])>0
   frames.append(f.tobytes());n+=1
  assert len(set(frames))>1,(cid,key,'static clip')
assert not (A/'girls.png').exists() and not (A/'girls.json').exists()
s=(ROOT/'web/js/assets.js').read_text();assert '"girls.png"' not in s and '"girls.json"' not in s
print('PASS',len(ids),'actors',n,'animated 192px frames; single atlas; no low-res runtime fallback')
