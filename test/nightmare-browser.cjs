const assert=require('node:assert/strict'),{chromium}=require(process.env.PLAYWRIGHT_MODULE||'../.cache/qa/node_modules/playwright');
const url=process.env.PREVIEW_URL||'http://127.0.0.1:8985/';
(async()=>{
 const b=await chromium.launch({channel:'chrome',args:['--mute-audio']});
 try{
  for(const [w,h] of [[804,360],[568,320],[932,430]]){
   const ctx=await b.newContext({viewport:{width:w,height:h},deviceScaleFactor:3,hasTouch:true,isMobile:true});
   const p=await ctx.newPage(), errors=[];p.on('pageerror',e=>errors.push(e.message));
   await p.goto(url);await p.locator('.play-btn').waitFor({timeout:90000});
   await (await ctx.newCDPSession(p)).send('Emulation.setCPUThrottlingRate',{rate:16});
   await p.evaluate(async()=>{
    const S=await import('./js/save.js'),L=await import('./js/lobby.js'),C=await import('./js/campaign.js'),D=await import('./js/data.js'),G=await import('./js/game.js'),R=await import('./js/runsave.js');
    const m=S.load(),a=window.__app;
    m.story.high=20;m.story.cinema=null;m.story.mineInvite=false;m.story.notices=[];m.story.keep=['pierce'];m.story.pool=['pierce'];m.story.buildZone=2;m.story.trialHigh={};m.story.paid={};
    m.tutorialSeen=true;m.seenUnlock=D.CHAR_ORDER.slice();m.titles={own:{},eq:null,seen:Object.keys((await import('./js/titles.js')).TITLES)}; S.save();L.showLobby();
    Object.assign(window,{S,C,D,G,R,m,a});
   });
   const tap=sel=>p.locator(sel).first().tap({timeout:15000});
   await tap('.pact-chip');await p.locator('.pact-p').waitFor();
   const measure=()=>p.evaluate(()=>{
    const el=document.querySelector('.pact-p'),r=el.getBoundingClientRect();
    const l=document.querySelector('.pact-list'),s=document.querySelector('.pact-side');
    return {left:r.left,top:r.top,right:innerWidth-r.right,bottom:innerHeight-r.bottom,w:r.width,h:r.height,rows:l.children.length,listScroll:l.scrollHeight-l.clientHeight,sideScroll:s.scrollHeight-s.clientHeight,buttons:el.querySelectorAll('button').length}
   });
   const off=await measure();assert(off.top>=15&&off.left>=15&&off.bottom>=15&&off.right>=15);assert.equal(off.buttons,1);assert.equal(off.rows,7);
   assert(await p.locator(".pact-switch").evaluate(e=>{const r=e.getBoundingClientRect(),knob=e.querySelector("i").getBoundingClientRect(),label=e.querySelector(".pact-state").getBoundingClientRect();return r.width>=80&&r.height>=28&&knob.right<label.left&&label.right<r.right&&getComputedStyle(e.querySelector("i")).borderWidth==="0px"&&getComputedStyle(e.querySelector("i")).boxShadow.includes("1.5px inset")}));
   assert.equal(await p.locator(".pact-row:first-child b").textContent(),"敌方强化");
   assert.equal(await p.locator(".pact-row:first-child small").textContent(),"生命+75% · 移速+20% · 弹速+40%");
   assert(await p.locator(".pact-row").evaluateAll(rows=>rows.every(row=>{const r=row.getBoundingClientRect(),parts=[...row.querySelectorAll("b,small,.pr-pips")].map(e=>e.getBoundingClientRect());return parts.every((p,i)=>p.left>=r.left&&p.right<=r.right&&(i===0||p.left>=parts[i-1].right))})));
   assert(off.listScroll<=2,'left scroll '+JSON.stringify(off));assert(off.sideScroll<=2,'right scroll '+JSON.stringify(off));
   await p.screenshot({path:'.cache/qa/nightmare-'+w+'-off.png'});
   await tap('.pact-switch');assert.equal(await p.locator('.pact-switch').getAttribute('aria-checked'),'true');
   assert.equal(await p.evaluate(()=>D.pactLevel(m.pact)),19);
   assert(await p.evaluate(()=>D.PACTS.every(q=>m.pact[q.id]===q.max)));
   assert.equal(await p.locator(".pact-row.on").count(),7);
   assert(await p.locator(".pact-switch").evaluate(e=>{const r=e.getBoundingClientRect(),knob=e.querySelector("i").getBoundingClientRect(),label=e.querySelector(".pact-state").getBoundingClientRect();return r.left<label.left&&label.right<knob.left&&knob.right<r.right}));
   const on=await measure();assert.deepEqual(on,off);
   await p.screenshot({path:'.cache/qa/nightmare-'+w+'-on.png'});
   await p.touchscreen.tap(5,h/2);assert.equal(await p.locator('.pact-p').count(),0);
   assert.equal(await p.locator('.trial-card').count(),7);
   await tap('.mcard.on');await p.locator('.scene-sheet').waitFor();
   assert.equal(await p.locator('.scene-sheet .level-choice').count(),10);
   assert.equal(await p.locator('.scene-sheet .level-choice.locked').count(),9);
   assert.equal(await p.locator('.scene-sheet .level-choice.current').innerText(),'1');
   await p.screenshot({path:'.cache/qa/nightmare-'+w+'-levels.png'});
   await tap('.scene-sheet .level-choice:nth-child(3)');
   assert.equal(await p.locator('.scene-sheet footer button').last().isDisabled(),true);
   await tap('.scene-sheet .level-choice:first-child');
   if(w===804){
    await p.locator('.scene-sheet footer button').last().tap();
    await p.waitForFunction(()=>a.game?.opt.trialStep===1&&!document.querySelector('.doors'),null,{timeout:120000});
    const before=await p.evaluate(()=>{
     const g=a.game;return {pact:D.pactLevel(g.pact),step:g.stage.step,map:g.opt.map,main:g.opt.stage,cards:a.me.cards,save:R.loadRun(),high:m.story.high}
    });
    assert.equal(before.pact,19);assert.equal(before.step,1);assert.equal(before.main,undefined);assert.equal(before.cards.pierce,undefined);assert.equal(before.high,20);
    await p.evaluate(()=>{
     const g=a.game;a.paused=true;
     a.endRun(false,true);
    });
    assert.equal(await p.evaluate(()=>C.trialProgress(m,a.game.opt.map)),0);
    await p.getByRole('button',{name:'重新挑战',exact:true}).tap();
    await p.waitForFunction(()=>a.game?.opt.trialStep===1&&!document.querySelector('.doors'),null,{timeout:120000});
    await p.evaluate(()=>{
     const g=a.game;a.paused=true;
     for(let i=0;i<6;i++)g.advance(g.routeNext()[0]);
     g.spawnWave();
     for(const e of [...g.enemies])if(!e.dead)g.kill(e,a.me);
     g.roomCleared();g.victory();
    });
    assert.equal(await p.evaluate(()=>C.trialProgress(m,a.game.opt.map)),1);
    assert.equal(await p.evaluate(()=>m.story.high),20);
    assert.deepEqual(await p.evaluate(()=>m.story.keep),['pierce']);
    await p.screenshot({path:'.cache/qa/nightmare-result.png'});
    await p.getByRole('button',{name:'继续试炼',exact:true}).tap();
    await p.waitForFunction(()=>a.game?.opt.trialStep===2&&!document.querySelector('.doors'),null,{timeout:120000});
    await p.evaluate(()=>{a.endRun(false,true);});
    await p.getByRole('button',{name:'返回大厅',exact:true}).tap();
    await p.locator('.play-btn').waitFor({timeout:90000});
    assert((await p.locator('.play-btn').innerText()).includes('2'));
    await p.locator('.trial-receipt').waitFor();
    assert((await p.locator('.trial-receipt').innerText()).includes("UR 宠物蛋"));
    assert.equal(await p.locator('.modal').count(),1);
    await p.screenshot({path:'.cache/qa/nightmare-first-receipt.png'});
    const beforeAck=await p.evaluate(()=>JSON.stringify({tokens:m.tokens,eggs:m.pets.eggs,paid:m.story.paid}));
    await tap('.trial-receipt button');
    assert.equal(await p.evaluate(()=>m.story.trialReceipts.length),0);
    assert.equal(await p.evaluate(()=>JSON.stringify({tokens:m.tokens,eggs:m.pets.eggs,paid:m.story.paid})),beforeAck);
   }else{
    await tap('.scene-sheet header button');
   }
   await tap('.pact-chip');await tap('.pact-switch');
   await p.touchscreen.tap(w-5,h/2);assert.equal(await p.locator('.pact-p').count(),0);assert.equal(await p.locator('.trial-card').count(),0);
   assert.equal(await p.evaluate(()=>D.pactLevel(m.pact)),0);
   if(w===804){
    await p.evaluate(()=>{m.story.high=19;m.story.buildZone=1;m.story.keep=['pierce'];m.story.pool=['pierce'];S.save();a.toLobby();});
    await tap('.play-btn');
    await p.waitForFunction(()=>a.game?.opt.stage===20&&!document.querySelector('.doors'),null,{timeout:120000});
    assert.equal(await p.evaluate(()=>a.me.cards.pierce),1);
    await p.evaluate(()=>{
     const g=a.game;a.paused=true;
     for(let i=0;i<6;i++)g.advance(g.routeNext()[0]);
     g.spawnWave();for(const e of [...g.enemies])if(!e.dead)g.kill(e,a.me);
     g.roomCleared();g.victory();
    });
    assert.deepEqual(await p.evaluate(()=>({high:m.story.high,zone:m.story.buildZone,keep:m.story.keep,pool:m.story.pool})),{high:20,zone:2,keep:[],pool:[]});
    assert.equal(await p.getByRole('button',{name:'调整构筑',exact:true}).count(),0);
    await p.getByRole('button',{name:'继续',exact:true}).tap();
    await p.waitForFunction(()=>a.game?.opt.stage===21&&!document.querySelector('.doors'),null,{timeout:120000});
    assert.equal(await p.evaluate(()=>a.me.cards.pierce),undefined);
    assert.equal(await p.locator('.build-sheet').count(),0);
    await p.evaluate(()=>a.endRun(false,true));
    await p.getByRole('button',{name:'返回大厅',exact:true}).tap();
   }
   await p.reload();await p.locator('.play-btn').waitFor({timeout:90000});
   assert.equal(await p.locator('.trial-card').count(),0);
   assert.deepEqual(errors,[]);
   console.log(JSON.stringify({w,h,off,on,errors}));
   await ctx.close();
  }
 }finally{await b.close()}
})().catch(e=>{console.error(e);process.exit(1)});
