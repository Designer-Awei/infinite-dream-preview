// Isolated Chrome at 804×360@3 DPR. Stationary-target DPS is a ceiling
// estimate, not a human win-rate. Then use the actual world entry/map and
// render real-time Baku action at 16x CPU throttle.
const {chromium}=require(process.env.PLAYWRIGHT_MODULE||'../.cache/qa/node_modules/playwright');
const assert=require('node:assert/strict'),fs=require('node:fs');
const {createServer}=require('node:http'),path=require('node:path');
(async()=>{
 const dir=path.resolve('web'),server=createServer((req,res)=>{
   const file=path.resolve(dir,'.'+new URL(req.url,'http://localhost').pathname.replace(/\/$/,'/index.html'));
   if(!file.startsWith(dir+path.sep))return res.writeHead(404).end();
   const ext=path.extname(file).slice(1);
   fs.readFile(file,(err,b)=>{if(err)return res.writeHead(404).end();res.setHeader('Content-Type',({html:'text/html',js:'text/javascript',css:'text/css',json:'application/json',woff2:'font/woff2',webp:'image/webp',png:'image/png'})[ext]||'application/octet-stream');res.end(b);});
 });
 await new Promise(r=>server.listen(0,'127.0.0.1',r));
 const browser=await chromium.launch({channel:'chrome',args:['--mute-audio','--disable-background-networking']});
 const ctx=await browser.newContext({viewport:{width:804,height:360},deviceScaleFactor:3,isMobile:true,hasTouch:true});
 const page=await ctx.newPage(),errors=[];
 page.on('pageerror',e=>errors.push(e.stack));
 try{
  await page.goto('http://127.0.0.1:'+server.address().port+'/');
  await page.locator('.play-btn').waitFor({timeout:90000});
  const dps=await page.evaluate(async()=>{
   const {Game,applyCard}=await import('./js/game.js'),D=await import('./js/data.js');
   const {WORLD_DANGER}=await import('./js/world-balance.js');
   const max=Object.fromEntries(D.GACHA.pool.filter(i=>!i.eq).map(i=>[i.id,i.max]));
   const profiles=[
    {name:'entry',cid:'deepseek',kit:{level:2,tal:{t_dmg:1,t_rate:1,t_crit:1},eq:{},cards:[]},cards:[],cubes:0},
    {name:'mid',cid:'gpt',kit:{level:5,tal:{t_dmg:3,t_rate:3,t_crit:3,t_cd:2,t_elite:2},eq:{},cards:[],pet:{id:'dragon',stage:2}},cards:['atk_up','atk_up','multishot','rate_up'],cubes:4},
    {name:'late-meta',cid:'qwen',kit:{level:7,tal:max,eq:{},cards:[],core:true,collection:{dmg:.05,rate:.1,ultG:.1,cd:-.03},pet:{id:'fox',stage:3}},cards:[],cubes:0},
    {name:'late-field-build',cid:'qwen',kit:{level:7,tal:max,eq:{},cards:[],core:true,collection:{dmg:.05,rate:.1,ultG:.1,cd:-.03},pet:{id:'fox',stage:3}},cards:['atk_up','atk_up','atk_up','multishot','multishot','rate_up','rate_up','crit','crit','cd_down','ult_charge','hp_up'],cubes:12}
   ];
   const results=[];
   const old=[.67,1,1.26,2.34,1.46,1.73,2],physical=[0,1,2,4,5,6,3],bosses=['boss_eye','boss_frost','boss_core','boss_baku','boss_colossus','boss_myco','boss_tempest'];
   let seed=137;const random=Math.random;Math.random=()=>((seed=Math.imul(seed,1664525)+1013904223>>>0)/4294967296);
   try{for(const f of profiles){
    const g=new Game({seed:17,fx:{spawn(){},clearAll(){},update(){}},opt:{map:'grass'}});
    const p=g.addPlayer({id:1,cid:f.cid,local:true,kit:f.kit});g.startRun();g.world=true;g.phase='fight';g.room={kind:'world',waves:[]};g.waveDelay=1e9;g.hazard='mud';
    g.enemies=[];g.bullets=[];g.zones=[];g.timers=[];g.map.t.fill(0);g.map.mud.fill(0);g.map.crates={};g.map.center={x:350,y:260};
    p.x=280;p.y=260;p.invuln=999;p.cubes=f.cubes;p.input.atk=true;
    if(p.pet){p.pet.x=p.x;p.pet.y=p.y;}
    for(const id of f.cards)applyCard(g,p,id);
    const target=g.spawnEnemy('boss_baku',400,260,false,0);
    target.def={...target.def,ai:'benchmark',spd:0};target.hp=target.maxHp=1e9;
    g.knock=()=>{};g.runStats.dmg=0;
    for(let i=0;i<900;i++){p.input.skill=true;p.input.ult=p.ult>=1;g.update(1/30);}
    const damage=g.runStats.dmg,rate=damage/30;
    assertRate(rate,f.name);
    const seconds=(h)=>Math.round(h/rate);
    results.push({profile:f.name,hero:f.cid,level:p.growth.level,pet:p.pet?.id||null,cards:f.cards.length,cubes:f.cubes,damage:Math.round(damage),dps:+rate.toFixed(1),
     bossSeconds:physical.map(i=>({region:i,old:seconds(D.ENEMIES[bosses[i]].hp*old[i]),new:seconds(D.ENEMIES[bosses[i]].hp*WORLD_DANGER[i].boss)}))});
   }}finally{Math.random=random;}
   function assertRate(n,s){if(!Number.isFinite(n)||n<=1)throw Error(s+' benchmark zero damage '+n)}
   // Real saved fixture, no user storage.
   const S=await import('./js/save.js'),L=await import('./js/lobby.js'),m=S.load();
   m.story.high=10;m.story.cinema=false;m.story.mineInvite=false;m.story.notices=[];m.story.compensation=[];m.chars=Object.keys(D.CHARS);m.seenUnlock=Object.keys(D.CHARS);m.tutorialSeen=true;m.sel='deepseek';m.sound=false;m.music=false;S.save();L.showLobby();
   return results;
  });
  console.log('stationary target',JSON.stringify(dps));
  await page.waitForTimeout(650);console.log('auto modals',await page.locator('.modal').allTextContents());await page.locator('.lm-tab[data-g=world]').tap({timeout:6000});
  await page.locator('.mcard.world.on').waitFor();
  await page.locator('.play-btn').tap();
  await page.waitForFunction(()=>__app.game?.world&&!__app.worldWarmup&&!document.querySelector('.doors'),null,{timeout:90000});
  const rows=await page.evaluate(async()=>{
   const W=await import('./js/world.js'),D=await import('./js/data.js'),B=await import('./js/world-balance.js'),E=await import('./js/enemies.js');
   const {game:g,me:p}=__app;__app.paused=true;
   const out=[],old=[[.74,.78,.67],[1,1.1,1],[1.25,1.35,1.26],[2.3,2.6,2.34],[1.45,1.57,1.46],[1.64,1.82,1.73],[1.92,2.15,2]],order=[0,1,2,4,5,6,3];
   const near=o=>{p.x=o.x+70;p.y=o.y;g.ws.tick=0;W.worldUpdate(g,.016);};
   for(const i of order){
    const boss=g.map.bosses.find(b=>b.region===i);near(boss);
    const e=g.enemies.find(e=>!e.dead&&e.worldBoss===boss.id+1);
    if(!e||e.hp!==D.ENEMIES[e.type].hp*B.WORLD_DANGER[i].boss)throw Error('region HP '+i);
    const sp=g.map.spawners.flatMap(s=>s.list).find(r=>r.region===i&&!r.elite);
    near(sp);const mob=g.enemies.find(q=>!q.dead&&q.chunk&&q.home?.x===sp.x&&q.home?.y===sp.y);
    if(!mob||Math.abs(mob.hp-D.ENEMIES[mob.type].hp*1.5*B.WORLD_DANGER[i].normal)>1e-6)throw Error('resident HP '+i);
    const elite={kind:'enemy',elite:true,hp:300};B.scaleWorldEnemy(elite,i);
    out.push({region:i,map:W.BIOMES[i].name,stage:W.recommended[i],boss:e.type,bossHp:Math.round(e.hp),oldBossHp:Math.round(e.def.hp*old[i][2]),mob:mob.type,mobHp:+mob.hp.toFixed(1),oldMobHp:+(mob.def.hp*1.5*old[i][0]).toFixed(1),eliteHp:elite.hp,mobHit:g.scaleHurt(1,mob),bossHit:g.scaleHurt(1,e),bossHeavyHit:g.scaleHurt(2,{src:e})});
   }
   // Keep a real mixed-zone fog map: stars removed, flag and boss rows untouched.
   p.x=g.map.spawn.x;p.y=g.map.spawn.y;
   g.ws.fog.fill(0);g.ws.fogDirty=true;W.worldUpdate(g,.016);
   g.ws.ev={kind:"meteor",open:false,t0:g.time,until:g.time+240,guards:[],x:g.map.spawn.x-180,y:g.map.spawn.y+150};
   window.worldText=[];
   const orig=CanvasRenderingContext2D.prototype.fillText;
   CanvasRenderingContext2D.prototype.fillText=function(text,...args){if(this.canvas.classList?.contains("wm-cv"))worldText.push(String(text));return orig.call(this,text,...args)};
   return out;
  });
  console.log('actual regional spawn',JSON.stringify(rows));
  const cdp=await ctx.newCDPSession(page);await cdp.send('Emulation.setCPUThrottlingRate',{rate:16});
  await page.locator('.wmini').tap({timeout:10000});
  await page.locator('.wmap-modal').waitFor();
  await page.waitForTimeout(500);
  const map=await page.evaluate(()=>({stars:worldText.filter(x=>x==='★').length,texts:worldText.length,bossRows:document.querySelectorAll('.wm-b').length,special:__app.game.ws.special.length}));
  assert.equal(map.stars,0);assert.equal(map.bossRows,7);assert.equal(map.special,12);assert(map.texts>0);
  await page.screenshot({path:'.cache/qa/world-no-stars.png'});
  await page.locator('.wmap-modal .x-btn').tap();
  await page.evaluate(async()=>{
   const W=await import('./js/world.js'),{game:g,me:p}=__app,b=g.map.bosses.find(b=>b.region===3);
   __app.paused=true;
   g.ws.ev=null;g.ws.evNext=1e9;g.enemies=[];g.bullets=[];g.zones=[];g.timers=[];g.ws.chunks.clear();g.ws.tick=0;
   p.x=b.x+125;p.y=b.y;p.invuln=999;
   W.worldUpdate(g,.016);const boss=g.enemies.find(q=>q.worldBoss===b.id+1);
   boss.cd=0;boss.forcePick='bubbles';boss.aggro=1;
   // Force a third-phase state only for dense-shot stress, not a win.
   boss.phase=3;boss.hp=boss.maxHp*.3;g.map.center=boss.arena;
   __dbg.renderer.follow(g,p,0,true);
   window.perfState={boss,frames:[],bullets:0,last:performance.now(),volley:[],stop:false,start:performance.now()};
   const orig=g.update;g.update=function(dt){
    const k=perfState,old=boss.nextDream,t=k.start;
    p.input.atk=true;p.input.skill=p.skillCd<=0;p.input.ult=p.ult>=1;
    p.x=b.x+125*Math.cos(g.time*.32);p.y=b.y+95*Math.sin(g.time*.32);
    orig.call(g,dt);
    const now=performance.now();if(now-t>1000)k.frames.push(now-k.last);k.last=now;
    k.bullets=Math.max(k.bullets,g.bullets.filter(q=>q.src===boss&&q.kind==='dream').length);
    if(old!==boss.nextDream&&boss.nextDream)k.volley.push(g.time);
   };
   __app.paused=false;
  });
  await page.waitForTimeout(7000);
  await page.screenshot({path:'.cache/qa/world-baku.png'});
  const perf=await page.evaluate(()=>{__app.paused=true;const s=perfState,v=s.frames.sort((a,b)=>a-b);return {samples:v.length,p95:v[Math.ceil(v.length*.95)-1],median:v[Math.floor(v.length*.5)],max:v.at(-1),peakDreamProjectiles:s.bullets,volleyTimes:s.volley,bossPos:[s.boss.x,s.boss.y]}});
  assert(perf.samples>10&&perf.peakDreamProjectiles<=30&&perf.bossPos.every(Number.isFinite));
  assert.deepEqual(errors,[]);
  fs.writeFileSync('.cache/qa/world-danger-report.json',JSON.stringify({dps,rows,map,perf},null,2));
  console.log('map + real Baku frames at 16x',JSON.stringify({map,perf}));
 }finally{await ctx.close();await browser.close();server.close();}
})().catch(e=>{console.error(e);process.exit(1)});
