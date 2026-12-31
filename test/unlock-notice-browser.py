"""Verify locked hero notice text, dimmed artwork, and all landscape widths on the shipped bundle."""
import os,threading
from pathlib import Path
from http.server import SimpleHTTPRequestHandler,ThreadingHTTPServer
from playwright.sync_api import sync_playwright
repo=Path(__file__).resolve().parents[1]; out=Path(os.getenv("QA_OUT",repo/".cache/unlock-notice"))
out.mkdir(parents=True,exist_ok=True)
class Handler(SimpleHTTPRequestHandler):
    def __init__(self,*a,**k):super().__init__(*a,directory=str(repo/"docs"),**k)
    def log_message(self,*a):pass
server=ThreadingHTTPServer(("127.0.0.1",0),Handler)
threading.Thread(target=server.serve_forever,daemon=True).start()
url=os.getenv("PREVIEW_URL",f"http://127.0.0.1:{server.server_port}/")
ids=["deepseek","gpt","grok","claude","doubao","glm","qwen"]
cases={"grok":("解锁：草芯0/60·霜晶0/40","大陆 ▶"),"claude":("解锁：主线通关 0/20","去冒险 ▶"),"doubao":("解锁：每日打卡 0/7","去每日 ▶"),"glm":("解锁：主线通关 0/5","去冒险 ▶"),"qwen":("解锁：积攒点 3/20","去兑换 ▶")}
sizes=[(568,320),(640,360),(667,375),(720,360),(740,333),(804,360),(844,390),(896,414),(932,430),(1024,768),(1280,720),(1920,1080)]
with sync_playwright() as w:
    browser=w.chromium.launch(channel="chrome")
    page=browser.new_page(viewport={"width":804,"height":360},is_mobile=True,has_touch=True)
    errors=[]; page.on("pageerror",lambda e:errors.append(str(e)))
    page.add_init_script("""if(!localStorage.getItem('ai-girls-dungeon-v1'))localStorage.setItem('ai-girls-dungeon-v1',JSON.stringify({
      name:'测试',tokens:996,stash:3,sel:'deepseek',chars:['deepseek','gpt'],seenUnlock:['deepseek','gpt'],
      tutorialSeen:true,sound:false,music:false,stats:{kills:65,reactions:7,pulls:1,bossKills:0}
    }))""")
    page.goto(url,timeout=180000); page.wait_for_selector(".rcard.sel",timeout=180000); page.wait_for_timeout(1600)
    def pick(cid):
        page.evaluate("i=>document.querySelector('.lobby.lb')._selectCard(i)",ids.index(cid))
        page.wait_for_function("id=>document.querySelector('.lobby.lb').dataset.cid===id",arg=cid)
        page.wait_for_timeout(450)
        page.wait_for_function("id=>{const h=document.querySelector('.lb-hero');return h.classList.contains('anim')&&h.__anim?.id===id&&h.__anim?.last!==''}",arg=cid)
    def normal():
        txt=page.inner_text(".lb-goal")
        assert not page.locator(".unlock-note").count() and "下一个目标" not in txt and "全部角色已解锁" not in txt and "解锁：" not in txt,txt
    normal()
    issues=[]; tested=0
    for cid,(label,action) in cases.items():
        pick(cid)
        assert page.inner_text(".unlock-note b")==label and page.inner_text(".unlock-note .g-go")==action
        assert page.locator(".lb-hero.dark").count()==1 and page.locator(f".rcard[data-cid={cid}].locked .lock").count()==1
        assert page.locator(".rcard.locked .bar").count()==0
        assert page.locator(".rcard.locked").evaluate_all("""cards=>cards.every(c=>{const lock=c.querySelector('.lock'),icon=lock?.querySelector('.ic');if(!icon||lock.children.length!==1)return false;const a=lock.getBoundingClientRect(),b=icon.getBoundingClientRect();return Math.abs((a.left+a.right-b.left-b.right)/2)<=1&&Math.abs((a.top+a.bottom-b.top-b.bottom)/2)<=1;})""")
        assert page.locator(".play-btn").is_disabled()
        f=page.evaluate("""cid=>{let c=document.querySelector('.lb-hero canvas.lb-anim'), img=document.querySelector('.rcard[data-cid='+cid+'] img:not(.el-ico)'), d=c.getContext('2d').getImageData(0,0,256,256).data;
          return {a:getComputedStyle(c).filter,b:getComputedStyle(img).filter,loaded:img.complete&&img.naturalWidth>0,color:d.some((v,i)=>i%4===0&&v>35&&d[i+3]>0&&Math.max(v,d[i+1],d[i+2])-Math.min(v,d[i+1],d[i+2])>20)}}""",cid)
        assert 'brightness(0.53)' in f['a'] and 'brightness(0.53)' in f['b'] and f['loaded'] and f['color'],f
        for width,height in sizes:
            page.set_viewport_size({"width":width,"height":height})
            page.wait_for_timeout(60)
            box=page.evaluate("""()=>{const n=document.querySelector('.unlock-note'), b=n.querySelector('b'), g=n.querySelector('.g-go'), rect=x=>x.getBoundingClientRect(), range=document.createRange(); range.selectNodeContents(b);
              const t=range.getBoundingClientRect(),r=rect(n),a=rect(g),br=rect(b);return {ok:t.right<=a.left+0.5&&t.left>=r.left&&a.right<=r.right&&t.bottom<=r.bottom&&t.top>=r.top&&t.height<=br.height+1&&b.scrollWidth<=b.clientWidth+1,
              width:r.width,textWidth:t.width,available:a.left-t.left,jump:a.width,font:getComputedStyle(b).fontSize}}""")
            if not box['ok']:issues.append((cid,width,height,box))
            tested+=1
        page.set_viewport_size({"width":804,"height":360}); page.wait_for_timeout(400); page.screenshot(path=str(out/(cid+".png")))
        pick("deepseek"); normal()
    pick("qwen"); page.wait_for_timeout(13000)
    assert page.inner_text(".unlock-note b")==cases["qwen"][0]
    assert "开源大师" in page.inner_text(".lb-name")
    page.click(".li-more"); assert "开源大师" in page.inner_text(".cd-panel"); page.click(".cd-modal .x-btn")
    pick("gpt"); normal()
    assert not page.locator(".lb-hero.dark").count()
    page.screenshot(path=str(out/"owned.png"))
    print("locked layout issues",issues,"groups",tested,flush=True)
    assert not issues and not errors,(issues,errors)
    print("PASS locked notice, full color artwork, pinned and restored, 5 heroes × 12 sizes",flush=True)
    browser.close()
server.shutdown()
