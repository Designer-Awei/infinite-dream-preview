// Fresh/legacy saves: the chest must not even have a DOM hit area until the real stage-2 completion.
const {chromium}=require(process.env.PLAYWRIGHT_MODULE||'../.cache/qa/node_modules/playwright');
const assert=require('node:assert/strict'),fs=require('node:fs');
const url=process.env.PREVIEW_URL||'http://127.0.0.1:9041/',out=process.env.QA_OUT||'.cache/qa/chest-gate';
assert(['localhost','127.0.0.1'].includes(new URL(url).hostname));fs.mkdirSync(out,{recursive:true});
(async()=>{const b=await chromium.launch({channel:'chrome',args:['--mute-audio']});try{
 for(const [width,height,legacy] of [[804,360,false],[568,320,true],[932,430,true],[480,320,false]]){
  const c=await b.newContext({viewport:{width,height},deviceScaleFactor:3,isMobile:true,hasTouch:true});const p=await c.newPage(),errors=[];p.on('pageerror',e=>errors.push(e.message));
  await p.addInitScript(legacy=>{if(localStorage.getItem('qa-seeded'))return;localStorage.setItem('qa-seeded','yes');localStorage.setItem('ai-girls-dungeon-v1',JSON.stringify({name:'QA',sel:'deepseek',chars:legacy?['deepseek','gpt','glm','qwen']:['deepseek','gpt'],seenUnlock:legacy?['glm','qwen']:[],tutorialSeen:true,music:false,sound:false,story:{v:1,high:0,legacy,cinema:false,mineInvite:false,history:{},keep:[],pool:[],shovels:{},notices:[],tips:{pull:true},paid:{},credit:[],compensation:[],warehouse:legacy}}));},legacy);
  await p.goto(url);await p.waitForSelector('.play-btn',{timeout:60000});await p.evaluate(()=>document.fonts.ready);
  const cdp=await c.newCDPSession(p);await cdp.send('Emulation.setCPUThrottlingRate',{rate:16});
  const state=()=>p.evaluate(()=>{const m=JSON.parse(localStorage.getItem('ai-girls-dungeon-v1'));return {high:m.story.high,chest:m.story.chest||null,dom:document.querySelectorAll('.chest-hit,.dream-chest,.chest-sprite').length}});
  for(let high=0;high<=2;high++){
   await p.waitForTimeout(1250); // entrance/crossfade complete before evidence
   assert.equal((await state()).high,high);
   if(high<2){assert.equal((await state()).dom,0);assert.equal((await state()).chest,null);}
   else{assert.equal(await p.locator('button.dream-chest').count(),1);assert.equal(await p.locator('.chest-hit').count(),1);assert((await state()).chest);}
   await p.screenshot({path:`${out}/${width}-${legacy?'legacy':'new'}-${high}.png`});
   // Character redraw must obey the same threshold.
   const target=await p.evaluate(()=>{const l=document.querySelector('.lobby.lb'),id=l.dataset.cid==='gpt'?'deepseek':'gpt';l._selectCard(id==='gpt'?1:0);return id;});await p.waitForFunction(id=>document.querySelector('.lobby.lb').dataset.cid===id&&document.querySelector('.lb-hero img').src.includes('hero_'+id+'.png'),target);await p.waitForTimeout(700);
   assert.equal(await p.locator('.chest-hit').count(),high<2?0:1);
   if(high===2)break;
   // The actual domain transaction used by the real controller's settlement.
   await p.evaluate(async next=>{const S=await import('./js/save.js'),C=await import('./js/campaign.js'),L=await import('./js/lobby.js');S.settleOnce(()=>C.advance(S.load(),next,[],S.mineState(),[]));L.showLobby();},high+1);
   await p.waitForFunction(next=>JSON.parse(localStorage.getItem('ai-girls-dungeon-v1')).story.high===next,high+1);
  }
  // The newly unlocked chest is a real button; after restart it still exists and has no retroactive earnings.
  await p.reload();await p.waitForSelector('button.dream-chest');assert.equal(await p.locator('.chest-hit').count(),1);
  const data=await state();assert(data.chest.stored<120000,'pre-unlock time incorrectly accrued');
  const modal=p.locator('.ttl-new');if(await modal.count())await modal.getByRole('button',{name:'好的',exact:true}).tap();
  await p.locator('button.dream-chest').tap({timeout:15000});await p.waitForSelector('.chest-sheet');assert((await p.locator('.chest-rate').innerText()).includes('60'));assert.deepEqual(errors,[]);
  console.log('PASS',width,height,legacy?'legacy':'fresh','high 0/1 hidden, 2 visible, swap and reload; '+JSON.stringify(data.chest));await c.close();
 }
}finally{await b.close()}})().catch(e=>{console.error(e);process.exit(1)});
