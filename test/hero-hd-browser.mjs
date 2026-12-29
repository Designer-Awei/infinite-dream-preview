import assert from 'node:assert/strict';
import {createServer} from 'node:http';
import path from 'node:path';
import {readFile,writeFile,mkdir} from 'node:fs/promises';
import {createRequire} from 'node:module';
const repo=process.env.HD_REPO || path.resolve(process.cwd()), output=process.env.HD_OUT || path.resolve(repo,'.cache/hero-hd-test'), baseline=process.argv.includes('--baseline');
const require=createRequire(path.join(repo,'.cache/browser-session.mjs'));
let pw;try{pw=require('playwright')}catch{pw=require('./qa/node_modules/playwright')}const {chromium}=pw;
const root=path.join(repo,'web'),mime={'.html':'text/html','.js':'text/javascript','.json':'application/json','.png':'image/png','.css':'text/css','.ttf':'font/ttf','.webp':'image/webp'};
const server=createServer(async(req,res)=>{try{const p=path.resolve(root,'.'+decodeURIComponent(new URL(req.url,'http://localhost').pathname));if(!p.startsWith(root+path.sep))return res.writeHead(403).end();res.setHeader('Content-Type',mime[path.extname(p)]||'application/octet-stream');res.end(await readFile(p));}catch{res.writeHead(404).end();}});
await new Promise(r=>server.listen(0,'127.0.0.1',r));
await mkdir(output,{recursive:true});const browser=await chromium.launch({channel:'chrome',headless:true});
const ids=['deepseek','gpt','grok','claude','doubao','glm','qwen'], errors=[], requests=[];
try{
 const page=await browser.newPage({viewport:{width:804,height:360},deviceScaleFactor:3,isMobile:true,hasTouch:true});
 page.on('pageerror',e=>errors.push(e.message));page.on('request',r=>{if(/(?:girls(_hd)?\.(png|json)|heroes\/[^/]+\/battle\.webp)/.test(r.url()))requests.push(new URL(r.url()).pathname)});
 await page.addInitScript(ids=>localStorage.setItem('ai-girls-dungeon-v1',JSON.stringify({name:'HD QA',sel:'deepseek',chars:ids,redeemedChars:{qwen:true},seenUnlock:ids,tutorialSeen:true,sound:false,music:false,stats:{runs:1},mine:{shovels:{cu:20,ag:20,au:20}}})),ids);
 await page.goto('http://127.0.0.1:'+server.address().port+'/index.html');
 await page.waitForFunction(()=>window.__app&&!document.getElementById('loading'),{timeout:90000});
 const data=await page.evaluate(async(ids)=>{
  const {A}=await import('/js/assets.js');const rows={};
  // World-space anchor and frame dimensions, plus draw-count/memory estimate.
  for(const cid of ids){
   const s=A.girls[cid];rows[cid]={w:s.w,h:s.h,k:s.k,world:[s.w/s.k,s.h/s.k],foot:s.foot/s.k,top:s.top/s.k,clips:Object.fromEntries(Object.entries(s.clips).filter(([n])=>!n.endsWith('L')).map(([n,f])=>[n,f.length])),mirrors:Object.keys(s.clips).filter(n=>n.endsWith('L')),sizeBytes:Object.values(s.clips).flat().reduce((z,c)=>z+c.width*c.height*4,0)};
  }return rows;
 },ids);
 if(!baseline){for(const [id,d] of Object.entries(data)){assert.equal(d.w,192,id);assert.equal(d.h,192);assert.equal(d.k,2);assert.deepEqual(d.world,[96,96]);assert.equal(Object.keys(d.clips).length,9);assert.equal(d.mirrors.length,3)}assert.deepEqual(requests.sort(),ids.map(id=>'/assets/heroes/'+id+'/battle.webp').sort());}
 if(!baseline&&process.env.HD_BASELINE){const before=JSON.parse(await readFile(process.env.HD_BASELINE,'utf8'));for(const [id,d] of Object.entries(data)){assert.deepEqual(d.world,before.data[id].world);assert.equal(d.foot,before.data[id].foot);assert.equal(d.top,before.data[id].top);assert.deepEqual(d.clips,before.data[id].clips)}}
 const results=[];
 for(const cid of ids){
  await page.evaluate(async cid=>{const {makeKit}=await import('/js/save.js');__app.fixedQ=true;__app.begin({mode:'solo',pvp:false,seed:162,players:[{id:1,cid,name:'QA',kit:makeKit(cid)}],myId:1,opt:{map:'grass'}});const g=__app.game;g.enemies.length=0;g.waveDelay=999;__app.me.invuln=999},cid);
  await page.waitForTimeout(250);
  const res=await page.evaluate(async()=>{
   const {me,game}=__app,r=__dbg.renderer, ctx=r.g, draw=ctx.drawImage, traced=[];
   ctx.drawImage=function(img,...arg){if(img instanceof HTMLCanvasElement&&(img.width===96||img.width===192)&&img.width===img.height&&arg.length===8&&arg[6]===96&&arg[7]===96)traced.push({source:img.width,dest:arg.slice(6),pos:arg.slice(4,6)});return draw.call(this,img,...arg)};
   let times=[];
   for(const [x,y] of [[1,0],[0,1],[-1,0],[0,-1]]){__dbg.input.mx=x;__dbg.input.my=y;await new Promise(ok=>setTimeout(ok,130));}
   __dbg.input.mx=0;__dbg.input.my=0;
   await new Promise(ok=>{let last=performance.now(),i=0;function next(t){times.push(t-last);last=t;if(++i<35)requestAnimationFrame(next);else ok()}requestAnimationFrame(next)});
   ctx.drawImage=draw;times.sort((a,b)=>a-b);return {cid:me.cid,samples:traced.length,sources:[...new Set(traced.map(x=>x.source))],dest:[...new Set(traced.map(x=>JSON.stringify(x.dest)))],rafP95:times[Math.floor(times.length*.95)]}
  });
  assert(res.samples>0,'no real hero rendered');if(!baseline)assert.deepEqual(res.sources,[192]);results.push(res);
  await page.waitForTimeout(1900);await page.screenshot({path:path.join(output,cid+'-combat.png')});
  await page.evaluate(()=>__app.toLobby());
 }
 // Actual world scene for each character; real renderer also serves the other game modes.
 for(const cid of ids){
  await page.evaluate(async cid=>{const {makeKit}=await import('/js/save.js');__app.begin({mode:'solo',pvp:false,seed:162,players:[{id:1,cid,name:'QA',kit:makeKit(cid)}],myId:1,opt:{map:'grass',world:true}});__app.me.invuln=999},cid);
  await page.waitForTimeout(300);const res=await page.evaluate(async()=>{const {A}=await import('/js/assets.js');const r=__dbg.renderer,ctx=r.g,old=ctx.drawImage,tr=[];ctx.drawImage=function(im,...a){if(im instanceof HTMLCanvasElement&&(im.width===96||im.width===192)&&im.width===im.height&&a.length===8&&a[6]===96&&a[7]===96)tr.push(im.width);return old.call(this,im,...a)};await new Promise(ok=>setTimeout(ok,400));ctx.drawImage=old;return {world:__app.game.world,cid:__app.me.cid,source:[...new Set(tr)],size:A.girls[__app.me.cid].w}});assert(res.world&&res.source.length);if(!baseline)assert.deepEqual(res.source,[192]);results.push(res);await page.waitForTimeout(1900);await page.screenshot({path:path.join(output,cid+'-world.png')});await page.evaluate(()=>__app.toLobby());
 }
 // Mining draw path explicitly runs selected 192 source via its native downscale cache.
 for(const cid of ids){
  await page.evaluate(async cid=>{const {load,save}=await import('/js/save.js');load().sel=cid;load().mine.shovels.cu=20;save();__app.startDive({shovel:'cu'});},cid);
  await page.waitForTimeout(300);
  const res=await page.evaluate(async()=>{const {A}=await import('/js/assets.js');const d=__app.dive,s=A.girls[d.o.cid];return {mine:true,cid:d.o.cid,source:s.w,worldHeight:32,sideFrames:s.clips.run_e.length}});
  assert.equal(res.cid,cid);if(!baseline)assert.equal(res.source,192);results.push(res);
  await page.screenshot({path:path.join(output,cid+'-mine.png')});
  await page.evaluate(()=>{__app.dive=null;__app.toLobby()});
 }
 assert.deepEqual(errors,[]);
 await writeFile(path.join(output,'report.json'),JSON.stringify({baseline,data,results,requests,errors},null,2));console.log(JSON.stringify({baseline,data,results,requests,errors}));
}finally{await browser.close();server.close()}
