// Run from the preview root. Uses the existing isolated Chrome test profile.
import assert from "node:assert/strict";
import { createServer } from "node:http";
import { readFile, writeFile } from "node:fs/promises";
import path from "node:path";
import { browserSession, sleep } from "./browser-session.mjs";

const built = process.argv.includes("--built"), root = path.resolve(built ? "docs" : "web");
const types = { ".html":"text/html", ".js":"text/javascript", ".css":"text/css", ".json":"application/json", ".png":"image/png", ".webp":"image/webp", ".svg":"image/svg+xml" };
const server = createServer(async (req, res) => {
  try {
    const file = path.resolve(root, "." + decodeURIComponent(new URL(req.url, "http://localhost").pathname));
    if (!file.startsWith(root + path.sep)) throw Error();
    const body = await readFile(file);
    res.setHeader("Content-Type", types[path.extname(file)] || "application/octet-stream");
    res.end(body);
  } catch { res.writeHead(404).end(); }
});
await new Promise(resolve => server.listen(0, "127.0.0.1", resolve));
const browser = await browserSession("grass-" + (built ? "built" : "src"));
try {
  const p = await browser.page("http://127.0.0.1:" + server.address().port + "/index.html", {
    width: 960, height: 540, mobile: false,
    source: 'localStorage.clear(); localStorage.setItem("ai-girls-dungeon-v1", JSON.stringify({name:"Grass",sel:"deepseek",tutorialSeen:true,sound:false,music:false,stats:{runs:1}}))'
  });
  await p.wait("!!window.__app && !document.getElementById('loading')");
  await p.send("Input.dispatchKeyEvent", {type:"keyDown", code:"KeyD", key:"d"});
  await p.send("Input.dispatchKeyEvent", {type:"keyUp", code:"KeyD", key:"d"});
  if (!built) {
    const sheet = await p.evaluate(`(async () => {
      const M = await import("./js/map.js"), {HOME_TH} = await import("./js/world.js");
      const {drawGrassRow,GrassMotion}=await import("./js/foliage.js");
      const probe=document.createElement("canvas");
      probe.width=40; probe.height=46;
      const brush=probe.getContext("2d"), sprite=M.bushSprite(0,2,15);
      const row={x:0,y:0,index:0,cells:[sprite]};
      const opacity=(dx,dy=0)=>{
        const motion=new GrassMotion({W:1,H:1,t:[M.BUSH]});
        motion.advance({x:16+dx,y:16+dy},0,false);
        brush.clearRect(0,0,40,46);
        brush.save(); brush.translate(4,12);
        drawGrassRow(brush,row,motion);
        if(brush.globalAlpha!==1) throw Error("leaked alpha");
        brush.restore();
        return brush.getImageData(20,23,1,1).data[3];
      };
      for(const [d,alpha] of [[0,.18],[32,.18],[48,.25],[64,.4],[80,.7],[96,1],[128,1]]){
        if(Math.abs(opacity(d)-alpha*255)>1 || opacity(-d)!==opacity(0,d)) throw Error("distance opacity "+d);
      }
      if(opacity(48,64)!==opacity(80)) throw Error("non-radial cell weight");
      const faded=opacity(70);
      const pixels=brush.getImageData(0,0,40,46).data;
      for(const x of [8,32]) if(pixels[(23*40+x)*4+3]!==faded) throw Error("partial cutout");
      // Cache a strip, approach, step just outside the radius, then recover.
      const wide={x:0,y:0,index:0,cells:Array(4).fill(sprite)};
      const m={W:4,H:1,t:Array(4).fill(M.BUSH)}, motion=new GrassMotion(m), viewer={x:-81,y:16};
      motion.advance(viewer,0,false);
      const stripOpacity=()=>{
        brush.clearRect(0,0,40,46);
        brush.save();brush.translate(4,12);drawGrassRow(brush,wide,motion);brush.restore();
        return brush.getImageData(20,23,1,1).data[3];
      };
      if(stripOpacity()!==255 || !wide.image) throw Error("missing strip cache");
      viewer.x=0;
      motion.advance(viewer,.05,true);
      const approaching=stripOpacity();
      if(approaching>=255 || approaching<=50) throw Error("abrupt entry");
      viewer.x=-81;
      motion.advance(viewer,.05,true);
      const leaving=stripOpacity();
      if(leaving<=approaching || leaving===255) throw Error("strip cut recovery short");
      for(let k=0;k<7;k++) motion.advance(viewer,.05,false);
      if(stripOpacity()!==255 || motion.cells.size) throw Error("strip did not settle");
      // Adjacent pools, islands, diagonal contacts, straight and concave shores.
      const {paintDetails}=await import("./js/terrain.js");
      // Suppress open-ground scatter, then test coverage including lily pads.
      const grid={W:3,H:3,t:new Uint8Array(9),mud:new Uint8Array(9),road:new Uint8Array(9).fill(2)};
      probe.width=probe.height=96;
      for(let bits=0;bits<512;bits++){
        for(let j=0;j<9;j++) grid.t[j]=bits>>j&1 ? M.WATER : M.F;
        brush.clearRect(0,0,96,96);
        paintDetails(brush,grid,()=>M.THEMES[0],0,0,3,3,M.THEMES[0]);
        const pixels=brush.getImageData(0,0,96,96).data;
        for(let j=0;j<9;j++) {
          const at=((16+32*Math.floor(j/3))*96+16+32*(j%3))*4;
          if((pixels[at+3]===255)!==Boolean(bits>>j&1)) throw Error("water mask "+bits+" tile "+j);
        }
      }
      const trial={W:3,H:3,t:new Uint8Array(9)};
      for (let mask=0;mask<16;mask++) {
        [3,5,1,7].forEach((i,k)=>trial.t[i]=mask & (1<<k) ? M.BUSH : M.F);
        if (M.bushMask(trial,1,1)!==mask) throw Error("incorrect adjacency");
        const sprite=M.bushSprite(0,1,mask);
        if (sprite!==M.bushSprite(0,1,mask) || sprite.width!==80 || sprite.height!==92) throw Error("sprite cache or bounds");
      }
      trial.t.fill(M.BUSH);
      if (M.bushMask(trial,0,1)!==14 || M.bushMask(trial,2,1)!==13) throw Error("row wrap");
      const c = document.createElement("canvas"); c.width=1024; c.height=768;
      const g = c.getContext("2d"); g.imageSmoothingEnabled=false; g.scale(2,2);
      for (let theme=0; theme<8; theme++) {
        const biome = theme===7 ? HOME_TH : theme;
        const m=M.generateRoom("combat",42,biome), {W}=m;
        m.t.fill(0); m.mud.fill(0); m.spikes=[]; m.decals=[];
        g.save(); g.translate(theme%2*256,Math.floor(theme/2)*96);
        g.drawImage(M.renderGround(m),0,0,256,96,0,0,256,96);
        const cells=[[0,1],[1,1],[2,1],[2,2],[3,1],[3,2],[4,2],[6,1]];
        for (const [x,y] of cells) m.t[y*W+x]=M.BUSH;
        for (let y=1;y<=2;y++) for(let x=0;x<8;x++) if(m.t[y*W+x]===M.BUSH)
          g.drawImage(M.bushSprite(biome,(x*7+y*13)%5,M.bushMask(m,x,y)),x*32-4,y*32-12,40,46);
        g.restore();
      }
      return c.toDataURL();
    })()`);
    await writeFile(path.join(browser.out,"themes.png"),Buffer.from(sheet.split(",")[1],"base64"));
  }
  for (const world of [false,true]) {
    await p.evaluate(`__app.begin({mode:'solo',pvp:false,seed:162,players:[{id:1,cid:'deepseek',name:'Grass',kit:{}}],myId:1,opt:{map:'grass',world:${world}}});true`);
    await p.wait("!!__app.game?.map");
    await sleep(2600);
    const count = await p.evaluate(`(() => {
      const {game,me}=__app, m=game.map;
      const tiles=Array.from(m.t.keys()).filter(i=>m.t[i]===3 && (!m.world || m.biome[i]===0));
      const score=i=>[1,-1,m.W,-m.W,2,-2].filter(j=>m.t[i+j]===3).length;
      const i=tiles.sort((a,b)=>score(b)-score(a))[0];
      me.x=(i%m.W+.5)*32; me.y=(Math.floor(i/m.W)+.5)*32;
      __dbg.renderer.follow(game,me,0,true);
      return tiles.length;
    })()`);
    assert.ok(count>0);
    await sleep(350);
    assert.ok(await p.evaluate("document.querySelector('.s-dash .ico').naturalWidth>0"));
    await p.shot(world ? "world" : "room");
    if(world){
      const scenes=await p.evaluate(`(() => {
        const {game,me}=__app,m=game.map,r=__dbg.renderer,W=m.W;
        const spots=[null,null,null],best=[-1,-1,-1];
        for(let y=7;y<m.H-7;y++)for(let x=11;x<W-11;x++){
          const i=y*W+x;
          if(m.biome[i]!==0 || m.t[i]!==3 || !m.reach[i])continue;
          let grass=0,river=0,path=0,near=0,cross=0;
          for(let v=-5;v<=5;v++)for(let u=-9;u<=9;u++){
            const j=i+v*W+u;
            if(m.t[j]===3){grass++;if(Math.abs(u)<=3&&Math.abs(v)<=3) near++}
            if(m.land[j] && m.t[j]===2) river++;
            if(m.road[j]===1) path++;
            if(m.t[j]===3)for(const d of [1,m.W]){
              let k=j+d;
              while(m.road[k]===1)k+=d;
              if(k!==j+d && m.t[k]===3)cross++;
            }
          }
          const scores=[near*5+grass,Math.min(river,24)*4+grass+near,cross*100+Math.min(path,35)*3+grass+near];
          for(let j=0;j<3;j++)if(scores[j]>best[j]){spots[j]=i;best[j]=scores[j]}
        }
        const old=[me.x,me.y,me.target];
        me.target=null;
        const images=spots.map(i=>{
          me.x=(i%W+.5)*32;me.y=(Math.floor(i/W)+.5)*32;
          r.follow(game,me,0,true);r.draw(game,me,0);
          return r.c.toDataURL();
        });
        [me.x,me.y,me.target]=old;
        r.follow(game,me,0,true);
        return images;
      })()`);
      for(const [i,key] of ["dense","river","path"].entries())
        await writeFile(path.join(browser.out,key+".png"),Buffer.from(scenes[i].split(",")[1],"base64"));
    }
    const burned = await p.evaluate(`(() => {
      const {game,me}=__app, m=game.map;
      const i=Math.floor(me.y/32)*m.W+Math.floor(me.x/32);
      if (m.t[i]!==3) return false;
      game.burnBush(i,me);
      if (m.t[i]!==3) return false;
      game.burnBush(i,{mounted:true,pet:{id:"dragon",stage:3}});
      return m.t[i]===0 && m.burnedBushes.includes(i);
    })()`);
    assert.ok(burned);
    await sleep(150);
    await p.evaluate("__app.me.x-=110;__app.me.y+=54;true");
    await sleep(300);
    await p.shot(world ? "world-burn" : "room-burn");
    console.log({world, count});
    if (world && !built) {
      const total=await p.evaluate(`(async()=>{
        const W=await import('./js/world.js'), m=__app.game.map;
        const c=document.createElement('canvas');c.width=c.height=512;
        const g=c.getContext('2d');
        for(let y=0;y<m.H;y+=W.CHUNK)for(let x=0;x<m.W;x+=W.CHUNK)
          W.drawWorldGround(g,m,x*32,y*32);
        return W.worldTileCount();
      })()`);
      assert.equal(total,24);
    }
    if (!world) {
      // Hold the camera steady on a controlled stretch of shoreline for visual review.
      const shots=await p.evaluate(`(() => {
        const {game,me}=__app,m=game.map,r=__dbg.renderer;
        const rect=(x,y,w,h,v)=>{for(let j=y;j<y+h;j++) for(let k=x;k<x+w;k++)m.t[j*m.W+k]=v};
        m.t.fill(0);m.mud.fill(0);m.spikes=[];m.crates={};m.burnedBushes=[];
        game.enemies=[];game.bullets=[];game.floaters=[];game.zones=[];game.pickups=[];
        me.target=null;me.x=15.5*32;me.y=9.5*32;me.moving=false;
        rect(6,5,5,2,2);rect(7,6,3,2,2);rect(19,10,4,3,2);rect(18,11,2,1,2);
        rect(5,10,4,3,3);rect(9,11,1,2,3);rect(12,8,6,3,3);
        rect(19,5,4,2,3);rect(21,6,2,2,3);rect(10,12,1,1,5);
        rect(12,6,3,1,1);rect(12,7,1,1,1);rect(19,8,2,1,4);
        rect(14,13,4,1,1);rect(17,12,1,1,1);rect(6,9,2,1,4);
        r.follow(game,me,0,true);
        const snap=()=>{m.groundDirty=true;r.draw(game,me,0);return r.c.toDataURL()};
        me.x+=124;me.y-=60;
        const far=snap();
        me.x-=124;me.y+=60;
        const near=snap();
        // Probe a whole hero sprite on its own layer. Health and name are drawn separately.
        const probe=document.createElement("canvas");probe.width=probe.height=144;
        const ctx=probe.getContext("2d");
        me.invuln=me.hurtT=0;
        function peakAlpha(actor){
          ctx.resetTransform();ctx.clearRect(0,0,144,144);
          ctx.translate(72-actor.x,96-actor.y);
          r.drawHero(ctx,actor,me,game);
          let peak=0;
          const rgba=ctx.getImageData(0,0,144,86).data; // Above the foot shadow.
          for(let k=3;k<rgba.length;k+=4)peak=Math.max(peak,rgba[k]);
          return peak;
        }
        const hidden=peakAlpha(me);
        if(hidden<110 || hidden>135) throw Error("hero opacity "+hidden);
        if(peakAlpha({...me,pvpEnemy:true})!==0) throw Error("hidden opponent visible");
        // Step across the right edge. The hero and the cache must both keep
        // their intermediate state across a paused redraw and a reversal.
        const origin=me.x;
        me.x=18*32+1;
        r.draw(game,me,.04);
        const mid=peakAlpha(me);
        if(!(mid>hidden && mid<255)) throw Error("abrupt hero exit "+mid);
        r.draw(game,me,0);
        if(peakAlpha(me)!==mid) throw Error("pause changed hero opacity");
        me.x-=2;
        r.draw(game,me,.02);
        const back=peakAlpha(me);
        if(!(back>hidden && back<mid)) throw Error("abrupt reversal "+back);
        me.x=origin;
        r.draw(game,me,.04);
        if(peakAlpha(me)!==hidden) throw Error("hero did not settle");
        for(let j=8;j<=10;j++)for(let k=14;k<=16;k++)game.burnBush(j*m.W+k,{mounted:true,pet:{id:"dragon",stage:3}});
        r.fx.clearAll();
        me.x+=124;me.y-=60;
        return [far,near,snap()];
      })()`);
      for (const [i,name] of ["shore","inside","cleared"].entries()) {
        await writeFile(path.join(browser.out,name+".png"),Buffer.from(shots[i].split(",")[1],"base64"));
      }
    }
  }
  assert.deepEqual(browser.errors, []);
} finally { await browser.close(); server.close(); }
