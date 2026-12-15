// Small mesh builder for the continent. Static props sharing a patch are
// batched into one indexed draw, with no downloaded models or texture atlas.
import {clamp,lerp,TAU} from "../util.js";

const colours=new Map();
export function dye(value){
  if(typeof value!=="string")return value;
  if(colours.has(value))return colours.get(value);
  const n=parseInt(value.slice(1),16);
  const c=[(n>>16)&255,(n>>8)&255,n&255];
  colours.set(value,c);return c;
}
export const shade=(a,f)=>dye(a).map(x=>Math.min(255,Math.max(0,x*f)));
export function paint(a,b,t){
  a=dye(a);b=dye(b);
  return [lerp(a[0],b[0],t),lerp(a[1],b[1],t),lerp(a[2],b[2],t)];
}
export function noise(x,y,s=0){
  let k=Math.imul(x,1580030173)^Math.imul(y,-548023121)^Math.imul(s,99371);
  k=Math.imul(k^(k>>>16),0x45d9f3b);
  return ((k^(k>>>16))>>>0)/4294967296;
}
export const altitude=(x,z)=>1.13*Math.sin(x*.015)+1.45*Math.cos(.012*z+.006*x)+.53*Math.sin(z*.026-x*.035);

export class Builder{
  constructor(){
    this.pos=[];this.dyes=[];this.indices=[];
    this.offset=[0,0,0];this.wind=0;
  }
  at(x,y,z){this.offset=[x,y,z];return this;}
  vertex(x,y,z,c,w=this.wind){
    const o=this.offset,n=this.pos.length/3;
    this.pos.push(x+o[0],y+o[1],z+o[2]);
    c=dye(c);this.dyes.push(c[0],c[1],c[2],w);
    return n;
  }
  quad(a,b,c,d,col){
    const i=this.vertex(...a,col);this.vertex(...b,col);
    this.vertex(...c,col);this.vertex(...d,col);
    this.indices.push(i,i+1,i+2,i,i+2,i+3);
  }
  tri(a,b,c,col){
    const i=this.vertex(...a,col);this.vertex(...b,col);this.vertex(...c,col);
    this.indices.push(i,i+1,i+2);
  }
  box(x,y,z,w,h,d,col,yaw=0){
    const c=Math.cos(yaw),s=Math.sin(yaw),u=.5*w,v=.5*h,r=.5*d;
    const p=(a,b,k)=>[x+a*c+k*s,y+b,z-a*s+k*c];
    const A=p(-u,-v,r),B=p(u,-v,r),C=p(u,v,r),D=p(-u,v,r);
    const E=p(-u,-v,-r),F=p(u,-v,-r),G=p(u,v,-r),H=p(-u,v,-r);
    this.quad(A,B,C,D,col);this.quad(B,F,G,C,col);this.quad(F,E,H,G,col);
    this.quad(E,A,D,H,col);this.quad(D,C,G,H,col);this.quad(E,F,B,A,col);
  }
  // Revolve a profile round a vertical axis. Individual ring colours make
  // hems, weathered stone and canopy gradients readable from high up as well.
  rings(x,y,z,rows,col,steps=10,turn=0){
    const st=this.pos.length/3;
    for(let i=0;i<rows.length;i++){
      const [v,rx,rz=rx,c=col,dx=0,dz=0]=rows[i];
      for(let j=0;j<steps;j++){
        const a=turn+TAU*j/steps,n=this.vertex(x+dx+Math.sin(a)*rx,y+v,z+dz+Math.cos(a)*rz,c);
        if(!i)continue;
        const next=j===steps-1?n-steps+1:n+1;
        this.indices.push(n-steps,next-steps,next,n-steps,next,n);
      }
    }
    return st;
  }
  oval(x,y,z,rx,ry,rz,c,n=9,rows=6){
    const profile=[];
    for(let i=0;i<=rows;i++){
      const a=(i/rows-.5)*Math.PI, q=Math.max(.003,Math.cos(a));
      profile.push([ry*Math.sin(a),rx*q,rz*q]);
    }
    this.rings(x,y,z,profile,c,n);
  }
  tube(x,y,z,h,w1,w2,c,steps=9){
    this.rings(x,y,z,[[0,.02],[0,w1],[h,w2],[h,.02]],c,steps);
  }
  beam(a,b,w,c,n=6,w2=w){
    const dx=b[0]-a[0],dy=b[1]-a[1],dz=b[2]-a[2],l=Math.hypot(dx,dy,dz);
    if(l<.0001)return;
    const ux=dx/l,uy=dy/l,uz=dz/l,h=Math.hypot(ux,uy);
    const xx=h>.001?uy/h:1,xy=h>.001?-ux/h:0;
    const zx=xy*uz,zy=-xx*uz,zz=xx*uy-xy*ux;
    const st=this.pos.length/3;
    for(let i=0;i<n;i++){
      const t=TAU*i/n+.7854,u=Math.sin(t),v=Math.cos(t);
      const tx=xx*u+zx*v,ty=xy*u+zy*v,tz=zz*v;
      const m=this.vertex(a[0]+w*tx,a[1]+w*ty,a[2]+w*tz,c);
      this.vertex(b[0]+w2*tx,b[1]+w2*ty,b[2]+w2*tz,c);
      const next=i===n-1?st:m+2;
      this.indices.push(m,next,next+1,m,next+1,m+1);
    }
    for(let j=1;j<n-1;j++)this.indices.push(st,st+j*2+2,st+j*2,st+1,st+j*2+1,st+j*2+3);
  }
  // Ring in the x/y plane unless horizontal. Used for rims and magic circles.
  hoop(x,y,z,r,thickness,c,horizontal=false,n=20){
    const st=this.pos.length/3;
    for(let i=0;i<n;i++){
      const a=TAU*i/n,l=Math.sin(a),k=Math.cos(a);
      for(let j=0;j<5;j++){
        const f=TAU*j/5,rr=r+Math.cos(f)*thickness,hh=Math.sin(f)*thickness;
        this.vertex(x+l*rr,y+(horizontal?hh:k*rr),z+(horizontal?k*rr:hh),c);
        const a1=st+i*5+j,b1=st+(i+1)%n*5+j,c1=st+(i+1)%n*5+(j+1)%5,d1=st+i*5+(j+1)%5;
        if(horizontal)this.indices.push(a1,d1,c1,a1,c1,b1);
        else this.indices.push(a1,b1,c1,a1,c1,d1);
      }
    }
  }
  geometry(T){
    const g=new T.BufferGeometry();
    g.setAttribute("position",new T.Float32BufferAttribute(this.pos,3));
    g.setAttribute("pigment",new T.Uint8BufferAttribute(this.dyes,4,true));
    g.setIndex(this.indices);g.computeVertexNormals();g.computeBoundingSphere();
    return g;
  }
}

const mist=[
  "uniform vec3 haze;varying float distanceToEye;",
  "vec3 fog(vec3 c){float f=smoothstep(345.,1170.,distanceToEye);return mix(c,haze,clamp(f*.89+.091*smoothstep(180.,441.,distanceToEye),0.,1.));}"
].join("\n");

export function worldMaterials(T){
  const uniforms={clock:{value:0},haze:{value:new T.Vector3(.595,.777,.804)},heroPos:{value:new T.Vector3()},
    focus:{value:new T.Vector4(0,0,0,0)},battle:{value:new T.Vector4(0,0,0,0)}};
  const common=kind=>new T.ShaderMaterial({
    uniforms,side:T.DoubleSide,defines:{[kind]:1},
    vertexShader:[
      "uniform float clock;attribute vec4 pigment;varying vec3 albedo;varying vec3 N;varying vec3 point;varying float distanceToEye;",
      "uniform vec4 battle;",
      "void main(){",
      "vec3 p=position;",
      "#ifdef ACTORS",
      // Pigment.w identifies articulated parts. wing roots and upper legs
      // stay pinned while their tips follow alternating phase curves.
      "float g=pigment.w;float live=1.-battle.w;",
      "if(g>.92){float f=max(0.,abs(p.x)-3.);p.y+=sin(battle.x+f*.042)*f*.54*live;}",
      "else if(g>.6){p.x+=sin(battle.x*.73+p.z*.21)*max(0.,-p.z)*.18*live;}",
      "else if(g>.1){float r=battle.y*max(0.,1.-p.y/8.)*live;float q=battle.x+(g>.3?3.14159:0.);p.z+=cos(q)*r*3.46;p.y+=max(sin(q),0.)*r*2.47;}",
      "#else",
      "p.x+=pigment.w*(1.4*sin(clock*1.52+position.z*.029+position.x*.041)+.49*sin(clock*3.2+position.x*.14));",
      "#endif",
      "vec4 world=modelMatrix*vec4(p,1.);",
      "point=world.xyz;N=mat3(modelMatrix)*normal;albedo=pigment.xyz;",
      "vec4 v=viewMatrix*world;distanceToEye=-v.z;gl_Position=projectionMatrix*v;}"
    ].join("\n"),
    fragmentShader:[mist,
      "uniform float clock;uniform vec3 heroPos;uniform vec4 focus;varying vec3 albedo;varying vec3 N;varying vec3 point;",
      "uniform vec4 battle;",
      "float texel(vec2 p){vec3 q=fract(p.xyx*vec3(.1031,.101,.0973));q+=dot(q,q.yxz+33.33);return fract((q.x+q.y)*q.z);}",
      "void main(){",
      "vec3 n=normalize(N)*(gl_FrontFacing?1.:-1.);",
      "vec3 L=normalize(vec3(-.51,.79,.35));",
      "float sun=dot(n,L);",
      "vec3 col;",
      "#ifdef GROUND",
      "float mottled=texel(floor(point.xz*.43))*.021+texel(floor(point.xz*.089))*.023;",
      "float drift=sin(point.x*.023-clock*.27)*sin(point.z*.014-clock*.14);",
      "float grain=sin(dot(point.xz,vec2(.121,.057))+2.6*sin(point.z*.069))*sin(point.x*.065-point.z*.097);",
      "col=albedo*(.986+mottled+.042*drift+.027*grain);",
      "col+=vec3(.055,.027,-.008)*smoothstep(.54,.69,drift+.15*grain);",
      "float ao=1.-smoothstep(-5.,0.,point.y);col=mix(col,vec3(.45,.655,.59),ao*.36);",
      "#else",
      // A narrow cel break, fill from the blue sky and bounced light from the turf.
      "float shadow=1.-smoothstep(.09,.27,sun);",
      "vec3 illum=mix(vec3(.91,.94,.997),vec3(1.1,1.047,.98),.45+.55*sun)-shadow*vec3(.12,.103,.076);",
      "col=albedo*illum+vec3(.032,.047,.024)*max(0.,-n.y);",
      "float rim=1.-clamp(dot(normalize(cameraPosition-point),n),0.,1.);",
      "col+=vec3(.074,.084,.083)*rim*rim*max(0.,n.y+.2);",
      "#ifdef ACTORS",
      "col=mix(col,vec3(.36,.91,1.),battle.w*.6);",
      "col=mix(col,vec3(1.,.96,.84),battle.z*.81);",
      "#endif",
      "#ifdef SCENERY",
      // Cut only geometry between the camera and the player or selected mob.
      // Ordered coverage avoids a global translucent material and depth-sort errors.
      "vec3 path=heroPos-cameraPosition; vec3 c=point-cameraPosition;",
      "float t=dot(path,c)/max(dot(path,path),1.);",
      "float radius=13.5+17.*t;",
      "float center=(t>0.&&t<1.04)?length(c-path*t)/radius:1.;",
      "if(focus.w>0.){path=focus.xyz-cameraPosition;t=dot(path,c)/max(dot(path,path),1.);",
      "if(t>0.&&t<1.04)center=min(center,length(c-path*t)/(7.+focus.w*t));}",
      "if(center<1.&&point.y>3.&&texel(gl_FragCoord.xy)>.09+.91*smoothstep(.58,1.,center))discard;",
      "#endif",
      "#endif",
      "gl_FragColor=vec4(fog(col),1.);}"
    ].join("\n")
  });
  // Grass, leaves and unoccluding terrain are faceted by design. Their
  // lighting can be evaluated at the vertices. Only occluders between the
  // chase camera and the player need expensive per-pixel coverage tests.
  const meadow=new T.ShaderMaterial({
    uniforms,side:T.DoubleSide,
    vertexShader:[
      "attribute vec4 pigment;uniform float clock;uniform vec3 haze;varying vec3 dye;",
      "void main(){vec3 p=position;",
      "p.x+=pigment.w*(1.4*sin(clock*1.52+p.z*.029+p.x*.041)+.49*sin(clock*3.2+p.x*.14));",
      "float sun=dot(normal,normalize(vec3(-.51,.79,.35)));",
      "float shadow=1.-smoothstep(.09,.27,sun);",
      "vec3 lit=mix(vec3(.91,.94,.997),vec3(1.1,1.047,.98),.45+.55*sun)-shadow*vec3(.12,.103,.076);",
      "vec4 v=modelViewMatrix*vec4(p,1.);float d=-v.z;",
      "float f=smoothstep(345.,1170.,d)*.89+.091*smoothstep(180.,441.,d);",
      "dye=mix(pigment.xyz*lit+vec3(.032,.047,.024)*max(0.,-normal.y),haze,f);",
      "gl_Position=projectionMatrix*v;}"
    ].join("\n"),
    fragmentShader:"varying vec3 dye;void main(){gl_FragColor=vec4(dye,1.);}"
  });
  const foliage=common("SCENERY"),actors=common("ACTORS"),ground=common("GROUND");
  return {uniforms,foliage,meadow,actors,ground,dispose(){for(const m of [foliage,meadow,actors,ground])m.dispose();}};
}
