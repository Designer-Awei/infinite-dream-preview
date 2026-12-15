// No real profile, network, rendering or changes to Game's simulation code.
import assert from "node:assert/strict";
import * as T from "../web/vendor/three.module.min.js";
import {WORLD_STEP,makeWorldClock} from "../web/js/dream/world-clock.js";

globalThis.window=globalThis;
globalThis.document={createElement:()=>({getContext:()=>({})}),querySelector:()=>null};
globalThis.localStorage={getItem:()=>null,setItem:()=>{}};
globalThis.Image=class {};
const {Game}=await import("../web/js/game.js");
const {BIOMES}=await import("../web/js/world.js");
const {outOfBounds,pennantAnchor}=await import("../web/js/dream/meadow.js");
const {critterGeometry,supports}=await import("../web/js/dream/critters.js");
const {magicProp}=await import("../web/js/dream/spells.js");
const {prop}=await import("../web/js/dream/village.js");
const {resident}=await import("../web/js/dream/residents.js");
const {worldMaterials}=await import("../web/js/dream/scenery.js");
const {makeLand}=await import("../web/js/dream/meadow-land.js");
const close=(a,b,tol=1e-7)=>assert(Math.abs(a-b)<tol,a+" != "+b);

// Actual quantized RAF deltas from the M4: village, walking and battle.
// Every refresh should advance one tick, even after a fractional carry.
const traces=[
  [16.6,16.7,16.7,16.7,16.6,16.7,16.7,16.6,16.7,16.7,16.6,16.7,16.7],
  [16.7,16.7,16.6,16.8,16.6,16.7,16.6,16.6],
  [16.6,16.7,16.7,16.7,16.5,16.8,16.6,16.7]
];
for(const residue of [0,.0001,.008,.0164,.0166]){
  const timer=makeWorldClock();
  timer.budget(residue,false);
  for(const ms of traces.flat())assert.equal(timer.budget(ms*.001,false),1);
}
for(const hz of [10,20,30,59.94,60,60.1,90,120,144]){
  const timer=makeWorldClock();
  let last=0,ticks=0;
  for(let i=1;i<=36000;i++){
    const now=Math.round(i*10000/hz)/10000;
    const count=timer.budget(now-last,false);
    assert(count>=0&&count<=9);
    if(hz===60)assert.equal(count,1);
    ticks+=count;last=now;
    assert(Math.abs(ticks*WORLD_STEP-now)<=WORLD_STEP+.00101,"accumulated time drift at "+hz);
  }
  assert.equal(timer.budget(3,true),0);
  assert.equal(timer.budget(4,false),1);
}
console.log("PASS: M4 frame traces and 9 refresh rates x 36000 frames; no accumulated drift.");

function exercise(hz){
  const fx={clearAll(){},spawn(){return {};},update(){}};
  const game=new Game({mode:"solo",fx,opt:{world:true},seed:77});
  const me=game.addPlayer({id:1,cid:"deepseek",local:true});
  game.startRun();
  const timer=makeWorldClock(),startX=me.x;
  let ticks=0,cast=0,dialogs=0,blocked=false;
  const audio=game.sound.bind(game);
  game.sound=(name,...rest)=>{if(name==="skill")cast++;audio(name,...rest);};
  const step=(frame)=>{
    const n=timer.budget(frame,blocked);
    const advanced=timer.advance(game,fx,n,()=>blocked);
    ticks+=n;
    return advanced;
  };
  const runSecond=()=>{for(let i=0;i<hz;i++)step(1/hz);};
  me.input.mx=1;me.input.skill=true;me.buff.burn=3;
  runSecond();
  assert.equal(ticks,60);
  close(me.x-startX,112);close(me.skillCd,6+1/60);close(game.time,1);
  assert.equal(cast,1);
  assert.equal(game.runStats.hurt,2);assert.equal(me.shield,3);
  assert.equal(me.input.skill,false);
  const x=me.x,cd=me.skillCd;
  blocked=true;
  for(let j=0;j<8;j++)close(step(1),0);
  close(me.x,x);close(me.skillCd,cd);
  blocked=false;
  close(step(3),WORLD_STEP);
  close(me.x-x,112/60);close(cd-me.skillCd,WORLD_STEP);
  // A normal, unpaused stall is capped, and the next frame has no debt.
  close(step(.5),.15);close(step(1/60),WORLD_STEP);
  me.input.mx=0;
  const c=game.map.chests.find(c=>c.id===46971);
  assert(c&&!c.gold);
  me.x=c.x;me.y=c.y;
  runSecond();runSecond();
  assert.deepEqual([...game.ws.opened],[c.id]);
  assert.equal(game.ws.chestsNow,1);
  assert.equal(game.ws.mats[0],2);
  assert.equal(game.ws.gems,20);
  assert.equal(cast,1);
  // If a dialog opens in tick one, do not run ticks 2..9 behind it.
  me.x=game.map.home.quest.x;me.y=game.map.home.quest.y;
  game.onUi=key=>{if(key==="worldQuest"){dialogs++;blocked=true;}};
  me.input.press=true;
  close(step(.15),WORLD_STEP);
  assert.equal(dialogs,1);close(step(.15),0);
  blocked=false;close(step(.15),WORLD_STEP);assert.equal(dialogs,1);
  assert.equal(outOfBounds(game,me),"");
  const mount={...me,mounted:true};
  assert(outOfBounds(game,mount));
  const old=game.enemies;
  game.enemies=[{...me,type:"boss_eye",worldBoss:true}];
  assert(outOfBounds(game,me));game.enemies=old;
  console.log(hz+" Hz: 112 px/s; one skill; cooldown "+cd.toFixed(4)+" s; burn 2; paused 0; one chest / 2 mats / 20 gems.");
  return game;
}
const game=[10,20,60,120].map(exercise).at(-1);
const flag=Object.freeze({x:3952,y:5876});
assert.deepEqual(pennantAnchor(flag,game.map.chests),{x:3979,y:5861});
assert.equal(pennantAnchor(flag,[]),flag);
function valid(name,geometry){
  const attrs=geometry.attributes;
  assert(attrs.position.count>0,name);
  for(const attr of Object.values(attrs)){
    assert(attr.array.every(Number.isFinite),name+" non-finite vertex");
    assert.equal(attr.count,attrs.position.count,name);
  }
  assert(geometry.index.count>0&&geometry.index.count%3===0,name);
  assert(geometry.index.array.every(i=>i<attrs.position.count),name);
  geometry.computeBoundingSphere();
  assert(geometry.boundingSphere.radius>0,name);
}
for(const type of new Set([...BIOMES[0].pool,...BIOMES[0].elite])){
  assert(supports({type}),type);
  const {geo,height}=critterGeometry(T,type);
  valid(type,geo);assert(height>0);geo.dispose();
}
for(const id of ["crest","whale","coin","heal"]){
  const g=magicProp(id).geometry(T);valid(id,g);g.dispose();
}
for(const id of ["farm","board","flag","shop","chest","chest-open-gold","node","crate","barrel","plot","pier","lit","portal"]){
  const g=prop(id,game.map).geometry(T);valid(id,g);g.dispose();
}
for(const id of ["quest","steward","trader"]){
  const a=resident(T,id,.39);valid(id,a.skin.geometry);
  for(let i=0;i<30;i++){
    a.pose(i/30,{clip:"wave",age:i/30});
    a.root.updateMatrixWorld(true);a.skeleton.update();
    assert(a.skeleton.boneMatrices.every(Number.isFinite),id+" invalid pose");
  }
  a.dispose();
}
const scene=new T.Scene(),materials=worldMaterials(T),land=makeLand(T,scene,game.map,materials);
const camera=new T.PerspectiveCamera(47,16/9,.65,2020),frustum=new T.Frustum();
for(const [x,y] of [[3408,6030],[3952,5876],[4070,5876],[3472,6306],[3408,6030]]){
  camera.position.set(x,87,y+216);camera.lookAt(x,27,y);camera.updateMatrixWorld();
  frustum.setFromProjectionMatrix(new T.Matrix4().multiplyMatrices(camera.projectionMatrix,camera.matrixWorldInverse));
  land.update(camera,{x,y},frustum);
  assert(scene.children.length<=2+25+9*4,"streamed patch leak");
  for(const child of scene.children)if(child.visible)valid("patch",child.geometry);
}
land.dispose();materials.dispose();
assert.equal(scene.children.length,0);
console.log("PASS: prairie creatures, station skeletons, props, world-clock, bounds and streamed terrain.");
