// Sculpting coordinates are pixels in the 440px-tall portrait (X from the
// sternum, Y down, Z towards the viewer); conversion to Y-up happens here.
// All parts, including hems and eyelids, share ONE weighted skeleton.
export const TAU = Math.PI * 2, clamp = (x, a=0, b=1) => Math.max(a, Math.min(b,x));
export const mix = (a,b,t) => a+(b-a)*t;
export function smooth(a,b,t) { const k=clamp((t-a)/(b-a)); return k*k*(3-2*k); }
export const add=(u,v,k=1)=>[u[0]+k*v[0],u[1]+k*v[1],u[2]+k*v[2]];
const cross=(a,b)=>[a[1]*b[2]-a[2]*b[1],a[2]*b[0]-a[0]*b[2],a[0]*b[1]-a[1]*b[0]];
const norm=(v)=>{const r=Math.hypot(...v)||1;return v.map(x=>x/r);};
const swatches=new Map();
export function rgb(c){
  if(typeof c!=="string")return c;
  if(swatches.has(c))return swatches.get(c);
  const n=parseInt(c.replace("#",""),16), v=[(n>>16)/255,((n>>8)&255)/255,(n&255)/255];
  swatches.set(c,v);return v;
}
export function tint(a,b,f){
  a=rgb(a);b=rgb(b);
  return [mix(a[0],b[0],f),mix(a[1],b[1],f),mix(a[2],b[2],f)];
}
export function ramp(stops,t){
  for(let i=1;i<stops.length;i++){
    const [a,c]=stops[i-1], [b,d]=stops[i];
    if(t<=b) return tint(c,d,clamp((t-a)/(b-a)));
  }
  return rgb(stops.at(-1)[1]);
}
// Shape-preserving Hermite interpolation. A zero derivative on local extrema
// keeps tapered tips and the narrow ring of a cuff from folding inside-out.
export function curve(points,t){
  const s=clamp(t,0,points.length-1), i=Math.min(points.length-2,Math.floor(s)), f=s-i;
  const a=points[Math.max(0,i-1)],b=points[i],c=points[i+1],d=points[Math.min(points.length-1,i+2)];
  const k=f*f*(3-2*f), g=f*(1-f)*(1-f), h=-f*f*(1-f);
  return b.map((v,j)=>{
    const x=v-a[j],y=c[j]-v,z=d[j]-c[j];
    const v0=(i===0?y:x*y<=0?0:2*x*y/(x+y)),v1=(i===points.length-2?y:y*z<=0?0:2*y*z/(y+z));
    return v+k*y+g*v0+h*v1;
  });
}
export function sample(rows,y){
  const k=rows.findIndex(r=>r[0]>=y);
  if(k<=0)return rows[k===0?0:rows.length-1];
  return curve(rows,k-1+(y-rows[k-1][0])/(rows[k][0]-rows[k-1][0]));
}
// Centripetal Catmull–Rom for a lock's centre line, monotone radii. A shared
// tangent at each knot matters: independent coordinate extrema introduce
// visible rings where a curl changes direction.
function centre(rows,t){
  const s=clamp(t,0,rows.length-1), i=Math.min(rows.length-2,Math.floor(s)),u=s-i;
  const a=rows[Math.max(0,i-1)],b=rows[i],c=rows[i+1],d=rows[Math.min(rows.length-1,i+2)];
  const span=(x,y)=>Math.sqrt(Math.hypot(x[0]-y[0],x[1]-y[1],x[2]-y[2]))||1;
  const l=span(a,b),m=span(b,c),r=span(c,d), p=curve(rows,t);
  for(let j=0;j<3;j++){
    const y=c[j]-b[j],v0=i===0?y:((b[j]-a[j])*m/l*l/(l+m)+y*m/(l+m));
    const v1=i===rows.length-2?y:(y*m/(m+r)+(d[j]-c[j])*m/r*r/(m+r));
    p[j]=b[j]+u*u*(3-2*u)*y+u*(1-u)*(1-u)*v0-u*u*(1-u)*v1;
  }
  return p;
}
export function bind(a,b,t){return t<=0?a:t>=1?b:[a,b,t];}
export function chain(names,t){
  const f=clamp(t,0,names.length-1), i=Math.min(names.length-2,Math.floor(f));
  return bind(names[i],names[i+1],f-i);
}
function val(x,...args){return typeof x==="function"?x(...args):x;}
export class Atelier{
  constructor(T,lod=1){
    this.T=T; this.lod=lod;
    this.joints=[];this.byName=Object.create(null);
    this.vertices=[];this.triangles=[];this.colors=[];this.fabrics=[];this.weights=[];this.indices=[];
    this.seams=[];this.parts=[];this.jobs=[];
  }
  joint(name,parent,at){
    if(this.byName[name])throw Error("Duplicate joint: "+ name);
    const b=new this.T.Bone(), p=this.byName[parent];
    if(parent&&!p)throw Error("Unknown joint: "+parent);
    b.name=name;
    const origin=p?p.at:[0,440,0];
    b.position.set(at[0]-origin[0],origin[1]-at[1],at[2]-origin[2]);
    const desc={bone:b,at,index:this.joints.length,rest:b.position.clone()};
    if(p)p.bone.add(b);
    this.joints.push(desc); this.byName[name]=desc;return name;
  }
  mark(name){this.parts.push({name,start:this.triangles.length});}
  // Retarget a whole branch in bind space, including softly weighted seams.
  offset(name,dx,dy,dz){
    const start=this.byName[name], family=new Set();
    start.bone.traverse(b=>family.add(this.byName[b.name].index));
    start.bone.position.x+=dx;start.bone.position.y-=dy;start.bone.position.z+=dz;
    start.rest.copy(start.bone.position);
    for(let i=0;i<this.vertices.length;i+=3){
      const k=i/3*4,w=(family.has(this.indices[k])?this.weights[k]:0)+(family.has(this.indices[k+1])?this.weights[k+1]:0);
      if(!w)continue;
      this.vertices[i]+=dx*w;this.vertices[i+1]-=dy*w;this.vertices[i+2]+=dz*w;
    }
  }
  vertex(p,c,b,ink=1,gloss=0,tone=1){
    this.vertices.push(p[0],440-p[1],p[2]);
    const col=rgb(c);
    this.colors.push(clamp(col[0])*255+.5|0,clamp(col[1])*255+.5|0,clamp(col[2])*255+.5|0);
    this.fabrics.push(ink,gloss,tone);
    if(typeof b==="string"){
      this.indices.push(this.byName[b].index,0,0,0);
      this.weights.push(1,0,0,0);
    } else {
      this.indices.push(this.byName[b[0]].index,this.byName[b[1]].index,0,0);
      this.weights.push(1-b[2],b[2],0,0);
    }
  }
  // u runs down the garment, v wraps clockwise around its cross-section.
  grid(rows,cols,fn,closed=true,reverse=false){
    rows=Math.max(1,Math.round(rows*this.lod));cols=Math.max(closed?6:1,Math.round(cols*this.lod));
    const w=closed?cols:cols+1, base=this.vertices.length/3, tri=this.triangles;
    for(let i=0;i<=rows;i++){
      const row=fn(i/rows,i,rows);
      for(let j=0;j<w;j++){
        row(j/cols,j,cols);
        if(i===0||(!closed&&j===cols))continue;
        const a=base+(i-1)*w+j, b=a-j+(j+1)%w, c=a+w,d=b+w;
        if(reverse)tri.push(a,b,c,b,d,c); else tri.push(a,c,b,b,c,d);
      }
    }
  }
  // A varying cross section swept down a spline. Guides are projected to the
  // normal plane; a parallel-transport fallback keeps the framing continuous.
  flow(path,color,bone,o={}){
    path=path.map(([x,y,z,w,h=w])=>[x,y,z,w,h]);
    const {scale=1,ink=1,gloss=0,tone=1,guide=[0,0,1],warp,detail=3.1,sides=12}=o;
    let prev;
    const n=path.length-1;
    this.grid(n*detail,sides,(u,i)=>{
      const t=u*n, a=centre(path,t), h=clamp(.022+.031*a[3],.035,.74);
      let dir=norm(add(centre(path,t+h),centre(path,t-h),-1));
      const hint=val(guide,u,a);
      let side=cross(dir,hint);
      if(Math.hypot(...side)<.01)side=prev||[1,0,0];
      side=norm(side);
      if(prev&&side[0]*prev[0]+side[1]*prev[1]+side[2]*prev[2]<0)side=side.map(v=>-v);
      prev=side;
      const front=norm(cross(side,dir));
      const rx=Math.max(.03,a[3])*scale,rz=Math.max(.03,a[4]??a[3])*scale;
      return v=>{
        const angle=v*TAU+(o.twist?o.twist(u,a):0), x=Math.sin(angle),z=Math.cos(angle);
        let p=add(add(a,side,rx*x),front,rz*z);
        if(warp)p=warp(p,u,x,z,a,t);
        this.vertex(p,val(color,p,u,x,z,a,t),val(bone,p,u,x,z,a,t),val(ink,p,u,x,z,a),gloss,tone);
      };
    });
  }
  // Monotonic y rings: [y, radiusX, zFront, zBack, centreX].
  shell(rows,c,b,o={}){
    rows=rows.map(([y,w,f,r,x=0])=>[y,w,f,r,x]);
    const {sides=32,ink=1,gloss=0,tone=1,detail=3,warp,start=-Math.PI,end=Math.PI,closed=true,shape=1}=o;
    this.grid((rows.length-1)*detail,sides,u=>{
      const a=curve(rows,u*(rows.length-1)), [y,rx,f,r,x0=0]=a;
      return v=>{
        const ang=mix(start,end,v),x=Math.sin(ang),z=Math.cos(ang);
        const pow=k=>shape===1?k:Math.sign(k)*Math.pow(Math.abs(k),shape);
        let p=[x0+rx*pow(x),y,(f-r)/2+(f+r)/2*pow(z)];
        if(warp)p=warp(p,ang,u,a);
        this.vertex(p,val(c,p,ang,u,a),val(b,p,ang,u,a),val(ink,p,ang,u,a),gloss,tone);
      };
    },closed);
  }
  gem(x,y,z,w,h,d,c,b,o={}){
    this.grid(o.rows||10,o.sides||14,u=>{
      const a=Math.PI*u, k=Math.max(.001,Math.sin(a));
      return v=>{
        const theta=v*TAU, sx=Math.sin(theta)*k, sy=-Math.cos(a),sz=Math.cos(theta)*k;
        let p=[x+w*sx,y+h*sy,z+d*sz];
        if(o.warp)p=o.warp(p,sx,sy,sz);
        this.vertex(p,val(c,p,sx,sy,sz),val(b,p),o.ink??.75,o.gloss||0,o.tone??1);
      };
    });
  }
  make(id){
    const T=this.T, geo=new T.BufferGeometry();
    geo.setIndex(this.triangles);
    geo.setAttribute("position",new T.Float32BufferAttribute(this.vertices,3));
    geo.setAttribute("colour",new T.Uint8BufferAttribute(this.colors,3,true));
    geo.setAttribute("fabric",new T.Float32BufferAttribute(this.fabrics,3));
    geo.setAttribute("skinIndex",new T.Uint16BufferAttribute(this.indices,4));
    geo.setAttribute("skinWeight",new T.Float32BufferAttribute(this.weights,4));
    geo.computeVertexNormals();geo.computeBoundingBox();geo.computeBoundingSphere();
    const root=new T.Group();root.name="Dream."+id;
    const joints=this.joints, all=joints.map(j=>j.bone);
    const skin=new T.SkinnedMesh(geo,clothShader(T,false));
    skin.name=id+".costume";skin.add(all[0]);root.add(skin);skin.frustumCulled=false;
    const skeleton=new T.Skeleton(all);skin.bind(skeleton);
    const contour=new T.SkinnedMesh(geo,clothShader(T,true));
    contour.name=id+".ink";contour.frustumCulled=false;contour.bind(skeleton,new T.Matrix4());root.add(contour);
    const bones=Object.fromEntries(joints.map(j=>[j.bone.name,j.bone]));
    return {root,skin,contour,skeleton,bones,parts:this.parts,
      reset(){for (const j of joints){j.bone.rotation.set(0,0,0);j.bone.scale.set(1,1,1);j.bone.position.copy(j.rest);}},
      dispose(){root.removeFromParent();geo.dispose();skin.material.dispose();contour.material.dispose();skeleton.dispose();}};
  }
}
// Pigments are authored in sRGB to track the supplied palette directly. Tone
// bands leave the face nearly flat, with a wider highlight on satin and hair.
function clothShader(T,ink){
  return new T.ShaderMaterial({
    side:ink?T.BackSide:T.DoubleSide,
    defines:ink?{DREAM_INK:1}:{},
    uniforms:{fade:{value:1},edge:{value:1.28},rimInk:{value:0},atmosphere:{value:new T.Vector3(1,1,1)}},
    vertexShader:[
     "#include <common>",
     "#include <skinning_pars_vertex>",
     "attribute vec3 colour; attribute vec3 fabric;",
     "varying vec3 dye; varying vec3 data; varying vec3 nrm;",
     "uniform float edge;",
     "void main(){",
     "vec3 transformed=position; vec3 objectNormal=normal;",
     "#include <skinbase_vertex>",
     "#include <skinnormal_vertex>",
     "#include <skinning_vertex>",
     "nrm=normalize(normalMatrix*objectNormal);data=fabric;dye=colour;",
     "#ifdef DREAM_INK",
     "transformed+=normalize(objectNormal)*edge*fabric.x;",
     "#endif",
     "gl_Position=projectionMatrix*modelViewMatrix*vec4(transformed,1.);",
     "}"
    ].join("\n"),
    fragmentShader:[
      "varying vec3 dye; varying vec3 data; varying vec3 nrm;",
      "uniform vec3 atmosphere; uniform float fade; uniform float rimInk;",
      "void main(){",
      "#ifdef DREAM_INK",
      "if(data.x<.02) discard;",
      "vec3 col=vec3(.018,.021,.068)+dye*vec3(.085,.075,.115);",
      "#else",
      "vec3 n=normalize(nrm)*(gl_FrontFacing?1.:-1.);",
      "float light=dot(n,normalize(vec3(-.34,.56,.82)));",
      "float shade=1.-smoothstep(.08,.28,light);",
      "float dim=1.-smoothstep(.35,.68,light);",
      "float rim=pow(1.-clamp(n.z,0.,1.),3.);",
      "vec3 col=dye*(1.-data.z*(.06*dim+vec3(.16,.16,.085)*shade));",
      "float glint=pow(max(0.,dot(n,normalize(vec3(-.25,.47,.99)))),16.);",
      "col+=data.y*glint*vec3(.13,.135,.14)+data.z*(.022*max(0.,light)+.045*rim*max(0.,n.y+.2))*vec3(.78,.91,1.);",
      // At sub-pixel outline widths a single edge tone reads better than
      // scattered black pixels. Close views still use the full ink hull.
      "col*=1.-rimInk*min(data.x,1.)*(1.-smoothstep(.01,.36,abs(n.z)));",
      "#endif",
      "gl_FragColor=vec4(clamp(col*atmosphere,0.,1.),fade);",
      "}"
    ].join("\n")
  });
}
