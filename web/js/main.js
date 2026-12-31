// Boot, the frame loop, and the app controller tying UI, game and network together.
import { VIEW_H, VIEW_W, setViewW, CHARS, REWARD, ELEM, RS, setRS, MAPS, MAP_ORDER, PVP_MODES, ENEMIES, PACTS, pactLevel, PACT_MILESTONES } from "./data.js";
import { loadAll, A } from "./assets.js";
import { loadFx, FxLayer } from "./fx.js";
import { Renderer } from "./render.js";
import { advance, stage, current, capacity, used, expanded, trialReward, completeTrialStage, trialProgress, trialAvailable, nextTrial, fullPact, open, condition } from "./campaign.js";
import { settleOnce } from "./save.js";
import { loadRun, closeRun, cleanReceipt } from "./runsave.js";
import { eligibleRegions } from "./world.js";
import { Game, applyCard } from "./game.js";
import { input, initInput, consume } from "./input.js";
import { initAudio, playMusic, sfx, setSound, setMusic } from "./audio.js";
import { trackExperienceTime, sessionExperience } from "./progression.js";
import { load, save, checkUnlocks, makeKit, mineState, grantCharacterXP } from "./save.js";
import { Dive } from "./mine.js";
import { progressQuests, questText } from "./minequests.js";
import { recordCodex, recordCurios, CURIOS } from "./codex.js";
import * as MUI from "./mineui.js";
import { SHOVELS } from "./minedata.js";
import * as UI from "./ui.js";
import { showLobby, showGacha } from "./lobby.js";
import { Net } from "./net.js";
import { initUpdater } from "./updater.js";
import { saveRun, restoreRun, canCheckpoint } from "./runsave.js";
import { grantTitle } from "./titles.js";
import { PETS, PET_EVOLVE, MINE_EGG_CHANCE, petExperience } from "./petdata.js";
import { grantPetXP, grantEggs, petState, findPet, addPool } from "./petsave.js";
import { dailyOf, applyBlessing, finishDaily } from "./daily.js";
import { showEvent } from "./routeui.js";
import { worldSaveNow, explored } from "./world.js";
import { WorldFrameGate } from "./worldwarmup.js";
import { warmMount, warmWorldPetFrames } from "./pets.js";

const canvas = document.getElementById("view");
const uiRoot = document.getElementById("ui");
let fx = null, renderer = null;
// A paused solo scene is painted once, then held until resume or canvas resize.
let frozenPaint = null, frozenDivePaint = null;
// Behind every non-game screen the main canvas is one solid colour. Keep
// that backing image until a battle/dive or a backing-store resize replaces it.
let lobbyPainted = false;
canvas.addEventListener("contextrestored", () => { lobbyPainted = false; frozenPaint = null; frozenDivePaint = null; });
// 192px heroes draw into 96 world px; 256px mounts occupy >=115.2 world px.
// A 2.25x world canvas preserves both native sheets without changing their on-screen size.
const WORLD_RS = 2.25;
let worldQuality = null;
function enterWorldQuality() {
  if (!worldQuality) worldQuality = {scale: RS, lite: !!fx.lite};
  if (RS !== WORLD_RS) { setRS(WORLD_RS); resize(); }
}
function leaveWorldQuality() {
  if (!worldQuality) return;
  const old = worldQuality; worldQuality = null;
  setRS(old.scale); fx.setLite(old.lite); resize();
}

function resize() {
  const W = innerWidth, H = innerHeight, aspect = W / H;
  const vw = Math.max(560, Math.min(820, Math.round((VIEW_H * aspect) / 2) * 2));
  const bw = Math.round(vw * RS), bh = Math.round(VIEW_H * RS);
  if (vw !== VIEW_W || !fx || canvas.width !== bw || canvas.height !== bh) {
    frozenPaint = null;
    frozenDivePaint = null;
    lobbyPainted = false;
    setViewW(vw);
    canvas.width = bw;
    canvas.height = bh;
    // A render-scale change leaves world pixels unchanged. Keep active warnings,
    // particle state and warm sprite caches instead of rebuilding them mid-fight.
    if (!fx || fx.w !== vw) {
      const lite = fx && fx.lite;
      fx = new FxLayer(vw, VIEW_H);
      if (lite) fx.setLite(true);
      if (renderer) {
        const old = renderer;
        renderer = new Renderer(canvas, fx);
        renderer.cam = old.cam;
      }
      if (app.game) app.game.fx = fx;
      if (app.dive) app.dive.fx = fx;
    }
  }
  const s = Math.min(W / vw, H / VIEW_H);
  // prefer integer scaling when it costs little space
  const si = Math.floor(s);
  const sc = si >= 2 && si / s > 0.9 ? si : s;
  canvas.style.width = Math.round(vw * sc) + "px";
  canvas.style.height = Math.round(VIEW_H * sc) + "px";
}

/** the solo mode picked in the lobby: { map, endless } (falls back to an unlocked map) */
export function playMode() {
  const m=load(), n=current(m);
  return {map:stage(n).map,stage:n, noRift:!open(m,"mine")||n===3&&m.story.high===2};
}
export function mapUnlocked(id) {
  return MAP_ORDER.includes(id) && load().story.high>=MAP_ORDER.indexOf(id)*10;
}
export const endlessUnlocked=()=>false;

export const app = {
  game: null,
  me: null,
  paused: false,
  cardOpen: false,
  net: null,
  hudT: 0,
  /** 实时进化: once a second, the carried pet's xp earned so far in this run; when it reaches the next stage it is
   *  saved at once and the pet evolves on the field (solo / host only — a client's pet evolves at the result) */
  petLiveXP() {
    const g = this.game, me = this.me;
    if (!g || !g.host || g.pvp || this.petTrial || this.ended || !me?.pet) return;
    const uid = me.kit.petUid || petState().equipped, p = uid && findPet(uid);
    if (!p || p.stage >= 3 || p.id !== me.pet.id) return;
    const total = petExperience({ seconds: this.progressSession?.seconds, rooms: g.runStats.xpRooms, bosses: g.runStats.xpBosses });
    const add = total - (this.petGranted || 0);
    if (add <= 0 || p.xp + add < PET_EVOLVE[p.stage + 1].xp) return;
    if(canCheckpoint(this)){
      const key=g.opt.replay?"replay":"main";
      (load().story.liveXP??={})[key]={seed:g.seed,uid,total};
    }
    grantPetXP(uid, add);
    this.petGranted = total;
    const np = findPet(uid);
    if (np.stage > me.pet.stage) g.evolvePetLive(me, np.stage);
  },
  startPetTrial(id) {
    if (!Object.hasOwn(PETS, id)) return;
    const m = load(); this.net = null;
    this.beginLoading({ mode: "solo", pvp: false, petTrial: id, seed: (Math.random() * 1e9) | 0, players: [{id:1,cid:m.sel,name:m.name,kit:{...makeKit(m.sel),pet:{id,stage:3}}}], myId:1, opt:{map:"grass",petTrial:true} });
  },

  startSolo(pm=playMode()) {
    const state=load();
    if(pm.world && !open(state,"world"))return UI.toast(condition("world"));
    if(pm.trial) {
      if(!trialAvailable(state,pm.map))return UI.toast("需先通关该场景主线");
      const step=pm.trialStep??nextTrial(state,pm.map);
      if(!Number.isInteger(step)||step<1||step>nextTrial(state,pm.map))return UI.toast("请先通关前一关噩梦试炼");
      state.story.trialEnabled=true;state.story.trialMap=pm.map;state.pact=fullPact();
      pm={trial:true,map:pm.map,trialStep:step,trialReplay:step<=trialProgress(state,pm.map),pact:fullPact()};
    }
    if(pm.stage) {
      if(pm.stage>current(state) || pm.stage<1 || !Number.isInteger(pm.stage))return;
      pm={stage:pm.stage,replay:pm.stage<=state.story.high,map:stage(pm.stage).map,noRift:!open(state,"mine")||pm.stage===3&&state.story.high===2};
      if(!pm.replay) {
        if(used(state.story.keep)>capacity(state))return import("./storyui.js").then(U=>U.showBuild(()=>this.startSolo(pm)));
        state.story.pending=false;
      }
    }

    const m = load();
    this.net = null;
    if (!m.tutorialSeen) {
      m.tutorialSeen = true;
      save();
      UI.clear(); // drop the lobby (and its white launch wipe) so the tutorial is visible
      return UI.showTutorial(() => this.startSolo(pm));
    }
    save();
    this.beginLoading({ mode: "solo", pvp: false, seed: (Math.random() * 1e9) | 0, players: [{ id: 1, cid: m.sel, name: m.name, kit: makeKit(m.sel) }], myId: 1, opt: pm });
  },
  /** two sliding doors shut over the screen (if they aren't shut already); resolves once closed */
  closeDoors() {
    let d = uiRoot.querySelector(".doors");
    if (d) return Promise.resolve(d);
    d = document.createElement("div");
    d.className = "doors";
    d.innerHTML = `<div class="dr l"><i class="dr-bolt"></i><i class="dr-bolt b"></i><i class="dr-half"></i></div><div class="dr r"><i class="dr-bolt"></i><i class="dr-bolt b"></i><i class="dr-half"></i></div><div class="dr-plate"><div class="el-t outline"></div><div class="el-s o1"></div><div class="ld-bar"><i></i></div><div class="el-tip o1"></div></div>`;
    uiRoot.appendChild(d);
    sfx("portal");
    requestAnimationFrame(() => requestAnimationFrame(() => d.classList.add("shut")));
    return new Promise((r) => setTimeout(() => (sfx("hit", 0.3), r(d)), 430));
  },
  /** shut the doors, build the run behind them, then slide them open */
  async beginLoading(cfg) {
    const c = CHARS[cfg.players.find((p) => p.id === cfg.myId)?.cid || "deepseek"];
    const o = cfg.opt || {};
    if(o.world && this.enteringWorld)return;
    const entry=o.world?(this.enteringWorld={}):null;
    const where = cfg.pvp ? "竞技场 · " + (PVP_MODES[o.pvpMode] || PVP_MODES.brawl).name : o.world ? "梦境大陆" : o.endless ? "无尽回廊" : (MAPS[o.map] || MAPS.grass).name;
    const d = await this.closeDoors();
    if(entry){entry.door=d;if(entry.cancelled){d.remove();return;}}
    d.querySelector(".el-t").textContent = where;
    d.querySelector(".el-s").textContent = `${c.short} · ${c.title}`;
    d.querySelector(".el-tip").textContent = TIPS[(Math.random() * TIPS.length) | 0];
    d.classList.add("info");
    const bar = d.querySelector(".ld-bar i");
    requestAnimationFrame(() => (bar.style.width = "45%"));
    await new Promise((r) => setTimeout(r, 120));
    if(entry?.cancelled)return;
    try {
      this.begin(cfg);
      // All first-use assets and a measured real-frame motion probe stay behind the door.
      if (o.world && this.game?.ws) {
        const g=this.game, me=this.me;
        const warm=this.worldWarmup={g,me,phase:"prepare",originalScale:RS,originalLite:!!fx.lite};
        this.lastWorldWarmup=null;
        const W=await import("./world.js"), atlas=await import("./worldatlas.js"), set=f=>bar.style.width=`${Math.round(45+f*55)}%`;
        await W.warmWorldGround(g.map, me, f=>set(f*.4),()=>entry.cancelled);
        if(entry.cancelled)return;
        await atlas.buildAtlas(g.map);
        if(entry.cancelled)return;
        set(.60);
        // Failed/slow network image decodes cannot trap the user. Frames are still measured afterwards.
        await Promise.race([W.worldImagesReady(),new Promise(r=>setTimeout(r,3000))]);
        if(entry.cancelled)return;
        const actors=W.warmWorldActors(g);
        await Promise.all([warmWorldPetFrames([...g.players,...actors]),warmMount(me),renderer.warmHeroMovement(me.cid)]);
        if(!entry.cancelled&&this.game===g){
          set(.80);
          d.querySelector(".el-tip").textContent="正在检测场景流畅度…";
          await new Promise(resolve=>{
            Object.assign(warm,{phase:"probe",W,resolve,set,elapsed:0,flowT:0,probe:{...me,target:null,input:{...me.input},pet:me.pet?{...me.pet}:null}});
          });
        }
      }
    } finally {
      if(entry?.cancelled){d.remove();return;}
      uiRoot.appendChild(d); // keep the doors on top of the freshly built HUD
      bar.style.width = "100%";
      setTimeout(() => {
        if(entry?.cancelled)return;
        d.classList.remove("info");d.classList.remove("shut");d.classList.add("open");sfx("portal");
        this.qualityHold=performance.now()+5000;this.slowT=0;
      },520);
      setTimeout(() => {
        d.remove();
        if(entry && this.enteringWorld===entry){ this.worldWarmup=null;this.enteringWorld=null;this.hudT=0;this.ft=16;this.lastNow=performance.now();
          if(this.focusRegion!=null)import("./worldui.js").then(U=>U.showWorldMap(this.game,this.me,this)); }
      }, 1200);
    }
  },
  /** start a run (solo, host or client). cfg: {mode, pvp, seed, players:[{id,cid,name}], myId} */
  begin(cfg) {
    restoreBossQuality();
    if (cfg.opt?.world) enterWorldQuality();
    else {
      leaveWorldQuality();
      // Keep native hero pixels; a fully evolved mount needs the same
      // backing density as the continent. Choose before the entrance.
      const target = !cfg.pvp && cfg.players.some(p => p.kit?.pet?.stage === 3) ? WORLD_RS : 2;
      if (!this.fixedQ && RS !== target) { setRS(target); resize(); }
    }
    consume("mount");
    UI.closeCards();
    const g = new Game({ mode: cfg.mode, pvp: cfg.pvp, seed: cfg.seed, fx, opt: cfg.opt || {} });
    this.cfg = cfg;
    this.petTrial = cfg.petTrial || null;
    for (const p of cfg.players) {
      const pl = g.addPlayer({ id: p.id, cid: p.cid, name: p.name, local: p.id === cfg.myId, kit: p.kit });
      if (cfg.pvp && p.id !== cfg.myId) pl.pvpEnemy = true;
    }
    this.game = g;
    this.me = g.player(cfg.myId);
    this.qualityHold = performance.now() + 6000; // (no resolution drop while the run warms up, see frame())
    this.slowT = 0;
    if (this.petTrial) this.me.ult = 1;
    this.paused = false;
    this.cardOpen = false;
    this.ended = false;
    this.riftLoot = null;
    this.progressSession = { seconds: 0, idle: 0 };
    this.petGranted = 0; // pet xp already saved during this run (live evolution)
    this.petCheckT = 0;
    g.onUi = (k, pid) => this.onGameUi(k, pid);
    if (cfg.mode !== "client") cfg.resume ? restoreRun(this, cfg.resume) : g.startRun();
    UI.showHud(g, this.me);
    playMusic(cfg.pvp ? "boss" : "battle");
    renderer.follow(g, this.me, 0, true);
    // equipped SSR talents of every player (host / solo simulates them)
    if (!cfg.resume && g.opt.stage && !g.opt.replay) {
      for(const [id,n] of Object.entries(expanded(load().story.keep,this.me.cid)))
        for(let i=0;i<n;i++) applyCard(g,this.me,id);
    }
    if (cfg.mode !== "client" && !cfg.resume) g.applyLoadouts();
    if(!cfg.resume && g.opt.stage)saveRun(this);
    if(cfg.resume?.offers) this.onGameUi("cards",this.me.id);
    if(cfg.resume?.victory)g.victory();
    // 每日梦境: the day's 梦境祝福
    if (cfg.opt?.daily && cfg.mode !== "client" && !cfg.resume) applyBlessing(g, dailyOf(cfg.opt.daily).blessing);
  },
  /** 每日梦境: today's fixed run — its girl (locked or not), map, seed, two 噩梦契约 terms */
  startDaily() {
    if(!open(load(),"daily"))return UI.toast(condition("daily"));
    const m = load(), dd = dailyOf();
    this.net = null;
    this.beginLoading({ mode: "solo", pvp: false, seed: dd.seed, players: [{ id: 1, cid: dd.cid, name: m.name, kit: makeKit(dd.cid) }], myId: 1, opt: { map: dd.map, endless: false, changes: dd.changes, daily: dd.key } });
  },
  /** 冒险续玩: rebuild the saved solo run and drop the player at the start of its room */
  resumeRun(d) {
    const active=loadRun(!!d.cfg.opt?.replay);
    if(!active || d.cfg.seed!==active.cfg.seed || d.at!==active.at)return this.toLobby();
    try {
      this.begin({ ...d.cfg, resume: d });
    } catch (e) {
      console.error(e);
      UI.toast("冒险恢复失败，已保留存档");
      this.toLobby();
    }
  },
  onGameUi(kind, pid) {
    const g = this.game;
    if (!g) return;
    if(kind==="discover"){
      if(!load().codex?.[pid]?.seen)recordCodex({[pid]:1});
      return;
    }
    if (kind === "cards") {
      if (pid !== this.me.id) return;
      const ids = g.cardOffers[pid];
      if (!ids?.length) {
        delete g.cardOffers[pid];
        UI.closeCards();
        this.cardOpen = false;
        if (g.host && g.phase === "cards" && !Object.keys(g.cardOffers).length) g.openPortal();
        return;
      }
      this.cardOpen = true;
      UI.showCards(g, this.me, ids, (id) => {
        this.cardOpen = false;
        if (g.mode === "client") this.net.send({ t: "pick", card: id });
        else g.pickCard(this.me.id, id);
      });
    } else if (kind === "over") this.endRun(false);
    else if (kind === "win") this.endRun(true);
    else if (kind === "pvpwin") this.endPvp();
    else if (kind === "transition") fade();
    else if(kind==="wonRoom") saveRun(this,true);
    else if (kind === "rift") this.offerRift();
    else if (kind === "event") {
      this.paused = true;
      const me = this.me;
      showEvent(g, (k) => {
        this.paused = false;
        if (this.game === g) g.resolveEvent(me.id, k);
      }, {
        coins: () => me.coins,
        roll: (odd, ratio) => (this.game === g ? g.rollDice(me.id, odd, ratio) : null),
        settle: () => this.game === g && g.settleDice(me.id),
        spin: () => (this.game === g ? g.spinSlot(me.id) : null),
        deal: (id) => (this.game === g ? g.bloodDeal(me.id, id) : null),
        openChest: () => (this.game === g ? g.openCurseChest(me.id) : null),
        settleSlot: (r) => this.game === g && g.settleSlot(me.id, r),
        // 奇遇商人: what the account holds, and a purchase paid from it (金铲 / 晶石), goods straight into the account
        wallet: () => ({ eggs:open(load(),"eggs"), au: mineState().shovels.au || 0, gem: load().tokens || 0 }),
        bought: () => (this.game === g && g.npc?.bought) || [],
        buy: (good) => {
          if (this.game !== g) return { ok: false, reason: "" };
          const chk = g.merchantCheck(good.id);
          if (!chk.ok) return chk;
          const m = load(), ms = mineState();
          if(good.egg && !open(m,"eggs"))return {ok:false,reason:condition("eggs")};
          if (good.cost.au && (ms.shovels.au || 0) < good.cost.au) return { ok: false, reason: "金铲不够" };
          if (good.cost.gem && (m.tokens || 0) < good.cost.gem) return { ok: false, reason: "晶石不够" };
          if (good.cost.au) ms.shovels.au -= good.cost.au;
          if (good.cost.gem) m.tokens -= good.cost.gem;
          if (good.card) ms.cards = (ms.cards || 0) + good.card;
          g.merchantBought(me.id, good.id);
          if(canCheckpoint(this))(m.story.purchases??={})[g.opt.replay?"replay":"main"]={key:g.seed+"-"+g.roomIdx,ids:g.npc.bought.slice()};
          if(good.egg)grantEggs(1,good.egg,"奇遇商人");
          save();
          return { ok: true };
        },
        close: () => {
          this.paused = false;
          if (this.game === g) g.closeEvent();
        },
      });
    }
    else if (kind === "cardsClosed") {
      UI.closeCards();
      this.cardOpen = false;
    }
    else if (kind === "worldShop") import("./worldui.js").then((M) => M.showWorkshop(g, this.me, this));
    else if (kind === "worldDispatch") import("./worldui.js").then((M) => M.showDispatch(g, this.me, this));
    else if (kind === "worldBuild") import("./worldui.js").then((M) => M.showBuild(g, this.me, this));
    else if (kind === "worldQuest") import("./worldui.js").then((M) => M.showQuests(g, this.me, this));
    else if (kind === "worldTrader") import("./worldui.js").then((M) => M.showTrader(g, this.me, this));
    else if (kind === "world") {
      renderer.follow(g, this.me, 0, true);
      playMusic("battle");
      import("./worldatlas.js").then((A) => A.prebuildAtlas(g.map)); // (the world map's art, painted in idle slices)
    } else if (kind === "room") {
      renderer.follow(g, this.me, 0, true);
      saveRun(this); // 冒险续玩 checkpoint
      if (g.room && g.room.kind === "boss") playMusic("boss");
      else if (!g.pvp) playMusic("battle");
    }
  },
  endRun(win,abandon=false) {
    if (this.ended) return;
    this.ended = true;
    if (this.petTrial) {
      const id = this.petTrial, rs = this.game.runStats;
      UI.showResult({title:"宠物试炼结束",sub:`${PETS[id].name} · 试用收益不保存`,rows:[["清理房间",rs.rooms],["击败敌人",rs.kills],["造成伤害",Math.round(rs.dmg)]],extras:[["宠物试用","未消耗货币，不保存收益"]],tokens:0,win,cid:this.me.cid},()=>this.startPetTrial(id),()=>this.toLobby());
      return;
    }
    const g=this.game, o=g.opt;
    let result;
    try {
      result=settleOnce(()=>this.settleRun(win,abandon));
    } catch(err) {
      console.error(err);
      this.ended=false;
      return UI.showMsg("结算未保存","请确认本机有可用存储空间。","重试",()=>this.endRun(win,abandon));
    }
    cleanReceipt();
    const retry=loadRun(o.replay);
    const last=win && (!o.replay && [10,70].includes(o.stage) || o.trial && o.trialStep===10 && !o.trialReplay);
    const again=this.net||last ? null : o.daily ? ()=>this.startDaily() :
      o.trial ? ()=>this.startSolo({...o,trialStep:win&&!o.trialReplay&&o.trialStep<10?o.trialStep+1:o.trialStep}) : o.stage && (!win||o.replay) ? ()=>this.startSolo({stage:o.stage}) :
      ()=>this.startSolo();
    if(o.stage) {
      result.again=win ? o.replay?"再次回刷":"继续" : "整关重打";
      if(!win && retry?.retry && retry.cfg.seed===g.seed)result.retry=()=>this.resumeRun(retry);
      if(win&&!o.replay && o.stage%10!==0)result.adjust=()=>import("./storyui.js").then(U=>U.showBuild());
    }
    if(o.trial&&o.trialStep)result.again=win?(o.trialReplay?"再次回刷":"继续试炼"):"重新挑战";
    const resultModal=UI.showResult(result,again,()=>this.toLobby());
    if(result.firstBuild) import("./storyui.js").then(U=>{
      if(resultModal?.isConnected)U.showBuild();
    });
  },
  settleRun(win,abandon) {
    const g = this.game, m = load(), rs = g.runStats;
    const o = g.opt, endless = g.endless, md = g.mapDef;
    m.maps = m.maps || {};
    const story=m.story;
    const first=win && o.stage===story.high+1 && !o.replay;
    if(o.stage){
      const h=story.history[o.stage]??={wins:0,losses:0,retries:0};
      if(win)h.wins++;else h.losses++;
      if(rs.paidRooms)h.retries++;
      if(first)h.first=Date.now();
    }
    if(g.mode==="solo" && !o.trial && (!o.daily || this.cfg.resume))closeRun(g,!abandon && !win && !!o.stage && g.roomIdx===6);
    const mul = endless || o.daily ? 1 : md.reward || 1;
    const riftBonus = (rs.riftDeclines || 0) * REWARD.riftSkip;
    // 双首领 pays its boss reward twice
    // 噩梦契约: +8% 晶石 a level on the run's own earnings
    const plv = g.opt.daily ? 0 : pactLevel(g.pact), pmul = 1 + 0.08 * plv; // (每日梦境's fixed terms pay no 契约 bonus)
    const tokens = Math.round((Math.max(0,rs.rooms-(rs.paidRooms||0)) * REWARD.room + rs.kills * REWARD.kill + rs.elites * REWARD.elite + (rs.boss ? REWARD.boss : 0) + (rs.twinBosses || 0) * REWARD.boss) * mul * pmul) + (first ? REWARD.firstBoss : 0) + riftBonus;
    if (win && !endless && !o.daily && !o.trial) m.maps[o.map] = (m.maps[o.map] || 0) + 1;
    const prevBest = m.stats.endlessBest || 0;
    if (endless) m.stats.endlessBest = Math.max(prevBest, rs.rooms);
    m.tokens += tokens;
    m.stats.kills += rs.kills;
    m.stats.perfect = (m.stats.perfect || 0) + (rs.perfect || 0); // 称号·幻影舞者
    m.stats.reactions += rs.reactions;
    m.stats.runs++;
    if (!endless) m.stats.best = Math.max(m.stats.best, rs.rooms);
    if (rs.boss) m.stats.bossKills++;
    m.stats.eyeKills=(m.stats.eyeKills||0)+(g.killedTypes.boss_eye||0);
    save();
    // 梦境矿场 shovels: a boss always drops one; a decent run sometimes gives a copper one
    const drops = rs.paidRooms && !win ? [] : rs.shovels?.length ? [...rs.shovels] : [rs.shovel || rollShovel(rs)].filter(Boolean);
    const stock=open(m,"mine") ? mineState().shovels : story.shovels;
    for(const drop of drops)stock[drop]=(stock[drop]||0)+1;
    const delivered=first && o.stage===3 && !story.legacy ? Object.entries(stock).flatMap(([k,n])=>Array(n).fill(k)) : drops;
    if (drops.length) save();
    sfx(win ? "win" : "lose");
    const rows = [[endless ? "到达层数" : "清理房间", endless ? rs.rooms + "" : rs.rooms + " / 7"], ["击败敌人", rs.kills], ["精英", rs.elites], ["元素反应", rs.reactions], ["造成伤害", Math.round(rs.dmg)], ["承受伤害", rs.hurt || 0], ["技能卡", Object.keys(this.me.cards).length]];
    const xp = grantCharacterXP(this.me.cid, sessionExperience({ seconds: this.progressSession?.seconds, rooms: rs.xpRooms, bosses: rs.xpBosses, win: win && !endless }));
    const extras = [];
    const petTotal = petExperience({seconds:this.progressSession?.seconds,rooms:rs.xpRooms,bosses:rs.xpBosses});
    // the rest of the run's pet xp goes to the carried pet; what a full (or maxed-out) pet can't take fills the 经验池
    const petLeft = this.me.pet ? Math.max(0, petTotal - (this.petGranted || 0)) : 0, petAdd = petLeft && grantPetXP(this.me.kit.petUid || petState().equipped || this.me.pet.id, petLeft);
    const petXP = this.me.pet && (this.petGranted || 0) + petAdd, petOver = this.me.pet && findPet(this.me.kit.petUid||petState().equipped) ? petLeft - petAdd : 0;
    if (petXP) extras.push(["宠物经验",`${PETS[this.me.pet.id].name} +${petXP}`]);
    if (petOver > 0 && addPool(petOver)) extras.push(["经验池", `+${petOver}（宠物经验溢出）`]);
    // 宠物蛋：每击败一个首领 1 颗（一局最多 3 颗），在宠物仓库孵化
    // 双首领 counts as two bosses and lifts the cap by one; a declined 梦境裂隙 sometimes leaves one more
    const natural = open(m,"eggs") && (story.legacy || story.high>=5 || Math.random()<.25)
      ? Math.min(3 + (rs.twinBosses || 0), rs.xpBosses || 0) : 0;
    const eggs = open(m,"eggs") && grantEggs(natural + (rs.riftEggs || 0));
    if (eggs) extras.push(["宠物蛋", `+${eggs}（宠物仓库孵化）`]);
    if (rs.perfect) extras.push(["完美闪避", `${rs.perfect} 次`]);
    // 每日梦境: check-in, the streak day's reward, a first clear's bonus
    if(first && o.stage===10)story.arenaSeed=g.seed+g.roomIdx*1013;
    if (first)extras.push(...advance(m,o.stage,this.me.cards,mineState(),eligibleRegions()));
    if (o.daily && !abandon) extras.push(...finishDaily(o.daily, win, rs.rooms));
    // Mainline/daily milestones must be committed before evaluating hero unlocks.
    const unl = checkUnlocks();
    if (rs.twinBosses) extras.push(["双首领", `${rs.twinBosses} 次 · 首领奖励翻倍`]);
    if(plv) {
      if(win && o.trial)extras.push(...(o.trialStep?completeTrialStage(m,o.map,o.trialStep):trialReward(m,o.map,plv)));
      else if(!o.trial && (endless ? rs.rooms>=10 : win)){
        // Legacy suspended run, only the old global track can pay it.
        const key=endless?"endless":o.map;
        m.pactBest??={};
        m.pactBest[key]=Math.max(plv,m.pactBest[key]||0);
        if(!endless)extras.push(...trialReward(m,key,plv));
        else for(const r of PACT_MILESTONES)if(r.lv<=plv && !(m.pactClaim||[]).includes(r.lv)){
          (m.pactClaim??=[]).push(r.lv); story.credit.push(r.lv);
          m.tokens+=r.gems||0; mineState().cards+=r.cards||0;
          for(const [k,n] of r.eggs||[])grantEggs(n,k,"旧版无尽");
          if(r.title)grantTitle("nightmare");
          extras.push(["旧版无尽",r.name]);
        }
      }
      extras.push(["噩梦试炼", (o.trialStep?"第 "+o.trialStep+" 关":"等级 "+plv)+" · 晶石 ×"+pmul.toFixed(2)]);
    }
    if (xp.gained) extras.push([xp.after.level > xp.before.level ? "角色升级" : "角色经验", `+${xp.gained} · Lv.${xp.after.level}`]);
    if (first) extras.push([`首通第 ${o.stage} 关`, "+" + REWARD.firstBoss + '<i class="cur gem"></i>']);
    if(first && o.stage===1)extras.push(["跨关构筑","点「调整构筑」选卡带到下一关"]);
    if (first && o.stage%10===0) {
      const nx = MAP_ORDER.find((id) => MAPS[id].need === o.map);
      if (nx) extras.push(["🔓 新地图", MAPS[nx].name]);
    }
    if (endless && rs.rooms > prevBest) extras.push(["无尽新纪录", rs.rooms + " 层"]);
    if (!endless && mul > 1) extras.push(["地图加成", "×" + mul]);
    if (unl.length) extras.push(["🔓 新角色解锁", unl.map((id) => CHARS[id].short).join("、")]);
    if (delivered.length) extras.push([open(m,"mine")?"梦境矿场":"铲子暂存", Object.keys(SHOVELS).filter(k => delivered.includes(k)).map(k => `${SHOVELS[k].name}×${delivered.filter(d => d === k).length}`).join("、")]);
    // 诅咒宝箱: 淬灵露 found this run go into the 宠物仓库
    if (rs.eventItems) {
      const ps = petState(); // (one read: petState() re-normalizes the save object each call)
      ps.items.ur = (ps.items.ur || 0) + rs.eventItems;
      save();
      extras.push(["淬灵露", `+${rs.eventItems}（宠物仓库使用）`]);
    }
    if (rs.eventStars) {
      // 星砂泉: star sand carried out of the run
      mineState().stars += rs.eventStars;
      save();
      extras.push(["星砂泉", `+${rs.eventStars} 星砂`]);
    }
    if (rs.challenges || rs.events) extras.push(["梦境航线", `挑战成功 ${rs.challenges || 0} · 事件 ${rs.events || 0}`]);
    if (riftBonus) extras.push(["放弃裂隙", `${rs.riftDeclines} 次 · +${riftBonus}<i class="cur gem"></i>${rs.riftEggs ? ` · 宠物蛋 +${rs.riftEggs}` : ""}`]);
    // 怪物图鉴 + 梦境藏品
    const met = recordCodex(g.seen, g.killedTypes);
    if (met.length) extras.push(["📖 怪物图鉴", `新收录 ${met.length} 种`]);
    if (g.curiosFound.length) {
      const cr = recordCurios(g.curiosFound);
      for (const id of cr.fresh) extras.push(["梦境藏品", CURIOS[id].name]);
      if (cr.gems) extras.push(["重复藏品", `+${cr.gems}<i class="cur gem"></i>`]);
    }
    if (this.riftLoot) {
      const r = this.riftLoot;
      extras.push(["梦境裂隙", `<i class="cur gem"></i>${r.value} · 矿石${r.mats}${r.stars ? " · 星砂" + r.stars : ""}`]);
      this.riftLoot = null;
    }
    const title = endless ? `无尽回廊 · 第 ${rs.rooms} 层` : win ? "通关！幻觉已破除" : "倒下了…";
    const sub=(o.stage ? (o.replay?"回刷":"主线")+"第 "+o.stage+" 关 · " : o.daily?"每日梦境 · ":o.trial?"噩梦试炼"+(o.trialStep?"第 "+o.trialStep+" 关":"")+" · ":"")+
      (win ? "击败"+(g.stage?.name || ENEMIES[g.room?.boss]?.name || md.name) : "本局收获已保留");
    return {title,sub,rows,extras,tokens,win:win||(endless&&rs.rooms>prevBest),cid:this.me.cid,firstBuild:first&&o.stage===1};
  },
  /** 梦境大陆: leaving (pause → 离开大陆). The world's progress is already saved; the visit pays its kills, elites and
   *  a quarter of the gold carried, plus character and pet xp for the time spent (gold chests paid on the spot) */
  endWorld() {
    if (this.ended) return;
    this.ended = true;
    const g = this.game, m = load(), rs = g.runStats, ws = g.ws;
    worldSaveNow(g);
    checkUnlocks();
    const gold = Math.floor((this.me.coins || 0) / 4), tokens = rs.kills * REWARD.kill + rs.elites * REWARD.elite + gold;
    m.tokens += tokens;
    m.stats.kills += rs.kills;
    m.stats.reactions += rs.reactions;
    save();
    const extras = [["本次晶石", `+${tokens + ws.gems}<i class="cur gem"></i>`]];
    // what the chests and bosses handed out (already saved on the spot)
    for (const [k, v] of Object.entries(ws.loot || {})) if (k !== "晶石") extras.push([k, `+${v}`]);
    if (gold) extras.push(["金币兑换", `${this.me.coins} 金币 → ${gold}<i class="cur gem"></i>`]);
    const xp = grantCharacterXP(this.me.cid, sessionExperience({ seconds: this.progressSession?.seconds, rooms: 0, bosses: 0, win: false }));
    if (xp.gained) extras.push([xp.after.level > xp.before.level ? "角色升级" : "角色经验", `+${xp.gained} · Lv.${xp.after.level}`]);
    const petTotal = petExperience({ seconds: this.progressSession?.seconds, rooms: 0, bosses: 0 });
    const petLeft = this.me.pet ? Math.max(0, petTotal - (this.petGranted || 0)) : 0, petAdd = petLeft && grantPetXP(this.me.kit.petUid || petState().equipped || this.me.pet.id, petLeft);
    if (petAdd) extras.push(["宠物经验", `${PETS[this.me.pet.id].name} +${(this.petGranted || 0) + petAdd}`]);
    const met = recordCodex(g.seen, g.killedTypes);
    if (met.length) extras.push(["📖 怪物图鉴", `新收录 ${met.length} 种`]);
    sfx("win");
    const rows = [["击败敌人", rs.kills], ["区域首领", ws.bossesNow], ["本次宝箱", ws.chestsNow], ["已开宝箱", `${ws.opened.size} / ${g.map.chests.length}`], ["造成伤害", Math.round(rs.dmg)], ["技能卡", Object.keys(this.me.cards).length]];
    UI.showResult({ title: "离开梦境大陆", sub: `探索度 ${explored(ws.fog)}% · 下次从这里继续`, rows, extras, tokens: tokens + ws.gems, win: true, cid: this.me.cid }, () => this.startSolo({world:true,map:"grass"}), () => this.toLobby());
  },
  endPvp() {
    if (this.ended) return;
    this.ended = true;
    const g = this.game, w = g.player(g.pvpWinner);
    const mine = g.pvpWinner === this.me.id;
    const m = load();
    const tokens = mine ? 60 : 20;
    m.tokens += tokens;
    save();
    sfx(mine ? "win" : "lose");
    const unit = g.pvpRule.koScore ? " 击倒" : " 分";
    UI.showResult({ title: mine ? "胜利！" : `${w ? w.name : "对手"} 获胜`, sub: "竞技场 · " + g.pvpRule.name, rows: g.players.map((p) => [p.name + "（" + CHARS[p.cid].short + "）", (g.pvpScore[p.id] || 0) + unit]), tokens, win: mine, cid: (w || this.me).cid }, null, () => this.toLobby());
  },
  // ---------------------------------------------------------- 梦境矿场
  startDive({ shovel }) {
    if(!open(load(),"mine"))return UI.toast(condition("mine"));
    restoreBossQuality(); leaveWorldQuality();
    if (!this.fixedQ && RS !== 2) { setRS(2); resize(); }
    const m = load(), ms = mineState();
    if (!ms.shovels[shovel]) return;
    ms.shovels[shovel]--;
    ms.dives++;
    save();
    fx.clearAll();
    const d = new Dive({ cid: m.chars.includes(m.sel) ? m.sel : "deepseek", shovel, up: { ...ms.up }, fx, talents: m.talents });
    d.onEnd = (res) => setTimeout(() => this.endDive(d, res), res.how === "dead" ? 1100 : 500);
    this.dive = d;
    this.diveShovel = shovel;
    this.paused = false;
    MUI.showMineHud(d);
    playMusic("battle");
  },
  /** boss rift: a timed 90-second dig; endless returns to the current corridor */
  offerRift() {
    const g = this.game;
    if (!g || this.net || this.ended || g.riftPromptRoom === g.roomIdx) return;
    g.riftPromptRoom = g.roomIdx;
    this.paused = true;
    let chosen = false;
    const modal = UI.showMsg("梦境裂隙", `首领倒下时撕开了一道裂隙：<br>进入后有 <b>90 秒</b>限时挖宝：电量无限、不消耗铲子、矿物更密集，时间到自动带出全部收获。${g.endless ? '<div class="rift-tip">无尽模式：挖宝结束后返回当前进度继续闯关，不会提前结算。</div>' : ''}<div class="rift-tip">放弃进入：本局结算额外获得 ${REWARD.riftSkip} 晶石，并有 ${Math.round(REWARD.riftSkipEgg * 100)}% 概率再得 1 颗宠物蛋。</div>`, "进入裂隙", () => {
      if (chosen || this.game !== g) return;
      chosen = true;
      this.startRift();
    });
    modal.classList.add("rift-modal");
    const row = modal.querySelector(".row");
    row.classList.add("eq-btns");
    row.appendChild(UI.btn("放弃进入", "gray", () => {
      if (chosen || this.game !== g) return;
      chosen = true;
      modal.remove();
      g.runStats.riftDeclines = (g.runStats.riftDeclines || 0) + 1;
      if (Math.random() < REWARD.riftSkipEgg) g.runStats.riftEggs = (g.runStats.riftEggs || 0) + 1;
      this.paused = false;
      if (!g.endless) g.victory();
      else UI.toast(`已放弃裂隙，本局结算额外 +${REWARD.riftSkip} 晶石${g.runStats.riftEggs ? "（宠物蛋已记入）" : ""}`, 2000);
    }));
  },
  startRift() {
    const m = load(), ms = mineState();
    fx.clearAll();
    const d = new Dive({ cid: this.me ? this.me.cid : m.sel, shovel: "cu", up: { ...ms.up }, fx, talents: m.talents, lite: { rows: 34, time: 90, rich: true, power: true } });
    d.onEnd = (res) => setTimeout(() => this.endRift(d, res), 600);
    this.dive = d;
    this.paused = false;
    MUI.showMineHud(d);
  },
  endRift(d, res) {
    if (this.dive !== d) return;
    const m = load(), ms = mineState(), g = this.game;
    m.tokens += res.value;
    ms.mats += res.mats;
    ms.stars += res.stars;
    save();
    this.dive = null;
    MUI.hideMineHud();
    this.riftLoot = res;
    if (this.progressSession) this.progressSession.seconds += d.progressSession?.seconds || 0;
    if (!g) return MUI.showMineHub();
    if (g.endless) {
      // back to the corridor: the haul also feeds this run (coins and a power cube)
      if (this.me) (this.me.coins += res.value), (this.me.cubes += 1);
      UI.showHud(g, this.me);
      UI.toast(`裂隙收获：<i class="cur gem"></i>${res.value} · 矿石 ${res.mats}${res.stars ? " · 星砂 " + res.stars : ""}`, 2600);
      return;
    }
    g.victory();
  },
  endDive(d, res) {
    if (this.dive !== d || d.xpSettled) return;
    d.xpSettled = true;
    res.cid = d.o.cid;
    res.characterXP = grantCharacterXP(d.o.cid, sessionExperience({ seconds: d.progressSession?.seconds, mine: true, extracted: res.how === "extract" && (res.dug > 0 || res.kills > 0) }));
    const m = load(), ms = mineState();
    m.tokens += res.value;
    ms.mats += res.mats;
    ms.stars += res.stars;
    res.record = res.depth > ms.best;
    ms.best = Math.max(ms.best, res.depth);
    ms.kills = (ms.kills || 0) + (res.kills || 0);
    save();
    res.questsDone = progressQuests(res).map(questText);
    // 矿场掉蛋：a safe extraction with something dug or fought finds a 宠物蛋 now and then
    res.petEgg = res.how === "extract" && (res.dug > 0 || res.kills > 0) && Math.random() < MINE_EGG_CHANCE ? grantEggs(1,"base","矿场") : 0;
    res.codexNew = recordCodex(res.seenTypes, res.killTypes);
    this.dive = null;
    MUI.hideMineHud();
    const sh = this.diveShovel, again = ms.shovels[sh] ? () => this.startDive({ shovel: sh }) : null;
    MUI.showMineResult(res, again, () => MUI.showMineHub());
  },
  toLobby() {
    if(this.enteringWorld){
      this.enteringWorld.cancelled=true;
      (this.enteringWorld.door||uiRoot.querySelector(".doors"))?.remove();
      const w=this.worldWarmup;
      if(w?.reduced){setRS(w.originalScale);fx.setLite(w.originalLite);resize();}
      w?.resolve?.();this.worldWarmup=null;this.enteringWorld=null;
    }
    restoreBossQuality();
    leaveWorldQuality();
    if (!this.fixedQ && RS !== 2) { setRS(2); resize(); }
    this.petTrial = null;
    this.game = null;
    this.me = null;
    if (this.net) this.net.close(), (this.net = null);
    showLobby();
  },
  pause() {
    if (this.dive && !this.pauseMd) {
      this.paused = true;
      this.pauseMd = UI.showPause(null, {
        resume: () => ((this.paused = false), (this.pauseMd = null)),
        quit: () => {
          this.paused = false;
          this.pauseMd = null;
          this.dive && this.dive.finish("dead");
        },
        quitLabel: `放弃（带回${Math.round(this.dive.retainedFraction("dead") * 100)}%）`,
      });
      return;
    }
    if (!this.game || this.pauseMd) return;
    if (!this.net) this.paused = true;
    this.pauseMd = UI.showPause(this.game, {
      me: this.me,
      resume: () => ((this.paused = false), (this.pauseMd = null)),
      // 冒险续玩: back to the lobby keeping the checkpoint taken when this room was entered
      saveQuit: canCheckpoint(this) ? () => {
        this.paused = false;
        this.pauseMd = null;
        UI.closeCards();
        this.toLobby();
      } : null,
      quit: () => {
        this.paused = false;
        this.pauseMd = null;
        if (this.net) return this.toLobby();
        if (this.game.world) return this.endWorld(); // 梦境大陆: leave with the visit's rewards, progress kept
        if(this.game.stage && this.game.runStats.boss)return this.game.victory();
        this.game.phase = "over";
        this.endRun(false,true);
      },
      ...(this.game.world ? { quitLabel: "离开大陆", quitClass: "blue" } : {}),
    });
  },

  // ---------------------------------------------------------- network glue
  hostRoom(pvp) {
    this.net = new Net(this);
    this.net.host(pvp); // online keeps the classic setup (草原主线 / 自由混战); new modes are offline single-player
  },
  setNetOpt(o) {
    if (this.net) this.net.setOpt(o);
  },
  mapOk: (id) => mapUnlocked(id),
  joinRoom(code) {
    if (!/^[A-Z0-9]{4}$/.test(code)) return UI.toast("请输入 4 位房间码");
    this.net = new Net(this);
    this.net.join(code);
  },
  pickNetChar(cid) {
    const m = load();
    m.sel = cid;
    save();
    this.net && this.net.setChar(cid);
  },
  startNet() {
    this.net && this.net.start();
  },
  leaveNet() {
    if (this.net) this.net.close();
    this.net = null;
    showLobby();
  },
};
window.__app = app;
import { flowField, flowDir, moveCircle } from "./map.js";
window.__dbg = { input, flowField, flowDir, UI, get renderer() { return renderer; } };

const TIPS = ["小提示：护盾受击后几秒会自动回满，生命不会", "小提示：躲进草丛，敌人就找不到你", "小提示：不同元素先后命中同一敌人会触发元素反应", "小提示：炸药桶会伤到所有人，包括敌人", "小提示：大招靠造成伤害充能，蓄满会发光", "小提示：融合卡能借用其他角色的子弹"];
let fadeEl = null;
function fade() {
  if (!fadeEl) {
    fadeEl = document.createElement("div");
    fadeEl.style.cssText = "position:absolute;inset:0;background:#0b0a10;opacity:0;pointer-events:none;transition:opacity .35s;z-index:8";
    uiRoot.appendChild(fadeEl);
  }
  uiRoot.appendChild(fadeEl);
  fadeEl.style.opacity = 1;
  setTimeout(() => (fadeEl.style.opacity = 0), 750);
}

// ------------------------------------------------------------ loop
// Only undo a reduction made for this fight. Devices that were already
// at 1x or in reduced-effects mode keep those settings.
let bossQuality = null;
function restoreBossQuality() {
  if (!bossQuality) return;
  setRS(bossQuality.scale);
  fx.setLite(bossQuality.lite);
  bossQuality = null;
  app.slowT = 0;
  resize();
}

// Render a disposable moving actor over the real scene. No input or simulation of
// pickups/XP/quests/cooldowns; the live player and its companion never move behind the door.
function worldWarmFrame(w, now, dt) {
  for(const key of ["pause","skill","ult","dash","mount"])consume(key);
  if(w.phase==="prepare"||document.hidden)return;
  const {g,me,probe}=w;
  if(app.game!==g){ w.resolve?.();return; }
  const started=performance.now();
  if(w.phase==="probe"){
    w.gate ||= new WorldFrameGate(now);
    w.elapsed+=dt;
    const dir=Math.floor(w.elapsed/.65)%4, mx=[1,0,-1,0][dir],my=[0,1,0,-1][dir];
    probe.face=Math.atan2(my,mx);probe.animT+=dt;probe.input.mx=mx;probe.input.my=my;probe.moving=true;
    moveCircle(g.map,probe,mx*100*dt,my*100*dt);
    if(probe.pet){const q=probe.pet;q.anim+=dt;q.walkT+=dt;q.moving=true;q.face=probe.face;q.x=probe.x-mx*20;q.y=probe.y-my*20+12;}
    w.maxTravel=Math.max(w.maxTravel||0,Math.hypot(probe.x-me.x,probe.y-me.y));
    w.W.warmWorldActors(g,dt);
    fx.update(dt);
    if((w.flowT-=dt)<=0){w.flow=flowField(g.map,[probe],w.flow);w.flowT=.3;}
    const i=g.players.indexOf(me);
    g.players[i]=probe;
    try{renderer.follow(g,probe,dt);renderer.draw(g,probe,dt);if((w.hudT=(w.hudT||0)-dt)<=0){w.hudT=.06;UI.updateHud(g,probe);}}
    finally{g.players[i]=me;}
    const m=w.gate.step(now,performance.now()-started,!!w.reduced);
    w.set(.80+.18*Math.min(1,m.elapsed/6000));
    // Shed expensive effects before allowing the relaxed frame window, never
    // downsample the high-resolution character/mount layer to 1x on the continent.
    if(!app.fixedQ&&m.elapsed>3000&&!m.stable&&!w.reduced){
      fx.setLite(true);w.reduced=true;w.gate.reset(now);return;
    }
    // Require all four movement directions and a sustained measured window.
    if((w.elapsed>=2.6&&m.stable)||m.elapsed>=8000){
      app.lastWorldWarmup={...m,reason:m.stable?"stable":"deadline",scale:RS,lite:!!fx.lite,maxTravel:w.maxTravel};
      w.phase="settle";
      renderer.follow(g,me,0,true);
      g.flow=flowField(g.map,[me],g.flow);g.flowT=.3;
      w.resolve();
    }
  } else { renderer.follow(g,me,0,true);renderer.draw(g,me,dt);UI.updateHud(g,me); }
}
let last = performance.now();
function frame(now) {
  requestAnimationFrame(frame);
  // A 120 Hz touch display can otherwise do twice the combat and raster work.
  // Leave 60/90 Hz alone. Keep "last" until we consume the entire elapsed time.
  if (app.game?.world && !app.dive && input.touch && !app.fixedQ && now - last < 9.5) return;
  const wallDt = Math.min(.25, Math.max(0, (now - last) / 1000));
  let dt = Math.min(0.05, wallDt);
  last = now;
  if (app.dive) { lobbyPainted = false; frozenPaint = null; return diveFrame(dt, wallDt); }
  frozenDivePaint = null;
  const g = app.game;
  if (!g) {
    frozenPaint = null;
    if (!lobbyPainted) {
      renderer.g.setTransform(RS, 0, 0, RS, 0, 0);
      renderer.g.fillStyle = "#120c1e";
      renderer.g.fillRect(0, 0, VIEW_W, VIEW_H);
      lobbyPainted = true;
    }
    return;
  }
  lobbyPainted = false;
  const me = app.me;
  if(app.worldWarmup)return worldWarmFrame(app.worldWarmup,now,dt);
  if (consume("pause")) app.pauseMd ? null : app.pause();
  const frozen = app.paused || (app.cardOpen && !app.net);
  if (me && !frozen) {
    const inp = me.input;
    inp.mx = input.mx;
    inp.my = input.my;
    const auto = !!load().autoFire; // off by default; can be switched on in the pause menu
    inp.atk = (input.atk || (auto && !!me.target && !me.downed)) && !app.cardOpen;
    inp.press = !!input.atk && !app.cardOpen; // (the attack button itself, not auto-fire: 梦境大陆's stations talk on this)
    inp.aim = input.aim;
    if (consume("skill")) (inp.skill = true), (inp.castAim = { ...inp.castAim, skill: input.castAim.skill });
    if (consume("ult")) (inp.ult = true), (inp.castAim = { ...inp.castAim, ult: input.castAim.ult });
    if (consume("dash")) inp.dash = true;
    if (consume("mount")) inp.mount = true;
  }
  // frozen (an event dialog, card pick or the pause menu is up): drop the held attack, or the HUD keeps the
  // attack button "firing" behind the dialog with the value it had when the dialog opened
  if (me && frozen) (me.input.atk = false), (me.input.press = false);
  const active = me && (Math.abs(me.input.mx) > .1 || Math.abs(me.input.my) > .1 || me.input.atk || me.input.skill || me.input.ult || me.input.dash || me.castT > 0);
  if ((app.petCheckT = (app.petCheckT || 0) + wallDt) >= 1) (app.petCheckT = 0), app.petLiveXP();
  trackExperienceTime(app.progressSession, wallDt, active, !document.hidden && !frozen && !app.cardOpen && !app.ended && !g.pvp && !me?.dead && !me?.downed && ["fight", "clear", "portal"].includes(g.phase) && g.room?.kind !== "shop");
  if (g.hitStop > 0) {
    g.hitStop -= dt;
    dt = 0.0001;
  }
  if (g.slowmo > 0) {
    g.slowmo -= dt;
    dt *= 0.3;
  }
  if (!frozen) {
    if (g.mode === "client") app.net && app.net.clientTick(dt);
    else g.update(dt);
    if (g.mode === "host") app.net && app.net.hostTick(dt);
    fx.update(dt);
  }
  // Adapt before drawing so a canvas resize never costs a second combat
  // render. Keep the normal warm-up grace period during initial tile loads.
  app.ft = (app.ft ?? 16) * 0.97 + (now - (app.lastNow ?? now)) * 0.03;
  app.lastNow = now;
  const fightingBoss = g.world && g.enemies.some(e => e.boss && e.aggro && !e.dead);
  const adaptive = !frozen && !app.fixedQ && now > (app.qualityHold || 0);
  app.slowT = adaptive && app.ft > 24 ? (app.slowT || 0) + (fightingBoss ? wallDt : dt) : 0;
  const severe = fightingBoss && app.ft > 32;
  if (g.world) {
    // World art can reduce FX, but the native character pixels are never discarded.
    if (!fx.lite && app.slowT > (severe ? 0.8 : 2)) {
      if (fightingBoss) bossQuality = { scale: RS, lite: false, stable: 0 };
      fx.setLite(true); app.slowT = 0;
    }
  } else if (!fx.lite && app.slowT > 3) {
    // Ordinary rooms also retain native actor pixels under pressure.
    // Reduce effects rather than reducing the entire scene to 96px heroes.
    fx.setLite(true);
    app.slowT = 0;
  }
  if (bossQuality) {
    bossQuality.stable = adaptive && !fightingBoss && app.ft < 20 ? bossQuality.stable + wallDt : 0;
    if (bossQuality.stable >= 5) restoreBossQuality();
  }
  // A hit's shake decays in Game.update(), which stops in a modal. Redrawing
  // it every rAF would sample fresh offsets forever, and follow() would keep panning.
  // Paint a clean stationary frame once (also after a backing-store resize).
  // The live network battle is not frozen by opening its local settings menu.
  const renderFrozen = app.paused || (app.cardOpen && !app.net);
  if (renderFrozen) {
    if (!frozenPaint || frozenPaint.game !== g || frozenPaint.map !== g.map || frozenPaint.renderer !== renderer) {
      g.shake = 0;
      renderer.draw(g, me, 0);
      frozenPaint = { game: g, map: g.map, renderer };
    }
  } else {
    frozenPaint = null;
    renderer.follow(g, me, dt);
    renderer.draw(g, me, dt);
  }
  app.hudT -= dt;
  if (app.hudT <= 0) {
    app.hudT = 0.06;
    UI.updateHud(g, me);
  }
}

function diveFrame(dt, wallDt = dt) {
  const d = app.dive;
  if (consume("pause")) app.pauseMd ? null : app.pause();
  const bomb = consume("skill");
  let beacon = consume("ult");
  // the beacon ends the dive, so ask first (only when there is one to use and it isn't already counting down)
  if (beacon && d.p.beacons > 0 && !d.p.beaconT && !app.beaconAsk) {
    beacon = false;
    app.beaconAsk = true;
    app.paused = true;
    MUI.confirmBeacon(d, () => ((app.beaconAsk = false), (app.paused = false), (app.beaconGo = true)), () => ((app.beaconAsk = false), (app.paused = false)));
  }
  if (app.beaconGo) (beacon = true), (app.beaconGo = false);
  consume("dash");
  if (d.shop && !app.shopOpen) {
    app.shopOpen = true;
    MUI.showMerchant(d, () => (app.shopOpen = false));
  }
  if (d.choice && !app.relicOpen) {
    app.relicOpen = true;
    MUI.showRelicPick(d, (id) => {
      app.relicOpen = false;
      if (app.dive === d) d.takeRelic(id);
    });
  }
  if (app.paused) {
    if (!frozenDivePaint || frozenDivePaint.dive !== d || frozenDivePaint.renderer !== renderer) {
      d.shake = 0;
      d.draw(renderer.g, RS);
      MUI.updateMineHud(d);
      frozenDivePaint = { dive: d, renderer };
    }
    return;
  }
  frozenDivePaint = null;
  if (!app.paused) {
    trackExperienceTime(d.progressSession, wallDt, Math.abs(input.mx) > .1 || Math.abs(input.my) > .1 || input.atk || bomb || beacon, !document.hidden && !d.ended && !d.choice && !d.shop);
    d.update(dt, { mx: input.mx, my: input.my, atk: input.atk, bomb, beacon });
    fx.update(dt);
  }
  d.draw(renderer.g, RS);
  app.hudT -= dt;
  if (app.hudT <= 0) {
    app.hudT = 0.08;
    MUI.updateMineHud(d);
  }
}
/** shovel drop at the end of a run */
function rollShovel(rs) {
  const r = Math.random();
  if (rs.boss) return r < 0.1 ? "au" : r < 0.45 ? "ag" : "cu"; // normally already dropped in the boss room (rs.shovel)
  if (rs.rooms >= 3 && r < 0.4) return "cu";
  return null;
}

// ------------------------------------------------------------ boot
async function boot() {
  const bar = document.querySelector(".ld-bar i"), tip = document.querySelector(".ld-tip");
  resize();
  renderer = new Renderer(canvas, fx);
  addEventListener("resize", resize);
  document.addEventListener("visibilitychange", () => {
    if(app.worldWarmup){
      const w=app.worldWarmup, now=performance.now();
      if(document.hidden)w.hiddenAt=now;
      else if(w.hiddenAt!=null){
        if(w.gate){w.gate.start+=now-w.hiddenAt;w.gate.reset(now);}
        w.hiddenAt=null;
      }
      return;
    }
    if (document.hidden && app.game && !app.net && !app.ended && !app.cardOpen) app.pause();
  });
  const m = load();
  setSound(m.sound);
  setMusic(m.music);
  try {
    await Promise.all([loadAll((p) => (bar.style.width = p * 70 + "%")), loadFx().then(() => (tip.textContent = "特效就绪…"))]);
  } catch (e) {
    tip.textContent = "加载失败：" + e.message;
    throw e;
  }
  bar.style.width = "100%";
  initInput(uiRoot);
  UI.initUI(uiRoot, app);
  const unlock = () => {
    initAudio();
    playMusic(app.game ? "battle" : "lobby");
  };
  addEventListener("pointerdown", unlock, { once: false });
  addEventListener("keydown", unlock, { once: false });
  document.getElementById("loading").remove();
  showLobby();
  requestAnimationFrame(frame);
  initUpdater();
  // deep link: #join-ABCD
  const h = location.hash.match(/^#join-([A-Z0-9]{4})$/i);
  if (h) app.joinRoom(h[1].toUpperCase());
}
boot();
