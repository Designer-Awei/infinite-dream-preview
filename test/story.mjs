import assert from "node:assert/strict";
import * as C from "../web/js/campaign.js";
import { MAP_ORDER, CHAR_ORDER, PACT_MAX, playableHero } from "../web/js/data.js";
import { load, save, mineState, exportSave, importSave,checkUnlocks } from "../web/js/save.js";
import { saveManager } from "../web/js/savemanager.js";
import { dailyOf } from "../web/js/daily.js";
import { grantEggs } from "../web/js/petsave.js";
const records=new Map(), key="ai-girls-dungeon-v1";
globalThis.localStorage={getItem:k=>records.get(k)??null,setItem:(k,v)=>records.set(k,String(v)),removeItem:k=>records.delete(k)};
const start=data=>{records.clear();if(data)records.set(key,JSON.stringify(data));saveManager.hooks.invalidate();return load();};
const reload=()=>{saveManager.hooks.invalidate();return load();};
const hour=3600000;
const win=(n,now=0)=>C.advance(load(),n,{},mineState(),[],now);
const eq=assert.deepEqual;
let m=start();
eq(C.open(m,"mine"),false);eq(C.open(m,"daily"),false);
eq(C.open(reload(),"world"),false);
m=load();Object.assign(m.stats,{kills:1000,reactions:1000,pulls:1000,bossKills:12,eyeKills:1});eq(checkUnlocks(),[]);
for(let n=1;n<=70;n++){
  win(n);eq(m.story.high,n);
  eq(checkUnlocks(),n===5?["glm"]:n===20?["claude"]:[]);
  eq(C.open(m,"mine"),n>=3);eq(C.open(m,"breed"),n>=7);
  eq(C.open(m,"daily"),n>=6);eq(C.open(m,"world"),n>=10);
  eq(C.stage(n).map,MAP_ORDER[Math.floor((n-1)/10)]);
}
eq(C.capacity(m),10);eq(C.current(m),70);
for(const path of ["mine","natural","guarantee"]){
  m=start();win(1);win(2);m.story.shovels={cu:4,ag:3,au:2};
  win(3);win(3);eq(mineState().shovels,{cu:5,ag:3,au:2});
  if(path==="mine"){grantEggs(1,"ur");m.pets.eggs.ur=0;save();m=reload();}
  win(4);if(path==="natural")grantEggs(1);
  win(5);win(5);save();m=importSave(exportSave());
  eq(m.pets.eggs.base,path==="mine"?0:1);eq(C.open(m,"pets"),true);eq(m.story.guarantee,true);
}
m=start();win(1);win(2);
const tick=(hours,r=0,regions=[])=>C.tickChest(m,hours*hour,regions,()=>r);
let c=tick(8/3);eq(C.takeChest(m).gems,160);eq(c.rolls,0);
tick(3);eq(c.rolls,1);eq(c.loot,{});eq(C.takeChest(m).stars,2);
tick(9+7/6);eq(c.rolls,3);eq(c.rare,70*60000);C.takeChest(m);
tick(44);eq(c.stored,24*hour);eq(c.rolls,11);
tick(36);tick(80);eq(c.rolls,11);C.takeChest(m);tick(79);eq(c.stored,0);
win(3,81*hour);tick(82);eq(C.quantity(c.gems),130);eq(C.rate(70),[305,22]);
win(4,82*hour);win(5,82*hour);win(6,82*hour);win(7,82*hour);
C.takeChest(m);
for(const [i,r]of [.01,.19,.249,.26,.34,.355,.4,.99].entries())tick(85+i*3,r,[4]);
eq(c.loot,{base:1,ur:1,hur:1,dew:1,flow:1,stash:1,mat4:1});
C.takeChest(m);tick(109,.4,[4]);eq(c.loot,{mat4:1});
save();m=reload();C.takeChest(m);C.takeChest(m);save();m=reload();
eq(m.story.materials,{4:2});eq(m.stash,1);eq(m.pets.items,{ur:1,hur:1});
const old={tokens:200,stash:24,chars:["deepseek","qwen","glm"],stats:{runs:88,bossKills:17},maps:{grass:70},pactBest:{grass:19,ice:12,endless:19},pactClaim:[4,8,12,16,19],titles:{own:{nightmare:99},eq:"nightmare"},mine:{stars:589},characterXP:{gpt:1500},codex:{boss_eye:{seen:1,kills:2}},curios:{lava_gem:1}};
m=start(old);
for(let i=0;i<3;i++){
  eq(m.story.high,0);eq(m.tokens,3200);eq(m.mine.stars,589);eq(m.mine.cards,2);eq(m.characterXP.gpt,1500);
  eq(m.pets.eggs,{base:0,ur:1,hur:1});eq(m.titles.eq,"nightmare");
  eq(m.story.paid.grass,old.pactClaim);eq(m.story.paid.ice,[4,8,12]);
  eq(m.pactBest.endless,19);eq(C.guardPercent(m),15);eq(C.open(m,"world"),true);eq(C.open(m,"trial"),false);
  assert(m.chars.includes("qwen"));m=importSave(exportSave());
}
C.trialReward(m,"ice",19);eq(C.guardPercent(m),18);eq(m.tokens,11200);
m=start({...old,pactBest:{endless:19}});C.trialReward(m,"forest",19);eq(m.tokens,200);C.trialReward(m,"ice",19);eq(m.tokens,11200);
m=start();const initial=m.tokens;
for(const [i,id] of MAP_ORDER.toReversed().entries()){
  C.trialReward(m,id,19);C.trialReward(m,id,19);
  eq(C.guardPercent(m),Math.min(30,15+i*3));eq(!!m.titles.own.eternal,i===6);
}
eq(m.tokens-initial,77000);eq(m.pets.eggs,{base:0,ur:7,hur:21});eq(m.mine.cards,14);
eq(Math.round(300*(1+.08*PACT_MAX)),756);
const guests=new Set();
for(let i=0;i<366;i++){
  const key=new Date(Date.UTC(2028,0,i+1)).toISOString().slice(0,10),d=dailyOf(key);
  eq(d,dailyOf(key));guests.add(d.cid);
  assert(!d.pact && !(d.changes.speed&&d.changes.bullet));
}
eq([...guests].sort(),CHAR_ORDER.filter(playableHero).sort());
console.log('PASS story gates, three egg paths, all chest outcomes, rollback, old IDSAVE2 x3, 35 claims, daily 366 dates');
const {useItem,fusePets}=await import("../web/js/petsave.js");
m=start();m.story.high=6;
m.pets.items.ur=1;
m.pets.list=['a','b'].map(uid=>({uid,id:'dragon',stage:1,xp:0,q:1,traits:[["dmg",1]],lock:false}));
assert(!useItem('a').ok&&!fusePets('a','b').ok);
eq(m.pets.items.ur,1);eq(m.pets.list.length,2);
win(7);
assert(useItem('a').ok);eq(m.pets.items.ur,0);
assert(fusePets('a','b').ok);eq(m.pets.list.length,1);
m=start();m.story.keep=['cd_down','cd_down','pierce'];
C.remember(m,{cd_down:2,ult_charge:1,ev_perpetual:1,pierce:1});
eq(C.used(m.story.keep),4);eq(m.story.keep,['pierce','ev_perpetual']);
console.log('PASS gated trait, fusion, over-cap recipe requires adjustment');
m=start();m.story.high=1;
C.remember(m,{pierce:1,cd_down:2,ult_charge:1,ev_perpetual:1});
eq(m.story.keep,[]);eq(m.story.pending,false);
m.story.keep=['pierce'];
C.remember(m,{pierce:1,cd_down:2,ult_charge:1,ev_perpetual:1});
eq(m.story.keep,['pierce']);eq(m.story.pending,false);
assert(m.story.pool.includes('ev_perpetual'));
console.log('PASS no unrequested evolution insertion, prior selection retained');
// Isolate the chest's 24 h contribution. No rare drop, fights, dispatch or daily income.
// Spend only the stated number of pulls and include duplicate refunds.
const {GACHA}=await import("../web/js/data.js"),{pull}=await import("../web/js/save.js");
for(const [high,bank,n,gems,stars] of [[2,0,1,1440,120],[20,300,10,4200,300],[70,100000,10,7320,528]]){
  const p=start();
  p.story.high=high;p.tokens=bank;
  if(high===70)for(const t of GACHA.pool)p.talents[t.id]=t.max;
  const st=mineState().stars;
  C.tickChest(p,0);C.tickChest(p,25*hour,[],()=>.99);
  const paid=C.takeChest(p);
  eq([paid.gems,paid.stars,p.mine.stars-st],[gems,stars,stars]);
  eq(p.story.chest.rolls,8);eq(p.tokens-bank,gems);
  const price=n===10?GACHA.cost10:GACHA.cost1;
  assert(p.tokens>=price);
  p.tokens-=price;
  let refund=0;
  for(let i=0;i<n;i++)refund+=pull(()=>.2).refund;
  eq(p.tokens-bank,gems-price+refund);
  console.log('PASS 24h',JSON.stringify({high,bank,gems,stars,n,price,refund,net:p.tokens-bank}));
}

const {profileCurrent}=await import("../web/js/save.js");
save();assert(profileCurrent());
records.set(key,JSON.stringify({name:"替换存档",tokens:500}));
assert(!profileCurrent());eq(reload().tokens,500);assert(profileCurrent());
console.log("PASS stale chest writer guard");

// Every percent bucket keeps its old meaning, including misses behind a gate.
for(const [high,legacy,regions,miss] of [
  [2,false,[],99],[3,false,[],74],[6,false,[],74],[7,false,[],64],
  [10,false,[4,3],44],[2,true,[],64],[70,false,[3],44]
]){
  const p=start();Object.assign(p.story,{high,legacy});
  const preview=C.chestOdds(p,regions);
  eq(preview.miss,miss);
  const observed={};let empty=0;
  for(let i=0;i<100;i++){
    p.story.chest=null;
    C.tickChest(p,0);
    const random=[(i+.5)/100,.999];
    const chest=C.tickChest(p,3*hour,regions,()=>random.shift());
    const item=Object.keys(chest.loot)[0];
    const expected=i<25?(legacy||high>=3?i<18?'base':i<24?'ur':'hur':undefined):
      i<35?(legacy||high>=7?i<33?'dew':'flow':undefined):i<36?'stash':i<56&&regions.length?'mat'+regions.at(-1):undefined;
    eq(item,expected);eq(random.length,item?.startsWith('mat')?0:1);
    if(!item){empty++;continue;}
    const name=item.startsWith('mat')?'materials':item;
    observed[name]=(observed[name]||0)+1;
  }
  eq(empty,miss);
  for(const row of preview.rows)eq(observed[row.id]||0,row.available?row.chance:0);
}
// Expected baseline rates frozen from 1.3.306: verify exact multipliers
// even between the original anchors, whose displayed values were cent-rounded.
const baselineRates=[[1,0,0],[2,12,.5],[5,18,.75],[10,25,1],[20,35,1.25],[30,45,1.5],[50,55,2],[70,61,2.2]];
for(let n=2;n<=70;n++){
  const i=baselineRates.findIndex(r=>r[0]>=n),a=baselineRates[i-1],b=baselineRates[i];
  eq(C.chestRate(n),[1,2].map(k=>Math.round((a[k]+(b[k]-a[k])*(n-a[0])/(b[0]-a[0]))*100)*(k===1?5:10)/100));
  const p={story:{high:n}};
  C.tickChest(p,0);
  const c=C.tickChest(p,hour);
  eq(C.chestRate(n),[c.gems,c.stars].map(v=>v/(100*hour)));
}
{
  const p=start();p.story.high=20;C.tickChest(p,0);
  C.tickChest(p,8/3*hour);C.takeChest(p);
  C.tickChest(p,3*hour,[3],()=>.4);save();
  const q=importSave(exportSave());
  eq(q.story.chest.loot,{mat3:1});
  C.tickChest(q,60*hour,[3],()=>.2);
  eq(q.story.chest.stored,24*hour);eq(q.story.chest.rare,8/3*hour);
  eq(q.story.chest.loot,{mat3:1,ur:7});
  C.takeChest(q);C.takeChest(q);save();
  eq(reload().story.materials,{3:1});eq(load().pets.eggs.ur,7);
  C.tickChest(load(),60*hour+20*60000,[3],()=>.35);
  eq(load().story.chest.loot,{stash:1});
}
console.log("PASS chest rates 2-70, 700 gated roll buckets, rare rollover, full chest import and claim");
{
  const p=start();p.story.high=2;
  let reads=0;
  const regions=()=>{reads++;return [3];};
  C.tickChest(p,0,regions);
  eq(C.nextChestUpdate(p,0),60000);
  C.tickChest(p,60000,regions);
  eq(C.nextChestUpdate(p,60000),11*60000);
  C.tickChest(p,2*hour,regions);
  eq(C.nextChestUpdate(p,2*hour),hour);eq(reads,0);
  C.tickChest(p,3*hour,regions,()=>.4);
  eq(reads,1);eq(p.story.chest.loot,{mat3:1});
  C.tickChest(p,24*hour,regions,()=>.99);
  eq(C.nextChestUpdate(p,24*hour),0);
  C.takeChest(p);
  eq(C.nextChestUpdate(p,24*hour),60000);
  eq(C.nextChestUpdate(p,23*hour),hour+60000);
}
console.log('PASS chest scheduled wakeups, lazy region reads, cap, receipt and rollback');

{
  const p=start();p.story.high=20;C.tickChest(p,0);
  const c=p.story.chest;
  Object.assign(c,{at:600*hour,stored:24*hour,rare:7/2*hour,gems:31*100*hour+50*hour,stars:3*100*hour+25*hour,rolls:7,loot:{base:2,mat3:1}});
  save();
  const q=importSave(exportSave());const before=q.tokens,oldGems=q.story.chest.gems,oldStars=q.story.chest.stars;
  let draws=0;const random=()=>{draws++;return .19;};
  // No time elapses when a previously full old chest upgrades.
  C.tickChest(q,600*hour,[3],random);eq([q.story.chest.gems,q.story.chest.stars],[oldGems,oldStars]);
  eq(q.story.chest.rare,hour/2);eq(q.story.chest.rolls,8);eq(draws,1);
  eq(q.story.chest.loot,{base:2,mat3:1,ur:1});
  save();const upgraded=importSave(exportSave());
  C.tickChest(upgraded,640*hour,[3],random);eq(draws,1);
  C.takeChest(upgraded);eq(upgraded.tokens-before,31);eq(upgraded.story.chest.gems,50*hour);
  C.takeChest(upgraded);eq(upgraded.tokens-before,31);
  eq(upgraded.story.chest.rare,hour/2);
  // New income accrues at the new rate, without multiplying old fractions.
  C.tickChest(upgraded,641*hour,[3],random);
  eq(upgraded.story.chest.gems,17550*hour);eq(upgraded.story.chest.stars,1275*hour);
}
console.log("PASS old 3.5-hour rare remainder, full 24h preserved balances, import/reload, no duplicate roll");
