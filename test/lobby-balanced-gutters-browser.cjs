const {chromium}=require(process.env.PLAYWRIGHT_MODULE||'../.cache/qa/node_modules/playwright'),fs=require('fs'),assert=require('node:assert/strict');
const out=process.env.QA_OUT||'.cache/qa/lobby-gutter-3';fs.mkdirSync(out,{recursive:true});
const url=process.env.PREVIEW_URL||'http://127.0.0.1:9041/';
assert(['localhost','127.0.0.1'].includes(new URL(url).hostname));
(async()=>{const b=await chromium.launch({channel:'chrome',args:['--mute-audio']});try{
for(const [width,height] of [[480,320],[568,320],[640,360],[804,360],[932,430],[960,360],[1024,683],[1024,768]]){
 const c=await b.newContext({viewport:{width,height},deviceScaleFactor:width>=1024?2:3,isMobile:true,hasTouch:true});const p=await c.newPage(),errors=[];p.on('pageerror',e=>errors.push(e.message));
 await p.addInitScript(()=>{window.Capacitor={};const H=3600000;localStorage.setItem('ai-girls-dungeon-v1',JSON.stringify({name:'玩家8359',sel:'glm',chars:['deepseek','gpt','grok','claude','doubao','glm','qwen'],seenUnlock:['deepseek','gpt','grok','claude','doubao','glm','qwen'],tutorialSeen:true,music:false,sound:false,tokens:484,pets:{list:[{uid:'qa-dragon',id:'dragon',stage:2,xp:350,q:4,skin:'gold',traits:[['dmg',20]],lock:false,t:1}],equipped:'qa-dragon',eggs:{base:1,ur:0,hur:0}},story:{v:1,high:10,legacy:false,history:{},keep:[],pool:[],shovels:{},notices:[],tips:{pull:true},paid:{},credit:[],warehouse:true,hatched:true,compensation:[],chest:{at:Date.now(),stored:12*H,rare:0,gems:100*100*H,stars:12*100*H,loot:{base:1},rolls:4}}}));});
 await p.goto(url);await p.waitForSelector('.dream-chest');await p.evaluate(()=>document.fonts.ready);await p.waitForTimeout(2200);
 const cd=await c.newCDPSession(p);await cd.send('Emulation.setCPUThrottlingRate',{rate:16});
 const samples=[];
 for(const side of ['none','left','right']){
  await p.evaluate(side=>{const lobby=document.querySelector('.lobby.lb');lobby.style.setProperty('--lb-safe-left',side==='left'?'4.5vw':'0px');lobby.style.setProperty('--lb-safe-right',side==='right'?'4.5vw':'0px');},side);
  await p.waitForTimeout(200);
  const data=await p.evaluate(()=>{const q=s=>document.querySelector(s),r=s=>q(s).getBoundingClientRect(),l=r('.lb-info'),rr=r('.lb-right'),top=r('.lb-brand'),center=r('.lb-hero canvas.lb-anim'),pet=r('.lb-pet'),chest=r('.dream-chest'),play=r('.lb-playrow'),b=r('.lb-left'),issues=[];
   const range=e=>{const x=document.createRange();x.selectNodeContents(e);return x.getBoundingClientRect()};
   for(const [parent,child] of [['.lb-tile','.tl'],['.play-btn','.pt'],['.pact-chip','.pc-t'],['.li-kit','span'],['.lb-goal','.g-go'],['.lb-info','.li-skills']])for(const e of document.querySelectorAll(parent)){const f=e.querySelector(child);if(!f?.getClientRects().length)continue;const a=e.getBoundingClientRect(),z=child==='.li-skills'?f.getBoundingClientRect():range(f);if(z.left<a.left-1||z.right>a.right+1||z.top<a.top-1||z.bottom>a.bottom+1)issues.push([parent,child,Math.round(z.right-a.right),Math.round(z.bottom-a.bottom)]);}
   for(const el of document.querySelectorAll(".li-chips .role,.lb-goal.daily-note .g-tx b,.lb-goal.unlock-note .g-tx b"))if(el.scrollWidth>el.clientWidth+1)issues.push(["short-label",el.textContent,el.scrollWidth,el.clientWidth]);
   return {left:l.left,right:innerWidth-rr.right,bottom:innerHeight-b.bottom,rightBottom:innerHeight-rr.bottom,brandAlign:top.left-l.left,heroClear:center.left-l.right,heroRight:rr.left-center.right,petAxis:pet.left+pet.width/2,chestAxis:chest.left+chest.width/2,playAxis:play.top+play.height/2,chestY:chest.top+chest.height/2,issues};
  });
  const ray=await p.evaluate(()=>{const lb=document.querySelector('.lobby.lb'),r=lb.getBoundingClientRect(),bg=getComputedStyle(lb,'::before'),w=parseFloat(bg.width),h=parseFloat(bg.height),cx=r.left+parseFloat(bg.left)+w/2,cy=r.top+parseFloat(bg.top)+h/2;const corners=[[0,0],[innerWidth,0],[0,innerHeight],[innerWidth,innerHeight]];return {w,h,cx,cy,far:Math.max(...corners.map(([x,y])=>Math.hypot(x-cx,y-cy)))};});
  assert(Math.abs(ray.w-ray.h)<.1&&Math.min(ray.w,ray.h)/2>ray.far+1,JSON.stringify(ray));
  const expected=(side==='none'?0:.045),pad=(1-expected)*.02,edge=Math.max(.03,expected+pad);
  assert(Math.abs(data.left-width*(side==='left'?edge:.03))<.2&&Math.abs(data.right-width*(side==='right'?edge:.03))<.2);
  assert(Math.abs(data.bottom-height*.05)<.2&&Math.abs(data.rightBottom-height*.05)<.2);
  assert(data.heroClear>=4&&data.heroRight>=4&&Math.abs(data.brandAlign)<.1&&Math.abs(data.petAxis-data.chestAxis)<1&&Math.abs(data.chestY-data.playAxis)<1);assert.deepEqual(data.issues,[]);
  samples.push({side,...data});console.log(width,height,JSON.stringify(samples.at(-1))); 
  if(side==='none'||width===804)await p.screenshot({path:out+'/'+width+'x'+height+'-'+side+'.png'});
 }
 assert(!errors.length,errors.join(';'));await c.close();
}
}finally{await b.close()}})().catch(e=>{console.error(e);process.exitCode=1});
