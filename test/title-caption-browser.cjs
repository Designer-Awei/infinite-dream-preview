const {chromium}=require(process.env.PLAYWRIGHT_MODULE||'../.cache/qa/node_modules/playwright');
const assert=require('node:assert/strict'),fs=require('node:fs');
const url=process.env.PREVIEW_URL||'http://127.0.0.1:9041/',out=process.env.QA_OUT||'.cache/qa/title-caption',baseline=process.argv.includes('--baseline');
assert(['localhost','127.0.0.1'].includes(new URL(url).hostname));fs.mkdirSync(out,{recursive:true});
(async()=>{const b=await chromium.launch({channel:'chrome',args:['--mute-audio']});try{
 for(const [width,height] of [[480,320],[568,320],[667,375],[804,360],[932,430],[1280,720]]){
  const c=await b.newContext({viewport:{width,height},deviceScaleFactor:3,isMobile:width<1000,hasTouch:width<1000});
  const p=await c.newPage(),errors=[];p.on('pageerror',e=>errors.push(e.message));
  await p.addInitScript(()=>{
   localStorage.setItem('ai-girls-dungeon-v1',JSON.stringify({name:'称号验收',sel:'glm',chars:['deepseek','gpt','glm'],seenUnlock:['glm'],tutorialSeen:true,titles:{eq:'novice',own:{novice:1,slayer:1},seen:['novice','slayer']},sound:false,music:false,stats:{runs:1,kills:1000}}));
   const orig=CanvasRenderingContext2D.prototype.drawImage;
   CanvasRenderingContext2D.prototype.drawImage=function(im,...v){if(this.canvas.classList?.contains('tc-cv')&&im.width===2048&&v.length===8)window.titleFigure=v.slice(4);return orig.call(this,im,...v)};
  });await p.goto(url);await p.waitForSelector('.ttl-entry',{timeout:60000});await p.evaluate(()=>document.fonts.ready);
  await (await c.newCDPSession(p)).send('Emulation.setCPUThrottlingRate',{rate:16});
  await p.locator('.ttl-entry').click();await p.waitForFunction(()=>window.titleFigure,{},{timeout:30000});
  const rows=[];
  for(const tab of ['adv','mine','pet','world','shop']){
    await p.locator('.ttl-tab[data-k='+tab+']').click();
    const ids=await p.locator('.ttl-row').evaluateAll(es=>es.map(e=>e.dataset.id));
    for(const id of ids){
     await p.locator('.ttl-row[data-id='+id+']').click();await p.waitForTimeout(80);
     const r=await p.evaluate(()=>{const el=document.querySelector('.tc-cap'),b=el.getBoundingClientRect(),ra=document.createRange();ra.selectNodeContents(el);const rects=[...ra.getClientRects()].filter(r=>r.width>0&&r.height>0);const u=Math.min(...rects.map(r=>r.top)),d=Math.max(...rects.map(r=>r.bottom));return {height:b.height,top:b.top,left:b.left,width:b.width,text:el.textContent,lines:new Set(rects.map(r=>r.top.toFixed(1))).size,center:(u+d)/2-(b.top+b.bottom)/2,overflow:Math.max(b.top-u,d-b.bottom),figure:window.titleFigure};});
     const bar=await p.locator('.ttl-row[data-id='+id+'] .tr-bar').evaluateAll(es=>es.map(el=>{
      const b=el.getBoundingClientRect(),e=el.querySelector('em'),ra=document.createRange();
      ra.selectNodeContents(e);const rects=[...ra.getClientRects()].filter(r=>r.width>0&&r.height>0);
      const minX=Math.min(...rects.map(r=>r.left)),maxX=Math.max(...rects.map(r=>r.right)),minY=Math.min(...rects.map(r=>r.top)),maxY=Math.max(...rects.map(r=>r.bottom));
      return {text:e.textContent,lines:new Set(rects.map(r=>r.top.toFixed(1))).size,margin:Math.min(minX-b.left,b.right-maxX,minY-b.top,b.bottom-maxY),barH:b.height,radius:parseFloat(getComputedStyle(el).borderTopLeftRadius),fillRadius:parseFloat(getComputedStyle(el.querySelector("i")).borderTopRightRadius),font:parseFloat(getComputedStyle(e).fontSize)};
     }));
     if(!baseline&&bar.length){assert(bar[0].lines<=2&&bar[0].margin>=2&&bar[0].radius>=bar[0].barH/2&&bar[0].fillRadius>=bar[0].barH/2&&bar[0].font>=10,JSON.stringify({width,id,bar}));}
     rows.push({id,...r,bar:bar[0]});
     if(width===804&&['nightmare','walker'].includes(id))await p.screenshot({path:out+'/'+(baseline?'before':'after')+'-'+id+'.png'});
    }
  }
  const fixed=rows.filter(r=>r.lines===2);const singles=rows.filter(r=>r.lines===1);
  console.log(width,height,'rows',rows.length,'heights',[...new Set(rows.map(r=>r.height))],'line counts',[...new Set(rows.map(r=>r.lines))],'worst center',Math.max(...rows.map(r=>Math.abs(r.center))),'worst overflow',Math.max(...rows.map(r=>r.overflow)),'figure positions',[...new Set(rows.map(r=>r.figure.join(',')))]);
  fs.writeFileSync(out+'/'+(baseline?'before':'after')+'-'+width+'.json',JSON.stringify(rows,null,2));
  if(!baseline){
   assert.equal(rows.length,23);assert(singles.length>=1);
   assert(rows.every(r=>r.lines<=2&&r.overflow<=.75&&Math.abs(r.center)<=2.5));
   assert(rows.every(r=>Math.abs(r.height-rows[0].height)<.5&&Math.abs(r.top-rows[0].top)<.5&&r.figure.join(',')===rows[0].figure.join(',')));
   assert(fixed.length>=1||width>=1000);
  }
  if(!baseline){
    await p.locator('.ttl-tab[data-k=adv]').click();
    const eq=p.locator('.ttl-row[data-id=novice] .tr-b'),other=p.locator('.ttl-row[data-id=slayer] .tr-b');
    assert.equal((await eq.innerText()).trim(),'卸下');assert.equal((await other.innerText()).trim(),'佩戴');
    for(const button of [eq,other]){
      const shadow=await button.evaluate(n=>getComputedStyle(n).boxShadow);
      assert.equal((shadow.match(/inset/g)||[]).length,2,shadow);
      await button.evaluate(n=>n.classList.add('press'));
      const pressed=await button.evaluate(n=>getComputedStyle(n).boxShadow);
      assert.equal((pressed.match(/inset/g)||[]).length,1,pressed);
      await button.evaluate(n=>n.classList.remove('press'));
    }
    await eq.click();assert.equal((await eq.innerText()).trim(),'佩戴');
    await other.click();assert.equal((await other.innerText()).trim(),'卸下');
    await p.screenshot({path:out+'/buttons-'+width+'.png'});
  }
  assert.deepEqual(errors,[]);await c.close();
 }
}finally{await b.close()}})().catch(e=>{console.error(e);process.exit(1)});
