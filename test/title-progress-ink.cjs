// Actual painted white Cubic glyph pixels, not just its CSS line box.
const {chromium}=require(process.env.PLAYWRIGHT_MODULE||'../.cache/qa/node_modules/playwright');
const assert=require('node:assert/strict'),fs=require('node:fs');
const url=process.env.PREVIEW_URL||'http://127.0.0.1:9041/',out=process.env.QA_OUT||'.cache/qa/title-progress-ink';
assert(['localhost','127.0.0.1'].includes(new URL(url).hostname));fs.mkdirSync(out,{recursive:true});
(async()=>{const b=await chromium.launch({channel:'chrome',args:['--mute-audio']});try{
 const results=[];
 for(const [width,height] of [[480,320],[568,320],[667,375],[804,360],[932,430],[1280,720]]){
  const c=await b.newContext({viewport:{width,height},deviceScaleFactor:3,isMobile:width<1000,hasTouch:width<1000});const p=await c.newPage(),errors=[];p.on('pageerror',e=>errors.push(e.message));
  await p.addInitScript(()=>localStorage.setItem('ai-girls-dungeon-v1',JSON.stringify({name:'QA',sel:'glm',chars:['deepseek','gpt','glm'],seenUnlock:['glm'],tutorialSeen:true,titles:{eq:'slayer',own:{novice:1,slayer:1},seen:['novice','slayer']},sound:false,music:false,stats:{runs:1,kills:1000,bossKills:11,reactions:1318}})));
  await p.goto(url);await p.waitForSelector('.ttl-entry',{timeout:60000});await p.evaluate(()=>document.fonts.ready);await p.locator('.ttl-entry').click();
  for(const [tab,ids] of [['adv',['boss_hunter','reactor','eternal']],['world',['world_frontier']]]){
   await p.locator('.ttl-tab[data-k='+tab+']').click();
   for(const id of ids){const bar=p.locator('.ttl-row[data-id='+id+'] .tr-bar'),em=bar.locator('em');await bar.scrollIntoViewIfNeeded();
    const capture=async(label)=>{const png=await bar.screenshot({path:`${out}/${width}-${id}-${label}.png`,animations:'disabled'});return p.evaluate(async(data)=>{const im=await createImageBitmap(await(await fetch('data:image/png;base64,'+data)).blob()),cv=document.createElement('canvas');cv.width=im.width;cv.height=im.height;const g=cv.getContext('2d');g.drawImage(im,0,0);const a=g.getImageData(0,0,cv.width,cv.height).data;let lo=cv.height,hi=-1,n=0;for(let y=0;y<cv.height;y++){let count=0;for(let x=0;x<cv.width;x++){const j=(y*cv.width+x)*4;if(Math.min(a[j],a[j+1],a[j+2])>=228&&Math.max(a[j],a[j+1],a[j+2])-Math.min(a[j],a[j+1],a[j+2])<=10)count++;}if(count>=4){lo=Math.min(lo,y);hi=y;n+=count}}if(hi<0)throw Error('no visible glyphs');return{height:cv.height,lo,hi,n,center:((lo+hi+1)/2-cv.height/2)/devicePixelRatio,top:lo/devicePixelRatio,bottom:(cv.height-1-hi)/devicePixelRatio};},png.toString('base64'))};
    // Recreate the original all-zero positioning without changing other CSS.
    await em.evaluate(n=>{n.style.inset='0'});const before=await capture('before');await em.evaluate(n=>n.style.removeProperty('inset'));const after=await capture('after');
    const row={width,id,before,after};results.push(row);console.log(JSON.stringify(row));
    assert(after.height===before.height,'bar changed');assert(Math.abs(after.center)<=1.35,JSON.stringify(row));assert(after.bottom>=2&&after.top>=2,JSON.stringify(row));assert(Math.abs(after.n-before.n)/before.n<.08,'ink clipped '+JSON.stringify(row));
   }
  }
  if(width===804){await p.locator('.ttl-tab[data-k=adv]').click();await p.screenshot({path:out+'/804-after-full.png'});}
  assert.deepEqual(errors,[]);await c.close();
 }
 fs.writeFileSync(out+'/report.json',JSON.stringify(results,null,2));console.log('PASS',results.length,'actual glyph bounding boxes');
}finally{await b.close()}})().catch(e=>{console.error(e);process.exit(1)});
