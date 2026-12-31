import { idleSeq } from "./hero-idle.js";
// 称号面板: the worn title big on the left (plate, rarity, effect, 卸下), every title on the right by source tab
// (冒险 / 矿场 / 宠物) — owned ones can be worn, locked ones show how to earn them and the progress. Plus the
// "获得称号" pop-up. All plates come from the one rarity template (titles.js titleHTML + .ttl CSS).
import { el } from "./util.js";
import { uiRoot, btn } from "./ui.js";
import { sfx } from "./audio.js";
import { halo, TITLES, TITLE_ORDER, TITLE_RARITY, TITLE_TABS, titleState, equipTitle, checkTitles, titleHTML, drawTitlePlate, titleFontStamp } from "./titles.js";
import { A, lobbySheet } from "./assets.js";
import { load } from "./save.js";

export function showTitles(tab = "adv", onClose = null) {
  checkTitles();
  const md = el("div", "modal ttl-md");
  md.innerHTML = `<div class="ttl-p"><div class="ttl-head"><h2 class="outline">称号</h2><span class="ttl-n o1"></span><div class="ttl-tabs"></div><span class="ttl-x"></span></div>
    <div class="ttl-body"><div class="ttl-cur"><canvas class="tc-cv"></canvas><div class="tc-cap"></div></div><div class="ttl-list"></div></div></div>`;
  const tabs = md.querySelector(".ttl-tabs");
  for (const [k, name] of TITLE_TABS) {
    const b = el("button", "ttl-tab" + (k === tab ? " on" : ""), name);
    b.onclick = () => ((tab = k), sfx("click"), draw());
    b.dataset.k = k;
    tabs.appendChild(b);
  }
  // the title shown in the preview: picked by tapping a row (worn or not, owned or not); starts on the worn one
  let sel = titleState().eq || null;
  const cap = md.querySelector(".tc-cap");
  const showSel = () => {
    const T = TITLES[sel], got = sel && titleState().own[sel];
    cap.textContent = T ? (got ? T.fxText : `未获得 · ${T.fxText}`) : "点右侧称号预览";
    md.querySelectorAll(".ttl-row").forEach((r) => r.classList.toggle("sel", r.dataset.id === sel));
  };
  preview(md.querySelector(".tc-cv"), () => sel);
  const draw = () => {
    const t = titleState(), own = Object.keys(t.own).filter((id) => TITLES[id]);
    md.querySelector(".ttl-n").textContent = `已获得 ${own.length} / ${TITLE_ORDER.length}`;
    tabs.querySelectorAll(".ttl-tab").forEach((b) => b.classList.toggle("on", b.dataset.k === tab));
    // the tab's titles: owned first, then by rarity
    const ro = Object.keys(TITLE_RARITY);
    const ids = TITLE_ORDER.filter((id) => TITLES[id].tab === tab).sort((a, b) => (!!t.own[b] - !!t.own[a]) || ro.indexOf(TITLES[a].r) - ro.indexOf(TITLES[b].r));
    if (!sel || TITLES[sel].tab !== tab) sel = ids.find((id) => t.eq === id) || ids.find((id) => t.own[id]) || ids[0];
    const list = md.querySelector(".ttl-list");
    list.innerHTML = "";
    for (const id of ids) {
      const T2 = TITLES[id], got = !!t.own[id];
      let [have, need] = [0, 1];
      try {
        [have, need] = T2.prog();
      } catch {}
      const row = el("div", "ttl-row" + (got ? " got" : "") + (t.eq === id ? " worn" : ""), `<div class="tr-plate">${titleHTML(id, got ? "" : "locked")}</div>
        <div class="tr-t"><b>${T2.fxText}</b>${got ? `<small>已获得 · ${T2.how}</small>` : `<div class="tr-bar"><i style="width:${Math.min(100, (have / need) * 100)}%"></i><em>${T2.how} · ${Math.min(have, need)}/${need}</em></div>`}</div>`);
      row.dataset.id = id;
      row.onclick = () => ((sel = id), sfx("click"), showSel());
      // The right-hand switch is only present on owned rows; locked rows use the space for the full progress condition.
      if (got) row.appendChild(t.eq === id
        ? btn("卸下", "gray small tr-b", () => ((sel = id), equipTitle(null), draw(), onClose && onClose(true)))
        : btn("佩戴", "small tr-b", () => ((sel = id), equipTitle(id), draw(), onClose && onClose(true))));
      list.appendChild(row);
    }
    showSel();
  };
  md.querySelector(".ttl-x").appendChild(btn("关闭", "blue", () => (md.remove(), onClose && onClose(false))));
  draw();
  uiRoot().appendChild(md);
  return md;
}

// Same open-eye idle sequence and original 256px lobby sheets as the lobby.
// The larger title panel is presentation UI, not a magnified combat sprite.
const TITLE_CELL = 256, titleArt = new Map();
function titlePortrait(id) {
  if (titleArt.has(id)) return titleArt.get(id);
  const art = { sheet: null, poster: null, top: 6, foot: 250, seq: idleSeq(id) };
  titleArt.set(id, art);
  const loadImage = (url, done) => { const im = new Image(); im.onload = () => done(im); im.onerror = () => {}; im.src = url; };
  // Full-size source art while the animated original is loading, or if it is absent.
  loadImage("assets/hero_" + id + ".png", im => { art.poster = im; });
  lobbySheet(id).then(im => {
    if (!im) return;
    if (im.naturalWidth < TITLE_CELL * 8 || im.naturalHeight < TITLE_CELL) return;
    // Measure the complete idle row once: a shared foot anchor avoids vertical jitter,
    // and the cell's center remains fixed through the hair and eye animation.
    try {
      const c = document.createElement("canvas"); c.width = TITLE_CELL * 8; c.height = TITLE_CELL;
      const g = c.getContext("2d", { willReadFrequently: true }); g.drawImage(im, 0, 0, c.width, c.height, 0, 0, c.width, c.height);
      const rgba = g.getImageData(0, 0, c.width, c.height).data;
      let top = TITLE_CELL, foot = 0;
      for (let y = 0; y < TITLE_CELL; y++) for (let x = 0; x < c.width; x++) {
        if (rgba[(y * c.width + x) * 4 + 3] > 10) { top = Math.min(top, y); foot = Math.max(foot, y + 1); }
      }
      if (foot > top) { art.top = top; art.foot = foot; } else return;
    } catch { if (id === "gpt") { art.top = 9; art.foot = 246; } }
    art.sheet = im;
  });
  return art;
}

/** Keep the in-run title, life bar and grass proportions; draw the original HD
 * idle cell directly to the display-density backing store, never via a 96px battle frame. */
function preview(cv, getId) {
  const cap = cv.parentElement.querySelector(".tc-cap"), g = cv.getContext("2d"), m = load(), set = A.girls[m.sel], t0 = performance.now();
  if (!set) return;
  const art = titlePortrait(m.sel), figH = (set.foot - (set.top || 0)) / (set.k || 1);
  let geometry, background, lastPaint;
  const reset = () => { geometry = background = lastPaint = null; };
  cv.addEventListener("contextrestored", reset);
  const draw = (now) => {
    if (!cv.isConnected) return;
    requestAnimationFrame(draw);
    if (document.hidden) return;
    const t = Math.max(0, now - t0) / 1000;
    const dpr = devicePixelRatio || 1, cw = Math.max(1, Math.round(cv.clientWidth * dpr)), chh = Math.max(1, Math.round(cv.clientHeight * dpr));
    const capPx = (cap.offsetHeight + 12) * dpr, need = figH + 26;
    if (!geometry || geometry.cw !== cw || geometry.chh !== chh || geometry.capPx !== capPx) {
      if (cv.width !== cw || cv.height !== chh) (cv.width = cw), (cv.height = chh);
      // Cache the exact old board raster at full display-density resolution.
      // Its pattern and actor floor use the same original geometry.
      const S = Math.max(.001, Math.min(chh * .5 / figH, cw * .80 / figH, Math.max(1, chh - capPx) / need));
      const LW = cw / S, LH = chh / S, capH = capPx / S;
      const px = LW / 2, py = Math.max(need, (LH - capH - need) / 2 + need);
      geometry = { cw, chh, capPx, S, px, py };
      background = document.createElement("canvas");
      background.width = cw; background.height = chh;
      const bg = background.getContext("2d");
      bg.setTransform(S, 0, 0, S, 0, 0);
      bg.imageSmoothingEnabled = false;
      for (let y = 0; y < LH; y += 16) for (let x = -((LW / 2) % 32); x < LW; x += 16) {
        bg.fillStyle = Math.round(x / 16 + y / 16) % 2 ? "#7cc44c" : "#86cc54";
        bg.fillRect(x, y, 16, 16);
      }
      lastPaint = null;
    }
    const { S, px, py } = geometry, id = getId(), title = TITLES[id];
    // Ordinary/rare plates do not animate in the in-game canvas painter.
    // Dynamic shine, eternal gradient and halo still render each display frame.
    const dynamic = !!title && (title.r === "x" || TITLE_RARITY[title.r].fx.includes("shine"));
    const image = art.sheet || art.poster, frame = art.sheet ? art.seq[Math.floor(t * 6) % art.seq.length] : -1, font = titleFontStamp();
    if (!dynamic && lastPaint && lastPaint.id === id && lastPaint.image === image && lastPaint.frame === frame && lastPaint.font === font &&
        document.fonts?.status === "loaded") return;
    lastPaint = { id, image, frame, font };
    g.setTransform(1, 0, 0, 1, 0, 0);
    g.imageSmoothingEnabled = false;
    g.drawImage(background, 0, 0);
    g.setTransform(S, 0, 0, S, 0, 0);
    g.fillStyle = "rgba(10,30,10,0.35)";
    g.beginPath();
    g.ellipse(px, py, 14, 5, 0, 0, Math.PI * 2);
    g.fill();
    if(id==="eternal")halo(g,px,py,t);
    // Draw source art at device pixel density: preserve true source detail and
    // pixel-art edges even at large DPR, with a stable floor/foot anchor.
    g.setTransform(1, 0, 0, 1, 0, 0);
    const figPx = figH * S, floor = py * S;
    if (art.sheet) {
      const scale = figPx / (art.foot - art.top), size = Math.max(1, Math.round(TITLE_CELL * scale));
      g.drawImage(art.sheet, frame * TITLE_CELL, 0, TITLE_CELL, TITLE_CELL,
        Math.round((cw - size) / 2), Math.round(floor - art.foot * size / TITLE_CELL), size, size);
    } else if (art.poster) {
      const w = Math.max(1, Math.round(figPx * art.poster.naturalWidth / art.poster.naturalHeight)), h = Math.max(1, Math.round(figPx));
      g.drawImage(art.poster, Math.round((cw - w) / 2), Math.round(floor - h), w, h);
    }
    g.setTransform(S, 0, 0, S, 0, 0);
    const y = py - figH - 8, bw = 34, bx = px - bw / 2;
    g.fillStyle = "#14101c";
    g.fillRect(bx - 1, y - 1, bw + 2, 6);
    g.fillStyle = "#5dff7a";
    g.fillRect(bx, y, bw, 4);
    g.fillStyle = "#c8dcff";
    g.fillRect(bx, y + 4, bw, 1);
    if (id) drawTitlePlate(g, id, px, y - 10, t);
  };
  requestAnimationFrame(draw);
}

/** announce titles just earned (one pop-up listing them; 去佩戴 opens the panel on the first one's tab) */
export function announceTitles(ids, onWear) {
  const t = titleState(), fresh = ids.filter((id) => TITLES[id] && !t.seen.includes(id));
  if (!fresh.length) return;
  t.seen.push(...fresh);
  import("./save.js").then((S) => S.save());
  const md = el("div", "modal ttl-new");
  md.innerHTML = `<div class="panel ttl-np"><div class="tn-rays"></div><h2 class="outline">获得称号</h2><div class="tn-list">${fresh.map((id) => `<div class="tn-i">${titleHTML(id, "big")}<small>${TITLES[id].fxText}</small></div>`).join("")}</div><div class="row tn-acts"></div></div>`;
  md.querySelector(".tn-acts").append(
    btn("好的", "gray", () => md.remove()),
    btn("去佩戴", "", () => {
      md.remove();
      showTitles(TITLES[fresh[0]].tab, onWear);
    }),
  );
  sfx("ssr");
  uiRoot().appendChild(md);
}
