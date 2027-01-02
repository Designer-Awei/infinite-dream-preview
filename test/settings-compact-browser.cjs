const assert=require('node:assert/strict'),fs=require('node:fs'),path=require('node:path'),http=require('node:http');
const {chromium}=require(process.env.PLAYWRIGHT_MODULE||'../.cache/qa/node_modules/playwright');
const root=path.resolve(__dirname,'../web'),out=process.env.QA_OUT||path.resolve(__dirname,'../.cache/qa/settings-compact');fs.mkdirSync(out,{recursive:true});
const views=[[804,360],[480,320],[640,360],[932,430],[1024,683]];
const ids=['deepseek','gpt','glm','grok','claude','doubao','qwen'];
(async()=>{
 const server=http.createServer((r,s)=>{let f=path.join(root,decodeURIComponent(r.url.split('?')[0]));if(fs.existsSync(f)&&fs.statSync(f).isDirectory())f=path.join(f,'index.html');if(!fs.existsSync(f)){s.writeHead(404);return s.end()}s.setHeader('Content-Type',({'.js':'text/javascript','.css':'text/css','.html':'text/html','.png':'image/png','.woff':'font/woff','.ttf':'font/ttf','.json':'application/json','.webp':'image/webp'})[path.extname(f)]||'application/octet-stream');fs.createReadStream(f).pipe(s)});
 await new Promise(r=>server.listen(0,'127.0.0.1',r));const b=await chromium.launch({channel:'chrome',args:['--mute-audio']});
 try{for(const [w,h] of views){
  const c=await b.newContext({viewport:{width:w,height:h},deviceScaleFactor:w>=1024?2:3,isMobile:true,hasTouch:true});const p=await c.newPage(),errs=[];p.on('pageerror',e=>errs.push(e.message));
  await p.addInitScript(({ids})=>{localStorage.setItem('ai-girls-dungeon-v1',JSON.stringify({name:'一二三四五六七八',sel:'glm',chars:ids,seenUnlock:ids,tutorialSeen:true,sound:true,music:true,tokens:1500}));Object.defineProperty(navigator,'clipboard',{value:{writeText:async s=>window.__qaClip=s}});},{ids});
  await p.goto('http://127.0.0.1:'+server.address().port);await p.waitForSelector('.set-btn');await p.evaluate(()=>document.fonts.ready);await p.waitForTimeout(1900);
  for(let i=0;i<8;i++){const dismiss=p.locator('.ttl-new').getByRole('button',{name:'好的',exact:true});if(!await dismiss.isVisible())break;await dismiss.click();await p.waitForTimeout(300)}
  await p.locator('.set-btn').click();await p.locator('.set-p').waitFor();await p.waitForTimeout(250);
  assert.equal(await p.locator('.lb .name-pill').count(),0);
  assert(await p.locator('.set-compact .set-action').evaluateAll(bs=>bs.length===3&&bs.every(b=>getComputedStyle(b,'::before').content==='none'||getComputedStyle(b,'::before').display==='none')),'settings buttons must not show the white highlight line');
  const bounds=await p.evaluate(()=>{const q=s=>document.querySelector(s),r=s=>{const b=q(s).getBoundingClientRect();return{x:b.x,y:b.y,w:b.width,h:b.height}},v=q('.set-player'),p=q('.set-p');return {panel:r('.set-p'),title:r('.set-p h2'),name:r('.set-name'),feedback:r('.set-g > .set-action'),sound:r('.set-sound'),music:r('.set-music'),save:r('.set-save'),version:r('.set-v'),nameFit:v.scrollWidth<=v.clientWidth,overflow:p.scrollHeight>p.clientHeight+1,innerWidth,innerHeight}});
  const {panel,title,name,feedback,sound,music,save,version}=bounds,cy=a=>a.y+a.h/2;
  const gap=await p.evaluate(()=>{const r=s=>document.querySelector(s).getBoundingClientRect(),n=r('.set-name'),s=r('.set-sound .set-toggle'),m=r('.set-music .set-toggle');return {a:s.top-n.bottom,b:m.top-s.bottom};});assert(Math.abs(gap.a-gap.b)<.5,JSON.stringify(gap));
  assert(bounds.nameFit&&!bounds.overflow,JSON.stringify(bounds));
  assert(Math.abs(name.w-feedback.w)<.5&&Math.abs(name.x+name.w/2+feedback.x+feedback.w/2-w)<1,JSON.stringify(bounds));
  assert(Math.abs(cy(name)-cy(feedback))<.5&&Math.abs(cy(sound)-cy(save))<.5&&Math.abs(cy(music)-cy(version))<.5,JSON.stringify(bounds));
  assert(name.y-title.y-title.h>=12&&title.y-panel.y>=12,JSON.stringify(bounds));assert(panel.x>=0&&panel.y>=0&&panel.x+panel.w<=w&&panel.y+panel.h<=h,JSON.stringify(bounds));
  // Native APK adds the install version and OTA description; preserve the entire text without shifting the third row.
  const native=await p.evaluate(()=>{const v=document.querySelector('.set-v'),m=document.querySelector('.set-music'),s=v.innerHTML;v.innerHTML='<span>版本 20270101.1345-ffeb9b</span><span>安装包 1.3.3 · 启动时自动增量更新</span>';const a=v.getBoundingClientRect(),b=m.getBoundingClientRect();const result={fit:v.scrollWidth<=v.clientWidth,center:Math.abs(a.y+a.height/2-b.y-b.height/2),height:a.height,row:b.height};v.innerHTML=s;return result;});
  assert(native.fit&&native.center<.5&&native.height<=native.row+1,JSON.stringify(native));
  await (await c.newCDPSession(p)).send('Emulation.setCPUThrottlingRate',{rate:16});
  await p.screenshot({path:out+'/'+w+'x'+h+'.png'});
  await p.locator('.set-sound').click();await p.locator('.set-music').click();assert.deepEqual(await p.evaluate(()=>{const s=JSON.parse(localStorage.getItem('ai-girls-dungeon-v1'));return [s.sound,s.music]}),[false,false]);assert.equal(await p.locator('.set-sound').getAttribute('aria-checked'),'false');
  await p.locator('.set-name').click();await p.locator('.rn-in').fill('一二三四五六七八九');assert.match(await p.locator('.rn-err').innerText(),/最多 8/);await p.locator('.rn-in').fill('梦境旅人');await p.locator('.rn-acts .btn:last-child').click();assert.equal(await p.locator('.set-player').innerText(),'梦境旅人');assert.equal(await p.evaluate(()=>JSON.parse(localStorage.getItem('ai-girls-dungeon-v1')).tokens),1500);
  await p.getByRole('button',{name:'游戏反馈',exact:true}).click();await p.locator('.ct-p').waitFor();assert.equal(await p.locator('.ct-row').count(),3);await p.locator('.ct-row').filter({hasText:'QQ 群'}).click();await p.waitForFunction(()=>window.__qaClip==='235616385');if(w===804)await p.screenshot({path:out+'/feedback.png'});await p.mouse.click(3,3);await p.locator('.ct-p').waitFor({state:'detached'});
  await p.getByRole('button',{name:'导出存档',exact:true}).click();await p.locator('.save-code').waitFor();assert((await p.locator('.save-code').inputValue()).length>50);await p.getByRole('button',{name:'关闭',exact:true}).click();
  await p.getByRole('button',{name:'导入存档',exact:true}).click();await p.locator('.save-modal').waitFor();assert(await p.getByRole('button',{name:'覆盖存档',exact:true}).isDisabled());await p.locator('.save-modal').getByRole('button',{name:'取消',exact:true}).click();
  await p.mouse.click(3,3);await p.locator('.set-p').waitFor({state:'detached'});assert.deepEqual(errs,[]);console.log('PASS settings',w,h,JSON.stringify(bounds));await c.close();
 }}finally{await b.close();server.close()}
})().catch(e=>{console.error(e);process.exitCode=1});
