// Add a store here to include it in transfer, without coupling gameplay modules to each other.
import {fail,isObject,safeData,SAVE_VERSION} from './saveformat.js';
export const SAVE_MODULES=Object.freeze([
  {id:'main',key:'ai-girls-dungeon-v1',version:1,name:'角色与资产'},
  {id:'world',key:'ai-girls-dungeon-world-v1',version:1,name:'世界地图'},
  {id:'home',key:'ai-girls-dungeon-home-v1',version:1,name:'家园与派遣'},
  {id:'run',key:'ai-girls-dungeon-run-v1',version:1,name:'冒险续玩'},
]);
const ids=a=>Array.isArray(a)&&a.every(id=>typeof id==='string'&&id.length>0);
function validateRun(d){
  for(let run=d;run!=null;run=run.parked){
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
}
export function validateSnapshot(s){
  safeData(s);
  if(s.saveVersion!==SAVE_VERSION)fail('VERSION','玩家数据版本不受支持，请重新导出最新存档');
  if(!isObject(s.modules))fail('STRUCTURE','存档模块清单无效');
  for(const [id,part] of Object.entries(s.modules)){
    if(SAVE_MODULES.some(m=>m.id===id))continue;
    if(!/^[a-zA-Z][a-zA-Z0-9_.-]{0,95}$/.test(id)||!isObject(part)||(Object.hasOwn(part,"required")&&part.required!==false)||
       !Number.isSafeInteger(part.version)||part.version<1||!(part.data===null||isObject(part.data)))
      fail('VERSION','无法安全保留新增存档模块');
  }
  for(const m of SAVE_MODULES){
    if(m.optional && !Object.hasOwn(s.modules,m.id))continue;
    const p=s.modules[m.id];
    if(!isObject(p)||!Object.hasOwn(p,'data'))fail('MODULE_MISSING',`完整存档缺少「${m.name}」模块`);
    if(p.version!==m.version)fail('VERSION',`${m.name}模块版本不受支持`);
    if(p.data===null){if(m.id==='main')fail('MODULE_MISSING','完整存档缺少主进度');continue;}
    if(!isObject(p.data))fail('STRUCTURE',`${m.name}结构无效`);
    const d=p.data;
    if(m.id==='main'&&(!Array.isArray(d.chars)||typeof d.tokens!=='number'||!Number.isFinite(d.tokens)||d.tokens<0))fail('STRUCTURE','主存档角色或资产无效');
    if(m.id==='main'){
      if(Object.hasOwn(d,'__transferExtras') || !ids(d.chars) || (d.sel!=null&&typeof d.sel!=='string') ||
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
    if(m.optional){
      if(!m.validate?.(d))fail('STRUCTURE','附加进度结构无效');
      continue;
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
