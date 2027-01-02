// Lobby panel clearance, icon baseline and actual chest/hero axis layout across eight screen ratios.
const {chromium}=require(process.env.PLAYWRIGHT_MODULE||'../.cache/qa/node_modules/playwright');
const assert=require('node:assert/strict'),fs=require('node:fs');
const url=process.env.PREVIEW_URL||'http://127.0.0.1:9041/';
const out=process.env.QA_OUT||'.cache/qa/lobby-tile-baseline';
assert(['localhost','127.0.0.1'].includes(new URL(url).hostname));fs.mkdirSync(out,{recursive:true});
(async()=>{const b=await chromium.launch({channel:'chrome',args:['--mute-audio']});try{
for(const [width,height] of [[804,360],[568,320],[932,430],[480,320],[960,360],[1024,683],[1024,576],[1024,768]]){
const c=await b.newContext({viewport:{width,height},deviceScaleFactor:width>=1024?2:3,isMobile:true,hasTouch:true});const p=await c.newPage(),errors=[];p.on('pageerror',e=>errors.push(e.message));
await p.addInitScript(()=>{if(localStorage.getItem('qa-seeded'))return;localStorage.setItem('qa-seeded','1');const H=3600000;
const pet={uid:'qa-dragon',id:'dragon',stage:2,xp:350,q:4,skin:'gold',traits:[['dmg',20]],lock:false,t:1};
localStorage.setItem('ai-girls-dungeon-v1',JSON.stringify({name:'QA',sel:'glm',chars:['deepseek','gpt','glm'],seenUnlock:['glm'],tutorialSeen:true,music:false,sound:false,tokens:484,pets:{list:[pet],equipped:pet.uid,eggs:{base:1,ur:0,hur:0}},story:{v:1,high:10,legacy:false,history:{},keep:[],pool:[],shovels:{},notices:[],tips:{pull:true},paid:{},credit:[],warehouse:true,hatched:true,compensation:[],chest:{at:Date.now(),stored:12*H,rare:0,gems:100*100*H,stars:12*100*H,loot:{base:1},rolls:4}}}));});
await p.goto(url);await p.waitForSelector('.dream-chest');await p.evaluate(()=>document.fonts.ready);await p.waitForTimeout(2400);await p.locator(".toast").waitFor({state:"detached",timeout:15000});
await (await c.newCDPSession(p)).send('Emulation.setCPUThrottlingRate',{rate:16});
const bounds=await p.evaluate(()=>Object.fromEntries(['.lb-pet','.dream-chest','.chest-sprite','.lb-name','.lb-playrow','.play-btn','.pact-chip','.lb-island'].map(k=>{const e=document.querySelector(k),r=e.getBoundingClientRect();return[k,[r.x,r.y,r.width,r.height]]})));
const axes=await p.evaluate(()=>{const lb=document.querySelector('.lobby.lb'),r=lb.getBoundingClientRect(),bg=getComputedStyle(lb,'::before'),center=document.querySelector('.lb-center').getBoundingClientRect(),glow=document.querySelector('.lb-glow').getBoundingClientRect();return [r.left+parseFloat(bg.left)+parseFloat(bg.width)/2,center.left+center.width/2,glow.left+glow.width/2,bg.animationName]});
assert(Math.abs(axes[0]-axes[1])<.1&&Math.abs(axes[1]-axes[2])<.1&&axes[3]==='spin',JSON.stringify(axes));console.log(width,height,JSON.stringify(bounds),JSON.stringify(axes));const center=r=>[r[0]+r[2]/2,r[1]+r[3]/2];
assert(Math.abs(center(bounds['.lb-pet'])[0]-center(bounds['.dream-chest'])[0])<1);
assert(Math.abs(center(bounds['.lb-playrow'])[1]-center(bounds['.dream-chest'])[1])<1);
const clearance=await p.evaluate(()=>{const q=s=>document.querySelector(s).getBoundingClientRect();const l=q('.lb-info'),r=q('.lb-roster'),g=q('.lobby.lb');return {fraction:l.width/g.width,rosterRight:r.right-l.right,heroGap:(innerWidth/innerHeight<=1.8?(q('.lb-hero').left+q('.lb-hero').width/2-q('.lb-hero').width*parseFloat(getComputedStyle(document.querySelector('.lobby.lb')).getPropertyValue('--lb-actor-left'))):q('.lb-hero').left)-l.right,islandGap:q('.lb-island').left-l.right,rightInset:g.right-q('.lb-right').right,rightTopDelta:q('.topbar').right-q('.lb-right').right,rightFraction:(g.right-q('.lb-right').right)/g.width,leftFraction:(l.left-g.left)/g.width,sideDelta:Math.abs(l.left-g.left-(g.right-q('.lb-right').right))}});
assert(Math.abs(clearance.fraction-.295*.94/.96)<.001,JSON.stringify(clearance));assert(Math.abs(clearance.rosterRight)<1,JSON.stringify(clearance));assert(Math.abs(clearance.rightFraction-.03)<.0005&&Math.abs(clearance.leftFraction-.03)<.0005&&clearance.sideDelta<.1&&Math.abs(clearance.rightTopDelta)<.1,JSON.stringify(clearance));
console.log('HERO CLEARANCE',width,height,JSON.stringify(clearance));
const labels=await p.evaluate(()=>[...document.querySelectorAll('.lobby.lb .lb-tiles .tl')].map(e=>{const r=e.getBoundingClientRect(),o=e.closest('button').getBoundingClientRect();return {label:e.textContent,y:r.y,h:r.height,inside:r.left>=o.left+1&&r.right<=o.right-1}}));
const icons=await p.evaluate(()=>[...document.querySelectorAll('.lobby.lb .lb-tiles .ti img')].map(e=>{const r=e.getBoundingClientRect();return {w:r.width,h:r.height,nw:e.naturalWidth,nh:e.naturalHeight,loaded:e.complete}}));
assert.equal(icons.length,3);assert(icons.every(x=>x.loaded&&x.nw===128&&x.nh===128&&Math.abs(x.w-x.h)<.1&&Math.abs(x.w-icons[0].w)<.1),JSON.stringify(icons));
assert.equal(labels.length,3);
assert(Math.max(...labels.map(e=>e.y))-Math.min(...labels.map(e=>e.y))<.1,JSON.stringify(labels));
assert(labels.every(x=>x.inside),JSON.stringify(labels));console.log('TILE LABEL BASELINE',width,height,JSON.stringify(labels));
await p.screenshot({path:out+'/'+width+'x'+height+'.png'});
// Switching all three modes must keep the real chest outside the hero, on the play row.
for(const tab of ['大陆','每日','冒险']){
  await p.locator('.lm-tab').filter({hasText:tab}).tap();
  const a=await p.evaluate(()=>{const q=s=>document.querySelector(s).getBoundingClientRect();const c=q('.dream-chest'),r=q('.lb-playrow');return [document.querySelectorAll('.chest-hit').length,Math.abs((c.y+c.height/2)-(r.y+r.height/2))]});
  assert.equal(a[0],1);assert(a[1]<1,JSON.stringify(a));
}
await p.locator('.dream-chest').tap();await p.waitForSelector('.chest-sheet');assert.deepEqual(errors,[]);
await c.close();}
}finally{await b.close()}})().catch(e=>{console.error(e);process.exit(1)});
