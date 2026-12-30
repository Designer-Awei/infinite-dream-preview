import assert from 'node:assert/strict';
import {normalizePets,releaseXP,PET_CAPACITY} from '../web/js/petdata.js';
import {incubate,hatchNow,hatchEgg,hatchSlot,speedSlot,warehouseSpace,releasePet,petState} from '../web/js/petsave.js';
import {load,save,exportSave,importSave} from '../web/js/save.js';
import {saveManager} from '../web/js/savemanager.js';
import {encodeSave} from '../web/js/saveformat.js';
const records=new Map(), key='ai-girls-dungeon-v1', home='ai-girls-dungeon-home-v1';
globalThis.localStorage={get length(){return records.size},key:i=>[...records.keys()][i],getItem:k=>records.get(k)??null,setItem:(k,v)=>records.set(k,String(v)),removeItem:k=>records.delete(k)};
const pet=(i,n)=>({uid:'p'+i.toString(36),id:'dragon',stage:1,xp:i%300,q:i<5?5:i<7?0:i===n-1?0:2,skin:i<5?'flow':i<7?'gold':null,traits:i<5?[['dmg',20],['rate',20],['cd',20]]:[['dmg',4],['rate',4]],lock:false,t:1});
function seed(n,slots=[]){
 records.clear();const list=Array.from({length:n},(_,i)=>pet(i,n));
 records.set(key,JSON.stringify({name:'仓库隔离测试',tokens:88,chars:['deepseek','gpt'],sel:'deepseek',loadout:{},pets:{v:2,list,equipped:null,pool:100,eggs:{base:5,ur:3,hur:2},slots},mine:{stars:500}}));
 records.set(home,JSON.stringify({v:1,lv:{farm:1},slots:n>27?[{uid:list.at(-1).uid,mat:0,t:1,acc:0}]:[]}));
 saveManager.hooks.invalidate();return list;
}
for(const n of [26,27,28,2500]){
 const original=seed(n),m=load(),state=m.pets,ids=new Set(state.list.map(p=>p.uid));
 assert.equal(state.list.length,Math.min(n,PET_CAPACITY));
 assert.equal(state.list.filter(p=>p.q===5).length,5);
 assert(state.list.some(p=>p.uid==='p5'&&p.skin==='gold')&&state.list.some(p=>p.uid==='p6'&&p.skin==='gold'));
 const expected=100+original.filter(p=>!ids.has(p.uid)).reduce((a,p)=>a+releaseXP(normalizePets({list:[p]}).list[0]),0);
 assert.equal(state.pool,expected);
 if(n>27)assert.equal(JSON.parse(records.get(home)).slots.length,0);
 save(); const code=exportSave(); saveManager.hooks.invalidate();assert.equal(load().pets.pool,expected);
 importSave(code);assert.equal(load().pets.pool,expected);
 console.log('PASS warehouse migration',n,'->',state.list.length,'pool',expected);
}
// Full or nearly full: timer slots never reserve physical pet places.
seed(26);assert.equal(warehouseSpace().available,1);
assert(incubate('ur').ok&&incubate('base').ok&&incubate('hur').ok);
assert.equal(warehouseSpace().available,1);assert.equal(warehouseSpace().pending,3);
assert(!incubate('base').ok);assert(hatchNow('base').ok);
assert.equal(petState().list.length,27);assert.equal(load().mine.stars,450);
assert(!hatchNow('base').ok&&hatchEgg('base')===null);
seed(27);assert(incubate('base').ok&&incubate('ur').ok&&incubate('hur').ok);
assert.equal(warehouseSpace().pending,3);assert.equal(warehouseSpace().free,0);
const blocked=structuredClone(petState()),stars=load().mine.stars;
assert(!incubate('base').ok&&!hatchNow('base').ok&&hatchEgg('base')===null);
assert.deepEqual(petState(),blocked);assert.equal(load().mine.stars,stars);
for(let i=0;i<3;i++){assert(speedSlot(i).ok);assert.equal(hatchSlot(i),null)}
assert.equal(load().mine.stars,150);assert.equal(petState().list.length,27);
const fullSaved=exportSave();importSave(fullSaved);
assert.equal(petState().slots.filter(Boolean).length,3);assert.equal(petState().list.length,27);
assert(releasePet('pa').ok);assert(hatchSlot(1));assert.equal(petState().list.length,27);
assert.equal(hatchSlot(1),null);assert.equal(hatchSlot(0),null);assert.equal(hatchSlot(2),null);
assert(petState().slots[0]&&petState().slots[2]);assert.equal(load().mine.stars,150);
const known=saveManager.export().snapshot;
const extra=structuredClone(known);extra.modules.future={version:1,data:{items:[1]}};
assert.throws(()=>saveManager.prepare(encodeSave(extra).code),e=>e.code==='VERSION');
const bad=structuredClone(known);bad.modules.main.data.pets.list.push(bad.modules.main.data.pets.list[0]);
assert.throws(()=>saveManager.prepare(encodeSave(bad).code),e=>e.code==='STRUCTURE');
assert.equal(load().tokens,88);
const priorPreview=structuredClone(known);
priorPreview.gameVersion='20261230.0251-20da5b';
priorPreview.modules.world.data={v:1,opened:[1],gates:[2],mats:[3,4,5,6,7,8,9],matIds:['grass','ice','lava','isle','desert','forest','cloud'],fog:''};
priorPreview.modules.main.data.characterXP={gpt:123,qwen:330};
priorPreview.modules.main.data.redeemedChars={qwen:true};
priorPreview.modules.main.data.chars.push('qwen');
priorPreview.modules.main.data.sel='qwen';
importSave(encodeSave(priorPreview).code);
assert.equal(load().sel,'qwen');
assert.equal(load().characterXP.qwen,330);
assert.deepEqual(JSON.parse(records.get('ai-girls-dungeon-world-v1')).mats,[3,4,5,6,7,8,9]);
assert.equal(load().pets.list.length,27);
console.log('PASS prior preview recognized character, materials and capped warehouse');

console.log('PASS independent incubation slots, cap, existing eggs, release, no duplicate payouts, unsupported new module & corrupt pet IDs');
