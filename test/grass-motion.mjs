// Fixed-time simulation. No browser, assets or real timers needed.
import assert from "node:assert/strict";
import { GrassMotion, grassOpacity } from "../web/js/foliage.js";
import { BUSH, F } from "../web/js/terrain.js";
import { T } from "../web/js/data.js";

const near=(a,b)=>assert.ok(Math.abs(a-b)<1e-6, a+" != "+b);
for(const [tiles,alpha] of [[0,.18],[1,.18],[1.5,.25],[2,.4],[2.5,.7],[3,1]])
  near(grassOpacity(tiles*T),alpha);

for(const fps of [30,60,120]){
  const dt=1/fps, W=80, H=16, map={W,H,t:new Uint8Array(W*H).fill(BUSH)};
  const motion=new GrassMotion(map);
  const i=W*8+8, x=8.5*T, p={x:x-3*T,y:8.5*T}, ally={};
  const opacity=()=>motion.cells.get(i)?.alpha ?? 1;
  const step=(seconds,walking=false)=>{
    // Split partial frames to probe the same wall-clock instants at every FPS.
    for(let left=seconds;left>1e-8;left-=dt) motion.advance(p,Math.min(dt,left),walking);
  };
  motion.advance(p,0,false);
  near(opacity(),1);
  p.x=x;
  step(.09,true);
  assert(opacity()>.18 && opacity()<1);
  const partial=opacity();
  motion.advance(p,0,false);
  near(opacity(),partial);
  step(.09);
  near(opacity(),.18);
  p.x=x-3*T;
  step(.18);
  const recovering=opacity();
  assert(recovering>partial && recovering<1);
  step(.15);
  near(opacity(),1);
  step(dt);
  assert(!motion.cells.has(i));

  // Double back before a fade ends. Never restart at either endpoint.
  p.x=x-12;
  step(.08,true);
  const before=opacity();
  assert(motion.cells.get(i).lean>0 && motion.cells.get(i-1).lean<0);
  p.x=x-3*T;
  step(dt,true);
  assert(opacity()>before && opacity()<1);
  p.x=x-12;
  step(dt,true);
  const neighbour=motion.cells.get(i-1);
  map.t[i]=F;
  motion.advance(p,dt,false);
  assert(!motion.cells.has(i));
  assert.equal(motion.cells.get(i-1),neighbour);
  step(.35);
  assert(Math.abs(neighbour.lean)<.01 && neighbour.press<.01);

  near(motion.heroOpacity(p,false,0),1);
  near(motion.heroOpacity(p,true,.06),.74);
  near(motion.heroOpacity(ally,true,0),.48);
  near(motion.heroOpacity(p,false,0),.74);
  near(motion.heroOpacity(p,true,.06),.48);
  near(motion.heroOpacity(p,false,.12),1);

  // Move across many strip boundaries and then teleport. The transition set
  // must stay local even when the camera is in an uninterrupted field.
  let peak=0;
  for(let k=0;k<fps*9;k++){
    p.x+=200*dt;
    motion.advance(p,dt,true);
    peak=Math.max(peak,motion.cells.size);
  }
  assert(peak<=48);
  p.x=x;
  motion.advance(p,dt,false);
  assert(motion.cells.size<32 && !motion.leaves.length);
  for(const c of motion.cells.values()) assert(Math.abs(c.x-8)<=3);
  console.log({fps,peak,entryAt90ms:partial,recoveryAt180ms:recovering});
}
