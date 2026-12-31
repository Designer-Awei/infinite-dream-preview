import assert from "node:assert/strict";
globalThis.document={createElement:()=>({getContext:()=>({})})};
const {load,save,checkUnlocks,dailyCheckinProgress,redeemCharacter,exportSave,importSave}=await import("../web/js/save.js");
const {saveManager}=await import("../web/js/savemanager.js");
const {finishDaily,dayKey,dailyEntryReward}=await import("../web/js/daily.js");
const {WORKSHOP,workshopBuy,loadWorldSave}=await import("../web/js/world.js");
const records=new Map(), main="ai-girls-dungeon-v1", world="ai-girls-dungeon-world-v1";
let failKey;
globalThis.localStorage={getItem:k=>records.get(k)??null,setItem:(k,v)=>{if(k===failKey)throw Error("quota");records.set(k,String(v));},removeItem:k=>records.delete(k)};
const start=()=>{records.clear();saveManager.hooks.invalidate();return load();};
const reload=()=>{saveManager.hooks.invalidate();return load();};
let m=start();m.story.high=1;Object.assign(m.stats,{kills:10000,reactions:5000,pulls:200,bossKills:100,eyeKills:100});assert.deepEqual(checkUnlocks(),[]);
m.story.high=4;assert.deepEqual(checkUnlocks(),[]);m.story.high=5;assert.deepEqual(checkUnlocks(),["glm"]);
m.story.high=19;assert.deepEqual(checkUnlocks(),[]);m.story.high=20;assert.deepEqual(checkUnlocks(),["claude"]);assert.deepEqual(checkUnlocks(),[]);
save();m=reload();assert(m.chars.includes("glm")&&m.chars.includes("claude"));
m=start();m.story.high=6;assert.deepEqual(checkUnlocks(),["glm"]);const RealDate=Date;let fakeNow=0;
class TestDate extends RealDate {constructor(...xs){super(...(xs.length?xs:[fakeNow]));}static now(){return fakeNow;}}
globalThis.Date=TestDate;
try{for(let i=0;i<7;i++){fakeNow=new RealDate(2026,11,1+i*2,12).getTime();const today=dayKey();
  assert(dailyEntryReward({runKey:today}).ok);assert.equal(dailyCheckinProgress(),i+1);assert.equal(dailyEntryReward({runKey:today}),null);finishDaily(today,false,1);finishDaily(today,true,7);assert.deepEqual(checkUnlocks(),[]);assert.equal(load().chars.includes("doubao"),i===6);save();m=reload();}
}finally{globalThis.Date=RealDate;}assert(m.chars.includes("doubao"));assert.equal(m.daily.streak,1);assert.equal(m.daily.totalCheckins,7);m=importSave(exportSave());assert(m.chars.includes("doubao"));assert.equal(m.daily.totalCheckins,7);
m=start();m.daily={days:{"2026-10-01":{checked:true},"2026-10-03":{checked:true}},streak:4};assert.equal(dailyCheckinProgress(m),4);m.daily.streak=7;assert.deepEqual(checkUnlocks(),["doubao"]);
// Workshop uses an isolated world fixture. Both keys must stay aligned after a normal write failure.
m=start();m.story.high=10;save();const offer=WORKSHOP.find(o=>o.hero==="grok");
const g={ws:{mats:[59,40,0,0,0,0,0],opened:new Set(),fog:new Uint8Array(4096),gates:new Set(),cracked:[],loot:{}},players:[{local:true,x:0,y:0}],map:{cracked:new Set()}};
assert.equal(workshopBuy(g,offer),"材料不足");assert(!m.chars.includes("grok"));
g.ws.mats[0]=60;for(const k of [world,main]){failKey=k;assert.match(workshopBuy(g,offer),/失败|未保存/);failKey=undefined;assert.deepEqual(g.ws.mats.slice(0,2),[60,40]);assert(!load().chars.includes("grok"));assert.equal(localStorage.getItem(world),null);}
assert.equal(workshopBuy(g,offer),null);assert.deepEqual(g.ws.mats.slice(0,2),[0,0]);assert(load().chars.includes("grok"));assert.equal(workshopBuy(g,offer),"已兑换");assert.deepEqual(loadWorldSave().mats.slice(0,2),[0,0]);m=reload();assert(m.chars.includes("grok"));
m.stash=19;assert(!redeemCharacter("qwen").ok);m.stash=20;assert(redeemCharacter("qwen").ok);assert.equal(m.stash,0);assert(!redeemCharacter("qwen").ok);assert(m.chars.includes("qwen"));
m=importSave(exportSave());assert(m.chars.includes("grok")&&m.chars.includes("qwen"));assert.deepEqual(loadWorldSave().mats.slice(0,2),[0,0]);
// Previously owned characters never relock even if mainline is now zero.
m.story.high=0;assert.deepEqual(checkUnlocks(),[]);assert(m.chars.includes("grok")&&m.chars.includes("qwen"));
console.log("PASS first-clear 5/20, obsolete stats ignored, 7 nonconsecutive check-ins with duplicate-day and reload, two-key workshop rollback and repeat prevention, Qwen20, save roundtrip/ownership");
