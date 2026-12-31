// Actual isolated world-entry and map touch route; no player's save touched.
// 16x CPU-only throttle, three common mobile landscape viewports, @3 DPR.
const {chromium}=require(process.env.PLAYWRIGHT_MODULE||'../.cache/qa/node_modules/playwright');
const assert=require('node:assert/strict'),fs=require('node:fs'),path=require('node:path');
const {createServer}=require('node:http');
(async()=>{
 const dir=path.resolve('web'),server=createServer((req,res)=>{
  const file=path.resolve(dir,'.'+new URL(req.url,'http://localhost').pathname.replace(/\/$/,'/index.html'));
  if(!file.startsWith(dir+path.sep))return res.writeHead(404).end();
  fs.readFile(file,(err,b)=>{if(err)return res.writeHead(404).end();res.setHeader('Content-Type',({html:'text/html',js:'text/javascript',css:'text/css',json:'application/json',woff2:'font/woff2',webp:'image/webp',png:'image/png'})[path.extname(file).slice(1)]||'application/octet-stream');res.end(b);});
 });
 await new Promise(r=>server.listen(0,'127.0.0.1',r));
 const b=await chromium.launch({channel:'chrome',args:['--mute-audio','--disable-background-networking']});
 const day=new Date(2026,11,31,12);if((Date.UTC(day.getFullYear(),day.getMonth(),day.getDate())/86400000)%2)day.setDate(day.getDate()-1);
 const reports=[];
 fs.mkdirSync('.cache/qa',{recursive:true});
 try{
  for(const [width,height] of [[480,320],[568,320],[804,360],[932,430]]){
   const p=await b.newPage({viewport:{width,height},deviceScaleFactor:3,isMobile:true,hasTouch:true,timezoneId:'Asia/Shanghai'});
   const errors=[];p.on('pageerror',e=>errors.push(e.message));
   await p.clock.setFixedTime(day);
   await p.addInitScript(()=>{
    localStorage.setItem('ai-girls-dungeon-v1',JSON.stringify({name:'视觉验收',chars:['deepseek','gpt','glm','claude','grok','qwen','doubao'],seenUnlock:['glm','claude','grok','qwen','doubao'],music:false,sound:false,tutorialSeen:true,story:{v:1,legacy:false,high:10,cinema:false,history:{},keep:[],pool:[],shovels:{},notices:[],tips:{pull:true},paid:{},credit:[],warehouse:true,firstEgg:{kind:'base',source:'主线'},compensation:[]}}));
   });
   await p.goto('http://127.0.0.1:'+server.address().port+'/');
   await p.locator('.play-btn').waitFor({timeout:90000});
   await p.evaluate(()=>document.fonts.ready);
   await p.locator('.lm-tab[data-g=world]').tap({timeout:20000});await p.locator('.mcard.world.on').waitFor();
   await p.locator('.play-btn').tap();await p.waitForFunction(()=>__app.game?.world&&!__app.worldWarmup&&!document.querySelector('.doors'),null,{timeout:90000});
   // Controlled progression fixture; test all three real victory states and
   // choose the naturally rotating Frost King on the even test day.
   await p.evaluate(async()=>{
    const W=await import('./js/world.js'),g=__app.game;
    g.ws.bossDay={0:W.dayKey(),1:'2026-12-28',2:'2026-12-28',4:W.dayKey()};g.ws.today=null;W.refreshTargets(g);
    if(g.map.bosses[1].type!=='boss_frost')throw Error('fixture not frost date');
   });
   const cdp=await p.context().newCDPSession(p);await cdp.send('Emulation.setCPUThrottlingRate',{rate:16});
   const tap=async sel=>p.locator(sel).tap({timeout:30000});
   await tap('.wmini');await p.locator('.wmap-modal').waitFor();
   const measure=()=>p.locator('.wm-b').evaluateAll(rows=>rows.map(row=>{
    const textNodes=[row.querySelector('span'),row.querySelector('.wm-region'),row.querySelector('.wm-level'),row.querySelector('b')];
    return {region:+row.dataset.zone,row:row.getBoundingClientRect().toJSON(),cells:textNodes.map(n=>{
     const r=n.getBoundingClientRect(),text=document.createRange();text.selectNodeContents(n);
     return {value:n.textContent,x:r.left,width:r.width,actual:text.getBoundingClientRect().width,actualRight:text.getBoundingClientRect().right,right:r.right};
    })};
   }));
   const rows=await measure();
   function validate(rows){
    assert.deepEqual(rows.map(r=>r.region),[0,1,2,4,5,6,3]);
    assert.deepEqual(rows.map(r=>r.cells[2].value),Array.from({length:7},(_,i)=>'Lv.'+(i+1)*10));
    assert.equal(rows[1].cells[0].value,'冰封史莱姆王');
    for(const r of rows){
     for(const [i,c] of r.cells.entries()){
      assert(Math.abs(c.x-rows[0].cells[i].x)<.2,'misaligned column '+i);
      assert(c.actualRight<=c.right+.5,'clipped cell '+c.value+' '+JSON.stringify(c));
      if(i<3) assert(c.actualRight<r.cells[i+1].x,'overlap '+c.value);
      assert(c.actualRight<=r.row.right-2,'overflow row '+c.value);
     }
    }
   }
   validate(rows);
   assert.deepEqual(new Set(rows.map(r=>r.cells[3].value)),new Set(['已击败 ✓','可挑战','未首通']));
   const box=await p.locator('.wmap-p').boundingBox();assert(box.x>=0&&box.y>=0&&box.x+box.width<=width+1&&box.y+box.height<=height+1,'modal out of viewport');
   const map=await p.locator('.wm-cv').boundingBox();assert(Math.abs(map.width-map.height)<=1,'map aspect '+JSON.stringify(map));
   const canvas=await p.locator('.wm-cv').evaluate(n=>({w:n.width,h:n.height}));assert.equal(canvas.w,canvas.h);
   await p.mouse.move(map.x+map.width*.5,map.y+map.height*.5);await p.mouse.wheel(0,-100);
   await p.waitForFunction(()=>document.querySelector('.wmap-modal')._view.z>1);
   const side=await p.locator('.wm-side').boundingBox(),footer=await p.locator('.wm-tp').boundingBox();assert(footer.y+footer.height<=side.y+side.height+.5,'footer clipped '+JSON.stringify({side,footer}));
   await p.screenshot({path:'.cache/qa/world-map-columns-'+width+'x'+height+'.png'});
   // Row tap retains region-specific zoom and level hint.
   await tap('.wm-b[data-zone="1"]');await p.getByText(/Lv\.20.*冰面打滑/).waitFor({timeout:10000});
   await tap('.wmap-modal .x-btn');await p.locator('.wmap-modal').waitFor({state:'detached'});
   for(const status of ['已击败 ✓','未首通']){
    await p.evaluate(async status=>{const W=await import('./js/world.js'),g=__app.game;if(status.startsWith('已'))g.ws.bossDay[1]=W.dayKey();else delete g.ws.bossDay[1];},status);
    await tap('.wmini');await p.locator('.wmap-modal').waitFor();const r=await measure();validate(r);assert.equal(r[1].cells[3].value,status);
    await tap('.wmap-modal .x-btn');await p.locator('.wmap-modal').waitFor({state:'detached'});
   }
   await tap('.wmini');await p.locator('.wmap-modal').waitFor();
   // Idle modal sampling, not physical phone; no game combat underneath.
   const perf=await p.evaluate(()=>new Promise(resolve=>{
    let first,last,frames=[];const tick=t=>{first??=t;if(last!==undefined)frames.push(t-last);last=t;
     if(t-first<3000)requestAnimationFrame(tick);else{const a=[...frames].sort((x,y)=>x-y);resolve({frames:a.length,p50:a[Math.floor(a.length*.5)],p95:a[Math.ceil(a.length*.95)-1],max:a.at(-1),long:a.filter(x=>x>50).length});}};requestAnimationFrame(tick);
   }));
   assert.deepEqual(errors,[]);
   reports.push({width,height,rows,box,perf});console.log('PASS',JSON.stringify({width,height,columns:rows[0].cells.map(c=>[c.x,c.width]),frostWidth:rows[1].cells[0].actual,perf}));
   await p.close();
  }
  fs.writeFileSync('.cache/qa/world-map-columns.json',JSON.stringify(reports,null,2));
 }finally{await b.close();server.close();}
})().catch(e=>{console.error(e);process.exit(1)});
