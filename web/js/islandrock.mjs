// One hand-sculpted rock under the grass. A broken shoulder and off-centre
// outcrop avoid a symmetric bowl; these contours are evaluated once per rebuild.
const OUTLINE=[[-1,.03],[-.95,.10],[-.90,.18],[-.84,.31],[-.77,.33],[-.73,.50],[-.60,.50],[-.55,.45],[-.51,.67],[-.41,.70],[-.35,.88],[-.27,.96],[-.18,1],[-.12,.96],[-.07,.88],[.06,.88],[.11,.75],[.21,.73],[.29,.58],[.38,.69],[.47,.65],[.52,.45],[.66,.46],[.73,.32],[.82,.29],[.89,.14],[1,.03]];
const SEAMS=[-.67,-.31,.15,.49,.70];
// Broad, coherent faces: lit ochre, muted middle faces and dark brown fractures.
// These layered earth colours are warmer than a generic grey rock.
const FACES=[
  ["#997040","#815532","#765036"],
  ["#b07b47","#99653a","#7b4d30"],
  ["#a36a39","#8f5c36","#6f492e"],
  ["#8c603b","#754d32","#60412a"],
  ["#a77545","#90633b","#795132"],
  ["#805431","#6e4a2e","#624128"],
];
export function islandRockDepth(x,depth) {
  let i=1;while(i<OUTLINE.length-1&&x>OUTLINE[i][0])i++;
  const [a,ha]=OUTLINE[i-1],[b,hb]=OUTLINE[i];
  return Math.max(1,Math.round(depth*(ha+(hb-ha)*Math.max(0,Math.min(1,(x-a)/(b-a))))));
}
export function islandRockColor(x,y,h) {
  if(y<=1)return "#70492c";
  const t=y/h;
  // The fault lines jog along the depth of the rock rather than straight
  // horizontal strata; planes slope down and toward the offset outcrop.
  const u=(x+.14)/(1-.22*t)-.14+(t>.56?.035:0)*(x<0?-1:1);
  let plane=0;while(plane<SEAMS.length&&u>SEAMS[plane])plane++;
  const faces=FACES[plane];
  const shelf=[.48,.62,.75,.50,.62,.45][plane];
  const fracture=t>.28&&t<.83&&plane>0&&Math.abs(u-SEAMS[plane-1])<.023;
  if(fracture)return "#624128";
  return faces[t>.88?2:t>shelf?1:0];
}
