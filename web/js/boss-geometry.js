// Shared attack geometry in world (ground) coordinates, not screen ellipses.
export const VINE_WINDUP=.6, VINE_RADIUS=170, VINE_HALF_WIDTH=12, DREAM_MIST_DURATION=.72;
export const vineSweepAngle=z=>(z.id%7)*.9+Math.max(0,z.t-VINE_WINDUP)*2.1;
export const angleDelta=(a,b)=>Math.abs(Math.atan2(Math.sin(a-b),Math.cos(a-b)));
export function vineSweepHits(z,x,y){
 const dx=x-z.x,dy=y-z.y,dd=Math.hypot(dx,dy);
 if(z.t<VINE_WINDUP||dd>z.r||dd<20)return false;
 const qa=Math.atan2(dy,dx),a=vineSweepAngle(z);
 return angleDelta(qa,a)*dd<VINE_HALF_WIDTH||angleDelta(qa,a+Math.PI)*dd<VINE_HALF_WIDTH;
}
export function sectorContains(z,x,y){
 const dx=x-z.x,dy=y-z.y;
 return Math.hypot(dx,dy)<z.r&&angleDelta(Math.atan2(dy,dx),z.a0)<z.half;
}
export function sectorPath(g,x,y,r,a,half){
 g.beginPath();g.moveTo(x,y);g.arc(x,y,r,a-half,a+half,false);g.closePath();
}
