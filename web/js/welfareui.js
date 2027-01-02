import { welfareState, WELFARE_REWARDS, nextWelfareReward, claimWelfare } from './welfare.js';
import { giftCanvas } from './welfare-art.js';
import { dayKey } from './daily.js';
import { eggImage } from './petwh.js';
import { btn, toast, uiRoot } from './ui.js';
import { el } from './util.js';
import { sfx } from './audio.js';

// Welfare rewards may be claimed in quick succession; replace only this
// entry point's previous toast so two reward notices never stack.
let welfareNotice;
function welfareToast(message){welfareNotice?.remove();welfareNotice=toast(message);}

const icon=r=>r.kind==="gems"?'<i class="cur gem"></i>':r.kind==="egg"?'<img alt="" src="'+eggImage("ur")+'">':'<i class="st-ico hur"></i>';
export function mountWelfare(lobby,onClaim){
  const lane=lobby.querySelector(".lb-right"),gift=el("button","lb-welfare","<i class='lb-welfare-ground'></i>");
  gift.append(giftCanvas());
  gift.title=gift.ariaLabel="梦境福利";
  lane.append(gift);
  const update=()=>{const st=welfareState();gift.hidden=st.claimed.length===3;};
  update();
  let day=dayKey();
  function midnight(){
    if(!gift.isConnected)return;
    if(day!==dayKey()){day=dayKey();update();}
    setTimeout(midnight,30000);
  }
  setTimeout(midnight,30000);
  gift.onclick=()=>{
    if(document.querySelector(".welfare-sheet"))return;
    sfx("click");
    const modal=el("div","modal story-md welfare-modal",'<section class="panel story-sheet welfare-sheet" role="dialog" aria-label="梦境福利" aria-modal="true"><header><h2 class="outline">梦境福利</h2></header><main><div class="welfare-rows"></div><div class="welfare-rail"></div></main><footer></footer></section>');
    const rows=modal.querySelector(".welfare-rows"),rail=modal.querySelector(".welfare-rail");
    const claim=btn("领取奖励","",()=>{
      if(!modal.isConnected||claim.disabled)return;
      claim.disabled=true;
      try{
        const r=claimWelfare();
        if(r){sfx("win");welfareToast("获得"+r.name+"×"+r.qty);onClaim?.(r);}
      }catch{welfareToast("奖励领取失败，请重试");}
      render();
    });
    const render=()=>{
      const st=welfareState(),next=WELFARE_REWARDS.find(r=>!st.claimed.includes(r.n)),available=nextWelfareReward(st);
      rows.innerHTML=WELFARE_REWARDS.map(r=>{
        const done=st.claimed.includes(r.n),ready=st.count>=r.n;
        return '<div class="welfare-row '+(next===r?'active':'')+' '+(done?'paid':ready?'ready':'')+'"><span class="welfare-icon">'+icon(r)+'</span><b class="o1">'+r.name+' ×'+r.qty+'</b><span class="welfare-status">'+(done?'已领取':ready?'可领取':'通关'+r.n+'次')+'</span></div>';
      }).join('');
      rail.innerHTML='<i class="welfare-progress" style="height:'+Math.max(0,(st.count-1)/6)*100+'%"></i>'+WELFARE_REWARDS.map(r=>'<b class="o1 '+(st.count>=r.n?'met':'')+'">'+r.n+'</b>').join('');
      claim.disabled=!available||st.day!==dayKey();
      claim.classList.toggle("gray",claim.disabled);
      claim.textContent=st.claimed.length===3?"今日已完成":"领取奖励";
      update();
    };
    modal.querySelector("footer").append(claim);
    modal.onclick=e=>{if(e.target===modal)modal.remove();};
    uiRoot().append(modal);
    render();
    const refresh=()=>{if(modal.isConnected){render();setTimeout(refresh,30000);}};
    setTimeout(refresh,30000);
  };
}
