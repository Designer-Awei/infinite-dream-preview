import { islandRockDepth, islandRockColor } from "./islandrock.mjs";
import { lobbySheet as lbSheet } from "./assets.js";
import { attachRoster } from "./roster.js";
import { idleSeq } from "./hero-idle.js";
// Lobby (Brawl Stars-style home: hero on a stage in the middle, info on the left, play button bottom-right)
// and the capsule gacha with a staged pull sequence (crank → capsule → open → card flips → summary).
import { START_CHARS, CHARS, CHAR_ORDER, ELEM, UNLOCKS, GACHA, RARITY, REACTIONS, MAPS, MAP_ORDER, LOADOUT_SLOTS, CORE_FX, CORE_DETAIL, pactLevel } from "./data.js";
import { redeemCharacter, STASH_ITEM, redeemExchangeCard } from "./save.js";
import { characterProgress } from "./save.js";
import { claimable } from "./minequests.js";
import { PLAYER_NAME_MAX, load, save, settleOnce, profileCurrent, pull, checkUnlocks, heroUnlockAmount, ssrDone, gachaDone, loadoutOf, setLoadout, mineState } from "./save.js";
import { sfx, setSound, setMusic, playMusic } from "./audio.js";
import { el } from "./util.js";
import { iconURL, skillIcon } from "./icons.js";
import { mountItemDemo, hasLiveDemo } from "./itemdemo.js";
import { localVersion, nativeInfo } from "./updater.js";
import { showSaveExport, showSaveImport } from "./saveui.js";
export { showSaveExport, showSaveImport } from "./saveui.js";
import { lobbyShrub, bushSprite, bushMask, crateSprite, generateRoom, renderGround, wallSprite, wallMask, WALL, BUSH, CRATE, BARREL, LIFT } from "./map.js";
import { T } from "./data.js";
import { loadRun, offerResume } from "./runsave.js";
import { checkTitles, titleState, titleHTML, TITLE_ORDER, TITLES, TITLE_RARITY, grantTitle } from "./titles.js";
import { showTitles, announceTitles } from "./titleui.js";
import { showDaily } from "./dailyui.js";
import { dailyOf, checkedToday, streakNow } from "./daily.js";
import { showMsg, btn, toast, clear, showNet, showHelp, showUnlock, uiRoot } from "./ui.js";
import { open as available, condition, current, stage, used, trialAvailable, trialProgress, nextTrial } from "./campaign.js";
import { mountChest, launchStage, showScene, showTrialReceipt } from "./storyui.js";
import { mountWelfare } from "./welfareui.js";
import { app, playMode, mapUnlocked } from "./main.js";
import { worldPreview, worldExplored, loadWorldSave, MATS } from "./world.js";
import { showPets } from "./petui.js";
import { drawEgg } from "./petwh.js";
import { petPortrait } from "./petdata.js";
import { petState } from './petsave.js';
import { petPreview, setPetPreview } from './petpreview.js';
import { EGGS, PET_ITEMS, eggCount } from './petdata.js';
import { stashExchange, readySlots, warehouseSpace } from './petsave.js';

const q = (s, r) => r.querySelector(s);
let entered = false; // full entrance animation only the first time per session

// The original 图鉴/玩法 emoji are kept as the platform draws them, but
// crop the actual ink instead of centering the font's asymmetric advance/line
// box. Two tiny glyphs are rasterized once, then reused for every lobby.
const topEmojiCache = new Map();
function centerTopEmoji(slot) {
  const glyph = slot.textContent;
  if (!topEmojiCache.has(glyph)) {
    const source = document.createElement("canvas");
    source.width = source.height = 192;
    const g = source.getContext("2d", {willReadFrequently:true});
    if (!g) return;
    g.font = '96px "Cubic", sans-serif';
    g.textAlign = "center";
    g.textBaseline = "middle";
    g.fillStyle = "#fff";
    g.fillText(glyph,96,96);
    const pixels = g.getImageData(0,0,192,192).data;
    let left=192,top=192,right=-1,bottom=-1;
    for (let y=0;y<192;y++) for(let x=0;x<192;x++) {
      if(pixels[(y*192+x)*4+3] < 12) continue;
      left=Math.min(left,x);right=Math.max(right,x);
      top=Math.min(top,y);bottom=Math.max(bottom,y);
    }
    if (right<left || bottom<top) return;
    const w=right-left+1,h=bottom-top+1;
    // Crop and preserve native aspect/colour, adding symmetric transparent
    // padding to make the visible ink centred inside the square slot.
    const dest=document.createElement("canvas");
    const size=Math.max(w,h)+4;
    dest.width=dest.height=size;
    dest.getContext("2d").drawImage(source,left,top,w,h,(size-w)/2,(size-h)/2,w,h);
    topEmojiCache.set(glyph,dest.toDataURL());
  }
  const img=document.createElement("img");
  img.src=topEmojiCache.get(glyph);
  img.alt="";
  img.className="tb-glyph";
  slot.replaceWith(img);
}

// ------------------------------------------------------------------ the island the hero stands on (pixel art)
function islandCanvas(elemColor) {
  const W = 220, H = 92, c = document.createElement("canvas");
  c.width = W;
  c.height = H;
  const g = c.getContext("2d");
  const cx = W / 2, top = 26, rx = 92, ry = 26, depth = 22;
  // Uneven solid rock below the exact grass front contour. It keeps the
  // same top/foot anchors and canvas bounds but has a thicker tapered centre.
  const soilTop = [], soilBottom = [];
  for (let x = -rx; x <= rx; x++) {
    const curve = Math.sqrt(Math.max(0, 1 - (x / rx) ** 2));
    const front = top + Math.floor(curve * ry);
    const thickness = islandRockDepth(x / rx, depth + 10);
    const bottom = front + thickness;
    soilTop[x + rx] = front;
    soilBottom[x + rx] = bottom;
    let start=0,color=islandRockColor(x/rx,0,thickness);
    for(let y=1;y<=thickness+1;y++){
      const next=y<=thickness?islandRockColor(x/rx,y,thickness):null;
      if(next!==color){g.fillStyle=color;g.fillRect(cx+x,front+start,1,y-start);start=y;color=next;}
    }
  }
  // A few substantial stone chips on the plane surfaces. No noise or
  // detached speckles below the rock; each stays completely inside it.
  for (const [x,y,w,h,color] of [[-61,.42,7,2,"#805230"],[-44,.63,9,2,"#805230"],[-18,.38,7,2,"#b07b47"],[14,.54,8,2,"#60412a"],[44,.39,8,2,"#b07b47"]]) {
    const i=x+rx,lo=Math.max(...soilTop.slice(i,i+w))+2,hi=Math.min(...soilBottom.slice(i,i+w))-h+1;
    if(hi>=lo){g.fillStyle=color;g.fillRect(cx+x,Math.round(lo+(hi-lo)*y),w,h);}
  }
  // grass top: checker ellipse
  for (let y = -ry; y <= ry; y++) {
    const w = Math.floor(Math.sqrt(1 - (y / ry) ** 2) * rx);
    for (let x = -w; x <= w; x++) {
      const ch = ((Math.floor((x + 200) / 12) + Math.floor((y + 200) / 7)) & 1) === 0;
      g.fillStyle = ch ? "#78c850" : "#6fbf48";
      g.fillRect(cx + x, top + y, 1, 1);
    }
    g.fillStyle = "#2a1a14";
    g.fillRect(cx - w - 1, top + y, 1, 1);
    g.fillRect(cx + w + 1, top + y, 1, 1);
  }
  g.fillStyle = "#9ae070";
  for (let x = -rx + 6; x < rx - 6; x += 1) {
    const yy = Math.round(-Math.sqrt(1 - (x / rx) ** 2) * ry);
    g.fillRect(cx + x, top + yy + 1, 1, 1);
  }
  // glowing summon circle in the element color
  g.strokeStyle = elemColor;
  g.globalAlpha = 0.8;
  g.lineWidth = 1;
  g.beginPath();
  g.ellipse(cx, top + 2, 46, 13, 0, 0, Math.PI * 2);
  g.stroke();
  g.beginPath();
  g.ellipse(cx, top + 2, 38, 10, 0, 0, Math.PI * 2);
  g.stroke();
  g.globalAlpha = 1;
  // tufts & flowers
  for (let i = 0; i < 22; i++) {
    const a = Math.random() * Math.PI * 2, r = 0.55 + Math.random() * 0.4;
    const x = Math.round(cx + Math.cos(a) * rx * r), y = Math.round(top + Math.sin(a) * ry * r);
    g.fillStyle = i % 4 === 0 ? ["#ffffff", "#ffe066", "#ff8ac0"][i % 3] : "#4f9a34";
    g.fillRect(x, y, 1, 2);
    if (i % 4 === 0) g.fillRect(x - 1, y + 1, 3, 1);
  }
  // Bushes sit behind the separate chest sprite.
  g.drawImage(lobbyShrub(0, 1), 8, top - 30);
  g.drawImage(lobbyShrub(0, 3), 26, top - 22);
  g.drawImage(lobbyShrub(0, 2), W - 48, top - 28);

  return c;
}

// ------------------------------------------------------------------ lobby
export function showLobby() {
  clear();
  document.body.classList.remove("ingame");
  playMusic("lobby");
  const root = uiRoot();
  const m = load();
  checkUnlocks();
  if (!m.chars.includes(m.sel)) m.sel = m.chars[0];
  const s = el("div", "screen lobby lb" + (entered ? " quick" : ""));
  entered = true;
  s.map=playMode().map;
  s.tab="adv";
  s.trial=!!m.story.trialEnabled && available(m,"trial");
  if(s.trial) s.map=trialAvailable(m,m.story.trialMap)?m.story.trialMap:MAP_ORDER[Math.floor(m.story.high/10)-1];
  const pullBadge = () => gachaDone() ? 0 : Math.min(99,Math.floor(m.tokens/GACHA.cost1));
  s.innerHTML = `<div class="sparkles"></div><div class="lb-glow"></div>
  <div class="topbar">
    <div class="lb-brand"><div class="logo outline">无限梦境<span>INFINITE DREAM</span></div><button class="ttl-entry" title="称号"></button></div>
    <div class="spacer"></div>
    <button class="pill o1 curpill" data-cur="gem"><i class="cur gem"></i><span class="tok">${m.tokens}</span></button>
    <button class="btn small tb-ico codex-btn t-codex" title="怪物图鉴"><span>👾</span></button>
    <button class="btn small tb-ico help-btn t-help" title="玩法总览" aria-label="玩法总览"><span>📖</span></button>
    <button class="btn gray small fs-btn" title="全屏">⛶</button>
    <button class="btn gray small set-btn" title="设置"><svg viewBox="0 0 24 24" width="22" height="22" aria-hidden="true"><path fill="currentColor" fill-rule="evenodd" d="M19.97 10.09 L22.90 10.54 L22.90 13.46 L19.97 13.91 L18.99 16.28 L20.74 18.67 L18.67 20.74 L16.28 18.99 L13.91 19.97 L13.46 22.90 L10.54 22.90 L10.09 19.97 L7.72 18.99 L5.33 20.74 L3.26 18.67 L5.01 16.28 L4.03 13.91 L1.10 13.46 L1.10 10.54 L4.03 10.09 L5.01 7.72 L3.26 5.33 L5.33 3.26 L7.72 5.01 L10.09 4.03 L10.54 1.10 L13.46 1.10 L13.91 4.03 L16.28 5.01 L18.67 3.26 L20.74 5.33 L18.99 7.72Z M15.6 12 A3.6 3.6 0 1 0 8.4 12 A3.6 3.6 0 1 0 15.6 12Z"/></svg></button>
  </div>
  <div class="lb-left"><div class="lb-info"></div><div class="lb-roster"></div></div>
  <div class="lb-center"><div class="lb-rays"></div><div class="lb-motes">${Array.from({ length: 14 }, (_, i) => `<i style="left:${8 + ((i * 37) % 84)}%;animation-delay:${(i * 0.53) % 4}s;animation-duration:${3 + (i % 4) * 0.7}s"></i>`).join("")}</div><div class="lb-island"></div><div class="lb-hero"><img alt=""></div><div class="lb-name outline"></div></div>
  <div class="lb-right">
    <div class="lb-tiles"></div>
    <div class="lb-goal slim o1"></div>
    <div class="lb-modes"><div class="lm-track"></div><div class="lm-dots"></div></div>
    <div class="lb-play"></div>
  </div>`;
  root.appendChild(s);
  // 称号 entry beside the logo: the worn title's plate (or a plain 称号 tag with how many are owned)
  const te = q(".ttl-entry", s);
  const drawTtl = () => {
    const t = titleState(), n = Object.keys(t.own).filter((id) => TITLES[id]).length;
    q(".lb-island",s).classList.toggle("eternal",t.eq==="eternal");
    te.innerHTML = t.eq ? titleHTML(t.eq) : `<span class="ttl t-c te-none"><i class="tt-sh"></i><b>称号 ${n}/${TITLE_ORDER.length}</b></span>`;
    te.classList.toggle("winged", !!te.querySelector(".hex"));
  };
  te.onclick = () => (sfx("click"), showTitles("adv", drawTtl));
  drawTtl();
  q(".set-btn", s).onclick = () => (sfx("click"), showSettings(s));
  // the partner entry (宠物仓库): the carried pet (with its 异色), else the most grown one; an egg when there are only eggs
  const refreshPartner=()=>{
    const current=q('.lb-pet',s);
    if(current&&!current.querySelector('.lb-pet-egg'))return;
    current?.remove();
    const pets=petState(),pet=pets.list.find((p)=>p.uid===pets.equipped)||pets.list[0];
    const eggKind=['hur','ur','base'].find((k)=>pets.eggs[k]>0)||'base';
    if(available(m,"pets")){
      const entry=el('button','lb-pet pet-entry','<span class="lb-pet-preview"></span>');
      entry.title='宠物仓库';entry.setAttribute('aria-label','宠物仓库');q('.lb-right',s).appendChild(entry);
      if(pet)setPetPreview(petPreview(entry.querySelector('span'),pet.id,pet.stage,'lobby',true,false,true),{skin:pet.skin});
      else{const c=document.createElement('canvas');c.className='lb-pet-egg';drawEgg(c,0,eggKind);entry.querySelector('span').appendChild(c);}
      entry.onclick=()=>{sfx('click');showPets(()=>showLobby());};
    }
  };
  refreshPartner();
  mountWelfare(s,r=>{
    s.querySelector(".tok").textContent=load().tokens;
    s._chestClaimed?.({loot:r.kind==="egg"?{ur:r.qty}:{}});
    refreshPartner();
  });
  wireCurrency(s);
  s.querySelectorAll(".topbar .tb-ico > span").forEach(centerTopEmoji);
  const fs = q(".fs-btn", s);
  if (window.Capacitor || !document.documentElement.requestFullscreen) fs.remove();
  else fs.onclick = async () => {
    sfx("click");
    try {
      if (document.fullscreenElement) await document.exitFullscreen();
      else {
        await document.documentElement.requestFullscreen({ navigationUI: "hide" });
        try {
          await screen.orientation.lock("landscape");
        } catch {}
      }
    } catch {
      toast("当前浏览器不支持全屏，可添加到主屏幕或安装 APK");
    }
  };
  // side tiles (Brawl Stars keeps shop / brawlers / social as square tiles)
  const tiles = q(".lb-tiles", s);
  const tile = (icon, label, cls, fn, badge, sub = "") => {
    const t = el("button", "lb-tile " + cls, `<span class="ti">${icon}</span><span class="tt"><span class="tl outline">${label}</span>${sub ? `<small class="o1">${sub}</small>` : ""}</span>${badge ? `<i class="badge o1">${badge}</i>` : ""}`);
    t.onclick = () => (sfx("click"), fn());
    const key=cls.slice(2);
    if(key!=="net"&&!available(m,key)) {
      t.classList.add("gated");t.querySelector(".badge")?.remove();
      t.onclick=()=>toast(condition(key));
    }
    tiles.appendChild(t);
  };
  tile('<img src="assets/ui/gacha-slot.png" alt="">', "扭蛋机", "t-gacha", () => showGacha(), pullBadge(), "抽天赋卡");
  const msh = mineState(), shovels = msh.shovels.cu + msh.shovels.ag + msh.shovels.au + (msh.freePend || 0);
  tile('<img src="assets/ui/mine-pick.png" alt="">', "梦境矿场", "t-mine", () => import("./mineui.js").then((M) => M.showMineHub()), shovels || "", "搜 · 打 · 撤");
  if (available(m,"mine") && claimable()) q(".t-mine", s).insertAdjacentHTML("beforeend", `<i class="rdot" title="有可领取的每日委托"></i>`);
  tile('<img src="assets/ui/multiplayer.png" alt="">', "联机模式", "t-net", () => showNet());
  q(".help-btn", s).onclick = () => (sfx("click"), showHelp());
  q(".codex-btn", s).onclick = () => (sfx("click"), import("./codex.js").then((C) => C.showCodex()));
  const play = q(".lb-play", s);
  // 冒险续玩: an unfinished solo run turns the button into 继续冒险 (asks 继续 / 放弃 first)
  const saved = loadRun();
  const pb = btn(`<span class="pt">${saved ? "继续冒险" : "开始冒险"}</span>`, "big play-btn" + (saved ? " resume" : ""), () => {
    if(s.tab==="daily")return showDaily(()=>app.startDaily(),mapPreview);
    if(s.tab==="world")return app.startSolo({world:true,map:"grass"});
    if(s.trial)return trialProgress(m,s.map)===10?showScene(app,s.map,null,true):app.startSolo({map:s.map,trial:true,trialStep:nextTrial(m,s.map)});
    if(saved&&!saved.cfg.opt?.stage)return offerResume(app);
    if(s.map!==playMode().map || m.story.high===70)return showScene(app,s.map);
    launchStage(app,current(m));
  });
  // 噩梦契约 chip beside the play button: shows the level, opens the terms
  const prow = el("div", "lb-playrow");
  const plv = pactLevel(m.pact || {});
  const pk = el("button", "pact-chip" + (plv ? " on" : ""), `<span class="pc-t outline">噩梦</span><span class="pc-n outline">${plv}</span>`);
  // The world and daily tabs reuse this slot for their own help.
  pk.onclick = () => {
    sfx("click");
    if (s.tab==="world")return import("./worldui.js").then(M=>M.showWorldHelp(app));
    if (s.tab==="daily")return import("./dailyui.js").then(M=>M.showDailyHelp(app));
    const last=Math.floor(m.story.high/10)-1;
    if(last<0)return;
    const id=MAP_ORDER[Math.min(last,MAP_ORDER.indexOf(s.map))];
    import("./pactui.js").then(P=>P.showPacts(id,s.trial,active=>{
      s.trial=active;s.map=active?id:playMode().map;
      renderModes(s);updatePlay(s);
    }));
  };
  prow.append(pk, pb);
  play.appendChild(prow);
  play.appendChild(el("div", "lb-stats o1", `击败 ${m.stats.kills} · 反应 ${m.stats.reactions} · 通关 ${m.stats.bossKills} · 最远 ${m.stats.best}/7`));
  // Only the currently selected unowned hero may pin an unlock notice.
  // Otherwise rotate the existing daily, egg and gameplay tips.
  const goal = q(".lb-goal", s);
  {
    const sequence=()=>{
      const ps = petState(), space = warehouseSpace(ps), ready = Math.min(space.free,readySlots(ps)), stock = eggCount(ps), free = ps.slots.some((x) => !x);
      const msg = ready ? `${ready} 颗蛋可以开蛋了` : stock && free ? `${stock} 颗宠物蛋待孵化` : "";
      const slides = [];
      if (available(m,"daily") && !checkedToday()) {
        const dd = dailyOf(), sk = streakNow();
        slides.push({ daily: true, dur: 12000, cls: "daily-note", title: "每日梦境",
          html: `<img class="g-cal" src="assets/ui/daily.png" alt=""><div class="g-tx"><b>每日梦境未打卡</b><span class="g-sub">${CHARS[dd.cid].short} · ${MAPS[dd.map].name}${sk ? ` · 已连续 ${sk} 天` : ""}</span></div><small class="g-go"><span class="g-gl">去挑战 </span>▶</small>`,
          click: () => (sfx("click"), s._modeGo && s._modeGo("daily")) });
      }
      if (msg && available(m,"pets")) {
        const readyKind = ps.slots.find((x) => x && x.t0 + x.dur <= Date.now())?.kind;
        slides.push({ egg: [ready ? 1 : 0, readyKind || ["hur", "ur", "base"].find((k) => ps.eggs[k] > 0) || "base"], cls: "egg-note", title: "宠物仓库",
          html: `<div class="g-tx"><b>${msg}</b></div><small class="g-go">去仓库 ▶</small>`, click: () => (sfx("click"), showPets(() => showLobby())) });
      } else {
        for (const t of TIPS.slice().sort(() => Math.random() - 0.5))
          slides.push({ cls: "tip-note", title: t[1], html: `<i class="g-tag o1">小知识</i><div class="g-tx"><b>${t[0]}</b></div><small class="g-go"><span class="g-gl">${t[1]} </span>▶</small>`, click: () => (sfx("click"), t[2]()) });
      }
      // order: [daily] first, then the rest in turn with the daily notice slipped back in between each
      const rest = slides.filter((x) => !x.daily), daily = slides.find((x) => x.daily);
      return daily ? rest.flatMap((x) => [daily, x]) : rest;
    };
    let seq=sequence();
    const show = (sl) => {
      goal.classList.remove("unlock-note", "tip-note", "egg-note", "daily-note");
      if (sl.cls) goal.classList.add(sl.cls);
      goal.innerHTML = sl.html;
      if (sl.egg) {
        const egg = document.createElement("canvas");
        drawEgg(egg, sl.egg[0], sl.egg[1]);
        goal.prepend(egg);
      }
      goal.title = sl.title || "";
      goal.onclick = sl.click || null;
      goal.classList.remove("g-in");
      void goal.offsetWidth;
      goal.classList.add("g-in");
    };
    // One-time unlock messages must not replace the daily/egg rotation.
    if(m.story.notices.length) setTimeout(()=>{
      if(!s.isConnected || pinned || document.querySelector(".modal") || !m.story.notices.length)return;
      toast(m.story.notices.shift()); save();
    },1100);
    let k = 0;
    let pinned = false;
    s._showUnlockGoal = id => {
      const u = UNLOCKS[id];
      pinned = !!u && !m.chars.includes(id);
      if (!pinned) return show(seq[k]);
      const amount = heroUnlockAmount(u,m);
      const mats = u.worldCost ? loadWorldSave().mats : null;
      const label = u.worldCost ? u.worldCost.map((n,i) => n ? MATS[i].name[0]+'<i class="unlock-mat-suffix">'+MATS[i].name.slice(1)+'</i>'+Math.min(mats[i]||0,n)+"/"+n : "").filter(Boolean).join("·") :
        u.exchange ? "积攒点" : u.stage ? "主线通关" : u.daily ? "每日打卡" : u.text;
      const action = u.exchange ? "去兑换" : u.worldCost ? '<i class="unlock-world-go">去</i>大陆' : u.daily ? "去每日" : "去冒险";
      const progress = u.worldCost ? "" : ` ${Math.min(amount,u.need)}/${u.need}`;
      show({
        cls:"unlock-note", title: "解锁：" + u.text,
        html: `<div class="g-tx"><b>解锁：${label}${progress}</b></div><small class="g-go">${action} ▶</small>`,
        click: () => {
          sfx("click");
          if (u.exchange) return showStash();
          const target = u.worldCost ? "world" : u.daily ? "daily" : MAP_ORDER[Math.floor((Math.min(current(m),u.need)-1)/10)];
          s._modeGo(target);
          // Switch back to a playable character to let the user start immediately.
          s._selectCard(CHAR_ORDER.indexOf(m.sel));
        }
      });
    };
    // Keep the hero, carousel and active notice timer in place during the lid close.
    s._chestClaimed = ({loot}) => {
      if (!s.isConnected) return;
      const gacha=q(".t-gacha",s), count=pullBadge();
      gacha.querySelector(".badge")?.remove();
      if(count&&!gacha.classList.contains("gated"))gacha.append(el("i","badge o1",String(count)));
      if(loot.base||loot.ur||loot.hur){
        refreshPartner();
        const daily=seq[k].daily;
        seq=sequence();
        k=daily||!seq[0].daily?0:1;
        if(!pinned&&!daily)show(seq[k]);
      }
      if(pinned&&loot.stash)s._showUnlockGoal(s.dataset.cid);
    };
    const step = () => {
      if (!goal.isConnected) return;
      if (pinned) return setTimeout(step, 6000);
      if (seq.length > 1) (k = (k + 1) % seq.length), show(seq[k]);
      setTimeout(step, seq[k].dur || 6000);
    };
    setTimeout(step, seq[0].dur || 6000);
  }
  renderModes(s);
  renderRoster(s);
  renderHero(s, m.sel, false);
  setTimeout(() => s.isConnected && heroSummon(s, s.classList.contains("quick")), s.classList.contains("quick") ? 0 : 300);
  // tap the hero: one of three drawn reaction clips, picked at random but never the same twice in a row
  q(".lb-hero", s).onclick = () => heroReact(s);
  if(saved?.victory)return app.resumeRun(saved);
  // Automatic lobby rewards share one queue. Wait for the current modal (including
  // the title wardrobe opened by 去佩戴) to close before displaying the next.
  // Seen state remains in the save, so leaving/reloading cannot lose undisplayed rewards.
  let ready = false, cinemaLoading = false;
  const observer = new MutationObserver(nextNotice);
  function nextNotice() {
    if (!s.isConnected) { observer.disconnect(); return; }
    if (!ready || cinemaLoading || root.querySelector(".modal")) return;
    const m=load();
    if (m.story.cinema) {
      cinemaLoading = true;
      import("./cinema.js").then(C => {
        if (s.isConnected) C.playCinema(app, showLobby);
      }).catch(console.error).finally(() => { cinemaLoading = false; });
      return;
    }
    if (m.story.mineInvite) {
      m.story.mineInvite = false; save();
      const md = showMsg("梦境矿场已开放", "铲子已交付。用铲子下潜，安全带回矿石升级装备，积攒星砂强化大招。", "稍后前往");
      q(".row", md).append(btn("进入矿场", "blue", () => import("./mineui.js").then(M => M.showMineHub())));
      return;
    }
    if (m.story.compensation.length) {
      const md = showMsg("旧版试炼核账", "", "知道了", () => { m.story.compensation = []; save(); });
      const details = q(".muted", md); details.classList.add("migration-list");
      details.innerText = m.story.compensation.map(row => row.join(" · ")).join("\n");
      return;
    }
    const receipt=m.story.trialReceipts?.[0];
    if(receipt) {
      showTrialReceipt(receipt,()=>{
        if(!profileCurrent()){observer.disconnect();return toast("存档已更换，请重新打开游戏");}
        try {settleOnce(()=>{
          const queue=load().story.trialReceipts,first=queue[0];
          if(first?.map===receipt.map&&first?.step===receipt.step)queue.shift();
        });}catch {toast("奖励已到账，确认记录保存失败，请重试");}
      });
      return;
    }
    // Old pending flags are presentation-only; never force the build editor on a return to lobby.
    if (checkTitles().length) drawTtl();
    const ts = titleState();
    const title = TITLE_ORDER.find(id => ts.own[id] && !ts.seen.includes(id));
    if (title) { announceTitles([title], drawTtl); return; }
    const hero = m.chars.find(id => CHARS[id] && !START_CHARS.includes(id) && !m.seenUnlock.includes(id));
    if (hero) { showUnlock(hero); return; }
    observer.disconnect();
  }
  observer.observe(root, { childList: true });
  setTimeout(() => { ready = true; nextNotice(); }, 350);
}

// ------------------------------------------------------------------ lobby hero: summon entrance + tap reactions
let lastReact = -1;
// Let the wrist turn twice before she opens her eyes and returns to idle.
const FAN_CYCLE = [0,1,2,3,4,5,4,3,2,3,4,5,6,7,1,0];
// lobby hero animation sheets (PixelLab): 256 px cells, one row per clip, 8 frames each
const LB_CLIPS = ["idle", "wave", "joy", "cast"], LB_FPS = { idle: 6, wave: 10, joy: 10, cast: 10 };
/** the hero on the island plays her idle loop; a reaction clip plays once, then back to idle. Every 6~11 s one
 *  reaction clip also plays by itself, without sound (an idle carousel) */
const nextAuto = (now) => now + 6000 + Math.random() * 5000;
function heroAnim(s, id) {
  const h = q(".lb-hero", s);
  let cv = q("canvas.lb-anim", h);
  if (!cv) {
    cv = document.createElement("canvas");
    cv.className = "lb-anim";
    cv.width = cv.height = 256;
    h.appendChild(cv);
  }
  const g = cv.getContext("2d");
  const st = (h.__anim = { id, clip: "idle", t0: performance.now(), sheet: null, seq: idleSeq(id), last: "", next: nextAuto(performance.now()) });
  h.classList.remove("anim");
  lbSheet(id).then((sheet) => {
    if (h.__anim !== st || !sheet) return;
    st.sheet = sheet;
    h.classList.add("anim");
    const frame = (now) => {
      if (h.__anim !== st || !cv.isConnected) return;
      // The warehouse/skill detail is opaque; do not animate the hero underneath it.
      if (document.hidden || document.querySelector(".wh-modal, .pet-info-md, .lobby-help, .story-md:has(.scene-sheet, .build-sheet)")) { requestAnimationFrame(frame); return; }
      if (st.clip === "idle" && now >= st.next && !document.hidden && !h.dataset.busy) heroReact(s, false);
      const fan = id === "qwen" && st.clip === "wave";
      const fps = fan ? 11 : LB_FPS[st.clip];
      let k = Math.max(0, Math.floor(((now - st.t0) / 1000) * fps));
      if (st.clip !== "idle" && k >= (fan ? FAN_CYCLE.length : 8)) {
        st.clip = "idle";
        st.t0 = now;
        st.next = nextAuto(now);
        k = 0;
      }
      const f = st.clip === "idle" ? st.seq[k % st.seq.length] : fan ? FAN_CYCLE[k] : k;
      const row = LB_CLIPS.indexOf(st.clip), key = row * 8 + f;
      requestAnimationFrame(frame);
      if (key === st.last) return;
      st.last = key;
      g.clearRect(0, 0, 256, 256);
      g.imageSmoothingEnabled = false;
      g.drawImage(sheet, f * 256, row * 256, 256, 256, 0, 0, 256, 256);
    };
    requestAnimationFrame(frame);
  });
}
/** restart a CSS animation class on the hero container (summon / swap); data-busy marks it as playing */
function playAnim(n, cls, ms) {
  n.classList.remove("summon", "summonq", "swap");
  void n.offsetWidth;
  n.classList.add(cls);
  n.dataset.busy = "1";
  clearTimeout(n.__t);
  n.__t = setTimeout(() => (n.classList.remove(cls), delete n.dataset.busy), ms);
}
/** element-coloured bits flying out from (x%, y%) of the stage */
function burst(stage, n, cls, x = 50, y = 55, spread = 1) {
  for (let i = 0; i < n; i++) {
    const a = (i / n) * Math.PI * 2 + Math.random() * 0.5, d = (60 + Math.random() * 70) * spread;
    const p = el("i", "lbp " + cls);
    p.style.left = x + "%";
    p.style.top = y + "%";
    p.style.setProperty("--dx", Math.cos(a) * d + "px");
    p.style.setProperty("--dy", Math.sin(a) * d * 0.7 - 20 + "px");
    p.style.animationDelay = Math.random() * 0.12 + "s";
    stage.appendChild(p);
    setTimeout(() => p.remove(), 1300);
  }
}
function fx(stage, cls, ms, html = "") {
  const n = el("div", cls, html);
  stage.appendChild(n);
  setTimeout(() => n.remove(), ms);
  return n;
}
/** the hero appears: magic circle on the island, a light pillar, she forms inside it from the feet up */
function heroSummon(s, quick) {
  const stage = q(".lb-center", s), h = q(".lb-hero", s);
  fx(stage, "lb-pillar" + (quick ? " q" : ""), 1300);
  setTimeout(() => burst(stage, quick ? 10 : 16, "mote", 50, 62, 0.8), quick ? 160 : 420);
  h.classList.add("ready"); // past the pre-entrance hide
  playAnim(h, "summon" + (quick ? "q" : ""), quick ? 700 : 1300);
}
function heroReact(s, loud = true) {
  const h = q(".lb-hero", s), stage = q(".lb-center", s), st = h.__anim;
  if (!st || !st.sheet || st.clip !== "idle") return;
  const m = load(), id = m.sel;
  let k;
  do k = Math.floor(Math.random() * 3);
  while (k === lastReact);
  lastReact = k;
  st.clip = ["wave", "joy", "cast"][k];
  st.t0 = performance.now();
  if (st.clip === "cast") {
    setTimeout(() => stage.isConnected && (fx(stage, "lb-wave", 800), burst(stage, 14, "spark", 50, 50, 1.1), loud && sfx("skill")), 300);
  } else if (loud) sfx(st.clip === "wave" ? "card" : "pickup");
}

function renderRoster(s) {
  const m = load(), root = q(".lb-roster", s);
  const cards = CHAR_ORDER.map(id => {
    const c = CHARS[id], open = m.chars.includes(id);
    const d = el("button", "rcard" + (open ? "" : " locked"));
    d.dataset.cid = id;
    d.style.background = `linear-gradient(180deg, ${c.color}, #2a2470)`;
    d.innerHTML = `<img src="assets/portrait_${id}.png" alt=""><img class="el-ico" src="${iconURL("elem_" + c.elem, 2)}" alt="">`;
    d.title = c.short;
    if (!open) {
      d.title += " · " + UNLOCKS[id].text;
      d.insertAdjacentHTML("beforeend", `<div class="lock o1"><div class="ic">🔒</div></div>`);
    }
    d.setAttribute("aria-label", d.title);
    return d;
  });
  // The teaser follows the last hero, outside CHAR_ORDER and save data.
  const teaser = el("button", "rcard soon", '<div class="rq outline">?</div><div class="nm o1">双子星</div>');
  teaser.title = "双子星 · 筹备中";
  teaser.setAttribute("aria-label", teaser.title);
  teaser.onclick = e => {
    if (e.detail) return; // Pointer taps are dispatched once by attachRoster.
    sfx("click");
    toast("双子星 · 新角色筹备中，敬请期待");
  };
  cards.push(teaser);
  root.replaceChildren(...cards);
  s._selectCard = attachRoster(root, cards, CHAR_ORDER.indexOf(m.sel), index => {
    const id = CHAR_ORDER[index];
    if (m.chars.includes(id)) {
      m.sel = id;
      save();
    }
    renderHero(s, id, true);
  });
}

function bar(label, v, max, col) {
  const pct = Math.max(6, Math.min(100, (v / max) * 100));
  return `<div class="sb"><span class="sl">${label}</span><div class="st"><i style="width:${pct}%;background:${col}"></i></div><span class="sv">${typeof v === "number" ? Math.round(v) : v}</span></div>`;
}
function renderHero(s, id, swap) {
  const m = load(), c = CHARS[id], open = m.chars.includes(id), e = ELEM[c.elem];
  s.style.setProperty("--ec", e.color);
  s.style.setProperty("--eg", e.glow);
  // Native 256px lobby atlas union over all 32 animation frames. These
  // actual alpha limits (plus the static pose) reserve only visible art;
  // a padded square otherwise wastes scarce horizontal room at 3:2.
  const bounds={deepseek:[13,242,250,394],gpt:[4,249,246,449],glm:[15,240,250,395],
    grok:[23,230,250,351],claude:[23,233,250,365],doubao:[49,213,250,235],qwen:[29,226,242,302]}[id];
  if(bounds){
    const [l,r,foot,staticWidth]=bounds;
    s.style.setProperty("--lb-actor-left",Math.max((128-l)/256*1.049,staticWidth/880));
    s.style.setProperty("--lb-actor-right",Math.max((r-128)/256*1.049,staticWidth/880));
    s.style.setProperty("--lb-actor-foot",Math.max(0,(256-foot)/256*1.049-.024));
  }

  const hero = q(".lb-hero", s), img = q("img", hero);
  const apply = () => {
    // retry once with a cache-buster if the image fails (e.g. the file host was swapped by a hot update)
    img.onerror = () => {
      if (img.dataset.retry === id) return;
      img.dataset.retry = id;
      setTimeout(() => (img.src = `assets/hero_${id}.png?r=${Date.now()}`), 250);
    };
    img.src = `assets/hero_${id}.png`;
    hero.classList.toggle("dark", !open);
    heroAnim(s, id);
    const isl = q(".lb-island", s);
    isl.innerHTML = "";
    isl.appendChild(islandCanvas(e.color));
    mountChest(q(".lb-playrow",s),s._chestClaimed);
    isl.classList.toggle("eternal",titleState().eq==="eternal");
    q(".lb-name", s).innerHTML = `<span class="${(load().cores || {})[id] ? "core-name" : ""}">${c.short}</span><small>${c.title}</small>`;
  };
  if (swap) {
    // the current girl dissolves upward into motes and stays hidden until the new girl's art and animation
    // sheet are both loaded, so the old picture (or a half-loaded one) never shows; then she is summoned
    const stage = q(".lb-center", s), token = (hero.__swap = {});
    playAnim(hero, "swap", 4000);
    burst(stage, 10, "mote", 50, 45, 0.7);
    const art = new Promise((res) => {
      const im = new Image();
      im.onload = im.onerror = res;
      im.src = `assets/hero_${id}.png`;
    });
    const ready = Promise.all([art, lbSheet(id), new Promise((r) => setTimeout(r, 180))]);
    Promise.race([ready, new Promise((r) => setTimeout(r, 2500))]).then(() => {
      if (hero.__swap !== token || !hero.isConnected) return;
      apply();
      heroSummon(s, true);
    });
    sfx("card");
  } else apply();
  const xp = characterProgress(id);
  const dps = c.atk.dmg * c.atk.rate, core = !!(load().cores || {})[id];
  const info = q(".lb-info", s);
  info.classList.remove("refresh");
  void info.offsetWidth;
  info.classList.add("refresh");
  info.innerHTML = `
    <div class="li-head"><div class="li-nrow"><div class="li-name outline${core ? " core-name" : ""}"${core ? ` title="梦核：${CORE_FX[id]}"` : ""}>${c.name}</div><span class="li-level o1">Lv.${xp.level}${xp.maxed ? '<i class="level-star" aria-label="满级" title="满级"></i>' : ""}</span><button class="li-kit" title="天赋装配">${loadoutOf(id).map((t) => `<i class="ks${t ? " on" : ""}">${t ? `<img src="${iconURL(t, 1)}" alt="">` : "+"}</i>`).join("")}<span class="o1">天赋</span></button></div><div class="li-title o1"><span>「${c.title}」</span><div class="li-xp" role="progressbar" aria-label="角色经验" aria-valuemin="0" aria-valuemax="${xp.maxed ? 1 : xp.need}" aria-valuenow="${xp.maxed ? 1 : xp.current}" title="${xp.maxed ? "已满级" : `${xp.current} / ${xp.need}`}" ><i style="width:${xp.fraction * 100}%"></i><span class="li-xp-text o1" aria-hidden="true">${xp.maxed ? "已满级" : `${xp.current}/${xp.need}`}</span></div></div>
      <div class="li-chips o1"><span class="chip el-chip" style="background:${e.color}"><img src="${iconURL("elem_" + c.elem, 1)}" alt="">${e.name}元素</span><span class="chip role">${c.lobbyRole || c.role.split("/").pop().trim()}</span><button class="li-more">详情</button></div></div>
    <div class="li-bars o1">
      ${bar("生命", c.hp, 7, "linear-gradient(90deg,#ff8a9a,#ff3a5a)")}
      ${bar("护盾", c.shield, 6, "linear-gradient(90deg,#e0ecff,#8aa8ff)")}
      ${bar("移速", c.speed, 125, "linear-gradient(90deg,#b0ffd0,#3ad07a)")}
      ${bar("火力", dps, 16, "linear-gradient(90deg,#ffe36a,#ff9a2e)")}
    </div>
    <div class="li-skills o1">
      ${[["J", c.atk.name, c.atk.desc || c.passive], ["K", c.skill.name, c.skill.desc + `（冷却${c.skill.cd}秒）`], ["L", c.ult.name, c.ult.desc]]
        .map(([k, n, d]) => `<div class="sk"><div class="sk-ic"><img src="${iconURL(skillIcon(id, k === "J" ? "atk" : k === "K" ? "skill" : "ult"), 2)}" alt=""><i>${k}</i></div><div class="sk-tx"><b>${n}</b><span title="${d}">${d}</span></div></div>`)
        .join("")}
    </div>
    `;
  q(".li-more", info).onclick = () => (sfx("click"), showCharDetail(id));
  info.querySelector(".li-skills").onclick = () => (sfx("click"), showCharDetail(id));
  q(".li-kit",info).classList.toggle("gated",!available(load(),"talents"));
  q(".li-kit", info).onclick = () => (sfx("click"), showLoadout(id, () => renderHero(s, id, false)));
  s._showUnlockGoal(id);
  updatePlay(s, id);
}

// ------------------------------------------------------------------ character detail (everything that doesn't fit the card)
export function showCharDetail(id) {
  const m = load(), c = CHARS[id], e = ELEM[c.elem], core = !!(m.cores || {})[id];
  const xp = characterProgress(id);
  const reacts = Object.entries(REACTIONS).filter(([k]) => k === "bubble" || k.split("+").includes(c.elem));
  const md = el("div", "modal cd-modal");
  md.innerHTML = `<div class="panel cd-panel">
    <div class="kit-head"><img class="kit-face" src="assets/head_${id}.png" alt=""><div class="cd-identity"><div class="cd-nrow"><h2 class="outline${core ? " core-name" : ""}">${c.name}</h2><div class="char-xp-detail o1">Lv.${xp.level} · ${xp.maxed ? '已满级 <i class="level-star" aria-label="满级"></i>' : `经验 ${xp.current} / ${xp.need}`}</div></div><div class="kit-sub o1">${c.title} · ${e.name}元素 · ${c.role}</div></div><button class="btn gray small x-btn">关闭</button></div>
    <div class="cd-body">
      <div class="cd-sec">${[["普攻 J", "atk", c.atk.name, c.atk.desc || c.passive], ["小技能 K", "skill", c.skill.name, c.skill.desc + `（冷却 ${c.skill.cd} 秒）`], ["大招 L", "ult", c.ult.name, c.ult.desc]]
        .map(([k, slot, n, d]) => `<div class="cd-sk"><img src="${iconURL(skillIcon(id, slot), 2)}" alt=""><div><b class="o1">${n} <small>${k}</small></b><p>${d}</p></div></div>`).join("")}
        <div class="cd-h o1" style="margin-top:2px">设定</div><p class="cd-lore">${c.lore}</p>
      </div>
      <div class="cd-sec"><div class="cd-h o1">元素反应（${e.name}元素参与）</div><div class="cd-res">${reacts
        .map(([k, r]) => `<div class="cd-re"><span class="chip">${k === "bubble" ? (c.elem === "bubble" ? "泡 + 任意元素" : "泡 + " + e.name) : k.split("+").map((x) => ELEM[x].name).join(" + ")}</span><b>${r.name}</b><span>${r.desc}</span></div>`).join("")}</div>
        <div class="cd-h o1">梦核${core ? ` <span class="core-name">已激活</span>` : "（未获得）"}</div><p class="cd-lore">${CORE_FX[id]}：${CORE_DETAIL[id]}${core ? "" : "在梦境工坊用星砂兑换。"}</p>
      </div>
    </div></div>`;
  uiRoot().appendChild(md);
  q(".x-btn", md).onclick = () => md.remove();
  md.addEventListener("click", (e) => e.target === md && md.remove());
  md.onclick = (ev) => ev.target === md && md.remove();
}

// ------------------------------------------------------------------ talent loadout (one page per character)
export function showLoadout(cid, onClose) {
  if(!available(load(),"talents"))return toast(condition("talents"));
  if (uiRoot().querySelector(".kit-modal")) return;
  const c = CHARS[cid], m = load();
  const md = el("div", "modal kit-modal");
  let page = loadoutOf(cid), sel = page.indexOf(null) >= 0 ? page.indexOf(null) : 0;
  const ssr = GACHA.pool.filter((it) => it.eq);
  const passive = GACHA.pool.filter((it) => !it.eq && !it.card && m.talents[it.id]);
  // built once; taps only update the slots and the card states in place (no re-render, no flicker)
  md.innerHTML = `<div class="panel kit-panel">
    <div class="kit-head"><img class="kit-face" src="assets/head_${cid}.png" alt=""><div><h2 class="outline">天赋装配 · ${c.short}</h2><div class="kit-sub o1">PVE 与 PVP 都生效${(load().cores || {})[cid] ? " · 梦核：" + CORE_FX[cid] : ""}</div></div><button class="btn gray small x-btn">完成</button></div>
    <div class="kit-body">
      <div class="kit-l">
        <div class="kit-slots">${page.map((_, i) => `<button class="kslot" data-i="${i}"><span class="kn o1">槽位 ${i + 1}</span><span class="ks-in"></span></button>`).join("")}</div>
        <div class="kit-pass o1"><div class="kp-h">通用天赋（N/R/SR · 自动生效）</div>${passive.length ? `<div class="kp-grid">${passive.map((it) => `<span class="kp-it"><img src="${iconURL(it.id, 1)}" alt=""><b>${it.name}</b><em>Lv${m.talents[it.id]}</em></span>`).join("")}</div>` : `<span class="muted">还没有——去扭蛋机抽吧</span>`}</div>
      </div>
      <div class="kit-list">${ssr.map((it) => {
        const lv = m.talents[it.id] || 0;
        return `<button class="kcard${lv ? "" : " no"}" data-id="${it.id}"><img src="${iconURL(it.id, 2)}" alt=""><span class="kt"><b>${it.name}${it.max > 1 && lv ? ` Lv${lv}` : ""}</b><small>${it.desc}</small></span><i class="ktag o1"></i></button>`;
      }).join("")}</div>
    </div></div>`;
  const slots = [...md.querySelectorAll(".kslot")], cards = [...md.querySelectorAll(".kcard")];
  const refresh = () => {
    slots.forEach((b, i) => {
      const t = page[i], it = t && GACHA.pool.find((p) => p.id === t);
      b.classList.toggle("sel", i === sel);
      b.classList.toggle("full", !!it);
      const inner = it
        ? `<img src="${iconURL(it.id, 3)}" alt=""><b>${it.name}</b>${it.max > 1 ? `<small>Lv${m.talents[it.id]}</small>` : ""}<em class="kx">卸下</em>`
        : `<span class="kplus">+</span><small>点右侧天赋装上</small>`;
      const box = q(".ks-in", b);
      if (box.dataset.k !== (t || "")) (box.innerHTML = inner), (box.dataset.k = t || "");
    });
    cards.forEach((b) => {
      const id = b.dataset.id, at = page.indexOf(id), lv = m.talents[id] || 0;
      b.classList.toggle("eq", at >= 0);
      q(".ktag", b).textContent = at >= 0 ? "槽位" + (at + 1) : lv ? "装配" : "未拥有";
    });
  };
  const commit = () => setLoadout(cid, page);
  slots.forEach((b) => (b.onclick = (ev) => {
    const i = +b.dataset.i;
    if (ev.target.closest(".kx")) {
      page[i] = null;
      commit();
    }
    sel = i;
    sfx("click");
    refresh();
  }));
  cards.forEach((b) => (b.onclick = () => {
    const id = b.dataset.id, it = GACHA.pool.find((p) => p.id === id);
    if (!m.talents[id]) return toast(`${it.name}：还没有获得，去扭蛋机抽取（SSR）`);
    const at = page.indexOf(id);
    if (at >= 0) {
      page[at] = null; // tap again to take it off
      sel = at;
    } else {
      page[sel] = id;
      const free = page.indexOf(null);
      if (free >= 0) sel = free;
    }
    commit();
    sfx("card");
    refresh();
  }));
  const close = () => {
    md.remove();
    onClose && onClose();
  };
  q(".x-btn", md).onclick = close;
  md.onclick = (e) => e.target === md && close();
  refresh();
  uiRoot().appendChild(md);
}

// ------------------------------------------------------------------ mode carousel (swipe left/right on the lobby)
const MODE_GROUPS = [["adv","冒险",MAP_ORDER],["world","大陆",["world"]],["daily","每日",["daily"]]];
const tint=lv=>lv>=19?"#ff86da":lv>=16?"#ff5555":lv>=12?"#ffce42":lv>=8?"#c296ff":lv>=4?"#5dcaff":"#e4ecff";
const groupOf = (id) => (id === "world" ? "world" : id === "daily" ? "daily" : "adv");
let modesAbort=null;
function renderModes(s) {
  const m=load();
  const box = q(".lb-modes", s), dots = q(".lm-dots", box);
  const old = q(".lm-track", box), track = old.cloneNode(false); // (a fresh track: no listeners left from the last group)
  old.replaceWith(track);
  const curId=s.tab==="adv"?s.map:s.tab;
  const grp=MODE_GROUPS.find(g=>g[0]===s.tab),ids=grp[2];
  track.classList.toggle("single", ids.length === 1);
  const lv=pactLevel(m.pact);
  track.dataset.rim = !s.trial||!lv||navigator.hardwareConcurrency<=2 ? "" : lv===19 ? "rainbow" : lv>=16 ? "pulse" : lv>=12 ? "gold" : lv>=8 ? "wave" : lv>=4 ? "blue" : "soft";
  track.innerHTML = ids.map((id) => {
    const z=MAP_ORDER.indexOf(id), ok=s.trial ? m.story.high>=(z+1)*10 : mapUnlocked(id);
    if (id === "daily") {
      const dd = dailyOf(), done = checkedToday(), unlocked = available(m,"daily");
      return `<div class="mcard pv daily" data-id="daily"><img class="mc-map" src="${mapPreview(dd.map)}" alt="" draggable="false"><img class="mc-face" src="assets/head_${dd.cid}.png" alt="" draggable="false"><span class="mc-k">每日</span><div class="mc-info"><b class="mc-t">每日梦境</b><span class="mc-foot">${!unlocked ? "未解锁" : done ? "已打卡" : "未打卡"}</span></div></div>`;
    }
    if (id === "world")
      return `<div class="mcard pv world" data-id="world"><img class="mc-map" src="${worldPreview()}" alt="" draggable="false"><span class="mc-k">大陆</span><div class="mc-info"><b class="mc-t">梦境大陆</b><span class="mc-foot">探索 ${worldExplored()}%</span></div></div>`;
    const d=MAPS[id], end=(z+1)*10, progress=trialProgress(m,id);
    const foot=s.trial ? (!ok?"需过 "+end:"已通关 "+progress+"/10") :
      !ok?"未解锁":m.story.high>=end?(end===70?"全部通关":"已通关"):"第 "+current(m)+" 关";
    return `<div class="mcard pv${ok?"":" lock"}${s.trial?" trial-card":""}" style="--trial:${ok?tint(lv):"#999"};--best:${tint(progress===10?19:0)}" data-id="${id}" data-level="${lv}"><img class="mc-map" src="${mapPreview(id)}" alt="" draggable="false"><span class="mc-k">${s.trial?"噩梦 "+(z+1)+"/7":"主线 "+(z+1)+"/7"}</span><div class="mc-info"><b class="mc-t">${d.name}</b><span class="mc-foot">${foot}</span></div></div>`;
  }).join("");
  // the group tabs (equal widths); three position hints regardless of scene count
  dots.className = "lm-dots lm-tabs";
  dots.innerHTML = MODE_GROUPS.map(([g, name]) => `<button class="lm-tab${g === grp[0] ? " on" : ""}" data-g="${g}"><span class="o1">${name}</span>${g === "adv" && g === grp[0] ? `<em aria-hidden="true"><i></i><i></i><i></i></em>` : ""}</button>`).join("");
  for(const key of ["daily","world"])q('.lm-tab[data-g="'+key+'"]',dots).classList.toggle("gated",!available(m,key));
  const dotEls = [...dots.querySelectorAll("em i")];
  const cards = [...track.children];
  let cur = Math.max(0, ids.indexOf(curId));
  const mark = (i) => {
    cards.forEach((c, k) => c.classList.toggle("on", k === i));
    const dot = i===0 ? 0 : i===cards.length-1 ? 2 : 1;
    dotEls.forEach((d,k)=>d.classList.toggle("on",k===dot));
  };
  const choose = (i) => {
    if (i === cur) return;
    cur = i;
    mark(i);
    const id = ids[i];
    if(s.tab==="adv")s.map=id;
    sfx("card");
    updatePlay(s);
  };
  // first card lines up with the left edge of the column, the last with the right edge, others centred
  const posOf = (k) => {
    const c = cards[k], max = track.scrollWidth - track.clientWidth;
    if (k === 0) return 0;
    if (k === cards.length - 1) return max;
    return Math.max(0, Math.min(max, c.offsetLeft - track.offsetLeft - (track.clientWidth - c.offsetWidth) / 2));
  };
  const nearest = (left) => {
    let best = 0, bd = 1e9;
    cards.forEach((_, k) => {
      const d = Math.abs(posOf(k) - left);
      if (d < bd) (bd = d), (best = k);
    });
    return best;
  };
  const go = (i, smooth = true) => {
    i = Math.max(0, Math.min(ids.length - 1, i));
    track.scrollTo({ left: posOf(i), behavior: smooth ? "smooth" : "auto" });
    choose(i);
  };
  // the notice bar's 每日梦境 shortcut slides the carousel to a mode card
  const setMode = (id) => {
    s.tab=groupOf(id);s.trial=s.tab==="adv"&&!!m.story.trialEnabled&&available(m,"trial");
    s.map=s.trial?(trialAvailable(m,m.story.trialMap)?m.story.trialMap:MAP_ORDER[Math.floor(m.story.high/10)-1]):s.tab==="adv"?id:playMode().map;
  };
  s._modeGo = (id) => {
    // Previewing a mode is independent of its launch gate.
    if(groupOf(id)!=="adv" && !available(m,id))toast(condition(id));
    if (groupOf(id) !== grp[0]) return setMode(id), renderModes(s), updatePlay(s);
    go(ids.indexOf(id));
  };
  let t = 0;
  track.addEventListener("scroll", () => {
    clearTimeout(t);
    t = setTimeout(() => {
      if (drag) return;
      const k = nearest(track.scrollLeft), want = posOf(k);
      // snapping measures the scaled-down (unselected) card, so the end cards stop a few px short: finish the slide
      if (Math.abs(track.scrollLeft - want) > 0.5 && Math.abs(track.scrollLeft - want) < 24) track.scrollTo({ left: want, behavior: "auto" });
      choose(k);
    }, 90);
  });
  // mouse drag on desktop (touch scrolls natively)
  if (modesAbort) modesAbort.abort();
  modesAbort = new AbortController();
  const signal = modesAbort.signal;
  let drag = null, justDragged = false;
  track.addEventListener("pointerdown", (e) => {
    if (e.pointerType !== "mouse") return;
    drag = { x: e.clientX, l: track.scrollLeft, moved: false };
    track.classList.add("dragging");
  });
  addEventListener("pointermove", (e) => {
    if (!drag) return;
    const dx = e.clientX - drag.x;
    if (Math.abs(dx) > 4) drag.moved = true;
    track.scrollLeft = drag.l - dx;
  }, { signal });
  addEventListener("pointerup", () => {
    if (!drag) return;
    const moved = drag.moved, startL = drag.l, endL = track.scrollLeft; // read before snapping comes back on
    track.classList.remove("dragging");
    drag = null;
    if (moved) {
      justDragged = true;
      setTimeout(() => (justDragged = false), 60);
    }
    if (moved) {
      // a short flick is enough: past 40px go one card in that direction, otherwise snap to the nearest
      const dx = endL - startL;
      let best = nearest(endL);
      if (best === cur && Math.abs(dx) > 40) best = cur + Math.sign(dx);
      go(best);
    }
  }, { signal });
  cards.forEach((c,k)=>c.onclick=()=>{
    if(justDragged)return;
    if(k!==cur)return go(k);
    if(s.tab==="adv")showScene(app,ids[k],null,s.trial);
  });
  dots.onclick = (e) => {
    const k = dotEls.indexOf(e.target);
    if (k >= 0) return go(cur+k-1);
    const tab = e.target.closest(".lm-tab");
    if (!tab || tab.dataset.g === grp[0]) return;
    sfx("card");
    s._modeGo(tab.dataset.g==="adv"?playMode().map:tab.dataset.g);
  };
  mark(cur);
  requestAnimationFrame(() => go(cur, false));
}
/** a thumbnail of a real in-game arena of that map (ground, water, walls, bushes, crates); endless = the 3 maps side by side */
const previews = {};
export function mapPreview(id) {
  if (previews[id]) return previews[id];
  const W = 360, H = 170, c = document.createElement("canvas");
  c.width = W;
  c.height = H;
  const g = c.getContext("2d");
  g.imageSmoothingEnabled = false;
  const draw = (mid, dx, dw, seed) => {
    const md = MAPS[mid];
    // pick the busiest of a few arenas (most walls / bushes / water / hazard in the middle band the card shows)
    let map = null, best = -1;
    for (let k = 0; k < 10; k++) {
      const mm = generateRoom("combat", seed + k * 131, md.theme, { hazard: md.hazard });
      let n = 0;
      for (let y = Math.floor(mm.H * 0.3); y < Math.ceil(mm.H * 0.7); y++)
        for (let x = 1; x < mm.W - 1; x++) n += mm.t[y * mm.W + x] !== 0 ? 1 : mm.mud[y * mm.W + x] ? 0.6 : 0;
      if (n > best) (best = n), (map = mm);
    }
    const ground = renderGround(map);
    const full = document.createElement("canvas");
    full.width = map.pxW;
    full.height = map.pxH;
    const f = full.getContext("2d");
    f.drawImage(ground, 0, 0);
    for (let y = 0; y < map.H; y++)
      for (let x = 0; x < map.W; x++) {
        const t = map.t[y * map.W + x];
        if (t === WALL) f.drawImage(wallSprite(map.theme, wallMask(map, x, y)), x * T, y * T - LIFT);
        else if (t === BUSH) f.drawImage(bushSprite(map.theme, (x * 7 + y * 13) % 5, bushMask(map, x, y)), x * T - 4, y * T - 12, T + 8, T + 14);
        else if (t === CRATE || t === BARREL) f.drawImage(crateSprite(t === CRATE ? "crate" : "barrel", 0), x * T, y * T - 8);
      }
    // a window around the middle of the arena, scaled to fill the slot
    // the whole arena width (inside the outer wall), cropped to the slot's aspect around the middle
    const sw = Math.min(map.pxW - T, ((map.pxH - T) * dw) / H), sh = (sw * H) / dw;
    g.drawImage(full, (map.pxW - sw) / 2, (map.pxH - sh) / 2 - LIFT / 2, sw, sh, dx, 0, dw, H);
  };
  try {
    if (id === "endless") {
      const w3 = W / 3;
      MAP_ORDER.forEach((mid, i) => draw(mid, Math.round(i * w3), Math.ceil(w3), 777 + i * 31));
      g.fillStyle = "rgba(40,10,90,.35)";
      g.fillRect(0, 0, W, H);
      g.fillStyle = "#1a1020";
      for (let i = 1; i < 3; i++) g.fillRect(Math.round(i * w3) - 1, 0, 3, H);
    } else draw(id, 0, W, 4242 + MAP_ORDER.indexOf(id) * 97);
  } catch (e) {
    console.warn("preview", e);
  }
  return (previews[id] = c.toDataURL());
}
/** the play button reflects both the selected girl and the selected mode */
function updatePlay(s, cid) {
  const m = load(), pb = q(".play-btn", s);
  if (!pb) return;
  if (cid) s.dataset.cid = cid;
  const adv=s.tab==="adv", z=MAP_ORDER.indexOf(s.map), guide=!adv;
  const hero=s.tab==="daily"||m.chars.includes(s.dataset.cid||m.sel);
  const ok=adv ? (s.trial?m.story.high>=(z+1)*10:mapUnlocked(s.map)) : available(m,s.tab);
  const d=adv && !s.trial && s.map===playMode().map && loadRun();
  pb.disabled=!ok||(!hero&&!d);
  pb.classList.toggle("resume",!!d);
  q(".pt",pb).textContent=!ok?"未解锁":d?.retry?"首领再战":d?"继续冒险":!hero?"未解锁":s.tab==="daily"?"每日梦境":s.tab==="world"?"进入大陆":s.trial?(trialProgress(m,s.map)===10?"选择关卡":"试炼 "+nextTrial(m,s.map)+"/10"):m.story.high>=(z+1)*10?"选择关卡":m.story.high?"继续冒险":"开始冒险";
  const pk=q(".pact-chip",s);
  pk.hidden=!(guide||available(m,"trial"));
  pk.style.display=pk.hidden?"none":"";
  pk.classList.toggle("guide",guide);
  pk.classList.toggle("on",s.trial);
  pk.title=guide?(s.tab==="world"?"梦境大陆说明":"每日梦境说明"):"噩梦契约";
  pk.setAttribute("aria-label",pk.title);
  pk.innerHTML=guide?'<span class="pc-ico outline" aria-hidden="true">?</span><span class="pc-t outline">说明</span>':'<span class="pc-t outline">噩梦</span>'+(s.trial?'<span class="pc-state outline">开启</span>':'');
}

// Same compact control language as the accepted Mini Game settings.
const settingsSVG={
  sound:'<svg viewBox="0 0 20 20" aria-hidden="true"><path fill="currentColor" d="M2 8H6L11 3V17L6 12H2Z"/><path fill="none" stroke="currentColor" stroke-width="1.8" stroke-linecap="round" d="M14 6Q18 10 14 14M17 4Q22 10 17 16"/></svg>',
  music:'<svg viewBox="0 0 20 20" aria-hidden="true"><path fill="none" stroke="currentColor" stroke-width="1.8" stroke-linecap="round" stroke-linejoin="round" d="M8 14V4L17 2V12M8 6L17 4"/><circle fill="currentColor" cx="5.4" cy="14" r="3"/><circle fill="currentColor" cx="14.4" cy="12" r="3"/></svg>',
  pen:'<svg viewBox="0 0 20 20" aria-hidden="true"><path d="M3.5 12.5L13.5 2.5L17.5 6.5L7.5 16.5L2.5 17.5Z" fill="currentColor"/></svg>'
};
function showSettings(lobby) {
  const m=load(),md=el("div","modal settings-md");
  md.innerHTML='<div class="panel set-p set-compact"><h2 class="outline">设置</h2><div class="set-g"></div></div>';
  const tg=(caption,key,apply)=>{
    const b=el('button','set-audio set-'+key);
    b.type='button';b.setAttribute('role','switch');b.setAttribute('aria-label',caption);
    b.innerHTML=settingsSVG[key]+'<span class="set-audio-label">'+caption+'</span><span class="set-toggle"><b></b><i></i></span>';
    const refresh=()=>{const on=!!m[key];b.classList.toggle('green',on);b.classList.toggle('gray',!on);b.setAttribute('aria-checked',String(on));q('.set-toggle b',b).textContent=on?'开启':'关闭';};
    b.onclick=e=>{e.stopPropagation();sfx('click');m[key]=!m[key];apply(m[key]);save();refresh();};
    refresh();return b;
  };
  const name=el('button','set-name','<span class="set-player"></span>'+settingsSVG.pen);
  name.type='button';name.title='修改名称';name.setAttribute('aria-label','修改名称');
  const refreshName=()=>{q('.set-player',name).textContent=load().name;};
  refreshName();name.onclick=()=>{sfx('click');showRename(lobby,refreshName);};
  const action=(label,skin,fn)=>{const b=el('button','set-action '+skin,label);b.type='button';b.onclick=e=>{e.stopPropagation();sfx('click');fn();};return b;};
  const tools=el('div','set-save'),version=el('div','muted set-v');
  tools.append(action('导出存档','blue',showSaveExport),action('导入存档','green',showSaveImport));
  q('.set-g',md).append(tg('音效','sound',setSound),tg('音乐','music',setMusic),name,action('游戏反馈','pink',showContact),tools,version);
  version.append(el("span","set-version-code",`版本 ${localVersion || "dev"}`));
  if(nativeInfo.version || window.Capacitor)version.append(el("span","set-version-native",[nativeInfo.version ? "安装包 " + nativeInfo.version : "",window.Capacitor ? "启动时自动增量更新" : ""].filter(Boolean).join(" · ")));
  md.onclick=e=>{if(e.target===md)md.remove();};
  uiRoot().appendChild(md);
}

/** rename: the first change is free, every later one costs RENAME_COST 晶石 */
export const RENAME_COST = 500, NAME_MAX = PLAYER_NAME_MAX;
export function showRename(lobby,onChange) {
  const m = load(), free = !m.renamed;
  const md = el("div", "modal");
  md.innerHTML = `<div class="panel rn-p"><h2 class="outline">修改名称</h2>
    <input class="rn-in" maxlength="${NAME_MAX * 2}" autocomplete="off" spellcheck="false">
    <div class="rn-cost o1"></div><div class="rn-err"></div>
    <div class="row rn-acts"></div></div>`;
  const inp = q(".rn-in", md), err = q(".rn-err", md), cost = q(".rn-cost", md), acts = q(".rn-acts", md);
  inp.value = m.name;
  cost.innerHTML = free ? `首次改名<b class="rn-free">免费</b>` : `本次改名消耗 <i class="cur gem"></i>${RENAME_COST}（当前 ${m.tokens}）`;
  const check = () => {
    const v = inp.value.trim(), n = [...v].length;
    if (!n) return "名字不能为空";
    if (n > NAME_MAX) return `最多 ${NAME_MAX} 个字`;
    if (/[<>&"'`\\]/.test(v)) return "不能包含 < > & 引号 反斜杠";
    if (v === m.name) return "和现在的名字一样";
    if (!free && m.tokens < RENAME_COST) return `晶石不足：需要 ${RENAME_COST}`;
    return "";
  };
  const ok = btn("确认", "", () => {
    const e = check();
    if (e) return (err.textContent = e), sfx("click");
    if (!free) m.tokens -= RENAME_COST;
    m.name = inp.value.trim();
    m.renamed = (m.renamed || 0) + 1;
    save();
    sfx("card");
    md.remove();
    toast(free ? `已改名为「${m.name}」` : `已改名为「${m.name}」，消耗 ${RENAME_COST} 晶石`);
    if (lobby) {
      const t = q(".tok", lobby);
      if (t) t.textContent = m.tokens;
    }
    onChange?.();
  });
  const refresh = () => {
    const e = check();
    err.textContent = inp.value.trim() === m.name ? "" : e;
    ok.classList.toggle("gray", !!e);
  };
  inp.oninput = refresh;
  inp.onkeydown = (e) => e.key === "Enter" && ok.click();
  acts.append(btn("取消", "gray", () => md.remove()), ok);
  refresh();
  md.onclick = (e) => e.target === md && md.remove();
  uiRoot().appendChild(md);
  setTimeout(() => (inp.focus(), inp.select()), 50);
}

/** the author's contact details (tap a line to copy it) */
const CONTACT = [["Email", "1974379701@qq.com"], ["微信", "WZin9921"], ["QQ 群", "235616385"]];
function showContact() {
  const md = el("div", "modal");
  md.innerHTML = `<div class="panel ct-p"><h2 class="outline">游戏反馈</h2>${CONTACT.map(([k, v]) => `<button class="ct-row" data-v="${v}"><span class="o1">${k}</span><b>${v}</b><small>点击复制</small></button>`).join("")}<div class="muted ct-tip">有建议或发现 bug，欢迎联系～</div></div>`;
  md.querySelectorAll(".ct-row").forEach((b) => (b.onclick = async () => {
    const v = b.dataset.v;
    let ok = false;
    try {
      await navigator.clipboard.writeText(v);
      ok = true;
    } catch {}
    toast(ok ? `已复制：${v}` : v);
  }));
  md.onclick = (e) => e.target === md && md.remove();
  md.classList.add("bg-close");
  uiRoot().appendChild(md);
}

// ------------------------------------------------------------------ gacha
/** tap any currency pill → what it is and where it comes from (same card as in the mine) */
export function wireCurrency(root) {
  root.querySelectorAll("[data-cur]").forEach((b) => (b.onclick = () => import("./mineui.js").then((M) => M.showCurInfo(b.dataset.cur))));
}
const FEATURED = ["t_chain", "t_rag", "t_moe", "t_revive", "u_links"]; // the three new SSRs first
const shortName = (n) => n.replace(/^卡牌·/, "");
const lvText = (it, lv) => (lv ? (it.max > 1 ? `Lv${lv}/${it.max}` : "已拥有") : "未拥有");
/** vertical mini card (banner, pool preview, exchange list): rarity tag, icon, short name, one status line */
function vcard(it, o = {}) {
  return `<div class="vc ${it.r}${o.dim ? " no" : ""}${o.cls ? " " + o.cls : ""}" data-id="${it.id}"><span class="vc-r">${it.r}</span>${o.tag ? `<i class="vc-tag">${o.tag}</i>` : ""}<span class="vc-i">${ICON(it, 2)}</span><b class="vc-n${shortName(it.name).length >= 6 ? " ln" : ""}">${shortName(it.name)}</b>${o.sub ? `<small class="vc-s">${o.sub}</small>` : ""}${o.rate ? `<em class="vc-p">${o.rate}</em>` : ""}</div>`;
}
const ICON = (it, s = 3) => `<img class="pxi" src="${iconURL(it.id, s)}" alt="">`;
const CAP_COLORS = ["#ffd84a", "#5fb4ff", "#c27bff", "#5dff7a", "#ff7cc8", "#ff8a5a"];

function stashFraction(n) {
  // ticks at the exchange's prices: 5 (HUR 宠物蛋), 20 (梦境收藏家), 50 (积攒之王)
  return n<=5?n/5*.3:n<=20?.3+(n-5)/15*.25:Math.min(1,.55+(n-20)/30*.45);
}
function stashBarContent(n, animated=false) {
  return `<div class="sb-h outline">积攒</div><div class="sb-tube"><i class="sb-fill" style="height:${stashFraction(n)*100}%"></i>
</div><div class="sb-n outline">${animated?`<span class="sp-old">${n}<small>/∞</small></span><span class="sp-next">${n+1}<small>/∞</small></span>`:`${n}<small>/∞</small>`}</div>`;
}
function stashPreview(n) {
  return `<div class="sc sc-stash-preview" style="--stash-before:${stashFraction(n)*100}%;--stash-after:${stashFraction(n+1)*100}%">
    <div class="sp-side"><div class="sp-caption o1">当前</div><div class="stashbar sp-before" aria-label="当前积攒点 ${n}">${stashBarContent(n)}</div></div>
    <div class="sp-count o1"><div>${n} → <b>${n+1}</b></div><small>积攒点 +1</small></div>
    <div class="sp-side"><div class="sp-caption o1">增加后</div><div class="stashbar sp-after" aria-label="积攒点 ${n} 增加至 ${n+1}">${stashBarContent(n,true)}</div></div></div>`;
}

let pullBusy = false, latestPull = () => {};
export function showGacha() {
  if(!available(load(),"gacha"))return toast(condition("gacha"));
  clear();
  playMusic("lobby");
  const root = uiRoot();
  const m = load();
  if(!m.story.legacy&&!m.story.tips.pull&&!m.stats.pulls){
    m.story.tips.pull=true;save();
    setTimeout(()=>{if(s.isConnected)toast("点单抽获得天赋 · 通用天赋自动生效，SSR 可在天赋页装配",4200);},350);
  }
  capsuleBeamProfile();
  const s = el("div", "screen gacha2");
  s.innerHTML = `<div class="sparkles"></div>
  <div class="topbar"><button class="btn gray small back-btn">◀ 返回</button><div class="logo outline">扭蛋机<span>算力扭蛋</span></div><div class="spacer"></div><button class="pill o1 curpill" data-cur="gem"><i class="cur gem"></i><span class="tok">${m.tokens}</span></button></div>
  <div class="gm">
    <div class="gm-dome"><div class="gm-shine"></div></div>
    <div class="gm-neck"></div>
    <div class="gm-base"><div class="gm-slot"></div><div class="gm-crank"><i></i></div><div class="gm-chute"></div></div>
  </div>
  <div class="gp">
    <div class="gp-banner"><div class="gp-head"><div class="gp-title outline">常驻扭蛋</div><button class="gp-poolbtn o1"><img src="${iconURL("pool", 2)}" alt=""><span>卡池预览</span></button></div><div class="gp-feat"></div><div class="gp-tip o1">点击卡片预览效果</div></div>
    <div class="gp-pity o1"></div>
    <div class="gp-btns"></div>
  </div>`;
  root.appendChild(s);
  q(".back-btn", s).onclick = () => (sfx("click"), showLobby());
  wireCurrency(s);
  // capsules inside the dome: a little physics loop (gravity, ball-ball and ball-dome collisions, air puffs from below)
  const dome = q(".gm-dome", s);
  dome.classList.add("phys");
  capsulePhysics(dome, q(".gm", s));
  // glass highlights on top of the capsules: a tapered crescent along the upper-left rim with a short dash after it,
  // a thin inner reflection and a faint rim light on the lower right (cartoon glass, no blurry blob)
  const cres = (r, a0, a1, w) => {
    const out = [], inn = [];
    for (let i = 0; i <= 24; i++) {
      const t = i / 24, a = ((a0 + (a1 - a0) * t) * Math.PI) / 180, h = (w / 2) * Math.sin(Math.PI * t) ** 0.6;
      out.push([50 + (r + h) * Math.cos(a), 50 + (r + h) * Math.sin(a)]);
      inn.unshift([50 + (r - h) * Math.cos(a), 50 + (r - h) * Math.sin(a)]);
    }
    return "M" + [...out, ...inn].map(([x, y]) => x.toFixed(2) + " " + y.toFixed(2)).join(" L") + " Z";
  };
  // feathered: every highlight is blurred so its edges melt into the glass (no hard cut-out shapes)
  dome.insertAdjacentHTML("beforeend", `<svg class="gm-gloss" viewBox="0 0 100 100" aria-hidden="true">
    <defs>
      <filter id="glsB" x="-20%" y="-20%" width="140%" height="140%"><feGaussianBlur stdDeviation="1.6"/></filter>
      <filter id="glsS" x="-20%" y="-20%" width="140%" height="140%"><feGaussianBlur stdDeviation="0.7"/></filter>
      <radialGradient id="glsG" cx="30%" cy="26%" r="34%"><stop offset="0" stop-color="#fff" stop-opacity=".26"/><stop offset="1" stop-color="#fff" stop-opacity="0"/></radialGradient>
    </defs>
    <circle cx="50" cy="50" r="49" fill="url(#glsG)"/>
    <path d="${cres(40, 190, 258, 9)}" fill="#fff" fill-opacity=".55" filter="url(#glsB)"/>
    <path d="${cres(40.5, 198, 250, 4.2)}" fill="#fff" fill-opacity=".6" filter="url(#glsS)"/>
    <path d="${cres(40.5, 262, 274, 4)}" fill="#fff" fill-opacity=".55" filter="url(#glsS)"/>
    <path d="${cres(33.5, 204, 238, 3)}" fill="#fff" fill-opacity=".28" filter="url(#glsB)"/>
    <path d="${cres(44, 14, 66, 3.2)}" fill="#fff" fill-opacity=".3" filter="url(#glsB)"/>
  </svg>`);
  // featured SSR items
  const feat = q(".gp-feat", s);
  for (const id of FEATURED) {
    const it = GACHA.pool.find((p) => p.id === id);
    const lv = m.talents[id] || 0;
    feat.insertAdjacentHTML("beforeend", vcard(it, { sub: lvText(it, lv), cls: "feat" }));
    feat.lastElementChild.onclick = () => (sfx("card"), showItemPreview(it));
  }
  q(".gp-poolbtn", s).onclick = () => (sfx("click"), showPool());
  // 兑换卡 from 梦境工坊: pick any SSR that isn't maxed
  // SSR 兑换卡: always shown (×0 when used up), next to 卡池预览
  const exc = mineState().cards || 0;
  {
    const eb = el("button", "gp-poolbtn gp-exbtn o1", `<img src="${iconURL("cardgold", 2)}" alt=""><span><i class="lbl">兑换卡 </i>×${exc}</span>`);
    eb.onclick = () => (sfx("click"), showExchange(() => showGacha()));
    q(".gp-head", s).insertBefore(eb, q(".gp-poolbtn", s));
  }
  // 积攒条: always shown; once every SSR is maxed, SSR pulls fill it (ticks at 5 / 20 / 50; past 50 only the number grows)
  {
    const n = m.stash || 0;
    const sb = el("button", "stashbar", stashBarContent(n));
    sb.onclick = () => (sfx("click"), showStash());
    s.appendChild(sb);
    s.classList.add("has-stash");
  }
  const pity = q(".gp-pity", s);
  pity.innerHTML = `<div class="pb"><span class="pb-label"><span>SSR</span><span>保底</span></span><div class="st"><i style="width:${(m.pity / GACHA.pity) * 100}%;background:linear-gradient(90deg,#ffe36a,#ff9a2e)"></i></div><span>${m.pity}/${GACHA.pity}</span></div>
    <div class="pb"><span class="pb-label"><span>SR</span><span>保底</span></span><div class="st"><i style="width:${Math.min(10, m.pity10) * 10}%;background:linear-gradient(90deg,#e0b0ff,#a060ff)"></i></div><span>${Math.min(10, m.pity10)}/10</span></div>
    <div class="rates">概率 <b style="color:#ffd84a">SSR 3%</b> · <b style="color:#d6a8ff">SR 14%</b> · <b style="color:#8ac8ff">R 33%</b> · N&nbsp;50%<span class="rf"><span class="rf-sep"> ｜ </span>满级的重复天赋返还晶石</span></div>`;
  const b = q(".gp-btns", s);
  const b1 = btn(`<span>单抽</span><small>${GACHA.cost1}<i class="cur gem"></i></small>`, "blue pull-btn", () => doPull(1));
  const b10 = btn(`<span>十连</span><small>${GACHA.cost10}<i class="cur gem"></i></small>`, "pink pull-btn", () => doPull(10));
  if (m.tokens < GACHA.cost1) b1.classList.add("poor");
  if (m.tokens < GACHA.cost10) b10.classList.add("poor");
  b.append(b1, b10);

  // one pull at a time: taps while a pull (crank, reveal, summary) is running are ignored, so a quick double tap
  // or a tap on 十连 right after 收下 can never draw twice; 再来十连 runs the next pull itself under the same lock
  async function doPull(n, chained = false) {
    if (pullBusy && !chained) return;
    const cost = n === 1 ? GACHA.cost1 : GACHA.cost10;
    if (m.tokens < cost) return (pullBusy = false), toast("晶石不足：去地牢里赚吧！");
    pullBusy = true;
    let again = 0;
    try {
      m.tokens -= cost;
      const res = [];
      for (let i = 0; i < n; i++) res.push(pull());
      save();
      const unl = checkUnlocks();
      again = await pullSequence(s, res);
      showGacha();
      if (unl.length) showUnlock(unl[0]);
    } finally {
      if (!again) setTimeout(() => (pullBusy = false), 250); // a beat so the tap that closed the summary can't pull
    }
    if (again) setTimeout(() => latestPull(again, true), 60);
  }
  latestPull = doPull;
}

// ------------------------------------------------------------------ pool preview + item effect preview
/** exact per-item odds of a single pull (pity aside): rarity rate split evenly inside the rarity */
export function itemRate(it) {
  const n = GACHA.pool.filter((p) => p.r === it.r).length;
  return GACHA.rates[it.r] / n;
}
const pct = (x) => (x * 100 >= 1 ? (x * 100).toFixed(1).replace(/\.0$/, "") : (x * 100).toFixed(2)) + "%";

function showPool() {
  const m = load();
  const md = el("div", "modal pool-modal bg-close");
  const groups = ["SSR", "SR", "R", "N"].map((r) => {
    const items = GACHA.pool.filter((p) => p.r === r);
    return `<div class="pl-g"><div class="pl-gh o1"><span class="pl-r ${r}">${r}</span>品质总概率 <b>${pct(GACHA.rates[r])}</b><small>· 每张 ${pct(GACHA.rates[r] / items.length)}</small></div>
      <div class="vgrid">${items.map((it) => { const lv = m.talents[it.id] || 0; return vcard(it, { dim: !lv, sub: lv ? lvText(it, lv) : it.max > 1 ? `上限 Lv${it.max}` : "未拥有", rate: pct(itemRate(it)) }); }).join("")}</div></div>`;
  }).join("");
  md.innerHTML = `<div class="panel pool-panel"><div class="pl-head"><h2 class="outline">卡池预览</h2></div>
    <div class="pl-rule o1">单抽 ${GACHA.cost1}<i class="cur gem"></i> · 十连 ${GACHA.cost10}<i class="cur gem"></i> 必出 SR 及以上 · ${GACHA.pity} 抽内必出 SSR · 满级重复返还晶石（N ${GACHA.refund.N} / R ${GACHA.refund.R} / SR ${GACHA.refund.SR} / SSR ${GACHA.refund.SSR}）</div>
    <div class="pl-list">${groups}</div></div>`;
  uiRoot().appendChild(md);
  const close = () => md.remove();
  md.onclick = (e) => e.target === md && close();
  md.querySelectorAll(".vc").forEach((d) => (d.onclick = () => (sfx("card"), showItemPreview(GACHA.pool.find((p) => p.id === d.dataset.id)))));
}

/** SSR 兑换卡 (bought in 梦境工坊 with 星砂): same card grid as the pool; tap → effect preview with the 兑换 button */
export function showExchange(after) {
  if(!available(load(),"gacha"))return toast(condition("gacha"));
  const m = load(), ms = mineState();
  const stash={...STASH_ITEM,desc:"消耗1张兑换卡，获得1积攒点；可兑换角色、宠物道具和称号。",exchangeStash:true};
  const list = [...GACHA.pool.filter((it) => it.r === "SSR"),stash];
  const md = el("div", "modal pool-modal ex-modal");
  const full = it => !it.exchangeStash && (m.talents[it.id] || 0) >= it.max;
  const fit = () => {
    if(!md.isConnected)return;
    const panel=q('.pool-panel',md),featured=document.querySelector('.gacha2 .gp-feat .vc');
    // Measure the original compact panel before increasing only its internal rows.
    md.style.removeProperty('--exchange-card-height');panel.style.height='';
    const height=getComputedStyle(panel).height;
    panel.style.height=height;
    if(featured)md.style.setProperty('--exchange-card-height',getComputedStyle(featured).height);
  };
  const draw = () => {
    const ordered=[...list].sort((a,b)=>Number(full(a))-Number(full(b)));
    md.innerHTML = `<div class="panel pool-panel"><div class="pl-head"><img class="ex-face" src="${iconURL("cardgold", 3)}" alt=""><h2 class="outline">兑换卡 ×${ms.cards}</h2><button class="btn gray small x-btn">×</button></div>
      <div class="pl-rule o1">每张兑换卡可换1级未满级SSR，或1积攒点 · 点卡片查看并兑换</div>
      <div class="pl-list"><div class="vgrid">${ordered.map((it) => { if(it.exchangeStash)return vcard(it,{sub:`持有 ${m.stash||0} 点`,tag:"+1"});const lv = m.talents[it.id] || 0, done = full(it); return vcard(it, { dim: done, tag: done ? "已满级" : "", sub: lv ? `Lv${lv}/${it.max}` : "未拥有" }); }).join("")}</div></div></div>`;
    q(".x-btn", md).onclick = close;
    md.querySelectorAll(".vc").forEach((d) => (d.onclick = () => {
      const it = list.find((p) => p.id === d.dataset.id), lv=m.talents[it.id]||0,full=!it.exchangeStash&&lv>=it.max;
      sfx("card");
      showItemPreview(it,{exchange:true,label:full?"已满级":ms.cards?`兑换${it.exchangeStash?"积攒点 +1":it.max>1?" → Lv"+(lv+1):""}（兑换卡 ×${ms.cards}）`:"没有兑换卡",off:full||!ms.cards,fn:()=>{
        const r=redeemExchangeCard(it.id);if(!r.ok){toast(r.reason);draw();return;}
        sfx("ssr");toast(`兑换成功：${r.name}${r.level&&it.max>1?" Lv"+r.level:""}`,2400);draw();
      }});
    }));
    fit();
  };
  let resize,removal;
  const cleanup=()=>{resize?.disconnect();removal?.disconnect();};
  const close = () => (cleanup(),md.remove(), after && after());
  md.addEventListener("click", (e) => e.target === md && close());
  draw();
  uiRoot().appendChild(md);
  fit();
  resize=new ResizeObserver(fit);resize.observe(uiRoot());
  const featured=document.querySelector('.gacha2 .gp-feat .vc');if(featured)resize.observe(featured);
  removal=new MutationObserver(()=>{if(!md.isConnected)cleanup();});removal.observe(uiRoot(),{childList:true});
}

/** a little looping stage that demonstrates what the item does */
function previewScene(it) {
  const m = load();
  if(it.exchangeStash)return stashPreview(m.stash||0);
  const me = CHARS[m.sel] ? m.sel : "deepseek";
  const mate = me === "gpt" ? "deepseek" : "gpt";
  const hero = (id, cls = "") => `<img class="sc-hero ${cls}" src="assets/hero_${id}.png" alt="">`;
  const ic = (name, cls = "") => `<img class="sc-ic ${cls}" src="${iconURL(name, 3)}" alt="">`;
  switch (it.id) {
    case "t_revive":
      return `<div class="sc sc-revive"><div class="sc-hp"><i></i></div>${hero(me)}<i class="sc-ring"></i><i class="sc-ring b"></i><div class="sc-pop outline">满血复活！</div><div class="sc-cap o1">倒下的瞬间 → 读取断点 → 满血站起（每局 1 次）</div></div>`;
    case "t_startcard":
      return `<div class="sc sc-deal">${["atk_up", "multishot", "crit"].map((c, i) => `<div class="sc-card" style="--i:${i}">${ic(c)}</div>`).join("")}<div class="sc-card gold" style="--i:3">${ic("cardgold")}<b class="outline">+1</b></div><div class="sc-cap o1">开局：额外多选 1 张技能卡（满级 +2）</div></div>`;
    case "u_links":
      return `<div class="sc sc-link"><div class="sc-who">${hero(me)}${ic(skillIcon(me, "skill"), "sk")}</div><div class="sc-beam"><i></i></div><div class="sc-who b">${hero(mate)}${ic(skillIcon(mate, "skill"), "sk")}</div><div class="sc-pop outline">联动！</div><div class="sc-cap o1">放小技能时，同时放出另一位角色的小技能（70% 效果）</div></div>`;
    case "u_echo":
      return `<div class="sc sc-echo">${ic(skillIcon(me, "skill"), "big")}${ic(skillIcon(me, "skill"), "big ghost")}<div class="sc-pop outline">×2</div><div class="sc-cap o1">小技能有 35% 概率自动再释放一次</div></div>`;
    case "u_second_ult":
      return `<div class="sc sc-ult"><div class="sc-meter">${ic(skillIcon(me, "ult"), "big")}<svg viewBox="0 0 40 40"><circle cx="20" cy="20" r="17"/></svg></div><div class="sc-pop outline">+40%</div><div class="sc-cap o1">放完大招，立刻返还 40% 充能</div></div>`;
    default:
      return `<div class="sc sc-basic">${ic(it.id, "big")}<div class="sc-cap o1">${it.desc}${it.max > 1 ? `（可叠加至 Lv${it.max}）` : ""}</div></div>`;
  }
}

function showItemPreview(it, act) {
  const m = load(), lv = m.talents[it.id] || 0;
  const md = el("div", "modal pv-modal");
  md.innerHTML = `<div class="pvm ${it.r}"><div class="pvm-card rc ${it.r}" style="--c:${RCOL[it.r]}"><div class="rc-front"><div class="rr o1">${it.r}</div><div class="ri">${ICON(it, 4)}</div><div class="rn">${it.name}</div><div class="rd">${it.desc}</div><div class="rl">${it.exchangeStash ? `持有 ${m.stash||0} 点` : lv ? (it.max > 1 ? `已拥有 Lv${lv}/${it.max}` : "已拥有") : "未拥有"}</div></div></div>
    <div class="pvm-r${it.r === "SSR" ? "" : " plain"}">${it.r === "SSR" ? `<div class="pvm-h outline">效果预览</div>${!it.exchangeStash&&hasLiveDemo(it) ? `<div class="sc sc-live"></div>` : previewScene(it)}` : `<div class="pvm-h outline">${it.name}</div><div class="pvm-desc o1">${it.desc}${it.max > 1 ? `<br><small>最高 Lv${it.max}，可叠加</small>` : ""}</div>`}${act?.exchange?"":`<div class="pvm-odds o1">单抽获得概率 <b>${pct(itemRate(it))}</b>${it.r === "SSR" ? ` · ${GACHA.pity} 抽保底必出 SSR` : ""}</div>`}${act ? `<button class="btn ${act.off ? "gray" : ""} pvm-act"><span>${act.label}</span></button>` : ""}<div class="pvm-close o1">点击其他地方关闭</div></div></div>`;
  uiRoot().appendChild(md);
  // live demo: the selected girl actually using the item in a small real fight
  const live = md.querySelector(".sc-live");
  if (live) mountItemDemo(live, it, CHARS[m.sel] ? m.sel : "deepseek");
  md.onclick = (e) => {
    if (act && e.target.closest(".pvm-act")) {
      if (act.off) return sfx("click");
      md.remove();
      return act.fn();
    }
    md.remove();
  };
}

const ORDER = ["N", "R", "SR", "SSR"];
const RCOL = { N: "#b8c4d6", R: "#5fb4ff", SR: "#c27bff", SSR: "#ffc93a" };
const sleep = (ms) => new Promise((r) => setTimeout(r, ms));

function particles(canvas) {
  const g = canvas.getContext("2d"), parts = [];
  let raf = 0, alive = true;
  const fit = () => {
    canvas.width = innerWidth;
    canvas.height = innerHeight;
  };
  fit();
  const tick = () => {
    raf = 0;
    if (!alive || !canvas.isConnected) return;
    g.clearRect(0, 0, canvas.width, canvas.height);
    for (let i = parts.length - 1; i >= 0; i--) {
      const p = parts[i];
      p.t += 1 / 60;
      p.x += p.vx;
      p.y += p.vy;
      p.vy += p.grav;
      p.vx *= 0.99;
      p.rot += p.vr;
      const a = Math.max(0, 1 - p.t / p.life);
      if (a <= 0) {
        parts.splice(i, 1);
        continue;
      }
      g.save();
      g.globalAlpha = a;
      g.translate(p.x, p.y);
      g.rotate(p.rot);
      g.fillStyle = p.c;
      if (p.kind === "spark") {
        g.globalCompositeOperation = "lighter";
        g.fillRect(-p.s, -p.s / 4, p.s * 2, p.s / 2);
      } else g.fillRect(-p.s / 2, -p.s / 3, p.s, p.s / 1.5);
      g.restore();
    }
    if (parts.length) raf = requestAnimationFrame(tick);
  };
  // An empty layer starts transparent and need not clear at all until a burst
  // exists. The final tick clears the last expired particles before sleeping.
  return {
    burst(x, y, n, cols, kind = "confetti", speed = 9) {
      for (let i = 0; i < n; i++) {
        const a = Math.random() * Math.PI * 2, v = (0.3 + Math.random()) * speed;
        parts.push({ x, y, vx: Math.cos(a) * v, vy: Math.sin(a) * v - (kind === "confetti" ? 4 : 0), grav: kind === "confetti" ? 0.18 : 0.02, rot: Math.random() * 6, vr: (Math.random() - 0.5) * 0.4, s: kind === "confetti" ? 7 + Math.random() * 7 : 10 + Math.random() * 16, c: cols[i % cols.length], t: 0, life: kind === "confetti" ? 2.6 : 0.9, kind });
      }
      if (alive && parts.length && !raf) raf = requestAnimationFrame(tick);
    },
    stop() {
      alive = false;
      cancelAnimationFrame(raf);
    },
  };
}

/**
 * Capsules floating inside the dome, computed live every frame (no loop, no gravity). Units: the dome's inner width = 1,
 * origin at its centre. Each capsule drifts slowly in a straight line; capsule-capsule and capsule-glass collisions are
 * elastic reflections. Every capsule turns at a steady 10°/s; a collision decides which way, from the sliding direction
 * at the contact (two touching disks rub each other the same way round, the glass rolls them). A soft speed regulator keeps every capsule drifting
 * at a calm pace so the motion neither dies out nor builds up. Turning the crank (.gm.crank) briefly speeds them up.
 */
function capsulePhysics(dome, machine) {
  const N = 18, r = 0.078, R = 0.5 - 0.012, m2 = 4 * r * r, lim = R - r;
  const CRUISE = 0.075, SPIN = (10 * Math.PI) / 180;
  // all capsules are drawn on one canvas: moving 18 DOM elements cost a style recalculation every frame
  const cv = el("canvas", "gm-caps");
  dome.appendChild(cv);
  const g = cv.getContext("2d");
  const balls = [];
  for (let i = 0; i < N; i++) {
    const col = CAP_COLORS[i % CAP_COLORS.length];
    // a free spot that overlaps nothing
    let x = 0, y = 0;
    for (let k = 0; k < 200; k++) {
      const a = Math.random() * Math.PI * 2, d = Math.sqrt(Math.random()) * lim;
      x = Math.cos(a) * d, y = Math.sin(a) * d;
      if (balls.every((o) => (o.x - x) ** 2 + (o.y - y) ** 2 > m2 * 1.05)) break;
    }
    const dir = Math.random() * Math.PI * 2, sp = CRUISE * (0.7 + Math.random() * 0.6);
    balls.push({ col, x, y, vx: Math.cos(dir) * sp, vy: Math.sin(dir) * sp, cruise: sp, a: Math.random() * Math.PI * 2, w: Math.random() < 0.5 ? SPIN : -SPIN });
  }
  dome.__balls = balls;
  let boost = 1, last = performance.now();
  const turn = (slide, w) => (Math.abs(slide) < 0.03 ? w : slide > 0 ? SPIN : -SPIN); // glancing touches keep the current direction
  const step = (dt) => {
    // cranking: everything speeds up for a moment, then eases back to the cruise speed
    boost += ((machine.classList.contains("crank") ? 4 : 1) - boost) * Math.min(1, dt * 3);
    for (const b of balls) {
      const sp = Math.hypot(b.vx, b.vy) || 1e-6, want = b.cruise * boost, k = 1 + ((want - sp) / sp) * Math.min(1, dt * 0.8);
      b.vx *= k;
      b.vy *= k;
      b.x += b.vx * dt;
      b.y += b.vy * dt;
      b.a += b.w * dt;
    }
    for (let i = 0; i < N; i++) for (let j = i + 1; j < N; j++) {
      const a = balls[i], b = balls[j], dx = b.x - a.x, dy = b.y - a.y, d2 = dx * dx + dy * dy;
      if (d2 >= m2 || d2 < 1e-12) continue;
      const d = Math.sqrt(d2), nx = dx / d, ny = dy / d, o = (2 * r - d) / 2;
      a.x -= nx * o, a.y -= ny * o, b.x += nx * o, b.y += ny * o;
      const vn = (b.vx - a.vx) * nx + (b.vy - a.vy) * ny;
      if (vn >= 0) continue;
      // equal masses, elastic: swap the normal components
      a.vx += vn * nx, a.vy += vn * ny, b.vx -= vn * nx, b.vy -= vn * ny;
      // sliding speed at the contact point (tangent), including the spins → equal and opposite spin kick
      const tx = -ny, ty = nx, slide = (b.vx - a.vx) * tx + (b.vy - a.vy) * ty;
      a.w = turn(slide, a.w);
      b.w = turn(slide, b.w);
    }
    for (const b of balls) {
      const d = Math.hypot(b.x, b.y);
      if (d <= lim) continue;
      const nx = b.x / d, ny = b.y / d;
      b.x = nx * lim, b.y = ny * lim;
      const vn = b.vx * nx + b.vy * ny;
      if (vn <= 0) continue;
      b.vx -= 2 * vn * nx, b.vy -= 2 * vn * ny; // mirror off the glass
      b.w = turn(b.vx * -ny + b.vy * nx, b.w); // rolls along the glass the way it is moving
    }
  };
  const ink = getComputedStyle(document.documentElement).getPropertyValue("--ink").trim() || "#1a1020";
  const draw = () => {
    const W = dome.clientWidth, dpr = Math.min(3, window.devicePixelRatio || 1), px = Math.round(W * dpr);
    if (cv.width !== px) (cv.width = cv.height = px), (cv.style.width = cv.style.height = W + "px");
    const s = W * dpr, lw = s * 3 / 178, rad = r * s;
    g.clearRect(0, 0, px, px);
    for (const b of balls) {
      g.save();
      g.translate((b.x + 0.5) * s, (b.y + 0.5) * s);
      g.rotate(b.a);
      g.beginPath();
      g.arc(0, 0, rad - lw / 2, 0, Math.PI * 2);
      g.fillStyle = "#fff";
      g.fill();
      g.beginPath();
      g.arc(0, 0, rad - lw / 2, Math.PI, Math.PI * 2);
      g.closePath();
      g.fillStyle = b.col;
      g.fill();
      g.beginPath();
      g.arc(0, 0, rad - lw / 2, 0, Math.PI * 2);
      g.lineWidth = lw;
      g.strokeStyle = ink;
      g.stroke();
      g.restore();
    }
  };
  const screen = dome.closest(".gacha2");
  const frame = (now) => {
    if (!dome.isConnected) return;
    requestAnimationFrame(frame);
    const dt = Math.min(0.05, (now - last) / 1000);
    last = now;
    // The full-screen pull overlay dims the machine behind it. Preserve the
    // existing backdrop image but stop invisible/unimportant motion after the
    // fade-in, and never accumulate elapsed time behind the result screen.
    const cover = screen?.__pullCover;
    if (document.hidden || (cover?.node.isConnected && now >= cover.at + 250)) return;
    step(dt / 2);
    step(dt / 2);
    draw();
  };
  requestAnimationFrame(frame);
}

// A single analytic beam profile, evaluated once on entering the machine.
// The two sides of the caustic have very different penumbras. Stretching and
// reflecting this density function lets Canvas 2D accumulate light cheaply.
let beamProfile;
function capsuleBeamProfile() {
  if (beamProfile) return beamProfile;
  const brush = document.createElement("canvas");
  brush.width = 192;
  brush.height = 96;
  const ctx = brush.getContext("2d");
  if (!ctx) return null;
  const pixels = ctx.createImageData(brush.width, brush.height);
  for (let x = 0; x < brush.width; x++) {
    const u = x / brush.width;
    const decay = Math.exp(-Math.pow(Math.abs(u - .31) * 2.88, 1.75));
    const envelope = decay * Math.min(1, u * 12, (1 - u) * 8);
    for (let y = 0; y < brush.height; y++) {
      const v = (y - 24) / (6 * (.62 + .8 * u));
      const cross = v < 0 ? Math.exp(-v*v*.44) : .65*Math.exp(-v*v/7) + .35*Math.exp(-v*v/38);
      const i = (y * brush.width + x) * 4;
      pixels.data[i] = pixels.data[i+1] = pixels.data[i+2] = 255;
      pixels.data[i+3] = Math.round(255 * envelope * cross);
    }
  }
  ctx.putImageData(pixels, 0, 0);
  beamProfile = brush;
  return brush;
}

function prepareCapsuleLight(canvas, overlay, colour) {
  const ctx = canvas.getContext("2d");
  if (!ctx) return;
  const beam = capsuleBeamProfile();
  if (!beam) return;
  const bloom = ctx.createRadialGradient(0, 0, 0, 0, 0, 1);
  bloom.addColorStop(0, "#fff");
  bloom.addColorStop(.45, "rgba(255,255,255,.64)");
  bloom.addColorStop(.7, "rgba(255,255,255,.24)");
  bloom.addColorStop(.84, colour + "14");
  bloom.addColorStop(1, "rgba(255,255,255,0)");
  ctx.fillStyle = bloom;
  ctx.globalCompositeOperation = "lighter";
  // Units measured in a 150-unit capsule. Each bounce travels at its own
  // angular speed; the bright transmitted lobe sweeps furthest under the lip.
  function ray(angle, length, width, power) {
    const a = angle * Math.PI / 180, c = Math.cos(a), s = Math.sin(a);
    ctx.setTransform(c, s, -s*width, c*width, 200, 115);
    ctx.globalAlpha = power;
    ctx.drawImage(beam, 0, -4, length, 16);
  }
  function glow(x, y, rx, ry, power) {
    ctx.setTransform(rx, 0, 0, ry, 200+x, 118+y);
    ctx.globalAlpha = power;
    ctx.fillRect(-1, -1, 2, 2);
  }
  function draw(t) {
    const rise = 1 - Math.exp(-40 * t*t);
    const dip = Math.exp(-220 * (t-.11)**2);
    const energy = .89 + .11*rise - .215*dip;
    ctx.setTransform(1, 0, 0, 1, 0, 0);
    ctx.clearRect(0, 0, canvas.width, canvas.height);
    ray(190.4 - 14*t, 193 + 6*rise, -2.33, energy);
    ray(5 - 15.1*t, 193, -2.15, .93*energy);
    ray(214 - 21*t, 129 + 40*t, -4.1, (.56+.41*t)*energy);
    ray(-21 - 28*t, 144 - 15*t, 3.6, .73*energy);
    ray(160 - 26*t, 161 - 30*t, 6.4, .55*energy);
    ray(31 - 21*t, 138 + 51*t, -4.6, (.74+.16*t)*energy);
    const refracted = 130 - 54*Math.pow(t, 1.25);
    ray(refracted, 115, -4.1, .81*energy);
    ray(refracted - 4, 113, 4.6, .52*energy);
    ray(79 - 38*t, 91, -4.5, (.39+.16*t)*energy);
    glow(64, -17-14*t, 70, 37, .34*energy);
    glow(-68, 24+12*t, 70, 28, (.32-.17*t)*energy);
    glow(5-10*t, 15, 84, 45, .89*energy);
    glow(44+8*t, 39-22*t, 43, 27, .36*energy);
    glow(-47+4*t, 22+12*t, 42, 29, .26*energy);
    glow(6*t-3, 23, 54, 33, (.41+.1*rise)*energy);
    // The two dark sectors are apertures in the transmitted light. Their
    // centres follow the moving peaks, exposing the bowl's own colour.
    ctx.globalCompositeOperation = "destination-out";
    glow(65, 10-15*t, 26, 12, .65);
    glow(-64, 6+17*t, 27, 14, .50);
    glow(54-10*t, 32+6*t, 21, 14, .10 + .08*t);
    glow(-42+5*t, 38+7*t, 17, 17, .09 - .04*t);
    ctx.globalCompositeOperation = "lighter";
  }
  // Prime the transparent canvas during entry, then follow elapsed time
  // (including missed frames) rather than advancing by a fixed angle per tick.
  draw(0);
  return () => {
    const start = performance.now();
    requestAnimationFrame(function paint(now) {
      if (!overlay.isConnected || overlay.classList.contains("skipping")) return;
      const t = Math.max(0, Math.min(1, (now - start - 40) / 960));
      draw(t);
      if (t < 1) requestAnimationFrame(paint);
    });
  };
}

/** crank → capsule drops and rolls to center → tap to open → cards fly out and flip → summary */
function pullSequence(screen, res) {
  return new Promise(async (resolve) => {
    const best = res.reduce((b, r) => (ORDER.indexOf(r.r) > ORDER.indexOf(b) ? r.r : b), "N");
    let skip = false;
    const machine = q(".gm", screen);
    // 1. crank and rattle
    machine.classList.add("crank");
    sfx("gacha");
    // iconURL caches a synchronous PNG encode. Spread cold misses over the
    // crank so the first ten-pull doesn't encode all ten at the card cut.
    let nextIcon = 0;
    requestAnimationFrame(function warmIcon() {
      if (!machine.classList.contains("crank") || !machine.isConnected) return;
      iconURL(res[nextIcon++].item.id, 4);
      if (nextIcon < res.length) requestAnimationFrame(warmIcon);
    });
    await sleep(750);
    machine.classList.remove("crank");
    // overlay
    const ov = el("div", "pull-ov cap-phase");
    ov.innerHTML = `<canvas class="pv-fx"></canvas><div class="pv-rays"></div><div class="pv-stage"><div class="pv-cap capsule-a"><svg class="cap-a-art" viewBox="-140 -100 280 200" aria-hidden="true"><defs>
<linearGradient id="capA-edge" x2="0" y2="100%"><stop offset=".76" stop-color="var(--cap-ink)"/><stop offset="1" stop-color="var(--cap-low)"/></linearGradient>
<linearGradient id="capA-shell" x1="0" y1="0" x2="0" y2="100%"><stop stop-color="var(--cap-pale)"/><stop offset=".35" stop-color="var(--cap-hi)"/><stop offset="1" stop-color="var(--c)"/></linearGradient>
<linearGradient id="capA-bowl" x1="0" y1="0" x2="0" y2="100%"><stop stop-color="var(--cap-low)"/><stop offset=".36" stop-color="var(--c)"/><stop offset="1" stop-color="var(--c)"/></linearGradient>
<radialGradient id="capA-rim"><stop stop-color="var(--cap-low)"/><stop offset=".7" stop-color="var(--cap-low)"/><stop offset="1" stop-color="var(--cap-hi)" stop-opacity=".14"/></radialGradient>
<radialGradient id="capA-aura"><stop stop-color="#fff" stop-opacity=".96"/><stop offset=".20" stop-color="var(--cap-pale)" stop-opacity=".82"/><stop offset=".58" stop-color="var(--c)" stop-opacity=".22"/><stop offset="1" stop-color="var(--c)" stop-opacity="0"/></radialGradient>
</defs><ellipse class="cap-a-backlight" rx="96" ry="84" fill="url(#capA-aura)"/>
<g class="cap-a-bottom">
<path d="M-50 0 Q0-12 50 0 C48 30 29 50 0 50S-48 30-50 0Z" fill="url(#capA-bowl)" stroke="var(--cap-ink)" stroke-width="3.8" stroke-linejoin="round"/>
<path d="M-46 4 Q0 20 46 4 C43 16 30 22 0 22S-43 16-46 4" fill="var(--cap-low)" opacity=".62"/>
<path d="M-43 13 C-39 34-19 45 0 46S33 36 42 17" fill="none" stroke="var(--cap-hi)" stroke-opacity=".55" stroke-width="4" stroke-linecap="round"/>
<path d="M15 43 C12 31 21 24 30 27 Q37 29 35 35 Q27 43 15 45" fill="var(--cap-hi)" opacity=".57"/>
<ellipse class="cap-a-rim" rx="49" ry="10" fill="url(#capA-rim)"/>
</g>
</svg>
<canvas class="cap-a-light" width="400" height="240" aria-hidden="true"></canvas>
<svg class="cap-a-art cap-a-lid" viewBox="-140 -100 280 200" aria-hidden="true">
<path d="M-50 0 C-48-30-27-51 0-51S48-30 50 0 Q0 22-50 0Z" fill="url(#capA-shell)" stroke="url(#capA-edge)" stroke-width="4" stroke-linejoin="round"/>
<path d="M-45-1 C-42-28-22-45 0-45S42-28 45-1 Q0 18-45-1Z" fill="var(--cap-hi)" stroke="#fff" stroke-width="3" stroke-linejoin="round"/>
<path d="M-35 2 C-32-24-18-36 0-36S32-24 35 2 Q0 13-35 2Z" fill="var(--c)" opacity=".33"/>
<path d="M-26 6 C-25-12-14-21 0-21S25-12 26 6 Q0 12-26 6Z" fill="var(--cap-low)"/>
<ellipse cx="-18" cy="-28" rx="9.3" ry="6.6" transform="rotate(-28 -18 -28)" fill="#fff" fill-opacity=".98"/>
<ellipse cx="-30" cy="-16" rx="4" ry="3.8" fill="#fff" fill-opacity=".95"/>
<path d="M-45-1 Q0 18 45-1" fill="none" stroke="#fff" stroke-width="2.8" stroke-linecap="round"/>
</svg></div><div class="pv-hint outline">点击打开</div></div><div class="pv-result"><div class="pv-cards"></div><div class="pv-foot"></div></div><button class="btn gray small pv-skip">跳过 ▶▶</button>`;
    uiRoot().appendChild(ov);
    screen.__pullCover = { node: ov, at: performance.now() };
    const fx = particles(q(".pv-fx", ov));
    const cap = q(".pv-cap", ov), rays = q(".pv-rays", ov);
    // the capsule shows the best rarity of the pull right away (no colour switch later)
    const shown = best;
    const openLight = prepareCapsuleLight(q(".cap-a-light", cap), ov, RCOL[shown]);
    cap.style.setProperty("--c", shown === "SR" ? "#8e7ce6" : RCOL[shown]);
    rays.style.setProperty("--c", RCOL[shown]);
    ov.classList.add("r-" + shown);
    q(".pv-skip", ov).onclick = (e) => {
      e.stopPropagation();
      skip = true;
      ov.classList.add("skipping");
    };
    setTimeout(() => sfx("coin"), 420);
    setTimeout(() => sfx("coin"), 700);
    await sleep(skip ? 0 : 950);
    cap.classList.add("landed"); // stays centred from now on (no replay of the entry animation)
    // 2. wait for the tap (or skip)
    ov.classList.add("ready");
    if (!skip)
      await new Promise((r) => {
        const go = () => {clearInterval(t);ov.removeEventListener("click", go);r();};
        ov.addEventListener("click", go);
        const t = setInterval(() => skip && go(), 100);
      });
    ov.classList.remove("ready");
    // 3. Local seam light begins while closed. The upper shell lifts and
    // gently settles while the lower shell remains stationary. One second
    // from tap to reward-card transition, regardless of rarity.
    cap.classList.add("open");
    if (!skip) openLight?.();
    if (!skip && best === "SSR") sfx("ssr");
    if (!skip) sfx("pickup");
    await sleep(skip ? 0 : 1000);
    q(".pv-stage", ov).classList.add("gone");
    ov.classList.remove("cap-phase");
    // 4. cards
    const wrap = q(".pv-cards", ov);
    wrap.classList.toggle("ten", res.length > 1);
    const cards = res.map((r, i) => {
      const it = r.item;
      const d = el("div", "rc " + r.r);
      d.style.setProperty("--c", RCOL[r.r]);
      d.style.setProperty("--i", i);
      d.innerHTML = `<div class="rc-in"><div class="rc-back"><span>?</span></div><div class="rc-front"><div class="rr o1">${r.r}</div><div class="ri">${ICON(it, 4)}</div><div class="rn">${it.name}</div><div class="rd">${it.desc}</div><div class="rl">${r.stash ? "积攒 " + r.lv + " / ∞" : r.dup ? "已满级 · 返还 " + r.refund + '<i class="cur gem"></i>' : it.max > 1 ? "Lv " + r.lv + " / " + it.max : "新获得！"}</div></div></div>`;
      wrap.appendChild(d);
      return d;
    });
    // Reserve the actual summary layout before cards animate.
    const foot = q(".pv-foot", ov);
    const m = load();
    const refund = res.reduce((a, r) => a + r.refund, 0);
    foot.innerHTML = `<div class="o1 pv-sum">${res.length} 抽 · 最高 <b style="color:${RCOL[best]}">${best}</b>${refund ? ` · 返还 ${refund}<i class="cur gem"></i>` : ""} · 剩余 ${m.tokens}<i class="cur gem"></i></div>`;
    const again = btn(res.length > 1 ? `再来十连 ${GACHA.cost10}<i class="cur gem"></i>` : `再来一抽 ${GACHA.cost1}<i class="cur gem"></i>`, "pink", () => finish(res.length));
    const ok = btn("收下", "", () => finish(0));
    foot.append(ok, again);
    await sleep(skip ? 0 : 450 + res.length * 40);
    // flip: commons quick, rares slow with a burst
    for (let i = 0; i < cards.length; i++) {
      const r = res[i], d = cards[i];
      d.classList.add("flip");
      if (!skip) {
        if (r.r === "SSR") {
          sfx("ssr");
          await sleep(700);
        } else if (r.r === "SR") {
          sfx("card");
          await sleep(380);
        } else {
          sfx("click");
          await sleep(120);
        }
      }
    }
    // 5. Show the reserved summary without moving the cards.
    q(".pv-skip", ov).remove();
    foot.classList.add("show");
    let done = false;
    function finish(again) {
      if (done) return; // a second tap on 收下 / 再来 does nothing
      done = true;
      fx.stop();
      ov.remove();
      resolve(again);
    }
  });
}

/** UR exchanges a young pet; HUR content is reserved and cannot be redeemed. */
const ssrOwned = () => {
  const m = load(), list = GACHA.pool.filter((it) => it.r === "SSR");
  return `${list.filter((it) => (m.talents[it.id] || 0) >= it.max).length} / ${list.length}`;
};
// 主页通知条的小知识：[一句话, 跳转按钮文字, 跳转]
export const TIPS = [
  ["矿场撤离能挖到宠物蛋", "去矿场", () => import("./mineui.js").then((M) => M.showMineHub())],
  ["梦境藏品提供永久加成", "看藏品", () => import("./codex.js").then((C) => (C.showCodex(), document.querySelector(".cdx-md .cdx-tab:last-child")?.click()))],
  ["积攒点可换 HUR 宠物蛋", "去兑换", () => available(load(),"gacha") ? (showGacha(), showStash()) : toast(condition("gacha"))],
  ["同品质融合有机会升品", "去仓库", () => showPets(() => showLobby())],
  ["两只异色融合必出异色", "去仓库", () => showPets(() => showLobby())],
  ["孵化越多流彩概率越高", "去仓库", () => showPets(() => showLobby())],
  ["宠物图鉴收集有奖励", "去仓库", () => showPets(() => showLobby())],
  ["高品质宠物放生经验多", "去仓库", () => showPets(() => showLobby())],
  ["传送门颜色代表房间类型", "看说明", () => showHelp()],
  ["矿场每日委托送星砂", "去矿场", () => import("./mineui.js").then((M) => M.showMineHub())],
];
// 积攒兑换：[what, rarity, name, one line, cost, egg kind]
const STASH_ROWS = [
  ["egg_ur", "UR", EGGS.ur.name, "孵化必出稀有或更高品质", EGGS.ur.cost, "ur"],
  ["egg_hur", "HUR", EGGS.hur.name, "孵化必出史诗或更高品质", EGGS.hur.cost, "hur"],
  ["item_ur", "UR", PET_ITEMS.ur.name, PET_ITEMS.ur.desc, PET_ITEMS.ur.cost, null],
  ["item_hur", "HUR", PET_ITEMS.hur.name, PET_ITEMS.hur.desc, PET_ITEMS.hur.cost, null],
];
// 积攒兑换 · the exchange-only titles, listed after the pet items
const STASH_TITLES = () => TITLE_ORDER.filter((id) => TITLES[id].stash).map((id) => [`title_${id}`, TITLE_RARITY[TITLES[id].r].name, TITLES[id].name, TITLES[id].fxText, TITLES[id].stash, null, id]);
function showStash() {
  if(!available(load(),"gacha"))return toast(condition("gacha"));
  const m = load(), n = m.stash || 0, own = titleState().own;
  const rows = [
    ["char_qwen", "角色", CHARS.qwen.name, CHARS.qwen.title + " · 永久解锁", UNLOCKS.qwen.need, null, null, "qwen"],
    ...(available(m,"eggs")?STASH_ROWS:[]), ...STASH_TITLES()
  ];
  const md = el("div", "modal stash-md");
  const ico = (kind, r, tid) => (kind ? `<canvas class="st-egg" data-k="${kind}"></canvas>` : tid ? `<span class="st-ttl">${titleHTML(tid)}</span>` : `<i class="st-ico ${r.toLowerCase()}"></i>`);
  md.innerHTML = `<div class="panel stash-p"><h2 class="outline">积攒兑换</h2>
    <div class="st-sub o1">${ssrDone() ? "SSR 收齐后每抽到 1 张 SSR 积攒 1 点" : `<b class="st-prog">SSR 收集 ${ssrOwned()}，收齐后开始积攒</b>`} · 当前 <b class="st-n">${n}</b> 点 · 兑换卡也可换 1 点</div>
    <div class="st-list">${rows.map(([what, r, name, desc, cost, kind, tid, cid]) => `<div class="st-it ${tid ? "ttl-row" : r.toLowerCase()}" data-w="${what}">${tid ? "" : `<div class="st-r o1">${r}</div>`}${cid ? `<img class="st-hero" src="assets/head_${cid}.png" alt="">` : ico(kind, r, tid)}<div class="st-tx"><b class="outline">${tid ? "" : name}</b><span>${desc}</span></div><button class="btn small st-go"><span>${tid && own[tid] ? "已拥有" : "兑换"}</span><small>积攒 ${cost}</small></button></div>`).join("")}</div></div>`;
  md.onclick = (e) => e.target === md && md.remove();
  md.querySelectorAll(".st-egg").forEach((c) => drawEgg(c, 0, c.dataset.k));
  const rowOf = (w) => rows.find((r) => r[0] === w);
  const sync = () => md.querySelectorAll(".st-it").forEach((it) => {
    const r = rowOf(it.dataset.w), b = it.querySelector("button");
    const owned = (r[6] && titleState().own[r[6]]) || (r[7] && m.chars.includes(r[7]));
    b.disabled = (m.stash || 0) < r[4] || !!owned;
    if (owned) b.querySelector("span").textContent = "已拥有";
  });
  md.querySelectorAll(".st-it").forEach((it) => (it.querySelector("button").onclick = () => {
    const row = rowOf(it.dataset.w), tid = row[6];
    if (row[7]) {
      const result = redeemCharacter(row[7]);
      if (!result.ok) return toast(result.reason);
      showLobby();
      return;
    }
    const res = stashExchange(it.dataset.w, tid ? { ...TITLES[tid], owned: !!titleState().own[tid] } : null);
    if (!res.ok) return toast(res.reason);
    if (tid) grantTitle(tid);
    sfx("ssr");
    toast(tid ? `获得${res.name}，在称号面板佩戴` : `获得${res.name}，在宠物仓库使用`);
    md.querySelector(".st-n").textContent = load().stash || 0;
    const bar = q(".stashbar", uiRoot());
    if (bar) bar.innerHTML = stashBarContent(m.stash);
    const lobby = q(".lobby.lb", uiRoot());
    if (lobby) {
      lobby._showUnlockGoal(lobby.dataset.cid);
    }
    sync();
  }));
  sync();
  uiRoot().appendChild(md);
}
