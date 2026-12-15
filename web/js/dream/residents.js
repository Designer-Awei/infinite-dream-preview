// Sculpted from the game's home/quest, steward and trader sheets. These
// are residents, not recoloured roster entries and not billboard sprites.
import {Atelier,tint} from "./surface.js";
import {face,styles} from "./portrait.js";
import {coiffure} from "./hair.js";
import {bow} from "./regalia.js";
import {bodyRig,costume} from "./tailoring.js";
import {finishActor} from "./model.js";

function guildGirl(a){
  const navy="#262143",brass="#f3be61",parchment="#fff1bd",bag="#845031";
  for(const d of [-1,1]){
    bow(a,d*88,83,-22,1.05,navy,"#141122","head");
    a.gem(d*85,86,-8,7,7,5,brass,"head",{gloss:.58});
    a.flow([[0,211,23,6],[d*20,215,26,10],[d*30,223,23,6],[d*9,242,37,.4]],"#fffcf3","chest",{ink:1});
  }
  a.flow([[-40,226,24,4,2],[-22,242,39,6,3],[13,277,39,6,3],[47,302,45,6,3]],bag,"chest",{ink:.74});
  a.gem(45,311,49,26,25,14,bag,"skirt",{ink:1.35,gloss:.2});
  a.gem(45,300,60,24,10,4,"#ae7650","skirt",{ink:1.2});
  a.gem(45,309,64,6,6,3,brass,"skirt",{ink:1});
  // Long unfurled commission sheet and two rolled edges at the left wrist.
  const arm="hand-1",wrist=303;
  a.grid(10,12,u=>v=>{
    const t=(v-.5)*2;
    a.vertex([-116+t*29,wrist+u*65,3+6*Math.sin(u*4)+t*2],tint(parchment,"#f6c576",.13+.09*t),arm,1.2,.05,.82);
  },false);
  for(const y of [wrist,wrist+65])a.flow([[-151,y,3,2],[-147,y,3,6],[-86,y,3,6],[-80,y,3,2]],"#edc678",arm,{ink:1.1});
  for(let n=0;n<4;n++){
    const y=wrist+15+n*7;
    a.flow([[-135,y,11,.8],[-122,y,12,1.2],[-102-(n%2)*9,y,12,.7]],"#966448",arm,{ink:0,sides:6});
  }
  a.gem(-102,wrist+50,10,6,6,2,"#c03c38",arm,{ink:.5});
}
function keeper(a){
  for(const d of [-1,1]){
    const fur="#633324";
    a.flow([[d*60,54,-5,28,17],[d*65,24,0,24,14],[d*78,7,7,14,9],[d*83,-9,9,.12,.12]],fur,"head",{ink:1.5});
    a.flow([[d*61,43,10,12,4],[d*67,25,14,14,5],[d*80,-.1,16,.08,.08]],"#f3b58e","head",{ink:.65});
    a.flow([[d*20,202,19,4],[d*24,217,27,10],[d*31,253,28,7],[d*28,278,25,5]],"#486543","chest",{ink:.66});
  }
  a.shell([[221,14,28,16],[238,32,39,23],[272,35,38,25],[302,42,52,30],[320,50,58,30]],"#456f38","spine",{start:-.75,end:.75,closed:false,sides:16,ink:1});
  for(const y of [239,262])a.gem(0,y,40,3.8,3.8,2,"#e5bd66","spine",{ink:.55});
  a.flow([[-125,255,-16,12],[-119,258,-16,16],[-88,298,-24,15],[-71,318,-25,15],[-66,324,-26,12]],"#35698c","hand-1",{ink:1.04});
  a.flow([[-103,281,-21,16],[-96,289,-22,16]],"#dbc39a","hand-1",{ink:.72});
}
export function resident(T,role,detail=.45){
  const guild=role==="quest",merchant=role==="trader";
  const id=guild?"grok":"doubao";
  const s={...styles[id],cloth:guild?"#252248":merchant?"#653f79":"#4d7b43",shoe:"#3c2c31",
    trim:guild?"#e0a751":"#b4a285",light:"#ffefca",
    ...(guild?{hair:["#d44b79","#ff7b9f","#fc789d","#ed5b83","#d43d71"],shadow:"#862153",
      iris:["#4b1834","#81354b","#c85371","#ffb670"]}:merchant?{hair:["#585264","#968999","#a39aac","#afa5b6","#e5dce7"],shadow:"#453e50"}:{})};
  const a=new Atelier(T,detail), joints=bodyRig(a,id,s);
  face(a,id,s);costume(a,id,s,joints);coiffure(a,id,s);
  if(guild)guildGirl(a);
  else if(!merchant)keeper(a);
  else{
    a.gem(0,48,0,118,35,107,"#4b315c","head",{ink:1.3});
    a.gem(0,22,0,71,43,67,"#472f5e","head",{ink:1.2});
    bow(a,47,44,84,.91,"#eed871","#af8424","head");
  }
  const actor=finishActor(T,a,id);
  actor.root.name="Resident."+role;
  return actor;
}
