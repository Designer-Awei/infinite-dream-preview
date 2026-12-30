// Compare with a loopback server serving ea48e60/web at 8919, candidate web at 8918.
const {chromium}=require(process.env.PLAYWRIGHT_PATH||'playwright');
const assert=require('node:assert/strict');
let issues=0;
const out=process.env.QA_OUT||'.cache/v4/screens';
require('fs').mkdirSync(out,{recursive:true});
(async()=>{
 const browser=await chromium.launch({channel:'chrome'});
 try {
 for(const [width,height,dpr] of [[568,320,2],[640,360,2],[667,375,2],[804,360,3],[932,430,3],[1280,720,1],[1024,360,3]]){
  for(const old of [true,false]){
   const ctx=await browser.newContext({viewport:{width,height},isMobile:true,hasTouch:true,deviceScaleFactor:dpr});
   const p=await ctx.newPage(),errs=[];
   p.on('pageerror',e=>errs.push(e.message));
   const tap=s=>p.locator(s).first().tap({timeout:4500});
   const shot=async(id)=>p.screenshot({path:out+'/'+width+'-'+(old?'old':'new')+'-'+id+'.png',scale:'css'});
   await p.goto('http://127.0.0.1:'+(old?8919:8918)+'/');
   await p.waitForSelector('.play-btn');await p.waitForTimeout(950);
   await p.evaluate(async()=>{
    window.L=await import('./js/lobby.js');window.S=await import('./js/save.js');window.D=await import('./js/data.js');window.m=S.load();
    window.draw=h=>{if(m.story)m.story.high=h;S.save();L.showLobby()};
    m.name='梦境冒险测试玩家';m.tutorialSeen=true;m.tokens=1234567;
    m.characterXP={deepseek:100000};
    draw(0);
   });
   await p.waitForTimeout(920);await shot('lobby');
   await tap('.set-btn');await p.waitForSelector('.set-p');await shot('settings');await p.touchscreen.tap(4,6);
   if(!old){
    for(const h of [0,1,2,3,5,6,7,9,10,20,30,40,50,60,70]){
     await p.evaluate(h=>draw(h),h);await p.waitForTimeout(500);
     const failures=await p.evaluate(h=>{
      const $=s=>document.querySelector(s), all=s=>[...document.querySelectorAll(s)],rect=s=>$(s).getBoundingClientRect();
      const errors=[],check=(b,k)=>{if(!b)errors.push(k)};
      const dots=all('.lm-tab em i'),tabs=all('.lm-tab'),i=Math.min(6,Math.floor(h/10));
      check(all('.lm-track .mcard').length===7&&$('.mcard.on').dataset.id===D.MAP_ORDER[i],'map');
      check(dots.length===3&&dots[i===0?0:i===6?2:1].classList.contains('on'),'dots');
      check(tabs.every(b=>Math.abs(b.offsetWidth-tabs[0].offsetWidth)<=1&&b.offsetHeight===tabs[0].offsetHeight&&b.scrollWidth<=b.clientWidth+1),'equal tabs');
      for(const [l,r] of [['.lb-brand .logo','.ttl-entry'],['.ttl-entry','.name-pill'],['.name-pill','.curpill'],['.li-name','.li-level'],['.li-level','.li-kit']]){
       check(rect(l).right<=rect(r).left+1&&$(l).scrollWidth<=$(l).clientWidth+1,l);
      }
      check(!!$('button.dream-chest')===(h>=2),'chest');
      check((rect('.pact-chip').width>0)===(h>=10),'chip');
      check(!$('.gated .rdot,.lb-pet .rdot'),'badges');
      check(rect('.play-btn').bottom<=innerHeight,'play');
      for(const s of ['.play-btn','.mcard.on .mc-foot','.lb-goal .g-tx b']){
       const e=$(s);check(e.scrollWidth<=e.clientWidth+1&&e.scrollHeight<=e.clientHeight+1,s);
      }
      return errors;
     },h);
     if(failures.length){issues++;console.log('CHECK',width,h,failures);}
     if(width===804||[1,10,70].includes(h))await shot(h);
    }
    await tap('.mcard.on');await tap('.level-choice');await shot('replay');
    await p.touchscreen.tap(5,6);
    assert.equal(await p.locator('.scene-sheet').count(),0);
    if(width===804||width===568){
     await tap('.pact-chip');await tap('.pact-row .pr-b:last-child');await p.touchscreen.tap(5,6);
     assert.equal(await p.evaluate(()=>D.pactLevel(m.pact)),0);
     for(const n of [1,4,8,12,16,19]){
      await p.evaluate(n=>{
       m.pact={};let v=n;
       for(const t of [...D.PACTS].reverse()){
        const qty=Math.min(t.max,Math.floor(v/t.pts));v-=qty*t.pts;m.pact[t.id]=qty;
       }
      },n);
      await tap('.pact-chip');await p.waitForSelector('.pact-x');await p.waitForTimeout(250);await shot('terms'+n);
      await tap('.pact-x button:last-child');await p.waitForTimeout(350);
      assert.equal(await p.locator('.trial-card.on').getAttribute('data-level'),String(n));
      await shot('trial'+n);
     }
    }
   }
   assert.deepEqual(errs,[]);console.log('done',width,old);
   await ctx.close();
  }
 }
 assert.equal(issues,0,'layout issues');
 }finally{await browser.close()}
})();
