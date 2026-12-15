import {TAU,clamp,mix,curve,tint,ramp,smooth,bind,chain} from "./surface.js";

const white="#fffafa",navy="#212540",lilac="#c4b8e3",silver="#ece3ff";
export function bow(a,x,y,z,scale,base,shade,bone,back=1){
  for(const d of [-1,1]){
    const p=(i,j,k,r,h)=>[x+d*i*scale,y+j*scale,z+k*scale*back,r*scale,h*scale];
    a.flow([p(0,0,0,4,2),p(7,-1,2,6,5),p(15,-3,1,9,5),p(21,-5,0,9,4),p(22,-5,0,.3,.2)],
      (v,u,w,q)=>tint(base,shade,.23+.27*Math.cos(8*w)+.25*u),bone,{sides:12,ink:.72*scale});
    a.flow([p(2,0,0,3,2),p(6,9,2,5,2),p(12,19,3,7,3),p(14,24,2,6,1.8),p(13,24,2,.12,.1)],
      (v,u,w,q)=>tint(base,shade,.18+.26*w),bone,{sides:10,ink:.78*scale});
  }
  a.gem(x,y,z+back*4*scale,5.3*scale,6.5*scale,4*scale,base,bone,{ink:.68*scale,gloss:.3});
}
export function rosette(a,x,y,z,r,base,shadow,bone,n=8){
  for(let j=0;j<n;j++){
    const ang=TAU*j/n, dx=Math.sin(ang),dy=Math.cos(ang);
    a.flow([[x,y,z,.25*r,.12*r],[x+dx*r*.41,y+dy*r*.41,z+1,.23*r,.16*r],
      [x+dx*r*.8,y+dy*r*.8,z,.27*r,.14*r],[x+dx*r,y+dy*r,z,.1,.1]],(p,u,v)=>tint(base,shadow,.5*(1-u)+.14*v),bone,{ink:.63,gloss:.4,sides:9,detail:2.5});
  }
  a.gem(x,y,z+r*.16,r*.25,r*.26,r*.2,"#ffe1a1",bone,{ink:.59,gloss:.8,sides:9,rows:6});
}
function circlet(a){
  a.mark("crown");
  const path=(r,h,z)=>Array.from({length:21},(_,i)=>{
    const u=-1.31+2.62*i/20;
    return [102*Math.sin(u),135-98*Math.cos(u),z-55+86*Math.cos(u),r,h];
  });
  a.flow(path(8,13,12),lilac,"head",{ink:.88,detail:2.1});
  a.flow(path(5,9,21),white,"head",{ink:.54,detail:2.1});
  // Stuffed, softly pleated leaves along the diagonal of the scalp. Each
  // leaf is a closed volume; the ribbon sits above them at the sewn seam.
  for(let j=-5;j<=5;j++){
    const u=.245*j, sn=Math.sin(u),cs=Math.cos(u);
    const px=109*sn,py=132-105*cs,pz=-43+82*cs;
    a.gem(px,py,pz,16.8,13.8,15.3,
      (p,x,y,z)=>tint(white,lilac,clamp(.11+.25*y+.12*Math.sin(15*x)*smooth(-.6,.68,y)+.08*(1-z))),
      "head",{sides:16,rows:11,ink:.81,gloss:.15,tone:.7,
       warp:(p,x,y,z)=>[px+(17*x*cs-13*y*sn)*(1-.12*y),py+17*x*sn+13*y*cs,pz+15*z-10*x*sn]});
  }
  a.flow(path(2.1,3.4,29),"#d8c9ec","head",{ink:.21,detail:2,sides:8});
  for(const d of [-1,1]){
    bow(a,d*98,117,-14,.66,"#203881","#141d55","head");
    // Narrow curved pinna, ivory lining and overhanging blue rim.
    const ear=a.joint("fin"+d,"head",[d*86,128,-9]);
    const flap=[[d*82,119,-4,6,11],[d*93,131,-14,17,15],[d*108,150,-39,21,14],[d*132,163,-71,15,10],[d*151,168,-99,7,6],[d*163,166,-115,.14,.14]];
    a.flow(flap,(p,u,x,y,center)=>{
      const b=smooth(-.09,.1,(p[1]-center[1])/(center[3]||1));
      return tint(tint("#2d53bb","#182f80",u*.56),tint("#c1c3ec","#eeedff",u),b);
    },ear,{ink:1.2,gloss:.26,sides:18,detail:5.1});
  }
}
// The peduncle leaves the pelvis under the skirt rather than passing through
// the tied sash. First descend between the boots, clear the moving hem, then
// sweep behind the long rear curls before turning out towards the flukes.
const tailSpine=[[0,311,-20,11,10],[0,350,-36,12,12],[0,382,-54,14,13],[0,396,-92,16,14],
  [6,398,-148,20,17],[53,396,-193,27,23],[119,391,-211,31,26],[165,363,-218,18,16],[179,329,-220,8.5,8]];
const dragonSpine=[[0,302,-20,12,11],[0,337,-45,13,12],[0,373,-60,14,13],[0,389,-96,17,15],
  [4,392,-151,22,18],[36,381,-199,27,24],[103,360,-229,29,26],[151,339,-233,17,16],[155,314,-234,11,10]];
export function caudal(a,id){
  if(id!=="deepseek"&&id!=="gpt")return;
  a.mark("tail");
  const pale=id==="gpt";
  const path=pale?dragonSpine:tailSpine;
  const chainNames=[];
  for(const p of path){
    const joint=a.joint("tail"+chainNames.length,chainNames.at(-1)||"hips",p.slice(0,3));
    chainNames.push(joint);
  }
  const n=path.length-1;
  a.grid(49,26,u=>{
    const s=u*n,q=curve(path,s),r=curve(path,s-.01),t=curve(path,s+.01);
    let tx=t[0]-r[0],ty=t[1]-r[1],tz=t[2]-r[2];
    const l=Math.hypot(tx,ty,tz);tx/=l;ty/=l;tz/=l;
    // Project a horizontal transverse axis onto the spine's normal plane.
    const dx=.76, dz=.65, dot=tx*dx+tz*dz;
    let ax=dx-dot*tx, ay=-dot*ty, az=dz-dot*tz;
    const m=Math.hypot(ax,ay,az);ax/=m;ay/=m;az/=m;
    const bx=ay*tz-az*ty,by=az*tx-ax*tz,bz=ax*ty-ay*tx;
    return v=>{
      const theta=TAU*v,X=Math.sin(theta),Y=Math.cos(theta);
      const x=X*q[3],y=Y*q[4],p=[q[0]+x*ax+y*bx,q[1]+x*ay+y*by,q[2]+x*az+y*bz];
      let c;
      if(!pale){
        const back=ramp([[0,"#172d78"],[.4,"#2448a8"],[.64,"#3e69c5"],[.9,"#254bbe"]],u);
        const belly=tint("#75c9fb","#dac9ff",.42+.28*Math.sin(5*s+1.7*Math.sin(4*theta)));
        c=tint(back,belly,smooth(-.08,.095,Y-.19+.084*Math.sin(s*10.1)+.05*Math.sin(4*s)));
      }else{
        const sc=Math.pow(Math.max(0,Math.cos(s*9.2+Math.cos(11*theta))),8);
        c=tint("#fcf4fa","#bfacd9",clamp(.32*sc+.28-.26*Y));
      }
      a.vertex(p,c,chain(chainNames,s),.92,.45,.65);
    };
  });
  const tip=chainNames[n];
  if(pale) {
    a.flow([[154,321,-234,10,9],[150,309,-234,11,11],[136,299,-232,12,11],[119,303,-223,8,8],[112,314,-216,.2,.1]],"#f7eafa",tip,{ink:1});
  } else {
    for(const d of [-1,1]){
      const fin=d>0?[[179,336,-219,7,7],[188,329,-231,15,12],[198,315,-244,20,14],[209,296,-256,18,10],[215,281,-268,10,7],[218,271,-279,.1,.1]]:
        [[179,335,-225,8,8],[168,330,-222,17,11],[155,322,-214,18,13],[144,313,-209,13,10],[136,307,-205,.17,.17]];
      a.flow(fin,(p,u,v,z)=>tint("#2f53b8","#203997",.23+.35*u+.26*v),tip,{guide:[-.67,0,.75],ink:1.24,sides:19,detail:4,gloss:.31});
    }
  }
}
function horns(a){
  for(const d of [-1,1]){
    const path=[[72*d,78,10,14,15],[80*d,61,16,20,18],[79*d,43,17,19,15],[72*d,26,16,13,11],[74*d,12,15,7,8],[81*d,3,13,.21,.21]];
    a.flow(path,(p,u,v)=>tint("#fff7f5","#d9bfc9",.23+.13*v+.18*Math.cos(31*u)), "head",{gloss:.4,sides:18,ink:1});
    a.joint("wing"+d,"spine",[d*36,223,-54]);
    const w="wing"+d;
    const top=[[-1,224], [48,204],[107,179],[135,154],[153,181],[192,214],[211,250],[218,283]];
    const bottom=[[0,253],[46,256],[83,244],[114,253],[140,273],[161,246],[193,257],[218,283]];
    const wing=(u,v)=>{
      const m=curve(top,7*v),n=curve(bottom,7*v),t=mix(m[1],n[1],u);
      return [mix(m[0],n[0],u)*d,t,-118-27*Math.sin(v*2.7)+10*Math.sin(v*14)*u];
    };
    a.grid(10,34,u=>v=>{
      const p=wing(u,v);a.vertex(p,tint("#f0e4f7","#a28cc1",.2+.19*Math.sin(v*12)+.25*u),w,0,.22,1);
    },false);
    const edge=(u)=>Array.from({length:15},(_,j)=>[...wing(u,j/14),u===0?4:2]);
    a.flow(edge(0),"#fcf7ff",w,{ink:1.1,detail:1.8,sides:9});
    a.flow(edge(1),"#e8d8ef",w,{ink:.92,detail:1.8,sides:8});
    for(let j of [.22,.43,.57,.79]){
      const pt=wing(0,.43),q=wing(1,j);
      a.flow([[...pt,4],[(pt[0]+q[0])/2,(pt[1]+q[1])*.5-6,pt[2]+4,3.6],[...q,1.8]],"#fff9fe",w,{ink:.7,sides:8});
    }
  }
  rosette(a,70,93,75,22,white,lilac,"head");
  a.flow([[73,102,72,4,3],[76,132,65,4,4],[77,167,57,6,6],[77,185,55,.02,.03]],silver,"head",{ink:.6});
}
export function headdress(a,id){
  if(id==="deepseek")circlet(a);
  if(id==="gpt")horns(a);
  if(id==="claude"){
    bow(a,97,86,20,1.2,"#342833","#1c1920","head");
    for(let i=0;i<2;i++){
      const x=103+12*i;
      a.flow([[96,76,18,4],[x,129,21,5],[x,150,19,8],[x,181-i*11,12,10],[x,182-i*11,12,.14]],white,"head",{ink:.9});
      a.gem(x,129,22,7,11,7,"#ffaf47","head",{ink:.7,gloss:.9});
    }
    rosette(a,77,60,68,29,"#ff872e","#b83e19","head",10);
  }
  if(id==="grok"){
    for(const d of [-1,1]){
      a.flow([[61*d,63,-14,3,5],[74*d,39,-1,20,14],[89*d,25,-12,16,9],[96*d,21,-15,.1,.1]],"#201d24","head",{ink:1});
      a.flow([[67*d,64,-4,5],[90*d,62,1,21,16],[108*d,80,6,17,15],[117*d,75,5,.1,.2]],"#2c2830","head",{ink:1});
      a.flow([[77*d,64,0,10],[98*d,91,-5,16],[110*d,123,-6,14],[108*d,139,-7,.1]],"#27242c","head",{ink:1});
      a.flow([[83*d,43,-24,2],[102*d,40,-28,14],[121*d,49,-22,10],[136*d,60,-12,6],[147*d,56,-9,.2]],"#ffe3cc","head",{ink:.96});
    }
  }
  if(id==="glm"){
    a.shell([[6,5,5,4],[16,64,52,65],[35,98,93,99],[63,131,86,121],[76,142,73,127],[82,124,62,100],[85,80,46,76]],
      (p,ang)=>tint("#322e3c","#171423",.29+.19*Math.cos(8*ang)),"head",{sides:42,shape:.85,ink:1.1,
        warp:(p,t)=>[p[0]*1.13,p[1]-Math.max(0,Math.cos(t))*20+4*Math.cos(t*6),p[2]]});
    a.flow([[-63,45,81,2],[-48,40,89,5],[-22,37,92,4],[-9,36,94,4],[22,47,92,5],[38,44,87,5],[35,24,71,4],[21,11,45,5],[-12,10,43,4],[-42,23,63,4],[-63,45,81,2]],white,"head",{ink:.71});
    for(const d of [-1,1])rosette(a,d*95,75,44,13,white,lilac,"head",4);
    for(let j=0;j<3;j++){
      const x=65+j*12;
      a.flow([[x,72,73,1],[x,115,75,1.6],[x,145+j*14,74,2],[x,152+j*18,74,5],[x,161+j*17,74,5],[x,163+j*17,74,.1]],"#a5a7c7","head",{ink:.62});
      a.gem(x,126+j*10,74,6,8,5,white,"head",{ink:.82});
    }
  }
}
