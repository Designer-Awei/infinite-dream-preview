"""Landscape layout, codex and incubation smoke tests on isolated Chrome profiles."""
from http.server import SimpleHTTPRequestHandler,ThreadingHTTPServer
from pathlib import Path
from playwright.sync_api import sync_playwright
import json, os, re, sys, threading
repo=Path(__file__).resolve().parents[1]
root=repo/(sys.argv[1] if len(sys.argv)>1 else 'docs')
out=Path(os.getenv('QA_OUT',repo/'.cache/lobby-update'))
out.mkdir(exist_ok=True,parents=True)
class Handler(SimpleHTTPRequestHandler):
    def __init__(self,*args,**kw): super().__init__(*args,directory=str(root),**kw)
    def log_message(self,*args): pass
server=ThreadingHTTPServer(('127.0.0.1',0), Handler)
threading.Thread(target=server.serve_forever,daemon=True).start()
url=os.getenv('PREVIEW_URL',f'http://127.0.0.1:{server.server_port}/')
ids=['deepseek','gpt','grok','claude','doubao','glm','qwen']
bosses=re.findall('"((?:boss_\\w+|mine:golem))"',(repo/'web/js/codex.js').read_text().split('export const CODEX = [')[1].split('];')[0])
key='ai-girls-dungeon-v1'
def saved():
    return page.evaluate('k=>JSON.parse(localStorage.getItem(k))',key)
def shot(name):
    page.wait_for_timeout(380)
    page.screenshot(path=str(out/(name+'.png')))
def lobby():
    page.wait_for_selector('.rcard.sel',timeout=300000)
    page.wait_for_timeout(1200)
def inspect_cards(active):
    for cid in ids:
        page.evaluate("i=>document.querySelector('.lobby.lb')._selectCard(i)",ids.index(cid))
        page.wait_for_function("id=>document.querySelector('.lobby.lb').dataset.cid===id",arg=cid)
        page.click('.li-more')
        page.wait_for_timeout(350)
        content=page.inner_text('.cd-panel')
        assert '解锁条件' not in content and '被动' not in content and page.locator('.cd-sk').count()==3
        assert ('已激活' in content)==active
        if cid=='glm' and not active: shot('glm')
        if cid=='qwen':
            assert '开源传奇' in content and not re.search(r'\d+点',content)
            shot('detail-core' if active else 'detail-locked')
        for a,b in [(804,360),(667,375),(568,320),(720,360),(740,333),(812,375),
                    (844,390),(896,414),(932,430),(667,451),(1024,460),(1024,768),(1280,720)]:
            page.set_viewport_size({'width':a,'height':b})
            size=page.evaluate("""()=>{
              const [l,r]=document.querySelectorAll('.cd-sec'), body=l.parentElement;
              const lore=l.querySelector('.cd-lore');
              return [body.clientHeight,body.scrollHeight,l.clientHeight,r.clientHeight,
                Math.round(lore.offsetHeight/parseFloat(getComputedStyle(lore).lineHeight)),
                body.parentElement.offsetHeight,body.scrollWidth-body.clientWidth]
            }""")
            if b<=460: assert abs(size[5]-.79*b)<1,(cid,a,b,size)
            if a==568 and cid=='gpt' and not active: shot('small')
            if size[:4]!=[size[0]]*4 or size[6] or (cid=='qwen' and size[4]!=1) or heights.setdefault((a,b),size[5])!=size[5]:
                problems.append((cid,active,a,size))
                shot(f'overflow-{cid}-{active}-{a}')
        page.click('.cd-modal .x-btn')
        page.set_viewport_size({'width':804,'height':360})
    print('panels',active,heights,problems,flush=True)
def codex():
    page.click('.t-codex')
    seen=[]
    for i in range(8):
        page.locator('.cdx-tab').nth(i).click()
        page.wait_for_timeout(200)
        if i==3: shot('colossus')
        for c in page.locator('.cdx-c:has(.cdx-tag.boss)').all():
            t=c.get_attribute('data-t')
            seen.append(t)
            c.screenshot(path=str(out/(t+'.png')))
            span=c.locator('canvas').evaluate("""cv=>{
              let top=72,bottom=0;
              const a=cv.getContext('2d').getImageData(0,0,96,72).data;
              for(let i=3;i<a.length;i+=4)if(a[i]>180){let y=Math.floor(i/384);top=Math.min(y,top);bottom=Math.max(y,bottom)}
              return [top,bottom];
            }""")
            if not 0<span[0]<span[1]<71:problems.append((t,span))
    print('bosses',seen,problems,flush=True)
    assert set(seen)==set(bosses),(seen,bosses)
    page.click('.cdx-x button')
def eggs():
    page.click('.lb-pet')
    for k,mins,cost in [('base',15,50),('ur',30,100),('hur',60,200)]:
        page.click('.wh-egg.e-'+k)
        assert str(mins)+' 分钟' in page.inner_text('.wh-ask') and '星砂 '+str(cost) in page.inner_text('.wh-ask')
        if k=='hur':
            assert page.locator('.wh-ask button').last.is_disabled()
            shot('insufficient')
        page.locator('.wh-ask button').first.click()
    shot('slots')
    before=page.locator('.wh-slot b').all_text_contents()
    page.wait_for_timeout(2150)
    after=page.locator('.wh-slot b').all_text_contents()
    print('timers',before,after,flush=True)
    assert all(a!=b for a,b in zip(before,after))
    assert [s['dur']//60000 for s in saved()['pets']['slots']]==[15,30,60]
    page.locator('.wh-slot').last.click()
    assert page.locator('.wh-ask button').last.is_disabled()
    page.locator('.wh-ask button').first.click()
    page.locator('.wh-slot').first.click()
    shot('speed')
    page.locator('.wh-ask button').last.evaluate('b=>{b.click();b.click()}')
    assert saved()['mine']['stars']==100 and len(saved()['pets']['list'])==1
    page.wait_for_selector('.wh-tap:not(:empty)')
    page.click('.wh-hatch')
    page.click('.wh-egg.e-ur')
    page.locator('.wh-ask button').last.evaluate('b=>{b.click();b.click()}')
    assert saved()['mine']['stars']==0 and len(saved()['pets']['list'])==2
    print('PASS direct and accelerated hatching, double taps',flush=True)
errors=[];problems=[];heights={}
with sync_playwright() as w:
    browser=w.chromium.launch(channel='chrome')
    page=browser.new_page(viewport={'width':804,'height':360},is_mobile=True,has_touch=True)
    page.on('pageerror',lambda e:errors.append(e.stack[:280]))
    seed=dict(name='预览',tokens=623,chars=ids[:2],sel='deepseek',seenUnlock=[],tutorialSeen=True,
              music=False,sound=False,mine={'stars':150},pets={'eggs':dict(base=3,ur=3,hur=3)},
              codex={k:dict(seen=True,kills=3) for k in bosses},titles=dict(own={'phantom':1},seen=['phantom']))
    page.add_init_script("if(!localStorage.getItem('"+key+"'))localStorage.setItem('"+key+"',JSON.stringify("+json.dumps(seed)+"));")
    page.goto(url,wait_until='domcontentloaded',timeout=180000)
    lobby()
    print('entered',url,flush=True)
    inspect_cards(False)
    page.click('.ttl-entry')
    page.click('.ttl-row[data-id=phantom]')
    shot('phantom')
    page.click('.ttl-x button')
    codex()
    eggs()
    seed.update(chars=ids,seenUnlock=ids,cores={k:1 for k in ids},redeemedChars={'qwen':True})
    page.evaluate('s=>localStorage.setItem("ai-girls-dungeon-v1",JSON.stringify(s))',seed)
    page.reload(timeout=120000)
    lobby()
    inspect_cards(True)
    assert not errors and not problems,(errors,problems)
    browser.close()
server.shutdown()
