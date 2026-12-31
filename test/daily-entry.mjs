import assert from "node:assert/strict";
globalThis.document={createElement:()=>({getContext:()=>({})})};
const S=await import("../web/js/save.js"),D=await import("../web/js/daily.js"),{saveManager}=await import("../web/js/savemanager.js");
const store=new Map(),key="ai-girls-dungeon-v1";let blocked=false;
globalThis.localStorage={getItem:k=>store.get(k)??null,setItem:(k,v)=>{if(k===key&&blocked)throw Error("quota");store.set(k,String(v));},removeItem:k=>store.delete(k)};
const Real=Date;let now=0;globalThis.Date=class extends Real{constructor(...a){super(...(a.length?a:[now]));}static now(){return now;}};
const set=(d,h=12)=>{now=new Real(2026,11,d,h).getTime();return D.dayKey();};
const fresh=()=>{store.clear();saveManager.hooks.invalidate();const m=S.load();m.story.high=6;S.save();return m;};
try{
 let day=set(20),m=fresh();const initial=m.tokens;
 assert.equal(D.finishDaily(day,false,1).length,0);assert(!D.checkedToday());assert.equal(m.tokens,initial);
 assert(D.dailyEntryReward({runKey:day}).ok);assert.equal(m.tokens,initial+200);assert.equal(m.daily.streak,1);assert(D.checkedToday());
 assert.equal(D.dailyEntryReward({runKey:day}),null);
 assert.deepEqual(D.finishDaily(day,true,7),[["每日通关","+300 晶石"]]);assert.equal(m.tokens,initial+500);assert.equal(D.finishDaily(day,true,7).length,0);
 S.save();saveManager.hooks.invalidate();m=S.load();assert(D.checkedToday()&&m.tokens===initial+500);
 // Same-day repeats, a previous day's resumed attempt, fresh load across midnight.
 const tomorrow=set(21);assert.equal(D.dailyEntryReward({runKey:day,resume:true}),null);assert(!D.checkedToday());
 assert(D.dailyEntryReward({runKey:day}).ok);assert.equal(m.daily.last,tomorrow);assert.equal(m.daily.streak,2);assert.equal(m.pets.items.ur,1);
 assert.equal(D.finishDaily(day,true,7).length,0);
 // Day 3 write failure: no speculative calendar, crystal, or unlock; retry same day succeeds.
 const third=set(22),before=JSON.stringify(m);blocked=true;assert.deepEqual(D.dailyEntryReward({runKey:third}),{ok:false});blocked=false;
 m=S.load();assert.equal(JSON.stringify(m),before);assert(!D.checkedToday());assert(D.dailyEntryReward({runKey:third}).ok);
 // Four further unique days, with one gap. Day 7 total unlocks immediately, not on settlement.
 for(const n of [23,24,26,27]){const x=set(n);assert(D.dailyEntryReward({runKey:x}).ok);assert.equal(D.dailyEntryReward({runKey:x}),null);}
 assert.equal(S.dailyCheckinProgress(),7);assert(m.chars.includes("doubao"));assert.equal(m.daily.streak,2);
 // Old persisted day checked flag guards against double payment even if last was cleared.
 delete m.daily.last;const old=m.tokens;assert.equal(D.dailyEntryReward({runKey:D.dayKey()}),null);assert.equal(m.tokens,old);
 console.log("PASS entry only, settlement independent +300 once, same-day and reload, late entry/new day, stale resume, atomic write rollback, streak gap, permanent 7-check-in unlock");
}finally{globalThis.Date=Real;}
