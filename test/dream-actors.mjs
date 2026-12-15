// No browser/GL context needed. Exercise the shipped compiler, bind matrices and IK.
import assert from "node:assert/strict";
import * as T from "../web/vendor/three.module.min.js";
import {createCharacter,characterIds} from "../web/js/dream/model.js";

const mean=xs=>xs.reduce((a,b)=>a+b,0)/xs.length;
function correlation(xs,ys){
  const mx=mean(xs),my=mean(ys);
  let xx=0, yy=0, xy=0;
  for(let i=0;i<xs.length;i++){
    const x=xs[i]-mx,y=ys[i]-my;
    xx+=x*x;yy+=y*y;xy+=x*y;
  }
  return xy/Math.sqrt(xx*yy);
}

let freeHands=0;
for(const id of characterIds){
  const actor=createCharacter(T,id);
  const {root,skin,bones,skeleton}=actor;
  assert(skin.isSkinnedMesh && skin.skeleton===skeleton);
  const g=skin.geometry,attrs=g.attributes;
  for(const [key,attribute] of Object.entries(attrs)){
    assert.equal(attribute.count,attrs.position.count,key);
    assert(attribute.array.every(Number.isFinite),id+" invalid "+key);
  }
  assert(g.index.array.every(i=>i<attrs.position.count));
  const w=attrs.skinWeight.array, j=attrs.skinIndex.array;
  let blended=0;
  for(let i=0;i<w.length;i+=4){
    let sum=0, influences=0;
    for(let n=i;n<i+4;n++){
      assert(j[n]<skeleton.bones.length && w[n]>=0);
      influences+=w[n]>0;sum+=w[n];
    }
    assert(Math.abs(sum-1)<1e-6);
    blended+=influences>1;
  }
  assert(blended>0,id+" rigid connection without skin");
  function pose(t,o){
    actor.pose(t,o);
    root.updateMatrixWorld(true);skeleton.update();
    assert(skeleton.boneMatrices.every(Number.isFinite),id+" invalid pose");
  }
  const z=name=>bones[name].matrixWorld.elements[14];
  const cycle=Array.from({length:120},(_,i)=>{
    const phase=i*Math.PI/60;
    pose(phase/9.7,{phase,movement:1});
    return Object.fromEntries([-1,1].map(d=>[d,[z("boot"+d),z("hand"+d)]]));
  });
  for(const d of [-1,1]){
    if((id==="glm"||id==="claude")&&d===-1)continue; // Held book.
    freeHands++;
    const boot=cycle.map(f=>f[d][0]), hand=cycle.map(f=>f[d][1]);
    assert(correlation(boot,hand)<-.75,id+" arm must oppose same-side foot");
    assert(d*(boot[30]-boot[90])>20 && d*(hand[30]-hand[90])< -10,id+" insufficient stride");
  }
  for(const clip of ["wave","joy","cast"]){
    for(let frame=0;frame<45;frame++)pose(frame/30,{age:frame/30,clip});
  }
  pose(.35,{age:.35,clip:"wave"});
  assert(z("hand1")>35,id+" greeting hand should come forward");
  console.log(id,attrs.position.count+" vertices,",blended+" blended,",skeleton.bones.length+" bones");
  actor.dispose();
}
assert.equal(characterIds.length,6);
assert.equal(freeHands,10);
console.log("PASS: all playable actors skinned; 120 gait samples per actor; 10 free arms opposed.");
