const {chromium}=require(process.env.PLAYWRIGHT_MODULE||'../.cache/qa/node_modules/playwright');
const assert=require('node:assert/strict'),fs=require('node:fs');
const url=process.env.PREVIEW_URL||'http://127.0.0.1:9049/';
const out=process.env.QA_OUT||'.cache/qa/lobby-guide-icons';fs.mkdirSync(out,{recursive:true});
assert(['localhost','127.0.0.1'].includes(new URL(url).hostname));
(async()=>{const b=await chromium.launch({channel:'chrome',args:['--mute-audio']});try{
for(const [width,height] of [[804,360],[480,320],[1024,683],[1024,576],[932,430]]){
const c=await b.newContext({viewport:{width,height},deviceScaleFactor:width>=1024?2:3,isMobile:true,hasTouch:true});
const p=await c.newPage(),errors=[];p.on('pageerror',e=>errors.push(e.message));
await p.addInitScript(()=>{if(localStorage.getItem('qa-seeded'))return;localStorage.setItem('qa-seeded','1');const H=3600000;
const pet={uid:'qa-dragon',id:'dragon',stage:2,xp:350,q:4,skin:'gold',traits:[['dmg',20]],lock:false,t:1};
localStorage.setItem('ai-girls-dungeon-v1',JSON.stringify({name:'QA',sel:'glm',chars:['deepseek','gpt','glm'],seenUnlock:['glm'],tutorialSeen:true,music:false,sound:false,tokens:484,pets:{list:[pet],equipped:pet.uid,eggs:{base:1,ur:0,hur:0}},story:{v:1,high:10,legacy:false,history:{},keep:[],pool:[],shovels:{},notices:[],tips:{pull:true},paid:{},credit:[],warehouse:true,hatched:true,compensation:[],chest:{at:Date.now(),stored:12*H,rare:0,gems:100*100*H,stars:12*100*H,loot:{base:1},rolls:4}}}));});
await p.goto(url);await p.waitForSelector('.lm-tab');await p.evaluate(()=>document.fonts.ready);await p.waitForTimeout(2400);await p.locator(".toast").waitFor({state:"detached",timeout:15000});
await (await c.newCDPSession(p)).send('Emulation.setCPUThrottlingRate',{rate:16});
assert.equal(await p.locator('.help-btn span').textContent(),'📖');
for(const [tab,title] of [['大陆','大陆玩法说明'],['每日','每日梦境说明']]){
await p.locator('.lm-tab').filter({hasText:tab}).tap();
const r=await p.evaluate(()=>{const e=document.querySelector('.pact-chip'),i=e.querySelector('.pc-ico'),label=e.querySelector('.pc-t'),b=e.getBoundingClientRect(),a=i.getBoundingClientRect(),l=label.getBoundingClientRect(),s=getComputedStyle(e),t=getComputedStyle(i);return {glyph:i.textContent,outline:i.classList.contains('outline'),bg:s.backgroundImage,inside:a.left>=b.left&&a.right<=b.right&&a.top>=b.top&&l.bottom<=b.bottom,aria:e.getAttribute('aria-label'),stroke:t.webkitTextStrokeWidth,shadow:t.textShadow,caption:label.textContent}});
assert.equal(r.glyph,'?');assert(r.outline&&r.inside&&r.bg.includes('138, 224, 255')&&r.bg.includes('58, 138, 232'));assert(r.stroke!=='0px'||r.shadow!=='none',JSON.stringify(r));assert(r.aria.includes(tab)&&r.caption==='说明');
console.log(width,height,tab,JSON.stringify(r));await p.screenshot({path:out+'/'+width+'x'+height+'-'+tab+'.png'});
await p.locator('.pact-chip').tap();await p.locator('.help-md.guide h2').waitFor();assert.equal(await p.locator('.help-md.guide h2').textContent(),title);await p.locator('.help-md.guide .x-btn').tap();await p.locator('.help-md.guide').waitFor({state:'detached'});
}
await p.locator('.lm-tab').filter({hasText:'冒险'}).tap();assert.equal(await p.locator('.mc-guide').count(),0);assert.equal(await p.locator('.pact-chip').isVisible(),true);await p.locator('.help-btn').tap();await p.locator('.lobby-help').waitFor();assert.equal(await p.locator('.lobby-help h2').textContent(),'玩法说明');assert(await p.locator('.lobby-help .hp-tab').count()>1);
assert.deepEqual(errors,[]);await c.close();
}}finally{await b.close()}})().catch(e=>{console.error(e);process.exit(1)});
