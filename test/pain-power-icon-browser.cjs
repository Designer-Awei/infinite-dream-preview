// PixelLab 48px "pain_power" art: all live card surfaces share one approved asset.
// PREVIEW_URL and BUNDLE_URL point to local web/ and docs/ static servers.
const {chromium}=require(process.env.PLAYWRIGHT_MODULE||'../.cache/qa/node_modules/playwright');
const A=require('node:assert/strict'), fs=require('node:fs'), crypto=require('node:crypto');
const key='ai-girls-dungeon-v1', expected=fs.readFileSync('web/assets/skills/pain_power.png');
const hash=b=>crypto.createHash('sha256').update(b).digest('hex');
const src='assets/skills/pain_power.png';
(async()=>{
 const b=await chromium.launch({channel:'chrome',args:['--mute-audio']});
 try{
  for(const [label,url,w,h,dpr] of [
   ['source',process.env.PREVIEW_URL||'http://127.0.0.1:8981/',804,360,3],
   ['bundle',process.env.BUNDLE_URL||'http://127.0.0.1:8982/',804,360,3],
   ['bundle-tall',process.env.BUNDLE_URL||'http://127.0.0.1:8982/',932,430,3]]) {
   if(process.env.ONLY && label!==process.env.ONLY)continue;
   const ctx=await b.newContext({viewport:{width:w,height:h},deviceScaleFactor:dpr,isMobile:true,hasTouch:true});
   const p=await ctx.newPage(); const errs=[], broken=[];
   p.on('pageerror',e=>{errs.push(e.message);console.error('pageerror',e.message)});p.on('response',r=>{if(r.url().includes('pain_power.png')&&!r.ok())broken.push(r.status())});
   await p.addInitScript(k=>localStorage.setItem(k,JSON.stringify({name:'测试',chars:['deepseek','gpt','glm'],sel:'deepseek',seenUnlock:['deepseek','gpt','glm'],tutorialSeen:true,sound:false,music:false,stats:{},pactBest:{},story:{v:1,legacy:false,high:5,history:{},keep:[],pool:['pain_power','hp_up'],shovels:{},notices:[],tips:{},paid:{},credit:[],warehouse:false,compensation:[],pending:false}})),key);
   await p.goto(url);await p.locator('.play-btn').waitFor({timeout:90000});
   const c=await ctx.newCDPSession(p);await c.send('Emulation.setCPUThrottlingRate',{rate:16});
   async function check(locator,hidden=false){
    await locator.waitFor({state:hidden?'attached':'visible',timeout:30000});
    await locator.evaluate(async i=>{await i.decode()});
    const res=await locator.evaluate(i=>{const r=i.getBoundingClientRect(),s=getComputedStyle(i);return {src:i.getAttribute('src'),native:[i.naturalWidth,i.naturalHeight],css:[parseFloat(s.width),parseFloat(s.height)].map(v=>Math.round(v*100)/100),visible:r.width>0 && r.height>0,mode:s.imageRendering}});
    A.equal(res.src,src);A.deepEqual(res.native,[48,48]);A.equal(res.mode,'pixelated');
    const body=await ctx.request.get(new URL(src,url).href);A(body.ok());A.equal(hash(await body.body()),hash(expected));
    return res;
   }
   // Real lobby map detail > retained build list.
   await p.locator('.mcard.pv[data-id=grass]').tap();await p.locator('.scene-sheet').waitFor();
   await p.locator('.scene-sheet footer button').filter({hasText:'构筑'}).tap();
   const retained=p.locator('.keep-card').filter({hasText:'以痛为力'});
   const build=await check(retained.locator('img')); A.deepEqual(build.css,[28,28]);
   await p.locator('.build-sheet header button').tap();await p.locator('.scene-sheet header button').tap();
   // Actual game start and game onUi event; fixture chooses cards without needing a lucky RNG roll.
   await p.locator('.play-btn').tap();await p.waitForFunction(()=>__app.game?.map&&!document.querySelector('.doors'),null,{timeout:90000});
   await p.evaluate(()=>{const g=__app.game,m=__app.me;g.cardOffers[m.id]=['pain_power','hp_up','dodge_crit'];__app.onGameUi('cards',m.id)});
   const card=p.locator('.cards-modal .card2').filter({hasText:'以痛为力'});
   const select=await check(card.locator('.c-ico'));
   const unrelated=await p.locator('.cards-modal .card2').filter({hasText:'冗余参数'}).locator('.c-ico').getAttribute('src'); A(unrelated.startsWith('data:image/png'));
   if(label==='bundle'){await p.waitForTimeout(300);await p.screenshot({path:'.cache/qa/dagger-pixellab/D-live-card.png'});}
   await card.tap();
   await p.waitForFunction(()=>__app.me.cards.pain_power===1&&!__app.cardOpen);
   // New offer after selection: owned card strip and its small icon sizing.
   await p.evaluate(()=>{const g=__app.game,m=__app.me;g.cardOffers[m.id]=['hp_up','dodge_crit','atk_up'];__app.onGameUi('cards',m.id)});
   const owned=await check(p.locator('.cards-modal .build span').filter({hasText:'以痛为力'}).locator('img'),h<=420);A.deepEqual(owned.css,[16,16]);A.equal(owned.visible,h>420);
   await p.locator('.cards-modal .card2').first().tap();await p.waitForFunction(()=>!__app.cardOpen);
   // Real pause touch, choose the actual icon to open card description.
   await p.locator('.pausebtn').tap();
   const pb=p.locator('.pause-modal .pb-t[data-id=pain_power]');const pause=await check(pb.locator('img'));A.deepEqual(pause.css,[22,22]);await pb.tap();A((await p.locator('.pb-info').innerText()).includes('每背负 1 个诅咒'));
   if(label==='bundle')await p.screenshot({path:'.cache/qa/dagger-pixellab/D-live-pause.png'});
   // Monster codex has no skill-card entry; the three real in-game card surfaces and retained list are covered.
   A.deepEqual(errs,[]); A.deepEqual(broken,[]);
   console.log(JSON.stringify({label,w,h,dpr,cpuSlowdown:16,build,select,owned,pause,sha256:hash(expected),errors:errs}));
   await ctx.close();
  }
 }finally{await b.close()}
})().catch(e=>{console.error(e);process.exit(1)});
