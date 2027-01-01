import {PET_PREVIEW_BOUNDS} from "./petpreview-bounds.js";
// Shared authored atlas animation for the lobby and the pet cards.
import { A } from './assets.js';
import { drawPetFields } from './pets.js';
import { PET_SKINS, skinnedFrame, drawAura } from './petskins.js';
const live=new Set(),bounds=new Map();let frame=0;
// wide: true = 512×192 strip, or an explicit [width, height] canvas. stable: one framing for all three clips of the
// stage (so switching idle/move/cast in a showcase never rescales the creature).
// real: true-to-game proportions — every stage of a kind shares one scale (the 终极 framed to the visible area, its
// wing tips may run past the edge; 幼年 / 成长 smaller by their in-game render_scale), standing on one ground line.
// Meant for a canvas shown with object-fit: cover (the visible part is read from the canvas's client size).
export function petPreview(host,id,stage,clip='idle',tight=false,wide=false,alignTop=false,stable=false,real=false){
  const [cw,ch]=Array.isArray(wide)?wide:wide?[512,192]:[256,256];
  const c=document.createElement('canvas');c.width=cw;c.height=ch;c.setAttribute('aria-label',`${id} ${stage} ${clip}`);
  const v={c,id,stage,clip,tight,wide:!!wide,alignTop,stable,real,W:cw,H:ch,density:1,targetDensity:1,start:performance.now(),last:null};
  host.replaceChildren(c);
  // Keep the original logical framing/anchor. Only the large portrait surfaces
  // may need more backing pixels to avoid shrinking a native cell and then
  // enlarging its raster at device DPR. Ordinary small thumbnails are unchanged.
  if(Array.isArray(wide)&&typeof ResizeObserver==="function"){
    const resize=()=>{
      const w=c.clientWidth,h=c.clientHeight;if(!w||!h)return;
      const cover=getComputedStyle(c).objectFit==="cover";
      const fit=(cover?Math.max:Math.min)(w/cw,h/ch);
      const targetDensity=Math.min(2,Math.max(1,fit*Math.min(3,devicePixelRatio||1)));
      if(targetDensity===v.targetDensity)return;
      v.targetDensity=targetDensity;v.last=null;v.drawn=0;
    };
    v.resize=new ResizeObserver(resize);v.resize.observe(c);resize();
  }
  live.add(v);c.__pv=v;if(!frame)frame=requestAnimationFrame(draw);return c;
}
/** switch an existing preview's pet / stage / clip in place (no new canvas, restarts the clip) */
export function setPetPreview(c,{id,stage,clip,skin}={}){
  const v=c&&c.__pv;if(!v)return;
  if(skin!==undefined)v.skin=skin||null; // 异色：代码改色 + 光环
  if(id!=null)v.id=id;if(stage!=null)v.stage=stage;if(clip!=null)v.clip=clip;
  v.start=performance.now();v.last=null;v.drawn=0;if(!live.has(v)&&c.isConnected)live.add(v);if(!frame)frame=requestAnimationFrame(draw);
}
function draw(now){
  frame=0;
  const warehouse=document.querySelector(".wh-modal"), reveal=warehouse?.querySelector(".wh-hatch"), detail=document.querySelector(".pet-info-md");
  for(const v of live){
    if(!v.c.isConnected){v.resize?.disconnect();live.delete(v);continue;}
    // Lobby/portrait animations are fully covered while the actual skill
    // stage is open. Don't recolour or rasterize an invisible 256px actor.
    if(document.hidden||!A.pets||(detail&&(!detail.contains(v.c)||v.c.closest(".pp-view.demo")))||(warehouse&&!warehouse.contains(v.c))||(reveal&&!reveal.contains(v.c)))continue;
    const age=Math.max(0,now-v.start)/1000,phase=age%11,clip=v.clip==='lobby'?(phase>=9&&phase<10.333?'cast':'idle'):v.clip;
    const clipAge=v.clip==='lobby'&&phase>=9?(phase<10.333?phase-9:phase-10.333):age;
    const {meta}=A.pets,key=`${v.id}-${v.stage}`,list=meta.clips[key]?.[clip+'_e'];if(!list)continue;
    const actor=meta.actors[key],cw=actor.cw||meta.cw,ch=actor.ch||meta.ch,count=Math.max(1,list.length-1);
    const image=A.pets.images?.[actor.page||0]||A.pets.image;
    const i=Math.floor(clipAge*(clip==='move'?8:6)*(actor.native_resolution?count/8:1))%count,stamp=clip+':'+i,hasEffects=v.clip==='cast'&&v.wide;
    const skin=v.skin&&PET_SKINS[v.skin];
    if(hasEffects||skin?.aura?now-(v.drawn||0)<33:stamp===v.last)continue;v.last=stamp;v.drawn=now;
    const [x,y]=list[i],W=v.W,H=v.H;
    const mouth=actor.mouth_frames?.[clip+'_e']?.[i]||actor.cast_mouth||actor.mouth,elapsed=age%1.333;
    const unit=actor.native_resolution?1/actor.render_scale:1;
    const f={kind:v.id==='dragon'?'fire':v.id==='fox'?'zap':'snow',x:v.id==='dragon'?mouth[0]:v.id==='fox'?91:actor.anchor[0],y:v.id==='dragon'?mouth[1]:v.id==='fox'?85:actor.anchor[1]-11*unit,r:(30+v.stage*4)*unit,length:51*unit,width:(11+v.stage*2)*unit,visibleLength:51*unit,a:0,t:elapsed,delay:.24,life:1.333-elapsed,max:1.333};
    const box=boxOf(key,v.stable?'stable':v.clip,hasEffects?f:null,v.stable?['idle_e','move_e','cast_e'].flatMap(k=>meta.clips[key][k]||[]):v.clip==='lobby'?[...meta.clips[key].idle_e,...meta.clips[key].cast_e]:list);
    const [bx,by,w,h]=box;
    let k,tx,ty,rest=null;
    if(v.real){
      // the visible part of a cover-fitted canvas, in canvas pixels
      const r=v.c.clientWidth&&v.c.clientHeight?Math.max(v.c.clientWidth/W,v.c.clientHeight/H):1,Wv=v.c.clientWidth?v.c.clientWidth/r:W,Hv=v.c.clientHeight?v.c.clientHeight/r:H;
      // framed on the 终极's resting pose (first idle frame): raised wings, a swishing tail or a cast may run past the edge
      const k3key=`${v.id}-3`,a3=meta.actors[k3key],[,b3y,b3w,b3h]=boxOf(k3key,'rest',null,meta.clips[k3key].idle_e.slice(0,1),a3.page);
      const k3=Math.min(Hv*0.74/b3h,Wv*0.9/b3w),an=actor.anchor||[cw/2,ch-8];
      k=k3*actor.render_scale/a3.render_scale;
      const ground=(H-b3h*k3)/2+H*0.04+((a3.anchor||an)[1]-b3y)*k3;
      // real==='center': each stage's resting pose centred up and down instead of standing on the 终极's ground line
      rest=v.real==='center'&&boxOf(key,'rest',null,meta.clips[key].idle_e.slice(0,1),actor.page);
      tx=W/2-(bx+w/2)*k;ty=rest?H/2-(rest[1]+rest[3]/2)*k:ground-an[1]*k;
    }else{
      k=Math.min(W/(w+12),H/(h+12));
      // The lobby preview stands on the new companion island. Use the
      // stable combined idle/cast bounds to keep the feet on one ground line.
      if(v.clip==='lobby')k=Math.min(k,H*.90/h);
      tx=(W-w*k)/2-bx*k;
      ty=v.clip==='lobby'?H*.90-(by+h)*k:(v.alignTop?0:(H-h*k)/2)-by*k;
    }
    // Stop at native source density. A 256-cell already drawn to >=256
    // backing pixels gains no actor detail from more rasterization.
    const density=Math.min(2,Math.max(1,Math.ceil(Math.min(v.targetDensity,1/k)*4)/4));
    if(density!==v.density){v.density=density;v.c.width=Math.round(W*density);v.c.height=Math.round(H*density);}
    const ctx=v.c.getContext('2d');
    ctx.setTransform(v.c.width/W,0,0,v.c.height/H,0,0);ctx.clearRect(0,0,W,H);ctx.imageSmoothingEnabled=false;
    ctx.save();ctx.translate(tx,ty);ctx.scale(k,k);
      // centred stages carry their own ground shadow, under this stage's feet and as wide as its resting pose
      if(rest){const sx=rest[0]+rest[2]/2,sy=rest[1]+rest[3]-2,rx=rest[2]*0.42,ry=rx*0.16;ctx.save();ctx.translate(sx,sy);ctx.scale(1,ry/rx);const g=ctx.createRadialGradient(0,0,0,0,0,rx);g.addColorStop(0,'rgba(10,4,24,.5)');g.addColorStop(1,'rgba(10,4,24,0)');ctx.fillStyle=g;ctx.beginPath();ctx.arc(0,0,rx,0,Math.PI*2);ctx.fill();ctx.restore();}
    if(hasEffects&&v.id==='phoenix')drawPetFields(ctx,{petFields:[f],fx:{lite:true}},now/1000);
    if(skin){const cell=skinnedFrame(v.skin,image,x,y,cw,ch,now/1000,v.id),an=actor.anchor||[cw/2,ch-8];ctx.drawImage(cell,0,0,cw,ch);if(skin.aura){ctx.save();ctx.translate(an[0],an[1]);drawAura(ctx,skin.aura,cell,an,1,now/1000);ctx.restore();}}
    else ctx.drawImage(image,x,y,cw,ch,0,0,cw,ch);
    if(hasEffects&&v.id!=='phoenix')drawPetFields(ctx,{petFields:[f],fx:{lite:true}},now/1000);
    ctx.restore();
  }
  if(live.size)frame=requestAnimationFrame(draw);
}
/** the opaque bounds of a set of poses of one actor (cached): [x, y, w, h] in cell pixels; fx widens it for a cast's effect */
function boxOf(key,tag,fx,poses,page){
  const cache=key+tag+(fx?'fx':'');let box=bounds.get(cache);if(box)return box;
  const {meta}=A.pets,actor=meta.actors[key],cw=actor.cw||meta.cw,ch=actor.ch||meta.ch,image=A.pets.images?.[page??actor.page??0]||A.pets.image;
  let x0=cw,y0=ch,x1=0,y1=0;
  const saved=PET_PREVIEW_BOUNDS[key+tag], idx=page??actor.page??0;
  const sig=(meta.pages?.[idx]?.sha256||meta.sha256)+'|'+cw+'|'+ch+'|'+poses.flat().join(',');
  if(saved?.sig===sig){
    const b=saved.box;x0=b[0];y0=b[1];x1=x0+b[2];y1=y0+b[3];
  }else{
    // New/changed animation content retains the original exact pixel scan as fallback.
    const c=document.createElement('canvas');c.width=cw;c.height=ch;const g=c.getContext('2d',{willReadFrequently:true});
    for(const [sx,sy] of poses){g.clearRect(0,0,cw,ch);g.drawImage(image,sx,sy,cw,ch,0,0,cw,ch);const a=g.getImageData(0,0,cw,ch).data;for(let n=3;n<a.length;n+=4)if(a[n]>32){const q=(n-3)/4,px=q%cw,py=Math.floor(q/cw);x0=Math.min(x0,px);y0=Math.min(y0,py);x1=Math.max(x1,px+1);y1=Math.max(y1,py+1);}}
    c.width=c.height=0;
  }
  if(fx){const f=fx;x0=Math.min(x0,f.x-(f.kind==='fire'?0:f.r));x1=Math.max(x1,f.x+(f.kind==='fire'?f.length:f.r));y0=Math.min(y0,f.y-(f.kind==='fire'?f.width:f.r));y1=Math.max(y1,f.y+(f.kind==='fire'?f.width:f.r));}
  box=[x0,y0,x1-x0,y1-y0];bounds.set(cache,box);return box;
}
