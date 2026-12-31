import { touchPuddles, puddleEnemyTick } from "./puddles.js";
import {blade,canDive} from "./qwen.js";
import { createEnemyGrid, liveCandidates } from "./enemy-grid.js";
import { separateEnemies } from "./enemy-separation.js";
// The simulation: players, enemies, bullets, zones, pickups, rooms. The host (or solo) runs it; clients mirror it.
import { T, BAL, AFFIXES, CURSES, CURSE_MAX, CHARS, CHAR_ORDER, ELEM, ELEM_KEYS, REACTIONS, reactionKey, ENEMIES, RUN, ITEMS, ITEM_WEIGHTS, CARDS, fusionCards, EVOLUTIONS, evoReady, RARITY, REWARD, MAPS, endlessRoom, PVP_MODES, PACTS, MAP_ORDER } from "./data.js";
import { stage, fullPact } from "./campaign.js";
import { applyTitle } from "./titles.js";
import { makeRoute, nodeRoom, EVENTS, CHALLENGES, NODE, PORTAL_PAL, NPCS, drawSlotOutcome, slotPayout, CHEST_FATES, CHEST_BOONS, MIMIC_DEW } from "./route.js";
import { clamp, dist, dist2, angTo, R, rng, nid, TAU } from "./util.js";
import { generateRoom, trimRoomGrass, renderGround, F as FLOOR, tileAt, mudAt, moveCircle, los, flowFieldCached, flowDir, WALL, WATER, BUSH, CRATE, BARREL, propHitsAlong, DRAGON_WALL_HP } from "./map.js";
import { sfx } from "./audio.js";
import { castSkill, castUlt, fireAttack, onBulletHit } from "./skills.js";
import { updateEnemy, spawnBossAdds } from "./enemies.js";
import { rollCurio, rareOf, treasureRareOf, treasureCurioMap, CURIOS } from "./codex.js";
import { levelBonuses } from "./progression.js";
import { attachPet, resetPet, updatePets, toggleMount, releaseEmptyBlink, mountedUltBlocked } from "./pets.js";
import { flyingMount, visualTilesIn } from './petcombat.js';
import { FOX_RIDE_RANGE, DRAGON_FIREBALL, PETS } from './petdata.js';
import { worldEnter, worldUpdate, worldAwake, worldKilled, worldRespawn, hazardAt, windAt } from "./world.js";
import { sandpit } from "./worldbosses.js";
import { capWorldBakuHit, scaleWorldEnemy, worldEnemyHit } from "./world-balance.js";
import { skinPalette, petTint } from "./petskins.js";

import { endlessEnemyHP, endlessEnemyHit, cubeDamage, cubeHealth, reactionRoom } from "./endless-balance.js";

export const RIFT_CHANCE = 0.15;
// 双首领: a boss room sometimes holds two of its boss (decided from the run seed, so every peer agrees); its rewards double
export const TWIN_BOSS_CHANCE = 0.1;
export class Game {
  constructor({ mode = "solo", pvp = false, seed = (Math.random() * 1e9) | 0, fx, opt = {} }) {
    this.mode = mode; // solo | host | client
    this.pvp = pvp;
    this.petTrial = !pvp && !!opt.petTrial;
    this.petFields = [];
    // mode options: map (chapter) for PVE, endless corridor, PVP rule set
    this.opt = { map: MAPS[opt.map] ? opt.map : "grass", endless: !!opt.endless, pvpMode: PVP_MODES[opt.pvpMode] ? opt.pvpMode : "brawl", pact: opt.world || opt.daily || opt.stage ? {} : opt.trial && opt.trialStep ? fullPact() : cleanPact(opt.pact), trial:!!opt.trial, trialStep:opt.trialStep, trialReplay:!!opt.trialReplay, stage:opt.stage, replay:!!opt.replay, changes:opt.changes, noRift:!!opt.noRift, ...(typeof opt.daily === "string" ? { daily: opt.daily } : {}), ...(typeof opt.twinBoss === "boolean" ? { twinBoss: opt.twinBoss } : {}), ...(opt.world && !pvp ? { world: true } : {}) }; // world: 梦境大陆; twinBoss: force 双首领 on/off (tests)
    this.endless = !pvp && this.opt.endless;
    this.world = !!this.opt.world; // 梦境大陆: the open world (world.js) instead of a run of rooms
    this.mapDef = MAPS[this.opt.map];
    this.stage=opt.stage ? stage(opt.stage) : opt.trial && opt.trialStep ? stage(MAP_ORDER.indexOf(this.opt.map)*10 + opt.trialStep) : null;
    this.pvpRule = PVP_MODES[this.opt.pvpMode];
    this.seed = seed;
    this.fx = fx;
    this.players = [];
    this.enemies = [];
    this.bullets = [];
    this.zones = [];
    this.pickups = [];
    this.floaters = [];
    this.lines = []; // short-lived lightning/beam lines
    this.timers = [];
    this.events = []; // for the network: fx/sfx/text the clients replay
    this.roomIdx = -1;
    this.phase = "init";
    this.time = 0;
    this.shake = 0;
    this.runStats = { kills: 0, elites: 0, reactions: 0, rooms: 0, boss: false, dmg: 0, coins: 0, riftDeclines: 0 };
    this.curses = []; // 诅咒 ids carried this run (see addCurse)
    // 怪物图鉴: what this run met and beat; 藏品 dropped by rare monsters (saved at the end of the run)
    this.seen = {};
    this.killedTypes = {};
    this.curiosFound = [];
    this.raresSeen = 0;
    this.flowT = 0;
    this.banner = null;
    this.cardOffers = {}; // pid -> [cards]
    this.onUi = () => {};
    this.pvpScore = {};
  }
  get host() {
    return this.mode !== "client";
  }
  /** the run's 噩梦契约 terms (solo PVE only) */
  get pact() {
    return this.mode === "solo" && !this.pvp ? this.opt.pact || {} : {};
  }

  // ------------------------------------------------------------ players
  addPlayer({ id, cid, name, local, kit }) {
    const c = CHARS[cid];
    // every player is built from their own meta progression (sent by their client), not the host's save
    kit = kit && kit.tal ? kit : { tal: {}, eq: {}, cards: [] };
    const growth = levelBonuses(this.pvp ? 1 : kit.level);
    const talent = (k) => +kit.tal[k] || 0;
    const p = {
      id, cid, name, local, kind: "player", growth,
      x: 0, y: 0, r: 12, vx: 0, vy: 0, face: 0, moving: false, animT: Math.random() * 3,
      hp: c.hp + talent("t_hp"), maxHp: c.hp + talent("t_hp"), core: kit.core ? 1 : 0, shield: c.shield + talent("t_shield2"), maxShield: c.shield + talent("t_shield2"),
      atkCd: 0, atkCount: 0, rampT: 0, idleFire: 1, skillCd: 0, ult: 0.3 * talent("t_ult"), dashCd: 0, dashT: 0, dashDx: 0, dashDy: 0,
      invuln: 0, hurtT: 0, lastHit: 99, shieldT: 0, recoil: 0, castT: 0,
      st: { dmg: 1 + 0.04 * talent("t_dmg"), rate: 1 + 0.02 * talent("t_rate"), crit: 0.05 + 0.03 * talent("t_crit"), critX: 0, multi: 0, pierce: 0, bounce: 0, speed: 1 + 0.03 * talent("t_speed"), range: 1 + 0.03 * talent("t_range"), bspd: 1, size: 1, cd: 1 - 0.04 * talent("t_cd"), ultG: 1, vamp: 0, coin: 1 + 0.12 * talent("t_coin"), shieldRegen: 1 + 0.1 * talent("t_shield"), mag: 1 + 0.15 * talent("t_magnet"), elite: 1 + 0.05 * talent("t_elite"), replay: 0.1 * talent("t_replay") },
      cards: {}, fusions: [], links: [],
      buff: {}, // name -> seconds left
      coins: 15 * talent("t_start_coin"), cubes: 0,
      downed: false, reviveT: 0, dead: false, revives: kit.eq.t_revive ? 1 : 0, kit, fwCd: 0,
      target: null, input: { mx: 0, my: 0, atk: false, aim: null, skill: false, ult: false, dash: false, castAim: {} },
      dodgeCrit: 0, sunCd: 0, barrier: 0, orbs: 0, kills: 0, pvpAcc: 0, respawnT: 0,
    };
    if (!this.pvp) {
      // Accept only known, bounded bonuses; the host applies each player's own kit.
      const caps = { dmg: .05, rate: .1, ultG: .1, coin: .1, speed: .05, shieldRegen: .1, cd: -.03 };
      for (const [stat, cap] of Object.entries(caps)) {
        const v = Number(kit.collection?.[stat]) || 0;
        p.st[stat] *= 1 + (cap < 0 ? Math.max(cap, Math.min(0, v)) : Math.min(cap, Math.max(0, v)));
      }
      // Multiplicative with talents/collections; apply once at the next run's creation.
      for (const stat of ["dmg", "cd", "shieldRegen", "ultG"]) p.st[stat] *= growth[stat];
      p.hp += growth.hp;
      p.maxHp += growth.hp;
    }
    applyTitle(p, kit.title, !this.pvp); // 称号: plate over the head; its effect in PVE
    attachPet(this, p, kit.pet);
    this.players.push(p);
    return p;
  }
  player(id) {
    return this.players.find((p) => p.id === id);
  }
  alivePlayers() {
    return this.players.filter((p) => !p.downed && !p.dead);
  }

  // ------------------------------------------------------------ rooms
  startRun() {
    if (this.world) return this.startWorld();
    this.roomIdx = -1;
    // 梦境航线: solo main-map runs choose their own way (co-op, endless, arena and the pet trial keep the fixed run)
    this.route = this.mode === "solo" && !this.endless && !this.pvp && !this.petTrial && !this.opt.noRoute ? makeRoute(this.seed) : null;
    this.nextRoom();
  }
  /** 梦境大陆: the world map stands in for the room; no waves, no portal — residents, chests and regions instead */
  startWorld() {
    this.roomIdx = 0;
    this.route = null;
    this.room = { kind: "world", waves: [] };
    this.hazard = "mud";
    worldEnter(this);
    this.ground = null;
    for (const a of [this.enemies, this.bullets, this.petFields, this.zones, this.pickups, this.lines, this.timers]) a.length = 0;
    this.fx.clearAll();
    this.wave = 0;
    this.waveDelay = 1e9;
    this.portal = this.portals = this.npc = this.chest = this.shovelItem = null;
    this.cardOffers = {};
    this.phase = "fight";
    this.flowT = 0;
    for (const p of this.players) {
      p.downed = p.dead = false;
      p.invuln = 1;
      p.worldEntryGuard = 1; // spawn protection is real, but must not blink when the loading door opens
      resetPet(this, p);
      this.fx.spawn("arcane/magic-circle-cast", p.x, p.y + 4, { palette: ELEM[CHARS[p.cid].elem].ramp, speed2: 1.8 });
    }
    this.banner = { text: "梦境大陆", sub: "自由探索 · 七大区域、宝箱与渡口", t: 2.6 };
    this.onUi("world");
  }
  /** after a room: a fork was chosen by walking into one of its portals; otherwise the route goes on by itself */
  advance(to = null) {
    const R = this.route;
    if (!R) return this.nextRoom();
    const opts = this.routeNext();
    if (to != null && opts.includes(to)) return this.chooseRoute(to, opts.length <= 1);
    this.chooseRoute(opts[0] ?? 0, true);
  }
  /** node indices reachable from the current node in the next column ([] off-route or on the last step) */
  routeNext() {
    const R = this.route;
    if (!R || R.step >= R.cols.length - 1) return [];
    return R.cols[R.step][R.at].next || [];
  }
  chooseRoute(j, auto = false) {
    const R = this.route;
    if (!R || !(R.cols[R.step][R.at].next || [0]).includes(j)) return;
    R.step++;
    R.at = j;
    R.path.push(j);
    if (!auto) R.choices++;
    this.nextRoom();
  }
  /** 实时进化: the pet grows a stage in the run — its carry bonus steps up, a light pillar and a burst play on it */
  evolvePetLive(p, stage) {
    const q = p.pet;
    if (!q || stage <= q.stage) return;
    const def = PETS[q.id], k = q.tr?.carry || 1, name = ["幼年", "成长", "终极"][stage - 1];
    p.st[def.stat] *= (1 + def.bonus[stage - 1] * k) / (1 + def.bonus[q.stage - 1] * k);
    q.stage = stage;
    this.vfx("holy/holy-pillar", q.x, q.y + 4, { life: 1.4 });
    this.vfx("pickups/collect-burst", q.x, q.y - 16, {});
    this.sound("ssr");
    this.text(q.x, q.y - 50, `进化为${name}！`, def.color, 1.3, 1.8);
    this.banner = { text: "宠物进化！", sub: `${def.name} · ${name}`, t: 2 };
  }
  /** a fork on the route: one coloured portal per next room, side by side at (x, y) */
  openForkPortals(x, y) {
    const R = this.route, opts = this.routeNext(), n = opts.length, gap = 96;
    this.portals = opts.map((j, i) => {
      const node = R.cols[R.step + 1][j], px = x + (i - (n - 1) / 2) * gap;
      this.vfx("arcane/portal", px, y + 8, { layer: "back", palette: PORTAL_PAL[node.kind] || PORTAL_PAL.combat });
      return { x: px, y, t: 0, to: j, kind: node.kind, name: NODE[node.kind].name, sub: node.challenge ? CHALLENGES[node.challenge].name : "", col: NODE[node.kind].col };
    });
  }
  /** the fork portals stand in a row through the room's centre: clear that strip before the ground is drawn */
  clearForkStrip() {
    const m = this.map, cx = m.centerT.x, cy = m.centerT.y;
    for (let y = cy - 2; y <= cy + 1; y++) for (let x = cx - 4; x <= cx + 4; x++) if (x > 0 && y > 0 && x < m.W - 1 && y < m.H - 1) {
      const i = y * m.W + x;
      m.t[i] = FLOOR;
      m.mud[i] = 0;
      delete m.crates[i];
    }
    trimRoomGrass(m);
    m.spikes = m.spikes.filter((q) => m.t[q.y * m.W + q.x] === FLOOR);
  }
  /** host: apply every player's equipped SSR talents at the start of a run / match */
  applyLoadouts() {
    for (const p of this.players) {
      const eq = p.kit.eq;
      if (eq.t_overclock) {
        p.st.ultG *= 1.3;
        p.ult = Math.max(p.ult, 0.5);
      }
      if (eq.u_echo && !p.cards.echo) applyCard(this, p, "echo");
      if (eq.u_second_ult && !p.cards.second_ult) applyCard(this, p, "second_ult");
      if (eq.u_links) { const links=CHAR_ORDER.filter(id=>id!==p.cid && !p.cards["fs_"+id]); if(links.length) applyCard(this,p,"fs_"+R.pick(links)); }
      if (eq.t_startcard) {
        const n = Math.min(2, +eq.t_startcard || 1);
        if (this.pvp) {
          // PVP: no time to pick, so they're dealt at random from the basic combat cards
          const pool = CARDS.filter((c) => !c.locked && c.id !== "coin_up");
          for (let i = 0; i < n; i++) applyCard(this, p, R.pick(pool).id);
        } else p.startCards = n;
      }
    }
    if (!this.pvp) for (const p of this.players) if (p.startCards > 0) (p.startCards--, this.offerCards(p, 3, "SR"));
    this.onUi("hud");
  }
  nextRoom() {
    this.roomIdx++;
    const def = this.pvp ? { kind: "combat", waves: [], items: 6 } : this.roomDef(this.roomIdx);
    if (!def) return this.victory();
    this.loadRoom(this.roomIdx, def);
    if (this.host) this.emit({ t: "room", idx: this.roomIdx, seed: this.seed });
  }
  roomDef(i) {
    if (this.route) return this.mapRoom(nodeRoom(this.route.cols[i][this.route.at], i, this.seed));
    if (this.endless) {
      return endlessRoom(i, this.seed); // its boss floors cycle through every boss
    }
    return this.mapRoom(RUN[i]);
  }
  /** the map (chapter) swaps some enemies for its own residents */
  mapRoom(def) {
    const md = this.mapDef;
    // a map with several bosses picks one per run from the seed
    if (def?.kind==="boss" && this.stage) return {...def,boss:this.stage.boss};
    if (def && def.kind === "boss" && md.boss) return { ...def, boss: md.bosses ? md.bosses[Math.floor(rng(this.seed + 9157)() * md.bosses.length)] : md.boss };
    if (!def || !def.waves || (!md.swap && !md.residents)) return def;
    const rr = rng(this.seed + 4242 + (def.waves.length || 0));
    const sw = md.swap, el = md.elites || [];
    return { ...def, waves: def.waves.map((w) => w.map((k) => {
      const base = k.replace("*", ""), star = k.endsWith("*") ? "*" : "";
      // elites: half of them are this map's own elite monster
      if (star && el.length && rr() < 0.5) return el[Math.floor(rr() * el.length)] + star;
      if (md.residents) return rr.pick(md.residents)+star;
      const opts = sw[base] ? (Array.isArray(sw[base][0]) ? sw[base] : [sw[base]]) : [];
      let x = rr();
      for (const [t, c] of opts) if ((x -= c) < 0) return t + star;
      return k;
    })) };
  }
  /** which map's look / hazard a room uses (endless walks through all of them, 10 floors each) */
  roomMap(idx) {
    if (this.pvp) return MAPS[this.opt.map] || MAPS.grass;
    if (!this.endless) return this.mapDef;
    const ids = ["grass","ice","lava"];
    return MAPS[ids[Math.floor(idx / 10) % ids.length]];
  }
  loadRoom(idx, def, previewRoom = null) {
    // 诅咒·失血: every new room costs a life point (never the last one)
    if (!this.restoring && this.curses?.includes("bleed") && idx > 0) for (const p of this.players) if (!p.dead && p.hp > 1) (p.hp--), (p.hurtT = 0.3);
    if (this.endless && idx % 10 === 0) this.raresSeen = 0;
    this.room = def;
    const kind = def.kind;
    this.twinBoss = (!this.stage || this.opt.trial) && !this.opt.daily && kind === "boss" && !this.pvp && !this.petTrial && (this.opt.twinBoss ?? rng(this.seed + idx * 577 + 13)() < (this.pact.boss ? 0.3 : TWIN_BOSS_CHANCE));
    const md = this.roomMap(idx);
    // every room uses its own map's look and floor hazard (the boss fights on home ground); shops have no hazard patches
    this.hazard = md.id==="isle" ? ["mud","ice","wind","sand","bog","lava","mud"][idx%7] : md.hazard;
    // The looping skill card can reuse its prepared meadow (a fresh map copy
    // and immutable ground image). Gameplay never supplies this argument.
    this.map = previewRoom?.map ?? generateRoom(this.pvp ? "combat" : kind === "event" ? "shop" : kind, this.seed + idx * 1013, md.theme, { hazard: this.hazard, koth: this.pvp && this.opt.pvpMode === "koth" });
    if (kind === "shop" || kind === "event") this.map.mud.fill(0);
    // a fork after this room: its portals stand in a row through the centre, so keep that strip open
    if (this.routeNext().length > 1 && kind !== "shop") this.clearForkStrip();
    this.roomT = 0;
    this.eventDone = false;
    this.leaving = false; // a portal can't stay half-used across rooms (its reset timer is cleared with the room)
    this.ground = previewRoom?.ground ?? renderGround(this.map);
    this.enemies.length = 0;
    this.quills = [];
    this.bullets.length = 0;
    this.petFields.length = 0;
    this.zones.length = 0;
    this.pickups.length = 0;
    this.lines.length = 0;
    this.timers.length = 0;
    this.fx.clearAll();
    this.wave = -1;
    this.waveDelay = 1.6;
    this.portal = null;
    this.portals = null;
    this.npc = null;
    this.chest = null;
    this.shovelItem = null;
    this.cardOffers = {};
    const rr = rng(this.seed + idx * 31);
    // players at spawn
    this.players.forEach((p, i) => {
      const sp = this.pvp ? this.map.spots[(rr.int(0, this.map.spots.length - 1) + i * 37) % this.map.spots.length] : this.map.spawn;
      p.x = sp.x + (this.pvp ? 0 : (i % 2) * 26 - 13);
      p.y = sp.y + (this.pvp ? 0 : (i >> 1) * 26 - 13);
      p.downed = false;
      p.dead = false;
      if (p.hp <= 0) p.hp = 1;
      p.dashT = 0;
      p.invuln = 1;
      resetPet(this, p);
      this.fx.spawn("arcane/magic-circle-cast", p.x, p.y + 4, { palette: ELEM[CHARS[p.cid].elem].ramp, speed2: 1.8 });
    });
    // map items
    if (this.host) {
      const n = def.items || 0;
      for (let i = 0; i < n; i++) {
        const s = rr.pick(this.map.itemSpots);
        this.spawnItem(rr.weighted(Object.keys(ITEM_WEIGHTS), (k) => ITEM_WEIGHTS[k]), s.x, s.y, true);
      }
      // poison zones (debuff hazard) from the second room on
      if (kind === "combat" && idx >= 1) {
        const k = rr.int(1, 2);
        for (let i = 0; i < k; i++) {
          const s = rr.pick(this.map.itemSpots);
          this.addZone({ kind: "poison", x: s.x, y: s.y, r: 30, life: 1e9, side: "neutral" });
          const s2 = { x: this.map.pxW - s.x, y: this.map.pxH - s.y };
          this.addZone({ kind: "poison", x: s2.x, y: s2.y, r: 30, life: 1e9, side: "neutral" });
        }
      }
    }
    // SSR 检索增强: a random map item lands next to each player who equipped it (combat rooms, not the arena)
    if (this.host && !this.pvp && kind === "combat")
      for (const p of this.players) if (p.kit && p.kit.eq.t_rag) {
        const s = this.map.itemSpots.reduce((b, q) => (dist(q.x, q.y, p.x, p.y) > 40 && (!b || dist(q.x, q.y, p.x, p.y) < dist(b.x, b.y, p.x, p.y)) ? q : b), null);
        if (s) this.spawnItem(rr.weighted(Object.keys(ITEM_WEIGHTS), (k) => ITEM_WEIGHTS[k]), s.x, s.y, true);
      }
    if (kind === "shop") this.setupShop();
    this.phase = kind === "shop" ? "shop" : kind === "event" ? "event" : "fight";
    if (this.pvp) this.phase = "pvp";
    // an event room: a visitor stands left of the middle, clear of the portal(s) that open there; walk up and press attack to talk
    if (kind === "event") this.npc = { x: this.map.center.x - 5 * T, y: this.map.center.y - 20, id: NPCS[def.event] ? def.event : "altar", talked: false };
    const floor = this.stage ? `${this.opt.trial?"噩梦":"主线"}第 ${this.opt.trialStep || this.stage.n} 关 · 房间 ${idx+1}/7` : this.endless ? `无尽回廊 · 第 ${idx + 1} 层` : `第 ${idx + 1} 层 · ${md.name}`;
    this.banner = { text: this.pvp ? `竞技场 · ${this.pvpRule.name}` : kind === "boss" ? (this.endless ? `第 ${idx + 1} 层 · 首领` : `首领 · ${(ENEMIES[def.boss] || ENEMIES.boss_eye).name}`) : kind === "shop" ? "补给站" : floor, sub: this.pvp ? this.pvpRule.goalText : kind === "shop" ? "扭蛋机 / 补给 · 准备好后进入传送门" : kind === "boss" ? "击败它！" : md.hazardText || "清除所有敌人", t: 2.4 };
    // a boss arrives with a name card: its name and title
    if (kind === "boss" && !this.pvp) { const bd = ENEMIES[def.boss] || ENEMIES.boss_eye; this.banner = { text: this.stage?.name || bd.name, sub: this.stage?.hint || (this.endless ? `第 ${idx + 1} 层 · ` : "") + (bd.title || "首领"), t: 3, boss: true }; }
    if (this.twinBoss) this.banner = { text: `${(ENEMIES[def.boss] || ENEMIES.boss_eye).name} ×2`, sub: "双首领 · 击败两只首领 · 奖励翻倍", t: 3, boss: true };
    if (def.event) this.banner = { text: EVENTS[def.event].name, sub: `走近${NPCS[def.event].name}，按攻击键交谈`, t: 2.4 };
    else if (def.challenge) this.banner = { text: `挑战 · ${CHALLENGES[def.challenge].name}`, sub: CHALLENGES[def.challenge].desc + " · 清场额外选一次卡", t: 3 };
    else if (def.treasure) this.banner = { text: "宝藏房", sub: "稀有怪物出没，道具更多", t: 2.4 };
    else if (def.elite) this.banner = { text: `第 ${idx + 1} 层 · 精英`, sub: "敌人更强，奖励不变", t: 2.4 };
    if (kind === "boss") sfx("boss");
    this.flowT = 0;
    this.onUi("room");
  }
  setupShop() {
    const c = this.map.center, s = 70;
    const items = [
      { id: "gacha", name: "扭蛋机", price: 30, x: c.x - s * 1.6, y: c.y - 20 },
      { id: "heal", name: "血包 +3", price: 20, x: c.x - s * 0.55, y: c.y - 20 },
      { id: "maxshield", name: "护盾上限 +1", price: 35, x: c.x + s * 0.55, y: c.y - 20 },
      { id: "cube", name: "算力方块", price: 25, x: c.x + s * 1.6, y: c.y - 20 },
    ];
    this.shop = items.map((it) => ({ ...it, id2: nid() }));
    if (this.routeNext().length > 1) this.openForkPortals(c.x, c.y + 110);
    else {
      this.portal = { x: c.x, y: c.y + 110, t: 0 };
      this.fx.spawn("arcane/portal", this.portal.x, this.portal.y + 8, { layer: "back" });
    }
    // a free supply chest
    this.chest = { x: c.x, y: c.y + 40, opened: false };
  }
  spawnWave() {
    const waves = this.room.boss ? [[this.room.boss]] : this.room.waves || [];
    this.wave++;
    if (this.wave >= waves.length) return false;
    if (this.room.boss) {
      const c = this.map.center;
      if (this.twinBoss) for (const s of [-1, 1]) this.spawnEnemy(this.room.boss, c.x + s * 72, c.y - 60, false, 1.4);
      else this.spawnEnemy(this.room.boss, c.x, c.y - 60, false, 1.4);
      return true;
    }
    const list = [...waves[this.wave]];
    // Trim only a few regular spawns in the two introductory fights.
    if (!this.opt.trial && this.stage?.n<=2 && this.room.kind==="combat") {
      const trim=Math.min(list.length-2,Math.round(list.length*(this.stage.n===1 ? .22 : .12)));
      for(let i=list.length-1,left=trim;i>=0 && left>0;i--) {
        if(!list[i].endsWith("*")) { list.splice(i,1); left--; }
      }
    }
    const np = this.players.length;
    const extra = Math.round(list.length * BAL.coop.count * (np - 1));
    const rr = rng(this.seed + this.roomIdx * 97 + this.wave);
    for (let i = 0; i < extra; i++) list.push(rr.pick(waves[this.wave]).replace("*", ""));
    const spots = rr.shuffle([...this.map.spots]).filter((s) => this.players.every((p) => dist(s.x, s.y, p.x, p.y) > 150));
    list.forEach((k, i) => {
      const elite = k.endsWith("*") || (!!this.pact.elite && !ENEMIES[k.replace("*", "")]?.boss && rr() < 0.15); // 噩梦契约·精英泛滥
      const s = spots[i % spots.length];
      this.spawnEnemy(k.replace("*", ""), s.x, s.y, elite, 0.6 + i * 0.12);
    });
    // 精英巢穴: three nests of this map join the first wave, spread out away from the players (one is elite)
    if (this.room.nest && this.wave === 0 && this.host) {
      const md = this.roomMap(this.roomIdx), type = md.id==="desert" ? "nest_sand" : "nest_" + (ENEMIES["nest_" + md.id] ? md.id : "grass"), picks = [];
      for (const s of spots) if (picks.length < 3 && picks.every((q) => dist(q.x, q.y, s.x, s.y) > 140)) picks.push(s);
      picks.forEach((s, i) => this.spawnEnemy(type, s.x, s.y, i === 0, 0.9 + i * 0.2));
      this.banner = { text: "精英巢穴", sub: "摧毁全部巢穴 · 清场开箱必有 SR 以上", t: 2.4 };
    }
    // Ordinary rare encounters retain their original regional pool and cap.
    // Gold doors always have one wandering rare guardian, even after the cap.
    const rareAllowed=!this.pvp&&this.host&&this.wave===0&&this.room.kind==="combat";
    const treasure=this.room.treasure;
    const ordinal=this.route?.path.slice(0,this.roomIdx+1).filter((idx,step)=>this.route.cols[step]?.[idx]?.kind==="treasure").length||1;
    const rare=rareAllowed&&(treasure?treasureRareOf(this.seed,ordinal-1):this.raresSeen<2&&rareOf(this.roomMap(this.roomIdx).id));
    if (rare && (treasure || rr() < (this.endless ? 0.05 : 0.08))) {
      const s = spots[list.length % spots.length] || this.map.center;
      this.spawnEnemy(rare, s.x, s.y, false, 1);
      this.raresSeen++;
      this.banner = { text: `稀有怪物：${ENEMIES[rare].name}`, sub: "打倒它能拿到梦境藏品", t: 2.4 };
      this.sound("ssr");
    }
    sfx("spawn");
    return true;
  }
  spawnEnemy(type, x, y, elite = false, delay = 0.8) {
    const d = ENEMIES[type], np = this.players.length;
    const mapK = this.endless || this.world || this.opt.daily ? 1 : (this.mapDef.hp || 1)*(this.stage ? d.boss ? this.stage.hp : this.stage.mobs : 1);
    const roomHP=this.endless?endlessEnemyHP(this.roomIdx+1):1.5*(1+BAL.roomHp*Math.max(0,this.roomIdx));
    const hpMul = roomHP * (1 + BAL.coop.hp * (np - 1)) * (elite ? 3 : 1) * mapK;
    const bossK = (1 + BAL.coop.hp * (np - 1)) * mapK * (this.endless ? .55*endlessEnemyHP(this.roomIdx+1)/endlessEnemyHP(10) : 1);
    const e = {
      id: nid(), kind: "enemy", type, def: d, x, y, r: d.r * (elite ? 1.2 : 1) * (d.scale || 1), hp: d.hp * (d.boss ? bossK : hpMul), elite, boss: !!d.boss,
      vx: 0, vy: 0, kbx: 0, kby: 0, t: 0, cd: 1 + Math.random() * 1.5, st: "idle", anim: Math.random() * 5, face: 1, flash: 0,
      marks: {}, tide: 0, tideBy: null, sun: 0, bubble: 0, inkMark: 0, inkCd: 0, burnT: 0, burnDps: 0, slowT: 0, slowK: 0, stunT: 0, freezeT: 0, vulnT: 0, burnTick: 0,
      spawnT: delay, wob: Math.random() * 6, lastBy: null,
    };
    e.hp *= (this.curseHp || 1) * (this.curses.includes("hostile") ? 1.15 : 1); // 诅咒宝箱 / 诅咒·敌意
    // 噩梦契约
    if (this.pact.hp) e.hp *= 1 + 0.25 * this.pact.hp;
    if (this.pact.boss && d.boss) e.hp *= 1.5;
    if (this.opt.changes?.speed && d.spd && !elite && !d.boss) e.def={...d,spd:d.spd*this.opt.changes.speed};
    if (this.pact.speed && d.spd) e.def = { ...d, spd: d.spd * 1.2 };
    // 精英词缀
    if (elite && !d.boss && !d.mirror && this.host) {
      e.affix = AFFIXES[(Math.random() * AFFIXES.length) | 0].id;
      if (e.affix === "swift" && e.def.spd) e.def = { ...e.def, spd: e.def.spd * 1.45 };
    }
    e.maxHp = e.hp;
    if (e.affix === "shield") e.shieldHp = e.shieldMax = e.hp * 0.5;
    if(!this.world) this.seen[type] = 1;
    if(this.stage && !this.restoring)this.onUi("discover",type);
    this.enemies.push(e);
    if (delay > 0) this.fx.spawn("spawn/spawn-portal", x, y + 4, { layer: "back", speed2: 1.6, life: delay + 0.4, palette: elite ? ["#1a0800", "#4a1a00", "#8a3a00", "#c86a10", "#ffa030", "#ffd070", "#fff0c0", "#ffffff"] : undefined });
    return e;
  }

  // ------------------------------------------------------------ helpers
  emit(ev) {
    if (this.mode === "host") this.events.push(ev);
  }
  /** fx that also replays on clients */
  vfx(id, x, y, o = {}) {
    const f = this.fx.spawn(id, x, y, o);
    if (this.mode === "host") {
      const oo = { ...o };
      if (oo.follow) {if(this.zones.includes(oo.follow))oo.followZoneId=oo.follow.id;else oo.followId=oo.follow.id;delete oo.follow;}
      this.events.push({ t: "fx", id, x: Math.round(x), y: Math.round(y), o: oo });
    }
    return f;
  }
  sound(n, gap) {
    sfx(n, gap);
    if (this.mode === "host") this.events.push({ t: "snd", n });
  }
  text(x, y, s, color = "#fff", size = 1, life = 0.8) {
    this.floaters.push({ x, y, s: String(s), color, size, life, max: life, vy: -38 });
    if (this.mode === "host") this.events.push({ t: "txt", x: Math.round(x), y: Math.round(y), s: String(s), c: color, z: size });
  }
  /** grow: seconds for a "bolt" to reach its end (a streak that follows a dash); "spark": x0,y0 = centre, w = radius */
  line(x0, y0, x1, y1, color, w = 2, life = 0.18, kind = "zap", anchorOwner = null, grow = 0) {
    this.lines.push({ x0, y0, x1, y1, color, w, life, max: life, kind, anchorOwner, grow, seed: Math.random() * 1000 });
    if (this.mode === "host") this.events.push({ t: "ln", a: [x0, y0, x1, y1].map(Math.round), c: color, w, l: life, k: kind, o:anchorOwner, ...(grow ? { g: grow } : {}) });
  }
  after(t, fn) {
    this.timers.push({ t, fn });
  }
  addZone(z) {
    // a puddle (poison / fire / web) cannot sit on water: dropped where a monster died or a glob fell over a river
    if ((z.kind === "poison" || z.kind === "web" || z.kind === "sandpit") && this.map && tileAt(this.map, z.x, z.y) === WATER) return z;
    z.id = nid();
    if (z.update || z.onEnd) Object.defineProperty(z, "g", { value: this, enumerable: false }); // enemy zones' callbacks reach the game
    z.t = 0;
    z.tick = 0;
    this.zones.push(z);
    return z;
  }
  enemyCandidates(x,y,r,projectile=false,expand=true,live=false) {
    const grid=this._enemyGrid;
    if(!grid||grid.list!==this.enemies)return this.enemies;
    const subset=grid.query(x,y,r,projectile,expand);
    return live?liveCandidates(this.enemies,subset):subset;
  }
  enemiesNear(x, y, r, filter) {
    const out = [];
    for (const e of (filter?this.enemies:this.enemyCandidates(x,y,r))) if (e.spawnT <= 0 && !e.hidden && !e.dead && dist2(x, y, e.x, e.y) <= (r + e.r) * (r + e.r) && (!filter || filter(e))) out.push(e);
    return out;
  }
  nearestEnemy(x, y, r, exclude) {
    let best = null, bd = r * r;
    for (const e of this.enemyCandidates(x,y,r,false,false)) {
      if (e.spawnT > 0 || e.hidden || e.dead || (exclude && exclude.has(e.id))) continue;
      const d = dist2(x, y, e.x, e.y);
      if (d < bd) (bd = d), (best = e);
    }
    return best;
  }
  /** lock-on: nearest visible enemy in range, sticky to the current target */
  findTarget(p) {
    if(p.mounted&&p.pet?.id==='fox'){
      let best=null,distance=FOX_RIDE_RANGE;
      for(const e of this.enemies){if(e.dead||e.spawnT>0)continue;const d=dist(p.x,p.y,e.x,e.y);if(d<=distance){best=e;distance=d;}}return best;
    }
    const range = CHARS[p.cid].atk.range * p.st.range;
    let best=null, bestD=Infinity, curD=Infinity;
    // Stable previous order: strict comparison preserves first equal-score
    // target, and enemies precede PvP players. Keep the old 1.5 stickiness.
    for (const e of this.enemies) {
      if (e.spawnT > 0 || e.hidden || e.dead) continue;
      const d = dist(p.x, p.y, e.x, e.y);
      if (d > range + e.r) continue;
      const inBush = tileAt(this.map, e.x, e.y) === BUSH && d > 80;
      if (inBush) continue;
      const score=d*(los(this.map,p.x,p.y-10,e.x,e.y-8)?1:1.8);
      if(best===null||score<bestD)(best=e),(bestD=score);
      if(e===p.target)curD=score;
    }
    if (this.pvp) {
      for (const o of this.players) {
        if (o === p || o.dead || o.downed) continue;
        const d = dist(p.x, p.y, o.x, o.y);
        if (d > range) continue;
        if (tileAt(this.map, o.x, o.y) === BUSH && d > 70) continue;
        const score=d*(los(this.map,p.x,p.y-10,o.x,o.y-10)?1:1.8);
        if(best===null||score<bestD)(best=o),(bestD=score);
        if(o===p.target)curD=score;
      }
    }
    return best&&curD<bestD*1.5?p.target:best;
  }

  // ------------------------------------------------------------ combat
  dmgMul(p) {
    let m = p.st.dmg * cubeDamage(p.cubes,this.endless);
    if (p.buff.star > 0) m *= 1.3;
    if (p.cards.low_rage && p.hp <= 2) m *= 1.6;
    if (p.buff.berserk > 0) m *= 1.8; // 觉醒·狂暴协议
    if (p.buff.pd > 0) m *= 1.5; // 完美闪避
    if (p.cards.pain_power) m *= 1 + 0.1 * this.curses.length; // 以痛为力
    if (p.cards.ev_midas) m *= 1 + Math.min(0.6, Math.floor((p.coins || 0) / 100) * 0.06); // 觉醒·算力印钞机
    if (p.kit && p.kit.eq.t_moe && p.hp * 2 <= p.maxHp) m *= 1.3; // SSR 混合专家
    return m;
  }
  /** damage an enemy (or a PVP player). src: {p, elem, crit?, noReact, kind, noCrit} */
  hit(e, amount, src = {}) {
    if (!e || e.dead || e.spawnT > 0 || e.hidden) return 0;
    if (e.kind === "player") return this.hitPlayerPvp(e, amount, src);
    if (this.world) e.aggro = 1; // (a sleeping resident wakes up when hit)
    const p = src.p;
    let dmg = amount * (p ? this.dmgMul(p) : 1);
    let crit = false;
    if (p && !src.noCrit) {
      const c = p.dodgeCrit > 0 ? 1 : p.st.crit + (p.cards.curse_res ? 0.05 * this.curses.length : 0); // 诅咒共鸣
      if (Math.random() < c) (crit = true), (dmg *= BAL.critMul + (p.st.critX || 0)); // 宠物词条「致命」加暴击倍率
    }
    if (p && (e.elite || e.boss)) dmg *= p.st.elite || 1; // 对抗训练
    if (p && e.boss && p.tfx?.boss) dmg *= 1 + p.tfx.boss; // 称号·首领猎手
    if (crit && p.cards.ev_grad && !src.evoBoom && Math.random() < 0.3) {
      // 觉醒·梯度爆炸: a crit sometimes bursts on the target (half the hit, around it, no further crits)
      this.vfx("explosions/cartoon-pow", e.x, e.y - 12, { life: 0.45, text: "" });
      const half = amount * 0.5;
      this.after(0, () => { for (const o of this.enemiesNear(e.x, e.y, 34)) if (o !== e) this.hit(o, half, { p, noCrit: true, noReact: true, evoBoom: true }); });
    }
    // 冰壳守护进程: the front shell takes a quarter of a hit coming from within ~63° of where it faces
    if (e.def.shell && p && e.dir != null && !src.noReact) {
      const a = angTo(e.x, e.y, p.x, p.y), off = Math.abs(Math.atan2(Math.sin(a - e.dir), Math.cos(a - e.dir)));
      if (off < 1.1) {
        dmg *= 0.25;
        if ((e.blockT || 0) < this.time) (e.blockT = this.time + 0.6), this.text(e.x, e.y - e.r * 2 - 18, "格挡", "#bfe8ff", 0.95, 0.6);
      }
    }
    if (e.vulnT > 0) dmg *= 1.25;
    if (e.guardT > 0) dmg *= 0.2; // 根须之心 shut in bark / 过热核心 behind its coolant pylons
    if (e.overheat > 0) dmg *= 1.5; // 过热核心 stalled after its pylons fall
    if (e.freezeT > 0) dmg *= 1.15;
    dmg = Math.max(0.5, dmg);
    e.hitAt = this.time;
    if (e.shieldHp > 0) {
      // 精英词缀·坚盾: the barrier soaks the hit first; breaking it stuns
      const a = Math.min(e.shieldHp, dmg);
      e.shieldHp -= a;
      dmg -= a;
      if (e.shieldHp <= 0) {
        e.stunT = Math.max(e.stunT, 1.2);
        this.text(e.x, e.y - e.r * 2 - 24, "护盾破碎！", "#8ab4ff", 1.1, 0.9);
        this.vfx("impacts/shield-block", e.x, e.y - e.r, {});
      }
      if (dmg <= 0) {
        e.flash = 0.1;
        this.text(e.x + (Math.random() - 0.5) * 10, e.y - e.r * 2 - 8, Math.round(a), "#8ab4ff", 1, 0.6);
        return a;
      }
    }
    if(this.world&&e.worldBoss&&e.type==="boss_baku"){
      dmg=capWorldBakuHit(e,dmg);
      if(dmg<=0)return 0;
    }
    e.hp -= dmg;
    e.flash = 0.1;
    e.lastBy = p ? p.id : e.lastBy;
    if (p) {
      if (!src.noUltGain) p.ult = Math.min(1, p.ult + (dmg / CHARS[p.cid].ult.need) * p.st.ultG * (p.buff.ultOn > 0 ? 0.25 : 1));
      this.runStats.dmg += dmg;
    }
    const col = crit ? "#ffe14a" : src.elem ? ELEM[src.elem].glow : "#ffffff";
    this.text(e.x + (Math.random() - 0.5) * 10, e.y - e.r * 2 - 8, Math.round(dmg), col, crit ? 1.35 : 1, 0.6);
    if (!e.boss && src.x != null) this.knock(e, src.x, src.y, crit ? 70 : 35);
    if (crit && this.mode === "solo") this.hitStop = Math.max(this.hitStop || 0, 0.03);
    if (crit) this.vfx("impacts/hit-spark", e.x, e.y - e.r, { palette: ["#1a1000", "#5a3a00", "#a87000", "#f0b000", "#ffe14a", "#fff6b0", "#ffffff"] });
    this.sound(crit ? "crit" : "hit", 0.04);
    // elements & reactions
    if (src.elem && !src.noReact) this.applyElem(e, src.elem, p);
    if (e.hp <= 0) this.kill(e, p);
    return dmg;
  }
  applyElem(e, elem, p) {
    if (e.dead) return;
    const now = this.time;
    // look for a different live mark to react with
    for (const k of ELEM_KEYS) {
      if (k === elem || !(e.marks[k] > now)) continue;
      const key = reactionKey(k, elem);
      if (!key) continue;
      delete e.marks[k];
      this.react(e, key, p, k === "bubble" ? elem : k === elem ? k : elem === "bubble" ? k : elem);
      return;
    }
    e.marks[elem] = now + BAL.markTime * (p && p.cards.element_spread ? 1.5 : 1);
    if (p && p.cards.element_spread && Math.random() < 0.25) {
      const o = this.nearestEnemy(e.x, e.y, 70, new Set([e.id]));
      if (o) (o.marks[elem] = now + BAL.markTime), this.line(e.x, e.y - 8, o.x, o.y - 8, ELEM[elem].glow, 1, 0.15, "beam");
    }
  }
  react(e, key, p, spreadElem) {
    const R0 = REACTIONS[key], amp = (p && p.cards.reaction_amp ? 1 + 0.6 * p.cards.reaction_amp : 1) * (1 + (p?.tfx?.react || 0)); // 称号·元素指挥家
    const dmg = R0.dmg * amp * (1 + 0.08 * reactionRoom(this.roomIdx,this.endless));
    this.runStats.reactions++;
    if (p) p.reactions = (p.reactions || 0) + 1;
    this.text(e.x, e.y - e.r * 2 - 22, R0.name + "!", "#ffffff", 1.25, 0.9);
    this.sound("reaction", 0.05);
    const src = { p, noReact: true, noCrit: false };
    const [a, b] = key.split("+");
    const col = key === "bubble" ? ELEM.bubble.ramp : ELEM[b || a].ramp;
    switch (R0.kind) {
      case "chain": {
        let from = e, seen = new Set([e.id]);
        this.hit(e, dmg * 0.6, src);
        for (let i = 0; i < 4; i++) {
          const n = this.nearestEnemy(from.x, from.y, 100, seen);
          if (!n) break;
          seen.add(n.id);
          this.line(from.x, from.y - 10, n.x, n.y - 10, "#fff6a0", 2, 0.22, "zap");
          this.vfx("lightning/zap-hit", n.x, n.y - 10, { palette: ELEM.thunder.ramp, light: 0.8 });
          this.hit(n, dmg, src);
          from = n;
        }
        break;
      }
      case "blast": {
        const fxid = R0.fx === "plasma" ? "explosions/plasma-explosion" : R0.fx === "sun" ? "holy/sunburst" : "water/splash";
        const pal = R0.fx === "steam" ? ["#20242a", "#4a525c", "#7a8590", "#aab4be", "#d0d8e0", "#e8eef4", "#f8fbff", "#ffffff"] : R0.fx === "sun" ? ELEM.sun.ramp : ELEM.dragon.ramp;
        this.vfx(fxid, e.x, e.y - (R0.fx === "steam" ? 0 : 10), { palette: pal, life: R0.fx === "sun" ? 0.7 : Infinity, opts: R0.fx === "steam" ? { stone: false } : {} });
        for (const o of this.enemiesNear(e.x, e.y, R0.r)) {
          this.hit(o, dmg, src);
          if (!o.boss) this.knock(o, e.x, e.y, 180);
        }
        this.shake = Math.max(this.shake, 4);
        break;
      }
      case "dot":
        e.burnT = 3;
        e.burnDps = dmg;
        
        {
          const o = this.nearestEnemy(e.x, e.y, 70, new Set([e.id]));
          if (o) (o.burnT = 3), (o.burnDps = dmg * 0.6);
        }
        this.hit(e, dmg, src);
        break;
      case "eclipse":
        this.vfx("shadow/eclipse", e.x, e.y - 20, { life: 0.8 });
        this.hit(e, dmg, src);
        if (!e.boss) e.stunT = 0.9;
        else e.stunT = 0.25;
        break;
      case "strike":
        this.vfx("lightning/lightning-strike", e.x, e.y, { palette: ELEM.sun.ramp, speed2: 1.8 });
        this.after(0.25, () => {
          for (const o of this.enemiesNear(e.x, e.y, R0.r)) this.hit(o, dmg, src);
          this.shake = Math.max(this.shake, 5);
        });
        break;
      case "rainbow":
        this.hit(e, dmg, src);
        for (const q of this.alivePlayers()) if (dist(q.x, q.y, e.x, e.y) < 160) (q.shield = Math.min(q.maxShield, q.shield + 1)), this.vfx("holy/heal-aoe", q.x, q.y, {palette: ["#0a1420", "#1a3a5a", "#2a7aaa", "#5ac0e0", "#a0f0ff", "#ffe0a0", "#fff6e0", "#ffffff"], opts: { reach: 34 }, speed2: 1.6 });
        break;
      case "soak":
        e.slowT = 2.5;
        e.slowK = 0.6;
        e.vulnT = 3;
        
        this.hit(e, dmg, src);
        break;
      case "multi":
        for (let i = 0; i < 3; i++)
          this.after(i * 0.18, () => {
            if (e.dead) return;
            this.line(e.x + 30, e.y - 120, e.x, e.y - 8, "#d8d0ff", 2, 0.15, "zap");
            this.vfx("lightning/zap-hit", e.x, e.y - 8, { palette: ELEM.ink.ramp });
            this.hit(e, dmg, src);
          });
        break;
      case "spread": {
        this.vfx("pickups/collect-burst", e.x, e.y - 6, { palette: ELEM.bubble.ramp });
        for (const o of this.enemiesNear(e.x, e.y, R0.r)) {
          this.hit(o, dmg, src);
          if (spreadElem && spreadElem !== "bubble" && o !== e) o.marks[spreadElem] = this.time + BAL.markTime;
        }
        break;
      }
    }
  }
  knock(e, fx, fy, power) {
    if (e.boss || e.def.noKnock) return;
    const a = angTo(fx, fy, e.x, e.y);
    e.kbx += Math.cos(a) * power;
    e.kby += Math.sin(a) * power;
  }
  /** 诅咒: add one (a given id, or a random one not yet carried); applies its effect to every player. Returns the id. */
  addCurse(id = null) {
    if (this.curses.length >= CURSE_MAX) return null;
    const free = Object.keys(CURSES).filter((k) => !this.curses.includes(k));
    if (!id) id = free[(Math.random() * free.length) | 0];
    if (!id || this.curses.includes(id)) return null;
    this.curses.push(id);
    for (const p of this.players) this.curseFx(p, id, 1);
    const p = this.players[0];
    if (p) {
      this.text(p.x, p.y - 74, `诅咒·${CURSES[id].name}`, "#c890ff", 1.6, 1.2);
      this.vfx("arcane/rune-circle", p.x, p.y, { palette: ["#14061e", "#5a1a8a", "#a050e0", "#e0c0ff"], layer: "back", follow: p, life: 1.6 }); // under the player's feet, moving with them
    }
    this.sound("hurt", 0.4);
    this.onUi("hud");
    return id;
  }
  removeCurse(id) {
    const i = this.curses.indexOf(id);
    if (i < 0) return false;
    this.curses.splice(i, 1);
    for (const p of this.players) this.curseFx(p, id, -1);
    const p = this.players[0];
    if (p) this.text(p.x, p.y - 74, `解除·${CURSES[id].name}`, "#fff2a8", 1.4, 1.1);
    this.sound("heal", 0.5);
    this.onUi("hud");
    return true;
  }
  /** apply (d = 1) or undo (d = -1) a curse's stat side on one player (the rest is read live from this.curses) */
  curseFx(p, id, d) {
    const s = p.st;
    if (id === "weak") s.dmg *= d > 0 ? 0.88 : 1 / 0.88;
    if (id === "slow") s.speed *= d > 0 ? 0.9 : 1 / 0.9;
    if (id === "brittle") (p.maxShield = Math.max(1, p.maxShield - d)), (p.shield = Math.min(p.shield, p.maxShield));
    if (p.cards.curse_res) (p.maxShield += d), d > 0 && (p.shield += 1); // 诅咒共鸣: +1 shield per curse
  }
  /** 诅咒宝箱: open the chest (host), once a room. Rolls one of CHEST_FATES and applies what happens now; a card pick
   *  and the 宝箱怪 fight wait for the dialog to close (closeEvent). Returns { fate, icon, title, text } */
  openCurseChest(pid) {
    const p = this.player(pid), nv = this.npc;
    if (!p || !nv || nv.chest) return null;
    let fate = R.weighted(CHEST_FATES.map((f) => f.id), (id) => CHEST_FATES.find((f) => f.id === id).w);
    if (fate === "curse" && this.curses.length >= CURSE_MAX) fate = "boon";
    let out;
    if (fate === "boon") {
      const pool = CHEST_BOONS.filter((b) => b.id !== "card" || this.cardPool(p).length), b = pool[(Math.random() * pool.length) | 0];
      if (b.id === "hp") (p.maxHp++), (p.hp = p.maxHp);
      if (b.id === "dmg") p.st.dmg += 0.1;
      if (b.id === "speed") p.st.speed += 0.08;
      if (b.id === "coins") p.coins += 60;
      if (b.id === "card") nv.cardWin = "SR";
      out = { fate, icon: b.icon, title: "宝箱里是加成！", text: b.text };
      this.vfx("pickups/loot-beam", nv.x, nv.y + 10, { layer: "back", life: 1.6, opts: { item: false } });
    } else if (fate === "dew") {
      this.runStats.eventItems = (this.runStats.eventItems || 0) + 1;
      out = { fate, icon: "dew", title: "宝箱里有淬灵露！", text: "淬灵露 ×1（结算后放进宠物仓库，能给宠物词条 +2~5%）" };
      this.vfx("pickups/loot-beam", nv.x, nv.y + 10, { layer: "back", life: 1.6, opts: { item: false } });
    } else if (fate === "mimic") {
      out = { fate, icon: "mimic", title: "是宝箱怪！", text: "它现出原形扑了过来！击败它：金币、补给箱选卡，还有机会掉淬灵露" };
    } else {
      const c = this.addCurse();
      nv.cardWin = "R";
      out = { fate, icon: "curse", title: "宝箱里窜出诅咒！", text: `背上诅咒·${CURSES[c].name}（${CURSES[c].desc}），关上宝箱后挑一张卡` };
    }
    nv.chest = out;
    this.runStats.events = (this.runStats.events || 0) + 1;
    this.sound(fate === "mimic" || fate === "curse" ? "hurt" : "card", 0.5);
    this.onUi("hud");
    return out;
  }
  /** the 宝箱怪 fate, after the dialog: the visitor leaves the room and the elite stands where the chest was */
  startMimic(nv) {
    this.npc = null;
    const e = this.spawnEnemy("mimic", nv.x, nv.y + 8, true, 0);
    e.mimic = true;
    if (e.affix === "split") e.affix = "regen"; // one chest, one prize: never splits into copies
    this.vfx("shadow/dark-explosion", nv.x, nv.y + 6, { speed2: 1.4 });
    this.shake = Math.max(this.shake, 6);
    this.banner = { text: "宝箱怪现出原形！", sub: "击败它拿走宝藏", t: 2 };
    this.phase = "fight";
    this.wave = (this.room.waves || []).length;
    this.waveDelay = 0.8;
  }
  /** 血契商人: make one of the room's deals (host). Returns a result line, or null if it can't be made */
  bloodDeal(pid, id) {
    const p = this.player(pid), nv = this.npc;
    if (!p || !nv || (nv.deals || []).includes(id)) return null;
    let out = null;
    if (id === "blood" && p.maxHp > 2) {
      p.maxHp--;
      p.hp = Math.min(p.hp, p.maxHp);
      nv.cardWin = "SSR";
      out = "生命上限 -1 · 离开时挑一张 SSR 卡";
    } else if (id === "curse" && this.curses.length < CURSE_MAX) {
      const c = this.addCurse(nv.curseOffer || null);
      if (!c) return null;
      out = `背上诅咒·${CURSES[c].name} · ${this.grantMaterial(p)}`;
    } else if (id === "atone" && this.curses.length && p.coins >= 40) {
      p.coins -= 40;
      const c = this.curses.at(-1);
      this.removeCurse(c);
      out = `-40 金币 · 解除诅咒·${CURSES[c].name}`;
    }
    if (!out) return null;
    nv.deals = [...(nv.deals || []), id];
    if (nv.deals.length === 1) this.runStats.events = (this.runStats.events || 0) + 1;
    this.sound("card", 0.5);
    this.onUi("hud");
    return out;
  }
  /** 觉醒材料: one level of a missing ingredient for the 觉醒卡 closest to ready (else 80 coins) */
  grantMaterial(p) {
    let best = null;
    for (const ev of EVOLUTIONS) {
      if (p.cards[ev.id]) continue;
      const miss = Object.entries(ev.need).filter(([k, n]) => (p.cards[k] || 0) < n), left = miss.reduce((a, [k, n]) => a + n - (p.cards[k] || 0), 0);
      if (miss.length && (!best || left < best.left)) best = { ev, card: miss[0][0], left };
    }
    const c = best && CARDS.find((q) => q.id === best.card);
    if (!c || (p.cards[c.id] || 0) >= c.max) {
      p.coins += 80;
      return "+80 金币";
    }
    applyCard(this, p, c.id);
    return `觉醒材料：${c.name}${best.left <= 1 ? `（${best.ev.name} 就绪）` : ""}`;
  }
  /** 精英词缀 on death: 分裂 two small copies, 爆裂 a bomb */
  affixDeath(e) {
    if (e.affix === "split" && this.enemies.length < 40)
      for (const sd of [-1, 1]) {
        const q = this.spawnEnemy(e.type, e.x + sd * 14, e.y + 4, false, 0);
        q.hp = q.maxHp = Math.max(1, e.maxHp * 0.18);
        if(this.world)q.region=e.region;
        q.sizeK = 0.7;
        q.r *= 0.75;
        q.kbx = sd * 160;
      }
    if (e.affix === "volatile") {
      const x = e.x, y = e.y;
      this.vfx("arcane/rune-circle", x, y, { life: 0.8, palette: ["#1a0600", "#d8481c", "#ffa030", "#fff0a0"] });
      this.after(0.8, () => {
        this.vfx("explosions/small-explosion", x, y, {});
        this.sound("explode", 0.3);
        for (const o of this.alivePlayers()) if (dist(o.x, o.y, x, y) < 52) this.hurt(o, 1, { src: e, x, y, groundHazard: true });
      });
    }
  }
  kill(e, p) {
    if (e.dead) return;
    e.dead = true;
    this.runStats.kills++;
    if (e.elite) this.runStats.elites++;
    if (p) p.kills++;
    if (p && (e.elite || e.boss) && p.st.replay) p.ult = Math.min(1, p.ult + p.st.replay); // 经验回放
    if (p && p.cards.blood_gift && this.curses.length && Math.random() < 0.06 && p.hp < p.maxHp) (p.hp++), this.text(p.x, p.y - 60, "+1", "#ff6a7a", 1); // 血之馈赠
    if (e.affix && this.host) this.affixDeath(e);
    // 诅咒宝箱's 宝箱怪 beaten: a chance of 淬灵露 on top of its coins and the room's supply chest
    if (e.mimic && Math.random() < MIMIC_DEW) {
      this.runStats.eventItems = (this.runStats.eventItems || 0) + 1;
      this.text(e.x, e.y - 50, "淬灵露 +1", "#9ef0ff", 1.3, 1.8);
    }
    const col = { slime: ["#061412", "#12594a", "#47c752", "#a6f06a", "#f0ffd2"], slime_purple: ["#140a1e", "#4d1f6e", "#b05be0", "#e0a6ff", "#fff0ff"] }[e.type];
    this.vfx("spawn/poof", e.x, e.y + 2, col ? { palette: col } : {});
    this.sound("kill", 0.05);
    this.shake = Math.max(this.shake, e.elite ? 6 : 2);
    if (this.mode === "solo") this.hitStop = Math.max(this.hitStop || 0, e.elite || e.boss ? 0.09 : 0.025);
    // last enemy of the last wave: a beat of slow motion
    if (e.chunk || e.special || e.worldBoss) worldKilled(this,e);
    if (this.mode === "solo" && this.phase === "fight" && !this.world && this.enemies.every((o) => o.dead) && this.wave >= (this.room.boss ? 0 : (this.room.waves || []).length - 1)) this.slowmo = 0.7;
    // drops
    const [c0, c1] = e.def.coin;
    const n = c0 + Math.floor(Math.random() * (c1 - c0 + 1)) + (e.elite ? 4 : 0);
    for (let i = 0; i < n; i++) this.spawnCoin(e.x, e.y);
    if (e.def.mirror) this.vfx("ice/ice-shatter", e.x, e.y - 34, {}); // 霜镜女巫's copy shatters
    if (!e.def.mirror && (e.elite || Math.random() < 0.06)) {
      const k = R.weighted(Object.keys(ITEM_WEIGHTS), (k) => ITEM_WEIGHTS[k]);
      this.spawnItem(e.elite ? R.pick(["cube", "star", "rage", "infuse"]) : k, e.x, e.y);
    }
    if (p) {
      if ((p.cards.vamp || p.cards.ev_undying) && Math.random() < 0.08 * ((p.cards.vamp || 0) + (p.cards.ev_undying ? 2 : 0)) && p.hp < p.maxHp) (p.hp++), this.text(p.x, p.y - 60, "+1", "#ff6a8a");
      if (p.cards.kill_boom) {
        this.vfx("explosions/cartoon-pow", e.x, e.y - 10, { life: 0.5, text: "" });
        for (const o of this.enemiesNear(e.x, e.y, 46)) if (o !== e) this.hit(o, 10 * p.cards.kill_boom, { p, noReact: true });
      }
    }
    if (e.def.puddle) this.addZone({ kind: "poison", x: e.x, y: e.y, r: 22, life: 5, side: "neutral" });
    if (e.def.lavaPuddle) this.addZone({ kind: "poison", fire: true, x: e.x, y: e.y, r: 24, life: 4, side: "neutral" });
    if (e.def.sandPuddle) sandpit(this, e.x, e.y, 30, 4); // 流沙史莱姆
    if (e.def.split && !e.boss) for (const s of [-1, 1]) {
      const q=this.spawnEnemy(e.def.split, e.x + s * 16, e.y + 4, false, 0.15);
      if(this.world)scaleWorldEnemy(q,e.region,"add");
    }
    if (e.type === "wisp" && e.st !== "boom") this.explodeAt(e.x, e.y, 34, 0, 12, null);
    if (e.boss) this.bossDown(e);
    if(!e.special && !e.worldBoss)this.killedTypes[e.type] = (this.killedTypes[e.type] || 0) + 1;
    // a rare monster's 藏品 (one of its map's set not owned yet, when there is one)
    if (e.def.rare && this.host) {
      const mapId=this.room?.treasure?treasureCurioMap(this.roomMap(this.roomIdx).id,e.def.rare):e.def.rare;
      this.dropCurio(mapId, e.x, e.y);
    }
  }
  dropCurio(mapId, x, y) {
    const id = rollCurio(mapId, undefined, this.curiosFound);
    if(!id)return;
    this.curiosFound.push(id);
    this.text(x, y - 40, `获得藏品：${CURIOS[id].name}`, "#ffd84a", 1.3, 2.2);
    this.sound("ssr");
  }
  spawnCoin(x, y) {
    const a = Math.random() * TAU, s = 40 + Math.random() * 70;
    this.pickups.push({ id: nid(), kind: "coin", x, y, vx: Math.cos(a) * s, vy: Math.sin(a) * s, z: 0, vz: 90, t: 0, life: 25 });
  }
  spawnItem(item, x, y, placed = false) {
    const it = { id: nid(), kind: "item", item, x, y, vx: 0, vy: 0, z: placed ? 0 : 0, vz: placed ? 0 : 120, t: Math.random() * 3, life: 1e9 };
    if (!placed) {
      const a = Math.random() * TAU;
      it.vx = Math.cos(a) * 40;
      it.vy = Math.sin(a) * 40;
    }
    this.pickups.push(it);
    return it;
  }
  explodeAt(x, y, r, playerDmg, enemyDmg, p, source = {}) {
    this.vfx("explosions/small-explosion", x, y + 8, { opts: { size: r > 45 ? 0.8 : 0.55 }, speed2: 1.3 });
    this.sound("explode");
    this.shake = Math.max(this.shake, 7);
    for (const o of this.enemiesNear(x, y, r)) {
      this.hit(o, enemyDmg, { p, noReact: true, noCrit: true, noUltGain:!!source.noUltGain });
      this.knock(o, x, y, 240);
    }
    if (playerDmg) for (const q of this.alivePlayers()) if (dist(q.x, q.y, x, y) < r + q.r) this.hurt(q, playerDmg, { x, y, groundHazard:true });
    // chain to barrels/crates using the visible body, same as other area hits.
    this.hitTilesIn(x, y, r, 40, p, undefined, { source });
  }
  /** area attacks that are not bullets (breath cones, shock rings) also hit crates and barrels.
   *  cone: optional [angle, halfWidth] — only tiles whose centre lies inside that cone count */
  hitTilesIn(x, y, r, dmg, p, cone, { visible, source } = {}) {
    if (!this.host) return;
    const m = this.map;
    for (const {i} of propHitsAlong(m,x,y,x,y,r)) {
      const cx=(i%m.W)*T+16,cy=Math.floor(i/m.W)*T+16;
      if (!m.crates?.[i] || m.crates[i].dead) continue;
      // Cone and explicit line-of-sight use their existing ground aim rule.
      if (cone && Math.abs(((angTo(x, y, cx, cy) - cone[0] + Math.PI * 3) % TAU) - Math.PI) > cone[1]) continue;
      if (visible && !visible(cx, cy)) continue;
      this.damageTile(i, dmg, p, source);
    }
  }
  burnBush(i,p){
    const m=this.map,x=i%m.W,y=Math.floor(i/m.W);
    if(!this.host||this.pvp||!p?.mounted||p.pet?.id!=='dragon'||p.pet.stage!==3||p.dead||p.downed||!Number.isInteger(i)||x<=0||y<=0||x>=m.W-1||y>=m.H-1||m.t[i]!==BUSH)return;
    m.t[i]=0;(m.burnedBushes||(m.burnedBushes=[])).push(i);m.groundDirty=true;this.emit({t:'tile',i,bush:true});
    this.vfx('spawn/poof',x*T+T/2,y*T+T/2,{layer:'back',palette:['#291c14','#633727','#a55b30','#d49342','#efc15c','#fff1b1']});
  }
  /** Mounted dragon fireballs and tornadoes can break internal walls; borders stay solid. */
  damageWall(i, dmg, p) {
    const m=this.map,tx=i%m.W,ty=Math.floor(i/m.W);
    if(!this.host||this.pvp||!p?.mounted||p.pet?.id!=='dragon'||p.pet.stage!==3||p.dead||p.downed||!(dmg>0)||!Number.isInteger(i)||tx<=0||ty<=0||tx>=m.W-1||ty>=m.H-1||m.t[i]!==WALL)return;
    if(this.world&&!m.cracked?.has(i))return; // (梦境大陆: only 裂纹岩 breaks)
    const hp=m.wallHp||(m.wallHp={});hp[i]=(hp[i]??DRAGON_WALL_HP)-dmg;
    if(hp[i]>0)return;
    delete hp[i];m.t[i]=0;(m.brokenWalls||(m.brokenWalls=[])).push(i);m.groundDirty=true;this.flowT=0;
    const x=tx*T+T/2,y=ty*T+T/2;this.emit({t:'tile',i,wall:true});
    this.vfx('spawn/poof',x,y,{palette:['#342b2c','#665054','#a18476','#d2b69c','#f3dbc1','#ffffff'],layer:'back'});this.sound('kill');
  }
  damageTile(i, dmg, p, source = {}) {
    const m = this.map, c = m.crates[i];
    if (!c || c.dead) return;
    c.hp -= dmg;
    c.flash = 0.1;
    if (c.hp > 0) return;
    c.dead = true;
    const kind = m.t[i];
    m.t[i] = 0;
    const x = (i % m.W) * T + 16, y = Math.floor(i / m.W) * T + 16;
    this.emit({ t: "tile", i });
    if (kind === BARREL) {
      this.explodeAt(x, y, 58, 1, 26, p, source);
    } else {
      this.vfx("spawn/poof", x, y + 6, { palette: ["#2a1a10", "#6a4020", "#b8742e", "#e0a050", "#ffd090", "#ffffff"] });
      this.sound("kill");
      if (Math.random() < 0.55) this.spawnItem(R.weighted(Object.keys(ITEM_WEIGHTS), (k) => ITEM_WEIGHTS[k]), x, y);
      else for (let k = 0; k < 3; k++) this.spawnCoin(x, y);
    }
    this.flowT = 0;
  }

  /** Stage-scaled enemy hits; projectiles retain their shooter reference. */
  scaleHurt(n, src) {
    if (this.pvp || !(this.endless || this.world)) return n;
    const e = src && (src.kind === "enemy" ? src : src.src && src.src.kind === "enemy" ? src.src : null);
    if (!e) return n;
    if(this.world)return worldEnemyHit(n,e);
    const k = endlessEnemyHit(this.roomIdx+1)*(e.boss?1.35:e.elite?1.15:1);
    const v = n * k, w = Math.floor(v);
    return w + (Math.random() < v - w ? 1 : 0);
  }
  /** hurt a player by n points */
  /** 完美闪避: an attack met the player inside the dash window. Solo: 子弹时间 (enemies, their shots and their zones run
   *  at 30% for 1.6 s); everyone: the dash comes back at once, +50% damage for 3 s, a little ult. 2 s cooldown. */
  perfectDodge(p) {
    p.pdDone = true;
    p.pdCd = this.time + 2;
    p.dashCd = 0;
    p.buff.pd = 3;
    p.ult = Math.min(1, p.ult + 0.06);
    this.runStats.perfect = (this.runStats.perfect || 0) + 1;
    if (this.mode === "solo") this.witchT = 1.6;
    this.text(p.x, p.y - 64, "完美闪避！", "#ffe36a", 1.4, 1.1);
    this.vfx("arcane/blink-in", p.x, p.y - 20, { palette: ["#1a1030", "#7a5aff", "#c8b0ff", "#ffffff"] });
    this.sound("portal", 0.35);
  }
  hurt(p, n, src = {}) {
    if (!p || p.dead || p.downed) return false;
    if ((p.mounted&&p.pet?.id==='fox'&&p.pet.blinkT>0)||(flyingMount(p)&&(src.groundHazard||src.kind==='poison'))) return false;
    if (p.invuln > 0 || p.dashT > 0 || p.buff.star > 0) {
      if ((p.pdWin || 0) > this.time && !p.pdDone && src && (src.side === "e" || src.src || src.def)) this.perfectDodge(p); // 完美闪避: dodged right through it
      return false;
    }
    if (p.barrier > 0) {
      p.barrier = 0;
      this.vfx("impacts/shield-block", p.x, p.y, { palette: ELEM.sun.ramp, flip: (src.x ?? p.x) < p.x });
      p.invuln = 0.4;
      this.barrierBurst(p);
      return false;
    }
    for (const z of this.zones) if (z.kind === "domain" && dist(p.x, p.y, z.x, z.y) < z.r && Math.random() < 0.4) {
      this.text(p.x, p.y - 60, "格挡", ELEM.sun.glow);
      p.invuln = 0.3;
      return false;
    }
    if (p.tfx?.guard && Math.random() < p.tfx.guard) {
      // 称号·噩梦主宰: the blow is shrugged off whole
      this.text(p.x, p.y - 60, "免伤", "#ff8ad8", 1.1);
      p.invuln = 0.4;
      return false;
    }
    n = this.scaleHurt(n, src) + (this.pact.dmg ? 1 : 0); // 噩梦契约·凶猛噩梦
    p.lastHit = 0;
    p.hurtAt = this.time; // (梦境大陆: 3 s without a hit = out of combat)
    this.runStats.hurt = (this.runStats.hurt || 0) + n;
    p.invuln = BAL.hurtInvuln + (p.tfx?.inv || 0); // 称号·地心之王
    p.hurtT = 0.3;
    this.shake = Math.max(this.shake, p.local ? 6 : 2);
    let left = n;
    if (p.shield > 0) {
      const a = Math.min(p.shield, left);
      p.shield -= a;
      left -= a;
      if (p.shield <= 0) {
        this.sound("shieldbreak");
        if (p.kit.eq.t_firewall && p.fwCd <= this.time) this.firewall(p);
        if (p.cards.ev_berserk && (p.berserkCd || 0) <= this.time) {
          // 觉醒·狂暴协议
          p.buff.berserk = 4;
          p.berserkCd = this.time + 10;
          this.text(p.x, p.y - 70, "狂暴！", "#ff4a6a", 1.3, 1.2);
          this.vfx("fire/fire-ring", p.x, p.y, { life: 0.7 });
        }
        if (p.cards.shield_nova) {
          this.vfx("ice/frost-nova", p.x, p.y, { palette: ["#06101e", "#10284a", "#20508a", "#4a90d0", "#8ac8ff", "#c0e4ff", "#eef8ff", "#ffffff"], speed2: 2, opts: { reach: 70 } });
          for (const o of this.enemiesNear(p.x, p.y, 80)) (this.hit(o, 18, { p, noReact: true })), this.knock(o, p.x, p.y, 300);
        }
      }
    }
    if (left > 0) {
      p.hp -= left;
      this.sound("hurt");
      this.text(p.x, p.y - 64, "-" + left, "#ff4a4a", 1.3);
    } else this.sound("hit");
    if (p.hp <= 0) this.down(p);
    return true;
  }
  hitPlayerPvp(o, amount, src) {
    if (!this.pvp || src.p === o) return 0;
    const dmg = amount * (src.p ? this.dmgMul(src.p) : 1);
    if (o.invuln > 0 || o.dashT > 0 || o.dead || o.downed) return 0;
    o.pvpAcc += dmg / 6;
    this.text(o.x, o.y - 66, Math.round(dmg), "#ffb0b0", 1, 0.5);
    if (src.p && !src.noUltGain) src.p.ult = Math.min(1, src.p.ult + (dmg / CHARS[src.p.cid].ult.need) * 0.8);
    let n = 0;
    while (o.pvpAcc >= 1) (o.pvpAcc -= 1), n++;
    if (n) {
      const inv = o.invuln;
      o.invuln = 0;
      this.hurt(o, n, src);
      o.invuln = Math.min(o.invuln, 0.15) + inv * 0;
      if ((o.downed || o.koFlag) && src.p) {
        o.koFlag = false;
        if (this.pvpRule.koScore) this.pvpScore[src.p.id] = (this.pvpScore[src.p.id] || 0) + 1;
        this.text(src.p.x, src.p.y - 80, "击倒！", "#ffe14a", 1.4);
      }
    }
    return dmg;
  }
  /** SSR 零信任防火墙: shield broken -> shockwave */
  firewall(p) {
    p.fwCd = this.time + 8;
    this.vfx("ice/frost-nova", p.x, p.y, { palette: ["#0a0618", "#24104a", "#4a2a8a", "#7a5ad0", "#b090ff", "#dccaff", "#f4eeff", "#ffffff"], speed2: 2.2, opts: { reach: 80 } });
    this.text(p.x, p.y - 70, "防火墙！", "#c8b0ff", 1.2);
    this.shake = Math.max(this.shake, 6);
    for (const o of this.enemiesNear(p.x, p.y, 90)) (this.hit(o, 20, { p, noReact: true }), this.knock(o, p.x, p.y, 320));
    if (this.pvp) for (const o of this.players) if (o !== p && !o.downed && dist(o.x, o.y, p.x, p.y) < 90) this.hitPlayerPvp(o, 9, { p, x: p.x, y: p.y });
  }
  barrierBurst(p) {
    const tgt = p.target || this.nearestEnemy(p.x, p.y, 260);
    const base = tgt ? angTo(p.x, p.y, tgt.x, tgt.y) : p.face;
    for (let i = 0; i < 5; i++) {
      const a = base + (i - 2) * 0.18;
      this.bullets.push(this.mkBullet(p, { x: p.x, y: p.y - 18, h: 18, a, spd: 300, dmg: 5, elem: "sun", kind: "sunbolt", r: 4, life: 1, pierce: 0 }));
    }
  }
  down(p) {
    if (p.revives > 0) {
      // SSR 断点续训: she really goes down first (lying, ring filling), then reloads the checkpoint at full health
      p.revives--;
      if (this.pvp) p.koFlag = true; // the knock-out still counts for the opponent
      p.hp = 0;
      p.downed = true;
      p.reviveT = 0;
      p.rebootT = BAL.rebootTime || 1.3;
      this.vfx("spawn/poof", p.x, p.y, { palette: ELEM[CHARS[p.cid].elem].ramp.slice(1, 7) });
      this.sound("lose");
      return;
    }
    p.hp = 0;
    p.downed = true;
    p.reviveT = 0;
    p.respawnT = this.pvp ? 3 : 0;
    p.downT = 0;
    this.vfx("spawn/poof", p.x, p.y, { palette: ELEM[CHARS[p.cid].elem].ramp.slice(1, 7) });
    this.sound("lose");
    if (this.world && this.alivePlayers().length === 0) return void this.after(1.8, () => worldRespawn(this)); // (梦境大陆: back to the camp)
    if (!this.pvp && this.alivePlayers().length === 0) this.gameOver();
  }
  revive(p, frac = 0.5) {
    p.downed = false;
    p.hp = Math.max(1, Math.ceil(p.maxHp * frac));
    p.invuln = 1.5;
    this.vfx("arcane/magic-circle-cast", p.x, p.y + 4, { palette: ELEM[CHARS[p.cid].elem].ramp, speed2: 1.8 });
    this.sound("heal");
  }
  gameOver() {
    if (this.phase === "over") return;
    this.phase = "over";
    this.after(1.6, () => this.onUi("over"));
    this.emit({ t: "over" });
  }
  victory() {
    if (this.phase === "win") return;
    this.phase = "win";
    // the run is over: drop the portal so standing in it can't re-trigger the leave fade every 0.7 s
    this.portal = null;
    this.onUi("win");
    this.emit({ t: "win" });
  }
  bossDown(e) {
    if (!this.world && this.host && !this.pvp && Math.random() < .35) {
      const mapId = Object.keys(MAPS).find(id => MAPS[id] === this.roomMap(this.roomIdx)) || this.opt.map;
      this.dropCurio(mapId, e.x, e.y);
    }
    // 双首领: the first one down only bursts; the room is won (and the minions swept) when the last boss falls
    if (this.enemies.some((q) => q !== e && q.boss && (!this.world||q.worldBoss===e.worldBoss) && !q.dead && q.hp > 0)) {
      this.shake = 10;
      this.vfx("explosions/plasma-explosion", e.x, e.y - 30, { palette: ["#1a0610", "#4a1028", "#8a2040", "#d04060", "#ff8090", "#ffd0d0", "#ffffff"] });
      this.text(e.x, e.y - 60, "还剩一只！", "#ffd84a", 1.4, 1.4);
      return;
    }
    this.runStats.boss = true;
    this.shake = 14;
    this.vfx("explosions/plasma-explosion", e.x, e.y - 30, { palette: ["#1a0610", "#4a1028", "#8a2040", "#d04060", "#ff8090", "#ffd0d0", "#ffffff"] });
    this.after(0.5, () => this.vfx("ui/confetti", e.x, e.y - 40));
    this.sound("win");
    for (const q of this.enemies) if (!q.dead && !(this.world && (q.home||q.boss))) q.hp = 0, this.kill(q, null); // (梦境大陆: only its summons, not the residents around)
    if (this.world) for (const b of this.bullets) if (b.side === "e" && Math.hypot(b.x - e.x, b.y - e.y) < 900) b.life = 0; // (its shots vanish with it)
  }

  // ------------------------------------------------------------ bullets
  mkBullet(p, o) {
    return {
      id: nid(), side: o.side || "p", owner: p ? p.id : null, x: o.x, y: o.y, vx: Math.cos(o.a) * o.spd * (o.side === "e" && (this.pact.bullet || this.opt.changes?.bullet) ? (this.opt.changes?.bullet || 1 + 0.2 * this.pact.bullet) : 1), vy: Math.sin(o.a) * o.spd * (o.side === "e" && (this.pact.bullet || this.opt.changes?.bullet) ? (this.opt.changes?.bullet || 1 + 0.2 * this.pact.bullet) : 1), // 噩梦契约·弹幕加速
      r: o.r || 4, dmg: o.dmg, elem: o.elem, kind: o.kind, life: o.life ?? 1.2, pierce: o.pierce || 0, bounce: o.bounce || 0, hits: new Set(),
      splash: o.splash || 0, splashDmg: o.splashDmg || 0, slow: o.slow, burn: o.burn, knock: o.knock || 0, fusion: o.fusion, from: o.from, t: 0,
      h: o.h || 0, wave: o.wave, shieldGive: o.shieldGive, noReact: o.noReact, big: o.big, arcTo: o.arcTo, onLand: o.onLand,
    };
  }
  dragonFireballImpact(b) {
    if(!this.host)return;
    const p=this.player(b.owner),r=DRAGON_FIREBALL.splash,m=this.map;
    const pal=skinPalette(p?.pet?.skin,'dragon',["#4a1712","#c9281f","#f2561d","#ff8a2a","#ffc23d","#ffe26b","#fff3a6","#ffffff"],this.time); // 异色 dragon
    this.vfx('explosions/small-explosion',b.x,b.y+8,{opts:{size:.8},speed2:1.3,...(pal?{palette:pal}:{})});
    this.sound('explode',.15);this.shake=Math.max(this.shake,3);
    for(const e of this.enemyCandidates(b.x,b.y,r,true,true,true)){
      if(e.dead||e.spawnT>0||Math.hypot(e.x-b.x,e.y-e.r-b.y)>r+e.r)continue;
      this.hit(e,b.dmg,{p,elem:'dragon',noReact:true});
    }
    for(const {i} of visualTilesIn(m,b.x,b.y,r,true)){
        if(m.crates[i])this.damageTile(i,b.dmg,p);
        else if(m.t[i]===WALL)this.damageWall(i,b.dmg,p);
        else if(m.t[i]===BUSH)this.burnBush(i,p);
    }
  }
  stepDragonFireball(b,dt){
    const elapsed=Math.min(dt,Math.max(0,b.life+dt)),steps=Math.max(1,Math.ceil(Math.hypot(b.vx,b.vy)*elapsed/4));
    for(let n=0;n<steps;n++){
      const h=elapsed/steps;
      if(b.guide&&h>0){
        // along the aim line at full speed; the sideways gap from it (mouth vs. centre) shrinks to nothing
        const gd=b.guide,ux=Math.cos(gd.a),uy=Math.sin(gd.a),rx=b.x-gd.x,ry=b.y-gd.y;
        const along=rx*ux+ry*uy+DRAGON_FIREBALL.speed*h,side=(-rx*uy+ry*ux)*Math.exp(-DRAGON_FIREBALL.converge*h);
        const nx=gd.x+along*ux-side*uy,ny=gd.y+along*uy+side*ux;b.vx=(nx-b.x)/h;b.vy=(ny-b.y)/h;b.x=nx;b.y=ny;
      }else{b.x+=b.vx*h;b.y+=b.vy*h;}
      const blocked=visualTilesIn(this.map,b.x,b.y,b.r).length>0;
      const target=this.enemyCandidates(b.x,b.y,b.r,true).some(e=>!e.dead&&!(e.spawnT>0)&&dist2(b.x,b.y,e.x,e.y-e.r)<=(b.r+e.r)**2);
      if(blocked||target){if(this.host)this.dragonFireballImpact(b);return true;}
    }
    return b.life<=0;
  }
  updateBullets(dt0) {
    // Host/client projectiles are processed after all enemy movement and
    // separation. Impact/knock never changes an existing enemy's coordinates
    // until its next AI step. Do not retain this index outside this pass.
    const previous=this._enemyGrid;
    // Enemy-only volleys never query the enemy grid. Count only relevant
    // player or predicted projectiles (multi-substep blades/flying mounts
    // amortize the index even if fewer physical bullets are on screen).
    if(this.enemies.length>=50){
      let work=0;
      for(const b of this.bullets){
        if((this.host&&b.side==="p")||(!this.host&&b.pred)){
          work+=(b.kind==="qwen"||b.kind==="pet_dragon"&&b.big)?4:1;
          if(work>=24){this._enemyGrid=createEnemyGrid(this.enemies)??previous;break;}
        }
      }
    }
    try { this.stepBullets(dt0); }
    finally { this._enemyGrid=previous; }
  }
  stepBullets(dt0) {
    const m = this.map;
    let hasProps=false;for(const i in m.crates)if(!m.crates[i].dead){hasProps=true;break;}
    for (let i = this.bullets.length - 1; i >= 0; i--) {
      const b = this.bullets[i], dt = this.witchT > 0 && b.side === "e" ? dt0 * 0.3 : dt0;
      b.t += dt;
      b.life -= dt;
      if (b.kind === 'qwen') {
        if (blade(this,b,dt)) this.bullets.splice(i,1);
        continue;
      }
      if (b.arcTo) {
        // lobbed: travel to a point then land
        const k = Math.min(1, b.t / b.arcTo.dur);
        b.x = b.arcTo.x0 + (b.arcTo.x - b.arcTo.x0) * k;
        b.y = b.arcTo.y0 + (b.arcTo.y - b.arcTo.y0) * k;
        b.z = Math.sin(k * Math.PI) * 50;
        if (k >= 1) {
          if (this.host && b.onLand) b.onLand(b);
          this.bullets.splice(i, 1);
        }
        continue;
      }
      if(b.kind==='pet_dragon'&&b.big){if(this.stepDragonFireball(b,dt))this.bullets.splice(i,1);continue;}
      const prevX=b.x,prevY=b.y;
      if (b.guide) {
        // 凤凰骑乘: on along the aim line at its speed, the sideways gap (mouth vs. mount centre) easing to nothing
        const gd = b.guide, ux = Math.cos(gd.a), uy = Math.sin(gd.a), rx = b.x - gd.x, ry = b.y - gd.y;
        const along = rx * ux + ry * uy + gd.spd * dt, side = (-rx * uy + ry * ux) * Math.exp(-gd.k * dt);
        const nx = gd.x + along * ux - side * uy, ny = gd.y + along * uy + side * ux;
        if (dt > 0) (b.vx = (nx - b.x) / dt), (b.vy = (ny - b.y) / dt);
        b.x = nx;
        b.y = ny;
      } else {
        b.x += b.vx * dt;
        b.y += b.vy * dt;
      }
      let gone = b.life <= 0;
      const gy = b.y + (b.h || 0); // walls retain their original ground-level rule.
      const t = tileAt(m, b.x, gy);
      const prop=hasProps&&!gone&&!b.wave?propHitsAlong(m,prevX,prevY,b.x,b.y,b.r)[0]:null;
      // If one update reaches both a crate and a wall, keep the earlier
      // visual hit, but never allow shooting a prop through a ground wall.
      const hitProp=prop&&(t!==WALL||tileAt(m,prevX+(b.x-prevX)*prop.u,prevY+(b.y-prevY)*prop.u+(b.h||0))!==WALL);
      if (!gone && (t===WALL || hitProp) && !b.wave) {
        gone = true;
        // Projectiles touch the rendered prop body (including the raised
        // top), not the tile under their ground shadow.
        if(hitProp){b.x=prevX+(b.x-prevX)*prop.u;b.y=prevY+(b.y-prevY)*prop.u;}
        if (this.host && b.side === "p") {
          const ti = Math.floor(gy / T) * m.W + Math.floor(b.x / T);
          if(b.kind==='pet_dragon'&&b.big)this.dragonFireballImpact(b);
          else if (hitProp) this.damageTile(prop.i, b.dmg, this.player(b.owner));
          else if(t===WALL&&b.kind==='pet_dragon')this.damageWall(ti,b.dmg,this.player(b.owner));
        }
        if (b.side === "p" && b.kind !== "fire") this.fx.spawn("impacts/hit-spark", b.x - b.vx * 0.012, b.y - b.vy * 0.012, { angle: Math.atan2(b.vy, b.vx) + Math.PI, palette: ELEM[b.elem]?.ramp?.slice(1, 8), light: 0.6, opts: { height: 0 } });
      } else if (!gone && b.wave && t === WALL) b.life = Math.min(b.life, 0.05);
      if (!gone && !this.host && b.pred) {
        // client-side predicted shots: purely visual, vanish where they meet an enemy (the host deals the damage)
        for (const e of this.enemyCandidates(b.x,b.y,b.r+2,true)) {
          if (e.spawnT > 0 || e.hidden || b.hits.has(e.id) || dist2(b.x, b.y, e.x, e.y - e.r) > (b.r + e.r + 2) ** 2) continue;
          b.hits.add(e.id);
          this.fx.spawn("impacts/hit-spark", b.x, b.y, { angle: Math.atan2(b.vy, b.vx) + Math.PI, palette: ELEM[b.elem]?.ramp?.slice(1, 8), light: 0.6, opts: { height: 0 } });
          if (b.pierce > 0) b.pierce--;
          else gone = true;
          break;
        }
        if (!gone && this.pvp)
          for (const o of this.players) {
            if (o.id === b.owner || o.downed || dist2(b.x, b.y, o.x, o.y - 16) > (b.r + 12) ** 2) continue;
            gone = true;
            break;
          }
      }
      if (!gone && this.host) {
        if (b.side === "p") {
          const owner = this.player(b.owner);
          for (const e of this.enemyCandidates(b.x,b.y,b.r+2,true)) {
            if (e.dead || e.spawnT > 0 || e.hidden || b.hits.has(e.id)) continue;
            if (dist2(b.x, b.y, e.x, e.y - e.r) > (b.r + e.r + 2) * (b.r + e.r + 2)) continue;
            b.hits.add(e.id);
            if(b.kind==='pet_dragon'&&b.big)this.dragonFireballImpact(b);
            else onBulletHit(this, b, e, owner);
            if (b.pierce > 0) b.pierce--;
            else if (b.bounce > 0) {
              b.bounce--;
              const n = this.nearestEnemy(e.x, e.y, 150, b.hits);
              if (n) {
                const a = angTo(b.x, b.y, n.x, n.y - n.r), s = Math.hypot(b.vx, b.vy);
                b.vx = Math.cos(a) * s;
                b.vy = Math.sin(a) * s;
                b.life = Math.max(b.life, 0.6);
              } else gone = true;
            } else gone = true;
            break;
          }
          if (!gone && this.pvp)
            for (const o of this.players) {
              if (o.id === b.owner || o.dead || o.downed || b.hits.has(o.id)) continue;
              if (dist2(b.x, b.y, o.x, o.y - 16) > (b.r + 12) ** 2) continue;
              b.hits.add(o.id);
              this.hit(o, b.dmg, { p: owner, elem: b.elem });
              if (b.pierce > 0) b.pierce--;
              else gone = true;
              break;
            }
        } else {
          for (const p of this.players) {
            if (p.dead || p.downed) continue;
            if (dist2(b.x, b.y, p.x, p.y - 16) > (b.r + 10) * (b.r + 10)) continue;
            if (this.hurt(p, b.dmg, b)) {
              if (b.slow) p.buff.slow = 1.6;
              if (b.burn) p.buff.burn = 2.1;
            }
            gone = true;
            break;
          }
        }
      }
      if (gone) this.bullets.splice(i, 1);
    }
  }

  // ------------------------------------------------------------ main update (host)
  update(dt) {
    this.time += dt;
    for (let i = this.timers.length - 1; i >= 0; i--) {
      const tm = this.timers[i];
      tm.t -= dt;
      if (tm.t <= 0) {
        this.timers.splice(i, 1);
        tm.fn();
      }
    }
    if (this.banner) (this.banner.t -= dt), this.banner.t <= 0 && (this.banner = null);
    this.shake = Math.max(0, this.shake - dt * 30);
    for (const f of this.floaters) (f.life -= dt), (f.y += f.vy * dt), (f.vy *= 0.92);
    this.floaters = this.floaters.filter((f) => f.life > 0);
    for (const l of this.lines) l.life -= dt;
    this.lines = this.lines.filter((l) => l.life > 0);
    if (!this.map) return;

    // flow field toward players
    this.flowT -= dt;
    if (this.flowT <= 0) {
      const alive=this.alivePlayers();
      this.flow = flowFieldCached(this.map, alive.length ? alive : this.players, this.flow);
      this.flowT = 0.3;
    }
    for (const p of this.players) this.updatePlayer(p, dt);
    updatePets(this, dt);
    // 子弹时间 (完美闪避, solo): enemies, enemy shots and enemy zones run slow; players, pets and their shots don't
    const edt = this.witchT > 0 ? dt * 0.3 : dt;
    if (this.witchT > 0) this.witchT -= dt;
    for (const e of this.enemies) if (!e.dead && (!this.world || worldAwake(this, e, edt))) { // (梦境大陆: residents sleep until you come near)
      const px = e.x, py = e.y;
      updateEnemy(this, e, edt);
      // 梦境大陆: no monster sets foot (or wing) on the water — a step, a knockback or a leap that would end there stops
      // at the shore instead (a leap's landing spot is pulled back to where it stopped)
      if (this.world && tileAt(this.map, e.x, e.y) === WATER) {
        e.x = px; e.y = py;
        if (e.lx !== undefined) (e.lx = e.ox = px), (e.ly = e.oy = py);
        if (e.tx !== undefined) (e.tx = px), (e.ty = py);
      }
    }
    // lava burns walking enemies too
    if ((this.hazard === "lava" || this.world) && this.host)
      for (const e of this.enemies) if (!e.dead && !e.def.fly && e.spawnT <= 0 && mudAt(this.map, e.x, e.y) && this.hazardAt(e.x, e.y) === "lava" && (e.lavaCd || 0) < this.time) (e.lavaCd = this.time + 1), this.hit(e, 8, { noReact: true });
    // Same order-sensitive pair corrections, with a conservative x broadphase.
    separateEnemies(this.enemies);
    this.enemies = this.enemies.filter((e) => !e.dead);
    this.updateBullets(dt);
    this.updateZones(dt);
    this.updatePickups(dt);
    for (const k in this.map.crates) {
      const c = this.map.crates[k];
      if (c.flash > 0) c.flash -= dt;
    }
    // spikes cycle: 2.6 s, up for 0.7 s
    const sp = (this.time % 2.6) / 2.6;
    this.spikeUp = sp > 0.73 ? Math.min(1, (sp - 0.73) * 20) * (sp > 0.97 ? (1 - sp) * 33 : 1) : 0;
    if (this.spikeUp > 0.8 && this.host)
      for (const s of this.map.spikes) {
        const cx = s.x * T + 16, cy = s.y * T + 16;
        for (const p of this.alivePlayers()) if (Math.abs(p.x - cx) < 18 && Math.abs(p.y - cy) < 18) this.hurt(p, 1, { x: cx, y: cy, groundHazard:true });
        for (const e of this.enemiesNear(cx, cy, 14)) if (!e.def.fly && (e.spikeCd || 0) < this.time) (e.spikeCd = this.time + 1), this.hit(e, 8, { noReact: true });
      }
    if (this.host) this.updateFlow(dt);
    if (this.world && this.host) worldUpdate(this, dt);
  }
  /** the floor hazard under a point: the room's own, or (梦境大陆) its region's */
  hazardAt(x, y) {
    return this.world ? hazardAt(this.map, x, y) : this.hazard;
  }

  updateFlow(dt) {
    if (this.phase === "fight" && this.room.timeLimit && !this.room.failed) {
      this.roomT = (this.roomT || 0) + dt;
      if (this.roomT >= this.room.timeLimit) {
        // time's up: the rest fade away, the room still clears but without the bonus pick
        this.room.failed = true;
        for (const e of this.enemies) this.vfx("spawn/poof", e.x, e.y + 2, {});
        this.enemies.length = 0;
        this.wave = (this.room.waves || []).length;
        this.waveDelay = 0.4;
        this.banner = { text: "超时！", sub: "敌人消散，没有额外选卡", t: 2 };
      }
    }
    if (this.phase === "fight" && !this.world) {
      const alive = this.enemies.length;
      const more = !this.room.boss && this.wave >= 0 && this.wave < (this.room.waves || []).length - 1;
      // the next wave rolls in while the last two or so are still alive: keeps the pressure on
      if (alive === 0 || (more && alive <= 2 && this.enemies.every((e) => e.spawnT <= 0))) {
        this.waveDelay -= dt;
        if (this.waveDelay <= 0) {
          if (!this.spawnWave()) this.roomCleared();
          else this.waveDelay = 1.2;
        }
      }
    }
    // downed players: revive by standing near (co-op) / respawn (pvp)
    for (const p of this.players) {
      if (!p.downed) continue;
      p.downT = (p.downT || 0) + dt;
      if (p.rebootT > 0) {
        const T0 = BAL.rebootTime || 1.3;
        p.rebootT -= dt;
        p.reviveT = Math.min(2, ((T0 - p.rebootT) / T0) * 2); // the green ring fills while the checkpoint loads
        if (p.rebootT <= 0) {
          p.rebootT = 0;
          p.downed = false;
          p.hp = p.maxHp;
          p.shield = p.maxShield;
          p.invuln = 2;
          this.vfx("spawn/respawn-beam", p.x, p.y, { life: 1.2 });
          this.vfx("arcane/magic-circle-cast", p.x, p.y + 4, { palette: ELEM[CHARS[p.cid].elem].ramp, speed2: 1.8 });
          this.text(p.x, p.y - 70, "断点续训！满血复活", "#ffe14a", 1.4);
          this.sound("heal");
        }
        continue;
      }
      if (this.pvp) {
        p.respawnT -= dt;
        if (p.respawnT <= 0) {
          const s = R.pick(this.map.spots);
          p.x = s.x;
          p.y = s.y;
          p.shield = p.maxShield;
          this.revive(p, 1);
        }
        continue;
      }
      const helper = this.alivePlayers().find((q) => dist(q.x, q.y, p.x, p.y) < 44);
      if (helper) {
        p.reviveT += dt;
        if (p.reviveT >= 2) this.revive(p);
      } else p.reviveT = Math.max(0, p.reviveT - dt);
    }
    if (this.pvp) {
      if (this.pvpRule.zone) this.updateKoth(dt);
      for (const p of this.players) if ((this.pvpScore[p.id] || 0) >= this.pvpRule.goal && this.phase !== "win") {
        this.phase = "win";
        this.pvpWinner = p.id;
        this.emit({ t: "pvpwin", id: p.id });
        this.after(0.5, () => this.onUi("pvpwin"));
      }
      // keep the arena stocked with power cubes
      this.cubeT = (this.cubeT || 0) - dt;
      if (this.cubeT <= 0 && this.pickups.filter((q) => q.kind === "item").length < 6) {
        this.cubeT = 6;
        const s = R.pick(this.map.itemSpots);
        this.spawnItem(R.chance(0.5) ? "cube" : R.weighted(Object.keys(ITEM_WEIGHTS), (k) => ITEM_WEIGHTS[k]), s.x, s.y, true);
      }
    }
    if (this.phase === "cards") {
      this.cardsT = (this.cardsT || 0) + dt;
      if (this.cardsT > 30) for (const pid of Object.keys(this.cardOffers)) this.pickCard(+pid, this.cardOffers[pid][0]);
    } else this.cardsT = 0;
    // fork portals: everyone alive standing in the same one takes that way
    if (this.portals && this.phase !== "cards" && this.phase !== "win" && this.phase !== "over") {
      const ps = this.alivePlayers();
      for (const q of this.portals) {
        q.t += dt;
        if (!ps.length || q.t <= 0.8 || this.leaving || !ps.every((p) => dist(p.x, p.y, q.x, q.y) < 24)) continue;
        this.leaving = true;
        this.sound("portal");
        this.onUi("transition");
        this.after(0.7, () => {
          this.leaving = false;
          this.runStats.rooms = Math.max(this.runStats.rooms, this.roomIdx + 1);
          for (const p of this.players) if (p.downed) this.revive(p, 0.5);
          this.advance(q.to);
        });
        break;
      }
    }
    if (this.portal && this.phase !== "cards" && this.phase !== "win" && this.phase !== "over") {
      this.portal.t += dt;
      const ps = this.alivePlayers();
      const inside = ps.filter((p) => dist(p.x, p.y, this.portal.x, this.portal.y) < 24);
      if (ps.length && inside.length === ps.length && this.portal.t > 0.8 && !this.leaving) {
        this.leaving = true;
        this.sound("portal");
        this.onUi("transition");
        if (this.portal.victory) return this.after(0.7, () => ((this.leaving = false), this.victory()));
        this.after(0.7, () => {
          this.leaving = false;
          this.runStats.rooms = Math.max(this.runStats.rooms, this.roomIdx + 1);
          // revive downed players between rooms
          for (const p of this.players) if (p.downed) this.revive(p, 0.5);
          this.advance();
        });
      }
    }
  }
  /** 算力据点: whoever holds the centre alone scores 1 point per second */
  updateKoth(dt) {
    const c = this.map.center, R0 = this.pvpRule.zone;
    const inside = this.players.filter((p) => !p.downed && !p.dead && dist(p.x, p.y, c.x, c.y) < R0);
    this.kothOwner = inside.length === 1 ? inside[0].id : inside.length ? -1 : 0;
    if (inside.length !== 1) {
      this.kothT = 0;
      return;
    }
    this.kothT = (this.kothT || 0) + dt;
    if (this.kothT >= 1) {
      this.kothT -= 1;
      const p = inside[0];
      this.pvpScore[p.id] = (this.pvpScore[p.id] || 0) + 1;
      this.text(p.x, p.y - 74, "+1", "#7dffb0", 1);
      p.ult = Math.min(1, p.ult + 0.03);
    }
  }
  roomCleared() {
    if (this.phase !== "fight") return;
    this.phase = "clear";
    this.sound("clear");
    for (const p of this.players) if (p.cards.blood_gift && this.curses.length) (p.coins += 15), this.text(p.x, p.y - 70, "血之馈赠 +15", "#ff6a7a", 1.2); // 血之馈赠
    if (this.room.kind === "boss") this.runStats.xpBosses = (this.runStats.xpBosses || 0) + (this.twinBoss ? 2 : 1);
    if (this.room.kind === "boss" && this.twinBoss) this.runStats.twinBosses = (this.runStats.twinBosses || 0) + 1;
    else if (["combat", "elite"].includes(this.room.kind)) this.runStats.xpRooms = (this.runStats.xpRooms || 0) + 1;
    this.runStats.rooms = Math.max(this.runStats.rooms, this.roomIdx + 1);
    // a boss always drops a 梦境矿场 shovel: it lands with a light beam; walk over it to pick it up
    // (it is counted at the settlement either way)
    if (this.room.kind === "boss") this.dropShovel();
    if (this.room.kind === "boss" && this.twinBoss) this.dropShovel(true);
    if(this.room.kind==="boss" && this.stage)this.onUi("wonRoom");
    // a boss sometimes leaves a 梦境裂隙: a 90-second dig (solo only)
    if (this.room.kind === "boss" && this.mode === "solo" && !this.petTrial && !this.opt.noRift && Math.random() < RIFT_CHANCE) {
      this.banner = { text: "梦境裂隙出现！", sub: "限时挖宝的机会", t: 2 };
      this.vfx("arcane/portal", this.map.center.x, this.map.center.y + 8, { layer: "back", life: 3 });
      this.after(1.8, () => this.onUi("rift"));
      if (!this.endless) return;
    }
    if (this.room.kind === "boss" && !this.endless) {
      // after the shovel lands, a portal opens; stepping in ends the run
      this.after(1.8, () => {
        const c = this.map.center;
        this.phase = "portal";
        this.portal = { x: c.x, y: c.y - 14, t: 0, victory: true };
        this.vfx("arcane/portal", this.portal.x, this.portal.y + 8, { layer: "back" });
        this.banner = { text: "传送门已开启", sub: "拾取铲子后进入传送门结算", t: 2 };
      });
      return;
    }
    const rewardPlayers=this.players.filter(p=>!p.dead);
    if(this.endless&&rewardPlayers.length&&rewardPlayers.every(p=>this.cardPool(p).length===0)){
      this.chest=null;this.openPortal();
      for(const q of this.pickups)if(q.kind==='coin')q.magnet=true;
      return;
    }
    this.banner = { text: "清场完成！", sub: "打开补给箱选择技能卡", t: 2 };
    if (this.room.challenge && !this.room.failed) {
      // a challenge pays a second pick (SR or better), chained after the first like a start card
      for (const p of rewardPlayers) p.startCards = (p.startCards || 0) + 1;
      this.runStats.challenges = (this.runStats.challenges || 0) + 1;
      this.banner = { text: "挑战成功！", sub: "打开补给箱，额外再选一次卡", t: 2.4 };
    }
    const c = this.map.center;
    this.chest = { x: c.x, y: c.y + 38, opened: false };
    this.vfx("pickups/loot-beam", c.x, c.y + 44, { layer: "back", life: 2.5, opts: { item: false } });
    // vacuum coins
    for (const q of this.pickups) if (q.kind === "coin") q.magnet = true;
  }
  /** boss reward for 梦境矿场: 金 10% / 银 35% / 铜 55%, dropped at the centre with a beam in its colour */
  dropShovel(second = false) {
    if (!second && this.shovelRoom === this.roomIdx) return;
    this.shovelRoom = this.roomIdx;
    const r = Math.random(), kind = r < 0.1 ? "au" : r < 0.45 ? "ag" : "cu";
    const c = this.map.center, col = { cu: "#ff9a4a", ag: "#d8e4ff", au: "#ffd84a" }[kind];
    this.runStats.shovel = kind;
    (this.runStats.shovels ||= []).push(kind);
    // 双首领's second shovel goes straight into the settlement (one shovel stands on the ground)
    if (second) return this.after(0.6, () => this.text(c.x - 46, c.y - 38, "双首领 · " + { cu: "铜铲", ag: "银铲", au: "金铲" }[kind] + " +1", col, 1.2, 1.6));
    this.shovelItem = { kind, x: c.x + 46, y: c.y + 2, t: 0, col };
    // drawShovelDrop renders the pillar and shovel without the sword baked into loot-beam.
    this.text(this.shovelItem.x, this.shovelItem.y - 40, { cu: "铜铲", ag: "银铲", au: "金铲" }[kind] + "掉落！", col, 1.2, 1.4);
  }
  openChest(p) {
    if (!this.chest || this.chest.opened) return;
    this.chest.opened = true;
    this.vfx("pickups/chest-open", this.chest.x, this.chest.y + 10, {});
    this.sound("pickup");
    for (const q of this.players) this.offerCards(q, 3, this.room?.nest ? "SR" : null); // 精英巢穴: SR and up
    if (this.phase === "clear") this.phase = "cards";
    if (this.phase === "cards" && !Object.keys(this.cardOffers).length) this.openPortal();
  }
  cardPool(p) {
    const meta = { cards: (p.kit && p.kit.cards) || [] };
    // ready 觉醒卡 ride along (weight 0: offerCards puts one first; counted so an "empty" pool still opens the chest)
    return [...CARDS, ...fusionCards(p.cid), ...EVOLUTIONS.filter((ev) => evoReady(p.cards, ev))].filter((c) => {
      if ((p.cards[c.id] || 0) >= c.max) return false;
      if (c.curse && !this.curses.length) return false; // 诅咒 cards only while cursed
      if (c.locked) {
        if (c.tag === "混搭" && c.kind === "skill") return meta.cards.includes("links");
        return meta.cards.includes(c.id);
      }
      return true;
    });
  }
  shopAvailable(p, item) {
    // Shop slots remain stable for network price snapshots; hide the depleted
    // machine per player without taking remaining cards away from teammates.
    return item.id !== "gacha" || this.cardPool(p).length > 0;
  }
  /** 事件房：玩家做出选择（host） */
  resolveEvent(pid, k) {
    const p = this.player(pid), ev = this.room && EVENTS[this.room.event], opt = ev && ev.options[k];
    if (!p || !opt || this.eventDone) return;
    this.eventDone = true;
    const msg = opt.apply(this, p);
    if (msg) this.text(p.x, p.y - 60, msg, "#ffe14a", 1.6);
    if (this.npc) {
      this.npc.open = false;
      this.npc.done = true;
      this.text(this.npc.x, this.npc.y - 70, NPCS[this.npc.id].bye, "#e8dcff", 1, 1.6);
    }
    this.runStats.events = (this.runStats.events || 0) + 1;
    this.sound("card");
    this.onUi("hud");
    // a card offer from the event: the portal opens once it is picked
    if (this.cardOffers[p.id]) this.phase = "cards";
    else this.openPortal();
  }
  /** 骰子狐: roll the die for a bet on odd (true) or even, staking a share of the coins (30%~80%, 10% steps);
   *  the dialog animates it, then calls settleDice */
  rollDice(pid, odd, ratio = 0.5) {
    const p = this.player(pid), nv = this.npc, ev = this.room && EVENTS[this.room.event];
    if (!p || !nv || !ev?.dice || (nv.rounds || 0) >= ev.dice.rounds || p.coins <= 0 || nv.roll) return null;
    const share = Math.min(0.8, Math.max(0.3, Math.round((+ratio || 0.5) * 10) / 10));
    const face = 1 + Math.floor(Math.random() * 6);
    nv.rounds = (nv.rounds || 0) + 1;
    nv.roll = { face, odd, win: (face % 2 === 1) === odd, stake: Math.max(1, Math.round(p.coins * share)), share };
    return nv.roll;
  }
  settleDice(pid) {
    const p = this.player(pid), nv = this.npc, r = nv && nv.roll;
    if (!p || !r) return;
    nv.roll = null;
    p.coins = Math.max(0, r.win ? p.coins + r.stake : p.coins - r.stake);
    this.text(p.x, p.y - 60, `${r.win ? "+" : "-"}${r.stake} 金币`, r.win ? "#ffe14a" : "#ff8080", 1.4);
    this.sound(r.win ? "coin" : "hurt");
    if (nv.rounds === 1) this.runStats.events = (this.runStats.events || 0) + 1;
    this.onUi("hud");
  }
  /** 奇遇商人: whether this player may still buy `id` here (two purchases a room, each kind once) */
  merchantCheck(id) {
    const nv = this.npc, ev = this.room && EVENTS[this.room.event], shop = ev?.shop;
    if (!nv || !shop || this.eventDone) return { ok: false, reason: "商人已经走了" };
    const bought = nv.bought || [];
    if (!shop.goods.some((g) => g.id === id)) return { ok: false, reason: "没有这件商品" };
    if (bought.includes(id)) return { ok: false, reason: "这件已经买过了" };
    if (bought.length >= shop.buys) return { ok: false, reason: `每次只能买 ${shop.buys} 样` };
    return { ok: true };
  }
  /** a purchase went through (paid from the account by the caller): record it, float the result */
  merchantBought(pid, id) {
    const p = this.player(pid), nv = this.npc, ev = this.room && EVENTS[this.room.event], good = ev?.shop?.goods.find((g) => g.id === id);
    if (!p || !nv || !good) return;
    (nv.bought ||= []).push(id);
    if (nv.bought.length === 1) this.runStats.events = (this.runStats.events || 0) + 1;
    this.text(p.x, p.y - 60, `获得 ${good.name}`, "#ffe14a", 1.4);
    this.sound("coin");
    this.onUi("hud");
  }
  /** 老虎机: pay and spin three reels (host); the dialog animates them, then calls settleSlot */
  spinSlot(pid) {
    const p = this.player(pid), nv = this.npc, ev = this.room && EVENTS[this.room.event], sl = ev?.slot;
    if (!p || !nv || !sl || (nv.spins || 0) >= sl.spins || p.coins < sl.cost || nv.spin) return null;
    const r = nv.forceReels ? { reels: [...nv.forceReels], pay: slotPayout(nv.forceReels) } : drawSlotOutcome();
    p.coins -= sl.cost;
    nv.spins = (nv.spins || 0) + 1;
    nv.spin = r;
    this.onUi("hud");
    return nv.spin;
  }
  settleSlot(pid, expected) {
    const p = this.player(pid), nv = this.npc, r = nv && nv.spin;
    if (!p || !r || (expected && r !== expected)) return;
    nv.spin = null;
    const q = r.pay;
    if (q.coins) p.coins = Math.max(0, p.coins + q.coins);
    if (q.heal) p.hp = Math.min(p.maxHp, p.hp + q.heal);
    if (q.maxHp) (p.maxHp += q.maxHp), (p.hp = p.maxHp);
    if (q.hurt) p.hp = Math.max(1, p.hp - q.hurt);
    if (q.curse) this.addCurse() || (this.curseHp = (this.curseHp || 1) * 1.1); // 三连骷髅: a random curse (all 5 carried: enemies +10%)
    if (q.card && (!nv.cardWin || q.card === "SSR")) nv.cardWin = q.card;
    this.text(p.x, p.y - 60, q.kind === "miss" ? "落空" : q.coins ? `${q.coins > 0 ? "+" : ""}${q.coins} 金币` : q.kind === "curse" ? "诅咒" : "中奖！", q.kind === "curse" || q.kind === "miss" ? "#ff8080" : "#ffe14a", 1.4);
    this.sound(q.kind === "jackpot" || q.kind === "win" ? "card" : "hurt");
    if (nv.spins === 1) this.runStats.events = (this.runStats.events || 0) + 1;
    this.onUi("hud");
  }
  /** the event dialog closed without a final choice (骰子狐's 离开): the way on opens, the visitor stays until its rounds run out */
  closeEvent() {
    const nv = this.npc, ev = this.room && EVENTS[this.room.event];
    if (!nv || this.eventDone) return;
    nv.open = false;
    if ((ev?.dice && (nv.rounds || 0) >= ev.dice.rounds) || (ev?.shop && (nv.bought || []).length >= ev.shop.buys) || (ev?.slot && (nv.spins || 0) >= ev.slot.spins) || (ev?.pact && (nv.deals || []).length >= ev.pact.max) || (ev?.chest && nv.chest)) {
      this.eventDone = true;
      nv.done = true;
      if (nv.chest?.fate !== "mimic") this.text(nv.x, nv.y - 70, NPCS[nv.id].bye, "#e8dcff", 1, 1.6);
    }
    // 诅咒宝箱 · 宝箱怪: the fight starts as the dialog closes
    if (nv.chest?.fate === "mimic") return void this.startMimic(nv);
    // 老虎机: a card won on the reels is offered now (the way on opens after the pick)
    if (nv.cardWin) {
      const p = this.players[0], fl = nv.cardWin;
      nv.cardWin = null;
      this.offerCards(p, 3, fl);
      if (this.cardOffers[p.id]) return void (this.phase = "cards");
    }
    if (this.phase === "event") this.openPortal();
  }
  /** roll 3 card offers for a player (host) */
  offerCards(p, n = 3, rarityFloor = null) {
    if (this.pact.cards) n = Math.min(n, 2); // 噩梦契约·卡池封锁
    const pool = this.cardPool(p);
    if (!pool.length) {
      delete this.cardOffers[p.id];
      p.startCards = 0;
      if (p.local) this.onUi("cardsClosed");
      return false;
    }
    const out = [];
    const rr = rng((Math.random() * 1e9) | 0);
    // a completed recipe is always the first card of the next offer
    const evos = pool.filter((c) => c.r === "UR");
    for (const c of evos) pool.splice(pool.indexOf(c), 1);
    if (evos.length) out.push(rr.pick(evos));
    while (out.length < n && pool.length) {
      let c = rr.weighted(pool, (c) => RARITY[c.r].w * (c.tag === "混搭" ? 1.6 : 1));
      if (rarityFloor && out.length === 0 && !evos.length) {
        const ssr = rarityFloor === "SSR" ? pool.filter((q) => q.r === "SSR") : [];
        const hi = ssr.length ? ssr : pool.filter((q) => q.r === "SR" || q.r === "SSR");
        if (hi.length) c = rr.pick(hi);
      }
      out.push(c);
      pool.splice(pool.indexOf(c), 1);
    }
    this.cardOffers[p.id] = out.map((c) => c.id);
    this.emit({ t: "cards", pid: p.id, ids: this.cardOffers[p.id] });
    this.onUi("cards", p.id);
  }
  pickCard(pid, cardId) {
    const p = this.player(pid);
    if (!p || !this.cardOffers[pid] || !this.cardOffers[pid].includes(cardId)) return;
    delete this.cardOffers[pid];
    if (p.local) this.onUi("cardsClosed");
    applyCard(this, p, cardId);
    // a recipe just completed: say so (the evolution comes with the next offer)
    for (const ev of EVOLUTIONS) if (evoReady(p.cards, ev) && !(p.evoHint ||= {})[ev.id]) {
      p.evoHint[ev.id] = 1;
      this.after(0.5, () => this.text(p.x, p.y - 78, `觉醒就绪 · ${ev.name}`, "#ff8ae6", 1.3, 1.8));
    }
    if (p.startCards > 0) (p.startCards--, this.after(0.4, () => this.offerCards(p, 3, "SR")));
    this.sound("card");
    this.vfx("pickups/collect-burst", p.x, p.y - 10, { palette: ELEM[CHARS[p.cid].elem].ramp });
    if (this.phase === "cards" && Object.keys(this.cardOffers).length === 0) this.openPortal();
    this.onUi("hud");
  }
  openPortal() {
    if (this.room.kind === "shop") {
      this.phase = "shop";
      return;
    }
    this.phase = "portal";
    const c = this.map.center;
    // a fork on the route: one portal per way on, each in its room's colour
    if (this.routeNext().length > 1) {
      this.openForkPortals(c.x, c.y - 14);
      this.banner = { text: "选择一扇传送门", sub: "颜色不同，通往的房间也不同", t: 2.4 };
      return;
    }
    // portal above, the (opened) chest below, so they never overlap
    this.portal = { x: c.x, y: c.y - 14, t: 0 };
    this.vfx("arcane/portal", this.portal.x, this.portal.y + 8, { layer: "back" });
    this.banner = { text: "传送门已开启", sub: "所有存活角色进入传送门前往下一层", t: 2 };
  }
  buy(p, item) {
    if (!this.shopAvailable(p, item) || (item.id === "gacha" && this.cardOffers[p.id]?.length)) return;
    if (p.coins < item.price) {
      this.text(p.x, p.y - 64, "金币不足", "#ff8080");
      return;
    }
    p.coins -= item.price;
    this.sound("coin");
    if (item.id === "gacha") {
      item.price += 15;
      this.vfx("ui/confetti", item.x, item.y - 10, { life: 1.2 });
      this.offerCards(p, 1, Math.random() < 0.35 ? "SR" : null);
    } else if (item.id === "heal") {
      p.hp = Math.min(p.maxHp, p.hp + 3);
      this.vfx("holy/heal-aoe", p.x, p.y, { opts: { reach: 34 }, speed2: 1.6 });
      this.sound("heal");
    } else if (item.id === "maxshield") {
      p.maxShield++;
      p.shield = p.maxShield;
      item.price += 15;
    } else if (item.id === "cube") {
      this.applyItem(p, "cube");
      item.price += 10;
    }
    this.onUi("hud");
  }

  // ------------------------------------------------------------ players
  updatePlayer(p, dt) {
    // The portal choice is final once everyone is inside. Freeze the actor during the fade.
    if(this.leaving){p.moving=false;return;}
    if (this.host && p.input.mount) { toggleMount(this, p); p.input.mount = false; }
    p.animT += dt;
    for (const k in p.buff) if (p.buff[k] > 0) p.buff[k] -= dt;
    p.invuln -= dt;
    if (p.worldEntryGuard > 0) p.worldEntryGuard = Math.max(0, p.worldEntryGuard - dt);
    p.hurtT -= dt;
    p.recoil = Math.max(0, p.recoil - dt * 30);
    p.dodgeCrit -= dt;
    if (p.barrier > 0) {
      p.barrier -= dt;
      if (p.barrier <= 0) this.host && this.barrierBurst(p);
    }
    if (p.dead) return;
    if (p.downed) {
      p.moving = false;
      return;
    }
    releaseEmptyBlink(this,p);
    if(p.pet?.blinkT>0&&p.mounted){p.moving=false;p.atkCd-=dt;p.skillCd-=dt;p.dashCd-=dt;p.castT-=dt;p.input.skill=p.input.ult=p.input.dash=false;return;}
    const flying=flyingMount(p);
    if(flying){p.buff.burn=0;p.buff.poison=0;p.poisonT=p.lavaT=p.burnTick=0;}
    const inp = p.input;
    const c = CHARS[p.cid];
    // movement
    let spd = c.speed * p.st.speed;
    if (p.mounted) spd *= 1.25;
    if (p.kit && p.kit.eq.t_moe && p.hp * 2 <= p.maxHp) spd *= 1.15; // SSR 混合专家
    if (p.buff.speed > 0) spd *= 1.4;
    if (p.buff.berserk > 0) spd *= 1.25;
    if (p.buff.ultOn > 0 && p.cid === "grok") spd *= 1.4;
    if (p.buff.inkHaste > 0) spd *= 1.3;
    if (p.buff.slow > 0) spd *= 0.6;
    const onHz = !flying && mudAt(this.map, p.x, p.y), hz = this.hazardAt(p.x, p.y);
    if (onHz && hz === "mud") spd *= 0.55;
    if (onHz && hz === "ice") spd *= 1.12;
    if (onHz && hz === "sand") spd *= 0.55; // 流沙 (遗迹沙海)
    if (onHz && hz === "bog") spd *= 0.72; // 瘴沼 (幽影森林)
    if (!this.world && hz==="sand" && this.time%14>11) spd*=.8;
    if (this.world && p.regionSlow) spd *= p.regionSlow; // (沙暴 headwind)
    if (p.buff.breath > 0) spd *= 0.7;
    let mx = inp.mx || 0, my = inp.my || 0;
    const ml = Math.hypot(mx, my);
    if (ml > 1) (mx /= ml), (my /= ml);
    p.moving = ml > 0.1;
    if ((p.buff.speed > 0 || (p.buff.ultOn > 0 && p.cid === "grok")) && p.moving && Math.random() < 0.35) p.trail = (p.trail || []).concat([{ x: p.x, y: p.y, t: 0.22 }]).slice(-5);
    // online: remote players' positions come from their own client (client-authoritative movement).
    // The host only counts their dash timer down (invulnerability) and never moves them itself,
    // otherwise the dash is applied twice and the client gets yanked back.
    const remote = this.mode === "host" && !p.local;
    if (remote) {
      if (p.dashT > 0) p.dashT -= dt;
    } else if (p.dashT > 0) {
      p.dashT -= dt;
      moveCircle(this.map, p, p.dashDx * BAL.dashSpeed * dt, p.dashDy * BAL.dashSpeed * dt, flying, flying);
      if (Math.random() < 0.6) p.trail = (p.trail || []).concat([{ x: p.x, y: p.y, t: 0.25 }]).slice(-6);
    } else if (hz === "ice" && !flying) {
      // ice: momentum carries you (accelerate / brake slowly while standing on it)
      const k = onHz ? 1 - Math.exp(-3 * dt) : 1;
      p.ivx = (p.ivx || 0) + (mx * spd - (p.ivx || 0)) * k;
      p.ivy = (p.ivy || 0) + (my * spd - (p.ivy || 0)) * k;
      moveCircle(this.map, p, p.ivx * dt, p.ivy * dt);
    } else {if(flying)p.ivx=p.ivy=0;moveCircle(this.map, p, mx * spd * dt, my * spd * dt, flying, flying);}
    // 气流 (云巅浮庭): a wind lane carries you along its arrow; 沙暴 / 阵风 push everyone a little (world.js sets p.push)
    if ((this.world || hz==="wind") && !remote && !(p.dashT > 0)) {
      let wx = p.push ? p.push[0] : 0, wy = p.push ? p.push[1] : 0;
      if (onHz && hz === "wind") { const [ax, ay] = this.world ? windAt(this.map,p.x,p.y) : [1,0]; (wx += ax * 75), (wy += ay * 75); }
      if (wx || wy) moveCircle(this.map, p, wx * dt, wy * dt, flying, flying);
    }
    if (remote) p.moving = ml > 0.1;
    if (p.trail) for (const q of p.trail) q.t -= dt;
    if (!this.host && !p.local) return;
    if (!this.host) return; // clients only predict movement

    // shield regen
    p.lastHit += dt;
    if (p.lastHit > BAL.shieldDelay && p.shield < p.maxShield) {
      p.shieldT += (this.room && this.room.noShield) || this.pact.noshield ? 0 : dt * p.st.shieldRegen;
      if (p.shieldT >= BAL.shieldTick) (p.shieldT = 0), p.shield++;
    }
    // 流沙: stand in it too long and it swallows you a little; 瘴沼: the bog's fumes poison
    if (hz === "sand" && onHz && !p.moving) {
      p.sinkT = (p.sinkT || 0) + dt;
      if (p.sinkT > 1.6) (p.sinkT = 0.6), this.hurt(p, 1, { groundHazard: true }) && this.text(p.x, p.y - 50, "下陷", "#e0b860", 0.9);
    } else p.sinkT = Math.max(0, (p.sinkT || 0) - dt * 2);
    if (hz === "bog" && onHz) {
      p.bogT = (p.bogT || 0) + dt;
      p.buff.poison = 0.3;
      if (p.bogT > 1.5) (p.bogT = 0), this.hurt(p, 1, { groundHazard: true }) && this.text(p.x, p.y - 50, "中毒", "#8ae06a", 0.9);
    } else p.bogT = Math.min(p.bogT || 0, 0.8);
    // lava floor
    if (hz === "lava" && onHz) {
      p.lavaT = (p.lavaT || 0) + dt;
      if (p.lavaT > 1) {
        p.lavaT = 0;
        if (this.hurt(p, 1, {groundHazard:true})) this.text(p.x, p.y - 50, "灼烧", "#ff8a3a", 0.9);
      }
    } else p.lavaT = Math.min(p.lavaT || 0, 0.6);
    // status damage
    if (p.buff.burn > 0) {
      p.burnTick = (p.burnTick || 0) + dt;
      if (p.burnTick > 1) (p.burnTick = 0), (p.invuln = 0), this.hurt(p, 1, {});
    } else p.burnTick = 0;

    // dash
    p.dashCd -= dt;
    if (inp.dash && p.dashCd <= 0) {
      inp.dash = false;
      let dx = mx, dy = my;
      if (!p.moving) (dx = Math.cos(p.face)), (dy = Math.sin(p.face));
      const l = Math.hypot(dx, dy) || 1;
      p.dashDx = dx / l;
      p.dashDy = dy / l;
      p.dashT = BAL.dashTime;
      p.invuln = Math.max(p.invuln, BAL.dashInvuln + (p.tfx?.pd || 0));
      p.dashCd = BAL.dashCd * (1 - (p.tfx?.dash || 0)) * (this.curses.includes("heavy") ? 1.4 : 1); // 称号·幻影舞者 / 诅咒·沉重
      if ((p.pdCd || 0) <= this.time) (p.pdWin = this.time + BAL.dashInvuln + (p.tfx?.pd || 0)), (p.pdDone = false);
      if (p.cards.dodge_crit) p.dodgeCrit = 2.5;
      if (p.cards.ev_phantom) {
        // 觉醒·残影闪击: shorter dodge cooldown; the spot left behind bursts a moment later
        p.dashCd *= 0.7;
        const gx = p.x, gy = p.y, dmg = CHARS[p.cid].atk.dmg * 4;
        this.vfx("pickups/collect-burst", gx, gy - 10, { palette: ELEM[CHARS[p.cid].elem].ramp });
        if (this.host) this.after(0.4, () => this.explodeAt(gx, gy - 8, 56, 0, dmg, p));
      }
      this.sound("dash");
    }
    inp.dash = false;

    // targeting
    p.target = this.findTarget(p);
    let aim = null;
    if (inp.aim != null) aim = inp.aim;
    else if (p.target) aim = angTo(p.x, p.y - 18, p.target.x, p.target.y - (p.target.r || 12));
    if (aim != null && (inp.atk || p.castT > 0)) p.face = aim;
    else if (p.moving) p.face = Math.atan2(my, mx);
    else if (aim != null && p.target) p.face = aim;
    p.castT -= dt;

    // attack
    p.atkCd -= dt;
    // next to an event visitor the attack button talks instead of shooting
    if (inp.atk && !(p.nearNpc && this.npc && !this.eventDone) && !(this.world && p.nearStation)) { // (梦境大陆: next to a station the attack talks)
      p.idleFire = 0;
      if (p.cid === "grok") p.rampT = Math.min(2, p.rampT + dt);
      if (p.atkCd <= 0) {
        const a = aim ?? p.face;
        fireAttack(this, p, a, inp.aim == null ? p.target : null);
        p.recoil = 2;
        p.castT = 0.25;
        if(p.cid==="qwen"&&!p.moving&&!p.mounted){p.animT=0;p.castT=.375;}
        let rate = c.atk.rate * p.st.rate;
        if (p.buff.rage > 0) rate *= 1.6;
        if (p.buff.berserk > 0) rate *= 1.4;
        if (p.cid === "grok") rate *= 1 + c.atk.ramp * (p.rampT / 2) * (p.buff.ultOn > 0 ? 1 : 1);
        if (p.cid === "grok" && p.buff.ultOn > 0) rate *= 1.6;
        p.atkCd = p.mounted&&p.pet?.id==='dragon'?DRAGON_FIREBALL.interval:1/rate;
      }
    } else {
      p.idleFire += dt;
      if (p.idleFire > 0.5) p.rampT = 0;
    }
    // skill
    p.skillCd -= dt;
    if (inp.skill) {
      inp.skill = false;
      if (p.skillCd <= 0) {
        const a = inp.castAim?.skill ?? aim ?? p.face;
        castSkill(this, p, p.cid, a, inp.castAim?.skill != null ? null : p.target, 1);
        for (const l of p.links) castSkill(this, p, l, a, p.target, 0.7);
        if (p.cards.echo && Math.random() < 0.35) this.after(0.45, () => castSkill(this, p, p.cid, p.face, p.target, 1));
        p.skillCd = CHARS[p.cid].skill.cd * p.st.cd;
        // Fixed percentage points per manual cast, never multiplied by ult-gain stats.
        // Echo/linked casts above share this activation and do not grant it again.
        p.ult = Math.min(1, p.ult + p.growth.skillCharge + (p.cards.ev_perpetual ? 0.1 : 0)); // 觉醒·永动机 +10%
        p.castT = 0.4;
        this.sound("skill");
      }
    }
    if (inp.ult) {
      inp.ult = false;
      if (p.ult >= 1 && (mountedUltBlocked(this,p)||(p.cid==="qwen"&&!p.mounted&&!canDive(this,p)))) {
        // 灵狐骑乘大招: nothing to cut in range — keep the charge, say why (at most once a second)
        if (!(this.time < (p.ultNoFoeT || 0))) (p.ultNoFoeT = this.time + 1), this.text(p.x, p.y - 46, "范围内没有敌人", "#ffe69a", 1, 0.8);
      } else if (p.ult >= 1) {
        const a = inp.castAim?.ult ?? aim ?? p.face;
        p.ult = 0;
        castUlt(this, p, a, inp.castAim?.ult != null ? null : p.target);
        if (p.cards.second_ult) p.ult = 0.4;
        p.castT = 0.5;
        this.sound("ult");
        this.shake = Math.max(this.shake, 6);
      }
    }
    // hazards
    if(!flying)touchPuddles(this,p,dt);
    // boss shovel on the ground
    const si = this.shovelItem;
    if (si && !si.got && dist(p.x, p.y, si.x, si.y) < 26) {
      si.got = true;
      this.sound("pickup");
      this.vfx("pickups/collect-burst", si.x, si.y - 10, {});
      this.text(si.x, si.y - 40, "获得" + { cu: "铜铲", ag: "银铲", au: "金铲" }[si.kind] + "（梦境矿场）", si.col, 1.1, 1.4);
    }
    // chest & shop interaction
    if (this.chest && !this.chest.opened && dist(p.x, p.y, this.chest.x, this.chest.y) < 30) this.openChest(p);
    // event visitor: press attack next to it to talk (once per room)
    const nv = this.npc;
    if (nv && !this.eventDone && p.local) {
      const near = dist(p.x, p.y, nv.x, nv.y + 6) < 34;
      p.nearNpc = near;
      if (near && inp.atk && !p.talkLock && !nv.open) {
        nv.open = true;
        nv.talked = true;
        p.face = angTo(p.x, p.y, nv.x, nv.y);
        this.onUi("event");
      }
      p.talkLock = !!inp.atk;
    }
    if (this.shop && this.room.kind === "shop") {
      for (const it of this.shop) {
        if (!this.shopAvailable(p, it)) continue;
        const near = dist(p.x, p.y, it.x, it.y + 16) < 26;
        if (near && inp.atk && !p.buyLock) {
          p.buyLock = true;
          this.buy(p, it);
        }
        if (near) p.nearShop = it;
      }
      if (!inp.atk) p.buyLock = false;
    }
  }

  updateZones(dt0) {
    for (let i = this.zones.length - 1; i >= 0; i--) {
      const z = this.zones[i], dt = this.witchT > 0 && z.side === "e" ? dt0 * 0.3 : dt0;
      z.t += dt;
      z.life -= dt;
      if (z.update && this.host) z.update(z, dt);
      if (z.kind === "poison" && this.host) {
        z.tick += dt;
        if (z.tick > 1) {
          z.tick = 0;
          puddleEnemyTick(this,z);
        }
      }
      if (z.life <= 0) {
        z.gone=true;
        if (z.onEnd && this.host) z.onEnd(z);
        if (z.fxh) z.fxh.stop();
        this.zones.splice(i, 1);
      }
    }
  }

  updatePickups(dt) {
    for (let i = this.pickups.length - 1; i >= 0; i--) {
      const q = this.pickups[i];
      q.t += dt;
      q.life -= dt;
      if (q.vz || q.z > 0) {
        q.z += q.vz * dt;
        q.vz -= 400 * dt;
        if (q.z <= 0) (q.z = 0), (q.vz = Math.abs(q.vz) > 40 ? -q.vz * 0.35 : 0);
      }
      if (q.vx || q.vy) {
        moveCircle(this.map, Object.assign(q, { r: 4 }), q.vx * dt, q.vy * dt, true);
        q.vx *= 0.9;
        q.vy *= 0.9;
        if (Math.abs(q.vx) < 1) q.vx = 0;
        if (Math.abs(q.vy) < 1) q.vy = 0;
      }
      if (!this.host) continue;
      const ps = this.alivePlayers();
      let best = null, bd = 1e9;
      for (const p of ps) {
        const d = dist(p.x, p.y, q.x, q.y);
        if (d < bd) (bd = d), (best = p);
      }
      if (!best) continue;
      if (q.kind === "coin") {
        const mag = (best.cards.coin_up ? 110 : 76) * (best.st.mag || 1) + (q.magnet ? 2000 : 0);
        if (bd < mag && q.t > 0.4) {
          const a = angTo(q.x, q.y, best.x, best.y - 10);
          q.x += Math.cos(a) * 320 * dt;
          q.y += Math.sin(a) * 320 * dt;
        }
        if (bd < 16 && q.t > 0.3) {
          const ck = best.st.coin * (this.pact.poor ? 0.5 : this.opt.changes?.coins || 1) * (this.curses.includes("greed") ? 0.65 : 1), v = Math.random() < (ck % 1) ? Math.ceil(ck) : Math.floor(ck); // 噩梦契约·贫瘠噩梦
          best.coins += v;
          this.runStats.coins += v;
          this.sound("coin", 0.05);
          this.pickups.splice(i, 1);
          this.emit({ t: "pick", id: q.id });
          continue;
        }
      } else if (q.kind === "item" || q.kind === "orb") {
        if (bd < 20 && q.t > 0.3) {
          if (q.kind === "orb") {
            if (best.hp < best.maxHp) (best.hp = Math.min(best.maxHp, best.hp + 2)), this.text(best.x, best.y - 62, "+2", "#ff7aa0");
            else (best.shield = Math.min(best.maxShield, best.shield + 2)), this.text(best.x, best.y - 62, "护盾+2", "#a8c8ff");
            this.vfx("holy/heal-aoe", best.x, best.y, {palette: ELEM.bubble.ramp, opts: { reach: 34 }, speed2: 1.6 });
            this.sound("heal");
            const owner = this.player(q.owner);
            if (owner) owner.orbs--;
          } else this.applyItem(best, q.item);
          this.pickups.splice(i, 1);
          this.emit({ t: "pick", id: q.id });
          continue;
        }
      }
      if (q.life <= 0) this.pickups.splice(i, 1);
    }
  }
  applyItem(p, item) {
    const it = ITEMS[item];
    this.text(p.x, p.y - 70, it.name, it.color, 1.15, 1.1);
    this.sound("pickup");
    this.vfx("pickups/collect-burst", p.x, p.y - 12, {});
    switch (item) {
      case "cube": {
        const before=cubeHealth(p.cubes,this.endless);p.cubes++;
        const gain=cubeHealth(p.cubes,this.endless)-before;p.maxHp+=gain;p.hp+=gain;
        break;
      }
      case "speed":
        p.buff.speed = 6;
        
        break;
      case "rage":
        p.buff.rage = 6;
        break;
      case "shield":
        p.shield = p.maxShield;
        this.vfx("holy/divine-shield", p.x, p.y, { follow: p, life: 1.2, palette: ["#06101e", "#10284a", "#20508a", "#4a90d0", "#8ac8ff", "#c0e4ff", "#eef8ff", "#ffffff"] });
        break;
      case "heal":
        p.hp = Math.min(p.maxHp, p.hp + 2);
        this.vfx("holy/heal-aoe", p.x, p.y, { opts: { reach: 34 }, speed2: 1.6 });
        break;
      case "star":
        p.buff.star = 5;
        break;
      case "freeze":
        this.vfx("ice/frost-nova", p.x, p.y, { speed2: 1.6 });
        for (const e of this.enemiesNear(p.x, p.y, 170)) (e.freezeT = e.boss ? 0.8 : 2.5);
        break;
      case "infuse": {
        const own = CHARS[p.cid].elem;
        p.buff.infuse = 12;
        p.infuseElem = R.pick(Object.keys(ELEM).filter((k) => k !== own));
        this.text(p.x, p.y - 84, `灌注·${ELEM[p.infuseElem].name}`, ELEM[p.infuseElem].glow, 1);
        break;
      }
    }
    this.onUi("hud");
  }
}

/** apply a skill card's effect */
/** 噩梦契约 terms, clamped to each term's ranks (solo PVE only: PVP and online rooms play without) */
function cleanPact(pact) {
  const out = {};
  if (pact && typeof pact === "object") for (const q of PACTS) { const v = Math.min(q.max, Math.max(0, pact[q.id] | 0)); if (v) out[q.id] = v; }
  return out;
}
export function applyCard(g, p, id) {
  p.cards[id] = (p.cards[id] || 0) + 1;
  const s = p.st;
  switch (id) {
    case "atk_up": s.dmg *= 1.18; break;
    case "rate_up": s.rate *= 1.16; break;
    case "hp_up": p.maxHp += 2; p.hp += 2; break;
    case "shield_up": p.maxShield += 2; p.shield += 2; break;
    case "speed_up": s.speed *= 1.12; break;
    case "range_up": s.range *= 1.18; s.bspd *= 1.2; break;
    case "big_bullet": s.size *= 1.35; s.dmg *= 1.12; break;
    case "coin_up": s.coin *= 1.35; break;
    case "multishot": s.multi++; break;
    case "pierce": s.pierce++; break;
    case "bounce": s.bounce++; break;
    case "crit": s.crit += 0.12; break;
    case "cd_down": s.cd *= 0.8; break;
    case "ult_charge": s.ultG *= 1.3; break;
    case "vamp": s.vamp++; break;
    // 血契与诅咒
    case "curse_res": p.maxShield += g.curses.length; p.shield += g.curses.length; break;
    case "purify": if (g.curses.length) g.removeCurse(g.curses.at(-1)); p.hp = Math.min(p.maxHp, p.hp + 2); break;
    // 觉醒卡
    case "ev_storm": s.multi += 2; s.pierce += 2; break;
    case "ev_grad": s.critX = (s.critX || 0) + 1; break;
    case "ev_chain": s.bounce += 3; s.range *= 1.25; break;
    case "ev_perpetual": s.cd *= 0.7; break;
    case "ev_undying": p.maxHp += 4; p.hp = p.maxHp; break;
    case "ev_midas": s.coin *= 1.5; break;
  }
  if (id.startsWith("fa_")) p.fusions.push(id.slice(3));
  if (id.startsWith("fs_")) p.links.push(id.slice(3));
}
