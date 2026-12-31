// Dream Continent only. Physical region IDs are save-stable: isle is ID 3,
// but the latest difficulty tier. Multipliers use the unscaled Game enemy HP,
// not the character's level or any selected Nightmare contracts.
const row=(normal,elite,boss,pace,extraBossHit,extraMobHit)=>Object.freeze({normal,elite,boss,pace,extraBossHit,extraMobHit});
export const WORLD_DANGER=Object.freeze([
  row(.85,.85,.82,.83,0,0), // grass: mainline 10
  row(1.25,1.30,1.32,.94,0,0), // ice: 15
  row(2.00,1.95,2.05,.98,0,0), // lava: 25
  row(10.00,8.80,8.80,1.10,1,1), // isle: 65
  row(3.25,3.00,3.05,1.02,1,0), // desert: 35
  row(4.70,4.50,4.40,1.05,1,1), // forest: 45
  row(6.80,6.40,6.30,1.08,1,1), // cloud: 55
]);
/** Called exactly once by the world spawn path; base hp already includes
 * Game's elite/co-op multipliers. Boss summons are lighter support enemies. */
export function scaleWorldEnemy(e,region,role=e.boss?"boss":e.elite?"elite":"normal",eventMul=1){
  const k=WORLD_DANGER[region];
  if(!k)return e;
  const mul=role==="add"?Math.sqrt(k.normal):role==="event"?Math.max(eventMul,1.2*k.elite):k[role];
  e.region=region;
  e.hp=e.maxHp=e.hp*mul;
  if(e.shieldMax)e.shieldHp=e.shieldMax=e.hp*.5;
  if(e.boss)e.pace=k.pace;
  return e;
}
// Player HP/shield are integer pips. Additional late-region direct or
// projectile damage is predictable; no hidden rolls and no scaling of terrain.
export function worldEnemyHit(n,e){
  const k=WORLD_DANGER[e?.region];
  return !k||n<=0?n:n+(e.boss?k.extraBossHit:k.extraMobHit);
}

// The final region's signature sleep phases must actually be encountered,
 // even if a very strong visit's burst crosses both thresholds in one frame.
 // Once the phase changes, real damage can continue; no permanent immunity.
export function capWorldBakuHit(e,n){
  if(e?.type!=="boss_baku"||!e.worldBoss)return n;
  const phase=e.phase??1, floor=phase<2?e.maxHp*.66:phase===2?e.maxHp*.33:0;
  return Math.min(n,Math.max(0,e.hp-floor));
}
