import assert from 'node:assert/strict';
import {vineSweepHits,vineSweepAngle,sectorContains} from '../web/js/boss-geometry.js';
const TAU=Math.PI*2;
let checks=0,wrapRepairs=0,seed=911;const r=()=>((seed=Math.imul(seed,1664525)+1013904223>>>0)/4294967296);
for(let i=0;i<100000;i++){
 const z={x:120,y:220,id:Math.floor(r()*100),t:r()*3.6,r:170,a0:r()*TAU,half:i%2?.5:.62},x=z.x+(r()-.5)*420,y=z.y+(r()-.5)*420;
 const dd=Math.hypot(x-z.x,y-z.y),qa=Math.atan2(y-z.y,x-z.x),a=(z.id%7)*.9+Math.max(0,z.t-.6)*2.1;
 assert.equal(vineSweepAngle(z),a);
 const prior=z.t>=.6&&dd<=z.r&&dd>=20&&[a,a+Math.PI].some(arm=>Math.abs(((qa-arm+Math.PI*3)%TAU)-Math.PI)*dd<12);
 const next=vineSweepHits(z,x,y);
 // The old JavaScript % could be negative after more than one revolution.
 // The only permitted difference is that a visible sweep now hits rather than
 // missing at the wrap seam; all non-wrap samples are identical.
 if(next!==prior){assert(next&&!prior);assert([a,a+Math.PI].some(arm=>qa-arm+Math.PI*3<0));wrapRepairs++;}

 const da=Math.abs(Math.atan2(Math.sin(qa-z.a0),Math.cos(qa-z.a0)));
 assert.equal(sectorContains(z,x,y),da<z.half&&dd<z.r);
 checks++;
}
for(const a of [0,Math.PI/4,Math.PI/2,Math.PI,-Math.PI/2])for(const half of [.5,.62]){
 const z={x:0,y:0,a0:a,half,r:300};
 for(const d of [100,299.99])for(const dA of [0,half-.001,-half+.001])assert(sectorContains(z,Math.cos(a+dA)*d,Math.sin(a+dA)*d));
 assert(!sectorContains(z,Math.cos(a+half+.001)*200,Math.sin(a+half+.001)*200));
 assert(!sectorContains(z,Math.cos(a)*301,Math.sin(a)*301));
}
console.log('PASS',checks,'samples; old negative-modulo missed hits repaired:',wrapRepairs,'; all other predicates unchanged; 10 direction/half width edge groups');
