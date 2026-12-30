import assert from 'node:assert/strict';
globalThis.document={createElement:()=>({getContext:()=>({})})};
const {petRate,capHours,homeTick,harvest,homeSave,homeState}=await import('../web/js/home.js');
const {WORKSHOP,workshopBuy}=await import('../web/js/world.js');
import {load,save,mineState} from '../web/js/save.js';
import {petState} from '../web/js/petsave.js';
import {saveManager} from '../web/js/savemanager.js';
const store=new Map(),key='ai-girls-dungeon-v1';
globalThis.localStorage={get length(){return store.size},key:i=>[...store.keys()][i],getItem:k=>store.get(k)??null,setItem:(k,v)=>store.set(k,String(v)),removeItem:k=>store.delete(k)};
const H=3600000,t=Date.now()-72*H,bossDay=Object.fromEntries(Array.from({length:7},(_,i)=>[i,"2026-12-1"]));
const pets=Array.from({length:5},(_,i)=>({uid:'p'+i,id:'dragon',q:5,skin:'flow',stage:3,xp:9999,traits:[['dmg',20],['rate',20],['cd',20]],t:1}));
store.set(key,JSON.stringify({name:'QA',chars:['deepseek','gpt'],sel:'deepseek',tokens:5000,pets:{v:2,list:pets,pool:0,eggs:{},slots:[]},mine:{stars:0}}));
saveManager.hooks.invalidate(); const st=petState(),h={v:1,lv:{farm:4,hut:3,store:3},slots:st.list.map((p,i)=>({uid:p.uid,mat:i,t,acc:0}))};
assert.equal(st.list.length,5);assert.equal(capHours(h),48);
assert.equal(petRate({q:0,stage:1},{lv:{hut:0}}),1);
const max=petRate({q:5,stage:3},h);assert(Math.abs(max-5.985)<1e-9);
for(let hut=0;hut<=3;hut++)for(let q=0;q<=5;q++)for(let stage=1;stage<=3;stage++){const r=petRate({q,stage},{lv:{hut}});assert(r>=1&&r<=max+1e-9);}
homeTick(h,t+24*H,bossDay);assert(h.slots.every(s=>Math.abs(s.acc-max*24)<1e-8));
homeTick(h,t+72*H,bossDay);assert(h.slots.every(s=>Math.abs(s.acc-max*48)<1e-8));
h.slots[0].acc=864;homeTick(h,Date.now(),bossDay);assert.equal(h.slots[0].acc,864);homeSave(h);assert.equal(homeState().slots[0].acc,864);
const mats=Array(7).fill(0),got=harvest(h,mats,bossDay);assert.deepEqual(got,[864,287,287,287,287,0,0]);assert(h.slots.every(s=>s.acc<1));assert(harvest(h,mats,bossDay).every(n=>n===0));
const g={players:[],map:{},ws:{mats:Array(7).fill(500),loot:{},opened:new Set(),fog:new Uint8Array(8),gates:new Set(),cracked:[]}};
const expected={pool:32,ur:40,stars:25,egg_ur:80,hur:80,egg_hur:200,title:240,pool2:96,ur3:100,hur3:220,egg_hur2:180,title2:240};
for(const o of WORKSHOP){
 assert.equal(o.cost.reduce((a,b)=>a+b,0),expected[o.id]);
 g.ws.mats=Array(7).fill(500);const pre=g.ws.mats.slice();
 assert.equal(workshopBuy(g,o),null);assert.deepEqual(g.ws.mats,pre.map((n,i)=>n-(o.cost[i]||0)));
 if(o.once){assert.equal(workshopBuy(g,o),'已兑换');}
 else {g.ws.mats=Array(7).fill(0);assert.equal(workshopBuy(g,o),'材料不足');assert(g.ws.mats.every(n=>n===0));}
}
console.log('PASS 72 rate combinations; 24h/48h cap, grandfathered 864, harvest twice, all 12 exchange charges and insufficient/one-time guards; max per day',max*24*5);
