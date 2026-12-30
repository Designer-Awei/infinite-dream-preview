"""A guest in the daily rotation can actually be played without owning the hero."""
import os,threading
from datetime import datetime,timezone
from pathlib import Path
from http.server import SimpleHTTPRequestHandler,ThreadingHTTPServer
from playwright.sync_api import sync_playwright
repo=Path(__file__).resolve().parents[1]; out=Path(os.getenv("QA_OUT",repo/".cache/daily-guests")); out.mkdir(parents=True,exist_ok=True)
class Handler(SimpleHTTPRequestHandler):
    def __init__(self,*a,**k):super().__init__(*a,directory=str(repo/"docs"),**k)
    def log_message(self,*a):pass
server=ThreadingHTTPServer(("127.0.0.1",0),Handler)
threading.Thread(target=server.serve_forever,daemon=True).start()
with sync_playwright() as w:
    browser=w.chromium.launch(channel="chrome")
    page=browser.new_page(viewport={"width":804,"height":360},has_touch=True,is_mobile=True,timezone_id="Asia/Shanghai")
    page.clock.set_fixed_time(datetime(2027,1,8,4,0,tzinfo=timezone.utc))
    errors=[];page.on("pageerror",lambda e:errors.append(str(e)))
    page.add_init_script("""if(!localStorage.getItem('ai-girls-dungeon-v1'))localStorage.setItem('ai-girls-dungeon-v1',JSON.stringify({name:'每日测试',tokens:0,stash:0,sel:'deepseek',chars:['deepseek','gpt'],seenUnlock:['deepseek','gpt'],tutorialSeen:true,sound:false,music:false}))""")
    page.goto(os.getenv("PREVIEW_URL",f"http://127.0.0.1:{server.server_port}/"),timeout=180000)
    page.wait_for_selector(".play-btn",timeout=180000);page.wait_for_timeout(1300)
    page.tap(".lm-dots >> text=每日");page.tap(".play-btn")
    page.wait_for_selector(".daily-p")
    assert page.inner_text(".dl-cap b")=="九千问"
    page.screenshot(path=str(out/"daily-unowned-qwen.png"))
    page.get_by_role("button",name="开始挑战").tap()
    page.wait_for_function("window.__app?.me?.cid==='qwen' && document.body.classList.contains('ingame')",timeout=180000)
    saved=page.evaluate("JSON.parse(localStorage.getItem('ai-girls-dungeon-v1'))")
    assert saved["chars"]==["deepseek","gpt"] and saved["sel"]=="deepseek",saved["chars"]
    assert not errors,errors
    print("PASS simulated 2027-01-08 daily: locked Qwen guest selected, challenge launched with Qwen, ownership unchanged",flush=True)
    page.screenshot(path=str(out/"daily-guest-ingame.png"))
    browser.close()
server.shutdown()
