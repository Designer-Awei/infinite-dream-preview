import assert from "node:assert/strict";
import {createHash} from "node:crypto";
globalThis.document={createElement:()=>({getContext:()=>({})})};
const {buildWorld,eliteTargets,WORLD_SEED,BIOMES,CHUNK}=await import("../web/js/world.js");
const {F}=await import("../web/js/map.js");
const {T}=await import("../web/js/data.js");
const count=(list,region)=>list.filter(r=>r.region===region).length;
const fingerprint=m=>createHash("sha256").update(JSON.stringify([m.t,m.road,m.mud,m.chests,m.nodes,m.spawners,m.pockets,m.ferries,m.bosses,m.waypoints])).digest("hex");
for(const seed of [WORLD_SEED,17,388]){
 const m=buildWorld(seed), again=buildWorld(seed),old=m.spawners.flatMap(s=>s.list),all=[...m.residentSlots.values()].flat(),extras=all.filter(r=>r.extra);
 assert.equal(fingerprint(m),fingerprint(again));
 assert.deepEqual([...m.residentSlots],[...again.residentSlots]);
 assert.deepEqual(all.filter(r=>!r.extra),old);
 assert.equal(all.filter(r=>r.elite).length,old.filter(r=>r.elite).length);
 assert.deepEqual(eliteTargets(m,{}) ,eliteTargets({...m,residentSlots:new Map()},{}));
 const used=new Set(old.map(r=>r.x+","+r.y));
 for(const [key,list] of m.residentSlots){
  const original=m.spawners.find(s=>s.key===key);
  assert.deepEqual(list.slice(0,original.list.length),original.list);
  for(const r of list.filter(r=>r.extra)){
   const x=Math.floor(r.x/T),y=Math.floor(r.y/T),i=y*m.W+x;
   assert.equal(Math.floor(x/CHUNK)+","+Math.floor(y/CHUNK),key);
   assert(m.reach[i]&&m.t[i]===F&&!m.road[i]&&!m.mud[i]&&m.biome[i]===r.region);
   assert(BIOMES[r.region].pool.includes(r.type)&&!r.elite);
   assert(!used.has(r.x+","+r.y));used.add(r.x+","+r.y);
   assert(Math.hypot(r.x-m.spawn.x,r.y-m.spawn.y)>16*T);
  }
 }
 const counts=BIOMES.map((b,i)=>[b.id,count(old,i),count(all,i)]);
 for(const [region,before,after] of counts)assert(after>=Math.ceil(before*1.5),region+" "+before+" -> "+after);
 console.log('PASS',seed,JSON.stringify(counts),old.length+' -> '+all.length,'extras',extras.length,'map',fingerprint(m).slice(0,16));
}
