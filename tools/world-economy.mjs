// Offline balance worksheet. Node 22+, no player save or changes to game data.
// The reward formulas for nodes, bosses and chests mirror worldUpdate/worldKilled/openWorldChest.
import { rng } from "../web/js/util.js";
import { PET_ORDER, DEX_TOTAL, FUSE, SHINY_CHANCE, SKIN_POOL, rainbowChance } from "../web/js/petdata.js";
import { T } from "../web/js/data.js";
globalThis.document = { createElement: () => ({ getContext: () => ({}) }) };
const { getWorld, MATS, WORKSHOP } = await import("../web/js/world.js");
const { BUILD, petRate, slotCount, capHours } = await import("../web/js/home.js");
const m = getWorld();
const regions = MATS.map(({name}, i) => {
  const boxes = m.chests.filter(c => m.biome[Math.floor(c.y/T)*m.W + Math.floor(c.x/T)] === i);
  const gold = boxes.filter(c => c.gold).length, plain = boxes.length-gold;
  const nodes = m.nodes.filter(n => n.b === i);
  const daily = nodes.reduce((s,n) => s+2+(n.id*7)%2,0);
  const boss = m.bosses.filter(b => b.region === i).length*10;
  return {name,plain,gold,nodes:nodes.length,daily,boss,first:daily+boss+gold*5+plain*2};
});
console.table(regions);
const costs = Object.values(BUILD).flatMap(b=>b.cost.filter(Boolean));
console.log("All buildings:",Array.from({length:5},(_,i)=>costs.reduce((sum,c)=>sum+c[i],0)));
for (const [farm,hut,store,stage,q] of [[1,0,0,1,0],[2,1,1,2,2],[4,3,3,3,4],[4,3,3,3,5]]) {
  const h={lv:{farm,hut,store}}, rate=petRate({stage,q},h), slots=slotCount(h);
  const yieldAfter = hours => slots*Math.floor(rate*Math.min(hours,capHours(h)));
  console.log({farm,hut,store,stage,q,hour:rate*slots,five:yieldAfter(5),day:yieldAfter(24),full:yieldAfter(48)});
}
const offer = id => WORKSHOP.find(o=>o.id===id);
for(const key of ["daily","first"]) {
  const stock = regions.map(r => key==="daily" ? r.daily+r.boss : r.first);
  for(const id of ["egg_ur","egg_hur2"]) {
    const qty = Math.min(...offer(id).cost.map((c,i)=>c ? Math.floor(stock[i]/c) : Infinity));
    console.log(key,id,qty);
  }
}
// Model only discovery (not quality, stats, animation time or play speed). Keep first pet equipped.
// Hold back rainbows except to try an unrecorded species as primary. Merge other pets in pairs,
// choosing the primary with more missing colours. All spent pets stay in the dex.
const random=rng(20261228), samples=10000;
function run(fusion) {
  const seen = new Set(), best = {}, bag = [];
  let rb=0, first, allFlow, flows=0, fusions=0;
  const missing = id => SKIN_POOL[id].length-(best[id]||0);
  const haveFlow = id => seen.has(id+"/flow");
  function add(id, chance, inherit=false) {
    const hit=random()<rainbowChance(rb);
    rb=hit ? 0 : rb+1;
    const skin=hit||inherit ? "flow" : random()<chance ? random.pick(SKIN_POOL[id]) : "base";
    const key=id+"/"+skin;
    if(!seen.has(key)) {
      if(skin==="flow") flows++;
      else if(skin!=="base") best[id]=(best[id]||0)+1;
      seen.add(key);
    }
    return {id,skin};
  }
  for(let count=1; count<=6000; count++) {
    const p=add(random.pick(PET_ORDER),SHINY_CHANCE);
    if(fusion && count>1) {
      bag.push(p);
      const a=bag.find(x=>!haveFlow(x.id)), b=bag.find(x=>x.skin==="flow");
      let main,sub;
      if(a && b) { main=a; sub=b; }
      else [main,sub]=bag.filter(x=>x.skin!=="flow").sort((x,y)=>missing(y.id)-missing(x.id));
      if(sub) {
        bag.splice(bag.indexOf(main),1);
        bag.splice(bag.indexOf(sub),1);
        const id=random()<FUSE.mainKind ? main.id : sub.id;
        const shiny=Number(main.skin!=="base")+Number(sub.skin!=="base");
        bag.push(add(id,FUSE.shiny[shiny],sub.skin==="flow"));
        fusions++;
      }
    }
    if(flows && !first) first=count;
    if(flows===PET_ORDER.length && !allFlow) allFlow=count;
    if(seen.size===DEX_TOTAL) return {first,allFlow,complete:count,fusions};
  }
  throw Error("simulation limit");
}
for(const fusion of [false,true]) {
  const rows=Array.from({length:samples},()=>run(fusion));
  console.log({fusion,samples});
  for(const key of Object.keys(rows[0])) {
    const sorted=rows.map(row=>row[key]).sort((a,b)=>a-b);
    console.log(key,"P10/50/90",...[.1,.5,.9].map(p=>sorted[Math.ceil(p*samples)-1]));
  }
  for(const n of [30,50,80,100,150,180]) console.log(n,"eggs, full dex:",rows.filter(row=>row.complete<=n).length/samples);
}
