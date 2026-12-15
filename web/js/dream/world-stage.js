// A presentation adapter, not a second game. The active Game owns collision,
// timers, combat, portals, quests, rewards and persistence in either view.
import {threeEngine} from "./portrait-view.js";
import {drawMiniHud} from "../world.js";
import {input} from "../input.js";
import {makeWorldClock} from "./world-clock.js";

export function worldStage(app,original,toast){
  const g=app.game,me=app.me,hud=document.querySelector(".hud.world");
  if(!g?.world||g.mode!=="solo"||!g.ws||!hud)return null;
  const bar=hud.querySelector(".tr");
  const controls=document.createElement("div");
  controls.className="dream-world-tools";
  controls.innerHTML='<button type="button" class="dream-north" title="恢复朝北视角" aria-label="恢复朝北视角" hidden>北</button>'+
    '<button type="button" class="dream-camera" title="切换镜头距离" hidden>俯瞰</button>'+
    '<button type="button" class="dream-quality" aria-label="调整画质" title="切换自动、高清或流畅画质" hidden>自动</button>'+
    '<button type="button" class="dream-world-mode" title="探索视角 · 数据草原" aria-label="切换 3D 探索与 2D 原图" aria-pressed="false">3D</button>';
  bar.insertBefore(controls,bar.querySelector(".hud-help")||bar.querySelector(".pausebtn"));
  const [north,view,quality,mode]=controls.children;
  let profile=0;
  let ticket=0,scene=null,drag=null,held=0,tactical=false,loading=false;
  const clock=makeWorldClock();
  const ctrl=new AbortController(),signal=ctrl.signal;
  const valid=()=>app.game===g&&!app.ended&&hud.isConnected&&!signal.aborted;
  const accepts=()=>valid()&&!app.paused&&!app.cardOpen;
  const update=()=>{
    north.hidden=view.hidden=quality.hidden=!scene;
    quality.textContent=["自动","高清","流畅"][profile];
    mode.classList.toggle("lit",!!scene);
    mode.setAttribute("aria-pressed",String(!!scene));
    mode.setAttribute("aria-busy",String(loading));
    mode.textContent=scene?"2D":loading?"…":"3D";
    mode.title=scene?"切回 2D 地图":"3D 探索 · 梦境家园与数据草原";
    view.textContent=tactical?"跟随":"俯瞰";
  };
  const retreat=(msg)=>{
    ticket++;loading=false;drag=null;held=0;
    const old=scene;scene=null;
    original.style.visibility="";
    old?.dispose();update();
    if(msg&&valid())toast(msg,2600);
  };
  const fail=error=>{
    console.warn("3D world unavailable:",error);
    retreat("已切回 2D，游戏进度不受影响");
  };
  const dispose=()=>{ctrl.abort();retreat();controls.remove();};
  function toggleCamera(){
    if(!accepts()||!scene)return;
    tactical=!tactical;
    scene.setTactical(tactical);update();
  }
  view.onclick=toggleCamera;
  quality.onclick=()=>{
    if(!accepts()||!scene)return;
    profile=(profile+1)%3;scene.setQuality(profile);update();
    toast(["自动调节分辨率","高清 · 固定高分辨率","流畅 · 降低渲染负载"][profile],1500);
  };
  north.onclick=()=>{if(scene&&accepts()){scene.faceNorth();tactical=false;update();}};
  const wheel=e=>{
    if(!accepts()||!scene)return;
    e.preventDefault();
    scene.zoom(e.deltaY);
  };
  function connect(canvas){
    canvas.addEventListener("wheel",wheel,{passive:false});
    canvas.addEventListener("pointerdown",e=>{
      if(!accepts()||drag||e.button!==0)return;
      drag={id:e.pointerId,x:e.clientX,y:e.clientY};
      canvas.setPointerCapture(e.pointerId);
    });
    canvas.addEventListener("pointermove",e=>{
      if(!drag||drag.id!==e.pointerId||!scene||!accepts())return;
      const dx=e.clientX-drag.x,dy=e.clientY-drag.y;
      scene.rotate(dx,dy);
      drag.x=e.clientX;drag.y=e.clientY;
    });
    const end=e=>{if(drag&&drag.id===e.pointerId)drag=null;};
    for(const event of ["pointerup","lostpointercapture","pointercancel"])canvas.addEventListener(event,end);
    canvas.addEventListener("webglcontextlost",e=>{
      if(scene?.canvas===canvas){e.preventDefault();retreat("3D 视角已中断，切回 2D");}
    });
  }
  window.addEventListener("keydown",e=>{
    if(!scene||!accepts()||e.target?.matches("input,textarea"))return;
    if(e.code==="KeyQ"||e.code==="KeyE"){held=e.code==="KeyQ"?1:-1;}
    if(!e.repeat&&e.code==="KeyV")toggleCamera();
    if(!e.repeat&&e.code==="KeyN")north.click();
  },{signal});
  window.addEventListener("keyup",e=>{if((held===1&&e.code==="KeyQ")||(held===-1&&e.code==="KeyE"))held=0;},{signal});
  window.addEventListener("blur",()=>{held=0;drag=null;},{signal});
  mode.onclick=async()=>{
    if(!accepts())return;
    if(scene||loading){retreat();return;}
    loading=true;update();
    const n=++ticket;
    try{
      const [T,{createMeadow,outOfBounds}]=await Promise.all([threeEngine(),import("./meadow.js")]);
      if(n!==ticket||!valid())return;
      const msg=outOfBounds(g,me);
      if(msg){retreat(msg);return;}
      await new Promise(ok=>requestAnimationFrame(ok));
      if(n!==ticket||!valid())return;
      scene=createMeadow(T,g,me,original.parentElement,hud);
      clock.suspend();
      scene.setQuality(profile);
      tactical=false;connect(scene.canvas);
      scene.draw(0,input);
      original.style.visibility="hidden";
      loading=false;update();
      toast(input.touch?"右侧空白处拖动转向 · 点北复位":"拖动或 Q / E 环看 · V 俯瞰 · N 朝北",2800);
    }catch(error){if(n===ticket)fail(error);}
  };
  return {
    dispose,
    get clock(){return scene?clock:null;},
    remap(inp){
      if(!scene)return;
      const angle=scene.yaw;
      const co=Math.cos(angle),si=Math.sin(angle),{mx,my}=inp;
      inp.mx=co*mx+si*my;inp.my=-si*mx+co*my;
      if(inp.aim!=null)inp.aim-=angle;
      if(inp.skill&&inp.castAim?.skill!=null)inp.castAim.skill-=angle;
      if(inp.ult&&inp.castAim?.ult!=null)inp.castAim.ult-=angle;
    },
    draw(dt,now){
      if(!scene)return false;
      try{
        const msg=scene.guard();
        if(msg){retreat(msg);return false;}
        if(dt>0){
          if(held)scene.orbit(held*1.9*dt);
        }else if(!accepts())held=0;
        scene.draw(dt,input);
        drawMiniHud(g,me,now);
        return true;
      }catch(error){fail(error);return false;}
    }
  };
}
