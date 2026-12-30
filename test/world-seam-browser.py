"""Actual world renderer; sweep every 2.25x camera phase at chunk corners.
Mirror only the cached ground blits onto a flat-colour canvas: any dark
pixel is a raster gap, not a legitimate difference in terrain artwork.
The game is entered with isolated browser storage, not a player save."""
from pathlib import Path
from http.server import SimpleHTTPRequestHandler,ThreadingHTTPServer
import threading, os, json
from playwright.sync_api import sync_playwright
repo=Path(os.getenv('SEAM_REPO',Path(__file__).resolve().parents[1]))
class Handler(SimpleHTTPRequestHandler):
    def __init__(self,*a,**kw):super().__init__(*a,directory=str(repo/os.getenv('WORLD_LOAD_ROOT','web')),**kw)
    def log_message(self,*a):pass
server=ThreadingHTTPServer(('127.0.0.1',0),Handler);threading.Thread(target=server.serve_forever,daemon=True).start()
with sync_playwright() as w:
    browser=w.chromium.launch(channel="chrome")
    for width,height,dpr in [(804,360,3),(667,375,2),(932,430,3),(1280,720,1)]:
        context=browser.new_context(viewport={'width':width,'height':height},has_touch=True,device_scale_factor=dpr)
        page=context.new_page();errors=[];page.on('pageerror',lambda e:errors.append(str(e)))
        page.add_init_script("""localStorage.setItem('ai-girls-dungeon-v1',JSON.stringify({name:'拼缝测试',tokens:1000,chars:['deepseek','gpt'],sel:'deepseek',seenUnlock:['deepseek','gpt'],tutorialSeen:true,sound:false,music:false,stats:{runs:1}}));""")
        page.goto(f'http://127.0.0.1:{server.server_port}/',timeout=180000)
        page.wait_for_selector('.play-btn',timeout=180000)
        page.eval_on_selector('.lm-tab[data-g=world]','b=>b.click()')
        page.eval_on_selector('.play-btn','b=>b.click()')
        page.wait_for_function("__app.game?.world && !__app.worldWarmup && !document.querySelector('.doors')",timeout=120000)
        data=page.evaluate("""() => {
          const R=__dbg.renderer, game=__app.game,p=__app.me,g=R.g;
          const native=g.drawImage, old={...R.cam};
          const flat=document.createElement('canvas');flat.width=flat.height=512;const fg=flat.getContext('2d');fg.fillStyle='#9ac66a';fg.fillRect(0,0,512,512);
          const mirror=document.createElement('canvas');mirror.width=g.canvas.width;mirror.height=g.canvas.height;const mg=mirror.getContext('2d',{willReadFrequently:true});mg.imageSmoothingEnabled=false;
          let report=[];
          const bx=Math.floor(p.x/512)*512-130, by=Math.floor(p.y/512)*512-130;
          try{
            for(let oy=0;oy<4;oy++)for(let ox=0;ox<4;ox++){
              R.cam.x=bx+ox;R.cam.y=by+oy;
              mg.resetTransform();mg.fillStyle='#1c2a1a';mg.fillRect(0,0,mirror.width,mirror.height);
              let n=0,bounds=[];
              g.drawImage=function(im,...args){
                if(im.width===512&&im.height===512&&[2,4].includes(args.length)){
                  const tr=this.getTransform();mg.setTransform(tr);
                  mg.drawImage(flat,...args);
                  const x=args[0]*tr.a+tr.e,y=args[1]*tr.d+tr.f;
                  const endX=x+(args.length===2?512:args[2])*tr.a,endY=y+(args.length===2?512:args[3])*tr.d;
                  bounds.push([x,y,endX,endY]);n++;
                }
                return native.call(this,im,...args);
              };
              R.draw(game,p,0);
              mg.resetTransform();
              const pixels=mg.getImageData(0,0,mirror.width,mirror.height).data;
              // Inspect interior of the covered chunk rectangle. Avoid only its outermost edge.
              const l=Math.max(1,Math.ceil(Math.min(...bounds.map(a=>a[0])))+1),t=Math.max(1,Math.ceil(Math.min(...bounds.map(a=>a[1])))+1);
              const r=Math.min(mirror.width-1,Math.floor(Math.max(...bounds.map(a=>a[2])))-1),b=Math.min(mirror.height-1,Math.floor(Math.max(...bounds.map(a=>a[3])))-1);
              let bad=0;
              for(let y=t;y<b;y++)for(let x=l;x<r;x++){const i=(y*mirror.width+x)*4;if(pixels[i]!==154||pixels[i+1]!==198||pixels[i+2]!==106)bad++;}
              report.push({ox,oy,n,bad,area:(r-l)*(b-t)});
            }
          }finally{g.drawImage=native;Object.assign(R.cam,old)}
          return {backing:[mirror.width,mirror.height],report};
        }""")
        assert not errors,errors
        assert all(r['n']>=4 and r['area']>10000 for r in data['report']),data
        bad=sum(r['bad'] for r in data['report'])
        if os.getenv('EXPECT_SEAM'):assert bad>0,data
        else:assert bad==0,data
        print(json.dumps({'viewport':[width,height,dpr],'backing':data['backing'],'cases':len(data['report']),'gapPixels':bad}),flush=True)
        context.close()
    browser.close()
server.shutdown()
