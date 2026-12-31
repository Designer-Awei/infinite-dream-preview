/** Removed mainline mine entry. Use isolated browser profiles; no real player data. */
import {createRequire} from "node:module";
import {createServer} from "node:http";
import {createReadStream,statSync} from "node:fs";
import path from "node:path";
import assert from "node:assert/strict";
const require=createRequire(import.meta.url),{chromium}=require(process.env.PLAYWRIGHT_MODULE||"playwright");
const root=path.resolve("web"),mime={".js":"text/javascript",".html":"text/html",".css":"text/css",".json":"application/json",".woff":"font/woff",".png":"image/png",".webp":"image/webp"};
const server=createServer((req,res)=>{const p=path.resolve(root,'.'+(new URL(req.url,'http://localhost').pathname==='/'?'/index.html':new URL(req.url,'http://localhost').pathname));try{if(!p.startsWith(root+path.sep)||!statSync(p).isFile())throw Error();res.setHeader('Content-Type',mime[path.extname(p)]||'application/octet-stream');createReadStream(p).pipe(res);}catch{res.writeHead(404).end();}});
await new Promise(ok=>server.listen(0,'127.0.0.1',ok));
const browser=await chromium.launch({channel:process.env.CHROME_CHANNEL||'chrome',args:['--mute-audio']});
try {
 for(const [width,height] of [[804,360],[480,320]]) {
  const page=await browser.newPage({viewport:{width,height},deviceScaleFactor:2,isMobile:true,hasTouch:true});
  const errors=[];page.on('pageerror',e=>errors.push(e.message));
  await page.addInitScript(()=>localStorage.setItem('ai-girls-dungeon-v1',JSON.stringify({tutorialSeen:true,chars:['deepseek','gpt'],sel:'deepseek',sound:false,music:false})));
  await page.goto('http://127.0.0.1:'+server.address().port);await page.waitForSelector('.play-btn',{timeout:90000});
  const result=await page.evaluate(async()=>{
   const S=await import('./js/save.js'),C=await import('./js/campaign.js'),D=await import('./js/data.js'),R=await import('./js/runsave.js'),UI=await import('./js/ui.js'),L=await import('./js/lobby.js'),M=await import('./js/mineui.js');
   const a=__app,m=S.load(),ok=(x,msg)=>{if(!x)throw Error(msg)};
   m.story.high=20; m.tutorialSeen=true; S.save();
   const begin=(n)=>{
    a.begin({mode:'solo',seed:777+n,players:[{id:1,cid:'deepseek',name:'测试',kit:S.makeKit('deepseek')}],myId:1,opt:{map:C.stage(n).map,stage:n,replay:true}});
    a.paused=true;const g=a.game;
    for(let i=0;i<6;i++){g.runStats.rooms=i+1;g.advance(g.routeNext()[0]);}
    g.spawnWave();return g;
   };
   const summary=[];
   for(const n of [4,10,20]){
    const g=begin(n);const p=a.me;
    if(n===4){R.saveRun(a);const c=R.loadRun(true);ok(c,'checkpoint');c.game.runStats.riftDeclines=8;c.game.runStats.riftEggs=8;c.riftLoot={value:10000};R.restoreRun(a,c);g.spawnWave();ok(!('riftDeclines' in g.runStats)&&!('riftEggs' in g.runStats),'old run counters retired');}
    // Force the old probability branch to hit; the normal portal must still open.
    const orig=Math.random;Math.random=()=>0.01;
    try{for(const e of [...g.enemies])if(!e.dead)g.kill(e,p);g.roomCleared();}finally{Math.random=orig;}
    p.x=g.map.center.x-150;p.y=g.map.center.y-50;
    for(let i=0;i<125;i++)g.update(1/60);
    ok(g.portal?.victory&&!a.dive&&!document.querySelector('.rift-modal'),'ordinary boss portal '+n);
    ok(g.runStats.shovels?.length===1,'one boss shovel '+n);
    const rs=g.runStats, before=m.tokens, egg=S.load().pets.eggs.base;
    const expected=Math.round((Math.max(0,rs.rooms-(rs.paidRooms||0))*D.REWARD.room+rs.kills*D.REWARD.kill+rs.elites*D.REWARD.elite+(rs.boss?D.REWARD.boss:0)+(rs.twinBosses||0)*D.REWARD.boss)*(g.mapDef.reward||1)*(1+.08*D.pactLevel(g.pact)));
    // Explicitly simulate stale pre-update pending rewards: they must not pay on settlement.
    rs.riftDeclines=8;rs.riftEggs=8;
    g.victory();
    ok(a.ended&&document.querySelector('.result'),'ordinary settlement '+n);
    ok(m.tokens-before===expected,'normal crystals only '+n+' wanted '+expected+' got '+(m.tokens-before));
    ok(S.load().pets.eggs.base-egg===1,'ordinary boss egg, no old decline eggs '+n);
    ok(!document.querySelector('.result').textContent.includes('裂隙'),'no stale result row');
    const once=m.tokens; a.endRun(true);ok(m.tokens===once,'settlement idempotent');
    summary.push({stage:n,tokens:expected,eggs:1,shovels:1});
   }
   ok(!a.offerRift&&!a.startRift&&!a.endRift,'removed application callbacks');
   a.toLobby();L.showLobby();UI.showHelp();const help=document.querySelector('.hp-nav button');ok(help,'help entry');
   for(const b of document.querySelectorAll('.hp-nav button')){b.click();ok(!document.querySelector('.hp-main').textContent.includes('裂隙'),'no guide copy');}
   UI.clear();L.showLobby();M.showMineHub();const ms=S.mineState();ms.shovels.cu=10;S.save();M.showMineHub();
   const before=ms.shovels.cu;a.startDive({shovel:'cu'});
   ok(a.dive&&!a.dive.lite&&S.mineState().shovels.cu===before-1,'lobby mine works, charges shovel');
   return summary;
  });
  assert.deepEqual(errors,[]);console.log('PASS',width,height,JSON.stringify(result));await page.close();
 }
} finally {await browser.close();server.close();}
