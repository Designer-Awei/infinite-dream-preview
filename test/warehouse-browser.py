"""Warehouse migration and real egg controls. Only isolated browser profiles."""
import os,threading
from pathlib import Path
from http.server import SimpleHTTPRequestHandler,ThreadingHTTPServer
from playwright.sync_api import sync_playwright

repo=Path(__file__).resolve().parents[1]
out=Path(os.getenv('QA_OUT',repo/'.cache/warehouse'))
out.mkdir(parents=True,exist_ok=True)
class Handler(SimpleHTTPRequestHandler):
    def __init__(self,*a,**kw):super().__init__(*a,directory=str(repo/os.getenv('WAREHOUSE_ROOT','docs')),**kw)
    def log_message(self,*a):pass
server=ThreadingHTTPServer(('127.0.0.1',0),Handler)
threading.Thread(target=server.serve_forever,daemon=True).start()
url=os.getenv('PREVIEW_URL',f'http://127.0.0.1:{server.server_port}/')
key='ai-girls-dungeon-v1'
def saved():
    return page.evaluate("key=>JSON.parse(localStorage.getItem(key))",key)
def open_bag():
    page.wait_for_selector('.lb-pet',timeout=180000)
    page.wait_for_timeout(920)
    for _ in range(6):
        popup=page.locator('.ttl-new')
        if not popup.count():break
        popup.get_by_role('button',name='好的').click()
        page.wait_for_timeout(220)
    page.click('.lb-pet')
    page.wait_for_selector('.wh-grid .wh-card')
def inventory(n,eggs,ready=False):
    pets=[dict(uid=f'pet{i:02}',id='dragon',stage=1,xp=i,q=5 if i<5 else 2,
               traits=[['dmg',10],['rate',10]]+([['cd',10]] if i<5 else [])) for i in range(n)]
    if n>27:pets[-1].update(q=0,xp=9,lock=True)
    data=dict(name='仓库测试',tutorialSeen=True,sound=False,music=False,tokens=11,chars=['deepseek','gpt'],
        seenUnlock=['deepseek','gpt'],sel='deepseek',mine=dict(stars=400),pets=dict(v=2,list=pets,
        equipped=pets[-1]['uid'] if n>27 else 'pet00',pool=999996,items=dict(ur=2,hur=1),
        eggs=dict(zip(['base','ur','hur'],eggs)),slots=[dict(kind='base',t0=42,dur=900000)] if ready else []))
    page.evaluate('([k,d])=>localStorage.setItem(k,JSON.stringify(d))',[key,data])
    page.reload(timeout=120000)
    open_bag()
    assert page.inner_text('.wh-cap')==str(min(n,27))+'/27'
    assert page.locator('.wh-grid [data-uid]').count()==min(n,27)
    assert page.locator('.wh-egg b').all_text_contents()==['普通','稀有','史诗']
    assert page.locator('.wh-egg .wh-n').all_text_contents()==['×'+str(x) for x in eggs]
    assert page.locator('.wh-egg').evaluate_all("""cards=>cards.map((e,i)=>{
      const gray=e.classList.contains('none');
      if (e.parentElement.children[i]!==e || gray!==getComputedStyle(e).filter.includes('grayscale') ||
        getComputedStyle(e.querySelector('img')).animationName!=='none')throw Error('egg style');
      return gray;
    })""")==[not x for x in eggs]
def shot(label):
    page.wait_for_timeout(200)
    page.screenshot(path=str(out/(label+'.png')))
def layout():
    return page.evaluate("""()=>{
      const box=s=>document.querySelector(s).getBoundingClientRect();
      const left=box('.back-btn'),cap=box('.wh-cap'),dex=box('.wh-hbtn'),wallet=box('.wh-wallet');
      const a=box('.wh-egg'),b=box('.wh-egg.e-hur'),pet=box('.wh-card[data-uid]');
      return {first:[pet.x,pet.y],ok:left.right<=cap.left && cap.right<=dex.left && dex.right<=wallet.left &&
        wallet.right<=innerWidth+1 && cap.top>=0 && cap.bottom<box('.wh-body').top+2 && a.y===b.y};
    }""")
with sync_playwright() as pw:
    browser=pw.chromium.launch(channel='chrome')
    page=browser.new_page(viewport={'width':804,'height':360},is_mobile=True,has_touch=True)
    errors=[]
    page.on('pageerror',lambda e:errors.append(str(e)))
    page.goto(url,timeout=180000)
    page.wait_for_selector('.play-btn',timeout=180000)
    inventory(26,[0,0,0])
    first=layout()['first']
    shot('empty-eggs')
    inventory(26,[1,1,1])
    assert layout()['first']==first
    bad=[]
    for w,h in [(568,320),(667,375),(896,414),(1024,768),(1280,720),(804,360)]:
        page.set_viewport_size(dict(width=w,height=h))
        shot(f'cards-{w}')
        if not layout()['ok']:bad.append((w,h,layout()))
    print('layout issues',bad,flush=True)
    page.click('.wh-egg.e-ur')
    page.locator('.wh-ask button').first.evaluate('b=>{b.click();b.click()}')
    assert saved()['pets']['eggs']['ur']==0 and layout()['first']==first
    assert page.locator('.wh-egg.e-ur.none').count()==1
    shot('last-spot-unreserved')
    for kind in ('hur','base'):
        page.click('.wh-egg.e-'+kind)
        assert page.get_by_role('button',name='直接孵化').is_enabled()
        page.get_by_role('button',name='放入槽位').click()
    assert len([x for x in saved()['pets']['slots'] if x])==3
    page.locator('.wh-slot').first.click()
    page.locator('.wh-ask button').last.evaluate('b=>{b.click();b.click()}')
    assert saved()['mine']['stars']==300 and len(saved()['pets']['list'])==27
    page.wait_for_selector('.wh-tap:not(:empty)')
    page.click('.wh-hatch')
    assert page.inner_text('.wh-cap')=='27/27'
    # At full inventory all three timers may start, but neither direct hatch
    # nor claiming an already-ready egg may create a 28th pet.
    inventory(27,[2,2,2])
    for kind in ('base','ur','hur'):
        page.click('.wh-egg.e-'+kind)
        assert page.get_by_role('button',name='直接孵化').is_disabled()
        page.get_by_role('button',name='放入槽位').click()
    assert len(saved()['pets']['list'])==27 and all(saved()['pets']['slots'])
    page.click('.wh-egg.e-base')
    assert page.get_by_role('button',name='放入槽位').is_disabled()
    assert page.get_by_role('button',name='直接孵化').is_disabled()
    page.locator('.wh-ask').click(position={'x':5,'y':5})
    page.locator('.wh-slot').first.click()
    assert page.get_by_role('button',name='加速完成').is_enabled()
    page.get_by_role('button',name='加速完成').evaluate('b=>{b.click();b.click()}')
    assert saved()['mine']['stars']==350 and len(saved()['pets']['list'])==27
    assert page.locator('.wh-slot').first.inner_text()=='待空位'
    assert not page.locator('.wh-hatch').count()
    s=saved()
    page.locator('.wh-slot').first.click()
    assert saved()==s
    shot('full-three-slots')
    page.reload(timeout=120000);open_bag()
    assert saved()['pets']==s['pets'] and saved()['mine']['stars']==350
    page.locator('.wh-card[data-uid="pet10"]').click()
    page.locator('.wh-detail .wh-rel').click();page.locator('.wh-detail .wh-rel').click()
    page.wait_for_function("document.querySelector('.wh-cap').textContent==='26/27'")
    page.locator('.wh-slot').first.click()
    assert len(saved()['pets']['list'])==27 and saved()['pets']['slots'][0] is None and all(saved()['pets']['slots'][1:])
    assert saved()['mine']['stars']==350
    inventory(28,[1,0,1],True)
    s=saved()
    assert s['pets']['equipped'] is None and s['pets']['pool']==1000100
    assert sum(p['q']==5 for p in s['pets']['list'])==5
    page.locator('.wh-slot').first.click()
    page.click('.wh-egg.e-base')
    assert page.get_by_role('button',name='放入槽位').is_enabled() and page.get_by_role('button',name='直接孵化').is_disabled()
    page.locator('.wh-ask').click(position={'x':5,'y':5})
    assert not page.locator('.wh-ask,.wh-hatch').count()
    assert saved()['pets']==s['pets'] and saved()['mine']['stars']==400
    shot('full')
    page.reload(timeout=120000)
    open_bag()
    assert saved()['pets']==s['pets']
    page.locator('.wh-card[data-uid="pet10"]').click()
    page.locator('.wh-detail .wh-rel').click()
    page.locator('.wh-detail .wh-rel').click()
    page.wait_for_function("document.querySelector('.wh-cap').textContent==='26/27'")
    page.locator('.wh-slot').first.click()
    assert len(saved()['pets']['list'])==27 and saved()['pets']['slots'][0] is None
    assert saved()['pets']['pool']==1000405 and saved()['mine']['stars']==400
    assert not errors and not bad,(errors,bad)
    print('PASS',url,'26/27/28, five rainbows, 0/1 eggs, three independent incubation slots, double clicks, full, reload, release and claim',flush=True)
    browser.close()
server.shutdown()
