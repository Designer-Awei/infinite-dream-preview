// pixelfx bridge: live effects drawn into two pixel frames (behind / in front of characters),
// composited into canvases each frame (color normally, light additively).
import { createFrame, clearFrame, createFx, painterFor, setSimHz } from "../pixelfx/core/index.js";
import { VIEW_W, VIEW_H } from "./data.js";
import { FX_MODS } from "./fxmods.js";
import { mountedShield, PET_FIRE_PAL } from './pets.js';
import { skinPalette } from './petskins.js';
import { flyingMount } from './petcombat.js';
import { A } from './assets.js';

// a shield bubble big enough for the whole figure (head, wings, tail; not the hp bar): measured once per hero sprite
function heroShield(p) {
  const set = p && A.girls[p.cid];
  if (!set) return null;
  if (set.__shield) return set.__shield;
  const k = set.k || 1, H = (set.foot - (set.top || 0)) / k;
  let half = 0;
  for (const v of ['front', 'back', 'side']) {
    const c = set.views[v], d = c.getContext('2d').getImageData(0, 0, c.width, c.height).data;
    for (let y = 0; y < c.height; y++) for (let x = 0; x < c.width; x++) if (d[(y * c.width + x) * 4 + 3]) half = Math.max(half, Math.abs(x + 0.5 - c.width / 2) / k);
  }
  const r = Math.ceil(Math.max(half + 3, H / 2 + 4));
  return (set.__shield = { r, cy: -Math.round(H / 2 + 1) });
}

export const FX_IDS = [
  "fire/fire-tornado",
  "water/splash", "water/wave-crash", "water/whirlpool", "water/bubbles",
  "fire/fire-breath", "explosions/plasma-explosion", "explosions/small-explosion", "explosions/implosion",
  "lightning/zap-hit", "lightning/lightning-strike", "lightning/thunderclap",
  "holy/divine-shield", "holy/heal", "holy/heal-aoe", "holy/sunburst", "holy/holy-pillar", "holy/smite",
  "arcane/rune-circle", "arcane/magic-circle-cast", "arcane/portal", "arcane/mana-burst", "arcane/star-fall",
  "shadow/hex-sigil", "shadow/eclipse", "shadow/dark-explosion", "shadow/black-hole",
  "nature/poison-cloud", "nature/toxic-puddle",
  "spawn/poof", "spawn/spawn-portal", "spawn/respawn-beam", "scifi/warp-in",
  "pickups/collect-burst", "pickups/loot-beam", "pickups/chest-open",
  "ui/confetti", "impacts/hit-spark", "impacts/crit-hit", "impacts/shield-block",
  "status/burning", "status/slowed", "status/stunned", "status/haste", "status/frozen", "status/poisoned",
  "ice/frost-nova", "scifi/force-field", "explosions/cartoon-pow", "explosions/dirt-explosion",
];

const mods = {};
export async function loadFx() {
  Object.assign(mods, FX_MODS);
}

let MAX = 40;
// big screen-filling effects: overlapping ults used to stack 3-4 of each (rune circles of radius ~90 px painted
// every frame), which is what made phones heat up; keep the newest few and drop the oldest of the same kind
const HEAVY = new Set([
  "fire/fire-tornado",
  "arcane/rune-circle", "holy/holy-pillar", "arcane/magic-circle-cast", "arcane/star-fall", "arcane/portal",
  "shadow/eclipse", "shadow/black-hole", "shadow/hex-sigil", "water/whirlpool", "water/wave-crash",
  "holy/sunburst", "holy/heal-aoe", "lightning/thunderclap", "ice/frost-nova", "scifi/force-field",
  "nature/poison-cloud", "fire/fire-breath", "explosions/plasma-explosion", "explosions/implosion",
]);
// Simultaneous summons and impacts use the same local animation at each
// location. Keep their individual lifetimes, draw order and additive lights.
// The padding includes sparks that travel beyond the authored sprite box.
const REPEATED = new Set(["spawn/spawn-portal", "explosions/small-explosion", "arcane/rune-circle", "ice/frost-nova"]);
function stampEffect(f, target, tick) {
  const group = f.group, [cx, cy] = f.meta.origin;
  const x = Math.round(f.options.x) - cx - 16, y = Math.round(f.options.y) - cy - 16;
  const src = group.frame;
  if (group.tick !== tick) {
    group.tick = tick;
    clearFrame(src);
    src.ox = x; src.oy = y;
    if (src.dirty) {
      src.dirty[0] = src.w;
      src.dirty[1] = src.h;
      src.dirty[2] = src.dirty[3] = -1;
    }
    src.lit = false;
    f.draw(src);
  }
  const b = src.dirty;
  if (!b || b[2] < 0) return;
  // Alternate the spray direction without moving the impact centre.
  const dx = x - target.ox, dy = y - target.oy, dir = f.reflect ? -1 : 1;
  const left = f.reflect ? src.w-1-b[2] : b[0], right = f.reflect ? src.w-1-b[0] : b[2];
  const x0 = Math.max(left, -dx), x1 = Math.min(right, target.w-1-dx);
  const y0 = Math.max(b[1], -dy), y1 = Math.min(b[3], target.h-1-dy);
  if (x1 < x0 || y1 < y0) return;
  const p = painterFor(target), D = p.D;
  D[0] = Math.min(D[0], dx+x0); D[1] = Math.min(D[1], dy+y0);
  D[2] = Math.max(D[2], dx+x1); D[3] = Math.max(D[3], dy+y1);
  if (src.lit) target.lit = true;
  for (let j=y0; j<=y1; j++) {
    let from = j*src.w+(f.reflect ? src.w-1-x0 : x0), to = (j+dy)*target.w+dx+x0;
    for (let i=x0; i<=x1; i++, from+=dir, to++) {
      const c = src.color[from], l = src.light[from];
      if (c >>> 24 === 255) target.color[to] = c;
      else if (c) p.blendPx(x+i, y+j, c, (c >>> 24) / 255);
      if (!l) continue;
      const d = target.light[to];
      target.light[to] = !d ? l : (255 << 24) | Math.min(255, (l&255)+(d&255)) |
        (Math.min(255, ((l>>>8)&255)+((d>>>8)&255)) << 8) |
        (Math.min(255, ((l>>>16)&255)+((d>>>16)&255)) << 16);
    }
  }
}

const BUSY = 22;
export class FxLayer {
  constructor(w = VIEW_W, h = VIEW_H) {
    this.w = w;
    this.h = h;
    this.back = createFrame(w, h);
    this.front = createFrame(w, h);
    // heavy effects paint into their own pair of frames, refreshed at their authored 30 fps rather than every
    // display frame (and shifted with the camera in between): half the per-pixel glow work at 60 fps
    this.hback = createFrame(w, h);
    this.hfront = createFrame(w, h);
    // Shield shells belonging to flying riders must be drawn after their body.
    // Other front effects stay below the flying rider as before.
    this.airShield = createFrame(w, h);
    this.tick = 0;
    this.hback.at = this.hfront.at = 0;
    this.cam = [0, 0];
    this.list = [];
    this.petFx = new Map();
    const mk = () => {
      const c = document.createElement("canvas");
      c.width = w;
      c.height = h;
      return c;
    };
    this.cBack = mk();
    this.cFront = mk();
    this.cLightB = mk();
    this.cLightF = mk();
    this.cHB = mk();
    this.cHF = mk();
    this.cHLB = mk();
    this.cHLF = mk();
    this.cAirShield = mk();
    this.cAirLight = mk();
    // The painter owns these buffers for the lifetime of the layer. Empty light
    // pixels are transparent, equivalent to black in the additive pass.
    const view = a => new ImageData(new Uint8ClampedArray(a.buffer, a.byteOffset, a.byteLength), w, h);
    for (const frame of [this.back, this.front, this.hback, this.hfront, this.airShield]) {
      frame.colorImage = view(frame.color);
      frame.lightImage = view(frame.light);
    }
    this.enabled = true;
    // bright Brawl-Stars-like floors wash out under full additive light
    this.lightB = 0.4;
    this.lightF = 0.62;
  }
  /** low-effects mode for slow devices: fewer live effects, half-rate particle simulation */
  setLite(on) {
    this.lite = !!on;
    setSimHz(on ? 60 : 120);
  }
  clearAll() {
    this.list.length = 0;
    this.petFx.clear();
    this.hNew = true;
  }
  /** spawn an effect; o: {palette, angle, flip, light, layer, follow:{x,y}, dy, loop, life, scale} */
  spawn(id, x, y, o = {}) {
    const mod = mods[id];
    if (!mod || !this.enabled) return null;
    // route portals stand side by side (up to three at a fork): never let one evict another, even in low-effects mode
    const cap = id==='nature/earth-spike'?(this.lite?6:14):id==='fire/fire-tornado'||id==='arcane/portal'?4:HEAVY.has(id) ? (this.lite ? 1 : 2) : this.lite ? 4 : 8;
    // the same effect following the same unit (a shield recast while one is up): refresh it instead of stacking
    // copies — they would look the same and each costs a full repaint (perf: stacked shields were the top cost)
    if (o.follow && mod.meta.loop) for (let i = 0; i < this.list.length; i++) {
      const f = this.list[i];
      if (f.id !== id || f.follow !== o.follow || f.stopped) continue;
      if (String(f.options.palette) === String(o.palette ?? f.options.palette)) {
        if (f.life !== Infinity) f.life = Math.max(f.life, o.life ?? Infinity);
        return f;
      }
      this.list.splice(i, 1);
      break;
    }
    let n = 0, old = -1;
    for (let i = 0; i < this.list.length; i++) if (this.list[i].id === id) {
      if (old < 0) old = i;
      n++;
    }
    if (n >= cap) this.list.splice(old, 1);
    const max = this.lite ? 26 : MAX;
    while (this.list.length >= max) {
      const i = this.list.findIndex((f) => !f.meta.loop);
      if (i >= 0) this.list.splice(i, 1);
      else return null;
    }
    const opts = { x, y, seed: (Math.random() * 1000) | 0 };
    for (const k of ["palette", "angle", "flip", "light", "reach", "radius", "width", "height", "spread", "speed", "hop", "rays", "shafts", "size", "stone", "text"]) if (o[k] !== undefined) opts[k] = o[k];
    if (o.opts) Object.assign(opts, o.opts);
    const fx = createFx(mod, opts);
    if (REPEATED.has(id) && !o.follow && !o.skip && !o.opts && !o.angle &&
        o.width === undefined && o.reach === undefined && o.size === undefined) {
      fx.batchKey = JSON.stringify([o.layer, o.palette, o.life, o.speed2, o.light, o.flip]);
      const first = n && this.list.find(f => f.id === id && f.t === 0 && !f.stopped && f.batchKey === fx.batchKey);
      if (first) {
        const [w,h] = mod.meta.size;
        fx.group = first.group ??= { frame: createFrame(w+32, h+32), count: 1 };
        fx.reflect = id !== "arcane/rune-circle" && fx.group.count++ % 2 === 1;
      }
    }
    fx.id = id;
    const stop = fx.stop;
    fx.stop = function () { this.stopped = true; return stop.apply(this, arguments); };
    fx.heavy = HEAVY.has(id) || id === "explosions/small-explosion" || id === "spawn/spawn-portal";
    fx.layer = o.layer || "front";
    if (fx.heavy) (fx.layer === "back" ? this.hback : this.hfront).fresh = true;
    fx.follow = o.follow || null;
    fx.baseRadius=fx.options.radius;
    fx.dy = o.dy || 0;
    fx.dx = o.dx || 0;
    fx.life = o.life ?? Infinity;
    fx.speed = o.speed2 || 1;
    if (o.skip) fx.update(o.skip);
    this.list.push(fx);
    return fx;
  }
  update(dt) {
    for (let i = this.list.length - 1; i >= 0; i--) {
      const f = this.list[i];
      f.update(dt * f.speed);
      if (f.follow) {
        if (f.follow.dead || f.follow.gone) f.stop();
        f.options.x = f.follow.x + f.dx;
        f.options.y = f.follow.y + f.dy;
        if(f.id==='holy/divine-shield'){
          const shield=mountedShield(f.follow),fit=!shield&&heroShield(f.follow);
          f.options.radius=shield?shield.radius:fit?fit.r:f.baseRadius;
          f.options.cy=fit?fit.cy:undefined;
          if(shield){f.options.x=shield.x;f.options.y=shield.y;}
        }
      }
      f.life -= dt;
      if (f.life <= 0) {
        f.stop();
        f.life = Infinity;
      }
      if (f.done()) this.list.splice(i, 1);
    }
  }
  // Field IDs survive cooperative snapshots; visual objects stay local, never serialized.
  syncPetFields(game) {
    const active=new Set();
    for(const f of game.petFields||[]){
      if(f.kind!=='tornado'||f.life<=0)continue;
      const p=game.player(f.owner);if(!p?.mounted||p.pet?.id!=='dragon'||p.dead||p.downed)continue;
      active.add(f.id);let fx=this.petFx.get(f.id);
      if(!fx||!this.list.includes(fx)){
        const pal=skinPalette(p.pet.skin,'dragon',PET_FIRE_PAL,f.t+f.id*.37); // 异色 dragon: its tornadoes in the skin's colours
        fx=this.spawn('fire/fire-tornado',f.x,f.y,{height:94,radius:f.r,follow:f,layer:'front',skip:f.t%2,...(pal?{palette:pal}:{})});
        if(fx)this.petFx.set(f.id,fx);
      }
      if(fx){fx.follow=f;fx.options.x=f.x;fx.options.y=f.y;}
    }
    for(const [id,fx] of this.petFx)if(!active.has(id)){fx.follow=null;fx.stop();this.petFx.delete(id);this.hNew=true;}
  }
  /** start a frame: clear (only what was drawn last frame) & position at camera */
  begin(camX, camY) {
    const cx = Math.round(camX), cy = Math.round(camY), now = performance.now();
    this.tick++;
    this._clear(this.back);
    this._clear(this.front);
    this._clear(this.airShield);
    this.back.ox = this.front.ox = this.cam[0] = cx;
    this.back.oy = this.front.oy = this.cam[1] = cy;
    this.airShield.ox=cx;this.airShield.oy=cy;this.airShieldUsed=false;
    // Schedule the two expensive passes independently. With a backlog,
    // refresh the older one first, so a slow paint cannot force another
    // double paint on every rAF. New warnings and cuts always draw now.
    const pc = this.paintMs || 0, busy = this.list.length > BUSY || (this.busy ? pc > 3 : pc > 5);
    const force = this.hNew || busy !== this.busy;
    this.busy = busy;
    this.hNew = false;
    const interval = this.lite ? 48 : 30;
    const backAge = now - this.hback.at, frontAge = now - this.hfront.at;
    let reBack = force || this.hback.fresh || backAge >= interval;
    let reFront = force || this.hfront.fresh || frontAge >= interval;
    if (!force && busy && pc > 8 && reBack && reFront) {
      if (!this.hfront.fresh && (this.hback.fresh || backAge > frontAge)) reFront = false;
      else if (!this.hback.fresh) reBack = false;
    }
    if (reBack) {
      this._clear(this.hback);
      this.hback.ox = cx; this.hback.oy = cy; this.hback.at = now; this.hback.fresh = false;
    }
    if (reFront) {
      this._clear(this.hfront);
      this.hfront.ox = cx; this.hfront.oy = cy; this.hfront.at = now; this.hfront.fresh = false;
    }
    this.backUsed = this.frontUsed = false;
    const t0 = performance.now(), paints = reBack || reFront || !busy;
    for (const f of this.list) {
      if(f.id==='holy/divine-shield'&&f.follow&&!f.follow.dead&&!f.follow.downed&&flyingMount(f.follow)){
        this.airShieldUsed=true;f.draw(this.airShield);continue;
      }
      const back = f.layer === "back";
      if (f.heavy || busy) {
        if (back ? reBack : reFront) {
          const target = back ? this.hback : this.hfront;
          if (f.group) stampEffect(f, target, this.tick);
          else f.draw(target);
        }
        continue;
      }
      if (back) this.backUsed = true;
      else this.frontUsed = true;
      f.draw(back ? this.back : this.front);
    }
    if (reBack) this._comp(this.hback, this.cHB, this.cHLB);
    if (reFront) this._comp(this.hfront, this.cHF, this.cHLF);
    // cost of a frame that actually painted (EMA), what the shedding above decides on
    if (paints) this.paintMs = (this.paintMs || 0) * 0.85 + (performance.now() - t0) * 0.15;
  }
  _clear(fr) {
    const b = fr.bbox;
    if (b === undefined) return clearFrame(fr); // first frame: unknown
    if (!b) return; // nothing was drawn last frame
    const w = this.w;
    if (b[2] - b[0] >= w / 2) {
      const from = b[1] * w + b[0], to = b[3] * w + b[2] + 1;
      fr.color.fill(0, from, to);
      fr.light.fill(0, from, to);
      return;
    }
    for (let y = b[1]; y <= b[3]; y++) {
      const o = y * w;
      fr.color.fill(0, o + b[0], o + b[2] + 1);
      fr.light.fill(0, o + b[0], o + b[2] + 1);
    }
  }
  painter(layer = "front") {
    if (layer === "back") this.backUsed = true;
    else this.frontUsed = true;
    const p = painterFor(layer === "back" ? this.back : this.front);
    p.place(0, 0);
    return p;
  }
  /**
   * composite a frame into its canvases — only the rectangle effects actually covered this frame: the copies,
   * uploads and the (additive) draws used to cover the whole screen twice per layer, every frame
   */
  _comp(frame, cColor, cLight) {
    const w = this.w, h = this.h, D = frame.dirty;
    if (!D || D[2] < 0) return (frame.bbox = null);
    const x0 = D[0], y0 = D[1], x1 = D[2], y1 = D[3], lit = !!frame.lit;
    D[0] = w, D[1] = h, D[2] = D[3] = -1, frame.lit = false;
    const bb = (frame.bbox = [x0, y0, x1, y1]), bw = x1 - x0 + 1, bh = y1 - y0 + 1;
    cColor.getContext("2d").putImageData(frame.colorImage, 0, 0, x0, y0, bw, bh);
    if (lit) cLight.getContext("2d").putImageData(frame.lightImage, 0, 0, x0, y0, bw, bh);
    bb.light = lit;
    return bb;
  }
  /** colours of the heavy frame (shifted by the camera move since it was painted) then this frame's, then lights */
  _blit(g, hframe, hc, hl, frame, cColor, cLight, used, k) {
    const hb = hframe.bbox, nb = used ? this._comp(frame, cColor, cLight) : (frame.bbox = null);
    if (!hb && !nb) return;
    const dx = hframe.ox - this.cam[0], dy = hframe.oy - this.cam[1];
    const put = (c, b, ox, oy) => {
      const bw = b[2] - b[0] + 1, bh = b[3] - b[1] + 1;
      g.drawImage(c, b[0], b[1], bw, bh, b[0] + ox, b[1] + oy, bw, bh);
    };
    if (hb) put(hc, hb, dx, dy);
    if (nb) put(cColor, nb, 0, 0);
    if ((hb && hb.light) || (nb && nb.light)) {
      g.globalCompositeOperation = "lighter";
      g.globalAlpha = k;
      if (hb && hb.light) put(hl, hb, dx, dy);
      if (nb && nb.light) put(cLight, nb, 0, 0);
      g.globalAlpha = 1;
      g.globalCompositeOperation = "source-over";
    }
  }
  drawBack(g) {
    this._blit(g, this.hback, this.cHB, this.cHLB, this.back, this.cBack, this.cLightB, this.backUsed, this.lightB);
  }
  drawFront(g) {
    this._blit(g, this.hfront, this.cHF, this.cHLF, this.front, this.cFront, this.cLightF, this.frontUsed, this.lightF);
  }
  drawAirShields(g) {
    this._blit(g,{bbox:null},null,null,this.airShield,this.cAirShield,this.cAirLight,this.airShieldUsed,this.lightF);
  }
}
