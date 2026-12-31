// 梦境航线：单人主线每局生成一张 7 步分支路线，每一步在 2～3 个房间里选 1 个。
// 节点全部复用现有房间：战斗 / 精英 / 补给 / 首领，加上三种轻量新房间：事件（一次选择）、挑战（战斗 + 一条规则，
// 清场多拿一次选卡）、宝藏（一小波怪，必出轮换稀有怪，道具更多）。
import { RUN, CURSES } from "./data.js";
import { rng } from "./util.js";
import { PAL } from "../pixelfx/core/color.js";

export const NODE = {
  combat: { name: "战斗", col: "#d8d0c0" },
  elite: { name: "精英", col: "#ff8a5a" },
  shop: { name: "补给", col: "#7dffb0" },
  event: { name: "事件", col: "#c8a0ff" },
  challenge: { name: "挑战", col: "#ff5a6a" },
  nest: { name: "巢穴", col: "#9ad84a" },
  treasure: { name: "宝藏", col: "#ffd84a" },
  boss: { name: "首领", col: "#ff5a5a" },
};
/** each kind of room gets its own portal colour (an 8-step pixelfx ramp) */
export const PORTAL_PAL = {
  combat: PAL.metal, elite: PAL.fire, shop: PAL.heal, event: PAL.arcane, challenge: PAL.blood, nest: PAL.leaf, treasure: PAL.gold, boss: PAL.shadow,
};
export const CHALLENGES = {
  timer: { name: "限时清场", desc: "60 秒内清场；超时敌人消散，但拿不到额外选卡" },
  noshield: { name: "护盾停转", desc: "本房间护盾不会自动恢复" },
  elite: { name: "精英潮", desc: "所有敌人都是精英，波次减少" },
  swarm: { name: "怪潮", desc: "每波敌人数量 +50%" },
};
export const STEPS = 7;

/** a route: cols[step] = nodes {kind, next:[indices into cols[step+1]], challenge?}. step 0 = fight, step 6 = boss */
export function makeRoute(seed) {
  const r = rng(seed * 7 + 99);
  const cols = [[{ kind: "combat" }]];
  for (let s = 1; s < STEPS - 1; s++) {
    const n = s === 1 ? 2 : r.int(2, 3), col = [];
    for (let i = 0; i < n; i++) col.push({ kind: pickKind(r, s) });
    cols.push(col);
  }
  cols.push([{ kind: "boss" }]);
  // at least one supply on step 2 or 5, at least one elite on step 3 or 4, at most one event per column
  const ensure = (steps, kind) => {
    if (steps.some((s) => cols[s].some((n) => n.kind === kind))) return;
    const s = steps[r.int(0, steps.length - 1)];
    cols[s][r.int(0, cols[s].length - 1)].kind = kind;
  };
  ensure([2, 5], "shop");
  ensure([3, 4], "elite");
  for (const col of cols) {
    let ev = 0;
    for (const n of col) if (n.kind === "event" && ev++) n.kind = "combat";
  }
  // the rooms of one step are all different kinds, so the portals of a fork are always a real choice
  for (let s = 1; s < STEPS - 1; s++) {
    const used = new Set();
    for (const n of cols[s]) {
      if (used.has(n.kind)) n.kind = pickKind(r, s, used);
      used.add(n.kind);
    }
  }
  for (const col of cols) for (const n of col) if (n.kind === "challenge") n.challenge = r.pick(Object.keys(CHALLENGES));
  // links: every node reaches 1~2 neighbours in the next column and every next node is reachable (no crossing lines)
  for (let s = 0; s < STEPS - 1; s++) {
    const a = cols[s], b = cols[s + 1];
    a.forEach((n, i) => {
      const lo = Math.floor((i * b.length) / a.length), hi = Math.ceil(((i + 1) * b.length) / a.length) - 1;
      n.next = [];
      for (let j = lo; j <= Math.max(lo, hi); j++) n.next.push(j);
    });
    b.forEach((_, j) => {
      if (!a.some((n) => n.next.includes(j))) a.reduce((best, n, i) => (Math.abs(i / a.length - j / b.length) < Math.abs(best.i / a.length - j / b.length) ? { n, i } : best), { n: a.at(0), i: 0 }).n.next.push(j);
    });
    a.forEach((n) => n.next.sort((x, y) => x - y));
  }
  return { cols, step: 0, at: 0, path: [0], choices: 0 };
}
function pickKind(r, s, not = null) {
  const w = s <= 1 ? { combat: 4, event: 2, treasure: 1, challenge: 1 } : { combat: 3, event: 2, challenge: 2, treasure: 1.2, nest: s >= 2 ? 1.3 : 0, elite: s >= 3 ? 1.5 : 0, shop: s === 2 || s === 5 ? 2 : 0.3 };
  const ks = Object.keys(w).filter((k) => w[k] > 0 && !(not && not.has(k)));
  return r.weighted(ks, (k) => w[k]);
}

/** the room definition for a node on step s (combat difficulty follows the step, like the old fixed run) */
export function nodeRoom(node, s, seed) {
  const fights = RUN.filter((d) => d.kind === "combat"), byStep = [0, 0, 1, 2, 2, 3, 3];
  const base = fights.at(Math.min(fights.length - 1, byStep.at(s)));
  const r = rng(seed + s * 131);
  switch (node.kind) {
    case "shop": return { kind: "shop" };
    case "boss": return RUN.at(-1);
    case "event": return { kind: "event", event: r.pick(Object.keys(EVENTS)), items: 0 };
    case "treasure": return { kind: "combat", waves: [base.waves.at(0).slice(0, 4)], items: 4, treasure: true };
    // 精英巢穴: a small first wave plus three of the map's nests (game.spawnWave); its chest offers SR and up
    case "nest": return { kind: "combat", nest: true, waves: [base.waves.at(0).slice(0, 3)], items: 2 };
    case "elite": {
      // the next step's fight, every third foe an elite
      const d = fights.at(Math.min(fights.length - 1, byStep.at(s) + 1));
      return { ...d, elite: true, waves: d.waves.map((w) => w.map((k, i) => (i % 3 === 0 ? k.replace("*", "") + "*" : k))) };
    }
    case "challenge": {
      const c = node.challenge, d = { ...base, challenge: c };
      if (c === "elite") d.waves = base.waves.slice(0, 2).map((w) => w.slice(0, 4).map((k) => k.replace("*", "") + "*"));
      if (c === "swarm") d.waves = base.waves.map((w) => [...w, ...w.slice(0, Math.ceil(w.length / 2))]);
      if (c === "timer") d.timeLimit = 60;
      if (c === "noshield") d.noShield = true;
      return d;
    }
    default: return base;
  }
}

/** the visitor who hosts each event (sprite rows in assets/npc/npc.json) and what it says after the choice */
export const NPCS = {
  altar: { name: "祭坛巫女", bye: "愿星光指引你。" },
  gamble: { name: "骰子狐", bye: "下次再来玩呀～" },
  spring: { name: "泉之精灵", bye: "一路顺风～" },
  curse: { name: "宝箱怪", bye: "嘎吱……" },
  merchant: { name: "奇遇商人", bye: "有缘再会，旅人～" },
  slot: { name: "老虎机", bye: "叮叮当～欢迎下次光临！" },
  bloodpact: { name: "血契商人", bye: "契约已成……愿你承受得住。" },
};

// Slot symbols preserve their original order for the reel artwork.
export const SLOT_SYMS = [
  { id: "cherry", name: "樱桃" },
  { id: "seven", name: "7" },
  { id: "star", name: "星星" },
  { id: "heart", name: "爱心" },
  { id: "skull", name: "骷髅" },
];
/** what three reels pay: { kind, text, coins, card?, heal?, maxHp?, hurt?, curse? } (coins may be negative) */
export function slotPayout(reels) {
  const ids = reels.map((i) => SLOT_SYMS[i].id), cnt = {};
  for (const k of ids) cnt[k] = (cnt[k] || 0) + 1;
  const three = Object.keys(cnt).find((k) => cnt[k] === 3), two = Object.keys(cnt).find((k) => cnt[k] === 2);
  if (three === "seven") return { kind: "jackpot", text: "大奖！+100 金币，再挑一张 SSR 卡", coins: 100, card: "SSR" };
  if (three === "cherry") return { kind: "win", text: "三连樱桃！+60 金币", coins: 60 };
  if (three === "star") return { kind: "win", text: "三连星星！离开时挑一张卡", coins: 0, card: "SR" };
  if (three === "heart") return { kind: "win", text: "三连爱心！生命上限 +1 并回满", coins: 0, maxHp: 1 };
  if (three === "skull") return { kind: "curse", text: "三连骷髅……扣 1 点生命，背上一个随机诅咒", coins: 0, hurt: 1, curse: true };
  if (two === "seven") return { kind: "small", text: "两个 7！+40 金币", coins: 40 };
  if (two === "cherry") return { kind: "small", text: "两颗樱桃，+30 金币", coins: 30 };
  if (two === "star") return { kind: "small", text: "两颗星星，+25 金币", coins: 25 };
  if (two === "heart") return { kind: "small", text: "两颗爱心，回复 1 点生命", coins: 0, heal: 1 };
  if (two === "skull") return { kind: "curse", text: "两个骷髅，再被吞掉 15 金币", coins: -15 };
  return { kind: "miss", text: "落空了……", coins: 0 };
}

// Fixed outcome probabilities (percent, total 100). The reels merely reveal
// the preselected result. 0 matched means all three must be different, since
// the existing two-symbol combinations also have payouts.
export const SLOT_OUTCOMES = [
  { id: "miss", w: 30, count: 0 },
  { id: "cherry2", w: 11, count: 2, sym: 0 },
  { id: "seven2", w: 5, count: 2, sym: 1 },
  { id: "star2", w: 10, count: 2, sym: 2 },
  { id: "heart2", w: 12, count: 2, sym: 3 },
  { id: "skull2", w: 8, count: 2, sym: 4 },
  { id: "cherry3", w: 8, count: 3, sym: 0 },
  { id: "seven3", w: 2, count: 3, sym: 1 },
  { id: "star3", w: 5, count: 3, sym: 2 },
  { id: "heart3", w: 4, count: 3, sym: 3 },
  { id: "skull3", w: 5, count: 3, sym: 4 },
];
/** Draw one result immediately, then construct a compatible display. */
export function drawSlotOutcome(random = Math.random) {
  let n = Math.floor(random() * 100);
  const outcome = SLOT_OUTCOMES.find(o => (n -= o.w) < 0);
  const others = SLOT_SYMS.map((_, i) => i).filter(i => i !== outcome.sym);
  const pick = pool => pool.splice(Math.floor(random() * pool.length), 1)[0];
  const reels = outcome.count === 3 ? [outcome.sym, outcome.sym, outcome.sym]
    : outcome.count === 2 ? [outcome.sym, outcome.sym, pick(others)]
    : [pick(others), pick(others), pick(others)];
  // Only the reel arrangement is shuffled; this cannot change the chosen pay.
  const pay = slotPayout(reels);
  for (let i = reels.length - 1; i > 0; i--) {
    const j = Math.floor(random() * (i + 1));
    [reels[i], reels[j]] = [reels[j], reels[i]];
  }
  return { outcome: outcome.id, reels, pay };
}

// 诅咒宝箱 fates (weights of 100): 加成 an in-run boon, 淬灵露 an out-of-run pet item (into the 宠物仓库 at the
// settlement), 宝箱怪 the chest turns into an elite and pays when beaten, 诅咒 a random curse and a card pick
export const CHEST_FATES = [
  { id: "boon", w: 35 },
  { id: "dew", w: 25 },
  { id: "mimic", w: 25 },
  { id: "curse", w: 15 },
];
export const CHEST_BOONS = [
  { id: "hp", text: "生命上限 +1，并回满生命", icon: "heart" },
  { id: "dmg", text: "本局伤害 +10%", icon: "sword" },
  { id: "speed", text: "本局移速 +8%", icon: "boot" },
  { id: "coins", text: "+60 金币", icon: "coin" },
  { id: "card", text: "关上宝箱后挑一张 SR 起的卡", icon: "cardgold" },
];
// the chest's reward when beaten as 宝箱怪: its coins, a supply chest (the room's clear), and this chance of 淬灵露
export const MIMIC_DEW = 0.4;

// events: one choice each. apply(game, p) runs on the host; returns a short result line (shown as floating text)
export const EVENTS = {
  altar: {
    name: "献祭祭坛", text: "「向祭坛献上 1 点生命上限，我便让你挑一张 SR / SSR 卡。」",
    options: [
      { label: "献祭", apply: (g, p) => { p.maxHp = Math.max(1, p.maxHp - 1); p.hp = Math.min(p.hp, p.maxHp); g.offerCards(p, 3, "SR"); return "生命上限 -1"; } },
      { label: "离开", apply: () => "" },
    ],
  },
  // a dice game instead of a one-shot choice: bet a share of the coins (30%~80%) on odd or even, the die is rolled in the dialog
  // (game.rollDice / settleDice); leaving only closes the dialog, so you can come back. Two rounds a room.
  gamble: {
    name: "幸运骰子", text: "「挑好押注比例猜单双，猜中赢一倍，猜错输掉押注～」",
    dice: { rounds: 2 },
    options: [],
  },
  spring: {
    name: "星砂泉", text: "「泉水能回满你的生命和护盾；或者装走 20 星砂，结算时归你。」",
    options: [
      { label: "疗伤", apply: (g, p) => { p.hp = p.maxHp; p.shield = p.maxShield; return "生命与护盾回满"; } },
      { label: "装星砂", apply: (g) => { g.runStats.eventStars = (g.runStats.eventStars || 0) + 20; return "+20 星砂"; } },
    ],
  },
  // 诅咒宝箱: open it in the dialog (game.openCurseChest) — the lid rattles, then one of four fates (CHEST_FATES)
  curse: {
    name: "诅咒宝箱", text: "「打开我呀～可能是宝贝，也可能是……我。」",
    chest: true,
    options: [],
  },
  // a slot machine instead of a choice: three pulls a room, each costs `cost` coins (game.spinSlot / settleSlot);
  // card wins are offered when the dialog closes
  slot: {
    name: "老虎机", text: "「投 15 金币拉一次杆，三格一样有大奖～小心骷髅哦！」",
    slot: { spins: 3, cost: 15 },
    options: [],
  },
  // 血契商人: three pacts, sign up to two (game.bloodDeal): 血之契 max life -1 → an SSR pick on leaving; 诅咒契 a named
  // curse → a 觉醒材料 (a missing ingredient card for the nearest 觉醒卡, else 80 coins); 赎罪契 40 coins → lift a curse
  bloodpact: {
    name: "血契商人", text: "「每份契约都有代价，最多签两份。」",
    pact: { max: 2, deals: [
      { id: "blood", name: "血之契", cost: "生命上限 -1", gain: "离开时挑一张 SSR 卡" },
      { id: "curse", name: "诅咒契", cost: "背上诅咒", gain: "获得觉醒材料" },
      { id: "atone", name: "赎罪契", cost: "40 金币", gain: "解除最近的诅咒" },
    ] },
    options: [],
  },
  // a shop instead of a choice: paid with the account's 金铲 (梦境矿场) or 晶石, goods go straight to the account.
  // Two purchases a room, each kind once; 离开 only closes (come back while purchases remain). See game.merchantBuy
  merchant: {
    name: "奇遇小铺", text: "「宠物蛋和兑换卡，挑两样吧～同一样只卖一次哦。」",
    shop: {
      buys: 2,
      goods: [
        { id: "egg_base", name: "宠物蛋", sub: "品质随机", egg: "base", cost: { au: 2 } },
        { id: "egg_ur", name: "UR 宠物蛋", sub: "稀有及以上", egg: "ur", cost: { au: 5 } },
        { id: "egg_hur", name: "HUR 宠物蛋", sub: "史诗及以上", egg: "hur", cost: { au: 10 } },
        { id: "card", name: "兑换卡", sub: "换 SSR 或积攒点", card: 1, cost: { gem: 2000 } },
      ],
    },
    options: [],
  },
};
