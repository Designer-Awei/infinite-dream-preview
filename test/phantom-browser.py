"""Equip Phantom Dancer via the lobby and test both sides of the dodge window."""
from http.server import SimpleHTTPRequestHandler, ThreadingHTTPServer
from pathlib import Path
import os, threading
from playwright.sync_api import sync_playwright

repo = Path(__file__).resolve().parents[1]
out = Path(os.getenv("QA_OUT", repo / ".cache/phantom"))
out.mkdir(parents=True, exist_ok=True)

class Handler(SimpleHTTPRequestHandler):
    def __init__(self, *args, **kwargs):
        super().__init__(*args, directory=str(repo / "docs"), **kwargs)
    def log_message(self, *args):
        pass

server = ThreadingHTTPServer(("127.0.0.1", 0), Handler)
threading.Thread(target=server.serve_forever, daemon=True).start()
url = os.getenv("PREVIEW_URL", f"http://127.0.0.1:{server.server_port}/")
expected = "冷却-20%，完美闪避+1秒"

# Advance the real player and damage handlers on a controlled clock. Each
# boundary probe starts with a fresh dash and no lingering spawn protection.
probe = """()=>{
  const {game:g, me:p}=__app;
  __app.paused=true;
  g.enemies=[];
  const origin=[p.x,p.y];
  function dash(extra={}) {
    Object.assign(p,{invuln:0,dashT:0,dashCd:0,pdWin:0,pdCd:0,pdDone:false,
      barrier:0,x:origin[0],y:origin[1],...extra});
    p.input.dash=true;
    g.updatePlayer(p,0);
    return [p.pdWin-g.time,p.invuln,p.dashCd,p.dashT].map(n=>+n.toFixed(4));
  }
  function hit(t) {
    const before=g.runStats.perfect||0;
    dash();
    for(let i=0;i<t;i++){g.time+=.01;g.updatePlayer(p,.01)}
    const pool=p.hp+p.shield;
    g.hurt(p,1,{side:'e'});
    const first=[(g.runStats.perfect||0)-before,pool-p.hp-p.shield];
    if(first[0]){
      const lock=p.pdCd-g.time;
      g.hurt(p,1,{side:'e'});
      if(Math.abs(lock-2)>1e-6 || g.runStats.perfect!==before+1 || p.dashCd!==0)
        throw Error('perfect dodge cooldown / duplicate proc');
    }
    return first;
  }
  const times=dash();
  const before=hit(p.title==='phantom'?123:23), after=hit(p.title==='phantom'?125:25);
  const longer=dash({invuln:2})[1];
  const blocked=dash({pdCd:g.time+1})[0]<=0;
  g.curses.push('heavy');
  p.cards.ev_phantom=1;
  const stacked=dash()[2];
  return {title:p.title,times,before,after,longer,blocked,stacked};
}"""

with sync_playwright() as w:
    browser=w.chromium.launch(channel="chrome")
    page=browser.new_page(viewport={"width":804,"height":360})
    errors=[]
    page.on("pageerror",lambda error:errors.append(str(error)))
    page.add_init_script("""if(!localStorage.getItem('ai-girls-dungeon-v1'))
      localStorage.setItem('ai-girls-dungeon-v1',JSON.stringify({name:'预览',tutorialSeen:true,
        music:false,sound:false,titles:{own:{phantom:1,walker:1},seen:['phantom','walker']}}))""")
    for title in ['phantom', 'walker', None]:
        page.goto(url,wait_until="domcontentloaded",timeout=180000)
        page.wait_for_selector(".ttl-entry",timeout=300000)
        page.wait_for_timeout(1200)
        page.click(".ttl-entry")
        row = page.locator('.ttl-row[data-id="'+(title or 'walker')+'"]')
        row.locator('.tr-b').click()
        if title=='phantom':
            assert row.locator('.tr-t b').inner_text()==expected
            assert page.inner_text('.tc-cap')==expected
            page.wait_for_timeout(500)
            page.screenshot(path=str(out/'phantom.png'))
        page.click('.ttl-x button')
        page.click('.play-btn')
        page.wait_for_function("window.__app?.me && __app.game?.map && __dbg.input.enabled", timeout=90000)
        page.wait_for_timeout(500)
        result=page.evaluate(probe)
        print(title,result,flush=True)
        assert result['title']==title
        assert result['times']==([1.24,1.24,1.28,.17] if title=='phantom' else [.24,.24,1.6,.17])
        assert result['before']==[1,0] and result['after']==[0,1]
        assert result['longer']==2 and result['blocked']
        assert result['stacked']==(1.2544 if title=='phantom' else 1.568)
        # Suppress checkpoint restoration only within this disposable test profile.
        page.evaluate("localStorage.removeItem('ai-girls-dungeon-run-v1')")
    assert not errors,errors
    browser.close()
server.shutdown()
