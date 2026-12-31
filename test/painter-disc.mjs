// Pixel exactness for constant translucent discs, including dirty/lit and
// preserved callback semantics. Optional direct old-module benchmark.
import assert from 'node:assert/strict';
import {performance} from 'node:perf_hooks';
import {Painter} from '../web/pixelfx/core/painter.js';
import {createFrame,clearFrame,createFx,hex} from '../web/pixelfx/core/index.js';
import * as poof from '../web/pixelfx/fx/spawn/poof.js';
import * as tornado from '../web/pixelfx/fx/nature/tornado.js';
import * as implosion from '../web/pixelfx/fx/explosions/implosion.js';
import * as shadow from '../web/pixelfx/fx/shadow/shadow-flames.js';
const base=process.env.PAINTER_REFERENCE_MODULE?await import(process.env.PAINTER_REFERENCE_MODULE):null;
class OldModel extends Painter {
 disc(cx,cy,r,c,a){
  const call=(v,...args)=>typeof v==='function'?v(...args):v;
  if(r<.5)return this.blend(cx,cy,call(c,0,0),call(a,0,0));
  if(typeof c!=='function'&&typeof a!=='function'){
   if(!c||a*this.fade<=.004)return;
   const x=this.toX(cx,cy),y=this.toY(cx,cy),rr=r*r;
   const x0=Math.max(this.ox,Math.ceil(x-r-.5)),x1=Math.min(this.ox+this.w-1,Math.floor(x+r-.5));
   const y0=Math.max(this.oy,Math.ceil(y-r-.5)),y1=Math.min(this.oy+this.h-1,Math.floor(y+r-.5));
   for(let j=y0;j<=y1;j++){const dy=j+.5-y,dy2=dy*dy;for(let i=x0;i<=x1;i++){const dx=i+.5-x;if(dx*dx+dy2<=rr)this.blendPx(i,j,c,a);}}
   return;
  }
  this.each(cx-r,cy-r,cx+r,cy+r,(x,y,sx,sy)=>{const dx=x-cx,dy=y-cy,d2=dx*dx+dy*dy;if(d2>r*r)return;const d=Math.sqrt(d2)/r,ang=Math.atan2(dy,dx);this.blendPx(sx,sy,call(c,d,ang),call(a,d,ang));});
 }
}
const Old=base?.Painter||OldModel;
let state=0x263c4127;const rng=()=>((state=Math.imul(state,1664525)+1013904223>>>0)/4294967296);
function init(w,h,ox,oy){const f=createFrame(w,h,ox,oy);for(let i=0;i<f.color.length;i++){f.color[i]=rng()<.25?0:Math.floor(rng()*0x100000000);f.light[i]=Math.floor(rng()*0x100000000);}f.lit=rng()<.5;return f;}
const clone=f=>({...f,color:f.color.slice(),light:f.light.slice(),dirty:f.dirty?.slice()});
function same(a,b,label){assert.deepEqual(a.color,b.color,label+' color');assert.deepEqual(a.light,b.light,label+' light');assert.deepEqual(a.dirty,b.dirty,label+' dirty');assert.equal(a.lit,b.lit,label+' lit');}
const count=4000;for(let n=0;n<count;n++){
 const w=5+(rng()*61|0),h=5+(rng()*61|0),ox=(rng()*16000|0)-8000,oy=(rng()*16000|0)-8000,ref=init(w,h,ox,oy),got=clone(ref),a=new Old(ref),b=new Painter(got);
 const tx=ox+rng()*w,ty=oy+rng()*h,angle=rng()*Math.PI*2,flip=rng()<.5,fade=[0,.0001,.004,1,.5,.33,rng()][n%7];for(const p of [a,b]){p.place(tx,ty,flip,angle);p.fade=fade}
 for(let j=0;j<3;j++){
  const x=(rng()-.5)*w*1.6,y=(rng()-.5)*h*1.6,r=[.49999,.5,.50001,1,1.5,4,6.25,18,80,rng()*36][(n+j)%10],c=[0,0xff000000,0x00204080,0xffffffff,Math.floor(rng()*0x100000000)][(n+j)%5],v=[-.1,0,.0039,.004,.00401,.05,.1,.331,.5,.999999,1,1.2,rng()][(n+j)%13];
  const color=j===2&&n%13===0?(d,ang)=>d<.5?c:hex('#00aadd'):c,alpha=j===2&&n%17===0?(d,ang)=>v*(1-d*d):v;
  a.disc(x,y,r,color,alpha);b.disc(x,y,r,color,alpha);same(ref,got,`case ${n}/${j}`);
 }
}
// Explicitly stress every destination alpha byte against center/boundary
// positions and half-integer radii. Include existing alpha overlap.
for(const v of [.00401,.1,.2,.5,.75,.999999,1,1.1])for(const rad of [.5,1.5,Math.SQRT2,12,33]){
 const f=init(32,32,0,0);for(let i=0;i<1024;i++)f.color[i]=(i%256<<24)|(i*887213&0xffffff);
 const b=clone(f),x=new Old(f),y=new Painter(b);for(const p of [x,y])p.place(16.5,16.5);
 for(const [u,vv] of [[0,0],[.5,.5],[1.00000001,-.0000001],[-16,-16]]){x.disc(u,vv,rad,0xff123456,v);y.disc(u,vv,rad,0xff123456,v);same(f,b,'all destination alpha');}
}
const current=Painter.prototype.disc;const original=Old.prototype.disc;
function realMod(mod,old,t){Painter.prototype.disc=old?original:current;const f=createFrame(256,180),fx=createFx(mod,{x:120,y:80,seed:123});fx.update(t);fx.draw(f);return f;}
try{for(const mod of [poof,tornado,implosion,shadow])for(const t of [.05,.25,.45,.8])same(realMod(mod,true,t),realMod(mod,false,t),mod.meta?.id||'real mod');}finally{Painter.prototype.disc=current;}
console.log('PASS',count*3,'random pixel/dirty/lit comparisons, explicit 256 alpha values, 16 real FX frames');
const tasks=[];for(const [name,lo,hi] of [['tiny',.5,2.5],['small',2.5,7],['normal',6,16],['large',16,45]]){let s=37;const random=()=>((s=Math.imul(s,1664525)+1013904223>>>0)/4294967296);tasks.push([name,Array.from({length:5000},()=>[random()*340,random()*220,lo+(hi-lo)*random(),(random()*0x100000000)>>>0,.05+random()*.9])]);}
function bench(Type,ds){const f=createFrame(320,200),p=new Type(f);p.fade=.83;const t=performance.now();for(const a of ds)p.disc(...a);return performance.now()-t;}
for(const [name,ds]of tasks){const a=[],b=[];for(let i=0;i<7;i++){if(i%2){b.push(bench(Painter,ds));a.push(bench(Old,ds));}else{a.push(bench(Old,ds));b.push(bench(Painter,ds));}}a.sort((a,b)=>a-b);b.sort((a,b)=>a-b);console.log(name,{old:+a[3].toFixed(3),new:+b[3].toFixed(3),ratio:+(b[3]/a[3]).toFixed(3)});}

function modBench(mod,old){Painter.prototype.disc=old?original:current;const f=createFrame(256,180),fx=createFx(mod,{x:120,y:88,seed:410});const start=performance.now();for(let i=0;i<90;i++){clearFrame(f);fx.update(1/60);fx.draw(f);}return performance.now()-start;}
try{for(const [name,mod] of [['spawn/poof',poof],['nature/tornado',tornado],['explosions/implosion',implosion],['shadow/shadow-flames',shadow]]){const a=[],b=[];for(let i=0;i<5;i++){if(i%2){b.push(modBench(mod,false));a.push(modBench(mod,true));}else{a.push(modBench(mod,true));b.push(modBench(mod,false));}}a.sort((a,b)=>a-b);b.sort((a,b)=>a-b);console.log('real effect',name,{old:+a[2].toFixed(3),new:+b[2].toFixed(3),ratio:+(b[2]/a[2]).toFixed(3)});}}finally{Painter.prototype.disc=current;}
