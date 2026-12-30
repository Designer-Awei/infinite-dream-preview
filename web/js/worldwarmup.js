// Cold entry readiness is measured on real rendered animation frames, not a fixed sleep.
export class WorldFrameGate {
  constructor(start) { this.start=start; this.reset(start); }
  reset(now) { this.samples=[]; this.prev=now; }
  step(now, cost, relaxed=false) {
    const gap=now-this.prev;
    this.prev=now;
    if(gap>0) this.samples.push({now,gap,cost});
    while(this.samples.length>1&&now-this.samples[0].now>1100)this.samples.shift();
    const n=this.samples.length, gaps=this.samples.map(s=>s.gap).sort((a,b)=>a-b);
    const mean=n?gaps.reduce((a,b)=>a+b,0)/n:Infinity;
    const p95=n?gaps[Math.ceil(n*.95)-1]:Infinity;
    const draw=n?this.samples.map(s=>s.cost).sort((a,b)=>a-b)[Math.ceil(n*.95)-1]:Infinity;
    const span=n?now-this.samples[0].now:0;
    const max=gaps[n-1]??Infinity;
    return {elapsed:now-this.start,n,mean,p95,draw,max,
      stable:span>=900&&n>=28&&mean<=(relaxed?34:22)&&p95<=(relaxed?36:26)
        &&draw<=(relaxed?32:21)&&max<=(relaxed?60:42)};
  }
}
