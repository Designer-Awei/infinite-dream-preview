import assert from 'node:assert/strict';
globalThis.document={createElement:()=>({getContext:()=>({})})};
const {Game}=await import('../web/js/game.js');
import {summit,unfold} from '../web/js/qwen.js';
import {WALL} from '../web/js/map.js';

const p={id:1,x:160,y:176,core:true};
const jobs=[];
const g={host:true,hitTilesIn:Game.prototype.hitTilesIn,map:{W:20,H:20,t:new Uint8Array(400)},players:[p],enemies:[],time:0,
  after(t,fn){ jobs.push({t:this.time+t,fn}); }, vfx(){}, hit(e,n){e.hp-=n;return n;}};
function run(){
  while(jobs.length){
    jobs.sort((a,b)=>a.t-b.t);
    const {t,fn}=jobs.shift();
    g.time=t;
    fn();
  }
}
const shot=(x,y,owner)=>({x:p.x+x,y:p.y-16+y,owner,side:owner?'p':'e'});
const ally=shot(22,0,2), mine=shot(30,0,p.id), far=shot(165,0), back=shot(-20,0);
const beyondWall=shot(146,0), side=shot(10,50);
g.map.t[5*20+8]=WALL;
g.bullets=[ally,mine,back,side,far,beyondWall,shot(64,0)];
unfold(g,p,0,1);
assert.deepEqual(g.bullets,[ally,mine,back,side,far,beyondWall]);
g.bullets.push(shot(26,0));
run();
assert.deepEqual(g.bullets,[ally,mine,back,side,far,beyondWall]);
g.pvp=true;
unfold(g,p,0,1);
run();
assert.deepEqual(g.bullets,[mine,back,side,far,beyondWall]);
g.map.t.fill(0);
g.pvp=false;
function cast(hp){
  g.quills=[];
  g.enemies=hp.map((n,i)=>({id:i+2,x:240+i*100,y:176,r:9,hp:n}));
  summit(g,p);
  run();
  assert.equal(g.quills.filter(f=>f.type==='seek').length,6);
  return g.enemies.map(e=>e.hp);
}
assert.deepEqual(cast([500]),[376]);
assert.deepEqual(cast([500,480]),[433,423]);
assert.equal(g.quills.filter(f=>f.type==='dive'&&f.echo).length,1);
p.core=false;
assert.deepEqual(cast([500]),[416]);
assert.ok(!('feathers' in p));
console.log('PASS sector, visibility, friendly shots, PvP, six fans, repeat strike and retarget');
