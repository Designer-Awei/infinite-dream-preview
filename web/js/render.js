import {crescent,paintQuills} from "./qwenfx.js";
import { drawGrassRow, GrassMotion } from "./foliage.js";
// Draws the world: ground, y-sorted blocks/bushes/characters, pixelfx layers, bullets, overlays.
import { T, VIEW_W, VIEW_H, CHARS, ELEM, ITEMS, ENEMIES, RS, AFFIXES } from "./data.js";
import { A, silhouette } from "./assets.js";
import { WALL, WATER, BUSH, CRATE, BARREL, wallSprite, wallMask, crateSprite, bushSprite, bushMask, drawSpikes, tileAt, THEMES, LIFT, PROP_LIFT, renderGround, DRAGON_WALL_HP } from "./map.js";
import { clamp, TAU, dist } from "./util.js";
import { input } from "./input.js";
import { hex, createFrame, painterFor } from "../pixelfx/core/index.js";
import { icon } from "./icons.js";
import { drawPet, drawMountedPet, warmMount, mountedHeadHeight, mountedAttackOrigin, mountedAimOrigin, drawPetFields, drawPetAfterimages, petLine } from "./pets.js";
import { DRAGON_FIREBALL, FOX_RIDE_RANGE } from './petdata.js';
import { petTint } from "./petskins.js";
import { flyingMount } from './petcombat.js';
import { NPCS } from "./route.js";
import { drawWorldGround, drawMiniHud, tileTheme, tileHazard, wallTheme, refreshWorldTiles, drawWorldFloor, worldLabels, worldSprites, drawRegionFx, windAt } from "./world.js";
import { verdictCells } from "./enemies.js";
import { halo, drawTitlePlate } from "./titles.js";

const shovelIcon = (k) => icon("shovel_" + k);
const HC = new Map();
const H = (c) => {
  let v = HC.get(c);
  if (v === undefined) HC.set(c, (v = hex(c)));
  return v;
};

// Bake the same pixel art once per enemy shot type. A barrage no longer
// turns a handful of small impacts into two full-screen CPU uploads.
const shots = new Map();
function shotSprite(r, color) {
  const key = color * 64 + r;
  let sprite = shots.get(key);
  if (sprite) return sprite;
  const mid = Math.ceil(r + 5), size = mid * 2;
  const frame = createFrame(size, size), p = painterFor(frame);
  p.circle(mid, mid, r + 1, H("#2a0a14"));
  p.circle(mid, mid, r, color);
  p.circle(mid - 1, mid - 1, Math.max(1, r - 3), H("#ffffff"));
  p.glow(mid, mid, r + 5, color, 0.35);
  const bake = pixels => {
    const c = document.createElement("canvas");
    c.width = c.height = size;
    c.getContext("2d").putImageData(new ImageData(new Uint8ClampedArray(pixels.buffer), size, size), 0, 0);
    return c;
  };
  sprite = { mid, body: bake(frame.color), light: bake(frame.light) };
  if (shots.size >= 64) shots.delete(shots.keys().next().value);
  shots.set(key, sprite);
  return sprite;
}

const FONT = "Cubic, 'PingFang SC', 'Microsoft YaHei', sans-serif";
export class Renderer {
  constructor(canvas, fx) {
    this.c = canvas;
    this.g = canvas.getContext("2d");
    this.g.imageSmoothingEnabled = false;
    this.fx = fx;
    this.cam = { x: 0, y: 0 };
    this.icons = {};
    this.shots = [];
    this.eliteLabels = new Map();
    this.hpBars = new Map();
    this.grassTick = 0;
    this.t = 0;
  }
  async warmHeroMovement(cid) {
    const set=A.girls[cid], seen=new Set(), frames=[];
    for(const [name,clip] of Object.entries(set?.clips||{})){
      if(!/^(idle|run)_/.test(name))continue;
      for(const c of clip)if(!seen.has(c)){seen.add(c);frames.push(c);}
    }
    for(let i=0;i<frames.length;){
      const end=performance.now()+5;
      do { const c=frames[i++]; c.__w ||= silhouette(c,"#ffffff"); c.__t ||= silhouette(c,ELEM[CHARS[cid].elem].glow); }
      while(i<frames.length&&performance.now()<end);
      if(i<frames.length)await new Promise(r=>setTimeout(r,0));
    }
  }
  follow(game, p, dt, snap = false) {
    if (!game.map) return;
    let tx = p ? p.x : game.map.pxW / 2, ty = p ? p.y - 24 : game.map.pxH / 2;
    if (p && p.target && !p.dead) {
      const k = p.target.boss ? 0.4 : 0.18;
      tx += (p.target.x - p.x) * k;
      ty += (p.target.y - 30 - p.y) * k;
    }
    tx -= VIEW_W / 2;
    ty -= VIEW_H / 2;
    tx = clamp(tx, -16, Math.max(-16, game.map.pxW - VIEW_W + 16));
    ty = clamp(ty, -LIFT - 24, Math.max(-24, game.map.pxH - VIEW_H + 8));
    if (game.map.pxW < VIEW_W) tx = (game.map.pxW - VIEW_W) / 2;
    if (game.map.pxH < VIEW_H) ty = (game.map.pxH - VIEW_H) / 2;
    const k = snap ? 1 : 1 - Math.pow(0.0008, dt);
    this.cam.x += (tx - this.cam.x) * k;
    this.cam.y += (ty - this.cam.y) * k;
  }

  draw(game, me, dt) {
    const g = this.g;
    g.imageSmoothingEnabled = false;
    this.t += dt;
    this.gameTime = game.time;
    if (this.vig && this.vig.width !== VIEW_W) this.vig = null;
    g.setTransform(RS, 0, 0, RS, 0, 0);
    g.fillStyle = "#1c2a1a";
    g.fillRect(0, 0, VIEW_W, VIEW_H);
    if (!game.map) return;
    const sh = game.shake, sx = sh ? (Math.random() - 0.5) * sh : 0, sy = sh ? (Math.random() - 0.5) * sh : 0;
    const cx = Math.round(this.cam.x + sx), cy = Math.round(this.cam.y + sy);
    game.view = { x0: cx - 220, y0: cy - 200, x1: cx + VIEW_W + 220, y1: cy + VIEW_H + 320 }; // (what is on screen, with room for tall art whose feet are below the edge)
    const m = game.map;
    // Bounded to the current view. Rebuild exposed edges after local or network burns.
    this.grassTick++;
    if(this.grassMap!==m) this.grassMotion=new GrassMotion(m);
    const walking=me && me.moving && !me.dead && !me.downed && !flyingMount(me);
    this.grassMotion.advance(me,dt,walking);
    if (this.grassMap!==m || m.groundDirty) {
      this.grassMap=m;
      this.grassRows=new Map();
    }
    // ground (梦境大陆: 16×16-tile canvases drawn on demand instead of one canvas for the whole map)
    if (m.world) {
      if (m.groundDirty) refreshWorldTiles(m), (m.groundDirty = false);
      drawWorldGround(g, m, cx, cy);
    }
    else {
      if(m.groundDirty){game.ground=renderGround(m);m.groundDirty=false;}
      const gx0 = Math.max(0, cx), gy0 = Math.max(0, cy);
      g.drawImage(game.ground, gx0, gy0, Math.min(VIEW_W, m.pxW - gx0), Math.min(VIEW_H, m.pxH - gy0), gx0 - cx, gy0 - cy, Math.min(VIEW_W, m.pxW - gx0), Math.min(VIEW_H, m.pxH - gy0));
    }
    g.translate(-cx, -cy);
    const tx0 = Math.max(0, Math.floor(cx / T) - 1), tx1 = Math.min(m.W - 1, Math.floor((cx + VIEW_W) / T) + 1);
    const ty0 = Math.max(0, Math.floor(cy / T) - 1), ty1 = Math.min(m.H - 1, Math.floor((cy + VIEW_H + LIFT) / T) + 1);
    const th = THEMES[m.theme];
    // Sparse, phase-shifted ripples and bubbles leave large stretches of quiet water.
    g.save();
    g.lineWidth = 1.2;
    g.lineCap = "round";
    for (let y=ty0; y<=ty1; y++) for (let x=tx0; x<=tx1; x++) {
      if (m.t[y*m.W+x]!==WATER) continue;
      const hash = Math.imul((x*7789 ^ y*7919) + 123, 0x9e3779b1) >>> 0;
      if (hash%5 > 1) continue;
      const phase = (this.t*.42 + hash%397/91) % 2;
      if (phase > 1) continue;
      const X=x*T+10+hash%13, Y=y*T+10+(hash>>8&11);
      g.globalAlpha=.72*Math.sin(phase*TAU/2);
      g.strokeStyle=m.world ? THEMES[0].waterHi : th.waterHi;
      g.beginPath();
      const a=2+phase*7;
      g.ellipse(X,Y,a,a*.42,0,.12,2.96);
      g.stroke();
      g.fillStyle=g.strokeStyle;
      g.beginPath();
      g.arc(X+2,Y-5*phase,1.6-phase,0,TAU);
      g.fill();
    }
    g.restore();
    // Destructible props cast short live shadows, so the ground clears with the prop.
    g.fillStyle = "#15243e44";
    g.beginPath();
    for (let y=ty0; y<=ty1; y++) for (let x=tx0; x<=tx1; x++) {
      const t=m.t[y*m.W+x];
      if(t===CRATE) g.roundRect(x*T+4,y*T+10,T-2,T-4,4);
      if(t===BARREL) { g.moveTo(x*T+33,y*T+27); g.ellipse(x*T+19,y*T+27,14,8,0,0,TAU); }
    }
    g.fill();
    // live hazard floor: lava glows and bubbles, ice glints
    if (m.hazard !== "mud" || m.biome) {
      for (let y = ty0; y <= ty1; y++) for (let x = tx0; x <= tx1; x++) if (m.mud[y * m.W + x]) {
        const hz = tileHazard(m, y * m.W + x);
        if (hz === "mud") continue;
        if (hz === "sand" || hz === "bog" || hz === "wind") {
          const X = x * T, Y = y * T, ph = this.t + x * 1.7 + y * 2.3;
          if (hz === "sand") {
            // 流沙: grains spiralling in to the middle of the tile
            g.fillStyle = "#f4dca0";
            for (let q = 0; q < 3; q++) {
              const a = ph * 1.6 + q * 2.1, rr = 11 - ((ph * 4 + q * 3) % 10);
              g.fillRect(Math.round(X + 16 + Math.cos(a) * rr), Math.round(Y + 16 + Math.sin(a) * rr * 0.6), 2, 1);
            }
          } else if (hz === "bog") {
            // 瘴沼: a slow bubble rising and popping
            const b = (ph * 0.7) % 2;
            if (b < 1) {
              g.strokeStyle = "#9af07a";
              g.globalAlpha = 1 - b;
              g.beginPath();
              g.arc(X + 6 + ((x * 7) % 18), Y + 20 - b * 8, 1.5 + b * 2, 0, TAU);
              g.stroke();
              g.globalAlpha = 1;
            }
          } else {
            // 气流: chevrons drifting along the lane
            const [ax, ay] = m.biome ? windAt(m, X + 16, Y + 16) : [1,0], u = ((this.t * 1.4 + (x + y) * 0.23) % 1) - 0.5, cxp = X + 16 + ax * u * 26, cyp = Y + 16 + ay * u * 26;
            g.strokeStyle = "#ffffff";
            g.globalAlpha = 0.75 * Math.sin((u + 0.5) * Math.PI);
            g.lineWidth = 2;
            g.beginPath();
            g.moveTo(cxp - ax * 4 - ay * 5, cyp - ay * 4 + ax * 5);
            g.lineTo(cxp + ax * 3, cyp + ay * 3);
            g.lineTo(cxp - ax * 4 + ay * 5, cyp - ay * 4 - ax * 5);
            g.stroke();
            g.globalAlpha = 1;
          }
          continue;
        }
        const X = x * T, Y = y * T, ph = this.t * (hz === "lava" ? 2.2 : 1.1) + x * 1.7 + y * 2.3;
        if (hz === "lava") {
          g.globalAlpha = 0.18 + 0.14 * Math.sin(ph);
          g.fillStyle = "#ffd04a";
          g.fillRect(X + 2, Y + 2, T - 4, T - 4);
          g.globalAlpha = 1;
          const b = (ph * 0.8) % 3;
          if (b < 1) {
            g.fillStyle = "#fff0a0";
            g.fillRect(X + 8 + ((x * 7) % 14), Y + 12 + ((y * 5) % 10) - Math.round(b * 3), 2, 2);
          }
        } else if ((ph % 6) < 0.6) {
          g.fillStyle = "#ffffff";
          const k = Math.round((ph % 6) * 20);
          g.fillRect(X + 4 + k, Y + 6 + (k >> 1), 3, 1);
          g.fillRect(X + 5 + k, Y + 5 + (k >> 1), 1, 3);
        }
      }
    }
    // 算力据点 capture zone
    if (game.pvp && game.pvpRule && game.pvpRule.zone) this.drawKoth(g, game, me);
    // spikes
    for (const s of m.spikes) if (s.x >= tx0 && s.x <= tx1 && s.y >= ty0 && s.y <= ty1) drawSpikes(g, s.x * T, s.y * T, game.spikeUp || 0);
    // zones on the floor (before the back fx layer)
    for (const z of game.zones) this.drawZone(g, z, game);
    // ground marks: own ring, lock-on reticle, telegraphs
    for (const p of game.players) if (!p.dead) {
      if(flyingMount(p)&&!p.downed){g.fillStyle='rgba(15,30,45,.22)';g.beginPath();g.ellipse(p.x,p.y,30,8,0,0,TAU);g.fill();}
      if (tileAt(m,p.x,p.y)!==BUSH || flyingMount(p) || (p!==me && !p.pvpEnemy)) this.drawRing(g, p, me);
    }
    if (me && me.target && !me.target.dead && !me.target.downed) this.drawReticle(g, me.target);
    for (const e of game.enemies) {
      // A leap may land on screen even when the attacker is off screen.
      if (e.st==="aim" && e.lx>cx-27 && e.lx<cx+VIEW_W+27 && e.ly>cy-12 && e.ly<cy+VIEW_H+12 ||
          e.st==="charge" && e.x>cx-82 && e.x<cx+VIEW_W+82 && e.y>cy-42 && e.y<cy+VIEW_H+42)
        this.drawTelegraph(g,e);
    }
    for(const p of game.players)if(!p.dead && p.title==="eternal")halo(g,p.x,p.y,this.t);
    if (m.world) drawWorldFloor(g, game, me, this.t); // (梦境大陆: boats at the piers, the boarding ring)

    // Warm per-rider recolours before mounting.
    for (const p of game.players) if (p.pet && p.pet.stage === 3) warmMount(p);
    // pixelfx: back layer
    g.setTransform(RS, 0, 0, RS, 0, 0);
    this.fx.syncPetFields(game);
    this.fx.begin(cx, cy);
    this.drawBullets(game, cx, cy);
    if(game.quills?.length)paintQuills(this.fx.painter("front"),game);
    this.fx.drawBack(g);
    g.translate(-cx, -cy);

    // y-sorted scene
    drawPetFields(g, game, this.t);
    drawPetAfterimages(g,game,this.t);
    const list = [];
    for (let y = ty0; y <= ty1; y++) for (let x = tx0; x <= tx1; x++) {
      const t = m.t[y * m.W + x];
      if (t === WALL) list.push({ y: y * T + T, k: 0, x, ty: y });
      else if (t === BUSH) {
        // Align strips to eight cells, so panning never splits a cached run.
        const start=y*m.W;
        let a=x;
        while(a%8 && m.t[start+a-1]===BUSH) a--;
        const key=start+a;
        let row=this.grassRows.get(key);
        if(!row){
          const cells=[];
          for(let j=a;j<m.W && j<(a|7)+1 && m.t[start+j]===BUSH;j++)
            cells.push(bushSprite(tileTheme(m,start+j),(j*7+y*13)%5,bushMask(m,j,y)));
          row={x:a*T,y:y*T,cells,index:key};
          this.grassRows.set(key,row);
        }
        row.frame=this.grassTick;
        list.push({y:y*T+T-2,k:1,o:row});
        x=a+row.cells.length-1;
      }
      else if (t === CRATE || t === BARREL) list.push({ y: y * T + T, k: 2, x, ty: y, t });
    }
    if(this.grassRows.size>96) for(const [key,row] of this.grassRows)
      if(row.frame!==this.grassTick) this.grassRows.delete(key);
    for (const p of game.players) if (!p.dead&&(!flyingMount(p)||p.downed)) list.push({ y: p.y, k: 3, o: p });
    for (const p of game.players) if (p.pet && !p.mounted && !p.dead && !p.downed) list.push({ y: p.pet.y, k: 10, o: p });
    const vx0 = cx - 96, vx1 = cx + VIEW_W + 96, vy0 = cy - 48, vy1 = cy + VIEW_H + 160; // (off-screen enemies are not drawn: the open world keeps dozens around)
    for (const e of game.enemies) if (e.spawnT <= 0.25 && e.x > vx0 && e.x < vx1 && e.y > vy0 && e.y < vy1) list.push({ y: e.y + (e.boss ? 20 : 0), k: 4, o: e });
    for (const q of game.pickups) list.push({ y: q.y, k: 5, o: q });
    for (const z of game.zones) if (z.kind === "station") list.push({ y: z.y, k: 6, o: z });
    if (game.shop && game.room && game.room.kind === "shop") for (const it of game.shop) if (me && game.shopAvailable(me,it)) list.push({ y: it.y + 10, k: 7, o: it });
    if (game.chest && !game.chest.opened) list.push({ y: game.chest.y + 8, k: 8, o: game.chest });
    if (m.chests && game.ws) for (const c of m.chests) if (!game.ws.opened.has(c.id) && c.x > vx0 && c.x < vx1 && c.y > vy0 && c.y < vy1) list.push({ y: c.y + 8, k: 8, o: c });
    if (game.shovelItem && !game.shovelItem.got) list.push({ y: game.shovelItem.y, k: 9, o: game.shovelItem });
    if (game.npc) list.push({ y: game.npc.y + 8, k: 11, o: game.npc });
    if (m.world) for (const o of worldSprites(game, me)) list.push({ y: o.y, k: 12, o }); // (梦境大陆: 传送门, your flag)
    list.sort((a, b) => a.y - b.y);
    for (const d of list) {
      switch (d.k) {
        case 0: {
          const X=d.x*T,Y=d.ty*T-LIFT,hp=m.wallHp?.[d.ty*m.W+d.x];
          const damage=hp!=null?Math.max(0,Math.min(1,1-hp/DRAGON_WALL_HP)):0;
          g.drawImage(wallSprite(wallTheme(m, d.ty * m.W + d.x), wallMask(m, d.x, d.ty),damage),X,Y);
          break;
        }
        case 1: drawGrassRow(g,d.o,this.grassMotion); break;
        case 2: {
          const c = m.crates[d.ty * m.W + d.x];
          const s = crateSprite(d.t === CRATE ? "crate" : "barrel");
          g.drawImage(s, d.x * T, d.ty * T - PROP_LIFT);
          if (c && c.flash > 0) {
            g.globalAlpha = 0.6;
            g.fillStyle = "#fff";
            g.fillRect(d.x * T + 4, d.ty * T - 4, 24, 34);
            g.globalAlpha = 1;
          }
          break;
        }
        case 3:
          if(d.o===me && !flyingMount(me) && tileAt(m,me.x,me.y)===BUSH) this.drawRing(g,me,me);
          this.drawHero(g, d.o, me, game, dt);
          break;
        case 4: this.drawEnemy(g, d.o, game); break;
        case 5: this.drawPickup(g, d.o); break;
        case 6: this.drawStation(g, d.o); break;
        case 7: this.drawShopItem(g, d.o, me); break;
        case 8: this.drawChest(g, d.o); break;
        case 9: this.drawShovelDrop(g, d.o, game.time); break;
        case 10: drawPet(g, d.o, this.t); break;
        case 11: this.drawNpc(g, d.o); break;
        case 12: d.o.draw(g, this.t); break;
      }
    }
    const foot=walking ? Math.floor(me.y/T)*m.W+Math.floor(me.x/T) : -1;
    this.grassMotion.rustle(g,m.t[foot]===BUSH ? THEMES[tileTheme(m,foot)].grass : null);
    drawPetFields(g,game,this.t,'front');
    // lobbed bullets get a shadow on the ground (drawn already) - lines
    g.setTransform(RS, 0, 0, RS, 0, 0);
    this.fx.drawFront(g);
    if (this.shotCount) {
      // Keep enemy fire legible over friendly particles, below beams and riders.
      const q = this.shots;
      for (let i=0; i<this.shotCount; i+=3) g.drawImage(q[i].body, q[i+1], q[i+2]);
      g.globalCompositeOperation = "lighter";
      g.globalAlpha = this.fx.lightF;
      for (let i=0; i<this.shotCount; i+=3) g.drawImage(q[i].light, q[i+1], q[i+2]);
      g.globalAlpha = 1;
      g.globalCompositeOperation = "source-over";
    }
    g.translate(-cx, -cy);
    this.drawLines(g, game);
    // Flying riders are the last world sprites, above walls, units and combat FX.
    for(const p of game.players)if(flyingMount(p)&&!p.dead&&!p.downed)this.drawHero(g,p,me,game,dt);
    g.setTransform(RS,0,0,RS,0,0);
    this.fx.drawAirShields(g);
    g.translate(-cx,-cy);
    if(!m.world && me && (game.hazard==="bog" || game.hazard==="sand")){
      const sand=game.hazard==="sand",r=sand?240:174;
      const shade=g.createRadialGradient(me.x,me.y,r*.65,me.x,me.y,r*1.6);
      shade.addColorStop(0,"transparent");shade.addColorStop(1,sand?"#d3904199":"#0d0b26dc");
      g.fillStyle=shade;g.fillRect(cx,cy,VIEW_W,VIEW_H);
      if(sand && game.time%14>10){
        g.fillStyle="#ffe3a599";
        for(let i=0;i<80;i++)g.fillRect(cx+(i*197+game.time*280)%VIEW_W,cy+(i*89)%VIEW_H,12,1);
      }
    }
    if (m.world && me) g.setTransform(RS, 0, 0, RS, 0, 0), drawRegionFx(g, game, me, cx, cy, this.t), g.translate(-cx, -cy); // (沙暴 / 幽暗 / 阵风)
    // overlays
    for (const e of game.enemies) if (e.x > vx0 && e.x < vx1 && e.y > vy0 && e.y < vy1) this.drawEmbers(g, e), this.drawEnemyBar(g, e);
    this.drawAim(g, me);
    for (const p of game.players) this.drawHeroBar(g, p, me, game);
    if (m.world && me) worldLabels(this, g, game, me);
    // fork portals: the kind of room each one leads to, above it
    if (game.portals) for (const q of game.portals) this.text(g, q.name, q.x, q.y - 66 + Math.round(Math.sin(this.t * 3 + q.x) * 1.5), q.col, 14);
    if (game.npc && !game.npc.done && me) {
      const n = game.npc, near = dist(me.x, me.y, n.x, n.y + 6) < 34;
      const name = (NPCS[n.id] || NPCS.altar).name;
      this.text(g, name, n.x, n.y + 22, near ? "#ffe14a" : "#e8dcff", 11);
      const m = A.npc?.meta.npcs[n.id], h = m?.h || 70, top = n.y + 8 - h;
      if (near) this.text(g, input.touch ? "按攻击键交谈" : "按 J 交谈", n.x, top - 8 + Math.sin(this.t * 5) * 2, "#5dff7a", 11);
    }
    // floating texts (skill names, damage) go over every health bar so a bar never hides them
    for (const f of game.floaters) {
      const a = clamp(f.life / f.max * 2, 0, 1);
      const pop = 1 + Math.max(0, (f.life / f.max - 0.8) * 2.5);
      this.text(g, f.s, f.x, f.y, f.color, Math.round(12 * f.size * pop), a);
    }
    g.setTransform(RS, 0, 0, RS, 0, 0);
    this.drawEdgeArrows(g, game, me, cx, cy);
    if (m.world) drawMiniHud(game, me, performance.now());
    // 挑战 · 限时清场: the countdown under the top bar
    if (game.room && game.room.timeLimit && game.phase === "fight" && !game.room.failed) {
      const left = Math.max(0, Math.ceil(game.room.timeLimit - (game.roomT || 0)));
      this.text(g, `剩余 ${left} 秒`, VIEW_W / 2, 58, left <= 10 ? "#ff5a6a" : "#ffe14a", 14);
    }
    // vignette
    if (!this.vig) {
      const v = document.createElement("canvas");
      v.width = VIEW_W;
      v.height = VIEW_H;
      const vg = v.getContext("2d"), gr = vg.createRadialGradient(VIEW_W / 2, VIEW_H / 2, VIEW_H * 0.45, VIEW_W / 2, VIEW_H / 2, VIEW_W * 0.62);
      gr.addColorStop(0, "rgba(0,0,0,0)");
      gr.addColorStop(1, "rgba(10,20,30,0.42)");
      vg.fillStyle = gr;
      vg.fillRect(0, 0, VIEW_W, VIEW_H);
      this.vig = v;
    }
    // (vignette is a CSS overlay: cheaper than a full-screen blend every frame)
    if (game.witchT > 0) {
      // 子弹时间 (完美闪避): the world goes violet and slow, a pulsing frame and a ripple from the start
      const k = Math.min(1, game.witchT * 3, (1.6 - game.witchT) * 8);
      g.fillStyle = `rgba(70,30,140,${0.22 * k})`;
      g.fillRect(0, 0, VIEW_W, VIEW_H);
      g.strokeStyle = `rgba(200,170,255,${(0.35 + 0.15 * Math.sin(this.t * 10)) * k})`;
      g.lineWidth = 6;
      g.strokeRect(3, 3, VIEW_W - 6, VIEW_H - 6);
      if (game.witchT > 1.2 && me) {
        const u = (1.6 - game.witchT) / 0.4, sx = me.x - cx, sy = me.y - 20 - cy;
        g.strokeStyle = `rgba(230,210,255,${1 - u})`;
        g.lineWidth = 3;
        g.beginPath(); g.arc(sx, sy, 20 + u * 260, 0, TAU); g.stroke();
      }
      this.text(g, "子弹时间", VIEW_W / 2, 80, "#d8c8ff", 13);
    }
    if (me && me.hurtT > 0) {
      g.fillStyle = `rgba(255,40,60,${me.hurtT * 0.6})`;
      g.fillRect(0, 0, VIEW_W, VIEW_H);
    }
    if (me && me.hp <= 1 && !me.downed && me.maxHp > 1) {
      g.strokeStyle = `rgba(255,30,50,${0.25 + 0.15 * Math.sin(this.t * 6)})`;
      g.lineWidth = 10;
      g.strokeRect(0, 0, VIEW_W, VIEW_H);
    }
  }

  drawKoth(g, game, me) {
    const c = game.map.center, R0 = game.pvpRule.zone;
    const inside = game.players.filter((p) => !p.downed && !p.dead && Math.hypot(p.x - c.x, p.y - c.y) < R0);
    const own = inside.length === 1 ? inside[0].id : inside.length ? -1 : 0;
    const col = own > 0 ? (own === (me && me.id) ? "#5dff7a" : "#ff4a5a") : own < 0 ? "#ffd84a" : "#c8b8ff";
    g.save();
    g.globalAlpha = 0.16 + (own > 0 ? 0.1 * Math.sin(this.t * 8) : 0);
    g.fillStyle = col;
    g.beginPath();
    g.ellipse(c.x, c.y, R0, R0 * 0.62, 0, 0, TAU);
    g.fill();
    g.globalAlpha = 0.9;
    g.strokeStyle = col;
    g.lineWidth = 2;
    g.setLineDash([8, 6]);
    g.lineDashOffset = -this.t * 20;
    g.stroke();
    g.setLineDash([]);
    g.restore();
    this.text(g, own > 0 ? "占领中" : own < 0 ? "争夺中" : "算力据点", c.x, c.y - R0 * 0.62 - 6, col, 10);
  }
  /** arrows at the screen edge for off-screen goals: portal, chest, last enemies, teammates */
  drawEdgeArrows(g, game, me, cx, cy) {
    if (!me) return;
    const goals = [];
    if (game.portal && game.phase !== "fight" && !game.pvp) goals.push({ x: game.portal.x, y: game.portal.y, c: "#b48cff", s: "门" });
    if (game.portals && game.phase !== "fight") for (const q of game.portals) goals.push({ x: q.x, y: q.y, c: q.col, s: q.name[0] });
    if (game.npc && !game.npc.done) goals.push({ x: game.npc.x, y: game.npc.y, c: "#c8a0ff", s: "?" });
    if (game.chest && !game.chest.opened) goals.push({ x: game.chest.x, y: game.chest.y, c: "#ffd84a", s: "箱" });
    if (game.pvp && game.pvpRule && game.pvpRule.zone) goals.push({ x: game.map.center.x, y: game.map.center.y, c: "#7dffb0", s: "点" });
    const live = game.world ? [] : game.enemies.filter((e) => e.spawnT <= 0); // (梦境大陆: the minimap shows who is after you)
    if (live.length && live.length <= 3) for (const e of live) goals.push({ x: e.x, y: e.y - 10, c: e.boss ? "#ff3a6a" : "#ff6a5a", s: e.boss ? "王" : "" });
    for (const p of game.players) if (p !== me && !p.dead && !p.pvpEnemy) goals.push({ x: p.x, y: p.y - 20, c: p.downed ? "#ff4a5a" : "#4ab8ff", s: p.downed ? "救" : "友" });
    const W = VIEW_W, Hh = VIEW_H, m = 18;
    for (const q of goals) {
      const sx = q.x - cx, sy = q.y - cy;
      if (sx > 0 && sx < W && sy > 0 && sy < Hh) continue;
      const ox = W / 2, oy = Hh / 2, dx = sx - ox, dy = sy - oy;
      const k = Math.min((W / 2 - m) / Math.abs(dx || 1e-6), (Hh / 2 - m) / Math.abs(dy || 1e-6));
      const ex = ox + dx * k, ey = oy + dy * k, a = Math.atan2(dy, dx);
      const bob = Math.sin(this.t * 6) * 2;
      g.save();
      g.translate(ex - Math.cos(a) * bob, ey - Math.sin(a) * bob);
      g.rotate(a);
      g.fillStyle = "#1a1020";
      g.beginPath();
      g.moveTo(12, 0); g.lineTo(-6, -9); g.lineTo(-6, 9); g.closePath();
      g.fill();
      g.fillStyle = q.c;
      g.beginPath();
      g.moveTo(9, 0); g.lineTo(-4, -6); g.lineTo(-4, 6); g.closePath();
      g.fill();
      g.restore();
      if (q.s) this.text(g, q.s, ex - Math.cos(a) * 16, ey - Math.sin(a) * 16, q.c, 11);
    }
  }
  text(g, s, x, y, color = "#fff", size = 12, alpha = 1, align = "center") {
    g.globalAlpha = alpha;
    g.font = `${size}px ${FONT}`;
    g.textAlign = align;
    g.textBaseline = "middle";
    g.lineWidth = Math.max(2, Math.round(size / 4)); // (a whole-pixel ring: a fractional stroke smeared small labels)
    g.strokeStyle = "#1a1020";
    g.lineJoin = "round";
    g.strokeText(s, Math.round(x), Math.round(y));
    g.fillStyle = color;
    g.fillText(s, Math.round(x), Math.round(y));
    g.globalAlpha = 1;
  }

  // ---------------------------------------------------------- heroes
  drawRing(g, p, me) {
    const col = this.pvpCol(p, me);
    g.save();
    g.globalAlpha = p.downed ? 0.4 : 0.85;
    g.strokeStyle = col;
    g.lineWidth = 2;
    g.beginPath();
    g.ellipse(p.x, p.y, 17, 7, 0, 0, TAU);
    g.stroke();
    g.globalAlpha = 0.18;
    g.fillStyle = col;
    g.fill();
    g.restore();
  }
  pvpCol(p, me) {
    if (p === me) return "#5dff7a";
    return p.pvpEnemy ? "#ff4a5a" : "#4ab8ff";
  }
  drawHero(g, p, me, game, dt=0) {
    const set = A.girls[p.cid];
    if (!set) return;
    const inBush = tileAt(game.map, p.x, p.y) === BUSH;
    if (inBush && p !== me && p.pvpEnemy) return;
    const opacity=this.grassMotion.heroOpacity(p,inBush && !flyingMount(p),dt);
    if (p.mounted && p.pet && !p.downed) {
      g.save();
      g.globalAlpha=opacity;
      const drawn=drawMountedPet(g,p,this.t);
      g.restore();
      if(drawn) return;
    }
    // pick a view from the facing angle
    const a = p.face, cs = Math.cos(a), sn = Math.sin(a);
    let v = Math.abs(sn) > Math.abs(cs) * 1.25 ? (sn > 0 ? "front" : "back") : cs >= 0 ? "side" : "sideL";
    if (!p.moving && p.castT <= 0 && !(p.target && p.input && p.input.atk)) v = p.idleView || "front";
    if (p.moving || p.castT > 0) p.idleView = v;
    const k = set.k || 1, W = set.w / k, H = set.foot / k, SW = set.w, SH = set.h / k;
    // drawn frames (PixelLab): run while moving (faster while dashing), the cast pose while shooting or casting in
    // place, breathing when idle; the sliced procedural sway is only a fallback for missing clips
    const dk = { front: "_s", back: "_n", side: "_e", sideL: "_eL" }[v], CL = set.clips || {};
    const firing = (p.input && p.input.atk && p.target) || p.castT > 0;
    let clip = null, fps = 13;
    if (!p.downed) {
      if (p.moving && CL["run" + dk]) (clip = CL["run" + dk]), (fps = p.dashT > 0 ? 24 : 13);
      else if (firing && CL["atk" + dk]) (clip = CL["atk" + dk]), (fps = 16);
      else if (CL["idle" + dk]) (clip = CL["idle" + dk]), (fps = 5);
    }
    const runF = clip ? clip[Math.floor(p.animT * fps) % clip.length] : null;
    const img = runF || set.views[v];
    const wht = (c) => c.__w || (c.__w = silhouette(c, "#ffffff")), tnt = (c) => c.__t || (c.__t = silhouette(c, ELEM[CHARS[p.cid].elem].glow));
    const silW = runF ? wht(runF) : set.white[v], silT = runF ? tnt(runF) : set.tint[v];
    const half = (q) => Math.round(q * k) / k;
    const x0 = half(p.x - W / 2), y0 = half(p.y - H + 1);
    // shadow
    g.fillStyle = "rgba(10,30,10,0.35)";
    g.beginPath();
    g.ellipse(p.x, p.y, 14, 5, 0, 0, TAU);
    g.fill();
    // dash afterimages
    if (p.trail) for (const q of p.trail) if (q.t > 0) {
      g.globalAlpha = q.t * 2;
      g.drawImage(silT, half(q.x - W / 2), half(q.y - H + 1), W, SH);
    }
    g.globalAlpha = 1;
    if (p.downed) {
      g.save();
      g.globalAlpha = 0.6;
      // lying on her side: only the figure rows (top..feet), rotated a quarter turn and centred on her spot
      const tp = set.top || 0, fh = (set.foot - tp) / k;
      g.translate(p.x, p.y - 6);
      g.rotate(-Math.PI / 2);
      g.drawImage(set.white[v], 0, tp, SW, set.foot - tp, -fh / 2, -W / 2, W, fh);
      g.globalAlpha = 0.45;
      g.drawImage(set.views[v], 0, tp, SW, set.foot - tp, -fh / 2, -W / 2, W, fh);
      g.restore();
      // revive progress
      if (!game.pvp) {
        g.strokeStyle = "#5dff7a";
        g.lineWidth = 3;
        g.beginPath();
        g.arc(p.x, p.y - 20, 16, -Math.PI / 2, -Math.PI / 2 + TAU * (p.reviveT / 2));
        g.stroke();
        this.text(g, p.rebootT > 0 ? "读取断点…" : "等待救援", p.x, p.y - 44, p.rebootT > 0 ? "#ffe36a" : "#ffe0e0", 11);
      } else this.text(g, Math.ceil(p.respawnT) + "", p.x, p.y - 44, "#fff", 14);
      return;
    }
    const blink = p.invuln > 0 && !(p.worldEntryGuard > 0) && !p.boat && p.hurtT < 0.5 && p.invuln < 0.9 && Math.floor(this.t * 20) % 2 === 0 && p.dashT <= 0; // (no blinking on the ferry)
    g.globalAlpha = blink ? opacity*.45 : opacity;
    // procedural animation: bob, sway of hair/skirt rows, stepping legs (rows sliced from the hi-res sprite)
    const t = p.animT, mv = p.moving;
    const bob = half(mv ? -Math.abs(Math.sin(t * 9)) * 2 : Math.sin(t * 2.2) * 0.6);
    const rec = p.recoil ? -Math.cos(p.face) * p.recoil : 0;
    if (runF) {
      // a real run cycle: draw the frame whole (no sliced bob / sway / legs)
      g.drawImage(runF, 0, 0, SW, set.h, x0 + half(rec), y0, W, SH);
    } else {
    const legH = 9, body = H - legH, top0 = Math.floor((set.top || 0) / k), fig = body - top0;
    const swayA = mv ? 1.6 : 0.7, swayDir = mv ? -(p.input?.mx || 0) : 0;
    // rows near the head barely move: draw them as one slice, then 2-row strips for hair/skirt
    const still = top0 + Math.floor(fig * 0.35);
    const dx0 = half(rec);
    g.drawImage(img, 0, 0, SW, still * k, x0 + dx0, y0 + bob, W, still);
    for (let y = still; y < body; y += 2) {
      const hgt = Math.min(2, body - y);
      const kk = Math.max(0, (y - still) / Math.max(1, body - still));
      const dx = half(Math.sin(t * (mv ? 9 : 2.4) - y * 0.12) * swayA * kk * 0.6 + swayDir * kk * 2 + rec);
      g.drawImage(img, 0, y * k, SW, hgt * k, x0 + dx, y0 + y + bob, W, hgt);
    }
    const rx = half(rec);
    if (mv) {
      const ph = Math.sin(t * 9), l = half(Math.max(0, ph) * 2.2), r2 = half(Math.max(0, -ph) * 2.2);
      g.drawImage(img, 0, body * k, SW / 2, legH * k, x0 + rx, y0 + body - l, W / 2, legH);
      g.drawImage(img, SW / 2, body * k, SW / 2, legH * k, x0 + W / 2 + rx, y0 + body - r2, W / 2, legH);
    } else g.drawImage(img, 0, body * k, SW, legH * k, x0 + rx, y0 + body, W, legH);
    }
    // flashes
    const flashA = p.hurtT > 0 ? p.hurtT * 2.5 : p.buff && p.buff.star > 0 ? 0.25 + 0.2 * Math.sin(this.t * 20) : 0;
    if (flashA > 0) {
      g.globalAlpha = Math.min(1, flashA);
      g.drawImage(p.buff.star > 0 ? silT : silW, x0, y0 + (runF ? 0 : bob), W, SH);
    }
    if (p.buff && p.buff.ultOn > 0) {
      g.globalAlpha = 0.18 + 0.12 * Math.sin(this.t * 10);
      g.globalCompositeOperation = "lighter";
      g.drawImage(silT, x0, y0 + (runF ? 0 : bob), W, SH);
      g.globalCompositeOperation = "source-over";
    }
    g.globalAlpha = 1;
    // muzzle flash
    if (p.recoil > 1.2) {
      const col = ELEM[CHARS[p.cid].elem].glow;
      const mx = p.x + Math.cos(p.face) * 14, my = p.y - 20 + Math.sin(p.face) * 8;
      g.globalCompositeOperation = "lighter";
      g.fillStyle = col;
      g.beginPath();
      g.arc(mx, my, 4, 0, TAU);
      g.fill();
      g.globalCompositeOperation = "source-over";
    }
  }
  drawHeroBar(g, p, me, game) {
    if (p.dead || p.downed) return;
    const set = A.girls[p.cid];
    if (tileAt(game.map, p.x, p.y) === BUSH && p !== me && p.pvpEnemy) return;
    const y = p.y - (p.mounted ? mountedHeadHeight(p)??68 : (set.foot-(set.top||0))/(set.k||1)) - 8, w = 34, x = p.x - w / 2;
    const col = p === me ? "#5dff7a" : p.pvpEnemy ? "#ff4a5a" : "#4ab8ff";
    // name, and the worn 称号 above it (everyone sees everyone's)
    const named = game.players.length > 1 || p !== me;
    if (named) this.text(g, p.name, p.x, y - 9, col, 10);
    if (p.title) drawTitlePlate(g, p.title, p.x, y - (named ? 22 : 10), this.t);
    g.fillStyle = "#14101c";
    g.fillRect(x - 1, y - 1, w + 2, 6);
    g.fillStyle = "#3a1a24";
    g.fillRect(x, y, w, 4);
    g.fillStyle = col;
    g.fillRect(x, y, Math.round(w * clamp(p.hp / p.maxHp)), 4);
    if (p.shield > 0) {
      g.fillStyle = "#c8dcff";
      g.fillRect(x, y + 4, Math.round(w * clamp(p.shield / Math.max(1, p.maxShield))), 1);
    }
  }
  drawAim(g, me) {
    if (!me || me.dead || me.downed) return;
    const show = (ang, len, wid, col, origin={x:me.x,y:me.y-16},capsule=false) => {
      g.save();
      g.translate(origin.x, origin.y);
      g.rotate(ang);
      g.globalAlpha = 0.28;
      g.fillStyle = col;
      if(capsule){const r=wid/2;g.beginPath();g.moveTo(0,-r);g.lineTo(len,-r);g.arc(len,0,r,-Math.PI/2,Math.PI/2);g.lineTo(0,r);g.arc(0,0,r,Math.PI/2,Math.PI*1.5);g.closePath();g.fill();g.globalAlpha=.7;g.strokeStyle=col;g.lineWidth=1;g.stroke();g.restore();return;}
      g.fillRect(8, -wid / 2, len, wid);
      g.globalAlpha = 0.7;
      g.fillRect(8, -wid / 2, len, 1);
      g.fillRect(8, wid / 2 - 1, len, 1);
      g.restore();
    };
    const c = CHARS[me.cid];
    if (input.aim != null) show(input.aim, me.mounted&&me.pet?.id==='dragon'?DRAGON_FIREBALL.range:me.mounted&&me.pet?.id==='fox'?FOX_RIDE_RANGE:me.mounted&&me.pet?.id==='phoenix'?334:c.atk.range * me.st.range, me.mounted&&me.pet?.id==='dragon'?DRAGON_FIREBALL.radius*2:8, "#ffffff",mountedAimOrigin(me),me.mounted&&me.pet?.id==='dragon');
    if (input.skillAim != null && me.cid === 'qwen') {
      g.save();g.fillStyle='rgba(121,169,255,.26)';g.strokeStyle='#ffe599';
      g.beginPath();g.moveTo(me.x,me.y-16);g.arc(me.x,me.y-16,164,input.skillAim-Math.PI/3,input.skillAim+Math.PI/3);
      g.closePath();g.fill();g.stroke();g.restore();
    } else if (input.skillAim != null) show(input.skillAim, me.cid === "gpt" ? 115 : 160, 24, "#7fd0ff"); // 龙跃突刺 shows its leap length
    if (input.ultAim != null && me.cid === "qwen" && !me.mounted) {
      g.save();g.strokeStyle='#ffe599';g.beginPath();g.arc(me.x,me.y,285,0,TAU);g.stroke();g.restore();
    } else if (input.ultAim != null && !(me.mounted&&me.pet?.id==='dragon')) show(input.ultAim, 190, 30, "#ffe14a");
  }

  // ---------------------------------------------------------- enemies
  drawReticle(g, e) {
    const r = e.r + 8 + Math.sin(this.t * 6) * 1.5;
    g.save();
    g.strokeStyle = "#ff4a5a";
    g.lineWidth = 2;
    g.globalAlpha = 0.9;
    for (let i = 0; i < 4; i++) {
      const a = this.t * 1.5 + (i * TAU) / 4;
      g.beginPath();
      g.ellipse(e.x, e.y + 2, r, r * 0.45, 0, a, a + 0.9);
      g.stroke();
    }
    g.restore();
  }
  drawTelegraph(g, e) {
    if (e.st === "aim" && e.lx != null) {
      g.save();
      g.globalAlpha = 0.35 + 0.2 * Math.sin(this.t * 20);
      g.fillStyle = "#ff3040";
      g.beginPath();
      g.ellipse(e.lx, e.ly, 26, 11, 0, 0, TAU);
      g.fill();
      g.restore();
    }
    if (e.st === "charge") {
      const r = (e.elite ? 80 : 60) * (1 - Math.max(0, e.cd) / 0.8);
      g.save();
      g.strokeStyle = "#a0f0ff";
      g.globalAlpha = 0.6;
      g.lineWidth = 2;
      g.beginPath();
      g.ellipse(e.x, e.y, r, r * 0.5, 0, 0, TAU);
      g.stroke();
      g.restore();
    }
  }
  drawEnemy(g, e, game) {
    const d = e.def;
    let s = A.critters[d.sprite], poseFr = -1;
    if (!s) return;
    if (d.poses) {
      // bosses with more than one strip (遗迹巨像 / 菌母): a skill pose the AI started (e.pose at e.poseAt) plays once,
      // walking shows the walk loop, otherwise the idle strip
      if (Math.hypot(e.x - (e.rpx ?? e.x), e.y - (e.rpy ?? e.y)) > 0.15) e.walkUntil = this.t + 0.18;
      e.rpx = e.x;
      e.rpy = e.y;
      const cs = e.pose && A.critters[d.poses[e.pose]];
      const k = cs ? Math.floor((game.time - e.poseAt) * cs.fps) : -1;
      if (cs && k >= 0 && k < cs.n) (s = cs), (poseFr = k);
      else {
        if (cs) e.pose = null;
        const ws = A.critters[d.poses.walk];
        if (ws && (e.walkUntil || 0) > this.t) (s = ws), (poseFr = Math.floor(e.anim * ws.fps) % ws.n);
      }
    }
    if (d.ai === "storm_core") {
      // 雷霆审判者's storm core, drawn by hand: a dark crystal held in a spinning gold cage, lightning in its heart
      g.save();
      const x = Math.round(e.x), y = Math.round(e.y), bob = Math.round(Math.sin(this.t * 3 + e.id) * 2), cy = y - 26 + bob, pul = 0.5 + 0.5 * Math.sin(this.t * 7 + e.id);
      g.fillStyle = "rgba(10,14,40,0.45)";
      g.beginPath(); g.ellipse(x, y, 13, 4.5, 0, 0, TAU); g.fill();
      const dia = (r, col) => { g.fillStyle = col; g.beginPath(); g.moveTo(x, cy - r * 1.5); g.lineTo(x + r, cy); g.lineTo(x, cy + r * 1.5); g.lineTo(x - r, cy); g.closePath(); g.fill(); };
      dia(10, "#0a0c18"); dia(9, e.flash > 0 ? "#ffffff" : "#2a3a8a"); dia(5, e.flash > 0 ? "#ffffff" : "#5a8aff");
      g.fillStyle = "#d8f4ff"; g.fillRect(x - 3, cy - 8, 2, 6);
      // the cage: two gold bands seen edge-on, turning
      for (let i = 0; i < 2; i++) {
        const a = this.t * 2 + i * Math.PI / 2, rx = Math.abs(Math.cos(a)) * 13 + 2;
        g.strokeStyle = "#0a0c18"; g.lineWidth = 3;
        g.beginPath(); g.ellipse(x, cy, rx, 15, 0, 0, TAU); g.stroke();
        g.strokeStyle = i ? "#e8be3c" : "#b07c1c"; g.lineWidth = 1.5;
        g.beginPath(); g.ellipse(x, cy, rx, 15, 0, 0, TAU); g.stroke();
      }
      g.globalCompositeOperation = "lighter";
      g.fillStyle = `rgba(120,204,255,${0.2 + 0.25 * pul})`;
      g.beginPath(); g.arc(x, cy, 14 + pul * 4, 0, TAU); g.fill();
      g.strokeStyle = "#c8f0ff"; g.lineWidth = 1;
      g.beginPath(); g.moveTo(x, cy);
      for (let i = 1; i <= 3; i++) { const a = this.t * 9 + e.id + i; g.lineTo(x + Math.cos(a) * i * 4, cy + Math.sin(a * 1.3) * i * 4); }
      g.stroke();
      g.restore();
      return;
    }
    if (d.ai === "pylon") {
      // 过热核心's coolant pylon, drawn by hand: a riveted metal tower with a pulsing ice crystal on top
      g.save();
      const x = Math.round(e.x), y = Math.round(e.y), pul = 0.5 + 0.5 * Math.sin(this.t * 5 + e.id);
      g.fillStyle = "rgba(10,20,40,0.45)";
      g.beginPath(); g.ellipse(x, y, 14, 5, 0, 0, TAU); g.fill();
      const P = (px, py, w, h, c) => ((g.fillStyle = c), g.fillRect(x + px, y + py, w, h));
      P(-10, -6, 20, 6, "#14101c"); P(-9, -5, 18, 4, "#4a5468"); P(-9, -5, 18, 1, "#8a96aa");
      P(-6, -30, 12, 25, "#14101c"); P(-5, -29, 10, 24, "#5a6478"); P(-5, -29, 3, 24, "#9aa6ba"); P(2, -29, 3, 24, "#3a4458");
      for (let k = 0; k < 3; k++) P(-5, -25 + k * 7, 10, 1, "#2a3040");
      P(-8, -34, 16, 5, "#14101c"); P(-7, -33, 14, 3, "#6a7488");
      g.fillStyle = "#14101c";
      g.beginPath(); g.moveTo(x, y - 52); g.lineTo(x + 7, y - 42); g.lineTo(x, y - 33); g.lineTo(x - 7, y - 42); g.closePath(); g.fill();
      g.fillStyle = e.flash > 0 ? "#ffffff" : "#5ab8ff";
      g.beginPath(); g.moveTo(x, y - 50); g.lineTo(x + 5, y - 42); g.lineTo(x, y - 35); g.lineTo(x - 5, y - 42); g.closePath(); g.fill();
      g.fillStyle = "#d8f4ff";
      g.fillRect(x - 2, y - 46, 2, 5);
      g.globalCompositeOperation = "lighter";
      g.fillStyle = `rgba(90,184,255,${0.18 + 0.2 * pul})`;
      g.beginPath(); g.arc(x, y - 42, 12 + pul * 3, 0, TAU); g.fill();
      g.restore();
      return;
    }
    if (e.hidden) {
      // 熔岩巨蠕 underground: a moving mound with glowing cracks and jumping grit
      g.save();
      const x = Math.round(e.x), y = Math.round(e.y), j = Math.sin(this.t * 40);
      g.fillStyle = "rgba(20,8,4,0.55)";
      g.beginPath(); g.ellipse(x, y, 20, 8, 0, 0, TAU); g.fill();
      g.fillStyle = "#4a2a1c";
      g.beginPath(); g.ellipse(x, y - 2 + j, 15, 6, 0, 0, TAU); g.fill();
      g.globalCompositeOperation = "lighter";
      g.strokeStyle = `rgba(255,${140 + 60 * Math.sin(this.t * 12)},40,0.9)`;
      g.lineWidth = 1;
      for (let i = 0; i < 4; i++) {
        const a = i * 1.7 + this.t * 2;
        g.beginPath(); g.moveTo(x, y - 2); g.lineTo(x + Math.cos(a) * 14, y - 2 + Math.sin(a) * 5); g.stroke();
      }
      g.globalCompositeOperation = "source-over";
      g.fillStyle = "#86644e";
      for (let i = 0; i < 5; i++) {
        const ph = (this.t * 3 + i * 0.2) % 1;
        g.fillRect(x + Math.cos(i * 2.3) * 12, y - 4 - Math.sin(ph * Math.PI) * 10, 2, 2);
      }
      g.restore();
      return;
    }
    // sprScale: the PixelLab monsters are drawn a bit larger than the original critters; shrink the picture only
    const sc = (d.scale || 1) * (d.sprScale || 1) * (e.sizeK || 1); // sizeK: 冰封史莱姆王's split halves
    const fr = poseFr >= 0 ? poseFr : Math.floor(e.anim * s.fps * (e.slowT > 0 ? 0.5 : 1)) % s.n;
    const fade = e.spawnT > 0 ? 1 - e.spawnT / 0.25 : 1;
    // Most residents are ordinary, unmodified frames. Skip per-actor state
    // stacks and transforms when the strip already faces the right way.
    const wiggle = e.st === "wind" || e.st === "charge" || e.st === "boom" ? Math.round(Math.sin(this.t * 60)) : 0;
    const dx = -s.ox * sc + wiggle, dy = -s.oy * sc;
    if (fade===1 && !e.elite && !e.boss && !d.mirror && !d.shell && !e.affix && !d.rare &&
        !(e.flash>0 || e.freezeT>0 || e.st==="boom" || e.burnT>0 || e.slowT>0 || e.vulnT>0) &&
        (e.face>=0 || d.sprite==="eyeball")) {
      g.drawImage(s.img,fr*s.w,0,s.w,s.h,Math.round(e.x)+dx,Math.round(e.y-(e.z||0))+dy,s.w*sc,s.h*sc);
      return;
    }
    // shadow (fliers' strips include their own)
    g.save();
    g.globalAlpha = fade;
    if (e.elite || e.boss || d.mirror) {
      // (霜镜女巫's copies wear the boss ring too: only the shadow tells them apart)
      g.globalCompositeOperation = "lighter";
      g.fillStyle = e.boss || d.mirror ? "rgba(255,60,90,0.25)" : "rgba(255,190,60,0.3)";
      g.beginPath();
      g.ellipse(e.x, e.y, e.r * 1.6, e.r * 0.7, 0, 0, TAU);
      g.fill();
      g.globalCompositeOperation = "source-over";
    }
    if (d.shell && e.dir != null && e.spawnT <= 0) {
      // 冰壳守护进程: a pale arc on the ground marks the blocking front (hit it from outside the arc)
      g.strokeStyle = "rgba(190,232,255,0.75)";
      g.lineWidth = 3;
      g.beginPath();
      g.ellipse(e.x, e.y, e.r * 1.9, e.r * 1.0, 0, e.dir - 1.1, e.dir + 1.1);
      g.stroke();
    }
    if (e.affix && e.spawnT <= 0) {
      // 精英词缀 auras: 霜环 the chill radius, 再生 rising green pluses, 爆裂 a flickering fuse glow, 迅捷 speed streaks,
      // 坚盾 a bubble, 分裂 a wobbling double outline
      g.globalCompositeOperation = "lighter";
      const t = this.t + e.id;
      if (e.affix === "frost") {
        g.strokeStyle = `rgba(200,240,255,${0.35 + 0.15 * Math.sin(t * 3)})`;
        g.lineWidth = 2;
        g.beginPath(); g.ellipse(e.x, e.y, 72, 40, 0, 0, TAU); g.stroke();
        g.fillStyle = "rgba(160,220,255,0.08)";
        g.fill();
      } else if (e.affix === "regen") {
        g.fillStyle = "#7aff9a";
        for (let i = 0; i < 3; i++) {
          const u = (t * 0.8 + i / 3) % 1, x = Math.round(e.x + Math.sin(i * 2.4 + t) * e.r), y = Math.round(e.y - e.r - u * 26);
          g.globalAlpha = (1 - u) * fade;
          g.fillRect(x - 2, y, 5, 1); g.fillRect(x, y - 2, 1, 5);
        }
      } else if (e.affix === "volatile") {
        g.fillStyle = `rgba(255,120,40,${0.18 + 0.18 * (Math.sin(t * 9) > 0 ? 1 : 0)})`;
        g.beginPath(); g.arc(e.x, e.y - e.r, e.r * 1.5, 0, TAU); g.fill();
      } else if (e.affix === "swift") {
        g.strokeStyle = "rgba(127,224,255,0.55)";
        g.lineWidth = 1;
        for (let i = 0; i < 3; i++) {
          const u = (t * 3 + i / 3) % 1, y = Math.round(e.y - e.r * 0.5 - i * 6), x = e.x - e.face * (e.r + 4 + u * 12);
          g.beginPath(); g.moveTo(x, y); g.lineTo(x - e.face * 8, y); g.stroke();
        }
      } else if (e.affix === "shield" && e.shieldHp > 0) {
        g.strokeStyle = `rgba(138,180,255,${0.5 + 0.2 * Math.sin(t * 4)})`;
        g.lineWidth = 2;
        g.beginPath(); g.arc(e.x, e.y - e.r, e.r * 1.7, 0, TAU); g.stroke();
        g.fillStyle = "rgba(138,180,255,0.1)";
        g.fill();
      } else if (e.affix === "split") {
        g.strokeStyle = "rgba(166,240,106,0.5)";
        g.lineWidth = 1;
        for (const sd of [-1, 1]) { g.beginPath(); g.arc(e.x + sd * (3 + Math.sin(t * 5) * 2), e.y - e.r, e.r * 1.3, 0, TAU); g.stroke(); }
      }
      g.globalAlpha = fade;
      g.globalCompositeOperation = "source-over";
    }
    if (d.rare) {
      // rare monster: a golden halo and sparkles orbiting it
      g.globalCompositeOperation = "lighter";
      g.fillStyle = `rgba(255,216,74,${0.22 + 0.1 * Math.sin(this.t * 5)})`;
      g.beginPath();
      g.ellipse(e.x, e.y, e.r * 1.8, e.r * 0.8, 0, 0, TAU);
      g.fill();
      for (let i = 0; i < 4; i++) {
        const a = this.t * 2.2 + (i * TAU) / 4, rx = e.r * 1.5, ry = e.r * 0.9;
        g.fillStyle = i % 2 ? "#fff6c0" : "#ffd84a";
        g.fillRect(Math.round(e.x + Math.cos(a) * rx) - 1, Math.round(e.y - e.r * 0.8 + Math.sin(a) * ry) - 1, 2, 2);
      }
      g.globalCompositeOperation = "source-over";
    }
    const z = e.z || 0;
    g.translate(Math.round(e.x), Math.round(e.y - z));
    if (e.face < 0 && d.sprite !== "eyeball") g.scale(-1, 1);
    g.drawImage(s.img, fr * s.w, 0, s.w, s.h, dx, dy, s.w * sc, s.h * sc);
    let ov = null, oa = 0;
    if (e.flash > 0) (ov = s.white), (oa = e.boss ? 0.35 : 0.85);
    else if (e.freezeT > 0) (ov = s.blue), (oa = 0.6);
    else if (e.st === "boom") (ov = s.red), (oa = 0.5 + 0.5 * Math.sin(this.t * 40));
    else if (e.burnT > 0) (ov = s.red), (oa = 0.3 + 0.25 * Math.sin(this.t * 14));
    else if (e.slowT > 0 || e.vulnT > 0) (ov = s.blue), (oa = 0.35);
    else if (e.elite) (ov = s.red), (oa = 0.12 + 0.08 * Math.sin(this.t * 4));
    if (ov) {
      g.globalAlpha = oa * fade;
      g.drawImage(ov, fr * s.w, 0, s.w, s.h, dx, dy, s.w * sc, s.h * sc);
    }
    g.restore();
  }
  drawEmbers(g, e) {
    if (!(e.burnT > 0)) return;
    g.save();
    g.globalCompositeOperation = "lighter";
    for (let i = 0; i < 4; i++) {
      const ph = (this.t * 1.6 + i * 0.25 + (e.id % 5) * 0.11) % 1;
      g.globalAlpha = 1 - ph;
      g.fillStyle = i % 2 ? "#ffb040" : "#ff6020";
      g.fillRect(Math.round(e.x + Math.sin(i * 2.1 + this.t * 3) * e.r * 0.7), Math.round(e.y - e.r - ph * 22), 2, 2);
    }
    g.restore();
  }
  drawEnemyBar(g, e) {
    if (e.spawnT > 0 || e.boss || e.def.mirror) return;
    const s = A.critters[e.def.sprite];
    const top = e.y - Math.min(s.oy, e.r * 2.6 + 10) - 6 - (e.z || 0);
    // element marks: colored pips (what can react)
    let i = 0;
    const now=this.gameTime ?? 0;
    let n=e.bubble>now ? 1 : 0;
    for (const k in e.marks) if(e.marks[k]>now) n++;
    let px = e.x - (n * 6) / 2;
    for (const k in e.marks) if(e.marks[k]>now) {
      g.fillStyle = "#14101c";
      g.fillRect(px + i * 6, top - 9, 5, 5);
      g.fillStyle = ELEM[k].color;
      g.fillRect(px + i * 6 + 1, top - 8, 3, 3);
      i++;
    }
    if (e.elite) {
      // A finite set of outlined labels. Avoid stroking CJK text per monster per frame.
      const af=AFFIXES.find(a=>a.id===e.affix);
      let label=this.eliteLabels.get(af);
      if(!label){
        label=document.createElement("canvas");
        label.width=160; label.height=40;
        const ctx=label.getContext("2d");
        ctx.scale(2,2);
        this.text(ctx,af ? `精英·${af.name}` : "精英",40,10,af ? af.color : "#ffd84a",10);
        this.eliteLabels.set(af,label);
      }
      g.drawImage(label,Math.round(e.x)-40,Math.round(top-16)-10,80,20);
    }
    if (e.shieldHp > 0) {
      // 精英词缀·坚盾: a blue barrier bar over the life bar
      const w = 30, x = e.x - w / 2;
      g.fillStyle = "#14101c";
      g.fillRect(x - 1, top - 5, w + 2, 4);
      g.fillStyle = "#8ab4ff";
      g.fillRect(x, top - 4, Math.round(w * clamp(e.shieldMax ? e.shieldHp / e.shieldMax : 1)), 2);
    }
    if (e.hp >= e.maxHp && !e.elite) return;
    const w=e.elite ? 30 : 22, filled=Math.round(w*clamp(e.hp/e.maxHp));
    let bars=this.hpBars.get(w);
    if(!bars){
      bars=document.createElement("canvas");
      bars.width=w+2; bars.height=(w+1)*5;
      const ctx=bars.getContext("2d");
      ctx.fillStyle=e.elite ? "#ffcf4a" : "#14101c";
      ctx.fillRect(0,0,bars.width,bars.height);
      for(let n=0;n<=w;n++){
        ctx.fillStyle="#3a1a24";ctx.fillRect(1,n*5+1,w,3);
        ctx.fillStyle="#ff4a5a";ctx.fillRect(1,n*5+1,n,3);
      }
      this.hpBars.set(w,bars);
    }
    g.drawImage(bars,0,filled*5,w+2,5,Math.round(e.x)-w/2-1,Math.round(top)-1,w+2,5);
  }

  // ---------------------------------------------------------- zones, pickups, props
  drawZone(g, z, game) {
    g.save();
    if (z.kind === "web") {
      // 爬网蜘蛛's web: radial threads and three rings on the ground, a faint pale fill; grows in, fades out
      const k = clamp(z.t / 0.25), fade = clamp(z.life * 2), R0 = z.r * (0.4 + 0.6 * k);
      g.globalAlpha = 0.18 * fade;
      g.fillStyle = "#e8f0e0";
      g.beginPath();
      g.ellipse(z.x, z.y, R0, R0 * 0.55, 0, 0, TAU);
      g.fill();
      g.globalAlpha = 0.75 * fade;
      g.strokeStyle = "#eef6e8";
      g.lineWidth = 1;
      g.beginPath();
      for (let i = 0; i < 8; i++) {
        const a = (i / 8) * TAU + (z.id % 5) * 0.2;
        g.moveTo(z.x, z.y);
        g.lineTo(z.x + Math.cos(a) * R0, z.y + Math.sin(a) * R0 * 0.55);
      }
      for (const f of [0.35, 0.65, 0.95]) {
        for (let i = 0; i <= 8; i++) {
          const a = (i / 8) * TAU + (z.id % 5) * 0.2, x = z.x + Math.cos(a) * R0 * f, y = z.y + Math.sin(a) * R0 * 0.55 * f;
          i ? g.lineTo(x, y) : g.moveTo(x, y);
        }
      }
      g.stroke();
    } else if (z.kind === "mist") {
      // 食梦兽's charge trail: a soft lilac patch that slows
      g.globalAlpha = 0.32 * clamp(z.life * 1.5) * clamp(z.t / 0.2);
      g.fillStyle = "#b08aff";
      g.beginPath();
      g.ellipse(z.x, z.y, z.r, z.r * 0.55, 0, 0, TAU);
      g.fill();
    } else if (z.kind === "warn") {
      // a boss's marked spot (梦境大陆 · 外围三大陆): its colour, a ring with the fill closing in
      const k = clamp(z.t / Math.max(0.01, z.max));
      g.globalAlpha = 0.18 + 0.16 * Math.sin(this.t * 22);
      g.fillStyle = z.col;
      g.beginPath();
      g.ellipse(z.x, z.y, z.r * k, z.r * 0.55 * k, 0, 0, TAU);
      g.fill();
      g.globalAlpha = 0.9;
      g.strokeStyle = z.col;
      g.lineWidth = 2;
      g.beginPath();
      g.ellipse(z.x, z.y, z.r, z.r * 0.55, 0, 0, TAU);
      g.stroke();
    } else if (z.kind === "sandpit") {
      // 流沙陷阱: a sunken sand bowl with grains spiralling into its middle
      const fade = clamp(z.life * 1.5) * clamp(z.t * 3);
      g.globalAlpha = 0.75 * fade;
      g.fillStyle = "#a87838";
      g.beginPath();
      g.ellipse(z.x, z.y, z.r, z.r * 0.55, 0, 0, TAU);
      g.fill();
      g.fillStyle = "#d8a858";
      g.beginPath();
      g.ellipse(z.x, z.y - 1, z.r * 0.72, z.r * 0.38, 0, 0, TAU);
      g.fill();
      g.fillStyle = "#7a5224";
      g.beginPath();
      g.ellipse(z.x, z.y, z.r * 0.22, z.r * 0.12, 0, 0, TAU);
      g.fill();
      g.fillStyle = "#fff0c0";
      for (let i = 0; i < 10; i++) {
        const u = (this.t * 0.6 + i * 0.1) % 1, a = i * 2.4 + u * 5, rr = z.r * (1 - u) * 0.9;
        g.globalAlpha = fade * (0.4 + 0.6 * u);
        g.fillRect(Math.round(z.x + Math.cos(a) * rr), Math.round(z.y + Math.sin(a) * rr * 0.55), 2, 1);
      }
    } else if (z.kind === "tornado") {
      // 风暴之灵's tornado: a spinning funnel of white streaks over a dust ring
      const fade = clamp(z.life * 2) * clamp(z.t * 3);
      g.globalAlpha = 0.3 * fade;
      g.fillStyle = "#24304a";
      g.beginPath();
      g.ellipse(z.x, z.y, z.r + 4, (z.r + 4) * 0.4, 0, 0, TAU);
      g.fill();
      for (let k = 0; k < 7; k++) {
        const h = k * 9, w = 6 + k * 3.2, a = this.t * 9 + k * 0.8;
        g.globalAlpha = fade * (0.55 + 0.06 * k);
        g.strokeStyle = k % 2 ? "#ffffff" : "#bfe0ff";
        g.lineWidth = 2;
        g.beginPath();
        g.ellipse(z.x + Math.sin(a * 0.3) * 2, z.y - h, w, w * 0.32, 0, a % TAU, (a % TAU) + 4.2);
        g.stroke();
      }
    } else if (z.kind === "cone") {
      // 吞梦吐息 warning: the breath's sector, filling in as it comes
      const k = clamp(z.t / Math.max(0.01, z.t + z.life));
      g.globalAlpha = 0.28 + 0.3 * k;
      g.fillStyle = z.col || "#7a30e0";
      g.beginPath();
      g.moveTo(z.x, z.y);
      for (let i = 0; i <= 16; i++) {
        const a = z.a0 - z.half + (i / 16) * z.half * 2;
        g.lineTo(z.x + Math.cos(a) * z.r, z.y + Math.sin(a) * z.r * 0.6);
      }
      g.closePath();
      g.fill();
      g.globalAlpha = 0.95;
      g.strokeStyle = z.col ? "#ffffff" : "#d8b0ff";
      g.lineWidth = 2;
      g.stroke();
    } else if (z.kind === "mark") {
      // 熔岩迫击蜗牛's warning: a red ring with a fill closing in, and the magma glob falling onto it
      const k = clamp(z.t / Math.max(0.01, z.t + z.life));
      g.globalAlpha = 0.25 + 0.2 * Math.sin(this.t * 24);
      g.fillStyle = "#ff3a1a";
      g.beginPath();
      g.ellipse(z.x, z.y, z.r * k, z.r * 0.55 * k, 0, 0, TAU);
      g.fill();
      g.globalAlpha = 0.9;
      g.strokeStyle = "#ff6a2a";
      g.lineWidth = 2;
      g.beginPath();
      g.ellipse(z.x, z.y, z.r, z.r * 0.55, 0, 0, TAU);
      g.stroke();
      const gy = z.y - (1 - k) * 150;
      g.globalAlpha = 1;
      g.fillStyle = "#3a1408";
      g.beginPath();
      g.arc(z.x, gy - 4, 5, 0, TAU);
      g.fill();
      g.fillStyle = "#ff8a1a";
      g.beginPath();
      g.arc(z.x - 1, gy - 5, 3, 0, TAU);
      g.fill();
      g.fillStyle = "#ffe08a";
      g.fillRect(Math.round(z.x - 2), Math.round(gy - 7), 2, 2);
    } else if (z.kind === "whale") {
      const k = clamp(z.t / 0.55);
      g.globalAlpha = 0.25 + 0.35 * k;
      g.fillStyle = "#0a2040";
      g.beginPath();
      g.ellipse(z.x, z.y, z.r * k, z.r * 0.5 * k, 0, 0, TAU);
      g.fill();
      g.strokeStyle = "#7fd0ff";
      g.lineWidth = 2;
      g.globalAlpha = 0.8;
      g.beginPath();
      g.ellipse(z.x, z.y, z.r, z.r * 0.5, 0, 0, TAU);
      g.stroke();
    } else if (z.kind === "domain" || z.kind === "inkcircle" || z.kind === "tome") {
      const col = { domain: "#ffb03a", inkcircle: "#7b6cff", tome: "#7b6cff" }[z.kind];
      const fadeIn = clamp(z.t * 4), fadeOut = clamp(z.life * 3);
      g.globalAlpha = 0.16 * fadeIn * fadeOut;
      g.fillStyle = col;
      g.beginPath();
      g.ellipse(z.x, z.y, z.r, z.r * 0.55, 0, 0, TAU);
      g.fill();
      g.globalAlpha = 0.7 * fadeIn * fadeOut;
      g.strokeStyle = col;
      g.lineWidth = 2;
      g.setLineDash([6, 4]);
      g.lineDashOffset = -this.t * 20;
      g.stroke();
    } else if (z.kind === "station") {
      g.globalAlpha = 0.14;
      g.fillStyle = "#ff7cc8";
      g.beginPath();
      g.ellipse(z.x, z.y, z.r, z.r * 0.55, 0, 0, TAU);
      g.fill();
    } else if (z.kind === "thorncage") {
      // 根须之心: a ring of thorns closing in (red-tinted while it is still harmless, then green and biting)
      const n = 18, bite = z.t >= 0.45, fade = clamp(z.life * 3) * clamp(z.t * 5);
      g.globalAlpha = 0.35 * fade;
      g.strokeStyle = bite ? "#3a8a2a" : "#ff6060";
      g.lineWidth = 2;
      g.beginPath();
      g.ellipse(z.x, z.y, z.r, z.r * 0.62, 0, 0, TAU);
      g.stroke();
      g.globalAlpha = fade;
      for (let i = 0; i < n; i++) {
        const a = (i / n) * TAU + z.t * 0.6, x = z.x + Math.cos(a) * z.r, y = z.y + Math.sin(a) * z.r * 0.62, h = bite ? 13 : 7;
        g.fillStyle = "#14281a";
        g.beginPath(); g.moveTo(x - 4, y + 2); g.lineTo(x + 4, y + 2); g.lineTo(x, y - h - 1); g.closePath(); g.fill();
        g.fillStyle = bite ? "#4f9e40" : "#7a5a3a";
        g.beginPath(); g.moveTo(x - 3, y + 1); g.lineTo(x + 3, y + 1); g.lineTo(x, y - h); g.closePath(); g.fill();
        g.fillStyle = "#d8ffa0";
        g.fillRect(Math.round(x), Math.round(y - h), 1, 2);
      }
    } else if (z.kind === "vinesweep") {
      // 根须之心: two thorny vines swing round (same angle formula as enemies.js vineAngle)
      const a = (z.id % 7) * 0.9 + Math.max(0, z.t - 0.6) * 2.1, wind = z.t < 0.6, fade = clamp(z.life * 3);
      for (const arm of [a, a + Math.PI]) {
        const ex = z.x + Math.cos(arm) * z.r, ey = z.y + Math.sin(arm) * z.r * 0.7;
        if (wind) {
          g.globalAlpha = 0.25 + 0.25 * Math.sin(this.t * 30);
          g.strokeStyle = "#ff6060";
          g.lineWidth = 10;
          g.beginPath(); g.moveTo(z.x, z.y); g.lineTo(ex, ey); g.stroke();
          continue;
        }
        g.globalAlpha = fade;
        for (const [w, col] of [[13, "#0e2412"], [9, "#2e7232"], [3, "#7fc85a"]]) {
          g.strokeStyle = col;
          g.lineWidth = w;
          g.beginPath();
          for (let k = 0; k <= 12; k++) {
            const u = 0.12 + (k / 12) * 0.88, wob = Math.sin(u * 9 + this.t * 8) * 5 * u, px = z.x + (ex - z.x) * u - Math.sin(arm) * wob, py = z.y + (ey - z.y) * u + Math.cos(arm) * wob;
            k ? g.lineTo(px, py) : g.moveTo(px, py);
          }
          g.stroke();
        }
        g.fillStyle = "#d8c08a";
        for (let k = 2; k <= 11; k += 1.5) {
          const u = k / 12, px = z.x + (ex - z.x) * u, py = z.y + (ey - z.y) * u, s = k % 3 < 1.5 ? 1 : -1;
          g.fillRect(Math.round(px - Math.sin(arm) * 7 * s), Math.round(py + Math.cos(arm) * 7 * s), 2, 3);
        }
      }
    } else if (z.kind === "gazebeam") {
      // 幻觉之眼's 凝视光束: a thin red aim line, then a hot beam sweeping (angle as enemies.js gazeAngle)
      const a = (z.a0 ?? 0) + (z.dir ?? 1) * Math.min(1.8, Math.max(0, z.t - 0.7) * 0.95), ex = z.x + Math.cos(a) * z.r, ey = z.y + Math.sin(a) * z.r;
      if (z.t < 0.7) {
        g.globalAlpha = 0.4 + 0.4 * Math.sin(this.t * 40);
        g.strokeStyle = "#ff4060";
        g.lineWidth = 2;
        g.beginPath(); g.moveTo(z.x, z.y); g.lineTo(ex, ey); g.stroke();
      } else {
        g.globalAlpha = clamp(z.life * 4);
        g.globalCompositeOperation = "lighter";
        for (const [w, col] of [[16, "rgba(255,40,80,0.35)"], [8, "#ff4a6a"], [3, "#fff0f4"]]) {
          g.strokeStyle = col;
          g.lineWidth = w;
          g.beginPath(); g.moveTo(z.x, z.y); g.lineTo(ex, ey); g.stroke();
        }
        g.globalCompositeOperation = "source-over";
      }
    } else if (z.kind === "verdict") {
      // 雷霆审判者's 网格落雷: struck cells glow yellow and pulse faster as the strike nears, safe cells stay dark with a
      // calm blue frame; at the strike the struck cells flash white
      const cells = (z._cells && z._seed === z.a0 && z._mode === z.dir) ? z._cells : ((z._seed = z.a0), (z._mode = z.dir), (z._cells = verdictCells(game.map, z.a0, z.dir)));
      const pre = z.t < 1.3, k = clamp(z.t / 1.3), fade = clamp(z.life * 4);
      for (const c of cells) {
        const x = Math.round(c.x) + 2, y = Math.round(c.y) + 2, w = Math.round(c.w) - 4, h = Math.round(c.h) - 4;
        if (!c.hit) {
          if (!pre) continue;
          g.globalAlpha = 0.5 * fade;
          g.strokeStyle = "#5ab8ff";
          g.lineWidth = 2;
          g.strokeRect(x + 4, y + 4, w - 8, h - 8);
          continue;
        }
        if (pre) {
          const pul = 0.5 + 0.5 * Math.sin(this.t * (8 + k * 22));
          g.globalAlpha = (0.12 + 0.22 * k) * (0.6 + 0.4 * pul);
          g.fillStyle = "#ffd84a";
          g.fillRect(x, y, w, h);
          g.globalAlpha = 0.5 + 0.4 * pul;
          g.strokeStyle = "#ffe880";
          g.lineWidth = 2;
          g.strokeRect(x, y, w, h);
          // a shrinking inner frame shows how long is left
          const s = (1 - k) * Math.min(w, h) * 0.45;
          g.globalAlpha = 0.6;
          g.strokeRect(x + s, y + s * (h / w), w - 2 * s, h - 2 * s * (h / w));
        } else {
          g.globalAlpha = clamp((z.t - 1.3) * -3 + 1) * fade;
          g.globalCompositeOperation = "lighter";
          g.fillStyle = "#c8f0ff";
          g.fillRect(x, y, w, h);
          g.globalCompositeOperation = "source-over";
        }
      }
    } else if (z.kind === "frostring") {
      // 霜镜女巫: a spreading ring of frost (bright rim, frosted band inside it, ice glints)
      const fade = clamp(z.life * 4);
      g.globalAlpha = 0.3 * fade;
      g.fillStyle = "#a8e0ff";
      g.beginPath();
      g.ellipse(z.x, z.y, z.r, z.r * 0.6, 0, 0, TAU);
      g.ellipse(z.x, z.y, Math.max(1, z.r - 14), Math.max(1, (z.r - 14) * 0.6), 0, 0, TAU);
      g.fill("evenodd");
      g.globalAlpha = fade;
      for (const [w, col] of [[5, "#2e6aa8"], [2, "#e8f8ff"]]) {
        g.strokeStyle = col;
        g.lineWidth = w;
        g.beginPath();
        g.ellipse(z.x, z.y, z.r, z.r * 0.6, 0, 0, TAU);
        g.stroke();
      }
      g.fillStyle = "#ffffff";
      for (let i = 0; i < 16; i++) {
        const a = (i / 16) * TAU + z.id, x = z.x + Math.cos(a) * z.r, y = z.y + Math.sin(a) * z.r * 0.6;
        g.fillRect(Math.round(x), Math.round(y - 4), 1, 4);
        g.fillRect(Math.round(x) - 1, Math.round(y - 2), 3, 1);
      }
    } else if (z.kind === "poison") {
      // bubbling toxic pool (drawn by hand, Brawl Stars style poison)
      const fade = clamp(z.life * 2) * clamp(z.t * 3);
      const pc = z.fire ? ["#7a1e06", "#ff6a1a", "#ffd04a", "#fff0a0"] : ["#2f6a1e", "#6fd23a", "#a6f05a", "#d8ffa0"];
      g.globalAlpha = 0.85 * fade;
      g.fillStyle = pc[0];
      g.beginPath();
      g.ellipse(z.x, z.y, z.r + 2, z.r * 0.62 + 2, 0, 0, TAU);
      g.fill();
      g.fillStyle = pc[1];
      g.beginPath();
      g.ellipse(z.x, z.y, z.r, z.r * 0.62, 0, 0, TAU);
      g.fill();
      g.fillStyle = pc[2];
      g.beginPath();
      g.ellipse(z.x - z.r * 0.25, z.y - z.r * 0.18, z.r * 0.45, z.r * 0.2, 0, 0, TAU);
      g.fill();
      for (let i = 0; i < 4; i++) {
        const ph = (this.t * 0.9 + i * 0.27 + (z.id % 7) * 0.13) % 1, a = i * 1.7 + z.id;
        const bx = z.x + Math.cos(a) * z.r * 0.55, by = z.y + Math.sin(a) * z.r * 0.3 - ph * 10;
        g.globalAlpha = (1 - ph) * fade;
        g.strokeStyle = pc[3];
        g.lineWidth = 1;
        g.beginPath();
        g.arc(bx, by, 1.5 + ph * 2.5, 0, TAU);
        g.stroke();
      }
    }
    g.restore();
  }
  icon(item) {
    if (this.icons[item]) return this.icons[item];
    const c = document.createElement("canvas");
    c.width = c.height = 18;
    const g = c.getContext("2d"), p = (x, y, w, h, col) => ((g.fillStyle = col), g.fillRect(x, y, w, h));
    const ink = "#1a1020";
    switch (item) {
      case "cube":
        p(3, 3, 12, 12, ink); p(4, 4, 10, 10, "#3ad07a"); p(4, 4, 10, 3, "#9affc0"); p(4, 4, 3, 10, "#7affb0"); p(11, 7, 3, 7, "#1a8a4a"); p(7, 8, 3, 3, "#eafff0");
        break;
      case "speed":
        p(5, 2, 8, 14, ink); p(6, 3, 6, 12, "#2ab8e8"); p(6, 3, 6, 2, "#c0f4ff"); p(7, 7, 4, 4, "#ffffff"); p(8, 8, 2, 2, "#2ab8e8"); p(6, 13, 6, 2, "#1a7ab0");
        break;
      case "rage":
        p(3, 4, 12, 10, ink); p(4, 5, 10, 8, "#e83a3a"); p(4, 5, 10, 2, "#ff9a8a"); p(2, 6, 1, 1, ink); p(15, 6, 1, 1, ink); p(2, 10, 1, 1, ink); p(15, 10, 1, 1, ink); p(8, 6, 2, 4, "#fff"); p(8, 11, 2, 1, "#fff");
        break;
      case "shield":
        p(4, 2, 10, 2, ink); p(2, 4, 14, 8, ink); p(4, 12, 10, 3, ink); p(7, 15, 4, 1, ink);
        p(4, 3, 10, 2, "#a8c8ff"); p(3, 5, 12, 6, "#6a9aff"); p(5, 11, 8, 3, "#4a7aea"); p(5, 5, 3, 4, "#e0ecff");
        break;
      case "heal":
        p(2, 4, 14, 11, ink); p(3, 5, 12, 9, "#ffffff"); p(3, 5, 12, 2, "#ffe0e8"); p(8, 6, 2, 7, "#ff3a5a"); p(5, 9, 8, 2, "#ff3a5a");
        break;
      case "star":
        for (const [x, y, w] of [[8, 2, 2], [7, 4, 4], [2, 6, 14], [4, 8, 10], [5, 10, 8], [4, 12, 4], [10, 12, 4], [3, 14, 3], [12, 14, 3]]) p(x - 1, y - 1, w + 2, 3, ink);
        for (const [x, y, w] of [[8, 2, 2], [7, 4, 4], [2, 6, 14], [4, 8, 10], [5, 10, 8], [4, 12, 4], [10, 12, 4], [3, 14, 3], [12, 14, 3]]) p(x, y, w, 2, "#ffd84a");
        p(7, 6, 2, 3, "#fffbe0");
        break;
      case "freeze":
        p(4, 5, 10, 10, ink); p(5, 6, 8, 8, "#8ad8f8"); p(5, 6, 8, 2, "#e0f8ff"); p(8, 2, 2, 4, ink); p(9, 1, 3, 2, "#ff9a3a"); p(7, 8, 1, 4, "#ffffff"); p(6, 9, 3, 1, "#ffffff");
        break;
      case "infuse":
        p(7, 1, 4, 16, ink); p(5, 4, 8, 10, ink); p(8, 2, 2, 14, "#ff8ae8"); p(6, 5, 6, 8, "#d05ae0"); p(7, 5, 2, 5, "#ffd0f8");
        break;
      case "orb":
        p(3, 3, 12, 12, ink); p(4, 4, 10, 10, "#ffb0dc"); p(5, 5, 4, 3, "#ffffff"); p(7, 8, 4, 3, "#ff3a7a"); p(6, 8, 1, 2, "#ff3a7a"); p(11, 8, 1, 2, "#ff3a7a");
        break;
    }
    this.icons[item] = c;
    return c;
  }
  drawPickup(g, q) {
    const bob = q.kind === "coin" ? 0 : Math.sin(q.t * 3) * 2;
    const z = (q.z || 0) + (q.kind === "coin" ? 3 : 7) - bob;
    g.fillStyle = "rgba(10,30,10,0.3)";
    g.beginPath();
    g.ellipse(q.x, q.y, q.kind === "coin" ? 4 : 7, 2.5, 0, 0, TAU);
    g.fill();
    if (q.life < 3 && Math.floor(q.life * 8) % 2) return;
    if (q.kind === "coin") {
      const w = Math.max(1, Math.round(Math.abs(Math.cos(q.t * 6)) * 4));
      g.fillStyle = "#5a3a08";
      g.fillRect(q.x - w - 1, q.y - z - 5, w * 2 + 2, 8);
      g.fillStyle = "#ffc93a";
      g.fillRect(q.x - w, q.y - z - 4, w * 2, 6);
      g.fillStyle = "#fff4b0";
      g.fillRect(q.x - w, q.y - z - 4, Math.max(1, w - 1), 2);
      return;
    }
    const ic = this.icon(q.kind === "orb" ? "orb" : q.item);
    const col = q.kind === "orb" ? "#ff7cc8" : ITEMS[q.item].color;
    g.save();
    g.globalCompositeOperation = "lighter";
    g.globalAlpha = 0.35 + 0.15 * Math.sin(q.t * 4);
    g.fillStyle = col;
    g.beginPath();
    g.arc(q.x, q.y - z - 0, 11, 0, TAU);
    g.fill();
    g.restore();
    g.drawImage(ic, Math.round(q.x - 9), Math.round(q.y - z - 9));
  }
  drawStation(g, z) {
    const x = Math.round(z.x), y = Math.round(z.y), p = (a, b, w, h, c) => ((g.fillStyle = c), g.fillRect(x + a, y + b, w, h));
    g.fillStyle = "rgba(10,30,10,0.35)";
    g.beginPath();
    g.ellipse(x, y, 14, 5, 0, 0, TAU);
    g.fill();
    p(-11, -30, 22, 30, "#1a1020");
    p(-10, -29, 20, 28, "#ffffff");
    p(-10, -29, 20, 4, "#ff9ad0");
    p(-7, -22, 14, 10, "#ff7cc8");
    p(-5, -20, 4, 3, "#ffd8ee");
    p(-2, -8, 4, 4, "#ff3a7a");
    p(-4, -6, 8, 1, "#ff3a7a");
    const bob = Math.round(Math.sin(this.t * 5) * 2);
    p(-3, -38 + bob, 6, 6, "#1a1020");
    p(-2, -37 + bob, 4, 4, "#ffb0dc");
    // remaining time
    g.fillStyle = "#ff7cc8";
    g.fillRect(x - 10, y + 3, Math.round(20 * clamp(z.life / 7)), 2);
  }
  /** an event visitor: its idle loop from assets/npc (a plain marker if the atlas is missing), feet at (x, y + 8) */
  drawNpc(g, n) {
    const x = Math.round(n.x), y = Math.round(n.y), wide = A.npc?.meta.npcs[n.id]?.file; // a whole scene (chair + sack) gets a wider shadow
    g.fillStyle = "rgba(10,20,10,0.35)";
    g.beginPath();
    g.ellipse(x, y + 8, wide ? 40 : 16, wide ? 6 : 5, 0, 0, TAU);
    g.fill();
    const N = A.npc, m = N && N.meta.npcs[n.id];
    if (!m) {
      g.fillStyle = "#c8a0ff";
      g.fillRect(x - 8, y - 30, 16, 36);
      return;
    }
    const seq = m.seq, i = Math.floor(this.t * N.meta.fps), f = seq ? seq[i % seq.length] : i % m.n;
    if (m.file) {
      // high-resolution strip: native frames drawn at k world px per source px (crisp at the 2x canvas)
      const s = m.cell, k = m.k, im = N.sheets[m.file];
      g.drawImage(im, f * s, 0, s, s, x - m.ox * k, y + 8 - m.oy * k, s * k, s * k);
      return;
    }
    const s = N.meta.cell;
    g.drawImage(N.image, f * s, m.row * s, s, s, x - m.ox, y + 8 - m.oy, s, s);
  }
  drawShopItem(g, it, me) {
    const x = Math.round(it.x), y = Math.round(it.y);
    // pedestal
    g.fillStyle = "rgba(10,30,10,0.35)";
    g.beginPath();
    g.ellipse(x, y + 14, 18, 6, 0, 0, TAU);
    g.fill();
    g.fillStyle = "#1a1020";
    g.fillRect(x - 16, y - 2, 32, 16);
    g.fillStyle = "#d8c8a0";
    g.fillRect(x - 15, y - 1, 30, 7);
    g.fillStyle = "#a89070";
    g.fillRect(x - 15, y + 6, 30, 7);
    if (it.id === "gacha") {
      // capsule machine
      g.fillStyle = "#1a1020";
      g.fillRect(x - 12, y - 34, 24, 34);
      g.fillStyle = "#ff5a7a";
      g.fillRect(x - 11, y - 14, 22, 13);
      g.fillStyle = "#cfefff";
      g.fillRect(x - 10, y - 33, 20, 18);
      const cols = ["#ffd84a", "#5fb4ff", "#c27bff", "#5dff7a", "#ff7cc8"];
      for (let i = 0; i < 6; i++) {
        g.fillStyle = cols[i % 5];
        g.fillRect(x - 8 + (i % 3) * 6, y - 22 - Math.floor(i / 3) * 6 + Math.round(Math.sin(this.t * 3 + i) * 1), 4, 4);
      }
      g.fillStyle = "#ffffff";
      g.fillRect(x - 9, y - 32, 3, 6);
      g.fillStyle = "#1a1020";
      g.fillRect(x - 3, y - 11, 6, 6);
      g.fillStyle = "#ffd84a";
      g.fillRect(x - 2, y - 10, 4, 4);
    } else {
      const ic = this.icon(it.id === "heal" ? "heal" : it.id === "maxshield" ? "shield" : "cube");
      g.drawImage(ic, x - 9, y - 22 + Math.round(Math.sin(this.t * 3) * 2));
    }
    const near = me && Math.abs(me.x - x) < 26 && Math.abs(me.y - (y + 16)) < 26;
    this.text(g, `${it.name}`, x, y + 24, near ? "#ffe14a" : "#ffffff", 11);
    this.text(g, `◎${it.price}`, x, y + 37, "#ffd84a", 11);
    if (near) this.text(g, input.touch ? "按攻击购买" : "按 J 购买", x, y - 46 + Math.sin(this.t * 5) * 2, "#5dff7a", 11);
  }
  /** boss shovel: a light pillar in its colour and the shovel bobbing above a glow */
  drawShovelDrop(g, si, t) {
    const x = si.x, y = si.y, bob = Math.sin(t * 4) * 3;
    g.save();
    const gr = g.createLinearGradient(0, y - 120, 0, y);
    gr.addColorStop(0, "rgba(255,255,255,0)");
    gr.addColorStop(1, si.col);
    g.globalCompositeOperation = "lighter";
    g.globalAlpha = 0.55 + 0.2 * Math.sin(t * 6);
    g.fillStyle = gr;
    g.fillRect(x - 12, y - 140, 24, 140);
    g.fillRect(x - 5, y - 160, 10, 160);
    g.globalCompositeOperation = "source-over";
    g.globalAlpha = 0.5;
    g.fillStyle = si.col;
    g.beginPath();
    g.ellipse(x, y, 18, 6, 0, 0, TAU);
    g.fill();
    g.globalAlpha = 1;
    const ic = shovelIcon(si.kind);
    if (ic) g.drawImage(ic, x - 16, y - 40 + bob, 32, 32);
    g.restore();
  }
  drawChest(g, c) {
    const x = Math.round(c.x), y = Math.round(c.y), b = Math.round(Math.abs(Math.sin(this.t * 4)) * -2);
    const GOLD = { "#c05a2a": "#e8b02a", "#ff9a5a": "#fff09a", "#9a3a1a": "#b8801a", "#ffd84a": "#fff6c8" }; // 梦境大陆's golden chests
    const p = (a, bb, w, h, col) => ((g.fillStyle = c.gold ? GOLD[col] || col : col), g.fillRect(x + a, y + bb + b, w, h));
    g.fillStyle = "rgba(10,30,10,0.35)";
    g.beginPath();
    g.ellipse(x, y + 8, 16, 5, 0, 0, TAU);
    g.fill();
    p(-15, -16, 30, 24, "#1a1020");
    p(-14, -15, 28, 9, "#c05a2a");
    p(-14, -15, 28, 2, "#ff9a5a");
    p(-14, -6, 28, 13, "#9a3a1a");
    p(-14, -7, 28, 3, "#ffd84a");
    p(-3, -9, 6, 7, "#ffd84a");
    p(-2, -7, 2, 3, "#1a1020");
    p(-14, -15, 3, 22, "#ffd84a");
    p(11, -15, 3, 22, "#ffd84a");
  }

  // ---------------------------------------------------------- bullets & lines
  drawBullets(game, cx, cy) {
    this.shotCount = 0;
    let P;
    for (const b of game.bullets) {
      const x = b.x - 0, y = b.y - (b.z || 0);
      if (b.side === "e") {
        const r = b.r + (b.big ? 1 : 0);
        if(x+r+5<cx || x-r-5>cx+VIEW_W || y+r+5<cy || y-r-5>cy+VIEW_H) continue;
        const hex = b.kind === "fire" ? "#ff8a2a" : b.kind === "ghost" ? "#9ab8ff" : b.kind === "volt" ? "#78d0ff" : b.kind === "dream" ? "#c890ff" : "#ff3a6a";
        const sprite = shotSprite(r, H(hex));
        this.shots[this.shotCount++] = sprite;
        this.shots[this.shotCount++] = Math.round(x - cx) - sprite.mid;
        this.shots[this.shotCount++] = Math.round(y - cy) - sprite.mid;
        continue;
      }
      P ??= this.fx.painter("front");
      if (b.kind === "qwen") { crescent(P,b); continue; }
      let el = ELEM[b.elem] || ELEM.water;
      const ang = Math.atan2(b.vy, b.vx), tk = b.kind && b.kind.startsWith("pet_") ? petTint(game.player(b.owner), this.t) : null; // 异色 pet shots
      if (tk && game.player(b.owner)?.pet?.skin) el = b.kind === "pet_dragon" ? { ...el, color: tk("#ff7433"), glow: tk("#ffb448") } : { ...el, color: tk(el.color), glow: tk(el.glow) }; // (a 异色 dragon's trail follows its fireball, not the purple 焰)
      const r = b.r;
      if (b.wave) {
        const nx = -Math.sin(ang), ny = Math.cos(ang);
        for (let i = -3; i <= 3; i++) {
          const k = 1 - Math.abs(i) / 4;
          P.circle(x + nx * i * 6 - Math.cos(ang) * Math.abs(i) * 3, y + ny * i * 6 - Math.sin(ang) * Math.abs(i) * 3, 5 * k + 2, H(i === 0 ? "#ffffff" : el.color), 1);
        }
        P.glow(x, y, 30, H(el.glow), 0.5);
        continue;
      }
      if (b.arcTo) {
        // lobbed bubble with ground shadow
        P.circle(b.x, b.y + 0, 5, H("#1a3010"), 0.4);
        P.circle(x, y, 7, H("#ffffff"), 1);
        P.circle(x, y, 6, H(el.color), 1);
        P.circle(x - 2, y - 2, 2, H("#ffffff"), 1);
        P.glow(x, y, 14, H(el.glow), 0.5);
        continue;
      }
      // trail
      const tl = Math.min(14, b.t * 300);
      P.glowLine(x - Math.cos(ang) * tl, y - Math.sin(ang) * tl, x, y, r * 0.8, H(el.color), 0.45);
      switch (b.kind) {
        case "pet_dragon":
          for(let j=8;j>=1;j--){const d=j*3.4,w=Math.max(1,r*(1-j/10));P.circle(x-Math.cos(ang)*d,y-Math.sin(ang)*d+Math.sin(this.t*20+j)*j*.22,w,H(tk(j>4?'#e3442d':'#ffb448')),1-j*.08);}
          P.circle(x,y,r+1,H(tk('#7b2032')),1);P.circle(x,y,r,H(tk('#ff7433')),1);P.circle(x-1,y-1,Math.max(1,r-2),H(tk('#ffe79b')),1);break;
        case "pet_fox":
        case "pet_phoenix": {
          const cs=Math.cos(ang),sn=Math.sin(ang),col=tk(b.kind==='pet_fox'?'#ffe699':'#baf4ff');
          for(let i=-6;i<=6;i++)for(let j=-2;j<=2;j++)if(Math.abs(j)<=2-Math.abs(i)/4)P.dot(x+cs*i-sn*j,y+sn*i+cs*j,H(j===0?'#fff':col));
          break;
        }
        case "gpt":
          P.circle(x, y, r + 1, H("#2a1050"), 1);
          P.circle(x, y, r, H(el.color), 1);
          P.circle(x, y, r - 2, H("#ffffff"), 1);
          break;
        case "claude":
        case "sunbolt": {
          // bookmark: small rotated rectangle
          const cs = Math.cos(ang), sn = Math.sin(ang);
          for (let i = -4; i <= 4; i++) for (let j = -1; j <= 1; j++) P.dot(x + cs * i - sn * j, y + sn * i + cs * j, H(i > 2 ? "#ffffff" : el.color));
          break;
        }
        case "doubao":
          P.circle(x, y, r + 1, H("#ffffff"), 1);
          P.circle(x, y, r, H(el.color), 1);
          P.circle(x - 1, y - 2, 2, H("#ffffff"), 1);
          break;
        case "glm": {
          const cs = Math.cos(ang), sn = Math.sin(ang);
          for (let i = -4; i <= 4; i++) for (let j = -2; j <= 2; j++) P.dot(x + cs * i - sn * j, y + sn * i + cs * j, H(Math.abs(j) === 2 || Math.abs(i) === 4 ? "#1a1430" : i === 0 ? el.color : "#f0eaff"));
          break;
        }
        case "grok":
        case "grokb":
          P.line(x - Math.cos(ang) * 6, y - Math.sin(ang) * 6, x, y, H(el.color), 1);
          P.circle(x, y, 2, H("#ffffff"), 1);
          break;
        default:
          P.circle(x, y, r + 1, H("#0a2040"), 1);
          P.circle(x, y, r, H(el.color), 1);
          P.circle(x - 1, y - 1, Math.max(1, r - 2), H("#e8f8ff"), 1);
      }
      P.glow(x, y, r + 7, H(el.glow), 0.5);
    }
  }
  /** a forked lightning bolt: a stable jagged path that re-rolls 20×/s, glow + core, grows over l.grow seconds */
  drawBolt(g, l, a) {
    const age = l.max - l.life, grow = l.grow ? clamp(age / l.grow) : 1, dx = l.x1 - l.x0, dy = l.y1 - l.y0, len = Math.hypot(dx, dy);
    if (len < 1) return;
    let s = (l.seed + Math.floor(this.t * 20) * 97) | 0;
    const rnd = () => ((s = (s * 1103515245 + 12345) & 0x7fffffff) / 0x7fffffff);
    const nx = -dy / len, ny = dx / len, n = Math.max(4, Math.round(len / 13)), amp = Math.min(13, 4 + len * 0.06), pts = [];
    for (let i = 0; i <= n; i++) {
      const k = i / n, j = i === 0 || i === n ? 0 : (rnd() - 0.5) * 2 * amp * Math.sin(Math.PI * k) ** 0.5;
      pts.push([l.x0 + dx * k + nx * j, l.y0 + dy * k + ny * j, k]);
    }
    const cut = pts.filter((q) => q[2] <= grow + 1e-6);
    if (cut.length < pts.length) {
      const i = cut.length, q0 = pts[i - 1], q1 = pts[i], u = (grow - q0[2]) / (q1[2] - q0[2]);
      cut.push([q0[0] + (q1[0] - q0[0]) * u, q0[1] + (q1[1] - q0[1]) * u, grow]);
    }
    const branches = [];
    for (let b = 0; b < 2; b++) {
      const i = 1 + Math.floor(rnd() * (n - 1));
      if (pts[i][2] > grow) continue;
      const side = rnd() < 0.5 ? -1 : 1, bl = len * (0.12 + rnd() * 0.12), ang = Math.atan2(dy, dx) + side * (0.5 + rnd() * 0.5);
      branches.push([pts[i], [pts[i][0] + Math.cos(ang) * bl * 0.5 + nx * side * 3, pts[i][1] + Math.sin(ang) * bl * 0.5 + ny * side * 3], [pts[i][0] + Math.cos(ang) * bl, pts[i][1] + Math.sin(ang) * bl]]);
    }
    const alpha = Math.min(1, a * 1.7), path = (list) => { g.beginPath(); list.forEach(([x, y], i) => (i ? g.lineTo(x, y) : g.moveTo(x, y))); g.stroke(); };
    g.save();
    g.lineCap = g.lineJoin = "round";
    // a dark rim first (normal blending) keeps the bolt readable on bright floors, then additive glow and core
    g.strokeStyle = "#3a1d05";
    g.lineWidth = l.w + 3.5;
    g.globalAlpha = alpha * 0.55;
    path(cut);
    g.globalCompositeOperation = "lighter";
    for (const [w, al, col] of [[l.w + 9, 0.16, l.color], [l.w + 3, 0.55, l.color], [Math.max(1.2, l.w * 0.55), 1, "#ffffff"]]) {
      g.strokeStyle = col;
      g.lineWidth = w;
      g.globalAlpha = alpha * al;
      path(cut);
      g.lineWidth = Math.max(1, w * 0.5);
      for (const br of branches) path(br);
    }
    const [hx, hy] = cut[cut.length - 1], r = l.w * 2.2 + 3;
    const glow = g.createRadialGradient(hx, hy, 0, hx, hy, r);
    glow.addColorStop(0, "rgba(255,255,255,.9)");
    glow.addColorStop(1, "rgba(255,240,160,0)");
    g.globalAlpha = alpha;
    g.fillStyle = glow;
    g.fillRect(hx - r, hy - r, r * 2, r * 2);
    g.restore();
  }
  /** an impact burst: white flash, short jagged rays thrown outward, a few embers (no ring) */
  drawSpark(g, l, a) {
    const u = 1 - a, r = l.w, x = l.x0, y = l.y0;
    let s = l.seed | 0;
    const rnd = () => ((s = (s * 1103515245 + 12345) & 0x7fffffff) / 0x7fffffff);
    g.save();
    g.globalCompositeOperation = "lighter";
    g.lineCap = "round";
    const core = r * (0.55 - u * 0.45);
    if (core > 0) {
      const glow = g.createRadialGradient(x, y, 0, x, y, core * 2.2);
      glow.addColorStop(0, "rgba(255,255,255,1)");
      glow.addColorStop(0.4, "rgba(255,236,150,.8)");
      glow.addColorStop(1, "rgba(255,210,90,0)");
      g.globalAlpha = Math.min(1, a * 1.6);
      g.fillStyle = glow;
      g.fillRect(x - core * 2.2, y - core * 2.2, core * 4.4, core * 4.4);
    }
    for (let i = 0; i < 9; i++) {
      const ang = (i / 9) * TAU + rnd() * 0.5, r0 = r * (0.15 + u * 0.55), r1 = r * (0.55 + rnd() * 0.45) * (0.6 + u * 0.7);
      const mx = (r0 + r1) / 2, k = (rnd() - 0.5) * 0.5;
      g.strokeStyle = i % 3 ? l.color : "#ffffff";
      g.lineWidth = i % 3 ? 2 : 1.4;
      g.globalAlpha = a;
      g.beginPath();
      g.moveTo(x + Math.cos(ang) * r0, y + Math.sin(ang) * r0 * 0.75);
      g.lineTo(x + Math.cos(ang + k) * mx, y + Math.sin(ang + k) * mx * 0.75);
      g.lineTo(x + Math.cos(ang) * r1, y + Math.sin(ang) * r1 * 0.75);
      g.stroke();
    }
    g.fillStyle = "#fff6c8";
    for (let i = 0; i < 6; i++) {
      const ang = rnd() * TAU, d = r * (0.4 + u * (0.8 + rnd() * 0.6));
      g.globalAlpha = a;
      g.fillRect(Math.round(x + Math.cos(ang) * d), Math.round(y + Math.sin(ang) * d * 0.75 - u * 6), 2, 2);
    }
    g.restore();
  }
  drawLines(g, game) {
    for (const original of game.lines) {
      const l=petLine(game,original);if(!l)continue;
      const a = clamp(l.life / l.max);
      g.save();
      if (l.kind === "warn") {
        const ang = Math.atan2(l.y1 - l.y0, l.x1 - l.x0), len = Math.hypot(l.x1 - l.x0, l.y1 - l.y0);
        g.translate(l.x0, l.y0);
        g.rotate(ang);
        g.globalAlpha = 0.25 + 0.25 * Math.sin(this.t * 30);
        g.fillStyle = l.color;
        g.fillRect(0, -l.w / 2, len, l.w);
        g.restore();
        continue;
      }
      if (l.kind === "bolt" || l.kind === "spark") {
        g.restore();
        l.kind === "bolt" ? this.drawBolt(g, l, a) : this.drawSpark(g, l, a);
        continue;
      }
      g.globalCompositeOperation = "lighter";
      g.strokeStyle = l.color;
      g.globalAlpha = a;
      if (l.kind === "zap") {
        const n = 7, pts = [];
        for (let i = 0; i <= n; i++) {
          const k = i / n, j = i === 0 || i === n ? 0 : (Math.random() - 0.5) * 14;
          const nx = -(l.y1 - l.y0), ny = l.x1 - l.x0, nl = Math.hypot(nx, ny) || 1;
          pts.push([l.x0 + (l.x1 - l.x0) * k + (nx / nl) * j, l.y0 + (l.y1 - l.y0) * k + (ny / nl) * j]);
        }
        for (const [w, al] of [[l.w + 4, 0.25], [l.w, 1]]) {
          g.lineWidth = w;
          g.globalAlpha = a * al;
          g.beginPath();
          pts.forEach(([x, y], i) => (i ? g.lineTo(x, y) : g.moveTo(x, y)));
          g.stroke();
        }
        g.strokeStyle = "#ffffff";
        g.lineWidth = 1;
        g.beginPath();
        pts.forEach(([x, y], i) => (i ? g.lineTo(x, y) : g.moveTo(x, y)));
        g.stroke();
      } else {
        for (const [w, al] of [[l.w + 6, 0.2], [l.w, 0.8], [Math.max(1, l.w / 3), 1]]) {
          g.lineWidth = w;
          g.globalAlpha = a * al;
          g.strokeStyle = w === Math.max(1, l.w / 3) ? "#ffffff" : l.color;
          g.beginPath();
          g.moveTo(l.x0, l.y0);
          g.lineTo(l.x1, l.y1);
          g.stroke();
        }
      }
      g.restore();
    }
  }
}
