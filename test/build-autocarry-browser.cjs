const {chromium}=require(process.env.PLAYWRIGHT_MODULE||'../.cache/qa/node_modules/playwright');
const assert=require('node:assert/strict');
const url=process.env.PREVIEW_URL||'http://127.0.0.1:8968/';
const key='ai-girls-dungeon-v1';
(async()=>{
 const b=await chromium.launch({channel:'chrome',args:['--mute-audio']});
 try{
  for(const [w,h,first] of [[804,360,true],[568,320,false],[932,430,false]]){
   const ctx=await b.newContext({viewport:{width:w,height:h},deviceScaleFactor:3,hasTouch:true,isMobile:true});
   const p=await ctx.newPage(),errors=[];
   p.on('pageerror',e=>errors.push(e.message));
   const tap=async sel=>p.locator(sel).first().tap({timeout:20000});
   await p.goto(url);await p.locator('.play-btn').waitFor({timeout:90000});
   await p.evaluate(async({first,key})=>{
    const S=await import('./js/save.js'),T=await import('./js/titles.js');
    const m=S.load();m.tutorialSeen=true;
    m.titles={own:Object.fromEntries(T.TITLE_ORDER.map(id=>[id,1])),seen:T.TITLE_ORDER.slice(),eq:null};
    if(!first){m.story.high=5;m.story.keep=['pierce'];m.story.pool=['pierce','cd_down','crit'];m.story.pending=true;m.chars.push('glm');m.seenUnlock.push('glm');}
    S.save();
   },{first,key});
   await p.reload();await p.locator('.play-btn').waitFor({timeout:90000});
   const c=await ctx.newCDPSession(p);await c.send('Emulation.setCPUThrottlingRate',{rate:16});
   await p.evaluate(async()=>{
    const S=await import('./js/save.js'),G=await import('./js/game.js'),C=await import('./js/campaign.js');
    window.S=S;window.C=C;window.G=G;window.a=__app;
    window.beat=()=>{
     const g=a.game;a.paused=true;
     for(let i=g.roomIdx;i<6;i++){g.runStats.rooms=i+1;g.advance(g.routeNext()[(i+g.seed)%g.routeNext().length]);}
     g.spawnWave();
     for(const e of [...g.enemies])if(!e.dead)g.kill(e,a.me);
     g.roomCleared();g.victory();
     if(!document.querySelector('.result'))throw Error('settlement did not open');
    };
   });
   const stored=()=>p.evaluate(k=>JSON.parse(localStorage.getItem(k)).story,key);
   if(first){
    await tap('.play-btn');
    await p.waitForFunction(()=>a.game?.stage?.n===1&&!document.querySelector('.doors'),null,{timeout:90000});
    await p.evaluate(()=>{G.applyCard(a.game,a.me,'pierce');G.applyCard(a.game,a.me,'cd_down');beat();});
    await p.locator('.build-sheet').waitFor({timeout:20000});
    assert.equal(await p.locator('.modal.result').evaluate(e=>getComputedStyle(e).visibility),'hidden');
    const i=(await stored()).pool.indexOf('pierce');assert(i>=0);
    await tap('.keep-card:nth-child('+(i+1)+')');
    assert.deepEqual((await stored()).keep,['pierce']);
    // Header close is sufficient: no separate Save button needed.
    await tap('.build-sheet header button');await p.locator('.result').waitFor();
    assert.equal(await p.locator('.build-sheet').count(),0);
    await p.getByRole('button',{name:'继续',exact:true}).tap();
    await p.waitForFunction(()=>a.game?.stage?.n===2&&!document.querySelector('.doors'),null,{timeout:90000});
    assert.equal(await p.evaluate(()=>a.me.cards.pierce),1);
    await p.evaluate(()=>{G.applyCard(a.game,a.me,'crit');beat();});
    await p.waitForTimeout(800);assert.equal(await p.locator('.build-sheet').count(),0);
    assert.deepEqual((await stored()).keep,['pierce']);
    await p.getByRole('button',{name:'返回大厅',exact:true}).tap();
    await p.locator('.play-btn').waitFor({timeout:90000});
    await p.waitForTimeout(1200);assert.equal(await p.locator('.build-sheet').count(),0);
   }else{
    await p.waitForTimeout(1500);assert.equal(await p.locator('.build-sheet').count(),0);
   }
   // Actual map card > scene > build > close, three landscape sizes.
   await tap('.mcard.on');
   await p.locator('.scene-sheet').waitFor();
   await p.evaluate(()=>{window.originalScene=document.querySelector('.scene-sheet');window.originalButton=[...originalScene.querySelectorAll('footer button')].find(e=>e.textContent.startsWith('构筑'));});
   const samples=async()=>p.evaluate(async()=>{
    const a=[];for(let i=0;i<16;i++){await new Promise(requestAnimationFrame);const visible=[...document.querySelectorAll('.story-md')].filter(e=>getComputedStyle(e).visibility!=='hidden');const cv=document.querySelector('.lb-anim');a.push({n:visible.length,bg:getComputedStyle(visible[0]).backgroundColor,anim:getComputedStyle(visible[0]).animationName,hero:cv?.toDataURL()});}
    return {surfaces:[...new Set(a.map(x=>x.n))],tints:[...new Set(a.map(x=>x.bg))],anim:[...new Set(a.map(x=>x.anim))],heroFrames:new Set(a.map(x=>x.hero)).size};
   });
   const before=await samples();
   await p.locator('.scene-sheet footer button').filter({hasText:'构筑'}).tap();
   await p.locator('.build-sheet').waitFor();
   const during=await samples();
   for(const a of [before,during]){assert.deepEqual(a.surfaces,[1]);assert.deepEqual(a.anim,['none']);assert.equal(a.tints.length,1);assert.equal(a.heroFrames,1);}
   assert.deepEqual(before.tints,during.tints);
   const pool=(await stored()).pool;const idx=pool.findIndex(id=>id==='crit');assert(idx>=0);
   await tap('.keep-card:nth-child('+(idx+1)+')');
   assert((await stored()).keep.includes('crit'));
   await tap('.build-sheet header button');
   await p.locator('.scene-sheet').waitFor();
   const after=await samples();
   assert.deepEqual(after.tints,before.tints);assert.equal(after.heroFrames,1);
   assert(await p.evaluate(()=>document.querySelector('.scene-sheet')===originalScene&&originalButton.isConnected));
   assert((await p.locator('.scene-sheet footer button').filter({hasText:'构筑'}).innerText()).includes('2/'));
   await tap('.scene-sheet header button');await p.reload();await p.locator('.play-btn').waitFor({timeout:90000});
   await p.waitForTimeout(1200);assert.equal(await p.locator('.build-sheet').count(),0);
   assert((await stored()).keep.includes('crit'));assert.deepEqual(errors,[]);
   console.log(JSON.stringify({w,h,first,stored:(await stored()).keep,before,during,after,errors}));
   await ctx.close();
  }
 }finally{await b.close();}
})().catch(e=>{console.error(e);process.exit(1)});
