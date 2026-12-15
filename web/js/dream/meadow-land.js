// Land is sampled from the live 256 × 256 tile grid. Not a picture of the
// old renderer: banks, water, hedges, walls and bridges have their own depth.
import {T as SIZE} from "../data.js";
import {F,WALL,WATER,BUSH,CRATE,BARREL} from "../map.js";
import {CHUNK} from "../world.js";
import {clamp,TAU,lerp} from "../util.js";
import {Builder,altitude,noise,paint,shade} from "./scenery.js";

const patch=SIZE*CHUNK;
const ink="#684434",spruce="#316255",olive="#5c9852",sod="#70ac56",sun="#a4cc61";
const turf=["#81b654","#b2d4d9","#73606d","#769179","#d7b470","#497b60","#aeb4df"];
const edge=2;
const floorAt=(m,x,z)=>m.t[z*m.W+x]===WATER||m.road[z*m.W+x]>=2;
function soil(m,gx,gz){
  const x=gx*SIZE,z=gz*SIZE,ix=Math.floor(gx-.5),iz=Math.floor(gz-.5);
  const fx=gx-.5-ix,fz=gz-.5-iz;
  let wet=0,road=0,rock=0,mud=0;
  for(let j=0;j<2;j++)for(let i=0;i<2;i++){
    const k=(iz+j)*m.W+ix+i,w=(i?fx:1-fx)*(j?fz:1-fz);
    if(floorAt(m,ix+i,iz+j))wet+=w;
    if(m.road[k]===1)road+=w;
    if(m.mud[k])mud+=w;
    if(m.t[k]===WALL||m.t[k]===BUSH)rock+=w;
  }
  const i=Math.floor(gz)*m.W+Math.floor(gx);
  const variation=noise(gx*2,gz*2,m.seed);
  let h=altitude(x,z)*(1-wet)-8.5*wet;
  let c=paint(turf[m.biome[i]]||sod,"#a2c65f",.32+.23*Math.cos(x*.036-z*.02)+.15*Math.cos(z*.074));
  if(m.biome[i]===0)c=paint(c,"#5d9f66",.31+.25*Math.cos(z*.019+x*.023));
  if(rock>0)c=paint(c,"#3c7061",rock*.65);
  // A worn grass circle around each actual service point. Never changes the
  // collision flags, pathfinding, compass or any other game state.
  for(const point of [m.home.board,m.home.quest,m.home.steward,m.shop]){
    const d=(x-point.x)*(x-point.x)+(z-point.y)*(z-point.y);
    if(d<2704)road=Math.max(road,clamp((2500-d)*.00064)*.82);
  }
  if(road>0)c=paint(c,paint("#c59565","#edd296",.5+.37*variation),clamp(road*1.16));
  if(mud>0)c=paint(c,paint("#694631","#ae8656",variation),mud);
  if(wet>0)c=paint(c,"#e3c587",clamp(wet*2));
  if(wet<.9){
    let shadow=0;
    for(let j=-1;j<=2;j++)for(let i=-2;i<=1;i++){
      const rx=ix+i,rz=iz+j;
      if(m.t[rz*m.W+rx]!==WALL)continue;
      const n=noise(rx,rz,m.seed),dx=fx-i,dz=fz-j;
      shadow=Math.max(shadow,.42*clamp((1.52-(dx-.26)**2-(dz+.18)**2)*.94));
      if(n>.75&&canGrow(m,rx,rz,n)){
        const t=(dx-1.26)**2+(dz+1.03)**2;
        shadow=Math.max(shadow,.44*clamp((4.82-t)*.4));
      }
    }
    if(shadow>0)c=paint(c,"#25596a",shadow*(.85+.16*variation));
  }
  return [x,h,z,shade(c,.946+.102*variation)];
}
function groundGeometry(T,m,cx,cz){
  const n=CHUNK*2,b=new Builder();
  for(let j=0;j<=n;j++)for(let i=0;i<=n;i++){
    const k=b.vertex(...soil(m,cx*CHUNK+i*.5,cz*CHUNK+j*.5));
    if(i*j===0)continue;
    const a=k-n-2;
    b.indices.push(a,k-1,a+1,a+1,k-1,k);
  }
  // Keep the edge midpoints in the far index buffer, so the shared border
  // still agrees exactly with an adjacent patch drawn at full resolution.
  const full=b.indices.length,at=(i,j)=>j*(n+1)+i;
  for(let j=0;j<n;j+=2)for(let i=0;i<n;i+=2){
    const a=at(i,j),q=at(i+2,j),c=at(i+2,j+2),d=at(i,j+2);
    if(i>0&&j>0&&i+2<n&&j+2<n){b.indices.push(a,d,q,q,d,c);continue;}
    const ring=[a];
    if(!i)ring.push(at(i,j+1));
    ring.push(d);if(j+2===n)ring.push(at(i+1,j+2));
    ring.push(c);if(i+2===n)ring.push(at(i+2,j+1));
    ring.push(q);if(!j)ring.push(at(i+1,j));
    for(let k=0;k<ring.length;k++)b.indices.push(at(i+1,j+1),ring[k],ring[(k+1)%ring.length]);
  }
  const g=b.geometry(T);
  g.computeBoundingBox();g.userData.full=full;g.setDrawRange(0,full);
  return g;
}
function stone(b,n,r){
  const w=17.5+5.6*r,h=12+14*n+7*r;
  const base=paint("#565c68","#827877",r),top=paint("#988278","#c6aa8b",n);
  const dx=(n-.5)*8,dz=(r-.5)*9;
  const moss=paint("#356151","#74a451",r),turn=n*3.3;
  b.rings(0,-5,0,[[0,w+2,w,base],[h*.39,w+1,18.2,base,-1,1],
    [h*.71,w,17.6,paint(base,top,.55),dx*.68,dz*.55],
    [h,w*.78,14+r*2,top,dx,dz],[h+1,w*.75,13,moss,dx,dz],
    [h+2.8,w*.56,10,sod,dx+1,dz-1],[h+3,.02,.02,"#94be5d",dx,dz]],base,7,turn);
  if(n>.55){
    const s=n>.83?1:-1;
    b.rings(11*s,-1,12,[[0,8,6,base],[5,7,6.8,top,1],[9,3,4,top,-1],[10,.01,.01,moss]],base,5,turn);
  }
  if(r>.57){
    for(let k=0;k<4;k++){
      const a=TAU*(k*.25+n),u=Math.sin(a),v=Math.cos(a);
      const L=h*(.12+.44*noise(k,n*100));
      b.tri([dx+u*w*.62-4*v,h-3,dz+v*13+4*u],[dx+u*w*.65+4*v,h-3,dz+v*13-4*u],
        [dx*.73+u*w*1.1,h-3-L,dz*.72+v*19],shade(moss,1.12+k*.056));
    }
  }
}
function crown(b,x,y,z,w,h,seed,palette){
  const [under,mid,top,tip]=palette;
  const n=8,yaw=seed*4.6;
  // Offset tiers, not a cone: a folded shade edge below a bevel lit crown.
  const rows=[[-.81,.05,under],[-.55,.77,under],[-.16,1,mid],[.33,.93,top],[.71,.6,top],[.86,.05,tip]];
  b.wind=59;
  for(let j=0;j<rows.length;j++){
    const [v,r,c]=rows[j];
    for(let i=0;i<n;i++){
      const a=TAU*i/n+yaw+.16*j,q=noise(i+j*7,51+seed*784);
      const l=w*r*(.86+.27*q);
      const index=b.vertex(x+l*Math.sin(a)+v*h*.15,y+h*(v+(q-.5)*.26),z+l*.92*Math.cos(a),shade(c,.89+.15*q));
      if(!j)continue;
      const next=i===n-1?index-n+1:index+1;
      b.indices.push(index-n,next-n,next,index-n,next,index);
    }
  }
  // Tiny split leaf sprays break the outline; the wind has a stronger
  // influence on their tips than on the branch-bound base.
  for(let i=0;i<19;i++){
    const t=noise(i,seed*917),ang=i*2.395+yaw,k=i%3;
    const u=Math.sin(ang),v=Math.cos(ang),l=(k===2?.68:.93)*w;
    const xx=x+l*u,zz=z+l*v*.93,yy=y+h*(k===2?.63:.07+(t-.5)*.84);
    const len=(.14+.18*t)*w;
    const c=shade(k===2?tip:k===1?top:mid,1.04+.12*t);
    const index=b.vertex(xx-3*u,yy,zz-3*v,c,72);
    b.vertex(xx+len*.45*u-2.8*v,yy+len*.36,zz+len*.45*v+2.8*u,c,106);
    b.vertex(xx+len*u,yy+len*(k===2?.69:-.23),zz+len*v,c,179);
    b.vertex(xx+len*.54*u+2.9*v,yy-len*.24,zz+len*.54*v-2.9*u,shade(c,.88),104);
    b.indices.push(index,index+1,index+2,index,index+2,index+3);
  }
  b.wind=0;
}
function tree(b,h,r,seed,n){
  const cherry=seed>.51&&seed<.73;
  const palette=cherry?["#653959","#b8577b","#f889ab","#ffc4c5"]:
    seed>.85?["#695945","#bc8548","#f1b658","#ffe293"]:
    seed<.33?["#224653","#2c7664","#589d65","#aad268"]:["#214849","#357f58","#79ae49","#b3d76b"];
  const bark="#533a3c",umber="#865642",hint="#af7156";
  const sway=(seed-.46)*r*.52;
  b.rings(0,0,0,[[0,r*.31,r*.32,bark],[h*.23,r*.27,r*.26,bark,1],
    [h*.35,r*.19,r*.18,umber,-3],[h*.56,r*.16,r*.15,umber,sway*.6],
    [h*.75,r*.12,r*.11,hint,sway],[h*.9,.1,.1,bark,sway+3]],bark,8,n*6);
  for(let i=0;i<4;i++){
    const a=n*13+i*1.57,dx=Math.sin(a),dz=Math.cos(a);
    b.beam([dx*4,h*.33,dz*3],[dx*14,3,dz*14],3.9,bark,5,.9);
    const length=r*(i===0?1.02:.76+noise(i,seed*470)*.36);
    const yp=h*(.54+i*.08),u=length*dx,v=length*dz;
    const elbow=[u*.61+sway*.5,yp-10,v*.45];
    b.beam([sway*.4,yp-h*.19,0],elbow,4,umber,5,3);
    b.beam(elbow,[u+sway,yp+15,v],3,hint,5,1);
    crown(b,u+sway,yp+14,v,r*(.62+.18*seed),r*(.48+.16*n),seed+i*.17,palette);
  }
  crown(b,sway,h,.24*r,r*1.05,r*.83,n,palette);
}
function canGrow(m,x,z,n){
  if(n<.75)return false;
  // A deterministic local maximum avoids adjacent, overlapping trunks and
  // never depends on patch creation order.
  for(let j=-1;j<=1;j++)for(let i=-1;i<=1;i++){
    const ix=x+i,iz=z+j;
    if(m.t[iz*m.W+ix]===WALL&&noise(ix,iz,m.seed)>n)return false;
  }
  return true;
}
function grass(b,x,z,j,n){
  const y=altitude(x,z);
  const low=paint("#427844","#63a047",j),high=paint("#a8ce59","#c1dc73",n);
  const count=3+(n>.5?2:0);
  for(let k=0;k<count;k++){
    const d=k*2.65+n*3,v=Math.cos(d),u=Math.sin(d),h=3.1+3.5*Math.abs(u);
    const xx=x+v*3,zz=z+u*3;
    const index=b.vertex(xx-u*1.36,y-.68,zz+v*1.36,low);
    b.vertex(xx+u*1.36,y-.68,zz-v*1.36,low);
    b.vertex(xx+v*2.1,y+h,zz+u*2.1,high,165);
    b.indices.push(index,index+1,index+2);
  }
  if(j>.88){
    const r=n>.44?"#ffe894":n>.25?"#f8fcff":"#eaacdf";
    const h=6+n*2,k=b.vertex(x,y+h,z,"#e7a331",177);
    for(let i=0;i<8;i++){
      const a=TAU*i/8,l=i%2?.88:2.03;
      b.vertex(x+l*Math.sin(a),y+h+.75,z+l*Math.cos(a),r,185);
      b.indices.push(k,k+i+1,k+(i+1)%8+1);
    }
  }
}
function planks(b,m,i){
  const across=m.bdir[i]===1;
  const w=SIZE/4;
  for(let n=0;n<4;n++){
    const c=paint("#97604c","#e7a972",noise(i,n));
    const u=-SIZE*.5+w*.5+n*w;
    b.box(across?u:0,-1,across?0:u,across?w-.5:SIZE,3,across?SIZE:w-.5,c);
  }
  for(const side of [-1,1]){
    if(m.road[i+side*(across?m.W:1)]>=2)continue;
    b.box(across?0:side*15,1,across?side*15:0,across?32:2.5,3,across?2.5:32,ink);
    const x=across?0:side*15,z=across?side*15:0;
    b.tube(x,-14,z,26,2.5,2.5,ink,6);
    b.tube(x,8,z,2,2.8,2.8,"#cdb276",6);
  }
}
function patchProps(T,m,cx,cz){
  const blocks=Array.from({length:4},()=>new Builder()),objects=[];
  for(let j=0;j<CHUNK;j++)for(let i=0;i<CHUNK;i++){
    const b=blocks[(i>=8?1:0)+(j>=8?2:0)];
    const ix=cx*CHUNK+i,iz=cz*CHUNK+j,index=iz*m.W+ix;
    const x=(ix+.5)*SIZE,z=(iz+.5)*SIZE,y=altitude(x,z);
    const cell=m.t[index],n=noise(ix,iz,m.seed),r=noise(ix,iz,117);
    if(m.road[index]>=2){b.at(x,0,z);planks(b,m,index);continue;}
    if(cell===WATER)continue;
    b.at(x,y,z);
    if(cell===WALL){
      stone(b,n,r);
      if(canGrow(m,ix,iz,n))tree(b,83+54*r,30+13*n,r,n);
      else if(n<.18)b.oval(7,11+r*7,5,10.6,6+r*4,9,sod,6,4);
      continue;
    }
    if(cell===BARREL||cell===CRATE){objects.push({x,y:z,i:index});continue;}
    if(cell===BUSH){
      for(const d of [-1,1])b.rings(d*7,0,d*5,[[0,11,14,"#266341"],[9,15,14,"#428544"],[18+n*4,8,9,sod],[22+n*5,.04,.05,"#95c44c"]],olive,7,r);
      continue;
    }
    if(cell!==F)continue;
    if(m.road[index]){
      if(n<.35)b.oval((r-.5)*21,.08,(n-.15)*36,3+n,.45,2+r,"#ba966d",5,3);
    }else if(!m.mud[index]){
      b.at(0,0,0);
      grass(b,x+(r-.5)*24,z+(n-.5)*23,n,r);
      if(r>.55)grass(b,x+(n-.5)*25,z+(r-.5)*14,noise(index,0),noise(index,1));
    }
  }
  const geometries=blocks.filter(b=>b.pos.length).map(b=>{
    const g=b.geometry(T);
    g.computeBoundingBox();g.boundingBox.expandByScalar(2);return g;
  });
  return {geometries,objects};
}
// Bake only the far silhouette, never the playable ground or the moving
// cloud layer. The panorama replaces trigonometry for three ridges per pixel.
let ridges;
function horizon(T){
  const w=1536,h=256;
  if(!ridges){
    ridges=new Uint8Array(w*h*4);
    const smooth=(a,b,t)=>{const q=clamp((t-a)/(b-a));return q*q*(3-2*q);};
    const table=Array.from({length:h},(_,j)=>{
      const y=(j+.5)/h*.56-.21,t=smooth(0,.342,Math.pow(Math.max(y,0),.74));
      return {y,r:1-.76*t,g:.893-.233*t,b:.704+.236*t,fog:smooth(-.126,.022,y)};
    });
    for(let i=0;i<w;i++){
      const a=TAU*(i+.5)/w-Math.PI/2;
      const ridge=[];
      for(let f=0;f<3;f++){
        const trees=f===2?.008*noise(i,48):0;
        ridge.push(.078-.045*f+.044*Math.sin(6*a+1.9*f)+.027*Math.cos(13*a-2.1*f)
          +.009*Math.cos(36*a+.3*f)+.005*Math.sin(79*a)+trees);
      }
      const sun=.32*Math.pow(clamp((-.41*Math.sin(a)-Math.cos(a))*.925),11);
      for(let j=0;j<h;j++){
        const row=table[j],{y,fog}=row;
        let r=row.r,g=row.g,b=row.b,sky=1;
        for(let f=2;f>=0;f--){
          if(y>ridge[f])continue;
          const line=.5+.5*Math.sin(37*a+1.3*f+y*31+1.1*Math.sin(11*a-6*y));
          const rim=smooth(.48,.69,line)*.62+.38*clamp(1-(ridge[f]-y)*25);
          r=lerp(.626-.203*f+.067*rim,.986,sun);
          g=lerp(.754-.127*f+.058*rim,.916,sun);
          b=lerp(.839-.127*f+.036*rim,.829,sun);
          sky=0;break;
        }
        const k=(j*w+i)*4;
        ridges[k]=255*lerp(.595,r,fog);
        ridges[k+1]=255*lerp(.777,g,fog);
        ridges[k+2]=255*lerp(.804,b,fog);
        ridges[k+3]=sky*255;
      }
    }
  }
  const texture=new T.DataTexture(ridges,w,h,T.RGBAFormat);
  const vapor=new Uint8Array(128*128);
  for(let i=0;i<vapor.length;i++)vapor[i]=255*noise(i,219);
  const cloud=new T.DataTexture(vapor,128,128,T.RedFormat);
  cloud.wrapT=T.RepeatWrapping;
  for(const t of [texture,cloud]){
    t.wrapS=T.RepeatWrapping;t.minFilter=t.magFilter=T.LinearFilter;t.needsUpdate=true;
  }
  return {texture,cloud};
}
function atmosphere(T,scene,mats){
  const {texture,cloud}=horizon(T);
  const uniforms=mats.uniforms;
  const sky=new T.Mesh(new T.SphereGeometry(1510,76,20),new T.ShaderMaterial({
    uniforms:{clock:uniforms.clock,ridgeMap:{value:texture},vapor:{value:cloud}},
    side:T.BackSide,depthWrite:false,
    vertexShader:"varying vec3 ray;varying float longitude;void main(){ray=position;longitude=uv.x;gl_Position=projectionMatrix*modelViewMatrix*vec4(position,1.);}",
    fragmentShader:[
      "uniform float clock;uniform sampler2D ridgeMap;uniform sampler2D vapor;varying vec3 ray;varying float longitude;",
      "void main(){vec3 d=normalize(ray);float y=max(d.y,0.);",
      "vec4 sky=texture2D(ridgeMap,vec2(longitude,(d.y+.21)/.56));",
      "vec2 uv=(d.xz/max(.1,y+.16)*1.6+vec2(clock*.007,0.))/128.;",
      "float cloud=texture2D(vapor,uv).r*.56+texture2D(vapor,uv*2.6).r*.3+texture2D(vapor,uv*6.3).r*.14;",
      "vec3 c=mix(sky.rgb,vec3(1.,.986,.946),smoothstep(.54,.67,cloud)*.84*sky.a);",
      "float hot=max(0.,dot(d,normalize(vec3(-.41,.146,-1.))));",
      "c+=sky.a*vec3(1.,.74,.39)*(.28*pow(hot,22.)+.78*pow(hot,905.)+smoothstep(.99968,.99975,hot));",
      "gl_FragColor=vec4(c,1.);}"
    ].join("\n")
  }));
  sky.renderOrder=20;sky.frustumCulled=false;
  const sea=new T.Mesh(new T.PlaneGeometry(2800,2800),new T.ShaderMaterial({
    uniforms,side:T.DoubleSide,
    vertexShader:"varying vec3 p;varying float d;void main(){p=(modelMatrix*vec4(position,1.)).xyz;vec4 v=viewMatrix*vec4(p,1.);d=-v.z;gl_Position=projectionMatrix*v;}",
    fragmentShader:[
      "uniform float clock;uniform vec3 haze;varying vec3 p;varying float d;",
      "void main(){float w=sin(p.x*.044+p.z*.033-clock*.45)+.48*sin(p.z*.26-p.x*.035+clock*.91)+.18*sin(p.z*.91+p.x*.12+clock*1.4);",
      "float glitter=smoothstep(1.31,1.45,w);vec3 c=mix(vec3(.13,.63,.73),vec3(.45,.82,.87),.41+.16*w);",
      "c+=glitter*vec3(.37,.25,.21);gl_FragColor=vec4(mix(c,haze,smoothstep(530.,1315.,d)),1.);}"
    ].join("\n")
  }));
  sea.rotation.x=-Math.PI*.5;sea.renderOrder=18;
  scene.add(sky,sea);
  return {step(camera){sky.position.copy(camera.position);sea.position.set(camera.position.x,-3.75,camera.position.z);},
    dispose(){texture.dispose();cloud.dispose();for(const p of [sky,sea]){p.removeFromParent();p.geometry.dispose();p.material.dispose();}}};
}

export function makeLand(T,scene,m,mats){
  const sky=atmosphere(T,scene,mats);
  const tiles=new Map();
  let lastX=-1,lastZ=-1,objects=[];
  const release=model=>{model.removeFromParent();model.geometry.dispose();};
  const drop=tile=>{release(tile.ground);tile.props.forEach(release);};
  function stream(cx,cz){
    lastX=cx;lastZ=cz;objects=[];
    for(const [k,t] of tiles){
      const dist=Math.max(Math.abs(cx-t.x),Math.abs(cz-t.z));
      if(dist>edge){drop(t);tiles.delete(k);}
      else if(dist>1&&t.decorated){
        t.props.forEach(release);
        t.props=[];t.decorated=false;t.objects=[];
      }
    }
    for(let x=cx-edge;x<=cx+edge;x++)for(let z=cz-edge;z<=cz+edge;z++){
      if(x<0||z<0||x>=m.W/CHUNK||z>=m.H/CHUNK)continue;
      const k=z*m.W+x;
      let entry=tiles.get(k);
      if(!entry){
        const ground=new T.Mesh(groundGeometry(T,m,x,z),mats.ground);
        scene.add(ground);entry={x,z,ground,props:[],objects:[],decorated:false};
        tiles.set(k,entry);
      }
      if(Math.abs(cx-x)>1||Math.abs(cz-z)>1)continue;
      if(!entry.decorated){
        const {geometries,objects:local}=patchProps(T,m,x,z);
        for(const geometry of geometries){
          const block=new T.Mesh(geometry,mats.foliage);
          scene.add(block);entry.props.push(block);
        }
        entry.objects=local;entry.decorated=true;
      }
      objects.push(...entry.objects);
    }
  }
  const target=new T.Vector3(),ray=new T.Ray(),boxTest=new T.Box3(),hit=new T.Vector3();
  function update(camera,me,frustum){
    sky.step(camera);
    const cx=Math.floor(me.x/patch),cz=Math.floor(me.y/patch);
    if(cx!==lastX||cz!==lastZ)stream(cx,cz);
    target.set(me.x,0,me.y);
    ray.origin.copy(camera.position);
    ray.direction.subVectors(mats.uniforms.heroPos.value,camera.position);
    const reach=ray.direction.length()+8;
    ray.direction.normalize();
    // A wide radius bounding sphere touches the frustum for almost every
    // ground patch. Axis bounds also reject the cells behind the camera.
    for(const tile of tiles.values()){
      const g=tile.ground.geometry,d=g.boundingBox.distanceToPoint(target);
      tile.ground.visible=d<1210&&frustum.intersectsBox(g.boundingBox);
      const n=g.userData.full;
      if(d>350)g.setDrawRange(n,g.index.count-n);
      else g.setDrawRange(0,n);
      for(const b of tile.props){
        const box=b.geometry.boundingBox;
        b.visible=frustum.intersectsBox(box)&&box.distanceToPoint(target)<(box.max.y>24?850:488);
        if(b.visible){
          const occludes=box.max.y>14&&ray.intersectBox(boxTest.copy(box).expandByScalar(31),hit)
            &&(boxTest.containsPoint(camera.position)||hit.distanceTo(camera.position)<reach);
          b.material=occludes?mats.foliage:mats.meadow;
        }
      }
    }
  }
  return {update,get objects(){return objects;},dispose(){for(const t of tiles.values())drop(t);tiles.clear();sky.dispose();}};
}
