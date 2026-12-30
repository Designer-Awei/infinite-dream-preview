"""Measure actual Canvas flow colours of all species and stages, preserving alpha and rider colours."""
from pathlib import Path
from http.server import SimpleHTTPRequestHandler,ThreadingHTTPServer
from threading import Thread
from playwright.sync_api import sync_playwright
from PIL import Image
import os,json,base64,io,sys
repo=Path(__file__).resolve().parents[1]
out=Path(os.environ.get('QA_OUT',repo/'.cache/pet-flow'));out.mkdir(parents=True,exist_ok=True)
class Handler(SimpleHTTPRequestHandler):
    def __init__(self,*a,**k):super().__init__(*a,directory=str(repo/'web'),**k)
    def log_message(self,*a):pass
server=ThreadingHTTPServer(('127.0.0.1',0),Handler);Thread(target=server.serve_forever,daemon=True).start()
with sync_playwright() as w:
    b=w.chromium.launch(channel='chrome');p=b.new_page(viewport={'width':804,'height':360},device_scale_factor=3)
    p.goto(f'http://127.0.0.1:{server.server_port}/');p.wait_for_selector('.play-btn',timeout=120000)
    result=p.evaluate("""async()=>{
        const {A}=await import('/js/assets.js'), S=await import('/js/petskins.js'), {CHAR_ORDER}=await import('/js/data.js');
        const cv=(w,h)=>{const c=document.createElement('canvas');c.width=w;c.height=h;return c};
        const read=(img,x,y,w,h)=>{const c=cv(w,h),g=c.getContext('2d',{willReadFrequently:true});g.drawImage(img,x,y,w,h,0,0,w,h);return g.getImageData(0,0,w,h).data};
        const data=c=>c.getContext('2d').getImageData(0,0,c.width,c.height).data;
        const stats=(raw,actual,mask)=>{let sum=0,n=0,outline=0,missing=0,unmaskedChanged=0;
          for(let i=0;i<raw.length;i+=4){if(raw[i+3]&&actual[i+3]===0)missing++;
            if(raw[i+3]>249&&mask&&mask[i+3]===0&&[0,1,2].some(j=>raw[i+j]!==actual[i+j]))unmaskedChanged++;
            if(raw[i+3]<240||(mask&&mask[i+3]<240))continue;
            const v=(actual[i]*.3+actual[i+1]*.59+actual[i+2]*.11)/255;sum+=v;n++;if(v<.11)outline++;}
          return {sum,n,outline,missing,unmaskedChanged}
        };
        const records={},png={},add=(key,o)=>{const r=records[key]??={sum:0,n:0,outline:0,missing:0,unmaskedChanged:0};for(const k in r)r[k]+=o[k]};
        for(const id of ['dragon','fox','phoenix']){
          for(let st=1;st<=3;st++){
            const portrait=new Image();portrait.src='assets/pets/'+id+'-'+st+'.png';await portrait.decode();
            const w=portrait.naturalWidth,h=portrait.naturalHeight,raw=read(portrait,0,0,w,h);
            const c=S.skinnedFrame('flow',portrait,0,0,w,h,1.5,id);add('portrait/'+id+'/'+st,stats(raw,data(c)));png[id+'-'+st+'-portrait']=c.toDataURL('image/png').split(',')[1];
            const a=A.pets.meta.actors[id+'-'+st],clips=A.pets.meta.clips[id+'-'+st],im=A.pets.images[a.page||0],cw=a.cw||A.pets.meta.cw,ch=a.ch||A.pets.meta.ch;
            for(const clip of ['idle_e','move_e','cast_e'])for(const [x,y] of (clips[clip]||[]).filter((_,i)=>i%3===0)){
              const original=read(im,x,y,cw,ch),v=S.skinnedFrame('flow',im,x,y,cw,ch,1.5,id);add('follower/'+id+'/'+st,stats(original,data(v)));
            }
          }
          for(const cid of CHAR_ORDER){
            const m=A.mounts[id].riders[cid],a=m.meta.actors[cid];
            for(const clip of ['idle_e','move_e','cast_e'])for(const [x,y] of a[clip].filter((_,i)=>i%4===0)){
              const raw=read(m.image,x,y,256,256),mask=read(m.mask,x,y,256,256),v=S.skinnedMountFrame('flow',m.image,m.mask,x,y,256,256,1.5,id);add('mount/'+id,stats(raw,data(v),mask));
              if(cid==='qwen'&&clip==='idle_e'&&!png[id+'-mount'])png[id+'-mount']=v.toDataURL('image/png').split(',')[1];
            }
          }
        }
        return {records,png}
    }""")
    rows=result['records']
    for k,v in rows.items():v['mean']=v['sum']/v['n']
    for k,v in rows.items(): print(k,'mean',round(v['mean'],4),'missing',v['missing'],'riderChanged',v['unmaskedChanged'],flush=True)
    before='--baseline' in sys.argv
    label='before' if before else 'after'
    (out/(label+'.json')).write_text(json.dumps(rows,ensure_ascii=False,indent=2))
    board=Image.new('RGBA',(3*288,4*288),(42,33,80,255))
    for col,id in enumerate(['dragon','fox','phoenix']):
        for row,key in enumerate([id+'-1-portrait',id+'-2-portrait',id+'-3-portrait',id+'-mount']):
            img=Image.open(io.BytesIO(base64.b64decode(result['png'][key]))).convert('RGBA');img.thumbnail((264,264),Image.Resampling.NEAREST)
            if row<3:img=img.resize((192,192),Image.Resampling.NEAREST)
            board.alpha_composite(img,(col*288+(288-img.width)//2,row*288+(288-img.height)//2))
    board.save(out/(label+'.png'))
    if not before:
        baseline=json.loads((repo/'test'/'pet-flow-baseline.json').read_text())
        for k,v in rows.items():
            if '/dragon' not in k:assert abs(v['mean']-baseline[k]['mean'])<1e-8,k
            assert v['missing']==0 and v['unmaskedChanged']<=baseline[k]['unmaskedChanged'],k
        for scope in ['portrait','follower','mount']:
            for stage in range(1,4) if scope!='mount' else [None]:
                suffix='' if stage is None else '/'+str(stage)
                d=rows[scope+'/dragon'+suffix]['mean']; f=rows[scope+'/fox'+suffix]['mean']; ph=rows[scope+'/phoenix'+suffix]['mean']
                assert abs(d-(f+ph)/2)<.085,(scope,stage,d,f,ph)
        print('PASS dragon flow brightness aligned, no other species changes or rider recolour',flush=True)
    b.close()
server.shutdown()
