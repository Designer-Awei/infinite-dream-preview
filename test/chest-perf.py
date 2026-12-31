"""Isolated Chrome source test. Set PREVIEW_URL to a loopback web/ server.
CPU_RATE=16 by default. RECORD=1 records at normal speed in a separate run.
"""
from pathlib import Path
from urllib.parse import urlparse
import json, os, time
from playwright.sync_api import sync_playwright

url=os.getenv("PREVIEW_URL","http://127.0.0.1:8918/")
assert urlparse(url).hostname in ("localhost","127.0.0.1")
record=os.getenv("RECORD")=="1"
rate=1 if record else int(os.getenv("CPU_RATE","16"))
out=Path(os.getenv("QA_OUT",".cache/chest-perf"))
out.mkdir(parents=True,exist_ok=True)
size=dict(width=804,height=360)
with sync_playwright() as pw:
    browser=pw.chromium.launch(channel="chrome")
    ctx=browser.new_context(viewport=size,device_scale_factor=3,is_mobile=True,has_touch=True,
        **(dict(record_video_dir=str(out),record_video_size=size) if record else {}))
    p=ctx.new_page()
    cdp=ctx.new_cdp_session(p)
    wid=cdp.send("Browser.getWindowForTarget")["windowId"]
    cdp.send("Browser.setWindowBounds",dict(windowId=wid,bounds=dict(width=804,height=446)))
    errors=[]
    p.on("pageerror",lambda e:errors.append(str(e)))
    p.set_default_timeout(12000)
    video=p.video
    ev=p.evaluate
    wait=p.wait_for_timeout
    results=[]
    def tap(selector):
        p.locator(selector).first.tap()
    def start(name):
        print(name,round(time.monotonic()-begin,3),round(ev("performance.now()")),flush=True)
        ev("window.samples=[]")
    def stats(name):
        values=ev("samples.slice()")
        assert len(values)>10 and not errors,errors
        values.sort()
        data=dict(state=name,seconds=round(sum(values)/1000,2),frames=len(values),
            p50=round(values[len(values)//2],2),p95=round(values[int(len(values)*.95)],2),
            worst=round(values[-1],2),over25=sum(v>25 for v in values),over50=sum(v>50 for v in values))
        results.append(data)
        print(json.dumps(data),flush=True)
    try:
        p.goto(url)
        p.wait_for_selector(".play-btn")
        ev("""async()=>{
          const S=await import('./js/save.js'),L=await import('./js/lobby.js'),C=await import('./js/campaign.js');
          const m=S.load();Object.assign(m,{tutorialSeen:true,name:'星海漫游',sound:false,music:false});
          Object.assign(m.story,{high:20,warehouse:true,firstEgg:{kind:'base',source:'主线'}});S.checkUnlocks();m.seenUnlock=[...new Set([...m.seenUnlock,...m.chars])];
          localStorage.setItem("ai-girls-dungeon-world-v1",JSON.stringify({v:1,bossDay:{0:"2026-12-01",4:"2026-12-01",3:"2026-12-01"}}));
          window.setHours=(h,loot={})=>{
            const now=Date.now();m.story.chest=null;C.tickChest(m,now-h*3600000);
            C.tickChest(m,now,[0,4,3],()=>.99);m.story.chest.loot=loot;S.save();L.showLobby();
          };
          window.samples=[];let last=performance.now();
          requestAnimationFrame(function sample(t){samples.push(t-last);last=t;requestAnimationFrame(sample)});
        }""")
        ev("""()=>{
          window.slow=[];
          if(PerformanceObserver.supportedEntryTypes.includes('long-animation-frame')){
            new PerformanceObserver(list=>{
              for(const e of list.getEntries())slow.push({start:e.startTime,ms:e.duration,
                layout:e.styleAndLayoutStart?e.startTime+e.duration-e.styleAndLayoutStart:0,
                scripts:e.scripts.map(s=>[s.sourceURL.split('/').pop(),s.sourceFunctionName,s.invoker,s.duration])});
            }).observe({type:'long-animation-frame'});
          }
        }""")
        cdp.send("Emulation.setCPUThrottlingRate",dict(rate=rate))
        print("CPU",rate,"record",record,flush=True)
        begin=time.monotonic()
        for state,setup in [("idle","setHours(0)"),("ready","setHours(11/3)"),
                            ("full","setHours(24,{ur:1,flow:2,stash:1,mat4:1,mat3:1})")]:
            ev(setup)
            wait(1500)
            start(state)
            wait(14200)
            stats(state)
        start("open")
        tap(".dream-chest.full")
        wait(1650)
        stats("open")
        start("help")
        tap(".chest-sheet .mh-help")
        wait(1800)
        tap(".chest-rules header button")
        wait(700)
        stats("help")
        start("claim-close")
        tap(".chest-sheet footer button")
        p.locator(".chest-sheet").wait_for(state="detached")
        wait(3180)
        stats("claim-close")
        start("claimed")
        wait(14200)
        stats("claimed")
        tap(".dream-chest")
        wait(950)
        assert p.locator(".chest-sheet footer button").is_disabled()
        tap(".chest-sheet header button")
        wait(550)
        assert not errors,errors
        (out/"samples.json").write_text(json.dumps(dict(cpu=rate,record=record,states=results),indent=2))
        (out/"long-frames.json").write_text(json.dumps(ev("slow"),indent=2))
        print("PASS",round(time.monotonic()-begin,2),flush=True)
    finally:
        ctx.close()
        if video:Path(video.path()).replace(out/"demo.webm")
        browser.close()
