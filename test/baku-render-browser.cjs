// Real Chrome/source game: run isolated boss combat via the existing QA app entry,
// sample actual Baku drawImage calls and preserve screen evidence. No player's localStorage.
const {chromium}=require(process.env.PLAYWRIGHT_MODULE||'../.cache/qa/node_modules/playwright');
const fs=require('node:fs'),path=require('node:path'),assert=require('node:assert/strict'),http=require('node:http');
const root=path.resolve('web'),out=process.env.QA_OUT||'.cache/baku-compact/render';
fs.mkdirSync(out,{recursive:true});
const server=http.createServer((req,res)=>{
 const file=path.resolve(root,'.'+new URL(req.url,'http://localhost').pathname.replace(/^\/$/,'/index.html'));
 if(!file.startsWith(root+path.sep))return res.writeHead(404).end();
 try {const ext=path.extname(file);let mime=({'.html':'text/html','.js':'text/javascript','.css':'text/css','.json':'application/json','.png':'image/png','.webp':'image/webp','.wav':'audio/wav','.mp3':'audio/mpeg','.woff2':'font/woff2'})[ext];const data=fs.readFileSync(file);res.writeHead(200,{'Content-Type':mime||'application/octet-stream'}).end(data);}catch{res.writeHead(404).end();}
});
(async()=>{
 await new Promise(r=>server.listen(0,'127.0.0.1',r));
 let b;
 try {
 b=await chromium.launch({channel:'chrome',headless:true,args:['--mute-audio','--disable-background-networking']});
 const ctx=await b.newContext({viewport:{width:Number(process.env.VIEW_W||804),height:Number(process.env.VIEW_H||360)},deviceScaleFactor:3,isMobile:true,hasTouch:true,timezoneId:'Asia/Shanghai'});
 const p=await ctx.newPage();const errors=[];p.on('pageerror',e=>errors.push(e.message));
 await p.addInitScript(()=>localStorage.setItem('ai-girls-dungeon-v1',JSON.stringify({name:'BakuQA',sel:'deepseek',chars:['deepseek','gpt','grok','claude','doubao','glm','qwen'],seenUnlock:['deepseek','gpt','grok','claude','doubao','glm','qwen'],tutorialSeen:true,music:false,sound:false,tokens:100000,titles:{eq:'novice',own:{novice:1},seen:['novice']},story:{v:1,high:70,legacy:false,cinema:false,mineInvite:false,history:{},keep:[],pool:[],shovels:{},notices:[],tips:{pull:true},paid:{},credit:[],warehouse:true,firstEgg:{kind:'base',source:'主线'},compensation:[]}})));
 await p.goto('http://127.0.0.1:'+server.address().port+'/',{waitUntil:'domcontentloaded'});await p.waitForSelector('.play-btn',{timeout:90000});
 await p.evaluate(async()=>{
  const S=await import('./js/save.js'),{A}=await import('./js/assets.js'),D=await import('./js/data.js');
  const a=__app,m=S.load();m.story.high=70;m.story.cinema=false;m.story.notices=[];S.save();
  document.querySelectorAll('.modal').forEach(n=>n.remove());a.fixedQ=true;
  let state=812327;Math.random=()=>((state=Math.imul(state,1664525)+1013904223>>>0)/4294967296);
  const kit=S.makeKit('deepseek');kit.pet=null;kit.title='novice';
  a.begin({mode:'solo',seed:162,pvp:false,players:[{id:1,cid:'deepseek',name:'QA',kit}],myId:1,opt:{map:'isle',stage:70,replay:true,noRift:true}});
  a.paused=true;a.cardOpen=false;a.game.onUi=()=>{};
  const g=a.game,me=a.me,r=__dbg.renderer;
  g.enemies=[];g.bullets=[];g.zones=[];g.timers=[];g.pickups=[];g.fx.clearAll();g.waveDelay=1e9;g.phase='fight';me.invuln=1e5;
  const x=g.map.center.x,y=g.map.center.y;me.x=x+100;me.y=y;
  const boss=g.spawnEnemy('boss_baku',x,y,false,0);boss.cd=10;boss.phase=1;boss.maxHp=100000;boss.hp=boss.maxHp;
  r.follow(g,me,0,true);
  const source=new Map(Object.entries(A.critters).filter(([id])=>id.startsWith('baku')).map(([id,s])=>[s.img,{id,s}]));
  const calls={},last={},shots={},metrics=[],groups=new Set(),generalCast=new Set();
  const old=CanvasRenderingContext2D.prototype.drawImage;
  CanvasRenderingContext2D.prototype.drawImage=function(im,...args){
    const d=source.get(im);if(d && args.length===8&&this===r.g){
      const fr=Math.round(args[0]/d.s.w),range=Object.entries(d.s.clips||{}).find(([,c])=>fr>=c.start&&fr<c.start+c.n);
      if(!range)throw Error('unmapped frame '+d.id+':'+fr);
      const [id,c]=range;
      (calls[id]??=new Set()).add(fr-c.start);last[id]=(last[id]||0)+1;groups.add(d.id);
      if(d.id==='baku_float'&&boss.bubbleVisualUntil>g.time){generalCast.add(fr);window.lastBaku='float-cast';}
      else window.lastBaku=id;
    }
    return old.apply(this,[im,...args]);
  };
  window.BQ={g,me,boss,r,calls,last,shots,metrics,old,groups,generalCast};
  r.draw(g,me,0);
 });
 const tintOnly=process.env.ONLY_TINT==='1';if(!tintOnly){const cdp=await ctx.newCDPSession(p);await cdp.send('Emulation.setCPUThrottlingRate',{rate:Number(process.env.CPU_RATE||16)});}
 const report=await p.evaluate(async({shotEnabled,tintOnly})=>{
  const {g,me,boss,r,calls,last,shots,metrics,old,groups,generalCast}=BQ;let prev=0;
  async function step(seconds,sample=true){
   for(let i=0;i<Math.round(seconds*60);i++)await new Promise(resolve=>requestAnimationFrame(ts=>{
      const t0=performance.now();g.update(1/60);g.fx.update(1/60);r.follow(g,me,1/60);r.draw(g,me,1/60);
      if(prev&&sample)metrics.push([ts-prev,performance.now()-t0]);prev=ts;
      if(shotEnabled&&window.lastBaku&&!shots[window.lastBaku]&&(window.lastBaku==='float-cast'?generalCast.size:(calls[window.lastBaku]?.size||0))>=2)shots[window.lastBaku]=r.c.toDataURL('image/png');
      resolve();
   }));
  }
  // Start motion from idle; then force each existing skill through the actual AI.
  if(!tintOnly){await step(.75);
  boss.cd=0;boss.forcePick='breath';await step(2.94);
  boss.cd=0;boss.forcePick='charge';await step(1.8);
  boss.cd=0;boss.forcePick='bubbles';await step(.85);
  // Trigger the real 66% sleep threshold and pop the spawned orbs.
  boss.hp=boss.maxHp*.5;await step(1.45);
  for(const orb of g.enemies.filter(e=>e.type==='dream_orb'))g.kill(orb,me);
  await step(1.2);}
  const stat=arr=>{arr.sort((a,b)=>a-b);const q=p=>arr[Math.ceil(p*arr.length)-1];return {n:arr.length,p50:q(.5),p95:q(.95),max:arr.at(-1),over50:arr.filter(x=>x>50).length}};
  // Explicitly exercise each cached single-frame tint and compare its alpha to the
  // actually selected source frame. Outside timed section: readback is QA-only.
  const {A}=await import('./js/assets.js'),imgs=new Map(Object.entries(A.critters).filter(([id])=>id.startsWith('baku')).map(([id,s])=>[s.img,s]));
  const tintChecks=[];
  for(const [flag,color] of [['flash',[255,255,255]],['burnT',[255,80,80]],['freezeT',[191,239,255]]]) {
    boss.flash=boss.burnT=boss.freezeT=boss.slowT=boss.vulnT=0;boss[flag]=1;
    let sprite,frame,tint;
    CanvasRenderingContext2D.prototype.drawImage=function(im,...args){
      if(this===r.g&&args.length===8){
        if(imgs.has(im)){sprite=imgs.get(im);frame=args[0]/sprite.w;tint=null;}
        else if(sprite&&im instanceof HTMLCanvasElement&&im.width===sprite.w&&im.height===sprite.h)tint=im;
      }
      return old.apply(this,[im,...args]);
    };
    r.drawEnemy(r.g,boss,g);
    if(!sprite||!tint)throw Error('missing '+flag+' mask');
    const c=document.createElement('canvas');c.width=sprite.w;c.height=sprite.h;
    const cg=c.getContext('2d');cg.drawImage(sprite.img,frame*sprite.w,0,sprite.w,sprite.h,0,0,sprite.w,sprite.h);
    const src=cg.getImageData(0,0,c.width,c.height).data,mask=tint.getContext('2d').getImageData(0,0,c.width,c.height).data;
    let opaque=0;
    for(let i=0;i<src.length;i+=4){
      if(src[i+3]!==mask[i+3])throw Error('mask alpha mismatch '+flag);
      if(mask[i+3]===255){for(let ch=0;ch<3;ch++)if(mask[i+ch]!==color[ch])throw Error('mask color mismatch '+flag);opaque++;}
    }
    tintChecks.push({flag,opaque});
  }
  CanvasRenderingContext2D.prototype.drawImage=old;
  return {tintChecks,groups:[...groups],generalCastFrames:[...generalCast].sort((a,b)=>a-b),canvas:[r.c.width,r.c.height],seen:Object.fromEntries(Object.entries(calls).map(([k,v])=>[k,[...v].sort((a,b)=>a-b)])),counts:last,interval:metrics.length?stat(metrics.map(x=>x[0])):null,work:metrics.length?stat(metrics.map(x=>x[1])):null,shots,phase:boss.phase,daze:boss.dazeT};
 },{shotEnabled:!tintOnly&&process.env.NO_SHOTS!=='1',tintOnly});
 for(const [name,src] of Object.entries(report.shots)){fs.writeFileSync(path.join(out,name+'.png'),Buffer.from(src.split(',')[1],'base64'));}
 if(!tintOnly&&process.env.NO_SHOTS!=='1')await p.screenshot({path:path.join(out,'viewport.png'),scale:'css'});
 delete report.shots;fs.writeFileSync(path.join(out,'result.json'),JSON.stringify(report,null,2));console.log(JSON.stringify(report));
 if(!tintOnly){for(const id of ['idle','float','inhale','breath','wind','dash','sleep_enter','sleep','wake'])assert(report.seen[id]?.length>=1,'actual renderer missing '+id);assert.equal(report.groups.length,5);assert(report.generalCastFrames.length>=5,'general cast must visibly advance in reused moving atlas');}
 assert.deepEqual(errors,[]);assert.equal(report.tintChecks.length,3);console.log(tintOnly?'PASS real Baku renderer masks, alpha and opaque colours match':'PASS real game renderer, every Baku state, masks and no page errors');
 }finally {if(b)await b.close();server.close();}
})().catch(e=>{console.error(e);process.exitCode=1});
