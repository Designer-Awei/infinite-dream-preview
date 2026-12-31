const {chromium}=require(process.env.PLAYWRIGHT_MODULE||'../.cache/qa/node_modules/playwright');
const assert=require('node:assert/strict'),fs=require('node:fs');
const url=process.env.PREVIEW_URL||'http://127.0.0.1:9041/',out=process.env.QA_OUT||'.cache/qa/chest-flight';
assert(['localhost','127.0.0.1'].includes(new URL(url).hostname));
fs.mkdirSync(out,{recursive:true});
(async()=>{const b=await chromium.launch({channel:'chrome',args:['--mute-audio']});try{
 for(const [mode,width,height] of [['normal',804,360],['rich',568,320],['rich',932,430],['zero',804,360],['reduced',804,360],['resize',804,360],['navigate',804,360],['hidden',804,360]]){
  const c=await b.newContext({viewport:{width,height},deviceScaleFactor:3,isMobile:true,hasTouch:true,reducedMotion:mode==='reduced'?'reduce':'no-preference'});
  const p=await c.newPage(),errors=[];p.on('pageerror',e=>errors.push(e.message));
  await p.addInitScript(({mode})=>{
   const H=3600000,rich=mode==='rich',loot=rich?{base:1,ur:1,hur:1,mat0:1,mat1:1,mat2:1,mat3:1,mat4:1,mat5:1}:mode==='zero'?{stash:1}:{};
   localStorage.setItem('ai-girls-dungeon-v1',JSON.stringify({name:'宝箱验收',chars:['deepseek','gpt','glm'],seenUnlock:['glm'],tutorialSeen:true,pactBest:{},pact:{},music:false,sound:false,sel:'glm',tokens:330,story:{v:1,high:10,legacy:false,history:{},keep:[],pool:[],shovels:{},notices:[],tips:{pull:true},paid:{},credit:[],warehouse:true,firstEgg:{kind:'base',source:'主线'},compensation:[],chest:{at:Date.now(),stored:24*H,rare:1.2*H,gems:(mode==='zero'?0:rich?555:60)*100*H,stars:(rich?42:2)*100*H,loot,rolls:rich?8:0}}}));
  },{mode});await p.goto(url);await p.waitForSelector('.play-btn',{timeout:60000});await p.evaluate(()=>document.fonts.ready);
  await (await c.newCDPSession(p)).send('Emulation.setCPUThrottlingRate',{rate:16});
  await p.locator('.dream-chest').tap();await p.waitForSelector('.chest-sheet');
  await p.evaluate(()=>{const vals=[];let last=0;window.flightProbe={vals};const run=t=>{const v=document.querySelector('.chest-claim-fx');if(v){if(last)vals.push(t-last);last=t;window.flightProbe.started=true;window.flightProbe.text=document.querySelector('.tok')?.textContent;}else if(window.flightProbe.started){window.flightProbe.done=true;return;}requestAnimationFrame(run)};requestAnimationFrame(run);});
  await p.locator('.chest-sheet footer button').tap();assert.equal(await p.locator('.chest-sheet').count(),0);
  const n=await p.evaluate(()=>JSON.parse(localStorage.getItem('ai-girls-dungeon-v1'))),expected=mode==='zero'?330:mode==='rich'?885:390;
  assert.equal(n.tokens,expected);assert.equal(n.mine.stars,mode==='rich'?42:2);if(mode==='zero')assert.equal(n.stash,1);
  const fx=p.locator('.chest-claim-fx');
  if(mode==='reduced'){assert.equal(await fx.count(),0);}
  else{
    await fx.waitFor();assert.equal(await fx.count(),1);
    assert.equal(await fx.evaluate(n=>n.width/innerWidth),2);
    if(mode==='navigate')await p.locator('.set-btn').tap();
    else if(mode==='resize')await p.setViewportSize({width:width+12,height});
    else if(mode==='hidden')await p.evaluate(()=>{Object.defineProperty(document,'hidden',{value:true,configurable:true});document.dispatchEvent(new Event('visibilitychange'));});
    else if(!process.env.QA_PERF_ONLY){await p.waitForTimeout(740);await p.screenshot({path:out+'/'+mode+'-'+width+'.png'});}
    await fx.waitFor({state:'detached',timeout:8000});
    await p.waitForFunction(()=>window.flightProbe.done,{},{timeout:3000});
    const a=await p.evaluate(()=>window.flightProbe.vals.sort((a,b)=>a-b));
    console.log(mode,width,height,'frames',a.length,'P95',a[Math.floor(a.length*.95)],'max',a.at(-1),'over50',a.filter(x=>x>50).length);
  }
  assert.equal(await p.locator('.chest-receipt-toast').count(),0);
  assert.equal(await p.locator('.tok').first().innerText(),String(expected));
  assert.equal(await p.evaluate(()=>JSON.parse(localStorage.getItem('ai-girls-dungeon-v1')).tokens),expected);
  assert.deepEqual(errors,[]);console.log('PASS',mode,width,height);await c.close();
 }
}finally{await b.close()}})().catch(e=>{console.error(e);process.exit(1)});
