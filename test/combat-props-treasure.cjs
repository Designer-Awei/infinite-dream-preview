const {chromium}=require(process.env.PLAYWRIGHT_MODULE||'../.cache/qa/node_modules/playwright');
const assert=require('node:assert/strict'),path=require('node:path');
(async()=>{
 const b=await chromium.launch({channel:'chrome',args:['--mute-audio']});
 try{
  const ctx=await b.newContext({viewport:{width:804,height:360},deviceScaleFactor:3,hasTouch:true,isMobile:true});
  const p=await ctx.newPage(),errors=[];p.on('pageerror',e=>errors.push(e.message));
  await p.goto(process.env.PREVIEW_URL||'http://127.0.0.1:8972/');await p.locator('.play-btn').waitFor({timeout:90000});
  await (await ctx.newCDPSession(p)).send('Emulation.setCPUThrottlingRate',{rate:16});
  const result=await p.evaluate(async()=>{
   const {Game,applyCard}=await import('./js/game.js'),{FxLayer}=await import('./js/fx.js'),{castUlt,fireAttack}=await import('./js/skills.js');
   const M=await import('./js/map.js'),C=await import('./js/codex.js'),D=await import('./js/data.js'),U=await import('./js/ui.js'),I=await import('./js/icons.js');
   const ok=(v,msg)=>{if(!v)throw Error(msg)},near=(a,b)=>Math.abs(a-b)<1e-7;
   const make=(cid='gpt',opt={})=>{const g=new Game({fx:new FxLayer(),seed:17,opt}),q=g.addPlayer({id:1,cid,local:true,kit:{tal:{},eq:{},cards:[],core:false}});g.startRun();g.map.t.fill(0);g.map.crates={};g.enemies=[];g.phase='fight';g.waveDelay=999;q.x=80;q.y=176;return[g,q]};
   const prop=(g,x,y,t=M.CRATE,hp=t===M.CRATE?30:12)=>{const i=y*g.map.W+x;g.map.t[i]=t;g.map.crates[i]={hp};return i};
   const wall=(g,x,y)=>{const i=y*g.map.W+x;g.map.t[i]=M.WALL;return i};
   const hp=(g,i)=>g.map.crates[i].hp;
   const beamRows=[];
   for(const n of [1,2,3,5]){
    const [g,q]=make();
    for(let i=0;i<Math.min(2,n-1);i++)applyCard(g,q,'multishot');
    if(n===5){applyCard(g,q,'pierce');applyCard(g,q,'ev_storm')}
    const hits=[];g.hit=(e,d,src)=>hits.push({d,owner:src.p.id});
    castUlt(g,q,0,null);g.enemies=[{id:77,x:120,y:168,r:12,hp:999,marks:{},spawnT:0}];g.lines.length=0;
    fireAttack(g,q,0,null);ok(g.lines.length===n,'beam count '+n);
    ok(new Set(g.lines.map(l=>Math.atan2(l.y1-l.y0,l.x1-l.x0).toFixed(4))).size===n,'unique ray angles');
    ok(hits.length===n&&hits.every(h=>near(h.d,D.CHARS.gpt.atk.dmg*1.6*(n>1?.8:1))&&h.owner===1),'per-ray damage '+n+JSON.stringify(hits));
    beamRows.push({n,hits:hits.length,damage:hits[0].d});
    q.buff.ultOn=0;g.bullets=[];fireAttack(g,q,0,null);ok(g.bullets.length===n,'ordinary attack unchanged');
   }
   {
    const [g,q]=make();for(let i=0;i<2;i++)applyCard(g,q,'multishot');applyCard(g,q,'ev_storm');q.buff.ultOn=6;
    const blocked=prop(g,7,3,M.CRATE,100),unblocked=prop(g,7,6,M.BARREL,100),wallId=wall(g,5,4);
    fireAttack(g,q,0,null);ok(hp(g,blocked)===100&&hp(g,unblocked)<100&&g.map.t[wallId]===M.WALL,'per-ray cover');
    ok(g.lines.filter(l=>l.x1<220).length>0&&g.lines.filter(l=>l.x1>240).length>0,'separate blocked and open rays');
    const before=hp(g,unblocked);g.mode='client';fireAttack(g,q,0,null);ok(hp(g,unblocked)===before,'client prediction may not damage props');
   }
   // The sprite itself has a 28x35 solid body; verify all four visible edges,
   // a round projectile corner, previous invisible tile space and high speed.
   const [g,q]=make('deepseek');const box=prop(g,5,5,M.CRATE,100);
   const [l,t,r,bot]=M.propRect(5,5,M.CRATE);
   ok(JSON.stringify([l,t,r,bot])===JSON.stringify([162,154,190,189]),'actual art bounds');
   const sprite=M.crateSprite('crate'),data=sprite.getContext('2d').getImageData(0,0,sprite.width,sprite.height).data;let xmin=99,ymin=99,xmax=-1,ymax=-1;
   for(let y=0;y<sprite.height;y++)for(let x=0;x<sprite.width;x++)if(data[(y*sprite.width+x)*4+3]){xmin=Math.min(xmin,x);ymin=Math.min(ymin,y);xmax=Math.max(xmax,x);ymax=Math.max(ymax,y)}
   ok(JSON.stringify([xmin,ymin,xmax+1,ymax+1])===JSON.stringify([2,2,30,37]),'sprite alpha bounds');
   const hit=(x,y,r=0)=>M.propHitsAlong(g.map,x,y,x,y,r).some(v=>v.i===box);
   for(const [x,y] of [[l,t],[r,bot],[l,171],[r,171],[176,t],[176,bot]])ok(hit(x,y),'visible edge '+[x,y]);
   for(const [x,y]of [[l-.1,171],[r+.1,171],[176,t-.1],[176,bot+.1],[l-1,t-1]])ok(!hit(x,y),'invisible edge '+[x,y]);
   ok(hit(l-1,t-1,1.5)&&!hit(l-1,t-1,1.3),'round projectile corner');
   const shot=(y,dt=.2)=>{g.bullets=[g.mkBullet(q,{x:140,y,h:20,a:0,spd:300,dmg:5,elem:'water',kind:'deepseek',r:2,life:1})];g.updateBullets(dt)};
   shot(147);ok(hp(g,box)===100&&g.bullets.length===1,'old invisible tile hit rejected');
   shot(187);ok(hp(g,box)===95&&g.bullets.length===0,'visual bottom hit with ground coordinate outside');
   shot(153);ok(hp(g,box)===90,'raised top touched by projectile');
   g.mode='client';shot(187);ok(hp(g,box)===90,'client no mutation');
   // Feet still collide on the original ground tile, not the raised artwork.
   const actor={x:176,y:144,r:5};M.moveCircle(g.map,actor,0,30);ok(near(actor.y,155),'movement unchanged '+actor.y);
   // Claude's initial and periodic field damage apply to both destructibles,
   // even with no living enemy available to select for the random sunbeam.
   const [cg,cp]=make('claude');cp.x=320;cp.y=272;
   const crate=prop(cg,7,8),bar=prop(cg,12,8,M.BARREL),outside=prop(cg,16,8),w=wall(cg,10,6);
   castUlt(cg,cp,0,null);ok(hp(cg,crate)===10&&cg.map.crates[bar].dead&&hp(cg,outside)===30,'initial domain props');
   cg.updateZones(.61);ok(hp(cg,crate)===2,'periodic damage without enemies');cg.updateZones(.61);ok(cg.map.crates[crate].dead,'field destroys crate');
   ok(hp(cg,outside)===30&&cg.map.t[w]===M.WALL,'range/wall unchanged');
   const [mg,mp]=make('claude');mp.x=320;mp.y=272;mp.core=1;const moving=prop(mg,15,8,M.CRATE,100),enemy=mg.spawnEnemy('slime',mp.x+210,mp.y);enemy.spawnT=0;enemy.hp=10000;castUlt(mg,mp,0,null);ok(hp(mg,moving)===100,'outside first');
   for(let i=0;i<25;i++)mg.updateZones(.1);ok(hp(mg,moving)<100,'moving core domain hits props at current location');
   // Treasure pool: each seeded permutation has all three and repeats only
   // after three treasure rooms. Same seed gives same result.
   const types=['slime_gold','jelly_aurora','skull_obsidian'],dist={};
   for(let seed=0;seed<2000;seed++){const picks=[0,1,2].map(i=>C.treasureRareOf(seed,i));ok(new Set(picks).size===3&&picks.every(x=>types.includes(x)),'treasure rotation');ok(C.treasureRareOf(seed,3)===picks[0],'cycle');dist[picks[0]]=(dist[picks[0]]||0)+1;}
   const spawned=[];
   for(const map of D.MAP_ORDER){
    const [tg,tp]=make('claude',{map});tg.room={kind:'combat',waves:[['slime']],treasure:true};tg.wave=-1;tg.raresSeen=2;tg.enemies=[];tg.spawnWave();
    const rare=tg.enemies.filter(e=>e.def.rare);ok(rare.length===1,'guaranteed treasure across cap '+map);
    const rr=rare[0],rewardMap=C.treasureCurioMap(map,rr.def.rare);tg.kill(rr,tp);
    ok(tg.curiosFound.length===1&&C.CURIOS[tg.curiosFound[0]].map===rewardMap,'correct curio reward '+map);
    spawned.push({map,type:rr.type,rewardMap});
    tg.room={kind:'combat',waves:[['slime']]};tg.wave=-1;tg.enemies=[];tg.spawnWave();ok(tg.enemies.every(e=>!e.def.rare),'regular rare cap retained');
   }
   // Show the real selection card for the visual check, not a standalone asset.
   const [ig,ip]=make('claude');ip.cards={};U.showCards(ig,ip,['pain_power','hp_up','dodge_crit'],()=>{});
   const [rot,rp]=make('claude',{map:'grass'});rot.route={cols:[[{kind:'treasure'}],[{kind:'treasure'}],[{kind:'treasure'}]],path:[0,0,0],at:0};
   const rotation=[];for(let n=0;n<3;n++){rot.roomIdx=n;rot.room={kind:'combat',waves:[['slime']],treasure:true};rot.wave=-1;rot.enemies=[];rot.spawnWave();rotation.push(rot.enemies.find(e=>e.def.rare).type)}
   ok(new Set(rotation).size===3,'live treasure rotation');
   window.__propBench=()=>{const b=make('deepseek')[0],q=b.players[0];for(let i=0;i<24;i++)prop(b,4+i%8,4+Math.floor(i/8));const samples=[];for(let f=0;f<120;f++){b.bullets=Array.from({length:150},(_,i)=>b.mkBullet(q,{x:80+(i%15)*20,y:80+Math.floor(i/15)*20,h:20,a:(i%8)*.785398,spd:300,dmg:0.1,elem:'water',kind:'deepseek',r:2,life:1}));const start=performance.now();b.updateBullets(1/60);samples.push(performance.now()-start);}samples.sort((a,b)=>a-b);return{p95:samples[Math.ceil(samples.length*.95)-1],max:samples.at(-1),frames:samples.length,bullets:150}};
   return {beamRows,crateVisualBounds:[l,t,r,bot],spriteAlpha:[xmin,ymin,xmax+1,ymax+1],normalHits:true,claudeArea:true,coreMoving:true,treasureCounts:dist,spawned,rotation};
  });
  console.log(JSON.stringify(result));
  // Actual icon render (the card UI signature may vary; capture native icon if not shown).
  await p.locator('.cards-modal .card2').first().waitFor();assert((await p.locator('.cards-modal .card2').first().innerText()).includes('以痛为力'));await p.waitForTimeout(550);await p.locator('.cards-modal .card2').first().screenshot({path:'.cache/qa/blood-dagger.png'});
  console.log('prop update 16x',await p.evaluate(()=>__propBench()));assert.deepEqual(errors,[]);
  await ctx.close();
 }finally{await b.close();}
})().catch(e=>{console.error(e);process.exit(1)});
