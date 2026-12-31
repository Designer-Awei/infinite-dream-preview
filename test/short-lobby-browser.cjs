// Compact landscape, all seven heroes and three modes, 16x CPU.
// Lobby chest and hero axis layout: real browser, synthetic profile, five screen ratios.
const {chromium}=require(process.env.PLAYWRIGHT_MODULE||'../.cache/qa/node_modules/playwright');
const assert=require('node:assert/strict'),fs=require('node:fs');
const url=process.env.PREVIEW_URL||'http://127.0.0.1:9041/';
const out=process.env.QA_OUT||'.cache/qa/short-lobby-audit';
assert(['localhost','127.0.0.1'].includes(new URL(url).hostname));fs.mkdirSync(out,{recursive:true});
(async()=>{const b=await chromium.launch({channel:'chrome',args:['--mute-audio']});try{
for(const [width,height] of [[480,320],[568,320],[1024,768]]){
const c=await b.newContext({viewport:{width,height},deviceScaleFactor:width>=1024?2:3,isMobile:true,hasTouch:true});const p=await c.newPage(),errors=[];p.on('pageerror',e=>errors.push(e.message));
await p.addInitScript(()=>{if(localStorage.getItem('qa-seeded'))return;localStorage.setItem('qa-seeded','1');const H=3600000;
const pet={uid:'qa-dragon',id:'dragon',stage:2,xp:350,q:4,skin:'gold',traits:[['dmg',20]],lock:false,t:1};
localStorage.setItem('ai-girls-dungeon-v1',JSON.stringify({name:'QA',sel:'glm',chars:['deepseek','gpt','glm'],seenUnlock:['glm'],tutorialSeen:true,music:false,sound:false,tokens:484,pets:{list:[pet],equipped:pet.uid,eggs:{base:1,ur:0,hur:0}},story:{v:1,high:10,legacy:false,history:{},keep:[],pool:[],shovels:{},notices:[],tips:{pull:true},paid:{},credit:[],warehouse:true,hatched:true,compensation:[],chest:{at:Date.now(),stored:12*H,rare:0,gems:100*100*H,stars:12*100*H,loot:{base:1},rolls:4}}}));});
await p.goto(url);await p.waitForSelector('.dream-chest');await p.evaluate(()=>document.fonts.ready);await p.waitForTimeout(2400);await p.locator(".toast").waitFor({state:"detached",timeout:15000});
await (await c.newCDPSession(p)).send('Emulation.setCPUThrottlingRate',{rate:16});
const report=[];
const audit=()=>p.evaluate(()=>{
  const issues=[],q=s=>document.querySelector(s),contains=(outer,inner,t=1.5)=>inner.left>=outer.left-t&&inner.right<=outer.right+t&&inner.top>=outer.top-t&&inner.bottom<=outer.bottom+t;
  const range=e=>{const r=document.createRange();r.selectNodeContents(e);return r.getBoundingClientRect()};
  for(const [parent,child] of [['.lb-tile','.tl'],['.play-btn','.pt'],['.pact-chip','.pc-t'],['.li-kit','span'],['.lb-goal','.g-go'],['.lb-goal.daily-note','.g-tx b'],['.lb-goal.unlock-note','.g-tx b'],['.li-chips','.li-more'],['.lb-info','.li-skills']]){
    for(const o of document.querySelectorAll(parent)){const e=o.querySelector(child);if(!e||!o.getClientRects().length||!e.getClientRects().length)continue;
      const a=o.getBoundingClientRect(),b=child==='.li-skills'?e.getBoundingClientRect():range(e);
      if(!contains(a,b))issues.push([child,e.textContent.trim(),[a.x,a.y,a.width,a.height],[b.x,b.y,b.width,b.height]]);
    }
  }
  const g=q('.lb-goal'),gt=g.querySelector('.g-tx b'),go=g.querySelector('.g-go');
  if(gt&&go&&(g.classList.contains('daily-note')||g.classList.contains('unlock-note'))&&range(gt).right>range(go).left+1)issues.push(['notice overlap',gt.textContent,go.textContent]);
  const role=q('.li-chips .role');if(!role||role.textContent.length!==4||role.scrollWidth>role.clientWidth+1)issues.push(['role label',role?.textContent,role?.clientWidth,role?.scrollWidth]);
const info=q('.lb-info'),skills=q('.li-skills'),last=skills.lastElementChild;if(last.getBoundingClientRect().bottom>info.getBoundingClientRect().bottom-1)issues.push(['skill bottom',last.textContent]);
  return issues;
});
for(let i=0;i<7;i++){
  await p.evaluate(i=>document.querySelector('.lobby.lb')._selectCard(i),i);
  await p.waitForTimeout(700);
  for(const mode of ['adv','world','daily']){
    await p.evaluate(mode=>{const s=document.querySelector('.lobby.lb');s._modeGo(mode==='adv'?'grass':mode)},mode);
    const errors=await audit();if(errors.length)report.push({i,mode,errors});
  }
}
console.log('AUDIT',width,height,JSON.stringify(report));
assert.deepEqual(report,[]);assert.deepEqual(errors,[]);
await c.close();}
}finally{await b.close()}})().catch(e=>{console.error(e);process.exit(1)});
