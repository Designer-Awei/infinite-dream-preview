// Direct UI routes, native asset and logical-vs-backing geometry. Run against
// baseline and candidate source, without downloading external assets.
const {chromium}=require(process.env.PLAYWRIGHT_MODULE||'../.cache/qa/node_modules/playwright'),assert=require('node:assert/strict'),fs=require('node:fs');
const base=process.env.PREVIEW_URL||'http://127.0.0.1:9051/',out=process.env.QA_OUT||'.cache/qa/pet-preview-native',baseline=process.argv.includes('--baseline');
assert(['localhost','127.0.0.1'].includes(new URL(base).hostname));fs.mkdirSync(out,{recursive:true});
(async()=>{const b=await chromium.launch({channel:'chrome',args:['--mute-audio']});try{
 const reports=[];
 for(const [width,height] of [[568,320],[804,360],[932,430]]){
  const c=await b.newContext({viewport:{width,height},deviceScaleFactor:3,isMobile:true,hasTouch:true,timezoneId:'Asia/Shanghai'});
  const p=await c.newPage(),errors=[];p.on('pageerror',e=>errors.push(e.stack||e.message));
  await p.addInitScript(()=>{
    const ids=['dragon','fox','phoenix'],list=ids.map((id,i)=>({uid:'qa'+i,id,stage:i===1?1:i===2?2:3,xp:i===0?1200:0,q:5,skin:'flow',traits:[['dmg',45],['rate',33],['carry',31]],lock:false,t:i+1}));
    localStorage.setItem('ai-girls-dungeon-v1',JSON.stringify({name:'HD QA',sel:'glm',chars:['deepseek','gpt','glm'],seenUnlock:['deepseek','gpt','glm'],tutorialSeen:true,sound:false,music:false,maps:{grass:10},pets:{v:2,list,equipped:'qa0',pool:0,items:{ur:0,hur:0},eggs:{base:0,ur:0,hur:0},slots:[]},titles:{own:{},seen:['novice','slayer','boss_hunter','reactor','phantom','walker','nightmare','eternal','digger','prospector','contractor','core_king','pet_pal','breeder','legend_keeper','beast_master','rainbow_lord','stash_star','world_explorer','world_cartographer','world_walker','world_frontier','stash_king']}}));
    const f=CanvasRenderingContext2D.prototype.drawImage;window.hdCalls=new Map();
    CanvasRenderingContext2D.prototype.drawImage=function(im,...a){
     if(this.canvas.__pv&&(im.width===256&&im.height===256||a.length===8&&a[2]===256&&a[3]===256)){
       const t=this.getTransform();window.hdCalls.set(this.canvas,{source:[im.width,im.height],dest:[a.at(-2)*t.a,a.at(-1)*t.d],backing:[this.canvas.width,this.canvas.height],smooth:this.imageSmoothingEnabled});
     }return f.call(this,im,...a);
    };
  });
  await p.goto(base);await p.waitForSelector('.play-btn',{timeout:90000});await p.evaluate(async()=>{const S=await import('./js/save.js'),L=await import('./js/lobby.js');const m=S.load();m.story.high=10;m.story.warehouse=true;m.story.notices=[];m.story.tips={pull:true,hatch:true,fuse:true};S.save();L.showLobby();});
  const cdp=await c.newCDPSession(p);await cdp.send('Emulation.setCPUThrottlingRate',{rate:16});
  await p.locator('.lm-dots').getByText('每日',{exact:true}).tap();await p.locator('.play-btn').tap();await p.waitForSelector('.daily-p');
  const daily=await p.locator('.dl-hero').evaluate(async n=>{await n.decode();return{height:n.naturalHeight,width:n.naturalWidth,src:n.src,box:[n.clientWidth,n.clientHeight]};});
  assert.equal(daily.height,baseline?150:440);await p.locator('.daily-p .dl-x').tap();
  await p.locator('.lb-pet').tap();await p.waitForSelector('.wh-anim canvas');
  const get=async selector=>{
    await p.waitForFunction(s=>window.hdCalls.has(document.querySelector(s)),selector,{timeout:20000});
    return p.locator(selector).evaluate(n=>{const r=n.getBoundingClientRect(),q=window.hdCalls.get(n);return{...q,css:[r.width,r.height],logical:[n.__pv?.W||n.width,n.__pv?.H||n.height],density:n.__pv?.density||1,fit:getComputedStyle(n).objectFit};});
  };
  const adult=await get('.wh-anim canvas');
  await p.evaluate(()=>window.hdCalls.delete(document.querySelector('.wh-anim canvas')));
  await p.locator('.wh-card[data-uid=qa1]').tap();
  await p.waitForFunction(()=>document.querySelector('.wh-anim canvas')?.__pv?.id==='fox');
  const warehouse=await get('.wh-anim canvas');
  await p.locator('.wh-anim').tap();await p.waitForSelector('.pet-info-md');
  const detail=await get('.pp-anim canvas');
  if(!baseline){assert.equal(adult.density,1);for(const x of [warehouse,detail]){assert(x.density>=1&&x.density<=2);assert.equal(x.logical[0],640);assert.equal(x.logical[1],300);assert(Math.abs(x.backing[0]/640-x.backing[1]/300)<.005);assert(!x.smooth);}}
  const perf=await p.evaluate(async()=>{let t0=performance.now(),last=t0,vals=[];while(performance.now()-t0<2500)await new Promise(r=>requestAnimationFrame(t=>{vals.push(t-last);last=t;r()}));vals.sort((a,b)=>a-b);return{n:vals.length,p95:vals[Math.floor(vals.length*.95)],max:vals.at(-1),long:vals.filter(x=>x>50).length};});
  console.log(width,height,JSON.stringify({daily,adult,warehouse,detail,perf}));reports.push({width,height,daily,adult,warehouse,detail,perf});
  assert.deepEqual(errors,[]);await c.close();
 }
 fs.writeFileSync(out+'/'+(baseline?'baseline':'candidate')+'.json',JSON.stringify(reports,null,2));
}finally{await b.close()}})().catch(e=>{console.error(e);process.exit(1)});
