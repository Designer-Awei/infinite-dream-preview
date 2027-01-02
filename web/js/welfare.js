// Daily welfare lives in the main save: clear counts & claimed flags are
// committed together with settlement and the actual currencies/pet inventory.
import { dayKey } from './daily.js';
import { load, profileCurrent, settleOnce } from './save.js';
import { petState, grantEggs } from './petsave.js';
export const WELFARE_REWARDS = Object.freeze([
  Object.freeze({n:1,name:"晶石",qty:800,kind:"gems"}),
  Object.freeze({n:3,name:"UR蛋",qty:2,kind:"egg"}),
  Object.freeze({n:5,name:"流彩晶",qty:1,kind:"item"}),
]);
export function welfareState(m=load(),day=dayKey()){
  const old=m.welfare;
  // A forward date opens a fresh day; a backward system clock must not
  // re-open an already paid day. No retroactive credit for historic clears.
  const same=old && typeof old.day==="string" && /^\d{4}-\d{2}-\d{2}$/.test(old.day) && old.day>=day;
  const count=same?Math.min(5,Math.max(0,Math.floor(Number(old.count)||0))):0;
  const claimed=same&&Array.isArray(old.claimed)?WELFARE_REWARDS.filter(r=>r.n<=count&&old.claimed.includes(r.n)).map(r=>r.n):[];
  return {day:same?old.day:day,count,claimed};
}
export function recordWelfareClear(m,win,abandon,opt,day=dayKey()){
  if(!win||abandon||!(opt.stage||opt.trial||opt.daily))return false;
  const st=welfareState(m,day);
  if(st.day!==day||st.count>=5)return false;
  st.count++;
  m.welfare=st;
  return true;
}
export const nextWelfareReward=st=>WELFARE_REWARDS.find(r=>r.n<=st.count&&!st.claimed.includes(r.n));
export function claimWelfare(){
  if(!profileCurrent())throw new Error("STALE_PROFILE");
  return settleOnce(()=>{
    const m=load(),st=welfareState(m),r=nextWelfareReward(st);
    if(!r||st.day!==dayKey())return null;
    // All three currencies belong to the main profile; nested writes defer.
    if(r.kind==="gems")m.tokens+=r.qty;
    else if(r.kind==="egg")grantEggs(r.qty,"ur","梦境福利");
    else {const p=petState();p.items.hur=(p.items.hur||0)+r.qty;}
    st.claimed.push(r.n);m.welfare=st;
    return r;
  });
}
