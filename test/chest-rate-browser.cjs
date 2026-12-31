const {chromium}=require(process.env.PLAYWRIGHT_MODULE||'../.cache/qa/node_modules/playwright');
const assert=require('node:assert/strict'),fs=require('node:fs');
const url=process.env.PREVIEW_URL||'http://127.0.0.1:9027/';
assert(['127.0.0.1','localhost'].includes(new URL(url).hostname));
const out=process.env.QA_OUT||'.cache/qa/chest-rate';
fs.mkdirSync(out,{recursive:true});
(async()=>{
 const b=await chromium.launch({channel:'chrome',args:['--mute-audio']});
 try{
  for(const [width,height] of [[804,360],[568,320],[932,430]]){
   const ctx=await b.newContext({viewport:{width,height},deviceScaleFactor:3,isMobile:true,hasTouch:true});
   const p=await ctx.newPage();const errors=[];p.on('pageerror',e=>errors.push(e.message));
   await (await ctx.newCDPSession(p)).send('Emulation.setCPUThrottlingRate',{rate:16});
   await p.addInitScript(()=>{
    const H=3600000;
    // Existing earned balances and 2h52min carried from the old rate.
    localStorage.setItem('ai-girls-dungeon-v1',JSON.stringify({name:'宝箱验收',chars:['deepseek','gpt','glm'],seenUnlock:['glm'],tutorialSeen:true,pactBest:{},pact:{},music:false,sound:false,sel:'glm',tokens:330,story:{v:1,high:10,legacy:false,history:{},keep:[],pool:[],shovels:{},notices:[],tips:{pull:true},paid:{},credit:[],warehouse:true,firstEgg:{kind:'base',source:'主线'},compensation:[],chest:{at:Date.now(),stored:172*60000,rare:172*60000,gems:60*100*H,stars:2*100*H,loot:{},rolls:0}}}));
   });
   await p.goto(url);await p.waitForSelector('.play-btn',{timeout:60000});await p.evaluate(()=>document.fonts.ready);
   const tap=s=>p.locator(s).first().tap({timeout:20000});
   try{await tap('.dream-chest')}catch(e){console.log('DEBUG',errors,await p.locator('body').innerText());throw e;}
   const rate=(await p.locator('.chest-rate').innerText()).replace(/\s/g,'');
   assert(rate.includes('晶石+125')&&rate.includes('星砂+10'),rate);
   const timer=await p.locator('.chest-timer').innerText();
   assert(/下次稀有判定 00:0[67]:\d\d|下次稀有判定 00:08:00/.test(timer),timer);
   await p.screenshot({path:out+'/chest-'+width+'.png'});
   await tap('.chest-sheet .mh-help');
   const rule=await p.locator('.chest-rule-line').first().innerText();
   assert(rule.includes('3 小时'),rule);
   await p.screenshot({path:out+'/rule-'+width+'.png'});
   await tap('.chest-rules header button');
   await tap('.chest-sheet header button');
   await tap('.mcard.on');await p.waitForSelector('.scene-sheet');
   const stageRate=await p.locator('.stage-rate').innerText();
   assert(stageRate.includes('125')&&stageRate.includes('10'),stageRate);
   await p.screenshot({path:out+'/stage-'+width+'.png'});
   await tap('.scene-sheet header button');
   await tap('.dream-chest');
   const before=await p.evaluate(()=>JSON.parse(localStorage.getItem('ai-girls-dungeon-v1')).tokens);
   await tap('.chest-sheet footer button');await p.waitForSelector('.chest-sheet',{state:'detached'});await p.waitForSelector('.chest-claim-fx');
   const paid=await p.evaluate(()=>{const m=JSON.parse(localStorage.getItem('ai-girls-dungeon-v1'));return {tokens:m.tokens,rare:m.story.chest.rare,rolls:m.story.chest.rolls,receipt:m.story.chest.last}});
   assert(paid.tokens>=before+60&&paid.tokens===before+paid.receipt.gems,JSON.stringify(paid));
   assert(paid.rare>=172*60000&&paid.rare<3*3600000&&paid.rolls===0,JSON.stringify(paid));
   assert.equal(await p.locator('.chest-receipt-toast').count(),0);
   await p.waitForTimeout(700);
   await p.screenshot({path:out+'/receipt-'+width+'.png'});
   await p.waitForSelector('.chest-claim-fx',{state:'detached',timeout:8000});
   assert.equal(await p.locator('.tok').innerText(),String(paid.tokens));
   const stored=await p.evaluate(()=>JSON.parse(localStorage.getItem('ai-girls-dungeon-v1')).tokens);assert.equal(stored,paid.tokens);
   assert.deepEqual(errors,[]);
   console.log('PASS',width,height,rate,timer,JSON.stringify(paid));await ctx.close();
  }
 }finally{await b.close()}
})().catch(e=>{console.error(e);process.exit(1)})
