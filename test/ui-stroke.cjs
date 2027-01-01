// Actual touch-route check in an isolated browser context. Default performance baseline: CPU x16.
// Start a local static server for docs/ and set PREVIEW_URL if different.
const {chromium}=require(process.env.PLAYWRIGHT_MODULE||'../.cache/qa/node_modules/playwright');
const assert=require('node:assert/strict');
const url=process.env.PREVIEW_URL||'http://127.0.0.1:8957/';
const cpu=Number(process.env.CPU_RATE||16);
(async()=>{
 const b=await chromium.launch({channel:'chrome'});
 const results=[];
 try{
 for(const [width,height] of [[804,360],[568,320],[932,430]]){
  const p=await b.newPage({viewport:{width,height},deviceScaleFactor:3,isMobile:true,hasTouch:true});
  const cdp=await p.context().newCDPSession(p);
  await cdp.send('Emulation.setCPUThrottlingRate',{rate:cpu});
  const errors=[];p.on('pageerror',e=>errors.push(e.message));
  await p.addInitScript(()=>{
   localStorage.setItem('ai-girls-dungeon-v1',JSON.stringify({name:'视觉验收',chars:['deepseek','gpt','glm','claude'],seenUnlock:['glm','claude'],music:false,sound:false,tutorialSeen:true,pactBest:{},tokens:32649,story:{v:1,legacy:false,high:20,history:{},keep:[],pool:[],shovels:{},notices:[],tips:{pull:true},paid:{},credit:[],warehouse:true,firstEgg:{kind:'base',source:'主线'},compensation:[],chest:{at:Date.now(),stored:1740000,rare:10400000,gems:9*360000000,stars:0,loot:{},rolls:0}}}))
  });
  const tap=s=>p.locator(s).first().tap({timeout:20000});
  const check=async sel=>{const r=await p.locator(sel).evaluateAll(es=>es.filter(e=>e.getClientRects().length).map(e=>{const s=getComputedStyle(e);return [s.textShadow,parseFloat(s.webkitTextStrokeWidth),s.paintOrder,document.documentElement.classList.contains('font-compat-safe')]}));assert(r.length);for(const a of r){if(a[3]){assert.equal(a[1],0);assert.notEqual(a[0],'none');assert.equal((a[0].match(/rgb\(/g)||[]).length,12)}else{assert.equal(a[0],'none');assert(a[1]>0&&a[2].includes('stroke'))}}};
  const sample=()=>p.evaluate(()=>new Promise(resolve=>{let start,last,frames=[];const loop=t=>{start??=t;if(last!==undefined)frames.push(t-last);last=t;if(t-start<5000)requestAnimationFrame(loop);else{const arr=frames.slice().sort((a,b)=>a-b);resolve({seconds:(t-start)/1000,frames:frames.length,p50:arr[Math.floor(arr.length*.5)],p95:arr[Math.floor(arr.length*.95)],max:arr.at(-1),long:arr.filter(x=>x>50).length})}};requestAnimationFrame(loop)}));
  await p.goto(url);await p.waitForSelector('.play-btn',{timeout:60000});await p.evaluate(()=>document.fonts.ready);
  await p.waitForTimeout(1200);await check('.lb-tile .tl');const lobby=width===804?await sample():null;
  await tap('.dream-chest');await p.waitForSelector('.chest-sheet');const help=await p.locator('.chest-sheet .mh-help').evaluate(e=>getComputedStyle(e).boxShadow);
  assert.equal((help.match(/inset/g)||[]).length,2);
  const chest=width===804?await sample():null;
  await tap('.chest-sheet .mh-help');await p.getByText('稀有奖励',{exact:true}).last().waitFor({timeout:20000});
  await p.locator('.story-md').last().getByText('关闭',{exact:true}).tap();await p.locator('.chest-sheet').getByText('关闭',{exact:true}).tap();
  await tap('.t-gacha');await p.waitForSelector('.gacha2');assert.equal(await p.locator('.gacha2 .logo span').textContent(),'算力扭蛋');assert.equal(await p.locator('.gacha2 .gm-label').count(),0);const pity=await p.locator('.gp-pity .pb').evaluateAll(es=>es.map(e=>[e.querySelector('.pb-label span:last-child').getBoundingClientRect().left,e.querySelector('.st').getBoundingClientRect().left,e.querySelector('.st').getBoundingClientRect().right]));assert.deepEqual(pity[0],pity[1]);assert(await p.locator('.gacha2 .logo span').evaluate(e=>{const s=getComputedStyle(e);return document.documentElement.classList.contains('font-compat-safe')?s.webkitTextStrokeWidth==='0px'&&s.textShadow.includes('1px 0px 0px'):s.webkitTextStrokeWidth==='2px'}));await check('.gacha2 .outline,.gacha2 .o1,.gacha2 .logo span,.gacha2 .pull-btn small');
  const copy=await p.locator('.gacha2 .vc-n').evaluateAll(es=>es.map(e=>[getComputedStyle(e).textShadow,parseFloat(getComputedStyle(e).webkitTextStrokeWidth)]));assert(copy.every(x=>x[0]==='none'&&x[1]===0));
  const gacha=width===804?await sample():null;assert.deepEqual(errors,[]);
  const row={width,height,cpu,lobby,chest,gacha};results.push(row);console.log('PASS',JSON.stringify(row));await p.close()
 }
 }finally{await b.close()}
})().catch(e=>{console.error(e);process.exit(1)})

