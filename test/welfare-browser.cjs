const {chromium}=require(process.env.PLAYWRIGHT_MODULE||'../.cache/qa/node_modules/playwright');
const assert=require('node:assert/strict'),fs=require('node:fs');
const url=process.env.PREVIEW_URL||'http://127.0.0.1:9059/',out=process.env.QA_OUT||'.cache/qa/welfare';
assert(['localhost','127.0.0.1'].includes(new URL(url).hostname));fs.mkdirSync(out,{recursive:true});
(async()=>{const b=await chromium.launch({channel:'chrome',args:['--mute-audio']});try{
for(const [width,height] of [[804,360],[480,320],[1024,683],[1024,576],[932,430]]){
const c=await b.newContext({viewport:{width,height},deviceScaleFactor:width>=1024?2:3,isMobile:true,hasTouch:true});
// Mock the APK shell's real layout branch. Do not provide native filesystem
// / WebView plugins or let the updater reach any external service.
if(process.env.APK_MODE==="1"){
 await c.route("**/*",r=>new URL(r.request().url()).hostname===new URL(url).hostname?r.continue():r.abort());
 await c.addInitScript(()=>{window.Capacitor={isNativePlatform:()=>true,Plugins:{}};});
}
const p=await c.newPage(),errors=[];p.on('pageerror',e=>errors.push(e.message));
await p.addInitScript(()=>{if(localStorage.getItem('qa-seeded'))return;localStorage.setItem('qa-seeded','1');const H=3600000;
localStorage.setItem('ai-girls-dungeon-v1',JSON.stringify({name:'QA',sel:'deepseek',chars:['deepseek','gpt','glm'],seenUnlock:['glm'],tutorialSeen:true,music:false,sound:false,tokens:484,pets:{list:[],eggs:{base:1,ur:0,hur:0}},story:{v:1,high:10,legacy:false,history:{},keep:[],pool:[],shovels:{},notices:[],tips:{pull:true},paid:{},credit:[],warehouse:true,hatched:true,compensation:[],chest:{at:Date.now(),stored:12*H,rare:0,gems:100*100*H,stars:12*100*H,loot:{base:1},rolls:4}}}));});
await p.goto(url);await p.waitForSelector('.lb-welfare');await p.evaluate(()=>document.fonts.ready);await p.waitForTimeout(2400);
await (await c.newCDPSession(p)).send('Emulation.setCPUThrottlingRate',{rate:16});
await p.locator('.lb-welfare').tap();await p.locator('.welfare-sheet').waitFor();
if(process.env.APK_MODE==="1")assert.equal(await p.locator('.fs-btn').count(),0);
assert(await p.locator('.welfare-sheet footer button').isDisabled());
const r=await p.evaluate(()=>{const rect=e=>{let r=e.getBoundingClientRect();return {l:r.left,r:r.right,t:r.top,b:r.bottom,w:r.width,h:r.height}};return Object.fromEntries(['.welfare-sheet','.welfare-rows','.welfare-rail','.welfare-sheet footer button','.lb-welfare','.lb-pet','.dream-chest'].map(k=>[k,rect(document.querySelector(k))]))});
assert(r['.welfare-sheet'].t>=height*.025 && r['.welfare-sheet footer button'].b<=r['.welfare-sheet'].b-5);
assert(r['.welfare-rows'].r<r['.welfare-rail'].l);
assert(r['.lb-welfare'].t>=r['.lb-pet'].b-4&&r['.lb-welfare'].b<=r['.dream-chest'].t+4,JSON.stringify(r));
const spacing=await p.evaluate(()=>{
const rect=e=>{const r=e.getBoundingClientRect();return {l:r.left,r:r.right,t:r.top,b:r.bottom,w:r.width,h:r.height}};
const get=e=>[...e].map(r=>{const slot=r.querySelector(".welfare-icon"),icon=slot.firstElementChild,label=r.querySelector(".welfare-status");return {row:rect(r),slot:rect(slot),icon:rect(icon),status:rect(label),layoutWidth:icon.offsetWidth,transform:getComputedStyle(icon).transform}});
return {rows:get(document.querySelectorAll(".welfare-row")),panel:rect(document.querySelector(".welfare-sheet")),button:rect(document.querySelector(".welfare-sheet footer button"))};
});
const [gem,egg,flow]=spacing.rows;
assert(Math.abs(gem.icon.w/(gem.slot.w/.75)-2/3)<.03);
assert(Math.abs(egg.icon.w/(egg.slot.w/.75)-.75)<.03);
assert(Math.abs(Math.hypot(...flow.transform.match(/matrix\(([^,]+), ([^,]+),/).slice(1).map(Number))-.615)<.01);
assert(spacing.panel.b-spacing.button.b>=17,JSON.stringify(spacing));
const lift=await p.evaluate(()=>{
 const f=document.querySelector(".welfare-sheet footer"),button=f.querySelector("button");
 const geometry=()=>Object.fromEntries([".welfare-sheet",".welfare-rows",".welfare-rail",".welfare-row:last-child",".welfare-sheet footer button"].map(k=>{const r=document.querySelector(k).getBoundingClientRect();return [k,[r.x,r.y,r.width,r.height]]}));
 const after=geometry();f.style.top="0px";const before=geometry();f.style.removeProperty("top");
 return {before,after,dy:before[".welfare-sheet footer button"][1]-after[".welfare-sheet footer button"][1]};
});
assert.equal(lift.dy,height<=340?4:6);
for(const k of [".welfare-sheet",".welfare-rows",".welfare-rail",".welfare-row:last-child"])assert.deepEqual(lift.before[k],lift.after[k]);
const claimGap=spacing.button.t-spacing.rows[2].row.b;
assert(claimGap>=6.3,JSON.stringify({height,claimGap,lift}));
console.log("claim-lift",width,height,lift.dy,"last row clearance",claimGap,"bottom clearance",spacing.panel.b-spacing.button.b);
fs.writeFileSync(out+'/'+width+'x'+height+'-geometry.json',JSON.stringify(spacing));
await p.screenshot({path:out+'/'+width+'x'+height+'-empty.png'});
// The real gameplay settlement's counting helper is called inside endRun's transaction;
// test its success/fail/replay branches in the same running app, without real saves.
const data=await p.evaluate(async()=>{const S=await import('/js/save.js'),W=await import('/js/welfare.js'),D=await import('/js/daily.js'),m=S.load();
const base=W.welfareState(m).count;
S.settleOnce(()=>{W.recordWelfareClear(m,false,false,{stage:10});W.recordWelfareClear(m,true,true,{stage:10});});
const before=W.welfareState(m).count;
for(let i=0;i<7;i++)S.settleOnce(()=>W.recordWelfareClear(m,true,false,{stage:10,replay:true}));
const state=W.welfareState(m);
return {base,before,state,oldDay:W.welfareState(m,'2099-01-01')};});
assert.equal(data.base,0);assert.equal(data.before,0);assert.equal(data.state.count,5);assert.equal(data.oldDay.count,0);assert.deepEqual(data.oldDay.claimed,[]);
await p.touchscreen.tap(5,5);await p.locator('.welfare-sheet').waitFor({state:'detached'});await p.locator('.lb-welfare').tap();
await p.screenshot({path:out+'/'+width+'x'+height+'-ready.png'});
const rollback=await p.evaluate(async()=>{const W=await import('/js/welfare.js'),S=await import('/js/save.js'),M=await import('/js/savemanager.js');const m=S.load(),old=m.tokens;const write=M.saveManager.write;M.saveManager.write=()=>{throw Error('simulated storage full')};let rejected=false;try{W.claimWelfare()}catch{rejected=true}finally{M.saveManager.write=write;}const st=W.welfareState();const exported=M.saveManager.export();const prepared=M.saveManager.prepare(exported.code);return {rejected,unchanged:S.load().tokens===old,st:st.claimed,exported:prepared.snapshot.modules.main.data.welfare};});
assert(rollback.rejected&&rollback.unchanged);assert.deepEqual(rollback.st,[]);assert.equal(rollback.exported.count,5);

for(let i=0;i<3;i++){
await p.locator('.welfare-sheet footer button').tap();
const notice=await p.locator('.toast').last().evaluate(e=>({text:e.textContent,z:+getComputedStyle(e).zIndex,bg:getComputedStyle(e).backgroundImage}));
assert(notice.text.includes(['晶石','UR蛋','流彩晶'][i])&&notice.z>85&&notice.bg.includes('255, 227, 106'),JSON.stringify(notice));
assert.equal(await p.locator(".toast").count(),1,"welfare notices should replace, not stack");
if(i===0)await p.screenshot({path:out+'/'+width+'x'+height+'-received.png'});
if(i===1){
 const gap=await p.evaluate(()=>{const row=document.querySelector(".welfare-row.active"),button=document.querySelector(".welfare-sheet footer button");return button.getBoundingClientRect().top-row.getBoundingClientRect().bottom-parseFloat(getComputedStyle(row).outlineWidth)});
 assert(gap>=5,JSON.stringify({width,height,gap}));
 const pressed=await p.evaluate(async()=>{
  const row=document.querySelector(".welfare-row.active"),button=document.querySelector(".welfare-sheet footer button"),panel=document.querySelector(".welfare-sheet");
  button.classList.add("press");await new Promise(r=>setTimeout(r,120));
  const gap=button.getBoundingClientRect().top-row.getBoundingClientRect().bottom-parseFloat(getComputedStyle(row).outlineWidth);
  const bottom=panel.getBoundingClientRect().bottom-button.getBoundingClientRect().bottom;
  button.classList.remove("press");await new Promise(r=>setTimeout(r,120));return {gap,bottom};
 });
 assert(pressed.gap>=gap&&pressed.bottom>=12,JSON.stringify({width,height,gap,pressed}));
 await p.locator(".toast").last().waitFor({state:"detached"});
 await p.screenshot({path:out+'/'+width+'x'+height+'-last-ready.png'});
}
if(i<2)assert(await p.locator('.lb-welfare').isVisible());
}
assert(await p.locator('.welfare-sheet footer button').isDisabled());
const received=await p.evaluate(()=>{let m=JSON.parse(localStorage.getItem('ai-girls-dungeon-v1'));return {tokens:m.tokens,ur:m.pets.eggs.ur,hur:m.pets.items.hur,welfare:m.welfare}});
assert.equal(received.tokens,1284);assert.equal(received.ur,2);assert.equal(received.hur,1);assert.deepEqual(received.welfare.claimed,[1,3,5]);assert(!await p.locator('.lb-welfare').isVisible());
const roundtrip=await p.evaluate(async()=>{const M=await import('/js/savemanager.js'),W=await import('/js/welfare.js');const exp=M.saveManager.export();M.saveManager.apply(M.saveManager.prepare(exp.code));return W.welfareState();});assert.deepEqual(roundtrip.claimed,[1,3,5]);
await p.reload();await p.waitForSelector('.lb-right');assert(!await p.locator('.lb-welfare').isVisible());
assert.deepEqual(errors,[]);console.log(width,height,JSON.stringify(r),JSON.stringify(received));await c.close();
}}finally{await b.close()}})().catch(e=>{console.error(e);process.exit(1)});
