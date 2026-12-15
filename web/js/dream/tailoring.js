import {mix,clamp,smooth,curve,TAU,tint,bind} from "./surface.js";
import {bow,rosette} from "./regalia.js";

const lace="#fffaff",shade="#c3bbdf",skin="#ffe0cc",sole="#161425",ink="#251e2c";
const milk=(p,u,x,z)=>tint(lace,shade,.21+.18*x+.04*z);
const palms=(p,t,x,z)=>tint("#ffe5d3","#ed936f",Math.min(.45,.14+.14*x+.07*(1-z)));
export function bodyRig(a,id,s){
  a.joint("root",null,[0,440,0]);a.joint("hips","root",[0,315,0]);
  a.joint("spine","hips",[0,s.waist+8,0]);a.joint("chest","spine",[0,s.waist-25,0]);
  a.joint("head","chest",[0,s.chin+3,0]);a.joint("skirt","hips",[0,s.waist,0]);
  a.joint("hem","skirt",[0,s.hem-30,0]);a.joint("ribbons","spine",[0,s.waist,-40]);
  const joints={};
  for(const d of [-1,1]){
    const book=s.book&&d===-1;
    const shoulder=[d*39,s.chin+24,1];
    const elbow=[d*60,s.chin+58*s.arm,book?25:-11];
    const wrist=book?[-68,s.chin+102,67]:[d*84,s.chin+92*s.arm,-22];
    const hand=book?[-52,wrist[1]-3,93]:[d*100,wrist[1]+10,-29];
    joints[d]={shoulder,elbow,wrist,hand,book};
    a.joint("upper"+d,"chest",shoulder);a.joint("fore"+d,"upper"+d,elbow);
    a.joint("hand"+d,"fore"+d,wrist);a.joint("thumb"+d,"hand"+d,hand);
    a.joint("thigh"+d,"hips",[d*26,313,0]);a.joint("shin"+d,"thigh"+d,[d*30,369,1]);
    a.joint("boot"+d,"shin"+d,[d*33,416,0]);
    a.joint("hairA"+d,"head",[d*71,s.chin-38,-52]);a.joint("hairB"+d,"hairA"+d,[d*89,s.chin+15,-79]);
    a.joint("hairC"+d,"hairB"+d,[d*111,s.chin+80,-85]);a.joint("hairD"+d,"hairC"+d,[d*112,s.chin+143,-89]);
  }
  return joints;
}
function boots(a,id,s,d){
  const b="boot"+d, sock="shin"+d,leg="thigh"+d, x=33*d;
  const shoe=s.shoe, ankle=id==="grok"||id==="gpt"?390:409, stocking=id==="grok"?"#8d6264":"#faf7fd";
  a.flow([[26*d,307,0,18,19],[27*d,337,2,20,17],[30*d,362,1,15.5,16],[30*d,376,0,15,15],[32*d,390,-1,14,16],[33*d,418,-1,12,13]],id==="grok"?stocking:palms,
    p=>bind(leg,sock,smooth(356,380,p[1])),{ink:1.1,sides:14,detail:2.9});
  const h=id==="doubao"?386:390;
  if(id!=="grok"){
    a.flow([[32*d,h-1,-1,14.2,14.8],[32*d,h,-1,16.2,16.8],[32*d,h+5,-1,15.6,17],[33*d,407,0,15.5,15.5],[33*d,418,0,13,15]],
      (p,u)=>tint(stocking,shade,clamp(.52-u*.94)),sock,{ink:.74,sides:16,detail:2.4});
  }
  // Shaped heel, rolled sole, toe cap and the cutout under the instep strap.
  const rows=[[ankle-3,13,10,14,x],[ankle,17,17,18,x],[416,19,22,20,x],[421,21,30,21,x],[426,21,33,21,x],[435,20,33,21,x],[438,17,29,17,x]];
  a.shell(rows,(p,t,u)=>tint(shoe,sole,.06+.12*Math.cos(t*2)+.38*smooth(.65,1,u)),b,{sides:22,shape:.78,ink:.98,gloss:.55});
  a.shell([[432,20,33,20,x],[434,21,34,21,x],[438,21,34,21,x],[439,18,32,19,x]],id==="gpt"?"#645887":sole,b,{sides:19,shape:.75,ink:.83});
  if(id==="grok"||id==="glm"||id==="gpt"){
    a.gem(x,409,20,11,12,3,id==="gpt"?lace:"#f1e7df",b,{ink:.39,sides:10,rows:8});
    for(let i=0;i<(id==="grok"?1:3);i++)for(let j of [-1,1]){
      a.flow([[x-7,404+i*6-j*2,22,1.3],[x,404+i*6,24,1.62],[x+7,404+i*6+j*2,22,1.3]],id==="gpt"?"#8c79ab":ink,b,{ink:.23,sides:6,detail:2});
    }
  } else {
    a.gem(x,420,28,11,5.8,3.7,id==="claude"?"#f3871e":lace,b,{ink:.55,sides:12,rows:7});
  }
  a.flow([[x-12,426,29,.08],[x-3,425,33,.88],[x+6,425,33,.09]],"#c2bbde",b,{ink:0,sides:6,detail:2});
}
function arm(a,id,s,d,j){
  const {shoulder,elbow,wrist,hand,book}=j;
  const up="upper"+d, fore="fore"+d, palm="hand"+d, thumb="thumb"+d;
  const white=id==="claude"||id==="glm"||id==="gpt", cuff=id==="grok"?s.cloth:lace;
  const map=(x,y,k)=>x.map((v,i)=>mix(v,y[i],k));
  const armPt=(u)=>u<1?map(shoulder,elbow,u):map(elbow,wrist,u-1);
  const body=(t,r,b=r)=>[...armPt(t),r,b];
  const sleeve=white?milk:(p,u,x,z)=>tint(s.cloth,ink,.16+.16*x+.12*Math.cos(9*x));
  a.flow([body(0,13),body(.5,14),body(.77,12),body(1,12.7),body(1.17,12.3),body(1.6,10.9),body(2,8.2)],palms,(p,t,x,z,c,i)=>bind(up,fore,smooth(2,4.1,i)),{ink:.94,sides:15,detail:3.6});
  a.flow([body(-.19,2),body(-.07,14),body(.25,21,23),body(.6,23,22),body(.82,21),body(.92,17),body(.96,13)],sleeve,up,
    {ink:1.1,sides:22,detail:2.7,warp:(p,u,x,z,m)=>p.map((v,i)=>v+(v-m[i])*.05*Math.sin(17*x+u*.3))});
  if(!["grok","doubao"].includes(id)){
    a.flow([body(.84,16),body(.87,18.1),body(.94,18.3),body(1.02,17.3),body(1.04,12.5)],milk,up,
      {ink:.53,sides:26,detail:2,warp:(p,u,x,z,m)=>p.map((v,i)=>v+(v-m[i])*.097*Math.sin(Math.atan2(x,z)*8))});
  }
  if(white){
    a.flow([body(1.04,13),body(1.18,15),body(1.66,22),body(1.82,25),body(1.9,23),body(1.93,13)],milk,fore,{ink:.94,sides:20,detail:2.2});
    a.flow([body(1.7,22),body(1.78,25),body(1.86,25),body(1.89,17)],s.trim,fore,{ink:.49,sides:17,detail:2.1});
  }
  if(id!=="doubao"){
    a.flow([body(1.68,10),body(1.71,13),body(1.78,14),body(1.93,14),body(1.98,11),body(2,8)],(p,u,x)=>tint(cuff,id==="grok"?sole:shade,.27+.22*x),fore,{ink:.76,sides:15,detail:2});
  }
  if(book){
    const [wx,wy,wz]=wrist;
    a.flow([[wx,wy,wz,8],[wx+1,wy,83,11],[wx+11,wy-2,94,10],[wx+17,wy-3,96,4]],palms,palm,{ink:.94});
    for(let i=0;i<3;i++)a.flow([[wx+9,wy+5-i*6,92,3.5],[wx+17,wy+3-i*6,94,3.7],[wx+26-i*2,wy-i*5,94,3],[wx+29-i*2,wy-i*5,93,.1]],palms,palm,{ink:.38,sides:9,detail:2});
    a.flow([[wx+4,wy-5,89,4],[wx+10,wy-13,91,4],[wx+12,wy-16,90,.4]],palms,thumb,{ink:.62});
  }else{
    const [wx,wy,wz]=wrist;
    const P=(i,j,k,w,h=w)=>[wx+i*d,wy+j,wz+k,w,h];
    // Resting hand: back of hand towards the audience. A naturally staggered
    // knuckle line with four tapered fingertips and a separately posed thumb.
    a.flow([P(-5,-4,2,6),P(0,0,0,8.4,7),P(7,5,-2,10,8),P(14,7,-4,10.2,7),P(19,8,-6,8,6),P(21,9,-7,4,4)],palms,palm,{sides:17,detail:2.7,ink:.94});
    for(let i=0;i<4;i++){
      const y=1+i*4.2,l=[28,30,28,24][i];
      const digit=a.joint("digit"+i+":"+d,palm,P(12,y,-3,1));
      const finger=(p,t,x,z,c,j)=>bind(palm,digit,smooth(0,1.1,j));
      a.flow([P(11,y,-3,3.3),P(18,y+1,-5,3.6),P(l-4,y+3,-8,3),P(l-1,y+4.5,-9,2.72),P(l+.4,y+5.2,-9.5,1.96),P(l+1,y+5.5,-9.7,.15)],palms,finger,{ink:(p,u)=>(i>1?.48:.61)*(1-smooth(.52,.76,u)),sides:11,detail:2.7});
    }
    a.flow([P(3,6,-1,4),P(6,12,-3,4.4),P(7,17,-5,3.7),P(9,20,-6,2.9),P(10,21.5,-6.6,2),P(10.4,22.1,-6.8,.2)],palms,thumb,{ink:(p,u)=>.72*(1-smooth(.61,.84,u)),sides:11,detail:2.5});
  }
}
function skirt(a,id,s){
  const hem=s.hem,waist=s.waist,hh=hem-waist;
  const fish=id==="deepseek", dragon=id==="gpt", black=id==="grok", short=id==="doubao";
  const width=fish?95:black?85:short?62:dragon?111:113, depth=fish?91:width*.88;
  const pleats=fish?14:short?9:12;
  const base=short?lace:s.cloth;
  const dress=(u,t,layer=0)=>{
    const g=(fish?.038:.045)*Math.pow(u,1.25)*Math.cos(t*pleats)+.006*Math.cos(2*t*pleats+.6);
    // Bell curve instead of a cone: flare strongly at the waist, round off
    // the last few centimetres at the binding, raise the OUTSIDE edges.
    const f=Math.sin(Math.min(1,u)*1.645)-.063*smooth(.87,1.04,u),f2=smooth(.05,1,u);
    const r=mix(32,width,f)*(1+g)+layer-(fish?7*Math.sin(Math.min(1,u)*Math.PI):0);
    const rz=mix(30,depth,f)*(1+g*.92)+layer;
    // The hem lifts at the rear. Keep the back path clear for the whale's peduncle.
    const ca=Math.cos(t),drop=fish?-6-7*(1-ca)-14*(1-ca*ca):8*ca-14*ca*ca-3;
    const y=waist+5+u*(hh-9)+f2*((fish?2.45:1.35)*Math.cos(t*pleats)+drop);
    return [r*Math.sin(t),y,rz*Math.cos(t)-3*f2];
  };
  const attach=(u)=>u<.35?bind("spine","skirt",smooth(0,.35,u)):bind("skirt","hem",smooth(.52,1,u));
  const textile=(t,u)=>{
    const stripe=Math.cos(t*pleats), fold=.125-.13*stripe+.045*Math.sin(t*pleats*2);
    const shadeColor=short||dragon?"#aa9dbb":"#0d1229";
    let c=tint(base,shadeColor,clamp(.12+fold+.25*(1-u)));
    if(id==="claude"||id==="glm"){
      const ut=Math.abs(t);
      if(ut<.22+u*.18||ut>.96&&ut<1.23)c=tint(s.light,s.trim,.07+fold*.58);
      if(id==="claude"&&ut>.38&&ut<.67)c=tint("#ec791e","#af3c12",fold*.9);
    }
    if(black&&u>.88&&u<.965)c=s.trim;
    return c;
  };
  a.grid(16,84,u=>v=>{
    const t=TAU*(v-.5),p=dress(u,t);
    a.vertex(p,textile(t,u),attach(u),1.15,.23,.87);
  });
  if(!short&&!black) {
    a.grid(9,168,v=>q=>{
      const t=TAU*(q-.5),f=Math.cos(t*24),r=.865+.18*v;
      const p=dress(r,t,2.2+4.2*Math.sin(v*Math.PI)+(1.55+v)*f);
      p[1]+=v*(1.6+1.6*f);
      const ribbon=id==="glm"?"#888bb0":lace;
      a.vertex(p,tint(ribbon,id==="glm"?"#3d3c54":shade,.29-.28*f+.13*v),attach(r),.48,.28,.86);
    });
    // Bound piping on the top edge of the flounce.
    const hemEdge=Array.from({length:92},(_,i)=>[...dress(.86,TAU*i/91,4),2.1,2.2]);
    a.flow(hemEdge,base,attach(.86),{ink:.66,sides:7,detail:1,guide:[0,1,0]});
    const under=Array.from({length:100},(_,i)=>[...dress(1.04,TAU*i/99,2+2*Math.cos(TAU*24*i/99)),1.57,1.55]);
    a.flow(under,shade,"hem",{ink:.63,sides:6,detail:1,guide:[0,1,0]});
  }
  if(fish) {
    const apron=(u,v,r=0)=>{
      const x=v*2-1, edge=Math.pow(Math.abs(x),3.7);
      const tY=.015+u*(.625-.098*edge);
      const t=x*(.94-.201*u+.105*Math.sin(u*Math.PI));
      const p=dress(tY,t,4.2+r);
      p[1]+=2.8*u*Math.cos(t);
      return {p,tY};
    };
    a.grid(15,34,u=>v=>{
      const {p,tY}=apron(u,v),f=.065+.12*Math.cos(v*25)+.12*Math.abs(v-.5);
      a.vertex(p,tint(lace,shade,clamp(f)),attach(tY),.54,.39,.68);
    },false);
    a.grid(5,52,u=>v=>{
      const {p,tY}=apron(1,v,1.5);
      const f=.5+.5*Math.cos(TAU*7*v);
      p[1]+=u*(9+4*f);p[2]+=u*(10+f*2);p[0]*=1+u*.15;
      a.vertex(p,tint(lace,shade,.29+.27*Math.cos(v*7*TAU+.9)),attach(tY),.57,.39,.77);
    },false);
    for(let d of [-1,1]){
      const edge=Array.from({length:15},(_,j)=>[...apron(j/14,(d+1)/2,1.8).p,1.9,1.8]);
      a.flow(edge,"#bbaed7",(p,u)=>attach(u*.5),{ink:.42,detail:1.1,sides:7});
    }
    const frill=Array.from({length:23},(_,i)=>[...apron(1,i/22,3.6).p,1.4,1.3]);
    a.flow(frill,"#b8add4",(p,u)=>attach(.655-.19*Math.pow(Math.abs(2*u-1),3.7)),{ink:.22,sides:7,detail:1.4});
    // Embroidered eight-point tide star, curved over the apron.
    const point=apron(.53,.77,5).p;
    for(let j=0;j<8;j++){
      const t=TAU*j/8,rad=j%2?6:8.8;
      const emblem=(l,r)=>[point[0]+Math.sin(t)*l,point[1]+Math.cos(t)*l,point[2]+(.81*Math.cos(t)-.3*Math.sin(t))*l,r];
      a.flow([emblem(2,.54),emblem(rad*.77,1.48),emblem(rad,.84)],"#454675","skirt",{ink:0,sides:6,detail:1.8});
    }
    a.gem(...point,1.1,1.1,1.1,"#c4bade","skirt",{ink:0,sides:8,rows:5});
    bow(a,0,waist+1,-48,1.54,lace,shade,"ribbons",-1);
    for(const d of [-1,1]){
      // The two tails of the bow follow the bell surface down to the seam.
      // The hem and ribbons must share weights to keep the gap when running.
      a.grid(18,14,u=>v=>{
        const r=u*(.91+.032*Math.abs(v-.5));
        const t=d*(Math.PI-(.042+.18*Math.sin(u*2.1)+v*(.28+.06*u)));
        const p=dress(r,t,6.4+1.8*Math.sin(v*10+u*.8));
        a.vertex(p,tint(lace,shade,.14+.1*Math.sin(v*9.4+u*.9)+.12*u),attach(r),.58,.32,.79);
      },false,d>0);
    }
  }
  if(dragon){
    for(const d of [-1,1]){
      for(const j of [0,1]){
        a.grid(9,26,u=>v=>{
          const t=d*(.16+v*1.87+u*.33),h=u*(.54+j*.24)+.05;
          const p=dress(h,t,7-j*3);
          p[1]+=5*Math.cos(v*8*Math.PI)*u;
          a.vertex(p,tint(lace,"#c4b5df",clamp(.09+.18*Math.sin(v*21)+u*.16)),attach(h),.33,.4,.8);
        },false,d<0);
      }
      rosette(a,d*26,waist+8,39,10,lace,"#b7a0d6","spine",7);
    }
  }
}
function bookProp(a,id,s){
  const pos=[-60,s.chin+80,73],mark=id==="glm"?"#ede8ee":"#fe732a",colour=id==="glm"?"#322d3f":"#593028";
  const b="fore-1";
  const p=(x,y,z)=>[pos[0]+.963*x+.27*y,pos[1]-.27*x+.963*y,pos[2]+z];
  const layer=(ex,ey,ez,h,c)=>{
    const y=pos[1];
    a.shell([[y-ey,ex-.4,ez+h,ez-h],[y-ey+.2,ex,ez+h,ez-h],[y+ey-.2,ex,ez+h,ez-h],[y+ey,ex-.4,ez+h,ez-h]],
       c,b,{shape:.14,sides:16,detail:1,ink:.38,warp:([x,cy,z])=>p(x,cy-y,z)});
  };
  layer(29,39,2,-6,colour);layer(27,37,5,.1,"#fff0d3");layer(29,39,1.2,6,colour);
  for(const x of [-24,24])a.flow([[...p(x,-35,7.45),.65],[...p(x,35,7.45),.65]],mark,b,{sides:6,ink:0});
  for(const y of [-34,34])a.flow([[...p(-24,y,7.45),.65],[...p(24,y,7.45),.65]],mark,b,{sides:6,ink:0});
  if(id==="glm"){
    a.flow([[...p(-9,-10,8),1.9],[...p(8,-10,8),2],[...p(-8,9,8),1.9],[...p(9,9,8),1.9]],mark,b,{sides:8,ink:.18,detail:3});
  }else for(let i=0;i<10;i++){
    const t=TAU*i/10;
    a.flow([[...p(0,0,8),2],[...p(12*Math.cos(t),12*Math.sin(t),8),1.2]],mark,b,{sides:6,ink:0,detail:2});
  }
}
export function costume(a,id,s,joints){
  a.mark("body");
  a.flow([[0,s.chin-15,1,15],[0,s.chin+1,0,14],[0,s.chin+14,0,13],[0,s.chin+24,0,18]],skin,
    p=>bind("head","chest",smooth(s.chin-4,s.chin+10,p[1])),{sides:18,ink:.57});
  const fish=id==="deepseek", uniform=id==="grok"||id==="doubao",pale=id==="gpt";
  const top=s.chin+12,bottom=s.waist-6;
  const rows=[[top-4,12,16,13],[top,26,21,21],[top+9,39,28,26],[mix(top,bottom,.46),43,35,32],[mix(top,bottom,.70),39,33,30],[bottom,33,29,28],[s.waist+10,31,29,29]];
  const rig=p=>bind("chest","spine",smooth(top+10,bottom,p[1]));
  a.shell(rows,(p,t,u)=>tint(pale||id==="claude"?s.light:s.cloth,pale||id==="claude"?shade:sole,.08+.13*Math.cos(6*t)),rig,{sides:29,gloss:.27,ink:.83});
  if(!uniform){
    a.shell(rows.slice(1),(p,t)=>tint(lace,shade,.13+.11*Math.cos(t*11)),rig,{start:-.87,end:.87,closed:false,ink:.48,gloss:.38,warp:([x,y,z],t)=>[x*1.02,y,z+1.3+.6*Math.cos(t*11)]});
    for(const d of [-1,1]){
      a.flow([[d*15,top+1,17,2],[d*28,top+1,26,8,4],[d*36,top+5,24,6,5],[d*40,top+16,26,8,5],[d*33,top+33,25,6,4],[d*31,top+39,23,.13,.14]],
        milk,"chest",{sides:12,ink:.67,warp:(p,u,x,z,m)=>p.map((v,i)=>v+(v-m[i])*.13*Math.sin(u*29))});
    }
    bow(a,0,top+12,37,fish?1.01:.9,"#322e3a","#14131f","chest");
    if(id==="claude")rosette(a,0,top+8,45,13,"#e87429","#ad3c0c","chest",10);
  }else{
    for(let i=0;i<3;i++){
      const cy=mix(top+16,bottom-7,i*.5);
      a.gem(0,cy,34,2.7,2.9,2.6,"#eee7dd",rig,{ink:.41,gloss:.7,rows:6,sides:9});
    }
    if(id==="grok")bow(a,0,top+5,29,.55,lace,"#b9998e","chest");
  }
  a.mark("skirts");skirt(a,id,s);
  a.shell([[s.waist-8,31,30,32],[s.waist-7,36,33,34],[s.waist,36,34,34],[s.waist+7,37,35,34],[s.waist+8,35,34,33]],
    (p,t,u)=>tint(fish||pale?lace:ink,fish||pale?shade:sole,Math.abs(u-.5)*1.3),"spine",{ink:.56,sides:30,gloss:.36});
  if(!fish&&!pale) {
    a.flow([[-9,s.waist-6,36,1.6],[9,s.waist-6,36,1.6],[9,s.waist+6,36,1.6],[-9,s.waist+6,36,1.6],[-9,s.waist-6,36,1.6]],s.light,"spine",{ink:.45,detail:2.3,sides:8,gloss:.74});
  }
  a.mark("limbs");
  for(const d of [-1,1]){
    arm(a,id,s,d,joints[d]);boots(a,id,s,d);
  }
  if(s.book)bookProp(a,id,s);
}
