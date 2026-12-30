// 噩梦契约 panel (lobby): pick the run's optional terms with steppers; shows the level, the 晶石 bonus, best
// clears per map and the one-time milestones.
import { PACTS, PACT_MAX, pactLevel, PACT_MILESTONES, MAPS, MAP_ORDER } from "./data.js";
import { load, save } from "./save.js";
import { el } from "./util.js";
import { sfx } from "./audio.js";
import { btn, uiRoot, bgClose } from "./ui.js";

export function showPacts(id,active,onClose) {
  const m = load();
  const draft={...m.pact};
  const md = el("div", "modal pact-md");
  md.innerHTML = `<div class="pact-p"><div class="pact-head"><h2 class="outline">噩梦契约</h2><span class="pact-lv o1"></span><span class="pact-x"></span></div>
    <div class="pact-body"><div class="pact-list"></div><div class="pact-side"><div class="pact-sum"></div><div class="pact-best"></div><div class="pact-ms"></div></div></div></div>`;
  const list = md.querySelector(".pact-list");
  const draw = () => {
    const lv = pactLevel(draft);
    md.querySelector(".pact-lv").textContent = `等级 ${lv} / ${PACT_MAX}`;
    list.innerHTML = "";
    for (const q of PACTS) {
      const v = draft[q.id] || 0;
      const row = el("div", "pact-row" + (v ? " on" : ""), `<div class="pr-t"><b>${q.name}</b><small>${q.desc}${q.max > 1 ? " / 级" : ""}</small></div><div class="pr-pips">${Array.from({ length: q.max }, (_, i) => `<i class="${i < v ? "on" : ""}"></i>`).join("")}</div><span class="pr-pts o1">+${q.pts}</span>`);
      const minus = btn("−", "small gray pr-b", () => { if (v > 0) (draft[q.id] = v - 1), sfx("click"), draw(); });
      const plus = btn("+", "small pr-b", () => { if (v < q.max) (draft[q.id] = v + 1), sfx("click"), draw(); });
      if (!v) minus.classList.add("off");
      if (v >= q.max) plus.classList.add("off");
      row.append(minus, plus);
      list.appendChild(row);
    }
    md.querySelector(".pact-sum").innerHTML = `<div class="ps-big outline">${lv}</div><div class="ps-t o1">本局晶石 ×${(1 + 0.08 * lv).toFixed(2)}</div><div class="ps-s">仅试炼 · ${MAPS[id].name}</div>`;
    const best = m.pactBest || {};
    md.querySelector(".pact-best").innerHTML='<div class="pb-h">'+MAPS[id].name+" · 最高 "+(best[id]||"未挑战")+'</div>'+(best.endless?"旧无尽纪录 "+best.endless:"");
    const got=m.story.paid[id]||[];
    const title=Object.values(m.story.paid).filter(rows=>rows.includes(19)).length;
    const last=got.includes(19)?"已完成 · 5000 晶石":title===6?"永夜行者 · 5000 晶石":title?"主宰提升 · 5000 晶石":"噩梦主宰 · 5000 晶石";
    md.querySelector(".pact-ms").innerHTML = `<div class="pb-h">首次达到对应等级</div>` + PACT_MILESTONES.map((ms) => `<div class="pm-r${got.includes(ms.lv) ? " got" : lv >= ms.lv ? " ready" : ""}"><span class="pm-lv">${ms.lv}</span><span>${ms.lv===19?last:ms.name}</span><i>${got.includes(ms.lv) ? "已领" : ""}</i></div>`).join("");
  };
  const actions=md.querySelector(".pact-x");
  bgClose(md);
  actions.append(btn("关闭","blue small",()=>md.remove()));
  if(active)actions.append(btn("退出试炼","gray small",()=>{md.remove();onClose(false);}));
  actions.append(btn("确认","small",()=>{
    if(!pactLevel(draft))return import("./ui.js").then(U=>U.toast("至少选择 1 级契约"));
    m.pact=draft;save();md.remove();onClose(true);
  }));
  draw();
  uiRoot().appendChild(md);
  return md;
}
