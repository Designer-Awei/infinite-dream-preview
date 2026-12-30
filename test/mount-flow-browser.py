"""Check native rider assets, gameplay drawing, and temporary rainbow-buffer fault recovery.
Run on Mac with /usr/bin/python3 and the existing Playwright Chromium setup."""
from pathlib import Path
from http.server import SimpleHTTPRequestHandler, ThreadingHTTPServer
from threading import Thread
from playwright.sync_api import sync_playwright
import json, os

repo = Path(__file__).resolve().parents[1]
class Quiet(SimpleHTTPRequestHandler):
    def __init__(self,*a,**kw): super().__init__(*a,directory=str(repo/'web'),**kw)
    def log_message(self,*a): pass
server = ThreadingHTTPServer(('127.0.0.1',0),Quiet)
Thread(target=server.serve_forever,daemon=True).start()
with sync_playwright() as pw:
    browser=pw.chromium.launch(channel="chrome",args=['--enable-unsafe-swiftshader'])
    page=browser.new_page(viewport={'width':804,'height':360}, device_scale_factor=3,has_touch=True)
    errors=[]
    page.on('pageerror',lambda e:errors.append(str(e)))
    page.goto(f'http://127.0.0.1:{server.server_port}/')
    page.wait_for_function('!!document.querySelector(".lb-hero")', timeout=120000)
    result=page.evaluate('''async()=>{
        const {A}=await import('/js/assets.js'),S=await import('/js/petskins.js'),
            P=await import('/js/pets.js'),{PET_MOTION}=await import('/js/petai.js'),
            {CHAR_ORDER}=await import('/js/data.js');
        const c=document.createElement('canvas');c.width=c.height=256;
        const g=c.getContext('2d',{willReadFrequently:true});
        const require=(ok,msg)=>{if(!ok)throw Error(msg)};
        const pixels=()=>g.getImageData(0,0,256,256).data;
        const alpha=data=>{let n=0;for(let i=3;i<data.length;i+=4)n+=data[i]>0;return n};
        const clear=()=>{g.setTransform(1,0,0,1,0,0);g.globalAlpha=1;g.clearRect(0,0,256,256)};
        const raw=(m,x,y)=>{clear();g.drawImage(m.image,x,y,256,256,0,0,256,256);return pixels()};
        let allSourceFrames=0,rawMin=Infinity,rawMax=0;
        for(const cid of CHAR_ORDER)for(const species of ['dragon','phoenix','fox']){
            const m=A.mounts[species].riders[cid],a=m.meta.actors[cid];
            for(const clip of ['idle_e','move_e','cast_e'])for(const [x,y] of a[clip]){
                require(x>=0&&y>=0&&x+256<=m.image.width&&y+256<=m.image.height,'frame bounds');
                const n=alpha(raw(m,x,y));require(n>10000,cid+'/'+species+'/'+clip+' blank');
                allSourceFrames++;
            }
        }
        const m=A.mounts.dragon.riders.qwen,a=m.meta.actors.qwen,scale=m.meta.scale;
        const p={cid:'qwen',x:m.meta.anchor[0]*scale,y:m.meta.anchor[1]*scale,face:0,mounted:true,
            pet:{id:'dragon',stage:3,skin:'flow',face:0,anim:0,walkT:0,moving:false,castT:0,castMax:0}};
        const draw=(t,opacity=1)=>{
            clear();g.setTransform(1/scale,0,0,1/scale,0,0);
            g.globalAlpha=opacity;require(P.drawMountedPet(g,p,t,false),'draw rider');
            return pixels();
        };
        let samples=0,oldCompositeSamples=0,nonBaseSamples=0,missingPixels=0;
        for(const clip of ['idle_e','move_e','cast_e'])for(const [i,[x,y]] of a[clip].entries()){
            const data=raw(m,x,y),n=alpha(data);
            rawMin=Math.min(rawMin,n);rawMax=Math.max(rawMax,n);
            const count=a[clip].length-1;
            // Runtime skips the duplicated endpoint intentionally.
            if(i===count)continue;
            Object.assign(p.pet,{anim:(i+.05)/(6*count/8),walkT:(i+.05)/(PET_MOTION.walkFps*count/8),
                moving:clip==='move_e',castT:clip==='cast_e'?1:0,castMax:4});
            for(let phase=0;phase<16;phase++){
                const t=phase/4,frame=draw(t);let changed=0;
                for(let k=0;k<data.length;k+=4){
                    if(data[k+3]&&!frame[k+3])missingPixels++;
                    if(data[k+3]>240&&frame[k+3]>240&&(data[k]!==frame[k]||data[k+1]!==frame[k+1]||data[k+2]!==frame[k+2]))changed++;
                }
                require(alpha(frame)>=n,clip+' '+i+' '+phase+' missing silhouette');
                require(changed>1000,clip+' '+i+' '+phase+' rainbow missing');
                nonBaseSamples+=changed>1000;samples++;
                // Preserve the single-pass alpha path for grass and afterimages.
                const translucent=draw(t,.48);require(alpha(translucent)>n*.95,'translucent rider blank');
                oldCompositeSamples++;
            }
        }
        require(missingPixels===0,'missing raw silhouette pixels: '+missingPixels);
        Object.assign(p.pet,{anim:.01,walkT:0,moving:false,castT:0});
        const source=raw(m,...a.idle_e[0]),n=alpha(source);
        const fill=CanvasRenderingContext2D.prototype.fillRect;
        let injected=0;
        CanvasRenderingContext2D.prototype.fillRect=function(...args){
            if(this.globalCompositeOperation==='color'){injected++;throw Error('injected rainbow compositor fault')}
            return fill.apply(this,args)
        };
        try{
            const failure=draw(.5), translucent=draw(.5,.48);
            require(alpha(failure)===n,'opaque flow must fall back to source');
            require(alpha(translucent)===n,'translucent flow must fall back to source');
        }finally{CanvasRenderingContext2D.prototype.fillRect=fill}
        require(injected===2,'two exact fault injections');
        const recovered=draw(1.0);require(alpha(recovered)>=n,'rider did not recover');
        require(recovered.some((v,i)=>i%4!==3&&source[i]!==v),'rainbow did not recover');
        const overlay=S.skinnedMountOverlay('flow',m.image,m.mask,0,0,256,256,0,'dragon');
        const lost=CanvasRenderingContext2D.prototype.isContextLost;
        CanvasRenderingContext2D.prototype.isContextLost=function(){return this.canvas===overlay||!!lost?.call(this)};
        try{
            require(alpha(draw(.5))===n,'context-loss fallback opaque');
            require(alpha(draw(.5,.48))===n,'context-loss fallback translucent');
        }finally{if(lost)CanvasRenderingContext2D.prototype.isContextLost=lost;else delete CanvasRenderingContext2D.prototype.isContextLost}
        return {allSourceFrames,qwenAtlasFrames:39,rawAlphaPixels:[rawMin,rawMax],opaqueSamples:samples,translucentSamples:oldCompositeSamples,
                rainbowSamples:nonBaseSamples,missingPixels,faults:injected,contextLossChecks:2,recovered:true};
    }''')
    assert errors==[],errors
    print('PASS '+json.dumps(result),flush=True)
    browser.close()
server.shutdown()
