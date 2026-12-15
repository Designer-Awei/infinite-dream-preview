// The same single-player Game, shown from behind or above. All positions are
// the actual map's pixels: +X east, +Z south, +Y height. No second tick or save.
import {T as SIZE} from "../data.js";
import {CRATE,BARREL} from "../map.js";
import {BUILD} from "../home.js";
import {dayKey} from "../world.js";
import {angDiff,clamp,lerp,TAU} from "../util.js";
import {createCharacter,STEP_RADIUS} from "./model.js";
import {resident} from "./residents.js";
import {worldMaterials,altitude} from "./scenery.js";
import {makeLand} from "./meadow-land.js";
import {prop} from "./village.js";
import {effects,magicProp} from "./spells.js";
import {encounter,supports} from "./critters.js";

const scale=56/440;
const basePitch=.265,baseDistance=225;
const range=(a,b)=>Math.hypot(a.x-b.x,a.y-b.y);
// Keep the saved teleport point exact. The visual pennant can be tethered
// to a chest's outer corner instead of piercing its lid.
export function pennantAnchor(flag,chests){
  const c=chests.find(o=>range(o,flag)<29);
  return c?{x:c.x+(flag.x<c.x?-27:27),y:c.y-15}:flag;
}
export function outOfBounds(game,me){
  const m=game.map,i=Math.floor(me.y/SIZE)*m.W+Math.floor(me.x/SIZE);
  if(!game.ws||me.mounted||game.ws.ride||m.biome[i]!==0)
    return "3D 探索开放梦境家园与数据草原步行区，已返回 2D";
  if(game.enemies.some(e=>!e.dead&&!supports(e)&&range(e,me)<(e.aggro?410:296)))
    return "前方是首领或其他区域生物，请使用 2D 战斗视角";
  return "";
}
function overlay(T,host,camera){
  const canvas=document.createElement("canvas");
  canvas.className="dream-world-labels";
  canvas.setAttribute("aria-hidden","true");
  const g=canvas.getContext("2d"),p=new T.Vector3();
  host.appendChild(canvas);
  let w=1,h=1,fonts="sans-serif",size=13;
  function resize(width,height){
    w=width;h=height;
    const ratio=Math.min(1.5,devicePixelRatio||1,1800/Math.max(w,h));
    canvas.width=Math.round(w*ratio);canvas.height=Math.round(h*ratio);
    g.setTransform(ratio,0,0,ratio,0,0);
    fonts=getComputedStyle(document.body).fontFamily;
    size=clamp(Math.round(h*.021),11,18);
  }
  const used=[];
  function begin(){g.clearRect(0,0,w,h);used.length=0;}
  function label(x,y,z,text,important=false,tone="#fff3c2",radius=1){
    p.set(x,y,z).project(camera);
    if(p.z<0||p.z>1||Math.abs(p.x)>1||Math.abs(p.y)>1)return;
    const font=Math.round(size*radius),cx=(.5+.5*p.x)*w,cy=(.5-.5*p.y)*h;
    if(cy<font||cy>h-font)return;
    g.font="700 "+font+"px "+fonts;
    g.textAlign="center";g.textBaseline="middle";
    const ww=g.measureText(text).width+font*1.5,hh=font*1.85;
    if(cx<ww*.52||cx>w-ww*.52)return;
    if(!important&&(cy<h*.113&&(cx<w*.29||cx>w*.65)||cy>h*.83&&cx>w*.62))return;
    if(!important&&used.some(r=>Math.abs(r.x-cx)<(r.w+ww)*.51&&Math.abs(r.y-cy)<hh*1.1))return;
    used.push({x:cx,y:cy,w:ww});
    if(important){
      g.beginPath();
      if(g.roundRect)g.roundRect(cx-ww*.5,cy-hh*.5,ww,hh,hh*.48);
      else g.rect(cx-ww*.5,cy-hh*.5,ww,hh);
      g.fillStyle="rgba(22,40,58,.89)";g.fill();
      g.lineWidth=1.25;g.strokeStyle="rgba(189,245,234,.72)";g.stroke();
      g.fillStyle="#bcffed";
    }else{
      g.strokeStyle="rgba(36,32,50,.83)";g.lineWidth=Math.max(2,font*.24);g.lineJoin="round";g.strokeText(text,cx,cy);
      g.fillStyle=tone;
    }
    g.fillText(text,cx,cy);
  }
  function health(x,y,z,e,tracked,d){
    p.set(x,y,z).project(camera);
    if(p.z<0||p.z>1||Math.abs(p.x)>1||Math.abs(p.y)>1)return;
    const cx=(.5+.5*p.x)*w,cy=(.5-.5*p.y)*h;
    const bw=clamp(h*.071*(e.elite?1.5:1)*(1.16-d/750),25,80),bh=clamp(h*.009,3,7);
    if(cy<h*.096||cy>h*.924)return;
    if(e.elite&&cy>size*2.5)label(x,y+7,z,"精英 · "+e.def.name,false,"#ffdb8d",.9);
    g.fillStyle=tracked?"#fff3a0":"#292236";
    g.fillRect(cx-bw/2-1.5,cy-1.5,bw+3,bh+3);
    g.fillStyle="#352235";g.fillRect(cx-bw/2,cy,bw,bh);
    g.fillStyle=e.elite?"#ff974a":"#ff4e71";g.fillRect(cx-bw/2,cy,bw*clamp(e.hp/e.maxHp),bh);
    if(e.shieldHp>0){g.fillStyle="#72d6fa";g.fillRect(cx-bw/2,cy-4,bw*e.shieldHp/e.shieldMax,2);}
    for(let i=0;i<e.tide;i++){
      g.beginPath();g.arc(cx+(i-.5)*7,cy+bh+5,2.3,0,TAU);g.fillStyle="#9af9ff";g.fill();
    }
  }
  function threat(x,y,z,d){
    p.set(x,y,z).project(camera);
    if(p.z<1&&p.z>0&&Math.abs(p.x)<.96&&Math.abs(p.y)<.87)return;
    const behind=p.z>1?-1:1;
    const a=Math.atan2(-p.y*behind,p.x*behind);
    const ux=Math.cos(a),uy=Math.sin(a),t=Math.min(.45*w/Math.abs(ux),.36*h/Math.abs(uy));
    const px=w*.5+t*ux,py=h*.5+t*uy;
    g.save();g.translate(px,py);g.rotate(a);
    g.fillStyle=d<100?"#ff4968":"#ffb170";g.strokeStyle="#461c37";g.lineWidth=1.5;
    g.beginPath();g.moveTo(8,0);g.lineTo(-5,-6);g.lineTo(-3,0);g.lineTo(-5,6);g.closePath();
    g.stroke();g.fill();g.restore();
  }
  return {resize,begin,label,health,threat,dispose(){canvas.remove();}};
}
function shadows(T,scene){
  const model=new T.InstancedMesh(new T.PlaneGeometry(2,2),new T.ShaderMaterial({
    transparent:true,depthWrite:false,
    vertexShader:"varying vec2 disc;void main(){disc=uv*2.-1.;gl_Position=projectionMatrix*modelViewMatrix*instanceMatrix*vec4(position,1.);}",
    fragmentShader:"varying vec2 disc;void main(){float a=1.-smoothstep(.12,1.,dot(disc,disc));gl_FragColor=vec4(.083,.155,.173,a*.36);}"
  }),128);
  const o=new T.Object3D();
  o.rotation.x=-Math.PI*.5;
  model.frustumCulled=false;model.renderOrder=2;scene.add(model);
  return {begin(){model.count=0;},
    add(x,z,w,d=w*.66){
      if(model.count>=128)return;
      o.position.set(x,altitude(x,z)+.72,z);o.scale.set(w,d,1);o.updateMatrix();
      model.setMatrixAt(model.count++,o.matrix);
    },end(){model.instanceMatrix.needsUpdate=true;},
    dispose(){model.removeFromParent();model.geometry.dispose();model.material.dispose();model.dispose();}};
}
function setDressing(T,scene,m,mats){
  const pools=new Map();
  function activate(key,x,y,z,size=1,yaw=0){
    let p=pools.get(key);
    if(!p){
      const magic=["whale","crest","heal","coin"].includes(key);
      p={geo:(magic?magicProp(key):prop(key,m)).geometry(T),items:[],count:0,magic};
      pools.set(key,p);
    }
    let mesh=p.items[p.count];
    if(!mesh){
      mesh=new T.Mesh(p.geo,p.magic?mats.actors:mats.foliage);mesh.name="Scenery."+key;
      scene.add(mesh);p.items.push(mesh);
    }
    p.count++;mesh.position.set(x,y,z);mesh.rotation.y=yaw;mesh.scale.setScalar(size);mesh.visible=true;
    return mesh;
  }
  return {
    begin(){for(const p of pools.values())p.count=0;},
    at(key,o,size=1,yaw=0){return activate(key,o.x,altitude(o.x,o.y),o.y,size,yaw);},
    activate,
    end(){for(const p of pools.values())for(let n=p.count;n<p.items.length;n++)p.items[n].visible=false;},
    dispose(){for(const p of pools.values()){for(const item of p.items)item.removeFromParent();p.geo.dispose();}pools.clear();}
  };
}

export function createMeadow(T,g,me,host,hud){
  const canvas=document.createElement("canvas");
  canvas.className="dream-world-canvas";canvas.setAttribute("aria-label","3D 大陆探索 · 拖动转向");
  const context=canvas.getContext("webgl2",{antialias:false,alpha:false,powerPreference:"high-performance",stencil:false});
  if(!context)throw Error("WebGL 2 unavailable");
  const gl=new T.WebGLRenderer({canvas,context,antialias:false,alpha:false});
  const camera=new T.PerspectiveCamera(47,1,.65,2020);
  const frustum=new T.Frustum(),viewProj=new T.Matrix4(),probe=new T.Sphere();
  function visible(x,y,z,r){
    probe.center.set(x,y,z);probe.radius=r;
    return frustum.intersectsSphere(probe);
  }
  const scene=new T.Scene(), m=g.map, ws=g.ws, home=m.home;
  const mats=worldMaterials(T),land=makeLand(T,scene,m,mats),set=setDressing(T,scene,m,mats);
  const shadow=shadows(T,scene),people=new Map();
  const battle=encounter(T,scene,mats),fx=effects(T,scene,camera,set,shadow);
  let actor,labels,disposed=false;
  const heroes=new Map();
  function chooseHero(detail){
    if(actor?.fieldDetail===detail)return;
    let next=heroes.get(detail);
    if(!next){
      next=createCharacter(T,me.cid,{detail});next.fieldDetail=detail;
      next.root.scale.setScalar(scale);heroes.set(detail,next);
    }
    actor?.root.removeFromParent();actor=next;scene.add(actor.root);
  }
  function inkAtDistance(person){
    const dist=camera.position.distanceTo(person.root.position);
    const pixels=height*person.root.scale.y*440/(.87*Math.max(72,dist));
    // Do not render a second identical silhouette pass below a pixel wide.
    const ink=preset===1||pixels>207;
    person.contour.visible=ink;
    person.skin.material.uniforms.rimInk.value=ink?0:.48;
  }
  function dispose(){
    if(disposed)return;disposed=true;
    for(const hero of heroes.values())hero.dispose();
    heroes.clear();labels?.dispose();fx.dispose();battle.dispose();set.dispose();shadow.dispose();land.dispose();
    for(const p of people.values())p.actor.dispose();
    people.clear();mats.dispose();scene.clear();canvas.remove();
    gl.dispose();if(!context.isContextLost())gl.forceContextLoss();
  }
  try{
    chooseHero(.52);
    host.appendChild(canvas);labels=overlay(T,host,camera);
  }catch(error){dispose();throw error;}

  let yaw=0,pitch=basePitch,wantPitch=basePitch,distance=baseDistance,wantDistance=baseDistance;
  let dangerUntil=-5,combat=0;
  let x=me.x,z=me.y,prevX=x,prevZ=z;
  let targetHeading=Math.PI,heading=Math.PI,phase=0,movement=0,elapsed=0;
  let width=0,height=0,quality=1,lastFrame=0,slow=0,frames=0,actionAt=-20,wasCasting=false;
  let preset=0,idleSince=0,changedAt=0,backoff=0;
  const aim=new T.Vector3();
  function resize(){
    const w=host.clientWidth,h=host.clientHeight;
    if(!w||!h||width===w&&height===h)return;
    width=w;height=h;
    const f=preset===1?Math.min(2,Math.max(1.3,devicePixelRatio||1),2048/Math.max(w,h)):
      Math.min(1.5,devicePixelRatio||1,1536/Math.max(w,h))*quality;
    gl.setSize(Math.round(w*f),Math.round(h*f),false);
    camera.aspect=w/h;camera.updateProjectionMatrix();
    labels.resize(w,h);
  }
  function updateAvatar(dt){
    if(preset===1||wantDistance<152)chooseHero(.81);
    else if(preset===2||distance>=342)chooseHero(.38);
    else if(distance<304)chooseHero(.52);
    const dx=me.x-prevX,dz=me.y-prevZ,delta=Math.hypot(dx,dz),snap=delta>90;
    prevX=me.x;prevZ=me.y;
    const dash=me.dashT>0;
    if(snap){x=me.x;z=me.y;movement=0;}
    if(!snap&&dt>0){
      const speed=delta/dt;
      movement+=clamp((speed>5&&!dash?1:0)-movement,-dt*6.9,dt*7.2);
      if(!dash)phase+=delta/(STEP_RADIUS*scale);
      if(speed>5)targetHeading=Math.atan2(dx,dz);
      if(!me.nearStation&&(me.input.atk||me.castT>0))targetHeading=Math.PI*.5-me.face;
      const a=angDiff(heading,targetHeading);
      heading+=a*(1-Math.exp(-dt*17));
    }
    const casting=!!(me.castT>0||me.input.atk&&!me.nearStation);
    if(casting&&!wasCasting||casting&&elapsed-actionAt>1.04)actionAt=elapsed;
    wasCasting=casting;
    const age=elapsed-actionAt;
    actor.pose(elapsed,{movement,phase,travel:true,age,clip:age<1.05?"cast":"idle"});
    actor.root.rotation.set(0,heading,0);
    actor.root.position.set(me.x,altitude(me.x,me.y),me.y);
    inkAtDistance(actor);
    if(dash)actor.bones.spine.rotation.x+=.29;
    if(me.downed||me.dead)actor.bones.spine.rotation.x+=.74;
    const hit=me.hurtT>0?Math.min(1,me.hurtT*6):0;
    actor.skin.material.uniforms.atmosphere.value.set(1+.25*hit,1-hit*.41,1-hit*.28);
    shadow.add(me.x,me.y,19,12);
  }
  function updateCamera(dt){
    const follow=1-Math.exp(-dt*13);
    // Open the field of view smoothly for nearby threats, but never rotate
    // the controls or take the player's chosen bearing away.
    if(g.enemies.some(e=>e.aggro&&!e.dead&&range(e,me)<261))dangerUntil=elapsed+1.2;
    combat=lerp(combat,dangerUntil>elapsed?1:0,1-Math.exp(-dt*5.5));
    pitch=lerp(pitch,wantPitch+Math.max(0,.69-wantPitch)*combat,follow);
    distance=lerp(distance,wantDistance+Math.max(0,331-wantDistance)*combat,follow);
    x=lerp(x,me.x,follow);z=lerp(z,me.y,follow);
    const y=altitude(x,z)+27;
    const arm=distance*Math.cos(pitch);
    camera.position.set(x+arm*Math.sin(yaw),y+distance*Math.sin(pitch),z+arm*Math.cos(yaw));
    aim.set(x,y,z);
    camera.lookAt(aim);camera.updateMatrixWorld();
    frustum.setFromProjectionMatrix(viewProj.multiplyMatrices(camera.projectionMatrix,camera.matrixWorldInverse));
    mats.uniforms.heroPos.value.set(me.x,altitude(me.x,me.y)+25,me.y);
    const target=me.target;
    const focus=mats.uniforms.focus.value;
    if(target&&!target.dead&&!target.hidden&&target.r>0&&range(target,me)<325)
      focus.set(target.x,altitude(target.x,target.y)+(target.z||0)+target.r+(target.def?.fly?22:0),target.y,target.r*1.72);
    else focus.w=0;
    mats.uniforms.clock.value=elapsed;
    land.update(camera,me,frustum);
    g.view={x0:me.x-680,x1:me.x+680,y0:me.y-680,y1:me.y+680};
  }
  function updateVillage(dt,input){
    for(const p of people.values())p.actor.root.visible=false;
    const ev=ws.ev;
    const q=ws.quests;
    const ready=q&&(q.list.some(o=>o.prog>=o.n&&!o.claimed)||(!q.bonus&&q.list.every(o=>o.claimed)));
    const stations=[["quest",home.quest,ready?"每日委托 · 可领取":"每日委托",64],["board",home.board,"派遣告示板",72],
      ["steward",home.steward,"家园管家",67],["shop",m.shop,"营地工坊",66]];
    if(ev?.kind==="trader")stations.push(["trader",ev,"迷途商人",68]);
    if(ev?.kind==="meteor"&&range(me,ev)<650){
      const alive=ev.guards?.filter(e=>!e.dead&&e.hp>0).length;
      set.at(ev.open?"chest-open-gold":"chest-gold",ev,1.25);
      shadow.add(ev.x,ev.y,31,21);
      if(!ev.open)fx.ring(ev.x,ev.y,34,"#ffca87",.86,4,elapsed*.7);
      const caption=ev.open?"已开启":alive?"陨星宝箱 · 守卫 "+alive:"陨星宝箱";
      labels.label(ev.x,range(me,ev)<60?83:58,ev.y,caption,false,"#ffca87");
    }
    for(const [key,at,title,y] of stations){
      const d=range(me,at);if(d>655)continue;
      const active=ws.standAt===key;
      if(!active&&!visible(at.x,29,at.y,52))continue;
      let labelX=at.x,labelZ=at.y;
      if(key==="board"||key==="shop"){
        set.at(key,at);shadow.add(at.x,at.y,37,key==="board"?10:19);
      }else{
        let p=people.get(key);
        if(!p){
          const hero=resident(T,key,.39);
          p={actor:hero,elapsed:key==="quest"?1.4:3.6,q:0,near:false,hello:-3,step:0,side:1,phase:0};
          people.set(key,p);scene.add(hero.root);hero.root.scale.setScalar(.116);
        }
        const body=p.actor.root;
        body.visible=true;p.elapsed+=dt;
        // Step to the guest's side, instead of greeting from behind her
        // head. The station trigger and player bearing stay unchanged.
        const ax=Math.cos(yaw),az=-Math.sin(yaw);
        const lateral=(at.x-me.x)*ax+(at.y-me.y)*az;
        if(d<91&&!p.near){p.hello=p.elapsed;p.near=true;p.side=lateral<0?-1:1;}
        if(d>129)p.near=false;
        if(Math.abs(lateral)>37)p.side=Math.sign(lateral);
        const sideStep=p.side*Math.max(0,34-Math.abs(lateral))*clamp((91-d)/41);
        const prevStep=p.step;
        p.step+=clamp(sideStep-p.step,-dt*74,dt*74);
        const step=Math.abs(p.step-prevStep);
        p.phase+=step/(STEP_RADIUS*.116);
        const px=labelX=at.x+ax*p.step,pz=labelZ=at.y+az*p.step;
        const turn=d<172?Math.atan2(me.x-px,me.y-pz):0;
        p.q+=angDiff(p.q,turn)*(1-Math.exp(-dt*7));
        body.rotation.y=p.q;
        body.position.set(px,altitude(px,pz),pz);
        inkAtDistance(p.actor);
        p.actor.pose(p.elapsed,{clip:key==="steward"?"idle":"wave",age:p.elapsed-p.hello,look:clamp(angDiff(p.q,turn),-.7,.7),
          movement:dt>0?clamp(step/(dt*95)):0,phase:p.phase});
        if(key==="quest"){
          // Face the parchment outwards on the free hand, with room for the
          // other wrist to greet a player approaching the quest station.
          p.actor.armSolve(-1,1,[45,-48,48],[.85,-.25,.36],[.46,-1,-.2]);
        }
        shadow.add(px,pz,17,11);
      }
      if(d<305||active)labels.label(labelX,altitude(labelX,labelZ)+y,labelZ,
        active?(input.touch?"攻击键 · ":"J · ")+title:title,active);
    }
    if(range(me,home.board)<890){
      set.activate("farm",0,0,0);
      const pen=home.pen;
      if(range(me,{x:pen.x1,y:pen.y1})<347)labels.label((pen.x0+pen.x1)/2,42,pen.y0,"宠物牧场 Lv."+ws.home.lv.farm);
      for(const [key,o] of Object.entries(home.plots)){
        const lv=ws.home.lv[key],d=range(me,o);
        if(d>693)continue;
        set.at(lv?key:"plot",o);
        shadow.add(o.x,o.y,lv?45:34,lv?38:26);
        if(d<220)labels.label(o.x,!lv?24:key==="tower"?122:key==="spring"?30:94,o.y,
          (lv?"":"空地 · ")+BUILD[key].name+(lv?" Lv."+lv:""),false,lv?"#ffe5ac":"#e8ebfa",.9);
      }
    }
    const today=dayKey();
    for(const c of m.chests){
      const d=range(me,c);if(d>590)continue;
      const open=ws.opened.has(c.id);
      set.at("chest"+(open?"-open":"")+(c.gold?"-gold":""),c);
      shadow.add(c.x,c.y,24,16);
      if(open&&d<56)labels.label(c.x,80,c.y,"已开启",false,"#c5e1d0");
      if(!open&&d<315)labels.label(c.x,41+42*clamp((85-d)/41)+3*Math.sin(elapsed*2.1),c.y,c.gold?"鎏金宝箱":"草原宝箱",false,"#ffe488");
    }
    for(const n of m.nodes){
      if(ws.nodeDay[n.id]===today||range(me,n)>500)continue;
      set.at("node",n);shadow.add(n.x,n.y,13);
      if(range(me,n)<175)labels.label(n.x,31,n.y,"草芯",false,"#ceffb5");
    }
    for(const o of land.objects){
      if(range(me,o)>550)continue;
      if(m.t[o.i]===CRATE||m.t[o.i]===BARREL){
        set.at(m.t[o.i]===CRATE?"crate":"barrel",o);shadow.add(o.x,o.y,19,18);
      }
    }
    if(ws.flag&&range(me,ws.flag)<690){
      const pole=pennantAnchor(ws.flag,m.chests);
      set.at("flag",pole);
      if(pole!==ws.flag)fx.ring(ws.flag.x,ws.flag.y,25,"#ff9dcc",.79,1);
      labels.label(pole.x,57,pole.y,"我的旗帜",false,"#ffc8e0");
    }
    for(const gate of m.waypoints)if(range(me,gate)<680){
      set.at(ws.gates.has(gate.id)?"lit":"portal",gate);
      labels.label(gate.x,77,gate.y,gate.name,false,"#cbffff");
    }
    for(const f of m.ferries)for(const point of [f.a,f.b])if(range(me,point)<510){
      set.at("pier",point);
      labels.label(point.x,50,point.y,f.name,false,"#c4f4ff");
    }
    for(const o of g.floaters||[]){
      if(Math.hypot(o.x-me.x,o.y-me.y)>342)continue;
      labels.label(o.x,62+(o.max-o.life)*18,o.y+38,o.s,false,o.color,clamp(o.size,.9,1.3));
    }
  }
  function draw(dt,input){
    if(disposed||!host.clientWidth)return;
    if(dt===0&&frames>0&&width===host.clientWidth&&height===host.clientHeight)return;
    const now=performance.now();
    if(lastFrame&&dt>0&&!preset){
      const interval=now-lastFrame;
      if(interval<240)slow=lerp(slow,interval,.11);
      else if(interval<1300)slow=lerp(slow,160,.11);
      if(me.moving||me.input.atk||me.dashT>0)idleSince=now;
      // Hysteresis: no resolution chatter at the threshold. Only try
      // increasing once stationary with spare frame time. Manual sharp mode
      // is for inspecting the art and never throttles automatically.
      if(frames>30&&slow>42&&quality>.63&&now-changedAt>2500){
        quality=Math.max(.63,quality-.185);frames=0;width=0;slow=0;
        changedAt=now;backoff=now+9200;
      }else if(frames>140&&slow>0&&slow<22&&idleSince+2500<now&&quality<1&&now>backoff){
        quality=Math.min(1,quality+.185);frames=0;width=0;slow=0;
        changedAt=now;backoff=now+6900;
      }
    }
    frames++;lastFrame=now;elapsed+=dt;resize();shadow.begin();set.begin();labels.begin();fx.begin();
    if(Math.hypot(me.x-prevX,me.y-prevZ)>90){x=me.x;z=me.y;combat=0;dangerUntil=-5;}
    updateCamera(dt);updateAvatar(dt);updateVillage(dt,input);
    battle.step(g,me,dt,elapsed,shadow,labels,fx,visible);
    fx.step(g,me,elapsed);
    shadow.end();set.end();fx.end();
    gl.render(scene,camera);
  }
  return {canvas,draw,dispose,get yaw(){return yaw;},guard:()=>outOfBounds(g,me),
    setQuality(mode){preset=mode;quality=mode===2?.63:1;width=0;slow=0;changedAt=performance.now();frames=0;},
    rotate(dx,dy){yaw+=dx*TAU/Math.max(420,width*.88);wantPitch=clamp(wantPitch+dy*.003,.158,1.23);},
    orbit(angle){yaw+=angle;},
    zoom(dy){wantDistance=clamp(wantDistance*Math.exp(.001*dy),115,560);},
    setTactical(on){wantPitch=on?.93:basePitch;wantDistance=on?412:baseDistance;},
    faceNorth(){yaw=0;wantPitch=basePitch;wantDistance=baseDistance;}
  };
}
