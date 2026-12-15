import {Atelier,TAU,clamp,mix,smooth} from "./surface.js";
import {face,styles} from "./portrait.js";
import {coiffure} from "./hair.js";
import {headdress,caudal} from "./regalia.js";
import {bodyRig,costume} from "./tailoring.js";

export const characterIds=Object.freeze(Object.keys(styles));
export function createCharacter(T,id,{detail=1}={}){
  const s=styles[id];
  if(!s)throw Error("Unknown Dream hero: "+id);
  const a=new Atelier(T,detail), joints=bodyRig(a,id,s);
  face(a,id,s);
  costume(a,id,s,joints);
  coiffure(a,id,s);
  headdress(a,id);
  caudal(a,id);
  if(id==="deepseek")a.offset("head",3,0,-15);
  const actor=a.make(id);
  actor.id=id;
  actor.armSolve=makeReach(T,actor);
  actor.pose=(time=0,o={})=>animate(actor,time,o);
  return actor;
}
// Analytic two-link reach in chest space. The elbow pole leads out and down.
function makeReach(T,actor){
  const v=()=>new T.Vector3(),q=()=>new T.Quaternion();
  const A=v(),B=v(),U=v(),P=v(),D=v(),H=v(),qa=q(),qb=q(),qc=q(),tmp=q();
  return function(d,alpha,wrist,palm,pole){
    if(alpha<.0001)return;
    const upper=actor.bones["upper"+d], fore=actor.bones["fore"+d], hand=actor.bones["hand"+d];
    const L=fore.position.length(),R=hand.position.length();
    U.set(d*wrist[0],wrist[1],wrist[2]);
    const r=clamp(U.length(),Math.abs(L-R)+.01,L+R-.02);U.normalize();
    P.set(d*pole[0],pole[1],pole[2]);
    P.addScaledVector(U,-U.dot(P)).normalize();
    const foot=(r*r+L*L-R*R)/(2*r);
    A.copy(U).multiplyScalar(foot).addScaledVector(P,Math.sqrt(Math.max(0,L*L-foot*foot)));
    B.copy(U).multiplyScalar(r).sub(A);
    qa.setFromUnitVectors(D.copy(fore.position).normalize(),A.normalize());
    qb.setFromUnitVectors(D.copy(hand.position).normalize(),B.normalize());
    qc.setFromUnitVectors(D.set(d*16,-10,-7).normalize(),H.set(d*palm[0],palm[1],palm[2]).normalize());
    upper.quaternion.slerp(qa,alpha);
    fore.quaternion.slerp(tmp.copy(qa).invert().multiply(qb),alpha);
    hand.quaternion.slerp(tmp.copy(qb).invert().multiply(qc),alpha);
  };
}
const pulse=(t,start,top,end)=>smooth(start,top,t)*(1-smooth(top,end,t));
function animate(actor,time,options){
  const {movement=0,phase=time*9.7,clip="idle",age=0,look=0,still=false}=options;
  actor.reset();
  if(still)return;
  const {bones:b,id}=actor;
  const run=clamp(movement), calm=1-run;
  const lift=Math.sin(time*2.2),sway=Math.sin(time*1.51);
  const wave=clip==="wave"?smooth(0,.32,age)*(1-smooth(1.02,1.49,age)):0;
  const joy=clip==="joy"?pulse(age,0,.35,1.17):0;
  const cast=clip==="cast"?pulse(age,.02,.41,1.04):0;
  const hop=clip==="joy"?Math.pow(Math.max(0,Math.sin((age-.17)*Math.PI/.56)),1.25)*pulse(age,.09,.38,.92):0;
  const crouch=clip==="joy"?pulse(age,.01,.11,.22)+.72*pulse(age,.71,.8,.98):0;
  const gaitLift=run*(-6.6-2.6*Math.cos(phase*2)),waveSway=wave*Math.sin(age*17);
  b.root.position.y+=27*hop;
  b.hips.position.y+=gaitLift-7*crouch;
  b.hips.rotation.y=run*.046*Math.sin(phase);
  b.spine.position.y+=1.25*lift*calm;
  b.spine.rotation.set(.01*lift+.12*run+.055*crouch,-.031*sway-.078*run*Math.sin(phase)+.1*cast,.014*sway-.039*wave+.014*run*Math.sin(phase));
  b.chest.rotation.set(.012*Math.sin(time*2.25+.7)-.035*joy, .016*lift-.13*cast,-.024*cast);
  b.head.rotation.set(.019*Math.sin(time*2.2-.3)-.075*run+.042*wave-.082*hop,
    .052*Math.sin(time*1.2)+.16*look+.08*cast, .025*Math.sin(time*1.4+.78)+.058*wave-.04*joy);
  const t=time%5.76;
  const blink=options.blink??Math.max(pulse(t,2.0,2.068,2.166),pulse(t,5.14,5.21,5.31),.66*pulse(t,5.37,5.43,5.50),joy*.98);
  const glance=calm*(.67*Math.sin(.85*time)+.82*Math.sin(1.5*time)*smooth(.2,.9,Math.sin(time*.9)))+1.65*look;
  const book=styles[id].book;
  for(const d of [-1,1]){
    const side=d>0?1:0, held=book&&d===-1;
    const eye=b["eye"+d],iris=b["iris"+d];
    eye.scale.y=1-.961*blink;
    eye.position.z+=blink*1.5;
    iris.position.x+=glance;
    iris.position.z-=glance*d*.37;
    const swing=d*Math.sin(phase)*run;
    const upper=b["upper"+d],fore=b["fore"+d],hand=b["hand"+d];
    upper.rotation.set(-.024*lift+.48*swing-.19*run,-d*.034*sway,d*(.028*lift+.024+.04*run));
    fore.rotation.set(-.035*lift-.54*run,d*.024*sway,d*.022*sway);
    hand.rotation.set(-.05*Math.sin(time*1.75+.5)+.07*run,0,d*(.037*sway+.035*swing));
    if(held){
      upper.rotation.set(-.015*lift,-.04*cast,.022*sway);
      fore.rotation.set(.01*lift,-.016*sway,-.01*sway);
      hand.rotation.set(0,0,0);
    }else{
      if(side&&wave>0)actor.armSolve(d,wave,[59+3*waveSway,1+2*waveSway,56],[.38+.48*waveSway,.88,.46],[.24,-1,-.35]);
      if(joy>0)actor.armSolve(d,joy,[74,7+5*hop,37],[1,.19+.23*hop,.25],[.23,-1,-.25]);
      if(cast>0)actor.armSolve(d,cast,[18,-28,70],[-.12,.2,1],[.76,-.59,-.31]);
    }
    b["thumb"+d].rotation.x=-.03*lift+.08*wave*side;
    const lane=phase+(d===1?0:Math.PI);
    // Two-link sagittal IK. During stance the boot counter-rotates the thigh
    // and shin; during swing it clears the floor and points into the step.
    const air=Math.pow(Math.max(0,Math.cos(lane)),1.64), nz=22*Math.sin(lane)*run;
    const ny=103+gaitLift-run*air*17-6.1*hop-7*crouch;
    const len=Math.min(103,Math.hypot(ny,nz));
    const knee=Math.acos(clamp((len*len-56*56-47*47)/(2*56*47),-1,1));
    const thigh=-Math.atan2(nz,ny)-Math.atan2(47*Math.sin(knee),56+47*Math.cos(knee));
    b["thigh"+d].rotation.x=thigh;
    b["shin"+d].rotation.x=knee;
    b["boot"+d].rotation.x=-thigh-knee+.14*air*run+.3*hop;
    const r=b["fin"+d];
    if(r)r.rotation.z=d*(.034*Math.sin(2.6*time+d*.3)+.17*wave+.23*joy);
    const w=b["wing"+d];
    if(w){w.rotation.y=d*(.11*Math.sin(2.7*time+.5)+.21*cast+.18*hop);w.rotation.z=d*.046*lift;}
    let i=0;
    for(const segment of ["A","B","C","D"]){
      const h=b["hair"+segment+d], drag=time*2.05-i*.52, n=i+1;
      h.rotation.x=.017*Math.sin(drag)+run*(.029+.023*Math.sin(phase*2-.51*i))-.029*hop;
      h.rotation.y=d*.012*Math.cos(drag-.6);
      h.rotation.z=d*(.018*Math.sin(drag+.21*d)+.018*run*Math.sin(phase-.58*i)-.03*cast+.013*n*joy);
      i++;
    }
  }
  if(b.ahoge)b.ahoge.rotation.z=.066*Math.sin(2.6*time)-.14*wave+.1*run*Math.cos(2*phase);
  b.skirt.rotation.set(.015*lift+.055*run,-.026*sway+.06*swingAt(phase,run),-.016*sway-.026*wave+.013*joy);
  b.hem.rotation.set(.021*Math.sin(2.45*time-.7)+.035*run*Math.sin(phase*2-.45),-.024*sway,.029*run*Math.sin(phase-.36));
  b.hem.scale.set(1+.02*run+.025*joy,1,1+.035*run+.042*joy);
  b.ribbons.rotation.x=.045*lift+.06*run;
  // A travelling wave, almost pinned at the root, with progressively longer
  // lag and larger curvature at the flukes. No global hinge at the waist.
  for(let i=0;i<9;i++){
    const b1=b["tail"+i];if(!b1)break;
    const f=i/8,lag=time*(1.93+run*.45)-1.82*f;
    b1.rotation.y=(.004+.026*f)*Math.sin(lag+.21)+.009*f*run*Math.cos(phase-2.3*f);
    b1.rotation.x=(.003+.017*f)*Math.sin(lag+1.3)+.012*run+.025*joy+.017*cast;
    b1.rotation.z=.021*f*Math.cos(lag-.3)+.016*f*run*Math.sin(phase-2.4*f);
  }
}
const swingAt=(phase,run)=>Math.sin(phase-.21)*run;
