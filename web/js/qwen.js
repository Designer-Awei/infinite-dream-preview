import { CHARS } from "./data.js";
import { los, tileAt, BLOCKS_SHOT } from "./map.js";
const alive = (e) => e && !e.dead && !e.downed && !e.hidden && !(e.spawnT > 0);
const point = (e) => [e.x, e.y - (e.kind === "player" ? 16 : e.r)];
const foes = (g, p) => (g.pvp ? g.players.filter((o) => o !== p) : g.enemies);
const ok = (p) => p && !p.dead && !p.downed;
const reach = (g, p, d, x = p.x, y = p.y) =>
  foes(g, p).filter((e) => alive(e) && Math.hypot(e.x - x, e.y - y) <= d && los(g.map, x, y, e.x, e.y));
function visual(g, v) {
  (g.quills ??= []).push({ ...v, start: g.time });
  if (g.mode === "host") {
    const { e, ...fx } = v;
    g.emit({ t: "qfan", fx, enemy: e?.id, player: e?.kind === "player" });
  }
}
function collect(g, p, n) {
  if (p.cid !== "qwen" || !n) return;
  const k = p.feathers || 0;
  p.feathers = Math.min(k + n, 3);
  if (p.feathers > k) {
    g.text(p.x, p.y - 72, "金羽 +" + (p.feathers - k), "#ffef85", 1, 0.66);
    visual(g, { type: "star", x: p.x, y: p.y - 34, dur: 0.35 });
  }
}
// A blade can hit once per leg. Only a successful catch grants a stack.
export function blade(g, b, dt) {
  const p = g.player(b.owner);
  if (!ok(p) || b.t > 3) return true;
  if (!g.host && !b.pred) {
    // Remote shots follow the host snapshot, local shots are predicted.
    (b.path ??= []).unshift([b.x, b.y]);
    b.path.length = Math.min(b.path.length, 8);
    b.x += b.vx * dt;
    b.y += b.vy * dt;
    return b.life <= 0;
  }
  if (!b.rangeQ) {
    b.rangeQ = CHARS.qwen.atk.range * p.st.range;
    b.travel = 0;
    b.speedQ = Math.hypot(b.vx, b.vy);
    b.path = [];
  }
  b.path.unshift([b.x, b.y]);
  b.path.length = Math.min(8, b.path.length);
  const targets = g.host ? foes(g, p) : [];
  const steps = Math.max(1, Math.ceil((dt * b.speedQ * 1.35) / 4));
  for (let j = 0; j < steps; j++) {
    const d = (b.speedQ * dt) / steps;
    if (b.back) {
      const dx = p.x - b.x,
        dy = p.y - 20 - b.y,
        r = Math.hypot(dx, dy);
      if (r <= Math.max(6, d * 1.35)) {
        if (g.host && b.returnHit && !b.fusion) collect(g, p, 1);
        return true;
      }
      b.vx = (dx / r) * b.speedQ * 1.35;
      b.vy = (dy / r) * b.speedQ * 1.35;
    }
    const nx = b.x + (b.vx * dt) / steps,
      ny = b.y + (b.vy * dt) / steps;
    if (BLOCKS_SHOT(tileAt(g.map, nx, ny + b.h))) {
      if (b.back) return true;
      const ti = Math.floor((ny + b.h) / 32) * g.map.W + Math.floor(nx / 32);
      if (g.host && g.map.crates[ti]) g.damageTile(ti, b.dmg, p);
      b.back = true;
      b.hits.clear();
      continue;
    }
    b.x = nx;
    b.y = ny;
    b.travel += d;
    for (const e of targets) {
      if (
        !alive(e) ||
        b.hits.has(e.id) ||
        Math.hypot(nx - e.x, ny - e.y + (e.kind === "player" ? 16 : e.r)) > b.r + e.r + 2
      )
        continue;
      b.hits.add(e.id);
      const loss = g.hit(e, b.dmg * (b.back ? 0.75 : 1), { p, elem: b.elem, x: nx, y: ny });
      if (b.back && loss > 0) b.returnHit = true;
      visual(g, { type: "star", x: nx, y: ny, dur: 0.18 });
    }
    if (!b.back && b.travel >= b.rangeQ) {
      b.back = true;
      b.hits.clear();
    }
  }
  return false;
}
export function unfold(g, p, a, pw) {
  const x = p.x,
    y = p.y - 16,
    r = 164,
    half = Math.PI / 3;
  visual(g, { type: "fan", x, y, r, a, half, dur: 0.56 });
  if (!g.host) return;
  g.after(0.18, () => {
    if (!ok(p)) return;
    let n = 0;
    for (const e of foes(g, p)) {
      const dx = e.x - x,
        dy = e.y - e.r - y,
        d = Math.hypot(dx, dy);
      if (
        !alive(e) ||
        d > r + e.r ||
        dx * Math.cos(a) + dy * Math.sin(a) < d * Math.cos(half) ||
        !los(g.map, x, y + 16, e.x, e.y)
      )
        continue;
      if (!g.hit(e, 12 * pw, { p, elem: "ink", x, y })) continue;
      n++;
      if (e.kind === "player") e.buff.slow = 2;
      else {
        e.slowT = 2;
        e.slowK = 0.4;
      }
      visual(g, { type: "star", x: e.x, y: e.y - e.r, dur: 0.26 });
    }
    collect(g, p, n);
  });
}
export function canDive(g, p) {
  return reach(g, p, 285).length > 0;
}
// Spread across visible targets, then choose the healthiest survivor for the final fan.
export function summit(g, p) {
  const targets = reach(g, p, 285).sort((a, b) => a.hp - b.hp || a.id - b.id);
  if (!targets.length) return;
  const count = 3 + (p.feathers || 0),
    x = p.x,
    y = p.y - 30;
  p.feathers = 0;
  const routes = Array.from({ length: count }, (_, i) => {
    const e = targets[i % targets.length],
      bend = (i - (count - 1) / 2) * 26;
    const fan = {
      type: "seek",
      x,
      y,
      e,
      end: point(e),
      bend,
      delay: i * 0.045,
      dur: 0.9,
      arrival: 0.64 + i * 0.045,
    };
    visual(g, fan);
    g.after(fan.arrival, () => {
      fan.impact = point(e);
      if (!ok(p) || !g.host || !alive(e)) return;
      g.hit(e, 9, { p, elem: "ink", x, y, noUltGain: true });
      visual(g, { type: "star", x: e.x, y: e.y - e.r, dur: 0.28 });
    });
    return fan;
  });
  g.after(0.9, () => {
    if (!ok(p)) return;
    const e = reach(g, p, 285).sort((a, b) => b.hp - a.hp || a.id - b.id)[0];
    if (!e) return;
    const cx = e.x - Math.sign(e.x - p.x || 1) * 38,
      cy = e.y - e.r - 86;
    for (const q of routes) {
      const [x0, y0] = alive(q.e) ? point(q.e) : q.impact || point(q.e);
      visual(g, { type: "merge", x: x0, y: y0, end: [cx, cy], dur: 0.38, bend: q.bend * 0.34 });
    }
    g.after(0.38, () => {
      if (!ok(p)) return;
      const target = alive(e) ? e : reach(g, p, 285).sort((a, b) => b.hp - a.hp)[0];
      if (!target) return;
      const [tx, ty] = point(target);
      visual(g, { type: "dive", x: cx, y: cy, end: [tx, ty], e: target, dur: 0.54, bend: 0 });
      g.after(0.54, () => {
        if (!ok(p) || !g.host) return;
        const r = p.core ? 64 : 48,
          px = target.x,
          py = target.y;
        for (const t of reach(g, p, r, px, py)) g.hit(t, p.core ? 40 : 30, { p, elem: "ink", noUltGain: true });
        g.shake = Math.max(g.shake, 5);
        visual(g, { type: "burst", x: px, y: py - target.r, r, dur: 0.56 });
        g.vfx("impacts/crit-hit", px, py - target.r, {
          life: 0.32,
          palette: ["#472467", "#a45639", "#e88332", "#ffb93e", "#ffe779", "#fffbd3", "#ffffff"],
        });
      });
    });
  });
}
