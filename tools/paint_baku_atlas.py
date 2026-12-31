#!/usr/bin/env python3
"""Offline original pixel-art atlas painting for the Dream Tapir.

Hand-drafted silhouette/mesh control points and clustered 1-pixel shading.
The core silhouette retains the original navy tapir, pale saddle, star-speckled
fur, pink nightcap and silver cloud. Pose rows are rendered as RGBA strips,
not generated at runtime. All rows retain the same world-pixel anchor.
"""
from pathlib import Path
from math import sin, cos, pi
from PIL import Image, ImageDraw
import argparse, json

W,H,OX,OY=112,100,45,85
PAD=6
ROOT=Path(__file__).resolve().parents[1]
DEST=ROOT/'web/assets/critters'
CACHE=ROOT/'.cache/baku-compact'
COL={
 'ink':'#161432','deep':'#211c47','low':'#2d2b65','base':'#3e4389','mid':'#5362b2',
 'lite':'#7487d4','hilite':'#9faee9','rim':'#c2cff7',
 'saddle0':'#756480','saddle1':'#b2a2c3','saddle2':'#ded4e4','saddle3':'#f9eff3',
 'cap0':'#451f54','cap1':'#773465','cap2':'#b14a89','cap3':'#dd7fb0','cap4':'#f6bdd9',
 'cloud0':'#47426d','cloud1':'#867eaf','cloud2':'#b9b5d9','cloud3':'#e9e8fa','cloud4':'#fff8ff',
 'star':'#fff2bc','starDim':'#969ac7'}
from PIL.ImageColor import getrgb
COL={k:getrgb(v) for k,v in COL.items()}
TAU=2*pi
def lerp(a,b,t):return a+(b-a)*t
def clamp(x,a=0,b=1):return max(a,min(b,x))
def smooth(x):x=clamp(x);return x*x*(3-2*x)
def mix(a,b,v):return tuple(round(lerp(x,y,v)) for x,y in zip(a,b))
def layer():return Image.new('RGBA',(W,H))
def tr(p,ox,oy,x=0,y=0,sx=1,sy=1,ang=0):
    u,v=(p[0]-ox)*sx,(p[1]-oy)*sy
    c,s=cos(ang),sin(ang)
    return (ox+x+c*u-s*v,oy+y+s*u+c*v)
def curve(points,step=5,closed=True):
    ps=list(points);n=len(ps);res=[]
    for i in range(n if closed else n-1):
        p0=ps[(i-1)%n] if closed or i else ps[0]
        p1=ps[i];p2=ps[(i+1)%n]
        p3=ps[(i+2)%n] if closed or i+2<n else ps[-1]
        for j in range(step):
            t=j/step
            res.append(tuple(.5*((2*b)+(-a+c)*t+(2*a-5*b+4*c-d)*t*t+(-a+3*b-3*c+d)*t*t*t) for a,b,c,d in zip(p0,p1,p2,p3)))
    if not closed:res.append(ps[-1])
    return res
def poly(draw,pts,color):draw.polygon([(round(x),round(y)) for x,y in pts],fill=COL.get(color,color))
def path(draw,pts,color,width=1):
    draw.line([(round(x),round(y)) for x,y in pts], fill=COL.get(color,color), width=width)
def point(draw,p,col):draw.point((round(p[0]),round(p[1])),fill=COL.get(col,col))
def ellipse(draw,c,r,color):
    x,y=c;rx,ry=r
    draw.ellipse((round(x-rx),round(y-ry),round(x+rx),round(y+ry)),fill=COL.get(color,color))
def shade(im,points,lighting,xf=None):
    # Painterly palette clusters are assigned in original rig coordinates; the outermost
    # one-pixel contour remains a real pixel outline, never interpolated.
    pts=curve(points,6)
    dst=Image.new('L',(W,H));ImageDraw.Draw(dst).polygon([(round(x),round(y)) for x,y in pts],fill=255)
    pix=dst.load();p=im.load()
    bb=dst.getbbox()
    for y in range(max(1,bb[1]),min(H-1,bb[3])):
        for x in range(max(1,bb[0]),min(W-1,bb[2])):
            if not pix[x,y]:continue
            edge=not(pix[x-1,y] and pix[x+1,y] and pix[x,y-1] and pix[x,y+1])
            if edge: rgb=COL['ink']
            else:
                c=lighting(*(xf(x,y) if xf else (x,y)))
                rgb=COL.get(c,c)
            p[x,y]=(*rgb,255)
    return dst
def body_light(x,y):
    # Directional lighting and a curved saddle (not an overlaid rectangle).
    # Three shaded indigo ramps, several restrained pixel clusters for fur.
    q=(x-34)/32;v=(y-44)/26
    lit=-.53*v-.19*q-.14*q*q
    depth=abs(x-(35+.12*(y-42)+1.3*cos((y-40)*.14)))
    if depth<8.6 and y<58:
        if v<-.55:return 'saddle3'
        if v<.25:return 'saddle2'
        if v<.52:return 'saddle1'
        return 'saddle0'
    if lit>.43:return 'lite'
    if lit>.12:return 'mid'
    if lit>-.16:return 'base'
    if lit>-.37:return 'low'
    return 'deep'
def head_light(x,y):
    lit=-(y-39)*.05-(x-65)*.013
    return 'lite' if lit>.44 else 'mid' if lit>.10 else 'base' if lit>-.24 else 'low'
def cloud_light(x,y,top,bottom):
    u=(y-top)/max(1,bottom-top)
    return 'cloud4' if u<.17 else 'cloud3' if u<.43 else 'cloud2' if u<.67 else 'cloud1' if u<.87 else 'cloud0'
def params(kind,t):
    # p=elapsed/clip length. Distinct key trajectories; no geometry/timing event changes.
    f=TAU*t
    q=dict(bob=sin(f)*1.2,sx=1+.018*sin(f),sy=1+.028*cos(f),tilt=.02*sin(f),
           headX=.65*sin(f),headY=.6*cos(f),headRot=.04*sin(f),curl=.14*sin(f),trunk=0,
           jaw=0,eyes=.25,tail=.8*sin(f+1),legs=0,paddle=.35*sin(f),cap=.8*sin(f+.9),
           cloudX=.6*sin(f+.6),cloudY=.75*cos(f),cloudStretch=1)
    # Dark eyelids fully close once late in each long idle cycle.
    q['eyes']=.25-.22*max(0,1-abs(t-.8)/.055)
    if kind=='float':
        # One shared walking/hovering and general casting gait: the snout
        # softly opens in the stride rather than switching to a bubble-only pose.
        pulse=.5-.5*cos(f)
        q.update(bob=sin(f)*1.7,sx=1+.02*cos(f),sy=1+.025*sin(f),tilt=.055*sin(f),
                 headX=1.2+1.0*cos(f),headY=-1.2*sin(f),headRot=.065*sin(f+.3),
                 curl=.22*sin(f+.4)+.40*pulse,trunk=2.6*pulse,jaw=2.7*pulse,
                 eyes=.58,legs=.8,paddle=sin(f),tail=2.0*sin(f+.5),cap=2.8*sin(f+.5),
                 cloudStretch=1.06,cloudX=-1.5+1.3*sin(f-.5),cloudY=1.2*cos(f))
    elif kind=='inhale':
        a=smooth(min(1,t*2.1));v=sin(f*2)*a*.15
        q.update(bob=-2*a+v,sx=1+.045*a,sy=1+.085*a,tilt=-.09*a,
                 headX=1.8*a,headY=-3.6*a,headRot=-.18*a,curl=.9*a,trunk=2*a,
                 jaw=2.5*a,eyes=.72,tail=1.8*a,legs=-.5*a,paddle=.2*sin(f*2),
                 cap=2*a,cloudStretch=1-.06*a,cloudY=2*a)
    elif kind=='breath':
        # Start as full charge, throw the snout open and lean into the cast, then settle.
        a=smooth(min(1,t*4.5));r=smooth(max(0,(t-.52)/.48));b=a*(1-r)
        q.update(bob=-2*(1-a)+2*b,sx=1+.09*b,sy=1+.07*(1-a)-.08*b,tilt=-.08*(1-a)+.13*b,
                 headX=2*(1-a)+4.2*b,headY=-3*(1-a)+2.6*b,headRot=-.18*(1-a)+.12*b,
                 curl=.9*(1-a)+.38*b,trunk=2*(1-a)+6*b,jaw=2*(1-a)+5*b,eyes=.92*(1-r)+.25*r,
                 legs=b*.8,paddle=b,tail=-2*b,cap=-3*b,cloudStretch=1+.10*b,cloudX=-3*b)
    elif kind=='wind':
        a=smooth(t);q.update(bob=3*a,sx=1-.09*a,sy=1+.03*a,tilt=-.17*a,
                             headX=-3*a,headY=2*a,headRot=-.13*a,curl=.55*a,
                             legs=-1.1*a,paddle=.35*a,eyes=.9,tail=4*a,cap=3*a,cloudStretch=.94)
    elif kind=='dash':
        q.update(bob=-.9+.6*sin(f),sx=1.1+.018*sin(f),sy=.92+.022*cos(f),tilt=.125+.025*sin(f),
                 headX=4.5,headY=2.0,headRot=.17,curl=-.36+.16*sin(f),trunk=3,eyes=1,
                 tail=-3+1.5*sin(f),legs=1.4,paddle=sin(f),cap=-5.5+1.25*cos(f),cloudStretch=1.20,cloudX=-4)
    elif kind=='sleep_enter':
        a=smooth(t);q.update(bob=5*a,sx=1+.045*a,sy=1-.1*a,tilt=.13*a,headX=-2*a,
                             headY=5*a,headRot=.24*a,curl=.32*a,eyes=.25*(1-a),
                             legs=-1.5*a,paddle=0,cap=4*a,cloudY=-1*a,cloudStretch=1+.04*a)
    elif kind=='sleep':
        q.update(bob=5+.65*sin(f),sx=1.045+.018*sin(f),sy=.90+.03*cos(f),tilt=.13,
                 headX=-2,headY=5+.5*cos(f+.4),headRot=.24+.02*sin(f),curl=.32+.1*sin(f),
                 jaw=0,eyes=0,tail=.3*sin(f),legs=-1.5,paddle=0,cap=4+.4*sin(f),
                 cloudY=-1+.35*cos(f),cloudStretch=1.04)
    elif kind=='wake':
        a=smooth(min(1,t*2.6));b=(1-smooth(max(0,(t-.42)/.58)))*a
        q.update(bob=5*(1-a)-5*b,sx=1+.045*(1-a)-.06*b,sy=1-.1*(1-a)+.1*b,
                 tilt=.13*(1-a)-.12*b,headX=-2*(1-a)+2*b,headY=5*(1-a)-3.5*b,
                 headRot=.24*(1-a)-.15*b,curl=.32*(1-a)+.2*b,jaw=2*b,eyes=.25+.75*b,
                 tail=2*b,legs=-1.5*(1-a)+.9*b,paddle=b,cap=4*(1-a)-3*b,cloudY=-1*(1-a)+b)
    return q
def paint(kind,t):
    p=params(kind,t);im=layer();draw=ImageDraw.Draw(im)
    # Stable floor shadow (separate from pale cloud).
    ellipse(draw,(OX-6,OY+2),(29,4),(17,12,41,90))
    # Articulated cloud silhouette: merged contours with lobe-dependent ripples.
    cxf=p['cloudX'];cyf=p['cloudY'];cs=p['cloudStretch']
    cloud0=[(7,73),(11,68),(18,66),(23,66),(26,62),(31,60),(36,62),(40,65),(45,60),(51,60),(56,64),(62,63),(67,65),(69,68),(76,68),(80,72),(76,76),(68,77),(59,79),(48,77),(43,79),(34,80),(25,77),(17,78),(10,76)]
    cloud=lambda a: tr(a,42,74,cxf+PAD,cyf+PAD,cs,1)
    cloud_pts=[cloud((x,y+(sin(TAU*t+x*.15)*.55 if y<74 else 0))) for x,y in cloud0]
    shade(im,cloud_pts,lambda x,y:cloud_light(x-PAD,y-PAD,61+cyf+2.2*sin((x-PAD-cxf)*.22),79+cyf))
    draw=ImageDraw.Draw(im)
    for seg in [[(15,70),(20,68),(24,68)],[(27,63),(30,62),(34,63)],[(44,63),(48,62),(51,63)],[(61,65),(64,65),(67,67)]]:
        path(draw,[cloud(a) for a in seg],'cloud4')
    path(draw,[cloud(a) for a in [(18,74),(28,75),(40,74),(46,75)]],'cloud1')
    path(draw,[cloud(a) for a in [(53,74),(63,75),(70,73)]],'cloud1')
    # Torso rig, with breathing and pitch deformation; inverse projection keeps stars and
    # saddle attached to fur, rather than sliding relative to the surface.
    bx,by=34,43
    body=lambda a:tr(a,bx,by,PAD,p['bob']+PAD,p['sx'],p['sy'],p['tilt'])
    def inv(x,y):
        u,v=x-bx-PAD,y-by-p['bob']-PAD;c,s=cos(p['tilt']),sin(p['tilt'])
        return bx+(c*u+s*v)/p['sx'],by+(-s*u+c*v)/p['sy']
    # tapered tail, rear-facing tuft with flexible joint
    tail=[(12,33),(6,33+p['tail']*.3),(4,38+p['tail']*.7),(3,42+p['tail']),(7,39+p['tail']),(11,39)]
    poly(draw,curve([body(a) for a in tail],4),'ink')
    poly(draw,curve([body(a) for a in [(10,34),(7,35+p['tail']*.3),(5,40+p['tail']),(9,38+p['tail']*.5)]],4),'mid')
    # Four feet: rear pair painted first, different gait phase and foreshortening.
    def leg(x,y,i,far):
        drift=(p['paddle']*(1 if i%2 else -1)+(1 if far else -1)*.35)*3
        gather=p['legs'];endx=x+drift+gather*(4 if x<36 else -4)
        endy=y+8+max(-3,min(3,gather*2))-abs(drift)*.35
        if gather<0:endy-=abs(gather)*2.8
        knee=x+drift*.55+(2 if i%2 else -1.2)
        # Tapered two-joint silhouette, broad upper leg, narrow ankle,
        # and a rounded dark cloven hoof. Far pair uses a receding ramp.
        limb=[(x-4.4,y-3),(x+2.9,y-4),(x+5,y),(knee+2.8,y+4),
              (endx+2.15,endy-1),(endx+3.0,endy+.8),(endx+2.5,endy+2.6),
              (endx+.7,endy+3.2),(endx-2.5,endy+2.7),(endx-3.2,endy+.5),
              (endx-2.1,endy-1.6),(knee-2.15,y+4),(x-3.6,y+.8)]
        def limb_color(xx,yy):
            ux,uy=inv(xx,yy)
            if uy>endy-.25:return 'deep' if far else 'low'
            if far:return 'low' if ux>knee-.6 else 'base'
            return 'mid' if ux<knee-.65 and uy<endy-1 else 'base'
        shade(im,[body(a) for a in limb],limb_color)
        dr=ImageDraw.Draw(im)
        path(dr,[body((endx-1.9,endy+1.2)),body((endx+1.25,endy+1.2))],'low' if far else 'mid')
        point(dr,body((endx+.15,endy+2.25)),'ink')
        if not far:path(dr,[body((x-2,y-.7)),body((knee-1.5,y+2.2))],'mid')
    leg(27,54,1,True);leg(56,51,2,True)
    torso=[(10,46),(11,35),(19,26),(29,22),(42,22),(53,24),(61,30),(64,39),(61,51),(55,57),(43,61),(26,60),(16,55)]
    shade(im,[body(a) for a in torso],body_light,inv)
    draw=ImageDraw.Draw(im)
    # Sculptural clusters and curved glint at the flank, all hand-authored.
    for seg in [[(17,34),(22,29),(28,27)],[(13,40),(15,37)],[(46,26),(50,27),(54,30)]]:
        path(draw,[body(a) for a in seg],'lite')
    for seg in [[(15,49),(19,54),(24,56)],[(45,57),(50,55),(53,53)],[(16,45),(17,48)]]:
        path(draw,[body(a) for a in seg],'low')
    # The saddle softly curves under the belly; no hard rectangular ends.
    path(draw,[body(a) for a in [(28,25),(31,24),(34,24),(39,25)]],'saddle3')
    path(draw,[body(a) for a in [(29,55),(33,56),(38,56),(42,55)]],'saddle1')
    for i,(x,y) in enumerate([(21,37),(18,46),(26,50),(48,35),(51,42),(45,50),(14,43),(21,30)]):
        pos=body((x,y));blink=sin(TAU*t+i*1.7)
        point(draw,pos,'star' if blink>-.1 else 'starDim')
        if i in (0,3,5) and blink>.30:
            point(draw,body((x-1,y)),'starDim');point(draw,body((x+1,y)),'starDim')
            point(draw,body((x,y-1)),'starDim');point(draw,body((x,y+1)),'starDim')
    leg(24,55,2,False);leg(52,53,3,False)
    # Neck joint and independent head turn.
    def head(a):
        q=tr(a,58,40,p['headX'],p['headY'],1,1,p['headRot'])
        return body(q)
    # far ear rises and settles separately
    ear=[(59,28),(60,19),(64,17),(69,19),(68,24),(66,29)]
    shade(im,[head(a) for a in ear],lambda x,y:'mid' if y<28+p['bob'] else 'base')
    draw=ImageDraw.Draw(im)
    ellipse(draw,head((64,21)),(2,3),'cap2')
    # tapir upper snout articulated at cheek to avoid a floating static image.
    curveamt=p['curl'];trlen=p['trunk'];tip=(84+trlen,47-curveamt*6)
    # A spline nose: narrow joint radii bend around changing tangent vectors.
    # The tip gently hooks upward, with a soft secondary sway after head pitch.
    nose_pts=[(74,38),(78+trlen*.22,39.8-curveamt*.9),
              (81+trlen*.55,44-curveamt*3.1),
              (tip[0],tip[1]+2),(tip[0]+1.9,tip[1]+.1)]
    center=curve(nose_pts,4,False)
    left=[];right=[]
    for j,(x,y) in enumerate(center):
        x0,y0=center[max(0,j-1)];x1,y1=center[min(len(center)-1,j+1)]
        ln=max(.001,((x1-x0)**2+(y1-y0)**2)**.5)
        normal=(-(y1-y0)/ln,(x1-x0)/ln);u=j/(len(center)-1);r=lerp(4.4,2.45,u)
        left.append((x+normal[0]*r,y+normal[1]*r));right.append((x-normal[0]*r,y-normal[1]*r))
    trunk=left+list(reversed(right))
    def hinv(x,y):
        u,v=inv(x,y);u-=58+p['headX'];v-=40+p['headY'];c,s=cos(p['headRot']),sin(p['headRot'])
        return 58+c*u+s*v,40-s*u+c*v
    shade(im,[head(a) for a in trunk],lambda x,y:'lite' if y<42-curveamt*2 else 'mid' if y<46-curveamt*2 else 'base',hinv)
    dr=ImageDraw.Draw(im)
    path(dr,[head(a) for a in right[2:-2:2]],'lite')
    point(dr,head((tip[0]+.6,tip[1]+.5)),'ink');point(dr,head((tip[0]+1.1,tip[1]+1.6)),'deep')
    # lower jaw moves visibly; a dark open mouth and tongue highlight only in cast.
    jaw=p['jaw']
    jawpts=[(61,45),(71,44),(76,45),(76+trlen*.35,48+jaw*.64),(70,51+jaw),(62,50+jaw*.55)]
    shade(im,[head(a) for a in jawpts],lambda x,y:'base' if y<49+jaw*.4 else 'low',hinv)
    draw=ImageDraw.Draw(im)
    if jaw>.45:
        poly(draw,curve([head(a) for a in [(68,46),(76+trlen*.25,46),(75+trlen*.25,48+jaw*.65),(68,49+jaw*.6)]],4),'ink')
        if jaw>2: path(draw,[head((69,49+jaw*.5)),head((72,49+jaw*.55))],'cap2')
    face=[(48,39),(49,31),(56,27),(64,27),(71,29),(77,33),(78,38),(76,43),(70,47),(62,51),(56,50),(52,47)]
    shade(im,[head(a) for a in face],head_light,hinv)
    draw=ImageDraw.Draw(im)
    path(draw,[head(a) for a in [(58,29),(62,28),(67,29),(72,31),(75,34)]],'lite')
    path(draw,[head(a) for a in [(58,47),(63,48),(68,45)]],'low')
    # near ear, pinna and crease. It moves with face but independently rotates.
    eo=sin(TAU*t+.4)*(0.8 if kind!='sleep' else .25)
    ear=[(54,32),(49,29),(47,22+eo),(49,18+eo),(54,20+eo),(57,26),(57,31)]
    shade(im,[head(a) for a in ear],lambda x,y:'mid' if y<26 else 'base',hinv)
    draw=ImageDraw.Draw(im);poly(draw,curve([head(a) for a in [(50,22+eo),(53,23+eo),(54,27),(52,30),(50,27)]],4),'cap2')
    path(draw,[head((49,23+eo)),head((50,20+eo)),head((53,21+eo))],'lite')
    # Face acting: closed crescent, blinking, worried stare, full dark open eye.
    eyes=p['eyes']
    if eyes<.38:
        path(draw,[head(a) for a in [(66,37),(67,38),(69,39),(72,38),(73,37)]],'ink',2)
        point(draw,head((68,36)),'lite')
    else:
        ellipse(draw,head((69.6,37.6)),(3.9,3.6 if eyes>.8 else 2.6),'ink')
        ellipse(draw,head((70.3,37.5)),(2.2,2.35 if eyes>.8 else 1.5),'rim')
        ellipse(draw,head((71,37.9)),(1.25,1.7),'base')
        point(draw,head((70,36)),'cloud4')
        path(draw,[head((65,34.5)),head((68,33.7)),head((72,34))],'deep')
    path(draw,[head((66,42)),head((68,42))],'cap2')
    point(draw,head((64,42)),'cap3')
    # Nightcap crown, cloth folds and curved hem. Pom swings with acceleration.
    cap=p['cap'];lag=sin(TAU*t-.75)*(.65 if kind not in ('sleep','sleep_enter') else .25);tipx=43+cap*.85+lag;tipy=39+cap*.85-lag*.65
    cappts=[(49,25),(49,21),(53,16),(58,13),(63,14),(66,20),(68,27),(65,30),
            (60,28),(56,24),(53+cap*.13,26),(51+cap*.18,32+lag*.4),(tipx+2,tipy),(tipx,tipy+1),
            (tipx-2,tipy-3),(47,31)]
    def caplight(x,y):
        # Dark underfolds, warm dusty rose cloth, discrete horizontal fabric highlights.
        if y<18:return 'cap4'
        if x<51:return 'cap1'
        if y<24:return 'cap3'
        if x<59:return 'cap2'
        return 'cap1'
    shade(im,[head(a) for a in cappts],caplight,hinv)
    draw=ImageDraw.Draw(im)
    path(draw,[head(a) for a in [(53,18),(57,15),(61,16),(64,20)]],'cap4',2)
    path(draw,[head(a) for a in [(56,21),(59,20),(63,24)]],'cap2')
    path(draw,[head(a) for a in [(52+cap*.12,27),(50+cap*.18,31+lag*.4),(tipx,tipy-1)]],'cap3')
    path(draw,[head(a) for a in [(55,26),(59,26),(63,28),(66,29)]],'saddle0',4)
    path(draw,[head(a) for a in [(55,25),(59,25),(63,27),(66,28)]],'saddle3',2)
    # hem seam and pendant pom-pom cluster
    for a in [(56,27),(59,27),(62,29),(65,30)]:point(draw,head(a),'saddle1')
    pom=head((tipx,tipy+1));ellipse(draw,pom,(3.3,3.4),'ink')
    ellipse(draw,(pom[0]-.4,pom[1]-.65),(2.4,2.45),'saddle2')
    point(draw,(pom[0]-1,pom[1]-2),'saddle3')
    point(draw,(pom[0]+1,pom[1]+1),'saddle0')
    return im

# Five physical atlases; special attacks retain only the necessary phases.
# Each frame is still painted at the original native pixel scale.
# The ranges in each strip are written to the manifest and consumed directly
# by the renderer: no redundant bubble-only strip or separate sleep/wake images.
CLIPS={
 'baku':[('idle',14,12)],
 'baku_float':[('float',16,14)],
 'baku_breath':[('inhale',16,16/2.15),('breath',8,8/.72)],
 'baku_dash':[('wind',8,8/.7),('dash',10,14)],
 'baku_sleep':[('sleep_enter',8,8/.75),('sleep',10,10),('wake',8,8)],
}
LOOP={'idle','float','dash','sleep'}
OBSOLETE=('baku_inhale','baku_wind','baku_sleep_enter','baku_wake','baku_bubbles')

def main():
    ap=argparse.ArgumentParser();ap.add_argument('--preview-only',action='store_true');args=ap.parse_args()
    CACHE.mkdir(parents=True,exist_ok=True)
    manifest=json.loads((DEST/'critters.json').read_text())
    rows=[];sequence=[]
    totalFrames=0
    for name,parts in CLIPS.items():
        n=sum(count for _,count,_ in parts)
        totalFrames+=n
        fs=[];ranges={};review=[]
        for kind,count,fps in parts:
            part=[paint(kind,i/(count if kind in LOOP else max(1,count-1))) for i in range(count)]
            assert len({f.tobytes() for f in part})>=count*.75,(name,kind,'too many duplicated frames')
            ranges[kind]=dict(start=len(fs),n=count,fps=fps)
            fs.extend(part)
            review.extend([part[0],part[len(part)//2],part[-1]])
            for f in part:
                sequence.append((f,round(1000/fps)))
        # Union trim all frames of the physical strip with safe transparent margin.
        rects=[f.getbbox() for f in fs]
        x0=max(0,min(r[0] for r in rects)-1);y0=max(0,min(r[1] for r in rects)-1)
        x1=min(W,max(r[2] for r in rects)+1);y1=min(H,max(r[3] for r in rects)+1)
        cw,ch=x1-x0,y1-y0
        strip=Image.new('RGBA',(cw*n,ch))
        for i,f in enumerate(fs):strip.paste(f.crop((x0,y0,x1,y1)),(i*cw,0))
        strip.save(CACHE/(name+'.png'),optimize=True)
        if not args.preview_only:strip.save(DEST/(name+'.png'),optimize=True)
        manifest[name]=dict(w=cw,h=ch,n=n,fps=parts[0][2],ox=OX-x0,oy=OY-y0,clips=ranges)
        # Contact sheet samples actual phase boundaries and peak poses.
        if len(parts)==1:review=[fs[0],fs[n//3],fs[2*n//3],fs[-1]]
        if len(parts)==2:review=[review[0],review[2],review[4],review[5]]
        if len(parts)==3:review=[review[0],review[2],review[4],review[7]]
        rows.append((name,*review))
        sequence.extend([(fs[-1],180)]*2)
    if not args.preview_only:
        for name in OBSOLETE:
            manifest.pop(name,None)
            (DEST/(name+'.png')).unlink(missing_ok=True)
        (DEST/'critters.json').write_text(json.dumps(manifest,separators=(',',':'),ensure_ascii=False))
    board=Image.new('RGB',(W*3*4+120,H*3*len(rows)),(29,28,46));dr=ImageDraw.Draw(board)
    for y,(name,*frames) in enumerate(rows):
        dr.text((9,y*H*3+10),name,fill=(240,233,248))
        for x,f in enumerate(frames):
            pic=f.resize((W*3,H*3),Image.Resampling.NEAREST)
            board.paste(pic,(120+x*W*3,y*H*3),pic)
    board.save(CACHE/'baku-contact.png')
    # GIF uses a neutral dark backdrop for reliable colours during review.
    seq=[]
    durations=[]
    for f,duration in sequence:
        f=f.resize((W*3,H*3),Image.Resampling.NEAREST)
        bg=Image.new('RGBA',f.size,(29,28,46,255));bg.alpha_composite(f);seq.append(bg.convert('RGB').quantize(colors=128));durations.append(duration)
    seq[0].save(CACHE/'baku-actions.gif',save_all=True,append_images=seq[1:],duration=durations,loop=0,disposal=2)
    print('painted',totalFrames,'native frames in',len(CLIPS),'strips;',sum((CACHE/(n+'.png')).stat().st_size for n in CLIPS),'bytes')
if __name__=='__main__':main()
