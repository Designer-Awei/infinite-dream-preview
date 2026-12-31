import assert from 'node:assert/strict';
import {performance} from 'node:perf_hooks';
import {petPropEntries,petCircleBounds,petFireBounds,inFire} from '../web/js/petcombat.js';
import {T} from '../web/js/data.js';
import {rng} from '../web/js/util.js';
import {CRATE,BARREL,WALL,BUSH,los} from '../web/js/map.js';
// The world generator needs only the creation of an unused skin staging
// canvas during module setup. Neither candidate nor reference renders here.
globalThis.document={createElement:()=>({getContext:()=>({})})};
globalThis.window={};
const {buildWorld}=await import('../web/js/world.js');
const R=rng(123456);
const world=buildWorld(20261122);
function hits(map,entries,contains){
  const out=[];
  for(const [key,c] of entries){if(c.dead)continue;const i=Number(key),x=(i%map.W)*T+T/2,y=Math.floor(i/map.W)*T+T/2;
    if(contains(x,y))out.push(i);}
  return out;
}
function fixture(W,H,density=.1){const map={W,H,crates:{},t:new Uint8Array(W*H)};
  for(let n=W*H-1;n>=0;n--)if(R()<density){map.crates[n]={hp:R()<.5?30:12,dead:R()<.2};map.t[n]=R()<.5?CRATE:BARREL;}
  return map;
}
const maps=[world,fixture(256,256,.025),fixture(30,19,.05)];
let cases=0,hitCount=0;
for(const map of maps){
  // Random broad phase includes exact boundary positions, map edges, dead crates,
  // LOS-shortened breath, projected sprite height, and circular intersections.
  for(let n=0;n<1400;n++){
    const x=R.range(-100,map.W*T+100),y=R.range(-100,map.H*T+100),r=R.range(5,200);
    const f={x,y,a:R.range(-Math.PI,Math.PI),length:320,width:64,visibleLength:R.range(8,320)},h=R.range(-30,90),b=petFireBounds(f,h);
    const tests=[
      [petCircleBounds(x,y,r), (a,b)=>Math.hypot(a-x,b-y)<=r],
      [petCircleBounds(x,y,r), (a,b)=>Math.hypot(a-x,b-y)<r&&los(map,x,y,a,b)],
      [b,(a,b)=>inFire(f,a,b-h,12)],
      [petCircleBounds(x,y,38),(a,b)=>Math.hypot(a-x,b-y)<38&&Math.hypot(a-x+12,b-y-33)<=186]
    ];
    for(const [box,contains] of tests){const ref=hits(map,Object.entries(map.crates),contains),actual=hits(map,petPropEntries(map,...box),contains);assert.deepEqual(actual,ref);cases++;hitCount+=ref.length;}
  }
}
// Exact inclusive circle cutoff and touching negative/outside world boundaries.
const exact=fixture(256,256,0);
for(const i of [0,1,2,256,257,258,65534,65535])exact.crates[i]={hp:10};
for(const [x,y,r] of [[16,16,32],[16,16,Math.hypot(32,32)],[16,16,64],[8176,8176,32],[-16,16,32],[8192+16,8176,32]]){
 const p=(a,b)=>Math.hypot(a-x,b-y)<=r;assert.deepEqual(hits(exact,petPropEntries(exact,...petCircleBounds(x,y,r)),p),hits(exact,Object.entries(exact.crates),p));cases++;
}
// Snapshot order and identity: a barrel may mark the next crate dead as it
// detonates, which must not turn into a second damage/loot/FX call.
const mutation=fixture(256,256,0);
mutation.crates[258]={hp:12};mutation.crates[257]={hp:12};mutation.crates[259]={hp:12};
function mutatingRun(get){let seq=[];for(const [k,c]of get(mutation,30,30,150,80)){if(c.dead)continue;const i=Number(k);seq.push(i);c.dead=true;if(i===257)mutation.crates[258].dead=true;}return seq;}
const ref=mutatingRun(m=>Object.entries(m.crates));for(const c of Object.values(mutation.crates))c.dead=false;
assert.deepEqual(ref,[257,259]);assert.deepEqual(mutatingRun(petPropEntries),ref);
const Q=Array.from({length:600},(_,i)=>{const x=R.range(0,world.W*T),y=R.range(0,world.H*T),f={x,y,a:R.range(-Math.PI,Math.PI),length:320,width:64},h=44,r=[52,136,186][i%3];return i%4===3?[petFireBounds(f,h),(a,b)=>inFire(f,a,b-h,12)]:[petCircleBounds(x,y,r),(a,b)=>Math.hypot(a-x,b-y)<r];});
let sink=0;function time(get){const s=performance.now();for(let rep=0;rep<15;rep++)for(const [box,p] of Q)sink+=hits(world,get(world,...box),p).length;return performance.now()-s;}
const old=m=>Object.entries(m.crates);time(old);time(petPropEntries);
const med=a=>a.sort((a,b)=>a-b)[Math.floor(a.length/2)],before=[],after=[];
for(let i=0;i<5;i++){if(i%2){after.push(time(petPropEntries));before.push(time(old));}else{before.push(time(old));after.push(time(petPropEntries));}}
console.log(JSON.stringify({cases,hitCount,chainOrder:ref,worldCrates:Object.keys(world.crates).length,samplesPerBatch:Q.length*15,beforeMs:+med(before).toFixed(2),afterMs:+med(after).toFixed(2),speedup:+(med(before)/med(after)).toFixed(2),sink}));

// Full skill routes with the real Game damageTile()/explodeAt()/damageWall()
// implementation. Force the reference module's two call sites to enumerate
// every prop, without changing the rest of the live simulation or geometry.
const {readFile}=await import('node:fs/promises');
const sourceURL=new URL('../web/js/pets.js',import.meta.url);
let reference=await readFile(sourceURL,'utf8');
const swaps=[
 ['(box?petPropEntries(game.map,...box):Object.entries(game.map.crates))','Object.entries(game.map.crates)'],
 ['petPropEntries(game.map,...petCircleBounds(bounds.x,bounds.y,bounds.r))','Object.entries(game.map.crates)']
];
for(const [a,b] of swaps){assert(reference.includes(a),'reference must override the actual call site');reference=reference.replace(a,b);}
reference=reference.replace(/from (['"])(\.\/[^'"]+)\1/g,(_s,q,p)=>'from '+q+new URL(p,sourceURL).href+q);
const oldPets=await import('data:text/javascript;base64,'+Buffer.from(reference).toString('base64'));
const newPets=await import(sourceURL.href),{Game}=await import('../web/js/game.js'),{setNid,R:gameR}=await import('../web/js/util.js');
const actualCases=[];
function replay(P,kind,blocked,host=true){
 const originalRandom=Math.random,originalWeighted=gameR.weighted,rand=rng(9917);Math.random=rand;gameR.weighted=rng(1739).weighted;setNid(1);
 try{
  const g=new Game({mode:host?'host':'client',seed:17,fx:{spawn(){}}});
  g.sound=function(n){this.events.push({t:'snd',n});};g.phase='fight';g.roomIdx=1;
  const species=kind==='fire'||kind==='tornado'?'dragon':kind==='snow'?'phoenix':'fox';
  const p=g.addPlayer({id:1,cid:'claude',name:'test',kit:{tal:{},eq:{},cards:[],pet:{id:species,stage:3}}});
  const W=256,H=256,pX=128*T+16,pY=128*T+16;
  g.map={W,H,pxW:W*T,pxH:H*T,t:new Uint8Array(W*H),crates:{},spikes:[],mud:new Uint8Array(W*H)};
  p.x=pX;p.y=pY;p.face=0;p.input.aim=0;p.mounted=true;P.resetPet(g,p);
  const put=(dx,dy,t,hp)=>{const i=(128+dy)*W+128+dx;g.map.t[i]=t;if(t===CRATE||t===BARREL)g.map.crates[i]={hp};return i;};
  put(2,0,BARREL,5);put(3,0,BARREL,5);put(4,0,CRATE,30);put(4,1,CRATE,30);put(2,2,CRATE,100);put(2,-2,CRATE,100);
  put(3,3,BUSH);put(3,4,WALL);put(50,50,CRATE,100);if(blocked)put(1,0,WALL);
  // Tie and ordering: equal-distance/bearing enemies and props, including a
  // dead target and a spawn-locked enemy. Real line seeds/FX events are saved.
  for(const [dx,dy,dead,sp] of [[80,0,false,0],[125,25,false,0],[125,-25,false,0],[170,0,false,0],[70,-22,true,0],[50,0,false,1]]){
    const e=g.spawnEnemy('slime',p.x+dx,p.y+dy);e.dead=dead;e.spawnT=sp;e.hp=e.maxHp=1000;
  }
  if(kind==='lightning'){put(-3,2,CRATE,100);const e=g.spawnEnemy('slime',p.x-86,p.y+55);e.spawnT=0;e.hp=e.maxHp=1000;}
  const tileCalls=[];const damageTile=g.damageTile.bind(g);g.damageTile=(i,d,q,src)=>{tileCalls.push([i,d,!!src?.noUltGain]);return damageTile(i,d,q,src);};
  if(kind==='arc')P.mountedAttack(g,p,0,null);
  else if(kind==='blink')P.mountedUlt(g,p,0,null);
  else if(kind==='lightning'){p.mounted=false;p.pet.room=1;p.pet.skillCd=0;p.pet.castT=0;P.updatePets(g,.01);}
  else if(kind==='tornado')P.mountedUlt(g,p,0,null);
  else if(kind==='snow'){P.mountedUlt(g,p,0,null);}
  else{p.mounted=false;p.pet.room=1;p.pet.skillCd=999;p.pet.castT=1.2;p.pet.castMax=1.6;g.petFields=[{kind:'fire',owner:p.id,x:p.x,y:p.y,a:0,length:256,width:50,damage:24,t:0,delay:0,life:1,max:1,tick:0,ultimate:false}];}
  for(let i=0;i<90;i++){
    P.updatePets(g,.05);g.time+=.05;
    for(const t of g.timers)t.t-=.05;
    const timers=g.timers.filter(t=>t.t<=0);g.timers=g.timers.filter(t=>t.t>0);for(const t of timers)t.fn();
    if(kind==='arc')break;
  }
  return {tileCalls,events:g.events,lines:g.lines,pickups:g.pickups,tiles:Array.from(g.map.t.entries()).filter(([,v])=>v),crates:g.map.crates,ult:p.ult,enemies:g.enemies.map(e=>[e.id,e.hp,e.dead,e.stunT,e.slowT,e.freezeT]),pet:p.pet};
 }finally{Math.random=originalRandom;gameR.weighted=originalWeighted;}
}
for(const kind of ['arc','blink','lightning','fire','snow','tornado'])for(const blocked of [false,true])for(const host of [false,true]){
 const ref=replay(oldPets,kind,blocked,host),actual=replay(newPets,kind,blocked,host);assert.deepEqual(actual,ref,`${kind}/${blocked}/${host}`);
 actualCases.push({kind,blocked,host,damageCalls:actual.tileCalls.length,lines:actual.lines.length,events:actual.events.length});
}
assert(actualCases.some(c=>c.kind==='lightning'&&c.host&&c.damageCalls>0),'the delayed fox lightning must actually hit a crate');
assert(actualCases.some(c=>c.host&&c.damageCalls>4),'a full real explosion chain must run');
assert(actualCases.every(c=>c.host||!c.damageCalls),'client prediction cannot apply damage');
console.log(JSON.stringify({actualCases,reference:'full-map old query',unchanged:'ordered real Game damage calls, events, line commands/seeds, pickups, tiles, prop HP, ult, enemy state, pet state'}));
