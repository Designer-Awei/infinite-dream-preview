// Fixed 60 Hz simulation input, actual Canvas renderer, isolated fixture.
// CDP 16x CPU only; this is neither a physical phone nor GPU emulation.
// Compare the same seed and workload with PREVIEW_URL set to baseline/candidate.
const {chromium}=require(process.env.PLAYWRIGHT_MODULE||'../.cache/qa/node_modules/playwright');
const fs=require('node:fs'),assert=require('node:assert/strict');
const base=process.env.PREVIEW_URL||'http://127.0.0.1:9041/',out=process.env.QA_OUT||'.cache/qa/combat-matrix';
const presets=[
 {name:'mainline',map:'ice',stage:16,cid:'qwen',n:40,pet:'fox',steps:120},
 {name:'nightmare',map:'lava',trial:true,trialStep:10,cid:'gpt',n:80,pet:'dragon',steps:120},
 {name:'daily',daily:true,cid:'deepseek',n:35,pet:'phoenix',steps:90},
 {name:'world-grass',map:'grass',world:true,cid:'qwen',pet:'fox',steps:120},
 {name:'world-baku',map:'isle',world:true,boss:true,cid:'qwen',pet:'dragon',steps:120},
 {name:'world-grass-stress',map:'grass',world:true,extra:74,cid:'qwen',pet:'fox',steps:120},
 {name:'pet-trial',map:'grass',trialPet:true,cid:'glm',n:35,pet:'dragon',steps:90},
 {name:'arena',map:'grass',pvp:true,cid:'grok',n:0,steps:90},
 {name:'mine',mine:true,steps:90}
];
const scenarios=process.env.FILTER?presets.filter(x=>new RegExp(process.env.FILTER).test(x.name)):presets;
(async()=>{
 fs.mkdirSync(out,{recursive:true});
 const b=await chromium.launch({channel:'chrome',args:['--mute-audio','--disable-background-networking']});
 try{
 for(const setup of scenarios){
  console.log('begin',setup.name);
  const ctx=await b.newContext({viewport:{width:804,height:360},deviceScaleFactor:3,isMobile:true,hasTouch:true,timezoneId:'Asia/Shanghai'});
  const p=await ctx.newPage(),errors=[];p.on('pageerror',e=>errors.push(e.message));
  await p.addInitScript(()=>localStorage.setItem('ai-girls-dungeon-v1',JSON.stringify({name:'QA',sel:'qwen',chars:['deepseek','gpt','grok','claude','doubao','glm','qwen'],seenUnlock:['deepseek','gpt','grok','claude','doubao','glm','qwen'],tutorialSeen:true,music:false,sound:false,tokens:100000,titles:{eq:'novice',own:{novice:1},seen:['novice']},story:{v:1,high:70,legacy:false,cinema:false,mineInvite:false,history:{},keep:[],pool:[],shovels:{},notices:[],tips:{pull:true},paid:{},credit:[],warehouse:true,firstEgg:{kind:'base',source:'主线'},compensation:[]},mine:{shovels:{cu:5,ag:5,au:5}}})));
  await p.goto(base,{waitUntil:'domcontentloaded',timeout:30000});await p.waitForSelector('.play-btn',{timeout:90000});
  await p.evaluate(async setup=>{
   const S=await import('./js/save.js'),D=await import('./js/data.js'),W=await import('./js/world.js'),Day=await import('./js/daily.js'),M=await import('./js/map.js');
   window.D=D;window.W=W;
   const a=__app,m=S.load();m.story.high=70;m.story.cinema=false;m.story.notices=[];S.save();
   document.querySelectorAll('.modal').forEach(n=>n.remove());a.fixedQ=false;
   let state=123456;window.setSeed=n=>state=n>>>0;window.random0=Math.random;Math.random=()=>((state=Math.imul(state,1664525)+1013904223>>>0)/4294967296);
   if(setup.mine){S.mineState().shovels.cu=5;a.startDive({shovel:'cu'});a.paused=true;return;}
   let opt={map:setup.map||'grass',stage:setup.stage,replay:true,trial:setup.trial,trialStep:setup.trialStep,world:setup.world,noRift:true};
   let cid=setup.cid;
   if(setup.daily){const dd=Day.dailyOf('2026-12-31');opt={map:dd.map,daily:dd.key,changes:dd.changes,noRift:true};cid=dd.cid}
   if(setup.pvp)opt={map:'grass',pvpMode:'brawl'};
   const kit=S.makeKit(cid);kit.pet=setup.pet?{id:setup.pet,stage:3,skin:null,traits:[]}:null;kit.title='novice';
   const players=[{id:1,cid,name:'QA',kit}];
   if(setup.pvp)players.push({id:2,cid:'glm',name:'QA2',kit:S.makeKit('glm')});
   a.begin({mode:'solo',pvp:!!setup.pvp,seed:162,players,myId:1,opt,petTrial:setup.trialPet?setup.pet:null});
   a.paused=true;a.cardOpen=false;a.game.onUi=()=>{};
   const g=a.game,me=a.me,renderer=__dbg.renderer;
   g.enemies=[];g.bullets=[];g.zones=[];g.timers=[];g.pickups=[];g.fx.clearAll();g.waveDelay=1e9;g.phase='fight';
   me.invuln=1e5;me.ult=1;
   if(setup.world){
    g.ws.ev=null;g.ws.evNext=1e9;g.ws.chunks.clear();g.ws.tick=0;
    if(setup.boss){const b=g.map.bosses.find(b=>b.region===3);me.x=b.x+125;me.y=b.y;W.worldUpdate(g,.016);const boss=g.enemies.find(e=>e.worldBoss===b.id+1);if(!boss)throw Error('missing Baku');boss.aggro=1;boss.phase=3;boss.hp=boss.maxHp*.3;boss.forcePick='bubbles';boss.cd=0;g.map.center=boss.arena;}
    else{me.x=2416;me.y=3920;W.worldUpdate(g,.016);
     if(setup.extra){
      const pts=[];for(let y=-23;y<=23;y++)for(let x=-23;x<=23;x++){
       const xx=Math.floor(me.x/D.T)+x,yy=Math.floor(me.y/D.T)+y,i=yy*g.map.W+xx;
       if(xx>0&&yy>0&&xx<g.map.W-1&&yy<g.map.H-1&&g.map.t[i]===0&&Math.hypot(x,y)>3&&Math.hypot(x,y)<23)pts.push([xx*D.T+16,yy*D.T+16]);
      }
      for(let k=0;k<setup.extra;k++){const [x,y]=pts[(k*89+17)%pts.length],e=g.spawnEnemy(['slime','bat','eyeball','frog'][k%4],x,y,false,0);e.region=0;e.home={x,y};e.aggro=1;}
     }
    }
    if(setup.pet==='dragon'){me.mounted=true;me.pet.x=me.x;me.pet.y=me.y;}
   }else if(!setup.pvp){
    const types=['slime','bat','eyeball','frog','beetle','mushroom'],valid=[];
    for(let y=1;y<g.map.H-1;y++)for(let x=1;x<g.map.W-1;x++){
     const xx=x*D.T+16,yy=y*D.T+16,d=Math.hypot(xx-me.x,yy-me.y);
     if(!M.SOLID(g.map.t[y*g.map.W+x])&&d>65&&d<310)valid.push({x:xx,y:yy});
    }
    if(!valid.length)throw Error('no spawn fixture cells');
    for(let i=0;i<setup.n;i++){const at=valid[(i*29+5)%valid.length];g.spawnEnemy(types[i%types.length],at.x,at.y,false,0);}
    if(setup.trialPet&&setup.pet==='dragon'){me.mounted=true;me.pet.x=me.x;me.pet.y=me.y;}
   }
   renderer.follow(g,me,0,true);renderer.draw(g,me,0);
  },setup);
  // Warm the already-loaded sprites, shaders and map tiles before the timed run.
  await p.waitForTimeout(200);
  const cdp=await ctx.newCDPSession(p);await cdp.send('Emulation.setCPUThrottlingRate',{rate:16});
  const result=await p.evaluate(async setup=>{
   const a=__app,g=a.game,me=a.me,d=a.dive,render=__dbg.renderer;let prev=0;
   const u=[],r=[],gap=[],samples=[],warm=24,steps=setup.steps,initial=g?.enemies.length||0;
   const pct=(arr,k)=>{const v=arr.slice().sort((a,b)=>a-b);return v[Math.ceil(v.length*k)-1]};
   for(let n=0;n<warm+steps;n++)await new Promise(resolve=>requestAnimationFrame(ts=>{
    const dt=1/60,phase=n%120;
    setSeed(555555+n*19);
    const t0=performance.now();
    if(d){d.update(dt,{mx:phase<45?1:phase<90?-1:0,my:1,atk:true,bomb:n%45===0,beacon:false});d.fx.update(dt);}
    else{
     const inp=me.input;inp.mx=phase<40?1:phase<80?0:-1;inp.my=phase<40?0:phase<80?-1:0;inp.atk=true;inp.press=false;inp.skill=n%45===0;inp.ult=n%90===0;inp.dash=false;
     // stress the real bullet path with repeatable volleys, in addition to
     // real player attack/skill/ult. Low damage keeps the load sustained.
     if(n%3===0&&setup.name!=='arena')for(let k=0;k<6;k++)g.bullets.push(g.mkBullet(me,{x:me.x,y:me.y-15,a:(k/6+n*.013)*Math.PI*2,spd:260,dmg:1,elem:'water',kind:'bullet',r:3,life:.85,pierce:0}));
     g.update(dt);g.fx.update(dt);
    }
    const t1=performance.now();
    setSeed(987654+n*23);
    if(d)d.draw(render.g,D.RS);
    else{render.follow(g,me,dt);render.draw(g,me,dt);}
    const t2=performance.now();
    if(n>=warm){u.push(t1-t0);r.push(t2-t1);if(prev)gap.push(ts-prev);samples.push({e:g?.enemies.length||0,b:g?.bullets.length||0,fx:g?.fx.list.length||0});}
    prev=ts;resolve();
   }));
   Math.random=random0;
   const metrics=arr=>({p50:pct(arr,.5),p95:pct(arr,.95),p99:pct(arr,.99),max:Math.max(...arr),over50:arr.filter(v=>v>50).length});
   return{mode:setup.name,initial,frames:u.length,scale:D.RS,lite:g?!!g.fx.lite:!!d.fx.lite,update:metrics(u),render:metrics(r),work:metrics(u.map((v,i)=>v+r[i])),gap:metrics(gap),load:{meanE:samples.reduce((a,s)=>a+s.e,0)/samples.length,peakE:Math.max(...samples.map(x=>x.e)),meanB:samples.reduce((a,s)=>a+s.b,0)/samples.length,peakFx:Math.max(...samples.map(x=>x.fx))},end:{enemy:g?.enemies.map(e=>[e.type,Math.round(e.x*1000),Math.round(e.y*1000),Math.round(e.hp*1000)]),me:me?[Math.round(me.x*1000),Math.round(me.y*1000),Math.round(me.hp*1000),Math.round(g.runStats.dmg*1000),g.bullets.length]:null}};
  },setup);
  console.log(JSON.stringify({...result,end:undefined}));assert.deepEqual(errors,[]);
  await p.screenshot({path:out+'/'+setup.name+'.png',scale:'css'});
  fs.writeFileSync(out+'/'+setup.name+'.json',JSON.stringify(result,null,2));await ctx.close();
 }
 }finally{await b.close()}
})().catch(e=>{console.error(e);process.exit(1)});
