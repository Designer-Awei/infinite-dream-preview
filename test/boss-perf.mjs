// CPU_RATE=16 node test/boss-perf.mjs --built [--detail] [--dragon] [--shots]
// --live instead runs a 16 s meteor/spiral fight with adaptive quality and real dt.
// Advance combat and particles in lockstep. Keep the real rAF, HUD and camera
// and lock the 2x canvas so adaptive quality cannot mask a regression.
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
const browser=await browserSession("boss-perf");
try {
  const p=await browser.page("http://127.0.0.1:"+server.address().port+"/index.html",{
    width:844,height:390,source:'localStorage.clear();localStorage.setItem("ai-girls-dungeon-v1",JSON.stringify({name:"Test",sel:"deepseek",tutorialSeen:true,sound:false,music:false,stats:{runs:1}}))'
  });
  await p.wait("!!window.__app && !document.getElementById('loading')");
  const live=process.argv.includes("--live");
  await p.evaluate(`__app.fixedQ=${!live};__app.begin({mode:'solo',pvp:false,seed:162,players:[{id:1,cid:'deepseek',name:'Test',kit:${process.argv.includes('--dragon')?"{tal:{},eq:{},cards:[],pet:{id:'dragon',stage:3}}":'{}'}}],myId:1,opt:{map:'grass',world:true}});true`);
  await p.wait("!!__app.game?.map");
  await sleep(3000);
  await p.send("Emulation.setCPUThrottlingRate",{rate:Number(process.env.CPU_RATE || 16)});
  const results=[],cases=live ? [["boss_core","meteor"]] : [["boss_eye","spiral"],["boss_core","meteor"],["boss_frost",null]];
  for(const [type,attack] of cases){
    const result=await p.evaluate(`(async()=>{
      const {game:g,me}=__app,r=__dbg.renderer,fx=g.fx,type="${type}",attack=${JSON.stringify(attack)};
      const B=g.map.bosses.find(b=>b.type===type);
      let seed=1;
      Math.random=()=>((seed=Math.imul(seed,1664525)+1013904223>>>0)/4294967296);
      g.timers=[];g.enemies=[];g.bullets=[];g.zones=[];g.ws.tick=0;fx.clearAll();me.invuln=999;
      const boss=g.spawnEnemy(type,B.x,B.y,false,0);
      Object.assign(boss,{home:{x:B.x,y:B.y},arena:{x:B.x,y:B.y},worldBoss:B.id+1,aggro:1,cd:0,
        maxHp:100000,hp:28000,forcePick:attack});
      r.follow(g,{x:B.x,y:B.y},0,true);
      const update=g.update,draw=r.draw,animate=fx.update,samples={},restore=[];
      if(${live}){
        __app.qualityHold=0;
        let prev=performance.now(),start=prev,t=0,cast=-3,pick=0,n=0;
        g.update=function(dt){
          const now=performance.now();
          const id=__dbg.renderer.c.width+(g.fx.lite?'lite':'full');
          (samples[id]??=[]).push(now-prev);prev=now;n++;
          me.x=B.x+110*Math.cos(t);me.y=B.y+78*Math.sin(t);
          me.input.atk=true;
          if(boss.cd<=dt && boss.st!=='spiral')boss.forcePick=pick++%2?'spiral':'meteor';
          if(t-cast>3.5){cast=t;me.skillCd=0;me.input.skill=true;me.ult=1;me.input.ult=true}
          update.call(g,dt);t+=dt;
        };
        await new Promise(resolve=>setTimeout(resolve,16000));
        g.update=update;
        const stats=a=>{a.sort((x,y)=>x-y);return [a.length,a.reduce((s,n)=>s+n,0)/a.length,a[Math.floor(a.length*.5)],a[Math.floor(a.length*.95)]].map(v=>+v.toFixed(2))};
        return {n,fps:+(1000*n/(prev-start)).toFixed(1),simulationSeconds:t,attacks:pick,
          countMeanMedianP95:Object.fromEntries(Object.entries(samples).map(([k,v])=>[k,stats(v)]))};
      }
      fx.update=()=>animate.call(fx,1/60);
      let step=0,start,last,peak=0,peakFx=0,peakBoss=0,impact=0,tide=false,shot;
      function record(key,ms){if(step>=12)(samples[key]??=[]).push(ms)}
      for(const [obj,key] of [[fx,'begin'],[r,'drawBullets'],[fx,'drawFront'],[fx,'drawBack'],[g,'updateBullets'],[fx,'update']]){
        const orig=obj[key];restore.push(()=>obj[key]=orig);
        obj[key]=function(...args){const t=performance.now();const v=orig.apply(obj,args);record(key,performance.now()-t);return v};
      }
      if(${process.argv.includes('--detail')}){
        const spawn=fx.spawn;
        restore.push(()=>fx.spawn=spawn);
        fx.spawn=function(...args){
          const f=spawn.apply(fx,args);
          if(f&&!f.profiled){
            const orig=f.draw;f.profiled=true;
            f.draw=function(...args){const t=performance.now();orig.apply(f,args);record(f.id,performance.now()-t)};
          }
          return f;
        };
      }
      g.update=function(){
        me.x=B.x+110*Math.cos(step/55);me.y=B.y+78*Math.sin(step/55);
        me.input.atk=true;
        if(step===45)me.skillCd=0,me.input.skill=true;
        if(step===90)me.ult=1,me.input.ult=true;
        start=performance.now();update.call(g,1/60);
        record('logic',performance.now()-start);
      };
      r.draw=function(){
        const t=performance.now();
        draw.call(r,g,me,1/60);
        const end=performance.now();
        record('paint',end-t);record('work',end-start);record('interval',start-last);
        peak=Math.max(peak,g.bullets.filter(b=>b.side==='e').length);
        peakBoss=Math.max(peakBoss,g.enemies.filter(b=>b.boss).length);
        peakFx=Math.max(peakFx,fx.list.length);
        impact=Math.max(impact,fx.list.filter(f=>f.id==='explosions/small-explosion').length);
        if(g.zones.some(z=>z.kind==='tide'))tide=true;
        if(${process.argv.includes('--shots')} && step===(attack==='meteor'?68:148))shot=r.c.toDataURL();
        last=start;step++;
      };
      await new Promise(resolve=>{function next(){if(step<192)requestAnimationFrame(next);else resolve()}next()});
      g.update=update;r.draw=draw;restore.forEach(fn=>fn());fx.update=animate;
      const stats=a=>{a.sort((x,y)=>x-y);return [a.reduce((s,n)=>s+n,0)/a.length,a[Math.floor(a.length*.5)],a[Math.floor(a.length*.95)]].map(v=>+v.toFixed(2))};
      return {type,attack,peak,peakFx,peakBoss,impact,tide,shot,pet:me.pet?.id,over50:samples.interval.filter(v=>v>50).length,width:r.c.width,over25:samples.interval.filter(v=>v>25).length,n:samples.interval.length,
        meanMedianP95:Object.fromEntries(Object.entries(samples).map(([k,v])=>[k,stats(v)]))};
    })()`);
    if(result.shot){
      await writeFile(path.join(browser.out,type+".png"),Buffer.from(result.shot.split(",")[1],"base64"));
      delete result.shot;
    }
    console.log(JSON.stringify(result));
    if(live){assert.ok(result.attacks>=2);results.push(result);continue}
    assert.ok(result.tide && result.n===180 && result.width===1560);
    if(process.argv.includes("--dragon"))assert.equal(result.pet,"dragon");
    if(type==="boss_frost")assert.equal(result.peakBoss,2);
    if(type==="boss_core")assert.ok(result.impact>=5);
    assert.ok(result.peakBoss>=1 && result.peakFx>0);
    if(type==="boss_eye")assert.ok(result.peak>100);
    results.push(result);
  }
  if(!live){
    // Force the real adaptive transition while a warning is active.
    await p.send("Emulation.setCPUThrottlingRate",{rate:1});
    const retained=await p.evaluate(`(async()=>{
      const app=__app, game=app.game, fx=game.fx, r=__dbg.renderer;
      const warning=fx.spawn("arcane/rune-circle",app.me.x,app.me.y,{life:1});
      app.fixedQ=false;app.qualityHold=0;app.slowT=.85;app.ft=40;
      await new Promise(requestAnimationFrame);
      return !!warning && fx===game.fx && fx.list.includes(warning) && r===__dbg.renderer && r.c.width===780;
    })()`);
    assert.ok(retained,"warning and renderer survive a 2x to 1x quality change");
    await p.evaluate(`(()=>{
      const app=__app,g=app.game;
      g.enemies=[];g.bullets=[];g.zones=[];g.timers=[];g.ws.tick=1e6;g.fx.clearAll();
      app.ft=16;app.slowT=0;
      return true;
    })()`);
    await p.wait("__dbg.renderer.c.width===1560 && !__app.game.fx.lite");
  }
  await writeFile(path.join(browser.out,"results.json"),JSON.stringify(results,null,2));
  assert.deepEqual(browser.errors,[]);
} finally {await browser.close();server.close()}
