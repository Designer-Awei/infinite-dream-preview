// HTML overlay: lobby, roster, gacha, net rooms, HUD, card picks, pause, results.
import { CHARS, CHAR_ORDER, ELEM, UNLOCKS, CARDS, fusionCards, EVOLUTIONS, PACTS, AFFIXES, CURSES, RARITY, GACHA, RUN, STATUS, ITEMS, REACTIONS, MAPS, MAP_ORDER, PVP_MODES, REWARD } from "./data.js";
import { load, save, unlockProgress, pull, checkUnlocks } from "./save.js";
import { A } from "./assets.js";
import { sfx, setSound, setMusic, playMusic } from "./audio.js";
import { el } from "./util.js";
import { iconURL, skillIcon } from "./icons.js";
import { ORES, ZONES, CHEST_STARS, oreIcon, chestIcon } from "./minedata.js";
import { LEVEL_REWARDS } from "./progression.js";
import { PETS, PET_COST, PET_EVOLVE, PET_MAX_XP, PET_ATTACK_RANGE, FOX_RIDE_RANGE, petPortrait, QUALITY, EGGS, RAINBOW, TRAITS, traitBand, OVERCAP } from "./petdata.js";
import { drawEgg } from "./petwh.js";
import { input } from "./input.js";
import { NPCS, NODE, CHALLENGES, EVENTS } from "./route.js";
import { TITLES, TITLE_ORDER, TITLE_RARITY } from "./titles.js";

let root, app;
export const $ = (s, r = root) => r.querySelector(s);
export const uiRoot = () => root;
export function initUI(r, a) {
  root = r;
  app = a;
}
export function clear() {
  root.querySelectorAll(":scope > .screen, :scope > .modal, :scope > .hud").forEach((n) => n.remove());
}
export function toast(msg, ms = 1800) {
  const t = el("div", "toast outline", msg);
  root.appendChild(t);
  setTimeout(() => t.remove(), ms);
}
const cardById = (id, cid) => CARDS.find((c) => c.id === id) || EVOLUTIONS.find((c) => c.id === id) || fusionCards(cid).find((c) => c.id === id);
// small icon for a card in build lists: fusion → that girl's skill, 觉醒 → its main ingredient
const cardIcon = (id) => (id.startsWith("ev_") ? EVOLUTIONS.find((c) => c.id === id)?.icon || id : id.startsWith("f") ? id.slice(3) + (id[1] === "a" ? "_atk" : "_skill") : id);
const cardName = (id) => CARDS.find((c) => c.id === id)?.name || id;
export function spriteCanvas(cid, view = "front") {
  const s = A.girls[cid], c = document.createElement("canvas");
  const top = s.top || 0;
  c.width = s.w;
  c.height = s.foot - top;
  c.getContext("2d").drawImage(s.views[view], 0, -top);
  return c;
}
export function btn(label, cls, fn) {
  const b = el("button", "btn " + (cls || ""), label);
  b.addEventListener("click", (e) => {
    e.stopPropagation();
    sfx("click");
    fn(e);
  });
  return b;
}

export function showUnlock(id) {
  const m = load(), c = CHARS[id];
  if (!m.seenUnlock.includes(id)) m.seenUnlock.push(id);
  save();
  const md = el("div", "modal");
  md.innerHTML = `<div class="panel unlock-pop" style="text-align:center"><h2 class="outline">新角色解锁！</h2></div>`;
  const p = $(".panel", md);
  const cv = document.createElement("img");
  cv.src = `assets/hero_${id}.png`;
  cv.alt = "";
  cv.style.cssText = "height:150px;display:block;margin:6px auto;animation:bob 2s infinite";
  p.appendChild(cv);
  p.appendChild(el("div", "outline", `<div style="font-size:22px">${c.name}</div><div style="color:#ffe36a">「${c.title}」</div>`));
  p.appendChild(btn("太好了！", "", () => md.remove()));
  root.appendChild(md);
  sfx("ssr");
}
/** close a modal by tapping its dark background (not the panel) */
export function bgClose(md, onClose) {
  md.addEventListener("click", (e) => {
    if (e.target !== md) return;
    md.remove();
    onClose && onClose();
  });
  md.classList.add("bg-close");
}
const H = (t) => `<b class="hp-h">${t}</b>`;
/** the gear of the lobby's 设置 button: the in-run pause / settings button uses the same one */
export const GEAR_SVG = `<svg viewBox="0 0 24 24" width="22" height="22" aria-hidden="true"><path fill="currentColor" fill-rule="evenodd" d="M19.97 10.09 L22.90 10.54 L22.90 13.46 L19.97 13.91 L18.99 16.28 L20.74 18.67 L18.67 20.74 L16.28 18.99 L13.91 19.97 L13.46 22.90 L10.54 22.90 L10.09 19.97 L7.72 18.99 L5.33 20.74 L3.26 18.67 L5.01 16.28 L4.03 13.91 L1.10 13.46 L1.10 10.54 L4.03 10.09 L5.01 7.72 L3.26 5.33 L5.33 3.26 L7.72 5.01 L10.09 4.03 L10.54 1.10 L13.46 1.10 L13.91 4.03 L16.28 5.01 L18.67 3.26 L20.74 5.33 L18.99 7.72Z M15.6 12 A3.6 3.6 0 1 0 8.4 12 A3.6 3.6 0 1 0 15.6 12Z"/></svg>`;
/** 词条类型: one row per trait — tag, what it does (on the pet or on the character), its range by quality */
const TRAIT_NOTE = {
  dmg: "宠物造成的伤害（跟随助战和骑乘攻击都算）",
  rate: "宠物的攻击速度",
  cd: "宠物技能冷却缩短",
  carry: "放大宠物给角色的携带加成，例：终极火龙伤害 +18%，共鸣 40% 时变为 +25.2%",
  crit: "携带它的角色暴击率直接相加（角色基础 5%）",
  critx: "携带它的角色暴击伤害倍率相加（基础 180%，+100% 即 280%）",
};
function traitTable() {
  const qs = QUALITY.filter((q) => !q.rainbow);
  return Object.entries(TRAITS).map(([k, t]) => {
    const rng = qs.map((q, i) => `<span style="color:${q.col}">${traitBand(i, k).join("~")}</span>`).join(" / ");
    return `<div class="hp-cur"><span class="chip w4" style="background:${t.owner ? "#ffcf4a" : "#8ad0ff"};color:#1a1020">${t.name}</span><span><b>${t.desc}</b>：${TRAIT_NOTE[k]}。范围 ${rng}%，流彩最高 ${Math.round(t.top * OVERCAP)}%。</span></div>`;
  }).join("");
}
/** 孵化品质表: one row per egg kind (its icon), one column per quality; 流彩 is rolled first with its own growing chance */
function eggOddsTable() {
  const pct = (v, d = 2) => +(v * 100).toFixed(d) + "%";
  const img = (k) => { const c = document.createElement("canvas"); drawEgg(c, 0, k); return `<img class="egg" src="${c.toDataURL()}" alt="">`; };
  const qs = QUALITY.filter((q) => !q.rainbow);
  const head = `<div class="hp-orow hp-erow hd"><i></i><b></b>${QUALITY.map((q) => `<em style="color:${q.col}">${q.name}</em>`).join("")}</div>`;
  const rows = Object.entries(EGGS).map(([k, e]) => {
    const sum = qs.reduce((a, q, i) => a + (i >= e.floor ? q.w : 0), 0);
    return `<div class="hp-orow hp-erow">${img(k)}<b>${e.name}</b>${qs.map((q, i) => `<em>${i >= e.floor ? pct(q.w / sum, 1) : "—"}</em>`).join("")}<em>${pct(RAINBOW.base)}起</em></div>`;
  }).join("");
  return head + rows + `<div class="hp-note">流彩先单独判定：${pct(RAINBOW.base)} 起，每次没出 +${pct(RAINBOW.step)}，最高 ${pct(RAINBOW.max)}，三种蛋共用；没出流彩时按上表的比例出其他品质。</div>`;
}
/** a guide in the 玩法说明 layout (sections on the left, text on the right, 关闭 top-right); pauses `app` while open */
export function showGuide(title, SECS, app, cls = "") {
  if (document.querySelector(".help-md.guide")) return;
  const was = app?.paused;
  if (app) app.paused = true;
  const md = el("div", `modal help-md guide world-help ${cls}`);
  md.innerHTML = `<div class="panel help-p"><div class="wh-head"><h2 class="outline">${title}</h2><button class="btn gray small x-btn">关闭</button></div><div class="hp-body"><div class="hp-nav"></div><div class="hp-main"></div></div></div>`;
  const nav = $(".hp-nav", md), main = $(".hp-main", md);
  const open = (i) => {
    nav.querySelectorAll("button").forEach((b, k) => b.classList.toggle("on", k === i));
    main.innerHTML = (SECS.length > 1 ? `<div class="hp-t">${SECS[i][0]}</div>` : "") + SECS[i][1];
    main.scrollTop = 0;
  };
  if (SECS.length > 1) SECS.forEach(([t], i) => {
    const b = el("button", "hp-tab", t);
    b.onclick = () => (sfx("click"), open(i));
    nav.appendChild(b);
  });
  else (nav.remove(), md.classList.add("single")); // (one section: no tabs, the text takes the whole width)
  open(0);
  const restore = () => app && (app.paused = was);
  $(".x-btn", md).onclick = () => (sfx("click"), md.remove(), restore());
  bgClose(md, restore);
  root.appendChild(md);
}
export const helpH = H;
export function showHelp() {
  const md = el("div", "modal help-md");
  const reacts = Object.entries(REACTIONS).map(([k, r]) => `<span class="chip">${k === "bubble" ? "泡+任意" : k.split("+").map((x) => ELEM[x].name).join("+")} → ${r.name}</span>`).join(" ");
  const cur = (cls, name, text) => `<div class="hp-cur"><span class="chip ${cls}">${name}</span><span>${text}</span></div>`;
  const SECS = [
    ["闯关基础", `${H("电脑操作")}WASD 移动 · <b>J</b> 攻击（自动锁定范围内最近的敌人）· <b>K</b> 小技能 · <b>L</b> 大招 · 空格 闪避 · Esc 暂停
      ${H("手机操作")}左侧拖动摇杆移动 · 按住攻击键自动锁敌连射，拖动攻击键手动瞄准 · 技能 / 大招键轻点自动释放，拖动瞄准后松手释放
      ${H("诅咒")}血契商人的诅咒契、诅咒宝箱的诅咒结果、老虎机三连骷髅会让本局背上诅咒（最多 5 个，同种不重复），名字以紫色标签显示在金币下方，点开看效果：${Object.values(CURSES).map((c) => `${c.name}（${c.desc}）`).join("、")}。背负诅咒时宝箱会出现「诅咒」卡：以痛为力、诅咒共鸣、血之馈赠、净化之火（解除诅咒）；赎罪契也能解除。
      ${H("精英词缀")}精英怪（不含首领）各带一个词缀，名字写在血条上方「精英·词缀」：${AFFIXES.map((q) => `<span style="color:${q.color}">${q.name}</span>（${q.desc}）`).join("、")}。
      ${H("完美闪避")}敌人的子弹、撞击或技能即将命中时闪避穿过去，触发「完美闪避」：闪避冷却立刻刷新、3 秒内伤害 +50%、大招充能 +6%；单人时进入 1.6 秒「子弹时间」——敌人、敌弹和敌方技能放慢到 30%，你照常行动（2 秒冷却）。
      ${H("闯关循环")}每局 7 层，单人主线走「梦境航线」：第 1 层固定战斗，第 7 层是首领；中间每层清场后会同时出现 2～3 扇颜色不同的传送门（同一层的门一定是不同房间），走进哪扇就去哪种房间。合作模式仍为固定顺序：战斗 → 战斗 → 补给站 → 精英战 → 战斗 → 补给站 → 首领。
      ${H("房间类型")}${[
        ["combat", "银白门。清掉所有波次，开补给箱三选一技能卡；越往后敌人越多越强。"],
        ["elite", "橙红门。敌人强度提前一档，每 3 只里有 1 只精英（生命 ×3、体型更大、掉落更多）；第 3～4 层至少出现一次。"],
        ["shop", "绿门。没有敌人：用局内金币买扭蛋机、血包 +3、护盾上限 +1、算力方块，另有一个免费补给箱；第 2 或第 5 层至少出现一次。"],
        ["event", "紫门。没有敌人，房间里站着一位访客，走近按攻击键交谈（每层的门里最多一扇事件）。"],
        ["challenge", "深红门。普通战斗加一条随机规则，清场成功额外再选一次卡（可出 SR 及以上）。"],
        ["nest", "草绿门（第 3 层起）。一小波怪加三座本图巢穴（其中一座精英），巢穴不停孵出本图怪物，全部打碎才清场；开箱三选一必有 SR 及以上。"],
        ["treasure", "金门。只有一小波怪，但必出本图稀有怪物（必掉梦境藏品），地上道具更多。"],
        ["boss", "暗紫门。第 7 层首领战（数据草原：幻觉之眼 / 根须之心；显存冰原：冰封史莱姆王 / 霜镜女巫；算力熔炉：过热核心 / 熔岩巨蠕；无尽回廊每 10 层轮换全部首领，另有无尽专属的雷霆审判者；每日梦境的终点固定是食梦兽），击败后掉铲子和宠物蛋，偶尔撕开梦境裂隙；10% 概率是双首领，奖励翻倍。"],
      ].map(([k, t]) => `<div class="hp-cur"><span class="chip" style="background:${NODE[k].col};color:#1a1020">${NODE[k].name}</span><span>${t}</span></div>`).join("")}
      ${H("觉醒卡")}凑齐配方（第一张满到要求的张数、再有第二张）后，下一次开箱或扭蛋的第一张必是 UR 觉醒卡，原卡保留、觉醒效果叠加；卡面上“可觉醒”提示它通往哪张。${EVOLUTIONS.map((ev) => `<div class="hp-cur"><span class="chip w5" style="background:#ff8ae6;color:#1a1020">${ev.name}</span><span><b>${Object.entries(ev.need).map(([k, n]) => cardName(k) + (n > 1 ? "×" + n : "")).join(" + ")}</b>：${ev.desc}</span></div>`).join("")}
      ${H("每日梦境")}主页模式卡片滑到最右边。每天一场所有人相同的梦：固定的角色（未解锁也能用）、地图、房间与路线，固定难度为“噩梦全开”（除护盾停转外所有噩梦契约拉满），另有一个梦境祝福；角色、地图和祝福每天零点按日期换新。完成一局即打卡（胜负都算），按连续天数领 7 天循环奖励：200 晶石 / 淬灵露×1 / 300 晶石 / UR 宠物蛋×1 / 淬灵露×2 / 500 晶石 / 流彩晶×1；当天第一次通关再 +300 晶石。每天只发一次奖励，可以反复挑战刷纪录；断签一天就从第 1 天重新开始。每日梦境不计入地图解锁与噩梦契约等级。
      ${H("梦境大陆")}主页模式卡片「梦境大陆」，大按钮“进入大陆”。一片被海峡分开的大陆群：中南数据草原、西北显存冰原、东北算力熔炉，走跨海长桥过去；东南海上的幻梦群岛，最大的岛在渡口站稳就能坐船过去，其余海岛要骑冰凰飞过去；西南遗迹沙海（流沙、沙暴）、东边幽影森林（瘴沼、幽暗）、北边云巅浮庭（气流、阵风）各有新怪物与首领；越远怪物越强。怪物原地沉睡，靠近或打中才会追来；走进宝箱自动打开，奖励晶石、宠物蛋、淬灵露、流彩晶等养成道具（直接存档）；击败精英怪三选一技能卡；每区有一位区域首领，每天可击败一次，掉宠物蛋与角色经验。采集点、宝箱、精英与首领给七种区域材料，走到营地工坊小摊前按攻击键可兑换宠物蛋、流彩晶与称号；探索度到 10/25/50/75/100% 有里程碑奖励。营地西侧是梦境家园：宠物在牧场里闲逛，派遣告示板可派宠物离线采集材料，家园管家用材料和晶石建造牧场、采集小屋、储物仓、温泉、瞭望塔。家园东侧的委托员每天发三件委托；大陆上不时发生世界事件：流星坠落（击败守卫开陨星宝箱）或迷途商人（限时货摊）。坐骑秘境：裂纹岩院门要骑火龙击碎，电门要骑灵狐穿过，海上小岛要骑冰凰飞过去（海面飞行消耗体力，耗尽会回到岸边）。点左上角小地图看大地图（可双指缩放、拖动，带 A–H × 1–8 网格坐标，放大后显示更多宝箱和采集点）：在地图上点营地、旗帜或已点亮的传送门再按“传送”，也能在当前位置“插旗”。全员倒下会回营地并失去三分之一金币。暂停菜单“离开大陆”结算，每次进入都从家园出发（旗帜和传送门可快速回到远处）。
      ${H("称号")}主页标题旁的称号牌打开称号面板。达成冒险、矿场、宠物里的目标自动获得，佩戴后在局内头顶显示（联机队友也能看到），并在闯关中获得它的效果：${TITLE_ORDER.map((id) => `<div class="hp-cur"><span class="chip w4" style="background:${TITLES[id].col || TITLE_RARITY[TITLES[id].r].col};color:#1a1020">${TITLES[id].name}</span><span>${TITLES[id].how} · ${TITLES[id].fxText}</span></div>`).join("")}
      ${H("噩梦契约")}主页「开始冒险」左边的「噩梦」方块：单人闯关前自选难度条款，每级让本局晶石 +8%；以某个等级通关一张地图（无尽为打到第 10 层）记录该图最高等级，首次达到 4 / 8 / 12 / 16 / 19 级各领一次里程碑奖励（宠物蛋、兑换卡、晶石、称号「噩梦主宰」）。${PACTS.map((q) => `<div class="hp-cur"><span class="chip w4" style="background:#ff6a9a;color:#1a1020">${q.name}</span><span>${q.desc}${q.max > 1 ? `（每级，最多 ${q.max} 级）` : ""}，每级 +${q.pts} 噩梦</span></div>`).join("")}
      ${H("挑战规则")}${Object.values(CHALLENGES).map((c) => `<div class="hp-cur"><span class="chip w4" style="background:${NODE.challenge.col};color:#1a1020">${c.name}</span><span>${c.desc}。</span></div>`).join("")}
      ${H("事件访客")}${[
        ["altar", "献上 1 点生命上限，换一次 SR / SSR 三选一；也可以直接离开。"],
        ["gamble", "押上局内金币的 30%～80% 猜单双，猜中赢一倍、猜错输掉押注；每个房间玩 2 轮，中途离开还能回来接着玩。"],
        ["spring", "二选一：生命和护盾回满，或装走 20 星砂（结算时到账）。"],
        ["curse", "打开后宝箱摇晃一会儿，揭晓四种结果之一：局内加成 35%（生命上限 +1、伤害 +10%、移速 +8%、+60 金币或 SR 起选卡）、淬灵露 25%（结算后进宠物仓库）、宝箱怪 25%（变成精英扑过来，打赢得金币、补给箱选卡，40% 再掉淬灵露）、诅咒 15%（背上随机诅咒并选一张卡）。没打开前可以离开，回来再开。"],
        ["merchant", "用账号里的金铲和晶石买东西，直接进账号：宠物蛋 2 金铲、UR 宠物蛋 5 金铲、HUR 宠物蛋 10 金铲、兑换卡 2000 晶石；每个房间最多买 2 样，同一样只卖一次，没买完离开还能回来。"],
        ["bloodpact", "三份契约最多签两份：血之契（生命上限 -1，离开时挑一张 SSR 卡）、诅咒契（背上写明的诅咒，换一份觉醒材料：直接补齐离觉醒最近的配方缺的一张卡）、赎罪契（40 金币解除最近的诅咒）。"],
        ["slot", "每次投 15 局内金币拉杆，每个房间 3 次：三个 7 大奖（+100 金币并在离开时挑一张 SSR 卡）；三连樱桃 +60、三连星星离开时选卡、三连爱心生命上限 +1；两个相同有小奖；骷髅会扣金币，三连骷髅背上随机诅咒。"],
      ].map(([k, t]) => `<div class="hp-cur"><span class="chip w4" style="background:${NODE.event.col};color:#1a1020">${EVENTS[k].name}</span><span>${NPCS[k].name === EVENTS[k].name ? "" : NPCS[k].name + "："}${t}</span></div>`).join("")}
      ${H("技能卡")}清场后开箱三选一技能卡，构筑你的流派。
      ${H("生存")}护盾受击后几秒自动回复，生命不会。
      ${H("首领与裂隙")}首领倒下时地上会掉一把梦境矿场的铲子（带光柱），捡没捡都会在结算时计入。偶尔还会撕开「梦境裂隙」：90 秒限时挖宝，电量无限；无尽模式挖宝后返回原进度继续，放弃进入则在本局结算额外获得 ${REWARD.riftSkip} 晶石，并有 ${Math.round(REWARD.riftSkipEgg * 100)}% 概率再得 1 颗宠物蛋。<br>双首领：首领房有 10% 概率出现两只同样的首领（横幅提示），两只都击败才算胜利，首领晶石奖励、铲子、宠物蛋和首领经验都翻倍。
      ${H("技能混搭")}每位角色带一种元素。拿到【融合】【联动】卡后可以借用其他角色的弹幕和技能；不同元素先后命中同一敌人会触发反应：<div class="hp-chips">${reacts}</div>`],
    ["地图道具", `走过去自动拾取：${Object.values(ITEMS).map((i) => `<div class="hp-cur"><span class="chip" style="background:${i.color};color:#1a1020">${i.name}</span><span>${i.desc}</span></div>`).join("")}
      ${H("算力方块")}本局的成长道具：左上角绿色方块旁的数字就是已拿到的个数，常规模式每个让伤害 +6%，每5个生命上限 +1；无尽前40个收益相同，之后伤害和生命收益逐渐递减，持续到本局结束。打碎箱子、击败敌人会刷出。
      ${H("地块")}草丛可以隐身；毒雾、泥沼、尖刺、炸药桶会伤人（也会伤敌）。`],
    ["模式与地图", `在大厅「开始冒险」上方左右滑动地图卡切换（全部支持离线单机）：${MAP_ORDER.map((k, i) => { const d = MAPS[k]; return `${H(`主线 ${i + 1} · ${d.name}`)}${d.desc} 敌人血量 ×${d.hp}，晶石奖励 ×${d.reward}${d.need ? `，通关【${MAPS[d.need].name}】后解锁` : ""}；首通 +200 晶石。`; }).join("")}
      ${H("稀有怪物与梦境藏品")}藏品首次获得后提供永久 PVE 加成，同一件重复获得不叠加；首领有 35% 概率掉落本图藏品。每张地图都有一只稀有怪物（带金色光圈），偶尔混在战斗房间里出现：草原的黄金缓存史莱姆、冰原的极光水母、熔炉的黑曜骷髅。打倒它必掉一件该地图的梦境藏品（已集齐则换成 40 晶石）。
      ${H("怪物图鉴")}大厅右上角 👾：遇到过的怪物会显示出来并记录击败数，没遇到的只显示剪影；梦境藏品也在这里查看。
      ${H("无尽回廊")}一层接一层没有终点：每 5 层补给站、每 10 层首领（打完继续），每 10 层换一张地图，敌人越来越多越来越强，伤害也随层数提高（精英和首领涨得更快）；倒下时按层数结算。完成任意一局后解锁。`],
    ["梦境矿场", `${H("下潜")}用一把铲子下潜一次：A/D 走、S 向下挖、顶着墙走就横挖、W 喷气上升（耗电），J 攻击、K 炸药、L 撤离信标。从 4 格以上高处直接掉下来才会摔伤。
      ${H("分层")}越深越暗也越值钱：矿坑 → 洞穴（落石、瓦斯）→ 深海（氧气）→ 遗迹（坚岩、守卫）。铜铲到 60m，银铲到 90m，金铲全层。
      ${H("撤离")}在地面或撤离电梯里站定 1 秒、或用信标才算安全撤离；倒下只带回 30%，电量耗尽只带回 50%。
      ${H("遭遇")}每层有一个紫色遗物箱（三选一本次增益）；洞穴里的地下商人用背包矿物换东西；宝藏地鼠会逃跑，追上打倒掉一堆好矿；金铲能挖到遗迹最深处的砖室，打倒遗迹守护者才能开星图宝箱。
      ${H("铲子")}首领掉落；免费铜铲每 4 小时 1 把、最多攒 5 把（点矿场标题旁领取）；梦境工坊里 3 铜合 1 银、3 银合 1 金。
      ${H("货币")}${cur("cur-gem", "晶石", "通用货币：闯关和矿场带出的矿物换来；用于扭蛋、矿场装备升级。")}${cur("cur-ore", "矿石", "矿场材料：矿物带出时附带；和晶石一起升级矿场装备。")}${cur("cur-star", "星砂", "稀有货币：宝箱、深层矿物、抵达新深度和每日委托；在梦境工坊换最终减伤、SSR 兑换卡和梦核。")}
      ${H("矿物")}矿物带出后按价值换成晶石，同时得到矿石；带星砂图标的矿物挖到时额外给星砂。图标依次是：晶石、矿石、星砂。${Object.entries(ORES).map(([id, o]) => `<div class="hp-orow"><img src="${oreIcon(id)}" alt=""><b>${o.name}</b><em><i class="cur gem"></i>${o.v}</em><em>${o.m ? `<img class="cur" src="${iconURL("ore", 1)}" alt="矿石">${o.m}` : ""}</em><em>${o.s ? `<img class="cur" src="${oreIcon("star")}" alt="星砂">${o.s}` : ""}</em><span>${Object.keys(o.zones).map((z) => ZONES.find((q) => q.id === z).name).join("、")}${o.light ? " · 会发光" : ""}</span></div>`).join("")}
      ${H("宝箱")}<div class="hp-orow"><img src="${chestIcon("plain")}" alt=""><b>普通宝箱</b><span>2～4 个本层矿物，50% 多掉星砂金矿，星砂 ${CHEST_STARS[ZONES[0].id][0]}～${CHEST_STARS[ZONES[ZONES.length - 1].id][1]}</span></div><div class="hp-orow"><img src="${chestIcon("relic")}" alt=""><b>紫色遗物箱</b><span>每层一个，三选一本次下潜的遗物增益</span></div><div class="hp-orow"><img src="${chestIcon("star")}" alt=""><b>星图宝箱</b><span>遗迹深处，金铲开启：4 个遗迹矿物 + 星砂 ${CHEST_STARS.star.join("～")}</span></div>
      ${H("梦境工坊")}最终减伤（矿场里每次受伤 -1，最多 2 级）、SSR 兑换卡、角色专属梦核（强化该角色的大招）。`],
    ["梦境宠物", `${H("获得宠物")}击败首领获得宠物蛋（每个首领 1 颗，一局最多 3 颗；双首领算 2 颗并让上限 +1），放弃梦境裂隙有 35% 概率再得 1 颗，矿场安全撤离也有 35% 概率挖到一颗。在宠物仓库把蛋放进孵化槽（3 个），普通蛋 15 分钟、稀有蛋 30 分钟、史诗蛋 60 分钟后可孵化。直接孵化分别消耗 50、100、200 星砂。点击孵化槽可按剩余时间加速，每 15 分钟 50 星砂，不足 1 星砂向上取整；孵出随机种类的幼年体，可以拥有多只同种宠物。宠物图鉴每收集 3 种左右可领一次奖励（蛋、道具、经验池）。SSR 全部收齐后，每再抽到一张 SSR 获得 1 积攒点（兑换卡也可每张换 1 点）；在扭蛋机点「积攒」兑换：UR 宠物蛋 2 点（必出稀有及以上）、HUR 宠物蛋 5 点（必出史诗及以上）、淬灵露 2 点、流彩晶 5 点，九千问 20 点，以及兑换专属称号梦境收藏家 20 点（拾取范围 +20%、局内金币 +15%）、积攒之王 50 点（伤害 +8%、暴击率 +5%）。${H("孵化品质")}${eggOddsTable()}${H("品质与词条")}每只宠物有两条随机词条，按数值高低分普通 / 优秀 / 稀有 / 史诗 / 传说；流彩有三条顶级词条，概率 0.2% 起，每次没出 +0.05%，最高 5%。孵化有 6% 概率是异色。品质决定词条范围，例如灵动：普通 2~8%、优秀 4~11%、稀有 6~14%、史诗 9~17%、传说 12~20%、流彩 18~20%。淬灵露给传说及以下宠物随机一条词条 +2~5%（不超过该品质上限），流彩晶只给流彩宠物用，可突破上限到 150%。${H("词条类型")}蓝色标签作用于宠物，金色标签作用于携带它的角色；每只宠物从这六种里随机抽两条（流彩三条），不会重复。范围按品质依次为普通 / 优秀 / 稀有 / 史诗 / 传说。${traitTable()}${H("成长")}出战宠物随闯关获得经验（每 6 秒 1 点，清理战斗房 +4，首领 +8），累计 300 经验成长、1200 经验终极，达到即在战斗中当场进化，不需要材料；终极满经验后多出的经验进入经验池。${H("注入经验")}点经验条右侧的圆形加号：第一次点出现提示，之后每点一次从经验池注入 +300（经验池不足或接近满经验时按剩余数量），幼年到终极共点 4 次，途中自动进化。${H("放生")}未上锁、未出战的宠物可放生，点一次按钮变为「确定」，再点放生。返还经验池 = 品质基础值 + 当前累计经验的 50%。品质基础值：普通 100、优秀 200、稀有 300、史诗 400、传说 600、流彩 1000。例如：0 经验的普通幼年 100；300 经验的稀有成长 300 + 150 = 450；满经验的传说终极 600 + 600 = 1200。${H("融合")}选中一只宠物点「融合」，它就是主宠，再在格子里点另一只作为副宠（不限种族，上锁和出战中的不能用），两只合成一只 0 经验的幼年体：<br>• 种族：70% 与主宠相同，30% 与副宠相同；同种融合必为该种。<br>• 品质：取两只中较高的品质；两只同品质且在史诗以下（普通、优秀、稀有）时，另有 20% 升一阶。<br>• 词条：在结果品质的范围内随机两次，保留较好的一组。<br>• 异色：两只都不是异色 20%，一只异色 50%，两只都是异色必出异色；颜色在结果种族的异色里随机，不继承。<br>• 流彩：任一只是流彩则结果保留流彩；否则按当前流彩概率（和孵化共用保底）。<br>例如：异色普通（主宠）+ 原色传说（副宠）→ 品质传说，50% 异色，70% 是主宠的种族。${H("评分")}评分综合成长阶段与经验、词条数值、品质和异色：完美满词条的传说终极约 2000，流彩可以更高。
      ${H("宠物仓库")}大厅人物右上方是出战宠物（有蛋时显示数量），点击进入宠物仓库：右侧是蛋和全部宠物，上锁的排在前面；左侧是选中宠物的词条、经验和操作（出战、进化、注入经验、淬炼、融合、详情、放生）。“详情”可看技能演示和试用，切到其他种类时作为图鉴浏览。
      ${H("跟随助战")}主线、无尽与合作模式中，宠物会靠近附近敌人，到攻击距离后停步普攻并自动释放技能；火龙攻击距离 ${PET_ATTACK_RANGE.dragon}、灵狐 ${PET_ATTACK_RANGE.fox}、冰凰 ${PET_ATTACK_RANGE.phoenix}。没有敌人且离主人较远时自动回跟，到身边停下，小范围移动不会反复踱步；宠物不承受伤害、不占传送人数。携带加成进入下一局生效，竞技场和矿场不出战、不提供加成。
      ${H("经验与进化")}携带出战的宠物获得经验：有效游玩每 6 秒 +1，清理战斗房 +4，首领 +8；暂停和长时间无操作不计。累计 ${PET_EVOLVE[2].xp} 经验进化为成长、${PET_EVOLVE[3].xp} 经验进化为终极，不需要其他材料：局内一达到就当场进化（光柱 + 提示），从经验池注入经验达到时也立即进化。
      ${H("终极骑乘")}只有终极可骑乘。电脑按 <b>R</b>，手机点右上角暂停旁的「骑乘」，再次操作下骑。骑乘移速 +25%，普攻与大招换成坐骑能力，角色小技能与闪避保留；下骑恢复自动助战。
      ${Object.values(PETS).map(d => `${H(d.name)}携带${d.passive} +${d.bonus.map(n => Math.round(n * 100) + "%").join(" / ")}（幼年 / 成长 / 终极）。助战：${d.attack}、${d.skill}。${d.trait}<br>骑乘：${d.rideDesc}`).join("")}
      ${H("能力边界")}火龙骑乘普攻从龙嘴发射大火球，点按或长按每0.5秒一发，命中爆炸造成范围伤害，瞄准也从龙嘴开始；大招召出一道大型自动追敌火龙卷。两者可烧毁内墙和草丛，墙体耐久为箱子的两倍，房间外边界保留。宠物范围技能可伤害木箱、火药桶，保留物品掉落和爆炸连锁；大招伤害不会为自身大招充能。灵狐助战连锁限制在 ${FOX_RIDE_RANGE} 范围内；骑乘普攻发射电弧，最多弹射3次，可指向木箱与火药桶，索敌半径 ${FOX_RIDE_RANGE}；大招只攻击释放位置周围同样范围内的敌人，无有效目标时立即结束，不会原地等待；不会连续跳到全图；10 秒光环仍清除全图敌方弹幕，保留友方。冰凰的穿障碍和地面免伤仅骑乘时生效，仍受房间边界限制、仍会被直接攻击命中；下骑会寻找安全地面。
      ${H("免费试用")}面板右下「免费试用 · 终极骑乘」可试玩任意一只的终极能力，大招每 10 秒恢复；无需兑换，不扣积攒点或星砂，试用的货币、经验、图鉴等收益都不保存。`],
    ["角色养成", `<div class="hp-levels">${LEVEL_REWARDS.map(r => `<div class="hp-level"><b>Lv.${r.level}</b><em>${r.name}</em><span>${r.text}</span></div>`).join("")}</div>
      ${H("成长规则")}每位角色独立积累经验，最高 7 级；闯关奖励逐级累计，下局生效，竞技场禁用。蓄能按每次主动释放小技能计算，回响和联动不重复增加，进度最多 100%；矿场装备独立。
      ${H("升级经验")}六次升级需要 611 / 795 / 1033 / 1343 / 1746 / 2272 经验，累计 7800；闯关与矿场获得经验，暂停和长时间无操作不计。
      ${H("扭蛋机")}通关获得晶石，扭蛋机抽取永久天赋与稀有技能卡。SSR 不会重复，全部集齐后再抽到 SSR 会变成积攒点。
      ${H("天赋")}N/R/SR 天赋自动生效；SSR 天赋要在角色介绍卡右上角的「天赋」页装配，每个角色一页、2 个槽位，PVE 和 PVP 都生效。
      ${H("角色")}左右滑动选角，停在中间的角色会显示在大厅。选中未解锁角色后，点击右侧提示可前往对应地图、扭蛋机或积攒兑换。九千问需 20 积攒点永久兑换。`],
  ];
  md.innerHTML = `<div class="panel help-p"><h2 class="outline">玩法说明</h2><div class="hp-body"><div class="hp-nav"></div><div class="hp-main"></div></div></div>`;
  const nav = $(".hp-nav", md), main = $(".hp-main", md);
  const open = (i) => {
    nav.querySelectorAll("button").forEach((b, k) => b.classList.toggle("on", k === i));
    main.innerHTML = `<div class="hp-t">${SECS[i][0]}</div>` + SECS[i][1];
    main.scrollTop = 0;
  };
  SECS.forEach(([t], i) => {
    const b = el("button", "hp-tab", t);
    b.onclick = () => (sfx("click"), open(i));
    nav.appendChild(b);
  });
  open(0);
  bgClose(md);
  root.appendChild(md);
}

// ------------------------------------------------------------------ net
export function showNet(pre = {}) {
  clear();
  const m = load();
  const s = el("div", "modal");
  s.style.background = "radial-gradient(120% 90% at 30% 20%, #4a7cff 0%, #3a3ad0 35%, #241a6a 70%, #140c30 100%)";
  // the player's name is changed only from the lobby (first change free, later ones cost 晶石), so no name field here
  s.innerHTML = `<div class="panel netp np2">
   <div class="np-h"><h2 class="outline">联机 · 合作闯关 / 竞技场</h2><div class="back"></div></div>
   <div class="np-cols">
     <div class="np-col"><div class="np-t o1">创建房间</div><div class="np-row c-btns"></div></div>
     <div class="np-div"></div>
     <div class="np-col"><div class="np-t o1">加入房间</div><div class="np-row"><input class="code-in" maxlength="4" placeholder="房间码"><span class="j-btns"></span></div></div>
   </div>
   <div class="np-notes o1"><p><b>怎么玩</b><span>把 4 位房间码发给朋友即可一起玩（2~4 人，点对点直连，无需注册）</span></p><p><b>合作闯关</b><span>敌人血量与数量随人数提升；倒地的队友，靠近 2 秒可救起</span></p><p><b>竞技场</b><span>自由混战，先拿 5 次击倒获胜；各自装配的天赋都会生效</span></p></div></div>`;
  root.appendChild(s);
  $(".c-btns", s).append(btn("合作闯关", "green", () => app.hostRoom(false)), btn("竞技场PVP", "red", () => app.hostRoom(true)));
  $(".j-btns", s).append(btn("加入", "blue", () => app.joinRoom($(".code-in", s).value.trim().toUpperCase())));
  $(".back", s).append(btn("返回大厅", "gray small", () => app.leaveNet()));
}
/** room lobby (both host and clients) */
export function showRoom(info) {
  clear();
  const m = load();
  const s = el("div", "modal");
  s.style.background = "radial-gradient(120% 90% at 30% 20%, #4a7cff 0%, #3a3ad0 35%, #241a6a 70%, #140c30 100%)";
  s.innerHTML = `<div class="panel netp room2"><div class="rm-h"><h2 class="outline">${info.pvp ? "竞技场 PVP" : "合作闯关"}</h2><span class="o1">房间码</span><span class="code outline">${info.code}</span></div>
    <div class="muted rm-st">${info.status || "把房间码或邀请链接发给朋友"}</div>
    <div class="plist"></div>
    <div class="row acts"></div></div>`;
  root.appendChild(s);
  const pl = $(".plist", s);
  for (const p of info.players) {
    const mine = p.id === info.myId;
    const d = el("div", "pl o1" + (mine ? " me" : ""), `<img src="assets/portrait_${p.cid}.png"><div>${escapeHtml(p.name)}${p.host ? " 👑" : ""}</div><div style="color:#ffe36a">${CHARS[p.cid].short}</div>`);
    if (mine) {
      const sw = el("button", "pl-sw", `<svg viewBox="0 0 24 24" width="20" height="20"><path fill="#1a1020" d="M4 11 L10.5 4.5 L10.5 8.5 L20 8.5 L20 11 Z"/><path fill="#1a1020" d="M20 13 L13.5 19.5 L13.5 15.5 L4 15.5 L4 13 Z"/></svg>`);
      sw.title = "切换角色";
      sw.onclick = () => (sfx("click"), pickRoomChar(m.chars, info.myCid));
      d.appendChild(sw);
      d.querySelector("img").onclick = sw.onclick;
    }
    pl.appendChild(d);
  }
  for (let i = info.players.length; i < 4; i++) pl.appendChild(el("div", "pl o1", `<div class="pl-q">?</div><div>等待加入…</div>`));
  const acts = $(".acts", s);
  if (info.isHost) acts.appendChild(btn(info.pvp ? "开战！" : "出发！", "rm-act", () => app.startNet()));
  else acts.appendChild(el("div", "muted rm-act rm-wait", "等待房主开始…"));
  acts.appendChild(btn("复制邀请", "blue rm-act", async () => {
    const base = window.Capacitor ? "https://designer-awei.github.io/infinite-dream-preview/" : location.origin + location.pathname + location.search;
    const url = base + "#join-" + info.code;
    try {
      await navigator.clipboard.writeText(url);
      toast("已复制：发给朋友打开即可加入");
    } catch {
      toast("房间码：" + info.code);
    }
  }));
  acts.appendChild(btn("离开", "gray rm-act", () => app.leaveNet()));
  // the buttons span exactly the row of player slots
  requestAnimationFrame(() => (acts.style.width = pl.getBoundingClientRect().width + "px"));
}
/** room: choose your girl (opened from the ⇄ on your own card) */
function pickRoomChar(ids, cur) {
  const md = el("div", "modal rc-pick");
  md.innerHTML = `<div class="panel rcp"><h2 class="outline">切换角色</h2><div class="rcp-g"></div></div>`;
  const g = $(".rcp-g", md);
  for (const id of ids) {
    const b = el("button", "rcp-c o1" + (id === cur ? " on" : ""), `<img src="assets/portrait_${id}.png" alt=""><span>${CHARS[id].short}</span>`);
    b.onclick = () => (md.remove(), app.pickNetChar(id));
    g.appendChild(b);
  }
  md.onclick = (e) => e.target === md && md.remove();
  root.appendChild(md);
}
function escapeHtml(s) {
  return String(s).replace(/[&<>"']/g, (c) => ({ "&": "&amp;", "<": "&lt;", ">": "&gt;", '"': "&quot;", "'": "&#39;" })[c]);
}

// ------------------------------------------------------------------ HUD
let hud = null, hudCache = {};
export function showHud(game, me) {
  clear();
  document.body.classList.add("ingame");
  hud = el("div", "hud");
  hud.innerHTML = `
   <div class="tl"><div class="face"><img src="assets/portrait_${me.cid}.png"></div>
     <div class="bars"><div class="bar hp"><i></i><span class="o1"></span></div><div class="bar sh"><i></i><span class="o1"></span></div>
     <div class="res o1"><div><div class="coin"></div><span class="coins">0</span></div><div><div class="cube"></div><span class="cubes">0</span></div><div class="pvpscore"></div></div><div class="hcurses"></div></div></div>
   <div class="tc"><div class="pips"></div><div class="bossbars" style="display:none"><div class="bossbar"><div class="nm o1">幻觉之眼</div><div class="bar"><i></i></div></div><div class="bossbar" style="display:none"><div class="nm o1"></div><div class="bar"><i></i></div></div></div></div>
   <div class="tr"><div class="buffs"></div><button class="btn small gray pausebtn" title="暂停 / 设置">${GEAR_SVG}</button></div>
   <div class="banner-slot"></div>
   <div class="keys o1">WASD 移动 · J 攻击(自动锁敌) · K 技能 · L 大招 · 空格 闪避</div>
   <div class="pcskills o1">
     <div class="pcs s-dash"><i class="bface"></i><img class="ico" alt=""><i class="cdm"></i><b class="cdt"></b><span class="k">空格</span></div>
     <div class="pcs s-skill"><i class="ring"></i><i class="bface"></i><img class="ico" alt=""><i class="cdm"></i><b class="cdt"></b><span class="k">K</span></div>
     <div class="pcs ult s-ult"><i class="ring"></i><i class="bface"></i><img class="ico" alt=""><i class="cdm"></i><b class="cdt"></b><span class="k">L</span></div>
     <div class="pcs big s-atk"><i class="bface"></i><img class="ico" alt=""><span class="k">J</span></div>
   </div>
   <div class="tipline o1" style="display:none"></div>`;
  root.appendChild(hud);
  // 梦境大陆: the minimap takes the top-left corner (the portrait and bars move right of it); tap it for the world map
  if (game.world) {
    const mini = el("canvas", "wmini");
    mini.width = mini.height = 112;
    mini.onclick = () => import("./worldui.js").then((M) => M.showWorldMap(game, me, app));
    hud.querySelector(".tl").prepend(mini);
    hud.classList.add("world"); // (the portrait steps aside: minimap + bars)
  }
  if(me.pet?.stage===3) {
    const ride=el('button','btn small pet-ride-btn',`<img src="${petPortrait(me.pet.id,3)}" alt=""><span>骑乘</span><small>R</small>`);
    // The joystick prevents compatibility clicks while another finger is down.
    // Consume the ride button's own pointer press, independently of that touch.
    let touchClickUntil=0,ridePointer=null;
    const toggleRide=()=>{if(!ride.disabled){input.pressed.mount=true;sfx('click');}};
    ride.addEventListener('pointerdown',e=>{
      if(e.pointerType!=='touch'&&e.pointerType!=='pen')return;
      e.preventDefault();e.stopPropagation();
      if(ridePointer!==null||ride.disabled)return;
      ridePointer=e.pointerId;touchClickUntil=performance.now()+800;toggleRide();
    });
    const releaseRide=e=>{if(e.pointerId===ridePointer){ridePointer=null;touchClickUntil=performance.now()+800;}};
    ride.addEventListener('pointerup',releaseRide);ride.addEventListener('pointercancel',releaseRide);
    ride.addEventListener('click',e=>{if(performance.now()<touchClickUntil){e.preventDefault();return;}toggleRide();});
    hud.querySelector('.tr').insertBefore(ride,hud.querySelector('.pausebtn'));
    hud.querySelector('.keys').textContent+=' · R 骑乘';
  }
  if(game.petTrial)hud.appendChild(el('div','pet-trial-tag o1','宠物试用 · 大招10秒恢复 · 收益不保存'));
  // 梦境大陆: a 玩法说明 button (the lobby's green book) just left of the pause button, for the world's own guide
  if (game.world) {
    const help = el("button", "btn small tb-ico t-help hud-help", "<span>📖</span>");
    help.title = "大陆玩法说明";
    help.onclick = (e) => (e.stopPropagation(), sfx("click"), import("./worldui.js").then((M) => M.showWorldHelp(app)));
    hud.querySelector(".tr").insertBefore(help, hud.querySelector(".pausebtn"));
  }
  hud.querySelector(".pausebtn").onclick = () => app.pause();
  document.querySelectorAll(".touch .empty, .b-skill.empty, .b-ult.empty").forEach(n => n.classList.remove("empty"));
  document.querySelectorAll(".b-skill .cnt, .b-ult .cnt").forEach(n => n.remove());
  // skill icons for this girl on both the PC widgets and the touch buttons
  const ec = ELEM[CHARS[me.cid].elem];
  document.body.style.setProperty("--ec", ec.color);
  document.body.style.setProperty("--eg", ec.glow);
  for (const [slot, sel] of [["atk", "atk"], ["skill", "skill"], ["ult", "ult"], ["dash", "dash"]]) {
    const url = iconURL(skillIcon(me.cid, slot), 4);
    document.querySelectorAll(`.b-${sel} .ico, .s-${sel} .ico`).forEach((im) => (im.src = url));
  }
  const tips = { skill: CHARS[me.cid].skill.name, ult: CHARS[me.cid].ult.name, atk: CHARS[me.cid].atk.name };
  for (const k in tips) document.querySelectorAll(`.b-${k} .lb`).forEach((n) => (n.textContent = tips[k]));
  const pips = hud.querySelector(".pips");
  if (!game.pvp && !game.world) RUN.forEach((r, i) => pips.appendChild(el("div", "pip o1", pipIcon(game.route ? (i === RUN.length - 1 ? "boss" : "?") : r.kind))));
  hudCache = {};
}
const PIP = { combat: "⚔", elite: "🔥", shop: "🛒", event: "💬", challenge: "⚡", nest: "🕸", treasure: "💎", boss: "👑", "?": "?" };
const pipIcon = (kind) => PIP[kind] || "⚔";
export function updateHud(game, me) {
  if (!hud || !me) return;
  const set = (k, v, fn) => {
    if (hudCache[k] !== v) (hudCache[k] = v), fn(v);
  };
  // 诅咒: one violet tag per curse under the coins; tap one for what it does
  set("curses", (game.curses || []).join(","), (v) => {
    const box = hud.querySelector(".hcurses");
    box.innerHTML = v ? v.split(",").map((id) => `<button class="hc-tag" data-id="${id}"><img src="${iconURL("curse", 1)}" alt="">${CURSES[id].name}</button>`).join("") : "";
    box.querySelectorAll(".hc-tag").forEach((b) => (b.onclick = (e) => (e.stopPropagation(), toast(`诅咒·${CURSES[b.dataset.id].name}：${CURSES[b.dataset.id].desc}`))));
  });
  set('mounted',!!me.mounted, mounted=>{
    const b=hud.querySelector('.pet-ride-btn');if(b){b.querySelector('span').textContent=mounted?'下骑':'骑乘';b.disabled=!!me.dead||!!me.downed;}
    for(const slot of ['atk','ult']) {
      const name=mounted?PETS[me.pet.id][slot==='atk'?'rideAttack':'rideUlt']:CHARS[me.cid][slot].name;
      const url=mounted?petPortrait(me.pet.id,3):iconURL(skillIcon(me.cid,slot),4);
      document.querySelectorAll(`.b-${slot} .ico,.s-${slot} .ico`).forEach(im=>im.src=url);
      document.querySelectorAll(`.b-${slot} .lb`).forEach(n=>n.textContent=name);
      hud.querySelector(`.s-${slot}`).title=name;
    }
  });
  const ride=hud.querySelector('.pet-ride-btn');if(ride)ride.disabled=!!me.dead||!!me.downed;
  set("hp", me.hp + "/" + me.maxHp, (v) => {
    hud.querySelector(".bar.hp i").style.width = (100 * Math.max(0, me.hp)) / me.maxHp + "%";
    hud.querySelector(".bar.hp span").textContent = "❤ " + v;
  });
  set("sh", me.shield + "/" + me.maxShield, (v) => {
    hud.querySelector(".bar.sh i").style.width = (100 * me.shield) / Math.max(1, me.maxShield) + "%";
    hud.querySelector(".bar.sh span").textContent = "🛡 " + v;
  });
  set("coins", me.coins, (v) => (hud.querySelector(".coins").textContent = v));
  set("cubes", me.cubes, (v) => (hud.querySelector(".cubes").textContent = v));
  set("room", game.roomIdx, (v) => hud.querySelectorAll(".pip").forEach((p, i) => {
    p.className = "pip o1" + (i < v ? " done" : i === v ? " now" : ""); // not "cur": that is the currency icon class
    // 梦境航线: the rooms walked so far show their kind, the ones ahead stay a question mark (the boss is always last)
    if (game.route) p.textContent = pipIcon(i <= game.route.step ? game.route.cols[i][game.route.path[i]].kind : i === game.route.cols.length - 1 ? "boss" : "?");
  }));
  // boss bars: one per boss of this room, kept (empty) after it falls; 双首领 splits the same strip into two shorter bars,
  // left to right as they stood when they appeared
  if (hudCache.bossRoom !== game.roomIdx) (hudCache.bossRoom = game.roomIdx), (hudCache.bossSeen = []);
  const living = game.enemies.filter((e) => e.boss && !e.dead && e.hp > 0 && (!game.world || e.aggro)), seen = hudCache.bossSeen; // (梦境大陆: a sleeping boss shows no bar)
  if (game.world) for (let k = seen.length - 1; k >= 0; k--) if (!living.some((e) => e.id === seen[k].id)) seen.splice(k, 1); // (梦境大陆: a fallen or calmed boss drops its bar)
  for (const e of living) if (!seen.some((b) => b.id === e.id)) seen.push({ id: e.id, name: e.def.name, x: e.x }), seen.sort((a, b) => a.x - b.x);
  const bossVals = seen.slice(0, 2).map((b) => { const e = living.find((q) => q.id === b.id); return e ? Math.ceil((e.hp / e.maxHp) * 200) : 0; });
  set("boss", living.length ? bossVals.join(",") + "|" + seen.map((b) => b.id).join(",") : -1, () => {
    const box = hud.querySelector(".bossbars"), bars = box.querySelectorAll(".bossbar");
    box.style.display = living.length ? "" : "none";
    bars.forEach((bb, k) => {
      bb.style.display = k < bossVals.length ? "" : "none";
      if (k >= bossVals.length) return;
      bb.querySelector("i").style.width = bossVals[k] / 2 + "%";
      bb.querySelector(".nm").textContent = seen[k].name;
    });
  });
  // buffs
  const bl = [];
  for (const k of ["speed", "rage", "star", "infuse", "ultOn", "slow", "burn", "poison"]) if (me.buff[k] > 0) bl.push(k + Math.ceil(me.buff[k]));
  set("buffs", bl.join(","), () => {
    const b = hud.querySelector(".buffs");
    b.innerHTML = "";
    for (const k of ["speed", "rage", "star", "infuse", "ultOn", "slow", "burn", "poison"]) if (me.buff[k] > 0) {
      const d = el("div", "buff o1", `${k === "infuse" && me.infuseElem ? "灌注·" + ELEM[me.infuseElem].name : STATUS[k].name} ${Math.ceil(me.buff[k])}s`);
      d.style.background = STATUS[k].color;
      b.appendChild(d);
    }
  });
  // banner
  const bn = game.banner ? game.banner.text + "|" + game.banner.sub : "";
  set("banner", bn, () => {
    const slot = hud.querySelector(".banner-slot");
    slot.innerHTML = "";
    if (game.banner) slot.appendChild(el("div", "banner outline" + (game.banner.boss ? " boss" : ""), game.banner.boss ? `<small class="bb-kick">首领登场</small><b>${game.banner.text}</b><small>${game.banner.sub || ""}</small>` : `<b>${game.banner.text}</b><small>${game.banner.sub || ""}</small>`));
  });
  // cooldowns (PC widgets + touch buttons)
  const c = CHARS[me.cid];
  const sk = me.skillCdFrac ?? Math.max(0, me.skillCd) / (c.skill.cd * me.st.cd);
  const dk = me.dashCdFrac ?? Math.max(0, me.dashCd) / 1.6;
  const uk = Math.min(1, me.ult);
  const q = (x) => Math.round(x * 50) / 50;
  const skCd = sk * c.skill.cd * me.st.cd, dkCd = dk * 1.6;
  const t1 = (v) => (Math.ceil(v * 10) / 10 || 0.1).toFixed(1); // never shows "0.0" while still cooling down
  const skT = sk > 0 ? (skCd >= 1 ? String(Math.ceil(skCd)) : t1(skCd)) : "", dkT = dk > 0 ? t1(dkCd) : "";
  // the key holds what is actually shown (ready state + countdown text): rounding alone could hide the
  // last step from "0.0" to ready and leave the button grey
  set("cds", q(sk) + "," + q(dk) + "," + q(uk) + "," + (me.input.atk ? 1 : 0) + "," + skT + "," + dkT + "," + (sk <= 0 ? 1 : 0) + (dk <= 0 ? 1 : 0) + (uk >= 1 ? 1 : 0), () => {
    const upd = (key, frac, ready, secs, ring) => {
      const nodes = [hud.querySelector(".s-" + key), document.querySelector(".b-" + key)];
      for (const n of nodes) {
        if (!n) continue;
        const cd = n.querySelector(".cd, .cdm");
        if (cd) cd.style.setProperty("--p", Math.round(frac * 100) + "%");
        const was = n.classList.contains("ready");
        n.classList.toggle("ready", ready);
        if (ready && !was && hudCache.started) {
          n.classList.remove("ping");
          void n.offsetWidth;
          n.classList.add("ping");
        }
        const t = n.querySelector(".cdt");
        if (t) t.textContent = secs;
        if (ring != null) n.style.setProperty("--chg", Math.round(ring * 100) + "%");
      }
    };
    upd("skill", sk, sk <= 0, skT);
    upd("dash", dk, dk <= 0, dkT);
    upd("ult", 0, uk >= 1, uk < 1 ? Math.floor(uk * 100) + "%" : "", uk);
    const firing = !!me.input.atk;
    for (const n of [hud.querySelector(".s-atk"), document.querySelector(".b-atk")]) n && n.classList.toggle("firing", firing);
    hudCache.started = true;
  });
  // tip line
  let tip = "";
  if (game.room && game.room.kind === "shop" && me.nearShop) tip = `${me.nearShop.name}：◎${me.nearShop.price}（${load().sel && "按攻击键购买"}）`;
  if (me.downed && !game.pvp) tip = "倒地了！等待队友靠近救援…";
  if (game.phase === "portal") tip = game.portals ? "走进一扇传送门，选择下一个房间" : "前往传送门 ↓";
  if (game.npc && !game.eventDone && !game.npc.open && game.phase === "event") tip = `走近${NPCS[game.npc.id]?.name || "访客"}，按攻击键交谈`;
  set("tip", tip, (v) => {
    const t = hud.querySelector(".tipline");
    t.style.display = v ? "" : "none";
    t.textContent = v;
  });
  me.nearShop = null;
  if (game.pvp) {
    const sc = game.players.map((p) => `${p.name}:${game.pvpScore[p.id] || 0}`).join(" ") + ` / ${game.pvpRule.goal}`;
    set("pvp", sc, (v) => (hud.querySelector(".pvpscore").textContent = (game.pvpRule.zone ? "⛳ " : "⚔ ") + v));
  }
}

// ------------------------------------------------------------------ cards
export function showCards(game, me, ids, onPick) {
  closeCards();
  if (!ids?.length) return;
  document.body.classList.add("cards-open");
  const md = el("div", "modal cards-modal");
  md.innerHTML = `<div class="cm-wrap"><div class="cm-title outline">选择一张技能卡</div><div class="cm-sub o1">清场奖励 · 构筑你的混搭流派</div><div class="cards"></div><div class="build o1"></div><div class="muted cm-hint">点击卡牌选择</div></div>`;
  const wrap = $(".cards", md);
  const els = [];
  ids.forEach((id, i) => {
    const c = cardById(id, me.cid);
    if (!c) return;
    const lv = me.cards[id] || 0;
    const d = el("div", "card2 " + c.r);
    d.style.setProperty("--rc", RARITY[c.r].color);
    d.style.animationDelay = i * 0.09 + "s";
    let art;
    if (c.fuse) {
      const fe = ELEM[CHARS[c.fuse].elem];
      art = `<div class="c-art fuse" style="--ac:${fe.color}"><img class="c-por" src="assets/portrait_${c.fuse}.png" alt=""><img class="c-badge" src="${iconURL(c.kind === "atk" ? c.fuse + "_atk" : skillIcon(c.fuse, "skill"), 3)}" alt=""></div>`;
    } else if (c.r === "UR") {
      // 觉醒卡: the two ingredients fused
      const [a, b] = Object.keys(c.need);
      art = `<div class="c-art evo"><i class="c-rays"></i><img class="c-ico ea" src="${iconURL(a, 4)}" alt=""><img class="c-ico eb" src="${iconURL(b, 3)}" alt=""></div>`;
    } else art = `<div class="c-art" style="--ac:${RARITY[c.r].color}"><i class="c-rays"></i><img class="c-ico" src="${iconURL(id, 4)}" alt=""></div>`;
    // an ingredient of a 觉醒 recipe says what it leads to
    const evo = c.r === "UR" ? null : EVOLUTIONS.find((ev) => ev.need[id] && !me.cards[ev.id]);
    const evoLine = c.r === "UR" ? `<div class="c-evo">${Object.entries(c.need).map(([k, n]) => cardName(k) + (n > 1 ? "×" + n : "")).join(" + ")}</div>` : evo ? `<div class="c-evo">可觉醒 · ${evo.name}</div>` : "";
    // 觉醒卡 skip the 唯一 line: the 觉醒 tag says it, and the recipe line already fills the face
    const pips = c.r === "UR" ? "" : c.max > 1 ? `<div class="c-pips">${Array.from({ length: c.max }, (_, k) => `<i class="${k < lv ? "on" : k === lv ? "new" : ""}"></i>`).join("")}</div>` : `<div class="c-pips one">${lv ? "已拥有" : "唯一"}</div>`;
    d.innerHTML = `<i class="c-frame"></i><div class="c-rar o1">${c.r}</div>${art}<div class="c-body"><div class="c-name">${c.name}</div><span class="c-tag o1">${c.tag}</span><div class="c-desc">${c.desc}</div>${evoLine}${pips}</div>`; // (keys 1/2/3 still pick; no number badge)
    d.onclick = () => pick(id, d);
    wrap.appendChild(d);
    els.push(d);
  });
  const owned = Object.entries(me.cards);
  const b = $(".build", md);
  if (owned.length) b.innerHTML = owned.map(([id, n]) => `<span><img src="${iconURL(cardIcon(id), 2)}" alt="">${cardById(id, me.cid)?.name || id}${n > 1 ? "×" + n : ""}</span>`).join("");
  let done = false;
  function pick(id, d) {
    if (done) return;
    done = true;
    removeEventListener("keydown", key);
    sfx("card");
    md.classList.add("picking");
    for (const o of els) o.classList.add(o === d ? "picked" : "dropped");
    setTimeout(() => {
      md.remove();
      document.body.classList.remove("cards-open");
      onPick(id);
    }, 520);
  }
  function key(e) {
    if (e.repeat) return;
    const k = { Digit1: 0, Digit2: 1, Digit3: 2, KeyJ: 0, KeyK: 1, KeyL: 2 }[e.code];
    if (k != null && ids[k]) pick(ids[k], els[k]);
  }
  setTimeout(() => addEventListener("keydown", key), 350);
  md._cleanup = () => (removeEventListener("keydown", key), document.body.classList.remove("cards-open"));
  root.appendChild(md);
  sfx("card");
}
export function closeCards() {
  root.querySelectorAll(".cards-modal").forEach((n) => (n._cleanup && n._cleanup(), n.remove()));
}

// ------------------------------------------------------------------ pause / results
/** 暂停 · 构筑: one small icon tile per card (×N badge, rarity border), strongest first, so even a long 无尽 build fits
 *  in a few rows without scrolling; tap a tile for its name and effect on the line below */
const RORDER = { UR: 0, SSR: 1, SR: 2, R: 3, N: 4 };
function pauseBuild(box, me) {
  const owned = Object.entries(me.cards).map(([id, n]) => [id, n, cardById(id, me.cid)]).filter((o) => o[2]);
  box.classList.add("pz-build");
  if (!owned.length) return void (box.textContent = "还没有技能卡");
  owned.sort((a, b) => (RORDER[a[2].r] ?? 5) - (RORDER[b[2].r] ?? 5) || b[1] - a[1]);
  const total = owned.reduce((t, o) => t + o[1], 0);
  box.innerHTML = `<div class="pb-head"><b>构筑</b><span>${owned.length} 种 · ${total} 张</span></div><div class="pb-grid">${owned.map(([id, n, c]) => `<button class="pb-t" data-id="${id}" style="--rc:${RARITY[c.r]?.color || "#888"}"><img src="${iconURL(cardIcon(id), 2)}" alt="">${n > 1 ? `<b class="o1">${n}</b>` : ""}</button>`).join("")}</div><div class="pb-info">点图标查看效果</div>`;
  const info = box.querySelector(".pb-info");
  box.querySelectorAll(".pb-t").forEach((t) => (t.onclick = () => {
    box.querySelectorAll(".pb-t.on").forEach((x) => x.classList.remove("on"));
    t.classList.add("on");
    const [, n, c] = owned.find((o) => o[0] === t.dataset.id);
    info.innerHTML = `<b style="color:${RARITY[c.r]?.color}">${c.name}${n > 1 ? " ×" + n : ""}</b>　${c.desc}`;
  }));
}
export function showPause(game, opts) {
  const md = el("div", "modal pause-modal");
  const m = load();
  // top row: toggles; bottom row: 放弃本局 (left) and 继续 (right)
  md.innerHTML = `<div class="panel pause-p"><h2 class="outline">暂停</h2><div class="row r1"></div><div class="row r2"></div><div class="build o1"></div></div>`;
  const tg = (label,get,flip,audio=false)=>btn(`${label}：${get()?"开":"关"}`,`${audio&&get()?"green":"gray"} small pz-tg`,e=>{flip();save();const b=e.target.closest("button");b.innerHTML=`${label}：${get()?"开":"关"}`;if(audio){b.classList.toggle("green",get());b.classList.toggle("gray",!get());}});
  $(".r1", md).append(
    tg("音效", () => m.sound, () => ((m.sound = !m.sound), setSound(m.sound)),true),
    tg("音乐", () => m.music, () => ((m.music = !m.music), setMusic(m.music)),true),
    tg("自动攻击", () => m.autoFire, () => (m.autoFire = !m.autoFire)),
  );
  $(".r2", md).append(btn(opts.quitLabel || "放弃本局", (opts.quitClass || "red") + " pz-act", () => (md.remove(), opts.quit())));
  if (opts.saveQuit) $(".r2", md).append(btn("保存退出", "blue pz-act", () => (md.remove(), opts.saveQuit()))), $(".r2", md).classList.add("c3");
  $(".r2", md).append(btn("继续", "pz-act", () => (md.remove(), opts.resume())));
  const me = opts.me;
  if (me) {
    const owned = Object.entries(me.cards);
    pauseBuild($(".build", md), me);
  }
  root.appendChild(md);
  return md;
}
export function showTutorial(go) {
  const md = el("div", "modal");
  const touch = document.body.classList.contains("touchmode");
  md.innerHTML = `<div class="panel" style="max-width:640px;text-align:center"><h2 class="outline">操作说明</h2>
   <div class="row" style="gap:18px;align-items:stretch">
    <div class="kit o1" style="text-align:left;flex:1;max-height:none">
     <div style="color:#ffe36a">${touch ? "📱 手机" : "⌨ 电脑"}</div>
     ${touch ? "左侧任意位置拖动 = 移动<br>右下红键 = 攻击（按住自动锁定最近的敌人，拖动可手动瞄准；暂停菜单可开启自动攻击）<br>蓝键 = 技能 · 黄键 = 大招（轻点自动瞄准，拖动瞄准松手释放）<br>绿键 = 闪避（短暂无敌）" : "<span class='key'>W</span><span class='key'>A</span><span class='key'>S</span><span class='key'>D</span> 移动<br><span class='key'>J</span> 按住攻击：自动吸附锁定范围内最近的敌人<br><span class='key'>K</span> 小技能 · <span class='key'>L</span> 大招（打出伤害充能）<br><span class='key'>空格</span> 闪避（短暂无敌）· <span class='key'>Esc</span> 暂停"}
    </div>
    <div class="kit o1" style="text-align:left;flex:1;max-height:none">
     <div style="color:#ffe36a">生存要点</div>
     🛡 护盾受击后几秒自动回满，❤ 生命不会<br>🌿 躲进草丛可以隐身<br>✦ 不同元素先后命中同一敌人 = 元素反应<br>📦 清场后开箱选卡，构筑你的混搭流派
    </div></div><div class="row" style="margin-top:12px"></div></div>`;
  $(".row:last-child", md).appendChild(btn("出发！", "big", () => (md.remove(), go())));
  root.appendChild(md);
}
export function resultHero(cid, win = true) {
  return cid && CHARS[cid] ? `<div class="res-hero${win ? "" : " lost"}"><i class="res-glow"></i><img src="assets/hero_${cid}.png" alt="${CHARS[cid].name}"></div>` : "";
}
export function showResult(r, onAgain, onLobby) {
  closeCards(); // a pending card choice must not cover the results
  // landscape two-column panel: everything (incl. the buttons) fits a 360px-tall phone screen without scrolling
  const md = el("div", "modal result");
  // Progress and new rewards come before routine bonuses. Stable ties retain run order.
  const priority = (label) => /首通|新地图|新角色|新纪录|角色升级/.test(label) ? 0 : /梦境藏品/.test(label) ? 1 : /梦境裂隙|放弃裂隙/.test(label) ? 2 : /梦境矿场/.test(label) ? 3 : /怪物图鉴/.test(label) ? 4 : 5;
  const extras = [...(r.extras || [])].sort((a, b) => priority(a[0]) - priority(b[0]));
  if (!extras.length) extras.push(["本局晶石", `+${r.tokens}`]);
  const chip = ([label, value]) => {
    // Emoji and pixel text have different baselines: align separate, fixed icon boxes.
    const parts = label.match(/^(⛏|📖|🔓)\s*(.*)$/u);
    return `<div class="res-chip o1"><span class="res-label">${parts ? `<i class="res-icon" aria-hidden="true">${parts[1]}</i>${parts[2]}` : label}</span><b>${value}</b></div>`;
  };
  const hero = resultHero(r.cid, r.win);
  md.innerHTML = `<div class="panel res2 ${r.win ? "win" : "lose"}">
    <div class="res-l">
      <h2 class="outline">${r.title}</h2>
      <div class="res-sub o1">${r.sub || ""}</div>
      <div class="res-mid">${hero}<div class="res-rewards"><div class="res-gain" data-cur="gem"><span class="big outline">+${r.tokens}</span><div class="gem"></div></div></div></div>
      <div class="res-extras${extras.length > 2 ? " has-more" : ""}">${extras.slice(0, 2).map(chip).join("")}${extras.length > 2 ? `<button class="res-more o1" aria-haspopup="dialog" aria-expanded="false">其余 ${extras.length - 2} 项</button>` : ""}</div>
    </div>
    <div class="res-r">
      <div class="res-stats">${r.rows.map(([a, b], i) => `<div class="res-st" style="animation-delay:${0.08 + i * 0.05}s"><span>${a}</span><b class="outline">${b}</b></div>`).join("")}</div>
      <div class="row acts"></div>
    </div></div>`;
  const more = $(".res-more", md);
  if (more) more.onclick = () => {
    if ($(".res-details", md)) return;
    const overlay = el("div", "res-details");
    overlay.innerHTML = `<section class="panel res-sheet" role="dialog" aria-modal="true" aria-labelledby="res-detail-title" tabindex="-1"><header><h2 id="res-detail-title">本局收获</h2></header><div class="res-detail-list" tabindex="0" aria-label="结算明细">${extras.map(chip).join("")}</div></section>`;
    const sheet = $(".res-sheet", overlay);
    const close = () => { overlay.remove(); more.setAttribute("aria-expanded", "false"); more.focus(); };
    const closeButton = btn("收起 ↓", "blue", close);
    $("header", sheet).appendChild(closeButton);
    overlay.onclick = (e) => { if (e.target === overlay) close(); };
    overlay.onkeydown = (e) => {
      if (e.key === "Escape") { e.stopPropagation(); close(); }
      if (e.key === "Tab") { e.preventDefault(); (document.activeElement === closeButton ? $(".res-detail-list", sheet) : closeButton).focus(); }
    };
    md.appendChild(overlay);
    more.setAttribute("aria-expanded", "true");
    closeButton.focus();
  };
  const a = $(".acts", md);
  if (onAgain) a.appendChild(btn("再来一局", "", onAgain));
  a.appendChild(btn("返回大厅", "blue", onLobby));
  root.appendChild(md);
  md.querySelectorAll("[data-cur]").forEach((b) => (b.onclick = () => import("./mineui.js").then((M) => M.showCurInfo(b.dataset.cur))));
}
export function showMsg(title, text, okLabel = "好的", ok) {
  const md = el("div", "modal");
  md.innerHTML = `<div class="panel" style="text-align:center;max-width:460px"><h2 class="outline">${title}</h2><div class="muted" style="font-size:14px;color:#fff">${text}</div><div class="row" style="margin-top:10px"></div></div>`;
  $(".row", md).appendChild(btn(okLabel, "", () => (md.remove(), ok && ok())));
  root.appendChild(md);
  return md;
}
