const assert=require('node:assert/strict'),{chromium}=require(process.env.PLAYWRIGHT_MODULE||'../.cache/qa/node_modules/playwright');
const url=process.env.PREVIEW_URL||'http://127.0.0.1:9037/';
(async()=>{
 const b=await chromium.launch({channel:'chrome',args:['--mute-audio']});
 try{
  for(const [w,h] of [[804,360],[568,320],[932,430]]){
   const ctx=await b.newContext({viewport:{width:w,height:h},deviceScaleFactor:3,hasTouch:true,isMobile:true});
   const p=await ctx.newPage(),errors=[];p.on('pageerror',e=>errors.push(e.message));
   await p.goto(url);await p.locator('.play-btn').waitFor({timeout:90000});
   await (await ctx.newCDPSession(p)).send('Emulation.setCPUThrottlingRate',{rate:16});
   await p.evaluate(async({w})=>{
    const S=await import('./js/save.js'),C=await import('./js/campaign.js'),D=await import('./js/data.js'),L=await import('./js/lobby.js'),T=await import('./js/titles.js');
    const m=S.load();
    m.story.high=70;m.story.cinema=null;m.story.mineInvite=false;m.story.notices=[];m.tutorialSeen=true;m.seenUnlock=D.CHAR_ORDER.slice();
    m.titles={own:{},eq:null,seen:Object.keys(T.TITLES).filter(k=>k!=="nightmare"&&k!=="eternal")};
    // Exercise the actual reward/domain transaction for later milestones, not
    // fake DOM. The first milestone's combat→settlement→lobby path is separately
    // covered by nightmare-browser.cjs.
    S.settleOnce(()=>{
     const routes=w===804?1:w===568?2:7;
     for(const id of D.MAP_ORDER.slice(0,routes))for(let step=1;step<=10;step++)C.completeTrialStage(m,id,step);
     if(routes>1)m.story.trialReceipts=m.story.trialReceipts.slice(-1); // earlier receipts already acknowledged
    });
    // Delay presentation with an existing modal, confirm no overlap.
    L.showLobby();(await import('./js/ui.js')).showMsg("测试队列阻塞","已有弹窗","关闭");
    Object.assign(window,{S,m});
   },{w});
   await p.waitForTimeout(650);
   assert.equal(await p.locator('.trial-receipt').count(),0);
   await p.getByRole('button',{name:'关闭',exact:true}).tap();
   await p.locator('.trial-receipt').waitFor();
   const data=()=>p.evaluate(async()=>{const m=(await import('./js/save.js')).load();return {tokens:m.tokens,eggs:m.pets.eggs,cards:m.mine.cards,paid:m.story.paid,queue:m.story.trialReceipts,titles:m.titles.own}});
   const initial=await data();
   if(w===804){
    assert.equal(initial.queue.length,5);
    await p.reload(); // unacknowledged receipt must persist; still no double grant
    await p.locator('.trial-receipt').waitFor({timeout:90000});
    assert.deepEqual(await data(),initial);
   }
   for(const r of initial.queue){
    const receipt=p.locator('.trial-receipt');
    await receipt.waitFor({timeout:90000});assert.equal(await p.locator('.modal').count(),1);
    assert((await receipt.locator('.trial-receipt-scene').innerText()).includes('第 '+r.step+' 关'));
    assert(!(await receipt.innerText()).includes('奖励已到账'));
    const geometry=await receipt.locator('.panel').evaluate(el=>{const r=el.getBoundingClientRect();return {x:r.x,y:r.y,right:innerWidth-r.right,bottom:innerHeight-r.bottom,scroll:el.scrollHeight-el.clientHeight}});
    assert(geometry.x>=15&&geometry.y>=15&&geometry.right>=15&&geometry.bottom>=15&&geometry.scroll<=1,JSON.stringify(geometry));
    if(r.step===10){
     assert.equal(await receipt.locator('.trial-receipt-title small').innerText(),r.newTitle?'称号解锁':r.mastery>=7?'称号已拥有':'称号强化');
     assert(!(await receipt.innerText()).includes('受击抵消'));
     const labels=await receipt.locator('.chest-item small').evaluateAll(es=>es.map(e=>{const r=e.getBoundingClientRect();return {y:r.y,h:r.height,font:getComputedStyle(e).fontSize}}));
     assert(labels.length>=2&&labels.every(l=>Math.abs(l.y-labels[0].y)<.5&&Math.abs(l.h-labels[0].h)<.5&&l.font===labels[0].font),JSON.stringify(labels));
    }
    if(r.step===3||r.step===5||r.step===10)await p.screenshot({path:'.cache/qa/trial-receipt-'+w+'-'+r.step+'.png'});
    const before=await data();
    await receipt.getByRole('button',{name:'太好了！'}).tap();
    const after=await data();assert.equal(after.queue.length,before.queue.length-1);
    assert.deepEqual({...after,queue:[]},{...before,queue:[]});
   }
   await p.locator('.ttl-new').waitFor({timeout:15000});
   assert.equal(await p.locator('.modal').count(),1);
   assert((await p.locator('.ttl-new').innerText()).includes("噩梦主宰"));
   await p.locator('.ttl-new').getByRole('button',{name:'好的',exact:true}).tap();
   if(w===932){
    await p.locator('.ttl-new').waitFor();assert((await p.locator('.ttl-new').innerText()).includes('永夜行者'));
    await p.locator('.ttl-new').getByRole('button',{name:'好的',exact:true}).tap();
   }
   await p.reload();await p.locator('.play-btn').waitFor({timeout:90000});await p.waitForTimeout(700);
   assert.equal(await p.locator('.trial-receipt').count(),0);assert.deepEqual(errors,[]);
   console.log('PASS',w,h,'persistent serialized receipt(s)',initial.queue.map(r=>r.step), 'and title queue');
   await ctx.close();
  }
 }finally{await b.close();}
})().catch(e=>{console.error(e);process.exit(1);});
