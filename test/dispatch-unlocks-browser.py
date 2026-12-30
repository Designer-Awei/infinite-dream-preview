"""Actual dispatch UI, first-clear handler and save/reload in disposable profiles."""
from pathlib import Path
from http.server import SimpleHTTPRequestHandler, ThreadingHTTPServer
import os, threading
from playwright.sync_api import sync_playwright
repo=Path(__file__).resolve().parents[1];out=Path(os.getenv('QA_OUT',repo/'.cache/dispatch-unlocks'));out.mkdir(parents=True,exist_ok=True)
class Handler(SimpleHTTPRequestHandler):
    def __init__(self,*a,**k):super().__init__(*a,directory=str(repo/'web'),**k)
    def log_message(self,*a):pass
server=ThreadingHTTPServer(('127.0.0.1',0),Handler);threading.Thread(target=server.serve_forever,daemon=True).start()
with sync_playwright() as w:
    b=w.chromium.launch(channel='chrome')
    for legacy in (False,True):
        page=b.new_page(viewport={'width':804,'height':360},device_scale_factor=3,has_touch=True)
        errors=[];page.on('pageerror',lambda e:errors.append(str(e)))
        page.add_init_script("""(()=>{const pets=Array.from({length:3},(_,i)=>({uid:'p'+i,id:'dragon',q:0,stage:1,xp:0,traits:[],t:1}));
        if(!localStorage.getItem('ai-girls-dungeon-v1')){
          localStorage.setItem('ai-girls-dungeon-v1',JSON.stringify({name:'QA',tokens:1000,chars:['deepseek'],sel:'deepseek',seenUnlock:['deepseek'],tutorialSeen:true,sound:false,music:false,pets:{v:2,list:pets,equipped:null,pool:0,eggs:{},slots:[]}}));
          localStorage.setItem('ai-girls-dungeon-world-v1',JSON.stringify({v:1,bossDay:LEGACY?{0:'2025-1-2'}:{},mats:[40,0,0,0,0,0,0]}));
          localStorage.setItem('ai-girls-dungeon-home-v1',JSON.stringify({v:1,lv:{farm:1,hut:0,store:0},slots:LEGACY?[{uid:'p0',mat:2,t:Date.now()-48*3600000,acc:7.5}]:[]}));
        }})()""".replace('LEGACY',str(legacy).lower()))
        page.goto(f'http://127.0.0.1:{server.server_port}/',timeout=120000)
        page.wait_for_selector('.play-btn',timeout=120000)
        begin="""async()=>{const {makeKit}=await import('/js/save.js');__app.begin({mode:'solo',pvp:false,seed:162,players:[{id:1,cid:'deepseek',name:'QA',kit:makeKit('deepseek')}],myId:1,opt:{map:'grass',world:true}});__app.me.invuln=999;}"""
        show="""async()=>{const {showDispatch}=await import('/js/worldui.js');showDispatch(__app.game,__app.me,__app)}"""
        def enter():
            page.evaluate(begin);page.wait_for_function('__app.game?.ws?.home!=null',timeout=120000);page.wait_for_timeout(5000)
            page.evaluate(show);page.wait_for_selector('.hm-disp')
        def kill(i):
            page.locator('.hm-disp .x-btn').click()
            page.evaluate("""async(i)=>{const {worldKilled}=await import('/js/world.js');const g=__app.game,B=g.map.bosses[i];worldKilled(g,{worldBoss:i+1,x:B.x,y:B.y})}""",i)
            page.evaluate(show)
        enter()
        if not legacy:
            assert page.locator('.hm-add:disabled').count()==2
            assert '击败任一区域首领后解锁' in page.inner_text('.hm-disp')
            kill(0)
            assert page.locator('.hm-add:enabled').count()==2
            page.locator('.hm-add').first.click();page.locator('.hm-card').first.click()
            assert page.evaluate('__app.game.ws.home.slots[0].mat')==0
            assert page.locator('.hm-m.locked').count()==6
            assert page.locator('.hm-lock-mark').count()==0
            assert page.locator('.hm-m.locked img').first.evaluate("e=>getComputedStyle(e).filter")=='grayscale(1)'
            assert page.locator('.hm-m:not(.locked) img').first.evaluate("e=>getComputedStyle(e).filter")=='none'
            # locked click does not change the slot even with empty materials.
            page.locator('.hm-m[data-j="2"]').click(force=True)
            assert page.evaluate('__app.game.ws.home.slots[0].mat')==0
            kill(2)
            assert page.locator('.hm-m.locked').count()==5
            page.locator('.hm-m[data-j="2"]').click()
            assert page.evaluate('__app.game.ws.home.slots[0].mat')==2
            assert page.evaluate("JSON.parse(localStorage.getItem('ai-girls-dungeon-world-v1')).bossDay[2]")
            page.screenshot(path=str(out/'first-clear.png'))
            page.reload();page.wait_for_selector('.play-btn',timeout=120000);enter()
            assert page.locator('.hm-m.locked').count()==5
            assert page.evaluate('__app.game.ws.home.slots[0].mat')==2
        else:
            assert page.locator('.hm-m.locked').count()==6
            assert page.locator('.hm-lock-mark').count()==0
            assert page.locator('.hm-m.locked img').first.evaluate("e=>getComputedStyle(e).filter")=='grayscale(1)'
            assert page.locator('.hm-m:not(.locked) img').first.evaluate("e=>getComputedStyle(e).filter")=='none'
            assert '待首通 · 暂停' in page.inner_text('.hm-disp')
            assert page.evaluate('__app.game.ws.home.slots[0].acc')==7.5
            page.screenshot(path=str(out/'locked-legacy.png'))
            page.locator('.hm-disp .hm-foot button').click()
            assert page.evaluate('__app.game.ws.mats[2]')==7
            assert page.evaluate('__app.game.ws.home.slots[0].acc')==.5
            # Opening another slot defaults to grass, not zero-stock locked regions.
            page.locator('.hm-add').click();page.locator('.hm-card').first.click()
            assert page.evaluate('__app.game.ws.home.slots[1].mat')==0
            kill(2)
            assert page.evaluate('__app.game.ws.home.slots[0].acc')<.51
            assert page.locator('.hm-row[data-k="0"] .hm-m.locked').count()==5
            assert '待首通' not in page.locator('.hm-row[data-k="0"] .st-tx').inner_text()
        assert not errors,errors
        print('PASS', 'legacy paused, banked harvest, eligible default, first kill no backdating' if legacy else 'fresh cannot dispatch, per-area unlocking, locked switch blocked, reload',flush=True)
        page.close()
    b.close()
server.shutdown()
