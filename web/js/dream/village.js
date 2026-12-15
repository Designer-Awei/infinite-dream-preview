import {Builder,shade,paint,altitude,noise} from "./scenery.js";
import {TAU,clamp} from "../util.js";

const umber="#653d35",mahogany="#86513c",timber="#bd7747",sand="#f0bd76",cream="#ffefbc";
const brick="#a24130",terra="#d65f3a",gold="#f2b043",bronze="#935332",vellum="#fff2cc",green="#41896d";
const slate="#414150",silver="#8e90a3",chalk="#d8caba";
function post(b,x,y,z,h,w=4){
  b.box(x,y+h/2,z,w,h,w,mahogany);
  b.box(x-.19*w,y+h/2,z+w*.51,w*.29,h,.16,timber);
  b.box(x,y+h-1.1,z,w*1.25,2.2,w*1.25,timber);
  b.box(x,y+h-2.65,z,w*1.07,1.1,w*1.07,slate);
}
function lamp(b,x,y,z,s=1){
  const profile=[[0,1],[1,3],[2,3.5],[3,2.7],[8,2.4],[9,3],[11,1]];
  b.rings(x,y,z,profile.map(([h,r])=>[h*s,r*s,r*s,h>=3&&h<=8?"#ffdf76":bronze]),slate,8);
  b.hoop(x,y+11*s,z,1.25*s,.39*s,umber,false,8);
  for(let d of [-1,1])b.beam([x+2.1*s*d,y+2*s,z+1.35*s],[x+1.9*s*d,y+9*s,z+1.4*s],.29*s,umber,4);
}
function gable(b,y,r,eave,peak,depth,c=terra){
  const half=depth*.5;
  for(let d of [-1,1]){
    b.tri([-r,y,-half*d],[r,y,-half*d],[0,y+peak,-half*d],timber);
    for(let n=-3;n<=3;n++){
      const x=n*(r*.23),hi=(1-Math.abs(x)/r)*peak;
      b.box(x,y+hi*.45,-half*d,.9,hi,1.25,mahogany);
    }
    b.beam([-r,y,-half*d],[r,y,-half*d],2,umber,4);
    for(let i of [-1,1])b.beam([0,y+peak,-half*d],[i*r,y,-half*d],2,umber,4);
    const rr=r+eave,fr=half+eave;
    b.quad([0,y+peak,fr],[rr*d,y-2,fr],[rr*d,y-2,-fr],[0,y+peak,-fr],c);
    for(let n=0;n<5;n++){
      const ax=n*.2,ay=ax+.20;
      b.beam([rr*d*ay,y+peak*(1-ay)-1.8*ay,-fr],[rr*d*ay,y+peak*(1-ay)-1.8*ay,fr],1.22,n===4?brick:shade(c,.78),5);
      for(let i=-fr+(n%2)*4;i<fr-1;i+=9){
        b.beam([rr*d*ax,y+(peak+1)*(1-ax)-ax,i],[rr*d*ay,y+(peak+1)*(1-ay)-ay,i],.46,shade(c,1.14),4);
      }
    }
  }
  b.beam([0,y+peak+1,-half-eave],[0,y+peak+1,half+eave],2.25,brick,8);
}
function board(b){
  for(const d of [-1,1]){
    post(b,d*23,0,-4,52,5);
    b.box(d*23,4,-4,7,6,7,umber);
    b.box(d*23,14,-4,6,1.5,6,gold);
  }
  b.box(0,33,-3,47,31,4,umber);
  for(let k=0;k<5;k++)b.box(0,21+k*5.8,.2,42,5.55,2,shade(timber,1-k*.038));
  b.box(0,17,0,58,3.5,7,mahogany);
  b.box(0,48,0,60,3.7,7,mahogany);
  for(const [x,y,w,h] of [[-13,40,10,9],[-10,28,15,10],[2,36,10,14],[13,41,8,9],[13,28,9,11]]){
    b.box(x,y,1.45,w,h,.48,vellum);
    b.oval(x,y+h*.37,2.08,.86,.86,.63,brick,6,4);
    for(let i=0;i<3;i++)b.box(x-.5,y-h*.19+i*1.54,1.79,w*(.59+.06*(i%2)),.51,.08,"#ab7449");
  }
  gable(b,52,27,4,11,12);
  b.beam([-32,51,-1],[-32,45,-1],.55,umber);
  lamp(b,-32,35,-1,.92);
  b.box(28,4,5,12,8,11,timber);
  for(let i=-1;i<=1;i++)b.oval(28+3.1*i,8,5,2.4,2.8,2.5,[gold,terra,"#eaa857"][i+1],6,4);
}
function ore(b,x,y,z,w,h,col){
  b.rings(x,y,z,[[0,w*.36,w*.4,shade(col,.58)],[h*.23,w,w,shade(col,.78)],
    [h*.68,w,w,col],[h,w*.07,w*.07,paint(col,"#ffffff",.37),w*.24]],col,5,x);
}
function shop(b){
  for(const d of [-1,1]){
    post(b,d*30,0,-9,58,4);
    post(b,d*30,0,10,51,4);
    b.beam([d*30,38,10],[d*30,50,0],1.8,umber,4);
  }
  b.box(0,12,4,65,23,19,umber);
  for(let k=0;k<10;k++)b.box((k-4.5)*6.4,12,14.2,6,19,2,shade(timber,.96+.14*noise(k,1)));
  b.box(0,23,4,70,3,24,sand);
  for(let j=0;j<8;j++){
    const x=-36+j*9,c=j%2?"#fff1b8":"#ef6d6e";
    b.quad([x,59,-16],[x,50,16],[x+9,50,16],[x+9,59,-16],c);
    b.box(x+4.5,48,16,9,5,1.6,c);
    b.oval(x+4.5,46,16,4.5,2.5,1.12,c,7,4);
  }
  b.box(0,58.5,-16,74,2,3,mahogany);
  b.box(0,36,-8,13,11,2,bronze);
  b.box(0,36,-6.8,11,9,1,gold);
  b.beam([-3,32,-5.8],[2,39,-5.8],.81,umber,5);
  b.beam([-1,40,-5.3],[4,37,-5.3],1.36,slate,5);
  ["#89d960","#74bff7","#f88036","#b989fb","#edc465","#cd78ca","#719eef"].forEach((c,i)=>ore(b,8*(i-3),24,9-(i%2)*6,3.4,8+(i%2)*4,c));
  lamp(b,-30,29,13,.9);
}
function plot(b){
  for(const d of [-1,1])for(const k of [-1,1])post(b,d*29,-2,k*22,13,3);
  for(const d of [-1,1]){
    b.box(0,6,d*22,58,1.2,1.5,sand);
    b.box(d*29,6,0,1.5,1.2,44,sand);
  }
  for(let j=-2;j<=2;j++)b.box(0,.15,j*8,50,1,6.8,paint("#9e6746","#cca477",.45+.14*Math.cos(j)));
  b.box(-16,4,3,18,5,9,timber,.2);
  b.box(-18,8,2,19,3.5,8,sand,.41);
  b.oval(18,2,3,8,3,5,silver,6,4);
  b.oval(13,4,-1,4.5,4,5,chalk,6,4);
}
function house(b,id){
  const straw=id==="hut",w=35,h=44,d=27;
  b.box(0,4,0,74,8,57,"#867569");
  for(let j=0;j<6;j++)b.box(0,11+6*j,0,69,5.79,54,shade(straw?timber:umber,.93+noise(j,4)*.18));
  for(const i of [-1,1])for(const k of [-1,1])post(b,w*i,0,d*k,51,5);
  b.box(0,19,28,18,31,3,umber);
  for(let j=-2;j<=2;j++)b.box(j*3,19,29.7,2.87,28,.7,shade(mahogany,.8+.09*j));
  b.oval(5,18,31,1.5,1.5,1,gold,6,3);
  for(const i of [-1,1]){
    b.box(22*i,27,28,16,15,2,umber);
    b.box(22*i,27,29.2,13,12,.8,"#ffdc82");
    for(const [w,h] of [[1.3,13],[14,1]])b.box(i*22,27,30,w,h,1,mahogany);
    b.box(22*i,19,29,18,2,5,sand);
  }
  if(straw){
    b.rings(0,h,0,[[0,44,37,bronze],[5,48,40,"#d89834"],[22,37,31,"#ffcd51"],[35,15,13,"#f6b838"],[39,1,1,"#dca742"]],sand,20);
    for(let n=0;n<54;n++){
      const a=TAU*n/54,x=Math.sin(a),z=Math.cos(a),f=noise(n,99);
      b.beam([x*15,78,z*13],[x*(44+3*f),44-4*f,z*(37+3*f)],2.3,paint("#c48a28","#fed258",f),4,.9);
    }
  }else gable(b,46,37,5,22,54,"#43889f");
  lamp(b,13,27,30,1);
  b.box(-24,8,33,16,14,11,timber);
  for(let i=0;i<4;i++)ore(b,-30+i*4,13,33,2.4,5+3*(i%2),green);
}
function tower(b){
  for(const i of [-1,1])for(const j of [-1,1]){
    b.beam([19*i,0,19*j],[14*i,70,14*j],4.6,mahogany,4,3.2);
    b.beam([19*i,12,19*j],[-15*i,57,15*j],2.8,timber,4);
  }
  for(const d of [-1,1])b.beam([7*d,0,23],[7*d,64,15],1.46,umber,6);
  for(let j=0;j<10;j++)b.box(0,4+j*6,23-j*.75,16,2,2,sand);
  b.box(0,66,0,48,5,48,timber);
  for(const i of [-1,1])for(const j of [-1,1])post(b,i*20,68,j*20,28);
  gable(b,98,23,5,16,46,"#455d84");
  ore(b,0,69,0,6,22,"#45c2ff");
}
function pool(b){
  b.oval(0,.4,0,39,2,25,"#63cad1",22,6);
  for(let i=0;i<17;i++){
    const a=TAU*i/17;
    b.oval(Math.cos(a)*37,3,Math.sin(a)*24,7,4+noise(i,6)*5,5,paint(chalk,slate,noise(i,5)*.62),7,5);
  }
  b.beam([-23,24,-17],[-8,21,-5],2.6,mahogany,7);
  b.beam([-23,0,-17],[-23,25,-17],3.6,timber,7);
  b.beam([-8,20,-5],[-8,2,-5],1.2,"#c3f8ff",8);
}
function farm(b){
  const postAt=(x,z)=>post(b,x,altitude(x,z)-2,z,23);
  const rail=(x,z,x1,z1)=>{
    for(const h of [8,16])b.beam([x,h+altitude(x,z),z],[x1,h+altitude(x1,z1),z1],2,shade(timber,h>9?1.13:.93),4);
  };
  return ({x0,y0:z0,x1,y1:z1})=>{
    for(const z of [z0,z1])for(let x=x0;x<=x1;x+=48){postAt(x,z);if(x<x1)rail(x,z,x+48,z);}
    for(const x of [x0,x1])for(let z=z0;z<z1;z+=32){
      if(z!==z0)postAt(x,z);
      if(x===x1&&z>z1-84&&z<z1-24)continue;
      rail(x,z,x,z+32);
    }
  };
}
function chest(b,opened,rich){
  const metal=rich?gold:"#e4ae59",body=rich?"#99422e":"#804435";
  b.box(0,7,0,33,14,23,body);
  b.box(0,14,0,34,2,24,metal);
  for(const d of [-1,1]){
    b.box(d*12,7,0,3,14,24,metal);
    for(const j of [-1,1])b.oval(12*d,5*j+7,12.18,.9,.94,.45,cream,6,4);
  }
  b.box(0,12,12,7,7,2.4,gold);
  b.box(0,12,13.42,2,3,.6,umber);
  if(opened){
    b.box(0,21,-10,34,15,4,body);
    b.box(0,22,-7.5,27,10,1,mahogany);
    b.box(0,15,0,29,1.7,20,"#361e2b");
    for(const d of [-1,1])b.box(d*12,22,-10,3,15,5,metal);
  }else{
    b.box(0,19,0,34,8,23,body);
    b.oval(0,22,0,17,4,12,body,12,6);
    for(const d of [-1,1])b.box(d*12,20,0,3,10,24,metal);
    b.oval(0,19,12,3,3,1.6,rich?"#97ffff":"#efc063");
  }
}
function gate(b,lit){
  const c=lit?"#6bfcf5":"#96b2b4";
  b.tube(0,0,0,4,29,26,"#716674",14);
  b.hoop(0,33,0,25,4,slate,false,22);
  b.hoop(0,33,1.7,22,2.5,c,false,26);
  for(const d of [-1,1]){
    b.tube(24*d,0,0,31,7,5,silver,6);
    ore(b,d*24,31,0,5,13,c);
  }
  ore(b,0,53,0,7,12,c);
}
function flag(b){
  b.tube(0,0,0,47,1.5,1.3,umber,7);
  b.oval(0,48,0,2.3,2.3,2.3,gold);
  b.wind=110;
  b.quad([0,30,0],[17,32,1],[17,44,3],[0,45,0],"#e74f8d");
  b.tri([17,32,1],[24,41,2],[17,44,3],"#e74f8d");b.wind=0;
}
export function prop(name,m){
  const b=new Builder();
  if(name==="board")board(b);
  if(name==="farm")farm(b)(m.home.pen);
  if(name==="shop")shop(b);
  if(name==="plot")plot(b);
  if(name==="tower")tower(b);
  if(name==="spring")pool(b);
  if(name==="hut"||name==="store")house(b,name);
  if(name.startsWith("chest"))chest(b,name.includes("open"),name.includes("gold"));
  if(name==="node"){
    for(let j=-1;j<=1;j++)ore(b,j*5,.7,j*2,4,16-Math.abs(j)*5,"#73e398");
    b.oval(0,2,0,11,3,10,oliveRock,8,5);
  }
  if(name==="crate"){
    b.box(0,13,0,28,26,28,mahogany);
    for(const i of [-1,1]){
      b.box(i*11,13,0,4,28,29,timber);
      b.box(0,13,i*11,29,28,4,timber);
      for(const h of [2,24])b.box(0,h,0,30,3,30,sand);
      b.beam([-11,3,i*14],[11,24,i*14],2,timber,4);
    }
  }
  if(name==="barrel"){
    b.rings(0,0,0,[[0,10],[2,12],[15,14],[28,12],[28,.1]],brick,12);
    for(const h of [6,22])b.tube(0,h,0,3,13.4,13.4,slate,12);
    b.box(0,15,14,7,8,1,vellum);
  }
  if(name==="portal"||name==="lit")gate(b,name==="lit");
  if(name==="flag")flag(b);
  if(name==="pier"){
    post(b,0,0,0,36);
    b.box(0,29,0,28,8,4,timber);
    b.tri([12,35,2],[19,29,2],[12,23,2],sand);
    lamp(b,-10,14,1,.92);
  }
  return b;
}
const oliveRock="#718059";
