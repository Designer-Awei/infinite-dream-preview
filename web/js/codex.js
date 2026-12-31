// 怪物图鉴 + 梦境藏品: every monster you've met (silhouette until then), how many you've beaten and
// what it does; the rare monster of each map drops one of that map's 藏品.
import { COLLECTION } from "./collection.js";
import { ENEMIES, MAPS } from "./data.js";
import { MOBS } from "./minedata.js";
import { A } from "./assets.js";
import { load, save } from "./save.js";
import { el } from "./util.js";
import { sfx } from "./audio.js";
import { btn, uiRoot } from "./ui.js";
import { mineThumb } from "./mine.js";

/** 梦境藏品 (first set: three per map, dropped by that map's rare monster). col = the shard's colours */
export const CURIOS = {
  grass_dew: { map: "grass", name: "晨露珠", desc: "草原上第一滴被缓存下来的露水，里面映着还没加载完的天空。", col: ["#1f5a22", "#7ad85a", "#e0ffd0"] },
  grass_seed: { map: "grass", name: "初生种", desc: "据说整片数据草原都是从这颗种子里编译出来的。", col: ["#5a3a10", "#c8902e", "#fff0b0"] },
  grass_lens: { map: "grass", name: "幻眼镜片", desc: "透过它看世界，会多出一些并不存在的东西。", col: ["#2a1a5a", "#a070ff", "#ffffff"] },
  ice_flake: { map: "ice", name: "永冻雪花", desc: "存满了一段很久以前的画面，所以永远不会融化。", col: ["#1e4a7a", "#a8e0ff", "#ffffff"] },
  ice_bell: { map: "ice", name: "冰风铃", desc: "风吹过时会响起开机时的提示音。", col: ["#3a5a8a", "#c8d8ff", "#ffffff"] },
  ice_crown: { map: "ice", name: "霜王冰冠", desc: "冰封史莱姆王小时候戴过的王冠，有点小。", col: ["#2a6ab0", "#8ad0ff", "#fffbe0"] },
  lava_core: { map: "lava", name: "冷却核心", desc: "熔炉里唯一一颗不再发烫的核心，摸起来像一块温热的石头。", col: ["#5a1e10", "#ff7a2a", "#ffe0a0"] },
  lava_fan: { map: "lava", name: "静风叶", desc: "它最后一次转动时，熔炉的温度降了一度。", col: ["#3a3a4a", "#9a9aaa", "#ffffff"] },
  lava_gem: { map: "lava", name: "黑曜晶", desc: "黑曜骷髅的心脏，冷得发亮。", col: ["#1a0a2a", "#6a3aa0", "#ffb040"] },
};
/** what a rare monster's kill gives when its map's 藏品 are all collected already */
export const CURIO_DUP_GEMS = 40;
// PixelLab-generated icons, unique silhouettes; see assets/curios/manifest.json.
export function curioIcon(id) { return `assets/curios/${id}.png`; }

/** codex pages: which monsters live where (an entry may only appear once) */
export const CODEX = [
  { id: "grass", name: "数据草原", list: ["slime", "bat", "eyeball", "frog", "snake", "snake_vine", "mushroom", "beetle", "spider", "nest_grass", "frog_big", "boss_eye", "boss_root", "slime_gold"] },
  { id: "ice", name: "显存冰原", list: ["slime_blue", "bat_ice", "eye_ice", "snake_ice", "jelly_ice", "hedgehog", "frostling", "turtle", "nest_ice", "slime_frost", "boss_frost", "boss_witch", "jelly_aurora"] },
  { id: "lava", name: "算力熔炉", list: ["slime_lava", "bat_fire", "snake_lava", "salamander", "imp", "snail", "nest_lava", "skull_core", "boss_core", "boss_worm", "skull_obsidian"] },
  { id: "desert", name: "遗迹沙海", list: ["scorpion", "snake_sand", "slime_sand", "bat_sand", "skull_sand", "beetle_sand", "nest_sand", "scorpion_king", "boss_colossus"] },
  { id: "forest", name: "幽影森林", list: ["moth", "mushroom_shadow", "spider_shadow", "frog_bog", "wisp_shadow", "nest_forest", "boss_myco"] },
  { id: "cloud", name: "云巅浮庭", list: ["skylark", "jelly_cloud", "slime_cloud", "eye_cloud", "wisp_cloud", "nest_cloud", "boss_tempest"] },
  { id:"isle",name:"幻梦群岛",list:["boss_baku","dream_orb"] },
  { id: "any", name: "各地通用", list: ["slime_purple", "ghost", "jelly", "skull", "wisp", "drone", "boss_judge"] },
  { id: "mine", name: "梦境矿场", list: ["mine:mole", "mine:golem"] },
];
const MINE_NAMES = { mole: "宝藏地鼠", golem: "遗迹守护者" };
/** one line on what each monster does (codex only) */
const DESC = {
  scorpion: "扬尾蓄力后直线猛扑蜇人，命中会减速。", scorpion_king: "沙海的精英蝎王，更耐打，扑击不会被击退打断。", snake_sand: "沙丘里游走的快蛇。",
  slime_sand: "死后留下流沙坑，会拖慢并把你往中间拽。", bat_sand: "成群乱飞的砂蝠。", skull_sand: "停下施法，放出一圈骨弹。", beetle_sand: "披金甲的快速甲虫。",
  nest_sand: "孵出流沙蝎与砂蝠，打碎才停。", boss_colossus: "遗迹沙海首领，砸地释放沙环，投掷巨石并制造流沙、沙暴。",
  moth: "飞行时不时洒下毒粉，留下小毒池。", mushroom_shadow: "跳着靠近，死后留下毒池。", spider_shadow: "吐网减速后扑过来。", frog_bog: "跳跃落地有冲击，死后留下毒池。",
  wisp_shadow: "冲过来自爆的鬼火。", nest_forest: "孵出影织蛛与影蛾，打碎才停。", boss_myco: "幽影森林首领，释放孢子、毒云和根刺，召唤幽光菇。",
  skylark: "绕着你飞，射出快速羽弹。", jelly_cloud: "周期性放电，靠近会被电到。", slime_cloud: "软绵绵地跳着撞人。", eye_cloud: "远远瞄准你射出光弹。", wisp_cloud: "冲过来自爆的雷絮。",
  nest_cloud: "孵出风羽雀与雷絮，打碎才停。", boss_tempest: "云巅浮庭首领，释放狂风、羽弹、龙卷与落雷。",
  slime: "跳一下停一下地靠近，撞到会掉血。", slime_blue: "冰原上的史莱姆，比普通的更耐打。", slime_purple: "死后留下毒池，别站在里面。",
  bat: "飞得快、轨迹乱，成群出现。", eyeball: "远远地瞄准你射出光弹。", frog: "蓄力后跳向你，落地有冲击。",
  ghost: "能穿墙，一次射出三发减速弹。", skull: "停下来施法，放出一圈火弹。", jelly: "周期性放电，靠近会被电到。",
  wisp: "冲过来自爆，打倒它也会爆炸。", snake: "蛇形游走，速度很快。", snake_vine: "碰到会被藤蔓缠住减速。",
  frog_big: "草原的精英，跳跃冲击范围更大。", boss_eye: "数据草原首领，以弹幕、冲撞、召唤和凝视光束攻击。", boss_root: "数据草原首领，以根刺、孢子荚、荆棘囚笼和藤蔓攻击。",
  bat_ice: "碰到会被冻得减速。", eye_ice: "射出会减速的冰晶弹。", slime_frost: "冰原的精英，被打倒会分裂成两只小史莱姆。",
  boss_frost: "显存冰原首领，跳砸冰环、发射冰刺，半血后分裂。", boss_witch: "显存冰原首领，以冰镜分身、冰枪、霜环和冰锥攻击。", slime_lava: "死后留下火池，持续灼烧。", bat_fire: "碰到会着火。",
  skull_core: "熔炉的精英，火弹圈更密。", boss_core: "算力熔炉首领，释放火环与陨石，并召唤冷却塔护体。", boss_judge: "旧版首领，使用网格落雷、连锁闪电与雷暴核心。", boss_baku: "幻梦群岛首领，释放梦泡弹、扇形梦雾与冲撞，休眠时回血。", dream_orb: "食梦兽睡着时绕着它转的梦泡，全部戳破就能把它惊醒。", boss_worm: "算力熔炉首领，喷吐熔岩、扫射火焰，并钻地突袭。", snake_lava: "红褐色的熔岩蛇，碰到会着火。",
  salamander: "爬得快，碰到会着火，倒下时留下熔岩池。", imp: "在你身边乱飞，碰到会着火。", mushroom: "跳着靠近，死后散出毒孢子。",
  spider: "斜向窜动，吐出蛛网使踩中的目标减速。", turtle: "正面冰壳减伤，转身缓慢，砸地释放减速冰片。",
  snail: "向目标脚下发射熔岩弹，爆炸后留下灼烧地面。", drone: "不主动攻击，飞行躲避并修复周围受伤怪物。",
  nest_grass: "精英巢穴里的巢，不停孵出爬网蜘蛛和孢子节点，打碎才会停。", nest_ice: "精英巢穴里的巢，孵出霜冻爬虫和冰壳守护进程。", nest_lava: "精英巢穴里的巢，孵出余烬小鬼和熔岩迫击蜗牛。",
  beetle: "壳很硬，横冲直撞。", hedgehog: "蓄力扑向你，碰到会被冻得减速。", frostling: "飘在空中，一次射出两发减速冰弹。",
  snake_ice: "冰原的蛇，碰到会减速。", jelly_ice: "冰原的水母，放电范围不变但更耐打。",
  slime_gold: "稀有！偶尔在数据草原出现，打倒必掉草原藏品。", jelly_aurora: "稀有！偶尔在显存冰原出现，打倒必掉冰原藏品。",
  skull_obsidian: "稀有！偶尔在算力熔炉出现，打倒必掉熔炉藏品。",
  "mine:mole": "梦境矿场里会逃跑、会钻土的地鼠，抓到它能拿到一堆好矿。", "mine:golem": "地底遗迹最深处的守护者，打倒后才能开星图宝箱。",
};

// ---------------------------------------------------------------- records (save.codex = {type: {seen, kills}}, save.curios = {id: n})
/** merge a run's / dive's sightings and kills into the save; returns the codex entries met for the first time */
export function recordCodex(seen = {}, kills = {}) {
  const m = load(), cx = (m.codex = m.codex || {}), fresh = [];
  for (const t of new Set([...Object.keys(seen), ...Object.keys(kills)])) {
    const e = cx[t] || (cx[t] = { seen: 0, kills: 0 });
    if (!e.seen) fresh.push(t);
    e.seen = 1;
    e.kills += kills[t] || 0;
  }
  save();
  return fresh;
}
/** add found 藏品; duplicates become 晶石. returns {fresh:[ids], gems} */
export function recordCurios(ids = []) {
  const m = load(), cu = (m.curios = m.curios || {});
  const fresh = [];
  let gems = 0;
  for (const id of ids) {
    if (!CURIOS[id]) continue;
    if (cu[id]) gems += CURIO_DUP_GEMS;
    else fresh.push(id);
    cu[id] = (cu[id] || 0) + 1;
  }
  m.tokens += gems;
  save();
  return { fresh, gems };
}
/** the rare monster of a map */
export const rareOf = (mapId) => Object.keys(ENEMIES).find((k) => ENEMIES[k].rare === mapId);
/** a 藏品 of that map for a rare kill: one not owned yet when there is one */
export function rollCurio(mapId, owned = load().curios || {}, pending = []) {
  const ids = Object.keys(CURIOS).filter((k) => CURIOS[k].map === mapId);
  const left = ids.filter((k) => !owned[k] && !pending.includes(k));
  const pool = left.length ? left : ids;
  return pool[Math.floor(Math.random() * pool.length)];
}
export function codexProgress() {
  const m = load(), cx = m.codex || {}, all = CODEX.flatMap((p) => p.list);
  return { seen: all.filter((t) => cx[t] && cx[t].seen).length, total: all.length, curios: Object.keys(m.curios || {}).length, curioTotal: Object.keys(CURIOS).length };
}
/** something new to look at: badge on the lobby button */
export function codexUnseen() {
  const m = load();
  return (m.codexNew || []).length;
}

// ---------------------------------------------------------------- drawing a monster into a little canvas
function mineMob(type) {
  return MOBS[type.slice(5)];
}
/** draw entry t (critter strip frame `fr`, or a mine monster) fitted into a w×h canvas */
export function drawThumb(cv, t, fr, dark) {
  const g = cv.getContext("2d"), W = cv.width, H = cv.height;
  g.clearRect(0, 0, W, H);
  g.imageSmoothingEnabled = false;
  if (t.startsWith("mine:")) {
    g.save();
    if (dark) g.filter = "brightness(0) opacity(.55)";
    mineThumb(g, t.slice(5), W, H, fr);
    g.restore();
    return;
  }
  const d = ENEMIES[t], s = d && A.critters[d.sprite];
  if (!s) return;
  // fit the frame's opaque box (cached per sprite) into the canvas, whole pixels
  // Bosses may reuse a regular enemy's strip. Their full motion must fit
  // independently of which card was rendered first.
  const bb = d.boss ? (s.__bossBox ??= frameBox(s, true)) : (s.__bb ??= frameBox(s, false));
  const fit = Math.min((W - 10) / bb.w, (H - 10) / bb.h);
  const k = fit < 1 ? fit : Math.floor(fit * 2) / 2;
  const dw = s.w * k, dh = s.h * k, dx = Math.round(W / 2 - (bb.x + bb.w / 2) * k), dy = Math.round(H / 2 - (bb.y + bb.h / 2) * k);
  g.save();
  if (dark) g.filter = "brightness(0) opacity(.55)";
  g.drawImage(s.img, (fr % s.n) * s.w, 0, s.w, s.h, dx, dy, dw, dh);
  g.restore();
}
function frameBox(s, boss) {
  // the body's box over a few frames: solid pixels only, and rows / columns with a few of them (dust, sparks and
  // shadows around the strips would otherwise shrink the creature to a dot)
  const c = document.createElement("canvas");
  c.width = s.w;
  c.height = s.h;
  const g = c.getContext("2d"), cols = new Uint16Array(s.w), rows = new Uint16Array(s.h);
  for (const f of boss ? Array.from({length:s.n}, (_,i) => i) : [0, Math.floor(s.n / 2)]) {
    g.clearRect(0, 0, s.w, s.h);
    g.drawImage(s.img, f * s.w, 0, s.w, s.h, 0, 0, s.w, s.h);
    const px = g.getImageData(0, 0, s.w, s.h).data;
    for (let y = 0; y < s.h; y++) for (let x = 0; x < s.w; x++) if (px[(y * s.w + x) * 4 + 3] > 180) cols[x]++, rows[y]++;
  }
  const lim = (a) => boss ? 1 : Math.max(2, Math.max(...a) * 0.12);
  const cl = lim(cols), rl = lim(rows);
  let x0 = cols.findIndex((v) => v >= cl), x1 = s.w - 1 - [...cols].reverse().findIndex((v) => v >= cl);
  let y0 = rows.findIndex((v) => v >= rl), y1 = s.h - 1 - [...rows].reverse().findIndex((v) => v >= rl);
  return x0 < 0 || y0 < 0 ? { x: 0, y: 0, w: s.w, h: s.h } : { x: x0, y: y0, w: x1 - x0 + 1, h: y1 - y0 + 1 };
}
const nameOf = (t) => (t.startsWith("mine:") ? MINE_NAMES[t.slice(5)] : ENEMIES[t].name);
function tagOf(t) {
  if (t.startsWith("mine:")) return t === "mine:golem" ? ["首领", "boss"] : ["稀有", "rare"];
  const d = ENEMIES[t];
  if (d.rare) return ["稀有", "rare"];
  if (d.boss) return ["首领", "boss"];
  if (CODEX.some((p) => p.id !== "any" && MAPS[p.id] && (MAPS[p.id].elites || []).includes(t))) return ["精英", "elite"];
  return null;
}
function statLine(t) {
  if (t.startsWith("mine:")) {
    const d = mineMob(t);
    return `生命 ${d.hp}${d.dmg ? ` · 碰撞伤害 ${d.dmg}` : " · 不会攻击"}`;
  }
  const d = ENEMIES[t], bits = [`生命 ${d.hp}`];
  if (d.touch) bits.push(`碰撞伤害 ${d.touch}`);
  if (d.shot) bits.push(d.shot.ring ? `一圈 ${d.shot.n} 发火弹` : `射击 ${d.shot.n} 发`);
  if (d.fly) bits.push("飞行");
  if (d.phase) bits.push("穿墙");
  return bits.join(" · ");
}

// ---------------------------------------------------------------- the codex
export function showCodex(target) {
  const m = load(), cx = m.codex || {}, cu = m.curios || {};
  m.codexNew = [];
  save();
  const md = el("div", "modal cdx-md");
  let page = Math.max(0,CODEX.findIndex(p=>p.list.includes(target))), sel = null, raf = 0;
  const pr = codexProgress();
  md.innerHTML = `<div class="panel cdx-p">
    <div class="cdx-h"><h2 class="outline">怪物图鉴</h2><span class="o1">已发现 <b>${pr.seen}</b> / ${pr.total} · 梦境藏品 <b>${pr.curios}</b> / ${pr.curioTotal}</span><span class="cdx-x"></span></div>
    <div class="cdx-b"><div class="cdx-tabs">${[...CODEX.map((p) => p.name), "梦境藏品"].map((n, i) => `<button class="hp-tab cdx-tab" data-i="${i}">${n}</button>`).join("")}</div>
      <div class="cdx-main"><div class="cdx-grid"></div><div class="cdx-info o1"></div></div></div></div>`;
  q(".cdx-x", md).appendChild(btn("关闭", "gray small", () => close()));
  const grid = q(".cdx-grid", md), info = q(".cdx-info", md);
  const cards = [];
  const showInfo = (t) => {
    sel = t;
    grid.querySelectorAll(".cdx-c").forEach((c) => c.classList.toggle("on", c.dataset.t === t));
    info.classList.toggle("curio-info", page === CODEX.length);
    if (page === CODEX.length) {
      const c = CURIOS[t], n = cu[t] || 0;
      const source = n ? `首领 / 稀有怪物掉落 · 已获得 ${n} 次` : `首领 35% / 稀有怪物必掉`;
      info.innerHTML = `<b>${n ? c.name : "？？？"}</b><span title="${source}">${source}</span><p class="curio-desc">${n ? c.desc : "尚未获得，收集后解锁藏品描述。"}</p><p class="curio-effect">效果：${COLLECTION[t].text}（${n ? "PVE，同件不叠加" : "获得后 PVE 生效，同件不叠加"}）</p>`;
      return;
    }
    const e = cx[t];
    if (!e?.seen) {
      info.innerHTML="<b>？？？</b><span>尚未遭遇</span><p>在冒险中遇到它后会记录在这里。</p>";
      return;
    }
    const tg = tagOf(t);
    info.innerHTML = `<b>${nameOf(t)}${tg ? `<i class="cdx-tag ${tg[1]}">${tg[0]}</i>` : ""}</b><span>${statLine(t)}</span><p>${DESC[t] || "尚无介绍。"}</p>`;
  };
  const draw = () => {
    cancelAnimationFrame(raf);
    md.querySelectorAll(".cdx-tab").forEach((b) => b.classList.toggle("on", +b.dataset.i === page));
    cards.length = 0;
    if (page === CODEX.length) {
      // 藏品: grouped by map
      grid.className = "cdx-grid curio";
      grid.innerHTML = Object.keys(CURIOS).map((id) => {
        const c = CURIOS[id], n = cu[id] || 0;
        return `<button class="cdx-c${n ? "" : " no"}" data-t="${id}"><img src="${curioIcon(id)}" alt=""><b>${n ? c.name : "？？？"}</b><small>${MAPS[c.map].name}</small></button>`;
      }).join("");
    } else {
      grid.className = "cdx-grid";
      grid.innerHTML = CODEX[page].list.map((t) => {
        const e = cx[t], tg = tagOf(t), seen = !!(e && e.seen);
        return `<button class="cdx-c${seen ? "" : " no"}" data-t="${t}"><canvas width="96" height="72"></canvas><b>${seen ? nameOf(t) : "？？？"}</b><small>${seen ? `已击败 ${e.kills}` : "未遇到"}</small>${tg && seen ? `<i class="cdx-tag ${tg[1]}">${tg[0]}</i>` : ""}</button>`;
      }).join("");
      grid.querySelectorAll(".cdx-c").forEach((c) => {
        const t = c.dataset.t, seen = !!(cx[t] && cx[t].seen);
        cards.push({ cv: q("canvas", c), t, seen });
      });
      // the met ones move (their own animation, ~10 fps); the rest stay dark silhouettes
      let last = -1;
      const tick = (now) => {
        const f = Math.floor(now / 90);
        if (f !== last) {
          last = f;
          for (const c of cards) drawThumb(c.cv, c.t, c.seen ? f : 0, !c.seen);
        }
        raf = requestAnimationFrame(tick);
      };
      raf = requestAnimationFrame(tick);
    }
    grid.querySelectorAll(".cdx-c").forEach((c) => (c.onclick = () => (sfx("click"), showInfo(c.dataset.t))));
    const first = grid.querySelector(".cdx-c");
    if (first) showInfo(first.dataset.t);
  };
  md.querySelectorAll(".cdx-tab").forEach((b) => (b.onclick = () => (sfx("click"), (page = +b.dataset.i), draw())));
  const close = () => (cancelAnimationFrame(raf), md.remove());
  md.onclick = (e) => e.target === md && close();
  uiRoot().appendChild(md);
  draw();
  if(target && CODEX[page].list.includes(target))showInfo(target);
}
function q(s, r) {
  return r.querySelector(s);
}
