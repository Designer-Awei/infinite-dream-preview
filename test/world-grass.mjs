import assert from "node:assert/strict";
import { createHash } from "node:crypto";
// The pet tint module allocates a buffer at import time. No drawing in this test.
globalThis.document={createElement:()=>({getContext:()=>({})})};
const {buildWorld,WORLD_SEED}=await import("../web/js/world.js");
const {BUSH,WATER,F}=await import("../web/js/map.js");
function audit(m) {
  const {W,t}=m, seen=new Uint8Array(t.length), groups=[];
  let total=0, thin=0, banks=0, paths=0, streams=0;
  const square=i=>t[i]===BUSH&&t[i+1]===BUSH&&t[i+W]===BUSH&&t[i+W+1]===BUSH;
  for(let i=0;i<t.length;i++){
    if(t[i]!==BUSH) continue;
    total++;
    if(![i,i-1,i-W,i-W-1].some(square))thin++;
    if([i-1,i+1,i-W,i+W].some(j=>m.land[j]&&t[j]===WATER))banks++;
    for(const d of [1,W]){
      let j=i+d;
      if(m.road[j]){while(m.road[j])j+=d;if(t[j]===BUSH)paths++}
      j=i+d;
      if(t[j]===WATER&&m.land[j]){while(t[j]===WATER&&m.land[j])j+=d;if(t[j]===BUSH)streams++}
    }
    assert(!m.mud[i]&&!m.road[i]);
    if(seen[i])continue;
    const q=[i];seen[i]=1;
    for(const k of q)for(const j of [k-1,k+1,k-W,k+W])if(!seen[j]&&t[j]===BUSH){seen[j]=1;q.push(j)}
    groups.push(q.length);
  }
  console.log({seed:m.seed,total,thin,banks,paths,streams,groups:groups.length,small:groups.filter(n=>n>=4&&n<=12).length,large:groups.filter(n=>n>=40).length,max:Math.max(...groups)});
  return {total,thin,banks,paths,streams,groups};
}
const digest=o=>createHash("sha256").update(JSON.stringify(o)).digest("hex").slice(0,16);
for(const seed of [WORLD_SEED,17,388]){
  const m=buildWorld(seed);
  const {total,thin,banks,paths,streams,groups}=audit(m);
  if(seed===WORLD_SEED){
    const fixed=digest([m.t.map(v=>v===BUSH?F:v),m.road,m.mud,m.chests,m.nodes,m.spawners,m.pockets,m.ferries,m.bosses.map(({type,...b})=>b),m.waypoints]);
    // Fingerprint before the foliage pass, including persistent location IDs.
    // Exclude daily rotating boss types; 314 baseline and density candidate
    // have identical geometry and legacy spawners on both rotation dates.
    assert.equal(fixed,"4d5ce8352f89a6c8");
    assert(total>=2300 && total<=3700 && banks>=125 && streams>20 && paths>=8);
  }
  assert.equal(thin,0);
  assert(groups.filter(n=>n<=12).length>=30 && groups.filter(n=>n>=40).length>=10);
  for(const o of [...m.chests,...m.nodes,...m.spawners.flatMap(s=>s.list)])
    assert.notEqual(m.t[Math.floor(o.y/32)*m.W+Math.floor(o.x/32)],BUSH);
  assert.deepEqual(m.t,buildWorld(seed).t);
}
