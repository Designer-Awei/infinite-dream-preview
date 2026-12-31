// 噩梦契约：只用一个即时开关，全部条件固定满额；奖励由本场景真实关卡首通发放。
import { PACTS, PACT_MAX, MAPS } from "./data.js";
import { TRIAL_REWARDS, fullPact, mastered } from "./campaign.js";
import { load, settleOnce, profileCurrent } from "./save.js";
import { el } from "./util.js";
import { sfx } from "./audio.js";
import { uiRoot, bgClose, toast } from "./ui.js";

// Presentation only: group three enemy-stat modifiers without touching their
// independent entries in PACTS, the full-state switch, or reward calculations.
const enemyStats = [["hp","生命"],["speed","移速"],["bullet","弹速"]];
const enemyIds = new Set(enemyStats.map(([id])=>id));
const statRule = ([id,label])=>{
  const q=PACTS.find(q=>q.id===id);
  return `${label}+${Number(q.desc.match(/\+(\d+)%/)[1])*q.max}%`;
};
const rows = [
  {name:"敌方强化",desc:enemyStats.map(statRule).join(" · ")},
  ...PACTS.filter(q=>!enemyIds.has(q.id)),
];
export function showPacts(id,active,onClose) {
  if(document.querySelector(".pact-md"))return;
  const m=load();
  const md=el("div","modal pact-md");
  md.innerHTML = `<section class="pact-p" role="dialog" aria-modal="true" aria-label="噩梦契约"><header class="pact-head"><h2 class="outline">噩梦契约</h2><span class="pact-lv">所有契约 · 满难度</span><button class="pact-switch" role="switch" aria-label="开启噩梦试炼"><span class="pact-state outline"></span><i aria-hidden="true"></i></button></header>
    <div class="pact-body"><div class="pact-list">${rows.map(q=>`<div class="pact-row"><div class="pr-t"><b>${q.name}</b><small>${q.desc}</small></div><div class="pr-pips"><i></i></div></div>`).join("")}</div><section class="pact-side"><div class="pact-sum"><b class="ps-t o1">本局晶石 ×${(1+.08*PACT_MAX).toFixed(2)}</b><span class="ps-s">开启后全部生效</span></div><p class="pact-explain">通关对应场景主线后可挑战噩梦。每区十关，首通以下关卡自动获得奖励。</p><div class="pact-ms"></div></section></div></section>`;
  const toggle=md.querySelector(".pact-switch");
  const draw=()=>{
    md.classList.toggle("on",active);
    md.querySelectorAll(".pact-row").forEach(row=>row.classList.toggle("on",active));
    toggle.setAttribute("aria-checked",String(active));
    toggle.querySelector(".pact-state").textContent=active?"开启":"关闭";
    const got=m.story.paid[id]||[];
    const count=mastered(m);
    const last=got.includes(19)?"5000 晶石 · 已领":count===6?"永夜行者 · 5000 晶石":count?"主宰提升 · 5000 晶石":"噩梦主宰 · 5000 晶石";
    md.querySelector(".pact-ms").innerHTML=`<div class="pb-h">${MAPS[id].name} · 首通奖励</div>`+TRIAL_REWARDS.map(r=>`<div class="pm-r${got.includes(r.lv)?" got":""}"><span class="pm-lv">${r.step}</span><span>${r.step===10?last:r.name}</span>${got.includes(r.lv)?'<i aria-label="已领">✓</i>':""}</div>`).join("");
  };
  toggle.onclick=()=>{
    if(!profileCurrent())return toast("存档已更换，请重新打开游戏");
    const next=!active;
    try{
      settleOnce(()=>{
        const p=load();p.pact=next?fullPact():{};p.story.trialEnabled=next;
        if(next)p.story.trialMap=id;
      });
    }catch{return toast("设置未保存，请重试");}
    active=next;sfx("click");draw();onClose(active);
  };
  bgClose(md);
  draw();
  uiRoot().appendChild(md);
  return md;
}
