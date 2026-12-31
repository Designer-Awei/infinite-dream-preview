const {chromium}=require(process.env.PLAYWRIGHT_MODULE||'../.cache/qa/node_modules/playwright');
const assert=require('node:assert/strict'),fs=require('node:fs');
const url=process.env.PREVIEW_URL||'http://127.0.0.1:9028/';
const out=process.env.QA_OUT||'.cache/qa/chest-claim';
assert(['localhost','127.0.0.1'].includes(new URL(url).hostname));
fs.mkdirSync(out,{recursive:true});
(async()=>{
 const b=await chromium.launch({channel:'chrome',args:['--mute-audio']});
 try{
  for(const [width,height] of [[804,360],[568,320],[932,430]]){
   const ctx=await b.newContext({viewport:{width,height},deviceScaleFactor:3,isMobile:true,hasTouch:true});
   const p=await ctx.newPage();const errors=[];p.on('pageerror',e=>errors.push(e.message));
   await p.addInitScript(()=>{
    const H=3600000;
    const main={name:'宝箱验收',chars:['deepseek','gpt','glm'],seenUnlock:['glm'],tutorialSeen:true,pactBest:{},pact:{},music:false,sound:false,sel:'glm',tokens:330,story:{v:1,high:10,legacy:false,history:{},keep:[],pool:[],shovels:{},notices:[],tips:{pull:true},paid:{},credit:[],warehouse:true,firstEgg:{kind:'base',source:'主线'},compensation:[],chest:{at:Date.now(),stored:24*H,rare:2.5*H,gems:555*100*H,stars:42*100*H,loot:{base:1,ur:1,hur:1,dew:1,flow:1,stash:1,mat3:1,mat4:1},rolls:8}}};
    localStorage.setItem('ai-girls-dungeon-v1',JSON.stringify(main));
   });
   await p.goto(url);await p.waitForSelector('.play-btn',{timeout:60000});await p.evaluate(()=>document.fonts.ready);
   await (await ctx.newCDPSession(p)).send('Emulation.setCPUThrottlingRate',{rate:16});
   const tap=s=>p.locator(s).first().tap({timeout:20000});
   await tap('.dream-chest');await p.waitForSelector('.chest-sheet');
   assert.equal(await p.locator('.chest-caption').innerText(),'宝箱已满');
   const before=await p.evaluate(()=>JSON.parse(localStorage.getItem('ai-girls-dungeon-v1')));
   const claim='.chest-sheet footer button';
   if(width===804){
    // Reject the exact durable storage write and ensure the receipt is not shown.
    await p.evaluate(()=>{
      const orig=Storage.prototype.setItem;window.restoreWrite=()=>Storage.prototype.setItem=orig;
      Storage.prototype.setItem=function(k,v){if(k==='ai-girls-dungeon-v1')throw Error('QA quota');return orig.call(this,k,v)};
    });
    await tap(claim);
    await p.getByText('存储空间不足，奖励仍在箱中',{exact:true}).waitFor();
    assert(await p.locator('.chest-sheet').isVisible());
    assert.equal(await p.locator('.chest-receipt-toast').count(),0);
    const unchanged=await p.evaluate(()=>JSON.parse(localStorage.getItem('ai-girls-dungeon-v1')));
    assert.deepEqual(unchanged,before);
    await p.evaluate(()=>window.restoreWrite());
   }
   await p.evaluate(s=>window.oldClaim=document.querySelector(s),claim);
   await tap(claim);
   assert.equal(await p.locator('.chest-sheet').count(),0,'claim closes on first click');
   await p.evaluate(()=>{oldClaim.click();oldClaim.dispatchEvent(new MouseEvent('click',{bubbles:true}));});
   const receipt=p.locator('.chest-receipt-toast');
   await receipt.waitFor();assert.equal(await receipt.count(),1);
   const words=(await receipt.innerText()).replace(/\s/g,'');
   for(const text of ['领取成功','晶石+555','星砂+42','普通蛋+1','稀有蛋+1','史诗蛋+1','淬灵露+1','流彩晶+1','积攒点+1'])assert(words.includes(text),words);
   assert.equal(await receipt.locator('.cr-item').count(),10);
   const after=await p.evaluate(()=>JSON.parse(localStorage.getItem('ai-girls-dungeon-v1')));
   assert.equal(after.tokens-before.tokens,555);
   assert.equal(after.mine.stars-(before.mine?.stars||0),42);
   for(const k of ['base','ur','hur'])assert.equal(after.pets.eggs[k]-(before.pets?.eggs?.[k]||0),1);
   for(const k of ['ur','hur'])assert.equal(after.pets.items[k]-(before.pets?.items?.[k]||0),1);
   assert.equal(after.stash-(before.stash||0),1);
   assert.equal(after.story.materials[3]-(before.story.materials?.[3]||0),1);
   assert.equal(after.story.materials[4]-(before.story.materials?.[4]||0),1);
   assert.equal(after.story.chest.rare,2.5*3600000);
   assert.equal(after.story.chest.rolls,8);
   assert.deepEqual(after.story.chest.loot,{});
   assert.equal(after.story.chest.stored,0);
   assert.equal(await p.locator('.tok').innerText(),String(after.tokens));
   await p.waitForTimeout(420);
   const bounds=await receipt.evaluate(e=>[e,...e.querySelectorAll('.cr-item')].map(n=>{const r=n.getBoundingClientRect();return [r.left,r.top,r.right,r.bottom]}));
   assert(bounds.every(([x,y,r,d])=>x>=-1&&y>=-1&&r<=width+1&&d<=height+1),JSON.stringify(bounds));
   await p.screenshot({path:out+'/receipt-'+width+'.png'});
   await tap('.dream-chest');assert(await p.locator(claim).isDisabled(),'empty chest');
   await p.locator(claim).evaluate(el=>el.dispatchEvent(new MouseEvent('click',{bubbles:true})));
   assert.equal(await p.locator('.chest-sheet').count(),1);
   await tap('.chest-sheet header button');
   assert.equal(await receipt.count(),1);
   await receipt.waitFor({state:'detached',timeout:8000});
   assert.deepEqual(errors,[]);
   console.log('PASS',width,height,'first-click durable, 10 items, stale double clicks, empty chest, automatic toast expiry, timer retained',JSON.stringify(bounds));
   await ctx.close();
  }
 }finally{await b.close()}
})().catch(e=>{console.error(e);process.exit(1)})
