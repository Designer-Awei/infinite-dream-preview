"""Check actual foreground pixels (not CSS boxes) of welfare reward rows.
Run after APK_MODE=1 test/welfare-browser.cjs; needs PIL.
"""
from pathlib import Path
from PIL import Image
import json
import sys

root = Path(sys.argv[1] if len(sys.argv)>1 else ".cache/qa/welfare")
files = sorted(root.glob("*-geometry.json"))
assert len(files) == 5, f"Expected five landscape ratios, found {len(files)}"
for p in files:
    q = json.loads(p.read_text())
    im = Image.open(str(p).replace("-geometry.json","-empty.png")).convert("RGB")
    d = im.width / int(p.name.split("x")[0])
    def bounds(rect, samplex):
        l,r,t,b = (int(rect[k]*d) for k in ["l","r","t","b"])
        xs,ys = [],[]
        for y in range(t,b):
            bg = im.getpixel((samplex,y))
            for x in range(l,r):
                v = im.getpixel((x,y))
                if sum(abs(a-b) for a,b in zip(v,bg)) > 60:
                    xs.append(x); ys.append(y)
        assert xs, rect
        return min(xs), max(xs)+1, min(ys), max(ys)+1
    for row in q["rows"]:
        b = row["row"]; sample = int((b["l"]+.48*b["w"])*d)
        ir = {"l":b["l"]+3,"r":row["slot"]["r"]+2,
              "t":row["icon"]["t"]-2,"b":row["icon"]["b"]+2}
        i,t = bounds(ir,sample),bounds(row["status"],sample)
        left,right = i[0]/d-b["l"], b["r"]-t[1]/d
        assert abs(left-right)<=1.5, (p.name,left,right)
        print(p.stem, f"visible inset L {left:.2f}px / R {right:.2f}px")
