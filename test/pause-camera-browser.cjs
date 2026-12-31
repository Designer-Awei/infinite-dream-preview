const {chromium}=require(process.env.PLAYWRIGHT_MODULE||'../.cache/qa/node_modules/playwright');
const assert=require('node:assert/strict');
const url=process.env.PREVIEW_URL||'http://127.0.0.1:8964/';
const baseline=process.argv.includes('--baseline');
(async()=>{const b=await chromium.launch({channel:'chrome',args:['--mute-audio']});try{for(const rate of [1,16]){
const p=await b.newPage({viewport:{width:804,height:360},deviceScaleFactor:3,hasTouch:true,isMobile:true});const errors=[];p.on('pageerror',e=>errors.push(e.message));
await p.addInitScript(()=>localStorage.setItem('ai-girls-dungeon-v1',JSON.stringify({name:'暂停测试',chars:['deepseek','gpt','glm','claude'],seenUnlock:['glm','claude'],sel:'deepseek',tutorialSeen:true,sound:false,music:false})));
await p.goto(url);await p.locator('.play-btn').waitFor({timeout:90000});await p.evaluate(()=>document.querySelector('.lm-tab[data-g=world]').click());await p.locator('.mcard.world').waitFor();await p.locator('.play-btn').tap();
await p.waitForFunction(()=>__app.game?.world&&!__app.worldWarmup&&!document.querySelector('.doors'),null,{timeout:90000});const c=await p.context().newCDPSession(p);await c.send('Emulation.setCPUThrottlingRate',{rate});
const trigger=async()=>{await p.evaluate(()=>{const pause=document.querySelector('.pausebtn');pause.addEventListener('click',()=>{const g=__app.game,r=__dbg.renderer;g.shake=14;r.cam.x-=50;r.cam.y-=25;g.lines.push({kind:'zap',x0:__app.me.x,y0:__app.me.y,x1:__app.me.x+85,y1:__app.me.y-20,life:.4,max:.4,w:2,color:'#aaffff'});},{once:true,capture:true});});await p.locator('.pausebtn').tap();await p.locator('.pause-modal').waitFor();};
const sample=()=>p.evaluate(async()=>{const g=__app.game,rows=[];for(let i=0;i<25;i++){await new Promise(requestAnimationFrame);const r=__dbg.renderer;rows.push([r.cam.x,r.cam.y,g.view.x0,g.view.y0,g.time,r.t,g.shake]);}const cv=document.querySelector('#view'),hash=()=>{const a=cv.getContext('2d').getImageData(0,0,cv.width,cv.height).data;let v=2166136261;for(let i=0;i<a.length;i+=29)v=Math.imul(v^a[i],16777619);return v};const start=hash();for(let i=0;i<5;i++)await new Promise(requestAnimationFrame);return{rows,hash:[start,hash()],paused:__app.paused};});
await trigger();const first=await sample();const distinct=new Set(first.rows.slice(2).map(r=>JSON.stringify(r.slice(0,4)))).size;
console.log(JSON.stringify({baseline,rate,distinct,hash:first.hash,first:first.rows[2],last:first.rows.at(-1),errors}));assert(first.paused);
if(baseline){assert(distinct>1,'baseline shake reproduced');await p.close();continue;}
assert.equal(distinct,1,'camera and draw origin stable');assert.equal(first.hash[0],first.hash[1],'paused canvas should be pixel-stable');assert.equal(new Set(first.rows.map(r=>r[4])).size,1,'simulation stopped');
await p.setViewportSize({width:932,height:430});await p.waitForTimeout(500);const resized=await sample();assert.equal(new Set(resized.rows.slice(2).map(r=>JSON.stringify(r.slice(0,4)))).size,1);assert.equal(resized.hash[0],resized.hash[1]);
const time=first.rows.at(-1)[4];await p.getByRole('button',{name:'继续',exact:true}).tap();await p.waitForFunction(t=>__app.game.time>t+0.15,time);assert(!await p.locator('.pause-modal').count());await trigger();const second=await sample();assert.equal(new Set(second.rows.slice(2).map(r=>JSON.stringify(r.slice(0,4)))).size,1);assert.equal(second.hash[0],second.hash[1]);assert.deepEqual(errors,[]);console.log('PASS repeat pause, resize, resume',rate);await p.close();
}}finally{await b.close();}})().catch(e=>{console.error(e);process.exit(1)});
