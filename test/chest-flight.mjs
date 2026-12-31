import assert from "node:assert/strict";
import {chestFlightPlan} from "../web/js/chestfx.js";
for(const rich of [false,true]){
  const count=rich?5:3, duration=((75+104*(count-1))*1.5+1305)*.9;
  const orders=new Set();
  for(let k=0;k<10000;k++){
    let seed=k+1;const rng=()=>{seed=(Math.imul(seed,1664525)+1013904223)>>>0;return seed/4294967296};
    const p=chestFlightPlan(rich,rng),order=p.slice().sort((a,b)=>a.arrive-b.arrive).map(x=>x.i);
    assert.equal(p.length,count);
    assert(!order.every((v,i)=>v===i)&&!order.every((v,i)=>v===count-1-i));
    assert(p.every(x=>x.travel>800&&x.travel<1500&&x.arrive===x.delay+x.travel));
    assert(Math.abs(Math.max(...p.map(x=>x.arrive))-duration)<1e-8);
    orders.add(order.join(","));
  }
  assert(orders.size>2);console.log('PASS',count,'particles, 10000 seeded plans, orders',orders.size);
}
