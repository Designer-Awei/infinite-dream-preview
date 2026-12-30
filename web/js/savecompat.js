// Additive IDSAVE2 data stays in the owning record. Only project IDs which this
// build can use. Join by stable identity, never resurrect removed known pets.
import { COLLECTION } from "./collection.js";
import { playableHero as hero, START_CHARS, MATS, MAPS, GACHA, CARDS, EVOLUTIONS, LOADOUT_SLOTS } from "./data.js";
import { PET_ORDER, TRAITS, DEX_REWARDS, skinsOf, EGGS, SLOTS } from "./petdata.js";
import { TITLE_ORDER } from "./titles.js";
import { NPCS, NODE, CHALLENGES } from "./route.js";

const pet = id => PET_ORDER.includes(id);
const talent = id => GACHA.pool.some(it => it.id === id);
const card = id => typeof id === "string" && (GACHA.pool.some(it => it.card === id) || CARDS.some(it => it.id === id) || EVOLUTIONS.some(it => it.id === id));
const npc = id => !id || Object.hasOwn(NPCS, id);
const list = a => Array.isArray(a) ? a : [];
const fields = (o, keep) => Object.fromEntries(Object.entries(o || {}).filter(([k]) => keep(k)));

// Put inactive entries back at their original positions. Live entries, including
// purchases, releases and reward flags, always come from the current session.
export function rejoin(old, live, known) {
  const next = [];
  let index = 0;
  for (const value of list(old)) {
    if (!known(value)) next.push(value);
    else if (index < live.length) next.push(live[index++]);
  }
  return next.concat(live.slice(index));
}
// v1 originally stored the seven region materials without IDs. Never infer
// their meaning from the current catalog order. Keep unidentified legacy tails.
const legacyMats = ["grass","ice","lava","isle","desert","forest","cloud"];
export function materialIndex(ref) {
  const id = ref.matId ?? legacyMats[ref.mat];
  return MATS.findIndex(m=>m.id===id);
}
export function withMaterialId(ref) {
  return MATS[ref.mat] ? {...ref,matId:MATS[ref.mat].id} : ref;
}
export function readMaterials(d) {
  if (!d.matIds && d.mats.length===legacyMats.length && MATS.length===legacyMats.length &&
      MATS.every((m,i)=>m.id===legacyMats[i]) && !d.quests?.list?.some(q=>q.matId)) return d;
  const ids = d.matIds || d.mats.map((_,i)=>legacyMats[i] ?? "legacy-"+i);
  const amounts = new Map(ids.map((id,i)=>[id,d.mats[i]]));
  const matIds = MATS.map(m=>m.id);
  for (const id of ids) if (!MATS.some(m=>m.id===id)) matIds.push(id);
  if (d.quests) for (const q of d.quests.list) {
    if (q.mat == null && !q.matId) continue;
    q.matId ??= ids[q.mat];
    const index = materialIndex(q);
    if (index >= 0) q.mat = index;
  }
  return {...d,matIds,mats:matIds.map(id=>amounts.get(id) ?? 0)};
}
const usablePet = p => pet(p?.id) && /^[a-z0-9-]{1,24}$/.test(p.uid) && !(p.q > 5 || p.stage > 3) &&
  !list(p.traits).some(t => Array.isArray(t) && !Object.hasOwn(TRAITS,t[0]));
const egg = sl => !sl || Object.hasOwn(EGGS,sl.kind);

function petWriter(raw) {
  const originalSlots = list(raw.slots).slice();
  const byUid = new Map(raw.list.map(p => [p.uid,p]));
  let inactive = byUid.has(raw.equipped) && !usablePet(byUid.get(raw.equipped));
  return live => {
    if (live.equipped) inactive = false;
    const active = live.list.map(p => {
      const old = byUid.get(p.uid);
      if (!old) return p;
      const keepSkin = old.skin && old.skin !== "shadow" && !(old.skin === "ember" && p.id === "dragon") &&
        !skinsOf(p.id).includes(old.skin);
      // A trait may carry new metadata beyond [id, value]. Keep the live value.
      const traits = p.traits.map(t => {
        const before = list(old.traits).find(a=>a?.[0]===t[0]);
        return before?.length > 2 ? [...t,...before.slice(2)] : t;
      });
      return {...old,...p,traits,skin:keepSkin ? old.skin : p.skin};
    });
    const dex = {...raw.dex};
    for (const [id,d] of Object.entries(live.dex)) {
      const skins = new Set(["base","shadow",...(id==="dragon"?["ember"]:[]),...skinsOf(id)]);
      dex[id] = {...dex[id],...d,skins:rejoin(dex[id]?.skins,d.skins,k=>skins.has(k))};
    }
    const slots = live.slots.map((s,i) => {
      const prior = originalSlots[i];
      if (!egg(prior)) return prior;
      // Acceleration rewrites t0. Hatching clears the slot, ending that egg's identity.
      if (!s || prior?.kind !== s.kind) originalSlots[i] = null;
      return originalSlots[i] ? {...prior,...s} : s;
    });
    return {...raw,...live, v:raw.v > live.v ? raw.v : live.v, list:rejoin(raw.list,active,usablePet), dex,
      equipped:inactive && !live.equipped ? raw.equipped : live.equipped,
      eggs:{...raw.eggs,...live.eggs}, items:{...raw.items,...live.items},
      slots:[...slots,...list(raw.slots).slice(SLOTS)],
      dexClaim:rejoin(raw.dexClaim,live.dexClaim,n=>n===19 || DEX_REWARDS.some(r=>r.n===n)),
      stats:{...raw.stats,...live.stats,rbKinds:rejoin(raw.stats?.rbKinds,live.stats.rbKinds,pet)}};
  };
}

// Prepare before the first migration can autosave. The writer is discarded
// when the player imports another profile, along with save.js's memory cache.
export function mainView(raw) {
  const m = {...raw}, restore = [];
  function select(key, valid) {
    if (!Array.isArray(raw[key])) return;
    m[key] = raw[key].filter(valid);
    if (m[key].length !== raw[key].length)
      restore.push(out => {out[key] = rejoin(raw[key],out[key],valid);});
  }
  select("chars",hero);
  select("seenUnlock",hero);
  select("cards",card);
  if (raw.sel && !hero(raw.sel)) {
    const fallback = m.chars?.[0] || START_CHARS[0];
    m.sel = fallback;
    let pending = true;
    restore.push(out => {
      if (out.sel !== fallback) pending = false;
      if (pending) out.sel = raw.sel;
    });
  }
  if (raw.playMode) {
    const mode = raw.playMode, unknown = mode.map && !Object.hasOwn(MAPS,mode.map);
    let pending = unknown;
    m.playMode = {...mode, ...(unknown ? {map:"grass"} : {})};
    restore.push(out => {
      out.playMode = {...fields(mode,k=>!["daily","world","endless","map"].includes(k)),...out.playMode};
      if (out.playMode.map !== "grass") pending = false;
      if (pending) out.playMode.map = mode.map;
    });
  }
  if (raw.titles?.eq && !TITLE_ORDER.includes(raw.titles.eq)) {
    m.titles = {...raw.titles,eq:null};
    let pending = true;
    restore.push(out => {
      if (out.titles.eq) pending = false;
      if (pending) out.titles = {...out.titles,eq:raw.titles.eq};
    });
  }
  if (raw.loadout) {
    const replaced = new Set();
    m.loadout = {};
    for (const [id,page] of Object.entries(raw.loadout)) {
      if (hero(id)) m.loadout[id] = page.slice(0,LOADOUT_SLOTS).map(k=>talent(k)?k:null);
    }
    restore.push(out => {
      const pages = {...raw.loadout};
      for (const [id,page] of Object.entries(out.loadout)) {
        const before = raw.loadout[id] || [];
        pages[id] = page.map((v,i)=>{
          if (!before[i] || talent(before[i])) return v;
          const slot = id + ":" + i;
          if (v) replaced.add(slot);
          return replaced.has(slot) ? v : before[i];
        }).concat(before.slice(LOADOUT_SLOTS));
      }
      out.loadout = pages;
    });
  }
  for (const [key,valid] of Object.entries({talents:talent, curios:id=>Object.hasOwn(COLLECTION,id), maps:id=>Object.hasOwn(MAPS,id), cores:hero, characterXP:hero, redeemedChars:hero})) {
    if (!raw[key]) continue;
    m[key] = fields(raw[key],valid);
    restore.push(out => {out[key] = {...fields(raw[key],id=>!valid(id)),...out[key]};});
  }
  const hiddenPets = new Set();
  if (raw.pets) {
    const p = raw.pets, write = petWriter({...p,list:list(p.list)});
    if (Array.isArray(p.list)) {
      for (const entry of p.list) if (!usablePet(entry)) hiddenPets.add(entry.uid);
      m.pets = {...p,list:p.list.filter(entry=>!hiddenPets.has(entry.uid))};
    }
    restore.push(out => {out.pets = write(out.pets);});
  }
  return {data:m, hiddenPets, reserved:i=>!egg(raw.pets?.slots?.[i]), pack(live) {
    const out = {...live};
    for (const put of restore) put(out);
    return out;
  }};
}

export function supportedRun(d) {
  if (!Array.isArray(d?.cfg?.players) || !d.cfg.players.length || (d.cfg.opt?.map && !Object.hasOwn(MAPS,d.cfg.opt.map))) return false;
  for (const {cid,kit} of d.cfg.players) {
    if (!hero(cid) || (kit?.pet && !pet(kit.pet.id)) || (kit?.title && !TITLE_ORDER.includes(kit.title))) return false;
    if (![...Object.keys(kit?.eq || {}),...Object.keys(kit?.tal || {})].every(talent) || !list(kit?.cards).every(card)) return false;
  }
  if (!d.player || !d.game || !list(d.player.fusions).every(hero) || !list(d.player.links).every(hero)) return false;
  if (!Object.keys(d.player.cards || {}).every(id => card(id) || (/^f[as]_/.test(id) && hero(id.slice(3))))) return false;
  if (!npc(d.game.npcId) || !npc(d.cfg.opt?.npcId)) return false;
  const route = d.game.route;
  if (!route || (Array.isArray(route) && !route.length)) return true;
  return Array.isArray(route.cols) && route.cols.every(col=>Array.isArray(col) && col.every(n=>n && Object.hasOwn(NODE,n.kind) &&
    (!n.challenge || Object.hasOwn(CHALLENGES,n.challenge)) && npc(n.npcId) && npc(n.event)));
}
