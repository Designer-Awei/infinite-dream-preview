const {chromium}=require(process.env.PLAYWRIGHT_MODULE||'../.cache/qa/node_modules/playwright'),assert=require('node:assert/strict'),fs=require('fs'),path=require('path'),http=require('http');
const dir=path.resolve('web'),out=path.resolve('.cache/boss-effects/actual');fs.mkdirSync(out,{recursive:true});
const srv=http.createServer((req,res)=>{let f=path.resolve(dir,'.'+decodeURIComponent(new URL(req.url,'http://localhost').pathname));if(f===dir)f+='/index.html';if(!f.startsWith(dir+path.sep))return res.writeHead(403).end();fs.stat(f,(e,s)=>{if(e||!s.isFile())return res.writeHead(404).end();res.setHeader('Content-Type',({'.html':'text/html','.css':'text/css','.js':'text/javascript','.json':'application/json','.webp':'image/webp','.png':'image/png','.woff':'font/woff','.ttf':'font/ttf'})[path.extname(f)]||'application/octet-stream');fs.createReadStream(f).pipe(res)})});
const fixture={name:'QA',sel:'deepseek',chars:['deepseek','gpt','grok','claude','doubao','glm','qwen'],seenUnlock:['deepseek','gpt','grok','claude','doubao','glm','qwen'],tutorialSeen:true,music:false,sound:false,stats:{runs:1},story:{v:1,high:70,legacy:false,cinema:false,mineInvite:false,history:{},keep:[],pool:[],notices:[],tips:{pull:true},paid:{},credit:[],warehouse:true,compensation:[]}};
(async()=>{await new Promise(ok=>srv.listen(0,'127.0.0.1',ok));const b=await chromium.launch({channel:'chrome',args:['--mute-audio','--disable-background-networking']});try{
for(const [w,h] of [[804,360],[480,320]]){
 let c=await b.newContext({viewport:{width:w,height:h},deviceScaleFactor:w===804?3:2,hasTouch:true,isMobile:true}),p=await c.newPage(),errors=[];p.on('pageerror',e=>errors.push(e.stack));await p.addInitScript(f=>localStorage.setItem('ai-girls-dungeon-v1',JSON.stringify(f)),fixture);
 await p.goto('http://127.0.0.1:'+srv.address().port);await p.waitForSelector('.play-btn',{timeout:90000});
 const setup=async type=>await p.evaluate(async type=>{
  const S=await import('./js/save.js'),D=await import('./js/data.js'),{A}=await import('./js/assets.js');const a=__app,r=__dbg.renderer;
  if(!A.bossFx||A.bossFx.width!==704)throw Error('boss effect atlas missing');
  if(!A.critters.baku_breath?.img?.width)throw Error('Baku clip missing');
  document.querySelectorAll('.modal').forEach(n=>n.remove());a.begin({mode:'solo',pvp:false,seed:162,players:[{id:1,cid:'deepseek',name:'QA',kit:S.makeKit('deepseek')}],myId:1,opt:{map:type==='root'?'grass':'isle',stage:type==='root'?10:70,replay:true,noRoute:true}});
  a.paused=true;a.cardOpen=false;const g=a.game,m=a.me;g.onUi=()=>{};g.enemies=[];g.bullets=[];g.zones=[];g.timers=[];g.pickups=[];g.fx.clearAll();g.waveDelay=1e9;g.phase='fight';
  const x=g.map.center.x,y=g.map.center.y; m.x=x+132;m.y=y+45;m.invuln=999;m.target=null;m.input={mx:0,my:0,atk:false,skill:false,ult:false,dash:false};g.stage=null;
  const boss=g.spawnEnemy(type==='root'?'boss_root':'boss_baku',x,y,false,0);boss.hp=boss.maxHp*.22;boss.phase=3;boss.cd=0;boss.forcePick=type==='root'?'sweep':'breath';boss.st='idle';boss.anim=0;
  r.follow(g,m,0,true);r.draw(g,m,0);window.fxQA={type,boss,t0:g.time,hits:[],states:[],zoneLife:{},appear:{},f:0};
  const hurt=g.hurt.bind(g);g.hurt=function(q,amt,src){if(src?.src===boss)fxQA.hits.push({amt,t:g.time-fxQA.t0});return hurt(q,amt,src)};
  window.stepBoss=(n,capture=false)=>{const out=[];for(let i=0;i<n;i++){
    g.update(1/60);g.fx.update(1/60);r.follow(g,m,1/60);r.draw(g,m,1/60);
    const z=g.zones.find(z=>z.kind==='vinesweep'||z.kind==='cone'||z.kind==='dream-mist');
    if(z){fxQA.zoneLife[z.kind]??={life:z.life,half:z.half,r:z.r};fxQA.appear[z.kind]??=g.time-fxQA.t0;}
    if(fxQA.states.at(-1)!==boss.st)fxQA.states.push(boss.st);
    if(capture&&fxQA.f%2===0){const v=document.createElement('canvas');v.width=804;v.height=360;const c=v.getContext('2d');c.imageSmoothingEnabled=false;c.drawImage(r.g.canvas,0,0,804,360);out.push(v.toDataURL('image/png').split(',')[1])}
    fxQA.f++;
  }return out;};
 },type);
 const cdp=await c.newCDPSession(p);let results=[];
 for(const type of ['root','baku']){
   await setup(type);
   const frames=type==='root'?228:190;
   // Capture true gameplay frames at fixed simulation ticks, no artificial UI animation.
   if(w===804){let k=0;for(let i=0;i<frames;i+=24){let imgs=await p.evaluate(n=>stepBoss(n,true),Math.min(24,frames-i));for(let s of imgs)fs.writeFileSync(path.join(out,type+'-'+String(k++).padStart(3,'0')+'.png'),Buffer.from(s,'base64'))}}
   else await p.evaluate(n=>stepBoss(n),frames);
   const obs=await p.evaluate(()=>({zoneLife:fxQA.zoneLife,appear:fxQA.appear,states:fxQA.states,hits:fxQA.hits}));
   if(type==='root'){assert(obs.zoneLife.vinesweep);assert.equal(obs.zoneLife.vinesweep.r,170);}
   else{assert(obs.zoneLife.cone&&obs.zoneLife['dream-mist']);assert.equal(obs.zoneLife.cone.half,.62);assert.equal(obs.zoneLife['dream-mist'].r,300);assert(Math.abs(obs.appear['dream-mist']-obs.appear.cone-.55)<.04);}
   await setup(type);
   await cdp.send('Emulation.setCPUThrottlingRate',{rate:16});
   const perf=await p.evaluate(async type=>{
    let a=[],draw=[],prev=0;const total=type==='root'?210:185;
    for(let i=0;i<total;i++)await new Promise(ok=>requestAnimationFrame(ts=>{const t=performance.now();stepBoss(1);draw.push(performance.now()-t);if(i>15)a.push(ts-prev);prev=ts;ok()}));
    const st=v=>{v.sort((x,y)=>x-y);return {median:v[Math.floor(v.length*.5)],p95:v[Math.ceil(v.length*.95)-1],max:v.at(-1),n:v.length}};return {frame:st(a),work:st(draw.slice(15))};
   },type);
   await cdp.send('Emulation.setCPUThrottlingRate',{rate:1});
   results.push({type,obs,perf});console.log(w,h,type,JSON.stringify({obs,perf}));
 }
 assert.deepEqual(errors,[]);fs.writeFileSync(path.join(out,w+'-report.json'),JSON.stringify(results,null,2));await c.close();
}
}finally{await b.close();srv.close()}})().catch(e=>{console.error(e);srv.close();process.exitCode=1});
