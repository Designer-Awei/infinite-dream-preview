// Isolated Chrome only. Accelerate routes by invoking the real game's room,
// spawn and settlement methods. This is coverage, not a human clear-rate test.
const assert=require('node:assert/strict');
module.exports=async(page,out,mode)=>{
  const tap=s=>page.locator(s).first().tap({timeout:5000});
  const shot=name=>page.screenshot({path:out+'/'+name+'.png'});
  await page.evaluate(async()=>{
    window.S=await import('./js/save.js');window.C=await import('./js/campaign.js');
    window.G=await import('./js/game.js');window.L=await import('./js/lobby.js');
    window.D=await import('./js/data.js');window.W=await import('./js/world.js');
    window.R=await import('./js/runsave.js');window.a=__app;window.m=S.load();
    window.ok=(v,msg)=>{if(!v)throw Error(msg)};
    window.begin=(n,opt={})=>{const cid=m.sel;
      a.begin({mode:"solo",seed:1077+n,players:[{id:1,cid,name:"测试",kit:S.makeKit(cid)}],myId:1,opt:{map:C.stage(n).map,stage:n,noRift:true,...opt}});
      a.paused=true;return a.game;
    };
    window.boss=g=>{
      for(let i=0;i<6;i++){
        ok(g.roomIdx===i&&g.routeNext().length,"room "+i);
        g.runStats.rooms=i+1;
        g.advance(g.routeNext()[(i+g.seed)%g.routeNext().length]);
      }
      g.spawnWave();return g.enemies[0];
    };
    window.beat=g=>{
      for(const e of [...g.enemies])if(!e.dead)g.kill(e,a.me);
      g.roomCleared();g.victory();
      ok(a.ended && document.querySelector(".result"),"settle "+g.opt.stage);
    };
  });
  assert.equal(await page.locator('.mcard').count(),7);
  if(mode==='regions'){
    await page.evaluate(async()=>{
      const {CODEX}=await import('./js/codex.js');
      ok(CODEX.slice(0,7).every((d,i)=>d.id===D.MAP_ORDER[i]),'codex order');
      ok(C.regionOrder.map(i=>W.recommended[i]).join()==='10,15,25,35,45,55,65','recommendations');
      const bossDay={};for(let i=0;i<7;i++)bossDay[i]='2025-1-'+(i+1);
      localStorage.setItem('ai-girls-dungeon-world-v1',JSON.stringify({v:1,bossDay,mats:[11,22,33,44,55,66,77]}));
      localStorage.setItem('ai-girls-dungeon-home-v1',JSON.stringify({v:1,lv:{farm:1,hut:0,store:0},slots:[{uid:'pet',mat:3,t:Date.now(),acc:0}]}));
      m.story.materials={3:2,4:3};m.story.high=10;
      m.pets.list=[{uid:'pet',id:'dragon',stage:1,xp:0,q:2,traits:[['dmg',1]]}];
      S.save();window.enter=()=>a.begin({mode:'solo',seed:162,players:[{id:1,cid:'deepseek',name:'测试',kit:S.makeKit('deepseek')}],myId:1,opt:{map:'grass',world:true}});
      enter();
    });
    await page.waitForFunction(()=>a.game?.ws&&!a.worldWarmup);
    await page.evaluate(async()=>{
      const {showDispatch}=await import('./js/worldui.js');
      showDispatch(a.game,a.me,a);
      ok(a.game.ws.home.slots[0].mat===3,'old dispatch');
    });
    assert.deepEqual(await page.locator('.hm-mat .hm-m').evaluateAll(es=>es.map(e=>+e.dataset.j)),[0,1,2,4,5,6,3]);
    assert.deepEqual(await page.locator('.hm-disp .ws-mat b').allTextContents(),['11','22','33','58','66','77','46']);
    await shot('old-dispatch');
    for(const j of [4,5,6,0,1,2,3]){
      await tap('.hm-m[data-j="'+j+'"]');
      assert.equal(await page.evaluate(()=>a.game.ws.home.slots[0].mat),j);
    }
    await tap('.hm-disp .x-btn');
    await page.evaluate(()=>{W.worldSaveNow(a.game);enter()});
    await page.waitForFunction(()=>a.game?.ws&&!a.worldWarmup);
    assert.deepEqual(await page.evaluate(()=>a.game.ws.mats),[11,22,33,46,58,66,77]);
    return;
  }
  if(mode==='notices'){
    await page.evaluate(()=>{
      m.story.high=7;m.story.warehouse=true;m.story.notices=[];m.tutorialSeen=true;S.save();
      const set=window.setTimeout;
      window.queue=[];
      window.setTimeout=(fn,t,...args)=>fn?.name==='step'&&[6000,12000].includes(t)?queue.push([fn,t]):set(fn,t,...args);
      L.showLobby();
      const seen=new Set();
      for(let i=0;i<20;i++){
        const [next,t]=queue.shift();
        ok(t===(i%2?6000:12000),'duration');
        ok(document.querySelector(i%2?'.lb-goal.tip-note':'.lb-goal.daily-note'),'interleave');
        if(i%2)seen.add(document.querySelector('.lb-goal b').textContent);
        next();
      }
      ok(seen.size===10,'tips');
      m.pets.eggs.base=3;m.pets.slots[0]={kind:'base',t0:1,dur:900000};queue.length=0;S.save();L.showLobby();
      queue.shift()[0]();
      ok(document.querySelector('.egg-note b').textContent.includes('开蛋')&&!document.querySelector('.lb-pet .rdot'),'ready first');
      window.setTimeout=set;
    });
    await page.waitForTimeout(600);await tap('.egg-note');await page.waitForSelector('.wh-modal');
    await tap('.wh-modal .back-btn');await tap('.daily-note');await page.waitForSelector('.mcard.daily');
    return;
  }
  if(mode==='balance'){for(let i=1;i<=4;i++)console.log(JSON.stringify(await require('./story-balance.cjs')(page,i)));return;}
  if(mode==='network'){
    await page.evaluate(()=>{m.story.high=16; m.story.keep=['pierce'];m.story.pool=['pierce'];m.tutorialSeen=true;S.save();begin(17).advance();});
    const snap=await page.evaluate(()=>localStorage.getItem("ai-girls-dungeon-run-v1"));
    for(const pvp of [false,true]){
      const client=await page.context().newPage(),errors=[];
      client.on('pageerror',e=>errors.push(e.message));
      const url=new URL('?local',page.url()).href;
      await Promise.all([page.goto(url),client.goto(url)]);
      for(const p of [page,client])await p.waitForSelector(".play-btn");
      const code=await page.evaluate(async pvp=>{
        const {Net}=await import('./js/net.js');const a=__app;
        a.net=new Net(a);await a.net.host(pvp);return a.net.code;
      },pvp);
      await client.evaluate(async code=>{
        const {Net}=await import('./js/net.js');const a=__app;
        a.net=new Net(a);await a.net.join(code);
      },code);
      await page.waitForFunction(()=>__app.net.members.length===2,null,{timeout:7000});
      await page.evaluate(()=>__app.net.start());
      for(const p of [page,client]){
        await p.waitForFunction(()=>__app.game?.map&&__app.game.players.length===2&&!document.querySelector('.doors'));
        assert.deepEqual(await p.evaluate(()=>[!!__app.game.pvp,!!__app.me.cards.pierce,!!__app.game.stage,localStorage.getItem("ai-girls-dungeon-run-v1")]),[pvp,false,false,snap]);
      }
      await client.keyboard.down('d');await client.waitForTimeout(500);await client.keyboard.up('d');
      const x=await page.evaluate(()=>__app.game.players[1].x);
      assert(Math.abs(x-await client.evaluate(()=>__app.me.x))<52);
      await shot(pvp?'arena':'coop');await client.close();assert.deepEqual(errors,[]);
    }
    return;
  }
  if(mode==='cold'){
    await page.evaluate(()=>{
      m.tutorialSeen=true;S.save();
      const g=begin(1);boss(g);
      for(const e of [...g.enemies])g.kill(e,a.me);
      g.roomCleared();
      ok(R.loadRun().victory,"saved");
    });
    await page.reload();await page.waitForSelector('.result',{timeout:12000});
    const cash=await page.evaluate(async()=>{
      const m=(await import("./js/save.js")).load();
      if(m.story.high!==1||m.story.history[1].wins!==1)throw Error("settle");
      return m.tokens;
    });
    await page.reload();await page.waitForSelector('.build-sheet',{timeout:12000});
    assert.equal(await page.evaluate(async()=>(await import("./js/save.js")).load().tokens),cash);
    return;
  }
  if(mode==='audit'){
    console.log(await page.evaluate(async()=>{
      const {A}=await import("./js/assets.js");
      const {CODEX}=await import("./js/codex.js");
      for(const id of CODEX.flatMap(c=>c.list).filter(id=>!id.startsWith('mine:'))){
        const s=A.critters[D.ENEMIES[id]?.sprite];
        ok(s?.img && s.w>0 && s.n>=1 && s.img.width>=s.n*s.w,'frames '+id);
      }
      m.story.high=70;m.tutorialSeen=true;
      for(const id of D.MAP_ORDER)C.trialReward(m,id,19);
      const T=await import('./js/titles.js');
      T.equipTitle('nightmare');begin(70,{replay:true});ok(a.me.tfx.guard===.3,'guard');
      T.equipTitle('eternal');begin(70,{replay:true});ok(!a.me.tfx.guard,'no guard');
      a.toLobby();
      return CODEX.flatMap(c=>c.list).length;
    }));
    await page.waitForTimeout(700);await shot("eternal");
    await tap('.pact-chip');await page.locator('.pact-md').waitFor();await page.touchscreen.tap(5,5);
    assert.equal(await page.locator(".trial-card").count(),0);
    await page.evaluate(()=>{m.pact=Object.fromEntries(D.PACTS.map(p=>[p.id,p.max]));});
    await tap('.pact-chip');await tap('.pact-switch');await page.touchscreen.tap(5,5);
    await page.waitForTimeout(350);await shot("full-trial");
    return;
  }
  if(mode==='chest-life'){
    const b=page.locator('button.dream-chest');
    const paused=async expect=>page.waitForFunction(x=>{
      const btn=document.querySelector('button.dream-chest');
      const anim=btn.getAnimations({subtree:true});
      return anim.length&&anim.every(a=>a.playState===(x?'paused':'running'));
    },expect,{timeout:4000});
    await page.evaluate(()=>{
      m.tutorialSeen=true;m.story.high=20;
      C.tickChest(m,Date.now()-3600000);C.tickChest(m);
      S.save();L.showLobby();
    });
    await paused(false);
    await tap('.set-btn');await paused(true);
    const time=()=>b.evaluate(e=>e.querySelector('.chest-sprite').getAnimations()[0].currentTime);
    await page.waitForTimeout(200);
    const t=await time();await page.waitForTimeout(420);assert.equal(await time(),t);
    await page.touchscreen.tap(4,5);await paused(false);
    await b.evaluate(e=>e.style.transform='translateY(200vh)');await paused(true);
    await b.evaluate(e=>e.style.transform='');await paused(false);
    await tap('.dream-chest');await paused(true);
    await tap('.chest-sheet .mh-help');
    const stamp=()=>page.locator('.chest-clock strong').textContent();
    const before=await stamp();await page.waitForTimeout(1300);assert.equal(await stamp(),before);
    await tap('.chest-rules header button');
    await page.waitForFunction(v=>document.querySelector('.chest-clock strong').textContent!==v,before);
    await tap('.chest-sheet header button');await paused(false);
    // Playwright forces focus in its own CDP session, so exercise the handler
    // directly here. A standalone Chrome lifecycle test covers actual freeze.
    await page.evaluate(()=>{
      Object.defineProperty(document,'hidden',{configurable:true,value:true});
      document.dispatchEvent(new Event('visibilitychange'));
    });
    await paused(true);
    await page.waitForTimeout(1250);
    await page.evaluate(()=>{
      delete document.hidden;
      document.dispatchEvent(new Event('visibilitychange'));
    });
    await paused(false);
    assert(await page.evaluate(()=>Date.now()-m.story.chest.at<1000));
    await page.emulateMedia({reducedMotion:'reduce'});
    const frame=()=>b.evaluate(e=>parseFloat(getComputedStyle(e.querySelector('.chest-sprite')).backgroundPositionX));
    assert.equal(await frame(),18.75);
    await page.evaluate(()=>{C.tickChest(m,Date.now()+86400000);S.save();L.showLobby()});
    assert.equal(await frame(),43.75);
    return;
  }
  if(mode==='dialogs'){
    await page.evaluate(()=>{
      m.story.high=69;m.tutorialSeen=true;
      m.story.pool=['ev_perpetual','ev_storm','ev_grad','crit','fa_gpt','pierce','dodge_crit','speed_up','vamp','ult_charge'];
      m.story.keep=m.story.pool.slice(0,3);
      C.tickChest(m,Date.now()-25*3600000);
      C.tickChest(m,Date.now(),[],()=>.03);
      S.checkUnlocks();m.seenUnlock=m.chars.slice();S.save();L.showLobby();
    });
    for(const [width,height] of [[568,320],[640,360],[667,375],[804,360],[932,430],[1280,720]]){
      await page.setViewportSize({width,height});
      await page.waitForTimeout(360);
      const visible=async(selector)=>{
        const bad=await page.locator(selector).evaluateAll(ns=>ns.filter(b=>{
          const r=b.getBoundingClientRect();
          return r.bottom>innerHeight+1||r.top<0||r.left<0||r.right>innerWidth+1||r.height<20||
            !b.contains(document.elementFromPoint(r.x+r.width/2,r.y+r.height/2));
        }).map(n=>n.innerText));
        assert.deepEqual(bad,[],selector+' '+width+': '+bad);
      };
      await visible('.dream-chest,.pact-chip,.play-btn');
      assert(await page.locator('.dream-chest').evaluate(b=>{
        const sides=['::before','::after'].map(k=>getComputedStyle(b,k));
        const lid=b.querySelector('.chest-sprite').getAnimations()[0];
        return !b.innerText && sides.every(s=>s.content==='""'&&s.pointerEvents==='none'&&s.backgroundImage.includes('dream-coins')) &&
          lid.effect.getTiming().duration>=12000 && lid.playState==='running';
      }));
      await tap('.dream-chest');await visible('.story-sheet button');
      await shot("full-"+width);
      assert(await page.locator('.dream-chest').evaluate(b=>b.getAnimations({subtree:true}).every(a=>a.playState==='paused')));
      assert.equal(await page.locator('.chest-caption').innerText(),'宝箱已满');
      await tap('.chest-sheet .mh-help');
      await visible('.chest-rules header button');
      assert.equal(await page.locator('.chest-chances>div').count(),6);
      assert.equal(await page.locator('.chest-materials>div').count(),7);
      assert(await page.locator('.chest-rules main').evaluate(el=>el.scrollWidth<=el.clientWidth && el.scrollHeight<=el.clientHeight));
      await shot('chest-rules-'+width);
      await tap('.chest-rules header button');
      await tap('.chest-sheet header button');
      await tap('.mcard.on');await visible('.story-sheet button');
      assert(await page.locator('.scene-map>span').evaluate(e=>{
        const s=getComputedStyle(e);
        return e.textContent==='已通关 9/10' && (document.documentElement.classList.contains('font-compat-safe')?s.webkitTextStrokeWidth==='0px'&&s.textShadow!=='none':s.textShadow==='none'&&parseFloat(s.webkitTextStrokeWidth)>0&&s.paintOrder.startsWith('stroke'));
      }));
      await tap('.scene-sheet footer button.blue');
      await visible('.build-sheet header button,.build-sheet footer button');
      await shot("context-"+width);
      await tap('.build-sheet header button');await tap('.scene-sheet header button');
      await tap('.pact-chip');await visible('.pact-switch');
      await shot("contract-"+width);await page.touchscreen.tap(5,5);
    }
    await tap('.dream-chest');
    await page.evaluate(()=>{
      const b=document.querySelector('.chest-sheet footer button');
      window.beforeClaim=document.querySelector('.lb-hero');
      b.click();b.click();
      ok(m.pets.eggs.base===8&&m.story.chest.rolls===8&&!m.story.chest.stored,'double claim');
    });
    await page.waitForSelector('.chest-sheet',{state:'detached'});
    await page.waitForSelector('.lb-pet');
    await page.waitForTimeout(650);
    assert(await page.evaluate(()=>beforeClaim===document.querySelector('.lb-hero')));
    assert(await page.locator('.dream-chest .chest-sprite').evaluate(e=>{
      const idle=e.getAnimations().find(a=>a.animationName==='chest-idle');
      if(!idle||idle.effect.getTiming().iterations!==Infinity)return false;
      idle.pause();
      const samples=new Set();
      for(let i=0;i<40;i++){
        idle.currentTime=i*idle.effect.getTiming().duration/40;
        samples.add(parseFloat(getComputedStyle(e).backgroundPositionX));
      }
      idle.play();
      return idle.effect.getTiming().duration>=12000 && samples.size===3 && [0,6.25,12.5].every(x=>samples.has(x));
    }));
    await tap('.dream-chest');
    assert(await page.locator('.chest-sheet footer button').isDisabled());
    await tap('.chest-sheet header button');
    return;
  }
  if(mode==='rules'){
    await page.evaluate(async()=>{
      m.tutorialSeen=true;
      for(let n=1;n<=3;n++){
        a.beginLoading=cfg=>{a.begin(cfg);a.paused=true;};
        a.startSolo({stage:n});
        const g=a.game;boss(g);beat(g);
        ok(m.story.high===n&&!m.pets.eggs.base,'early');
      }
      ok(!Object.keys(m.story.shovels).length,'shovels');
      a.startSolo({stage:4});
      const g=a.game;
      g.advance();g.advance();g.runStats.rooms=2;R.saveRun(a);
      const before=m.tokens;
      a.toLobby();m.story.pending=false;m.story.mineInvite=false;
      L.showLobby();window.early=before;
    });
    await tap('.mcard.on');await page.getByRole("button",{name:'整关重打',exact:true}).tap();
    await tap('.confirm-sheet footer button:last-child');
    await page.evaluate(()=>{
      ok(a.game.roomIdx===0 && m.tokens===early+30,'restart');
      const g=a.game;boss(g);
      for(const e of [...g.enemies])if(!e.dead)g.kill(e,a.me);
      g.roomCleared();
      for(let i=0;i<130;i++)g.update(1/60);
      ok(g.portal?.victory&&!document.querySelector(".rift-modal"),"ordinary boss portal");
      g.victory();
    });
    await page.evaluate(async()=>{
      ok(m.story.high===4&&!R.loadRun(),'normal completion');
      const r=begin(5);boss(r);
      for(const e of [...r.enemies])if(!e.dead)r.kill(e,a.me);
      r.roomCleared();r.victory();
      ok(m.story.high===5&&m.story.warehouse&&m.story.firstEgg,'first egg');
      a.startSolo({stage:6});const g=a.game;g.advance();
      const cur=R.loadRun();
      a.toLobby();m.story.high=6;
      const {dailyOf,finishDaily,dailyEntryReward}=await import('./js/daily.js');
      const daily=dailyOf(),t=m.tokens;
      dailyEntryReward({runKey:daily.key});finishDaily(daily.key,false,1);finishDaily(daily.key,true,7);finishDaily(daily.key,true,7);
      ok(m.tokens===t+500&&R.loadRun().at===cur.at,'daily once');
      a.startDaily();
      ok(a.game.opt.daily&&!a.game.stage&&!Object.keys(a.game.pact).length&&!a.game.twinBoss,'daily independent');
    });
    return;
  }
  if(mode==='legacy'){
    await page.evaluate(()=>{
      m.tutorialSeen=true;
      const g=begin(1);g.advance();g.advance();
      const d=R.loadRun();delete d.cfg.opt.stage;
      localStorage.setItem('ai-girls-dungeon-run-v1',JSON.stringify(d));
      const list=Array.from({length:30},(_,i)=>({uid:'uid'+i,id:'dragon',q:i?2:5,stage:3,xp:900,skin:i?null:'flow',traits:i?[['dmg',4],['rate',4]]:[['dmg',20],['rate',20],['cd',20]]}));
      const slots=['base','ur','hur'].map(kind=>({kind,t0:Date.now(),dur:900000}));
      Object.assign(m,{chars:['deepseek','gpt','qwen','glm'],tokens:200,stash:28,stats:{kills:321,bossKills:37,endlessBest:66},maps:{grass:30,ice:7},titles:{own:{nightmare:98},eq:"nightmare"},pactBest:{grass:19,ice:12,endless:19},pactClaim:[4,8,12,16,19],mine:{stars:2001},characterXP:{gpt:1010},codex:{boss_eye:{seen:1,kills:5}},curios:{grass_dew:1},pets:{v:2,list,equipped:'uid0',slots,pool:42,eggs:{ur:1333}}});
      delete m.story;
      localStorage.setItem('ai-girls-dungeon-v1',JSON.stringify(m));
      localStorage.setItem('ai-girls-dungeon-world-v1',JSON.stringify({v:1,opened:[1],gates:[2],bossDay:{1:'2026-2-1'},fog:'',mats:[10,20,30,40,50,60,70]}));
      localStorage.setItem('ai-girls-dungeon-home-v1',JSON.stringify({v:1,lv:{},slots:[{uid:'uid1',mat:1,t:Date.now(),acc:2}]}));
    });
    for(let i=0;i<2;i++){
      await page.reload();await page.waitForSelector('.migration-list');
      await shot('migration');
      assert.equal(await page.evaluate(async()=>{
        window.S=await import("./js/save.js");window.m=S.load();window.a=__app;
        const W=await import("./js/world.js"), h=JSON.parse(localStorage.getItem('ai-girls-dungeon-home-v1'));
        if(!m.story.legacy||m.story.high||m.story.cinema||m.tokens!==3200||m.mine.cards!==2||m.mine.stars!==2001||m.pets.eggs.ur!==1334||m.pets.list.length!==27||m.pets.slots.filter(Boolean).length!==3||m.pets.pool<=42||m.pets.equipped!=='uid0'||m.titles.eq!=='nightmare'||m.stash!==28||m.codex.boss_eye.kills!==5||!m.curios.grass_dew||m.characterXP.gpt!==1010||m.maps.ice!==7||m.stats.endlessBest!==66||!m.chars.includes('qwen')||W.eligibleRegions().join()!=='1'||h.slots.length!==1)throw Error(JSON.stringify([m.story.legacy,m.story.high,m.tokens,m.mine.cards,m.mine.stars,m.pets.eggs,m.pets.list.length,m.pets.slots,m.pets.pool,m.pets.equipped,m.titles.eq,m.stash,m.codex,m.curios,m.characterXP,m.maps,m.stats,W.eligibleRegions(),h.slots]));
        return m.pets.list.find(p=>p.uid==='uid0').skin;
      }),'flow');
    }
    await page.getByRole('button',{name:'知道了'}).tap();await tap('.play-btn');await tap('.rs-acts button:last-child');
    await page.waitForFunction(()=>a.game?.roomIdx===2);
    await page.evaluate(async()=>{
      const R=await import("./js/runsave.js");
      a.endRun(false,true);
      if(R.loadRun()||m.story.high||m.stats.runs!==1)throw Error('legacy close');
      const before=m.tokens;S.importSave(S.exportSave());if(S.load().tokens!==before||R.loadRun())throw Error('legacy paid');
    });
    return;
  }
  if(mode==='touch'){
    await page.evaluate(()=>{
      m.story.high=16;m.tutorialSeen=true;
      C.tickChest(m,Date.now()-9600000);
      S.checkUnlocks();m.seenUnlock=m.chars.slice();S.save();L.showLobby();
    });
    await page.waitForTimeout(750);
    await shot('ready');await tap('.dream-chest');await shot('chest');await tap('.chest-sheet footer button');await page.waitForTimeout(800);await shot('paid');
    await page.evaluate(()=>{ok(m.story.chest.rare>=9600000&&m.story.chest.rolls===0,'fraction');});
    await page.waitForSelector('.chest-sheet',{state:'detached'});
    const track=await page.locator('.lm-track').boundingBox();
    const client=await page.context().newCDPSession(page);
    const swipe=(type,x)=>client.send('Input.dispatchTouchEvent',{type,touchPoints:x?[{x,y:track.y+track.height/2}]:[]});
    await swipe('touchStart',track.x+track.width*.8);
    for(let j=1;j<=10;j++){await swipe('touchMove',track.x+track.width*(.8-j*.068));await page.waitForTimeout(24);}
    await swipe('touchEnd');await page.waitForTimeout(750);
    assert.equal(await page.locator('.scene-sheet').count(),0);
    assert.notEqual(await page.locator('.mcard.on').getAttribute('data-id'),'ice');
    await tap('.mcard.on');
    assert(await page.locator('.scene-sheet footer button:last-child').isDisabled());
    await tap('.stage-info button');await page.waitForSelector('.cdx-md');await shot('source');
    await tap('.cdx-source button:first-of-type');
    await tap('.scene-sheet header button');
    await page.evaluate(()=>ok(!m.codex?.boss_core?.seen,'preview'));
    await page.reload();await page.waitForSelector('.mcard.on');
    assert.equal(await page.locator('.mcard.on').getAttribute('data-id'),'ice');
    return;
  }
  if(mode==='mine'){
    await page.evaluate(()=>{
      m.story.high=3;m.tutorialSeen=true;S.mineState().shovels.cu=10;S.save();L.showLobby();
      document.body.classList.add("touchmode");
    });
    await tap('.t-mine');await tap('.mh-help');await page.waitForSelector('.mg-stage');
    await tap('.mg-arw.r');await page.waitForTimeout(350);await shot('mine-help');
    await tap('.mg-x');await tap('.mh-go');
    const clean=async()=>{
      await page.waitForFunction(()=>__app.dive?.time>.5);
      assert.equal(await page.locator('.mine-lesson,.lesson-bag').count(),0);
      assert(!/跳过|下拉摇杆|重看下潜/.test(await page.locator('body').innerText()));
    };
    await clean();await shot('mine-clean');await page.keyboard.down("s");await page.waitForTimeout(1600);await page.keyboard.up("s");
    await page.evaluate(()=>ok(a.dive.dug>0,'dig'));
    await page.keyboard.down("w");await page.waitForTimeout(320);await page.keyboard.up("w");
    await page.evaluate(()=>ok(a.dive.p.energy<a.dive.p.maxE,'jet'));
    await page.touchscreen.tap(340,135);await tap('.b-ult');await page.waitForSelector('.bc-acts',{timeout:4000});await shot("beacon");
    await tap('.bc-acts .green');
    await page.waitForSelector('.res2',{timeout:6000});await shot('mined');
    await tap('.res2 button:has-text("再次下潜")');await clean();await shot('mine-again');
    await page.evaluate(async()=>{
      const {Dive}=await import('./js/mine.js'),{MT,ORES}=await import('./js/minedata.js');
      for(const [key,f] of [['power',.5],['dead',.3],['extract',1]]){
        const d=new Dive({cid:m.sel,shovel:'cu',up:{},fx:__dbg.renderer.fx,talents:{}});
        d.bag=Array(10).fill(Object.keys(ORES)[0]);d.mobs=[];
        const p=d.p;
        if(key==='power')p.energy=0;
        if(key==='dead'){p.inv=0;d.hurt(99,'测试');}
        if(key==='extract'){const l=d.lifts[0];p.x=l.c*MT+MT/2;p.y=(l.r+1)*MT;}
        for(let i=0;i<130&&!d.ended;i++)d.update(1/30,{});
        ok(d.ended?.how===key&&d.ended.keep===f,key+JSON.stringify(d.ended));
      }
    });
    return;
  }
  if(mode==='cinema'){
    await page.evaluate(()=>{m.story.high=10;m.story.cinema='pending';m.tutorialSeen=true;S.save();L.showLobby();});
    await page.waitForSelector('.cg-skip');await page.reload();
    await page.evaluate(()=>{
      const draw=CanvasRenderingContext2D.prototype.drawImage;
      window.cgCheck={frames:new Set(),stretched:false,late:false};
      CanvasRenderingContext2D.prototype.drawImage=function(image,...args){
        if(this.canvas.closest('.story-cg') && args.length===8 &&
           (image.src?.endsWith('/eyeball.png') || (image.height===69 && args[2]===52))){
          if(args[6]!==args[7])cgCheck.stretched=true;
          if(document.querySelector('.cg-caption').textContent==='梦境大陆，已开放')cgCheck.late=true;
          if(image instanceof HTMLCanvasElement)cgCheck.frames.add(args[0]);
        }
        return draw.call(this,image,...args);
      };
    });
    await page.getByRole('button',{name:'继续播放'}).tap();
    for(const [ms,name] of [[1800,'eye'],[4000,'bridge'],[7750,'panorama'],[2500,'landing']]){
      await page.waitForTimeout(ms);await shot(name);
    }
    await page.getByRole('button',{name:'继续主线'}).tap({timeout:9000});
    await page.locator('.story-cg').waitFor({state:'detached'}); // includes the opaque return transition
    assert(await page.evaluate(()=>!cgCheck.late&&!cgCheck.stretched&&cgCheck.frames.size>=12));
    await page.evaluate(async()=>{
      const {playCinema}=await import("./js/cinema.js"),m=(await import("./js/save.js")).load();
      if(m.story.cinema||m.story.high!==10||localStorage.getItem('ai-girls-dungeon-world-v1')||m.codex?.boss_eye?.seen)throw Error('CG wrote world');
      const orig=CanvasRenderingContext2D.prototype.drawImage;
      CanvasRenderingContext2D.prototype.drawImage=function(...args){
        if(this.canvas.closest('.story-cg'))throw new Error('frame unavailable');
        return orig.apply(this,args);
      };
      playCinema(__app,()=>{},true);
    });
    await page.getByRole('button',{name:'继续主线'}).tap({timeout:2500});
    return;
  }
  if(mode==='flows'){
    await page.evaluate(()=>{
      m.tutorialSeen=true;
      const g=begin(1);
      G.applyCard(g,a.me,"cd_down");G.applyCard(g,a.me,"cd_down");
      boss(g);beat(g);
      ok(!m.chars.includes("glm"),"glm no early unlock");
    });
    await page.waitForTimeout(550);await shot("win");
    await page.locator('.build-sheet').waitFor();
    await tap('.keep-card:nth-child(1)');await tap('.keep-card:nth-child(2)');await shot('build');
    await tap('.build-sheet footer button');
    await tap('.result .acts button:nth-child(2)');
    await page.waitForFunction(()=>a.game?.stage?.n===2&&!document.querySelector('.doors'));
    console.log(await page.evaluate(async()=>{
      const g=a.game,p=a.me;
      ok(p.cards.cd_down===2,"missing carry");
      G.applyCard(g,p,"ult_charge");g.offerCards(p,3);
      ok(g.cardOffers[1][0]==="ev_perpetual","evo");
      g.pickCard(1,"ev_perpetual");
      boss(g);beat(g);
      ok(m.story.keep.join()==="ev_perpetual","group");
      m.sel="gpt";
      const next=begin(3);
      ok(Math.abs(a.me.st.cd-.448)<1e-6,"cd "+a.me.st.cd);
      boss(next);const hp=a.me.hp;
      const before=m.tokens;a.endRun(false);const failed=m.tokens;
      ok(R.loadRun()?.retry,"retry");
      a.resumeRun(R.loadRun());a.paused=true;
      ok(a.me.hp===hp && a.game.roomIdx===6,"state");
      a.endRun(false);ok(failed===m.tokens,"repeat reward");
      a.resumeRun(R.loadRun());a.game.spawnWave();beat(a.game);
      ok(!Object.keys(m.story.shovels).length && m.story.high===3,"shovel");
      const live=begin(4);live.advance();live.advance();
      const snap=JSON.stringify(R.loadRun());
      const replay=begin(2,{replay:true});boss(replay);beat(replay);
      ok(JSON.stringify(R.loadRun())===snap && m.story.high===3,"replay");
      const code=S.exportSave();S.importSave(code);window.m=S.load();
      const canonical=(await import('./js/saveformat.js')).canonical;ok(canonical(R.loadRun())===canonical(JSON.parse(snap)),'restore snapshot');
      return {hp,before,failed,shovels:m.mine.shovels};
    }));
    return;
  }
  if(mode==='world'){
    await page.evaluate(()=>{m.story.high=10;m.story.cinema="pending";m.tutorialSeen=true;S.save();L.showLobby();});
    await page.waitForSelector('.cg-skip');await page.waitForTimeout(950);await shot('cg');
    await tap('.cg-skip');
    await page.waitForTimeout(600);
    assert.equal(await page.locator(".mcard.on").getAttribute('data-id'),'ice');
    await tap('.lm-tab[data-g=world]');await tap('.play-btn');
    await page.waitForFunction(()=>a.game?.world&&!a.worldWarmup&&!document.querySelector('.doors'),null,{timeout:60000});
    await shot('camp');
    console.log(await page.evaluate(async()=>{
      const g=a.game,p=a.me;
      ok(!Object.keys(g.pact).length,'pact');
      ok(g.ws.special.length===12,'hunts '+g.ws.special.length);
      const warp=r=>{p.x=r.x+100;p.y=r.y;g.ws.tick=0;g.update(.016);g.update(.016);};
      for(const b of g.map.bosses){
        warp(b);
        ok(m.codex?.[b.type]?.seen,"boss discovered "+b.type);
        ok(!g.ws.bossDay[b.id],"boss day");
      }
      const b=g.map.bosses[4];warp(b);
      const e=g.enemies.find(e=>e.worldBoss===5 && !e.dead);
      g.kill(e,p);
      ok(W.eligibleRegions().join()==="4","dispatch");
      const special=g.ws.special[0];warp(special);
      g.kill(g.enemies.find(e=>e.special===special.key && !e.dead),p);
      ok(W.loadWorldSave().hunts[special.key].until>Date.now(),"timer");
      g.ws.mats=[11,22,33,44,55,66,77];
      const module=await import("./js/worldui.js");module.showWorldMap(g,p,a);
      ok([...document.querySelectorAll(".wm-mats b")].map(n=>n.textContent).join()==="11,22,33,55,66,77,44","material order");
      const rows=[...document.querySelectorAll(".wm-b")];
      ok(rows.map(n=>n.dataset.zone).join()==="0,1,2,4,5,6,3","boss order");
      for(const row of rows){
        const id=+row.dataset.zone,B=g.map.bosses[id];
        ok(row.textContent.includes(W.BIOMES[id].name)&&row.textContent.includes(D.ENEMIES[B.type].name)&&row.textContent.includes("推荐 "+W.recommended[id]+" 关"),"boss label");
      }
      return [g.map.bosses.map(b=>b.type),g.ws.hunts[special.key]];
    }));
    await page.waitForTimeout(500);await shot("worldmap");
    for(const id of [0,1,2,4,5,6,3]){
      await tap('.wm-b[data-zone="'+id+'"]');
      await page.waitForTimeout(120);
      await shot('zone-'+id);
    }
    await tap(".wmap-modal .x-btn");
    await page.evaluate(()=>{
      const g=a.game,p=a.me;
      const old=g.map.bosses.map(b=>b.type);
      const raw=Date;
      const before=Date.now();window.Date=class extends raw{constructor(...args){super(...(args.length?args:[before+86400000]));} static now(){return before+86400000;}};
      try{
        W.refreshTargets(g);
        ok(g.map.bosses.every((b,i)=>i<3?b.type!==old[i]:b.type===old[i]),'daily targets');
        ok(W.eligibleRegions().join()==='4' && m.story.high===10,'independent');
        p.coins=90;W.worldRespawn(g);ok(p.coins===60&&p.hp===p.maxHp,'camp');
      } finally {window.Date=raw;}
      a.endWorld();
      a.begin({...a.cfg,opt:{map:'grass',world:true}});
      ok(a.game.ws.special[0].until>before,'persistent hunt');
      ok(m.codex.boss_colossus.kills===1,'one kill');
    });
    return;
  }
  if(mode==='trial'){
    await page.evaluate(()=>{
      m.story.high=16;m.tutorialSeen=true;m.seenUnlock=D.CHAR_ORDER.slice();m.story.keep=["cd_down"];m.story.pool=["cd_down"];
      const g=begin(17);g.advance();window.snap=JSON.stringify(R.loadRun());
      a.toLobby();
    });
    await page.waitForTimeout(500);await shot("mid");
    await tap('.pact-chip');await page.waitForSelector('.pact-md');await shot("pact");
    await tap('.pact-switch');await page.touchscreen.tap(5,5);
    await page.waitForTimeout(400);await shot('trial');
    await tap('.play-btn');await page.waitForFunction(()=>a.game?.opt.trial&&!document.querySelector('.doors'));
    console.log(await page.evaluate(async()=>{
      ok(!a.me.cards.cd_down && D.pactLevel(a.game.pact)===19&&a.game.opt.trialStep===1,'trial');
      a.endRun(false);ok(snap===JSON.stringify(R.loadRun()),'fail checkpoint');
      const full=Object.fromEntries(D.PACTS.map(p=>[p.id,p.max]));
      ok(D.pactLevel(full)===19,'max');
      m.story.high=70;
      for(const n of [41,11,31,21,1,61,51]){
        for(let step=1;step<=10;step++){
          const g=begin(n,{stage:null,trial:true,trialStep:step,pact:full,twinBoss:false});
          boss(g);beat(g);
        }
      }
      ok(m.mine.cards===14 && m.pets.eggs.ur===7 && m.pets.eggs.hur===21,"loot");
      ok(C.guardPercent(m)===30 && m.titles.own.eternal && !m.titles.eq,'title');
      const day=await import("./js/daily.js"), d=day.dailyOf();
      begin(1,{stage:null,daily:d.key,changes:d.changes});a.endRun(false,true);ok(!day.checkedToday(),"exit");
      begin(1,{stage:null,daily:d.key,changes:d.changes});a.endRun(false);ok(day.checkedToday(),"loss");
      ok(snap===JSON.stringify(R.loadRun()),'checkpoint');
      return [m.story.paid,C.guardPercent(m),m.daily];
    }));
    return;
  }
  if(mode==='routes'){
    for(let i=1;i<=70;i+=10){
      console.log(await page.evaluate(i=>{
        const data=[];
        for(let n=i;n<i+10;n++){
          m.tutorialSeen=true;
          a.beginLoading=cfg=>{a.begin(cfg);a.paused=true;};
          a.startSolo({stage:n});
          const d=C.stage(n),g=a.game,e=boss(g);
          ok(g.stage.n===n && g.opt.map===d.map,'launcher '+n);
          ok(g.roomIdx===6&&e.type===d.boss&&!g.twinBoss,"boss "+n);
          for(let f=0;f<180;f++)g.update(1/60);
          beat(g);
          ok(m.story.high===n && !R.loadRun(),"progress "+n);
          data.push([n,d.map,e.type,Math.round(e.maxHp),g.route.path.length]);
          if(n===10)m.story.cinema=null;
        }
        return data;
      },i));
    }
    await page.evaluate(()=>{m.story.pending=false;a.toLobby();});await page.waitForTimeout(500);
    assert.equal(await page.locator('.mcard.on').getAttribute('data-id'),'isle');await shot('final');
    return;
  }
  if(mode==='layout'){
    for(const [width,height] of [[568,320],[640,360],[667,375],[804,360],[932,430],[1280,720]]){
      await page.setViewportSize({width,height});
      await page.waitForTimeout(350);
      await page.evaluate(()=>{
        const rect=s=>document.querySelector(s).getBoundingClientRect();
        for(const [l,r] of [['.lb-brand .logo','.ttl-entry'],['.ttl-entry','.name-pill'],['.name-pill','.curpill'],['.li-name','.li-level'],['.li-level','.li-kit']]){
          ok(rect(l).right<=rect(r).left+1,[innerWidth,l,r,rect(l).right,rect(r).left]);
        }
      });
      await shot("home-"+width);
      await tap('.mcard.on');await page.waitForSelector('.scene-sheet',{timeout:2000});
      await shot("detail-"+width);
      assert(await page.evaluate(()=>[...document.querySelectorAll('.story-sheet footer button,.lm-tab,.play-btn')].every(b=>{const r=b.getBoundingClientRect();return r.bottom<=innerHeight+1&&r.left>=0&&r.right<=innerWidth+1})));
      await tap('.story-sheet header button');
    }
    await tap('.play-btn');await tap('.modal .btn.big');
    await page.waitForFunction(()=>a.game&&!document.querySelector('.doors'));
    await page.keyboard.down("d");await page.waitForTimeout(280);await page.keyboard.up("d");
    await page.keyboard.press("Escape");await page.waitForTimeout(300);await shot("pause");
    return;
  }
  throw Error(mode);
};

// Start the web/ static server on loopback, then run this file with Playwright.
if(require.main===module)(async()=>{
  const {chromium}=require(process.env.PLAYWRIGHT_PATH||'playwright');
  const out=process.env.QA_OUT||'.cache/qa', url=process.env.TEST_URL||'http://127.0.0.1:8918/';
  assert(['127.0.0.1','localhost'].includes(new URL(url).hostname));
  require('fs').mkdirSync(out,{recursive:true});
  const browser=await chromium.launch({channel:'chrome',args:['--disable-background-networking']});
  try{
    for(const mode of process.argv.length>2?process.argv.slice(2):['routes','flows','layout','trial','legacy','touch','mine','world','cinema','network','cold','audit','dialogs','chest-life','rules','regions','notices']){
      const ctx=await browser.newContext({viewport:{width:804,height:360},isMobile:true,hasTouch:true});
      try{
        const page=await ctx.newPage(),errors=[];
        page.on('pageerror',e=>errors.push(e.stack));
        await page.goto(url);await page.waitForSelector('.play-btn');await page.waitForTimeout(1250);
        await module.exports(page,out,mode);
        assert.deepEqual(errors,[]);
        console.log("PASS",mode);
      }catch(e){console.error("FAIL",mode,e);process.exitCode=1;}
      finally{await ctx.close();}
    }
  }finally{await browser.close();}
})();
