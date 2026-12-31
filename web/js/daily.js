// 每日梦境: one fixed run a day for everyone — the same seed (rooms, route), girl, map, one or two mild changes and a
// blessing, all derived from the local date. The first successfully presented daily battle frame checks the day in: the 7-day
// calendar pays the streak day's reward once a day, a clear adds a bonus; a missed day starts the streak over.
import { CHAR_ORDER, playableHero, CHARS, MAPS, MAP_ORDER } from "./data.js";
import { load, save, settleOnce, checkUnlocks, dailyCheckinProgress } from "./save.js";
import { petState, grantEggs } from "./petsave.js";

const pad = (n) => String(n).padStart(2, "0");
export const dayKey = (d = new Date()) => `${d.getFullYear()}-${pad(d.getMonth() + 1)}-${pad(d.getDate())}`;
const prevKey = (key) => {
  const [y, m, d] = key.split("-").map(Number);
  return dayKey(new Date(y, m - 1, d - 1));
};
// FNV-1a over the date, then a small LCG for the picks
const hash = (s) => {
  let h = 2166136261;
  for (let i = 0; i < s.length; i++) (h ^= s.charCodeAt(i)), (h = Math.imul(h, 16777619));
  return h >>> 0;
};
const lcg = (seed) => () => ((seed = (Math.imul(seed, 1664525) + 1013904223) >>> 0) / 4294967296);

// 梦境祝福: the day's one gift at the start of the run
export const BLESSINGS = {
  card: { name: "灵感涌现", desc: "开局三选一一张 SR 起技能卡" },
  hp: { name: "坚实梦体", desc: "开局生命上限 +2" },
  coins: { name: "梦境盘缠", desc: "开局获得 120 金币" },
  ult: { name: "蓄势待发", desc: "开局大招充满" },
};
// the 7-day streak calendar (day 8 starts the week again); a clear adds DAILY_CLEAR 晶石 on top, once a day
export const DAILY_REWARDS = [
  { gems: 200, text: "200 晶石", icon: "gem" },
  { item: "ur", n: 1, text: "淬灵露 ×1", icon: "dew" },
  { gems: 300, text: "300 晶石", icon: "gem" },
  { egg: "ur", n: 1, text: "UR 宠物蛋 ×1", short: "UR 蛋×1", icon: "egg" },
  { item: "ur", n: 2, text: "淬灵露 ×2", icon: "dew" },
  { gems: 500, text: "500 晶石", icon: "gem" },
  { item: "hur", n: 1, text: "流彩晶 ×1", icon: "flow" },
];
export const DAILY_CLEAR = 300;

/** today's (or any date's) dream: { key, seed, cid, map, changes, blessing } */
export function dailyOf(key = dayKey()) {
  const seed = hash("infinite-dream:" + key), r = lcg(seed);
  // Keep registry order and consume exactly one roll, even when a pending
  // definition is present. Daily guests need not be owned by this player.
  const roster = CHAR_ORDER.filter(playableHero);
  const cid = roster[Math.floor(r() * roster.length)], map = MAP_ORDER[Math.floor(r() * MAP_ORDER.length)];
  const changes = r()<.5 ? {bullet:1.05} : {speed:1.05};
  if(r()<.55)changes.coins=.9;
  const bk = Object.keys(BLESSINGS), blessing = bk[Math.floor(r() * bk.length)];
  return { key, seed: seed % 1e9, cid, map, changes, blessing };
}

/** the saved calendar: { last, streak, days: { [key]: { runs, win, best } } } (old days pruned to the last 40) */
export function dailyState() {
  const m = load();
  const d = (m.daily = m.daily && typeof m.daily === "object" ? m.daily : {});
  d.days = d.days && typeof d.days === "object" ? d.days : {};
  d.streak = Math.max(0, d.streak | 0);
  d.totalCheckins = dailyCheckinProgress(m);
  return d;
}
/** the streak as of today: a gap since the last check-in breaks it (shown as 0 until today's run) */
export function streakNow(key = dayKey()) {
  const d = dailyState();
  if (!d.last) return 0;
  return d.last === key || d.last === prevKey(key) ? d.streak : 0;
}
/** which calendar slot today's check-in fills (0..6) */
export function todaySlot(key = dayKey()) {
  const d = dailyState(), s = d.last === key ? d.streak : streakNow(key) + 1;
  return (s - 1) % 7;
}
export const checkedToday = (key = dayKey()) => dailyState().last === key;

/** the run start's 梦境祝福 (host): applied to every player once */
export function applyBlessing(g, id) {
  for (const p of g.players) {
    if (id === "hp") (p.maxHp += 2), (p.hp = p.maxHp);
    if (id === "coins") p.coins += 120;
    if (id === "ult") p.ult = 1;
    // an SR-and-up pick: queued behind a 开局选卡 talent's offer if one is already open
    if (id === "card") g.cardOffers[p.id]?.length ? (p.startCards = (p.startCards || 0) + 1) : g.offerCards(p, 3, "SR");
  }
}

/** Exactly one entry receipt, committed with the reward in the main save.
 * Call only after the first visible battle frame, never during loading.
 * A fresh load across midnight uses the actual entry day; a stale resume
 * may not claim the next day. Previously settled rewards remain valid. */
export function dailyEntryReward({runKey,resume=false}={}) {
  const today=dayKey(),d=dailyState();
  if(!runKey || (resume&&runKey!==today) || d.last>=today || d.days[today]?.checked)return null;
  try {
    return settleOnce(()=>{
      const day=(d.days[today]??={runs:0,win:false,best:0});
      d.streak=d.last===prevKey(today)?d.streak+1:1;
      d.last=today;day.checked=true;d.totalCheckins=Math.min(7,d.totalCheckins+1);
      const rw=DAILY_REWARDS[(d.streak-1)%DAILY_REWARDS.length];
      grant(rw);
      // Award the seven-check-in hero even if the player immediately exits.
      // The existing lobby queue presents the unlock on return.
      checkUnlocks();
      const keys=Object.keys(d.days).sort();
      for(const k of keys.slice(0,Math.max(0,keys.length-40)))delete d.days[k];
      return {ok:true,key:today,streak:d.streak,text:rw.text};
    });
  } catch {return {ok:false};}
}

/** A run has ended: record its result and the independent first-clear bonus.
 * Never grants a check-in as a settlement side effect. */
export function finishDaily(key, win, rooms) {
  const d = dailyState(), today = dayKey(), rows = [];
  const day = (d.days[key] = d.days[key] || { runs: 0, win: false, best: 0 });
  day.runs++;
  day.best = Math.max(day.best, rooms | 0);
  if (win && !day.win) {
    day.win = true;
    if (key === today) (load().tokens += DAILY_CLEAR), rows.push(["每日通关", `+${DAILY_CLEAR} 晶石`]);
  }
  const keys = Object.keys(d.days).sort();
  for (const k of keys.slice(0, Math.max(0, keys.length - 40))) delete d.days[k];
  save();
  return rows;
}
function grant(rw) {
  const m = load();
  if (rw.gems) m.tokens += rw.gems;
  if (rw.item) {
    const ps = petState(); // (one read: petState() re-normalizes the save object each call)
    ps.items[rw.item] = (ps.items[rw.item] || 0) + rw.n;
  }
  if (rw.egg) grantEggs(rw.n, rw.egg, "每日梦境");
  save();
}
export const dailyName = (dd) => `${CHARS[dd.cid].short} · ${MAPS[dd.map].name}`;
