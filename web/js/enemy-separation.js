// The baseline Gauss-Seidel pair loop is order-sensitive: a correction moves
// both participants before the next pair. Preserve that exact i/j sequence,
// using only an x-stripe broadphase to omit pairs guaranteed to fail the
// original dx predicate. No approximate overlap or solver changes.
export function separateLinear(list,startI=0,startJ=startI+1){
  let i=startI;
  for(;i<list.length;i++){
    const a=list[i];
    if(a.dead||a.boss)continue;
    for(let j=i===startI?startJ:i+1;j<list.length;j++){
      const b=list[j];
      if(b.dead)continue;
      const dx=b.x-a.x,rr=a.r+b.r;
      if(dx>=rr||dx<=-rr)continue;
      const dy=b.y-a.y,d2=dx*dx+dy*dy;
      if(d2<rr*rr&&d2>0.01){
        const d=Math.sqrt(d2),k=((rr-d)/d)*0.5;
        a.x-=dx*k*0.5;a.y-=dy*k*0.5;
        if(!b.boss)(b.x+=dx*k*0.5),(b.y+=dy*k*0.5);
      }
    }
  }
}
const WIDTH=64, stripe=x=>Math.floor(x/WIDTH);
export function separateEnemies(list){
  const n=list.length;
  // For small or tightly clustered groups the simple loop is faster.
  if(n<80)return separateLinear(list);
  let lo=Infinity,hi=-Infinity,maxR=0,live=0;
  for(const e of list){
    if(e.dead)continue;
    if(!Number.isFinite(e.x)||!Number.isFinite(e.y)||!Number.isFinite(e.r)||e.r<0||e.r>256||Math.abs(e.x)>1e6||Math.abs(e.y)>1e6)return separateLinear(list);
    const c=stripe(e.x);lo=Math.min(lo,c);hi=Math.max(hi,c);maxR=Math.max(maxR,e.r);live++;
  }
  // Bound memory and require enough x dispersion for stripe work to amortize.
  if(live<80||hi-lo<16||hi-lo>256||maxR>48)return separateLinear(list);
  const words=Math.ceil(n/32),base=lo-2,size=hi-lo+5;
  const table=new Uint32Array(words*size),at=new Int32Array(n);
  for(let i=0;i<n;i++){
    const e=list[i];if(e.dead){at[i]=-1;continue;}
    const c=stripe(e.x)-base;at[i]=c;
    table[c*words+(i>>>5)]|=1<<(i&31);
  }
  const move=(e,i)=>{
    const c=stripe(e.x)-base,from=at[i];
    if(c===from)return true;
    if(c<0||c>=size)return false;
    const w=i>>>5,mask=1<<(i&31);
    table[from*words+w]&=~mask;table[c*words+w]|=mask;at[i]=c;
    return true;
  };
  for(let i=0;i<n;i++){
    const a=list[i];if(a.dead||a.boss)continue;
    // One extra stripe on either side protects conservative bounds even
    // at exact floating-point stripe edges.
    const extent=a.r+maxR;
    let s0=Math.max(0,stripe(a.x-extent)-base-1),s1=Math.min(size-1,stripe(a.x+extent)-base+1);
    let cursor=i+1,w=cursor>>>5,mask=0,dirty=true;
    while(w<words){
      if(dirty){
        mask=0;
        for(let c=s0;c<=s1;c++)mask|=table[c*words+w];
        mask&=-1<<(cursor&31);
        dirty=false;
      }
      if(!mask){w++;cursor=w<<5;dirty=true;continue;}
      const bit=mask&-mask,j=(w<<5)+31-Math.clz32(bit);
      mask^=bit;
      const b=list[j];
      const dx=b.x-a.x,rr=a.r+b.r;
      if(dx>=rr||dx<=-rr)continue;
      const dy=b.y-a.y,d2=dx*dx+dy*dy;
      if(d2<rr*rr&&d2>0.01){
        const d=Math.sqrt(d2),k=((rr-d)/d)*0.5;
        a.x-=dx*k*0.5;a.y-=dy*k*0.5;
        if(!b.boss)(b.x+=dx*k*0.5),(b.y+=dy*k*0.5);
        if(!move(a,i)||(!b.boss&&!move(b,j))){
          // Continue at the immediately following pair, never replay a
          // completed overlap if an extreme chain leaves the allocated area.
          return separateLinear(list,i,j+1);
        }
        const t0=Math.max(0,stripe(a.x-extent)-base-1),t1=Math.min(size-1,stripe(a.x+extent)-base+1);
        if(t0!==s0||t1!==s1){
          s0=t0;s1=t1;cursor=j+1;w=cursor>>>5;dirty=true;
        }
      }
    }
  }
}
