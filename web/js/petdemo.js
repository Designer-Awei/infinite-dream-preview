// 梦境宠物技能演示：真实的 Game / Renderer / 特效跑一个小场景（跟随态普攻、大招；骑乘态普攻、大招），
// 镜头固定、按场景裁出一块世界区域放大到演示画布，所以特效不会改变宠物的位置或大小。静音、循环，
// 画布离开页面后自动停止。
import { CHARS } from "./data.js";
import { Game } from "./game.js";
import { Renderer } from "./render.js";
import { FxLayer } from "./fx.js";
import { setSfxMute } from "./audio.js";
import { toggleMount } from "./pets.js";
import { PET_ATTACK_RANGE } from "./petdata.js";

// 每个演示：宠物/角色站位（相对场景中心）、敌人布置、循环时长、裁切宽度（世界像素）
const SCENES = {
  atk: { ride: false, dur: 4.2, foes: { n: 3, spread: 34 } },
  ult: { ride: false, dur: { dragon: 3.6, fox: 3, phoenix: 4.8 }, foes: { n: 3, spread: 40 } },
  rideAtk: { ride: true, px: -72, dur: 3.4, foes: { dx: 78, spread: 46, n: 3 } },
  rideUlt: { ride: true, px: { dragon: -86, fox: -84, phoenix: -6 }, dur: { dragon: 5.2, fox: 3.2, phoenix: 5.6 },
    foes: { dragon: { dx: 90, spread: 60, n: 3 }, fox: { dx: 46, spread: 30, n: 4 }, phoenix: { ring: 78, n: 5 } } },
};
const RIDE_DY = 62;
const pick = (v, id) => (v && typeof v === "object" && !("n" in v) ? v[id] : v);

/** box: element to fill. returns { set({id,stage,act}), stop() } */
export function mountPetDemo(box, opt) {
  const view = document.createElement("canvas");
  view.className = "pp-demo-cv";
  box.replaceChildren(view);
  // Render directly into the presentation canvas. World-pixel FX still use
  // small, cropped buffers; only the final composition is at native device pixels.
  // Never sample the main game's adaptive RS=1 framebuffer for a preview.
  const rnd = new Renderer(view, null);
  let fxl = null, viewport = null, sizeDirty = true, roomTemplate = null;
  const fxBySize = new Map();
  const seed = 7 + Math.floor(Math.random() * 1000);
  // Keep the meadow stable across loops. Each Game still owns mutable tiles,
  // obstacles, projectiles and enemies; never mutate the saved template.
  const copyMap = map => ({ ...map, t: map.t.slice(), mud: map.mud.slice(),
    crates: Object.fromEntries(Object.entries(map.crates).map(([i,c])=>[i,{...c}])) });
  let cfg = { ...opt }, g = null, p = null, t = 0, last = 0, due = 0, raf = 0, dur = 4, stopped = false, home = [], center = { x: 0, y: 0 };
  const measure = () => {
    const r = box.getBoundingClientRect();
    if (!r.width || !r.height) return false;
    const cw = scene().ride ? 330 : 250, ch = Math.max(2, Math.round(cw * r.height / r.width));
    // At DPR3 this gives the rider 256+ destination pixels where the card is
    // large enough. Cap at 3 only above the project's actual 3x handset target.
    const k = Math.min(3, window.devicePixelRatio || 1);
    const w = Math.max(2, Math.round(r.width * k)), h = Math.max(2, Math.round(r.height * k));
    if (view.width !== w || view.height !== h) { view.width = w; view.height = h; }
    if (!fxl || cw !== viewport.w || ch !== viewport.h) {
      // New dimensions are only allocated on a resize / different scene type.
      // Rebuild the deterministic demonstration on that rare resize rather
      // than letting the old FX painter continue against incompatible buffers.
      fxl?.clearAll();
      const key = `${cw}x${ch}`;
      fxl = fxBySize.get(key) || new FxLayer(cw, ch);
      fxBySize.delete(key); fxBySize.set(key, fxl);
      if (fxBySize.size > 2) fxBySize.delete(fxBySize.keys().next().value);
      rnd.fx = fxl;
      g = p = null;
    }
    viewport = { w: cw, h: ch, scaleX: w / cw, scaleY: h / ch };
    sizeDirty = false;
    return true;
  };
  const ro = typeof ResizeObserver === 'function' ? new ResizeObserver(() => { sizeDirty = true; }) : null;
  ro?.observe(box);
  const scene = () => SCENES[cfg.act] || SCENES.atk;
  const build = () => {
    const S = scene(), id = cfg.id, stage = S.ride ? 3 : cfg.stage;
    const cid = Object.hasOwn(CHARS, cfg.cid || "") ? cfg.cid : "deepseek";
    g = new Game({ mode: "solo", seed, fx: fxl, opt: { map: "grass" } });
    fxl.clearAll && fxl.clearAll();
    p = g.addPlayer({ id: 1, cid, name: "", local: true, kit: { tal: {}, eq: {}, cards: [], pet: { id, stage, skin: cfg.skin || null } } });
    g.roomIdx = 0;
    g.loadRoom(0, { kind: "boss" }, roomTemplate ? { map: copyMap(roomTemplate.map), ground: roomTemplate.ground } : null);
    if (!roomTemplate) roomTemplate = { map: copyMap(g.map), ground: g.ground };
    g.banner = null;
    g.enemies.length = 0;
    g.updateFlow = () => {}; // no waves, no room clear: the demo owns its foes
    g.phase = "fight";
    const c = g.map.center;
    center = { x: c.x, y: c.y };
    const range = PET_ATTACK_RANGE[id];
    if (S.ride) {
      p.x = c.x + pick(S.px, id);
      p.y = c.y + RIDE_DY; // riders stand lower so the skill name over their head stays in the crop
      p.face = 0;
      toggleMount(g, p);
    } else {
      // the girl waits below the crop (still within the pet's aggro range of the foes); the pet stands at its attack range from the foes
      p.x = c.x - 60;
      p.y = c.y + 160;
      p.face = 0;
      // pet and foes are centred on the crop: the pet at its attack range from the front foe
      Object.assign(p.pet, { x: c.x - range / 2 + 6, y: c.y, face: 0, room: 0, returning: false });
    }
    p.hp = p.maxHp = 999;
    const F = pick(S.foes, id);
    home = [];
    for (let i = 0; i < F.n; i++) {
      let x, y;
      if (F.ring) {
        const a = (i / F.n) * Math.PI * 2 + 0.4;
        x = p.x + Math.cos(a) * F.ring;
        y = p.y + Math.sin(a) * F.ring * 0.75;
      } else {
        const k = F.n > 1 ? i / (F.n - 1) - 0.5 : 0;
        x = c.x + (F.dx ?? range / 2 - 8) + (i % 2) * 22;
        y = c.y + (S.ride ? RIDE_DY : 0) + k * F.spread * 2;
      }
      home.push({ x, y });
    }
    spawn();
    const q = p.pet;
    q.attackCd = cfg.act === "atk" ? 0.5 : 99;
    q.skillCd = cfg.act === "ult" ? 0.55 : 99;
    q.auraCd = 99; // 灵狐的清弹光环不属于这两个演示
    p.ult = cfg.act === "rideUlt" ? 1 : 0;
    dur = pick(S.dur, id);
    t = 0;
  };
  const spawn = () => {
    for (const h of home) {
      const e = g.spawnEnemy("slime", h.x, h.y, false, 0); // no spawn delay: the pet would turn back to the girl meanwhile
      e.hp = e.maxHp = 260;
      e.__home = h;
    }
  };
  const draw = (dt = 0) => {
    const S = scene();
    const cx = center.x + (S.ride ? -8 : 10), cy = center.y + (S.ride ? 8 : -16);
    rnd.cam.x = Math.round(cx - viewport.w / 2);
    rnd.cam.y = Math.round(cy - viewport.h / 2);
    rnd.draw(g, p, dt, viewport);
  };
  // This card is a small authored animation, not interactive combat. Keep
  // the real simulation/FX / poses, paint at 30Hz and don't duplicate frames
  // on a 60/120Hz display. The clock still advances by elapsed wall time.
  const INTERVAL = 1000 / 30;
  const schedule = () => { if (!raf && !stopped) raf = requestAnimationFrame(frame); };
  const frame = (now) => {
    raf = 0;
    if (stopped || !view.isConnected) { ro?.disconnect(); return; }
    if (document.hidden) { last = due = 0; schedule(); return; }
    if (now + 1 < due) { schedule(); return; }
    const dt = Math.max(0, Math.min(0.05, (last ? now - last : INTERVAL) / 1000)) * (cfg.speed || 1);
    last = now;
    due = due ? Math.max(due + INTERVAL, now + INTERVAL - 16) : now + INTERVAL;
    if ((sizeDirty || !ro) && !measure()) { schedule(); return; }
    setSfxMute(true);
    try {
      t += dt;
      if (t > dur || !g || p.dead) build();
      const inp = p.input;
      inp.mx = inp.my = 0;
      inp.aim = null;
      inp.atk = cfg.act === "rideAtk" && t > 0.35;
      if (cfg.act === "rideUlt" && t > 0.5 && p.ult >= 1) inp.ult = true;
      // keep the stage still: foes hold their spots, enemy shots vanish, the girl never falls
      for (const e of g.enemies) if (e.__home && !e.dead) (e.x = e.__home.x), (e.y = e.__home.y), (e.vx = e.vy = 0);
      g.bullets = g.bullets.filter((b) => b.side !== "e");
      p.hp = p.maxHp;
      if (g.enemies.every((e) => e.dead)) spawn();
      g.update(dt);
      g.slowmo = 0;
      p.hurtT = 0; // no red hurt wash over the demo
      fxl.update(dt);
      draw(dt);
    } catch (e) {
      console.warn("pet demo", cfg, e);
      return;
    } finally {
      setSfxMute(false);
    }
    schedule();
  };
  schedule();
  box.__demo = () => ({ g, p, cfg, viewport, fx: fxl }); // for tests
  const pause = () => {
    stopped = true; last = due = 0;
    ro?.disconnect();
    if (raf) cancelAnimationFrame(raf); raf = 0;
  };
  return {
    set(next) {
      cfg = { ...cfg, ...next };
      stopped = false;
      ro?.observe(box);
      sizeDirty = true;
      g = p = null;
      last = due = 0;
      schedule();
    },
    pause,
    stop() { pause(); ro?.disconnect(); for (const fx of fxBySize.values()) fx.clearAll(); fxBySize.clear(); rnd.fx = fxl = g = p = roomTemplate = null; },
  };
}
