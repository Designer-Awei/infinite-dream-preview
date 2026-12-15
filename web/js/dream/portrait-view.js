// The atlas remains the fallback. This module never selects a character,
// touches a save slot, launches a run or creates an extra gameplay loop.
let display3D=false;
try { display3D=sessionStorage.getItem("infinite-dream:portrait") === "3d"; } catch {}
function prefer(on){
  display3D=on;
  try { sessionStorage.setItem("infinite-dream:portrait",on?"3d":"2d"); } catch {}
}
export function threeEngine(){
  // Served with the APK and the website. No CDN requests or dynamic eval.
  const local=new URL("vendor/three.module.min.js",document.baseURI).href;
  return import(local);
}
const TAU=2*Math.PI, clamp=(x,l,h)=>Math.max(l,Math.min(h,x));
const sleepFrame=()=>new Promise(done=>requestAnimationFrame(done));
// Retarget from the pose actually shown, not the beginning of the old clip:
// a second click midway through a blend must also be continuous.
function snapshot(actor,now){
  return {now,bones:actor.skeleton.bones.map(b=>[b.position.clone(),b.quaternion.clone(),b.scale.clone()])};
}
function blendPose(actor,from,now){
  if(!from)return null;
  const u=clamp((now-from.now)/220,0,1);
  if(u===1)return null;
  const previous=1-u*u*(3-2*u);
  actor.skeleton.bones.forEach((b,i)=>{
    const [position,rotation,size]=from.bones[i];
    b.position.lerp(position,previous);
    b.quaternion.slerp(rotation,previous);
    b.scale.lerp(size,previous);
  });
  return from;
}
const icon='<svg width="16" height="16" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2" aria-hidden="true"><path d="m3 7 9-5 9 5v10l-9 5-9-5V7Zm0 0 9 5 9-5M12 12v10"/></svg>';
export function mountPortrait(lobby,{toast,sfx}){
  const h=lobby.querySelector(".lb-hero"), parent=lobby.querySelector(".lb-center");
  const choose=document.createElement("div");
  choose.className="dream-display-controls";
  choose.innerHTML='<button type="button" class="dream-mode" aria-label="切换立体角色与原画"><b>2D</b><b>'+icon+'3D</b></button><button class="dream-open" type="button" hidden title="全屏查看角色" aria-label="全屏查看角色"><svg width="19" height="19" viewBox="0 0 24 24" stroke="currentColor" fill="none" stroke-width="2" aria-hidden="true"><path d="M3 9V3h6m6 0h6v6M3 15v6h6m6 0h6v-6M8 12h8m-4-4v8"/></svg></button>';
  lobby.appendChild(choose);
  const mode=choose.firstElementChild,open=choose.lastElementChild;
  let wanted=display3D, state, serial=0, frame=0, panel, renderer, camera, scene, canvas, actor;
  let yaw=0,tilt=0,velocity=0,scale=1,auto=false,clip="idle",t0=0;
  let sizeDirty=true,pointer=null,dragging=false,ignoreUntil=0,swapping=false;
  let modePick="idle",current=0,elapsed=0,observer,graphicsLost=false,movement=0,from=null;
  const controller=new AbortController(),signal=controller.signal;
  const controllerResize=()=>{sizeDirty=true;};
  const canExpand=()=>!swapping&&!!state?.unlocked&&actor?.id===state.id&&lobby.dataset.cid===state.id;
  function refresh(){
    const active=!!actor;
    choose.classList.toggle("dream-on",active);
    mode.setAttribute("aria-pressed",String(active));
    mode.title=active?"切回原画":"开启 3D 角色，可左右拖动旋转";
    open.hidden=open.disabled=!canExpand();
    h.classList.toggle("dream-display",active);
    h.title=active?"拖动旋转 · 轻点互动":"轻点互动";
    h.dataset.portrait=active?"3d":"2d";
    if(active)h.dataset.model=actor.id;
    else delete h.dataset.model;
  }
  function turnStart(e) {
    if(!actor || e.button!==0 || pointer)return;
    pointer={id:e.pointerId,x:e.clientX,y:e.clientY,startX:e.clientX,startY:e.clientY,time:e.timeStamp};
    dragging=false;velocity=0;
    canvas.setPointerCapture(e.pointerId);
  }
  function turnMove(e){
    const p=pointer;if(!p||e.pointerId!==p.id)return;
    const x=e.clientX,y=e.clientY;
    if(!dragging&&Math.hypot(x-p.startX,y-p.startY)<6)return;
    dragging=true;
    const d=(x-p.x)*TAU/Math.max(260,canvas.clientWidth*.88);
    yaw+=d;velocity=clamp(d*1000/Math.max(12,e.timeStamp-p.time),-4,4);
    if(panel)tilt=clamp(tilt+(y-p.y)*.004,-.35,.38);
    p.x=x;p.y=y;p.time=e.timeStamp;
    if(auto){auto=false;panel?.querySelector('[data-view="turn"]').classList.remove("selected");}
  }
  function finishTurn(e){
    if(!pointer||e.pointerId!==pointer.id)return;
    if(dragging || e.type==="pointercancel") ignoreUntil=performance.now()+320;
    if(e.timeStamp-pointer.time>85)velocity=0;
    if(canvas.hasPointerCapture(e.pointerId))canvas.releasePointerCapture(e.pointerId);
    pointer=null;dragging=false;
  }
  function play(action){
    const now=performance.now();
    if(action===clip&&now-t0<1450)return;
    from=actor?snapshot(actor,now):null;
    clip=action;t0=now+80;
  }
  function reset(){
    yaw=tilt=velocity=0;scale=1;auto=false;pointer=null;dragging=false;
    modePick="idle";play("idle");
    panel?.querySelector('[data-view="turn"]').classList.remove("selected");
    panel?.querySelectorAll("[data-motion]").forEach(b=>b.classList.toggle("selected",b.dataset.motion==="idle"));
  }
  function closePanel(){
    if(!panel)return;
    if(canvas)h.appendChild(canvas);
    panel.remove();panel=null;reset();controllerResize();
    lobby.inert=false;
    open.focus({preventScroll:true});
  }
  function release(){
    serial++;cancelAnimationFrame(frame);
    closePanel();observer?.disconnect();observer=null;
    if(actor){actor.dispose();actor=null;from=null;}
    if(renderer){
      renderer.dispose(); if(!graphicsLost)renderer.forceContextLoss();
      canvas.remove();canvas=renderer=scene=camera=null;
    }
    refresh();
  }
  function detached(){
    release();controller.abort();watch.disconnect();
  }
  function fail(){
    graphicsLost=true;wanted=false;prefer(false);release();
    choose.classList.remove("dream-wait");
    toast("当前设备暂时无法显示 3D，已切回原画");
  }
  function ensure(T){
    if(renderer)return;
    canvas=document.createElement("canvas");canvas.className="dream-canvas";
    canvas.setAttribute("aria-label","可旋转角色：左右拖动，轻点互动");
    const opts={alpha:true,antialias:true,powerPreference:"low-power",stencil:false};
    const ctx=canvas.getContext("webgl2",opts);
    if(!ctx)throw Error("WebGL 2 unavailable");
    renderer=new T.WebGLRenderer({...opts,canvas,context:ctx});
    renderer.setClearColor(0x000000,0);
    camera=new T.OrthographicCamera(-240,240,465,-15,.1,3200);
    camera.position.z=1250;
    scene=new T.Scene(); h.appendChild(canvas);
    canvas.addEventListener("webglcontextlost",e=>{
      if(e.target!==canvas)return;
      e.preventDefault();fail();
    });
    canvas.addEventListener("pointerdown",turnStart);
    canvas.addEventListener("pointermove",turnMove);
    canvas.addEventListener("pointerup",finishTurn);
    canvas.addEventListener("pointercancel",finishTurn);
    canvas.addEventListener("lostpointercapture",finishTurn);
    canvas.addEventListener("wheel",e=>{
      if(!panel)return;
      e.preventDefault();scale=clamp(scale*Math.exp(-e.deltaY*.0014),.85,2.4);
    },{passive:false});
    if("ResizeObserver" in window){observer=new ResizeObserver(controllerResize);observer.observe(canvas);}
    controllerResize();
  }
  function draw(now){
    if(!actor||!canvas)return;
    if(!lobby.isConnected)return detached();
    frame=requestAnimationFrame(draw);
    if(document.hidden||(!panel&&lobby.parentElement?.querySelector(":scope > .modal")))return;
    const dt=Math.min(.065,Math.max(0,(now-current)*.001));current=now;elapsed+=dt;
    if(!pointer){
      yaw+=dt*(auto?.53:velocity);
      velocity*=Math.exp(-dt*5.4);
      if(Math.abs(velocity)<.001)velocity=0;
    }
    if(sizeDirty){
      const w=canvas.clientWidth,h=canvas.clientHeight;
      if(!w||!h)return;
      const r=Math.min(panel?2:1.7,Math.max(1,window.devicePixelRatio||1),(panel?1728:940)/Math.max(w,h));
      renderer.setSize(Math.round(w*r),Math.round(h*r),false);
      sizeDirty=false;
    }
    const aspect=canvas.width/canvas.height, fish=actor.id==="deepseek", dragon=actor.id==="gpt";
    const co=Math.cos(yaw),si=Math.sin(yaw);
    let left=-110,right=110;
    const corners=fish?[[218,-285],[128,-190],[177,-39],[-177,-39],[-155,-143],[155,-143],[-114,88],[112,88]]:dragon?[[163,-260],[-220,-127],[220,-127],[111,84],[-111,84]]:[[-174,-145],[174,-145],[116,91],[-115,91]];
    for(const [x,z] of corners){const value=x*co+z*si;left=Math.min(left,value);right=Math.max(right,value);}
    const compare=panel?.classList.contains("with-ref");
    const height=panel?Math.max(525,(right-left+(compare?45:54))/aspect)/scale:Math.max(495,(right-left+28)/aspect);
    const cx=(right+left)*.5/Math.max(1,scale);
    const bottom=panel?220-height/2+Math.max(0,scale-1)*54:-18;
    camera.left=cx-height*aspect/2;camera.right=cx+height*aspect/2;
    camera.bottom=bottom;camera.top=bottom+height;camera.updateProjectionMatrix();
    const age=(now-t0)*.001;
    if(age>=1.57&&clip!=="idle"){
      if(panel&&modePick===clip)t0=now+350;
      else clip="idle";
    }
    movement+=clamp((modePick==="run"?1:0)-movement,-dt*5.3,dt*5.3);
    actor.pose(elapsed,{movement,clip,age:Math.max(0,age)});
    from=blendPose(actor,from,now);
    actor.root.rotation.set(tilt,yaw,0,"XYZ");
    actor.root.position.y=220*(1-Math.cos(tilt));
    renderer.render(scene,camera);
  }
  async function activate(){
    const prev=++serial;
    if(!state||!lobby.isConnected||!wanted)return;
    choose.classList.add("dream-wait");
    const valid=()=>prev===serial&&lobby.isConnected&&wanted;
    try{
      const [T,{createCharacter}]=await Promise.all([threeEngine(),import("./model.js")]);
      if(!valid())return;
      await sleepFrame();
      if(!valid())return;
      ensure(T);
      const next=createCharacter(T,state.id,{detail:1});
      actor?.dispose();actor=next;scene.add(actor.root);
      clip="idle";t0=performance.now();movement=0;from=null;
      reset();refresh();controllerResize();
      current=performance.now();cancelAnimationFrame(frame);draw(current);
    }catch(err){
      if(valid()){console.warn("3D portrait unavailable:",err);fail();}
    }finally{if(prev===serial)choose.classList.remove("dream-wait");}
  }
  // The roster updates immediately; the original art may arrive seconds
  // later. Never let the previous unlocked card lend its viewer to the next.
  function beginSwap(){
    swapping=true;
    closePanel();
    refresh();
  }
  function select(id,name,unlocked){
    closePanel();swapping=false;
    if(state?.id===id&&state?.unlocked===unlocked){refresh();return;}
    serial++;
    state={id,name,unlocked};
    if(actor){actor.dispose();actor=null;from=null;cancelAnimationFrame(frame);}
    refresh();
    if(wanted)activate();
  }
  function react(action){
    if(!actor||panel)return;
    play(action);
  }
  function showPanel(){
    if(panel||!canExpand())return;
    reset();
    panel=document.createElement("section");
    panel.className="modal dream-peek";
    panel.setAttribute("role","dialog");panel.setAttribute("aria-modal","true");panel.setAttribute("aria-label","立体角色展示");
    panel.style.setProperty("--pearl",getComputedStyle(lobby).getPropertyValue("--ec"));
    panel.innerHTML='<div class="dream-stage"><div class="dream-nimbus"></div></div>'+
      '<header><span><small>INFINITE DREAM　／　3D</small><strong></strong></span><button type="button" data-view="close" aria-label="返回大厅">✕</button></header>'+
      '<aside><button type="button" data-view="compare">原画</button><button type="button" data-view="turn">环看</button><button type="button" data-view="zoom">近看</button><button type="button" data-view="reset">复位</button></aside>'+
      '<footer><span>拖动转身 · 上下调整视角</span><nav>'+
       [["idle","待机"],["run","跑步"],["wave","挥手"],["joy","雀跃"],["cast","施法"]].map(([key,label])=>'<button type="button" data-motion="'+key+'">'+label+'</button>').join("")+'</nav></footer>';
    panel.querySelector("strong").textContent=state.name;
    const stage=panel.querySelector(".dream-stage");
    const ref=new Image();ref.className="dream-reference";ref.alt=state.name+" · 主页原画";ref.src="assets/hero_"+state.id+".png";
    stage.append(ref,canvas);
    panel.querySelector("[data-motion]").classList.add("selected");
    panel.addEventListener("click",e=>{
      const btn=e.target.closest("button");if(!btn)return;
      const action=btn.dataset.view,motion=btn.dataset.motion;sfx("click");
      if(action==="close")return closePanel();
      if(action==="reset"){reset();return;}
      if(action==="turn"){auto=!auto;velocity=0;btn.classList.toggle("selected",auto);}
      if(action==="zoom"){scale=scale>1.3?1:1.83;}
      if(action==="compare"){
        btn.classList.toggle("selected",panel.classList.toggle("with-ref"));
        reset();controllerResize();
      }
      if(motion){
        modePick=motion;play(motion==="run"?"idle":motion);
        panel.querySelectorAll("[data-motion]").forEach(b=>b.classList.toggle("selected",b===btn));
      }
    });
    lobby.parentElement.appendChild(panel);
    lobby.inert=true;
    panel.querySelector("[data-view=close]").focus({preventScroll:true});controllerResize();
  }
  const watch=new MutationObserver(()=>{if(!lobby.isConnected)detached();});
  watch.observe(lobby.parentElement,{childList:true});
  open.onclick=()=>{sfx("click");showPanel();};
  mode.onclick=()=>{
    sfx("click");wanted=!wanted;prefer(wanted);
    if(wanted){graphicsLost=false;activate();}
    else{release();choose.classList.remove("dream-wait");}
  };
  h.addEventListener("click",e=>{
    if(ignoreUntil>performance.now()){e.preventDefault();e.stopImmediatePropagation();}
  },{capture:true,signal});
  window.addEventListener("resize",controllerResize,{signal});
  window.addEventListener("keydown",e=>{
    if(!panel)return;
    if(e.code==="Escape"){closePanel();}
    else if(e.code==="Tab"){
      const buttons=Array.from(panel.querySelectorAll("button"));
      const i=buttons.indexOf(document.activeElement);
      buttons[(i+(e.shiftKey?-1:1)+buttons.length)%buttons.length].focus({preventScroll:true});
    }
    else if(e.code==="ArrowRight"||e.code==="ArrowLeft"){yaw+=(e.code==="ArrowRight"?1:-1)*Math.PI/12;velocity=0;}
    else if(e.code==="Digit0"){reset();}
    else return;
    e.preventDefault();e.stopImmediatePropagation();
  },{capture:true,signal});
  refresh();
  return {beginSwap,select,react};
}
