import assert from 'node:assert/strict';
globalThis.document={createElement:()=>({getContext:()=>({})})};
const {flowField,flowFieldCached,flowDir}=await import('../web/js/map.js');
const {buildWorld,WORLD_SEED}=await import('../web/js/world.js');
let seed=1729;const rng=()=>((seed=Math.imul(seed,1664525)+1013904223>>>0)/4294967296);
let cases=0;
function legacyDir(m,D,x,y){
 const tx=Math.floor(x/32),ty=Math.floor(y/32),W=m.W,here=D[ty*W+tx];
 let best=here<0?9999:here,bx=0,by=0;
 for(const [dx,dy] of [[1,0],[-1,0],[0,1],[0,-1],[1,1],[1,-1],[-1,1],[-1,-1]]){
  const nx=tx+dx,ny=ty+dy;
  if(nx<0||ny<0||nx>=W||ny>=m.H)continue;
  const v=D[ny*W+nx];if(v<0)continue;
  if(dx&&dy&&(D[ty*W+nx]<0||D[ny*W+tx]<0))continue;
  if(v<best){best=v;bx=dx;by=dy}
 }
 if(!bx&&!by)return null;
 const cx=(tx+bx)*32+16,cy=(ty+by)*32+16,l=Math.hypot(cx-x,cy-y)||1;
 return[(cx-x)/l,(cy-y)/l];
}
for(const [W,H,max] of [[17,19,0],[37,29,0],[256,256,44]]){
 let map={W,H,flowMax:max,t:new Uint8Array(W*H)};
 for(let i=0;i<map.t.length;i++)map.t[i]=rng()<.25?1:0;
 let a=null,b=null,targets=[{x:5*32+9,y:5*32+9}];
 for(let n=0;n<720;n++){
  const op=n%12;
  if(op===0)targets=[{x:(rng()*W)|0,y:(rng()*H)|0}].map(p=>({x:p.x*32+10,y:p.y*32+10}));
  if(op===2)targets.push({x:(rng()*W|0)*32+3,y:(rng()*H|0)*32+3});
  if(op===4)targets.reverse();
  if(op===5)map.t[Math.min(map.t.length-1,Math.floor(targets[0].y/32)*W+Math.floor(targets[0].x/32)+1)]^=1;
  if(op===6)map.t=map.t.slice();
  if(op===7){const offset=new Uint8Array(map.t.length+1);offset.set(map.t,1);map.t=offset.subarray(1)}
  if(op===8)map={...map};
  if(op===9)map.flowMax=map.flowMax===max?max+3:max;
  if(op===10)targets=[...targets,targets[0]];
  if(op===11)targets=targets.slice(0,1);
  a=flowField(map,targets,a);b=flowFieldCached(map,targets,b);
  assert.deepEqual(b,a,'field differs '+W+' '+n);
  const x=rng()*W*32,y=rng()*H*32;
  assert.deepEqual(flowDir(map,b,x,y),legacyDir(map,a,x,y));cases++;
 }
}
console.log('PASS',cases,'exact field and direction cases, including raw writes, map swaps, offset arrays, target counts/orders');
const world=buildWorld(WORLD_SEED);
const simple={W:26,H:20,t:new Uint8Array(26*20)};
function bench(map,name,repeat){
 const N=1500, base=map.spawn?{x:2416,y:3920}:{x:320,y:320};
 const points=[];
 for(let y=-8;y<=8;y++)for(let x=-8;x<=8;x++){
  const xx=Math.floor(base.x/32)+x,yy=Math.floor(base.y/32)+y;
  if(xx>=0&&yy>=0&&xx<map.W&&yy<map.H&&map.t[yy*map.W+xx]===0)points.push({x:xx*32+16,y:yy*32+16});
 }
 assert(points.length>0);
 const moves=Array.from({length:N},(_,i)=>[points[Math.floor(i/repeat)%points.length]]);
 const tests=[flowField,flowFieldCached];
 const runs=[[],[]];
 for(let r=0;r<7;r++)for(const k of (r%2?[1,0]:[0,1])){
  let D;const f=tests[k],t0=performance.now();
  for(const targets of moves)D=f(map,targets,D);
  runs[k].push(performance.now()-t0);
 }
 const med=a=>a.sort((a,b)=>a-b)[3];
 const old=med(runs[0]),next=med(runs[1]);
 console.log(name,'repeat',repeat,old.toFixed(2),'->',next.toFixed(2),'ms',((old-next)/old*100).toFixed(1)+'%');
}
for(const r of [1,2,5,30])bench(world,'world',r);
for(const r of [1,2,5,30])bench(simple,'room',r);

const field=flowField(world,[{x:2416,y:3920}]);
const pts=Array.from({length:120000},()=>[2416+(rng()-.5)*900,3920+(rng()-.5)*900]);
const dirs=[legacyDir,flowDir],times=[[],[]];let sum=0;
for(let r=0;r<9;r++)for(const k of (r%2?[1,0]:[0,1])){
 const t=performance.now();for(const [x,y] of pts){const v=dirs[k](world,field,x,y);if(v)sum+=v[0];}times[k].push(performance.now()-t);
}
console.log('dir 120k calls median ms',times.map(a=>a.sort((a,b)=>a-b)[4].toFixed(2)),'sink',sum);
