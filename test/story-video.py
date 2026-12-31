from playwright.sync_api import sync_playwright
from pathlib import Path
import json,sys,os
root=Path('.cache/v4/final')
with sync_playwright() as pw:
 b=pw.chromium.launch(channel='chrome',args=['--disable-background-networking'])
 for label,port in [('new',8918),('old',8919)]:
  if len(sys.argv)>1 and label not in sys.argv:continue
  out=root/label;out.mkdir(exist_ok=True,parents=True)
  c=b.new_context(viewport=dict(width=804,height=360),device_scale_factor=3,is_mobile=True,has_touch=True,record_video_dir=str(out),record_video_size=dict(width=804,height=360))
  p=c.new_page();cdp=c.new_cdp_session(p);wid=cdp.send('Browser.getWindowForTarget')['windowId'];cdp.send('Browser.setWindowBounds',dict(windowId=wid,bounds=dict(width=804,height=446)));p.set_default_timeout(7000);video=p.video
  errors=[];p.on("pageerror",lambda e:errors.append(str(e)))
  ev=p.evaluate;wait=p.wait_for_timeout
  def tap(s):p.locator(s).first.tap()
  def snap(name,t=420):
   wait(t);p.screenshot(path=str(out/(name+'.png')),scale='css');print(label,name,errors,flush=True)
   assert not errors
  pets=[dict(uid='pet'+str(i),id='dragon',stage=1,xp=i,q=2,traits=[['dmg',1]]) for i in range(3)]
  data=dict(name="星海漫游",sel="deepseek",chars=['deepseek','gpt','doubao'],seenUnlock=['deepseek','gpt','doubao'],tutorialSeen=True,music=False,sound=False,tokens=2000,mine=dict(stars=999),pets=dict(v=2,list=pets,slots=[],eggs=dict(base=1)))
  p.add_init_script("if(!localStorage.getItem('ai-girls-dungeon-v1'))localStorage.setItem('ai-girls-dungeon-v1',JSON.stringify("+json.dumps(data)+"))")
  try:
   p.goto('http://127.0.0.1:'+str(port)+'/');p.wait_for_selector('.play-btn');wait(1000)
   ev("""async()=>{window.a=__app;window.S=await import('./js/save.js');window.L=await import('./js/lobby.js');window.D=await import('./js/data.js');window.m=S.load();for(const t of D.GACHA.pool)if(!t.card)m.talents[t.id]=1;
   S.setLoadout(m.sel,[null,null]);S.save();L.showLobby();
   window.t0=performance.now();window.frames=[];let prev=t0;function sample(t){frames.push(t-prev);prev=t;requestAnimationFrame(sample)}requestAnimationFrame(sample)}""")
   snap('lobby',1300)
   tap('.li-kit');tap('.kcard:not(.no)');p.locator('.kcard:not(.no)').nth(1).tap()
   assert ev("S.loadoutOf(m.sel).filter(Boolean).length===2")
   snap('kit')
   scroll=p.locator('.kp-grid');box=scroll.bounding_box()
   p.mouse.move(box['x']+40,box['y']+15);p.mouse.wheel(0,270);wait(300)
   assert scroll.evaluate("e=>e.scrollHeight<=e.clientHeight||e.scrollTop>0")
   tap('.kit-modal .x-btn');ev('S.setLoadout(m.sel,[null,null]);m.talents={};S.save()')
   tap('.set-btn');snap('settings');p.touchscreen.tap(4,5)
   ev("L.showLobby()");tap('.codex-btn');snap('codex');p.touchscreen.tap(4,5)
   ev("L.showLobby();L.showCharDetail(m.sel)");snap('role');p.touchscreen.tap(4,5)
   ev("L.showLobby()");tap('.lb-pet');snap('pets')
   tap('.wh-egg.e-base');tap('.wh-ask button:has-text("直接孵化")')
   p.wait_for_selector('.wh-tap:not(:empty)');snap('hatch');tap('.wh-hatch')
   tap('.wh-card[data-uid="pet0"]');tap('.wh-detail button:has-text("融合")');tap('.wh-card[data-uid="pet1"]')
   snap('fuse');tap('.wh-fuse .pink');p.wait_for_selector('.wh-tap:not(:empty)');tap('.wh-hatch')
   assert ev("m.pets.list.length===3")
   tap('.wh-card[data-uid="pet2"]');tap('.wh-rel');tap('.wh-rel');assert ev('m.pets.list.length===2')
   tap('.wh-modal .back-btn');tap('.t-gacha');tap('.pull-btn.pink');snap('pull',1950);tap('.pv-skip');p.wait_for_selector('.pv-foot.show');snap('ten',550);tap('.pv-foot button');wait(700)
   assert ev("m.stats.pulls===10")
   ev("m.seenUnlock=m.chars.slice();S.save();L.showLobby()");wait(1050)
   if label=='new':
    ev("m.story.high=2;S.save();L.showLobby()");wait(430)
    tap('.dream-chest');snap('empty');tap('.chest-sheet header button')
    ev("m.story.chest.at-=86400000");tap('.dream-chest');snap('full')
    tap('.chest-sheet footer button');snap('loot',900);p.wait_for_selector('.chest-sheet',state='detached');wait(550)
    ev("m.story.high=0;m.story.chest=null;S.save();L.showLobby()");wait(650)
   ev('window.start=performance.now()')
   tap('.play-btn');p.wait_for_function("a.game&&!document.querySelector('.doors')",timeout=22000)
   print(label,'entry ms',ev('Math.round(performance.now()-start)'),flush=True)
   p.keyboard.down('d');wait(400);p.keyboard.up('d');snap('fight')
   ev("window.g=a.game;window.me=a.me;g.enemies=[];g.roomCleared();g.openChest(me)")
   p.wait_for_selector('.card2');snap('cards',720);tap('.card2');wait(1050)
   ev("""()=>{const q=(g.portals||[g.portal])[0];if(!q)throw Error(g.phase);me.x=q.x;me.y=q.y;window.from=[me.x,me.y];window.enter=performance.now()}""")
   p.wait_for_function('g.leaving');p.keyboard.down('d');wait(300)
   delta=ev("Math.hypot(me.x-from[0],me.y-from[1])");p.keyboard.up('d')
   p.wait_for_function('g.roomIdx===1')
   print(label,'portal offset',delta,'ms',ev('performance.now()-enter'),flush=True)
   if label=='new':assert delta<.1
   snap('next')
   for event in ['merchant','bloodpact','gamble']:
    ev("""id=>{g.loadRoom(1,{kind:'event',event:id,waves:[]});me.coins=100;me.x=g.npc.x;me.y=g.npc.y;g.onUi("event")}""",event)
    snap(event)
    if event=='gamble':tap('.ev-opts button');snap('dice',2100);tap('.ev-opts button.gray')
    else: tap('.ev-leave')
    wait(320)
   ev("""()=>{a.paused=false;g.opt.noRift=true;while(g.roomIdx<6){g.advance(g.routeNext()[0]);}g.spawnWave()}""")
   snap('boss',1200)
   ev("g.enemies.filter(e=>!e.dead).forEach(e=>g.kill(e,me));g.roomCleared();g.victory()")
   snap('result',1300)
   print(label,ev("()=>{let f=frames.slice(4).sort((a,b)=>a-b);return {n:f.length,p95:f[Math.floor(.95*f.length)],long:f.filter(t=>t>50).length}}"),flush=True)
  finally:
   print(p.locator('body').inner_text()[-130:],errors,flush=True);path=Path(video.path());c.close();path.replace(root/(label+".webm"))
