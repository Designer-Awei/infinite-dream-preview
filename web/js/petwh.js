// 宠物仓库：从主页角色右上方的宠物入口进入。右侧是库存格子（前三格固定为普通、稀有、史诗宠物蛋，其后每只已孵化的宠物；上锁的排在前面），
// 左侧是选中宠物：动画（左上角上锁按钮）、名字旁的异色 / 品质标签、词条（数值与范围）、经验条，以及
// 出战 / 进化 / 注入经验 / 融合 / 详情 / 放生。孵蛋与融合在面板内揭晓：蛋摇晃、裂开、宠物现身。图鉴按种类列出原色与各异色。点面板外关闭。
import { PETS, PET_ORDER, PET_CAPACITY, PET_STAGES, PET_EVOLVE, PET_MAX_XP, TRAITS, QUALITY, FUSE, fuseOdds, EGGS, EGG_KINDS, PET_ITEMS, DEX_REWARDS, petQuality, petScore, petPortrait, skinsOf, rainbowChance, eggCount, traitCap, traitBand } from "./petdata.js";
import { PET_SKINS } from "./petskins.js";
import { warehouseSpace, capacityReason, petState, findPet, equipPet, injectXP, injectNext, toggleLock, releasePet, releaseXP, fusePets, spendable, itemFor, useItem, incubate, hatchNow, hatchNowCost, hatchSlot, slotLeft, speedSlot, speedCost, dexCount, dexClaimable, claimDex } from "./petsave.js";
import { open, condition } from "./campaign.js";
import { load, save, mineState } from "./save.js";
import { uiRoot, btn, toast } from "./ui.js";
import { el } from "./util.js";
import { sfx } from "./audio.js";
import { petPreview, setPetPreview } from "./petpreview.js";
import { showPetDetail } from "./petui.js";

// shell colours by egg kind: [light, mid, shadow, spots] — 宠物蛋 cream / teal, UR blue / white, HUR purple / gold
const EGG_PAL = { base: ["#fffaf0", "#f4ead4", "#d8c8a8", "#4ec0b0"], ur: ["#e8f6ff", "#8cc8ff", "#4a86d8", "#ffffff"], hur: ["#f4e0ff", "#c48aff", "#8048c8", "#ffd84a"] };
/** a code-drawn pixel egg (24 x 30) in its kind's colours; crack 0..3 draws that many crack segments */
export function drawEgg(c, crack = 0, kind = "base") {
  const P = EGG_PAL[kind] || EGG_PAL.base;
  const g = c.getContext("2d"), W = 24, H = 30;
  c.width = W;
  c.height = H;
  // a real egg: narrow, rounded top and a wide, full bottom (widest just below the middle). v runs -1 (top, row 2) to 1
  // (bottom, row 28); the half width at v is sqrt(1 - v²) · (1 + 0.24 v), so the outline is still centred in the canvas
  const half = (v) => (Math.abs(v) >= 1 ? 0 : 9.9 * Math.sqrt(1 - v * v) * (1 + 0.24 * v));
  const at = (x, y) => ({ u: (x + 0.5 - 12), v: (y + 0.5 - 15.5) / 13 });
  const inside = (x, y) => {
    const { u, v } = at(x, y);
    return Math.abs(u) < half(v);
  };
  for (let y = 0; y < H; y++) for (let x = 0; x < W; x++) {
    if (!inside(x, y)) {
      if (inside(x - 1, y) || inside(x + 1, y) || inside(x, y - 1) || inside(x, y + 1)) (g.fillStyle = "#1a1020"), g.fillRect(x, y, 1, 1);
      continue;
    }
    // light from the upper left: a soft highlight there, shadow along the right side and the bottom curve
    const { u, v } = at(x, y), w = half(v), k = u / w;
    const lit = (k + 0.38) ** 2 * 1.4 + (v + 0.5) ** 2 * 2.2 < 0.16, dark = k > 0.52 || v > 0.8 || (v > 0.55 && k > 0.15);
    g.fillStyle = lit ? P[0] : dark ? P[2] : P[1];
    g.fillRect(x, y, 1, 1);
  }
  g.fillStyle = P[3];
  for (const [x, y, w] of [[7, 12, 3], [13, 7, 2], [15, 17, 3], [8, 21, 2], [16, 11, 1], [11, 16, 1]]) g.fillRect(x, y, w, w > 1 ? 2 : 1);
  g.fillStyle = "#1a1020";
  const seg = [[[7, 10], [9, 12], [11, 10], [13, 12]], [[13, 12], [15, 10], [17, 12]], [[11, 10], [12, 7], [11, 5]]];
  for (let k = 0; k < Math.min(crack, seg.length); k++) {
    const pts = seg[k];
    for (let i = 1; i < pts.length; i++) {
      const [x0, y0] = pts[i - 1], [x1, y1] = pts[i], n = Math.max(Math.abs(x1 - x0), Math.abs(y1 - y0));
      for (let t = 0; t <= n; t++) g.fillRect(Math.round(x0 + ((x1 - x0) * t) / n), Math.round(y0 + ((y1 - y0) * t) / n), 1, 1);
    }
  }
}
let lastScore = { uid: null, v: 0 }, scoreRaf = 0, injected = null;
/** Warehouse cards use pre-rendered lossless stills, not persistent canvas layers.
 *  tools/render_warehouse_icons.py uses the original drawEgg/skinnedFrame pixel code. */
export const eggImage = (kind, ready = false) => `assets/warehouse/egg-${kind}-${ready ? 1 : 0}.png`;
function portrait(box, p) {
  const src = p.skin ? `assets/warehouse/${p.id}-${p.stage}-${p.skin}.webp` : petPortrait(p.id, p.stage);
  if (box.dataset.portrait === src && box.firstElementChild?.tagName === "IMG") return;
  const im = new Image();
  im.alt = "";
  im.decoding = "async";
  if (p.skin) im.onerror = () => { im.onerror = null; im.src = petPortrait(p.id, p.stage); };
  im.src = src;
  box.dataset.portrait = src;
  box.replaceChildren(im);
}
const order = (st) => [...st.list].sort((a, b) => (b.lock - a.lock) || ((b.uid === st.equipped) - (a.uid === st.equipped)) || (!!b.skin - !!a.skin) || (b.stage - a.stage) || (petQuality(b) - petQuality(a)) || (b.t - a.t));
/** one trait row: name, value, where it sits in its quality's range, and that range (流彩 shows the 150% cap too) */
const traitLine = (p) => ([k, v]) => {
  const t = TRAITS[k], [lo, hi] = traitBand(p.q, k), cap = traitCap(p, k), pos = Math.min(1, (v - lo) / Math.max(1, cap - lo));
  return `<div class="wh-tr"><b>${t.name}</b><span class="wh-td">${t.desc} ${t.minus ? "-" : "+"}${v}%</span><i class="wh-tb"><u style="width:${Math.round(8 + pos * 92)}%"></u></i><small>${lo}~${cap}%</small></div>`;
};

/** sparse, uneven rays for the hatch reveal: 9~12 beams, each 3~11° wide with gaps of 14~42°, a little brighter or
 *  dimmer each (流彩: every beam its own colour) — a conic-gradient built fresh each time */
const RAINBOW_COLS = ["#ff6a6a", "#ffd84a", "#6ee08a", "#5aa8ff", "#c27bff", "#ff8ad8"];
function rayBg(Q, alpha) {
  const stops = [];
  let a = Math.random() * 20, i = 0;
  while (a < 345) {
    const w = 3 + Math.random() * 8, col = Q.rainbow ? RAINBOW_COLS[i++ % RAINBOW_COLS.length] : Q.col, k = Math.round(alpha * (0.6 + Math.random() * 0.7) * 100);
    const c = `color-mix(in srgb, ${col} ${Math.min(60, k)}%, transparent)`;
    stops.push(`transparent ${a.toFixed(1)}deg`, `${c} ${a.toFixed(1)}deg`, `${c} ${(a + w).toFixed(1)}deg`, `transparent ${(a + w).toFixed(1)}deg`);
    a += w + 14 + Math.random() * 28;
  }
  return `conic-gradient(${stops.join(",")}, transparent 360deg)`;
}
/** the quality chip, and the 异色 chip when there is one (流彩 shows once, as its quality) */
const tags = (p) => {
  const q = petQuality(p), Q = QUALITY[q];
  const skin = p.skin && p.skin !== "flow" ? `<span class="wh-chip shiny">${PET_SKINS[p.skin].name}</span>` : "";
  return skin + `<span class="wh-chip${Q.rainbow ? " rainbow" : ""}" style="--qc:${Q.col}">${Q.name}</span>`;
};
const qBar = (q) => (QUALITY[q].rainbow ? "linear-gradient(90deg,#ff6a6a,#ffd84a,#6ee08a,#5aa8ff,#c27bff)" : QUALITY[q].col);

export function showWarehouse(onClose) {
  const account=load(), tips=account.story.tips;
  if(!open(account,"pets"))return toast(condition("pets"));
  if(!account.story.legacy && !tips.hatch && eggCount(account.pets)){
    tips.hatch=true;save();toast("选择蛋 → 孵化 → 到时领取，也可用星砂加速",4200);
  } else if(!account.story.legacy && !tips.fuse && open(account,"breed") && account.pets.list.filter(p=>spendable(p,account.pets)).length>=2) {
    tips.fuse=true;save();toast("选择主宠和副宠，确认融合将消耗两只宠物。用淬灵露或流彩晶培养词条。",5200);
  }
  document.querySelector(".wh-modal")?.remove();
  const md = el("div", "modal pet-modal wh-modal");
  md.innerHTML = `<section class="wh-panel" role="dialog" aria-modal="true" aria-labelledby="wh-title">
    <header class="topbar wh-top"><div class="wh-tl"><button class="btn gray small back-btn">◀ 返回</button><h2 id="wh-title" class="outline">宠物仓库<span class="wh-cap o1"></span></h2><span class="wh-hbtn"></span></div><div class="wh-wallet o1"></div></header>
    <div class="wh-body">
      <div class="wh-detail"></div>
      <div class="wh-right"><div class="wh-slots"></div><div class="wh-grid"></div></div>
    </div></section>`;
  const $ = (s) => md.querySelector(s);
  const close = () => (md.remove(), onClose?.());
  md.querySelector(".back-btn").onclick = () => (sfx("click"), close());
  md.onkeydown = (e) => e.key === "Escape" && (e.stopPropagation(), close());
  uiRoot().appendChild(md);
  let sel = petState().equipped || order(petState())[0]?.uid || null, confirmRelease = false, canvas = null, fuseA = null;
  // 图鉴: an icon button (a small code-drawn book), right-aligned with the preview area below
  {
    const b = el("button", "btn small tb-ico wh-dexbtn", "<canvas width=\"14\" height=\"14\"></canvas>");
    b.title = "宠物图鉴";
    b.setAttribute("aria-label", "宠物图鉴");
    const g = b.querySelector("canvas").getContext("2d"), r = (c, x, y, w, h) => ((g.fillStyle = c), g.fillRect(x, y, w, h));
    r("#1a1020", 1, 1, 12, 12); r("#ff8ad8", 2, 2, 5, 10); r("#c04a98", 7, 2, 1, 10); r("#ff8ad8", 8, 2, 4, 10); r("#fff2f8", 3, 3, 2, 1);
    r("#fffaf0", 9, 5, 2, 3); r("#fffaf0", 10, 4, 1, 1); r("#4ec0b0", 9, 6, 1, 1); r("#fffaf0", 3, 6, 3, 1); r("#fffaf0", 3, 8, 2, 1);
    b.onclick = () => (sfx("click"), codex());
    $(".wh-hbtn").appendChild(b);
  }

  const wallet = (st = petState()) => {
    const space = warehouseSpace(st);
    const cap = $(".wh-cap");
    cap.textContent = Math.min(space.used,PET_CAPACITY) + "/" + PET_CAPACITY;
    cap.title = "宠物数量 / 仓库容量 · 孵化槽 " + space.pending + "/3（不占仓库）";
    const rc = rainbowChance(st.rb) * 100;
    const items = Object.entries(PET_ITEMS).filter(([k]) => st.items[k] > 0).map(([k, it]) => `<span>${it.name} <b>${st.items[k]}</b></span>`).join("");
    $(".wh-wallet").innerHTML = `${items}<span>经验池 <b>${st.pool}</b></span><span>星砂 <b>${mineState().stars}</b></span><span title="每次孵化或融合没出流彩，下次概率 +0.05%，最高 5%；出了流彩后回到 0.2%">流彩 <b class="wh-rc">${rc.toFixed(rc < 1 ? 2 : 1)}%</b></span>`;
  };
  const grid = (st = petState()) => {
    const g = $(".wh-grid"), old = new Map([...g.children].map(c => [c.dataset.key, c])), next = [];
    // Keep each inventory node and its image across selection, incubation and periodic slot updates.
    for (const k of EGG_KINDS) {
      const n = st.eggs[k], key = "egg:" + k, fl = EGGS[k].floor;
      let egg = old.get(key);
      if (!egg) {
        egg = el("button", `wh-card wh-egg e-${k}`, `<img src="${eggImage(k)}" alt=""><b class="o1">${QUALITY[fl].name}</b><i class="wh-n o1"></i>`);
        egg.dataset.key = key;
      }
      egg.classList.toggle("none", !n);
      egg.querySelector(".wh-n").textContent = "×" + n;
      egg.title = n ? `${EGGS[k].name}：放入孵化槽，${EGGS[k].min} 分钟后孵化出${QUALITY[fl].name}或更高品质` : "击败首领、矿场撤离可获得宠物蛋，积攒也可兑换";
      egg.onclick = () => (n ? (sfx("click"), eggAsk(k)) : toast("击败首领、矿场撤离可获得宠物蛋，积攒也可兑换"));
      next.push(egg);old.delete(key);
    }
    const A = fuseA && findPet(fuseA, st);
    for (const p of order(st)) {
      const q = petQuality(p), mate = A && p !== A && spendable(p, st), key = "pet:" + p.uid;
      let c = old.get(key);
      if (!c) {
        c = el("button", "wh-card", `<span class="wh-pic"></span><i class="wh-q"></i><span class="wh-st o1"></span><i class="wh-lock" hidden>🔒</i><i class="wh-on o1" hidden>出战</i>`);
        c.dataset.key = key;
        c.dataset.uid = p.uid;
      }
      c.className = "wh-card" + (p.uid === sel ? " on" : "") + (p.skin ? (p.skin === "flow" ? " rainbow" : " shiny") : "") + (A ? (p === A ? " fuse-a" : mate ? " fuse-ok" : " fuse-no") : "");
      c.style.setProperty("--pc", PETS[p.id].color);
      c.querySelector(".wh-q").style.background = qBar(q);
      c.querySelector(".wh-st").textContent = PET_STAGES[p.stage - 1];
      c.querySelector(".wh-lock").hidden = !p.lock;
      c.querySelector(".wh-on").hidden = p.uid !== st.equipped;
      portrait(c.querySelector(".wh-pic"), p);
      c.onclick = () => {
        if (A) {
          if (p === A) return cancelFuse();
          if (!mate) return toast("上锁或出战中的宠物不能融合");
          return fuseConfirm(A, p);
        }
        if (sel === p.uid) return;
        sfx("click");
        sel = p.uid;
        confirmRelease = false;
        injected = null;
        refresh();
      };
      next.push(c);old.delete(key);
    }
    // Remove only departed pets and move only changed positions; never rebuild the grid for a tap.
    for (const c of old.values()) c.remove();
    next.forEach((node, i) => { if (g.children[i] !== node) g.insertBefore(node, g.children[i] || null); });
  };
  const detail = (st = petState()) => {
    const p = sel && findPet(sel, st), box = $(".wh-detail");
    if (!p) {
      canvas = null;
      box.innerHTML = `<div class="wh-empty o1"><canvas></canvas><p>${eggCount(st) ? "点右侧的宠物蛋孵化你的第一只宠物。" : "还没有宠物。击败首领可获得宠物蛋，也可以在扭蛋机用积攒兑换。"}</p></div>`;
      drawEgg(box.querySelector("canvas"));
      return;
    }
    const d = PETS[p.id], q = petQuality(p), next = PET_EVOLVE[p.stage + 1], to = next ? next.xp : null, ms = mineState();
    if (!canvas || !canvas.isConnected) {
      box.innerHTML = `<div class="wh-view"><div class="wh-anim"></div><button class="wh-lockbtn" aria-label="上锁"></button><div class="wh-score"><i class="o1">评分</i><b class="outline"></b></div></div>
        <div class="wh-head" title="点击上方宠物查看技能详情"><b class="wh-name outline"></b><span class="wh-tags o1"></span></div>
        <div class="wh-traits o1"></div><div class="wh-xprow"><div class="wh-xp"><u></u><span class="o1"></span></div><button class="wh-xpadd" aria-label="注入经验"><i></i></button></div><div class="wh-btns"></div>`;
      canvas = petPreview(box.querySelector(".wh-anim"), p.id, p.stage, "lobby", false, [640, 300], false, true, true);
      box.querySelector(".wh-view").insertAdjacentHTML("beforeend", `<span class="wh-hint o1">点击查看详情</span>`);
    }
    // tap the pet on the stage: its detail panel (skills, demos)
    box.querySelector(".wh-anim").onclick = () => (sfx("click"), md.remove(), showPetDetail(p.uid, () => showWarehouse(onClose)));
    const previewKey = `${p.id}:${p.stage}:${p.skin || ""}`;
    if (canvas.dataset.petKey !== previewKey) { canvas.dataset.petKey = previewKey; setPetPreview(canvas, { id: p.id, stage: p.stage, skin: p.skin }); }
    box.style.setProperty("--pc", d.color);
    box.querySelector(".wh-name").textContent = d.name;
    box.querySelector(".wh-name").style.color = d.color;
    box.querySelector(".wh-tags").innerHTML = tags(p);
    const lk = box.querySelector(".wh-lockbtn");
    lk.textContent = p.lock ? "🔒" : "🔓";
    lk.classList.toggle("on", p.lock);
    lk.title = p.lock ? "已上锁：不能放生（点击解锁）" : "上锁：防止误放生，排在前面";
    lk.onclick = () => (sfx("click"), toast(toggleLock(p.uid) ? "已上锁" : "已解锁"), (confirmRelease = false), refresh());
    // 评分 top-right: counts up with a +N when the same pet's score rises (经验, 进化, 淬炼)
    {
      const sc = petScore(p), sb = box.querySelector(".wh-score"), num = sb.querySelector("b");
      sb.className = "wh-score" + (q === 5 ? " rb" : "");
      sb.style.setProperty("--qc", QUALITY[q].col);
      const was = lastScore.uid === p.uid ? lastScore.v : sc;
      lastScore = { uid: p.uid, v: sc };
      cancelAnimationFrame(scoreRaf);
      if (sc > was) {
        const t0 = performance.now(), step = (t) => {
          const k = Math.min(1, (t - t0) / 700);
          num.textContent = Math.round(was + (sc - was) * (1 - (1 - k) ** 3));
          if (k < 1) scoreRaf = requestAnimationFrame(step);
        };
        scoreRaf = requestAnimationFrame(step);
        const up = el("em", "wh-sup outline", `+${sc - was}`);
        sb.appendChild(up);
        setTimeout(() => up.remove(), 1200);
      } else num.textContent = sc;
    }
    box.querySelector(".wh-traits").innerHTML = p.traits.map(traitLine(p)).join("");
    // one bar across the row, its text centred on it: stage, xp (or 经验已满) and the stars the next evolution costs
    const from = to === PET_EVOLVE[3].xp ? PET_EVOLVE[2].xp : 0;
    box.querySelector(".wh-xp u").style.width = Math.round(Math.min(1, to ? (p.xp - from) / (to - from) : 1) * 100) + "%";
    box.querySelector(".wh-xp span").textContent = `${PET_STAGES[p.stage - 1]} · ` + (to ? `经验 ${p.xp}/${to}` : "经验已满");
    // 注入经验: the round + at the bar's right end (only while not full). First tap arms it with a hint, then each
    // tap moves up to 300 xp from the pool (幼年 → 终极 in four taps)
    {
      const add = box.querySelector(".wh-xpadd"), nx = injectNext(p, st), armed = injected === p.uid;
      add.hidden = p.xp >= PET_MAX_XP;
      add.classList.toggle("armed", armed);
      add.classList.toggle("off", !nx);
      add.title = nx ? `注入经验 +${nx}（经验池 ${st.pool}）` : "经验池是空的";
      add.onclick = () => {
        if (!nx) return toast("经验池是空的");
        if (!armed) return (injected = p.uid), sfx("click"), toast(`再点一次注入 ${nx} 经验（经验池 ${st.pool}）`), refresh();
        const r = injectXP(p.uid);
        if (!r.ok) return toast(r.reason);
        sfx(r.evolved ? "ssr" : "heal");
        if (r.evolved) toast(`${d.name}进化为${PET_STAGES[r.stage - 1]}！`);
        refresh();
      };
    }
    // buttons: the pet's own actions on the left, 详情 / 放生 apart on the right
    const b = box.querySelector(".wh-btns");
    b.replaceChildren();
    const carried = st.equipped === p.uid;
    const go = btn(carried ? "休息" : "出战", carried ? "small gray" : "small blue", () => (equipPet(carried ? null : p.uid), sfx("click"), refresh()));
    b.appendChild(go);
    // 淬炼: 淬灵露 (流彩晶 for a 流彩 pet) raises a random trait; shown while you have the item
    const it = itemFor(p);
    if (open(load(),"breed") && st.items[it.k] > 0) {
      const up = btn("淬炼", "small", () => {
        const r = useItem(p.uid);
        if (!r.ok) return toast(r.reason);
        sfx("heal");
        toast(`${r.item}：${TRAITS[r.key].name} +${r.add}%`);
        refresh();
      });
      up.disabled = !it.room;
      up.title = it.room ? `用 1 个${it.item.name}（剩 ${st.items[it.k]}）：${it.item.desc}` : "词条都已到上限";
      b.appendChild(up);
    }
    const fu = btn("融合", "small pink", () => startFuse(p));
    fu.disabled = !spendable(p, st) || !st.list.some((o) => o !== p && spendable(o, st));
    fu.title = fu.disabled ? "需要另一只未上锁、未出战的宠物" : "以它为主宠，再选一只副宠融合";
    if(open(load(),"breed"))b.appendChild(fu);
    const gap = el("span", "wh-gap");
    b.appendChild(gap);
    // tap once: the label turns to 确定 (same width); tap again to release
    const rel = btn(confirmRelease ? "确定" : "放生", "small red wh-rel", () => {
      if (p.lock) return toast("已上锁，先解锁");
      if (carried) return toast("出战中的宠物不能放生");
      if (!confirmRelease) return (confirmRelease = true), sfx("click"), toast(`再点一次放生，经验池 +${releaseXP(p)}`), detail();
      const r = releasePet(p.uid);
      if (!r.ok) return toast(r.reason);
      sfx("coin");
      toast(`经验池 +${r.xp}`);
      sel = petState().equipped || order(petState())[0]?.uid || null;
      confirmRelease = false;
      refresh();
    });
    rel.disabled = p.lock || carried;
    rel.title = p.lock ? "已上锁" : carried ? "出战中" : `放生后经验池 +${releaseXP(p)}`;
    b.appendChild(rel);
  };
  // ---- 孵化槽: three slots above the grid; an egg counts down in real time, 加速 pays 星砂, a ready one hatches on tap
  function mmss(ms) {
    const sec = Math.ceil(ms / 1000);
    return [Math.floor(sec / 60), sec % 60].map(n => String(n).padStart(2, "0")).join(":");
  }
  let updateQuote;
  function speedAsk(i, slot) {
    if (md.querySelector(".wh-ask")) return;
    const ov = el("div", "modal wh-ask");
    ov.innerHTML = `<div class="panel wh-askp"><canvas></canvas><div class="wh-askt">
      <b class="outline">${EGGS[slot.kind].name}</b><span class="o1">每 15 分钟 50 星砂，按剩余时间折算</span>
      <p class="o1"></p></div><div class="wh-btns"></div></div>`;
    drawEgg(ov.querySelector("canvas"), 0, slot.kind);
    const close = () => { updateQuote = null; ov.remove(); };
    const confirm = btn("加速孵化", "small", () => {
      if (!ov.isConnected) return;
      const sl = petState().slots[i];
      if (!sl || sl.t0 !== slot.t0 || sl.kind !== slot.kind) return close();
      if (slotLeft(sl)) {
        const result = speedSlot(i);
        if (!result.ok) return toast(result.reason);
      } else if (!warehouseSpace().free) return toast(capacityReason());
      close();
      const r = hatchSlot(i);
      refresh();
      if (r) reveal(r.pet, false, r.kind);
      else toast("孵化完成，腾出仓库空位后开蛋");
    });
    updateQuote = () => {
      const now = Date.now(), cost = speedCost(slot, now), stars = mineState().stars;
      const canOpen = warehouseSpace().free > 0;
      ov.querySelector("p").textContent = cost ? `剩余 ${mmss(slotLeft(slot, now))} · 需要 ${cost} 星砂（持有 ${stars}）${canOpen ? "" : " · 满仓只加速"}` : canOpen ? "已可免费开蛋" : "孵化完成，腾出空位后开蛋";
      confirm.disabled = cost > stars || (!cost && !canOpen);
      confirm.textContent = !cost ? (canOpen ? "开蛋" : "仓库已满") : cost > stars ? "星砂不足" : canOpen ? "加速孵化" : "加速完成";
    };
    ov.onclick = e => e.target === ov && close();
    ov.querySelector(".wh-btns").append(btn("取消", "small gray", close), confirm);
    md.appendChild(ov);
    updateQuote();
  }
  const slots = (st = petState()) => {
    const box = $(".wh-slots"), {free} = warehouseSpace(st);
    st.slots.forEach((sl, i) => {
      const left = slotLeft(sl), key = sl ? `${sl.kind}:${sl.t0}:${sl.dur}` : "empty";
      let c = box.children[i];
      if (!c || c.dataset.key !== key) {
        const node = el("div", "wh-slot");
        node.dataset.key = key;
        node.innerHTML = sl ? `<img alt=""><div class="wh-sl-t"><b class="o1"></b><i><u></u></i></div>` : '<span class="o1">孵化槽</span>';
        if (c) c.replaceWith(node); else box.appendChild(node);
        c = node;
      }
      c.className = "wh-slot" + (!sl ? " empty" : left ? "" : " ready");
      if (!sl) return;
      const im = c.querySelector("img"), src = eggImage(sl.kind, !left);
      if (im.getAttribute("src") !== src) im.src = src;
      c.querySelector(".wh-sl-t b").textContent = left ? mmss(left) : free ? "可开蛋" : "待空位";
      c.querySelector(".wh-sl-t u").style.width = Math.round(sl.dur ? (1 - left / sl.dur) * 100 : 100) + "%";
      if (!left && !free) {
        c.title = capacityReason(st);
        c.onclick = () => toast(c.title);
      } else if (left) {
        c.title = "点击加速孵化";
        c.onclick = () => speedAsk(i, sl);
      } else {
        c.title = "点击开蛋";
        c.onclick = () => {
          const r = hatchSlot(i);
          if (r) reveal(r.pet, false, r.kind);
          else { toast(capacityReason()); refresh(); }
        };
      }
    });
    updateQuote?.();
  };
  // tapping an egg in the grid: put it in a 孵化槽, or hatch it right away for 星砂
  const eggAsk = (k) => {
    if (md.querySelector(".wh-ask")) return;
    const st = petState(), free = st.slots.some((x) => !x), cost = hatchNowCost(k), stars = mineState().stars, E = EGGS[k];
    const canOpen = warehouseSpace(st).free > 0;
    const ov = el("div", "modal wh-ask");
    ov.innerHTML = `<div class="panel wh-askp"><canvas></canvas><div class="wh-askt"><b class="outline">${E.name}</b><span class="o1">孵化出${QUALITY[E.floor].name}或更高品质</span>
      <p class="o1">放入槽位：${E.min} 分钟后可开蛋${free ? "" : "（孵化槽已满）"}</p><p class="o1">直接孵化：${canOpen ? `消耗星砂 ${cost}（当前 ${stars}）` : "仓库已满，腾出空位后开蛋"}</p></div><div class="wh-btns"></div></div>`;
    drawEgg(ov.querySelector("canvas"), 0, k);
    ov.onclick = (e) => e.target === ov && ov.remove();
    const bb = ov.querySelector(".wh-btns");
    const put = btn("放入槽位", "small blue", () => {
      if (!ov.isConnected) return;
      const r = incubate(k);
      if (!r.ok) return toast(r.reason);
      ov.remove();
      sfx("click");
      refresh();
    });
    put.disabled = !free;
    const now = btn("直接孵化", "small", () => {
      if (!ov.isConnected) return;
      const r = hatchNow(k);
      if (!r.ok) return toast(r.reason);
      ov.remove();
      refresh();
      reveal(r.pet, false, k);
    });
    now.disabled = !canOpen || stars < cost;
    bb.append(put, now);
    md.appendChild(ov);
  };
  const tickSlots = setInterval(() => {
    if (!md.isConnected) return clearInterval(tickSlots);
    const st = petState(); if (st.slots.some(Boolean)) slots(st);
  }, 1000);
  const refresh = () => { const st = petState(); wallet(st); slots(st); grid(st); detail(st); dexDot(st); };
  const dexDot = (st = petState()) => $(".wh-dexbtn")?.classList.toggle("dot", dexClaimable(st).length > 0);

  // ---- hatching / fusion, revealed over the panel: shake, three cracks, the pet appears (异色 gold, 流彩 rainbow)
  const reveal = (p, again, kind = "base") => {
    const q = petQuality(p), Q = QUALITY[q], ov = el("div", "wh-hatch" + (p.skin ? " shiny" : "") + (Q.rainbow ? " rainbow" : ""));
    // full-screen rays behind the reveal, in the quality's colour: brighter and faster the higher it is (流彩 rainbow)
    ov.style.setProperty("--rc", Q.col);
    ov.style.setProperty("--ra", [0.1, 0.14, 0.18, 0.24, 0.32, 0.36][q]);
    ov.style.setProperty("--rs", [26, 22, 18, 14, 10, 8][q] + "s");
    ov.innerHTML = `<i class="wh-rays2" style="background:${rayBg(Q, [0.1, 0.14, 0.18, 0.24, 0.32, 0.36][q])}"></i><div class="wh-hstage"><canvas class="wh-hegg"></canvas><div class="wh-hpet"></div></div><div class="wh-hinfo"></div><div class="wh-tap o1"></div>`;
    $(".wh-panel").appendChild(ov);
    const eggC = ov.querySelector(".wh-hegg");
    drawEgg(eggC, 0, kind);
    sfx("click");
    let k = 0;
    const tick = setInterval(() => {
      k++;
      if (!ov.isConnected) return clearInterval(tick);
      if (k <= 3) (drawEgg(eggC, k, kind), sfx("hit"), eggC.classList.remove("shake"), void eggC.offsetWidth, eggC.classList.add("shake"));
      else {
        clearInterval(tick);
        ov.classList.add("open");
        sfx(p.skin || q >= 4 ? "ssr" : "card");
        const c = petPreview(ov.querySelector(".wh-hpet"), p.id, p.stage, "lobby", false, [280, 200], false, true);
        setPetPreview(c, { skin: p.skin });
        const head = Q.rainbow ? `<div class="wh-shiny rainbow outline">流彩！</div>` : p.skin ? `<div class="wh-shiny outline">异色 · ${PET_SKINS[p.skin].name}！</div>` : "";
        ov.querySelector(".wh-hinfo").innerHTML = `${head}<div class="wh-head"><b class="outline" style="color:${PETS[p.id].color}">${PETS[p.id].name}</b><span class="wh-tags o1">${tags(p)}</span><span class="wh-rscore${Q.rainbow ? " rb" : ""}" style="--qc:${Q.col}"><i>评分</i><b>${petScore(p)}</b></span></div><div class="wh-traits o1">${p.traits.map(traitLine(p)).join("")}</div>`;
        // tap anywhere to go back (after a short beat, so the tap that hatched it can't skip the reveal)
        const done = () => (ov.remove(), (sel = p.uid), refresh());
        setTimeout(() => {
          if (!ov.isConnected) return;
          ov.querySelector(".wh-tap").textContent = "点击任意处返回";
          ov.onclick = () => (sfx("click"), done());
        }, 500);
      }
    }, 420);
  };
  // ---- fusion: the pet you press 融合 on is the 主宠, the next one picked in the grid the 副宠 (any kind); confirm, reveal
  const startFuse = (p) => {
    fuseA = p.uid;
    sfx("click");
    toast("选一只副宠（再点主宠取消）");
    md.classList.add("fusing");
    grid();
  };
  const cancelFuse = () => ((fuseA = null), md.classList.remove("fusing"), grid());
  const fuseConfirm = (A, B) => {
    const ov = el("div", "wh-hatch wh-fuse"), o = fuseOdds(A, B), pct = (x) => Math.round(x * 100) + "%";
    const kind = o.sameKind ? `${PETS[A.id].name}` : `${PETS[A.id].name} ${pct(FUSE.mainKind)} · ${PETS[B.id].name} ${pct(1 - FUSE.mainKind)}`;
    const qual = o.q === 5 ? "流彩" : `${QUALITY[o.q].name}${o.up ? `（${pct(o.up)} 升为${QUALITY[o.q + 1].name}）` : ""}`;
    ov.innerHTML = `<div class="wh-fpair"><span class="wh-pic a"><i class="wh-ftag o1">主宠</i></span><b class="outline">+</b><span class="wh-pic b"><i class="wh-ftag o1">副宠</i></span><b class="outline">→</b><canvas class="wh-fegg"></canvas></div>
      <div class="wh-hinfo o1">融合成一只幼年 ${kind}<br>品质 ${qual} · 异色 ${pct(o.shiny)} · 流彩 ${o.q === 5 ? "保留" : (rainbowChance(petState().rb) * 100).toFixed(2) + "%"}</div><div class="wh-btns"></div>`;
    $(".wh-panel").appendChild(ov);
    for (const [k, P] of [["a", A], ["b", B]]) {
      const box = ov.querySelector(".wh-pic." + k), tag = box.querySelector(".wh-ftag");
      portrait(box, P);
      box.appendChild(tag);
    }
    drawEgg(ov.querySelector(".wh-fegg"));
    const bb = ov.querySelector(".wh-btns");
    bb.appendChild(btn("取消", "small gray", () => (ov.remove(), cancelFuse())));
    bb.appendChild(btn("融合", "small pink", () => {
      const r = fusePets(A.uid, B.uid);
      ov.remove();
      fuseA = null;
      md.classList.remove("fusing");
      if (!r.ok) return toast(r.reason), refresh();
      if (r.up) toast(`品质提升为${QUALITY[r.pet.q].name}！`);
      reveal(r.pet, false);
    }));
  };
  // ---- 图鉴 (laid out like the monster codex): tabs 全部图鉴 / each kind / 收集奖励 on the left, static cards, an info line
  const codex = () => {
    const st = petState(), have = (id, k) => (st.dex[id]?.skins || []).includes(k), md2 = el("div", "modal cdx-md pdx-md");
    const entries = PET_ORDER.flatMap((id) => ["base", ...skinsOf(id)].map((k) => ({ id, k, own: have(id, k) })));
    const got = entries.filter((e) => e.own).length;
    md2.innerHTML = `<div class="panel cdx-p"><div class="cdx-h"><h2 class="outline">宠物图鉴</h2><span class="o1">已收集 <b>${got}</b> / ${entries.length}</span><span class="cdx-x"></span></div>
      <div class="cdx-b"><div class="cdx-tabs">${["全部图鉴", ...PET_ORDER.map((id) => PETS[id].name), "收集奖励"].map((n, i) => `<button class="hp-tab cdx-tab" data-i="${i}">${n}</button>`).join("")}</div>
      <div class="cdx-main"><div class="cdx-grid pdx-grid"></div><div class="cdx-info o1"></div></div></div></div>`;
    const close2 = () => md2.remove();
    md2.querySelector(".cdx-x").appendChild(btn("关闭", "gray small", close2));
    md2.onclick = (e) => e.target === md2 && close2();
    const grid = md2.querySelector(".pdx-grid"), info = md2.querySelector(".cdx-info");
    const label = (k) => (k === "base" ? "原色" : PET_SKINS[k].name);
    const show = (e) => {
      grid.querySelectorAll(".cdx-c").forEach((c) => c.classList.toggle("on", c.dataset.id === e.id && c.dataset.k === e.k));
      const how = e.k === "base" ? "孵化宠物蛋获得" : e.k === "flow" ? "流彩品质专属，孵化或融合时有概率出现" : "孵化时 6% 概率为异色；融合更高";
      info.innerHTML = `<b>${e.own ? `${PETS[e.id].name} · ${label(e.k)}` : "？？？"}</b><span>${e.own ? "已收集" : "未收集"}</span><p>${how}</p>`;
    };
    const rewardsTab = PET_ORDER.length + 1;
    const rewards = () => {
      const n = dexCount();
      grid.className = "cdx-grid pdx-rw";
      grid.innerHTML = DEX_REWARDS.map((r) => {
        const done = petState().dexClaim.includes(r.n);
        return `<div class="pdx-r${done ? " done" : n >= r.n ? " can" : ""}"><b class="o1">收集 ${r.n} 种</b><span class="o1">${r.text}</span><i class="pdx-bar"><u style="width:${Math.min(100, (n / r.n) * 100)}%"></u></i><span class="pdx-b" data-n="${r.n}"></span></div>`;
      }).join("");
      grid.querySelectorAll(".pdx-b").forEach((sp) => {
        const k = +sp.dataset.n, done = petState().dexClaim.includes(k);
        const b = btn(done ? "已领取" : "领取", done ? "small gray" : "small", () => {
          const r = claimDex(k);
          if (!r.ok) return toast(r.reason);
          sfx("ssr");
          toast(`获得 ${r.text}`);
          rewards();
          refresh();
        });
        b.disabled = done || n < k;
        sp.appendChild(b);
      });
      info.innerHTML = `<b>收集奖励</b><span>已收集 ${n} / ${entries.length}</span><p>原色、异色与流彩各算一种，放生或融合后仍计入。</p>`;
    };
    const draw = (tab) => {
      md2.querySelectorAll(".cdx-tab").forEach((b) => b.classList.toggle("on", +b.dataset.i === tab));
      md2.querySelector(`.cdx-tab[data-i="${rewardsTab}"]`).classList.toggle("dot", dexClaimable().length > 0);
      if (tab === rewardsTab) return rewards();
      grid.className = "cdx-grid pdx-grid";
      const list = tab ? entries.filter((e) => e.id === PET_ORDER[tab - 1]) : entries;
      grid.innerHTML = list.map((e) => `<button class="cdx-c${e.own ? "" : " no"}" data-id="${e.id}" data-k="${e.k}"><span class="pdx-v"></span><b>${e.own ? label(e.k) : "？？？"}</b><small>${PETS[e.id].name}</small></button>`).join("");
      grid.querySelectorAll(".cdx-c").forEach((c, n) => {
        // static art (the 终极 portrait, recoloured for its 异色): dozens of live previews at once stutter
        const e = list[n];
        portrait(c.querySelector(".pdx-v"), { id: e.id, stage: 3, skin: e.k === "base" ? null : e.k });
        c.onclick = () => (sfx("click"), show(e));
      });
      if (list[0]) show(list[0]);
    };
    md2.querySelectorAll(".cdx-tab").forEach((b) => (b.onclick = () => (sfx("click"), draw(+b.dataset.i))));
    uiRoot().appendChild(md2);
    draw(0);
  };
  refresh();
}
