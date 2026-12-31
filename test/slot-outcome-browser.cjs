const { chromium } = require(process.env.PLAYWRIGHT_MODULE || "../.cache/qa/node_modules/playwright");
const assert = require("node:assert/strict");
(async () => {
  const b = await chromium.launch({ channel: "chrome", args: ["--mute-audio"] });
  try {
    const context = await b.newContext({ viewport: { width: 804, height: 360 }, deviceScaleFactor: 3, isMobile: true, hasTouch: true });
    const p = await context.newPage(), errors = [];
    p.on("pageerror", e => errors.push(e.message));
    await p.addInitScript(() => localStorage.setItem("ai-girls-dungeon-v1", JSON.stringify({ name: "抽奖验证", chars: ["deepseek"], sel: "deepseek", tutorialSeen: true, sound: false, music: false })));
    await p.goto(process.env.PREVIEW_URL || "http://127.0.0.1:8977/");
    await p.locator(".play-btn").waitFor({ timeout: 90000 });
    await p.locator(".play-btn").tap();
    await p.waitForFunction(() => __app.game?.map && !document.querySelector(".doors"), null, { timeout: 90000 });
    if (!process.env.COMPILED) {
      const stats = await p.evaluate(async () => {
        const { SLOT_OUTCOMES, drawSlotOutcome, slotPayout } = await import("./js/route.js");
        const { Game } = await import("./js/game.js");
        const { FxLayer } = await import("./js/fx.js");
        const ok=(v,m)=>{if(!v)throw Error(m)};
        const expected={miss:30,cherry3:14,seven3:9,star3:11,heart3:11,skull3:25};
        const payouts={miss:{kind:"miss",coins:0},cherry3:{kind:"win",coins:60},seven3:{kind:"jackpot",coins:100,card:"SSR"},star3:{kind:"win",coins:0,card:"SR"},heart3:{kind:"win",coins:0,maxHp:1},skull3:{kind:"curse",coins:0,hurt:1,curse:true}};
        let seed=123456;
        const rand=()=>((seed=(Math.imul(seed,1664525)+1013904223)>>>0)/4294967296);
        function validate(r) {
          const o=SLOT_OUTCOMES.find(x=>x.id===r.outcome), count=r.reels.filter(x=>x===o.sym).length;
          ok(r.reels.every(x=>Number.isInteger(x)&&x>=0&&x<5),"valid symbols");
          ok(o.count===0?new Set(r.reels).size!==1:count===3 && new Set(r.reels).size===1,"matching pattern "+o.id);
          ok(Object.entries(payouts[o.id]).every(([key,val])=>r.pay[key]===val),"payout "+o.id);
          ok(JSON.stringify(slotPayout(r.reels))===JSON.stringify(r.pay),"reel/pay consistency");
        }
        // Check all 125 ordered reel patterns, including all 60 existing pairs.
        let pairMisses=0,distinctMisses=0,triples=0;
        for(let a=0;a<5;a++)for(let b=0;b<5;b++)for(let c=0;c<5;c++){
          const q=slotPayout([a,b,c]),unique=new Set([a,b,c]).size;
          if(unique===1){triples++;ok(q.kind!=="miss","three matches")}
          else {ok(q.kind==="miss"&&q.coins===0&&!q.heal&&!q.hurt&&!q.curse&&!q.card&&!q.maxHp,"non-triple has no effect");if(unique===2)pairMisses++;else distinctMisses++}
        }
        ok(pairMisses===60&&distinctMisses===60&&triples===5,"all reel patterns");
        // Enumerate each equally probable miss visual at the exact RNG interval.
        const visuals=new Set();
        for(let i=0;i<120;i++){let first=true;const r=drawSlotOutcome(()=>first?(first=false,.05):(i+.5)/120);validate(r);visuals.add(r.reels.join())}
        ok(visuals.size===120,"each non-triple arrangement can occur");
        const bins={}, arrangements={};
        for(let i=0;i<100;i++) for(let j=0;j<10;j++){
          let first=true;
          const r=drawSlotOutcome(()=>first?(first=false,(i+.5)/100):rand());
          validate(r);
          bins[r.outcome]=(bins[r.outcome]||0)+1;
          (arrangements[r.outcome]??=new Set()).add(r.reels.join());
        }
        for(const [k,w] of Object.entries(expected))ok(bins[k]===w*10,"exact interval "+k);
        for(const o of SLOT_OUTCOMES)if(o.count!==3)ok(arrangements[o.id].size>3,"multiple visual arrangements");
        const freq={}; let coins=0;
        for(let i=0;i<100000;i++){const r=drawSlotOutcome(rand);validate(r);freq[r.outcome]=(freq[r.outcome]||0)+1;coins+=r.pay.coins}
        for(const [k,w] of Object.entries(expected))ok(Math.abs(freq[k]/1000-w)<.5,"frequency "+k);
        // Call real Game methods, cover all payout kinds and guard against repeats/stale callbacks.
        const g=new Game({seed:77,fx:new FxLayer()}),me=g.addPlayer({id:1,cid:"deepseek",local:true,kit:{tal:{},eq:{},cards:[]}});
        g.startRun();g.room={kind:"event",event:"slot"};g.onUi=()=>{};
        for(const o of SLOT_OUTCOMES){
          g.npc={spins:0};g.eventDone=false;g.curses=[];g.curseHp=1;g.runStats.events=0;
          me.coins=50;me.hp=2;me.maxHp=6;
          const orig=Math.random;let first=true;
          const end=SLOT_OUTCOMES.slice(0,SLOT_OUTCOMES.indexOf(o)).reduce((n,x)=>n+x.w,0);
          Math.random=()=>first?(first=false,(end+.5)/100):rand();
          let r;try{r=g.spinSlot(1)}finally{Math.random=orig}
          ok(r.outcome===o.id&&g.npc.spin===r&&me.coins===35,"lock immediately");
          ok(g.spinSlot(1)===null,"busy no double charge");
          g.settleSlot(1,{});ok(g.npc.spin===r&&me.coins===35,"stale animation rejected");
          g.settleSlot(1,r);ok(!g.npc.spin&&g.runStats.events===1,"settled exactly once");
          ok(me.coins===Math.max(0,35+r.pay.coins),"coin settlement");
          ok(me.maxHp===6+(r.pay.maxHp||0),"max HP");
          ok(me.hp===(r.pay.maxHp?7:r.pay.heal?3:r.pay.hurt?1:2),"HP settlement");
          ok((g.npc.cardWin||null)===(r.pay.card||null),"card reward");
          if(r.pay.curse)ok(g.curses.length===1,"curse");
          const state=[me.coins,me.hp,me.maxHp,g.runStats.events,g.curses.length,g.npc.cardWin].join();
          g.settleSlot(1,r);ok(state===[me.coins,me.hp,me.maxHp,g.runStats.events,g.curses.length,g.npc.cardWin].join(),"no duplicate payout");
        }
        g.npc={spins:0};me.coins=14;ok(g.spinSlot(1)===null,"insufficient coins");g.npc={spins:3};me.coins=500;ok(g.spinSlot(1)===null,"three-spin limit");
        return { bins, freq, pairMisses, distinctMisses, triples, missVisuals:visuals.size, arrangements:Object.fromEntries(Object.entries(arrangements).map(([k,s])=>[k,s.size])), meanCoinReward:coins/100000 };
      });
      console.log("distribution and settlement",JSON.stringify(stats));
    }
    await (await context.newCDPSession(p)).send("Emulation.setCPUThrottlingRate", { rate: 16 });
    await p.evaluate(() => {
      const a=__app,g=a.game,me=a.me;
      g.cardOffers={};a.cardOpen=false;a.paused=false;
      document.querySelector(".cards-modal")?.remove();
      g.loadRoom(1,{kind:"event",event:"slot"});
      me.x=g.npc.x;me.y=g.npc.y+6;me.coins=90;me.talkLock=false;g.npc.open=false;g.banner.t=0;
      // Deterministic weighted result selection for the next 3 *real UI* pulls:
      // miss, three hearts, jackpot. First RNG call is scoped to Game.spinSlot;
      // later UI animation randomness remains independent.
      const actual=g.spinSlot.bind(g), picks=[.05,.70,.50];
      g.spinSlot=(id)=>{if(g.npc.spin)return actual(id);const orig=Math.random;let first=true,missVisual=false;Math.random=()=>{if(first){first=false;const n=picks.shift();missVisual=n<.30;return n}if(missVisual){missVisual=false;return 0}return orig()};try{return actual(id)}finally{Math.random=orig}};
    });
    await p.keyboard.down("j");
    await p.locator(".event-modal .ev-slot").waitFor({timeout:30000});
    await p.keyboard.up("j");
    if(!process.env.COMPILED)await p.screenshot({path:".cache/qa/slot-triples-idle.png"});
    const outcomes=["miss","heart3","seven3"], want=[75,60,145];
    for(let i=0;i<3;i++){
      await p.locator(".event-modal .btn").filter({hasText:"拉杆"}).tap();
      const locked=await p.evaluate(()=>{const g=__app.game;return {r:g.npc.spin,coins:__app.me.coins,spins:g.npc.spins,disabled:[...document.querySelectorAll(".event-modal .btn")].every(x=>x.disabled)}});
      assert.equal(locked.r.outcome,outcomes[i]); assert.equal(locked.spins,i+1);assert(locked.disabled);
      if(i===0)assert.deepEqual(locked.r.reels,[0,0,1],"pair still displays as a miss");
      if(i===0){
        // Simulate an interrupted animation/dialog and reopen before settlement.
        // The already charged result must be resumed (not randomly drawn again).
        const resumed=await p.evaluate(()=>{
          const a=__app,g=a.game,r=g.npc.spin,coins=a.me.coins;
          if(!r)return false;
          document.querySelector(".event-modal").remove();a.onGameUi("event");
          return g.npc.spin===r && a.me.coins===coins && g.npc.spins===1;
        });
        assert(resumed,"interrupted animation resumes its locked result without spending again");
      }
      await p.waitForFunction(()=>!__app.game.npc.spin,null,{timeout:30000});
      const shown=await p.locator(".ev-slot .dice-sub").textContent();
      assert.equal(shown,locked.r.pay.text);
      assert.equal(await p.evaluate(()=>__app.me.coins),want[i]);
      if(i===0)await p.screenshot({path:process.env.COMPILED?".cache/qa/slot-triples-miss-compiled.png":".cache/qa/slot-triples-miss.png"});
      if(i===2)await p.screenshot({path:process.env.COMPILED?".cache/qa/slot-triples-compiled.png":".cache/qa/slot-triples-jackpot.png"});
    }
    assert.equal(await p.locator(".event-modal .btn").filter({hasText:"拉杆"}).count(),0);
    await p.locator(".event-modal .btn").filter({hasText:"离开"}).tap();
    await p.locator(".event-modal").waitFor({state:"detached"});
    assert.equal(await p.evaluate(()=>__app.game.npc.done),true);
    assert.equal(await p.evaluate(()=>__app.game.runStats.events),1);
    await p.locator(".cards-modal").waitFor({timeout:30000});
    assert.equal(await p.evaluate(()=>__app.game.npc.cardWin),null);
    assert((await p.evaluate(()=>__app.game.cardOffers[__app.me.id]?.length||0))>0);
    assert.deepEqual(errors,[]);
    console.log("16x UI: actual NPC talk, 3 taps (miss→heart3→jackpot), locked before animation, matching results and total coins, three-spin cap, card-on-exit; no page errors");
  } finally { await b.close(); }
})().catch(e => { console.error(e); process.exit(1) });
