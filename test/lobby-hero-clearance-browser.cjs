// Real rendered alpha-pixel clearance with balanced 4% gutters and additional clearance beyond a real notch.
const {chromium}=require(process.env.PLAYWRIGHT_MODULE||'../.cache/qa/node_modules/playwright'),assert=require('node:assert/strict'),fs=require('node:fs');
const url=process.env.PREVIEW_URL||'http://127.0.0.1:9041/'; const out=process.env.QA_OUT||'.cache/qa/hero-clearance-safe';
assert(['localhost','127.0.0.1'].includes(new URL(url).hostname));fs.mkdirSync(out,{recursive:true});
const notch=process.env.QA_NOTCH_SIDE||'left',physicalLeft=notch==='left'?.045:0,physicalRight=notch==='right'?.045:0,usable=1-physicalLeft-physicalRight,left=Math.max(.04,physicalLeft+usable*.02),right=Math.max(.04,physicalRight+usable*.02),normalized=(1-left-right)/.96;
const dimensions=process.env.QA_VIEWPORT?[process.env.QA_VIEWPORT.split('x').map(Number)]:[[804,360],[568,320],[480,320],[1024,768]];
(async()=>{const b=await chromium.launch({channel:'chrome',args:['--mute-audio']});try{
for(const [width,height] of dimensions){
const c=await b.newContext({viewport:{width,height},deviceScaleFactor:width>=1024?2:3,isMobile:true,hasTouch:true});const p=await c.newPage();
await p.addInitScript(()=>{localStorage.setItem('ai-girls-dungeon-v1',JSON.stringify({name:'玩家8359',sel:'deepseek',chars:['deepseek','gpt','grok','claude','doubao','glm','qwen'],seenUnlock:['deepseek','gpt','grok','claude','doubao','glm','qwen'],tutorialSeen:true,titles:{eq:'slayer',own:{slayer:1},seen:['slayer']},stats:{kills:1000},music:false,sound:false,tokens:484,pets:{list:[{uid:'qa-dragon',id:'dragon',stage:2,xp:350,q:4,skin:'gold',traits:[['dmg',20]],lock:false,t:1}],equipped:'qa-dragon',eggs:{base:1,ur:0,hur:0}},story:{v:1,high:10,legacy:false,history:{},keep:[],pool:[],shovels:{},notices:[],tips:{pull:true},paid:{},credit:[],warehouse:true,hatched:true,compensation:[],chest:{at:Date.now(),stored:43200000,rare:0,gems:360000000000,stars:43200000000,loot:{base:1},rolls:4}}}));});
await p.goto(url);await p.waitForSelector('.dream-chest');await p.evaluate(()=>document.fonts.ready);await p.waitForTimeout(2400);
const cd=await c.newCDPSession(p);await cd.send('Emulation.setCPUThrottlingRate',{rate:16});
await p.addStyleTag({content:`.lobby.lb {--lb-safe-left:${physicalLeft*100}vw!important;--lb-safe-right:${physicalRight*100}vw!important}`});
for(let i=0;i<7;i++){
await p.evaluate(i=>document.querySelector('.lobby.lb')._selectCard(i),i);await p.waitForTimeout(1600);
const m=await p.evaluate(usable=>{const panel=document.querySelector('.lb-info').getBoundingClientRect(),hero=document.querySelector('.lb-hero'),cv=hero.querySelector('canvas.lb-anim'),im=hero.querySelector('img');let el=cv?.getClientRects().length?cv:im;const r=el.getBoundingClientRect(),w=el.width||el.naturalWidth,h=el.height||el.naturalHeight;
let s;if(el instanceof HTMLCanvasElement)s=el;else{s=document.createElement('canvas');s.width=el.naturalWidth;s.height=el.naturalHeight;s.getContext('2d').drawImage(el,0,0)}
const a=s.getContext('2d').getImageData(0,0,s.width,s.height).data;let min=s.width;for(let y=0;y<s.height;y++){const sy=r.top+(y+.5)*r.height/s.height;if(sy<panel.top||sy>panel.bottom)continue;for(let x=0;x<s.width;x++){if(a[(y*s.width+x)*4+3]>100){min=Math.min(min,x);break}}}
const brand=document.querySelector('.lb-brand').getBoundingClientRect(),logo=document.querySelector('.lb-brand .logo').getBoundingClientRect(),title=document.querySelector('.ttl-entry').getBoundingClientRect();return {logoDelta:logo.left-panel.left,titleDelta:title.right-panel.right,titleGap:title.left-logo.right,brandDelta:brand.right-panel.right,leftInset:panel.left/innerWidth,panelFraction:panel.width/(innerWidth*usable),rightInset:(document.querySelector('.lobby.lb').getBoundingClientRect().right-document.querySelector('.lb-right').getBoundingClientRect().right)/innerWidth,rightDelta:document.querySelector('.topbar').getBoundingClientRect().right-document.querySelector('.lb-right').getBoundingClientRect().right,hero:document.querySelector('.lb-name').textContent,gap:r.left+min*r.width/s.width-panel.right,raw:r.left-panel.right,canvas:[s.width,s.height],width:panel.width};
},usable);console.log(width,height,i,JSON.stringify(m));assert(m.gap>=4&&Math.abs(m.logoDelta)<.1&&Math.abs(m.titleDelta)<.5&&Math.abs(m.brandDelta)<.1&&m.titleGap>=0&&Math.abs(m.rightInset-right)<.0005&&Math.abs(m.leftInset-left)<.0005&&Math.abs(m.panelFraction-(normalized/usable)*.295)<.001&&Math.abs(m.rightDelta)<.1,JSON.stringify(m));const label=await p.locator('.li-chips .role').textContent();assert.equal(label.length,4);if(i===0)await p.screenshot({path:out+'/'+width+'x'+height+'.png'});
}
await c.close();
}
}finally{await b.close()}})().catch(e=>{console.error(e);process.exit(1)});
