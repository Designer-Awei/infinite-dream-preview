import { hex } from "../pixelfx/core/index.js";
const [ink, violet, blue, sky, ice, bronze, amber, gold, ivory, white] = [
  "#201857",
  "#544ad6",
  "#2079ef",
  "#46ceff",
  "#b2f6ff",
  "#8c431b",
  "#f08b25",
  "#ffcf42",
  "#fff4ab",
  "#ffffff",
].map((x) => hex(x));
const [periwinkle, indigo, lilac, lavender, pearl] = ["#9096ff", "#6565cc", "#d1d9ff", "#aaaef6", "#ebe3fa"].map(
  (x) => hex(x),
);
const { sin, cos, PI } = Math;
function glint(P, x, y, r, c) {
  P.line(x - r, y, x + r, y, c);
  P.line(x, y - r * 1.5, x, y + r * 1.5, c);
  P.circle(x, y, r * 0.33, white);
  P.glow(x, y, r * 2.2, c, 0.62);
}
export function crescent(P, b) {
  const { x, y, back, path = [] } = b,
    c = back ? gold : sky,
    rot = Math.atan2(b.vy, b.vx) + 0.35 * sin(b.t * 23);
  for (let j = path.length - 1; j >= 0; j--) {
    const [u, v] = path[j],
      f = 1 - j / 8;
    P.circle(u, v, 4 * f, back ? amber : blue, f * 0.6);
    for (const s of [-1, 1])
      P.circle(u - sin(rot) * s * (6 - j * 0.44), v + cos(rot) * s * (6 - j * 0.44), f * 1.5, c, f);
  }
  P.glow(x, y, 18, c, 0.46);
  for (let j = 0; j <= 34; j++) {
    const t = j / 34,
      a = rot + (t - 0.5) * 3.62,
      k = sin(PI * t),
      d = b.r * 1.72;
    const X = x + cos(a) * d,
      Y = y + sin(a) * d;
    P.circle(X, Y, 3.4 * k + 1, ink);
    P.circle(X, Y, 3 * k + 0.4, back ? amber : blue);
    P.circle(X + cos(a) * 1.2 * k, Y + sin(a) * 1.2 * k, 1.9 * k, c);
    P.circle(X + cos(a) * 2.2 * k, Y + sin(a) * 2.2 * k, k + 0.22, white);
  }
  glint(P, x, y, 3, back ? ivory : ice);
}
function fan(P, q, u) {
  const fade = Math.min(1, 3 * (1 - u)),
    r = q.r * (1 - (1 - Math.min(1, u * 3.1)) ** 3);
  const h = q.half * Math.min(1, 0.18 + u * 2.55),
    pos = (a, d) => [q.x + d * cos(a), q.y + d * sin(a)];
  for (let j = 0; j < 10; j++) {
    const A = q.a - h + (j * h) / 5,
      B = A + h / 5;
    for (let i = 0; i < 30; i++) {
      const k = i / 30,
        a = A + (B - A) * k,
        d = r * (0.96 + 0.04 * sin(PI * k));
      if (i === 0 || i === 15) P.line(...pos(a, r * 0.53), ...pos(a, d - 17), sky, fade * 0.5);
      if (i % 3 === 0) P.line(...pos(a, d * 0.78), ...pos(a, d - 0.105 * r), violet, fade * 0.8);
      P.circle(...pos(a, d * 0.75), 1.3, sky, fade);
      P.circle(...pos(a, d * 0.62), 1, ice, fade);
      P.line(...pos(a, d - 13), ...pos(a, d - 2), k < 0.5 ? sky : ice, fade * 0.76);
      P.circle(...pos(a, d), 1.6, white, fade);
      P.dot(...pos(a, d - 17), gold, fade);
    }
    P.line(...pos(A, 10), ...pos(A, r * 0.97), gold, fade);
    if (j === 9) P.line(...pos(B, 10), ...pos(B, r * 0.97), gold, fade);
    if (u > 0.22) glint(P, ...pos((A + B) / 2, r * (1.02 + 0.12 * u)), 3 * fade, gold);
  }
}
// The same indigo edge, ivory folds and gold pivot as the hand-held fan.
// Draw from a pivot so that a closing fan never stretches its own ribs.
function foldingFan(P, x, y, a, r, open, time) {
  const h = 1.17 * open,
    c = cos(a),
    s = sin(a),
    n = r > 25 ? 13 : 9;
  const ox = x - c * r * 0.49,
    oy = y - s * r * 0.49;
  const pt = (angle, d) => [ox + d * cos(angle), oy + d * sin(angle)];
  P.glow(x, y, r * 0.78, sky, 0.36);
  P.shade(ox - r - 2, oy - r - 2, ox + r + 2, oy + r + 2, (X, Y, o) => {
    const dx = X - ox,
      dy = Y - oy,
      d = Math.hypot(dx, dy);
    if (d > r + 1) return;
    const u = Math.atan2(dy * c - dx * s, dx * c + dy * s);
    if (Math.abs(u) > h + 0.85 / Math.max(1, d)) return;
    const fold = (u / h + 1) * n * 0.5,
      f = fold - Math.floor(fold),
      edge = r * (0.963 + 0.037 * sin(f * PI));
    if (d > edge + 1) return;
    const seam = (Math.min(f, 1 - f) * 2 * h * d) / n;
    if (d > edge || Math.abs(u) > h) return ink;
    if (Math.abs(u) > h - 1.3 / r) return gold;
    if (d < r * 0.32) return seam < 0.76 ? gold : bronze;
    if (d < r * 0.38) return ivory;
    if (d > edge - 1.1) return ice;
    if (d > edge - 2.3) return ink;
    if (d > r * 0.85) return f < 0.48 ? blue : violet;
    if (d > r * 0.74) return f < 0.48 ? periwinkle : indigo;
    if (d > r * 0.58) return f < 0.48 ? lilac : lavender;
    return f < 0.48 ? white : pearl;
  });
  if (r > 25) {
    for (let i = 0; i <= n; i++) {
      const t = a - h + (2 * h * i) / n;
      P.line(...pt(t, 1), ...pt(t, r * 0.33), gold);
      P.line(...pt(t, r * 0.38), ...pt(t, r * 0.81), white, 0.42);
      if (i % 2) glint(P, ...pt(t, r * 0.84), 1.7, gold);
    }
  }
  const tip = pt(a + PI + 0.25 * sin(time * 12), r * 0.34);
  P.line(ox, oy, ...tip, ink);
  P.circle(...tip, r * 0.067, violet);
  P.circle(ox, oy, Math.max(2, r * 0.099), ink);
  P.circle(ox, oy, Math.max(1.4, r * 0.073), gold);
  P.circle(ox, oy, Math.max(0.6, r * 0.035), white);
}
function fly(P, q, t) {
  if (t < (q.delay || 0)) return;
  const phase = Math.min(1, (t - (q.delay || 0)) / ((q.arrival || q.dur) - (q.delay || 0))),
    big = q.type === "dive";
  const u = big ? Math.max(0, (phase - 0.31) / 0.69) ** 1.7 : phase;
  const [tx, ty] = q.e ? [q.e.x, q.e.y - q.e.r] : q.end,
    dx = tx - q.x,
    dy = ty - q.y;
  const pt = (f) => [
    q.x + dx * f + sin(PI * f) * (q.bend * 0.36),
    q.y + dy * f + sin(PI * f) * (q.bend - (big ? 21 : 22)),
  ];
  const [x, y] = pt(u),
    [mx, my] = pt(u - 0.05);
  for (let j = 1; j <= 18; j++) {
    const f = u - j * 0.018;
    if (f < 0) break;
    const [a, b] = pt(f),
      w = 1 - j / 19;
    P.circle(a, b, (big ? 8 : 3) * w, q.echo ? gold : q.type === "merge" ? violet : blue, w * 0.56);
    P.line(a, b, ...pt(f + 0.018), j < 7 ? ivory : sky, w);
    if (!(j % 4)) P.circle(a + sin(j) * 4, b + cos(j) * 6, 1.5, gold, w);
  }
  const angle = Math.atan2(y - my, x - mx);
  if (big) {
    const k = Math.min(1, phase / 0.31);
    foldingFan(P, x, y, -PI / 2 + (0.18 + u * 2.6) * Math.sign(dx || 1), 20 + 29 * k, 0.21 + 0.79 * k, t);
  } else if (q.type === "merge") {
    foldingFan(P, x, y, angle, 16 - 9 * u, 1 - 0.68 * u, t);
  } else {
    foldingFan(P, x, y, angle + 0.22 * sin(PI * u * 2), 17, 0.58 + 0.42 * Math.min(1, u * 4), t);
  }
}
export function paintQuills(P, g) {
  g.quills = (g.quills || []).filter((q) => g.time - q.start < q.dur);
  for (const q of g.quills) {
    const t = g.time - q.start,
      u = t / q.dur;
    if (q.type === "fan") fan(P, q, u);
    else if (q.type === "star") glint(P, q.x, q.y, 10 * (1 - u), gold);
    else if (q.type === "burst") {
      for (let i = 0; i < 16; i++) {
        const a = (i * PI) / 8,
          r = q.r * Math.sqrt(u) * (i % 2 ? 0.8 : 1.22);
        P.line(q.x + r * cos(a) * u, q.y + r * sin(a) * u, q.x + r * cos(a), q.y + r * sin(a), ivory, 1 - u);
        glint(P, q.x + r * cos(a), q.y + r * sin(a), 5 * (1 - u), i % 2 ? sky : gold);
      }
    } else fly(P, q, t);
  }
}
