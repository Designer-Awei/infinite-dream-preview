import assert from 'node:assert/strict';
import {incubate,slotLeft,speedSlot,speedCost,hatchNow,hatchNowCost,hatchSlot,petState} from '../web/js/petsave.js';
import {mineState} from '../web/js/save.js';
import {normalizePets} from '../web/js/petdata.js';

let now=Date.now();
Date.now=()=>now;
const old=[3,5,8].map(min=>({kind:'base',t0:now-5000,dur:min*60000}));
assert.deepEqual(normalizePets({slots:old}).slots,old);
for(const [kind,min,cost] of [['base',15,50],['ur',30,100],['hur',60,200]]){
  mineState().stars=cost-1;
  petState().eggs[kind]=2;
  assert.equal(hatchNowCost(kind),cost);
  assert.equal(hatchNow(kind).ok,false);
  assert.equal(petState().eggs[kind],2);
  assert.ok(incubate(kind).ok);
  const slot=petState().slots[0];
  assert.equal(slotLeft(slot),min*60000);
  assert.equal(speedCost(slot),cost);
  assert.equal(speedSlot(0).ok,false);
  assert.equal(mineState().stars,cost-1);
  now+=min*60000-450000;
  assert.equal(speedCost(slot),25);
  assert.equal(speedSlot(0).cost,25);
  assert.equal(speedSlot(0).ok,false);
  assert.equal(mineState().stars,cost-26);
  assert.ok(hatchSlot(0));
  assert.equal(hatchSlot(0),null);
  mineState().stars=cost;
  assert.equal(hatchNow(kind).cost,cost);
  assert.equal(mineState().stars,0);
  assert.equal(petState().eggs[kind],0);
}
const slot={t0:now,dur:900000};
assert.equal(speedCost(slot,now+899999),1);
assert.equal(speedCost(slot,now+900000),0);
console.log('PASS timers, old saves, full/partial costs, insufficient stars and repeated requests');
