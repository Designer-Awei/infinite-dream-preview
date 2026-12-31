import assert from "node:assert/strict";
import {Painter,createFrame} from "../web/pixelfx/core/index.js";
// Independent baseline, copied arithmetic from the prior painter.glow.
// The test verifies the full buffers and dirty rectangle even for clipped,
// offset, fractional, mirrored, rotated and additive overlapping effects.
const FALL=new Float32Array(1024).map((_,i)=>(1-Math.sqrt(i/1023))**2);
function reference(p,x,y,r,c,k=.5){
 if(r<1||k<=.004)return;k*=p.fade*p.lightK;if(k<=.004)return;
 const cx=p.toX(x,y),cy=p.toY(x,y),ox=p.ox,oy=p.oy,W=p.w,H=p.h;
 const x0=Math.max(Math.floor(cx-r),ox),y0=Math.max(Math.floor(cy-r),oy),x1=Math.min(Math.ceil(cx+r),ox+W-1),y1=Math.min(Math.ceil(cy+r),oy+H-1);
 if(x0>x1||y0>y1)return;
 const D=p.D;if(x0-ox<D[0])D[0]=x0-ox;if(x1-ox>D[2])D[2]=x1-ox;if(y0-oy<D[1])D[1]=y0-oy;if(y1-oy>D[3])D[3]=y1-oy;p.frame.lit=true;
 const L=p.L,cr=c&255,cg=c>>>8&255,cb=c>>>16&255,ir=1/r;
 for(let sy=y0;sy<=y1;sy++){
  const dy=(sy+.5-cy)*ir,dy2=dy*dy;if(dy2>=1)continue;const row=(sy-oy)*W-ox;
  for(let sx=x0;sx<=x1;sx++){
   const dx=(sx+.5-cx)*ir,d=dx*dx+dy2;if(d>=1)continue;
   const kk=FALL[(d*1023)|0]*k;if(kk<=.004)continue;
   const i=row+sx,v=L[i],rr=Math.min(255,(v&255)+cr*kk)|0,gg=Math.min(255,(v>>>8&255)+cg*kk)|0,bb=Math.min(255,(v>>>16&255)+cb*kk)|0;
   L[i]=(255<<24)|(bb<<16)|(gg<<8)|rr;
  }
 }
}
let seed=832177;const rng=()=>{seed=(Math.imul(seed,1664525)+1013904223)>>>0;return seed/4294967296};
const cases=[];
for(let s=0;s<100;s++){
 const w=8+Math.floor(rng()*185),h=8+Math.floor(rng()*160),ox=Math.floor((rng()-.5)*220),oy=Math.floor((rng()-.5)*220);
 const a=createFrame(w,h),b=createFrame(w,h);a.ox=b.ox=ox;a.oy=b.oy=oy;
 const ap=new Painter(a),bp=new Painter(b);
 for(let j=0;j<80;j++){
  const place=[ox+w*rng(),oy+h*rng(),rng()<.5,(rng()-.5)*Math.PI*2],fade=rng(),lightK=rng()*1.5;
  const args=[(rng()-.5)*w,(rng()-.5)*h,1+rng()*130,((rng()*0xffffff)|0)|0xff000000,rng()*1.3];
  ap.place(...place);bp.place(...place);ap.fade=bp.fade=fade;ap.lightK=bp.lightK=lightK;
  ap.glow(...args);reference(bp,...args);
  if(j%10===0){assert.deepEqual(a.light,b.light);assert.deepEqual(a.dirty,b.dirty);}
 }
 assert.deepEqual(a.light,b.light);assert.deepEqual(a.dirty,b.dirty);assert.equal(a.lit,b.lit);cases.push(s);
}
for(let i=0;i<1024;i++){
 const a=createFrame(97,85),b=createFrame(97,85),ap=new Painter(a),bp=new Painter(b);
 const args=[(i%4===0?-12:47)+rng(),42+rng(),11.99+(i%64)/32,0xffcc4aff,.004+(i%31)*.00005];
 ap.glow(...args);reference(bp,...args);assert.deepEqual(a.light,b.light);assert.deepEqual(a.dirty,b.dirty);
}
console.log('PASS exact',cases.length*80+1024,'overlapping and near-threshold lights including clipped offsets and rotations');
if(process.argv.includes('--bench')){
 const w=640,h=360,f=createFrame(w,h),p=new Painter(f),args=Array.from({length:500},()=>[rng()*w,rng()*h,24+rng()*110,0xff4affcc,rng()*.5+.2]);
 const bench=fn=>{const a=[];for(let k=0;k<9;k++){f.light.fill(0);const t=performance.now();for(const v of args)fn(p,...v);a.push(performance.now()-t);}a.shift();return a.sort((a,b)=>a-b);};
 const old=bench(reference),cand=bench((p,...v)=>p.glow(...v));console.log(JSON.stringify({old,cand,medianOld:old[4],medianNew:cand[4]}));
}
