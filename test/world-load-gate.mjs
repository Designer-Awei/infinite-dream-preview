// Fixed frame streams test sustained readiness; a single lucky frame cannot open the door.
import assert from 'node:assert/strict';
import {WorldFrameGate} from '../web/js/worldwarmup.js';
function stream(g,start,n,gap,cost,relaxed=false){
 let result;
 for(let i=1;i<=n;i++)result=g.step(start+i*gap,cost,relaxed);
 return result;
}
let gate=new WorldFrameGate(0);
assert(!stream(gate,0,30,16.67,6).stable);
assert(stream(gate,500.1,40,16.67,6).stable);
let now=1166.9;
assert(!gate.step(now+160,7,false).stable);
now+=160;
assert(!stream(gate,now,40,16.67,6).stable);
assert(stream(gate,now+40*16.67,40,16.67,6).stable);
gate=new WorldFrameGate(0);
assert(!stream(gate,0,40,33.33,18).stable);
assert(stream(gate,40*33.33,40,33.33,18,true).stable);
gate.reset(3000);assert(!stream(gate,3000,15,16.67,4,true).stable);
assert(!stream(new WorldFrameGate(0),0,70,16.67,40).stable);
console.log('PASS sustained 60fps; hitch resets; relaxed 30fps; quality reset and CPU-over-budget rejection');
