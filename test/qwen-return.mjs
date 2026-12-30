import assert from 'node:assert/strict';
globalThis.document={createElement:()=>({getContext:()=>({})})};
const {Game}=await import('../web/js/game.js');
import {blade,canDive,summit} from '../web/js/qwen.js';
import {WALL,CRATE,BARREL} from '../web/js/map.js';
import {dailyOf,dayKey} from '../web/js/daily.js';
import {CHAR_ORDER,CHARS} from '../web/js/data.js';

const p={id:1,x:80,y:176,st:{range:1}}, jobs=[];
const g={host:true,hitTilesIn:Game.prototype.hitTilesIn,time:0,player:()=>p,map:{W:20,H:12,t:new Uint8Array(240),crates:{}},
  damageTile(i,n){this.map.crates[i].hp-=n;},hit(e,n){e.hp-=n;},vfx(){},
  after(t,f){jobs.push([this.time+t,f]);}};
const foe=(id,x)=>({id,x,y:176,r:12,hp:1000});
g.enemies=[foe(105,115),{...foe(2,235),boss:true}];
for(const [i,t] of [[104,CRATE],[105,BARREL],[106,WALL],[109,CRATE]]){
  g.map.t[i]=t;
  if(t!==WALL)g.map.crates[i]={hp:100};
}
function launch(x,back){
  const b={x,y:156,h:20,r:4,back,owner:1,t:0,vx:320,vy:0,hits:new Set(),dmg:4};
  for(let i=0;i<200;i++){
    if(i===5)p.x=70;
    if(blade(g,b,1/120)){
      assert(Math.hypot(b.x-p.x,b.y+20-p.y)<=6);
      return;
    }
  }
  assert.fail('did not return');
}
launch(355,true);
launch(355,true);
assert.deepEqual(g.enemies.map(e=>e.hp),[994,994]);
for(const c of Object.values(g.map.crates))assert.equal(c.hp,94);
launch(80,false);
assert.equal(g.map.crates[104].hp,90);
assert.equal(g.map.crates[105].hp,94);
const boss={...foe(2,p.x+285),boss:true},outside=foe(3,p.x+286);
g.enemies=[outside,{...foe(4,205),dead:true},{...foe(5,210),hidden:true},{...foe(6,218),spawnT:1}];
assert(!canDive(g,p));
g.enemies.push(boss);
assert(canDive(g,p));
summit(g,p);
assert.equal(g.quills.filter(e=>e.type==='seek'&&e.e===boss).length,6);
while(jobs.length){jobs.sort((a,b)=>a[0]-b[0]);const [t,f]=jobs.shift();g.time=t;f();}
assert.equal(boss.hp,916);
assert.equal(outside.hp,970); // never targeted, still in the original splash
const year=()=>Array.from({length:365},(_,i)=>dailyOf(dayKey(new Date(2027,0,i+1))));
const a=year();
assert.deepEqual(a,year());
assert.deepEqual(new Set(a.map(d=>d.cid)),new Set(CHAR_ORDER));
assert.equal(a[7].cid,'qwen');
CHARS.unreleased={name:'筹备中'};
CHARS.next={...CHARS.qwen};
CHARS.preview={...CHARS.qwen,playable:false};
CHAR_ORDER.push('next','unreleased','preview');
const b=year();
assert(b.some(d=>d.cid==='next') && !b.some(d=>['unreleased','preview'].includes(d.cid)));
const rest=({cid,...r})=>r;
assert.deepEqual(a.map(rest),b.map(rest));
console.log('PASS moving return, 2 blades, crates/barrels/wall, outbound, 285/286, seven heroes + new hero, 365 seeds');
