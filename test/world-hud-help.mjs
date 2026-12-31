/** Actual lobby guide and world HUD controls; isolated test saves only. */
import {createRequire} from "node:module";
import {createServer} from "node:http";
import {createReadStream,statSync} from "node:fs";
import path from "node:path";
import assert from "node:assert/strict";
const require=createRequire(import.meta.url),{chromium}=require(process.env.PLAYWRIGHT_MODULE||"playwright"),root=path.resolve('web');
const mime={".js":"text/javascript",".html":"text/html",".css":"text/css",".json":"application/json",".woff":"font/woff",".png":"image/png",".webp":"image/webp"};
const server=createServer((req,res)=>{const q=new URL(req.url,'http://localhost').pathname,p=path.resolve(root,'.'+(q==='/'?'/index.html':q));try{if(!p.startsWith(root+path.sep)||!statSync(p).isFile())throw Error();res.setHeader('Content-Type',mime[path.extname(p)]||'application/octet-stream');createReadStream(p).pipe(res);}catch{res.writeHead(404).end();}});
await new Promise(ok=>server.listen(0,'127.0.0.1',ok));
const browser=await chromium.launch({channel:process.env.CHROME_CHANNEL||'chrome',args:['--mute-audio']});
try {
 for(const [width,height] of [[804,360],[480,320],[1024,683]]){
  const p=await browser.newPage({viewport:{width,height},deviceScaleFactor:2,isMobile:true,hasTouch:true});
  const errors=[];p.on('pageerror',e=>{errors.push(e.message);console.error(e.message);});
  await p.addInitScript(()=>localStorage.setItem('ai-girls-dungeon-v1',JSON.stringify({tutorialSeen:true,chars:['deepseek','gpt'],sel:'deepseek',sound:false,music:false})));
  await p.goto('http://127.0.0.1:'+server.address().port);await p.waitForSelector('.play-btn',{timeout:20000});console.log('lobby',width);
  await p.evaluate(async()=>{const S=await import('./js/save.js'),L=await import('./js/lobby.js'),T=await import('./js/titles.js');const m=S.load();m.story.high=10;m.pets.list=[{uid:'dragon-qa',id:'dragon',stage:3,xp:0,q:0}];m.pets.equipped='dragon-qa';m.seenUnlock=['deepseek','gpt','glm','claude','grok','qwen','doubao'];T.checkTitles();T.titleState().seen=Object.keys(T.titleState().own);m.story.cinema=null;m.story.notices=[];m.story.mineInvite=false;m.story.compensation=[];m.story.pending=false;S.save();L.showLobby();});
  await p.locator('.lm-tab[data-g=world]').tap();await p.locator('.pact-chip.guide').tap();
  await p.locator('.world-help').waitFor();console.log('guide',width);assert.equal(await p.locator('.world-help h2').textContent(),'大陆玩法说明');assert.equal(await p.locator('.world-help .hp-tab').count(),8);
  for(const b of await p.locator('.world-help .hp-tab').all()){await b.tap();assert((await p.locator('.world-help .hp-main').textContent()).length>40);}
  await p.locator('.world-help .x-btn').tap();assert.equal(await p.locator('.world-help').count(),0);
  console.log('entering world',width);await p.locator('.play-btn').tap();await p.waitForFunction(()=>__app.game?.world&&!__app.worldWarmup&&!document.querySelector('.doors'),null,{timeout:90000});
  assert.equal(await p.locator('.hud.world .hud-help').count(),0);assert.equal(await p.locator('.hud.world button[title="大陆玩法说明"]').count(),0);
  const bounds=await p.evaluate(()=>{const ride=document.querySelector('.hud.world .pet-ride-btn'),gear=document.querySelector('.hud.world .pausebtn');if(!ride||!gear)throw Error('ride or gear missing');const a=ride.getBoundingClientRect(),b=gear.getBoundingClientRect();return {a:{x:a.x,y:a.y,w:a.width,h:a.height},b:{x:b.x,y:b.y,w:b.width,h:b.height},gap:b.x-a.right};});
  assert(Math.abs(bounds.a.y-bounds.b.y)<1);assert(Math.abs(bounds.a.h-bounds.b.h)<1);assert(bounds.gap>=5&&bounds.b.x+bounds.b.w<=width);
  await p.locator('.hud.world .pausebtn').tap();await p.waitForFunction(()=>!!__app.pauseMd&&__app.paused);
  // Rebuild the actual HUD with no eligible mount; settings remains and no help button is resurrected.
  await p.evaluate(async()=>{const U=await import('./js/ui.js');__app.pauseMd?.remove();__app.pauseMd=null;__app.paused=false;__app.me.pet=null;U.showHud(__app.game,__app.me);});
  assert.equal(await p.locator('.hud.world .pet-ride-btn').count(),0);assert.equal(await p.locator('.hud.world .pausebtn').count(),1);assert.equal(await p.locator('.hud.world .hud-help').count(),0);
  assert.deepEqual(errors,[]);console.log('PASS',width,height,bounds);await p.close();
 }
}finally{await browser.close();server.close();}
