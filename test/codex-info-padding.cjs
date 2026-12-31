const {chromium}=require(process.env.PLAYWRIGHT_MODULE||'playwright');
const assert=require('node:assert/strict'),fs=require('fs'),path=require('path'),http=require('http');
const root=path.resolve(process.argv[2]||path.join(__dirname,'../web'));
const out=path.resolve(process.argv[3]||path.join(__dirname,'../.cache/codex-info-padding'));
fs.mkdirSync(out,{recursive:true});
const server=http.createServer((req,res)=>{
 const f=path.resolve(root,'.'+(new URL(req.url,'http://localhost').pathname==='/'?'/index.html':decodeURIComponent(new URL(req.url,'http://localhost').pathname)));
 if(!f.startsWith(root+'/'))return res.writeHead(403).end();
 fs.stat(f,(e,s)=>{if(e||!s.isFile())return res.writeHead(404).end();res.setHeader('Content-Type',({'.html':'text/html','.css':'text/css','.js':'text/javascript','.json':'application/json','.woff':'font/woff','.woff2':'font/woff2','.ttf':'font/ttf'})[path.extname(f)]||'application/octet-stream');fs.createReadStream(f).pipe(res)});
});
(async()=>{
 await new Promise(r=>server.listen(0,'127.0.0.1',r));
 const b=await chromium.launch({channel:'chrome',headless:true,args:['--mute-audio']});
 try{
 for(const [w,h] of [[804,360],[480,320],[1024,683]]){
  const c=await b.newContext({viewport:{width:w,height:h},deviceScaleFactor:2,hasTouch:true,isMobile:true});
  const p=await c.newPage();const errors=[];p.on('pageerror',e=>errors.push(e.message));
  await p.goto('http://127.0.0.1:'+server.address().port);await p.waitForTimeout(1200);
  const rows=[];
  for(const seen of [true,false]){
   const vals=await p.evaluate(async seen=>{
    const C=await import('./js/codex.js'),S=await import('./js/save.js');
    const m=S.load();m.codex=seen?Object.fromEntries(C.CODEX.flatMap(x=>x.list).map(t=>[t,{seen:1,kills:105,phase:2}])):{};
    m.curios=seen?Object.fromEntries(Object.keys(C.CURIOS).map(t=>[t,1])):{};
    document.querySelector('.cdx-md')?.remove();C.showCodex();await document.fonts.ready;
    const rows=[];
    for(const tab of document.querySelectorAll('.cdx-tab')){
     tab.click();
     for(const card of document.querySelectorAll('.cdx-c')){
      card.click();
      const box=document.querySelector('.cdx-info'),r=box.getBoundingClientRect(),ps=[...box.querySelectorAll('p')],first=box.querySelector('b').getBoundingClientRect(),last=ps.at(-1).getBoundingClientRect();
      const top=first.top-r.top,bottom=r.bottom-last.bottom;
      rows.push({id:card.dataset.t,seen,top,bottom,navBottom:document.querySelector(".cdx-tabs").getBoundingClientRect().bottom-r.bottom,detail:r.height,grid:document.querySelector('.cdx-grid').clientHeight,lines:ps.map(z=>Math.round(z.offsetHeight/parseFloat(getComputedStyle(z).lineHeight))),over:box.scrollHeight>box.clientHeight+2||box.scrollWidth>box.clientWidth+2});
     }
    }
    return rows;
   },seen);
   rows.push(...vals);
   const bad=vals.filter(x=>Math.abs(x.top-x.bottom)>1||Math.abs(x.navBottom)>0.01||x.over||x.grid<=0);
   assert.deepEqual(bad,[]);
   await p.screenshot({path:path.join(out,w+'-curio-'+seen+'.png')});
   // Force actual scroll via user wheel, then click the last tab; no hidden region.
   await p.locator('.cdx-tabs').evaluate(el=>{el.scrollTop=0});
   const nav=p.locator('.cdx-tabs');await nav.hover();await p.mouse.wheel(0,600);await p.waitForTimeout(250);
   await p.locator('.cdx-tab').last().click();assert(await p.locator('.cdx-tab').last().evaluate(el=>{const r=el.getBoundingClientRect(),p=el.parentElement.getBoundingClientRect();return r.bottom<=p.bottom+.01&&el.classList.contains('on')}));
   await p.locator('.cdx-tab').nth(0).click();await p.locator('[data-t=slime]').click();
   await p.screenshot({path:path.join(out,w+'-monster-'+seen+'.png')});
   await p.locator('.cdx-x button').click();
   assert.equal(await p.locator('.cdx-md').count(),0);
  }
  await p.evaluate(async()=>{let C=await import('./js/codex.js'),S=await import('./js/save.js'),m=S.load();m.codex=Object.fromEntries(C.CODEX.flatMap(x=>x.list).map(t=>[t,{seen:1,kills:105,phase:2}]));C.showCodex();});
  const cdp=await c.newCDPSession(p);await cdp.send('Emulation.setCPUThrottlingRate',{rate:16});
  const lat=await p.evaluate(async()=>{let a=[],prev=0;await new Promise(ok=>{function f(t){if(prev)a.push(t-prev);prev=t;if(a.length<90)requestAnimationFrame(f);else ok()}requestAnimationFrame(f)});a.sort((x,y)=>x-y);return {p95:a[Math.floor(a.length*.95)],max:a.at(-1)}});
  console.log(JSON.stringify({w,h,count:rows.length,detailRange:[Math.min(...rows.map(x=>x.detail)),Math.max(...rows.map(x=>x.detail))],maxDelta:Math.max(...rows.map(x=>Math.abs(x.top-x.bottom))),navBottomDelta:Math.max(...rows.map(x=>Math.abs(x.navBottom))),lat,errors}));
  assert.deepEqual(errors,[]);await c.close();
 }
 }finally{await b.close();server.close()}
})().catch(e=>{console.error(e);server.close();process.exitCode=1});
