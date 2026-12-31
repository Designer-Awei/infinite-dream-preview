const {chromium}=require(process.env.PLAYWRIGHT_MODULE||'../.cache/qa/node_modules/playwright'),assert=require('node:assert/strict'),fs=require('fs');
const out=process.env.QA_OUT||'.cache/qa/tablet-responsive',url=process.env.PREVIEW_URL||'http://127.0.0.1:9879/';fs.mkdirSync(out,{recursive:true});
(async()=>{const browser=await chromium.launch({channel:'chrome',args:['--mute-audio']});try{
 for(const [w,h] of [[480,320],[804,360],[1024,683]]){const ctx=await browser.newContext({viewport:{width:w,height:h},deviceScaleFactor:w===804?3:2,isMobile:true,hasTouch:true}),p=await ctx.newPage(),errors=[];p.on('pageerror',e=>errors.push(e.message));
 await p.addInitScript(()=>localStorage.setItem('ai-girls-dungeon-v1',JSON.stringify({tokens:100000,stash:4,name:'QA',sel:'deepseek',chars:['deepseek','gpt'],seenUnlock:['deepseek','gpt','grok','claude','doubao','glm','qwen'],tutorialSeen:true,sound:false,music:false,pets:{list:[],eggs:{base:0,ur:0,hur:0}},story:{v:1,high:20,legacy:false,history:{},pool:[],keep:[],notices:[],tips:{pull:true},paid:{},credit:[],warehouse:true,compensation:[],trialReceipts:[]}})));
 await p.goto(url);await p.waitForSelector('.t-gacha');await p.evaluate(()=>document.fonts.ready);await p.waitForTimeout(1400);
 const cdp=await ctx.newCDPSession(p);await cdp.send('Emulation.setCPUThrottlingRate',{rate:16});
 for(const [name,sel,expected] of [['role','.li-more','.cd-panel'],['gacha','.t-gacha','.gacha2'],['warehouse','.lb-pet','.wh-panel'],['mine','.t-mine','.mine-hub']]){
 await p.evaluate(async()=>{document.querySelectorAll('.modal').forEach(x=>x.remove());(await import('./js/lobby.js')).showLobby()});await p.waitForTimeout(1100);await p.evaluate(()=>document.querySelectorAll('.modal').forEach(x=>x.remove()));
 await p.locator(sel).first().tap({timeout:12000});await p.locator(expected).waitFor({timeout:12000});await p.waitForTimeout(1100);
 const report=await p.evaluate(({name,expected})=>{const q=s=>document.querySelector(s),r=s=>q(s).getBoundingClientRect(),b=r(expected),issues=[],z=Number(getComputedStyle(q(expected)).zoom)||1;
 if(b.left<-1||b.top<-1||b.right>innerWidth+1||b.bottom>innerHeight+1)issues.push('panel overflow');
 if(name==='gacha'){const g=r('.gm-base'),s=r('.stashbar'),p=r('.gp-btns');if(Math.abs(g.bottom-s.bottom)>1.5||Math.abs(g.bottom-p.bottom)>1.5)issues.push('bottom alignment');if(q('.gp-title').scrollWidth>q('.gp-title').clientWidth+2)issues.push('pool title clipped');if(document.querySelectorAll('.gp-feat .vc').length!==5)issues.push('wrong cards');if(document.querySelectorAll('.stashbar .sb-t').length)issues.push('old ticks');}
 if(name==='warehouse'){const a=r('.wh-tl h2'),d=r('.wh-dexbtn'),wallet=r('.wh-wallet');if(a.right>d.left+1||d.right>wallet.left+1)issues.push('warehouse header overlap');}
 if(name==='mine'){const timer=q('.mh-freecu'),b=r('.mh-freecu'),last=r('.mine-hub .topbar>.pill:last-child');if(timer.clientWidth+2<timer.scrollWidth&&getComputedStyle(timer).overflowX==='hidden')issues.push('timer clipped');if(b.right>last.right)issues.push('timer outside');}
 if(innerWidth===1024&&name!=='gacha'&&z<1.15)issues.push('tablet scale missing');
 return {issues,zoom:z,screen:[innerWidth,innerHeight],bounds:[b.x,b.y,b.width,b.height]};},{name,expected});
 assert.deepEqual(report.issues,[],JSON.stringify(report));console.log(w,h,name,JSON.stringify(report));await p.screenshot({path:out+'/'+w+'x'+h+'-'+name+'.png'});
 }
 assert.deepEqual(errors,[]);await ctx.close();}
}finally{await browser.close()}})().catch(e=>{console.error(e);process.exitCode=1});
