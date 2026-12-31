// Actual lobby-triggered CG, isolated profile. Optional normal-speed video for visual review.
const assert=require('node:assert/strict');
const fs=require('node:fs'),path=require('node:path');
const {chromium}=require(process.env.PLAYWRIGHT_MODULE||'../.cache/qa/node_modules/playwright');
const out=process.env.QA_OUT||'.cache/qa/cinema-full-bleed',url=process.env.PREVIEW_URL||'http://127.0.0.1:8994/';
fs.mkdirSync(out,{recursive:true});
const sleep=ms=>new Promise(r=>setTimeout(r,ms));
const pct=(a,p)=>[...a].sort((x,y)=>x-y)[Math.max(0,Math.ceil(a.length*p)-1)]||0;
async function scenario(browser,width,height,cpu,record=false){
 const tag=`${width}x${height}-${cpu}x`,context=await browser.newContext({viewport:{width,height},deviceScaleFactor:3,hasTouch:true,isMobile:true,...(record?{recordVideo:{dir:out,size:{width,height}}}:{})});
 const page=await context.newPage(),errors=[];page.on('pageerror',e=>errors.push(e.message));const wall=Date.now();
 try{
   await page.goto(url);await page.locator('.play-btn').waitFor({timeout:90000});
   await page.evaluate(async()=>{const S=await import('./js/save.js'),L=await import('./js/lobby.js');window.cinemaState={S,L,m:S.load()};});
   if(cpu>1)await (await context.newCDPSession(page)).send('Emulation.setCPUThrottlingRate',{rate:cpu});
   await page.evaluate(()=>{
     const {S,L,m}=cinemaState;m.story.high=10;m.story.cinema='pending';m.tutorialSeen=true;S.save();
     window.cgStats={frames:[],first:null,last:null,vis:false,cover:[],captions:[]};
     const check=now=>{
       const md=document.querySelector('.story-cg'),cv=md?.querySelector('canvas'),cap=md?.querySelector('.cg-caption');
       if(md&&cv){
         if(!cgStats.vis)cgStats.vis=true;
         const r=cv.getBoundingClientRect(),s=getComputedStyle(md);
         if(Math.abs(r.left)>1||Math.abs(r.top)>1||Math.abs(r.right-innerWidth)>1||Math.abs(r.bottom-innerHeight)>1||s.backgroundColor!=='rgb(16, 28, 61)'||s.animationName!=='none'||getComputedStyle(cv).transform!=='none'||getComputedStyle(cv).opacity!=='1')cgStats.cover.push([r.x,r.y,r.width,r.height,s.backgroundColor,s.animationName,getComputedStyle(cv).transform]);
         if(cap.textContent!=='草原之外'&&!cgStats.first){cgStats.first=now;cgStats.last=now;}
         if(cgStats.first&&!md.querySelector('.cg-actions button')){cgStats.frames.push(now-cgStats.last);cgStats.last=now;}
         if(cap.textContent!==cgStats.captions.at(-1))cgStats.captions.push(cap.textContent);
       }
       if(!cgStats.vis||md)requestAnimationFrame(check);
     };requestAnimationFrame(check);L.showLobby();
   });
   await page.locator('.cg-caption').filter({hasText:'幻觉之眼闭上了。'}).waitFor({timeout:90000});const startSecs=(Date.now()-wall)/1000;
   if(record)console.log('VIDEO_START',startSecs);
   // Time-based screenshots cover each phase, actual frames without time mocks.
   const phases=[[1,'eye'],[3.45,'closed'],[4.65,'bridge'],[10.3,'pan-north'],[14.0,'pan-south'],[16.7,'camp'],[19,'end']];
   const elapsed=()=>page.evaluate(()=>performance.now()-cgStats.first);
   for(const [t,name] of phases){const ms=await elapsed();await sleep(Math.max(0,t*1000-ms));
      const labelsClear=await page.evaluate(()=>{const cap=document.querySelector('.cg-caption').getBoundingClientRect();return [...document.querySelectorAll('.cg-region')].filter(e=>+e.style.opacity>.1).every(e=>{const r=e.getBoundingClientRect();return r.left>=0&&r.right<=innerWidth&&r.top>=0&&r.bottom<cap.top;});});assert(labelsClear,'region label crosses caption or viewport');
      if(!record&&(width===804||name==='pan-north'||name==='end'))await page.screenshot({path:path.join(out,`${tag}-${name}.png`)});
   }
   await page.getByRole('button',{name:'继续主线'}).waitFor({timeout:90000});
   const final=await page.evaluate(()=>{const cv=document.querySelector('.cg-art');const ctx=cv.getContext('2d');const p=ctx.getImageData(0,80,cv.width,1).data;return{w:cv.width,h:cv.height,ends:[...p.slice(0,4),...p.slice(-4)],...cgStats};});
   assert.equal(final.h,320);assert(Math.abs(final.w/320-width/height)<.006);assert.deepEqual(final.cover,[]);assert.deepEqual(final.captions.slice(-4),['幻觉之眼闭上了。','草原尽头的屏障，也随之消散。','你走过的地方，只是梦境的一角。','梦境大陆，已开放']);assert(final.ends[3]===255&&final.ends[7]===255);
   if(!record)await page.screenshot({path:path.join(out,`${tag}-choice.png`)});await page.getByRole('button',{name:'继续主线'}).tap();await page.locator('.story-cg').waitFor({state:'detached'});await page.waitForTimeout(450);
   assert(await page.evaluate(()=>!cinemaState.m.story.cinema&&cinemaState.m.story.high===10&&!localStorage.getItem('ai-girls-dungeon-world-v1')&&!cinemaState.m.codex?.boss_eye?.seen&&!document.querySelector('.cg-return-cover')));
   if(record){console.log('VIDEO_END',(Date.now()-wall)/1000);await page.waitForTimeout(600);}
   // Replay, skip, interrupted-resume and fallback are exercised in the existing story-browser test too.
   if(!record&&width===568){
     await page.evaluate(()=>{cinemaState.m.story.cinema='playing';cinemaState.S.save();cinemaState.L.showLobby();});
     await page.getByRole('button',{name:'继续播放'}).waitFor({timeout:90000});await page.getByRole('button',{name:'继续播放'}).tap();await page.getByRole('button',{name:'跳过'}).tap();await page.locator('.story-cg').waitFor({state:'detached'});
     assert(await page.evaluate(()=>!cinemaState.m.story.cinema&&cinemaState.m.story.high===10));
   }
   assert.deepEqual(errors,[]);const a=final.frames.slice(1);console.log(JSON.stringify({tag,frames:a.length,p95:+pct(a,.95).toFixed(2),max:+Math.max(...a).toFixed(2),gt50:a.filter(x=>x>50).length,canvas:[final.w,final.h],fullCoverage:true,captions:final.captions,startSecs}));
 }finally{await page.close();const video=page.video();if(video)console.log('VIDEO',await video.path());await context.close();}
}
(async()=>{const browser=await chromium.launch({channel:'chrome',args:['--mute-audio','--disable-background-networking']});try{
 if(process.env.CG_RECORD==='1')await scenario(browser,804,360,1,true);
 else for(const [w,h] of [[804,360],[568,320],[932,430]])await scenario(browser,w,h,16);
}finally{await browser.close();}})().catch(e=>{console.error(e);process.exit(1)});
