"""Deterministic pixel-art attack strip: two organic root whips and dream mist.
No generation service, no per-frame game synthesis. The output is a single RGBA atlas.
Frame boxes: root 176x52 (16 frames, 4 columns); fog 156x184 (18 frames, 4 columns),
at y=208. Both point +X; runtime rotates/clips against actual world-space hit geometry.
Inhale wind: 112x112, 12 frames at y=1128 (visual only).
"""
from pathlib import Path
from PIL import Image, ImageDraw
from math import sin,cos,pi,sqrt,atan2,tan,hypot
import random

ROOT=Path(__file__).resolve().parents[1]
RW,RH,NR=176,52,16
FW,FH,NF=156,184,18
IW,IH,NI=112,112,12
atlas=Image.new('RGBA',(4*RW,4*RH+5*FH+3*IH))
OUT=ROOT/'web/assets/critters/boss-effects.webp'
def clamp(x,a=0,b=1):return min(b,max(a,x))
def mix(a,b,t):return tuple(round(x+(y-x)*t) for x,y in zip(a,b))
def root_frame(f):
    im=Image.new('RGBA',(RW,RH));d=ImageDraw.Draw(im);phase=f/NR*2*pi
    def center(x):
        u=clamp((x-2)/170)
        return 26 + (sin(u*9-phase)*4.6+sin(u*17-phase*1.7)*1.0)*u+sin(u*pi)*1.8
    def rad(x):
        u=clamp((x-2)/170)
        return 1.1+10.4*(1-u)**.70 + (sin(u*33)*1.15+sin(u*67+.5)*.55)*(1-u)
    # Twisting roots split into smaller, woody tendrils. Backward fork tips
    # stay in the visible sweep band instead of extending the combat hitbox.
    branches=[(21,-1,23,13),(46,1,23,12),(67,-1,19,10),(89,1,22,9),(112,-1,21,10),(139,1,20,9)]
    for i,(u,sgn,l,dy) in enumerate(branches):
        r0=rad(u)*.62;cy=center(u)
        pts=[(u,cy),(u+l*.35,cy+sgn*dy*.68),(u+l*.72,cy+sgn*dy),(u+l,cy+sgn*dy*.91)]
        widths=[r0, r0*.66, max(1,r0*.28),0.5]
        for k in range(3):
            x,y=pts[k];X,Y=pts[k+1];a=atan2(Y-y,X-x);nx,ny=-sin(a),cos(a)
            w,w2=widths[k],widths[k+1]
            core=[(x+nx*w,y+ny*w),(X+nx*w2,Y+ny*w2),(X-nx*w2,Y-ny*w2),(x-nx*w,y-ny*w)]
            d.polygon(core,fill='#251b18')
            d.line([(x,y),(X,Y)],fill='#755034',width=max(1,round(w*1.1)))
            d.line([(x+nx*w*.5,y+ny*w*.5),(X+nx*w2*.5,Y+ny*w2*.5)],fill='#bc8950',width=1)
        # terminal twig forks
        x,y=pts[2];X,Y=pts[3];d.line([(x,y),(min(172,X+4),Y+sgn*2)],fill='#4a3526',width=1)
    # Body bark: a continuous tapered cylindrical mass. The texture runs
    # longitudinally around the root, with ridged cambium, knots, and cracks.
    pal=['#1f1a18','#39291f','#553820','#79502d','#9e6c3e','#bc8b55','#e0b77c']
    px=im.load()
    for x in range(2,173):
        cy=center(x);r=rad(x);u=(x-2)/170
        for y in range(max(0,int(cy-r-2)),min(RH,int(cy+r+3))):
            q=(y+.5-cy)/r
            if abs(q)>1:continue
            if abs(q)>.86:idx=0 if q>.15 else 1
            else:
                grain=sin(q*14+x*.1+1.8*sin(x*.075))+sin(q*25+x*.067)
                light=max(0,1-abs(q+.28))*.8
                idx=round(1.9+light*3.3+grain*.55)
                if sin(x*.34+q*5+sin(q*11))>.94 and abs(q)>.14:idx-=1
                if q>.48:idx-=1
                idx=max(1,min(6,idx))
            px[x,y]=(*tuple(int(pal[idx][k:k+2],16) for k in (1,3,5)),255)
    # Moss islands hug ridges, not a glowing green line; leaf buds are sparse.
    rng=random.Random(118)
    for i in range(15):
        x=rng.randrange(9,157);r=rad(x);y=round(center(x)-r*.65)
        if r<2:continue
        l=min(9,rng.randrange(4,11));edge=[(x,y),(x+2,y-1),(x+l-2,y-1),(x+l,y+1),(x+l-3,y+3),(x+1,y+2)]
        d.polygon(edge,fill='#203c20');d.line([(x+1,y),(x+l-2,y)],fill='#4e7130',width=2);d.point((x+3,y-1),fill='#88a74b')
    for i,(x,sgn) in enumerate([(28,-1),(61,1),(83,-1),(104,1),(130,-1)]):
        y=center(x)+sgn*rad(x)*.65
        bend=sin(phase+i)*1.6;tx=x+7;ty=y+sgn*4+bend
        d.polygon([(x,y),(x+3,y+sgn*5),(tx,ty),(x+5,y-sgn)],fill='#2d351d')
        d.line([(x+1,y),(tx,ty)],fill='#94a65b',width=1)
    return im

# Rolling fog field: deterministic low-frequency billows moving along the
# attack direction. The sprite has no hard sector outline; runtime clips to
# the authoritative cone. Alpha and palette are deliberately quantized.
rng=random.Random(812)
clouds=[]
for col in range(10):
    for j in range(3):
        u=(col+.35)/10; aa=(j-1)*.32+rng.uniform(-.19,.19)
        clouds.append((u,aa,rng.uniform(.075,.14),rng.uniform(.8,1.25),rng.random()*2*pi))
def fog_frame(f):
    im=Image.new('RGBA',(FW,FH));px=im.load()
    t=f/(NF-1);rise=clamp(.78+t*1.7);fade=1-clamp((t-.33)/.67)**1.35
    for y in range(FH):
        yy=(y-92)/150
        for x in range(1,152):
            xx=(x-1)/150
            rr=hypot(xx,yy);angle=atan2(yy,xx)
            if rr>1.02 or abs(angle)>.665 or rr<.008:continue
            envelope=clamp((.66-abs(angle))/.145)*clamp((1.02-rr)/.12)*clamp(rr/.1)
            if envelope<=0:continue
            # Coherent broad vapor curls with a directional, expanding front.
            a=angle+sin(rr*12-t*6)*.055
            vv=rr-(t*.16)
            turb=sin(vv*28 + sin(a*10-t*3)*1.9)*.22+sin(a*15+vv*13-t*6)*.17+sin(vv*51+a*20+t*3)*.07
            density=0
            for u,ca,size,strength,ph in clouds:
                distx=(rr-(u+t*.17+sin(ph+t*5)*.012))/size
                # physically widens along radial travel
                disty=(angle-ca-sin(t*4+ph)*.06)*rr/(size*.82)
                k=1-(distx*distx+disty*disty)
                if k>density:density=k
            profile=clamp(.45+density*.46+turb)
            alpha=fade*rise*envelope*(.24+profile*.72)
            if alpha<.035:continue
            # Cooler shadow below each billow, lilac around its crown.
            ridge=clamp(profile*.98+.16*sin(vv*30+a*13))
            # A limited luminous indigo-to-ice palette stands out on purple terrain.
            # Broad bands rather than random per-pixel speckle retain pixel-art readability.
            ridge=round(ridge*10)/10
            color=mix((31,29,83),(223,232,255),ridge)
            # large, opalescent soft bands; keep a transparent pixelated fade.
            alpha=round(alpha*16)/16
            px[x,y]=(*color,round(alpha*255))
    # Paint layered vapor ribbons as tapered ribbons, not wireframe rays.
    # Their staggered flow advances through the widening plume; their scalloped
    # silhouettes read against violet floors, with no rectangular texture edge.
    strokes=Image.new('RGBA',(FW,FH));d=ImageDraw.Draw(strokes)
    for i in range(9):
        a=(i-4)*.126+sin(i*2.3)*.035
        u=(t*.53+i*.173)%1
        rr=.10+u*.62
        length=.12+.10*(1-u)
        if u>.95:continue
        pts0=[];pts1=[]
        for j in range(13):
            f0=j/12;r=rr+f0*length
            theta=a+.066*sin(t*7+i+f0*4.2)+.027*sin(f0*9+i)
            cx=1+cos(theta)*r*150;cy=92+sin(theta)*r*150
            width=(sin(pi*f0)**.65)*(1.8+3.4*r)
            pts0.append((round(cx-sin(theta)*width),round(cy+cos(theta)*width)))
            pts1.append((round(cx+sin(theta)*width*.48),round(cy-cos(theta)*width*.48)))
        if fade>.10:
            d.polygon(pts0+pts1[::-1],fill=(53,61,133,round(52*fade)))
            d.polygon([(round((x+X)*.5),round((y+Y)*.5)) for (x,y),(X,Y) in zip(pts0,pts1)]+pts1[::-1],fill=(206,225,255,round((76+26*sin(pi*u))*fade)))
    im=Image.alpha_composite(im,strokes)
    return im

def inhale_frame(f):
    im=Image.new('RGBA',(IW,IH));d=ImageDraw.Draw(im);phase=f/NI;fade=1
    for i in range(6):
        u=(phase+i/6)%1;rr=9+43*(1-u);a=i*2.39996+u*1.9
        fade=sin(pi*u)**.8
        pts0=[];pts1=[];center=[]
        for j in range(16):
            q=j/15;rad=rr+13*(1-q);theta=a-.68*(1-q)+.24*sin(pi*q)
            x=56+cos(theta)*rad;y=56+sin(theta)*rad
            width=(sin(pi*q)**.7)*(.9+2.4*(1-u))
            pts0.append((x-cos(theta)*width,y-sin(theta)*width));pts1.append((x+cos(theta)*width,y+sin(theta)*width));center.append((x,y))
        d.polygon(pts0+pts1[::-1],fill=(55,55,125,round(fade*100)))
        d.polygon(center+pts1[::-1],fill=(204,221,255,round(fade*168)))
        # One small captured dream mote per current, not a shower of pixels.
        x=round(56+cos(a)*rr);y=round(56+sin(a)*rr)
        if fade>.25:d.ellipse((x-1,y-1,x+1,y+1),fill=(220,235,255,round(fade*160)))
    return im
for f in range(NR):atlas.paste(root_frame(f),(f%4*RW,f//4*RH))
for f in range(NF):atlas.paste(fog_frame(f),(f%4*FW,4*RH+f//4*FH))
for f in range(NI):atlas.paste(inhale_frame(f),(f%4*IW,4*RH+5*FH+f//4*IH))
OUT.parent.mkdir(parents=True,exist_ok=True);atlas.save(OUT,format='WEBP',lossless=True,quality=100,method=6,exact=True)
print(OUT,atlas.size,OUT.stat().st_size)
# Review board (not packaged)
qa=ROOT/'.cache/boss-effects';qa.mkdir(parents=True,exist_ok=True)
board=Image.new('RGB',(960,670),'#497a3e');d=ImageDraw.Draw(board);d.text((20,12),'ROOT SWEEP / 4 frames',fill='white')
for i,f in enumerate([0,4,8,12]):
 a=root_frame(f).resize((352,104),Image.Resampling.NEAREST);board.paste(a,(20+i%2*470,35+i//2*120),a)
d.text((20,280),'DREAM MIST / 3 frames',fill='white')
for i,f in enumerate([0,4,8]):
 a=fog_frame(f).resize((300,354),Image.Resampling.NEAREST);board.paste(a,(i*320+4,300),a)
board.save(qa/'atlas-review.png')
