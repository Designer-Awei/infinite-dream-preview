// Only active for the opt-in solo 3D continent. A slow renderer must not make
// the player move in slow motion or skip a skill's collision interval. Always
// advance the original Game, never a second approximation of its rules.
export const WORLD_STEP=1/60;
export function makeWorldClock(){
  let pending=0,resuming=false;
  return {
    suspend(){pending=0;resuming=true;},
    budget(elapsed,blocked){
      if(blocked){this.suspend();return 0;}
      // Discard time spent behind dialogs, in another tab, or compiling GL.
      // Also bound a genuine stall to 150 ms with no delayed catch-up debt.
      pending+=Math.max(0,Math.min(resuming?WORLD_STEP:9*WORLD_STEP,elapsed));
      resuming=false;
      const n=Math.min(9,Math.floor(pending/WORLD_STEP+1e-8));
      pending=Math.max(0,pending-WORLD_STEP*n);
      return n;
    },
    advance(g,fx,n,blocked){
      let advanced=0;
      for(let i=0;i<n;i++){
        if(blocked()){this.suspend();break;}
        let dt=WORLD_STEP;
        if(g.hitStop>0){g.hitStop-=dt;dt=.0001;}
        if(g.slowmo>0){g.slowmo-=dt;dt*=.3;}
        g.update(dt);fx.update(dt);
        advanced+=dt;
      }
      return advanced;
    }
  };
}
