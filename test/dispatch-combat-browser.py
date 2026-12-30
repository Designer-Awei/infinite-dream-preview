"""Actual Chrome world UI and role skill regression, using a disposable save."""
from pathlib import Path
from http.server import SimpleHTTPRequestHandler, ThreadingHTTPServer
import os,threading
from playwright.sync_api import sync_playwright
repo=Path(__file__).resolve().parents[1];out=Path(os.getenv('QA_OUT',repo/'.cache/dispatch-combat'));out.mkdir(parents=True,exist_ok=True)
class Handler(SimpleHTTPRequestHandler):
    def __init__(self,*a,**k):super().__init__(*a,directory=str(repo/'web'),**k)
    def log_message(self,*a):pass
server=ThreadingHTTPServer(('127.0.0.1',0),Handler);threading.Thread(target=server.serve_forever,daemon=True).start()
with sync_playwright() as w:
    b=w.chromium.launch(channel='chrome')
    page=b.new_page(viewport={'width':804,'height':360},device_scale_factor=3,has_touch=True)
    errors=[];page.on('pageerror',lambda e:errors.append(str(e)))
    page.add_init_script("""(()=>{
      const pets=Array.from({length:5},(_,i)=>({uid:'p'+i,id:'dragon',q:5,skin:'flow',stage:3,xp:1200,traits:[['dmg',20],['rate',20],['cd',20]],t:1}));
      localStorage.setItem('ai-girls-dungeon-v1',JSON.stringify({name:'QA',tokens:1000,chars:['deepseek','gpt','qwen'],sel:'qwen',seenUnlock:['deepseek','gpt','qwen'],tutorialSeen:true,sound:false,music:false,pets:{v:2,list:pets,equipped:null,pool:0,eggs:{},slots:[]}}));
      localStorage.setItem('ai-girls-dungeon-world-v1',JSON.stringify({v:1,bossDay:Object.fromEntries(Array.from({length:7},(_,i)=>[i,'2026-12-1']))}));
      localStorage.setItem('ai-girls-dungeon-home-v1',JSON.stringify({v:1,lv:{farm:4,hut:3,store:3},slots:pets.map((p,i)=>({uid:p.uid,mat:i,t:Date.now()-48*3600000,acc:0}))}));
      })()""")
    page.goto(f'http://127.0.0.1:{server.server_port}/',timeout=150000)
    page.wait_for_selector('.play-btn',timeout=150000)
    page.evaluate("""async()=>{const {makeKit}=await import('/js/save.js');__app.begin({mode:'solo',pvp:false,seed:162,players:[{id:1,cid:'qwen',name:'QA',kit:makeKit('qwen')}],myId:1,opt:{map:'grass',world:true}});__app.me.invuln=999;}""")
    page.wait_for_function('__app.game?.ws?.home?.slots?.length===5',timeout=150000)
    page.evaluate("""async()=>{const {showDispatch}=await import('/js/worldui.js');showDispatch(__app.game,__app.me,__app)}""")
    page.wait_for_selector('.hm-disp')
    assert '29.9' in page.inner_text('.hm-disp .st-sub') and '48' in page.inner_text('.hm-disp .st-sub')
    assert page.locator('.hm-disp .hm-row .st-tx').count()==5
    assert page.locator('.hm-disp .hm-row .st-tx span').all_inner_texts()==['流彩 · 终极 · 6.0/时']*5
    page.screenshot(path=str(out/'dispatch.png'))
    page.locator('.hm-disp .hm-foot button').click()
    assert page.evaluate('__app.game.ws.mats.slice(0,5).every(x=>x>=287)')
    page.locator('.hm-disp .x-btn').click()
    page.evaluate("""async()=>{const {showWorkshop}=await import('/js/worldui.js');showWorkshop(__app.game,__app.me,__app)}""")
    page.wait_for_selector('.wshop-md')
    assert page.locator('.wshop-md .ws-it').count()==12
    assert page.locator('.ws-it[data-id="egg_hur"] .ws-cost').inner_text().replace('\n',' ')=='60 60 80'
    pre=page.evaluate('__app.game.ws.mats[0]')
    page.locator('.ws-it[data-id="pool"] button').click()
    assert page.evaluate('__app.game.ws.mats[0]')==pre-32
    page.screenshot(path=str(out/'workshop.png'));page.locator('.wshop-md .x-btn').click()
    result=page.evaluate("""async()=>{
      const {castSkill}=await import('/js/skills.js'),{CRATE,BARREL}=await import('/js/map.js');
      const g=__app.game,p=__app.me,m=g.map;__app.paused=true;
      const tx=108,ty=148;p.x=tx*32+16;p.y=ty*32+16;g.enemies=[];g.bullets=[];g.timers=[];p.invuln=999;
      for(let y=ty-8;y<=ty+8;y++)for(let x=tx-8;x<=tx+8;x++){let i=y*m.W+x;m.t[i]=0;delete m.crates[i]}
      const place=(x,y,t,hp)=>{const i=(ty+y)*m.W+tx+x;m.t[i]=t;m.crates[i]={hp};return i};
      const crate=place(2,0,CRATE,30),barrel=place(4,2,BARREL,12),outside=place(-3,0,CRATE,30);
      // The standard small-skill entry point schedules the real hit; execute its timer without moving the player.
      castSkill(g,p,'qwen',0,null,1);
      for(const tm of [...g.timers]){g.timers.splice(g.timers.indexOf(tm),1);tm.fn();}
      return {crate:g.map.crates[crate].hp,barrel:g.map.crates[barrel].dead,outside:g.map.crates[outside].hp,barrelTile:g.map.t[barrel]};
    }""")
    assert result=={'crate':18,'barrel':True,'outside':30,'barrelTile':0},result
    assert not errors,errors
    print('PASS actual 804×360 @3x Chrome dispatch, harvest, 12 workshop rows and purchase, world skill with actual barrel explosion',result,flush=True)
    b.close()
server.shutdown()
