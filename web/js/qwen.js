import { CHARS } from "./data.js";
import { los, tileAt, propHitsAlong, WALL } from "./map.js";
const alive = (e) => e && !e.dead && !e.downed && !e.hidden && !(e.spawnT > 0);
const point = (e) => [e.x, e.y - (e.kind === "player" ? 16 : e.r)];
const foes = (g, p) => (g.pvp ? g.players.filter((o) => o !== p) : g.enemies);
const ok = (p) => p && !p.dead && !p.downed;
// Only the ultimate's target selection ignores walls. Blast occlusion stays local to the impact.
const candidates = (g, p) =>
  foes(g, p).filter(e => alive(e) && Math.hypot(e.x - p.x, e.y - p.y) <= 285);
function visual(g, v) {
  (g.quills ??= []).push({ ...v, start: g.time });
  if (g.mode === "host") {
    const { e, ...fx } = v;
    g.emit({ t: "qfan", fx, enemy: e?.id, player: e?.kind === "player" });
  }
}
// A blade can hit once per leg.
export function blade(g, b, dt) {
  const p = g.player(b.owner);
  if (!ok(p) || (!b.back && b.t > 3)) return true;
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
      if (r <= Math.max(6, d * 1.35)) return true;
      b.vx = (dx / r) * b.speedQ * 1.35;
      b.vy = (dy / r) * b.speedQ * 1.35;
    }
    const nx = b.x + (b.vx * dt) / steps,
      ny = b.y + (b.vy * dt) / steps;
    const tile = tileAt(g.map, nx, ny + b.h);
    const props=propHitsAlong(g.map,b.x,b.y,nx,ny,b.r);
    if (b.back && g.host) {
      // Each returning blade damages each visible prop once.
      b.tileHits ??= new Set();
      for(const {i:ti} of props)if(!b.tileHits.has(ti)){
        b.tileHits.add(ti);
        g.damageTile(ti, b.dmg * 0.75, p);
      }
    } else if (!b.back && (tile===WALL||props.length)) {
      const hit=props[0];
      if (g.host && hit && (tile!==WALL || tileAt(g.map,b.x+(nx-b.x)*hit.u,b.y+(ny-b.y)*hit.u+b.h)!==WALL)) g.damageTile(hit.i, b.dmg, p);
      b.back = true;
      b.hits.clear();
      continue;
    }
    b.x = nx;
    b.y = ny;
    b.travel += d;
    const hitTargets=g.host&&!g.pvp&&g.enemyCandidates?g.enemyCandidates(nx,ny,b.r+2,true,true,true):targets;
    for (const e of hitTargets) {
      if (
        !alive(e) ||
        b.hits.has(e.id) ||
        Math.hypot(nx - e.x, ny - e.y + (e.kind === "player" ? 16 : e.r)) > b.r + e.r + 2
      )
        continue;
      b.hits.add(e.id);
      g.hit(e, b.dmg * (b.back ? 0.75 : 1), { p, elem: b.elem, x: nx, y: ny });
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
  const cos = Math.cos(a), sin = Math.sin(a), edge = Math.cos(half);
  function inside(tx, ty, radius, groundY) {
    const dx = tx - x, dy = ty - y, d = Math.hypot(dx, dy);
    return d <= r + radius && dx * cos + dy * sin >= d * edge &&
      los(g.map, x, y + 16, tx, groundY);
  }
  // Intercept close shots immediately and incoming shots as the fan fully opens.
  function sweep() {
    let sparks = 0;
    g.bullets = g.bullets.filter(b => {
      const hostile = b.side === "e" || (g.pvp && b.side === "p" && b.owner != null && b.owner !== p.id);
      if (!hostile || !inside(b.x, b.y, 0, b.y + (b.h || 0))) return true;
      if (++sparks <= 10) visual(g, { type: "star", x: b.x, y: b.y, dur: 0.22 });
      return false;
    });
  }
  sweep();
  g.after(0.18, () => {
    if (!ok(p)) return;
    sweep();
    for (const e of foes(g, p)) {
      if (!alive(e) || !inside(e.x, e.y - e.r, e.r, e.y)) continue;
      if (!g.hit(e, 12 * pw, { p, elem: "ink", x, y })) continue;
      if (e.kind === "player") e.buff.slow = 2;
      else {
        e.slowT = 2;
        e.slowK = 0.4;
      }
      visual(g, { type: "star", x: e.x, y: e.y - e.r, dur: 0.26 });
    }
    // Use the same fan geometry for destructible props; the tile itself must not block its own hit.
    // Walls occlude the fan, adjacent breakables do not shield each other.
    g.hitTilesIn(x, y, r, 12 * pw, p, [a, half], { visible: (cx, cy) => los(g.map, x, y + 16, cx, cy, t => t === WALL) });
  });
}
export function canDive(g, p) {
  return candidates(g, p).length > 0;
}
// Spread across eligible targets, then choose the healthiest survivor for the final fan.
export function summit(g, p) {
  const targets = candidates(g, p).sort((a, b) => a.hp - b.hp || a.id - b.id);
  if (!targets.length) return;
  const count = 6,
    x = p.x,
    y = p.y - 30;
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
    const e = strongest(g, p);
    if (!e) return;
    const cx = e.x - Math.sign(e.x - p.x || 1) * 38,
      cy = e.y - e.r - 86;
    for (const q of routes) {
      const [x0, y0] = alive(q.e) ? point(q.e) : q.impact || point(q.e);
      visual(g, { type: "merge", x: x0, y: y0, end: [cx, cy], dur: 0.38, bend: q.bend * 0.34 });
    }
    g.after(0.38, () => {
      if (!ok(p)) return;
      const target = alive(e) ? e : strongest(g, p);
      if (target) strike(g, p, target, cx, cy, false);
    });
  });
}

function strongest(g, p) {
  return candidates(g, p).sort((a, b) => b.hp - a.hp || a.id - b.id)[0];
}

function strike(g, p, target, x, y, echo) {
  const dur = echo ? 0.42 : 0.54;
  visual(g, { type: "dive", x, y, end: point(target), e: target, dur, bend: 0, echo });
  g.after(dur, () => {
    if (!ok(p) || !g.host) return;
    const r = p.core ? 64 : 48, damage = p.core && !echo ? 40 : 30;
    const px = target.x, py = target.y;
    for (const t of foes(g, p)) {
      if (alive(t) && Math.hypot(t.x - px, t.y - py) <= r && los(g.map, px, py, t.x, t.y))
        g.hit(t, damage, { p, elem: "ink", noUltGain: true });
    }
    // The landing blast is also an area attack, with local wall occlusion and no ultimate recharge.
    g.hitTilesIn(px, py, r, damage, p, undefined, { visible: (cx, cy) => los(g.map, px, py, cx, cy, t => t === WALL), source: { noUltGain: true } });
    g.shake = Math.max(g.shake, 5);
    visual(g, { type: "burst", x: px, y: py - target.r, r, dur: 0.56 });
    g.vfx("impacts/crit-hit", px, py - target.r, {
      life: 0.32,
      palette: ["#472467", "#a45639", "#e88332", "#ffb93e", "#ffe779", "#fffbd3", "#ffffff"],
    });
    if (p.core && !echo) {
      const next = strongest(g, p);
      if (next) strike(g, p, next, next.x + Math.sign(next.x - p.x || 1) * 38, point(next)[1] - 74, true);
    }
  });
}
