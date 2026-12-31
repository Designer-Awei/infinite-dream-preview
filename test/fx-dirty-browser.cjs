// Real Chromium Canvas pixels with baseline and candidate modules from the
// same origin. FX reference is an exact old checkout, not a model.
const {chromium}=require(process.env.PLAYWRIGHT_MODULE||'../.cache/qa/node_modules/playwright'),fs=require('node:fs'),path=require('node:path'),http=require('node:http'),assert=require('node:assert/strict');
const roots={base:path.resolve(process.env.BASELINE_ROOT||'.cache/round-combat-baseline/web'),next:path.resolve(process.env.CANDIDATE_ROOT||'web')};
(async()=>{
 const server=http.createServer((req,res)=>{
  const u=new URL(req.url,'http://localhost').pathname;
  if(u==='/')return res.writeHead(200,{'Content-Type':'text/html'}).end('<!doctype html><body>');
  const [,key,...parts]=u.split('/');if(!roots[key])return res.writeHead(404).end();
  const file=path.resolve(roots[key],...parts);if(!file.startsWith(roots[key]+path.sep))return res.writeHead(404).end();
  fs.readFile(file,(err,b)=>{if(err)return res.writeHead(404).end();res.writeHead(200,{'Content-Type':file.endsWith('.js')?'text/javascript':'application/octet-stream'}).end(b)});
 });
 await new Promise(r=>server.listen(0,'127.0.0.1',r));
 const b=await chromium.launch({channel:'chrome',args:['--mute-audio']});
 try{
  const page=await b.newPage();await page.goto('http://127.0.0.1:'+server.address().port+'/');
  const result=await page.evaluate(async()=>{
   const [A,B,P]=await Promise.all([import('/base/js/fx.js'),import('/next/js/fx.js'),import('/next/pixelfx/core/index.js')]);
   await A.loadFx();await B.loadFx();
   const W=640,H=360;let clock=0;const orig=performance.now;Object.defineProperty(performance,'now',{value:()=>clock,configurable:true});
   const originalRandom=Math.random;
   const seed=n=>Math.random=()=>((n=Math.imul(n,1664525)+1013904223>>>0)/4294967296);
   const output=(f,sx,sy)=>{const c=document.createElement('canvas');c.width=Math.round(W*sx);c.height=Math.round(H*sy);const g=c.getContext('2d',{willReadFrequently:true});g.imageSmoothingEnabled=false;g.setTransform(sx,0,0,sy,0,0);g.fillStyle='#26120a';g.fillRect(0,0,W,H);f.drawBack(g);f.drawFront(g);f.drawAirShields(g);return g.getImageData(0,0,c.width,c.height).data;};
   const modes=[
    ['local',[[100,90],[118,90]]],
    ['separated',[[20,20],[620,338],[20,338],[620,20]]],
    ['diagonal',Array.from({length:7},(_,i)=>[60+i*82,40+i*43])],
    ['chain',Array.from({length:9},(_,i)=>[95+i*55,65+i*27])],
    ['overlap',Array.from({length:18},(_,i)=>[290+i%6*12,160+(i/6|0)*12])],
    ['edge',[[2,2],[W-1,H-1],[-3,180],[310,H+3]]],
    ['dense',Array.from({length:35},(_,i)=>[40+i%7*90,30+(i/7|0)*75])]
   ];
   const sizes=[[2,2],[2.25,2.25],[3,3],[1.75,2.125]];
   const cases=[];const color=P.hex('#e6bd4d'),blue=P.hex('#0088ff');
   const widths=[];
   function diff(a,b){let n=0,max=0;for(let i=0;i<a.length;i++){const d=Math.abs(a[i]-b[i]);if(d){n++;max=Math.max(max,d)}}return[n,max]}
   try{
    for(const [sx,sy] of sizes){
     for(const [mode,pts] of modes){
      const fs=[new A.FxLayer(W,H),new B.FxLayer(W,H)];
      for(let n=0;n<8;n++){
       clock=n*16.7;
       for(const f of fs){
        f.paintMs=0;f.begin(n*2,n%3);f.backUsed=f.frontUsed=false;
        if(n!==5)for(let i=0;i<pts.length;i++){
         const [x,y]=pts[i],p=f.painter(mode==='chain'||i%3?'front':'back');p.place(x+n,y+n);
         p.glow(0,0,mode==='dense'?65:mode==='chain'?42:21,color,.7);p.circle(0,0,8,blue,.85);p.disc(4.35,-2.2,mode==='dense'?21:12,color,.38);p.blendPx(Math.round(x+n),Math.round(y+n),color,.35);
        }
       }
       const [d,max]=diff(output(fs[0],sx,sy),output(fs[1],sx,sy));cases.push({sx,sy,mode,n,d,max});
      }
     }
     const fs=[new A.FxLayer(W,H),new B.FxLayer(W,H)];
     for(const f of fs){seed(45);for(const [id,x,y,layer] of [['arcane/rune-circle',100,100,'back'],['arcane/rune-circle',500,240,'back'],['explosions/small-explosion',50,40,'front'],['explosions/small-explosion',540,90,'front'],['fire/fire-tornado',280,200,'front'],['holy/holy-pillar',570,310,'back'],['lightning/zap-hit',120,280,'front']])f.spawn(id,x,y,{layer});}
     for(let n=0;n<12;n++){
      clock=200+n*16.7;
      for(const f of fs){f.paintMs=n<2?0:10;seed(123+n);if(n===4)f.spawn('arcane/rune-circle',170,120,{layer:'back'});if(n===9)f.clearAll();f.update(1/60);f.begin(n*3,n*2);if(n<7){f.airShieldUsed=true;const p=P.painterFor(f.airShield);p.place(110+n,80);p.glow(0,0,12,color,.6);p.circle(0,0,9,blue);}}
      const [d,max]=diff(output(fs[0],sx,sy),output(fs[1],sx,sy));cases.push({sx,sy,mode:'live-mods',n,d,max});
     }
    }
   }finally{Math.random=originalRandom;Object.defineProperty(performance,'now',{value:orig,configurable:true})}
   return{n:cases.length,failures:cases.filter(c=>c.d>0)};
  });
  console.log(JSON.stringify(result));assert.equal(result.failures.length,0);
 }finally{await b.close();server.close()}
})().catch(e=>{console.error(e);process.exit(1)});
