import assert from "node:assert/strict";
import {performance} from "node:perf_hooks";
import {EnemyGrid,liveCandidates,createEnemyGrid} from "../web/js/enemy-grid.js";
globalThis.document={createElement:()=>({getContext:()=>({})})};
const {Game}=await import("../web/js/game.js");
const {setNid,dist,dist2,R,rng:gameRng}=await import("../web/js/util.js");
const {CHARS}=await import("../web/js/data.js");
const {BUSH,WALL,CRATE,BARREL,los,tileAt}=await import("../web/js/map.js");
const rng=seed=>()=>((seed=Math.imul(seed,1664525)+1013904223>>>0)/4294967296);
const sorted=(list,x,y,r,shot=false)=>list.filter(e=>dist2(x,y,e.x,e.y-(shot?e.r:0))<=(r+e.r)**2).map(e=>e.id);
for(const n of [50,80,120,200]){
 const random=rng(711+n);
 let list=Array.from({length:n},(_,id)=>({id,x:random()*1400-50,y:random()*1000-50,r:4+random()*40}));
 for(let frame=0;frame<20;frame++){
  for(const e of list){e.x+=(random()-.5)*76;e.y+=(random()-.5)*76}
  const grid=new EnemyGrid(list);
  for(let k=0;k<100;k++){
   const x=random()*1500-100,y=random()*1100-100,r=random()*160,shot=k%2===0;
   assert.deepEqual(sorted(grid.query(x,y,r,shot),x,y,r,shot),sorted(list,x,y,r,shot));
   assert.deepEqual(grid.query(x,y,r,false,false).filter(e=>dist2(x,y,e.x,e.y)<r*r).map(e=>e.id),list.filter(e=>dist2(x,y,e.x,e.y)<r*r).map(e=>e.id));
   if(k===10){
    const l=liveCandidates(list,grid.query(x,y,r,shot));let ids=[];
    for(const e of l){ids.push(e.id);if(ids.length===1)list.push({id:n+frame,x,y,r:18});}
    if(ids.length)assert(ids.includes(n+frame),'append during same live attack');
   }
  }
 }
}
// Compare old lock-on sorting path against new single-pass, including sticky
// target and ties, hidden/spawn/dead, walls, bushes and PvP.
function legacy(g,p){
 const range=CHARS[p.cid].atk.range*p.st.range, cand=[];
 for(const e of g.enemies){
  if(e.spawnT>0||e.hidden||e.dead)continue;
  const d=dist(p.x,p.y,e.x,e.y);if(d>range+e.r)continue;
  if(tileAt(g.map,e.x,e.y)===BUSH&&d>80)continue;
  cand.push({e,d:d*(los(g.map,p.x,p.y-10,e.x,e.y-8)?1:1.8)});
 }
 if(g.pvp)for(const o of g.players){
  if(o===p||o.dead||o.downed)continue;
  const d=dist(p.x,p.y,o.x,o.y);if(d>range)continue;
  if(tileAt(g.map,o.x,o.y)===BUSH&&d>70)continue;
  cand.push({e:o,d:d*(los(g.map,p.x,p.y-10,o.x,o.y-10)?1:1.8)});
 }
 if(!cand.length)return null;
 cand.sort((a,b)=>a.d-b.d);const cur=cand.find(c=>c.e===p.target);
 return cur&&cur.d<cand[0].d*1.5?cur.e:cand[0].e;
}
const make=(mode='solo',pvp=false)=>{
 const g=new Game({mode,pvp,seed:17,fx:{spawn(){return{}},clearAll(){},update(){}}}),p=g.addPlayer({id:1000,cid:'qwen',local:true,kit:{tal:{},eq:{},cards:[]}});
 g.map={W:64,H:48,pxW:2048,pxH:1536,t:new Uint8Array(64*48),mud:new Uint8Array(64*48),crates:{},center:{x:1000,y:700}};
 p.x=700;p.y=700;p.invuln=1000;g.phase='fight';g.room={boss:null,waves:[[],[]]};g.wave=0;
 return[g,p];
};
for(const pvp of [false,true]){
 const roll=rng(149);
 const [g,p]=make('host',pvp);
 if(pvp)for(let i=0;i<3;i++){let q=g.addPlayer({id:1001+i,cid:'gpt'});q.x=780+i*15;q.y=690;}
 for(let i=0;i<200;i++)g.enemies.push({id:i,x:700+(roll()-.5)*800,y:700+(roll()-.5)*800,r:8+roll()*40,hidden:i%13===0,spawnT:i%11===0?1:0,dead:i%17===0});
 for(let i=0;i<80;i++)g.map.t[Math.floor(roll()*g.map.t.length)]=i%2?WALL:BUSH;
 for(let k=0;k<400;k++){
  p.x=700+(roll()-.5)*350;p.y=700+(roll()-.5)*350;
  p.target=[...g.enemies,...g.players][Math.floor(roll()*(g.enemies.length+g.players.length))];
  assert.equal(g.findTarget(p),legacy(g,p));
 }
 // Exact tie selects the first enemy; an equal-range sticky target is retained.
 p.x=p.y=700;g.map.t.fill(0);g.enemies=[{id:1,x:720,y:700,r:10,spawnT:0},{id:2,x:680,y:700,r:10,spawnT:0}];
 p.target=null;assert.equal(g.findTarget(p),g.enemies[0]);p.target=g.enemies[1];assert.equal(g.findTarget(p),g.enemies[1]);
}
// Actual Game projectile loop versus full-array reference, with same seed,
// same IDs and movement before each pass. Compare every frame (not only totals).
const originalRandom=Math.random;
function simulate(n,indexed,mode){
 const roll=rng(233+n);Math.random=roll;Object.assign(R,gameRng(313+n));setNid(1);
 const [g,p]=make(mode);p.cards.kill_boom=1;p.cards.element_spread=1;
 for(let i=0;i<n;i++){
  const e=g.spawnEnemy(i%3?'slime':'slime_blue',300+roll()*1400,200+roll()*1000,i%11===0,0);
  e.hp=e.maxHp=i%5===0?12:180;e.hidden=i%19===0;e.spawnT=i%17===0?.05:0;
  if(i%11===0)e.affix="split";
 }
 for(const [x,y,t] of [[26,22,CRATE],[25,22,BARREL],[23,19,WALL]]){const i=y*g.map.W+x;g.map.t[i]=t;if(t!==WALL)g.map.crates[i]={hp:t===BARREL?12:30,flash:0,dead:false};}
 const snapshots=[];
 let candidates=0,queries=0;const orig=g.enemyCandidates;
 g.enemyCandidates=function(...args){const v=orig.call(this,...args);if(Array.isArray(v)){candidates+=v.length;queries++;}return v;};
 const bullet=(e,i)=>{
  const b=g.mkBullet(p,{x:e.x-15,y:e.y-e.r,a:0,spd:300,r:6,dmg:i%4?10:25,elem:i%2?'water':'dragon',kind:i%6===0?'qwen':i%5===0?'gpt':'deepseek',life:1.1,pierce:i%7===0?1:0,bounce:i%7===1?1:0,splash:i%5===0?32:0,splashDmg:7,h:16});
  if(mode==='client')b.pred=true;
  return b;
 };
 for(let frame=0;frame<32;frame++){
  g.time+=1/30;
  for(const e of g.enemies){e.x+=Math.sin((frame+e.id)*.4);e.y+=Math.cos(frame+e.id);e.spawnT-=1/30;}
  if(frame%4===0)for(let i=0;i<72;i++){const e=g.enemies[Math.floor(roll()*g.enemies.length)];if(e)g.bullets.push(bullet(e,i));}
  if(frame%4===0){const e=g.enemies.find(e=>!e.dead);if(e){const b=g.mkBullet(p,{x:e.x-30,y:e.y-e.r,a:0,spd:400,r:12,dmg:20,kind:'pet_dragon',elem:'dragon',life:1,big:true});g.bullets.push(b);}}
  if(indexed)g.updateBullets(1/30);else g.stepBullets(1/30);
  assert.equal(g._enemyGrid,undefined);
  snapshots.push(JSON.stringify({en:g.enemies.map(e=>[e.id,e.x,e.y,e.r,e.hp,e.dead,e.kbx,e.kby,e.marks,e.tide,e.spawnT,e.hidden]),bul:g.bullets.map(b=>[b.id,b.x,b.y,b.vx,b.vy,b.life,b.back,[...b.hits],b.pierce,b.bounce,b.travel]),p:[p.hp,p.shield,p.ult,p.kills],stats:g.runStats,props:g.map.crates,fx:g.floaters,ev:g.events,timers:g.timers.length,pickups:g.pickups}));
  g.enemies=g.enemies.filter(e=>!e.dead);
 }
 return {snapshots,candidates,queries};
}
try{
 for(const n of [50,80,120,200])for(const mode of ['solo','client']){
  const base=simulate(n,false,mode),next=simulate(n,true,mode);
  for(let f=0;f<base.snapshots.length;f++)if(base.snapshots[f]!==next.snapshots[f]){
   const a=JSON.parse(base.snapshots[f]),b=JSON.parse(next.snapshots[f]);
   for(const k in a)if(JSON.stringify(a[k])!==JSON.stringify(b[k])){
    const aa=Array.isArray(a[k])?a[k]:[a[k]],bb=Array.isArray(b[k])?b[k]:[b[k]],i=aa.findIndex((v,j)=>JSON.stringify(v)!==JSON.stringify(bb[j]));
    console.error('first diff',n,mode,f,k,i,JSON.stringify(aa[i]).slice(0,600),JSON.stringify(bb[i]).slice(0,600));
   }throw Error('simulation diff');
  }
  console.log('PASS identical',n,mode,'queries',next.queries,'candidate checks',base.candidates,'→',next.candidates);
 }
}finally{Math.random=originalRandom}
// Include build cost. 100 projectile tests per pass, all exact checks,
// deterministic dense+spread layout, 500 passes repeated five times.
for(const [w,h] of [[1000,700],[500,300]])for(const n of [50,80,120,200]){
 const rnd=rng(17),list=Array.from({length:n},(_,id)=>({id,x:rnd()*w,y:rnd()*h,r:6+rnd()*13})),shots=Array.from({length:100},()=>[rnd()*w,rnd()*h,4+rnd()*7]);
 const bench=indexed=>{let hits=0,checks=0;const t=performance.now();for(let frame=0;frame<500;frame++){
  const grid=indexed?createEnemyGrid(list):null;
  for(const [x,y,r] of shots){const rows=grid?grid.query(x,y,r,true):list;checks+=rows.length;
   for(const e of rows)if(dist2(x,y,e.x,e.y-e.r)<=(r+e.r)**2){hits+=e.id;break;}
  }
 }return{ms:performance.now()-t,hits,checks};};
 bench(false);bench(true);const a=[],b=[];for(let k=0;k<5;k++){a.push(bench(false));b.push(bench(true));}
 assert.equal(a[0].hits,b[0].hits);
 const med=x=>x.map(r=>r.ms).sort((a,b)=>a-b)[2];
 console.log(JSON.stringify({w,h,n,checks:[a[0].checks,b[0].checks],ms:[med(a),med(b)]}));
}
