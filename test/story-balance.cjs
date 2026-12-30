// Headless Chrome, unmodified player stats, damage, map collision, timers and AI.
// Skip walking through cleared rooms and shopping. This is a scripted combat
// baseline; a timeout can be bad pathfinding and is not counted as a death.
module.exports=async(page,seed)=>{
  return page.evaluate(async seed=>{
    const random=Math.random;let state=seed;Math.random=()=>((state=(Math.imul(1664525,state)+1013904223)>>>0)/4294967296);
    const {flowDir,flowField}=await import("./js/map.js"), {Game,applyCard}=G;
    const order=['multishot','pierce','cd_down','ult_charge','atk_up','crit','bounce','range_up','vamp','hp_up'];
    const rank=id=>id.startsWith("ev_")?-2:order.includes(id)?order.indexOf(id):20;
    const results=[];m.story.keep=[];m.story.pool=[];
    try{
      for(const n of [1,2,3,4,5,6,7,8,9,10,11,20,30,40,50,60,70]){
        m.story.high=n-1;
        const kit=S.makeKit("deepseek");
        kit.level=n<=10?1:Math.min(7,Math.floor(n/10)+1);
        const g=new Game({mode:"solo",seed:seed*311+n,fx:{spawn(){},clearAll(){},update(){}},opt:{map:C.stage(n).map,stage:n,noRift:true}});
        g.addPlayer({id:1,cid:"deepseek",local:true,kit});
        const p=g.players[0];
        g.onUi=()=>{};g.startRun();
        for(const [id,count]of Object.entries(C.expanded(m.story.keep,p.cid)))for(let k=0;k<count;k++)applyCard(g,p,id);
        g.applyLoadouts();
        const combat=new Set();let first=0,used=new Set(), nav, last, turns=0;
        for(let k=0;k<30*450;k++){
          if(g.phase==="over"||g.phase==="win"||p.dead)break;
          if(g.cardOffers[1]){
            const id=g.cardOffers[1].slice().sort((x,y)=>rank(x)-rank(y))[0];
            if(id.startsWith("ev_")&&!first)first=g.roomIdx+1;
            g.pickCard(1,id);
          }
          if(g.phase==="shop"||g.phase==="event"||(g.phase==="portal"&&!p.startCards&&!g.timers.some(t=>t.t<.45))){
            if(g.roomIdx===6){g.victory();break;}
            const opts=g.routeNext();
            g.advance(opts.find(j=>["combat","challenge","treasure"].includes(g.route.cols[g.roomIdx+1][j].kind))??opts[0]);continue;
          }
          if(g.chest&&!g.chest.opened)g.openChest(p);
          const alive=g.enemies.filter(e=>!e.dead&&e.spawnT<=0);
          const dist=e=>Math.hypot(p.x-e.x,p.y-e.y);
          const target=alive.sort((a,b)=>dist(a)-dist(b))[0];
          const input=p.input;
          input.atk=!!target;input.skill=!!target&&p.skillCd<=0;input.ult=!!target&&p.ult>=1;
          input.mx=input.my=0;
          if(target){
            combat.add(g.roomIdx);
            if(Object.keys(p.cards).some(id=>id.startsWith("ev_")))used.add(g.roomIdx);
            const d=dist(target)||1,dx=(target.x-p.x)/d,dy=(target.y-p.y)/d;
            if(k%12===0||last!==target){nav=flowField(g.map,[target]);last=target;}
            const dir=flowDir(g.map,nav,p.x,p.y)||[dx,dy];
            const wish=d<105?-.95:d>165?1:0;
            input.mx=wish>0?dir[0]:wish*dx-dy*.83;
            input.my=wish>0?dir[1]:wish*dy+dx*.83;
            if(k%210<28){input.mx=dx;input.my=dy;}
            input.dash=d<55||g.bullets.some(b=>b.side==="e"&&dist(b)<34);
            turns++;
          }
          g.update(1/30);
        }
        const win=g.phase==="win";
        if(win){
          m.story.high=n;
          C.remember(m,p.cards);
          m.story.keep=[];
          for(const id of m.story.pool.slice().sort((x,y)=>rank(x)-rank(y)))if(C.used(m.story.keep)+C.cost(id)<=C.capacity(m))m.story.keep.push(id);
        }
        results.push([n,win?"win":g.phase==="over"||p.dead?"loss":"timeout",g.roomIdx+1,Math.round(g.time),first,used.size,g.runStats.kills,p.hp,g.phase,g.enemies.filter(e=>!e.dead).map(e=>e.type)]);
      }
    }finally{Math.random=random;}
    return results;
  },seed);
};
