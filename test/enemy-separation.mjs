import assert from 'node:assert/strict';
import {performance} from 'node:perf_hooks';
import {separateLinear,separateEnemies} from '../web/js/enemy-separation.js';
const rng=seed=>()=>((seed=Math.imul(seed,1664525)+1013904223>>>0)/4294967296);
function make(n,w,h,seed,pattern='random'){
 const r=rng(seed),list=[];
 for(let i=0;i<n;i++){
  let x=(r()-.5)*w,y=(r()-.5)*h,rad=5+r()*14;
  if(pattern==='chain'&&i<n/2){x=(i%2)*22+Math.floor(i/2)*18;y=2*(i%3);rad=18;}
  if(pattern==='edge'&&i<n/2){x=(Math.floor(i/4)-8)*64+[0,1e-9,-1e-9,12][i%4];y=(i%3)*6;rad=14;}
  if(pattern==='overlap'&&i<n/4){x=127.99999999999999;y=64;rad=19;}
  list.push({i,x,y,r:rad,boss:i%19===0,dead:i%31===0});
 }
 return list;
}
const state=list=>list.map(e=>[e.x,e.y]);
const assertBits=(a,b,msg)=>{
 // Float64 byte equality, including signed zero.
 const f=list=>Buffer.from(new Float64Array(list.flatMap(e=>[e.x,e.y])).buffer);
 assert(f(a).equals(f(b)),msg);
};
let passes=0;
for(const n of [50,80,120,200,400])for(const [w,h] of [[400,250],[1200,700],[2600,1800]])for(const pattern of ['random','chain','edge','overlap']){
 for(let seed=1;seed<=12;seed++){
  const a=make(n,w,h,seed,pattern),b=structuredClone(a),r=rng(seed*131);
  for(let frame=0;frame<20;frame++){
   for(let i=0;i<n;i++){const dx=(r()-.5)*12,dy=(r()-.5)*8;for(const l of [a,b]){l[i].x+=dx;l[i].y+=dy;}}
   separateLinear(a);separateEnemies(b);
   assertBits(a,b,JSON.stringify({n,w,h,pattern,seed,frame}));
   passes++;
  }
 }
}
// Invalid and extreme inputs force precise fallback. The reference no-NaN
// property isn't changed; compare all finite and NaN placements in JS.
for(const bad of [NaN,Infinity,-Infinity]){
 const a=make(120,1600,600,124),b=structuredClone(a);
 a[3].x=b[3].x=bad;separateLinear(a);separateEnemies(b);
 assert.deepEqual(state(a),state(b));
}
// Large real boss / radius pushes use conservative linear fallback.
for(const radius of [32,44,66,88]){
 const a=make(160,2200,900,124,"chain"),b=structuredClone(a);
 for(const l of [a,b]){l[7].boss=true;l[7].r=radius;l[7].x=64;l[7].y=0;}
 for(let frame=0;frame<100;frame++){
  for(const l of [a,b]){l[7].x+=2.6;l[7].y+=Math.sin(frame)*3;}
  separateLinear(a);separateEnemies(b);assertBits(a,b,"moving large boss "+radius+" "+frame);
 }
}
console.log('PASS',passes,'bit-identical sequential positions');
// Actual work including grid construction. Both versions restore the same
// source positions per pass (copy/reset not timed), use ordinary +/- movement
// radii and static/moving bosses, sample 1000 passes repeated five times.
for(const n of [50,80,120,200,400])for(const [w,h] of [[400,250],[1200,700],[2600,1800]]){
 const source=make(n,w,h,17);
 const bench=fn=>{const list=structuredClone(source);let t=0;
  for(let k=0;k<1000;k++){
   for(let i=0;i<n;i++){list[i].x=source[i].x;list[i].y=source[i].y;}
   const start=performance.now();fn(list);t+=performance.now()-start;
  }
  return t;
 };
 bench(separateLinear);bench(separateEnemies);
 const a=[],b=[];for(let k=0;k<5;k++){a.push(bench(separateLinear));b.push(bench(separateEnemies));}
 const med=a=>a.sort((x,y)=>x-y)[2];
 console.log(JSON.stringify({n,w,h,base:med(a),candidate:med(b)}));
}
