// Local, order-preserving enemy broadphase. It is enabled only while enemies
// are stationary during the projectile/zone pass, never during enemy movement
// or pair separation. Dead, hidden, spawnT and exact hit tests stay at callers.
const CELL=96, STRIDE=1048576;
// Dense melee clumps are already handled quickly by the original linear
// early-out; building local subsets is slower there.
// Require spatial dispersion before allocating per-projectile candidates.
export const MIN_CELLS=36;
export function createEnemyGrid(list){
  // Fast density rejection protects ordinary compact combat rooms before
  // constructing a Map or buckets (the index is most useful on the continent).
  let x0=Infinity,x1=-Infinity,y0=Infinity,y1=-Infinity;
  for(const e of list){x0=Math.min(x0,e.x);x1=Math.max(x1,e.x);y0=Math.min(y0,e.y);y1=Math.max(y1,e.y);}
  if((cell(x1)-cell(x0)+1)*(cell(y1)-cell(y0)+1)<MIN_CELLS)return null;
  const grid=new EnemyGrid(list);
  return grid.valid&&grid.cells.size>=MIN_CELLS?grid:null;
}
const cell=n=>Math.floor(n/CELL), key=(x,y)=>y*STRIDE+x;
export class EnemyGrid {
  constructor(list){
    this.list=list;this.cells=new Map();this.count=0;this.maxR=0;this.valid=true;this.bits=new Uint32Array(Math.ceil(list.length/32));
    this.sync();
  }
  sync(){
    const list=this.list;
    if(this.count>list.length)this.valid=false;
    // Hit reactions can append offspring or affix summons during the pass.
    // Smaller radii assigned by affixDeath after spawn are harmless, since
    // sync is lazy; positions are read before the next query.
    for(;this.valid&&this.count<list.length;this.count++){
      const e=list[this.count],x=cell(e.x),y=cell(e.y);
      if(!Number.isFinite(x)||!Number.isFinite(y)||!(e.r>=0)||!Number.isFinite(e.r)||Math.abs(x)>=STRIDE/2||!Number.isSafeInteger(key(x,y))){
        this.valid=false;break;
      }
      this.maxR=Math.max(this.maxR,e.r);
      const k=key(x,y),bucket=this.cells.get(k);
      if(bucket)bucket.push(this.count);else this.cells.set(k,[this.count]);
    }
  }
  query(x,y,r,projectile=false,expand=true){
    this.sync();
    const list=this.list;
    // Bodies use foot coordinates; projectile tests use y-r instead.
    // Conservative global radius envelope includes all exact candidates.
    const m=expand?this.maxR:0,d=r+m;
    const x0=cell(x-d),x1=cell(x+d),y0=cell(y-d),y1=cell(y+d+(projectile?this.maxR:0));
    if(!this.valid||!Number.isFinite(r)||r<0||![x0,x1,y0,y1].every(Number.isSafeInteger)||Math.abs(x0)>=STRIDE/2||Math.abs(x1)>=STRIDE/2||
      (x1-x0+1)*(y1-y0+1)>Math.max(12,this.cells.size*2))return list;
    // A tiny reusable bitmap restores array order without sorting or retaining
    // a second coordinate index; it is cleared before each synchronous query.
    const words=Math.ceil(list.length/32);
    if(this.bits.length<words)this.bits=new Uint32Array(words);
    else this.bits.fill(0,0,words);
    const bits=this.bits;
    let count=0,lo=words,hi=-1;
    for(let cy=y0;cy<=y1;cy++)for(let cx=x0;cx<=x1;cx++){
      const bucket=this.cells.get(key(cx,cy));if(bucket)for(const i of bucket){
        const j=i>>>5;bits[j]|=1<<(i&31);count++;
        if(j<lo)lo=j;if(j>hi)hi=j;
      }
    }
    if(count>list.length*.65)return list;
    const rows=[];
    for(let j=lo;j<=hi;j++){
      let mask=bits[j];
      while(mask){
        const bit=mask&-mask;rows.push(list[(j<<5)+31-Math.clz32(bit)]);mask^=bit;
      }
    }
    return rows;
  }
}
// Multi-target attacks originally iterate a live Array. A hit can spawn
// further enemies even during the very same pass. Include that appended tail
// in original order; narrow-phase filters still reject distant/dead enemies.
export function liveCandidates(list,subset){
  if(list===subset)return list;
  const length=list.length;
  return { *[Symbol.iterator](){
    yield* subset;
    for(let i=length;i<list.length;i++)yield list[i];
  }};
}
