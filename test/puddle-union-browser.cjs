const {chromium}=require(process.env.PLAYWRIGHT_MODULE||'../.cache/qa/node_modules/playwright');
const assert=require('node:assert/strict');
(async()=>{const b=await chromium.launch({channel:'chrome',args:['--mute-audio']});try{
 const ctx=await b.newContext({viewport:{width:804,height:360},deviceScaleFactor:3,isMobile:true,hasTouch:true}),p=await ctx.newPage(),errors=[];
 p.on('pageerror',e=>errors.push(e.message));
 await p.addInitScript(()=>localStorage.setItem('ai-girls-dungeon-v1',JSON.stringify({name:'毒潭验证',chars:['deepseek','gpt','claude'],seenUnlock:['claude'],sel:'claude',tutorialSeen:true,sound:false,music:false})));
 await p.goto(process.env.PREVIEW_URL||'http://127.0.0.1:8972/');await p.locator('.play-btn').waitFor({timeout:90000});await p.locator('.play-btn').tap();
 await p.waitForFunction(()=>__app.game?.map&&!document.querySelector('.doors'),null,{timeout:90000});
 await (await ctx.newCDPSession(p)).send('Emulation.setCPUThrottlingRate',{rate:16});
 const result=await p.evaluate(async()=>{
  const {drawPuddles,touchPuddles,puddleEnemyTick}=await import('./js/puddles.js'),{Game}=await import('./js/game.js'),{FxLayer}=await import('./js/fx.js'),Pets=await import('./js/pets.js'), {Net}=await import('./js/net.js');
  const ok=(v,msg)=>{if(!v)throw Error(msg)},pool=(id,x,y,other={})=>({id,kind:'poison',x,y,r:30,life:1e9,t:1,...other});
  const a=pool(1,75,80),b=pool(2,105,80),c=pool(3,135,80);
  const cv=document.createElement('canvas');cv.width=240;cv.height=150;
  const g=cv.getContext('2d',{willReadFrequently:true}),bg='#99ca70';
  const render=zs=>{g.fillStyle=bg;g.fillRect(0,0,cv.width,cv.height);drawPuddles(g,zs,0);return g.getImageData(0,0,cv.width,cv.height)};
  const pix=(im,x,y)=>Array.from(im.data.slice((y*im.width+x)*4,(y*im.width+x)*4+4));
  const single=render([a]),merged=render([a,b,c]),duplicate=render([a,{...a,id:8}]);
  // A row below the highlights/bubbles: crossing each source rim must show
  // one continuous body, not an interior dark line or stacked alpha.
  let body=pix(single,75,94);
  for(let x=57;x<=151;x++){const q=pix(merged,x,94);if((x>=62&&x<=148))ok(q.join()===body.join(),'interior seam at '+x+': '+q+' vs '+body)}
  ok(pix(duplicate,75,94).join()===body.join(),'coincident pool opacity');
  ok(pix(merged,40,80).join()===[153,202,112,255].join(),'no expanded false ground');
  const far=pool(4,180,80),faded=pool(5,120,80,{life:.25});
  const fadeOnly=render([faded]),mix=render([a,faded,far]);
  ok(pix(fadeOnly,125,94).join()===pix(mix,125,94).join(),'own fade maintained');
  const expired=render([a,{...b,life:0}]);
  ok(pix(expired,115,94).join()===pix(render([a]),115,94).join(),'expired source removes only own lobe');
  const fire=render([a,pool(6,105,80,{fire:true})]);ok(pix(fire,115,94).join()!==body.join(),'distinct lava material');
  // Gameplay: exact existing contact radius, one shared increment in overlap.
  const counts=[];
  for(const n of [1,2,4]){
    const q={x:90,y:80,buff:{},poisonT:0},game={zones:Array.from({length:n},(_,i)=>pool(i,75+i*4,80)),hits:0,hurt(){this.hits++}};
    for(let i=0;i<38;i++)touchPuddles(game,q,.1);
    counts.push({n,hits:game.hits,t:q.poisonT});ok(game.hits===2,'contact damage '+n+': '+game.hits);
  }
  const q={x:90,y:80,buff:{},poisonT:0},contact={zones:[a,{...b,fire:true}],hurt(){}};
  touchPuddles(contact,q,.1);ok(q.poisonT===.1&&q.buff.burn===.6&&q.buff.poison===.3,'mixed status once');
  q.x=5;q.y=5;touchPuddles(contact,q,.1);ok(q.poisonT===.1,'outside unaffected');
  const e={x:90,y:80,r:10,def:{fly:false}},fly={x:90,y:80,r:10,def:{fly:true}};
  const eg={time:0,hits:0,enemiesNear:()=>[e,fly],hit(o,n){ok(o===e&&n===4,'enemy damage');this.hits++}};
  for(const t of [1,1,1.2,1.5,2.01,2.05,3.02]){eg.time=t;puddleEnemyTick(eg,a);puddleEnemyTick(eg,b)}
  ok(eg.hits===3,'staggered enemy tick '+eg.hits);
  // Real Game update plus render: permanent pool and temporary overlapping
  // death puddle keep independent expiry; fly immunity remains outside helper.
  const ag=__app.game,ap=__app.me;ag.enemies=[];ag.zones=[];ag.shake=0;
  ag.addZone({kind:'poison',x:ap.x+42,y:ap.y-45,r:30,life:1e9,side:'neutral'});
  ag.addZone({kind:'poison',x:ap.x+72,y:ap.y-45,r:30,life:4,side:'neutral'});
  ag.zones.forEach(z=>{z.t=1;z.tick=0});__app.paused=true;
  __dbg.renderer.draw(ag,ap,0);
  // Preserve the visible world for a screenshot, and verify expiry by a
  // separate actual Game instance without touching the live fixture.
  const gg=new Game({seed:11,fx:new FxLayer()}),gp=gg.addPlayer({id:1,cid:'claude',kit:{tal:{},eq:{},cards:[]}});gg.startRun();gg.zones=[];gg.map.t.fill(0);gg.addZone({kind:'poison',x:100,y:120,r:30,life:1e9,side:'neutral'});gg.addZone({kind:'poison',x:125,y:120,r:22,life:.2,side:'neutral'});gg.updateZones(.3);ok(gg.zones.length===1&&gg.zones[0].r===30,'temporary expires independently');
  const repeated=[];
  for(const n of [1,2,4]){
    const test=new Game({seed:31,fx:new FxLayer()}),hero=test.addPlayer({id:1,cid:'claude',kit:{tal:{},eq:{},cards:[]},local:true});test.startRun();test.map.t.fill(0);test.map.mud.fill(0);test.enemies=[];test.zones=Array.from({length:n},(_,i)=>pool(i,hero.x,hero.y));test.phase='fight';test.waveDelay=999;
    let ticks=0;test.hurt=()=>{ticks++;return true};for(let i=0;i<38;i++)test.updatePlayer(hero,.1);ok(ticks===2,'actual player timing '+n+': '+ticks);repeated.push(ticks);
  }
  const flight=new Game({seed:20,fx:new FxLayer()}),flyHero=flight.addPlayer({id:1,cid:'claude',local:true,kit:{tal:{},eq:{},cards:[],pet:{id:'phoenix',stage:3}}});flight.startRun();flight.map.t.fill(0);flight.map.mud.fill(0);flight.enemies=[];flight.zones=[pool(8,flyHero.x,flyHero.y),pool(9,flyHero.x,flyHero.y,{fire:true})];Pets.resetPet(flight,flyHero);Pets.toggleMount(flight,flyHero);let flyDamage=0;flight.hurt=()=>{flyDamage++;return true};for(let i=0;i<25;i++)flight.updatePlayer(flyHero,.1);ok(flyDamage===0&&!flyHero.buff.burn&&!flyHero.buff.poison,'flight immunity');
  // Verify the optional material flag through the real host/client snapshot
  // code using a local in-memory transport, including old packets.
  const host=new Game({mode:'host',seed:23,fx:new FxLayer()}),hp=host.addPlayer({id:1,cid:'claude',local:true,kit:{tal:{},eq:{},cards:[]}});host.startRun();host.events=[];host.zones=[pool(101,220,200),pool(102,245,200,{fire:true})];host.enemies=[];host.bullets=[];
  const client=new Game({mode:'client',seed:23,fx:new FxLayer()}),cp=client.addPlayer({id:1,cid:'claude',local:true,kit:{tal:{},eq:{},cards:[]}});client.startRun();client.events=[];let snap;
  Net.prototype.hostTick.call({app:{game:host},snapT:0,t:{send(_,d){snap=JSON.parse(JSON.stringify(d));}}},.1);
  Net.prototype.onClientMsg.call({app:{game:client,me:cp}},snap);
  ok(client.zones.length===2&&!client.zones[0].fire&&client.zones[1].fire,'snapshot keeps materials distinct');
  snap.Z=snap.Z.map(a=>a.slice(0,7));Net.prototype.onClientMsg.call({app:{game:client,me:cp}},snap);ok(client.zones.every(z=>!z.fire),'legacy snapshot default');
  // Steady-state surface cost at 16x CPU; 40 overlapping deposits, no
  // extra full-screen canvases or raster allocations.
  const perf=[],many=Array.from({length:40},(_,i)=>pool(i,30+i%8*18,32+Math.floor(i/8)*18));
  for(let i=0;i<90;i++){const t=performance.now();drawPuddles(g,many,i/60);perf.push(performance.now()-t)}
  perf.sort((a,b)=>a-b);
  return {counts,actualPlayer:repeated,flightImmune:true,networkMaterialFlag:true,enemyHits:eg.hits,body,independentExpiry:true,paintP95:perf[Math.ceil(perf.length*.95)-1],max:perf.at(-1),samples:perf.length};
 });
 console.log(JSON.stringify(result));await p.screenshot({path:'.cache/qa/puddle-union-scene.png'});assert.deepEqual(errors,[]);await ctx.close();
}finally{await b.close()}})().catch(e=>{console.error(e);process.exit(1)});
