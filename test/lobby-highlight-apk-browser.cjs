const {chromium}=require(process.env.PLAYWRIGHT_MODULE||'../.cache/qa/node_modules/playwright'),fs=require('fs'),assert=require('node:assert/strict');
const url=process.env.PREVIEW_URL||'http://127.0.0.1:9887/',out=process.env.QA_OUT||'.cache/qa/lobby-highlight-apk';fs.mkdirSync(out,{recursive:true});
assert(['localhost','127.0.0.1'].includes(new URL(url).hostname));
(async()=>{const b=await chromium.launch({channel:'chrome',args:['--mute-audio']});try{
for(const [width,height] of [[480,320],[640,360],[804,360],[1024,683],[1440,960]]){
 const c=await b.newContext({viewport:{width,height},deviceScaleFactor:width>=1024?2:3,isMobile:true,hasTouch:true});await c.route('**/*',r=>new URL(r.request().url()).origin===new URL(url).origin?r.continue():r.abort());
 const p=await c.newPage(),errors=[];p.on('pageerror',e=>errors.push(e.message));
 await p.addInitScript(()=>{window.Capacitor={};const H=3600000;localStorage.setItem('ai-girls-dungeon-v1',JSON.stringify({name:'玩家8359',sel:'glm',chars:['deepseek','gpt','grok','claude','doubao','glm','qwen'],seenUnlock:['deepseek','gpt','grok','claude','doubao','glm','qwen'],tutorialSeen:true,music:false,sound:false,tokens:4097,pets:{list:[],equipped:'',eggs:{base:1,ur:0,hur:0}},story:{v:1,high:30,legacy:false,history:{},keep:[],pool:[],shovels:{},notices:[],tips:{pull:true},paid:{},credit:[],warehouse:true,hatched:true,compensation:[],chest:{at:Date.now(),stored:12*H,rare:0,gems:100*100*H,stars:12*100*H,loot:{base:1},rolls:4}}}));});
 await p.goto(url);await p.waitForSelector('.lb-roster .sel');await p.evaluate(()=>document.fonts.ready);await p.waitForTimeout(2200);
 await p.evaluate(()=>document.querySelectorAll('.modal').forEach(m=>m.remove()));
 const cd=await c.newCDPSession(p);await cd.send('Emulation.setCPUThrottlingRate',{rate:16});
 assert.equal(await p.locator('.fs-btn').count(),0);
 const data=await p.evaluate(()=>{const q=s=>document.querySelector(s),r=s=>q(s).getBoundingClientRect(),panel=r('.lb-info'),roster=r('.lb-roster'),sel=r('.lb-roster .sel');return {panelBottom:panel.bottom,rosterTop:roster.top,rosterBottom:roster.bottom,selTop:sel.top,selBottom:sel.bottom,selShadow:getComputedStyle(q('.lb-roster .sel')).boxShadow,panelShadow:getComputedStyle(q('.lb-info')).boxShadow,icons:[...document.querySelectorAll('.lb .topbar .btn')].map(e=>({cls:e.className,rect:e.getBoundingClientRect().toJSON(),child:e.firstElementChild?.getBoundingClientRect().toJSON()}))}});
 assert(data.selTop-3>=data.rosterTop+.5,JSON.stringify(data));
 assert(data.selTop-3>=data.panelBottom+5+.5,JSON.stringify(data));
 assert(data.selBottom+6<=data.rosterBottom+.5,JSON.stringify(data));
 for(const {rect:r,child:i} of data.icons){
   assert(Math.abs(r.x+r.width/2-i.x-i.width/2)<.2);
   assert(Math.abs(r.y+r.height/2-i.y-i.height/2)<.2);
   assert(Math.abs(i.width-i.height)<.2);
 }
 const ink=await p.evaluate(async()=>{
  const result=[];
  for(const img of document.querySelectorAll('.tb-glyph')){
   await img.decode();
   const c=document.createElement('canvas');c.width=img.naturalWidth;c.height=img.naturalHeight;
   const g=c.getContext('2d');g.drawImage(img,0,0);const a=g.getImageData(0,0,c.width,c.height).data;
   let l=c.width,r=-1,t=c.height,b=-1;
   for(let y=0;y<c.height;y++)for(let x=0;x<c.width;x++)if(a[(y*c.width+x)*4+3]>=12){l=Math.min(l,x);r=Math.max(r,x);t=Math.min(t,y);b=Math.max(b,y)}
   result.push([Math.abs(l+r+1-c.width),Math.abs(t+b+1-c.height),r-l,b-t]);
  }
  return result;
 });
 assert.equal(ink.length,2);for(const [x,y,w,h] of ink){assert(x<=2&&y<=2&&w>20&&h>20,JSON.stringify(ink))}
 console.log(width,height,JSON.stringify(data));fs.writeFileSync(out+'/'+width+'x'+height+'.json',JSON.stringify(data,null,2));
 await p.screenshot({path:out+'/'+width+'x'+height+'.png'});
 for(const cls of ['codex-btn','help-btn','set-btn']){
  const e=p.locator('.lb .topbar .'+cls);await e.screenshot({path:out+'/'+width+'x'+height+'-'+cls+'.png'});
  await e.evaluate(e=>e.firstElementChild.style.visibility='hidden');await e.screenshot({path:out+'/'+width+'x'+height+'-'+cls+'-blank.png'});await e.evaluate(e=>e.firstElementChild.style.removeProperty('visibility'));
 }
 const first=await p.locator('.lb-roster .sel').getAttribute('data-cid');
 const next=p.locator('.lb-roster .rcard[data-cid="qwen"]');
 await next.tap();await p.waitForFunction(id=>document.querySelector('.lb-roster .sel').dataset.cid!==id,first);
 await p.waitForTimeout(500);
 const switched=await p.evaluate(()=>{const r=s=>document.querySelector(s).getBoundingClientRect(),s=r('.lb-roster .sel');return {clip:s.top-3-r('.lb-roster').top,lip:s.top-3-r('.lb-info').bottom-5}});
 assert(switched.clip>=.5&&switched.lip>=.5,JSON.stringify(switched));
 assert(!errors.length,errors.join(';'));await c.close();
}
}finally{await b.close()}})().catch(e=>{console.error(e);process.exitCode=1});
