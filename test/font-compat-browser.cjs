// Actual compiled Web/APK HTML entry. Force the symptom by forcing paint-order
// normal, as on a WebView that paints the stroke over fill. No real save used.
const assert=require('node:assert/strict'),fs=require('node:fs'),path=require('node:path'),http=require('node:http'),{chromium}=require(process.env.PLAYWRIGHT_MODULE||'../.cache/qa/node_modules/playwright');
const root=path.resolve(__dirname,'../docs'),out=process.env.QA_OUT||'/tmp/id-font-qa';fs.mkdirSync(out,{recursive:true});
const legacy=process.env.LEGACY_CSS;
const srv=http.createServer((q,r)=>{const u=new URL(q.url,'http://localhost');let p=path.resolve(root,'.'+u.pathname);if(u.pathname==='/')p=path.join(root,'index.html');if(!p.startsWith(root+path.sep))return r.writeHead(403).end();fs.stat(p,(e,s)=>{if(e||!s.isFile())return r.writeHead(404).end();const mime={'.html':'text/html','.js':'text/javascript','.css':'text/css','.woff':'font/woff','.ttf':'font/ttf','.png':'image/png','.webp':'image/webp','.json':'application/json'}[path.extname(p)]||'application/octet-stream';r.setHeader('Content-Type',mime);fs.createReadStream(p).pipe(r)})});
const ids=['dragon','fox','phoenix'],now=Date.now(),pets=Array.from({length:12},(_,i)=>({uid:'fontqa'+i,id:ids[i%3],stage:i%3+1,xp:i<3?1200:0,q:i%3+2,skin:i===0?'gold':i===1?'flow':null,lock:i<2,traits:[['dmg',20],['rate',10]],t:i+1}));
const fixture={name:'字体测试',chars:['deepseek','gpt'],sel:'deepseek',seenUnlock:['deepseek','gpt'],tutorialSeen:true,sound:false,music:false,tokens:500,mine:{stars:552},pets:{v:2,list:pets,equipped:'fontqa0',pool:390,items:{ur:15,hur:40},eggs:{base:20,ur:7,hur:0},slots:Array.from({length:3},()=>({kind:'ur',t0:now-3600000,dur:1800000}))},story:{v:1,high:20,legacy:false,history:{},pool:[],keep:[],notices:[],tips:{pull:true},paid:{},credit:[],warehouse:true,compensation:[],trialReceipts:[]}};
const ua='Mozilla/5.0 (Linux; Android 12; HUAWEI; HarmonyOS 7) AppleWebKit/537.36 (KHTML, like Gecko) Chrome/122.0.0.0 Mobile Safari/537.36 ArkWeb';
(async()=>{await new Promise(ok=>srv.listen(0,'127.0.0.1',ok));let browser;try{browser=await chromium.launch({channel:'chrome',args:['--mute-audio','--disable-background-networking']});
 const variants=[{w:804,h:360,dpr:3,mode:'safe'},{w:480,h:320,dpr:2,mode:'safe'},{w:1244,h:703,dpr:1,mode:'desktop'},{w:804,h:360,dpr:2,mode:'ttf-fallback'}];if(legacy)variants.unshift({w:804,h:360,dpr:3,mode:'legacy'});
 for(const {w,h,dpr,mode} of variants){const mobile=mode!=='desktop',ctx=await browser.newContext({viewport:{width:w,height:h},deviceScaleFactor:dpr,isMobile:mobile,hasTouch:mobile,...(mobile?{userAgent:ua}:{})}),p=await ctx.newPage(),errors=[];p.on('pageerror',e=>errors.push(e.message));await p.addInitScript(data=>localStorage.setItem('ai-girls-dungeon-v1',JSON.stringify(data)),fixture);
  if(mode==='legacy')await p.route('**/css/style.css',r=>r.fulfill({path:legacy,contentType:'text/css'}));
  let ttfLoaded=false;p.on('response',r=>{if(r.url().endsWith('/Cubic_11.ttf')&&r.ok())ttfLoaded=true;});if(mode==='ttf-fallback')await p.route('**/Cubic_11.woff',r=>r.abort());
  await p.goto('http://127.0.0.1:'+srv.address().port+'/');await p.waitForSelector('.lb-pet',{timeout:60000});await p.evaluate(()=>document.fonts.ready);await p.waitForTimeout(1200);
  for(let i=0;i<8;i++){const b=p.locator('.ttl-new button').first();if(!await b.isVisible())break;await b.click();await p.waitForTimeout(250)}
  // Synthetic migration/reward overlays must not obscure the target screen.
  for(let i=0;i<10;i++){const md=p.locator('.modal').last();if(!await md.isVisible())break;const close=md.getByRole('button',{name:/知道了|好的|太好了|确认|收下|稍后前往|关闭|返回/}).first();if(await close.isVisible())await close.click();else await md.evaluate(x=>x.remove());await p.waitForTimeout(350);}
  if(mobile)await p.addStyleTag({content:'* { paint-order: normal !important; }'});
  await p.locator('.lb-pet').first().click({timeout:6000});await p.waitForSelector('.wh-card[data-uid]');await p.waitForTimeout(600);
  const info=await p.evaluate(()=>{const g=s=>{const e=document.querySelector(s),c=getComputedStyle(e),b=e.getBoundingClientRect();return {font:c.fontFamily,stroke:c.webkitTextStrokeWidth,shadow:c.textShadow,color:c.color,rect:[b.x,b.y,b.width,b.height]}};return {safe:document.documentElement.classList.contains('font-compat-safe'),fontLoaded:[...document.fonts].some(f=>f.family.replace(/['"]/g,'')==='Cubic'&&f.status==='loaded')&&document.fonts.check('16px Cubic','宠物仓库军培姿挂殊畅眠绘荐言踪辑逻缇'),title:g('#wh-title'),name:g('.wh-name'),wallet:g('.wh-wallet'),slot:g('.wh-slot.ready b'),chip:g('.wh-chip'),bad:[...document.querySelectorAll('.wh-panel *')].filter(e=>e.getClientRects().length&&Array.from(e.childNodes).some(n=>n.nodeType===3&&n.textContent.trim())&&parseFloat(getComputedStyle(e).webkitTextStrokeWidth)>0).map(e=>e.className)};});
  assert(info.fontLoaded&&info.title.font.startsWith('Cubic'));
  if(mode==='ttf-fallback')assert(ttfLoaded,'embedded TTF did not load');
  if(mode==='safe'||mode==='ttf-fallback'){assert(info.safe);for(const name of ['title','name','wallet','slot']){assert.equal(info[name].stroke,'0px');assert.notEqual(info[name].shadow,'none',name);}assert.deepEqual(info.bad,[]);}
  if(mode==='desktop'){assert(!info.safe);assert(parseFloat(info.title.stroke)>0);assert.equal(info.title.shadow,'none');}
  if(mode==='legacy')assert(parseFloat(info.title.stroke)>0);
  const prefix=`${mode}-${w}x${h}`;await p.screenshot({path:path.join(out,prefix+'-warehouse.png')});await p.locator('#wh-title').screenshot({path:path.join(out,prefix+'-title.png')});
  const cdp=await ctx.newCDPSession(p);await cdp.send('Emulation.setCPUThrottlingRate',{rate:16});
  const perf=await p.evaluate(async()=>{let prev=0,frames=[];await new Promise(ok=>{function draw(t){if(prev)frames.push(t-prev);prev=t;if(frames.length>=100)return ok();requestAnimationFrame(draw)}requestAnimationFrame(draw)});frames.sort((a,b)=>a-b);return {n:frames.length,p95:frames[Math.ceil(frames.length*.95)-1],max:frames.at(-1),over50:frames.filter(x=>x>50).length}});
  assert.deepEqual(errors,[]);console.log(JSON.stringify({mode,w,h,info,perf}));await ctx.close();
 }
 }finally{await browser?.close();srv.close()}})().catch(e=>{console.error(e);srv.close();process.exitCode=1});
