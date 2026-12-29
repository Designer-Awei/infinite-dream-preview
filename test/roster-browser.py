"""Exercise the lobby on touch and desktop Chrome, using isolated saves."""
from http.server import SimpleHTTPRequestHandler, ThreadingHTTPServer
from pathlib import Path
from playwright.sync_api import sync_playwright
import json, os, sys, threading

repo = Path(__file__).resolve().parents[1]
root = repo / (sys.argv[1] if len(sys.argv)>1 else 'docs')
out = Path(os.getenv('ROSTER_OUT',repo/'.cache/roster-test'))
out.mkdir(exist_ok=True,parents=True)
class Handler(SimpleHTTPRequestHandler):
    def __init__(self,*args,**kwargs): super().__init__(*args,directory=str(root),**kwargs)
    def log_message(self,*args): pass
server=ThreadingHTTPServer(('127.0.0.1',0), Handler)
threading.Thread(target=server.serve_forever, daemon=True).start()

def inspect(expected=None):
    page.wait_for_timeout(490)
    check=page.evaluate("""()=>{
      const root=document.querySelector('.lb-roster'), r=root.getBoundingClientRect();
      const cards=Array.from(root.children,c=>{
        const b=c.getBoundingClientRect();
        return {id:c.dataset.cid||c.querySelector(".nm").textContent,x:b.x,right:b.right,top:b.top,bottom:b.bottom,sel:c.classList.contains('sel')}
      }).filter(b=>b.right>r.left+.1 && b.x<r.right-.1).sort((a,b)=>a.x-b.x);
      const tx=document.querySelector('.unlock-note b');
      return {ids:cards.map(c=>c.id),selected:cards.filter(c=>c.sel).map(c=>c.id),
        fit:Math.abs(cards[0].x-r.left)<.1 && Math.abs(cards.at(-1).right-r.right)<.1 &&
          cards.every(c=>c.top>=r.top && c.bottom<=r.bottom) && (!tx||tx.scrollWidth<=tx.clientWidth+1),
        hero:document.querySelector('.lobby.lb').dataset.cid,notice:tx?.textContent};
    }""")
    assert len(set(check['ids']))==len(check['ids'])==5 and check['fit'],check
    cid=check['ids'][2]
    assert not errors,errors
    assert check['selected']==[cid] and check['hero']==cid and (not expected or cid==expected),check
    print(check['ids'],check.get('notice'),flush=True)
    return cid

def pick(cid):
    page.locator(f'.rcard[data-cid="{cid}"]').tap()
    inspect(cid)

def shot(name):
    page.wait_for_timeout(600)
    page.screenshot(path=str(out/(name+'.png')))

def swipe(dx,cancel=False):
    b=page.locator('.lb-roster').bounding_box()
    x=b['x']+b['width']/2
    y=b['y']+b['height']/2
    for i in range(7):
        cdp.send('Input.dispatchTouchEvent',{'type':'touchMove' if i else 'touchStart',
                    'touchPoints':[{'x':x+dx*i/6,'y':y}]})
    cdp.send('Input.dispatchTouchEvent',{'type':'touchCancel' if cancel else 'touchEnd','touchPoints':[]})

with sync_playwright() as w:
    browser=w.chromium.launch(channel='chrome')
    page=browser.new_page(viewport={'width':804,'height':360},has_touch=True,is_mobile=True)
    errors=[]
    page.on('pageerror',lambda e:errors.append(e.stack[:350]))
    cdp=page.context.new_cdp_session(page)
    page.add_init_script("""if(!localStorage.getItem('ai-girls-dungeon-v1'))
      localStorage.setItem('ai-girls-dungeon-v1',JSON.stringify({name:'预览',tokens:623,stash:19,
        sel:'qwen',chars:['deepseek','gpt','qwen'],characterXP:{qwen:46},cores:{qwen:1},
        seenUnlock:[],tutorialSeen:true,music:false,sound:false,stats:{kills:65,reactions:7,pulls:1}}))""")
    page.goto(os.getenv('PREVIEW_URL',f'http://127.0.0.1:{server.server_port}/'),wait_until='domcontentloaded',timeout=180000)
    page.set_default_timeout(9000)
    page.wait_for_selector('.rcard.sel',timeout=180000)
    page.wait_for_timeout(1300)
    inspect('deepseek')
    assert page.locator('.lb-roster .rcard').count()==8
    assert page.locator('.rcard[data-cid=qwen] + .soon .nm').inner_text()=='双子星'
    page.tap('.rcard.soon')
    page.get_by_text('双子星 · 新角色筹备中，敬请期待',exact=True).wait_for()
    shot('twins')
    inspect('deepseek')
    assert page.locator('.play-btn').is_enabled()
    page.locator('.rcard.sel').press('ArrowLeft')
    inspect('qwen')
    page.tap('.rcard.soon')
    inspect('qwen')
    assert page.locator('.play-btn').is_disabled()
    page.locator('.rcard.sel').press('ArrowRight')
    inspect('deepseek')
    page.locator('.rcard.sel').hover()
    for dx,expected in [(-90,'qwen'),(90,'deepseek')]:
        page.mouse.wheel(dx,0)
        inspect(expected)
    swipe(3)
    inspect('deepseek')
    swipe(74,True)
    inspect('deepseek')
    pick('qwen')
    shot('locked')
    assert page.locator('.play-btn').is_disabled()
    page.tap('.unlock-note')
    assert page.locator('[data-w="char_qwen"] button').is_disabled()
    shot('stash')
    page.mouse.click(4,4)
    pick('glm')
    page.tap('.lm-dots >> text=每日')
    page.tap('.unlock-note')
    inspect('deepseek')
    assert page.locator('.mcard.on').get_attribute('data-id')=='grass'
    assert page.locator('.play-btn').is_enabled()
    pick('grok')
    shot('grok')
    page.tap('.unlock-note')
    inspect('deepseek')
    pick('gpt')
    pick('claude')
    assert '元素反应' in page.inner_text('.unlock-note')
    pick('doubao')
    page.tap('.unlock-note')
    page.wait_for_selector('.stashbar')
    page.tap('.back-btn')
    page.wait_for_timeout(600)
    inspect('gpt')
    for n in [96,-106,95,100,-97]:
        swipe(n)
        inspect()
    for width,height in [(568,320),(667,375),(932,430),(1280,720),(1920,1080)]:
        page.set_viewport_size({'width':width,'height':height})
        inspect()
    for _ in range(7):
        page.locator('.rcard.sel').press('ArrowRight')
        inspect()
    save=page.evaluate("JSON.parse(localStorage.getItem('ai-girls-dungeon-v1'))")
    assert save['characterXP']['qwen']==46 and save['cores']['qwen'] and save['stash']==19
    assert 'qwen' not in save['chars'] and not errors,errors
    save.update(stash=45,sel='deepseek')
    page.evaluate("m=>localStorage.setItem('ai-girls-dungeon-v1',JSON.stringify(m))",save)
    page.reload()
    page.wait_for_selector('.rcard.sel',timeout=180000)
    page.wait_for_timeout(1150)
    pick('qwen')
    page.tap('.unlock-note')
    page.locator('[data-w="char_qwen"] .st-go').evaluate("b=>{b.click();b.click()}")
    page.tap('.unlock-pop button')
    page.reload()
    page.wait_for_selector('.rcard.sel',timeout=180000)
    page.wait_for_timeout(1150)
    inspect('qwen')
    assert '开源传奇' in page.inner_text('.lb-name')
    assert page.locator('.play-btn').is_enabled()
    save=page.evaluate("JSON.parse(localStorage.getItem('ai-girls-dungeon-v1'))")
    assert save['chars'].count('qwen')==1 and save['stash']==25 and save['characterXP']['qwen']==46
    page.tap('.t-gacha')
    page.tap('.stashbar')
    assert page.locator('[data-w="char_qwen"] .st-go').is_disabled()
    assert '已拥有' in page.inner_text('[data-w="char_qwen"]')
    assert not errors,errors
    browser.close()
server.shutdown()
