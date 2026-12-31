const {chromium}=require(process.env.PLAYWRIGHT_PATH||'playwright');
(async()=>{
 const b=await chromium.launch({channel:"chrome"});
 try{
 for(const cpu of [1,Number(process.env.CPU_RATE || 16)])for(const [who,port] of [['old',8919],['new',8918]]){
  const p=await b.newPage({viewport:{width:932,height:430},hasTouch:true,isMobile:true,deviceScaleFactor:3});
  const c=await p.context().newCDPSession(p);
  await c.send("Emulation.setSafeAreaInsetsOverride",{insets:{left:42,right:42,top:0,bottom:12}});
  await c.send("Emulation.setCPUThrottlingRate",{rate:cpu});
  await p.goto('http://127.0.0.1:'+port);
  await p.waitForSelector('.play-btn');await p.waitForTimeout(1200);
  await p.evaluate(()=>{let last;window.samples=[];function frame(t){if(last)samples.push(t-last);last=t;requestAnimationFrame(frame)}requestAnimationFrame(frame)});
  const box=await p.locator('.lm-track').boundingBox();
  for(let i=0;i<6;i++){
   const swipe=(type,x)=>c.send('Input.dispatchTouchEvent',{type,touchPoints:x?[{x:box.x+x*box.width,y:box.y+box.height/2}]:[]});
   await swipe('touchStart',i%2?.2:.8);
   for(let j=1;j<=12;j++){await swipe('touchMove',i%2?.2+j*.05:.8-j*.05);await p.waitForTimeout(20)}
   await swipe('touchEnd');await p.waitForTimeout(520);
  }
  console.log(who,cpu,await p.evaluate(()=>{let s=samples.sort((a,b)=>a-b);return {n:s.length,p95:s[Math.floor(.95*s.length)],long:s.filter(v=>v>50).length,left:document.querySelector('.lb-left').getBoundingClientRect().left,right:innerWidth-document.querySelector('.lb-right').getBoundingClientRect().right,opened:!!document.querySelector('.scene-sheet')}}));
  await p.screenshot({path:'.cache/qa/'+who+'-safe.png',scale:'css'});await p.close();
 }
 }finally{await b.close()}
})();
