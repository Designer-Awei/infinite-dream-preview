// 草原之外。只读地图图层和战斗地面，不创建游戏实例，也不运行探索逻辑。
import { getWorld, baseMap, BIOMES } from "./world.js";
import { worldAtlas, buildAtlas, AS } from "./worldatlas.js";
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

// Paint a continuation of the atlas's own deep sea, never scale or mirror its land.
// A small seamless tile uses exactly the atlas sea/wave palette and wave spacing.
function seaTile() {
  const c=document.createElement("canvas");c.width=256;c.height=240;
  const g=c.getContext("2d");g.fillStyle="#1e54ac";g.fillRect(0,0,c.width,c.height);
  g.fillStyle="#3470cc";
  for(let y=0;y<c.height;y+=6)for(let x=0;x<c.width;x+=8){
    let h=Math.imul(x+31,374761393)^Math.imul(y+17,668265263);
    h=Math.imul(h^(h>>>13),1274126177);
    if(((h^(h>>>16))>>>0)/4294967296<.06)g.fillRect(x,y,8,1);
  }
  return c;
}

const CG_H=320, INK="#101c3d";
export function playCinema(app,returnLobby,replay=false) {
  const s=load().story, interrupted=s.cinema==="playing";
  if(!replay){s.cinema="playing";save();}
  const md=el("div","modal story-cg",'<canvas class="cg-art" width="640" height="320"></canvas><div class="cg-labels" aria-hidden="true"></div><div class="cg-caption outline">草原之外</div><div class="cg-actions"></div>');
  let cv=md.firstChild,g=cv.getContext("2d");
  const labels=md.children[1],caption=md.children[2],actions=md.lastChild;
  let raf=0,closing=false,ready=false,failed=false,still=false,lastTime=0;
  const size=(canvas=cv)=>{
    const w=Math.max(1,Math.round(CG_H*md.clientWidth/Math.max(1,md.clientHeight)));
    if(canvas.width!==w||canvas.height!==CG_H){canvas.width=w;canvas.height=CG_H;}
    return w;
  };
  const finish=world=>{
    if(!md.isConnected||closing)return;
    closing=true;
    cancelAnimationFrame(raf);resize?.disconnect();md.classList.add("cg-closing");
    for(const b of md.querySelectorAll("button"))b.disabled=true;
    // Pass through solid darkness (never scale the canvas into a UI button).
    setTimeout(()=>{
      if(!md.isConnected)return;
      // The content behind the cover is already fully ready before it fades away.
      md.remove();
      if(!replay){s.cinema=null;s.pending=false;save();}
      if(world)app.startSolo({world:true,map:"grass"});
      else {
        if(!replay){returnLobby();document.querySelector('.lm-tab[data-g="world"]')?.classList.add("cg-flash");}
        const cover=el("div","cg-return-cover");uiRoot().append(cover);
        setTimeout(()=>cover.remove(),380);
      }
    },200);
  };
  const skip=btn("跳过","gray small cg-skip",()=>finish(false));
  const choose=()=>{
    if(closing||!md.isConnected)return;
    cancelAnimationFrame(raf);still=true;skip.remove();
    caption.textContent="梦境大陆，已开放";
    actions.replaceChildren(btn("前往大陆","blue",()=>finish(true)),btn("继续主线","",()=>finish(false)));
  };
  md.append(skip);uiRoot().append(md);
  size();g.fillStyle=INK;g.fillRect(0,0,cv.width,CG_H);
  let m,art,arena,blink,pattern,camp,bx,by,showResume=false;
  // Keep the failure path independent of the frame renderer. It is still an opaque,
  // full-width canvas, even on a device where drawing the cutscene itself failed.
  const fallback=()=>{
    if(closing||!md.isConnected)return;
    failed=true;labels.replaceChildren();
    const replacement=document.createElement("canvas");replacement.className="cg-art";
    size(replacement);const ctx=replacement.getContext("2d"),W=replacement.width;
    ctx.imageSmoothingEnabled=false;ctx.fillStyle="#1e54ac";ctx.fillRect(0,0,W,CG_H);
    try{
      const map=baseMap(m),scale=Math.min(W,CG_H)*.92;
      ctx.drawImage(map,(W-scale)/2,(CG_H-scale)/2,scale,scale);
    }catch{}
    cv.replaceWith(replacement);cv=replacement;g=ctx;choose();
  };
  const renderArena=(t,W)=>{
    const C=W/2,H=CG_H,cover=Math.max(W/arena.width,H/arena.height);
    const k=cover*(1.035+.20*ease(t/3.6)),shut=ease((t-1.9)/1.4);
    // A true cover shot of the boss arena; no lobby island or world map under it.
    g.drawImage(arena,C-arena.width*k/2,H/2-arena.height*k/2,arena.width*k,arena.height*k);
    const sprite=A.critters.eyeball,size=194*k, f=t<1.9?Math.floor(t*7):Math.round(shut*SHUT);
    g.drawImage(t<1.9?sprite.img:blink,(t<1.9?f%14:f)*sprite.w,0,sprite.w,sprite.h,C-size/2,145-size/2,size,size);
    // A few fading motes accompany the closed eye, not two overlapping images.
    const drift=ease((t-2.8)/1.2);
    g.globalAlpha=(.85-.6*drift)*shut;
    for(let i=0;i<42;i++){
      g.fillStyle=i%2?"#ffe5aa":"#f076c9";
      g.fillRect(Math.round(C+Math.cos(i*5)*shut*(30+i*2)),Math.round(152-shut*(10+i*3)),3,3);
    }
    g.globalAlpha=1;
  };
  let regionLabels=[];
  const clearLabels=()=>{for(const label of regionLabels)if(label.style.opacity!=="0")label.style.opacity="0";};
  const renderWorld=(t,W)=>{
    const C=W/2,H=CG_H;
    const pull=ease((t-6.0)/4.1),sweep=ease((t-10.3)/4.1),land=ease((t-14.5)/3.0);
    // In widescreen, fly north-to-south across the real geography at an enlarged
    // overview scale. This uses the available width rather than shrinking a square
    // into the middle of a landscape frame, then gently returns to the campsite.
    const overview=Math.max(1.18,Math.min(2.05,W/256*.78));
    const initial=Math.max(8.8,W/68),terminal=Math.max(3.6,W/126);
    const zoom=initial+(overview-initial)*pull+(terminal-overview)*land;
    const ox=128,oy=68+(183-68)*sweep;
    const x=bx+(ox-bx)*pull+(camp[0]-ox)*land,y=by+(oy-by)*pull+(camp[1]-oy)*land;
    g.save();g.translate(C,144);g.scale(zoom/AS,zoom/AS);g.translate(-x*AS,-y*AS);
    // Same world-space wave scale/colour on every side of the actual atlas.
    g.fillStyle=pattern||"#1e54ac";g.fillRect(x*AS-C*AS/zoom-2,y*AS-144*AS/zoom-2,W*AS/zoom+4,H*AS/zoom+4);
    g.drawImage(art,0,0,256*AS,256*AS);g.restore();
    if(t<8){
      const split=ease((t-4.55)/3.0),alpha=1-ease((t-6.7)/1.1);
      g.globalAlpha=alpha;
      for(let i=0;i<66;i++){
        const dx=(i-33)*W/60,yy=174+Math.sin(i*4)*7;
        g.fillStyle=i%2?"#fff7c0":"#80eafe";
        g.fillRect(Math.round(C+dx*(1+split)),Math.round(yy+split*Math.sin(i)*150),7,3);
      }
      g.globalAlpha=1;
    }
    for(const [i,b] of m.bosses.entries()){
      const label=regionLabels[i];if(!label)continue;
      const alpha=t<8||t>=17?0:ease((t-8-i*.28)/.4)*(1-ease((t-15.1)/1.9));
      const X=C+(b.x/T-x)*zoom,Y=144+(b.y/T-y)*zoom;
      if(!alpha||X<37||X>W-37||Y<13||Y>H-60){if(label.style.opacity!=="0")label.style.opacity="0";continue;}
      // DPR-native labels sit above the subtitle's safe region (not baked into
      // the deliberately low-resolution pixel world), with no box stacking.
      const ly=Math.min(Y,H*.68);
      label.style.left=(100*X/W).toFixed(3)+"%";label.style.top=(100*ly/H).toFixed(3)+"%";
      label.style.opacity=alpha.toFixed(3);
    }
    if(t>14.7){
      const X=C+(camp[0]-x)*zoom,Y=144+(camp[1]-y)*zoom;
      const reveal=ease((t-15)/1.8),p=t>=19.4?0.5:.5+.5*Math.sin(t*3);
      g.globalAlpha=reveal;g.strokeStyle="#fff1a2";g.lineWidth=2;
      g.beginPath();g.arc(X,Y,10+3*p,0,Math.PI*2);g.stroke();
      g.fillStyle="#fff5c5";g.fillRect(Math.round(X-1),Math.round(Y-1),3,3);g.globalAlpha=1;
    }
  };
  const paint=t=>{
    const W=size();g.imageSmoothingEnabled=false;
    g.globalAlpha=1;g.fillStyle=INK;g.fillRect(0,0,W,CG_H);
    // Dip through opaque darkness between shots, never alpha-blend unrelated
    // art over the lobby. The story cut always fills every pixel of the screen.
    if(t<4.25){clearLabels();renderArena(t,W);}else renderWorld(t,W);
    const dip=t<4.25?ease((t-3.72)/.53):1-ease((t-4.25)/.58);
    const intro=1-ease(t/.22), veil=Math.max(dip,intro);
    if(veil>0){g.globalAlpha=veil;g.fillStyle=INK;g.fillRect(0,0,W,CG_H);g.globalAlpha=1;}
  };
  const resize=typeof ResizeObserver!=="undefined"?new ResizeObserver(()=>{
    if(closing||!ready||failed)return;
    if(still||showResume)try{paint(showResume?19.4:lastTime);}catch{fallback();}
  }):null;
  resize?.observe(md);
  const run=()=>{
    if(closing||!md.isConnected)return;
    still=false;showResume=false;actions.replaceChildren();
    let start=performance.now(),cue=-1;
    const frame=now=>{
      if(!md.isConnected||closing)return;
      const t=Math.min(20,Math.max(0,(now-start)/1000));lastTime=t;
      const scene=t<4.25?0:t<8?1:t<14.5?2:3;
      if(scene!==cue){
        if(scene)sfx(scene===1?"hit":scene===2?"portal":"pickup",.35);
        cue=scene;caption.textContent=["幻觉之眼闭上了。","草原尽头的屏障，也随之消散。","你走过的地方，只是梦境的一角。","梦境大陆，已开放"][scene];
      }
      try{paint(t);}catch{return fallback();}
      if(t>=20)return choose();
      raf=requestAnimationFrame(frame);
    };
    raf=requestAnimationFrame(frame);
  };
  // Let the opaque cover paint first; sliced atlas work does not hide a partially
  // drawn scene. Once assets are ready, elapsed time starts at the first shot.
  requestAnimationFrame(()=>setTimeout(async()=>{
    if(closing||!md.isConnected)return;
    try{
      m=getWorld();arena=renderGround(generateRoom("boss",s.arenaSeed??9751,0,{hazard:"mud"}));
      if(!arena||!g||!A.critters?.eyeball?.img)return fallback();
      blink=eyeStrip(A.critters.eyeball);await buildAtlas(m);art=worldAtlas(m).art;
      if(closing||!md.isConnected)return;if(!art)return fallback();
      camp=[m.spawn.x/T,m.spawn.y/T];
      const bridge=[];
      for(let i=0;i<m.road.length;i++)if(m.road[i]>=2&&i/m.W<camp[1])bridge.push([i%m.W,i/m.W|0]);
      [bx,by]=bridge.sort((a,b)=>Math.hypot(a[0]-camp[0],a[1]-camp[1])-Math.hypot(b[0]-camp[0],b[1]-camp[1]))[0]||camp;
      pattern=g.createPattern(seaTile(),"repeat");
      regionLabels=m.bosses.map(b=>{const label=el("span","cg-region",BIOMES[b.region].name);label.style.opacity="0";labels.append(label);return label;});ready=true;
      if(interrupted&&!replay){showResume=true;lastTime=19.4;paint(lastTime);caption.textContent="草原之外";actions.append(btn("继续播放","",run));}
      else run();
    }catch{fallback();}
  },0));
}
