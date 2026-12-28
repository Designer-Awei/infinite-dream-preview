// Static terrain is baked into a room or a world chunk. All detail is anchored in map
// coordinates, including the one-cell apron needed to continue curves across chunks.
import { T } from "./data.js";
import { rng, TAU } from "./util.js";

export const F = 0, WALL = 1, WATER = 2, BUSH = 3, CRATE = 4, BARREL = 5;

function oval(g, x, y, rx, ry, color, angle = 0) {
  g.fillStyle = color;
  g.beginPath();
  g.ellipse(x, y, rx, ry, angle, 0, TAU);
  g.fill();
}
function polygon(g, points, color) {
  g.fillStyle = color;
  g.beginPath();
  for (const [x,y] of points) g.lineTo(x,y);
  g.closePath();
  g.fill();
}

// Trace only exposed edges clockwise. At a diagonal contact take the right turn,
// keeping the two pools separate. Holes wind the other way automatically.
function outline(cells, width, radius) {
  const edges = new Map(), step = [1, width, -1, -width];
  for (const i of cells) {
    if (!cells.has(i-width)) edges.set(i*4, i+1);
    if (!cells.has(i+1)) edges.set((i+1)*4+1, i+1+width);
    if (!cells.has(i+width)) edges.set((i+1+width)*4+2, i+width);
    if (!cells.has(i-1)) edges.set((i+width)*4+3, i);
  }
  const path = new Path2D();
  const X = i => i%width*T, Y = i => Math.floor(i/width)*T;
  for (const start of edges.keys()) {
    let key = start, i = start >> 2, j = edges.get(start);
    path.moveTo((X(i)+X(j))/2, (Y(i)+Y(j))/2);
    do {
      const dir = key & 3;
      edges.delete(key);
      i = j;
      const right = i*4+((dir+1)&3), straight = i*4+dir;
      key = right===start || edges.has(right) ? right :
        straight===start || edges.has(straight) ? straight : i*4+((dir+3)&3);
      j = i + step[key & 3];
      path.arcTo(X(i),Y(i),(X(i)+X(j))/2,(Y(i)+Y(j))/2,radius);
      path.lineTo((X(i)+X(j))/2,(Y(i)+Y(j))/2);
    } while (key!==start);
    path.closePath();
  }
  return path;
}

function stroke(g, path, width, color) {
  g.lineWidth = width;
  g.strokeStyle = color;
  g.stroke(path);
}

// Broad broken patches replace the repeating grid. Keep the contrast below pickups.
export function paintLand(g, m, themeAt, x0, y0, w, h) {
  g.save();
  g.translate(-x0*T, -y0*T);
  for (let y=y0; y<y0+h; y++) for (let x=x0; x<x0+w; x++) {
    g.fillStyle = themeAt(y*m.W+x).g1;
    g.fillRect(x*T,y*T,T,T);
  }
  for (let y=Math.floor(y0/4)-1; y<=Math.ceil((y0+h)/4); y++)
    for (let x=Math.floor(x0/4)-1; x<=Math.ceil((x0+w)/4); x++) {
      const r=rng(m.seed ^ (x*90187+y*17239)), X=(x*4+2)*T, Y=(y*4+2)*T;
      const pts=[];
      for (let j=0; j<12; j++) {
        const a=j*TAU/12;
        pts.push([X+Math.cos(a)*r.range(45,105),Y+Math.sin(a)*r.range(30,73)]);
      }
      polygon(g,pts,r.chance(.5) ? "#1027460b" : "#fff4ad0d");
      if (r.chance(.58)) {
        g.beginPath();
        const k=r.int(0,9);
        for (let j=k;j<k+3;j++) g.lineTo(...pts[j]);
        g.strokeStyle="#1428410c"; g.lineWidth=2; g.stroke();
      }
    }
  g.restore();
}

function sprig(g,x,y,th,r) {
  oval(g,x+1,y+1,6,2,"#14273630");
  for (const sign of [-1,1]) {
    const h=r.range(3,7), dx=sign*r.range(3,6);
    g.beginPath(); g.moveTo(x,y);
    g.quadraticCurveTo(x+dx,y,x+dx,y-h);
    g.fillStyle=th.bushLo; g.fill();
    g.beginPath(); g.moveTo(x+dx,y-h);
    g.quadraticCurveTo(x,y-h,x,y);
    g.fillStyle=th.grass[3]; g.fill();
  }
}

function scatter(g,x,y,th,r) {
  const k=r();
  if (k<.4) {
    sprig(g,x,y,th,r);
    if (k<.11) {
      const flower=r.pick(th.flowers || ["#fff2bd","#ffd65c","#ff9477"]);
      for(let j=0;j<5;j++) oval(g,x+2*Math.cos(j*TAU/5),y-5+2*Math.sin(j*TAU/5),1.45,1.45,flower);
      oval(g,x,y-5,1.1,1.1,"#e8913e");
    }
  } else if (k<.65) {
    oval(g,x+1,y+1,6,2.5,"#17293630");
    polygon(g,[[x-5,y],[x-2,y-4],[x+3,y-3],[x+5,y],[x,y+2]],th.gLo);
    polygon(g,[[x-5,y],[x-2,y-4],[x+3,y-3],[x,y-1]],th.gHi);
    oval(g,x+7,y-2,1.7,1,th.gLo);
  } else {
    for(let i=0;i<3;i++) oval(g,x+5*i-5,y+r.int(-2,3),r.range(1.2,3.6),1.15,i===1?th.gHi:th.gLo,-.3);
  }
}

function pond(g,path,th) {
  // Shore lip, cut bank, bright shallows and a cool shadow under the north rim.
  g.save();
  g.lineJoin="round";
  stroke(g,path,10,"#14253c1c");
  stroke(g,path,6,th.rim);
  g.fillStyle=th.water; g.fill(path);
  g.clip(path);
  stroke(g,path,15,"#ffffff19");
  stroke(g,path,8,th.waterHi);
  g.translate(0,3);
  stroke(g,path,6,th.waterLo);
  g.translate(0,-3);
  stroke(g,path,3,"#172f4a70");
  g.restore();
}

function scar(g,x,y,r) {
  for(let k=0;k<4;k++){
    const X=x+r.int(-11,11), Y=y+r.int(-10,11);
    oval(g,X,Y,r.range(4,9),r.range(2,5),"#39253237",r.range(-.5,.5));
    for(let j=0;j<3;j++){
      const h=r.int(2,6), lean=r.range(-3,3), a=X+j*3-3, b=Y+r.int(-2,2);
      polygon(g,[[a-1.4,b],[a+lean-1,b-h],[a+lean+1,b-h],[a+1.4,b]],"#423039");
      oval(g,a+lean,b-h,1,.7,r.chance(.16)?"#ffac48":"#ab8663");
      oval(g,a+2,b+1,1.4,.8,"#231f2c70");
    }
  }
}

export function paintDetails(g,m,themeAt,x0,y0,w,h,waterTheme) {
  const stride=m.W+1, pools=new Set(), bogs=new Map(), roads=new Map(), shadows=new Set(), beds=new Set();
  const startY=Math.max(0,y0-1), endY=Math.min(m.H,y0+h+1);
  const startX=Math.max(0,x0-1), endX=Math.min(m.W,x0+w+1);
  g.save();
  g.translate(-x0*T,-y0*T);
  for(let y=startY;y<endY;y++) for(let x=startX;x<endX;x++){
    const i=y*m.W+x, id=y*stride+x, t=m.t[i];
    if (t===WATER) { pools.add(id); continue; }
    if (m.road?.[i]===1) {
      const th=themeAt(i);
      if (!roads.has(th.dirt)) roads.set(th.dirt,new Set());
      roads.get(th.dirt).add(id);
    }
    if (m.mud[i]) {
      const th=themeAt(i);
      if (!bogs.has(th)) bogs.set(th,new Set());
      bogs.get(th).add(id);
    }
    if (t===BUSH) beds.add(id);
    if (t===WALL) shadows.add(id);
    if (t===F && !m.mud[i] && !m.road?.[i]) {
      const r=rng(m.seed ^ (i*7919+357));
      if (r.chance(.145)) scatter(g,x*T+r.int(8,24),y*T+r.int(9,25),themeAt(i),r);
    }
  }
  for (const [color,cells] of roads) {
    const path=outline(cells,stride,12);
    stroke(g,path,7,"#55371b14");
    g.fillStyle=color; g.fill(path);
    stroke(g,path,2,"#653f2126");
    for (const id of cells) {
      const x=id%stride*T, y=Math.floor(id/stride)*T, r=rng(id*71);
      for(let j=0;j<3;j++) oval(g,x+r.int(6,26),y+r.int(6,26),r.range(1.3,3),1.2,j?"#703c1926":"#ffe5a05e",-.25);
    }
  }
  for (const [th,cells] of bogs) {
    const path=outline(cells,stride,12);
    stroke(g,path,5,"#13223426");
    g.fillStyle=th.mud; g.fill(path);
    stroke(g,path,2,th.mudHi);
    for (const id of cells) {
      const x=id%stride*T, y=Math.floor(id/stride)*T, r=rng(id*17);
      for(let j=0;j<3;j++) oval(g,x+r.int(7,25),y+r.int(7,25),r.range(1,4),1.2,j===0?th.mudHi:"#230d291f",-.15);
    }
  }
  if (pools.size) {
    pond(g,outline(pools,stride,12),waterTheme);
    for (const id of pools) {
      const x=id%stride*T, y=Math.floor(id/stride)*T, r=rng(id*619);
      if (r.chance(.28)) oval(g,x+r.int(11,21),y+r.int(9,23),r.range(5,11),r.range(1.4,3.6),"#fafbff14",-.12);
      if (r.chance(.09) && waterTheme.water!=="#5a1a08" && !pools.has(id-stride)) {
        oval(g,x+13,y+15,7,4,"#0d496366");
        oval(g,x+13,y+13,6,3.5,"#41b986");
        oval(g,x+12,y+12,5,2,"#8bd76a");
        oval(g,x+21,y+17,3.7,2.5,"#73cd86");
      }
    }
  }
  for (const cells of [beds,shadows]) if (cells.size) {
    const grass=cells===beds, path=outline(cells,stride,grass?8:4);
    g.save();
    g.translate(3,grass?5:7);
    g.fillStyle=grass?"#142c373d":"#14213c40"; g.fill(path);
    stroke(g,path,3,"#14223e0f");
    g.translate(-3,grass?-5:-7);
    g.fillStyle=grass?"#173a3794":"#16212f55"; g.fill(path);
    if(grass) for(const id of cells) {
      const x=id%stride*T, y=Math.floor(id/stride)*T, r=rng(id*37);
      // A few tuft-shaped shadows break up the silhouette of each exposed edge.
      if(!beds.has(id+stride)) for(let k=0;k<5;k++)
        oval(g,x+k*6+r.int(3,6),y+31,r.range(1.5,3.5),r.range(4,10),"#0a254637",r.range(-.9,-.2));
      for(let k=0;k<6;k++) {
        const dx=x+r.int(3,29),dy=y+r.int(6,30);
        oval(g,dx,dy,1.4,3,"#192d3659",r.range(-1,1));
      }
    }
    g.restore();
  }
  const burnt=new Set();
  for (const i of m.burnedBushes || []) {
    const x=i%m.W,y=Math.floor(i/m.W);
    if(x>=startX && x<endX && y>=startY && y<endY && m.t[i]===F) burnt.add(y*stride+x);
  }
  if (burnt.size) {
    const path=outline(burnt,stride,10);
    g.fillStyle="#62463398"; g.fill(path);
    stroke(g,path,4,"#83533032");
    for (const id of burnt) scar(g,(id%stride)*T+16,Math.floor(id/stride)*T+16,rng(id*7559));
  }
  g.restore();
}
