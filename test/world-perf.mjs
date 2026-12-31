// Run on a fixed 2x canvas, with the real frame loop and a deterministic test arena.
import assert from "node:assert/strict";
import { createServer } from "node:http";
import { readFile, writeFile } from "node:fs/promises";
import path from "node:path";
import { browserSession, sleep } from "./browser-session.mjs";

const root=path.resolve(process.argv.includes("--built")?"docs":"web");
const server=createServer(async(req,res)=>{
  const file=path.resolve(root,"."+new URL(req.url,"http://localhost").pathname);
  if(!file.startsWith(root+path.sep))return res.writeHead(404).end();
  try{
    const data=await readFile(file), ext=path.extname(file).slice(1);
    res.setHeader("Content-Type",({html:"text/html",js:"text/javascript",css:"text/css",json:"application/json"})[ext] || "image/"+ext);
    res.end(data);
  }catch{res.writeHead(404).end()}
});
await new Promise(resolve=>server.listen(0,"127.0.0.1",resolve));
const browser=await browserSession("world-perf");
try {
  const p=await browser.page("http://127.0.0.1:"+server.address().port+"/index.html",{
    width:844,height:390,source:'localStorage.clear();localStorage.setItem("ai-girls-dungeon-v1",JSON.stringify({name:"Test",sel:"deepseek",tutorialSeen:true,sound:false,music:false,stats:{runs:1}}))'
  });
  await p.wait("!!window.__app && !document.getElementById('loading')");
  await p.evaluate(`__app.fixedQ=true;__app.begin({mode:'solo',pvp:false,seed:162,players:[{id:1,cid:'deepseek',name:'Test',kit:{}}],myId:1,opt:{map:'grass',world:true}});true`);
  await p.wait("!!__app.game?.map");
  await sleep(3000);
  await p.send("Emulation.setCPUThrottlingRate",{rate:Number(process.env.CPU_RATE || 16)});
  const results=[];
  if(process.argv.includes("--route")){
    // Move the camera through the unedited seeded world, including wet terrain
    // and several chunk boundaries. Use the normal spawners and ground cache.
    const route=await p.evaluate(`(async()=>{
      const {game:g,me}=__app,r=__dbg.renderer,dt=1/60;
      const samples=[],interval=[],draw=r.draw,update=g.update;
      let step=0,start,last,peak=0,grass=0;
      me.invuln=999;
      g.update=function(){
        me.x=32*75+step*7;me.y=32*151+Math.sin(step/35)*140;
        start=performance.now();
        update.call(g,dt);
        peak=Math.max(peak,g.enemies.length);
        if(g.map.t[Math.floor(me.y/32)*g.map.W+Math.floor(me.x/32)]===3)grass++;
      };
      r.draw=function(){
        draw.call(r,g,me,dt);
        if(step++>=45){samples.push(performance.now()-start);interval.push(start-last)}
        last=start;
      };
      await new Promise(resolve=>{function next(){if(step<405)requestAnimationFrame(next);else resolve()}next()});
      const pct=a=>{a.sort((x,y)=>x-y);return [.5,.95,.99,1].map(v=>+a[Math.ceil(a.length*v)-1].toFixed(2))};
      return {peak,grass,ms:pct(samples),interval:pct(interval),over25:interval.filter(v=>v>25).length,n:interval.length};
    })()`);
    console.log(JSON.stringify(route));results.push(route);
  } else for(const [grass,count] of [[0,0],[1,0],[0,80],[1,80]]) {
    const result=await p.evaluate(`(async()=>{
      const {game:g,me}=__app,m=g.map,r=__dbg.renderer;
      const count=${count},grass=${grass}, x=108*32,y=148*32;
      let seed=1;
      Math.random=()=>((seed=Math.imul(seed,1664525)+1013904223>>>0)/4294967296);
      g.enemies=[];g.bullets=[];g.zones=[];g.ws.tick=1e6;g.fx.clearAll();me.invuln=999;
      for(let j=-12;j<=12;j++)for(let i=-24;i<=24;i++){
        const k=(148+j)*m.W+108+i;
        m.t[k]=grass?3:0;m.mud[k]=0;m.biome[k]=0;
      }
      // Force invalidation when switching test layouts, including the ground cache.
      m.brokenWalls=[];m._bw=0;m.groundDirty=true;
      for(let j=136;j<=160;j+=8)for(let i=84;i<=132;i+=8)m.brokenWalls.push(j*m.W+i);
      for(let i=0;i<count;i++){
        let e=g.spawnEnemy(["slime","bat","eyeball","frog"][i%4],x+(i%12-5.5)*45,y+(Math.floor(i/12)-3)*45,i%11===0,0);
        e.hp*=.9;
      }
      const update=g.update,draw=r.draw,samples=[],logic=[],paint=[],interval=[];
      let step=0,last=0,t0,t1;
      g.update=function(){
        me.x=x+Math.sin(step/50)*135;me.y=y+Math.sin(step/25)*42;
        t0=performance.now();update.call(g,1/60);t1=performance.now();
      };
      r.draw=function(){
        const t=performance.now();
        draw.call(r,g,me,1/60);
        const end=performance.now();
        if(step++>=45){
          samples.push(end-t0);logic.push(t1-t0);paint.push(end-t);interval.push(t0-last);
        }
        last=t0;
      };
      await new Promise(resolve=>{function next(){if(step<225)requestAnimationFrame(next);else resolve()}next()});
      g.update=update;r.draw=draw;
      function stats(a){a.sort((x,y)=>x-y);return [.5,.95,.99].map(v=>+a[Math.floor(a.length*v)].toFixed(2))}
      return {grass,count,alive:g.enemies.length,width:r.c.width,ms:stats(samples),update:stats(logic),draw:stats(paint),interval:stats(interval),over25:interval.filter(v=>v>25).length,n:samples.length};
    })()`);
    console.log(JSON.stringify(result));
    assert.equal(result.alive,count);
    results.push(result);
  }
  await writeFile(path.join(browser.out,"results.json"),JSON.stringify(results,null,2));
  assert.deepEqual(browser.errors,[]);
} finally {await browser.close();server.close()}
