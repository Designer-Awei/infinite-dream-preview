// Independent rounded-rectangle reference for the optimized visual prop sweep.
import assert from 'node:assert/strict';
import {propHitsAlong,CRATE} from '../web/js/map.js';
const m={W:16,H:16,t:new Uint8Array(256),crates:{85:{hp:30}}};m.t[85]=CRATE;
const l=162,t=154,r=190,b=189;let z=12345;
const rand=()=>((z=(Math.imul(z,1664525)+1013904223)>>>0)/4294967296);
function slab(x,y,dx,dy,a,c,d,e){
  let lo=0,hi=1;
  for(const [p,v,min,max]of [[x,dx,a,d],[y,dy,c,e]]){
    if(!v){if(p<min||p>max)return Infinity;continue;}
    const q=(min-p)/v,h=(max-p)/v;lo=Math.max(lo,Math.min(q,h));hi=Math.min(hi,Math.max(q,h));
  }
  return lo<=hi?lo:Infinity;
}
function circle(x,y,dx,dy,cx,cy,R){
  x-=cx;y-=cy;const a=dx*dx+dy*dy,c=x*x+y*y-R*R,b=x*dx+y*dy,d=b*b-a*c;
  if(c<=0)return 0;if(!a||d<0||b>=0)return Infinity;
  const u=(-b-Math.sqrt(d))/a;return u>=0&&u<=1?u:Infinity;
}
for(let i=0;i<25000;i++){
  const x=130+rand()*90,y=120+rand()*100,X=130+rand()*90,Y=120+rand()*100,R=rand()*10,dx=X-x,dy=Y-y;
  const ref=Math.min(slab(x,y,dx,dy,l-R,t,r+R,b),slab(x,y,dx,dy,l,t-R,r,b+R),...[[l,t],[r,t],[l,b],[r,b]].map(([cx,cy])=>circle(x,y,dx,dy,cx,cy,R)));
  const v=propHitsAlong(m,x,y,X,Y,R)[0]?.u??Infinity;
  assert(ref===v||Math.abs(ref-v)<1e-7,JSON.stringify({i,x,y,X,Y,R,ref,v}));
}
console.log('PASS 25000 swept circle cases exact to independent rectangle/corner reference');
