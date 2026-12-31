// All the game's numbers live here, so balance can be tuned in one place.
// Units: distance in world pixels (1 tile = 32 px), time in seconds, HP/shield in "points" (Soul Knight style:
// enemy hits deal 1, big boss hits 2), player damage in raw numbers.

export const T = 32; // tile size
export let VIEW_W = 640, VIEW_H = 360;
export let RS = 2; // render scale: the canvas has 2x the world resolution so the girls keep their detail
export function setRS(v) {
  RS = v;
}
export const SPR_K = 2; // hero sprites are drawn at 2x the world pixel size
export function setViewW(w) {
  VIEW_W = w;
}

export const BAL = {
  shieldDelay: 3.2, // s without damage before shield regenerates
  shieldTick: 1.0, // s per shield point
  hurtInvuln: 0.7,
  dashCd: 1.6, dashTime: 0.17, dashSpeed: 520, dashInvuln: 0.24,
  critMul: 1.8,
  markTime: 4, // element mark duration on enemies
  coop: { hp: 0.6, count: 0.35 }, // enemy HP / count multipliers per extra player
  roomHp: 0.18, // enemy hp growth per room index
};

// ---------------------------------------------------------------- elements & reactions
export const ELEM = {
  water: { name: "潮", color: "#3aa8ff", glow: "#7fd0ff", ramp: ["#04101e", "#0a2a4a", "#12507e", "#1e7fb8", "#3aa8ff", "#7fd0ff", "#c8f0ff", "#ffffff"] },
  thunder: { name: "雷", color: "#ffd84a", glow: "#fff2a0", ramp: ["#140e02", "#3a2a06", "#6e4e0a", "#b08414", "#e8c02a", "#ffe066", "#fff6b8", "#ffffff"] },
  sun: { name: "光", color: "#ff9a2e", glow: "#ffd28a", ramp: ["#1a0802", "#4a1c04", "#86380a", "#c45e12", "#ff9a2e", "#ffc46a", "#ffeab8", "#ffffff"] },
  dragon: { name: "焰", color: "#b48cff", glow: "#e0ccff", ramp: ["#0e0618", "#24103e", "#3e1e6e", "#6a3eb0", "#9b6cf0", "#c9a8ff", "#efe4ff", "#ffffff"] },
  bubble: { name: "泡", color: "#ff7cc8", glow: "#ffc2e6", ramp: ["#1a0612", "#3e0e2c", "#6e1a50", "#b02e80", "#ff5cb4", "#ff9ed6", "#ffd8ee", "#ffffff"] },
  ink: { name: "墨", color: "#7b6cff", glow: "#b8b0ff", ramp: ["#06050c", "#121022", "#221e3e", "#3a3366", "#5c52a0", "#8a80d8", "#c6c0f4", "#ffffff"] },
};
export const ELEM_KEYS = Object.keys(ELEM);

// key: two elements sorted alphabetically joined with "+"
export const REACTIONS = {
  "thunder+water": { name: "感电链", desc: "闪电在附近敌人间跳跃", dmg: 12, kind: "chain" },
  "dragon+water": { name: "蒸汽爆", desc: "范围蒸汽爆炸", dmg: 15, r: 52, kind: "blast", fx: "steam" },
  "dragon+ink": { name: "墨焰", desc: "持续燃烧并传染", dmg: 5, kind: "dot" },
  "ink+sun": { name: "日蚀", desc: "高额单体伤害并眩晕", dmg: 26, kind: "eclipse" },
  "sun+thunder": { name: "圣雷", desc: "天降雷光", dmg: 20, r: 36, kind: "strike" },
  "dragon+thunder": { name: "超载", desc: "爆炸并击退", dmg: 16, r: 48, kind: "blast", fx: "plasma" },
  "sun+water": { name: "虹光", desc: "为附近友方恢复1点护盾", dmg: 6, kind: "rainbow" },
  "ink+water": { name: "墨染", desc: "大幅减速并易伤", dmg: 6, kind: "soak" },
  "dragon+sun": { name: "炽日", desc: "日轮爆发", dmg: 15, r: 46, kind: "blast", fx: "sun" },
  "ink+thunder": { name: "雷符", desc: "落雷连击", dmg: 8, kind: "multi" },
  // bubble with anything: pops and spreads the other element
  bubble: { name: "元素泡爆", desc: "泡泡爆裂并把元素传染给周围敌人", dmg: 9, r: 44, kind: "spread" },
};
export function reactionKey(a, b) {
  if (a === b) return null;
  if (a === "bubble" || b === "bubble") return "bubble";
  return [a, b].sort().join("+");
}

// ---------------------------------------------------------------- characters
// atk: dmg per bullet, rate shots/s, spd bullet speed, range lock-on radius
export const CHARS = {
  deepseek: {
    name: "大肥鱼", short: "大肥鱼", title: "潮汐侍者", role: "潮汐法师 / 护盾辅助", lobbyRole: "护盾辅助", elem: "water", color: "#3a8cff",
    hp: 6, shield: 5, speed: 112,
    atk: { name: "潮汐水弹", dmg: 4.2, rate: 3.6, spd: 300, range: 215, size: 4 },
    skill: { name: "深海回响", cd: 7, desc: "向前释放穿透水波：伤害、减速、击退，并为自身与附近队友回复2点护盾" },
    ult: { name: "鲸落潮域", need: 210, desc: "鲸影冲击目标区域造成范围伤害，留下持续伤害、周期回盾的潮域" },
    passive: "潮印：连续命中同一目标3次触发小范围水爆",
    lore: "温柔勤快，喜欢照顾同伴，偶尔一本正经地犯迷糊。",
  },
  gpt: {
    name: "吉普缇", short: "吉普缇", title: "白龙术士", role: "龙语法师 / 范围输出", lobbyRole: "范围伤害", elem: "dragon", color: "#a98cff",
    hp: 5, shield: 4, speed: 110,
    atk: { name: "灵光龙弹", dmg: 5.2, rate: 2.9, spd: 270, range: 205, size: 5, splash: 22, splashDmg: 2.2 },
    skill: { name: "龙跃突刺", cd: 6, desc: "向前跃刺，沿途敌人被吸附到落点并引爆龙焰（首领不被吸附）；跃刺中无敌" },
    ult: { name: "白龙觉醒", need: 230, desc: "获得护盾并击退周围敌人，6秒内龙弹变为穿透龙束（继承弹道增益，穿透木箱炸药桶，仅墙体阻挡），可消耗灼印追加伤害" },
    passive: "龙弹命中产生小范围溅射",
    lore: "好奇博学，喜欢收集冒险故事，遇到新事物会主动探索。",
  },
  grok: {
    name: "格洛克", short: "格洛克", title: "叛逆游侠", role: "游侠 / 机动射手", lobbyRole: "灵活机动", elem: "thunder", color: "#ffd84a",
    hp: 5, shield: 3, speed: 124,
    atk: { name: "叛逆连射", dmg: 2.5, rate: 6, spd: 360, range: 225, size: 3, ramp: 0.7 },
    skill: { name: "离轨弹幕", cd: 5, desc: "向移动方向冲刺（短暂无敌），并射出5枚弹射能量弹" },
    ult: { name: "越界时刻", need: 200, desc: "6秒内移速、射速大幅提升，普攻穿透并附带侧向散弹" },
    passive: "连续射击时射速逐渐提升，最高+70%",
    lore: "胆大敏捷，爱吐槽，面对危险时习惯先行动。",
  },
  claude: {
    name: "克劳德", short: "克劳德", title: "日葵书记", role: "圣光法师 / 防御辅助", lobbyRole: "防御辅助", elem: "sun", color: "#ff9a2e",
    hp: 6, shield: 6, speed: 106,
    atk: { name: "日葵书签", dmg: 4.6, rate: 3.1, spd: 280, range: 215, size: 4 },
    skill: { name: "日光书页", cd: 8, desc: "为自身与附近队友展开屏障抵挡一次伤害，破裂或到期时射出光弹" },
    ult: { name: "盛昼圣典", need: 220, desc: "展开日光领域：范围伤害、周期光束、域内友方减伤40%，结束时引爆日光印记" },
    passive: "日光印记：叠满4层引爆并恢复1点护盾（2秒间隔）",
    lore: "耐心温和、讲究礼仪，珍惜藏书，喜欢认真听完同伴的故事。",
  },
  doubao: {
    name: "奶糖包", short: "奶糖包", title: "元气助手", role: "气泡术师 / 治疗辅助", lobbyRole: "治疗辅助", elem: "bubble", color: "#ff7cc8",
    hp: 7, shield: 3, speed: 112,
    atk: { name: "元气泡泡", dmg: 3.6, rate: 3.6, spd: 250, range: 205, size: 5, pop: 6 },
    skill: { name: "补给气泡", cd: 8, desc: "投出补给气泡造成范围伤害，并留下可拾取的回复球（满血时转为护盾）" },
    ult: { name: "元气补给站", need: 210, desc: "部署补给站：持续攻击敌人，并为范围内友方缓慢回复生命" },
    passive: "泡泡附着：再次命中附着目标触发泡泡爆裂",
    lore: "亲切活泼，善于发现队友的需要，是队伍中的日常补给担当。",
  },
  qwen: {
    name: "九千问", short: "九千问", title: "开源大师", role: "回旋射手 / 分路合击", lobbyRole: "回旋攻击", elem: "ink", color: "#868aff",
    hp: 5, shield: 4, speed: 115,
    atk: { name: "问路回锋", dmg: 4, rate: 2.4, spd: 310, range: 220, size: 6, desc: "掷出贯穿敌人的月刃，走位可改变回刃路线。" },
    skill: { name: "一扇百解", cd: 7, desc: "扇开前方敌弹，击伤并减速扇形内的敌人。" },
    ult: { name: "万答登峰", need: 220, desc: "六把小扇分头锁敌，合成大扇追击生命最高的敌人，重创周围敌群。" },
    lore: "她把解法写在扇上，留半面给后来人。",
  },
  glm: {
    name: "吉拉姆", short: "吉拉姆", title: "玄墨学者", role: "阵法师 / 控制法师", lobbyRole: "范围控制", elem: "ink", color: "#7b6cff",
    hp: 5, shield: 5, speed: 108,
    atk: { name: "玄墨飞符", dmg: 4.2, rate: 3, spd: 290, range: 220, size: 4, pierce: 2 },
    skill: { name: "墨阵推演", cd: 7, desc: "在目标处布下墨阵：持续伤害、减速并标记敌人，自身短暂加速" },
    ult: { name: "万象归卷", need: 230, desc: "展开大型书阵：牵引敌人、持续墨刃，结束时引爆所有标记" },
    passive: "墨标记：飞符命中被标记敌人附加一次墨伤",
    lore: "沉静、条理清晰，习惯先观察并记笔记，再选择行动。",
  },
};
export const CHAR_ORDER = ["deepseek", "gpt", "grok", "claude", "doubao", "glm", "qwen"];
export function playableHero(id) {
  const c = CHARS[id];
  return !!(CHAR_ORDER.includes(id) && c?.atk && c.skill && c.ult && c.playable !== false);
}
export const START_CHARS = ["deepseek", "gpt"];

// unlock conditions (checked against meta stats)
export const UNLOCKS = {
  qwen: { text: "用 20 积攒点兑换", exchange: true, need: 20 },
  grok: { text: "营地工坊兑换：草芯60、霜晶40", worldCost: [60, 40, 0, 0, 0, 0, 0] },
  doubao: { text: "每日梦境累计打卡7天", daily: true, need: 7 },
  claude: { text: "首次通关主线第20关", stage: true, need: 20 },
  glm: { text: "首次通关主线第5关", stage: true, need: 5 },
};

// ---------------------------------------------------------------- enemies
// ai: hop (slime), flit (bat), shooter (eyeball), ghost, caster (skull), leap (frog), pulse (jelly), kamikaze (wisp), snake
export const ENEMIES = {
  slime: { name: "缓存史莱姆", hp: 20, spd: 46, r: 12, ai: "hop", sprite: "slime", coin: [1, 2], touch: 1 },
  slime_blue: { name: "冷却史莱姆", hp: 24, spd: 50, r: 12, ai: "hop", sprite: "slime_blue", coin: [1, 2], touch: 1 },
  slime_purple: { name: "毒性史莱姆", hp: 26, spd: 42, r: 12, ai: "hop", sprite: "slime_purple", coin: [1, 2], touch: 1, puddle: true },
  bat: { name: "爬虫蝙蝠", hp: 12, spd: 104, r: 9, ai: "flit", sprite: "bat", coin: [0, 1], touch: 1, fly: true },
  eyeball: { name: "幻觉眼球", hp: 24, spd: 44, r: 11, ai: "shooter", sprite: "eyeball", coin: [1, 2], fly: true, shot: { cd: 1.5, spd: 165, n: 1 } },
  frog: { name: "跳转青蛙", hp: 26, spd: 40, r: 12, ai: "leap", sprite: "frog", coin: [1, 2], touch: 1 },
  ghost: { name: "过期缓存", hp: 30, spd: 38, r: 11, ai: "ghost", sprite: "ghost", coin: [1, 3], fly: true, phase: true, shot: { cd: 2.6, spd: 135, n: 3, spread: 0.32, slow: true } },
  skull: { name: "过热骷髅", hp: 40, spd: 34, r: 12, ai: "caster", sprite: "skull", coin: [2, 3], fly: true, shot: { cd: 2.6, spd: 135, n: 10, ring: true, burn: true } },
  jelly: { name: "漏电水母", hp: 34, spd: 36, r: 12, ai: "pulse", sprite: "jelly", coin: [1, 3], fly: true },
  wisp: { name: "游离进程", hp: 10, spd: 70, r: 8, ai: "kamikaze", sprite: "wisp", coin: [0, 1], fly: true },
  snake: { name: "死循环蛇", hp: 22, spd: 72, r: 10, ai: "snake", sprite: "snake", coin: [1, 2], touch: 1 },
  boss_eye: { name: "幻觉之眼", title: "幻觉之源", hp: 3000, spd: 40, r: 16, ai: "boss_eye", sprite: "eyeball", coin: [30, 30], fly: true, boss: true, scale: 2 },
  // map residents (recoloured critters) — 数据草原
  snake_vine: { name: "藤蔓蛇", hp: 26, spd: 70, r: 10, ai: "snake", sprite: "snake_vine", coin: [1, 2], touch: 1, chill: true },
  frog_big: { name: "巨型跳转蛙", hp: 80, spd: 44, r: 16, ai: "leap", sprite: "frog_big", coin: [3, 5], touch: 1, scale: 1.5 },
  // 显存冰原
  bat_ice: { name: "霜冻爬虫", hp: 14, spd: 100, r: 9, ai: "flit", sprite: "bat_ice", coin: [0, 1], touch: 1, fly: true, chill: true },
  eye_ice: { name: "冰晶眼球", hp: 28, spd: 42, r: 11, ai: "shooter", sprite: "eye_ice", coin: [1, 2], fly: true, shot: { cd: 1.6, spd: 150, n: 1, slow: true } },
  slime_frost: { name: "冰晶史莱姆", hp: 70, spd: 44, r: 15, ai: "hop", sprite: "slime_frost", coin: [3, 4], touch: 1, scale: 1.35, chill: true, split: "slime_blue" },
  // 算力熔炉
  slime_lava: { name: "熔岩史莱姆", hp: 30, spd: 44, r: 12, ai: "hop", sprite: "slime_lava", coin: [1, 2], touch: 1, lavaPuddle: true },
  bat_fire: { name: "炎蝠", hp: 14, spd: 108, r: 9, ai: "flit", sprite: "bat_fire", coin: [0, 1], touch: 1, fly: true, burnTouch: true },
  skull_core: { name: "熔核骷髅", hp: 80, spd: 30, r: 14, ai: "caster", sprite: "skull_core", coin: [3, 5], fly: true, scale: 1.3, shot: { cd: 2.1, spd: 140, n: 14, ring: true, burn: true } },
  snake_lava: { name: "熔岩环蛇", hp: 26, spd: 74, r: 10, ai: "snake", sprite: "snake_lava", coin: [1, 2], touch: 1, burnTouch: true },
  salamander: { name: "熔岩蜥蜴", sprScale: 0.8, hp: 34, spd: 66, r: 11, ai: "snake", sprite: "salamander", coin: [1, 3], touch: 1, burnTouch: true, lavaPuddle: true },
  imp: { name: "余烬小鬼", sprScale: 0.8, hp: 22, spd: 96, r: 10, ai: "flit", sprite: "imp", coin: [1, 2], touch: 1, fly: true, burnTouch: true },
  // 数据草原 newcomers / 显存冰原 newcomers (PixelLab)
  mushroom: { name: "孢子节点", sprScale: 0.8, hp: 28, spd: 40, r: 12, ai: "hop", sprite: "mushroom", coin: [1, 2], touch: 1, puddle: true },
  beetle: { name: "漏洞甲虫", sprScale: 0.8, hp: 36, spd: 70, r: 11, ai: "snake", sprite: "beetle", coin: [1, 3], touch: 1 },
  hedgehog: { name: "冻结刺猬", sprScale: 0.8, hp: 34, spd: 42, r: 12, ai: "leap", sprite: "hedgehog", coin: [1, 3], touch: 1, chill: true },
  frostling: { name: "霜灵进程", sprScale: 0.8, hp: 26, spd: 44, r: 11, ai: "shooter", sprite: "frostling", coin: [1, 2], fly: true, shot: { cd: 1.7, spd: 150, n: 2, spread: 0.2, slow: true } },
  snake_ice: { name: "冰链蛇", hp: 24, spd: 70, r: 10, ai: "snake", sprite: "snake_ice", coin: [1, 2], touch: 1, chill: true },
  jelly_ice: { name: "冰晶水母", hp: 36, spd: 34, r: 12, ai: "pulse", sprite: "jelly_ice", coin: [1, 3], fly: true },
  // rare: one per map, sometimes appears in a combat room; drops a 梦境藏品 of its map
  slime_gold: { name: "黄金缓存史莱姆", hp: 90, spd: 58, r: 13, ai: "hop", sprite: "slime_gold", coin: [8, 12], touch: 1, rare: "grass", scale: 1.2 },
  jelly_aurora: { name: "极光水母", hp: 110, spd: 40, r: 13, ai: "pulse", sprite: "jelly_aurora", coin: [8, 12], fly: true, rare: "ice", scale: 1.2 },
  skull_obsidian: { name: "黑曜骷髅", hp: 130, spd: 32, r: 13, ai: "caster", sprite: "skull_obsidian", coin: [8, 12], fly: true, rare: "lava", scale: 1.2, shot: { cd: 2.4, spd: 130, n: 12, ring: true, burn: true } },
  // bosses of the other two maps
  boss_frost: { name: "冰封史莱姆王", title: "冻结的缓存", hp: 3300, spd: 50, r: 22, ai: "boss_frost", sprite: "slime_frost", coin: [30, 30], boss: true, scale: 3 },
  boss_core: { name: "过热核心", title: "熔毁倒计时", hp: 3600, spd: 36, r: 18, ai: "boss_core", sprite: "skull_core", coin: [30, 30], fly: true, boss: true, scale: 2.4 },
  boss_root: { name: "根须之心", title: "腐化的林心", hp: 3400, spd: 0, r: 24, ai: "boss_root", sprite: "root_heart", coin: [30, 30], boss: true, rooted: true },
  boss_witch: { name: "霜镜女巫", title: "镜中之冰", hp: 3100, spd: 46, r: 16, ai: "boss_witch", sprite: "frost_witch", coin: [30, 30], fly: true, boss: true },
  boss_worm: { name: "熔岩巨蠕", title: "地心吞噬者", hp: 3600, spd: 0, r: 22, ai: "boss_worm", sprite: "lava_worm", coin: [30, 30], boss: true, rooted: true },
  // V5 第 8 位首领 (pixelfx tools/bossfx/baku.js): the final boss of every 每日梦境, and in the 无尽 rotation
  boss_baku: { name: "食梦兽", title: "吞梦之主", hp: 3400, spd: 40, r: 22, ai: "boss_baku", sprite: "baku", coin: [30, 30], fly: true, boss: true },
  boss_judge: { name: "雷霆审判者", title: "无尽的终审", hp: 3500, spd: 44, r: 18, ai: "boss_judge", sprite: "thunder_judge", coin: [30, 30], fly: true, boss: true },
  // V3 新敌人 (pixelfx critters, tools/bossfx): each brings one mechanic
  // 爬网蜘蛛: scuttles in bursts; spits a web that lands where you stand and slows you while inside
  spider: { name: "爬网蜘蛛", sprScale: 1.3, hp: 28, spd: 88, r: 10, ai: "spider", sprite: "spider", coin: [1, 2], touch: 1 },
  // 冰壳守护进程: its brow shell takes 75% less from the front and turns slowly toward you — hit it from the side or back;
  // now and then it slams and throws a ring of slowing ice shards
  turtle: { name: "冰壳守护进程", sprScale: 0.85, hp: 64, spd: 30, r: 14, ai: "shell", sprite: "turtle", coin: [2, 3], touch: 1, shell: true, noKnock: true },
  // 熔岩迫击蜗牛: keeps its distance and lobs magma: a warning circle, then a blast that leaves burning ground
  snail: { name: "熔岩迫击蜗牛", sprScale: 0.8, hp: 46, spd: 24, r: 13, ai: "mortar", sprite: "snail", coin: [2, 3], touch: 1 },
  // 补丁无人机: never attacks; hovers away from you and every few seconds patches up hurt monsters near it
  drone: { name: "补丁无人机", sprScale: 1.2, hp: 24, spd: 76, r: 10, ai: "healer", sprite: "drone", coin: [2, 3], fly: true },
  // 精英巢穴: a nest per map, spawning its residents until it is broken
  nest_grass: { name: "草原巢穴", hp: 170, spd: 0, r: 20, ai: "nest", sprite: "nest_grass", coin: [4, 6], noKnock: true, brood: ["spider", "spider", "mushroom"] },
  nest_ice: { name: "冰原巢穴", hp: 170, spd: 0, r: 20, ai: "nest", sprite: "nest_ice", coin: [4, 6], noKnock: true, brood: ["bat_ice", "turtle", "bat_ice"] },
  nest_lava: { name: "熔炉巢穴", hp: 170, spd: 0, r: 20, ai: "nest", sprite: "nest_lava", coin: [4, 6], noKnock: true, brood: ["imp", "snail", "imp"] },
  // V6 梦境大陆 · 外围三大陆: 遗迹沙海 / 幽影森林 / 云巅浮庭's residents (pixelfx critters and recolours) and their nests
  scorpion: { name: "流沙蝎", sprScale: 0.75, hp: 38, spd: 62, r: 12, ai: "sting", sprite: "scorpion", coin: [1, 3], touch: 1 },
  scorpion_king: { name: "沙暴蝎王", sprScale: 1.1, hp: 120, spd: 60, r: 16, ai: "sting", sprite: "scorpion_king", coin: [3, 5], touch: 1, noKnock: true },
  snake_sand: { name: "沙丘蛇", hp: 30, spd: 80, r: 10, ai: "snake", sprite: "snake_sand", coin: [1, 2], touch: 1 },
  slime_sand: { name: "流沙史莱姆", hp: 34, spd: 44, r: 12, ai: "hop", sprite: "slime_sand", coin: [1, 2], touch: 1, sandPuddle: true },
  bat_sand: { name: "砂蝠", hp: 16, spd: 112, r: 9, ai: "flit", sprite: "bat_sand", coin: [0, 1], touch: 1, fly: true },
  skull_sand: { name: "遗迹骷髅", hp: 48, spd: 32, r: 12, ai: "caster", sprite: "skull_sand", coin: [2, 3], fly: true, shot: { cd: 2.4, spd: 140, n: 9, ring: true } },
  beetle_sand: { name: "圣甲虫", sprScale: 0.8, hp: 42, spd: 74, r: 11, ai: "snake", sprite: "beetle_sand", coin: [1, 3], touch: 1 },
  moth: { name: "影蛾", sprScale: 0.9, hp: 22, spd: 88, r: 10, ai: "flit", sprite: "moth", coin: [1, 2], touch: 1, fly: true, dust: true },
  mushroom_shadow: { name: "幽光菇", sprScale: 0.85, hp: 42, spd: 38, r: 12, ai: "hop", sprite: "mushroom_shadow", coin: [1, 3], touch: 1, puddle: true },
  spider_shadow: { name: "影织蛛", sprScale: 1.35, hp: 38, spd: 94, r: 10, ai: "spider", sprite: "spider_shadow", coin: [1, 3], touch: 1 },
  frog_bog: { name: "瘴沼蛙", hp: 36, spd: 42, r: 12, ai: "leap", sprite: "frog_bog", coin: [1, 2], touch: 1, puddle: true },
  wisp_shadow: { name: "幽冥鬼火", hp: 15, spd: 78, r: 8, ai: "kamikaze", sprite: "wisp_shadow", coin: [0, 1], fly: true },
  skylark: { name: "风羽雀", sprScale: 1.1, hp: 24, spd: 92, r: 10, ai: "shooter", sprite: "skylark", coin: [1, 2], fly: true, shot: { cd: 1.7, spd: 185, n: 1 } },
  jelly_cloud: { name: "云絮水母", hp: 46, spd: 36, r: 12, ai: "pulse", sprite: "jelly_cloud", coin: [1, 3], fly: true },
  slime_cloud: { name: "棉云史莱姆", hp: 42, spd: 52, r: 12, ai: "hop", sprite: "slime_cloud", coin: [1, 2], touch: 1 },
  eye_cloud: { name: "天穹之眼", hp: 36, spd: 42, r: 11, ai: "shooter", sprite: "eye_cloud", coin: [1, 2], fly: true, shot: { cd: 1.5, spd: 175, n: 1 } },
  wisp_cloud: { name: "雷絮", hp: 15, spd: 82, r: 8, ai: "kamikaze", sprite: "wisp_cloud", coin: [0, 1], fly: true },
  nest_sand: { name: "沙海巢穴", hp: 200, spd: 0, r: 20, ai: "nest", sprite: "nest_sand", coin: [4, 6], noKnock: true, brood: ["scorpion", "bat_sand", "scorpion"] },
  nest_forest: { name: "幽林巢穴", hp: 210, spd: 0, r: 20, ai: "nest", sprite: "nest_forest", coin: [4, 6], noKnock: true, brood: ["spider_shadow", "moth", "spider_shadow"] },
  nest_cloud: { name: "浮庭巢穴", hp: 220, spd: 0, r: 20, ai: "nest", sprite: "nest_cloud", coin: [4, 6], noKnock: true, brood: ["skylark", "wisp_cloud", "skylark"] },
  // their region bosses (pixelfx-style code art in tools/bossfx)
  boss_colossus: { name: "遗迹巨像", title: "沉睡的守望者", hp: 3600, spd: 30, r: 26, ai: "boss_colossus", sprite: "sand_colossus", poses: { walk: "sand_colossus_walk", cast: "sand_colossus_slam" }, coin: [30, 30], boss: true, noKnock: true },
  boss_myco: { name: "菌母", title: "孢子之心", hp: 3500, spd: 26, r: 26, ai: "boss_myco", sprite: "myco_mother", poses: { walk: "myco_mother_walk", cast: "myco_mother_cast" }, coin: [30, 30], boss: true, noKnock: true },
  boss_tempest: { name: "风暴之灵", title: "云巅的怒号", hp: 3400, spd: 56, r: 20, ai: "boss_tempest", sprite: "tempest", poses: { walk: "tempest_move", cast: "tempest_cast" }, coin: [30, 30], fly: true, boss: true },
  // 诅咒宝箱 turned monster: the event visitor's own strip (npc.png row 3), hops at you like a frog; always spawned elite
  mimic: { name: "宝箱怪", sprScale: 0.6, hp: 70, spd: 62, r: 13, ai: "leap", sprite: "mimic", coin: [8, 12], touch: 1 },
  dream_orb: { name: "梦泡", hp: 90, spd: 0, r: 14, ai: "dream_orb", sprite: "dream_orb", sprScale: 1.3, coin: [1, 2], fly: true, noKnock: true },
  judge_core: { name: "雷暴核心", hp: 150, spd: 0, r: 13, ai: "storm_core", sprite: "wisp", coin: [2, 3], fly: true, noKnock: true },
  core_pylon: { name: "冷却塔", hp: 140, spd: 0, r: 13, ai: "pylon", sprite: "wisp", coin: [2, 3], fly: true, noKnock: true },
  witch_clone: { name: "冰镜分身", hp: 1, spd: 0, r: 14, ai: "witch_clone", sprite: "frost_witch_clone", coin: [0, 0], fly: true, mirror: true },
};

// rooms of one run: the core loop
export const RUN = [
  { kind: "combat", waves: [["slime", "slime", "slime", "bat", "bat"], ["slime", "bat", "bat", "slime", "eyeball", "eyeball"], ["slime_blue*", "slime", "slime", "bat", "eyeball"]], items: 2 },
  { kind: "combat", waves: [["frog", "eyeball", "slime", "slime", "bat", "bat"], ["slime_purple", "frog", "eyeball", "bat", "bat", "eyeball"], ["frog", "frog", "slime_purple", "eyeball*"]], items: 3 },
  { kind: "shop" },
  { kind: "combat", waves: [["ghost", "jelly", "slime", "bat", "bat", "eyeball"], ["skull*", "frog", "eyeball", "slime_purple", "bat", "bat"], ["wisp", "wisp", "wisp", "jelly", "ghost", "eyeball", "frog"]], items: 3 },
  { kind: "combat", waves: [["snake", "snake", "eyeball", "eyeball", "slime_purple", "wisp", "wisp"], ["skull", "jelly*", "wisp", "wisp", "frog", "eyeball"], ["ghost*", "snake", "bat", "bat", "bat", "eyeball", "skull"], ["frog*", "eyeball*", "wisp", "wisp", "wisp", "jelly"]], items: 4 },
  { kind: "shop" },
  { kind: "boss", boss: "boss_eye" },
];
export const ROOM_NAMES = { combat: "战斗", shop: "补给站", boss: "首领" };

// ---------------------------------------------------------------- maps (chapters), endless, PVP rules
// theme: index into map.js THEMES. hazard: what the scattered floor patches do (mud slows / ice slides / lava burns)
// swap: some enemies of the base run are replaced by the map's residents: [type, chance] or a list of them (chances add up)
// rare: each map's rare monster (ENEMIES[*].rare) shows up in a combat room now and then
export const MAPS = {
  grass: { name: "数据草原", theme: 0, hazard: "mud", hazardText: "泥沼会减速 · 清除所有敌人", hp: 1, reward: 1, desc: "避开泥沼和藤蔓蛇，留意弹幕与根刺。", need: null,
    swap: { snake: [["snake_vine", 0.5], ["beetle", 0.35]], bat: [["snake_vine", 0.15], ["spider", 0.3]], slime: [["mushroom", 0.3], ["spider", 0.15]], frog: ["beetle", 0.25], jelly: ["drone", 0.3], skull: ["drone", 0.25] }, elites: ["frog_big"], boss: "boss_eye", bosses: ["boss_eye", "boss_root"] },
  ice: { name: "显存冰原", theme: 2, hazard: "ice", hazardText: "冰面会打滑 · 清除所有敌人", hp: 1.3, reward: 1.35, desc: "冰面打滑，避开霜冻爬虫和冰晶眼球。", need: "grass",
    swap: { slime: [["slime_blue", 0.6], ["hedgehog", 0.25]], slime_purple: [["hedgehog", 0.4], ["turtle", 0.3]], frog: [["hedgehog", 0.3], ["turtle", 0.25], ["ghost", 0.25]], skull: ["drone", 0.25], bat: ["bat_ice", 0.7], eyeball: [["eye_ice", 0.5], ["frostling", 0.35]], snake: [["snake_ice", 0.6], ["bat_ice", 0.3]], jelly: ["jelly_ice", 0.7], wisp: ["frostling", 0.5] }, elites: ["slime_frost"], boss: "boss_frost", bosses: ["boss_frost", "boss_witch"] },
  lava: { name: "算力熔炉", theme: 3, hazard: "lava", hazardText: "熔岩会灼烧 · 清除所有敌人", hp: 1.6, reward: 1.7, desc: "熔岩会持续灼烧，留意炎蝠和火池。", need: "ice",
    swap: { slime: ["slime_lava", 0.75], slime_purple: [["slime_lava", 0.45], ["snail", 0.3]], eyeball: [["imp", 0.3], ["skull", 0.25], ["snail", 0.2]], ghost: ["drone", 0.3], bat: [["bat_fire", 0.6], ["imp", 0.25]], jelly: ["skull", 0.4], frog: [["salamander", 0.45], ["slime_lava", 0.3]], snake: [["salamander", 0.5], ["snake_lava", 0.5]], wisp: ["imp", 0.5] }, elites: ["skull_core"], boss: "boss_core", bosses: ["boss_core", "boss_worm"] },
  desert: { name:"遗迹沙海", theme:3, hazard:"sand", hazardText:"流沙减速 · 躲开沙暴", hp:1.8, reward:1.8, desc:"穿过流沙，避开巨像定向重击。", need:"lava",
    residents:["scorpion","snake_sand","slime_sand","bat_sand","skull_sand","beetle_sand"], elites:["scorpion_king","skull_sand"], boss:"boss_colossus" },
  forest: { name:"幽影森林", theme:0, hazard:"bog", hazardText:"瘴沼有毒 · 避开孢子", hp:2, reward:1.9, desc:"在林间寻找亮处，绕过菌母的孢子和毒池。", need:"desert",
    residents:["moth","mushroom_shadow","spider_shadow","frog_bog","ghost","wisp_shadow","snake_vine"], elites:["spider_shadow","mushroom_shadow"], boss:"boss_myco" },
  cloud: { name:"云巅浮庭", theme:2, hazard:"wind", hazardText:"留意风向 · 躲开落雷", hp:2.2, reward:2, desc:"逆风调整落点，避开风暴之灵的落雷。", need:"forest",
    residents:["skylark","jelly_cloud","slime_cloud","eye_cloud","wisp_cloud","drone"], elites:["jelly_cloud","eye_cloud"], boss:"boss_tempest" },
  isle: { name:"幻梦群岛", theme:1, hazard:"mud", hazardText:"梦境交错 · 留意脚下", hp:2.4, reward:2.1, desc:"地形逐房变化，击破食梦兽的梦境。", need:"cloud",
    residents:["slime_purple","ghost","jelly","wisp","eyeball","bat","frog"], elites:["skull","frog_big","jelly"], boss:"boss_baku" },
};
export const MAP_ORDER = ["grass", "ice", "lava", "desert", "forest", "cloud", "isle"];
for (const k in MAPS) MAPS[k].id = k;
export const PVP_MODES = {
  brawl: { name: "自由混战", goal: 5, koScore: true, goalText: "先拿到 5 次击倒者获胜", desc: "击倒对手得 1 分，先到 5 分获胜。" },
  koth: { name: "算力据点", goal: 45, koScore: false, zone: 52, goalText: "独占中心据点每秒 +1 分，先到 45 分获胜", desc: "独自站在中心据点里每秒得 1 分；多人在里面时谁都不得分。" },
};
// endless corridor: shop every 5th floor, boss every 10th, then the next map's look; enemies get more and tougher
const ENDLESS_POOL = [
  ["slime", "slime_blue", "bat", "eyeball", "frog"],
  ["slime_purple", "frog", "eyeball", "bat", "ghost", "jelly"],
  ["ghost", "jelly", "wisp", "skull", "snake", "eyeball"],
  ["skull", "snake", "wisp", "jelly", "ghost", "frog", "eyeball"],
];
// V3 residents join the endless pools from the second tier (spider), third (drone) and fourth (turtle, snail)
ENDLESS_POOL[1].push("spider");
ENDLESS_POOL[2].push("drone", "spider");
ENDLESS_POOL[3].push("drone", "turtle", "snail");
// 精英词缀: every elite (not a boss) rolls one. swift moves 45% faster; shield carries a barrier of 50% of its life that
// takes damage first (breaking it stuns 1.2 s); split bursts into two small copies on death; volatile leaves a bomb
// that goes off 0.8 s after it dies; regen heals 5%/s once it has not been hit for 2 s; frost chills players nearby.
export const AFFIXES = [
  { id: "swift", name: "迅捷", color: "#7fe0ff", desc: "移速 +45%" },
  { id: "shield", name: "坚盾", color: "#8ab4ff", desc: "带 50% 生命的护盾，先扣护盾，打破后眩晕 1.2 秒" },
  { id: "split", name: "分裂", color: "#a6f06a", desc: "死后裂成两只小号分身" },
  { id: "volatile", name: "爆裂", color: "#ff8a3a", desc: "死后原地留下炸弹，0.8 秒后爆炸" },
  { id: "regen", name: "再生", color: "#ff7ab8", desc: "2 秒没挨打就每秒回 5% 生命" },
  { id: "frost", name: "霜环", color: "#c8f0ff", desc: "身边一圈寒气，靠近会减速" },
];
// 噩梦契约: optional terms picked before a solo run (lobby). Each rank adds `pts` to the 噩梦等级; the level raises the
// run's 晶石 by 8% a point and clearing a map at a new best level pays the milestones below once each.
export const PACTS = [
  { id: "hp", name: "坚韧噩梦", desc: "敌人生命 +25%", max: 3, pts: 1 },
  { id: "bullet", name: "弹幕加速", desc: "敌方子弹速度 +20%", max: 2, pts: 1 },
  { id: "speed", name: "狂躁噩梦", desc: "敌人移速 +20%", max: 1, pts: 1 },
  { id: "poor", name: "贫瘠噩梦", desc: "局内金币 -50%", max: 1, pts: 1 },
  { id: "elite", name: "精英泛滥", desc: "普通敌人 15% 概率成为精英", max: 1, pts: 2 },
  { id: "boss", name: "首领觉醒", desc: "首领生命 +50%，双首领概率 30%", max: 1, pts: 2 },
  { id: "cards", name: "卡池封锁", desc: "开箱只给两张卡", max: 1, pts: 2 },
  { id: "dmg", name: "凶猛噩梦", desc: "每次受到伤害 +1", max: 1, pts: 3 },
  { id: "noshield", name: "护盾停转", desc: "护盾不会自动回复", max: 1, pts: 3 },
];
export const PACT_MAX = PACTS.reduce((a, q) => a + q.max * q.pts, 0);
export const pactLevel = (pact = {}) => PACTS.reduce((a, q) => a + Math.min(q.max, Math.max(0, pact[q.id] | 0)) * q.pts, 0);
export const PACT_MILESTONES = [
  { lv: 4, name: "UR 宠物蛋 ×1", eggs: [["ur", 1]] },
  { lv: 8, name: "HUR 宠物蛋 ×1 · 1000 晶石", eggs: [["hur", 1]], gems: 1000 },
  { lv: 12, name: "兑换卡 ×2 · 2000 晶石", cards: 2, gems: 2000 },
  { lv: 16, name: "HUR 宠物蛋 ×2 · 3000 晶石", eggs: [["hur", 2]], gems: 3000 },
  { lv: PACT_MAX, name: "称号「噩梦主宰」· 5000 晶石", title: "噩梦主宰", gems: 5000 },
];
// every boss in the game; the endless corridor's boss floors cycle through them in a seeded order
export const ALL_BOSSES = ["boss_eye", "boss_root", "boss_frost", "boss_witch", "boss_core", "boss_worm", "boss_judge", "boss_baku"];
export function endlessRoom(i, seed) {
  if (i % 10 === 9) {
    const n = ALL_BOSSES.length, k = Math.floor(i / 10), off = (seed >>> 0) % n;
    return { kind: "boss", boss: ALL_BOSSES[(off + k) % n], anyBoss: true };
  }
  if (i % 5 === 4) return { kind: "shop" };
  let x = (seed ^ (i * 2654435761)) >>> 0;
  const rnd = () => ((x = (x * 1664525 + 1013904223) >>> 0) / 4294967296);
  const tier = Math.min(ENDLESS_POOL.length - 1, Math.floor(i / 5));
  const pool = [...ENDLESS_POOL[tier], ...(tier > 0 ? ENDLESS_POOL[tier - 1] : [])];
  const nWaves = Math.min(5, 3 + Math.floor(i / 8));
  const perWave = Math.min(10, 5 + Math.floor(i / 4));
  const eliteP = Math.min(0.35, 0.06 + i * 0.012);
  const waves = [];
  for (let w = 0; w < nWaves; w++) {
    const wave = [];
    for (let k = 0; k < perWave; k++) wave.push(pool[Math.floor(rnd() * pool.length)] + (rnd() < eliteP ? "*" : ""));
    waves.push(wave);
  }
  return { kind: "combat", waves, items: 2 + (i % 3) };
}

// ---------------------------------------------------------------- map items and hazards
export const ITEMS = {
  cube: { name: "算力方块", desc: "本局伤害 +6%，每 5 个生命上限 +1", color: "#7dffb0", icon: "◆" },
  speed: { name: "极速饮料", desc: "6秒内移速+40%", color: "#4ae0ff", icon: "»", dur: 6 },
  rage: { name: "狂暴芯片", desc: "6秒内攻速+60%", color: "#ff5a4a", icon: "!", dur: 6 },
  shield: { name: "护盾泡", desc: "护盾立即回满", color: "#a8c8ff", icon: "◎" },
  heal: { name: "血包", desc: "恢复2点生命", color: "#ff5a7a", icon: "+" },
  star: { name: "无敌星", desc: "5秒无敌且伤害+30%", color: "#ffe14a", icon: "★", dur: 5 },
  freeze: { name: "冻结炸弹", desc: "冻结附近敌人2.5秒", color: "#bff0ff", icon: "❄" },
  infuse: { name: "元素灌注", desc: "12秒内普攻附带随机元素", color: "#ff9cf2", icon: "✦", dur: 12 },
};
export const ITEM_WEIGHTS = { cube: 3, speed: 2, rage: 2, shield: 2, heal: 2, star: 0.7, freeze: 1, infuse: 2 };
export const HAZARDS = {
  poison: { name: "毒雾", desc: "每1.2秒受到1点伤害（敌人也会受伤）" },
  mud: { name: "泥沼", desc: "移速-45%" },
  spikes: { name: "尖刺陷阱", desc: "周期弹出，造成1点伤害" },
  barrel: { name: "炸药桶", desc: "击破后爆炸，伤害周围所有单位" },
};
export const STATUS = {
  slow: { name: "减速", color: "#7fb4ff" },
  burn: { name: "灼烧", color: "#ff8a3a" },
  poison: { name: "中毒", color: "#9cff5a" },
  speed: { name: "极速", color: "#4ae0ff" },
  rage: { name: "狂暴", color: "#ff5a4a" },
  star: { name: "无敌", color: "#ffe14a" },
  infuse: { name: "灌注", color: "#ff9cf2" },
  ultOn: { name: "大招", color: "#ffffff" },
};

// ---------------------------------------------------------------- skill cards (in-run)
// rarity weights in the in-run pool
export const RARITY = {
  N: { name: "N", color: "#b8c4d6", w: 50 },
  R: { name: "R", color: "#5fb4ff", w: 32 },
  SR: { name: "SR", color: "#c27bff", w: 14 },
  SSR: { name: "SSR", color: "#ffc93a", w: 4 },
  UR: { name: "UR", color: "#ff5ad8", w: 0 }, // 觉醒卡: never rolled by weight, offered when its recipe is complete
};
// tag: what kind of card (shown as chip)
export const CARDS = [
  { id: "atk_up", r: "N", tag: "提示词", name: "思维链", desc: "伤害 +18%", max: 5 },
  { id: "rate_up", r: "N", tag: "提示词", name: "并行推理", desc: "攻速 +16%", max: 5 },
  { id: "hp_up", r: "N", tag: "提示词", name: "冗余参数", desc: "生命上限 +2，并回复2点", max: 3 },
  { id: "shield_up", r: "N", tag: "提示词", name: "安全对齐", desc: "护盾上限 +2", max: 3 },
  { id: "speed_up", r: "N", tag: "提示词", name: "轻量化", desc: "移速 +12%", max: 3 },
  { id: "range_up", r: "N", tag: "提示词", name: "长上下文", desc: "锁敌范围 +18%，弹速 +20%", max: 2 },
  { id: "big_bullet", r: "N", tag: "提示词", name: "大模型", desc: "弹体变大，伤害 +12%", max: 2 },
  { id: "coin_up", r: "N", tag: "提示词", name: "Token节约", desc: "金币获取 +35%，拾取范围增大", max: 2 },
  { id: "multishot", r: "R", tag: "提示词", name: "多头注意力", desc: "普攻 +1 弹道（每道伤害 ×0.8）", max: 2 },
  { id: "pierce", r: "R", tag: "提示词", name: "残差连接", desc: "普攻穿透 +1", max: 2 },
  { id: "bounce", r: "R", tag: "提示词", name: "反向传播", desc: "普攻命中后弹射至附近敌人 +1 次", max: 2 },
  { id: "crit", r: "R", tag: "提示词", name: "温度系数", desc: "暴击率 +12%", max: 3 },
  { id: "cd_down", r: "R", tag: "提示词", name: "推理加速", desc: "小技能冷却 -20%", max: 2 },
  { id: "ult_charge", r: "R", tag: "提示词", name: "梯度累积", desc: "大招充能速度 +30%", max: 2 },
  { id: "vamp", r: "R", tag: "提示词", name: "自我修复", desc: "击杀时 8% 概率恢复1点生命", max: 2 },
  { id: "dodge_crit", r: "R", tag: "提示词", name: "随机失活", desc: "闪避后 2.5 秒内必定暴击", max: 1 },
  { id: "low_rage", r: "R", tag: "提示词", name: "背水一战", desc: "生命不高于 2 时伤害 +60%", max: 1 },
  { id: "kill_boom", r: "SR", tag: "机制", name: "连锁崩溃", desc: "敌人死亡时爆炸，造成 10 点范围伤害", max: 2, locked: true },
  { id: "reaction_amp", r: "SR", tag: "反应", name: "跨模态融合", desc: "元素反应伤害 +60%", max: 2, locked: true },
  { id: "element_spread", r: "SR", tag: "反应", name: "知识蒸馏", desc: "元素印记命中时 25% 概率传染给附近敌人", max: 1, locked: true },
  { id: "shield_nova", r: "SR", tag: "机制", name: "防御反制", desc: "护盾破碎时释放冲击波（18伤害并击退）", max: 1, locked: true },
  { id: "echo", r: "SSR", tag: "机制", name: "自洽回声", desc: "小技能有 35% 概率再释放一次", max: 1, locked: true },
  { id: "second_ult", r: "SSR", tag: "机制", name: "持续学习", desc: "释放大招后立即返还 40% 充能", max: 1, locked: true },
  // 血契与诅咒: only offered while the run carries a curse (curse: true)
  { id: "pain_power", r: "SR", tag: "诅咒", name: "以痛为力", desc: "每背负 1 个诅咒，伤害 +10%", max: 1, curse: true },
  { id: "curse_res", r: "SR", tag: "诅咒", name: "诅咒共鸣", desc: "每背负 1 个诅咒，暴击率 +5%、护盾上限 +1", max: 1, curse: true },
  { id: "blood_gift", r: "SR", tag: "诅咒", name: "血之馈赠", desc: "背负诅咒时击杀 6% 概率回复 1 生命，清空房间额外 +15 金币", max: 1, curse: true },
  { id: "purify", r: "R", tag: "诅咒", name: "净化之火", desc: "立刻解除 1 个诅咒并回复 2 点生命", max: 2, curse: true },
];
// 诅咒: run-long burdens from the 血契商人, the 诅咒宝箱 and the slot machine's skulls (each once; at most 5).
// Removed by 净化之火 or the merchant's 赎罪契. Effects are applied/undone in game.addCurse / removeCurse.
export const CURSES = {
  weak: { name: "虚弱", desc: "伤害 -12%" },
  slow: { name: "迟缓", desc: "移速 -10%" },
  brittle: { name: "易碎", desc: "护盾上限 -1" },
  greed: { name: "贫穷", desc: "金币获取 -35%" },
  hostile: { name: "敌意", desc: "敌人生命 +15%" },
  heavy: { name: "沉重", desc: "闪避冷却 +40%" },
  bleed: { name: "失血", desc: "每进入新房间失去 1 点生命（不致死）" },
};
export const CURSE_MAX = 5;
// 觉醒卡 (card evolutions): own `need` (card id → count; the first entry is the card to max) and the UR evolution is
// guaranteed as the first card of the next offer. The ingredients stay; the evolution adds on top (one each per run).
export const EVOLUTIONS = [
  { id: "ev_storm", r: "UR", tag: "觉醒", name: "全连接风暴", need: { multishot: 2, pierce: 1 }, icon: "multishot", desc: "普攻再 +2 弹道，穿透 +2", max: 1 },
  { id: "ev_grad", r: "UR", tag: "觉醒", name: "梯度爆炸", need: { crit: 2, atk_up: 2 }, icon: "crit", desc: "暴伤 +100%；暴击 30% 概率引爆目标（50% 范围伤害）", max: 1 },
  { id: "ev_chain", r: "UR", tag: "觉醒", name: "链式推理", need: { bounce: 2, range_up: 1 }, icon: "bounce", desc: "普攻弹射 +3 次，锁敌范围 +25%", max: 1 },
  { id: "ev_perpetual", r: "UR", tag: "觉醒", name: "永动机", need: { cd_down: 2, ult_charge: 1 }, icon: "cd_down", desc: "小技能冷却 -30%；每次释放小技能额外充能大招 10%", max: 1 },
  { id: "ev_undying", r: "UR", tag: "觉醒", name: "不死模型", need: { vamp: 2, hp_up: 1 }, icon: "vamp", desc: "生命上限 +4 并回满；击杀回血概率 +16%", max: 1 },
  { id: "ev_phantom", r: "UR", tag: "觉醒", name: "残影闪击", need: { dodge_crit: 1, speed_up: 2 }, icon: "dodge_crit", desc: "闪避冷却 -30%；起点留残影，0.4 秒后爆炸（普攻×4）", max: 1 },
  { id: "ev_berserk", r: "UR", tag: "觉醒", name: "狂暴协议", need: { low_rage: 1, shield_up: 2 }, icon: "low_rage", desc: "破盾狂暴 4 秒：伤害+80% 攻速+40% 移速+25%，冷却 10 秒", max: 1 },
  { id: "ev_midas", r: "UR", tag: "觉醒", name: "算力印钞机", need: { coin_up: 2, big_bullet: 1 }, icon: "coin_up", desc: "金币 +50%；每持有 100 金币伤害 +6%（最多 +60%）", max: 1 },
];
export const evoReady = (cards, ev) => !cards[ev.id] && Object.entries(ev.need).every(([k, n]) => (cards[k] || 0) >= n);
// fusion cards are generated per character (the "技能混搭" core): every 3rd attack also fires that girl's bullet,
// and "skill link" makes your skill also cast hers at reduced power.
export function fusionCards(selfId) {
  const out = [];
  for (const id of CHAR_ORDER) {
    if (id === selfId) continue;
    const c = CHARS[id];
    out.push({ id: "fa_" + id, r: "SR", tag: "混搭", fuse: id, kind: "atk", name: `融合·${c.atk.name}`, desc: `每第3次普攻额外射出${c.short}的【${c.atk.name}】（${ELEM[c.elem].name}元素）`, max: 1 });
    out.push({ id: "fs_" + id, r: "SSR", tag: "混搭", fuse: id, kind: "skill", name: `联动·${c.skill.name}`, desc: `释放小技能时，同时释放${c.short}的【${c.skill.name}】（70%效果）`, max: 1, locked: true });
  }
  return out;
}

// ---------------------------------------------------------------- meta gacha (lobby)
export const GACHA = {
  cost1: 100, cost10: 900, pity: 50,
  rates: { N: 0.5, R: 0.33, SR: 0.14, SSR: 0.03 },
  refund: { N: 12, R: 25, SR: 60, SSR: 200 },
  pool: [
    { id: "t_dmg", r: "R", name: "算力超频", desc: "全角色伤害 +4%", max: 5 },
    { id: "t_hp", r: "SR", name: "冗余备份", desc: "全角色生命上限 +1", max: 3 },
    { id: "t_shield", r: "N", name: "防火墙", desc: "护盾回复速度 +10%", max: 5 },
    { id: "t_speed", r: "N", name: "低延迟", desc: "移速 +3%", max: 3 },
    { id: "t_coin", r: "N", name: "Token节流", desc: "局内金币 +12%", max: 5 },
    { id: "t_start_coin", r: "N", name: "预训练", desc: "开局金币 +15", max: 5 },
    { id: "t_crit", r: "R", name: "高温采样", desc: "暴击率 +3%", max: 5 },
    { id: "t_ult", r: "SR", name: "预热缓存", desc: "开局大招充能 +30%", max: 2 },
    { id: "t_revive", r: "SSR", name: "断点续训", desc: "每局一次：倒下时原地满血复活", max: 1, eq: 1 },
    { id: "t_startcard", r: "SSR", name: "先验知识", desc: "开局额外获得技能卡（每级 1 张；PVE 三选一，PVP 随机）", max: 2, eq: 1 },
    { id: "t_overclock", r: "SSR", name: "超频推理", desc: "大招充能速度 +30%，开局大招 50%", max: 1, eq: 1 },
    { id: "t_firewall", r: "SSR", name: "零信任防火墙", desc: "护盾被打破时释放冲击波：伤害并击退周围敌人（8秒冷却）", max: 1, eq: 1 },
    { id: "t_ensemble", r: "SSR", name: "模型集成", desc: "每第 4 次普攻额外射出 3 发散射弹（每发 40% 伤害）", max: 1, eq: 1 },
    // 11/04 新卡
    { id: "t_rate", r: "N", name: "批处理", desc: "攻速 +2%", max: 5 },
    { id: "t_range", r: "N", name: "长上下文", desc: "攻击射程 +3%", max: 5 },
    { id: "t_magnet", r: "N", name: "缓存命中", desc: "金币吸取范围 +15%", max: 3 },
    { id: "t_cd", r: "R", name: "参数共享", desc: "小技能冷却 -4%", max: 5 },
    { id: "t_elite", r: "R", name: "对抗训练", desc: "对精英和首领的伤害 +5%", max: 5 },
    { id: "t_shield2", r: "SR", name: "冗余存储", desc: "护盾上限 +1", max: 2 },
    { id: "t_replay", r: "SR", name: "经验回放", desc: "击败精英或首领时大招充能 +10%", max: 3 },
    { id: "t_chain", r: "SSR", name: "思维链", desc: "每第 5 次普攻额外放出一道闪电，在最多 4 个敌人之间弹跳（每跳 60% 伤害）", max: 1, eq: 1 },
    { id: "t_rag", r: "SSR", name: "检索增强", desc: "每进入一个战斗房间，身边掉落 1 个随机道具（竞技场无效）", max: 1, eq: 1 },
    { id: "t_moe", r: "SSR", name: "混合专家", desc: "生命不高于一半时：伤害 +30%、移速 +15%", max: 1, eq: 1 },
    { id: "u_kill_boom", r: "SR", name: "卡牌·连锁崩溃", desc: "解锁技能卡【连锁崩溃】", max: 1, card: "kill_boom" },
    { id: "u_reaction_amp", r: "SR", name: "卡牌·模态融合", desc: "解锁技能卡【跨模态融合】", max: 1, card: "reaction_amp" },
    { id: "u_element_spread", r: "SR", name: "卡牌·知识蒸馏", desc: "解锁技能卡【知识蒸馏】", max: 1, card: "element_spread" },
    { id: "u_shield_nova", r: "SR", name: "卡牌·防御反制", desc: "解锁技能卡【防御反制】", max: 1, card: "shield_nova" },
    { id: "u_echo", r: "SSR", name: "卡牌·自洽回声", desc: "解锁技能卡【自洽回声】；装配后开局自带（小技能 35% 再释放一次）", max: 1, card: "echo", eq: 1 },
    { id: "u_second_ult", r: "SSR", name: "卡牌·持续学习", desc: "解锁技能卡【持续学习】；装配后开局自带（放大招返还 40% 充能）", max: 1, card: "second_ult", eq: 1 },
    { id: "u_links", r: "SSR", name: "卡牌·技能联动", desc: "解锁全部【联动】技能卡；装配后开局随机自带 1 张联动卡", max: 1, card: "links", eq: 1 },
  ],
};

// out-of-run talent loadout: every character has one page with this many SSR slots (works in PVE and PVP)
export const LOADOUT_SLOTS = 2;

// tokens earned per run
export const REWARD = { room: 15, kill: 1, elite: 6, boss: 120, firstBoss: 200, riftSkip: 400, riftSkipEgg: 0.35 };
export const START_TOKENS = 300;

/** 梦核 (from 梦境工坊): each girl's ult gets stronger in its own way */
export const CORE_FX = {
  qwen: "合扇二连击",
  deepseek: "大招持续 8 秒、范围更大",
  gpt: "大招持续 9 秒、冲击更广",
  grok: "大招散射收束、副弹更痛",
  claude: "大招领域自动追向敌人",
  doubao: "补给站射速与回血更快",
  glm: "大招持续 5 秒、牵引更强",
};
/** the same, with the numbers (character detail) */
export const CORE_DETAIL = {
  qwen: "合扇更强、范围更广，落下后再次锁敌追击。",
  deepseek: "鲸落潮域持续 5 → 8 秒，范围半径 72 → 90。",
  gpt: "白龙觉醒持续 6 → 9 秒，击退冲击半径 90 → 130。",
  grok: "大招期间两侧副弹从大角度散射收拢到准星附近，伤害 50% → 80%。",
  claude: "日光领域不再固定在原地，会自动追向 400 范围内最近的敌人（每秒移动 70）。",
  doubao: "补给站射击间隔 0.5 → 0.35 秒，回血间隔 1.4 → 1 秒。",
  glm: "大招持续 3.5 → 5 秒，牵引力提高 50%。",
};
