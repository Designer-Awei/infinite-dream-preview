"""Chrome entry smoke test. Run against web or built docs without any user save."""
from pathlib import Path
from http.server import SimpleHTTPRequestHandler, ThreadingHTTPServer
import json,threading,sys,os
from playwright.sync_api import sync_playwright

repo=Path(__file__).resolve().parents[1]
root=repo/(sys.argv[1] if len(sys.argv)>1 else 'web')
out=Path(os.getenv('QWEN_OUT',repo/'.cache/qwen-test'))
out.mkdir(exist_ok=True,parents=True)
requests=[]
upgrade=root.name=="web"
class Handler(SimpleHTTPRequestHandler):
    def __init__(self,*args,**kwargs):super().__init__(*args,directory=str(root),**kwargs)
    def log_message(self,*args):pass
    def do_GET(self):
        if self.path.startswith('/assets/heroes/') and '.webp' in self.path:requests.append(self.path)
        if self.path=='/update.json' and root.name=='web':
            self.send_response(200)
            self.send_header('Content-Type','application/json')
            self.end_headers()
            self.wfile.write(b'{"version":"source-test","files":{}}')
            return
        if self.path=='/js/data.js':
            data=(root/'js/data.js').read_text()
            if upgrade:
                data=data.replace(', "qwen"];','];')
            raw=data.encode()
            self.send_response(200)
            self.send_header('Content-Type','text/javascript')
            self.send_header('Cache-Control','no-store')
            self.send_header('Content-Length',str(len(raw)))
            self.end_headers()
            self.wfile.write(raw)
            return
        return super().do_GET()
server=ThreadingHTTPServer(('127.0.0.1',0),Handler)
threading.Thread(target=server.serve_forever,daemon=True).start()
with sync_playwright() as w:
    b=w.chromium.launch(channel='chrome')
    page=b.new_page(viewport={'width':1280,'height':720})
    errors=[]
    page.on('pageerror',lambda e:errors.append(e.stack[:320]))
    page.on('requestfailed',lambda r:errors.append(r.url[-100:]))
    page.add_init_script("""if(!localStorage.getItem('ai-girls-dungeon-v1'))localStorage.setItem('ai-girls-dungeon-v1',JSON.stringify({name:'QA',tokens:623,stash:20,chars:['deepseek','gpt'],sel:'deepseek',seenUnlock:[],tutorialSeen:true,music:false,sound:false,stats:{runs:0}}))""")
    page.goto('http://127.0.0.1:%s/' % server.server_port)
    page.set_default_timeout(12000)
    if upgrade:
        page.wait_for_function("document.querySelector('.lb-hero')?.__anim?.sheet?.complete")
        assert not any('/qwen/' in u for u in requests)
        page.wait_for_load_state('networkidle')
        old=len(requests)
        assert old>=43
        upgrade=False
        page.reload()
    page.locator('.rcard[data-cid="qwen"]').click()
    page.locator('.lb-goal.unlock-note').click()
    page.locator('[data-w="char_qwen"] .st-go').click()
    page.locator('.unlock-pop button').click()
    assert page.evaluate("JSON.parse(localStorage.getItem('ai-girls-dungeon-v1')).stash")==0
    page.wait_for_function("document.querySelector('.lb-hero')?.__anim?.id==='qwen'&&document.querySelector('.lb-hero').__anim.sheet?.complete")
    page.wait_for_timeout(750)
    page.screenshot(path=str(out/'lobby.png'))
    page.click('.li-more')
    assert page.locator('.cd-sk').count()==3
    assert '大扇' in page.locator('.cd-modal').inner_text() and '被动' not in page.inner_text('.cd-modal')
    page.wait_for_timeout(350)
    page.screenshot(path=str(out/'detail.png'))
    page.click('.cd-modal .x-btn')
    if root.name=='web':
        diff=requests[old:]
        print('6 -> 7:',old,'cached, downloaded',diff,flush=True)
        assert len(diff)==8 and all('/qwen/' in u for u in diff)
    first=len(requests)
    page.reload()
    page.wait_for_function("document.querySelector('.lb-hero')?.__anim?.sheet?.complete")
    assert not requests[first:],requests[first:]
    assert page.evaluate("JSON.parse(localStorage.getItem('ai-girls-dungeon-v1')).tokens")==623
    page.click('.play-btn')
    page.wait_for_function("window.__app?.me?.cid==='qwen'&&__app.game?.map&&__dbg.input.enabled")
    page.wait_for_timeout(850)
    page.evaluate("""()=>{
      const {game:g,me:p}=__app,m=g.map;
      __app.fixedQ=true;g.enemies=[];g.waveDelay=999;g.phase='trial';p.x=m.pxW/2-90;p.y=m.pxH/2;p.ult=1;p.st.crit=0;
      for(let y=2;y<m.H-2;y++)for(let x=2;x<m.W-2;x++)m.t[y*m.W+x]=0;
      m.crates={};m.spikes=[];m.mud.fill(0);m.groundDirty=true;
      for(const [x,y] of [[106,0],[140,-78],[140,78],[201,0],[230,-98],[230,98]]){
        const e=g.spawnEnemy('slime_blue',p.x+x,p.y+y,false,0);e.hp=e.maxHp=x===201?2300:1000;e.stunT=100;
      }
    }""")
    page.keyboard.down('j')
    page.wait_for_function('__app.me.atkCount===1')
    page.keyboard.up('j')
    page.wait_for_function("!__app.game.bullets.some(b=>b.kind==='qwen')")
    page.evaluate("""()=>{
      const {game:g,me:p}=__app;
      for(const [dx,dy,label] of [[80,0,'inside'],[-60,0,'behind'],[187,0,'far'],[30,85,'side']]){
        const shot=g.mkBullet(null,{side:'e',x:p.x+dx,y:p.y-16+dy,h:16,a:0,spd:0,dmg:1,life:6});
        shot.label=label;g.bullets.push(shot)
      }
    }""")
    page.keyboard.press('k')
    page.wait_for_function('__app.me.skillCd>0')
    page.wait_for_timeout(360)
    assert page.evaluate("__app.game.bullets.filter(b=>b.label).map(b=>b.label)")==['behind','far','side']
    assert page.evaluate("__app.game.enemies[0].slowT>0")
    page.keyboard.press('l')
    page.wait_for_function("__app.game.quills?.some(q=>q.type==='seek')")
    results=page.evaluate("""()=>{
      const {me:p,game:g}=__app;
      const fans=g.quills.filter(q=>q.type==='seek');
      const phases={};
      const initial=g.enemies.map(e=>e.hp);
      const render=__dbg.renderer;
      const start=fans[0].start;
      __app.paused=true;
      for (const [name,when] of [['seek',.42],['merge',1.02],['dive',1.49],['impact',1.97]]){
        while(g.time-start<when){g.update(1/60);g.fx.update(1/60);}
        render.follow(g,p,1/60,true);render.draw(g,p,1/60);
        phases[name]=document.querySelector('#view').toDataURL().split(',')[1];
      }
      return {phases,locked:new Set(fans.map(q=>q.e.id)).size,count:fans.length,stack:"feathers" in p,loss:g.enemies.map((e,i)=>initial[i]-e.hp)};
    }""")
    import base64
    for name,img in results.pop('phases').items():(out/(name+'.png')).write_bytes(base64.b64decode(img))
    results.update(chrome=b.version,errors=errors,coldWebP=first,reloaded=requests[first:])
    print(results)
    assert not errors and results['locked']==6 and results['count']==6 and not results['stack'] and results['loss']==[9,9,9,39,9,9]
    (out/'game-check.json').write_text(json.dumps(results,indent=1))
    b.close()
server.shutdown()
