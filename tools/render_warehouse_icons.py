"""Render static warehouse sprites using the game's original pixel-painter/recolour code.
Run with system Python + Playwright/Chrome; no AI generation and no changes to source portraits.
"""
import base64,io,os,threading,sys
from PIL import Image
from pathlib import Path
from http.server import SimpleHTTPRequestHandler,ThreadingHTTPServer
from playwright.sync_api import sync_playwright
repo=Path(__file__).resolve().parents[1];root=repo/'web'
class Handler(SimpleHTTPRequestHandler):
    def __init__(self,*a,**k):super().__init__(*a,directory=str(root),**k)
    def log_message(self,*a):pass
    def do_GET(self):
        if self.path=='/warehouse-generator':
            self.send_response(200);self.send_header('Content-Type','text/html');self.end_headers();self.wfile.write(b'<!doctype html><title>Warehouse sprite renderer</title>');return
        super().do_GET()
server=ThreadingHTTPServer(('127.0.0.1',0),Handler);threading.Thread(target=server.serve_forever,daemon=True).start()
with sync_playwright() as w:
    executable=os.environ.get('OUT')
    b=w.chromium.launch(executable_path=executable+'/test-chrome') if executable else w.chromium.launch(channel='chrome')
    page=b.new_page();page.goto(f'http://127.0.0.1:{server.server_port}/warehouse-generator')
    dragon_only='--dragon-flow-only' in sys.argv
    icons=page.evaluate("""async dragonOnly=>{
       const {drawEgg}=await import('/js/petwh.js'),{PET_ORDER,skinsOf,petPortrait,EGG_KINDS}=await import('/js/petdata.js'),{skinnedFrame}=await import('/js/petskins.js');
       const out={};
       if(!dragonOnly)for(const k of EGG_KINDS)for(const crack of [0,1]){const c=document.createElement('canvas');drawEgg(c,crack,k);out['egg-'+k+'-'+crack]=c.toDataURL('image/png').split(',')[1];}
       for(const id of (dragonOnly?['dragon']:PET_ORDER))for(let stage=1;stage<=3;stage++){
         const i=new Image();i.src=petPortrait(id,stage);await i.decode();
         for(const skin of (dragonOnly?['flow']:skinsOf(id))){const c=skinnedFrame(skin,i,0,0,i.naturalWidth,i.naturalHeight,1.5,id);out[id+'-'+stage+'-'+skin]=c.toDataURL('image/png').split(',')[1];}
       }
       return out;
    }""",dragon_only)
    dest=root/'assets'/'warehouse';dest.mkdir(exist_ok=True)
    for k,v in icons.items():
        raw=base64.b64decode(v)
        if k.startswith('egg-'):(dest/(k+'.png')).write_bytes(raw)
        else:
            im=Image.open(io.BytesIO(raw)).convert('RGBA');path=dest/(k+'.webp');im.save(path,lossless=True,exact=True,method=6)
            assert Image.open(path).convert('RGBA').tobytes()==im.tobytes(),k
    print('Generated',len(icons),'static icons',sum(p.stat().st_size for p in dest.iterdir()),'bytes',flush=True);assert len(icons)==(3 if dragon_only else 51)
    b.close()
server.shutdown()
