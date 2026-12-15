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
      const fresh=Math.max(0,Math.min(resuming?WORLD_STEP:9*WORLD_STEP,elapsed));
      pending+=fresh;
      resuming=false;
      // A 60 Hz display reports 16.6 / 16.7 ms after timer quantization.
      // Plain floor at the boundary yields 0,2,1,... and missed draws. Stay
      // on cadence through jitter, but keep the signed timing error. When a
      // genuine speed mismatch exceeds the hysteresis window, pay it back.
      const cadence=Math.round(fresh/WORLD_STEP);
      const phase=pending-cadence*WORLD_STEP;
      const locked=cadence>0&&Math.abs(fresh-cadence*WORLD_STEP)<.001&&
        phase>=-.001&&phase<WORLD_STEP+.001;
      const n=locked?cadence:Math.max(0,Math.min(9,Math.floor((pending+.00025)/WORLD_STEP)));
      pending-=WORLD_STEP*n;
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
