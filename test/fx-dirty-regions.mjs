// Node-only pixel/coverage equivalence test. The canvas shim copies actual
// ImageData rows and composites in source order (not a browser timing proxy).
import assert from 'node:assert/strict';
import {performance as realClock} from 'node:perf_hooks';
class Canvas {
  width=0;height=0;uploaded=0;uploads=0;draws=0;
  get data(){return this._data||=new Uint32Array(this.width*this.height)}
  getContext(){return this}
  putImageData(im,dx,dy,x,y,w,h){
    this.uploaded+=w*h;this.uploads++;
    const src=new Uint32Array(im.data.buffer,im.data.byteOffset,im.data.byteLength/4);
    for(let j=y;j<y+h;j++)this.data.set(src.subarray(j*im.width+x,j*im.width+x+w),(j+dy)*this.width+x+dx);
  }
  clearRect(x,y,w,h){for(let j=y;j<y+h;j++)this.data.fill(0,j*this.width+x,j*this.width+x+w);}
  globalCompositeOperation='source-over';globalAlpha=1;
  drawImage(src,x,y,w,h,dx,dy,dw,dh){
    assert.equal(w,dw);assert.equal(h,dh);this.draws++;
    const additive=this.globalCompositeOperation==='lighter';
    for(let j=0;j<h;j++)for(let i=0;i<w;i++){
      if(dx+i<0||dy+j<0||dx+i>=this.width||dy+j>=this.height)continue;
      const v=src.data[(y+j)*src.width+x+i];if(!v)continue;
      const a=(v>>>24)/255*this.globalAlpha,k=(dy+j)*this.width+dx+i,o=this.data[k];
      let r=0;
      for(let shift=0;shift<24;shift+=8){
        const n=(v>>>shift)&255,d=(o>>>shift)&255;
        r|=(additive?Math.min(255,Math.round(d+n*a)):Math.round(d*(1-a)+n*a))<<shift;
      }
      this.data[k]=r|0xff000000;
    }
  }
}
globalThis.document={createElement:()=>new Canvas()};
globalThis.ImageData=class {constructor(data,width,height){Object.assign(this,{data,width,height})}};
let clock=0;Object.defineProperty(globalThis,'performance',{value:{now:()=>clock},configurable:true});
const {FxLayer,loadFx}=await import('../web/js/fx.js');
const {painterFor,hex}=await import('../web/pixelfx/core/index.js');
await loadFx();
// Reference is original single enclosing rectangle behavior. It gathers
// the candidate's per-effect dirty boundaries without changing painter.
class ReferenceModel extends FxLayer {
  _clear(fr){const b=fr.bbox;if(b===undefined){fr.color.fill(0);fr.light.fill(0);return;}if(!b)return;const w=this.w;if(b[2]-b[0]>=w/2){const from=b[1]*w+b[0],to=b[3]*w+b[2]+1;fr.color.fill(0,from,to);fr.light.fill(0,from,to);}else for(let y=b[1];y<=b[3];y++){const o=y*w;fr.color.fill(0,o+b[0],o+b[2]+1);fr.light.fill(0,o+b[0],o+b[2]+1);}}
  _comp(f,color,light){
    const d=f.dirty,q=f.regions||[],b=d&&d[2]>=0?d.slice():[f.w,f.h,-1,-1];
    if(d){d[0]=f.w;d[1]=f.h;d[2]=d[3]=-1;}
    for(const a of q){b[0]=Math.min(a[0],b[0]);b[1]=Math.min(a[1],b[1]);b[2]=Math.max(a[2],b[2]);b[3]=Math.max(a[3],b[3]);}q.length=0;f.singleDirty=false;
    if(b[2]<0)return(f.bbox=null);
    b.light=!!f.lit;f.lit=false;f.bbox=b;
    const x=b[0],y=b[1],w=b[2]-x+1,h=b[3]-y+1;color.putImageData(f.colorImage,0,0,x,y,w,h);if(b.light)light.putImageData(f.lightImage,0,0,x,y,w,h);return b;
  }
}
const old=process.env.FX_REFERENCE_MODULE?await import(process.env.FX_REFERENCE_MODULE):null;
if(old)await old.loadFx();
const Reference=old?.FxLayer||ReferenceModel;
const W=640,H=360,channels=['back','front','hback','hfront','airShield'],canvases=['cBack','cFront','cLightB','cLightF','cHB','cHF','cHLB','cHLF','cAirShield','cAirLight'];
const rgba=hex('#e6bd4d'),blue=hex('#0088ff');
function output(fx){const c=new Canvas();c.width=W;c.height=H;c.data.fill(0xff24180a);fx.drawBack(c);fx.drawFront(c);fx.drawAirShields(c);return c;}
function metrics(fx){return canvases.reduce((r,k)=>{r.p+=fx[k].uploaded;r.n+=fx[k].uploads;return r;},{p:0,n:0})}
function verifyRegions(f){
  if(!f.bbox)return;
  const r=f.bbox.regions||[f.bbox];
  for(let a=0;a<r.length;a++)for(let b=a+1;b<r.length;b++)assert.ok(r[a][2]<r[b][0]||r[b][2]<r[a][0]||r[a][3]<r[b][1]||r[b][3]<r[a][1],'rectangles disjoint');
  for(let y=0;y<H;y++)for(let x=0;x<W;x++)if(f.color[y*W+x]||f.light[y*W+x])assert.ok(r.some(b=>x>=b[0]&&x<=b[2]&&y>=b[1]&&y<=b[3]),'coverage includes all nonzero pixels');
}
const testList=[['local',[[100,90],[118,90]]],['separated',[[20,20],[620,338],[20,338],[620,20]]],['diagonal',Array.from({length:7},(_,i)=>[60+i*82,40+i*43])],['chain',Array.from({length:9},(_,i)=>[95+i*55,65+i*27])],['overlap',Array.from({length:18},(_,i)=>[290+i%6*12,160+(i/6|0)*12])],['edge',[[2,2],[W-1,H-1],[-3,180],[310,H+3]]],['dense',Array.from({length:35},(_,i)=>[40+i%7*90,30+(i/7|0)*75])]];
const rows=[];
for(const [name,points] of testList){
  const a=new FxLayer(W,H),b=new Reference(W,H);let regions=0;
  for(let t=0;t<8;t++){
    clock=t*16.7;a.paintMs=b.paintMs=0;
    for(const fx of [a,b]){
      fx.begin(t*2,t%3);fx.backUsed=fx.frontUsed=false;
      // Real painter, both channels, overlapping source-alpha and additive
      // order. Move everything, then empty the frame, then reintroduce it.
      if(t!==5)for(let i=0;i<points.length;i++){
        const [x,y]=points[i],p=fx.painter(name==='chain'||i%3?'front':'back');p.place(x+t,y+t);
        p.glow(0,0,name==='dense'?65:name==='chain'?42:21,rgba,.7);p.circle(0,0,8,blue,.85);p.blendPx(Math.round(x+t),Math.round(y+t),rgba,.35);
      }
    }
    const ca=output(a),cb=output(b);assert.deepEqual(ca.data,cb.data,`${name}/${t} composite`);
    for(const k of channels){assert.deepEqual(a[k].color,b[k].color,`${name}/${t} color`);assert.deepEqual(a[k].light,b[k].light,`${name}/${t} light`);verifyRegions(a[k]);regions+=a[k].bbox?.regions?.length||0;}
  }
  rows.push({name,reference:metrics(b),candidate:metrics(a),regions});
}
// Actual live mods in heavy/light layers (including repeated grouped copies)
// with deterministic initial random seed and fixed refresh schedule.
function seed(n){Math.random=()=>((n=Math.imul(n,1664525)+1013904223>>>0)/4294967296)}
const a=new FxLayer(W,H),b=new Reference(W,H);
for(const fx of [a,b]){seed(45);for(const [id,x,y,layer] of [['arcane/rune-circle',100,100,'back'],['arcane/rune-circle',500,240,'back'],['explosions/small-explosion',50,40,'front'],['explosions/small-explosion',540,90,'front'],['fire/fire-tornado',280,200,'front'],['holy/holy-pillar',570,310,'back'],['lightning/zap-hit',120,280,'front']])fx.spawn(id,x,y,{layer});}
for(let t=0;t<12;t++){
 clock=200+t*16.7;for(const fx of [a,b]){
  // Force identical scheduling inputs: alternating heavy passes while
  // camera moves and a fresh warning appears between heavy refreshes.
  fx.paintMs=t<2?0:10;seed(123+t);
  if(t===4)fx.spawn('arcane/rune-circle',170,120,{layer:'back'});
  if(t===9)fx.clearAll();
  fx.update(1/60);fx.begin(t*3,t*2);
  // Direct air-shield buffer path: same two-pass screen composition and
  // final disappearance, independent of test character atlas availability.
  if(t<7){fx.airShieldUsed=true;const p=painterFor(fx.airShield);p.place(110+t,80);p.glow(0,0,12,rgba,.6);p.circle(0,0,9,blue);}
 }
 assert.deepEqual(output(a).data,output(b).data,`live mods frame ${t}`);
 for(const k of channels){assert.deepEqual(a[k].color,b[k].color);assert.deepEqual(a[k].light,b[k].light);verifyRegions(a[k]);}
}
rows.push({name:'live-mods',reference:metrics(b),candidate:metrics(a)});
console.log('PASS exact color/light, composed RGBA, disjoint coverage, moving/empty frames and actual live mods',JSON.stringify(rows));
// A no-raster upload planning/row-copy benchmark. Same glow workload for
// each class, no screen compositing and no browser/GPU cost. Median of pairs.
function bench(Type,points,rounds){const f=new Type(W,H),start=realClock.now();for(let t=0;t<rounds;t++){clock+=16.7;f.paintMs=0;f.begin(t%7,0);for(const [x,y] of points){const p=f.painter('front');p.place(x,y);p.glow(0,0,14,rgba,.7);p.circle(0,0,6,blue);}f._comp(f.front,f.cFront,f.cLightF);}return realClock.now()-start;}
for(const [name,p] of testList){const base=[],cand=[];for(let i=0;i<5;i++){if(i%2){cand.push(bench(FxLayer,p,90));base.push(bench(Reference,p,90));}else{base.push(bench(Reference,p,90));cand.push(bench(FxLayer,p,90));}}base.sort((a,b)=>a-b);cand.sort((a,b)=>a-b);console.log('microbench',name,{oldMs:+base[2].toFixed(2),newMs:+cand[2].toFixed(2)});}
