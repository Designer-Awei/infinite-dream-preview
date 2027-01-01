// 主线和试炼按地图 ID 存档。大陆的群岛是旧索引 3，不能用主线序号读写材料。
import { MAP_ORDER, MAPS, PACTS, PACT_MILESTONES, ENEMIES, CARDS, EVOLUTIONS, fusionCards, GACHA, LOADOUT_SLOTS } from "./data.js";

export const worldIndex = id => ["grass","ice","lava","isle","desert","forest","cloud"].indexOf(id);
export const regionOrder = MAP_ORDER.map(worldIndex);
export const current = m => Math.min(70, m.story.high + 1);
export const capacity = m => 3 + [3,10,20,30,40,50,60].filter(n => m.story.high >= n).length;
export const thresholds = { talents:1, gacha:1, chest:2, mine:3, eggs:3, daily:6, breed:7, world:10, trial:10 };
export function open(m, key) {
  const s = m.story;
  if (key === "pets") return s.warehouse;
  if (key === "trial") return s.high >= 10 && !s.cinema;
  return s.high >= thresholds[key] || (s.legacy && key !== "chest");
}
export const condition = key => key === "pets" ? "解锁：获得首颗宠物蛋" : "解锁：通关主线第 " + thresholds[key] + " 关";
export const milestones = ["", "扭蛋与天赋已开放 · 通用天赋自动生效", "梦境宝箱已开始积累 · 离线也有收益", "矿场已开放 · 暂存铲子已交付", "查看构筑，补齐觉醒配方", "首颗宠物蛋保底", "每日梦境已开放 · 完成挑战即可打卡", "宠物融合与词条培养已开放", "备战首领 · 查看宠物出战与天赋", "整理构筑，迎战腐化之眼", "显存冰原与梦境大陆已开放"];
export function stage(n) {
  if (!Number.isInteger(n) || n < 1 || n > 70) throw RangeError("无效关卡");
  const zone = Math.floor((n-1)/10), step = (n-1)%10+1, map = MAP_ORDER[zone], d = MAPS[map];
  const boss = d.bosses?.[[3,5,7,9].includes(step) ? 1 : 0] || d.boss;
  const intro = !zone && step <= 3;
  return { n, zone, step, map, boss, name:(n===10?"腐化·":"")+ENEMIES[boss].name,
    hint: zone ? d.desc : ["基础弹幕","连续弹幕","根刺预警","凝视光束","连续根刺","普通援军","根须封路","镜像分身","分波精英","阶段光束与援军"][step-1],
    hp: [.64,.78,.76,.86,.94,.9,1,1.06,1.12,1.28][step-1] + (zone ? .18 : 0),
    mobs: intro ? .52+.09*step : .78+.03*step,
    pace: [.72,1,.84,.94,1,.95,1,1.04,1.08,1.13][step-1],
    adds: step < 6 ? 0 : step < 9 ? 2 : 3,
    phases: step < 4 ? 1 : step < 8 ? 2 : 3 };
}
export const stages = id => Array.from({length:10}, (_,i) => stage(10*MAP_ORDER.indexOf(id)+i+1));
// New trials progress through the same ten scene stages, not difficulty levels.
export const TRIAL_STEPS = [1,3,5,7,10];
export const TRIAL_REWARDS = PACT_MILESTONES.map((r,i)=>({...r,step:TRIAL_STEPS[i]}));
export const fullPact = () => Object.fromEntries(PACTS.map(q=>[q.id,q.max]));
export const trialProgress = (m,id) => Math.max(0,Math.min(10,m.story?.trialHigh?.[id]||0));
export const trialAvailable = (m,id) => MAP_ORDER.includes(id) && open(m,"trial") && m.story.high >= (MAP_ORDER.indexOf(id)+1)*10;
export const mastered = m => MAP_ORDER.filter(id => trialProgress(m,id)===10).length;
export const nextTrial = (m,id) => Math.min(10,trialProgress(m,id)+1);
export const currentZone = m => Math.floor((current(m)-1)/10);
export const guardPercent = m => Math.min(30, 15 + 3*Math.max(0,mastered(m)-1));

export function noteEgg(m, kind, source) {
  const s = m.story;
  if (!s.firstEgg) {
    s.firstEgg = { kind, source };
    if (!s.legacy) s.notices.push(({base:"普通",ur:"稀有",hur:"史诗"})[kind]+"蛋入库 · 去仓库孵化");
  }
  s.warehouse = true;
}
export function syncPets(m) {
  const p=m.pets, s=m.story;
  if (!s.warehouse && (p.list.length || p.stats.hatch || p.slots.some(Boolean) || Object.values(p.eggs).some(Boolean)))
    noteEgg(m, Object.keys(p.eggs).find(k=>p.eggs[k]) || "base", "已有");
  if (p.stats.hatch&&!s.hatched) {
    s.hatched=true;
    if(!s.legacy)s.notices.push("孵化完成 · 选中宠物可出战");
  }
}
function putEgg(m, kind, count, source) {
  m.pets.eggs[kind] += count;
  noteEgg(m,kind,source);
}
// Preserve old claim IDs as reward identifiers. This keeps old save exports,
// compensation credits and already-earned titles/assets intact without new claims.
function grantTrialMilestones(m,id,high,announce=false) {
  const s=m.story, rows=[], paid=s.paid[id] ??= [];
  for(const r of TRIAL_REWARDS) {
    if (r.step>high || paid.includes(r.lv)) continue;
    paid.push(r.lv);
    const credit=s.credit.indexOf(r.lv);
    if (credit>=0) s.credit.splice(credit,1);
    else {
      m.tokens+=r.gems||0;
      if (r.cards) (m.mine??={}).cards=(m.mine.cards||0)+r.cards;
      for (const [kind,n] of r.eggs||[]) putEgg(m,kind,n,"试炼");
    }
    rows.push([MAPS[id].name+" 噩梦第 "+r.step+" 关",credit>=0?"旧奖抵扣":r.step===10?"5000 晶石":r.name]);
    // A receipt only describes a settled award. The paid milestone above is
    // the sole source of entitlement; acknowledgement never grants anything.
    if(announce) {
      const mastery=r.step===10?mastered(m):0;
      const newTitle=!!mastery && !m.titles?.own?.[mastery===7?"eternal":"nightmare"];
      (s.trialReceipts??=[]).push({map:id,step:r.step,credited:credit>=0,mastery,newTitle});
    }
  }
  if (mastered(m)) {
    const own=(m.titles??={}).own??={};
    own.nightmare??=Date.now();
    if (mastered(m)===7) own.eternal??=Date.now();
    if (rows.length && high===10) rows.push([mastered(m)===7?"永夜行者":"噩梦主宰",mastered(m)===7?"七区噩梦试炼全通关":guardPercent(m)+"%"+(mastered(m)>=6?" · 效果已满":"")]);
  }
  return rows;
}
export function completeTrialStage(m,id,step) {
  if(!trialAvailable(m,id)||!Number.isInteger(step)||step!==trialProgress(m,id)+1||step>10)return [];
  m.story.trialHigh[id]=step;
  return grantTrialMilestones(m,id,step,true);
}
// Only legacy checkpoints and pre-story compensation still use a difficulty
// record. Translate it to the last corresponding milestone; never mint it twice.
export function trialReward(m,id,level) {
  if(!MAP_ORDER.includes(id))return [];
  m.pactBest??={};
  m.pactBest[id]=Math.max(level,m.pactBest[id]||0);
  const high=Math.max(trialProgress(m,id),...TRIAL_REWARDS.filter(r=>r.lv<=m.pactBest[id]).map(r=>r.step));
  (m.story.trialHigh??={})[id]=high;
  return grantTrialMilestones(m,id,high);
}
function migrateTrial(m) {
  const s=m.story;
  if(!s.trialHigh) {
    s.trialHigh={};
    for(const id of MAP_ORDER) {
      const old=m.pactBest?.[id]||0, paid=s.paid[id]||[];
      const high=Math.max(0,...TRIAL_REWARDS.filter(r=>paid.includes(r.lv)||old>=r.lv).map(r=>r.step));
      if(high)s.trialHigh[id]=high;
      // A legacy high watermark means these were already granted (or offset).
      // Preserve it as a claimed milestone, not a second payout.
      if(high) s.paid[id]=TRIAL_REWARDS.filter(r=>r.step<=high).map(r=>r.lv);
    }
    s.trialEnabled=false;
  }
  s.trialReceipts??=[];
  if(s.trialEnabled) m.pact=fullPact();
  if(s.buildZone==null) {
    s.buildZone=currentZone(m);
    if(s.high>0 && s.high<70 && s.high%10===0) s.keep=[],s.pool=[],s.pending=false;
  }
}
export function initializeStory(m, legacy) {
  if (m.story?.v===1) { migrateTrial(m); syncPets(m); return; }
  const s=m.story={v:1,legacy,high:0,history:{},keep:[],pool:[],shovels:{},notices:[],tips:{},paid:{},
    credit:[...new Set(Array.isArray(m.pactClaim)?m.pactClaim:[])], warehouse:legacy, compensation:[],
    trialHigh:{},trialEnabled:false,buildZone:0,trialReceipts:[]};
  m.pactBest??={};
  syncPets(m);
  for (const id of MAP_ORDER.slice(0,3)) if (m.pactBest[id])
    s.compensation.push(...trialReward(m,id,m.pactBest[id]));
  if(s.credit.length)s.compensation.push(["旧版已领奖励",s.credit.join("、")+" 级将在首次达标时抵扣"]);
  m.stats.eyeKills = m.codex?.boss_eye?.kills || 0;
}

export const cardInfo = [...CARDS,...EVOLUTIONS,...fusionCards(null)].reduce((a,c)=>(a[c.id]=c,a),{});
export const cost = id => cardInfo[id]?.need ? Object.values(cardInfo[id].need).reduce((a,b)=>a+b,0) : 1;
export const used = ids => ids.reduce((a,id)=>a+cost(id),0);
// Only a talent that supplies a specific combat card conflicts. 技能联动 gives
// a random other hero's card, not every 联动 card; its existing distinct-pick rule stays.
const directTalentCard = new Map(GACHA.pool.filter(t=>t.eq&&cardInfo[t.card]).map(t=>[t.id,t.card]));
export function talentCards(talentIds) {
  return new Set(talentIds.map(id=>directTalentCard.get(id)).filter(Boolean));
}
export function carriedTalentCards(m,cid=m.sel) {
  return talentCards((m.loadout?.[cid]||[]).slice(0,LOADOUT_SLOTS).filter(id=>m.talents?.[id]));
}
export function availableBuild(m,cid=m.sel) {
  const ids=m.story.keep, blocked=carriedTalentCards(m,cid);
  return ids.filter(id=>!blocked.has(id));
}
// Unselect only redundant choices; preserve the pool so removing a talent or
// switching to a hero without it makes the card available for a fresh choice.
export function clearTalentOverlap(m) {
  if(!m.story?.keep?.length)return false;
  const ids=availableBuild(m);
  if(ids.length===m.story.keep.length)return false;
  m.story.keep=ids;
  return true;
}
export function expanded(ids,cid) {
  const out={};
  for (const id of ids) {
    const c=cardInfo[id];
    if (!c || c.fuse===cid) continue;
    for (const [k,n] of Object.entries(c.need||{})) out[k]=(out[k]||0)+n;
    out[id]=(out[id]||0)+1;
  }
  return out;
}
export function remember(m,cards) {
  const s=m.story, left={...cards}, pool=[];
  for (const ev of EVOLUTIONS) if (left[ev.id]) {
    pool.push(ev.id);
    for (const [k,n] of Object.entries(ev.need)) left[k]-=n;
    delete left[ev.id];
  }
  for (const [id,n] of Object.entries(left)) if (cardInfo[id] && id!=="purify")
    for(let i=0;i<n;i++) pool.push(id);
  // Convert selected ingredients into their complete group. Keep unrelated old picks first.
  const queue=[...s.keep], pending=[...pool], keep=[];
  for(const id of queue) {
    const i=pending.indexOf(id);
    if(i>=0) keep.push(...pending.splice(i,1));
  }
  for (const id of pending) if (cardInfo[id].need) {
    const converted=Object.keys(cardInfo[id].need).some(k=>queue.filter(x=>x===k).length>keep.filter(x=>x===k).length);
    if (converted) keep.push(id);
  }
  // The existing selection carries forward; the current run only updates the available pool.
  s.pool=pool; s.keep=keep; s.pending=false;
  clearTalentOverlap(m);
}
export function recipe(cards) {
  return EVOLUTIONS.filter(e=>!cards[e.id]).map(e=>{
    const missing=Object.entries(e.need).map(([id,n])=>[id,Math.max(0,n-(cards[id]||0))]).filter(([,n])=>n);
    return {name:e.name, gap:missing.reduce((a,[,n])=>a+n,0), text:missing.map(([id,n])=>cardInfo[id].name+"×"+n).join("、")};
  }).sort((a,b)=>a.gap-b.gap)[0];
}

const HOUR=3600000;
export const CHEST_LIMIT=24*HOUR, ROLL_INTERVAL=3*HOUR;
// One roll, no reweighting. Locked intervals consume their share as a miss.
// Both the drawer and the explanation use these same percentage intervals.
const drops=[
  ["base",18,"eggs"],["ur",6,"eggs"],["hur",1,"eggs"],
  ["dew",8,"breed"],["flow",2,"breed"],["stash",1],["materials",20]
];
export function chestOdds(m,regions) {
  let end=0,miss=100;
  const rows=drops.map(([id,chance,gate])=>{
    const available=id==="materials" ? regions.length>0 : !gate||open(m,gate);
    end+=chance;
    if(available)miss-=chance;
    return {id,chance,gate,end,available};
  });
  return {rows,miss};
}
const rates=[[1,0,0],[2,12,.5],[5,18,.75],[10,25,1],[20,35,1.25],[30,45,1.5],[50,55,2],[70,61,2.2]];
function baseRate(n) {
  if(n<2) return [0,0];
  const i=rates.findIndex(r=>r[0]>=n), a=rates[i-1], b=rates[i];
  return [1,2].map(k=>a[k]+(b[k]-a[k])*(n-a[0])/(b[0]-a[0]));
}
// Hundredths per hour, shared with the stage and chest previews.
// Scale the previous *rounded* rates exactly (gems ×5, stars ×10), including
// fractional interpolations; all stage previews and accrual share these units.
const rateUnits=n=>baseRate(n).map((v,i)=>Math.round(v*100)*(i===0?5:10));
export const chestRate=n=>rateUnits(n).map(v=>v/100);
export const rate=chestRate;
export function tickChest(m,now=Date.now(),regions=[],rand=Math.random) {
  const s=m.story;
  if(s.high<2) return null;
  const c=s.chest??={at:now,stored:0,rare:0,gems:0,stars:0,loot:{},rolls:0};
  const dt=Math.min(Math.max(0,now-c.at),CHEST_LIMIT-c.stored);
  c.at=Math.max(now,c.at);
  const [gems,stars]=rateUnits(s.high);
  // Fixed hundredths of a unit per hour, stored as integer hundredth-milliseconds.
  c.stored+=dt; c.rare+=dt;
  // Existing balances are already earned at their original rates; never
  // multiply them retroactively. An old 3–4h rare remainder is not clamped:
  // settle the now-due roll on the first tick, even at a full chest (dt=0).
  c.gems+=dt*gems; c.stars+=dt*stars;
  if(c.rare<ROLL_INTERVAL)return c;
  // The open dialog ticks every second. Read the world save only on a roll.
  if(typeof regions==="function")regions=regions();
  const {rows}=chestOdds(m,regions);
  while(c.rare>=ROLL_INTERVAL) {
    c.rare-=ROLL_INTERVAL; c.rolls++;
    const r=rand()*100, drop=rows.find(row=>r<row.end);
    if(!drop?.available)continue;
    const key=drop.id==="materials" ? "mat"+regions[Math.floor(rand()*regions.length)] : drop.id;
    c.loot[key]=(c.loot[key]||0)+1;
  }
  return c;
}
export const quantity = n => Math.floor(n/(100*HOUR));
// No lobby polling between visible changes. Retain the rare roll deadline even
// if both currencies already have whole units. A clock rollback delays accrual.
export function nextChestUpdate(m,now=Date.now()) {
  const c=m.story.chest;
  if(c.stored>=CHEST_LIMIT)return 0;
  const [gems,stars]=rateUnits(m.story.high);
  const first=(n,rate)=>quantity(n)?Infinity:Math.ceil((100*HOUR-n)/rate);
  const delay=Math.min(CHEST_LIMIT-c.stored,ROLL_INTERVAL-c.rare,first(c.gems,gems),first(c.stars,stars));
  return Math.max(1,Math.min(CHEST_LIMIT,c.at-now+delay));
}
export function takeChest(m) {
  const c=m.story.chest,gems=quantity(c.gems),stars=quantity(c.stars);
  c.gems%=100*HOUR; c.stars%=100*HOUR; c.stored=0;
  m.tokens+=gems;
  (m.mine??={}).stars=(m.mine.stars||0)+stars;
  for (const [k,n] of Object.entries(c.loot)) {
    if(k==="stash")m.stash=(m.stash||0)+n;
    else if(k==="dew"||k==="flow")m.pets.items[k==="dew"?"ur":"hur"]+=n;
    else if(k.startsWith("mat")) {
      const mats=m.story.materials??={};
      mats[k.slice(3)]=(mats[k.slice(3)]||0)+n;
    } else putEgg(m,k,n,"梦境宝箱");
  }
  c.last={at:c.at,gems,stars,loot:c.loot}; c.loot={};
  return c.last;
}

export function advance(m,n,cards,mine,regions,now=Date.now()) {
  const s=m.story;
  if(n!==s.high+1 || n>70)return [];
  tickChest(m,now,regions);
  s.high=n;
  tickChest(m,now,regions);
  const newZone=currentZone(m);
  if(n<70 && n%10===0) {
    s.keep=[];s.pool=[];s.pending=false;s.buildZone=newZone;
  } else {s.buildZone=newZone;remember(m,cards);}
  const rows=[];
  if(n===3){
    for(const [k,v] of Object.entries(s.shovels))mine.shovels[k]+=v;
    s.shovels={}; if(!s.legacy)s.mineInvite=true;
  }
  if(n===5){
    if(!s.firstEgg && !s.warehouse){putEgg(m,"base",1,"主线保底");rows.push(["首蛋保底","普通蛋 ×1"]);}
    s.guarantee=true;
  }
  if(n===10&&!s.legacy)s.cinema="pending";
  if(milestones[n] && (!s.legacy||n===2) && n!==5){
    rows.push(["主线",milestones[n]]);
    if(n!==3&&n!==10)s.notices.push(milestones[n]);
  }
  return rows;
}
