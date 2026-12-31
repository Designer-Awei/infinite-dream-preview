// Compare baseline/candidate rendering from actual isolated lobby, title and gacha
// routes. 804×360/DPR3/CDP16× is the project's CPU simulation, not handset GPU.
const { chromium }=require(process.env.PLAYWRIGHT_MODULE||'../.cache/qa/node_modules/playwright');
const assert=require('node:assert/strict'),fs=require('node:fs'),path=require('node:path'),http=require('node:http');
const baseline=process.argv.includes('--baseline'),out=path.resolve(process.env.QA_OUT||'.cache/qa/perf-idle');
const root=path.resolve(process.env.PREVIEW_ROOT||'web');
fs.mkdirSync(out,{recursive:true});
const content={'.html':'text/html','.js':'text/javascript','.css':'text/css','.json':'application/json','.woff':'font/woff','.png':'image/png','.webp':'image/webp','.svg':'image/svg+xml','.mp3':'audio/mpeg'};
const serve=http.createServer((req,res)=>{
  const f=path.resolve(root,'.'+(new URL(req.url,'http://localhost').pathname.replace(/\/$/,'/index.html')));
  if(!f.startsWith(root+path.sep))return res.writeHead(403).end();
  fs.readFile(f,(e,data)=>{if(e)return res.writeHead(404).end();res.setHeader('Content-Type',content[path.extname(f)]||'application/octet-stream');res.end(data);});
});
const results=[];
(async()=>{
 await new Promise(r=>serve.listen(0,'127.0.0.1',r));
 const browser=await chromium.launch({channel:'chrome',args:['--mute-audio','--disable-background-networking']});
 try {
  for(const [width,height] of process.argv.includes('--all')?[[804,360],[568,320],[932,430]]:[[804,360]]){
   const ctx=await browser.newContext({viewport:{width,height},deviceScaleFactor:3,isMobile:true,hasTouch:true});
   const page=await ctx.newPage(),errors=[];page.on('pageerror',e=>errors.push(e.message));
   await page.addInitScript(()=>{
    const H=3600000,titles=['novice','slayer','boss_hunter','reactor','phantom','walker','nightmare','eternal','digger','prospector','contractor','core_king','pet_pal','breeder','legend_keeper','beast_master','rainbow_lord','stash_star','world_explorer','world_cartographer','world_walker','world_frontier','stash_king'];
    localStorage.setItem('ai-girls-dungeon-v1',JSON.stringify({name:'QA',chars:['deepseek','gpt','glm'],seenUnlock:['deepseek','gpt','glm'],sel:'glm',tutorialSeen:true,sound:false,music:false,tokens:100000,titles:{eq:'novice',own:{novice:1,slayer:1},seen:titles},story:{v:1,high:15,legacy:false,cinema:false,mineInvite:false,history:{},keep:[],pool:[],shovels:{},notices:[],tips:{pull:true},paid:{},credit:[],warehouse:true,firstEgg:{kind:'base',source:'主线'},compensation:[],chest:{at:Date.now(),stored:24*H,rare:H,gems:60*100*H,stars:2*100*H,loot:{},rolls:8}}}));
    window.__paintProbe={counts:{},atlasFrame:null,atlasDraw:null};
    const pp=CanvasRenderingContext2D.prototype;
    for(const k of ['fillRect','drawImage','clearRect','measureText']){
     const orig=pp[k];pp[k]=function(...a){
      const cls=this.canvas.id||this.canvas.className||'';
      if(['view','tc-cv','gm-caps','pv-fx'].includes(cls)){
       const key=cls+' '+k, probe=window.__paintProbe;probe.counts[key]=(probe.counts[key]||0)+1;
       if(cls==='tc-cv'&&k==='drawImage'&&a.length===9&&a[3]===256&&a[4]===256){
        probe.atlasFrame=a[1]/256;probe.atlasDraw={source:[a[3],a[4]],dest:a.slice(5),dpr:devicePixelRatio,backing:[this.canvas.width,this.canvas.height],smooth:this.imageSmoothingEnabled};probe.counts.atlas=(probe.counts.atlas||0)+1;
       }
      }
      return orig.apply(this,a);
     };
    }
   });
   try {
    await page.goto('http://127.0.0.1:'+serve.address().port+'/');
    await page.locator('.play-btn').waitFor({timeout:90000});
    await page.evaluate(()=>document.fonts.ready);
    await page.waitForTimeout(1000);
    const cdp=await ctx.newCDPSession(page);await cdp.send('Emulation.setCPUThrottlingRate',{rate:16});
    for(let i=0;i<5&&await page.locator('.ttl-new').count();i++)await page.locator('.ttl-new').getByRole('button',{name:'好的'}).click();
    const tap=s=>page.locator(s).first().tap({timeout:12000});
    const sample=async(name,ms=2500)=>{
      const data=await page.evaluate(ms=>new Promise(resolve=>{
        const probe=window.__paintProbe;probe.counts={};const start=performance.now(),a=[];let prev=0;
        function tick(t){if(prev)a.push(t-prev);prev=t;
          if(t-start>=ms){a.sort((a,b)=>a-b);resolve({elapsed:t-start,n:a.length,p50:a[Math.floor(a.length/2)],p95:a[Math.ceil(a.length*.95)-1],max:a.at(-1),over50:a.filter(x=>x>50).length,counts:{...probe.counts},atlasDraw:probe.atlasDraw});}
          else requestAnimationFrame(tick);
        }requestAnimationFrame(tick);
      }),ms);
      const rec={baseline,width,height,name,...data};results.push(rec);console.log(JSON.stringify(rec));return data;
    };
    const count=(d,n)=>d.counts[n]||0;
    const bgPixel=()=>page.evaluate(()=>[...document.getElementById('view').getContext('2d').getImageData(5,5,1,1).data]);
    assert.deepEqual(await bgPixel(),[18,12,30,255]);
    const idle=await sample('lobby-idle');if(!baseline)assert.equal(count(idle,'view fillRect'),0);
    if(width===804){
     await page.evaluate(()=>window.__paintProbe.counts={});await page.setViewportSize({width:width-40,height});
     await page.waitForTimeout(300);assert.deepEqual(await bgPixel(),[18,12,30,255]);
     if(!baseline)assert.equal(await page.evaluate(()=>__paintProbe.counts['view fillRect']),1);
     await page.setViewportSize({width,height});await page.waitForTimeout(300);
     await page.evaluate(()=>{__paintProbe.counts={};document.getElementById('view').dispatchEvent(new Event('contextrestored'));});await page.waitForTimeout(250);
     if(!baseline)assert.equal(await page.evaluate(()=>__paintProbe.counts['view fillRect']),1);
    }
    await tap('.ttl-entry');await page.waitForSelector('.tc-cv');await page.waitForFunction(()=>__paintProbe.atlasFrame!==null,null,{timeout:30000});await page.waitForTimeout(800);
    const plain=await sample('title-ordinary',3000);
    assert.equal(plain.atlasDraw.source[0],256);assert.equal(plain.atlasDraw.source[1],256);assert(!plain.atlasDraw.smooth);
    if(!baseline){assert(count(plain,'measureText')<=1);assert(count(plain,'tc-cv measureText')<=1);assert(count(plain,'atlas')>=4&&count(plain,'atlas')<=25);assert(count(plain,'tc-cv fillRect')<=230);assert.equal(count(plain,'view fillRect'),0);}
    // Same title and source frame for direct visual comparison; capture the
    // canvas alone, avoiding unrelated lobby animation and compositing.
    await page.waitForFunction(()=>__paintProbe.atlasFrame===0,null,{timeout:15000});
    const capture=await page.evaluate(()=>({frame:__paintProbe.atlasFrame,url:document.querySelector('.tc-cv').toDataURL()}));
    // If the browser changed atlas frame between the two requests, retry.
    if(capture.frame===0)fs.writeFileSync(out+'/'+(baseline?'before':'after')+'-title-'+width+'.png',Buffer.from(capture.url.split(',')[1],'base64'));
    await tap('.ttl-row[data-id=eternal]');await page.waitForTimeout(250);
    const dynamic=await sample('title-eternal',3000);if(!baseline){assert(count(dynamic,'atlas')>count(plain,'atlas')*2);assert(count(dynamic,'tc-cv fillRect')<dynamic.n*5);assert(count(dynamic,'tc-cv measureText')<=1);}
    assert.deepEqual(dynamic.atlasDraw.dest,plain.atlasDraw.dest,"source geometry stays unchanged across titles");
    await tap('.ttl-x button');await page.waitForTimeout(150);
    const close=await sample('title-closed',1200);assert.equal(count(close,'tc-cv drawImage'),0);
    if(width===804){
      // Actual entry, game render, then return: the dark backdrop must be
      // painted exactly once after another scene overwrote it.
      await tap('.play-btn');
      await page.waitForFunction(()=>__app.game?.map&&!document.querySelector('.doors'),null,{timeout:90000});
      await page.evaluate(()=>{__paintProbe.counts={};__app.toLobby();});await page.waitForTimeout(300);
      assert.deepEqual(await bgPixel(),[18,12,30,255]);
      if(!baseline)assert.equal(await page.evaluate(()=>__paintProbe.counts['view fillRect']),1);
      await tap('.t-gacha');await page.waitForSelector('.gacha2');
      const machine=await sample('gacha-visible');assert(count(machine,'gm-caps clearRect')>50);
      await tap('.pull-btn.pink');await page.waitForSelector('.pull-ov.ready',{timeout:30000});
      const balls=()=>page.evaluate(()=>document.querySelector('.gm-dome').__balls.map(b=>[b.x,b.y,b.a]));
      const ball0=await balls();const blocked=await sample('gacha-ready-overlay');const ball1=await balls();
      if(!baseline){assert.deepEqual(ball0,ball1);assert.equal(count(blocked,'gm-caps clearRect'),0);assert.equal(count(blocked,'pv-fx clearRect'),0);}
      const cap=await page.locator('.pv-cap').boundingBox();await page.touchscreen.tap(cap.x+cap.width/2,cap.y+cap.height/2);
      await page.getByRole('button',{name:'收下',exact:true}).waitFor({timeout:30000});
      assert.equal(await page.locator('.pv-cards .rc.flip').count(),10);
      const summary=await sample('gacha-results');if(!baseline){assert.equal(count(summary,'gm-caps clearRect'),0);assert.equal(count(summary,'pv-fx clearRect'),0);}
      await page.screenshot({path:out+'/'+(baseline?'before':'after')+'-gacha-results.png',scale:'css'});
      await page.getByRole('button',{name:'收下',exact:true}).click();await page.waitForSelector('.gacha2');await page.waitForTimeout(300);
      const restored0=await balls();const restored=await sample('gacha-restored');const restored1=await balls();
      assert.notDeepEqual(restored0,restored1);assert(restored1.every(b=>Math.hypot(b[0],b[1])<.42));assert(count(restored,'gm-caps clearRect')>50);
      assert.equal(await page.evaluate(()=>JSON.parse(localStorage.getItem('ai-girls-dungeon-v1')).stats.pulls),10);
    }
    assert.deepEqual(errors,[]);
   }finally{await ctx.close();}
  }
 }finally{await browser.close();serve.close();fs.writeFileSync(out+'/'+(baseline?'before':'after')+'.json',JSON.stringify(results,null,2));}
})().catch(e=>{console.error(e);process.exitCode=1});
