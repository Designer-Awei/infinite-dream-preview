// Real game controller, isolated browser save, production map, 16x CPU.
const {chromium}=require(process.env.PLAYWRIGHT_MODULE||'../.cache/qa/node_modules/playwright'),assert=require('node:assert/strict'),fs=require('node:fs');
const base=process.env.PREVIEW_URL||'http://127.0.0.1:9041/',out=process.env.QA_OUT||'.cache/qa/world-density';
(async()=>{
 fs.mkdirSync(out,{recursive:true});
 const browser=await chromium.launch({channel:'chrome',args:['--mute-audio']});
 try{
  const ctx=await browser.newContext({viewport:{width:804,height:360},deviceScaleFactor:3,isMobile:true,hasTouch:true});
  const p=await ctx.newPage(),errors=[];p.on('pageerror',e=>{errors.push(e.message);console.error('page error',e.message)});
  await p.addInitScript(()=>localStorage.setItem('ai-girls-dungeon-v1',JSON.stringify({name:'QA',sel:'qwen',chars:['deepseek','qwen'],seenUnlock:['deepseek','qwen'],tutorialSeen:true,music:false,sound:false,story:{v:1,high:10,legacy:false,cinema:false,mineInvite:false,history:{},keep:[],pool:[],shovels:{},notices:[],tips:{pull:true},paid:{},credit:[],warehouse:true,firstEgg:{kind:'base',source:'主线'},compensation:[]}})));
  console.log('opening',base);await p.goto(base,{waitUntil:'domcontentloaded',timeout:30000});console.log('dom loaded');await p.waitForSelector('.play-btn',{timeout:30000});
  await p.evaluate(async()=>{const S=await import('./js/save.js'),L=await import('./js/lobby.js');S.load().story.high=10;S.load().story.cinema=false;S.load().story.notices=[];S.save();L.showLobby();});
  console.log('lobby ready; direct entry through real game controller');
  await p.evaluate(async()=>{const S=await import('./js/save.js');document.querySelectorAll('.modal').forEach(n=>n.remove());__app.begin({mode:'solo',seed:162,players:[{id:1,cid:'qwen',name:'QA',kit:S.makeKit('qwen')}],myId:1,opt:{map:'grass',world:true}});__app.paused=true;});
  console.log('world controller ready');
  const checks=await p.evaluate(async()=>{
   const W=await import('./js/world.js'),D=await import('./js/data.js'),a=__app,g=a.game,m=g.map,me=a.me;window.W=W;window.D=D;
   a.paused=true;me.invuln=999;g.ws.ev=null;g.ws.evNext=1e9;
   const step=()=>{g.ws.tick=0;W.worldUpdate(g,.016)};
   const clear=()=>{g.enemies=[];g.bullets=[];g.zones=[];g.timers=[];g.ws.chunks.clear()};
   const results=[];
   for(let region=0;region<7;region++){
    clear();
    const s=m.spawners.filter(s=>m.residentSlots.get(s.key).some(r=>r.region===region)).sort((a,b)=>m.residentSlots.get(b.key).length-m.residentSlots.get(a.key).length)[0];
    const slots=m.residentSlots.get(s.key),r=slots.find(r=>r.region===region);me.x=r.x;me.y=r.y;step();
    const list=()=>g.enemies.filter(e=>e.chunk===s.key&&!e.dead);
    if(list().length!==slots.length||new Set(list().map(e=>e.slot)).size!==slots.length)throw Error('missing runtime density '+region);
    // Partial despawn and re-entry cannot duplicate a survivor.
    const survivor=list()[0];for(const e of list().slice(1))e.dead=e.silent=true;
    g.ws.chunks.get(s.key).active=false;step();
    if(list().length!==slots.length||list().filter(e=>e.slot===survivor.slot).length!==1)throw Error('duplicate resident '+region);
    // Actual death bookkeeping, then check before and after the 150s refill.
    for(const e of list()){W.worldKilled(g,e);e.dead=true}
    step();if(list().length)throw Error('premature respawn '+region);
    g.time+=149;step();if(list().length)throw Error('premature respawn 149 '+region);
    g.time+=2;step();if(list().length!==slots.length)throw Error('missing respawn '+region);
    results.push({region,base:s.list.length,live:list().length});
   }
   // Same existing crowded grassland chunk selected by baseline neighbours,
   // not by extra placements. Sample real rendering and mechanics.
   clear();
   const grass=m.spawners.filter(s=>s.list.some(r=>r.region===0));
   const score=s=>m.spawners.filter(q=>Math.hypot(q.cx-s.cx,q.cy-s.cy)*512<980).reduce((n,q)=>n+q.list.length,0);
   grass.sort((a,b)=>score(b)-score(a));const s=grass[0],r=s.list.find(r=>r.region===0);me.x=r.x;me.y=r.y;step();
   const location={x:me.x,y:me.y,chunk:s.key,expectedOriginal:score(s),spawned:g.enemies.filter(e=>e.chunk&&!e.dead).length};
   __dbg.renderer.follow(g,me,0,true);a.paused=false;
   return{results,location};
  });console.log('PASS runtime',JSON.stringify(checks));
  const cdp=await ctx.newCDPSession(p);await cdp.send('Emulation.setCPUThrottlingRate',{rate:16});
  await p.evaluate(()=>{window.frames=[];window.stop=false;let last=0;function tick(t){if(stop)return;if(last)frames.push(t-last);last=t;requestAnimationFrame(tick)}requestAnimationFrame(tick);__app.me.ult=1;});
  await p.keyboard.down('j');await p.keyboard.press('k');await p.keyboard.press('l');await p.keyboard.down('d');await p.waitForTimeout(1800);await p.keyboard.up('d');await p.keyboard.down('w');await p.waitForTimeout(1500);await p.keyboard.up('w');await p.keyboard.press('k');await p.waitForTimeout(5000);await p.keyboard.up('j');
  const perf=await p.evaluate(()=>{window.stop=true;const x=frames.sort((a,b)=>a-b);return{frames:x.length,p95:x[Math.ceil(x.length*.95)-1],max:x.at(-1),over50:x.filter(v=>v>50).length,scale:D.RS,lite:!!__app.game.fx.lite,live:__app.game.enemies.filter(e=>e.chunk&&!e.dead).length}});
  console.log('16x real dense grassland',JSON.stringify(perf));assert.equal(perf.scale,2.25);assert.deepEqual(errors,[]);
  await p.screenshot({path:out+'/grass-combat.png',scale:'css'});fs.writeFileSync(out+'/report.json',JSON.stringify({checks,perf},null,2));
 }finally{await browser.close()}
})().catch(e=>{console.error(e);process.exit(1)});
