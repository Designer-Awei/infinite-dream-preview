// Read-only world VFX. Every wave, aiming mark and pickup corresponds to a
// live Game object. Never infers a hit, consumes a resource or rolls damage.
import {ELEM} from "../data.js";
import {TAU,clamp} from "../util.js";
import {altitude,dye,Builder} from "./scenery.js";

const shades={web:"#f2f9ff",whale:"#66e1ff",tide:"#52baff",inkcircle:"#a096ff",domain:"#ffb439",station:"#ff9cdb",tome:"#b28aff",poison:"#cd5dff"};
export function magicProp(name){
  const b=new Builder();
  if(name==="coin"){
    b.rings(0,0,0,[[-1,.02],[-1,4.5,4.5,"#ce7925"],[-.46,5.1],[.52,5.1],[1,4.5,4.5,"#ffe070"],[1,.04]],"#ffc635",12);
    b.hoop(0,1,0,3.78,.46,"#fff291",true,12);b.box(0,1.18,0,1.38,.6,4,"#b76c1f");
  }else if(name==="whale"){
    // A miniature of the tide companion: pearl belly, two dorsal marks,
    // flippers, a narrowing caudal peduncle and paired flukes, nose +Z.
    const q="#155397",ice="#e7fdff",surf="#3a9bdb",rim="#69d3f8";
    b.oval(0,2,7,20,17,29,surf,16,11);
    b.oval(0,-5,9,18,11.3,26.1,ice,16,11);
    b.beam([0,1,-5],[0,5,-31],15,q,13,5);
    b.beam([0,5,-31],[0,9,-39],5,rim,11,3.7);
    for(const d of [-1,1]){
      b.oval(d*9,9,-40,10,2,6,surf);
      b.beam([d*10,9,-40],[d*20,12,-48],4,rim,8,.37);
      b.beam([d*15,.6,6],[d*30,-7,-6],5.7,q,10,1);
      b.oval(d*13,3,26,2.4,2.5,2.9,"#07214a");
      b.oval(d*13,4.2,28,.8,.83,.84,ice);
      b.oval(d*7,16.85,11,2,1.7,4,rim);
    }
    b.beam([0,15,0],[0,23,-8],5,q,9,.46);
  }else if(name==="crest"){
    // A swept, curling crest. Its half-width is the skill collision radius,
    // not a circular projectile pretending to be the entire surf front.
    for(let i=0;i<=26;i++){
      const t=i/13-1,s=1-.67*t*t,x=24*t,z=8*s-4;
      const v=b.vertex(x,-8*s,z-6,"#0f6ab0");
      b.vertex(x,.85*s,z+2,"#36c8ff");
      b.vertex(x,8*s+1.2*Math.sin(i),z,"#84ecff");
      b.vertex(x,9.09*s+1.2*Math.sin(i),z-4,"#ffffff");
      b.vertex(x,6*s+.7*Math.cos(i),z-6,"#d4ffff");
      if(i>0)for(let j=0;j<4;j++){
        const p=v+j;
        b.indices.push(p-5,p-4,p,p,p-4,p+1);
      }
    }
  }else if(name==="heal"){
    b.oval(0,6,0,9,6,9,"#f583be",10,7);
    b.box(0,12,0,3,3,9,"#fff6f6");b.box(0,12,0,9,3,3,"#fff6f6");
  }
  return b;
}

function makeInstances(T,scene,geo,capacity,ground=false,beam=false){
  const paint=new T.InstancedBufferAttribute(new Float32Array(capacity*4),4);
  paint.setUsage(T.DynamicDrawUsage);
  geo.setAttribute("paint",paint);
  const mat=new T.ShaderMaterial({
    transparent:true,depthWrite:false,side:T.DoubleSide,forceSinglePass:true,
    defines:{ON_GROUND:ground?1:0,BEAM:beam?1:0},
    vertexShader:[
      "attribute vec4 paint; varying vec2 tex; varying vec4 colour;",
      "void main(){",
      "vec4 p=instanceMatrix*vec4(position,1.);",
      "#if ON_GROUND",
      // Keep fields attached to the same undulating mesh as the cast point.
      "p.y+=1.13*sin(p.x*.015)+1.45*cos(.012*p.z+.006*p.x)+.53*sin(p.z*.026-p.x*.035);",
      "#endif",
      "colour=paint;tex=uv*2.-1.;gl_Position=projectionMatrix*viewMatrix*p;}"
    ].join("\n"),
    fragmentShader:[
      "varying vec2 tex;varying vec4 colour;",
      "void main(){",
      "vec3 c=colour.rgb;float mode=floor(colour.w*.5);float a=colour.w-2.*mode;",
      "#if ON_GROUND",
      "float d=length(tex);if(d>1.)discard;",
      "float edge=1.-smoothstep(.018,.056,abs(d-.946));",
      "float inner=1.-smoothstep(.01,.027,abs(d-.87));",
      "float f=0.;",
      "if(mode<1.5)f=.1+.94*edge+.36*inner;",
      "else if(mode<2.5)f=.19+.36*d+.84*edge;",
      "else if(mode<3.5){",
      "float strand=min(min(abs(tex.x),abs(tex.y)),.707*abs(abs(tex.x)-abs(tex.y)));",
      "float walls=abs(fract(d*3.18+.54)-.5);",
      "f=.14+.65*(1.-smoothstep(.009,.024,strand))+.59*(1.-smoothstep(.013,.047,walls));}",
      "else{",
      "float swirl=sin(atan(tex.y,tex.x)*4.+d*12.+mode);",
      "f=.15+.23*swirl*swirl+.55*edge+.32*inner;}",
      "a*=min(1.,f);",
      "#elif BEAM",
      "c=mix(c,vec3(1.),.32*(1.-tex.y*tex.y));",
      "#else",
      "float d=length(tex);if(d>1.)discard;",
      "float rim=1.-smoothstep(.38,.55,d);",
      "a*=max(rim,.66*(1.-d)*(1.-d));",
      "c=mix(c,vec3(1.),1.-smoothstep(.06,.32,d));",
      "#endif",
      "gl_FragColor=vec4(c,a);}"
    ].join("\n")
  });
  const mesh=new T.InstancedMesh(geo,mat,capacity);
  mesh.count=0;mesh.frustumCulled=false;mesh.renderOrder=ground?2:beam?3:4;
  mesh.instanceMatrix.setUsage(T.DynamicDrawUsage);scene.add(mesh);
  return {
    add(object,hex,opacity,style=0){
      if(mesh.count>=capacity||opacity<=0)return;
      const [r,g,b]=dye(hex);
      object.updateMatrix();mesh.setMatrixAt(mesh.count,object.matrix);
      paint.setXYZW(mesh.count++,r/255,g/255,b/255,clamp(opacity)+style*2);
    },
    begin(){mesh.count=0;},
    end(){
      mesh.visible=mesh.count>0;
      if(mesh.visible){
        paint.clearUpdateRanges();paint.addUpdateRange(0,mesh.count*4);paint.needsUpdate=true;
        mesh.instanceMatrix.clearUpdateRanges();mesh.instanceMatrix.addUpdateRange(0,mesh.count*16);mesh.instanceMatrix.needsUpdate=true;
      }
    },
    dispose(){mesh.removeFromParent();geo.dispose();mat.dispose();mesh.dispose();}
  };
}

export function effects(T,scene,camera,set,shadow){
  const obj=new T.Object3D(),up=new T.Vector3(0,1,0),v=new T.Vector3();
  const halos=makeInstances(T,scene,new T.PlaneGeometry(2,2),1024);
  const circles=makeInstances(T,scene,new T.PlaneGeometry(2,2,10,10),148,true);
  const beams=makeInstances(T,scene,new T.CylinderGeometry(1,1,1,6,1,true),256,false,true);
  const groups=[halos,circles,beams];
  const orb=(x,y,z,r,col,power=1)=>{
    obj.position.set(x,y,z);obj.scale.set(r*2.08,r*2.08,1);obj.quaternion.copy(camera.quaternion);
    halos.add(obj,col,power);
  };
  const ring=(x,z,r,col,power,mode=1,yaw=0)=>{
    obj.position.set(x,1.29,z);obj.rotation.set(-Math.PI/2,0,yaw);
    obj.scale.set(r,r,1);circles.add(obj,col,power,mode);
  };
  function streak(x1,y1,z1,x2,y2,z2,r,col,power){
    v.set(x2-x1,y2-y1,z2-z1);
    const len=v.length();
    if(len<.01||r<=.01)return;
    obj.position.set(x1+v.x*.5,y1+v.y*.5,z1+v.z*.5);
    obj.scale.set(r,len,r);obj.quaternion.setFromUnitVectors(up,v.normalize());beams.add(obj,col,power);
  }
  const nearby=(o,me,r=600)=>Math.abs(o.x-me.x)<r&&Math.abs(o.y-me.y)<r;
  let lastShield=-1,flare=-2;
  function step(g,me,now){
    for(const b of g.bullets){
      if(!nearby(b,me))continue;
      const x=b.x,z=b.y+(b.h||0),h=altitude(x,z)+(b.h||13)+(b.z||0),r=b.r;
      const col=b.side==="e"?b.kind==="fire"?"#ff753a":"#ff3162":(ELEM[b.elem]||ELEM.water).color;
      const speed=Math.hypot(b.vx,b.vy)||1,ux=b.vx/speed,uz=b.vy/speed;
      if(b.wave){
        set.activate("crest",x,h,z,r/24,Math.atan2(ux,uz));
        for(let i=-3;i<=3;i++){
          const offset=i*r/3;
          const back=Math.abs(i)*2;
          orb(x+uz*offset-ux*back,h+6+Math.sin(now*8+i),z-ux*offset-uz*back,2.74,"#bdf9ff");
        }
      }else{
        orb(x,h,z,r*1.16,col,.99);
        const length=Math.min(speed*.057,r*5);
        streak(x,h,z,x-ux*length,h,z-uz*length,r*.51,col,.76);
        if(b.side==="e")ring(x,z,r*1.66,col,.67);
      }
      if(b.arcTo)shadow.add(x,z,r);
    }
    for(const z of g.zones){
      if(!z.r||!nearby(z,me,600+z.r))continue;
      const col=z.fire?"#ff6b36":z.col||shades[z.kind]||(z.side==="p"?"#8ac9ff":"#ff6c58");
      const alpha=clamp(z.life*4)*.88;
      if(z.kind==="whale"){
        const t=clamp(z.t/.55);
        ring(z.x,z.y,z.r,col,.94,4,now*1.5);
        const whale=set.activate("whale",z.x,5+Math.sin(t*Math.PI)*70,z.y,Math.min(1,.13+t*5,.09+(1-t)*6),.39);
        whale.rotation.x=(t-.5)*3.75;
        for(let i=0;i<12;i++){
          const a=TAU*i/12+now*.72;
          orb(z.x+Math.sin(a)*z.r*.85,4+Math.sin(t*Math.PI)*14,z.y+Math.cos(a)*z.r*.85,2.4,col);
        }
      }else if(z.kind==="tide"){
        ring(z.x,z.y,z.r,col,alpha,4,-now*1.02);
        for(let i=0;i<8;i++){
          const a=TAU*i/8-now*2.91,r=z.r*(.47+.33*Math.cos(i*2+now*3));
          orb(z.x+Math.sin(a)*r,5+2*Math.sin(i+now*2),z.y+Math.cos(a)*r,2.54,"#d0f3ff");
        }
      }else{
        ring(z.x,z.y,z.r,col,alpha,z.kind==="web"?3:2);
        if(z.kind==="station")set.at("heal",z);
      }
    }
    for(const line of g.lines){
      const {x0,y0,x1,y1,w,color,life,max,kind}=line;
      const h=kind==="warn"?3:18;
      if(kind==="spark")orb(x0,h,y0,w*.63,color,clamp(life/max));
      else streak(x0,h,y0,x1,h,y1,w*.46,color,clamp(life/max));
    }
    for(const p of g.pickups){
      if(!nearby(p,me,500))continue;
      const h=altitude(p.x,p.y)+6+(p.z||0)+Math.sin(p.t*5);
      if(p.kind==="coin"){
        const coin=set.activate("coin",p.x,h,p.y,1);
        coin.rotation.set(Math.PI*.5,0,now*3+p.x*.02,"YXZ");
        coin.rotateOnWorldAxis(up,now*3+p.y*.03);
      }else orb(p.x,h,p.y,5,p.kind==="orb"?"#ffa2da":p.kind==="heal"?"#77ed98":"#8edcff");
      shadow.add(p.x,p.y,6);
    }
    for(const d of g.ws.drops||[]){
      if(!nearby(d,me,520))continue;
      const h=altitude(d.x,d.y)+6+(d.z||0),r=d.big?7:4;
      orb(d.x,h,d.y,r,d.col);
      streak(d.x,h,d.y,d.x,h+r*2,d.y,r*.15,d.col,.52);
      shadow.add(d.x,d.y,7);
    }
    if(lastShield>=0&&me.shield!==lastShield)flare=now;
    lastShield=me.shield;
    if(now-flare<.55){
      const k=(now-flare)/.55;
      ring(me.x,me.y,18+15*k,lastShield>0?"#80d7ff":"#ff8a86",.98-k);
    }
    if(me.dashT>0)for(let i=0;i<4;i++)orb(me.x-i*me.dashDx*9,11,me.y-i*me.dashDy*9,6-i,"#c4f9ff",.66);
  }
  return {orb,ring,streak,step,begin(){for(const g of groups)g.begin();},
    end(){for(const g of groups)g.end();},dispose(){for(const g of groups)g.dispose();}};
}
