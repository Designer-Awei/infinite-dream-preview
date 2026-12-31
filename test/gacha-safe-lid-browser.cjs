const {chromium}=require(process.env.PLAYWRIGHT_MODULE||'../.cache/qa/node_modules/playwright'),assert=require('node:assert/strict'),fs=require('fs');
const out=process.env.QA_OUT||'.cache/qa/gacha-safe-lid',url=process.env.PREVIEW_URL||'http://127.0.0.1:9879/';fs.mkdirSync(out,{recursive:true});
(async()=>{const b=await chromium.launch({channel:'chrome',args:['--mute-audio']});try{
 for(const [w,h] of [[480,320],[568,320],[640,360],[804,360],[932,430],[1024,683],[1024,768]]){const c=await b.newContext({viewport:{width:w,height:h},deviceScaleFactor:2,isMobile:true,hasTouch:true}),p=await c.newPage(),errors=[];p.on('pageerror',e=>errors.push(e.message));
 await p.addInitScript(()=>localStorage.setItem('ai-girls-dungeon-v1',JSON.stringify({tokens:100000,stash:4,name:'QA',sel:'deepseek',chars:['deepseek','gpt'],seenUnlock:['deepseek','gpt','grok','claude','doubao','glm','qwen'],titles:{seen:['novice','slayer','boss_hunter','reactor','phantom','walker','nightmare','eternal','digger','prospector','contractor','core_king','pet_pal','breeder','legend_keeper','beast_master','rainbow_lord','stash_star','world_explorer','world_cartographer','world_walker','world_frontier','stash_king']},tutorialSeen:true,sound:false,music:false,story:{v:1,high:20,legacy:false,history:{},pool:[],keep:[],notices:[],tips:{},paid:{},credit:[],warehouse:true,compensation:[],trialReceipts:[]}})));
 await p.goto(url);await p.waitForSelector('.t-gacha');await p.evaluate(()=>document.fonts.ready);await p.waitForTimeout(1600);await p.evaluate(()=>document.querySelectorAll('.modal').forEach(n=>n.remove()));await p.locator('.t-gacha').click();await p.waitForSelector('.gacha2 .stashbar');
 await (await c.newCDPSession(p)).send('Emulation.setCPUThrottlingRate',{rate:16});
 for(const side of ['none','left','right']){await p.evaluate(side=>{const s=document.querySelector('.gacha2');s.style.setProperty('--g-sl',side==='left'?'4.5vw':'0px');s.style.setProperty('--g-sr',side==='right'?'4.5vw':'0px');},side);const a=await p.evaluate(()=>{const q=s=>document.querySelector(s),r=s=>q(s).getBoundingClientRect(),g=r('.gm-base'),d=r('.gm-dome'),s=r('.stashbar'),p=r('.gp'),p2=r('.gp-btns'),tb=r('.gacha2 .topbar'),issues=[],back=r('.back-btn'),logo=r('.gacha2 .logo'),sub=r('.gacha2 .logo span'),range=document.createRange();range.selectNode(q('.gacha2 .logo').firstChild);const title=range.getBoundingClientRect(),shadow=getComputedStyle(q('.back-btn')).boxShadow;
 if(Math.abs(back.height-logo.height)>.25||Math.abs(back.top-logo.top)>.25||sub.top-title.bottom<1)issues.push('header overlap '+JSON.stringify([back.height,logo.height,sub.top-title.bottom]));
 if(shadow.split(/,(?![^()]*\))/).some(x=>!x.includes('inset')))issues.push('back shadow '+shadow);
 const ray=getComputedStyle(q('.gacha2'),'::before'),radius=Math.min(parseFloat(ray.width),parseFloat(ray.height))/2,far=Math.hypot(innerWidth*.75,innerHeight*.5);if(radius<far)issues.push('ray corners '+radius+' < '+far);
 const cards=[...document.querySelectorAll('.gp-feat .vc')],cardRects=cards.map(x=>x.getBoundingClientRect());if(cards.length!==5)issues.push('card count');for(let i=0;i<cards.length;i++){const el=cards[i],c=cardRects[i];for(const n of ['.vc-i','.vc-n','.vc-s']){const item=el.querySelector(n);if(!item||getComputedStyle(item).display==='none')continue;const v=item.getBoundingClientRect();if(v.left<c.left-1||v.right>c.right+1||v.top<c.top-1||v.bottom>c.bottom+1)issues.push('card clipped '+n+' '+i);}if(i&&c.left<cardRects[i-1].right-1)issues.push('card overlap '+i);}

 for(const n of ['.stashbar','.gp-banner','.pull-btn'])for(const el of document.querySelectorAll(n))if(getComputedStyle(el).boxShadow!=='none')issues.push('shadow '+n);for(const el of document.querySelectorAll('.gp-head button,.pull-btn,.vc.feat .vc-n'))if(el.scrollWidth>el.clientWidth+1)issues.push('overflow '+el.textContent);return {g:g.bottom,s:s.bottom,p:p.bottom,p2:p2.bottom,left:d.left,right:innerWidth-p.right,top:tb.top,ticks:document.querySelectorAll('.stashbar .sb-t').length,issues};});assert(Math.abs(a.g-a.s)<1.1&&Math.abs(a.g-a.p2)<1.1,JSON.stringify(a));assert(Math.abs(a.right-w*Math.max(.03,side==='right'?.045+.955*.02:0))<.25,JSON.stringify(a));assert.equal(a.ticks,0);assert.equal(await p.locator('.gp-feat .vc').count(),5);assert.deepEqual(a.issues,[]);console.log(w,h,side,JSON.stringify(a));if(side==='none')await p.screenshot({path:out+'/'+w+'x'+h+'.png'});}
 if(w===804){for(const n of [0,1]){await p.locator('.pull-btn').nth(n).click();await p.waitForSelector('.pull-ov.ready',{timeout:15000});const cap=await p.locator('.pv-cap').boundingBox();await p.touchscreen.tap(cap.x+cap.width/2,cap.y+cap.height/2);await p.waitForSelector('.pv-cap.open');const data=await p.evaluate(()=>{const ov=document.querySelector('.pull-ov'),top=ov.querySelector('.pv-cap .cap-a-lid'),lin=ov.querySelector('.pv-cap .cap-a-rim');return {top:getComputedStyle(top).animationName,inside:getComputedStyle(lin).animationName,dur:getComputedStyle(top).animationDuration,flash:ov.classList.contains('flash')};});assert.equal(data.top,'capABreathe');assert.equal(data.inside,'capABreatheRim');assert.equal(data.dur,'1s');assert.equal(data.flash,false);
 // Sample the live light separately from performance recording. Its left and
 // right hot spots should move in opposite vertical directions as the lid falls.
 const probe=()=>p.evaluate(()=>{
   const cv=document.querySelector('.pv-cap canvas.cap-a-light');
   const ctx=cv.getContext('2d');
   const peak=x=>{
     const alpha=ctx.getImageData(x,70,1,84).data;
     let pos=3;
     for(let i=7;i<alpha.length;i+=4)if(alpha[i]>alpha[pos])pos=i;
     return [Math.floor(pos/4)+70,alpha[pos]];
   };
   return {left:peak(94),right:peak(306),bottom:document.querySelector('.cap-a-bottom').getBoundingClientRect().bottom};
 });
 const early=await probe();
 await p.waitForTimeout(530);
 const late=await probe();
 assert.equal(early.bottom,late.bottom);
 assert(late.left[0]>early.left[0]+5 && late.right[0]<early.right[0]-5,JSON.stringify({early,late}));
 assert(late.left[1]>70 && late.right[1]>70);
 await p.screenshot({path:out+'/open-'+n+'.png'});await p.waitForSelector('.pv-foot button',{timeout:30000});assert.equal(await p.locator('.pull-ov.flash').count(),0);await p.screenshot({path:out+'/result-'+n+'.png'});await p.locator('.pv-foot button').first().click();await p.waitForSelector('.gacha2');await p.waitForTimeout(500);console.log('PASS real pull no flash',n?10:1,data);}}
 assert.deepEqual(errors,[]);await c.close();}
}finally{await b.close()}})().catch(e=>{console.error(e);process.exit(1)})
