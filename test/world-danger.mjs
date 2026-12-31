import assert from "node:assert/strict";
import {WORLD_DANGER,scaleWorldEnemy,worldEnemyHit,capWorldBakuHit} from "../web/js/world-balance.js";
globalThis.document={createElement:()=>({getContext:()=>({})})};
const {Game}=await import("../web/js/game.js");
const {ENEMIES}=await import("../web/js/data.js");
const {updateEnemy,spawnBossAdds}=await import("../web/js/enemies.js");
const order=[0,1,2,4,5,6,3];
for(const key of ["normal","elite","boss","pace"])
  for(let i=1;i<order.length;i++)assert(WORLD_DANGER[order[i]][key]>WORLD_DANGER[order[i-1]][key],key);
const g=new Game({opt:{world:true,pact:{hp:3,boss:1,dmg:1}},fx:{spawn(){},clearAll(){}}});
assert.deepEqual(g.pact,{});
for(const region of order){
  const boss={kind:"enemy",boss:true,hp:100},mob={kind:"enemy",hp:100,shieldMax:50};
  scaleWorldEnemy(boss,region);scaleWorldEnemy(mob,region);
  assert.equal(boss.hp,100*WORLD_DANGER[region].boss);assert.equal(mob.shieldHp,mob.hp*.5);
  assert.equal(g.scaleHurt(1,{src:boss}),worldEnemyHit(1,boss));
  assert.equal(g.scaleHurt(1,boss),worldEnemyHit(1,boss));
  assert.equal(g.scaleHurt(2,{groundHazard:true}),2);
}
const boss={type:"boss_baku",worldBoss:4,hp:1000,maxHp:1000};
assert.equal(capWorldBakuHit(boss,1e6),340);boss.hp=660;
assert.equal(capWorldBakuHit(boss,1e6),0);boss.phase=2;
assert.equal(capWorldBakuHit(boss,1e6),330);boss.hp=330;boss.phase=3;
assert.equal(capWorldBakuHit(boss,1e6),330);
// Also exercise the actual Game.hit path: a burst cannot skip the first sleep.
const hitBoss={...boss,phase:1,hp:1000,kind:"enemy",boss:true,def:ENEMIES.boss_baku,r:20,x:0,y:0};
g.text=()=>{};g.vfx=()=>{};
assert.equal(g.hit(hitBoss,1e6,{noCrit:true,noReact:true}),340);
assert.equal(hitBoss.hp,660);
assert.equal(g.hit(hitBoss,1e6,{noCrit:true,noReact:true}),0);
const other=new Game({opt:{map:"isle"},fx:{}});
assert.equal(other.scaleHurt(1,{kind:"enemy",region:3,boss:true}),1);
const make=()=>{
  const p={id:1,x:430,y:330,r:12,input:{},hp:999,shield:999,buff:{}};
  const e={id:2,kind:"enemy",def:ENEMIES.boss_baku,type:"boss_baku",boss:true,x:330,y:330,r:22,home:{x:330,y:330},aggro:1,region:3,pace:1.1,anim:0,t:0,st:"idle",cd:0,flash:0,hp:1000,maxHp:1000};
  let id=3;
  const a={map:{W:24,H:24,pxW:768,pxH:768,t:new Uint8Array(576),center:{x:330,y:330}},world:true,host:true,time:0,
    players:[p],alivePlayers:()=>[p],enemies:[e],bullets:[],timers:[],zones:[],hurt:()=>true,
    text(){},sound(){},vfx(){},line(){},
    after(dt,fn){this.timers.push({dt:this.time+dt,fn});},
    addZone(z){this.zones.push(z);return z;},
    mkBullet(_,b){return{...b};},
    spawnEnemy(type,x,y,elite){const q={id:id++,kind:"enemy",type,def:ENEMIES[type],hp:ENEMIES[type].hp,x,y,elite};this.enemies.push(q);return q;},
  };
  return [a,e,p];
};
const [a,e]=make();let sleeps=0,volley=[];
const tick=(dt=.05)=>{
  a.time+=dt;
  const next=a.timers.filter(t=>t.dt<=a.time);a.timers=a.timers.filter(t=>t.dt>a.time);for(const t of next)t.fn();
  const before=e.sleepT>0,previous=e.nextDream;
  updateEnemy(a,e,dt);
  if(!before&&e.sleepT>0)sleeps++;
  if(previous!==e.nextDream&&e.nextDream>0)volley.push(a.time);
  a.bullets.forEach(b=>b.life-=dt);
  a.bullets=a.bullets.filter(b=>b.life>0);
  assert(Number.isFinite(e.x)&&Number.isFinite(e.y));
};
let seed=782;const random=Math.random;Math.random=()=>((seed=Math.imul(1664525,seed)+1013904223>>>0)/4294967296);
try{
  for(let i=0;i<400;i++)tick();
  assert(volley.length>=1&&volley.every((t,i)=>!i||t-volley[i-1]>=8-1e-7),'world volley cooldown');
  assert(Math.hypot(e.x-330,e.y-330)>0.1,'drift moves');
  e.hp=650;tick();assert.equal(e.phase,2);assert(e.sleepT>0&&e.guardT>0);
  for(let i=0;i<240;i++)tick(); // timeout regenerates above 66%
  assert(e.hp>660&&e.phase===2&&!(e.sleepT>0));
  e.hp=650;for(let i=0;i<8;i++)tick();assert.equal(sleeps,1,'healing cannot re-arm a phase');
  e.hp=320;tick();assert.equal(e.phase,3);assert.equal(sleeps,2);
  for(const q of a.enemies)if(q.bakuId===e.id)q.dead=true;
  tick();assert(e.dazeT>0&&e.guardT===0,'destroyed dreams stun');
  e.hp=750;for(let i=0;i<180;i++)tick();
  e.hp=300;for(let i=0;i<40;i++)tick();assert.equal(sleeps,2,'last phase stays latched');
  const [fast,baku]=make();baku.hp=200;updateEnemy(fast,baku,.05);
  assert(baku.phase===2&&baku.sleepT===10);
  const [busy,boss]=make();
  for(let i=0;i<30;i++)busy.enemies.push({id:100+i,home:{},hp:1,dead:false});
  spawnBossAdds(busy,boss,Array(10).fill("slime"));spawnBossAdds(busy,boss,["slime"]);
  const adds=busy.enemies.filter(q=>q.bossAdd===boss.id);assert(adds.length===6&&adds.every(q=>q.region===3&&q.hp===q.def.hp*Math.sqrt(WORLD_DANGER[3].normal)));
}finally{Math.random=random}
console.log("PASS stable progression, nightmare isolation, integer source damage, phase latch/heal/cross-threshold, bounded summons; min volley spacing >=8s",volley);
