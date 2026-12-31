// Toxic pools and lava puddles share a non-overlapping surface per material.
// Keep each source's lifetime/radius independent: a temporary pool must not
// turn a permanent one into a larger permanent hazard.
const TAU=Math.PI*2;
const PALETTES=[
  ["#2f6a1e","#6fd23a","#a6f05a","#d8ffa0"],
  ["#7a1e06","#ff6a1a","#ffd04a","#fff0a0"]
];
const clamp=v=>Math.max(0,Math.min(1,v));
const visibleFade=z=>clamp(z.life*2)*clamp(z.t*3);
function oval(g,x,y,rx,ry){
  g.moveTo(x+rx,y);g.ellipse(x,y,rx,ry,0,0,TAU);
}
// Nonzero winding gives the union: no internal edge or repeated alpha.
// For overlapping sources that are fading at different rates, nested masks
// give each pixel the maximum source opacity, rather than summing opacity.
function union(g,rows,col,shape){
  g.fillStyle=col;
  const levels=[...new Set(rows.map(z=>z.alpha))].sort((a,b)=>a-b);
  let prev=0;
  for(const level of levels){
    g.globalAlpha=(level-prev)/(1-prev);
    g.beginPath();
    for(const z of rows)if(z.alpha>=level)shape(g,z);
    g.fill();prev=level;
  }
}
export function drawPuddles(g,zones,t,view){
  const mats=[[],[]];
  for(const z of zones){
    if(z.kind!=="poison"||z.r<=0||z.life<=0)continue;
    if(view&&(z.x+z.r+12<view.x||z.x-z.r-12>view.x+view.w||z.y+z.r*.62+12<view.y||z.y-z.r*.62-18>view.y+view.h))continue;
    const fade=visibleFade(z);if(fade<=0)continue;
    const clamped=Math.round(fade*24)/24;if(clamped<=0)continue;
    mats[z.fire?1:0].push({x:z.x,y:z.y,r:z.r,id:z.id,fade,alpha:.85*clamped});
  }
  for(let k=0;k<2;k++){
    const rows=mats[k];if(!rows.length)continue;
    const pc=PALETTES[k];g.save();
    union(g,rows,pc[0],(g,z)=>oval(g,z.x,z.y,z.r+2,z.r*.62+2));
    union(g,rows,pc[1],(g,z)=>oval(g,z.x,z.y,z.r,z.r*.62));
    union(g,rows,pc[2],(g,z)=>oval(g,z.x-z.r*.25,z.y-z.r*.18,z.r*.45,z.r*.2));
    // Surface reflections and bubbles still look like the original material.
    // Exactly coincident deposits do not double the bubble work.
    g.strokeStyle=pc[3];g.lineWidth=1;
    const centers=[];
    for(const z of rows){
      if(centers.some(o=>Math.hypot(o.x-z.x,o.y-z.y)<Math.min(o.r,z.r)*.2))continue;
      centers.push(z);
      for(let i=0;i<4;i++){
        const ph=(t*.9+i*.27+(z.id%7)*.13)%1,a=i*1.7+z.id;
        const bx=z.x+Math.cos(a)*z.r*.55,by=z.y+Math.sin(a)*z.r*.3-ph*10;
        g.globalAlpha=(1-ph)*z.fade;
        g.beginPath();g.arc(bx,by,1.5+ph*2.5,0,TAU);g.stroke();
      }
    }
    g.restore();
  }
}
// Contact is membership in the union. Keep both material statuses when fire
// and poison overlap, but do not increment the shared terrain-damage clock
// twice in a frame. The original radius and interval stay unchanged.
export function touchPuddles(game,p,dt){
  let contact=null,fire=false,poison=false;
  for(const z of game.zones){
    if(z.kind!=="poison"||z.life<=0||Math.hypot(p.x-z.x,p.y-z.y)>=z.r+6)continue;
    contact??=z;
    if(z.fire)fire=true;else poison=true;
  }
  if(!contact)return;
  p.poisonT=(p.poisonT||0)+dt;
  if(p.poisonT>1.2){p.poisonT=0;game.hurt(p,1,contact);}
  if(fire)p.buff.burn=Math.max(p.buff.burn||0,.6);
  if(poison)p.buff.poison=.3;
}
export function puddleEnemyTick(game,z){
  for(const e of game.enemiesNear(z.x,z.y,z.r)){
    if(e.def.fly||(e.puddleCd??-Infinity)>game.time+1e-6)continue;
    e.puddleCd=game.time+1;game.hit(e,4,{noReact:true,noCrit:true});
  }
}
