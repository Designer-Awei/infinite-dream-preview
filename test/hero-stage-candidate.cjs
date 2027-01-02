const fs=require('fs'),path=require('path'),http=require('http'),assert=require('node:assert/strict');
const {chromium}=require(process.env.PLAYWRIGHT_MODULE||'../.cache/qa/node_modules/playwright');
const root=path.resolve(__dirname,'../web'),out=process.env.QA_OUT||path.resolve(__dirname,'../.cache/qa/companion-islands');
fs.mkdirSync(out,{recursive:true});
const views=[[804,360],[480,320],[640,360],[1024,683]];
const ids=['deepseek','gpt','glm','grok','claude','doubao','qwen'];
(async()=>{
 const server=http.createServer((r,s)=>{let f=path.join(root,decodeURIComponent(r.url.split('?')[0]));if(fs.existsSync(f)&&fs.statSync(f).isDirectory())f=path.join(f,'index.html');if(!fs.existsSync(f)){s.writeHead(404);return s.end()}s.setHeader('Content-Type',({'.js':'text/javascript','.mjs':'text/javascript','.css':'text/css','.html':'text/html','.png':'image/png','.woff':'font/woff','.ttf':'font/ttf','.json':'application/json','.webp':'image/webp'})[path.extname(f)]||'application/octet-stream');fs.createReadStream(f).pipe(s)});
 await new Promise(r=>server.listen(0,'127.0.0.1',r));
 const b=await chromium.launch({channel:'chrome',args:['--mute-audio']});
 try{for(const [width,height] of views){
  const c=await b.newContext({viewport:{width,height},deviceScaleFactor:width>=1024?2:3,isMobile:true,hasTouch:true});const p=await c.newPage(),err=[];p.on('pageerror',e=>err.push(e.message));
  await p.addInitScript(({ids,egg})=>{Object.defineProperty(Element.prototype,'requestFullscreen',{value:undefined});localStorage.setItem('ai-girls-dungeon-v1',JSON.stringify({name:'玩家0088',sel:'glm',chars:ids.filter(id=>id!=='qwen'),seenUnlock:ids,tutorialSeen:true,stats:{runs:1},music:false,sound:false,tokens:4097,pets:egg?{eggs:{base:1}}:{list:[{uid:'qa-fox',id:'fox',stage:3,q:4,xp:1200,skin:'gold',traits:[['dmg',4],['rate',2]]}],equipped:'qa-fox'},story:{v:1,high:30,legacy:false,history:{},keep:[],pool:[],shovels:{},notices:[],tips:{pull:true},paid:{},credit:[],warehouse:true,hatched:true,compensation:[],chest:{at:Date.now(),stored:43200000,rare:0,gems:360000000000,stars:43200000000,loot:{base:1},rolls:4}}}));},{ids,egg:width===480});
  await p.goto('http://127.0.0.1:'+server.address().port);await p.waitForSelector('.dream-chest');await p.evaluate(()=>document.fonts.ready);await p.waitForTimeout(3000);
  for(let i=0;i<8;i++){const dismiss=p.locator('.ttl-new').getByRole('button',{name:'好的',exact:true});if(!await dismiss.isVisible())break;await dismiss.click();await p.waitForTimeout(300)}
  assert.equal(await p.locator('.modal').count(),0,'unexpected modal covers lobby');
  await (await c.newCDPSession(p)).send('Emulation.setCPUThrottlingRate',{rate:16});
  console.log("GEOMETRY",width,height,await p.evaluate(()=>{const r=s=>{const e=document.querySelector(s),r=e.getBoundingClientRect();return [r.x,r.y,r.width,r.height,getComputedStyle(e).bottom]};return {panel:r('.lb-info'),roster:r('.lb-roster'),hero:r('.lb-hero'),canvas:r('.lb-anim'),island:r('.lb-island'),pet:r('.lb-pet'),gift:r('.lb-welfare'),chest:r('.dream-chest'),stage:r('.lb-center'),right:r('.lb-right')};}));
  const result=await p.evaluate(()=>{const q=s=>document.querySelector(s),r=s=>q(s).getBoundingClientRect(),pet=r('.lb-pet'),tile=r('.lb-tile.t-gacha'),pg=getComputedStyle(q('.lb-pet'),'::before'),cg=r('.dream-chest .lb-companion-ground'),right=r('.lb-right'),hero=r('.lb-hero'),stage=r('.lb-center'),island=r('.lb-island'),glow=r('.lb-glow'),rays=getComputedStyle(q('.lobby.lb'),'::before'),panel=r('.lb-info');const center=a=>a.left+a.width/2,petBottom=pet.top+parseFloat(pg.top)+parseFloat(pg.height),rayAxis=parseFloat(rays.left)+parseFloat(rays.width)/2;
  return {petBottom,tileBottom:tile.bottom+5,petTop:pet.top,chestBottom:cg.bottom,safeBottom:right.bottom,petCenter:center(pet),chestCenter:center(r('.dream-chest')),stage:center(stage),hero:center(hero),island:center(island),rayAxis,glow:center(glow),heroGap:hero.left-panel.right,petGap:pet.left-hero.right,asset:pg.backgroundImage,chestAsset:getComputedStyle(q('.lb-companion-ground')).backgroundImage};});
  assert(Math.abs(result.petBottom-result.tileBottom)<2,JSON.stringify(result));assert(result.chestBottom<=result.safeBottom+.5,JSON.stringify(result));assert(Math.abs(result.petCenter-result.chestCenter)<1,JSON.stringify(result));for(const v of ['hero','island','rayAxis','glow'])assert(Math.abs(result.stage-result[v])<1,JSON.stringify(result));assert(result.asset.includes('lobby-companion-island.png')&&result.chestAsset.includes('lobby-companion-island.png'));
  // Verify the actual native canvas pixels: no transparent crescent or loose soil flecks.
  const seam=await p.evaluate(async()=>{const {islandRockDepth}=await import("/js/islandrock.mjs");const c=document.querySelector('.lb-island canvas'),g=c.getContext('2d'),data=g.getImageData(0,0,c.width,c.height).data,alpha=(x,y)=>data[(y*c.width+x)*4+3];let gaps=0,strays=0;
   for(let x=-92;x<=92;x++){const curve=Math.sqrt(Math.max(0,1-(x/92)**2)),front=26+Math.floor(curve*26),bottom=front+islandRockDepth(x/92,32);for(let y=26;y<=bottom;y++)if(!alpha(110+x,y))gaps++;
    for(let y=Math.max(bottom+1,54);y<c.height;y++)if(alpha(110+x,y))strays++;}
   return {native:[c.width,c.height],gaps,strays};});
  assert.deepEqual(seam,{native:[220,92],gaps:0,strays:0},JSON.stringify(seam));
  assert.equal(await p.locator('.fs-btn').count(),0,'APK-style screenshot contains fullscreen button');

  const metrics=await p.evaluate(()=>{const q=s=>document.querySelector(s),cv=q('.lb-anim'),r=cv.getBoundingClientRect(),ctx=cv.getContext('2d'),data=ctx.getImageData(0,0,256,256).data;let l=256,t=256,b=0,ri=0;for(let y=0;y<256;y++)for(let x=0;x<256;x++)if(data[(y*256+x)*4+3]){l=Math.min(l,x);t=Math.min(t,y);b=Math.max(b,y+1);ri=Math.max(ri,x+1)}const island=q('.lb-island').getBoundingClientRect(),panel=q('.lb-info').getBoundingClientRect(),pet=q('.lb-pet').getBoundingClientRect(),gift=q('.lb-welfare').getBoundingClientRect();let foot=r.y+r.height*b/256;return {r:[r.x,r.y,r.width,r.height],visible:[r.x+r.width*l/256,r.y+r.height*t/256,r.x+r.width*ri/256,foot],grass:[island.y+island.height*26/92,island.y+island.height*47/92],panel:panel.right,pet:pet.left,gift:gift.left,selected:q('.rcard.sel')?.dataset.cid};});
  assert(metrics.visible[2]>metrics.visible[0]&&metrics.selected==='glm',JSON.stringify(metrics));
  if(width/height<=1.8){assert(metrics.visible[0]>=metrics.panel+1&&metrics.visible[2]<=metrics.gift+5,JSON.stringify(metrics));assert(metrics.visible[3]>=metrics.grass[0]-2&&metrics.visible[3]<=metrics.grass[1]+1,JSON.stringify(metrics));}
  console.log("new stage",width,height,JSON.stringify(metrics));

  const verifyLabel=async (name,title,id,locked)=>{
    assert(!await p.locator('.lb-name').isVisible(),'duplicate island title must stay hidden');
    assert(await p.locator('.li-name').isVisible());assert.equal(await p.locator('.li-name').textContent(),name);
    assert(await p.locator('.li-title > span:first-child').isVisible());assert.equal(await p.locator('.li-title > span:first-child').textContent(),'「'+title+'」');
    assert.equal(await p.locator('.rcard.sel').getAttribute('data-cid'),id);
    assert.equal(await p.locator('.lb-hero').evaluate(e=>e.classList.contains('dark')),locked);
  };
  await verifyLabel('吉拉姆','玄墨学者','glm',false);
  await p.screenshot({path:out+'/'+width+'x'+height+'-approved.png'});
  const locked=p.locator('.rcard.locked[data-cid="qwen"]');assert.equal(await locked.count(),1);
  await locked.evaluate(e=>e.click());await p.waitForFunction(()=>document.querySelector('.li-name')?.textContent.includes('九千问'),{},{timeout:30000});
  await p.waitForTimeout(1800);await verifyLabel('九千问','开源大师','qwen',true);
  const qwen=await p.evaluate(()=>{const q=s=>document.querySelector(s),cv=q('.lb-anim'),r=cv.getBoundingClientRect(),island=q('.lb-island').getBoundingClientRect(),data=cv.getContext('2d').getImageData(0,0,256,256).data;let bottom=0;for(let y=0;y<256;y++)for(let x=0;x<256;x++)if(data[(y*256+x)*4+3])bottom=y+1;return {native:[cv.width,cv.height],foot:r.y+r.height*bottom/256,grass:[island.y+island.height*26/92,island.y+island.height*47/92]}});
  assert.deepEqual(qwen.native,[256,256]);if(width/height<=1.8)assert(qwen.foot>=qwen.grass[0]-2&&qwen.foot<=qwen.grass[1]+1,JSON.stringify(qwen));
  await p.screenshot({path:out+'/'+width+'x'+height+'-locked.png'});
assert.deepEqual(err,[]);console.log('PASS',width,height,JSON.stringify(result));await c.close();
 }}finally{await b.close();server.close()}
})().catch(e=>{console.error(e);process.exitCode=1});
