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
      const trial={W:3,H:3,t:new Uint8Array(9)};
      for (let mask=0;mask<16;mask++) {
        [3,5,1,7].forEach((i,k)=>trial.t[i]=mask & (1<<k) ? M.BUSH : M.F);
        if (M.bushMask(trial,1,1)!==mask) throw Error("incorrect adjacency");
        const sprite=M.bushSprite(0,1,mask);
        if (sprite!==M.bushSprite(0,1,mask) || sprite.width!==40 || sprite.height!==46) throw Error("sprite cache or bounds");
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
          g.drawImage(M.bushSprite(biome,(x*7+y*13)%5,M.bushMask(m,x,y)),x*32-4,y*32-12);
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
    console.log({world, count});
  }
  assert.deepEqual(browser.errors, []);
} finally { await browser.close(); server.close(); }
