import { DREAM_MIST_DURATION } from "./boss-geometry.js";
// Art-only state map for 食梦兽. Every pose is a prepainted RGBA atlas strip;
// this selector has no movement, timing, damage or networking consequences.
const visual = new WeakMap();
const loop=(n,k)=>((k%n)+n)%n;
const progress=(elapsed,duration,n)=>Math.min(n-1,Math.floor(Math.max(0,elapsed/duration)*n));
export function bakuAnimation(e,game,critters){
  const now=game.time ?? e.t ?? 0;
  let v=visual.get(e);
  if (!v) { v={lastX:e.x,lastY:e.y,lastT:now,name:"baku",start:now,movingUntil:-Infinity,wakeUntil:-Infinity};visual.set(e,v); }
  if (now<v.lastT) {v.start=now;v.movingUntil=-Infinity;v.wakeUntil=-Infinity;v.name="baku";}
  if (Math.hypot(e.x-v.lastX,e.y-v.lastY)>.12) v.movingUntil=now+.16;
  v.lastX=e.x;v.lastY=e.y;v.lastT=now;
  const asleep=e.st==="sleep"||e.sleepT>0;
  if (!asleep && v.asleep) v.wakeUntil=now+1;
  if (!asleep && e.dazeT>2.85 && !v.daze) v.wakeUntil=now+1;
  v.asleep=asleep;
  v.daze=e.dazeT>0;
  let name="baku", t=0, duration=0;
  if (asleep) {
    const sleepAge=Math.max(0,10-(e.sleepT||10));
    if(sleepAge<.75){name="baku_sleep_enter";t=sleepAge;duration=.75;}
    else{name="baku_sleep";t=sleepAge-.75;}
  } else if (v.wakeUntil>now) {name="baku_wake";t=1-(v.wakeUntil-now);duration=1;}
  else if ((e.breathVisualUntil||0)>now || e.st==="breath") {name="baku_breath";duration=DREAM_MIST_DURATION;t=e.breathVisualUntil?duration-(e.breathVisualUntil-now):0;}
  else if (e.st==="inhale") {name="baku_inhale";duration=2.15;}
  else if (e.st==="dash-wind") {name="baku_wind";duration=.7;}
  else if (e.st==="dash") {name="baku_dash";}
  else if ((e.bubbleVisualUntil||0)>now) {name="baku_bubbles";duration=.65;t=duration-(e.bubbleVisualUntil-now);}
  else if (!(e.dazeT>0) && (!e.worldBoss||e.aggro) && v.movingUntil>=now) {name="baku_float";}
  if (v.name!==name) {v.name=name;v.start=now;}
  const s=critters[name]||critters.baku;
  if (!s) return null;
  if(name==="baku_inhale"||name==="baku_wind"||(name==="baku_breath"&&!e.breathVisualUntil))t=now-v.start;
  else if(name==="baku"||name==="baku_float"||name==="baku_dash")t=(e.anim??(now-v.start))*(e.slowT>0?.5:1);
  const fr=duration?progress(t,duration,s.n):loop(s.n,Math.floor(t*s.fps));
  return {s,fr,name};
}
