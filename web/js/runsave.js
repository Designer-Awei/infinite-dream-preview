// Only the active story owns the run module. Replays and settled boss retries
// live with their receipts in main, so other modes never replace this snapshot.
import { load, save } from "./save.js";
import { MAPS, CHARS } from "./data.js";
import { el } from "./util.js";
import { uiRoot, btn } from "./ui.js";

const KEY = "ai-girls-dungeon-run-v1";
// what is carried over: the run's own state on the game and on the player (everything else is rebuilt by the room)
const G_KEYS = ["roomIdx", "route", "runStats", "seen", "killedTypes", "curiosFound", "raresSeen", "curseHp", "curses", "time"];
const P_KEYS = ["buff","skillCd","dashCd","atkCd","shieldT","lastHit","pet","hp", "maxHp", "shield", "maxShield", "core", "st", "cards", "fusions", "links", "coins", "cubes", "ult", "revives", "kills", "reactions", "orbs", "barrier", "startCards"];
const pick = (o, keys) => Object.fromEntries(keys.filter((k) => o[k] !== undefined).map((k) => [k, o[k]]));

/** may this run be checkpointed? (solo PVE only: not online, the arena or the pet trial) */
export function canCheckpoint(app) {
  const g = app.game;
  return !!(g && g.mode==="solo" && !g.world && !g.pvp && !g.petTrial && !g.opt.daily && !g.opt.trial &&
    !app.ended && app.cfg && g.roomIdx>=0);
}
export function saveRun(app, victory=false) {
  if(!canCheckpoint(app))return;
  const g=app.game, p=app.me, m=load(), cfg=app.cfg;
  if(g.restoring)return;
  const d={v:1, at:Date.now(), victory, seconds:app.progressSession.seconds,
    cfg:{mode:"solo",pvp:false,seed:cfg.seed,players:cfg.players,myId:cfg.myId,opt:cfg.opt||{}},
    game:pick(g,G_KEYS),player:pick(p,P_KEYS),offers:g.cardOffers[p.id]||null,
    petGranted:app.petGranted||0};
  const raw=JSON.stringify(d);
  if(g.opt.replay) { m.story.replay=JSON.parse(raw); save(); }
  else localStorage.setItem(KEY,raw);
}
export function loadRun(replay=false) {
  const s=load().story;
  if(replay)return s.replay||null;
  try {
    const d=JSON.parse(localStorage.getItem(KEY)||"null");
    if(d?.v===1 && d.cfg && d.game && receipt(d)!==s.closed)return d;
  }catch{}
  return s.retry||null;
}
const receipt=d=>d.cfg.seed+"-"+d.at;
export function closeRun(g, retry) {
  const s=load().story, replay=g.opt.replay, d=loadRun(replay);
  if(d?.cfg.seed!==g.seed)return;
  if(s.liveXP)delete s.liveXP[replay?"replay":"main"];
  if(s.purchases)delete s.purchases[replay?"replay":"main"];
  if(!replay) s.closed=receipt(d);
  // First six rooms have been paid. Keep the entry character and route, but
  // make the next payout depend only on new combat in this room.
  if(retry) {
    d.retry=true; d.seconds=0; d.petGranted=0;
    Object.assign(d.game,{seen:{},killedTypes:{},curiosFound:[],runStats:{
      rooms:6,kills:0,elites:0,reactions:0,boss:false,dmg:0,coins:0,paidRooms:6}});
  }
  s[replay?"replay":"retry"]=retry?d:null;
}
export function clearRun() { localStorage.removeItem(KEY); load().story.retry=null;save(); }
export function cleanReceipt() {
  const d=JSON.parse(localStorage.getItem(KEY)||"null");
  if(d && receipt(d)===load().story.closed)localStorage.removeItem(KEY);
}
/** put a checkpoint back onto a freshly built game (players added, before any room is loaded) */
export function restoreRun(app, d) {
  const g = app.game, p = app.me;
  Object.assign(g, JSON.parse(JSON.stringify(d.game)));
  Object.assign(p, JSON.parse(JSON.stringify(pick(d.player, P_KEYS))));
  // Old checkpoints may contain unpaid optional-mode rewards. Ignore those
  // retired counters, preserve every already-settled account balance.
  delete g.runStats.riftDeclines;
  delete g.runStats.riftEggs;
  const live=load().story.liveXP?.[g.opt.replay?"replay":"main"];
  app.petGranted=Math.max(d.petGranted||0,live?.seed===g.seed ? live.total : 0);
  const idx = g.roomIdx;
  app.progressSession.seconds=d.seconds||0;
  g.restoring=true;
  g.loadRoom(idx, g.roomDef(idx));
  g.restoring=false;
  if(d.offers) g.cardOffers[p.id]=d.offers;
  const purchases=load().story.purchases?.[g.opt.replay?"replay":"main"];
  if(g.npc && purchases?.key===g.seed+"-"+idx)g.npc.bought=purchases.ids.slice();

}
/** lobby: "continue the unfinished run?" (继续 / 放弃) */
export function offerResume(app, onDrop) {
  const d = loadRun();
  if (!d || document.querySelector(".resume-md")) return;
  const o = d.cfg.opt || {}, floor = (d.game.roomIdx || 0) + 1, me = d.cfg.players.find((q) => q.id === d.cfg.myId) || d.cfg.players[0];
  const where = o.stage ? "主线第 "+o.stage+" 关 · 房间 "+floor+" / 7" : o.endless ? `无尽回廊 · 第 ${floor} 层` : `${(MAPS[o.map] || MAPS.grass).name} · 第 ${floor} / 7 层`;
  const cards = Object.values(d.player.cards || {}).reduce((a, n) => a + n, 0);
  const md = el("div", "modal resume-md");
  md.addEventListener("pointerdown", (e) => e.target === md && md.remove());
  md.innerHTML = `<div class="panel resume-p"><h2 class="outline">继续冒险</h2>
    <div class="rs-where o1">${where}</div>
    <div class="rs-info"><span>${CHARS[me.cid]?.name || ""}</span><span>生命 ${d.player.hp}/${d.player.maxHp}</span><span>金币 ${d.player.coins || 0}</span><span>技能卡 ${cards}</span></div>
    <div class="rs-tip">从这个房间入口继续 · 重开将放弃本局临时构筑</div><div class="row rs-acts"></div></div>`;
  md.querySelector(".rs-acts").append(
    btn(o.stage?"整关重打":"结算并放弃", "gray", () => {
      app.resumeRun(d);
      if(!app.ended) app.endRun(false,true);
      md.remove();
      if(app.ended && o.stage)app.startSolo({stage:o.stage});
      else onDrop?.();
    }),
    btn("继续", "", () => {
      md.remove();
      app.resumeRun(d);
    }),
  );
  uiRoot().appendChild(md);
}
