// Volumetric counterparts to the game's critters/*.png strips. One indexed
// material per active body. Locomotion weights (the fourth pigment component)
// retime wings, legs and tails without introducing a second enemy simulation.
import {clamp,angDiff,TAU} from "../util.js";
import {Builder,altitude,paint} from "./scenery.js";

const black="#221c32",ivory="#fff9db";
function eyes(b,x,y,z,r,colour=black){
  for(const d of [-1,1]){
    b.oval(d*x,y,z,r*.74,r,r*.63,colour,7,5);
    b.oval(d*x-r*.18,y+r*.42,z+r*.55,r*.23,r*.26,r*.2,"#ffffff",6,4);
  }
}
function slime(b,purple){
  const deep=purple?"#7035a1":"#159d5d",mid=purple?"#bd64f5":"#49ed73",top=purple?"#f6c3ff":"#d4ff77";
  b.rings(0,0,0,[[.1,1],[.3,10,9,deep],[3,13,11,deep],[8,12,10,mid],[13,9,8,mid],[16,5,5,top],[17,.02,.02,top]],deep,16);
  eyes(b,4.2,7.7,9.7,2);
  b.oval(-4.5,12.8,6.4,2.7,1.35,.96,ivory,7,4);
  b.oval(-7.2,10.7,6.9,.76,.71,.76,ivory,6,4);
  b.oval(0,5.6,10.74,1.1,.53,.46,black,7,4);
  return 18;
}
function carapace(b,spider){
  const hull=spider?"#23515d":"#3c7973",sea=spider?"#457f7c":"#84c9a0";
  const m=spider?"#6fd1ae":"#b2f3b1",j=spider?"#14304b":"#264460";
  b.rings(0,0,-4,[[4,.1],[4.6,6,7,j],[9,10,11,hull],[13,9,10,sea],[16,7.2,8,sea],[18,.01,.02,m]],hull,11);
  b.oval(0,8,6,7,5.8,6,hull);
  for(const d of [-1,1]){
    b.oval(5.1*d,13.2,-11,3,4,2.3,sea,7,5);
    b.beam([d*.9,17,-5],[d*.8,15,3],.68,j,5);
    b.beam([d*1.1,16.3,-4],[d*7,14.67,-5],.94,m,5,.65);
    b.beam([d*5,14.66,-5],[d*7.3,12,-12],.67,m,5,.33);
    if(spider){
      b.beam([d*3,6,10],[d*2,3,13],1.23,ivory,6,.16);
      b.oval(4*d,10,10,1.25,1.22,1.15,"#ff7454",6,4);
    }else{
      b.beam([d*3,12,9],[d*6.4,15,14],.72,j,5);
      b.beam([d*6.4,15,14],[d*6.7,20,15.5],.61,m,5,.3);
      b.oval(d*6.7,20,15.5,1,1.2,1,m,6,4);
    }
    const n=spider?4:3;
    for(let k=0;k<n;k++){
      const a=k/(n-1)*2-1,X=d*(16-Math.abs(a)*4);
      b.wind=(k%2?1:-1)*d>0?51:102;
      const elbow=[X*.87,10-Math.abs(a),a*10];
      const wrist=[X,3.2,a*12.9];
      b.beam([d*5,7,a*6],elbow,1.32,j,5,.92);
      b.beam(elbow,wrist,.96,hull,5,.62);
      b.oval(...elbow,1.4,1.2,1.2,m,5,4);
      b.beam(wrist,[X*1.09,.1,a*14],.78,j,5,.42);
      b.wind=0;
    }
  }
  eyes(b,2.25,8.8,11.55,1.57,spider?"#f23a36":"#68f982");
  return 21;
}
function mushroom(b){
  const butter="#ffdfa0",dark="#7d3027",red="#d44a2d",orange="#ed6b3b";
  b.rings(0,0,0,[[1,.1],[2,8],[7,9],[12,7],[15,7.1],[18,.1]],butter,12);
  for(const d of [-1,1]){
    b.wind=d===1?51:102;
    b.oval(d*5,2,2,3.5,2.2,5,"#c17c51",7,4);
    b.oval(d*8,7,2,2.8,4,3,ivory,7,4);
    b.wind=0;
  }
  b.rings(0,0,0,[[13,.1,.1,"#9f5132"],[13.9,13,12,dark],[15,14,13,red],[20,12,11,red],
    [25,8,7,orange],[26.8,4,4,orange],[27,.02,.01,orange]],red,16);
  for(let i=0;i<6;i++){
    const a=TAU*i/6+.34;
    b.oval(11.5*Math.sin(a),19.7,10.6*Math.cos(a),2.28,2.17,2.4,ivory,7,5);
  }
  b.oval(-3,25.5,3.3,4,1.45,3.5,ivory,8,5);
  eyes(b,3.32,10.7,7,1.71);
  return 28;
}
function frog(b,big){
  const green=big?"#32816a":"#48943f",light=big?"#69c6a0":"#8ec949",yellow="#fada55";
  b.oval(0,7.3,-2.5,10.3,7,12,green,11,6);
  b.oval(0,6.4,3,8.75,5.4,9,"#fff3af",9,5);
  for(const d of [-1,1]){
    b.wind=d<0?51:102;
    b.oval(8*d,4.6,-5,4.75,4.5,8.7,light);
    b.beam([6*d,8,5],[8*d,1.15,10],2.15,green,6,1.85);
    for(let k=-1;k<=1;k++)b.beam([d*8,1.15,10],[d*8+k*1.92,.39,13.5-Math.abs(k)*.77],.83,yellow,5,.59);
    b.wind=0;
    b.oval(d*6,14,5.6,5.1,5.4,5.5,light,9,6);
    b.oval(d*6,14,9,3.7,3.5,3.5,yellow,8,6);
    b.oval(d*9.8,11.6,4,2.8,1.5,1.65,"#de8537",6,4);
  }
  b.oval(0,10,6.43,10.81,3.78,7.1,light);
  eyes(b,5.8,14.4,12,2.48);
  b.beam([-4.6,8,12.5],[4.6,8,12.5],.54,"#80491d",5);
  return 20;
}
function snake(b){
  const pine="#236442",leaf="#6ccb46";
  let prev=[0,10,4.1];
  for(let i=0;i<13;i++){
    const t=(i+1)/13,next=[5*Math.sin(t*10),2.8+5*Math.exp(-t*7),4.1-31*t];
    b.wind=185;
    b.beam(prev,next,3.31-i*.21,i%2?pine:leaf,7,3.09-i*.218);
    b.oval(...prev,3.38-i*.217,3.3-i*.215,3.35-i*.211,i%2?leaf:pine,7,4);
    prev=next;
  }
  b.wind=0;
  b.oval(0,10,7,6.5,5,7.1,leaf,9,6);
  b.oval(0,7.7,10,5.5,2,4,ivory,8,5);
  eyes(b,3.8,11,12,1.67);
  b.beam([0,7.59,13],[0,7.43,18],.41,"#f33d61",5,.3);
  return 16;
}
function bat(b){
  b.oval(0,4,0,5.4,5.2,5.1,"#692e63");
  for(const d of [-1,1]){
    b.beam([d*2,6,0],[d*5.6,13,1],2.4,"#b54575",6,.04);
    b.beam([d*1.48,2,4],[d*1.1,-.16,5.25],.86,ivory,5,.1);
    const edge=[[3,3,0],[8,8,-1],[15,9,0],[23,6,-2],[18,3,-2],[17,-1,-2.7],[12,.9,-1],[10,-2,-1],[6,.65,0]];
    b.wind=248;
    const f=i=>[edge[i][0]*d,edge[i][1],edge[i][2]];
    for(let i=1;i<edge.length-1;i++)b.tri(f(0),f(i),f(i+1),"#6f396f");
    for(let i=0;i<3;i++)b.beam(f(i),f(i+1),.69,"#ad6196",5,.48);
    for(let i=3;i<=7;i+=2)b.beam(f(0),f(i),.53,"#3f2248",5,.35);
    b.wind=0;
  }
  eyes(b,2.13,5.32,4.5,1.52,"#ff5456");
  return 14;
}
function eyeball(b){
  b.oval(0,6,0,11,11,11,"#fee8d8",14,10);
  b.oval(0,6,9.38,6.45,6.45,2.6,"#48c658",12,8);
  b.oval(0,6,11.4,4.32,4.32,1.2,"#184836",10,7);
  b.oval(-1.85,7.76,12.31,1.65,1.65,.8,ivory,7,5);
  for(const d of [-1,1]){
    b.beam([d*9,6,6.35],[d*7.8,8.1,7.48],.45,"#db654e",5,.3);
    b.beam([d*7.8,8.1,7.48],[d*6.3,8,8.85],.33,"#db654e",5,.21);
  }
  b.wind=185;
  b.beam([0,-2,0],[1,-9,-5],2.5,"#ac5250",7,1.5);
  b.beam([1,-9,-5],[0,-15,-10],1.6,"#ec7f62",7,.41);
  b.wind=0;
  return 17;
}
const builders={slime:b=>slime(b,false),slime_purple:b=>slime(b,true),bat,eyeball,snake_vine:snake,
  frog:b=>frog(b,false),frog_big:b=>frog(b,true),beetle:b=>carapace(b,false),spider:b=>carapace(b,true),mushroom};
export function supports(e){return !!builders[e.type]&&!e.worldBoss&&!e.boss;}
export function critterGeometry(T,type){
  const b=new Builder(),height=builders[type](b);
  return {geo:b.geometry(T),height};
}
export function encounter(T,scene,materials){
  const shapes=new Map(),active=new Map(),cooling=[];
  function spawn(e){
    if(!shapes.has(e.type))shapes.set(e.type,critterGeometry(T,e.type));
    const {geo,height}=shapes.get(e.type);
    const material=materials.actors.clone();
    const body=new T.Mesh(geo,material);
    body.name="Critter."+e.type;scene.add(body);
    const c={body,height,e,prevX:e.x,prevY:e.y,turn:0,walk:0,deadTime:0,seen:true};
    active.set(e.id,c);return c;
  }
  function free(c){c.body.removeFromParent();c.body.material.dispose();}
  function step(game,me,dt,time,shadow,labels,fx,visible){
    for(const c of active.values())c.seen=false;
    for(const e of game.enemies){
      if(!supports(e)||e.dead||e.hidden||Math.hypot(e.x-me.x,e.y-me.y)>616)continue;
      const d=Math.hypot(e.x-me.x,e.y-me.y),tracked=me.target===e||me.target?.id===e.id;
      // An off-screen jumper can still land inside the camera frustum.
      if((e.st==="aim"||e.st==="jump")&&Number.isFinite(e.lx)&&Number.isFinite(e.ly))
        fx.ring(e.lx,e.ly,e.r+26,"#ff6246",.86,2);
      if(!visible(e.x,(e.z||0)+(e.def.fly?25:12),e.y,Math.max(29,e.r*2.24))){
        const existing=active.get(e.id);
        if(existing){existing.seen=true;existing.body.visible=false;existing.prevX=e.x;existing.prevY=e.y;}
        if(d<220&&e.aggro)labels.threat(e.x,e.r,e.y,d);
        continue;
      }
      const c=active.get(e.id)||spawn(e);
      c.seen=true;c.body.visible=true;
      const body=c.body,dx=e.x-c.prevX,dz=e.y-c.prevY;
      c.prevX=e.x;c.prevY=e.y;
      const moving=Math.hypot(dx,dz)>.021;
      const angle=e.aggro?Math.atan2(me.x-e.x,me.y-e.y):moving?Math.atan2(dx,dz):Math.sin(e.wob+time*.88)*.54;
      c.turn+=angDiff(c.turn,angle)*Math.min(1,dt*12);
      c.walk+=moving?Math.hypot(dx,dz)*.32:dt*1.8;
      const breath=Math.sin(e.anim*4.7+e.wob),freeze=e.freezeT>0;
      const jump=e.st==="hop"?Math.sin(Math.PI*clamp(e.cd/.45)):0;
      const aim=e.st==="aim"?clamp(1-e.cd/.55):0;
      const scale=e.r/12*clamp(1-e.spawnT/.44,.15,1);
      const y=altitude(e.x,e.y)+(e.z||0)+(e.def.fly?22+2.7*breath:0)+jump*8;
      const stretch=.035*breath+jump*.14-aim*.27;
      body.position.set(e.x,y,e.y);
      body.rotation.set(e.st==="jump"?-.15:0,c.turn,0);
      body.scale.set(scale*(1-.5*stretch),scale*(1+stretch),scale*(1-.5*stretch));
      body.material.uniforms.battle.value.set(e.type==="bat"?e.anim*19:c.walk,moving?1:.13,clamp(e.flash*14),freeze?1:0);
      shadow.add(e.x,e.y,e.r*1.41);
      const h=y+c.height*scale*(1+stretch)+6;
      if(tracked||e.elite)fx.ring(e.x,e.y,e.r*1.56,e.elite?"#ffb33c":"#fffbc7",.84,1);
      if(e.spawnT>0)fx.ring(e.x,e.y,e.r*1.8,"#fccefc",.86,1);
      if(e.freezeT>0||e.stunT>0||e.burnT>0)fx.orb(e.x,h,e.y,3.5,e.freezeT>0?"#89f1ff":e.stunT>0?"#ffed77":"#ff6335",.91);
      if(d<315&&(tracked||e.aggro||e.hp<e.maxHp||e.elite))labels.health(e.x,h,e.y,e,tracked,d);
      if(d<220&&e.aggro)labels.threat(e.x,y+e.r,e.y,d);
    }
    for(const [id,c] of active){
      if(c.seen)continue;
      active.delete(id);
      if(c.e.dead||c.e.hp<=0)cooling.push(c);
      else free(c);
    }
    for(let i=cooling.length-1;i>=0;i--){
      const c=cooling[i];
      c.deadTime+=dt;
      const t=c.deadTime/.31;
      if(t>1){free(c);cooling.splice(i,1);continue;}
      const r=c.e.r,sc=r/12*(1-t*t);
      c.body.scale.set(sc*(1+.32*t),sc*(1-.34*Math.sin(t*Math.PI)),sc);
      c.body.rotation.z+=dt*3;
      const {x,y,z}=c.body.position;
      c.body.material.uniforms.battle.value.z=.77*(1-t);
      for(let j=0;j<5;j++){
        const a=j*TAU/5+c.turn*.47;
        fx.orb(x+Math.sin(a)*r*t*2.1,y+r*.61+(1.24+Math.sin(j+4)*.5)*Math.sin(t*Math.PI)*r,z+Math.cos(a)*r*t*2.1,(1-t)*3.4,ivory,.91);
      }
    }
  }
  return {step,dispose(){
    for(const c of [...active.values(),...cooling])free(c);
    for(const {geo} of shapes.values())geo.dispose();
    shapes.clear();active.clear();cooling.length=0;
  }};
}
