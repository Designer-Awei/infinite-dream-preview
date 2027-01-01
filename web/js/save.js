// Meta progression kept in the player's own browser (no account needed).
import { initializeStory, guardPercent, syncPets, clearTalentOverlap } from "./campaign.js";
import { START_CHARS, START_TOKENS, UNLOCKS, GACHA, CHAR_ORDER, LOADOUT_SLOTS } from "./data.js";

import { progressFromXP, MAX_CHARACTER_XP } from "./progression.js";
import { collectionBonuses } from "./collection.js";
import { normalizePets, equippedPet } from "./petdata.js";
import { SAVE_MODULES } from "./savemodules.js";
import { saveManager } from "./savemanager.js";

export const PLAYER_NAME_MAX = 8;
const KEY = "ai-girls-dungeon-v1";
const fresh = () => ({
  tokens: START_TOKENS,
  chars: [...START_CHARS],
  talents: {}, // id -> level
  cards: [], // unlocked locked-cards
  stats: { kills: 0, pulls: 0, reactions: 0, bossKills: 0, runs: 0, best: 0 },
  pity: 0,
  pity10: 0,
  sel: "deepseek",
  name: "",
  sound: true,
  music: true,
  seenUnlock: [],
  loadout: null, // cid -> [ssr talent id | null] (one page per character)
  maps: {}, // map id -> clears
  pets: { owned: {}, equipped: null },
});

let mem = null, batching = false, lastWritten = null;
// Timed lobby effects must never flush an old profile over an import or another tab.
export function profileCurrent() {
  try { return !!mem && localStorage.getItem(KEY) === lastWritten; }
  catch { return false; }
}
function writeMain() {
  const text=serialize();
  saveManager.write(KEY,text);
  lastWritten=text;
}
const serialize = () => JSON.stringify(mem);
export function load() {
  if (mem) return mem;
  let legacy=false;
  try {
    lastWritten=localStorage.getItem(KEY);
    const s = JSON.parse(lastWritten || "null");
    legacy=!!s;
    mem = Object.assign(fresh(), s || {});
    // Preview-only transfer metadata is no longer interpreted. Known progress is unaffected.
    delete mem.__transferExtras;
    mem.stats = Object.assign(fresh().stats, (s && s.stats) || {});
  } catch {
    mem = fresh();
  }
  let retired;
  mem.pets = normalizePets(mem.pets, ids=>{ retired=ids; });
  const migrated=!mem.story, refreshed=!!mem.story && (!mem.story.trialHigh || mem.story.buildZone==null);
  initializeStory(mem,legacy);
  if (retired) {
    // UIDs and credit are one atomic main-key update. Only then remove
    // dispatches. The home loader also ignores pets absent after an interruption.
    try {
      writeMain();
      const homeKey = SAVE_MODULES.find(m=>m.id==="home").key;
      const h = JSON.parse(localStorage.getItem(homeKey) || "null");
      if (h?.v===1 && h.slots?.some(s=>retired.has(s.uid))) {
        h.slots = h.slots.filter(s=>!retired.has(s.uid));
        saveManager.write(homeKey,JSON.stringify(h));
      }
    } catch (err) { console.warn("宠物仓库未完成保存",err.code); }
  }
  // first time with loadouts: put the SSR talents the player already owns on every page (they used to be always on)
  if (!mem.loadout) {
    const own = GACHA.pool.filter((it) => it.eq && mem.talents[it.id]).map((it) => it.id).slice(0, LOADOUT_SLOTS);
    mem.loadout = {};
    for (const id of CHAR_ORDER) mem.loadout[id] = [...own, null, null].slice(0, LOADOUT_SLOTS);
    mem.maps = mem.maps || {};
    if (mem.stats.bossKills) mem.maps.grass = mem.maps.grass || mem.stats.bossKills;
    save();
  }
  // the starters are always owned (they have no unlock condition)
  if (Array.isArray(mem.chars) && START_CHARS.some((id) => !mem.chars.includes(id))) mem.chars = [...new Set([...START_CHARS, ...mem.chars])];
  if(clearTalentOverlap(mem))save();
  if(migrated || refreshed) {
    checkUnlocks();
    save();
  }
  if (!mem.name) {
    mem.name = "玩家" + Math.floor(1000 + Math.random() * 9000);
    save();
  }
  return mem;
}
// Defer nested writes (XP, pets, codex, check-in) until the full settlement is ready.
export function settleOnce(fn) {
  const before=serialize();
  batching=true;
  try {
    const result=fn();
    syncPets(mem);
    clearTalentOverlap(mem);
    writeMain();
    return result;
  } catch(e) {
    mem=JSON.parse(before);
    mem.pets=normalizePets(mem.pets);
    throw e;
  } finally { batching=false; }
}
export function save() {
  if (batching) return;
  if (mem?.story) {syncPets(mem);clearTalentOverlap(mem);}
  try {
    const text=serialize();
    localStorage.setItem(KEY,text);
    lastWritten=text;
  } catch {}
}
export const characterProgress = cid => progressFromXP(load().characterXP?.[cid]);
export function grantCharacterXP(cid, amount) {
  const before = characterProgress(cid);
  if (!CHAR_ORDER.includes(cid) || !Number.isFinite(amount) || amount <= 0) return { gained: 0, before, after: before };
  const m = load(), total = Math.min(MAX_CHARACTER_XP, before.total + Math.floor(amount));
  m.characterXP = m.characterXP && typeof m.characterXP === "object" && !Array.isArray(m.characterXP) ? m.characterXP : {};
  m.characterXP[cid] = total; save();
  return { gained: total - before.total, before, after: progressFromXP(total) };
}
export const talent = (id) => load().talents[id] || 0;

/** the loadout page of one character (always LOADOUT_SLOTS long; unowned entries are dropped) */
export function loadoutOf(cid) {
  const m = load();
  const n = slotsOf(cid);
  const page = ((m.loadout && m.loadout[cid]) || []).map((id) => (id && m.talents[id] ? id : null));
  while (page.length < n) page.push(null);
  return page.slice(0, n);
}
/** 2 SSR slots, 3 with that girl's 梦核 */
export const slotsOf = () => LOADOUT_SLOTS; // 梦核 now strengthens the ult instead of adding a slot
export function setLoadout(cid, page) {
  const m = load();
  m.loadout = m.loadout || {};
  m.loadout[cid] = page.slice(0, slotsOf(cid));
  save();
}
/**
 * Everything the simulation needs to know about one player's meta progression, so the host can build
 * every player from their own save: passive talents (N/R/SR, always on), the equipped SSR page, unlocked cards.
 */
export function makeKit(cid) {
  const m = load(), tal = {}, eq = {};
  for (const it of GACHA.pool) {
    const lv = m.talents[it.id] || 0;
    if (!lv) continue;
    if (it.eq) continue;
    tal[it.id] = lv;
  }
  for (const id of loadoutOf(cid)) if (id) eq[id] = m.talents[id] || 1;
  return { guard:guardPercent(m), petUid:m.pets.equipped, tal, eq, level: characterProgress(cid).level, collection: collectionBonuses(m.curios), cards: [...m.cards], core: (m.cores || {})[cid] ? 1 : 0, pet: equippedPet(m), title: (m.titles && m.titles.eq) || null };
}

/** Permanent unlock progress is capped at seven distinct daily check-ins.
 * Existing checked days and the recorded streak are valid migration evidence. */
export function dailyCheckinProgress(m = load()) {
  const d = m.daily || {}, count = Object.values(d.days || {}).filter(day => day?.checked === true).length;
  return Math.min(7, Math.max(0, Math.floor(Number(d.totalCheckins) || 0), Math.floor(Number(d.streak) || 0), count));
}
export function heroUnlockAmount(u, m = load()) {
  if (u.stage) return m.story.high || 0;
  if (u.daily) return dailyCheckinProgress(m);
  if (u.exchange) return m.stash || 0;
  return u.stat ? m.stats[u.stat] || 0 : 0;
}
/** Check unlock conditions; returns newly unlocked char ids. */
export function checkUnlocks() {
  const m = load(), out = [];
  for (const id of CHAR_ORDER) {
    if (m.chars.includes(id)) continue;
    const u = UNLOCKS[id];
    if (u && (u.stat || u.stage || u.daily) && heroUnlockAmount(u,m) >= u.need) {
      m.chars.push(id);
      out.push(id);
    }
  }
  if (out.length) save();
  return out;
}
export function unlockProgress(id) {
  const u = UNLOCKS[id];
  if (!u || load().chars.includes(id)) return 1;
  if (u.worldCost) return 0; // Material exchange is explicit, never an automatic grant.
  return Math.min(1, heroUnlockAmount(u) / u.need);
}

export function redeemCharacter(id) {
  const m = load(), rule = UNLOCKS[id];
  if (!rule?.exchange || m.chars.includes(id)) return {ok:false, reason:"不可重复兑换"};
  if (!Number.isFinite(m.stash) || m.stash < rule.need) return {ok:false, reason:"积攒点不足"};
  m.stash -= rule.need;
  (m.redeemedChars ??= {})[id] = true;
  m.chars.push(id);
  m.sel = id;
  save();
  return {ok:true};
}

/** what an SSR pull gives once every SSR is maxed */
export const STASH_ITEM = { id: "cardgold", r: "SSR", name: "积攒点 +1", desc: "SSR 已全部收齐，这张转化为 1 点积攒", max: 1 };
/** Spend one workshop exchange card on an SSR level or one stash point. */
export function redeemExchangeCard(id) {
  const m=load(),ms=mineState();if(!(ms.cards>0))return{ok:false,reason:'没有兑换卡'};
  if(id===STASH_ITEM.id){ms.cards--;m.stash=(m.stash||0)+1;save();return{ok:true,stash:true,name:STASH_ITEM.name};}
  const it=GACHA.pool.find(it=>it.id===id&&it.r==='SSR');
  if(!it)return{ok:false,reason:'无效兑换'};
  const lv=m.talents[id]||0;if(lv>=it.max)return{ok:false,reason:'已满级'};
  ms.cards--;m.talents[id]=lv+1;if(it.card&&!m.cards.includes(it.card))m.cards.push(it.card);save();
  return{ok:true,name:it.name,level:lv+1};
}
/** every SSR owned at max level (from then on SSR pulls become 积攒点) */
export const ssrDone = () => {
  const m = load();
  return GACHA.pool.filter((p) => p.r === "SSR").every((p) => (m.talents[p.id] || 0) >= p.max);
};
/** every card in the pool at max level (the lobby stops showing a pull count) */
export const gachaDone = () => {
  const m = load();
  return GACHA.pool.every((p) => (m.talents[p.id] || 0) >= p.max);
};
/** One gacha pull with pity. Returns {item, dup, refund}. */
export function pull(rand = Math.random) {
  const m = load();
  m.pity++;
  m.pity10++;
  m.stats.pulls++;
  let r;
  if (m.pity >= GACHA.pity) r = "SSR";
  else {
    const x = rand();
    const { N, R: Rr, SR } = GACHA.rates;
    r = x < N ? "N" : x < N + Rr ? "R" : x < N + Rr + SR ? "SR" : "SSR";
    if (m.pity10 >= 10 && (r === "N" || r === "R")) r = "SR";
  }
  if (r === "SSR") m.pity = 0;
  if (r === "SR" || r === "SSR") m.pity10 = 0;
  // SSR never repeats: only SSRs that aren't owned / maxed can come out; once every SSR is maxed an SSR pull turns into
  // one 积攒点 (stash point), saved without a cap. N/R/SR may repeat and refund crystals when maxed.
  let pool = GACHA.pool.filter((p) => p.r === r);
  if (r === "SSR") {
    pool = pool.filter((p) => (m.talents[p.id] || 0) < p.max);
    if (!pool.length) {
      m.stash = (m.stash || 0) + 1;
      return { item: STASH_ITEM, r, dup: false, refund: 0, stash: true, lv: m.stash };
    }
  }
  const item = pool[Math.floor(rand() * pool.length)];
  const lv = m.talents[item.id] || 0;
  let dup = false, refund = 0;
  if (lv >= item.max) {
    dup = true;
    refund = GACHA.refund[r];
    m.tokens += refund;
  } else {
    m.talents[item.id] = lv + 1;
    if (item.card && !m.cards.includes(item.card)) m.cards.push(item.card);
  }
  return { item, r, dup, refund, lv: m.talents[item.id] || 0 };
}

// ---------------------------------------------------------------- save transfer (runtime storage stays independent)
export const exportSave = () => saveManager.export().code;
export const parseSave = code => saveManager.prepare(code).snapshot.modules.main.data;
export function importSave(code) {
  saveManager.apply(saveManager.prepare(code));
  return load();
}
saveManager.connect({
  flush: () => {
    load();
    const text = serialize();
    localStorage.setItem(KEY, text);
    lastWritten=text;
    if (localStorage.getItem(KEY) !== text) throw new Error('主存档保存后回读失败');
  },
  invalidate: () => { mem = lastWritten = null; },
});

// ---------------------------------------------------------------- 梦境矿场 (mine) meta
export function mineState() {
  const m = load();
  if (!m.mine) m.mine = {};
  const s = m.mine;
  s.shovels = Object.assign({ cu: 1, ag: 0, au: 0 }, s.shovels || {});
  s.up = Object.assign({ drill: 0, battery: 0, bag: 0, armor: 0, radar: 0, beacon: 0, tank: 0, dr: 0 }, s.up || {});
  s.mats = s.mats || 0;
  s.stars = s.stars || 0;
  s.cards = s.cards || 0;
  s.best = s.best || 0;
  s.dives = s.dives || 0;
  if (s.freeAt == null) s.freeAt = Date.now();
  return s;
}
/** free copper shovels pile up (one every FREE_SHOVEL_HOURS, up to the cap) until the player claims them into stock.
 *  returns ms until the next one (0 while the pile is full: the clock waits) */
export function refreshFreeShovels(hours, cap) {
  const s = mineState(), per = hours * 3600e3, now = Date.now();
  s.freePend = s.freePend || 0;
  while (s.freePend < cap && now - s.freeAt >= per) (s.freePend++), (s.freeAt += per);
  if (s.freePend >= cap) s.freeAt = now;
  save();
  return s.freePend >= cap ? 0 : per - (now - s.freeAt);
}
/** move the pending free shovels into stock; returns how many */
export function claimFreeShovels() {
  const s = mineState(), n = s.freePend || 0;
  s.shovels.cu += n;
  s.freePend = 0;
  save();
  return n;
}

/** Repeatable resource sink; no currency round trip, no fractional or negative exchanges. */
export function refineOre(batches = 1) {
  if (!Number.isSafeInteger(batches) || batches < 1 || batches > 10) return false;
  const ms = mineState(), cost = batches * 20;
  if (ms.mats < cost) return false;
  ms.mats -= cost; ms.stars += batches; save(); return true;
}

/** 每日委托: today's three quests (regenerated when the local date changes) */
export function mineQuests(gen) {
  const s = mineState(), day = new Date().toDateString();
  if (!s.quests || s.quests.day !== day) s.quests = { day, list: gen(s) };
  return s.quests.list;
}
