import assert from 'node:assert/strict';
globalThis.document={createElement:()=>({getContext:()=>({})})};
const {petRate,canDispatchMaterial,homeTick,homeSave,homeState,harvest}=await import('../web/js/home.js');
const {petState}=await import('../web/js/petsave.js');
const {saveManager}=await import('../web/js/savemanager.js');
const {loadWorldSave}=await import('../web/js/world.js');
const store=new Map();globalThis.localStorage={getItem:k=>store.get(k)??null,setItem:(k,v)=>store.set(k,String(v)),removeItem:k=>store.delete(k),get length(){return store.size},key:i=>[...store.keys()][i]};
const hour=3600000,now=Date.now(),pets=[0,1].map(i=>({uid:'p'+i,id:'dragon',q:0,stage:1,xp:0,t:1,traits:[]}));
store.set('ai-girls-dungeon-v1',JSON.stringify({name:'QA',tokens:0,chars:['deepseek'],pets:{v:2,list:pets,eggs:{},slots:[]}}));saveManager.hooks.invalidate();
for(let i=0;i<7;i++){
 const days={[i]:'2025-1-2'};
 for(let j=0;j<7;j++)assert.equal(canDispatchMaterial(days,j),i===j);
}
for(const bad of [undefined,{}, {1:null},{1:0},{1:true},{1:'no'}])assert.equal(canDispatchMaterial(bad,1),false);
assert.equal(canDispatchMaterial({7:'2025-1-2'},7),false);
store.set('ai-girls-dungeon-world-v1',JSON.stringify({v:1,bossDay:{0:'2025-1-2'}}));
const days=loadWorldSave().bossDay;
const h={v:1,lv:{farm:1,hut:0,store:0},slots:[{uid:'p0',mat:0,t:now-4*hour,acc:0},{uid:'p1',mat:2,t:now-4*hour,acc:7.5}]};
const [r0,r1]=petState().list.map(p=>petRate(p,h));
const near=(a,b)=>assert(Math.abs(a-b)<1e-7,JSON.stringify([a,b]));
homeTick(h,now,days);near(h.slots[0].acc,4*r0);near(h.slots[1].acc,7.5);
homeSave(h);const loaded=homeState();homeTick(loaded,now+hour,days);near(loaded.slots[0].acc,5*r0);near(loaded.slots[1].acc,7.5);
// first victory settles locked slot first, no retroactive payoff.
days[2]='2026-12-30';homeTick(loaded,now+2*hour,days);near(loaded.slots[0].acc,6*r0);near(loaded.slots[1].acc,7.5+r1);
const mats=Array(7).fill(0);const legacy={...loaded,slots:[{uid:'p1',mat:2,t:now,acc:7.5}]};
assert.deepEqual(harvest(legacy,mats,{}),[0,0,7,0,0,0,0]);assert.equal(legacy.slots[0].acc,.5);
assert.deepEqual(harvest(legacy,mats,{}),Array(7).fill(0));
console.log('PASS 49 independent region unlock checks, old dates persist, locked legacy offline pause, no retroactivity, harvest remains available');
