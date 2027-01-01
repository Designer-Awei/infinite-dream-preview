const {chromium}=require(process.env.PLAYWRIGHT_MODULE||'../.cache/qa/node_modules/playwright');
const assert=require('node:assert/strict');
const path=require('node:path');
const url=process.env.PREVIEW_URL||'http://127.0.0.1:8968/';
const key='ai-girls-dungeon-v1';
(async()=>{
 const b=await chromium.launch({channel:'chrome',args:['--mute-audio']});
 try{
  for(const [w,h] of [[804,360],[640,360],[480,320]]){
   const ctx=await b.newContext({viewport:{width:w,height:h},deviceScaleFactor:2,hasTouch:true,isMobile:true});
   const p=await ctx.newPage(),errors=[];p.on('pageerror',e=>errors.push(e.message));
   const tap=async sel=>p.locator(sel).first().tap({timeout:20000});
   await p.goto(url);await p.locator('.play-btn').waitFor({timeout:90000});
   await p.evaluate(async key=>{
    const S=await import('./js/save.js'),T=await import('./js/titles.js');
    const m=S.load();m.tutorialSeen=true;
    m.titles={own:Object.fromEntries(T.TITLE_ORDER.map(id=>[id,1])),seen:T.TITLE_ORDER.slice(),eq:null};
    m.story.high=11;m.story.keep=['second_ult','echo','pierce','crit','rate_up'];
    m.story.pool=['second_ult','echo','pierce','crit','rate_up','multishot','speed_up'];
    m.talents.u_second_ult=m.talents.u_echo=1;m.cards.push('second_ult','echo');
    m.chars.push('glm');m.seenUnlock.push('glm');m.sel='glm';
    m.loadout.glm=['u_second_ult','u_echo'];
    // Deliberately seed a pre-fix save so reload exercises real migration.
    localStorage.setItem(key,JSON.stringify(m));
   },key);
   await p.reload();await p.locator('.play-btn').waitFor({timeout:90000});
   const c=await ctx.newCDPSession(p);await c.send('Emulation.setCPUThrottlingRate',{rate:16});
   const stored=()=>p.evaluate(k=>JSON.parse(localStorage.getItem(k)).story,key);
   assert.deepEqual((await stored()).keep,['pierce','crit','rate_up']);
   await tap('.mcard.on');
   await p.locator('.scene-sheet').waitFor();
   const open=()=>p.locator('.scene-sheet footer button').filter({hasText:'构筑'}).tap({timeout:20000});
   assert.match(await p.locator('.scene-sheet footer button').filter({hasText:'构筑'}).innerText(),/3\/5/);
   await open();await p.locator('.build-sheet').waitFor();
   assert.equal(await p.locator('.keep-card.talent-locked').count(),2);
   assert.equal(await p.locator('.keep-card.talent-locked.picked').count(),0);
   for(const id of ['second_ult','echo']){
    const l=p.locator('.keep-card[data-card="'+id+'"]');await l.scrollIntoViewIfNeeded();
    const r=await l.boundingBox();await p.touchscreen.tap(r.x+r.width/2,r.y+r.height/2);
    await p.getByText('已携带此天赋，无法重复装配',{exact:true}).first().waitFor();
    assert.deepEqual((await stored()).keep,['pierce','crit','rate_up']);
   }
   assert.match(await p.locator('.build-summary b').innerText(),/3\/5/);
   await tap('.keep-card[data-card=multishot]');await tap('.keep-card[data-card=speed_up]');
   assert.match(await p.locator('.build-summary b').innerText(),/5\/5/);
   assert.deepEqual((await stored()).keep,['pierce','crit','rate_up','multishot','speed_up']);
   if(process.env.QA_SCREENSHOT_DIR){
    await p.locator('.build-sheet main').evaluate(e=>e.scrollTop=0);
    await p.waitForTimeout(2000);await p.screenshot({path:path.join(process.env.QA_SCREENSHOT_DIR,w+'x'+h+'.png')});
   }
   const perf=await p.evaluate(async()=>{
    const times=[];let a=await new Promise(requestAnimationFrame);
    for(let i=0;i<60;i++){const b=await new Promise(requestAnimationFrame);times.push(b-a);a=b;}
    times.sort((x,y)=>x-y);return {p95:times[Math.ceil(.95*times.length)-1],long:times.filter(x=>x>50).length};
   });
   await tap('.build-sheet header button');await tap('.scene-sheet header button');
   // Actual loadout UI removal makes the card available again without changing the pool.
   await tap('.li-kit');await p.locator('.kit-modal').waitFor();
   await tap('.kcard[data-id=u_second_ult]');await tap('.kit-modal .x-btn');
   await tap('.mcard.on');await open();
   assert.equal(await p.locator('.keep-card[data-card=second_ult].talent-locked').count(),0);
   await tap('.keep-card[data-card=speed_up]');await tap('.keep-card[data-card=second_ult]');
   assert((await stored()).keep.includes('second_ult'));
   await tap('.build-sheet header button');await tap('.scene-sheet header button');
   await tap('.li-kit');await tap('.kcard[data-id=u_second_ult]');await tap('.kit-modal .x-btn');
   assert(!(await stored()).keep.includes('second_ult'));
   await tap('.play-btn');await p.waitForFunction(()=>__app.game?.stage?.n===12&&!document.querySelector('.doors'),null,{timeout:90000});
   const actual=await p.evaluate(()=>({cards:__app.me.cards,eq:__app.me.kit.eq,pool:__app.game.cardPool(__app.me).map(c=>c.id)}));
   assert.equal(actual.cards.second_ult,1);assert.equal(actual.cards.echo,1);
   assert(!actual.pool.includes('second_ult')&&!actual.pool.includes('echo'));
   assert.equal(actual.cards.pierce,1);assert.equal(actual.cards.crit,1);assert.equal(actual.cards.multishot,1);assert.deepEqual(errors,[]);
   console.log(JSON.stringify({w,h,perf,actual,errors}));await ctx.close();
  }
 }finally{await b.close();}
})().catch(e=>{console.error(e);process.exit(1)});
