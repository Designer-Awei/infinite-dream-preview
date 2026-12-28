// Painted at 2x for the battle camera. No per-frame path generation.
import { T } from "./data.js";
import { BUSH } from "./terrain.js";
import { rng } from "./util.js";

const W = T+8, H = T+14, R = 3*T;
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

// A tile has one target opacity across its entire sprite, including overhangs.
// Interpolate between half-tile knots; the radius never clips individual pixels.
export function grassOpacity(d) {
  if(d<=T) return .18;
  if(d<1.5*T) return .18+.07*(d/T-1)*2;
  if(d<2*T) return .25+.15*(d/T-1.5)*2;
  if(d<3*T) return .4+.6*(d/T-2);
  return 1;
}

// Decay the remaining distance, with a small offset so recovery finishes in
// finite time. A full .82 change takes the given duration, regardless of FPS.
const decay = Math.log(1+.82/.04);
function approach(value,target,enter,leave) {
  const delta=target-value;
  const step=(Math.abs(delta)+.04)*(delta<0 ? enter : leave);
  return delta<0 ? Math.max(target,value-step) : Math.min(target,value+step);
}

// Kept outside the strip cache so a neighbouring burn or camera pan doesn't
// restart the fade. Only cells near the player or still recovering have state.
export class GrassMotion {
  constructor(map) {
    this.map=map;
    this.cells=new Map();
    this.rows=new Uint32Array(map.H); // one bit per 8-tile strip, world width 256
    this.heroes=new WeakMap();
    this.leaves=[];
    this.travel=0;
    this.sequence=0;
  }
  advance(viewer,dt,walking) {
    const {W:width,H:height,t}=this.map;
    const dx=viewer ? viewer.x-this.x : 0, dy=viewer ? viewer.y-this.y : 0;
    const jump=this.viewer!==viewer || dx*dx+dy*dy>R*R;
    if(jump){
      this.cells.clear();
      this.heroes=new WeakMap();
      this.leaves.length=0;
      this.travel=0;
    }
    this.viewer=viewer;
    this.x=viewer?.x;
    this.y=viewer?.y;
    const enter=1-Math.exp(-decay*dt/.18), leave=1-Math.exp(-decay*dt/.33);
    const bend=1-Math.exp(-dt*24);
    if(viewer){
      const cx=Math.floor(viewer.x/T), cy=Math.floor(viewer.y/T);
      for(let y=Math.max(0,cy-3);y<=Math.min(height-1,cy+3);y++)
        for(let x=Math.max(0,cx-3);x<=Math.min(width-1,cx+3);x++){
          const i=y*width+x;
          if(t[i]!==BUSH) continue;
          const u=(x+.5)*T-viewer.x,v=(y+.5)*T-viewer.y;
          const d2=u*u+v*v;
          if(d2>=R*R) continue;
          const d=Math.sqrt(d2),target=grassOpacity(d);
          let cell=this.cells.get(i);
          if(!cell){
            cell={x,y,alpha:jump ? target : 1,lean:0,press:0};
            this.cells.set(i,cell);
          }
          cell.target=target;
          // The crown yields away from the feet. The base remains planted.
          const contact=walking ? Math.max(0,1-d/(1.35*T)) : 0;
          cell.push=u*.32*contact;
          cell.down=4*contact;
        }
    }
    this.rows.fill(0);
    for(const [i,c] of this.cells){
      if(t[i]!==BUSH){this.cells.delete(i);continue}
      c.alpha=approach(c.alpha,c.target,enter,leave);
      c.lean+=(c.push-c.lean)*bend;
      c.press+=(c.down-c.press)*bend;
      if(c.alpha===1 && c.target===1){this.cells.delete(i);continue}
      this.rows[c.y]|=1<<(c.x>>3);
      // Unless touched again next frame, return to rest.
      c.target=1; c.push=c.down=0;
    }
    for(let j=this.leaves.length-1;j>=0;j--){
      if((this.leaves[j].age+=dt)>=.35) this.leaves.splice(j,1);
    }
    if(!jump && walking && dt>0) this.travel+=Math.hypot(dx,dy);
    else if(!walking) this.travel=0;
  }
  heroOpacity(p,hidden,dt) {
    const target=hidden ? 1 : 0;
    const old=this.heroes.get(p) ?? target;
    const u=hidden ? Math.min(1,old+dt/.12) : Math.max(0,old-dt/.12);
    this.heroes.set(p,u);
    return 1-.52*u*u*(3-2*u);
  }
  // Detached leaves finish their short arcs even when the player steps out.
  rustle(g,palette) {
    if(!palette) this.travel=0;
    if(this.travel>=10){
      this.travel%=10;
      const n=this.sequence++, dir=n%2 ? 1 : -1;
      this.leaves.push({x:this.x+dir*6,y:this.y-6,dir,age:0,color:palette[3+n%2]});
    }
    if(!this.leaves.length) return;
    g.save();
    for(const leaf of this.leaves){
      const u=leaf.age/.35, arc=Math.sin(u*Math.PI);
      g.globalAlpha=arc*.9;
      g.fillStyle=leaf.color;
      g.beginPath();
      g.ellipse(leaf.x+leaf.dir*u*22,leaf.y-arc*19+u*7,3.5,1.5,u*5+leaf.dir,0,Math.PI*2);
      g.fill();
    }
    g.restore();
  }
}

function drawGrass(g,sprite,x,y,cell) {
  if(!cell){g.drawImage(sprite,x,y,W,H);return}
  const alpha=g.globalAlpha;
  g.globalAlpha=alpha*cell.alpha;
  if(cell.press>.08 || Math.abs(cell.lean)>.08){
    g.save();
    g.translate(x,y+H);
    g.transform(1,0,-cell.lean/H,1-cell.press/H,0,0);
    g.drawImage(sprite,0,-H,W,H);
    g.restore();
  } else g.drawImage(sprite,x,y,W,H);
  g.globalAlpha=alpha;
}

// Recovering strips keep drawing individual cells until their last fade ends.
export function drawGrassRow(g,row,motion) {
  const {x,y,cells,index}=row, n=cells.length;
  const active=motion.rows[y/T] & (1<<(x/T>>3));
  if(n>=4 && !active){
    const w=n*T+8;
    if(!row.image){
      row.image=canvas(w,H);
      const ctx=row.image.getContext("2d");
      for(let j=0;j<n;j++)ctx.drawImage(cells[j],j*T*2,0);
    }
    g.drawImage(row.image,x-4,y-12,w,H);
    return;
  }
  for(let j=0;j<n;j++)drawGrass(g,cells[j],x+j*T-4,y-12,active && motion.cells.get(index+j));
}
