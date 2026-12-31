import { A } from './assets.js';
import { sectorPath, vineSweepAngle, VINE_WINDUP, VINE_RADIUS, VINE_HALF_WIDTH, DREAM_MIST_DURATION } from './boss-geometry.js';
const clamp=x=>Math.max(0,Math.min(1,x));
const RW=176,RH=52,ROOT_N=16,FW=156,FH=184,FOG_N=18,FOG_Y=208,IW=112,IH=112,INHALE_Y=1128;
// One cached atlas, two drawImage calls per root sweep, one for mist.
// Warning is always the exact collision-space arc; never squash Y independently.
export function drawBossConeWarning(g,z){
 const a=z.a0??0,half=z.half??.6,k=clamp(z.t/Math.max(.01,z.t+z.life));
 g.save();
 sectorPath(g,z.x,z.y,z.r,a,half);
 g.fillStyle=z.col||'#8547c9';g.globalAlpha=.17+.12*k;g.fill();
 // A continuous radial fill cues timing without changing the marked boundary.
 g.globalAlpha=.18+.10*k;g.fillStyle=z.col||'#c597ed';
 sectorPath(g,z.x,z.y,z.r*(.16+.84*k),a,half);g.fill();
 sectorPath(g,z.x,z.y,z.r,a,half);
 g.globalAlpha=.85;g.strokeStyle=z.col||'#e0b9ff';g.lineWidth=1.5;g.stroke();
 // Short, restrained pulse along the leading arc. Radius and half-angle stay exact.
 g.globalAlpha=.75;g.strokeStyle=z.col||'#f3dfff';g.lineWidth=2.5;g.beginPath();g.arc(z.x,z.y,z.r,a-half,a+half);g.stroke();
 g.restore();
}
export function drawVineSweep(g,z){
 const a=vineSweepAngle(z),wind=z.t<VINE_WINDUP,age=Math.max(0,z.t-VINE_WINDUP),grow=wind?(.18+.82*(1-(1-clamp(z.t/VINE_WINDUP))**2)):1;
 g.save();g.translate(z.x,z.y);
 for(let i=0;i<2;i++){
   g.save();g.rotate(a+i*Math.PI);
   if(wind){
     // Full hit corridor stays visible before the organic root reaches its tip.
     g.globalAlpha=.20+.14*clamp(z.t/VINE_WINDUP);g.fillStyle='#ff7862';
     g.beginPath();g.moveTo(20,-VINE_HALF_WIDTH);g.lineTo(z.r-2,-VINE_HALF_WIDTH);g.arc(0,0,z.r,-Math.asin(VINE_HALF_WIDTH/z.r),Math.asin(VINE_HALF_WIDTH/z.r));g.lineTo(20,VINE_HALF_WIDTH);g.closePath();g.fill();
     g.globalAlpha=.8;g.strokeStyle='#efaa72';g.lineWidth=1;g.stroke();
   }
   const frame=Math.floor((age*14+i*3+(wind?z.t*9:0)))%ROOT_N,scale=z.r/VINE_RADIUS;
   g.globalAlpha=wind?.92:Math.max(.84,clamp(z.life*6));
   g.imageSmoothingEnabled=false;
   if(A.bossFx){
     g.drawImage(A.bossFx,frame%4*RW,Math.floor(frame/4)*RH,RW,RH,-2*scale*grow,-26*scale,RW*scale*grow,RH*scale);
   } else {
     // Bounded fallback if a CDN image fails; no invisible hit.
     g.fillStyle='#59402a';g.beginPath();g.moveTo(0,-11);g.lineTo(z.r*grow*.7,-6);g.lineTo(z.r*grow,0);g.lineTo(z.r*grow*.7,6);g.lineTo(0,11);g.closePath();g.fill();
   }
   g.restore();
 }
 g.restore();
}
export function drawDreamMist(g,z){
 const a=z.a0??0,half=z.half??.62,k=clamp(z.t/DREAM_MIST_DURATION),frame=Math.min(FOG_N-1,Math.floor(k*FOG_N));
 g.save();
 sectorPath(g,z.x,z.y,z.r,a,half);g.clip();
 // Soft floor stain which vanishes quickly once the airy mist takes over.
 g.globalAlpha=.15*(1-k);g.fillStyle='#563d9a';g.fill();
 g.translate(z.x,z.y);g.rotate(a);
 const sx=z.r/150,sy=sx*Math.sin(half)/Math.sin(.62);
 g.globalAlpha=1;g.imageSmoothingEnabled=false;
 if(A.bossFx){
   g.drawImage(A.bossFx,frame%4*FW,FOG_Y+Math.floor(frame/4)*FH,FW,FH,-sx,-92*sy,FW*sx,FH*sy);
 } else {
   g.globalAlpha=.4*(1-k);g.fillStyle='#a58bdf';sectorPath(g,0,0,z.r,0,half);g.fill();
 }
 g.restore();
}

export function drawDreamInhale(g,z){
 const f=Math.floor(z.t*18)%12,fade=Math.min(1,z.t*8,Math.max(0,z.life*7)),sz=z.r*2;
 g.save();g.globalAlpha=fade;g.imageSmoothingEnabled=false;
 if(A.bossFx)g.drawImage(A.bossFx,f%4*IW,INHALE_Y+Math.floor(f/4)*IH,IW,IH,z.x-sz/2,z.y-sz/2,sz,sz);
 g.restore();
}
