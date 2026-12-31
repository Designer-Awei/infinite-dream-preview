// Arena generation (Brawl Stars style symmetric maps), tile art, collision and enemy flow fields.
import { T } from "./data.js";
import { rng } from "./util.js";
import { applyRoomRules, isCalmTile } from "./roomrules.js";
import { applyWallDamage } from './wallwear.js';

import { F, WALL, WATER, BUSH, CRATE, BARREL, paintLand, paintDetails } from "./terrain.js";
import { growGrass } from "./foliage.js";
export { F, WALL, WATER, BUSH, CRATE, BARREL };
export const CRATE_HP = 30, DRAGON_WALL_HP = CRATE_HP * 2;
export const SOLID = (t) => t === WALL || t === WATER || t === CRATE || t === BARREL;
export const BLOCKS_SHOT = (t) => t === WALL || t === CRATE || t === BARREL;
const LIFT = 14; // block height in px (3/4 view)
// Prop artwork and attack collision share these projected coordinates. The
// walkable tile grid remains unchanged (feet/ground physics).
export const PROP_LIFT = 8;
const CRATE_ART = Object.freeze({ x:2, y:2, w:28, h:35 });
export function propRect(tx, ty, t) {
  const x=tx*T,y=ty*T-PROP_LIFT;
  if(t===CRATE)return [x+CRATE_ART.x,y+CRATE_ART.y,x+CRATE_ART.x+CRATE_ART.w,y+CRATE_ART.y+CRATE_ART.h];
  if(t===BARREL)return [x+3.5,y+2,x+28.5,y+38];
  return null;
}
// Exact segment entry for a circle swept against a rectangle. Intersect the
// expanded slab once; only a grazing rounded corner needs a second test.
function rectEntry(ax,ay,dx,dy,l,t,r,b){
  let lo=0,hi=1;
  if(dx===0){if(ax<l||ax>r)return Infinity;}
  else {const a=(l-ax)/dx,c=(r-ax)/dx;lo=Math.max(lo,Math.min(a,c));hi=Math.min(hi,Math.max(a,c));}
  if(dy===0){if(ay<t||ay>b)return Infinity;}
  else {const a=(t-ay)/dy,c=(b-ay)/dy;lo=Math.max(lo,Math.min(a,c));hi=Math.min(hi,Math.max(a,c));}
  return lo<=hi?lo:Infinity;
}
function circleEntry(ax,ay,dx,dy,cx,cy,r){
  const x=ax-cx,y=ay-cy,c=x*x+y*y-r*r;
  if(c<=0)return 0;
  const a=dx*dx+dy*dy;
  if(!a)return Infinity;
  const b=x*dx+y*dy,disc=b*b-a*c;
  if(disc<0||b>=0)return Infinity;
  const u=(-b-Math.sqrt(disc))/a;
  return u>=0&&u<=1?u:Infinity;
}
export function propHitsAlong(m,ax,ay,bx,by,r=0){
  const hits=[],dx=bx-ax,dy=by-ay;
  const x0=Math.max(0,Math.floor((Math.min(ax,bx)-r)/T)),x1=Math.min(m.W-1,Math.floor((Math.max(ax,bx)+r)/T));
  const y0=Math.max(0,Math.floor((Math.min(ay,by)-r)/T)),y1=Math.min(m.H-1,Math.floor((Math.max(ay,by)+r+PROP_LIFT)/T));
  for(let ty=y0;ty<=y1;ty++)for(let tx=x0;tx<=x1;tx++){
    const i=ty*m.W+tx,t=m.t[i];
    if((t!==CRATE&&t!==BARREL)||m.crates?.[i]?.dead)continue;
    const [l,top,rr,bottom]=propRect(tx,ty,t);
    let u=rectEntry(ax,ay,dx,dy,l-r,top-r,rr+r,bottom+r);
    if(u===Infinity)continue;
    if(r>0){
      const x=ax+dx*u,y=ay+dy*u,cx=Math.max(l,Math.min(x,rr)),cy=Math.max(top,Math.min(y,bottom));
      if((x-cx)**2+(y-cy)**2>r*r+1e-9)u=circleEntry(ax,ay,dx,dy,cx,cy,r);
    }
    if(u!==Infinity)hits.push({i,t,u});
  }
  return hits.length>1?hits.sort((a,b)=>a.u-b.u||a.i-b.i):hits;
}

export const THEMES = [
  { // 数据草原
    name: "数据草原",
    g1: "#92c968", g2: "#83bd60", gHi: "#bcd96c", gLo: "#6da656", dirt: "#c8a26a", dirtLo: "#a8824e",
    top: "#e8c08a", topHi: "#fde3b0", front: "#b07a48", frontLo: "#8a5a34", ink: "#2a1a14",
    grass: ["#103f41", "#14644f", "#1e9967", "#56ca73", "#94de6e"],
    bush: "#3c9a3c", bushHi: "#5cc04e", bushLo: "#2a7a30", water: "#299edb", waterHi: "#79e8f7", waterLo: "#236fba", rim: "#f1d690",
    mud: "#9f6b46", mudHi: "#c5975e",
  },
  { // 显存冰原 (used by the boss room for contrast)
    name: "幻觉神殿",
    g1: "#8a7ac8", g2: "#8070bd", gHi: "#a090dc", gLo: "#6a5aa8", dirt: "#c4a6e0", dirtLo: "#9a80c0",
    top: "#d8d0f0", topHi: "#f4f0ff", front: "#8a7ab8", frontLo: "#62529a", ink: "#1e1430",
    grass: ["#4e2357", "#753887", "#aa58ae", "#ea83ca", "#ffafce"],
    bush: "#c85aa8", bushHi: "#f08ad0", bushLo: "#9a3a84", water: "#40d0e0", waterHi: "#a0f4ff", waterLo: "#2a98b8", rim: "#e8d8a8",
    mud: "#5a4a7a", mudHi: "#7a6aa0",
  },
  { // 显存冰原: snow field; the patches are slippery ice
    name: "显存冰原",
    g1: "#dbe8f4", g2: "#d2e1ef", gHi: "#f4faff", gLo: "#b4c8de", dirt: "#a8bcd4", dirtLo: "#8aa0bc",
    top: "#e6eef8", topHi: "#ffffff", front: "#8aa4c4", frontLo: "#6a84a8", ink: "#1a2238",
    grass: ["#213a78", "#2864a3", "#4699d1", "#78d7ef", "#d4f5ff"],
    bush: "#5a8ab0", bushHi: "#8ab8dc", bushLo: "#3a648a", water: "#2a6ab8", waterHi: "#7ab8f0", waterLo: "#1a4a8a", rim: "#f4faff",
    mud: "#9ad8f4", mudHi: "#e4f8ff", mudDot: "#6ab4e0", flowers: ["#ffffff", "#bfe8ff", "#d8c8ff"],
  },
  { // 算力熔炉: scorched factory floor; the glowing cracks are lava
    name: "算力熔炉",
    g1: "#5a4a48", g2: "#544442", gHi: "#76625c", gLo: "#3e302e", dirt: "#7a5a4a", dirtLo: "#5a3e32",
    top: "#8a7a74", topHi: "#b0a098", front: "#4a3a3a", frontLo: "#32262a", ink: "#140c0c",
    grass: ["#431e33", "#813535", "#c15039", "#f28142", "#ffbf60"],
    bush: "#7a4a3a", bushHi: "#a86a4a", bushLo: "#4e2e24", water: "#5a1a08", waterHi: "#ff8a2a", waterLo: "#2a0a04", rim: "#3a2a28",
    mud: "#d8481c", mudHi: "#ffc23a", mudDot: "#8a1e0a", flowers: ["#ffb04a", "#ff6a2a", "#ffe08a"],
  },
];

function cv(w, h) {
  const c = document.createElement("canvas");
  c.width = w;
  c.height = h;
  return c;
}

// --------------------------------------------------------------- generation
export function generateRoom(kind, seed, themeIdx = 0, gopt = {}) {
  const W = kind === "boss" ? 28 : kind === "shop" ? 22 : 30, H = kind === "boss" ? 18 : kind === "shop" ? 14 : 19;
  for (let attempt = 0; attempt < 30; attempt++) {
    const r = rng(seed + attempt * 7919);
    const m = { W, H, kind, seed, theme: themeIdx, hazard: gopt.hazard || "mud", t: new Uint8Array(W * H), mud: new Uint8Array(W * H), spikes: [], crates: {}, poison: [], decals: [] };
    const set = (x, y, v) => {
      if (x > 0 && y > 0 && x < W - 1 && y < H - 1) m.t[y * W + x] = v;
    };
    for (let x = 0; x < W; x++) (m.t[x] = WALL), (m.t[(H - 1) * W + x] = WALL);
    for (let y = 0; y < H; y++) (m.t[y * W] = WALL), (m.t[y * W + W - 1] = WALL);
    const spawn = { x: 3, y: Math.floor(H / 2) };
    const center = { x: Math.floor(W / 2), y: Math.floor(H / 2) };
    const mirror = (x, y, v) => {
      set(x, y, v);
      set(W - 1 - x, y, v);
      set(x, H - 1 - y, v);
      set(W - 1 - x, H - 1 - y, v);
    };
    if (kind === "combat") {
      const n = r.int(5, 8);
      for (let i = 0; i < n; i++) {
        const x = r.int(2, Math.floor(W / 2) - 1), y = r.int(2, Math.floor(H / 2) - 1);
        // ice / lava maps scatter more of their hazard patches
        const k = r.pick(["hwall", "vwall", "L", "block", "bush", "bush", "water", "crates", "mud", ...(gopt.hazard === "ice" || gopt.hazard === "lava" ? ["mud", "mud"] : [])]);
        if (k === "hwall") for (let j = 0; j < r.int(2, 5); j++) mirror(x + j, y, WALL);
        else if (k === "vwall") for (let j = 0; j < r.int(2, 4); j++) mirror(x, y + j, WALL);
        else if (k === "L") {
          const a = r.int(2, 4), b = r.int(2, 3);
          for (let j = 0; j < a; j++) mirror(x + j, y, WALL);
          for (let j = 0; j < b; j++) mirror(x, y + j, WALL);
        } else if (k === "block") for (let j = 0; j < 2; j++) for (let q = 0; q < 2; q++) mirror(x + j, y + q, WALL);
        else if (k === "bush") {
          const w = r.int(2, 4), h = r.int(2, 3);
          // Keep the previous RNG sequence and obstacle priority, fill missing floor cells.
          for (let j = 0; j < w; j++) for (let q = 0; q < h; q++)
            if (r() > 0.15 || m.t[(y+q)*W+x+j]===F) mirror(x + j, y + q, BUSH);
        } else if (k === "water") {
          const w = r.int(2, 3), h = r.int(1, 2);
          for (let j = 0; j < w; j++) for (let q = 0; q < h; q++) mirror(x + j, y + q, WATER);
        } else if (k === "crates") {
          for (let j = 0; j < r.int(1, 3); j++) mirror(x + j, y, CRATE);
        } else if (k === "mud") {
          for (let j = -1; j < 2; j++) for (let q = -1; q < 2; q++) if (r() > 0.25) {
            const xs = [x + j, W - 1 - x - j], ys = [y + q, H - 1 - y - q];
            for (const a of xs) for (const b of ys) if (a > 0 && b > 0 && a < W - 1 && b < H - 1) m.mud[b * W + a] = 1;
          }
        }
      }
      // barrels and hazards
      const nb = r.int(1, 2);
      for (let i = 0; i < nb; i++) mirror(r.int(3, Math.floor(W / 2) - 2), r.int(2, H - 3), BARREL);
      if (r() < 0.7) {
        const sx = r.int(5, Math.floor(W / 2) - 2), sy = r.int(2, H - 3);
        m.spikes.push({ x: sx, y: sy }, { x: W - 1 - sx, y: H - 1 - sy });
      }
    } else if (kind === "boss") {
      for (const [x, y] of [[6, 4], [W - 7, 4], [6, H - 5], [W - 7, H - 5]]) for (let j = 0; j < 2; j++) for (let q = 0; q < 2; q++) set(x + j, y + q, WALL);
      for (const [x, y] of [[3, 2], [W - 5, 2], [3, H - 4], [W - 5, H - 4]]) for (let j = 0; j < 2; j++) for (let q = 0; q < 2; q++) set(x + j, y + q, BUSH);
      for (const [x, y] of [[W / 2 - 1, 2], [W / 2, H - 3]]) set(x | 0, y | 0, CRATE);
    } else if (kind === "shop") {
      for (let x = 3; x < W / 2; x += 4)
        for (let j = 0; j < 2; j++) for (let k = 0; k < 2; k++) mirror(x+j,2+k,BUSH);
      for (const [x, y] of [[2, 2], [W - 3, 2], [2, H - 3], [W - 3, H - 3]]) set(x, y, WALL);
    }
    // clear spawn & center
    const clear = (cx, cy, rr) => {
      for (let y = cy - rr; y <= cy + rr; y++) for (let x = cx - rr; x <= cx + rr; x++) if (x > 0 && y > 0 && x < W - 1 && y < H - 1) {
        m.t[y * W + x] = F;
        m.mud[y * W + x] = 0;
      }
    };
    clear(spawn.x, spawn.y, 2);
    clear(W - 1 - spawn.x, spawn.y, 1);
    clear(center.x, center.y, kind === "boss" || gopt.koth ? 3 : 2);
    m.spikes = m.spikes.filter((s) => m.t[s.y * W + s.x] === F);
    // layout rules (hazards vs river, barrels, spikes, a safe path): fix what can be fixed, otherwise roll again
    m.spawnT = spawn;
    m.centerT = center;
    if (!applyRoomRules(m) && attempt < 29) continue;
    // connectivity
    const seen = flood(m, spawn.x, spawn.y);
    let open = 0, reached = 0;
    for (let i = 0; i < W * H; i++) if (!SOLID(m.t[i])) {
      open++;
      if (seen[i]) reached++;
    }
    if (reached < open && attempt < 29) continue;
    for (let i = 0; i < W * H; i++) if (!SOLID(m.t[i]) && !seen[i]) m.t[i] = WALL;
    for (let i = 0; i < W * H; i++) if (m.t[i] === CRATE || m.t[i] === BARREL) m.crates[i] = { hp: m.t[i] === CRATE ? CRATE_HP : 12 };
    trimRoomGrass(m);
    // decals (flowers, pebbles, tufts)
    for (let i = 0; i < W * H * 0.18; i++) {
      const x = r.int(1, W - 2), y = r.int(1, H - 2);
      if (m.t[y * W + x] === F && !m.mud[y * W + x]) m.decals.push({ x: x * T + r.int(4, 28), y: y * T + r.int(4, 28), k: r.int(0, 4) });
    }
    m.spawn = { x: spawn.x * T + T / 2, y: spawn.y * T + T / 2 };
    m.center = { x: center.x * T + T / 2, y: center.y * T + T / 2 };
    m.pxW = W * T;
    m.pxH = H * T;
    // spawn spots for enemies: open tiles far from the player spawn
    m.spots = [];
    for (let y = 1; y < H - 1; y++) for (let x = 1; x < W - 1; x++) {
      const i = y * W + x;
      if (m.t[i] === F && !m.mud[i] && Math.abs(x - spawn.x) + Math.abs(y - spawn.y) > 9) m.spots.push({ x: x * T + T / 2, y: y * T + T / 2 });
    }
    m.itemSpots = [];
    for (let y = 2; y < H - 2; y++) for (let x = 2; x < W - 2; x++) if (isCalmTile(m, x, y)) m.itemSpots.push({ x: x * T + T / 2, y: y * T + T / 2 });
    return m;
  }
}

// Clear fragments left by intersecting props or a portal strip. A cell that
// belongs to a square can never be removed by this pass. Never run after burns.
export function trimRoomGrass({t,W}) {
  const square=i=>t[i]===BUSH && t[i+1]===BUSH && t[i+W]===BUSH && t[i+W+1]===BUSH;
  for(let i=0;i<t.length;i++) if(t[i]===BUSH &&
      !square(i) && !square(i-1) && !square(i-W) && !square(i-W-1)) t[i]=F;
}

function flood(m, sx, sy) {
  const { W, H } = m, seen = new Uint8Array(W * H), q = [sy * W + sx];
  seen[q[0]] = 1;
  while (q.length) {
    const i = q.pop(), x = i % W, y = (i / W) | 0;
    for (const [dx, dy] of [[1, 0], [-1, 0], [0, 1], [0, -1]]) {
      const nx = x + dx, ny = y + dy, j = ny * W + nx;
      if (nx < 0 || ny < 0 || nx >= W || ny >= H || seen[j] || SOLID(m.t[j])) continue;
      seen[j] = 1;
      q.push(j);
    }
  }
  return seen;
}

export const tileAt = (m, px, py) => {
  const x = Math.floor(px / T), y = Math.floor(py / T);
  if (x < 0 || y < 0 || x >= m.W || y >= m.H) return WALL;
  return m.t[y * m.W + x];
};
export const mudAt = (m, px, py) => {
  const x = Math.floor(px / T), y = Math.floor(py / T);
  return x >= 0 && y >= 0 && x < m.W && y < m.H && m.mud[y * m.W + x];
};

/** Move a circle (x,y,r) by dx,dy against solid tiles. flags: {fly, phase} */
export function moveCircle(m, e, dx, dy, fly = false, phase = false) {
  const solid = (t) => (phase ? false : fly ? t === WALL || t === CRATE || t === BARREL : SOLID(t));
  const r = e.r;
  const steps = Math.max(1, Math.ceil(Math.max(Math.abs(dx), Math.abs(dy)) / 8));
  let hit = false;
  for (let s = 0; s < steps; s++) {
    e.x += dx / steps;
    hit = pushOut(m, e, r, solid) || hit;
    e.y += dy / steps;
    hit = pushOut(m, e, r, solid) || hit;
  }
  // keep inside the room
  e.x = Math.max(T + r, Math.min(m.pxW - T - r, e.x));
  e.y = Math.max(T + r, Math.min(m.pxH - T - r, e.y));
  return hit;
}
function pushOut(m, e, r, solid) {
  let hit = false;
  const x0 = Math.floor((e.x - r) / T), x1 = Math.floor((e.x + r) / T), y0 = Math.floor((e.y - r) / T), y1 = Math.floor((e.y + r) / T);
  for (let ty = y0; ty <= y1; ty++) for (let tx = x0; tx <= x1; tx++) {
    if (tx < 0 || ty < 0 || tx >= m.W || ty >= m.H) continue;
    if (!solid(m.t[ty * m.W + tx])) continue;
    const cx = Math.max(tx * T, Math.min(e.x, tx * T + T)), cy = Math.max(ty * T, Math.min(e.y, ty * T + T));
    const ddx = e.x - cx, ddy = e.y - cy, d2 = ddx * ddx + ddy * ddy;
    if (d2 < r * r) {
      hit = true;
      if (d2 > 0.0001) {
        const d = Math.sqrt(d2), k = (r - d) / d;
        e.x += ddx * k;
        e.y += ddy * k;
      } else {
        // center inside the tile: push along the shortest axis
        const l = e.x - tx * T, rr = tx * T + T - e.x, u = e.y - ty * T, dd = ty * T + T - e.y, mn = Math.min(l, rr, u, dd);
        if (mn === l) e.x = tx * T - r;
        else if (mn === rr) e.x = tx * T + T + r;
        else if (mn === u) e.y = ty * T - r;
        else e.y = ty * T + T + r;
      }
    }
  }
  return hit;
}

/** Line of sight between two points (walls/crates block, water doesn't). */
export function los(m, ax, ay, bx, by, blocks = BLOCKS_SHOT) {
  const d = Math.hypot(bx - ax, by - ay), n = Math.ceil(d / 10);
  for (let i = 1; i < n; i++) {
    const t = i / n;
    if (blocks(tileAt(m, ax + (bx - ax) * t, ay + (by - ay) * t))) return false;
  }
  return true;
}

/** BFS distance field from target positions (array of {x,y}) over walkable tiles. */
export function flowField(m, targets, previous) {
  const { W, H, t } = m, size=W*H, max=m.flowMax || 0;
  // Each actor owns its distances. Synchronous searches can share the map's
  // scratch queue, including pet searches interleaved with the enemy field.
  const D=previous?.length===size ? previous : new Int16Array(size);
  const q=m.flowQueue || (m.flowQueue=new Int32Array(size));
  D.fill(-1);
  let head=0,tail=0;
  for(const p of targets){
    const i=Math.floor(p.y/T)*W+Math.floor(p.x/T);
    if(i>=0 && i<size && D[i]<0){ D[i]=0; q[tail++]=i; }
  }
  while(head<tail){
    const i=q[head++], x=i%W, d=D[i]+1;
    if(max && d>max) continue;
    if(x+1<W && D[i+1]<0 && !SOLID(t[i+1])) { D[i+1]=d; q[tail++]=i+1; }
    if(x>0 && D[i-1]<0 && !SOLID(t[i-1])) { D[i-1]=d; q[tail++]=i-1; }
    if(i+W<size && D[i+W]<0 && !SOLID(t[i+W])) { D[i+W]=d; q[tail++]=i+W; }
    if(i>=W && D[i-W]<0 && !SOLID(t[i-W])) { D[i-W]=d; q[tail++]=i-W; }
  }
  return D;
}
// The original BFS remains the reference and handles untracked/foreign maps.
// An internal actor-owned field can be reused at its existing refresh instant
// only when every source tile and the entire raw map topology match exactly.
// Comparing raw 32-bit words is cheap, includes even direct tile writes (saved
// cracks, props, networks), and avoids relying on a manual invalidation counter.
const flowMemo = new WeakMap();
function flowWords(t) {
  return t.byteOffset % 4 === 0 ? new Uint32Array(t.buffer,t.byteOffset,t.length >>> 2) : null;
}
function sameTopology(t, memo) {
  const a=memo.words, b=memo.snapshotWords;
  let i=0;
  if(a&&b) {
    for(let j=0;j<a.length;j++) if(a[j]!==b[j]) return false;
    i=a.length*4;
  }
  for(;i<t.length;i++) if(t[i]!==memo.snapshot[i])return false;
  return true;
}
export function flowFieldCached(m,targets,previous) {
  const t=m.t;
  // Full 256×256 comparison was slower in the measured continent fixture;
  // only use this exact memo on compact rooms, where it had a clear win.
  if(!(t instanceof Uint8Array)||t.length>4096)return flowField(m,targets,previous);
  const memo=previous&&flowMemo.get(previous), count=targets.length;
  const valid=!!memo&&memo.map===m&&memo.tiles===t&&memo.W===m.W&&memo.H===m.H&&memo.max===(m.flowMax||0);
  const targetKey=p=>Math.floor(p.y/T)*m.W+Math.floor(p.x/T);
  let unchanged=valid&&memo.keys.length===count;
  if(unchanged)for(let j=0;j<count;j++)if(memo.keys[j]!==targetKey(targets[j])){unchanged=false;break}
  if(unchanged&&sameTopology(t,memo))return previous;
  const D=flowField(m,targets,previous);
  const next=valid&&D===previous?memo:{map:m,tiles:t,W:m.W,H:m.H,max:m.flowMax||0,keys:[],snapshot:new Uint8Array(t.length),words:flowWords(t)};
  if(!next.snapshotWords)next.snapshotWords=flowWords(next.snapshot);
  next.keys.length=count;
  for(let j=0;j<count;j++) next.keys[j]=targetKey(targets[j]);
  next.snapshot.set(t);
  flowMemo.set(D,next);
  return D;
}
// Constant order is intentional: ties retain the same direction as before.
const FLOW_DX=[1,-1,0,0,1,1,-1,-1], FLOW_DY=[0,0,1,-1,1,-1,1,-1];
/** Direction to walk along a flow field from (x,y). */
export function flowDir(m, D, x, y) {
  const tx = Math.floor(x / T), ty = Math.floor(y / T), W = m.W;
  const here = D[ty * W + tx];
  let best = here < 0 ? 9999 : here, bx = 0, by = 0;
  for(let i=0;i<8;i++){
    const dx=FLOW_DX[i],dy=FLOW_DY[i],nx=tx+dx,ny=ty+dy;
    if (nx < 0 || ny < 0 || nx >= W || ny >= m.H) continue;
    const v = D[ny * W + nx];
    if (v < 0) continue;
    if (dx && dy && (D[ty * W + nx] < 0 || D[ny * W + tx] < 0)) continue; // no corner cutting
    if (v < best) {
      best = v;
      bx = dx;
      by = dy;
    }
  }
  if (!bx && !by) return null;
  // aim for the next tile's center
  const cx = (tx + bx) * T + T / 2, cy = (ty + by) * T + T / 2, l = Math.hypot(cx - x, cy - y) || 1;
  return [(cx - x) / l, (cy - y) / l];
}

// --------------------------------------------------------------- art
const cache = new Map();
function px(g, x, y, w, h, c) {
  g.fillStyle = c;
  g.fillRect(x, y, w, h);
}

/** Pre-render the floor layer of a room (ground, dirt paths, mud, water base, decals, spike plates). */
export function renderGround(m) {
  const th = THEMES[m.theme], c = cv(m.pxW, m.pxH), g = c.getContext("2d");
  const themeAt = () => th;
  paintLand(g,m,themeAt,0,0,m.W,m.H);
  paintDetails(g,m,themeAt,0,0,m.W,m.H,th);
  // spike plates
  for (const s of m.spikes) drawSpikePlate(g, s.x * T, s.y * T);
  return c;
}

function drawSpikePlate(g, X, Y) {
  px(g, X + 2, Y + 2, T - 4, T - 4, "#5a5a6a");
  px(g, X + 3, Y + 3, T - 6, T - 6, "#8a8a9a");
  px(g, X + 3, Y + 3, T - 6, 1, "#b0b0c0");
  for (let i = 0; i < 3; i++) for (let j = 0; j < 3; j++) px(g, X + 7 + i * 8, Y + 7 + j * 8, 3, 3, "#3a3a46");
}
export function drawSpikes(g, X, Y, up) {
  // up: 0..1 how far the spikes are out
  if (up <= 0) return;
  const h = Math.round(9 * up);
  for (let i = 0; i < 3; i++) for (let j = 0; j < 3; j++) {
    const x = X + 8 + i * 8, y = Y + 9 + j * 8;
    g.fillStyle = "#2a2a34";
    g.fillRect(x - 1, y - h - 1, 3, h + 1);
    g.fillStyle = "#e8eef8";
    g.fillRect(x, y - h, 1, h);
    g.fillStyle = "#ffffff";
    g.fillRect(x, y - h - 1, 1, 1);
  }
}

/** A wall block sprite for a neighbor mask. Returns canvas T x (T+LIFT), drawn at (X, Y - LIFT). */
export function wallSprite(theme, mask, damage=0) {
  damage=Math.round(Math.max(0,Math.min(1,damage))*20)/20;
  const key = "w" + theme + "_" + mask+'_'+damage;
  if (cache.has(key)) return cache.get(key);
  const th = THEMES[theme], c = cv(T, T + LIFT), g = c.getContext("2d");
  const L = mask & 1, Rr = mask & 2, U = mask & 4, D = mask & 8; // neighbors that are walls
  // A broad bevel and a recessed foot make the walkable side readable at phone scale.
  const top = g.createLinearGradient(0, 0, 7, T);
  top.addColorStop(0, shade(th.top, .09));
  top.addColorStop(1, shade(th.top, -.065));
  px(g, 0, 0, T, T + LIFT, th.frontLo);
  if (!D) {
    const side = g.createLinearGradient(0, T, 0, T+LIFT);
    side.addColorStop(0, th.front);
    side.addColorStop(.76, th.frontLo);
    side.addColorStop(1, shade(th.frontLo, -.33));
    px(g, 1, T, T-2, LIFT-1, side);
    px(g, 2, T+1, 2, LIFT-4, "#ffffff25");
    px(g, 6, T+4, 9, 3, "#ffffff18");
    px(g, 21, T+7, 6, 2, "#20142921");
    px(g, 0, T+LIFT-2, T, 2, "#1e173853");
  }
  const left=L ? 0 : 1, right=Rr ? 0 : 1, y=U ? 0 : 1;
  g.fillStyle=th.topHi;
  g.beginPath(); g.roundRect(left,y,T-left-right,T-y-1,4); g.fill();
  g.fillStyle=top;
  g.beginPath(); g.roundRect(left+1,y+2,T-left-right-2,T-y-3,3); g.fill();
  px(g, 5, y+2, 7, 1, "#ffffff45");
  px(g, 3, T-2, T-6, 2, "#381d3e22");
  if (!L) px(g, 0, 4, 1, T+LIFT-6, "#18133049");
  if (!Rr) px(g, T-1, 4, 1, T+LIFT-6, "#18133064");
  applyWallDamage(g,damage,T,T+LIFT);
  cache.set(key, c);
  return c;
}
function neighborMask(m, x, y, tile) {
  const W = m.W, at = (a, b) => a >= 0 && b >= 0 && a < W && b < m.H && m.t[b * W + a] === tile;
  return (at(x - 1, y) ? 1 : 0) | (at(x + 1, y) ? 2 : 0) | (at(x, y - 1) ? 4 : 0) | (at(x, y + 1) ? 8 : 0);
}
export const wallMask = (m, x, y) => neighborMask(m, x, y, WALL);
export const bushMask = (m, x, y) => neighborMask(m, x, y, BUSH);

export function crateSprite(kind) {
  const key = "c" + kind;
  if (cache.has(key)) return cache.get(key);
  const c = cv(T, T + 10), g = c.getContext("2d");
  if (kind === "crate") {
    px(g, CRATE_ART.x, CRATE_ART.y, CRATE_ART.w, CRATE_ART.h, "#643628");
    px(g, 4, 4, 24, 14, "#ffca77");
    px(g, 6, 6, 20, 9, "#c57b3c");
    px(g, 6, 7, 20, 7, "#e69e51");
    px(g, 6, 10, 20, 1, "#bc703a");
    px(g, 4, 18, 24, 16, "#bd6532");
    px(g, 7, 21, 18, 10, "#8c4426");
    px(g, 8, 22, 16, 8, "#a9572e");
    for (let k=0;k<8;k++) {
      px(g,8+2*k,28-k,3,3,"#de8d44");
      px(g,8+2*k,21+k,3,3,"#e0944e");
    }
    px(g,4,18,24,2,"#f4aa56");
    px(g,4,32,24,2,"#de8943");
    for (const x of [5,25]) for (const y of [18,32]) px(g,x,y,2,2,"#744331");
  } else {
    const body=g.createLinearGradient(4,0,28,0);
    for (const [t,col] of [[0,"#812538"],[.28,"#ff684c"],[.55,"#e8413e"],[1,"#882339"]]) body.addColorStop(t,col);
    const cap=(y,w,h,col)=>{
      g.fillStyle=col; g.beginPath(); g.ellipse(16,y,w,h,0,0,Math.PI*2); g.fill();
    };
    cap(32,12,6,"#572338");
    px(g,4,9,24,22,body);
    cap(30,12,5,body);
    for (const y of [17,28]) {
      cap(y+2,12.5,4.5,"#55273e");
      cap(y,12.5,4.5,"#38405b");
      cap(y-1,12,3.5,body);
    }
    cap(9,12,6,"#98283d"); cap(8,12,5.5,"#ff9664"); cap(8,9,3.7,"#c73d3e");
    cap(9,8,2.8,"#ed5142");
    px(g,10,5,4,2,"#84283c");
    px(g,11,22,10,5,"#ffd256");
    for(let j=0;j<4;j++) for(let k=0;k<3;k++) px(g,11+j*3-k,22+k*2,1,2,"#63273a");
  }
  cache.set(key, c);
  return c;
}

/** Keep the original small shrubs on the lobby pedestal. */
export function lobbyShrub(theme, variant) {
  const key = "b" + theme + "_" + variant;
  if (cache.has(key)) return cache.get(key);
  const th = THEMES[theme], c = cv(T + 8, T + 14), g = c.getContext("2d"), r = rng(variant * 977 + 13);
  const blobs = [];
  for (let i = 0; i < 6; i++) blobs.push([r.int(8, T), r.int(10, T + 4), r.int(7, 10)]);
  const disc = (x, y, rad, col) => {
    g.fillStyle = col;
    for (let yy = -rad; yy <= rad; yy++) {
      const w = Math.floor(Math.sqrt(rad * rad - yy * yy));
      g.fillRect(x - w, y + yy, w * 2, 1);
    }
  };
  for (const [x, y, rr] of blobs) disc(x, y, rr + 1, th.ink);
  for (const [x, y, rr] of blobs) disc(x, y, rr, th.bushLo);
  for (const [x, y, rr] of blobs) disc(x - 1, y - 2, rr - 2, th.bush);
  for (const [x, y, rr] of blobs) disc(x - 2, y - 4, Math.max(2, rr - 6), th.bushHi);
  for (let i = 0; i < 6; i++) px(g, r.int(4, T + 2), r.int(4, T), 2, 1, shade(th.bushHi, 0.25));
  cache.set(key, c);
  return c;
}

/** Sprite cache includes live edge exposure, so a burnt neighbour opens a new fringe. */
export function bushSprite(theme, variant, mask = 0) {
  const key = "grass_" + theme + "_" + variant + "_" + mask;
  if (!cache.has(key)) cache.set(key, growGrass(THEMES[theme], variant, mask));
  return cache.get(key);
}

export function shade(hex, k) {
  const n = parseInt(hex.slice(1), 16);
  let r = (n >> 16) & 255, g = (n >> 8) & 255, b = n & 255;
  if (k > 0) (r += (255 - r) * k), (g += (255 - g) * k), (b += (255 - b) * k);
  else (r *= 1 + k), (g *= 1 + k), (b *= 1 + k);
  return "#" + ((1 << 24) | (Math.round(r) << 16) | (Math.round(g) << 8) | Math.round(b)).toString(16).slice(1);
}
export { LIFT };
