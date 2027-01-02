// Add a store here to include it in transfer, without coupling gameplay modules to each other.
import {fail,isObject,safeData,SAVE_VERSION} from './saveformat.js';
import {MAP_ORDER} from './data.js';
export const SAVE_MODULES=Object.freeze([
  {id:'main',key:'ai-girls-dungeon-v1',version:1,name:'角色与资产'},
  {id:'world',key:'ai-girls-dungeon-world-v1',version:1,name:'世界地图'},
  {id:'home',key:'ai-girls-dungeon-home-v1',version:1,name:'家园与派遣'},
  {id:'run',key:'ai-girls-dungeon-run-v1',version:1,name:'冒险续玩'},
]);
const ids=a=>Array.isArray(a)&&a.every(id=>typeof id==='string'&&id.length>0);
function validateStory(s){
  const counts=x=>isObject(x)&&Object.values(x).every(n=>Number.isSafeInteger(n)&&n>=0);
  const levels=a=>Array.isArray(a)&&a.every(n=>[4,8,12,16,19].includes(n));
  if(!isObject(s)||s.v!==1||!Number.isInteger(s.high)||s.high<0||s.high>70||
    !ids(s.keep)||!ids(s.pool)||!ids(s.notices)||!isObject(s.tips)||!isObject(s.history)||
    !Array.isArray(s.compensation)||!s.compensation.every(ids)||!counts(s.shovels)||
    !isObject(s.paid)||!Object.values(s.paid).every(levels)||!levels(s.credit)||
    (s.materials!=null&&!counts(s.materials))||
    (s.trialHigh!=null&&(!counts(s.trialHigh)||Object.values(s.trialHigh).some(n=>n>10)))||
    (s.trialEnabled!=null&&typeof s.trialEnabled!=="boolean")||
    (s.trialMap!=null&&typeof s.trialMap!=="string")||
    (s.buildZone!=null&&(!Number.isInteger(s.buildZone)||s.buildZone<0||s.buildZone>6)))fail('STRUCTURE','主线进度无效');
  const receipts=s.trialReceipts;
  const stepIds=[1,3,5,7,10], milestoneIds=[4,8,12,16,19];
  if(receipts!=null&&(!Array.isArray(receipts)||receipts.length>35||
    !receipts.every(r=>isObject(r)&&MAP_ORDER.includes(r.map)&&stepIds.includes(r.step)&&typeof r.credited==="boolean"&&typeof r.newTitle==="boolean"&&(!r.newTitle||r.step===10)&&
      Number.isInteger(r.mastery)&&(r.step===10?r.mastery>=1&&r.mastery<=7:r.mastery===0)&&
      (s.paid[r.map]||[]).includes(milestoneIds[stepIds.indexOf(r.step)]))||
    new Set(receipts.map(r=>r.map+":"+r.step)).size!==receipts.length))fail('STRUCTURE','噩梦奖励记录无效');
  // Permit the previous 4h rare remainder on import; tickChest settles the
  // now-due 3h interval once while retaining loot and accrued balances.
  if(s.chest!=null){
    const c=s.chest;
    if(!isObject(c)||!counts(c.loot)||!['at','stored','rare','gems','stars','rolls'].every(k=>Number.isSafeInteger(c[k])&&c[k]>=0)||
      c.stored>86400000||c.rare>=14400000)fail('STRUCTURE','梦境宝箱数据无效');
  }
  for(const d of [s.retry,s.replay])if(d!=null)validateRun(d);
}
function validateRun(d){
  const run=d;
    const players=run?.cfg?.players,route=run?.game?.route,p=run?.player;
    if(run.v!==1||!isObject(run.cfg)||!Array.isArray(players)||!players.length||
       !players.every(x=>isObject(x)&&typeof x.cid==='string'&&x.cid&&(x.kit==null||isObject(x.kit)))||
       !isObject(run.game)||!isObject(p)||(p.cards!=null&&!isObject(p.cards))||
       ['hp','maxHp','coins'].some(k=>p[k]!=null&&!Number.isFinite(p[k]))||
       Object.values(p.cards||{}).some(v=>!Number.isFinite(v))||
       [p.fusions,p.links].some(a=>a!=null&&!ids(a))||
       (route!=null&&!(Array.isArray(route)&&!route.length)&&
         (!Array.isArray(route.cols)||!route.cols.every(col=>Array.isArray(col)&&col.every(isObject)))))
      fail('STRUCTURE','冒险续玩数据无效');
}
export function validateSnapshot(s){
  safeData(s);
  if(s.saveVersion!==SAVE_VERSION)fail('VERSION','玩家数据版本不受支持，请重新导出最新存档');
  if(!isObject(s.modules))fail('STRUCTURE','存档模块清单无效');
  for(const id of Object.keys(s.modules))if(!SAVE_MODULES.some(m=>m.id===id))fail('VERSION','存档含本版未支持的模块，请更新游戏后导入');
  for(const m of SAVE_MODULES){
    const p=s.modules[m.id];
    if(!isObject(p)||!Object.hasOwn(p,'data'))fail('MODULE_MISSING',`完整存档缺少「${m.name}」模块`);
    if(p.version!==m.version)fail('VERSION',`${m.name}模块版本不受支持`);
    if(p.data===null){if(m.id==='main')fail('MODULE_MISSING','完整存档缺少主进度');continue;}
    if(!isObject(p.data))fail('STRUCTURE',`${m.name}结构无效`);
    const d=p.data;
    if(m.id==='main'&&(!Array.isArray(d.chars)||typeof d.tokens!=='number'||!Number.isFinite(d.tokens)||d.tokens<0))fail('STRUCTURE','主存档角色或资产无效');
    if(m.id==='main'){
      if(d.story!=null)validateStory(d.story);
      if(d.welfare!=null&&(!isObject(d.welfare)||typeof d.welfare.day!=="string"||!/^\d{4}-\d{2}-\d{2}$/.test(d.welfare.day)||!Number.isInteger(d.welfare.count)||d.welfare.count<0||d.welfare.count>5||!Array.isArray(d.welfare.claimed)||new Set(d.welfare.claimed).size!==d.welfare.claimed.length||!d.welfare.claimed.every(n=>[1,3,5].includes(n)&&n<=d.welfare.count)))fail('STRUCTURE','梦境福利数据无效');
      if(!ids(d.chars) || (d.sel!=null&&typeof d.sel!=='string') ||
         (d.titles?.seen!=null&&!ids(d.titles.seen))||(d.titles?.own!=null&&!isObject(d.titles.own))||
         (d.daily?.days!=null&&(!isObject(d.daily.days)||!Object.values(d.daily.days).every(isObject)))||
         (d.playMode?.map!=null&&typeof d.playMode.map!=='string')||
         (d.pets?.slots!=null&&(!Array.isArray(d.pets.slots)||d.pets.slots.some(sl=>sl!=null&&!isObject(sl))))||
         (d.cards!=null&&!ids(d.cards)) || (d.seenUnlock!=null&&!ids(d.seenUnlock)) ||
         ['stats','mine','curios','codex','talents','cores','maps','loadout','pets','titles','playMode','characterXP','redeemedChars','daily'].some(k=>d[k]!=null&&!isObject(d[k])) ||
         Object.values(d.loadout||{}).some(a=>!Array.isArray(a)||a.some(k=>k!==null&&typeof k!=='string')) ||
         (d.stash!=null&&(!Number.isFinite(d.stash)||d.stash<0)))fail('STRUCTURE','角色、装备或资产结构无效');
      const pets=d.pets?.list;
      if(pets!=null&&(!Array.isArray(pets)||pets.some(p=>!isObject(p)||typeof p.id!=='string'||typeof p.uid!=='string')||
         new Set(pets.map(p=>p.uid)).size!==pets.length))fail('STRUCTURE','宠物记录无效');
    }
    if(m.id!=='main'&&d.v!==1)fail('VERSION',`${m.name}数据版本不受支持`);
    if(m.id==='world'){
      if((d.quests!=null&&(!isObject(d.quests)||!Array.isArray(d.quests.list)||!d.quests.list.every(isObject)))||!Array.isArray(d.opened)||!Array.isArray(d.gates)||!Array.isArray(d.mats)||typeof d.fog!=='string')fail('STRUCTURE','地图数据不完整');
      if((d.matIds!=null&&(!ids(d.matIds)||d.matIds.length!==d.mats.length||new Set(d.matIds).size!==d.mats.length))||
         !d.mats.every(n=>Number.isFinite(n)&&n>=0))fail('STRUCTURE','地图材料记录无效');
      if(d.fog)try{if(d.fog.length!==684||!/^[A-Za-z0-9+/]+={0,2}$/.test(d.fog)||atob(d.fog).length!==512)throw Error();}catch{fail('STRUCTURE','地图迷雾数据损坏');}
    }
    if(m.id==='home'&&(!isObject(d.lv)||!Array.isArray(d.slots)||!d.slots.every(isObject)))fail('STRUCTURE','家园派遣数据无效');
    if(m.id==='run')validateRun(d);
  }
  // Validate only: preserve every player's field exactly. Runtime loaders keep their existing migrations.
  return s;
}
export function saveSummary(s){
  const m=s.modules.main.data,w=s.modules.world.data,h=s.modules.home.data;
  return{name:m.name||'玩家',tokens:m.tokens,characters:m.chars.length,pets:Array.isArray(m.pets?.list)?m.pets.list.length:0,bossKills:m.stats?.bossKills||0,world:!!w,chests:w?.opened?.length||0,gates:w?.gates?.length||0,home:!!h,dispatches:h?.slots?.length||0,run:!!s.modules.run.data};
}
