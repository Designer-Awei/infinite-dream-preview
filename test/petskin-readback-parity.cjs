const {chromium}=require(process.env.PLAYWRIGHT_MODULE||'../.cache/qa/node_modules/playwright'),assert=require('node:assert/strict'),fs=require('node:fs');
const root=process.env.PREVIEW_URL||'http://127.0.0.1:9051/',out=process.env.QA_OUT||'.cache/qa/petskin-readback',baseline=process.argv.includes('--baseline');
assert(['localhost','127.0.0.1'].includes(new URL(root).hostname));fs.mkdirSync(out,{recursive:true});
(async()=>{const b=await chromium.launch({channel:'chrome',args:['--mute-audio']});try{
 const p=await b.newPage({viewport:{width:804,height:360}});await p.goto(root);await p.waitForSelector('.play-btn',{timeout:90000});
 const result=await p.evaluate(async()=>{
  const {A}=await import('/js/assets.js'),S=await import('/js/petskins.js'),{CHAR_ORDER}=await import('/js/data.js');
  const orig=CanvasRenderingContext2D.prototype.getImageData;let reads=0,ms=0;
  CanvasRenderingContext2D.prototype.getImageData=function(...args){reads++;return orig.apply(this,args)};
  const rows={},skins=['frost','ember','sakura','gold','jade','blaze','flow'];
  const check=async(key,fn)=>{const before=reads,t=performance.now(),c=fn();ms+=performance.now()-t;const n=reads-before;const rgba=orig.call(c.getContext('2d'),0,0,c.width,c.height).data,hash=Array.from(new Uint8Array(await crypto.subtle.digest('SHA-256',rgba)),x=>x.toString(16).padStart(2,'0')).join('');rows[key]={hash,edges:c.edges||[],reads:n}};
  try{
   for(const id of ['dragon','fox','phoenix'])for(let st=1;st<=3;st++){
    const key=id+'-'+st,a=A.pets.meta.actors[key],im=A.pets.images[a.page||0],clips=A.pets.meta.clips[key];
    for(const skin of skins)for(const clip of ['idle_e','move_e','cast_e']){
     const xy=clips[clip]?.[1]||clips[clip]?.[0];if(!xy)continue;
     await check(key+'/'+skin+'/'+clip,()=>S.skinnedFrame(skin,im,...xy,256,256,1.5,id));
    }
   }
   for(const id of ['dragon','fox','phoenix'])for(const cid of CHAR_ORDER){
    const m=A.mounts[id].riders[cid],a=m.meta.actors[cid],xy=a.idle_e[0];
    for(const skin of skins)await check('mount/'+id+'/'+cid+'/'+skin,()=>S.skinnedMountFrame(skin,m.image,m.mask,...xy,256,256,1.5,id));
   }
  }finally{CanvasRenderingContext2D.prototype.getImageData=orig}
  return {rows,ms,reads:Object.values(rows).reduce((s,x)=>s+x.reads,0)};
 });
 fs.writeFileSync(out+'/'+(baseline?'baseline':'candidate')+'.json',JSON.stringify(result));
 if(!baseline){const old=JSON.parse(fs.readFileSync(out+'/baseline.json'));assert.deepEqual(Object.keys(result.rows),Object.keys(old.rows));
  for(const [key,row] of Object.entries(result.rows)){assert.equal(row.hash,old.rows[key].hash,key+' RGBA');assert.deepEqual(row.edges,old.rows[key].edges,key+' aura edges');assert(row.reads<=old.rows[key].reads,key);}
  assert(result.reads<old.reads);console.log('PASS',Object.keys(result.rows).length,'pixel+edge identical',old.reads,'->',result.reads,'readbacks, cold bake ms',old.ms,'->',result.ms);
 }else console.log('baseline',Object.keys(result.rows).length,'readbacks',result.reads);
}finally{await b.close()}})().catch(e=>{console.error(e);process.exit(1)});
