// Real pet warehouse -> detail -> skill buttons, in an isolated local save.
// PREVIEW_URL may point at web/ or the compiled publishing copy. 16x CPU
// throttle and 3x DPR; an actual handset is not emulated by this benchmark.
const { chromium } = require(process.env.PLAYWRIGHT_MODULE || '../.cache/qa/node_modules/playwright');
const assert = require('node:assert/strict');
const fs = require('node:fs');
const base = process.env.PREVIEW_URL || 'http://127.0.0.1:8981/';
const out = process.env.OUT || '.cache/qa/pet-demo-hd';
const compiled = process.env.COMPILED === '1';
const quick = process.env.QUICK === '1';
fs.mkdirSync(out, { recursive: true });
const summary = [];
(async () => {
  const browser = await chromium.launch({ channel: 'chrome', args: ['--mute-audio'] });
  try {
    const runs = quick ? [{ hero: 'qwen', skin: 'flow', viewport: [804,360] }] : [
      { hero: 'claude', skin: null, viewport: [804,360] },
      { hero: 'qwen', skin: 'flow', viewport: [804,360] },
      { hero: 'grok', skin: 'gold', viewport: [568,320] },
      { hero: 'gpt', skin: 'jade', viewport: [932,430] },
    ];
    for (const cfg of runs) {
      const [width,height] = cfg.viewport;
      const ctx = await browser.newContext({ viewport: { width,height }, deviceScaleFactor: 3, hasTouch: true, isMobile: true });
      try {
        await ctx.addInitScript(({hero,skin}) => {
          const species = ['dragon','fox','phoenix'];
          const list = species.map(id=>({uid:id+'-qa',id,stage:3,xp:1200,q:skin==='flow'?5:4,skin:skin==='gold'&&id==='fox'?'ember':skin,traits:skin==='flow'?[['dmg',50],['rate',30],['carry',35]]:[['dmg',36],['rate',30]],lock:false,t:0}));
          localStorage.setItem('ai-girls-dungeon-v1',JSON.stringify({name:'QA',chars:['deepseek','claude','gpt','qwen','grok','doubao','glm'],seenUnlock:['claude','qwen','grok','doubao','glm'],sel:hero,sound:false,music:false,pets:{list,equipped:'phoenix-qa'},maps:{grass:10}}));
          // Sample actual render entry and native source draw, not a synthetic FPS.
          window.__petTrace={frames:[],atlas:[],sprites:0};
          const fill=CanvasRenderingContext2D.prototype.fillRect, draw=CanvasRenderingContext2D.prototype.drawImage;
          CanvasRenderingContext2D.prototype.fillRect=function(...a){if(this.canvas.classList?.contains('pp-demo-cv')&&this.fillStyle==='#1c2a1a')window.__petTrace.frames.push(performance.now());return fill.apply(this,a);};
          CanvasRenderingContext2D.prototype.drawImage=function(img,...a){
            const trace=window.__petTrace;
            if(this.canvas.classList?.contains('pp-demo-cv')){
              const atlas=img?.dataset?.atlas||img?.src||'';
              const mount=/\/(dragon|fox|phoenix)\.webp(?:\?|$)/.test(atlas)&&a.length===8&&a[2]===256&&a[3]===256;
              const tint=img?.width===256&&img?.height===256&&a.length===4;
              if(mount||tint){trace.sprites++;if(trace.atlas.length<8){const tr=this.getTransform();trace.atlas.push({native:mount?'atlas256':'tint256',source:mount?atlas.split('/').slice(-2).join('/'):null,dest:[a.at(-2)*Math.abs(tr.a),a.at(-1)*Math.abs(tr.d)],smooth:this.imageSmoothingEnabled});}}
            }
            return draw.call(this,img,...a);
          };
        },cfg);
        const page=await ctx.newPage(), errors=[];
        page.on('pageerror',e=>errors.push(e.message));page.on('console',m=>{if(m.type()==='warning'&&m.text().includes('pet demo'))errors.push(m.text());});
        await page.goto(base);await page.locator('.play-btn').waitFor({timeout:90000});
        await page.evaluate(async (compiled)=>{if(!compiled)(await import('./js/data.js')).setRS(1);document.querySelectorAll('.modal').forEach(m=>m.remove());},compiled);
        await page.locator('.lb-pet').tap();await page.locator('.wh-anim').tap();await page.locator('.pet-info-md').waitFor();
        await(await ctx.newCDPSession(page)).send('Emulation.setCPUThrottlingRate',{rate:16});
        for(const id of ['dragon','fox','phoenix']){
          if(!(await page.locator(`.pp-pick[data-id="${id}"]`).evaluate(el=>el.classList.contains('on'))))await page.locator(`.pp-pick[data-id="${id}"]`).tap();
          await page.waitForFunction(id=>document.querySelector(`.pp-pick[data-id="${id}"]`)?.classList.contains('on'),id);await page.waitForTimeout(250);
          const actions=!cfg.skin?['atk','ult','rideAtk','rideUlt']:['rideAtk','rideUlt'];
          for(const action of actions){
            await page.evaluate(()=>Object.assign(window.__petTrace,{frames:[],atlas:[],sprites:0}));
            const start=Date.now();await page.locator(`.pp-act[data-act="${action}"]`).tap();
            await page.waitForFunction(({id,action})=>{const d=document.querySelector('.pp-demo')?.__demo?.();return d?.p?.pet.id===id&&d.cfg.act===action&&d.g.time>0&&window.__petTrace.frames.length;},{id,action},{timeout:30000});
            const firstMs=Date.now()-start;
            const sample=await page.evaluate(async ({id,action})=>{
              const host=document.querySelector('.pp-demo'),c=host.querySelector('canvas'),d=host.__demo(),time=performance.now();
              const tag=window.__petTrace.frames.length,rafs=[];let last=time,frameTag=tag,paintStart=time,seenDamage=false;
              const dur=action==='rideUlt'?(id==='phoenix'?6300:id==='dragon'?5900:3900):action==='ult'?(id==='phoenix'?5500:id==='dragon'?4300:3800):4800;
              while(performance.now()-time<dur)await new Promise(r=>requestAnimationFrame(t=>{rafs.push(t-last);last=t;const g=host.__demo().g;if(g.enemies.some(e=>e.hp<e.maxHp))seenDamage=true;r();}));
              const stat=a=>{const sorted=[...a].sort((a,b)=>a-b);return {count:a.length,p50:sorted[Math.floor(a.length*.5)],p95:sorted[Math.floor(a.length*.95)],max:sorted.at(-1),long:a.filter(v=>v>50).length};};
              const frames=window.__petTrace.frames.slice(frameTag);const paints=frames.slice(1).map((v,i)=>v-frames[i]);
              const {g,p,cfg,viewport,fx}=host.__demo();return {raf:stat(rafs),paint:stat(paints),dur:performance.now()-time,canvas:[c.width,c.height,c.getBoundingClientRect().width,c.getBoundingClientRect().height],viewport,fx:[fx.w,fx.h],skin:p.pet.skin,cid:p.cid,mounted:p.mounted,act:cfg.act,pet:p.pet.id,seenDamage,atlas:window.__petTrace.atlas,sprites:window.__petTrace.sprites};
            },{id,action});
            assert.equal(sample.cid,cfg.hero);assert.equal(sample.pet,id);assert.equal(sample.act,action);assert.equal(sample.mounted,action.startsWith('ride'));assert.equal(sample.canvas[0],Math.round(sample.canvas[2]*3));assert.equal(sample.fx[0],sample.viewport.w);assert.equal(sample.fx[1],sample.viewport.h);assert(sample.seenDamage,JSON.stringify({id,action,seenDamage:sample.seenDamage}));assert(sample.paint.count>60,JSON.stringify(sample));
            if(action.startsWith('ride')){assert(sample.atlas.length>0,JSON.stringify(sample));assert(sample.atlas.every(a=>!a.smooth));assert(sample.atlas[0].dest[0]>sample.canvas[0]*0.3,JSON.stringify(sample.atlas));}
            if(action==='rideUlt')await page.screenshot({path:`${out}/${cfg.hero}-${cfg.skin||'base'}-${id}-${width}.png`});
            const result={...cfg,screen:[width,height],id,action,firstMs,...sample};summary.push(result);console.log(JSON.stringify(result));
          }
          const same=page.locator('.pp-act[data-act="rideUlt"]');await same.tap();await page.waitForTimeout(150);
          const state=await page.evaluate(()=>{const host=document.querySelector('.pp-demo'),d=host.__demo?.();return{paused:document.querySelector('.pp-view').classList.contains('demo')===false,time:d.g?.time,frames:window.__petTrace.frames.length};});
          await page.waitForTimeout(350);const after=await page.evaluate(()=>({time:document.querySelector('.pp-demo').__demo().g?.time,frames:window.__petTrace.frames.length}));assert(state.paused&&state.time===after.time&&state.frames===after.frames);
        }
        // Rapid reselect / resize and close must neither fork RAF loops nor retain work.
        await page.locator('.pp-act[data-act="rideUlt"]').tap();await page.waitForFunction(()=>document.querySelector('.pp-demo').__demo()?.p?.mounted);
        await page.setViewportSize({width:width+20,height:height+8});await page.waitForTimeout(450);
        const fitted=await page.evaluate(()=>{const c=document.querySelector('.pp-demo canvas');return Math.abs(c.width-c.getBoundingClientRect().width*3)<1;});assert(fitted);
        await page.locator('.pet-panel header button').tap();await page.locator('.wh-modal').waitFor();const stopped=await page.evaluate(()=>window.__petTrace.frames.length);await page.waitForTimeout(350);assert.equal(await page.evaluate(()=>window.__petTrace.frames.length),stopped);assert.deepEqual(errors,[]);
      } finally{await ctx.close();}
    }
  }finally{await browser.close();fs.writeFileSync(`${out}/report.json`,JSON.stringify(summary,null,2));}
})().catch(e=>{console.error(e);process.exitCode=1});
