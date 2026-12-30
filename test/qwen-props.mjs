import assert from 'node:assert/strict';
globalThis.document={createElement:()=>({getContext:()=>({})})};
const {Game}=await import('../web/js/game.js');
import {unfold,summit} from '../web/js/qwen.js';
import {CRATE,BARREL,WALL} from '../web/js/map.js';
const p={id:1,x:176,y:192,core:false};
const make=()=>{
 const g={host:true,map:{W:22,H:18,t:new Uint8Array(396),crates:{}},players:[p],enemies:[],bullets:[],time:0,jobs:[],explosions:[],hits:[],shake:0,
  hitTilesIn:Game.prototype.hitTilesIn,damageTile:Game.prototype.damageTile,
  after(d,f){this.jobs.push([this.time+d,f]);}, emit(){}, vfx(){}, sound(){}, spawnCoin(){},spawnItem(){},
  hit(e,n){e.hp-=n;return n;},explodeAt(x,y,r,pd,ed,owner,source){this.explosions.push({x,y,r,owner,source});},
  run(){while(this.jobs.length){this.jobs.sort((a,b)=>a[0]-b[0]);const [t,f]=this.jobs.shift();this.time=t;f();}}};
 return g;
};
function tile(g,x,y,kind,hp=30){const i=y*g.map.W+x;g.map.t[i]=kind;if(kind!==WALL)g.map.crates[i]={hp};return i;}
let g=make(),inside=tile(g,7,5,CRATE),barrel=tile(g,8,6,BARREL,12),behind=tile(g,3,5,CRATE),far=tile(g,12,5,CRATE),side=tile(g,6,10,CRATE),wall=tile(g,7,3,WALL),blocked=tile(g,8,2,CRATE);
unfold(g,p,0,1);
assert.equal(g.map.crates[inside].hp,30);g.run();
assert.equal(g.map.crates[inside].hp,18);assert(g.map.crates[barrel].dead);assert.equal(g.explosions.length,1);assert.equal(g.explosions[0].owner,p);
for(const i of [behind,far,side,blocked])assert.equal(g.map.crates[i].hp,30);
assert.equal(g.map.t[wall],WALL);
unfold(g,p,0,.5);g.run();assert.equal(g.map.crates[inside].hp,12);assert.equal(g.explosions.length,1);
g.host=false;unfold(g,p,0,1);g.run();assert.equal(g.map.crates[inside].hp,12);
g.host=true;p.dead=true;unfold(g,p,0,1);g.run();assert.equal(g.map.crates[inside].hp,12);delete p.dead;
g=make();g.enemies=[{id:3,x:336,y:176,r:12,hp:500}];
const impact=tile(g,11,5,CRATE),b=tile(g,10,6,BARREL,12),outside=tile(g,14,5,CRATE);
summit(g,p);g.run();
assert(g.map.crates[impact].dead&&g.map.crates[b].dead);assert.equal(g.map.crates[outside].hp,30);assert.equal(g.explosions.length,1);assert.equal(g.explosions[0].source.noUltGain,true);
console.log('PASS fan: crate, barrel, wall, rear/range, skill-link, dead caster, host; ultimate: impact props, no recharge');
