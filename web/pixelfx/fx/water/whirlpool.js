// The swirl's texture (streaks laid along a differentially wound flow, light on the brightest pixels) is adapted
// from Sprite Fusion's open-source black hole (https://www.spritefusion.com/pixel-art-vfx/black-hole), MIT License, Copyright (c) 2026 Hugo Duprez.
import { fit, cycle, clamp, smooth, TAU, WHITE } from "../../core/index.js";
import { WATER } from "./_lib.js";

export const meta = {
  name: "Whirlpool",
  desc: "Seen from above, dark water winds into a vortex: foam arms spiral in, darkening as they're drawn down into a deep eye with a lit far rim, flecks of foam circling in after them.",
  tags: ["water", "whirlpool", "vortex", "maelstrom", "swirl", "top-down", "loop"],
  size: [128, 84],
  origin: [64, 42],
  duration: 3,
  loop: true,
  fps: 30,
  bg: "dark",
  options: { palette: WATER, seed: 5, radius: 60 },
};

const D = meta.duration, SY = 0.6, K = 2.4, EYE = 0.16;

// The three foam waves repeat every turn. Tabulate their narrow peaks
// instead of evaluating three high powers at every pixel of every frame.
const N = 16384, SCALE = N / TAU, MASK = N - 1;
const sine = new Float32Array(N), wave1 = new Float32Array(N), wave2 = new Float32Array(N), wave3 = new Float32Array(N);
for (let i = 0; i < N; i++) {
  const v = 0.5 + 0.5 * Math.cos(i / SCALE);
  sine[i] = Math.sin(i / SCALE);
  wave1[i] = v ** 26;
  wave2[i] = v ** 34 * 0.7;
  wave3[i] = v ** 30 * 0.8;
}
function foam(s, th, rho, phase) {
  const a = th + K * s + phase, b = th + K * 1.35 * s + phase * 2;
  const one = wave1[Math.round((7 * a + 0.9 * sine[Math.round((3 * a + s * 4) * SCALE) & MASK]) * SCALE) & MASK];
  const two = wave2[Math.round((11 * b + 1.3) * SCALE) & MASK];
  const three = wave3[Math.round(17 * (th + K * 0.8 * s + phase * 3) * SCALE) & MASK] * Math.max(0, 1 - (rho - EYE) * 2.2);
  const dash = 0.55 + 0.45 * sine[Math.round((s * 22 - phase * 4 + a * 2) * SCALE) & MASK];
  return (one + two + three) * dash;
}

// Keep polar coordinates, water opacity and foam envelope for a stationary
// cast. Index by world pixel so scrolling into view fills only missing cells.
const fields = new WeakMap();
function fieldFor(p, o, R) {
  if (p.sn !== 0 || p.cs !== 1 || p.fx !== 1 || R > 100) return null;
  let f = fields.get(o);
  if (!f || f.x !== p.tx || f.y !== p.ty || f.r !== R) {
    const w = Math.ceil(R * 2) + 3, h = Math.ceil(R * SY * 2) + 3;
    f = { x:p.tx, y:p.ty, r:R, w, offset:(Math.ceil(R * SY) + 1)*w + Math.ceil(R) + 1, data:new Float32Array(w * h * 6) };
    fields.set(o, f);
  }
  return f;
}

export function draw(p, t, o) {
  const R = Math.max(1, o.radius ?? 60), C = fit(o.palette, 8), ph = t / D, ry = R * SY;
  const field = fieldFor(p, o, R), data = field?.data, phase = ph * TAU;
  p.shade(-R, -ry, R, ry, (x, y, out) => {
    const i = field ? (Math.floor(y) * field.w + Math.floor(x) + field.offset) * 6 : 0;
    let rho = data?.[i], th, s, alpha, sheen, weight;
    if (!rho) {
      const dx = x / R, dy = y / ry;
      rho = Math.sqrt(dx * dx + dy * dy);
      if (data) data[i] = rho;
      if (rho > 1) return;
      th = Math.atan2(dy, dx);
      s = Math.log(Math.max(rho, 0.02));
      const k = (rho - EYE) / (1 - EYE);
      alpha = (0.75 - 0.25 * k) * (1 - smooth(0.8, 1, k));
      sheen = k > 0.3 && k < 0.8 ? 0.18 * Math.sin(Math.PI * (k - 0.3) / 0.5) : 0;
      weight = (1 - smooth(0.62, 1, k)) * Math.min(1, (k - 0.08) * 4) * (0.45 + 0.55 * Math.sin(Math.PI * Math.min(1, k * 1.25)));
      if (data) {
        data[i+1] = th; data[i+2] = s; data[i+3] = alpha;
        data[i+4] = sheen; data[i+5] = weight;
      }
    } else {
      if (rho > 1) return;
      th = data[i+1]; s = data[i+2]; alpha = data[i+3];
      sheen = data[i+4]; weight = data[i+5];
    }
    if (rho < EYE) {
      const far = -y / ry / rho, wall = (rho / EYE - 0.35) / 0.65;
      if (far > 0) out.c = wall > 0.8 ? (far > 0.6 ? C[5] : C[4]) : wall > 0.45 ? C[3] : wall > 0.15 ? C[2] : C[0];
      else out.c = wall > 0.85 && far > -0.5 ? C[2] : C[0];
      return;
    }
    const k = (rho - EYE) / (1 - EYE);
    p.blend(x, y, k < 0.25 ? C[0] : C[1], alpha);
    if (sheen) p.blend(x, y, C[2], sheen);
    if (k < 0.035) {
      const g = 0.5 + 0.5 * Math.cos(th * 9 - phase * 6);
      out.c = g > 0.7 ? WHITE : g > 0.3 ? C[6] : C[4];
      return;
    }
    if (weight <= 0.04) return;
    const I = foam(s, th, rho, phase) * weight;
    if (I > 0.12) {
      out.c = I > 0.75 ? WHITE : I > 0.45 ? C[6] : I > 0.25 ? C[5] : C[4];
      if (I > 0.25) (out.l = C[5]), (out.k = 0.08 + 0.14 * Math.min(1, I));
    }
  });
  // flecks of foam drawn round and in along the arms, each a short streak along its path
  cycle(t, D, 30, o.seed, (g) => g.range(1.2, 2.2), (age, life, r) => {
    const u = age / life, rho = 0.8 - 0.62 * u * u, a0 = r.range(0, TAU), th = a0 - K * Math.log(rho);
    const ang = th - age * (1.5 + 2.2 / rho), x = Math.cos(ang) * rho * R, y = Math.sin(ang) * rho * ry;
    const ang2 = ang + 0.12 / rho, x2 = Math.cos(ang2) * rho * R, y2 = Math.sin(ang2) * rho * ry;
    if (u > 0.85 && r.next() < (u - 0.85) * 6) return;
    p.line(x2, y2, x, y, u < 0.2 ? C[5] : u < 0.6 ? WHITE : C[6]);
  });
  // glints winking on the foam
  cycle(t, D, 8, o.seed + 3, (g) => g.range(0.25, 0.45), (age, life, r) => {
    const rho = r.range(0.35, 0.8), th = r.range(0, TAU) - age * 2.5, k = Math.sin((Math.PI * age) / life);
    const x = Math.cos(th) * rho * R, y = Math.sin(th) * rho * ry;
    if (foam(Math.log(rho), th, rho, phase) < 0.35) return;
    p.px(x, y, WHITE);
    if (k > 0.55) for (const [dx, dy] of [[1, 0], [-1, 0], [0, 1], [0, -1]]) p.px(x + dx, y + dy, C[6]);
    p.glow(x, y, 5, C[5], 0.4 * k);
  });
  // light: a cool sheen on the swirl, a glow off the eye's lit rim
  p.glow(0, 0, R * 0.9, C[4], 0.2);
  p.glow(0, 0, R * EYE * 1.6 + 6, C[5], 0.28);
  p.glow(0, -ry * EYE * 0.8, 14, C[5], 0.32);
}
