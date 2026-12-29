import assert from 'node:assert/strict';
import { createServer } from 'node:http';
import { readFile, writeFile } from 'node:fs/promises';
import path from 'node:path';
import { browserSession, sleep } from './browser-session.mjs';

const baseline=process.argv.includes('--baseline'), root=path.resolve('web');
const names={'.html':'text/html','.js':'text/javascript','.mjs':'text/javascript','.css':'text/css','.json':'application/json','.png':'image/png','.webp':'image/webp','.svg':'image/svg+xml','.ttf':'font/ttf','.woff':'font/woff','.woff2':'font/woff2','.wav':'audio/wav','.mp3':'audio/mpeg'};
let omitSheet=null;
const server=createServer(async(req,res)=>{try {
 const pathname=decodeURIComponent(new URL(req.url,'http://localhost').pathname);
 if(omitSheet && pathname==='/assets/heroes/'+omitSheet+'/lobby.webp'){res.writeHead(404);return res.end();}
 const f=path.resolve(root,'.'+(pathname==='/'?'/index.html':pathname));
 if(!f.startsWith(root+path.sep)){res.writeHead(403);return res.end();}
 const data=await readFile(f);res.setHeader('Content-Type',names[path.extname(f)]||'application/octet-stream');res.end(data);
}catch{res.writeHead(404);res.end();}});
await new Promise(resolve=>server.listen(0,'127.0.0.1',resolve));const url='http://127.0.0.1:'+server.address().port;
const session=await browserSession('title-preview-'+(baseline?'before':'after')+'-'+path.basename(process.cwd()));
const heroes=['deepseek','gpt','grok','claude','doubao','glm','qwen'], reports=[];
try {
 const cases=baseline?[['deepseek',804,360,3],['claude',804,360,3]]:heroes.map(id=>[id,804,360,3]).concat([['deepseek',568,320,2],['gpt',844,390,3],['claude',1280,720,1],['deepseek',1920,1080,2],['doubao',804,360,3,true]]);
 for(const [cid,width,height,dpr,posterOnly] of cases) {
   omitSheet=posterOnly?cid:null;
   const seed={name:'Title test',sel:cid,chars:heroes,redeemedChars:{qwen:true},seenUnlock:heroes,tutorialSeen:true,titles:{eq:'novice',own:{novice:1,slayer:1},seen:['novice','slayer']},sound:false,music:false,stats:{runs:1,kills:1000}};
   const source='localStorage.setItem("ai-girls-dungeon-v1",'+JSON.stringify(JSON.stringify(seed))+');window.__titleDraw=[];const orig=CanvasRenderingContext2D.prototype.drawImage;CanvasRenderingContext2D.prototype.drawImage=function(im,...v){if(this.canvas.classList?.contains("tc-cv")){window.__titleDraw.push({src:im.dataset?.atlas||im.src||"canvas",w:im.naturalWidth||im.width,h:im.naturalHeight||im.height,args:v,backing:[this.canvas.width,this.canvas.height],smooth:this.imageSmoothingEnabled});if(window.__titleDraw.length>800)window.__titleDraw.splice(0,200);}return orig.call(this,im,...v)}';
   const p=await session.page(url,{width,height,mobile:width<1000,source});await p.send('Emulation.setDeviceMetricsOverride',{width,height,deviceScaleFactor:dpr,mobile:width<1000});
   await p.wait('!!document.querySelector(".ttl-entry")');await p.evaluate('document.querySelector(".ttl-entry").click()');
   await p.wait('!!document.querySelector(".tc-cv") && window.__titleDraw.length>0');await sleep(baseline?300:1100);
   const report=await p.evaluate('(()=>{const c=document.querySelector(".tc-cv"),b=c.getBoundingClientRect(),plate=document.querySelector(".tc-cap");return {draws:window.__titleDraw.filter(x=>x.src.includes("/assets/lobby/")||x.src.includes("/assets/hero_")||x.src==="canvas").slice(-100),rect:[b.width,b.height],client:[c.clientWidth,c.clientHeight],dpr:window.devicePixelRatio,cap:plate.getBoundingClientRect().height}})()');
   assert.equal(report.dpr,dpr);
   const draws=report.draws;
   if(posterOnly){
    const native=draws.filter(d=>d.src.includes('/assets/hero_'+cid+'.png'));
    assert(native.length>=2 && native.every(d=>d.h===440&&!d.smooth),'fallback must use full 440px original art');
    assert(!draws.some(d=>d.src==='canvas'||d.src.includes('/assets/heroes/')),'fallback used a reduced sprite');
   } else if(!baseline) {
    const native=draws.filter(d=>d.src.includes('/assets/heroes/'+cid+'/lobby.webp'));
    assert(native.length>=2,'no high-resolution lobby art for '+cid);
    assert(native.every(d=>d.w===2048&&d.h===1024&&d.args[2]===256&&d.args[3]===256),'not drawing direct full 256px frame');
    assert(new Set(native.map(d=>d.args[0])).size>=2,'idle frames did not animate');
    assert(native.every(d=>d.backing[0]===Math.round(report.client[0]*dpr)&&d.backing[1]===Math.round(report.client[1]*dpr)&&!d.smooth),'wrong backing DPI/filter');
    assert(native.every(d=>d.args[4]>=-1&&d.args[5]>=-1&&d.args[4]+d.args[6]<=d.backing[0]+1&&d.args[5]+d.args[7]<=d.backing[1]+1),'figure is clipped');
   } else assert(draws.some(d=>d.src==='canvas'&&d.w<=192),'baseline not reproduced');
   const first=draws.at(-1);reports.push({cid,width,height,dpr,src:first.src,w:first.w,h:first.h,args:first.args,backing:first.backing,rect:report.rect,frames:[...new Set(draws.map(d=>d.args[0]))]});
   await p.shot(cid+'-'+width+'x'+height+'-dpr'+dpr+(posterOnly?'-poster':''));
   if(!baseline&&!posterOnly&&cid==='deepseek'&&width===804){
    const beforeResize=report.client;await p.send('Emulation.setDeviceMetricsOverride',{width:667,height:375,deviceScaleFactor:2,mobile:true});await sleep(400);
    const resized=await p.evaluate('(()=>{const c=document.querySelector(".tc-cv");return {backing:[c.width,c.height],client:[c.clientWidth,c.clientHeight],draw:window.__titleDraw.at(-1)}})()');
    assert.notDeepEqual(resized.client,beforeResize);assert.deepEqual(resized.backing,resized.client.map(n=>2*n));assert.equal(resized.draw.args[2],256);
   }
   await p.evaluate('document.querySelector(".ttl-row[data-id=slayer] .tr-b")?.click()');
   const equipped=await p.evaluate('(async()=>((await import("./js/titles.js")).titleState().eq))()');assert.equal(equipped,'slayer');
   await p.evaluate('document.querySelector(".ttl-row[data-id=slayer] .tr-b")?.click()');
   const unequip=await p.evaluate('(async()=>((await import("./js/titles.js")).titleState().eq))()');assert.equal(unequip,null);
   await p.evaluate('document.querySelector(".ttl-tab[data-k=pet]").click()');assert.equal(await p.evaluate('document.querySelector(".ttl-tab.on").dataset.k'),'pet');
   await p.evaluate('document.querySelector(".ttl-x button").click()');assert.equal(await p.evaluate('document.querySelector(".tc-cv")===null'),true);
   const before=await p.evaluate('window.__titleDraw.length');await sleep(150);assert.equal(await p.evaluate('window.__titleDraw.length'),before,'detached preview kept drawing');
   p.ws.close();
 }
 assert.deepEqual(session.errors,[]);
 console.log(JSON.stringify({baseline,cases:reports,out:session.out},null,2));
 await writeFile(path.join(session.out,'report.json'),JSON.stringify(reports,null,2));
} finally {await session.close();server.close();}

