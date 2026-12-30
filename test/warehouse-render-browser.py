"""Isolated 22/27-pet regression for hatch rendering, stable DOM and static cards."""
import json, os, sys, threading
from pathlib import Path
from http.server import SimpleHTTPRequestHandler, ThreadingHTTPServer
from playwright.sync_api import sync_playwright
repo=Path(__file__).resolve().parents[1]
baseline='--baseline' in sys.argv
root=repo/('docs' if baseline or '--built' in sys.argv else 'web')
out=Path(os.getenv('QA_OUT',repo/'.cache/warehouse-render'));out.mkdir(parents=True,exist_ok=True)
class Handler(SimpleHTTPRequestHandler):
    def __init__(self,*a,**k):super().__init__(*a,directory=str(root),**k)
    def log_message(self,*a):pass
server=ThreadingHTTPServer(('127.0.0.1',0),Handler);threading.Thread(target=server.serve_forever,daemon=True).start()
with sync_playwright() as w:
    b=w.chromium.launch(channel='chrome')
    for n in ([22] if baseline else [22,27]):
        page=b.new_page(viewport={'width':804,'height':360},device_scale_factor=3,is_mobile=True,has_touch=True)
        errors=[];page.on('pageerror',lambda e:errors.append(str(e)))
        page.add_init_script("""(()=>{
          const make=document.createElement.bind(document);window.__whCanvasCount=0;document.createElement=function(tag,...args){if(tag.toLowerCase()==='canvas')window.__whCanvasCount++;return make(tag,...args)};
          const n=COUNT,ids=['dragon','fox','phoenix'],skins=['frost','gold','flow','shadow'];
          const list=Array.from({length:n},(_,i)=>({uid:'p'+i,id:ids[i%3],stage:i<8?3:1+i%3,xp:i<8?1200:0,q:i<5?5:3+i%2,skin:i<5?'flow':i%2?'gold':null,lock:i<7,traits:i<5?[['dmg',20],['rate',20],['cd',20]]:[['dmg',10],['rate',10]],t:i+1}));
          localStorage.setItem('ai-girls-dungeon-v1',JSON.stringify({name:'QA',chars:['deepseek','gpt','qwen'],sel:'qwen',seenUnlock:['deepseek','gpt','qwen'],tutorialSeen:true,sound:false,music:false,mine:{stars:400},pets:{v:2,list,equipped:'p0',pool:6331,items:{ur:62,hur:75},eggs:{base:0,ur:5,hur:36},slots:[]}}));
        })""".replace('COUNT',str(n)) + '()')
        page.goto(f'http://127.0.0.1:{server.server_port}/',timeout=180000)
        page.wait_for_selector('.lb-pet',timeout=180000);page.wait_for_timeout(1000)
        for _ in range(8):
            popup=page.locator('.ttl-new')
            if not popup.count(): break
            popup.get_by_role('button',name='好的').click();page.wait_for_timeout(250)
        page.tap('.lb-pet');page.wait_for_selector('.wh-card[data-uid]');page.wait_for_timeout(1200)
        if os.getenv('CPU_RATE'):page.context.new_cdp_session(page).send('Emulation.setCPUThrottlingRate',{'rate':float(os.environ['CPU_RATE'])})
        page.evaluate("""()=>{window.__whStartCount=window.__whCanvasCount;window.__oldEggs=[...document.querySelectorAll('.wh-egg')];window.__oldPets=[...document.querySelectorAll('.wh-grid [data-uid]')];window.__deltas=[];window.__measure=true;let last=performance.now();function loop(t){if(!window.__measure)return;window.__deltas.push(t-last);last=t;requestAnimationFrame(loop)}requestAnimationFrame(loop)}""")
        if n==22:
            page.tap('.wh-egg.e-hur');page.get_by_role('button',name='放入槽位').tap()
            assert page.inner_text('.wh-egg.e-hur .wh-n')=='×35'
        else:
            page.tap('.wh-egg.e-hur')
            assert not page.locator('.wh-ask').count()
        for i in range(18):
            # Touch selection of visible cards repeatedly; avoid needing scroll/re-layout for test.
            page.locator('.wh-grid [data-uid]').nth(i%5).tap()
            page.wait_for_timeout(60)
        page.wait_for_timeout(3100)
        metrics=page.evaluate("""async()=>{
          window.__measure=false;
          const eggs=[...document.querySelectorAll('.wh-egg')],pets=[...document.querySelectorAll('.wh-grid [data-uid]')],sl=document.querySelector('.wh-slot');
          async function pixels(el){const a=el.querySelector('img,canvas'); if(!a)return 0;if(a.tagName==='IMG')await a.decode();const c=document.createElement('canvas');c.width=24;c.height=30;const g=c.getContext('2d');g.drawImage(a,0,0,24,30);return g.getImageData(0,0,24,30).data.filter((v,i)=>i%4===3&&v>0).length;}
          const allocations=window.__whCanvasCount-window.__whStartCount;
          const frames=window.__deltas.slice().sort((a,b)=>a-b);
          return {allocations,gridCanvases:document.querySelectorAll('.wh-grid canvas').length,slotCanvases:document.querySelectorAll('.wh-slots canvas').length,stableEggs:eggs.every((e,i)=>e===window.__oldEggs[i]),stablePets:pets.every(e=>window.__oldPets.includes(e)),alpha:await Promise.all(eggs.map(pixels)),p95:+frames[Math.floor(.95*frames.length)].toFixed(2),max:+frames.at(-1).toFixed(2),count:frames.length,slot:sl.innerText};
        }""")
        print(n, json.dumps(metrics,ensure_ascii=False),flush=True)
        page.screenshot(path=str(out/(('before' if baseline else 'after')+f'-{n}.png')))
        assert not errors,errors
        assert all(v>100 for v in metrics['alpha']),metrics
        if not baseline:
            assert metrics['gridCanvases']==0 and metrics['slotCanvases']==0 and metrics['stableEggs'] and metrics['stablePets'],metrics
            assert metrics['allocations']<=12,metrics
            if n==22:
                ready=page.evaluate("""()=>{let a=JSON.parse(localStorage.getItem('ai-girls-dungeon-v1'));return a.pets.slots[0].kind==='hur'&&a.pets.list.length===22}""")
                assert ready
        page.close()
    b.close()
server.shutdown()
