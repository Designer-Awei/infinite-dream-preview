import {clamp,mix,smooth,ramp,tint,sample,curve,TAU} from "./surface.js";

// Measurements in the original lobby portraits, not the 256px idle sheets.
// x is measured outwards from the centre line; l/r mean screen-left/right.
const white="#fffafa", ink="#181226";
export const styles={
  deepseek:{chin:214,eye:173.5,dx:34,slant:2.6,wide:1,head:46,eyeScale:1,
    iris:["#162775","#224da8","#3898f4","#7de9ff"],hair:["#2546a8","#315cc8","#3376dc","#48a8f2","#6bccfd"],shadow:"#14245d",
    cloth:"#252948",trim:"#d1c7ec",light:"#fffafd",waist:278,hem:381,shoe:"#272949",arm:1},
  grok:{chin:202,eye:164,dx:33,slant:5,wide:.98,head:27,eyeScale:.94,
    iris:["#25223c","#464867","#7e80ab","#c6c8f0"],hair:["#f5dac6","#fce4d1","#f9dfc3","#ffdfbb","#fff0de"],shadow:"#986e5f",
    cloth:"#37313b",trim:"#d4a47e",light:"#fff6ec",waist:284,hem:360,shoe:"#322b31",arm:1.08},
  claude:{chin:186,eye:149,dx:32,slant:4.8,wide:.94,head:6,eyeScale:.94,
    iris:["#512016","#b84d11","#ed8327","#ffd25e"],hair:["#ec621f","#ff8135","#ff802d","#ec6323","#f48a35"],shadow:"#a33a1c",
    cloth:"#392a2d",trim:"#f29537",light:"#fffbef",waist:284,hem:413,shoe:"#372e37",book:true,arm:1.14},
  gpt:{chin:196,eye:159,dx:33,slant:4,wide:.95,head:30,eyeScale:.92,
    iris:["#342457","#7c55ac","#b391ed","#e5d4ff"],hair:["#f6eefb","#fff8fb","#f8eafb","#e7d9f6","#f6e9ff"],shadow:"#9281b6",
    cloth:"#dacded",trim:"#9c8dc8",light:"#fffbfa",waist:261,hem:375,shoe:"#ece3fc",arm:.94},
  doubao:{chin:190,eye:146,dx:36,slant:4.5,wide:.99,head:5,eyeScale:1.02,
    iris:["#261a1c","#553427","#915337","#d7946a"],hair:["#49312f","#543c36","#533a34","#47312c","#5d4139"],shadow:"#281c22",
    cloth:"#302932",trim:"#eceaf1",light:"#fffeff",waist:274,hem:348,shoe:"#302c32",arm:.97},
  glm:{chin:185,eye:148,dx:32,slant:5.4,wide:.95,head:30,eyeScale:.92,
    iris:["#262132","#534855","#897884","#d1b8b9"],hair:["#332e39","#393340","#292632","#333143","#5e6083"],shadow:"#171626",
    cloth:"#2c2835",trim:"#7b82a8",light:"#fffdff",waist:253,hem:411,shoe:"#272432",book:true,arm:.91}
};
export function face(a,id,s){
  a.mark("porcelain");
  const cup=s.chin, k=s.wide;
  // Broad temples, pinched under the ears, small level chin. At the cheeks
  // the profile pushes forward just enough to preserve the three-quarter view.
  const faceRows=[
    [cup-155,3,8,7],[cup-140,56*k,52,51],[cup-115,76*k,67,67],
    [cup-84,84*k,68,72],[cup-59,83*k,65,70],[cup-39,79*k,65,67],
    [cup-27,73*k,68,57],[cup-17,64*k,69,48],[cup-9,51*k,65,38],
    [cup-3,34*k,55,22],[cup,17*k,41,7],[cup+.3,1,28,-25]
  ];
  const rows = faceRows.map(r=>[...r]);
  const cheek=(x,y)=>11.7*Math.exp(-((x/24)**2+((y-cup+23)/16)**2));
  const depth=(x,y)=>{
    const [,w,f,r]=sample(rows,y);
    return .5*(f-r+(f+r)*Math.pow(Math.max(0,1-Math.pow(Math.abs(x)/w,2/1.04)),.52))+cheek(x,y);
  };
  const skin=(x,y)=>{
    const blush=Math.exp(-(((Math.abs(x)-48)/17)**2+((y-(cup-22))/8)**2));
    const side=smooth(46,85,Math.abs(x))*.30+smooth(cup-12,cup+2,y)*.24;
    return tint(tint("#ffede4","#ed977e",side),"#ff998c",blush*.57);
  };
  a.shell(rows,p=>skin(p[0],p[1]),"head",{shape:1.04,ink:1.15,sides:64,detail:4,tone:.31,
    warp:([x,y,z])=>[x,y,z+(z>0?cheek(x,y):0)]});
  const detail=(path,c,b,offset=1.1,opts={})=>{
    a.flow(path.map(([x,y,r])=>[x,y,depth(x,y)+offset,r,r*.62]),c,b,{ink:0,sides:8,detail:3,tone:.06,...opts});
  };
  // A curved decal sewn to the face, not a planar billboard. It stays in the
  // same socket through profile turns. Blink bones also drive the eyelashes.
  const patch=(cx,cy,w,h,shear,z,col,b,opts={})=>{
    a.grid(opts.rows||8,opts.cols||20,u=>v=>{
      const q=.001+.999*u, x0=q*Math.sin(v*TAU), y0=-q*Math.cos(v*TAU);
      const x=cx+x0*w, y=cy+y0*h+shear*x0;
      const shade=typeof col==="function"?col(x0,y0,u):col;
      a.vertex([x,y,depth(x,y)+z+(opts.bulge||0)*(1-q*q)],shade,b,0,0,opts.tone??0);
    },true,true);
  };
  for (const d of [-1,1]){
    const earX=77*k*d,earY=cup-38;
    if(id==="gpt"){
      a.flow([[earX,earY,0,13,8],[d*92,earY-3,-2,9,6],[d*116,earY-11,-8,.3,.1]],"#ffdec8","head",{ink:1});
      a.flow([[earX,earY,7,.2],[d*89,earY-2,6,4,2],[d*109,earY-9,-4,.2]],"#ffad94","head",{ink:0});
    } else {
      a.gem(earX,earY,1,13,17,10,"#ffdbc7","head",{ink:.95});
      a.gem(earX+d*3,earY,7,7,11,5,"#f6a189","head",{ink:0});
      a.gem(earX+d*3,earY+3,10,5,7,3,"#ffdfcc","head",{ink:0});
    }
    const ex=d*s.dx,ey=s.eye-d*s.slant,ek=s.eyeScale,sh=-d*2.2;
    const eye=a.joint("eye"+d,"head",[ex,ey,depth(ex,ey)+1]);
    const iris=a.joint("iris"+d,eye,[ex,ey,depth(ex,ey)+2]);
    const pt=(x,y,t)=>[ex+d*x*ek,ey+(y-.095*x)*ek,t*ek];
    // Faintly peach lower lid. Dark upper lid is thicker near the outer end.
    patch(ex,ey,21*ek,15.9*ek,sh,.72,(x,y)=>tint("#fffdfc","#a598b7",smooth(-.25,-.78,y)*.6),eye);
    patch(ex-d*1.2,ey,12.55*ek,14.9*ek,sh,1.35,(x,y,r)=>{
      const hue=ramp([[-1,s.iris[0]],[-.21,s.iris[1]],[.56,s.iris[2]],[1,s.iris[3]]],y);
      const edge=smooth(.76,1,r)*(.92-.62*smooth(.35,.85,y));
      return tint(hue,s.iris[0],edge);
    },iris,{rows:12,cols:28,bulge:.6});
    patch(ex-d*1.2,ey-2,5.5*ek,9*ek,sh*.38,2.15,(x,y)=>tint(s.iris[0],s.iris[1],smooth(-.48,.85,y)),iris);
    patch(ex-d*1.2+1.3,ey+8.3*ek,5.4*ek,3.6*ek,sh*.4,2.2,s.iris[3],iris,{rows:3,cols:13});
    patch(ex+5.7*ek,ey-7.2*ek,2.85*ek,3.35*ek,0,2.56,white,iris,{rows:4,cols:12});
    patch(ex-5.2*ek,ey+4.9*ek,1.33*ek,1.87*ek,0,2.55,white,iris,{rows:3,cols:10});
    patch(ex+8.33*ek,ey+5.6*ek,1.3*ek,1.95*ek,1,2.55,s.iris[3],iris,{rows:3,cols:9});
    detail([pt(-21,-2,.18),pt(-15,-10,1.85),pt(-6,-14.8,2.85),pt(6,-15.3,3.93),pt(18,-12.4,4.25),pt(27,-12.9,2.05),pt(34,-15.2,.15)],ink,eye,2.97);
    detail([pt(16,-12,3.5),pt(21,-8,2.9),pt(21,0,1.72),pt(18,6,.16)],ink,eye,2.8);
    detail([pt(20,-11,2.25),pt(28,-16,.9),pt(29,-19,.04)],ink,eye,2.96);
    // A closed lash is a curved stroke, not a rescaled pupil. Its bind position
    // is inside the cheek, so static views still see the open eye.
    const lid=a.joint("lid"+d,"head",[ex,ey,depth(ex,ey)-5]);
    detail([pt(-18,4.6,.12),pt(-12,.4,1.17),pt(-6,-1.6,2),pt(2,-2.7,2.46),pt(10,-1.6,2.68),pt(16,1.1,1.9),pt(22,2.15,.18)],ink,lid,-5.2);
    detail([pt(12,-.3,.28),pt(18,-.45,1.38),pt(22,-2,.05)],ink,lid,-5.2);
    detail([pt(-16,-16,.06),pt(-6,-21,1.1),pt(9,-22,.12)],"#e8917b","head",.95);
    detail([pt(-13,-27,.14),pt(-5,-31,1.45),pt(7,-32,id==="doubao"?2.6:1.24),pt(19,-29,.12)],id==="doubao"?"#553632":"#dd886e","head",.98);
    for (let i=0;i<3;i++){
      const xx=d*(43+i*4.2),yy=cup-23;
      detail([[xx-1.6,yy+2,.08],[xx,yy,.65],[xx+1.6,yy-2,.08]],"#f6ab9f","head",.8,{detail:1.5});
    }
  }
  const my=cup-16.5;
  detail([[-7.9,my-1,.17],[-5.5,my+1,.87],[-1.8,my+1.77,1.05],[2.1,my+1.82,1.02],[5.8,my+.75,.81],[7.55,my-1,.12]],"#f68370","head",1.45);
  detail([[-3,my+3.3,.09],[0,my+3.6,.62],[3,my+3.3,.09]],white,"head",1.23);
}
