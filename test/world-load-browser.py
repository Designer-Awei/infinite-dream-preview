"""A first-entry test with 22 pets and actual 804×360 @3x Chrome render timings.
Run against source by default; PREVIEW_URL can target a built deployment.
No production save is accessed.
"""
from pathlib import Path
from http.server import SimpleHTTPRequestHandler,ThreadingHTTPServer
import threading,os,json
from playwright.sync_api import sync_playwright
repo=Path(__file__).resolve().parents[1];out=Path(os.getenv('QA_OUT',repo/'.cache/world-load'));out.mkdir(parents=True,exist_ok=True)
class Handler(SimpleHTTPRequestHandler):
    def __init__(self,*a,**kw):super().__init__(*a,directory=str(repo/os.getenv('WORLD_LOAD_ROOT','web')),**kw)
    def log_message(self,*a):pass
server=ThreadingHTTPServer(('127.0.0.1',0),Handler);threading.Thread(target=server.serve_forever,daemon=True).start()
url=os.getenv('PREVIEW_URL',f'http://127.0.0.1:{server.server_port}/')
with sync_playwright() as w:
    browser=w.chromium.launch(channel="chrome")
    for rate in map(int,os.getenv('CPU_RATES','1,4,8').split(',')):
        context=browser.new_context(viewport={'width':804,'height':360},has_touch=True,device_scale_factor=3)
        page=context.new_page();errors=[];page.on('pageerror',lambda e:errors.append(str(e)))
        page.add_init_script("""const pets=Array.from({length:22},(_,i)=>({uid:'test'+i,id:['dragon','fox','phoenix'][i%3],stage:3,xp:900,q:5,skin:'flow',traits:[['carry',30]],lock:true}));
        localStorage.setItem('ai-girls-dungeon-v1', JSON.stringify({name:'加载测试',tokens:1000,chars:['deepseek','gpt'],sel:'deepseek',seenUnlock:['deepseek','gpt'],tutorialSeen:true,sound:false,music:false,pets:{v:2,list:pets,equipped:'test21'},stats:{runs:1}}));""")
        page.goto(url,timeout=180000);page.wait_for_selector('.play-btn',timeout=180000)
        page.eval_on_selector('.lm-tab[data-g=world]','b=>b.click()');page.wait_for_selector('.mcard.world');page.wait_for_timeout(400)
        context.new_cdp_session(page).send('Emulation.setCPUThrottlingRate',{'rate':rate})
        stress=int(os.getenv('FORCE_HITCH_MS','0'))
        if stress:
            page.evaluate("""duration=>{const R=__dbg.renderer,draw=R.draw;let start;
              R.draw=function(...args){
                const result=draw.apply(this,args);
                if(__app.worldWarmup?.phase==='probe'){
                  start??=performance.now();
                  if(performance.now()-start<duration){const end=performance.now()+45;while(performance.now()<end){}}
                }
                return result;
              };
            }""",stress)
        page.evaluate("""()=>{window.worldLoad={samples:[],start:performance.now(),invariants:[],heroAlpha:[]};let previous=0;
        const R=__dbg.renderer,draw=R.drawHero;
        R.drawHero=function(ctx,p,me,g,dt){
          const native=ctx.drawImage, observed=[];
          ctx.drawImage=function(img,...args){if(img.width===192&&img.height===192&&args.length===8)observed.push(this.globalAlpha);return native.call(this,img,...args)};
          try{return draw.call(this,ctx,p,me,g,dt)}finally{ctx.drawImage=native;if(g.world&&p===__app.me&&!document.querySelector('.doors')&&p.worldEntryGuard>0&&observed.length)worldLoad.heroAlpha.push(...observed);}
        };
        function snapshot(a){const {game:g,me:p}=a;return {x:p.x,y:p.y,hp:p.hp,shield:p.shield,ult:p.ult,time:g.time,coins:p.coins,mats:g.ws.mats.slice(),opened:g.ws.opened.size,gates:g.ws.gates.size,progress:a.progressSession.seconds};}
        function frame(now){const a=__app, d=document.querySelector('.doors'), data=worldLoad;
          if(a.game?.world){const mode=!d?'visible':d.classList.contains('open')?'opening':'hidden';
            if(a.worldWarmup){const val=snapshot(a);if(a.worldWarmup.phase==='probe'&&!data.inputTried){data.inputTried=true;Object.assign(__dbg.input.pressed,{skill:true,ult:true,mount:true,dash:true,pause:true});}if(!data.initial)data.initial=val;else if(JSON.stringify(val)!==JSON.stringify(data.initial))data.invariants.push({mode,val});}
            if(mode==='visible'){
              if(!data.visibleAt)data.visibleAt=now;const n=Math.floor((now-data.visibleAt)/650)%4;
              __dbg.input.mx=[1,0,-1,0][n];__dbg.input.my=[0,1,0,-1][n];
            }
            if(previous)data.samples.push([now-data.start,now-previous,mode]);
            if(data.visibleAt&&now-data.visibleAt>=2700){__dbg.input.mx=0;__dbg.input.my=0;data.done=true;return;}
          }
          previous=now;requestAnimationFrame(frame);
        }requestAnimationFrame(frame);}""")
        page.eval_on_selector('.play-btn','b=>b.click()')
        page.wait_for_function('worldLoad.done',timeout=120000)
        data=page.evaluate("({...worldLoad,warmup:__app.lastWorldWarmup})")
        assert data['initial'] and data['inputTried'] and not data['invariants'],data.get('invariants',[])[:3]
        assert len(data['heroAlpha'])>=10 and min(data['heroAlpha'])>.99,data['heroAlpha']
        assert page.evaluate("document.querySelector('#view').width===1809 && document.querySelector('#view').height===810")
        gate=data['warmup'];assert gate['maxTravel']>24 and gate['scale']==2.25,gate
        assert gate['reason'] in ('stable','deadline') and gate['elapsed']<9000,gate
        if gate['reason']=='stable':assert gate['stable'] and gate['n']>=28,gate
        if stress>=10000:assert gate['reason']=='deadline' and not gate['stable'] and gate['scale']==2.25 and gate['lite'],gate
        elif stress>=4000:assert gate['reason']=='stable' and gate['scale']==2.25 and gate['lite'] and gate['elapsed']>=4500,gate
        assert not errors,errors
        assert page.evaluate("!__app.worldWarmup && !__app.paused && !__app.me.mounted && __app.game.time>0 && !document.querySelector('.doors')")
        live=[v for t,v,mode in data['samples'] if mode=='visible'];live.sort()
        report={'rate':rate,'warmup':gate,'doorMs':next(t for t,v,mode in data['samples'] if mode=='visible'),
            'liveP95':live[int(len(live)*.95)],'liveMean':sum(live)/len(live),'liveHitchesOver50':sum(v>50 for v in live),'liveFrames':len(live)}
        print(json.dumps(report,ensure_ascii=False),flush=True);(out/f'world-entry-{rate}.json').write_text(json.dumps(data,ensure_ascii=False))
        page.screenshot(path=str(out/f'world-entry-{rate}.png'))
        if os.getenv('CHECK_CANCEL'):
            page.evaluate('__app.toLobby()');page.wait_for_selector('.play-btn')
            assert page.evaluate("document.querySelector('#view').width===1608 && document.querySelector('#view').height===720")
            page.eval_on_selector('.lm-tab[data-g=world]','b=>b.click()')
            page.eval_on_selector('.play-btn','b=>b.click()');page.wait_for_function("__app.worldWarmup?.phase==='probe'")
            page.evaluate('__app.toLobby()')
            page.wait_for_timeout(1400)
            assert page.evaluate("!__app.game && !__app.worldWarmup && !__app.enteringWorld && !document.querySelector('.doors')")
            page.eval_on_selector('.lm-tab[data-g=world]','b=>b.click()')
            page.eval_on_selector('.play-btn','b=>b.click()')
            page.wait_for_function("__app.game?.world && __app.lastWorldWarmup && !__app.worldWarmup && !document.querySelector('.doors')",timeout=90000)
            assert not errors,errors
            print('PASS cancellation and clean reentry',flush=True)
        context.close()
    browser.close()
server.shutdown()
