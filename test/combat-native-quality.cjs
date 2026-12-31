// Isolated real game controller at 16x CPU; force adaptive threshold without
// changing game data or display size. The user's saved game is never accessed.
const {chromium}=require(process.env.PLAYWRIGHT_MODULE||'../.cache/qa/node_modules/playwright');
const assert=require('node:assert/strict');
(async()=>{
 const browser=await chromium.launch({channel:'chrome',args:['--mute-audio']});
 try{
 const ctx=await browser.newContext({viewport:{width:804,height:360},deviceScaleFactor:3,isMobile:true,hasTouch:true});
 const p=await ctx.newPage(),errors=[];p.on('pageerror',e=>errors.push(e.message));
 await p.addInitScript(()=>localStorage.setItem('ai-girls-dungeon-v1',JSON.stringify({tutorialSeen:true,music:false,sound:false,chars:['deepseek'],seenUnlock:['deepseek']})));
 await p.goto(process.env.PREVIEW_URL||'http://127.0.0.1:9041/');await p.waitForSelector('.play-btn',{timeout:90000});
 const cdp=await ctx.newCDPSession(p);await cdp.send('Emulation.setCPUThrottlingRate',{rate:16});
 for(const mounted of [false,true]){
  await p.evaluate(async mounted=>{
   const a=__app,S=await import('./js/save.js'),D=await import('./js/data.js');window.D=D;
   const kit=S.makeKit('deepseek');kit.pet=mounted?{id:'dragon',stage:3,traits:[]}:null;
   a.toLobby();a.fixedQ=false;a.begin({mode:'solo',seed:162,myId:1,players:[{id:1,cid:'deepseek',name:'QA',kit}],opt:{map:'grass',stage:1,noRift:true,replay:true}});
   a.game.fx.setLite(false);a.paused=false;a.cardOpen=false;a.qualityHold=0;a.ft=50;a.slowT=3.5;
  },mounted);
  await p.waitForFunction(()=>__app.game.fx.lite,null,{timeout:20000});
  const r=await p.evaluate(()=>({rs:D.RS,w:document.querySelector('#view').width,h:document.querySelector('#view').height,lite:__app.game.fx.lite}));
  assert.equal(r.rs,mounted?2.25:2);assert.equal(r.h,Math.round(360*r.rs));assert(r.lite);
  console.log('PASS adaptive HQ',mounted?'mount':'hero',r);
 }
 await p.evaluate(()=>{__app.toLobby();});assert.equal(await p.evaluate(()=>D.RS),2);
 await p.evaluate(async()=>{const S=await import('./js/save.js');S.load().story.high=10;S.mineState().shovels.cu=2;S.save();__app.startDive({shovel:'cu'});const d=__app.dive;window.mineDraws=0;const draw=d.draw;d.draw=function(...args){window.mineDraws++;return draw.apply(this,args)};d.shake=8;__app.paused=true;});
 await p.waitForTimeout(700);
 assert.deepEqual(await p.evaluate(()=>[mineDraws,__app.dive.shake]),[1,0]);
 await p.evaluate(()=>{__app.paused=false;});
 await p.waitForFunction(()=>mineDraws>2,null,{timeout:10000});
 console.log('PASS paused mine paints once, shake cleared, resumes rendering');
 assert.deepEqual(errors,[]);
 }finally{await browser.close()}
})().catch(e=>{console.error(e);process.exit(1)});
