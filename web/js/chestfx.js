// Dream Chest claim visual only. All rewards are already committed by settleOnce.
let active=null;
export function cancelChestClaimFx(){active?.();}
export function chestFlightPlan(rich,rng=Math.random){
  const colors=[['#fff4ad','#ffd05a','#ffe99a'],['#dfffff','#7ceaff','#a9f7ff'],['#fffbe1','#ffc873','#fff0ba']];
  const count=rich?5:3, pace=.9;
  // Stable spatial fan, independent shuffled launch rhythm and flight times.
  let slots=Array.from({length:count},(_,i)=>i);
  for(let j=count-1;j>0;j--){let k=Math.floor(rng()*(j+1));[slots[j],slots[k]]=[slots[k],slots[j]];}
  if(slots.every((v,i)=>v===i)||slots.every((v,i)=>v===count-1-i)){
    [slots[0],slots[1]]=[slots[1],slots[0]];
  }
  const rhythms=rich?[0,.18,.46,.78,1]:[0,.43,1];
  let particles=Array.from({length:count},(_,i)=>{
    const side=(2*i/(count-1))-1;
    const delay=(75+104*(count-1)*rhythms[slots[i]])*1.5*pace;
    const travel=((190+680)*1.5+(rng()-.5)*190)*pace;
    return {i,delay,travel,arrive:delay+travel,side,r:(rich?6.1:6.6)+(i%2)*.38,cols:colors[i%3],spin:rng()*1.2};
  });
  const target=((75+104*(count-1))*1.5+(190+680)*1.5)*pace;
  const shift=target-Math.max(...particles.map(p=>p.arrive));
  for(const p of particles){p.travel+=shift;p.arrive=p.delay+p.travel;}
  const order=particles.slice().sort((a,b)=>a.arrive-b.arrive).map(p=>p.i);
  if(order.every((v,i)=>v===i)||order.every((v,i)=>v===count-1-i)){
    const a=particles[order[0]],b=particles[order[1]];
    [a.arrive,b.arrive]=[b.arrive,a.arrive];
    a.travel=a.arrive-a.delay;b.travel=b.arrive-b.delay;
  }
  return particles;
}
// A single non-interactive Canvas, bounded to five particles and 2x DPR.
// Never save, grant, or alter inventory from this animation.
export function playChestClaimFx(button,from,to,rich){
  cancelChestClaimFx();
  const lobby=button.closest(".lb"),chest=button.querySelector(".chest-sprite"),
  pill=lobby?.querySelector(".curpill"),tok=pill?.querySelector(".tok"),gem=pill?.querySelector(".cur.gem");
  if(!tok)return;
  tok.textContent=String(to);
  if(!chest||!gem||!button.isConnected||document.hidden||matchMedia("(prefers-reduced-motion: reduce)").matches)return;
  const W=innerWidth,H=innerHeight,s=chest.getBoundingClientRect(),g=gem.getBoundingClientRect();
  if(!s.width||!g.width||!W||!H)return;
  const sx=s.x+s.width*.49,sy=s.y+s.height*.47,ex=g.x+g.width/2,ey=g.y+g.height/2;
  const scale=Math.min(1.2,Math.max(.8,H/360));
  const layer=document.createElement("canvas"),DPR=Math.min(2,devicePixelRatio||1);
  layer.className="chest-claim-fx";layer.setAttribute("aria-hidden","true");
  layer.width=Math.round(W*DPR);layer.height=Math.round(H*DPR);
  const ctx=layer.getContext("2d");if(!ctx)return;
  ctx.scale(DPR,DPR);document.body.append(layer);
  const glows=new Map();function glow(x,y,r,alpha,col){let c=glows.get(col);if(!c){c=document.createElement('canvas');c.width=c.height=32;const q=c.getContext('2d'),grad=q.createRadialGradient(16,16,1,16,16,16);grad.addColorStop(0,col);grad.addColorStop(.35,col+'80');grad.addColorStop(1,col+'00');q.fillStyle=grad;q.fillRect(0,0,32,32);glows.set(col,c)}ctx.globalAlpha=alpha;ctx.drawImage(c,x-r,y-r,r*2,r*2);}
  const clamp=(x)=>Math.max(0,Math.min(1,x));

  const particles=chestFlightPlan(rich);
  const dx=ex-sx,dy=sy-ey;
  for(const p of particles){
    p.r*=scale;
    p.c1x=sx+dx*.06+p.side*102*scale;p.c1y=sy-dy*.29;
    p.c2x=sx+dx*.72+p.side*55*scale;p.c2y=sy-dy*.72;
  }
  const arrivalTimes=particles.map(p=>p.arrive).sort((a,b)=>a-b);
  const t0=performance.now(),motion=matchMedia("(prefers-reduced-motion: reduce)");
  let hit=0,raf=0,finished=false,pulse=null,lid=null,lastText=String(from);
  tok.textContent=lastText;
  function finish(){
    if(finished)return;finished=true;
    cancelAnimationFrame(raf);
    // If another feature has already updated the same DOM balance, leave it.
    if(tok.isConnected&&tok.textContent===lastText)tok.textContent=String(to);
    pulse?.cancel();lid?.cancel();
    button.classList.remove("chest-claiming");
    layer.remove();
    window.removeEventListener("resize",finish);
    window.removeEventListener("pointerdown",finish,true);
    window.removeEventListener("keydown",finish,true);
    document.removeEventListener("visibilitychange",finish);
    motion.removeEventListener?.("change",finish);
    if(active===finish)active=null;
  }
  active=finish;
  window.addEventListener("resize",finish);
  window.addEventListener("pointerdown",finish,true);
  window.addEventListener("keydown",finish,true);
  document.addEventListener("visibilitychange",finish);
  motion.addEventListener?.("change",finish);
  button.classList.add("chest-claiming");
  lid=chest.animate([{backgroundPositionX:'12.5%',offset:0,easing:'steps(14,end)'},{backgroundPositionX:'100%',offset:.27},{backgroundPositionX:'100%',offset:.51,easing:'steps(16,end)'},{backgroundPositionX:'0%',offset:1}],{duration:972,fill:'none',easing:'linear'});
  lid.onfinish=()=>button.classList.remove("chest-claiming");
  // One continuous cubic from the chest to the HUD, with nonzero upward
  // tangent everywhere before arrival. No fan-to-flight handoff or restart.
  const pos=(p,t)=>{const a=t-p.delay;if(a<0||a>p.travel)return null;
    const u=clamp(a/p.travel),v=.66*u+.34*u*u,iv=1-v;
    return {x:iv**3*sx+3*iv*iv*v*p.c1x+3*iv*v*v*p.c2x+v**3*ex,
            y:iv**3*sy+3*iv*iv*v*p.c1y+3*iv*v*v*p.c2y+v**3*ey,life:1-u};};
  function star(x,y,r,rotation){ctx.beginPath();for(let i=0;i<8;i++){let a=rotation+i*Math.PI/4;let rr=i%2?r*.28:r;let X=x+Math.cos(a)*rr,Y=y+Math.sin(a)*rr;i?ctx.lineTo(X,Y):ctx.moveTo(X,Y)}ctx.closePath()}
  function frame(now){
    if(!button.isConnected||!lobby.isConnected||!layer.isConnected||!tok.isConnected||
       tok.textContent!==lastText||document.hidden||motion.matches||document.querySelector(".modal"))return finish();
    const t=now-t0;ctx.clearRect(0,0,W,H);
    if(t<391.5){const f=clamp(t/391.5),k=Math.sin(Math.PI*f);ctx.globalAlpha=.23*k;ctx.strokeStyle='#ffe899';ctx.lineWidth=1.1;ctx.beginPath();ctx.ellipse(sx,sy,9+f*19,4+f*10,0,0,2*Math.PI);ctx.stroke();glow(sx,sy,18+f*8,k*.27,'#ffe19a');}
    for(const p of particles){const h=pos(p,t);if(!h)continue;const a=t-p.delay, alpha=clamp(a/81)*clamp((p.arrive-t)/81+.25);const trail=238.5,samples=14;
      // Thin tapered, curved comet tail, fade smoothly toward its oldest point.
      for(let i=samples;i>=1;i--){const p1=pos(p,t-trail*i/samples),p2=pos(p,t-trail*(i-1)/samples);if(!p1||!p2)continue;const frac=(1-i/(samples+1));ctx.lineCap='round';ctx.globalAlpha=alpha*.15*frac;ctx.strokeStyle=p.cols[1];ctx.lineWidth=1+p.r*1.8*frac;ctx.beginPath();ctx.moveTo(p1.x,p1.y);ctx.lineTo(p2.x,p2.y);ctx.stroke();ctx.globalAlpha=alpha*.72*frac;ctx.strokeStyle=p.cols[2];ctx.lineWidth=.45+1.25*frac;ctx.beginPath();ctx.moveTo(p1.x,p1.y);ctx.lineTo(p2.x,p2.y);ctx.stroke()}
      glow(h.x,h.y,p.r*2.6,alpha*.38,p.cols[1]);ctx.globalAlpha=.9*alpha;ctx.fillStyle=p.cols[0];star(h.x,h.y,p.r,a*.002+p.spin);ctx.fill();
      ctx.globalAlpha=alpha;ctx.fillStyle='#fff';ctx.fillRect(h.x-.7,h.y-.7,1.4,1.4);
    }
    let count=arrivalTimes.filter(a=>a<=t).length;
    if(count!==hit){hit=count;lastText=String(from+Math.round((to-from)*hit/arrivalTimes.length));tok.textContent=lastText;const strength=.035;pulse?.cancel();pulse=gem.animate([{transform:'scale(1)'},{transform:`scale(${1+strength*3})`},{transform:'scale(1)'}],{duration:283.5,easing:'ease-out'});}
    for(const at of arrivalTimes){const a=t-at;if(a<0||a>297)continue;const f=a/297;glow(ex,ey,9+f*6,(1-f)*.55,'#83eaff');}
    ctx.globalAlpha=1;
    if(t<arrivalTimes.at(-1)+432)raf=requestAnimationFrame(frame);else finish();
  }
  raf=requestAnimationFrame(frame);
}
