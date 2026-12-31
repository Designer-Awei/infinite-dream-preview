import assert from 'node:assert/strict';
import * as C from '../web/js/campaign.js';
import {load,save,settleOnce,mineState,exportSave,importSave} from '../web/js/save.js';
import {saveManager} from '../web/js/savemanager.js';
import {MAP_ORDER,PACT_MAX,pactLevel} from '../web/js/data.js';
const memory=new Map(), KEY='ai-girls-dungeon-v1';
globalThis.localStorage={setItem:(k,v)=>memory.set(k,String(v)),getItem:k=>memory.get(k)??null,removeItem:k=>memory.delete(k)};
function fresh(data){memory.clear();if(data)memory.set(KEY,JSON.stringify(data));saveManager.hooks.invalidate();return load();}
function reload(){saveManager.hooks.invalidate();return load();}
const eq=assert.deepEqual;
let m=fresh();
eq(pactLevel(C.fullPact()),PACT_MAX);
eq( C.completeTrialStage(m,'grass',1),[]);m.story.high=10;m.story.cinema='pending';
eq(C.completeTrialStage(m,'grass',1),[]);m.story.cinema=null;
eq(C.completeTrialStage(m,'ice',1),[]);eq(C.completeTrialStage(m,'grass',3),[]);
const bank=m.tokens;eq(C.completeTrialStage(m,'grass',1).length,1);eq(m.pets.eggs.ur,1);
eq(m.story.trialReceipts,[{map:"grass",step:1,credited:false,mastery:0,newTitle:false}]);
eq(C.completeTrialStage(m,'grass',1),[]);eq(m.pets.eggs.ur,1);
eq(C.completeTrialStage(m,'grass',2),[]);eq(C.completeTrialStage(m,'grass',3).length,1);
eq(m.tokens,bank+1000);eq(m.pets.eggs.hur,1);eq(m.story.high,10);
m.story.high=70;
for(let step=4;step<=10;step++)C.completeTrialStage(m,'grass',step);
for(const id of MAP_ORDER.slice(1)){
  for(let step=1;step<=10;step++)C.completeTrialStage(m,id,step);
  eq(C.completeTrialStage(m,id,10),[]);
}
eq(m.tokens-bank,77000);eq(m.pets.eggs.ur,7);eq(m.pets.eggs.hur,21);eq(m.mine.cards,14);
eq(C.mastered(m),7);eq(C.guardPercent(m),30);assert(m.titles.own.nightmare&&m.titles.own.eternal);
eq(m.story.high,70);eq(m.story.trialReceipts.length,35);eq(m.story.trialReceipts.filter(r=>r.newTitle).map(r=>r.mastery),[1,7]);eq(m.story.trialReceipts.at(-1),{map:MAP_ORDER.at(-1),step:10,credited:false,mastery:7,newTitle:true});save();
m=importSave(exportSave());eq(m.story.trialReceipts.length,35);eq(C.mastered(m),7);eq(C.completeTrialStage(m,'grass',10),[]);
const old=JSON.parse(JSON.stringify(m));
delete old.story.trialReceipts;
delete old.story.trialHigh;delete old.story.buildZone;delete old.story.trialEnabled;
old.story.high=20;old.story.paid={grass:[4,8,12,16,19],ice:[4,8]};old.pactBest={grass:19,ice:8,endless:19};old.story.keep=['pierce'];old.story.pool=['pierce'];
const oldBank=old.tokens;const oldEarned=JSON.stringify(old.pets.eggs);m=fresh(old);
eq(m.story.keep,[]);eq(m.story.pool,[]);eq(m.story.buildZone,2);
eq(C.trialProgress(m,'grass'),10);eq(C.trialProgress(m,'ice'),3);
eq(m.tokens,oldBank);eq(JSON.stringify(m.pets.eggs),oldEarned);
eq(C.mastered(m),1);eq(C.guardPercent(m),15);eq(m.story.trialReceipts,[]);
eq(C.completeTrialStage(m,'ice',3),[]);eq(C.completeTrialStage(m,'ice',4),[]);
eq(C.completeTrialStage(m,'ice',5).length,1);eq(m.tokens,oldBank+2000);
save();m=reload();eq(C.trialProgress(m,'ice'),5);eq(C.completeTrialStage(m,'ice',5),[]);
m=fresh();m.story.high=10;m.story.credit=[4];const bankCredit=m.tokens;C.completeTrialStage(m,'grass',1);eq(m.pets.eggs.ur,0);eq(m.tokens,bankCredit);eq(m.story.trialReceipts,[{map:'grass',step:1,credited:true,mastery:0,newTitle:false}]);
m=fresh();m.story.high=8;m.story.buildZone=0;m.story.keep=['pierce'];m.story.pool=['pierce'];
C.advance(m,9,{pierce:1,crit:1},mineState(),[]);eq(m.story.keep,['pierce']);assert(m.story.pool.includes('crit'));
C.advance(m,10,{pierce:1,crit:1},mineState(),[]);eq(m.story.keep,[]);eq(m.story.pool,[]);eq(m.story.buildZone,1);
m.story.cinema=null;
C.advance(m,11,{ult_charge:1},mineState(),[]);eq(m.story.keep,[]);eq(m.story.pool,['ult_charge']);eq(m.story.pending,false);
m.story.keep=['ult_charge'];C.advance(m,12,{ult_charge:1},mineState(),[]);eq(m.story.keep,['ult_charge']);
for(let n=13;n<=69;n++){
  C.advance(m,n,{ult_charge:1},mineState(),[]);
  if(n%10===0){eq(m.story.keep,[]);eq(m.story.pool,[]);}
}
save();m=reload();eq(m.story.buildZone,6);
console.log('PASS 70 sequential trial stages, 35 milestones, seven title/mastery gates, duplicate/out-of-order denial, old rewards/assets and same-/cross-scene build, export/import');
