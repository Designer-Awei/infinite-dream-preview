// 草原之外。只读地图图层和战斗地面，不创建游戏实例，也不运行探索逻辑。
import { getWorld, baseMap, BIOMES } from "./world.js";
import { worldAtlas } from "./worldatlas.js";
import { generateRoom, renderGround } from "./map.js";
import { load, save } from "./save.js";
import { uiRoot, btn } from "./ui.js";
import { el } from "./util.js";
import { T } from "./data.js";
import { A } from "./assets.js";
import { sfx } from "./audio.js";

const ease=x=>{x=Math.max(0,Math.min(1,x));return x*x*(3-2*x);};
// CG only. Hold the gaze and tail of native frame 13. Frame 10 has a
// half-blink, so extend its lid colours across the remaining slit at 1:1.
// Bake the 16 positions once, never resize the eyeball to simulate a blink.
const SHUT=16;
function eyeStrip({img,w,h}) {
  const strip=document.createElement("canvas");
  strip.width=w*(SHUT+1);strip.height=h;
  const pen=strip.getContext("2d");
  pen.imageSmoothingEnabled=false;
  const lid=document.createElement("canvas");
  lid.width=w;lid.height=h;
  const skin=lid.getContext("2d");
  skin.imageSmoothingEnabled=false;
  skin.drawImage(img,10*w+10,1,28,15,10,1,28,15);
  skin.drawImage(img,10*w+10,15,28,1,10,16,28,6);
  skin.drawImage(img,10*w+10,24,28,1,10,22,28,2);
  skin.drawImage(img,10*w+10,24,28,6,10,24,28,6);
  for(let i=0;i<=SHUT;i++){
    const x0=i*w, p=i/SHUT;
    pen.drawImage(img,13*w,0,w,h,x0,0,w,h);
    if(!i)continue;
    // Remove the detached motes. Preserve the original outline and tail.
    pen.clearRect(x0,0,11,30);
    pen.clearRect(x0+39,0,w-39,30);
    pen.clearRect(x0+38,10,1,1);
    pen.globalCompositeOperation="source-atop";
    for(let x=12;x<=37;x++){
      const arc=Math.pow((x-24.5)/13,2);
      const seam=20-4*arc;
      const top=Math.round((5+9*arc)*(1-p)+seam*p);
      const bottom=Math.round((27-6*arc)*(1-p)+seam*p);
      pen.drawImage(lid,x,1,1,top-1,x0+x,1,1,top-1);
      pen.drawImage(lid,x,bottom,1,30-bottom,x0+x,bottom,1,30-bottom);
      pen.fillStyle="#2d2125";
      pen.fillRect(x0+x,top,1,1);
      pen.fillRect(x0+x,bottom,1,1);
    }
    pen.globalCompositeOperation="source-over";
  }
  return strip;
}

export function playCinema(app,returnLobby,replay=false) {
  const s=load().story, interrupted=s.cinema==="playing";
  if(!replay){s.cinema="playing";save();}
  const md=el("div","modal story-cg",'<canvas width="640" height="320"></canvas><div class="cg-caption outline"></div><div class="cg-actions"></div>');
  const cv=md.firstChild,g=cv.getContext("2d"),caption=md.children[1],actions=md.lastChild;
  let raf=0;
  const finish=world=>{
    if(!md.isConnected)return;
    cancelAnimationFrame(raf);
    md.remove();
    if(!replay){s.cinema=null;s.pending=false;save();}
    if(world)app.startSolo({world:true,map:"grass"});
    else if(!replay){
      returnLobby();
      document.querySelector('.lm-tab[data-g="world"]')?.classList.add("cg-flash");
    }
  };
  const skip=btn("跳过","gray small cg-skip",()=>finish(false));
  const choose=()=>{
    cancelAnimationFrame(raf);
    skip.remove();
    cv.style.opacity="1";md.style.background="";
    cv.style.transform="";
    caption.textContent="梦境大陆，已开放";
    actions.replaceChildren(btn("前往大陆","blue",()=>finish(true)),btn("继续主线","",()=>finish(false)));
  };
  md.append(skip);uiRoot().append(md);
  let m,art,arena,blink;
  const fallback=()=>{
    cv.style.visibility="hidden";
    // The thumbnail is independent of the cinematic canvas and frame renderer.
    try{
      const still=document.createElement("canvas");still.width=still.height=320;
      still.getContext("2d").drawImage(baseMap(m),0,0,320,320);
      still.style.width="min(82vh,80vw)";cv.replaceWith(still);
    }catch{}
    choose();
  };
  try{
    m=getWorld(); art=worldAtlas(m).art;
    arena=renderGround(generateRoom("boss",s.arenaSeed??9751,0,{hazard:"mud"}));
    if(!art||!arena||!g||!A.critters?.eyeball?.img)return fallback();
    blink=eyeStrip(A.critters.eyeball);
  }catch{return fallback();}
  const camp=[m.spawn.x/T,m.spawn.y/T];
  const bridge=[];
  for(let i=0;i<m.road.length;i++)if(m.road[i]>=2 && i/m.W<camp[1])bridge.push([i%m.W,i/m.W|0]);
  const [bx,by]=bridge.sort((a,b)=>Math.hypot(a[0]-camp[0],a[1]-camp[1])-Math.hypot(b[0]-camp[0],b[1]-camp[1]))[0]||camp;
  g.imageSmoothingEnabled=false;
  const grass=document.querySelector(".lb-island canvas");
  const run=()=>{
    actions.replaceChildren();
    let start=performance.now(), cue=-1;
    const frame=now=>{
      if(!md.isConnected)return;
      const t=(now-start)/1000, pull=ease((t-7)/7), land=ease((t-14)/3.8);
      if(t>=20)return choose();
      const scene=t<4?0:t<8?1:t<14?2:3;
      if(scene!==cue){
        if(scene)sfx(scene===1?"hit":scene===2?"portal":"pickup",.35);
        cue=scene;
        caption.textContent=["幻觉之眼闭上了。","草原尽头的屏障，也随之消散。","你走过的地方，只是梦境的一角。","梦境大陆，已开放"][scene];
      }
      const zoom=10-9.06*pull+6*land, x=bx+(128-bx)*pull+(camp[0]-128)*land,y=by+(128-by)*pull+(camp[1]-128)*land;
      g.fillStyle="#101c3d";g.fillRect(0,0,640,320);
      g.save();g.translate(320,130);g.scale(zoom,zoom);g.translate(-x,-y);
      g.drawImage(art,0,0,256,256);
      g.restore();
      if(t<4.8){
        const k=.8+.45*ease(t/4), shut=ease((t-2)/1.35);
        g.globalAlpha=1-ease((t-3.4)/1.4);
        g.drawImage(arena,320-arena.width*k/2,160-arena.height*k/2,arena.width*k,arena.height*k);
        const sprite=A.critters.eyeball, size=164*k;
        const f=t<2?Math.floor(t*7):Math.round(shut*SHUT);
        g.drawImage(t<2?sprite.img:blink,f*sprite.w,0,sprite.w,sprite.h,320-size/2,145-size/2,size,size);
        for(let i=0;i<42;i++){
          g.fillStyle=i%2?"#ffe5aa":"#f076c9";
          g.fillRect(320+Math.cos(i*5)*shut*(30+i*2),152-shut*(10+i*3),3,3);
        }
        g.globalAlpha=1;
        if(grass&&t<1.5){
          const z=1.2+ease(t/1.5)*3;
          md.style.background="transparent";
          cv.style.opacity=String(ease(t/.45));
          g.globalAlpha=1-ease((t-.7)/.8);
          g.drawImage(grass,320-110*z,162-28*z,220*z,92*z);
          for(let i=0;i<40*ease(t/.85);i++){
            g.fillStyle=i%2?"#fffccc":"#75fcff";
            g.fillRect(230+i*5,162+Math.round(Math.sin(i)*4),6,5);
          }
          g.globalAlpha=1;
        }else md.style.background="";
      }
      if(t>=4&&t<8){
        const wind=ease((t-4)/4);
        g.globalAlpha=.32*(1-wind);
        g.fillStyle="#e2f6ff";
        for(let i=0;i<54;i++)g.fillRect((i*137+wind*440)%900-190,(i*83)%320,190,25);
        g.globalAlpha=1;
      }
      if(t>3.7&&t<8){
        const split=ease((t-4.3)/3.4);
        for(let i=0;i<66;i++){
          const dx=(i-33)*10, yy=174+Math.sin(i*4)*7;
          g.fillStyle=i%2?"#fff7c0":"#80eafe";
          g.fillRect(320+dx*(1+split*2),yy+split*Math.sin(i)*260,7,3);
        }
      }
      if(t>=8)for(const [i,b] of m.bosses.entries()){
        if(t<8+i*.74)continue;
        const X=320+(b.x/T-x)*zoom,Y=130+(b.y/T-y)*zoom;
        g.fillStyle="#1b143a";g.fillRect(X-30,Y-7,60,14);
        g.fillStyle="#fff6cc";g.font="10px Cubic";g.textAlign="center";g.fillText(BIOMES[b.region].name,X,Y+4);
      }
      if(t>14){
        const X=320+(camp[0]-x)*zoom,Y=130+(camp[1]-y)*zoom;
        g.strokeStyle="#ffe554";g.lineWidth=3;g.beginPath();g.arc(X,Y,10+4*Math.sin(t*5),0,7);g.stroke();
      }
      if(t>18){
        const z=ease((t-18)/2), r=document.querySelector('.lm-tab[data-g="world"]')?.getBoundingClientRect();
        md.style.background="rgba(16,28,61,"+(1-z)+")";
        const dx=r?r.left+r.width/2-innerWidth/2:0,dy=r?r.top+r.height/2-innerHeight/2:0;
        cv.style.transform="translate("+z*dx+"px,"+z*dy+"px) scale("+(1-.93*z)+")";
      }
      raf=requestAnimationFrame(draw);
    };
    const draw=now=>{try{frame(now);}catch{fallback();}};
    raf=requestAnimationFrame(draw);
  };
  if(interrupted&&!replay){
    try{g.drawImage(art,160,0,320,320);}catch{return fallback();}caption.textContent="草原之外";actions.append(btn("继续播放","",run));
  }else run();
}
