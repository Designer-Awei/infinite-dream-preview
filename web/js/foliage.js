// Painted at 2x for the battle camera. No per-frame path generation.
import { T } from "./data.js";
import { rng } from "./util.js";

const W = T+8, H = T+14, R = 68;
function canvas(w,h) {
  const c=document.createElement("canvas");
  c.width=w*2; c.height=h*2;
  return c;
}

function leaf(g,x,y,w,h,bend,light,mid,dark,shine) {
  const grad=g.createLinearGradient(x+bend,y-h,x,y);
  grad.addColorStop(0,light);
  grad.addColorStop(.56,mid);
  grad.addColorStop(1,dark);
  g.fillStyle=grad;
  g.beginPath();
  g.moveTo(x,y);
  g.bezierCurveTo(x-w,y-h*.19,x-w*.64+bend*.4,y-h*.8,x+bend,y-h);
  g.bezierCurveTo(x+w*.92+bend*.7,y-h*.72,x+w*.7,y-h*.2,x,y);
  g.fill();
  if(shine) {
    g.beginPath();
    g.moveTo(x,y-2);
    g.quadraticCurveTo(x-2,y-h*.68,x+bend,y-h);
    g.quadraticCurveTo(x-w*.82+bend*.38,y-h*.62,x,y-2);
    g.fillStyle="#f6fff123"; g.fill();
  }
}

export function growGrass(th,variant,mask) {
  const c=canvas(W,H), g=c.getContext("2d"), r=rng(variant*1399+97);
  g.scale(2,2);
  const l=mask&1, right=mask&2, back=mask&4, front=mask&8;
  const [base,low,mid,high,tip]=th.grass || [th.ink,th.bushLo,th.bush,th.bushHi,th.gHi];
  const bed=g.createLinearGradient(0,9,0,42);
  bed.addColorStop(0,mid);
  bed.addColorStop(.54,low);
  bed.addColorStop(1,front?mid:base);
  g.fillStyle=bed;
  g.beginPath(); g.roundRect(l?3:5,back?11:13,30+(l?2:0)+(right?2:0),front?30:26,4); g.fill();
  // Stagger the clumps. Each crown has a broad lit face and a deep blue-green stem.
  for(let row=0;row<4;row++) {
    const last=row===3 && !front;
    const n=last ? 4 : 5;
    for(let j=0;j<n;j++){
      const outer=j===0 || j===n-1;
      const x=7+j*26/(n-1)+r.range(-1.3,1.3);
      const y=20+row*7+r.range(-1.5,1.5);
      const h=last?r.range(9,15):r.range(12,18);
      const w=last?r.range(3,5):r.range(5,8);
      const bend=outer?(j===0?-1:1)*r.range(0,4):r.range(-7,7);
      const bright=r.chance(row===0 && !back ? .64 : .24);
      leaf(g,x,y,w,h,bend,last?(bright?high:mid):bright?tip:high,last?low:mid,last?base:low,r.chance(.4));
    }
  }
  return c;
}

// Use one reusable cutout instead of dimming entire tiles. The same radial falloff
// is sampled in world space by all nearby sprites, preserving the depth sort.
let stamp, scratch;
function buildMask() {
  stamp=canvas(R*2,R*2);
  const g=stamp.getContext("2d"), d=R*2;
  const grad=g.createRadialGradient(d,d,0,d,d,d);
  grad.addColorStop(0,"rgba(0,0,0,.94)");
  grad.addColorStop(.47,"rgba(0,0,0,.86)");
  grad.addColorStop(.76,"rgba(0,0,0,.52)");
  grad.addColorStop(1,"rgba(0,0,0,0)");
  g.fillStyle=grad; g.fillRect(0,0,d*2,d*2);
  scratch=canvas(W,H).getContext("2d");
}
export function drawGrass(g,sprite,x,y,viewer,time) {
  const dx=viewer ? viewer.x-x : Infinity, dy=viewer ? viewer.y-y-9 : Infinity;
  if(dx<=-R || dx>=W+R || dy<=-R || dy>=H+R) {
    g.drawImage(sprite,x,y,W,H);
    return;
  }
  if(!stamp) buildMask();
  scratch.globalCompositeOperation="copy";
  const d=Math.hypot(dx-W/2,dy-H/2);
  // Let the tips part underfoot while the root stays fixed.
  const sway=Math.max(0,1-d/58)*((W/2-dx)*.12 + (viewer.moving ? Math.sin(time*18+x+y)*1.6 : 0));
  scratch.setTransform(1,0,-sway/H,1,sway*2,0);
  scratch.drawImage(sprite,0,0);
  scratch.resetTransform();
  scratch.globalCompositeOperation="destination-out";
  scratch.drawImage(stamp,Math.round((dx-R)*2),Math.round((dy-R)*2));
  g.drawImage(scratch.canvas,x,y,W,H);
}

// Touch only local foliage. Remote movement must never give away a hidden opponent.
export function rustle(g,viewer,time,palette) {
  if (!viewer.moving || viewer.dead || viewer.downed) return;
  g.save();
  for (let j=0;j<4;j++) {
    const u=(time*1.65+j*.25)%1, dir=j%2 ? 1 : -1;
    const x=viewer.x+dir*(9+u*16), y=viewer.y-5-23*Math.sin(u*3.14)+u*9;
    g.globalAlpha=Math.sin(u*3.14)*.9;
    g.fillStyle=palette[3+j%2];
    g.beginPath();
    g.ellipse(x,y,3.5,1.5,u*6+dir,0,Math.PI*2);
    g.fill();
  }
  g.restore();
}
