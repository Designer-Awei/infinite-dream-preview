import { DREAM_MIST_DURATION } from "./boss-geometry.js";
// Five native art strips: idle, movement/general cast, breath, charge, sleep.
// Special phases share the packed strip's exact frame range. The selector is
// art-only: it never changes enemy movement, combat timing or damage.
const visual = new WeakMap();
const loop=(n,k)=>((k%n)+n)%n;
const progress=(elapsed,duration,n)=>Math.min(n-1,Math.floor(Math.max(0,elapsed/duration)*n));
const GROUP=Object.freeze({
  idle:"baku", float:"baku_float", inhale:"baku_breath", breath:"baku_breath",
  wind:"baku_dash", dash:"baku_dash", sleep_enter:"baku_sleep",
  sleep:"baku_sleep", wake:"baku_sleep",
});
export function bakuAnimation(e,game,critters){
  const now=game.time ?? e.t ?? 0;
  let v=visual.get(e);
  if (!v) {
    v={lastX:e.x,lastY:e.y,lastT:now,pose:"idle",start:now,
      movingUntil:-Infinity,wakeUntil:-Infinity,floatClock:e.anim??0};
    visual.set(e,v);
  }
  if (now<v.lastT) {
    v.start=now;v.movingUntil=-Infinity;v.wakeUntil=-Infinity;
    v.pose="idle";v.floatClock=e.anim??0;
  }
  const dt=Math.max(0,Math.min(.25,now-v.lastT));
  const casting=(e.bubbleVisualUntil||0)>now;
  const speed=e.slowT>0?.5:1;
  // Cast and glide use the same continuous loop. On a general cast the stride
  // quickens enough to visibly articulate the snout; no clip/phase reset.
  v.floatClock+=dt*(casting?1.7:1)*speed;
  if (Math.hypot(e.x-v.lastX,e.y-v.lastY)>.12) v.movingUntil=now+.16;
  v.lastX=e.x;v.lastY=e.y;v.lastT=now;
  const asleep=e.st==="sleep"||e.sleepT>0;
  if (!asleep && v.asleep) v.wakeUntil=now+1;
  if (!asleep && e.dazeT>2.85 && !v.daze) v.wakeUntil=now+1;
  v.asleep=asleep;
  v.daze=e.dazeT>0;
  let pose="idle", t=0, duration=0;
  if (asleep) {
    const sleepAge=Math.max(0,10-(e.sleepT||10));
    if(sleepAge<.75){pose="sleep_enter";t=sleepAge;duration=.75;}
    else{pose="sleep";t=sleepAge-.75;}
  } else if (v.wakeUntil>now) {pose="wake";t=1-(v.wakeUntil-now);duration=1;}
  else if ((e.breathVisualUntil||0)>now || e.st==="breath") {pose="breath";duration=DREAM_MIST_DURATION;t=e.breathVisualUntil?duration-(e.breathVisualUntil-now):0;}
  else if (e.st==="inhale") {pose="inhale";duration=2.15;}
  else if (e.st==="dash-wind") {pose="wind";duration=.7;}
  else if (e.st==="dash") {pose="dash";}
  else if (casting || (!(e.dazeT>0) && (!e.worldBoss||e.aggro) && v.movingUntil>=now)) {pose="float";}
  if (v.pose!==pose) {v.pose=pose;v.start=now;}
  const name=GROUP[pose],s=critters[name]||critters.baku;
  if (!s) return null;
  const clip=s.clips?.[pose]||{start:0,n:s.n,fps:s.fps};
  if(pose==="inhale"||pose==="wind"||(pose==="breath"&&!e.breathVisualUntil))t=now-v.start;
  else if(pose==="float")t=v.floatClock;
  else if(pose==="idle"||pose==="dash")t=(e.anim??(now-v.start))*speed;
  const fr=clip.start+(duration?progress(t,duration,clip.n):loop(clip.n,Math.floor(t*clip.fps)));
  const lockFace=pose==="breath"||pose==="wind"||pose==="dash"||(pose==="inhale"&&(e.breathAimUntil||0)>now);
  return {s,fr,name,pose,lockFace};
}
