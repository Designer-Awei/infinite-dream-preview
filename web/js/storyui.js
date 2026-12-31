import { mapPreview } from "./lobby.js";
import { MAPS, MAP_ORDER, PACT_MAX } from "./data.js";
import { load, save, settleOnce, profileCurrent } from "./save.js";
import { loadRun, offerResume } from "./runsave.js";
import { stage, stages, current, capacity, cardInfo, recipe, expanded, cost, used, milestones, trialProgress, trialAvailable, nextTrial, TRIAL_REWARDS, currentZone, regionOrder, thresholds, CHEST_LIMIT, ROLL_INTERVAL, chestOdds, chestRate, nextChestUpdate, tickChest, quantity, takeChest } from "./campaign.js";
import { eligibleRegions, MATS, matSrc, BIOMES } from "./world.js";
import { btn, toast, uiRoot, cardIcon, showMsg } from "./ui.js";
import { EGGS } from "./petdata.js";
import { titleHTML } from "./titles.js";
import { el } from "./util.js";
import { iconURL } from "./icons.js";
import { eggImage } from "./petwh.js";
import { CUR } from "./mineui.js";
import { sfx } from "./audio.js";
import { drawThumb } from "./codex.js";

function sheet(name,cls,onClose) {
  const md=el("div","modal story-md");
  md.innerHTML='<section class="panel story-sheet '+cls+'"><header><h2 class="outline"></h2></header><main></main><footer></footer></section>';
  md.querySelector("h2").textContent=name;
  md.firstChild.setAttribute("role","dialog");
  md.firstChild.setAttribute("aria-label",name);
  md.firstChild.setAttribute("aria-modal","true");
  const close=()=>{if(md.isConnected){md.remove();onClose?.();}};
  if(cls!=="confirm-sheet")md.querySelector("header").append(btn("关闭","small gray",close));
  md.onclick=e=>{if(e.target===md)close();};
  uiRoot().append(md);
  return {md,close,body:md.querySelector("main"),foot:md.querySelector("footer")};
}
export function showBuild(done, onDismiss) {
  if(document.querySelector(".build-sheet"))return;
  const m=load(), s=m.story, cap=capacity(m);
  // Only one dimmed surface: temporarily hide the scene/result below the editor.
  // Restore the very same DOM on close, including its selection and scroll position.
  const parent=document.querySelector(".scene-sheet")?.closest(".modal") || document.querySelector(".modal.result");
  const previousVisibility=parent?.style.visibility, previousInert=parent?.inert;
  const {body,foot,close}=sheet("跨关构筑","build-sheet",()=>{
    if(parent?.isConnected){parent.style.visibility=previousVisibility;parent.inert=previousInert;}
    onDismiss?.();
  });
  if(parent){parent.style.visibility="hidden";parent.inert=true;}

  const rest=s.keep.slice(), picks=new Set();
  s.pool.forEach((id,i)=>{const j=rest.indexOf(id);if(j>=0){picks.add(i);rest.splice(j,1);}});
  const selected=()=>[...picks].map(i=>s.pool[i]);
  const valid=ids=>used(ids)<=cap&&!ids.some(id=>cardInfo[id].fuse===m.sel);
  // Ordinary changes are durable immediately. Only a pre-existing invalid
  // build (evolution capacity or a hero conflict) needs a temporary draft.
  const persist=()=>{
    const ids=selected();
    if(!valid(ids))return true;
    if(!profileCurrent()) {toast("存档已更换，请重新打开游戏");return false;}
    try {
      settleOnce(()=>{load().story.keep=ids;load().story.pending=false;});
      return true;
    } catch {toast("构筑保存失败，请重试");return false;}
  };
  const finish=btn("完成","",()=>{
    if(!valid(selected()))return toast("请先移除超出容量或角色冲突的卡牌");
    close();done?.();
  });
  const hint=el("span","","点选保留，再点移除 · 自动保存");
  const redraw=()=>{
    const ids=selected(), total=used(ids), next=recipe(expanded(ids,m.sel));
    body.innerHTML='<div class="build-summary"><b>容量 '+total+'/'+cap+'</b><span></span></div><div class="keep-grid"></div>';
    const grid=body.querySelector(".keep-grid");
    s.pool.forEach((id,i)=>{
      const c=cardInfo[id],blocked=c.fuse===m.sel;
      const card=el("button","keep-card"+(picks.has(i)?" picked":"")+(c.need?" evolved":""));
      const note=blocked?"当前角色不能与自己混搭":c.curse?"下关获得诅咒后生效":c.need?
        Object.entries(c.need).map(([k,n])=>cardInfo[k].name+"×"+n).join(" + "):c.desc;
      card.innerHTML='<img alt="" src="'+iconURL(cardIcon(id),2)+'"><strong>'+(picks.has(i)?"✓ ":"")+c.name+" · "+cost(id)+"</strong><small>"+note+"</small>";
      card.disabled=blocked&&!picks.has(i);
      card.onclick=()=>{
        sfx("click");
        const had=picks.has(i);
        if(had)picks.delete(i);
        else if(total+cost(id)>cap)return toast("已用 "+total+"/"+cap+" · 装入后 "+(total+cost(id))+"/"+cap+"，请先移除卡牌");
        else picks.add(i);
        if(!persist()){if(had)picks.add(i);else picks.delete(i);return;}
        const top=body.scrollTop; redraw(); body.scrollTop=top;
      };
      grid.append(card);
    });
    if(!s.pool.length)grid.classList.add("empty"),grid.textContent="击败主线首领后，在这里选择下关要保留的卡牌。";
    body.querySelector(".build-summary span").textContent=next?next.name+(next.gap?"还缺 "+next.text:" · 下次选卡可觉醒"):"全部觉醒";
    finish.disabled=!valid(ids);
    hint.textContent=finish.disabled?"先移除冲突或超容量卡牌 · 合法后自动保存":"点选保留，再点移除 · 自动保存";
  };
  foot.append(hint,finish);
  redraw();
}
export function launchStage(app,n) {
  const m=load(), replay=n<=m.story.high, d=loadRun(replay);
  if(n>current(m)) return toast("先通关第 "+(n-1)+" 关");
  if(d && replay && d.cfg.opt.stage!==n){
    if(d.victory)return app.resumeRun(d);
    return confirmRestart(app,d,n);
  }
  if(d && (!replay||d.cfg.opt.stage===n)) {
    if(d.retry || d.victory || replay)return app.resumeRun(d);
    return offerResume(app);
  }
  if(!replay && used(m.story.keep)>capacity(m))return showBuild(()=>launchStage(app,n));
  if(!replay && m.story.keep.some(id=>cardInfo[id].fuse===m.sel)){
    toast("混搭卡与角色冲突，请免费替换");return showBuild(()=>launchStage(app,n));
  }
  app.startSolo({stage:n});
}
export function showScene(app,id,n,trial=false) {
  const m=load(),s=m.story, zone=MAP_ORDER.indexOf(id), base=zone*10;
  const cleared=trial?trialProgress(m,id):Math.max(0,Math.min(10,s.high-base));
  const {body,foot,close}=sheet(MAPS[id].name+" · "+(trial?"噩梦试炼":"主线 "+(zone+1)+"/7"),"scene-sheet");
  const draw=k=>{
    const d=stage(k), step=k-base, old=trial?step<=cleared:k<=s.high, locked=trial?!trialAvailable(m,id)||step>nextTrial(m,id):k>current(m);
    const saved=trial?null:loadRun(old);
    const here=saved && (!old||saved.cfg.opt.stage===k);
    const left=el("div","scene-map",'<img alt="" src="'+mapPreview(id)+'">');
    const right=el("div","scene-detail");
    body.replaceChildren(left,right);
    const choices=el("div","level-grid");
    left.append(el("span","scene-progress","已通关 "+cleared+"/10"),choices);
    for(const q of stages(id)){
      const unlocked=trial?trialAvailable(m,id)&&q.step<=nextTrial(m,id):q.n<=current(m);
      const clear=trial?q.step<=cleared:q.n<=s.high;
      const state=clear?"已通关":unlocked?"当前":"未开放";
      const label=trial?q.step:q.n;
      const cell=el("button","level-choice"+(clear?" clear":unlocked?" current":" locked"),label);
      cell.setAttribute("aria-label","第 "+label+" 关 "+state);
      cell.setAttribute("aria-pressed",String(q.n===k));
      cell.onclick=()=>{sfx("click");draw(q.n);};
      choices.append(cell);
    }
    const known=m.codex?.[d.boss], info=el("div","stage-info");
    const portrait=el("canvas","boss-thumb");portrait.width=160;portrait.height=134;
    drawThumb(portrait,d.boss,0,!known?.seen);
    const boss=el("button","stage-boss",d.name+"　<span>图鉴 ▶</span>");
    boss.onclick=()=>{sfx("click");import("./codex.js").then(C=>C.showCodex(d.boss));};
    const title=el("div","");
    title.append(boss,el("div","",known?.kills?"已击败":known?.seen?"已遭遇":"未遭遇"));
    info.append(portrait,title);
    if(trial){
      const reward=TRIAL_REWARDS.find(r=>r.step===step);
      right.append(info,el("div","stage-hint","全部契约生效 · "+d.hint),
        el("div","stage-rate trial-rate","<span>战斗晶石 ×"+(1+.08*PACT_MAX).toFixed(2)+"</span><span>"+(reward?(s.paid[id]||[]).includes(reward.lv)?"奖励已领":"首通："+(reward.step===10?"5000 晶石 · 称号进度":reward.name):"本关无额外首通奖励")+"</span>"));
    } else {
      const row=(title,n)=>{
        const [g,st]=chestRate(n);
        return "<span>"+title+"</span><span>"+CUR.gem()+" "+g+"</span><span>"+CUR.star()+" "+st+"</span>";
      };
      right.append(info,el("div","stage-hint",d.hint),
        el("div","stage-rate",row("当前时产",s.high)+row("第 "+k+" 关时产",k)));
    }
    foot.replaceChildren();
    if(!trial)foot.append(el("span","stage-note",here?"已保存进度":old?"回刷保留主线进度":milestones[k]?.replaceAll("已","")||""));
    if(!trial && zone===currentZone(m)){
      const label=()=>{const p=load();return "构筑 "+used(p.story.keep)+"/"+capacity(p);};
      const build=btn(label(),"blue",()=>showBuild(null,()=>{build.textContent=label();}));
      foot.append(build);
    }
    if(here&&!trial&&!saved.victory)foot.append(btn("整关重打","gray",()=>confirmRestart(app,saved,k)));
    const action=btn(locked?(trial&&!trialAvailable(m,id)?"需通关主线第 "+(base+10)+" 关":"需通关第 "+(trial?step-1:k-1)+" 关"):trial?(old?"回刷第 "+step+" 关":"噩梦第 "+step+" 关"):here?saved.victory?"领取结算":saved.retry?"首领再战":"继续第 "+(saved.game.roomIdx+1)+" 房":old?"回刷第 "+k+" 关":"开始第 "+k+" 关","",()=>{
      if(!body.isConnected)return;
      close();
      if(trial)app.startSolo({map:id,trial:true,trialStep:step});
      else launchStage(app,k);
    });
    const hero=document.querySelector(".lobby")?.dataset.cid;
    if(hero&&!m.chars.includes(hero)&&!here){action.disabled=true;action.textContent="请选择已拥有角色";}
    if(locked)action.disabled=true;
    foot.append(action);
  };
  draw(n||base+Math.min(10,cleared+1));
}
function confirmRestart(app,d,n){
  const {body,foot,close}=sheet("整关重打","confirm-sheet");
  body.textContent="将结算已获收益并放弃本次临时构筑，从第一房重新选路。可先回大厅更换角色、宠物和天赋。";
  foot.append(btn("取消","gray",close),btn("确认重打","",()=>{
    close();app.resumeRun(d);
    if(!app.ended)app.endRun(false,true);
    if(app.ended)app.startSolo({stage:n});
  }));
}
const chestNames={gems:"晶石",stars:"星砂",base:"普通蛋",ur:"稀有蛋",hur:"史诗蛋",dew:"淬灵露",flow:"流彩晶",stash:"积攒点",materials:"区域材料"};
const clock=(ms,round=Math.floor)=>{
  const s=round(ms/1000);
  return [Math.floor(s/3600),Math.floor(s/60)%60,s%60].map(n=>String(n).padStart(2,"0")).join(":");
};
const chestName=k=>chestNames[k]||MATS[Number(k.slice(3))]?.name||"材料";
function chestIcon(k) {
  if(k==="gems")return CUR.gem();
  if(k==="stars")return CUR.star();
  if(k==="stash")return '<img src="'+iconURL("cardgold",2)+'" alt="">';
  if(k==="dew"||k==="flow")return '<i class="st-ico '+(k==="dew"?"ur":"hur")+'"></i>';
  if(/^mat[0-6]$/.test(k))return '<img src="'+matSrc(+k.slice(3))+'" alt="">';
  if(!["base","ur","hur"].includes(k))return "";
  return '<img src="'+eggImage(k)+'" alt="">';
}
/** A settled milestone's lobby receipt. Uses the game's reward tile and standard
 * message-panel components. The button acknowledges only, never transfers assets. */
export function showTrialReceipt(receipt,onAcknowledge) {
  const reward=TRIAL_REWARDS.find(r=>r.step===receipt.step);
  const item=(name,num,icon,rarity)=>`<div class="chest-item"><div class="chest-prize ${rarity}">${icon}<b class="o1">${num}</b></div><small>${name}</small></div>`;
  const items=[];
  if(!receipt.credited) {
    for(const [kind,n] of reward.eggs||[])items.push(item(EGGS[kind].name,n,chestIcon(kind),"rare"));
    if(reward.cards)items.push(item("兑换卡",reward.cards,`<img src="${iconURL("cardgold",2)}" alt="">`,"gold"));
    if(reward.gems)items.push(item("晶石",reward.gems,chestIcon("gems"),"blue"));
  }
  const mastery=receipt.mastery, title=mastery===7?"eternal":"nightmare",guard=Math.min(30,15+3*(mastery-1));
  const progression=mastery?(mastery===7?(receipt.newTitle?"称号解锁 · ":"")+"七区噩梦全通关":
    (receipt.newTitle?"称号解锁 · ":mastery>1?"称号强化 · ":"称号进度 · ")+`受击抵消 ${guard}%${guard===30?" · 效果已满":""}`):"";
  const md=showMsg("噩梦首通奖励",
    `<div class="trial-receipt-scene">${MAPS[receipt.map].name} · 第 ${receipt.step} 关</div>
     ${items.length?`<div class="chest-loot">${items.join("")}</div>`:""}
     ${mastery?`<div class="trial-receipt-title">${titleHTML(title)}<small>${progression}</small></div>`:""}
     <div class="trial-receipt-note">${receipt.credited?"旧版已领奖励 · 本关已抵扣":"奖励已到账"}</div>`,
    "太好了！",onAcknowledge);
  md.classList.add("trial-receipt");
  md.querySelector(".panel").setAttribute("role","dialog");
  md.querySelector(".panel").setAttribute("aria-label","噩梦首通奖励");
  md.querySelector(".panel").setAttribute("aria-modal","true");
  sfx("ssr");
  return md;
}
const chestArt=()=>'<i class="chest-sprite" aria-hidden="true"><i class="chest-light"></i>'+
  '<i class="chest-drop left">'+CUR.gem()+'</i><i class="chest-drop right">'+CUR.star()+'</i><i class="chest-drop high">'+CUR.gem()+'</i></i>';
const canClaim=c=>!!(quantity(c.gems)||quantity(c.stars)||Object.values(c.loot).some(n=>n>0));
const nextRoll=c=>(c.stored>=CHEST_LIMIT?"稀有判定暂停 · 还需 ":"下次稀有判定 ")+clock(ROLL_INTERVAL-c.rare,Math.ceil);
function chestState(target,c) {
  target.classList.toggle("ready",canClaim(c));
  target.classList.toggle("full",c.stored>=CHEST_LIMIT);
  target.classList.toggle("no-star",!quantity(c.stars));
  const extra=target.querySelector(".chest-drop.high");
  const rare=Object.keys(c.loot).find(k=>c.loot[k]>0)||"gems";
  if(extra.dataset.item!==rare){extra.dataset.item=rare;extra.innerHTML=chestIcon(rare);}
}
if(typeof document!=="undefined")document.addEventListener("visibilitychange",()=>{
  if(document.hidden && document.querySelector("button.dream-chest") && profileCurrent()){accrue();save();}
});
function accrue(){
  const m=load(), c=m.story.chest, before=c?.rolls;
  const chest=tickChest(m,Date.now(),eligibleRegions);
  if(chest && before!==chest.rolls && profileCurrent())save();
  return chest;
}

// One active clock across the lobby, reward sheet and odds sheet. Hidden time is
// settled from wall time when the visible layer resumes, never from frame count.
function watchChest(node,refresh){
  const root=uiRoot(), layer=node.closest(".modal,.screen");
  let visible=true,active=false,timeout;
  const run=()=>{
    const delay=refresh();
    if(delay>0)timeout=setTimeout(run,delay);
  };
  const sync=()=>{
    if(!node.isConnected){
      clearTimeout(timeout);
      layers.disconnect();viewport.disconnect();
      document.removeEventListener("visibilitychange",sync);
      return;
    }
    const top=root.querySelectorAll(":scope > .modal,:scope > .screen");
    const next=visible&&!document.hidden&&top[top.length-1]===layer;
    node.classList.toggle("chest-paused",!next);
    if(next===active)return;
    active=next;
    clearTimeout(timeout);
    if(active)run();
  };
  const viewport=new IntersectionObserver(([entry])=>{visible=entry.isIntersecting;sync();});
  viewport.observe(node);
  const layers=new MutationObserver(sync);
  layers.observe(root,{childList:true});
  // Switching heroes replaces the hit area without replacing the screen.
  if(node.matches(".dream-chest"))layers.observe(node.parentNode.parentNode,{childList:true});
  document.addEventListener("visibilitychange",sync);
  sync();
}

function showChestRules(parent) {
  const regions=eligibleRegions(), {rows,miss}=chestOdds(load(),regions);
  parent.style.display="none";
  const {md,body}=sheet("稀有奖励","chest-rules",()=>{parent.style.display="";});
  const goods=rows.filter(d=>d.id!=="materials");
  const mats=rows.find(d=>d.id==="materials");
  const status=d=>d.available?"已开放":"通关第 "+thresholds[d.gate]+" 关";
  body.innerHTML=`<div class="chest-rule-line"><span>每积累 <b>${ROLL_INTERVAL/3600000} 小时</b> 判定一次</span><strong></strong></div>
    <div class="chest-chances">${goods.map(d=>`<div class="${d.available?"":"locked"}"><i>${chestIcon(d.id)}</i>
      <span>${chestName(d.id)}<small>${status(d)}</small></span><b>${d.chance}%</b></div>`).join("")}</div>
    <div class="chest-rule-line"><span>区域材料合计 <b>${mats.chance}%</b></span>
      <span>${regions.length?"已首胜 "+regions.length+" 区 · 各区等概率":"击败大陆区域首领后开放"}</span></div>
    <div class="chest-materials">${regionOrder.map(i=>`<div class="${regions.includes(i)?"":"locked"}">${chestIcon("mat"+i)}<span>${MATS[i].name}</span><small>${BIOMES[i].name}</small></div>`).join("")}</div>
    <p>每次至多 1 件。未开放的概率计入无掉落，当前无掉落 <b>${miss}%</b>。</p>
    <p>区域首胜后可获得对应材料。提前领取保留计时，满 24 小时暂停。</p>`;
  const timer=body.querySelector("strong");
  watchChest(md,()=>{
    const c=accrue();
    timer.textContent=nextRoll(c);
    return c.stored<CHEST_LIMIT?1000:0;
  });
}

function rewardList(loot,c) {
  const items=[["gems",c.gems],["stars",c.stars],...Object.entries(c.loot)];
  const key=JSON.stringify(items);
  if(loot.dataset.items===key)return;
  loot.dataset.items=key;
  loot.innerHTML=items.filter(([k,n])=>n||k==="gems"||k==="stars").map(([k,n])=>
    `<div class="chest-item${n?"":" zero"}" aria-label="${chestName(k)} ×${n}">
      <div class="chest-prize ${k==="gems"?"blue":k==="stars"?"gold":"rare"}">${chestIcon(k)}<b class="o1">${n}</b></div>
      <small>${chestName(k)}</small></div>`).join("");
}
function turnLid(sprite,from,to,msPerFrame){
  const steps=Math.abs(to-from);
  if(!steps)return;
  sprite.animate([from,to].map(n=>({backgroundPositionX:n*6.25+"%"})),
    {duration:steps*msPerFrame,easing:"steps("+steps+",end)"});
}
// Receipt uses the shared yellow reward toast, not a second modal.
function showChestReceipt(receipt) {
  const items=[["gems",receipt.gems],["stars",receipt.stars],...Object.entries(receipt.loot)].filter(([,n])=>n>0);
  uiRoot().querySelector(".chest-receipt-toast")?.remove();
  const node=toast('<span class="cr-head">领取成功</span><div class="cr-items">'+items.map(([k,n])=>
    '<span class="cr-item">'+chestIcon(k)+'<span>'+chestName(k)+' +'+n+'</span></span>').join("")+'</div>',items.length>3?3400:2400);
  node.classList.add("chest-receipt-toast");
  node.setAttribute("role","status");
}

export function mountChest(island,onClaim) {
  const locked=load().story.high<2;
  const button=el(locked?"span":"button","dream-chest",chestArt());
  const center=island.parentNode;
  center.querySelector(".chest-hit")?.remove();
  const hit=el("div","chest-hit");
  hit.append(button);center.append(hit);
  if(locked){
    button.classList.add("decor");button.setAttribute("aria-hidden","true");return;
  }
  button.title="梦境宝箱";button.setAttribute("aria-label",button.title);
  watchChest(button,()=>{
    const c=accrue();
    chestState(button,c);
    button.setAttribute("aria-label",c.stored>=CHEST_LIMIT?"梦境宝箱，已满":canClaim(c)?"梦境宝箱，有收益":"梦境宝箱，积累中");
    return nextChestUpdate(load());
  });
  button.onclick=()=>{
    if(document.querySelector(".chest-sheet"))return;
    sfx("click");
    let receipt=null,lidAngle=0;
    const {md,body,foot,close}=sheet("梦境宝箱","chest-sheet",()=>{
      if(!receipt)return;
      onClaim(receipt);
      const sprite=document.querySelector("button.dream-chest:not(.ready) .chest-sprite");
      if(!sprite||matchMedia("(prefers-reduced-motion: reduce)").matches)return;
      if(lidAngle)turnLid(sprite,lidAngle,0,29);
      // Start the next idle at rest so the first closed frame joins cleanly.
      for(const anim of sprite.getAnimations())if(anim.animationName==="chest-idle")anim.currentTime=0;
    });
    const help=btn("?","small mh-help",()=>showChestRules(md));
    help.title="稀有奖励说明";help.setAttribute("aria-label",help.title);md.querySelector("header").append(help);
    const [g,s]=chestRate(load().story.high);
    body.innerHTML=`<div class="chest-summary">
      <div class="chest-stage">${chestArt()}</div>
      <div class="chest-ledger">
        <div class="chest-clock"><span>累计挂机</span><strong></strong><small>/ 24 小时</small></div>
        <div class="bar"><i></i></div>
        <div class="chest-rate"><span>每小时收益</span><span>${CUR.gem()}晶石 <b>+${g}</b></span><span>${CUR.star()}星砂 <b>+${s}</b></span></div>
      </div></div>
      <div class="chest-caption"></div><div class="chest-loot" aria-live="polite"></div>`;
    const q=k=>body.querySelector(k),stage=q(".chest-stage"),loot=q(".chest-loot"),timer=el("span","chest-timer");
    const claim=btn("全部领取","",()=>{
      // Commit and dismiss in the same click. Keep a receipt guard even if
      // the old detached button is queued again; storage failure keeps panel.
      if(receipt||!md.isConnected)return;
      if(!profileCurrent())return toast("存档已更换，请重新打开游戏");
      const c=accrue();
      if(!canClaim(c))return;
      try{receipt=settleOnce(()=>takeChest(load()));}
      catch{return toast("存储空间不足，奖励仍在箱中");}
      claim.disabled=true;
      document.querySelector(".tok").textContent=load().tokens;
      lidAngle=Math.round(parseFloat(getComputedStyle(stage.firstElementChild).backgroundPositionX)/6.25)||0;
      button.classList.remove("ready","full");
      sfx("pickup");
      close();
      showChestReceipt(receipt);
    });
    foot.append(timer,claim);
    watchChest(md,()=>{
      if(receipt)return;
      const c=accrue(),full=c.stored>=CHEST_LIMIT;
      claim.disabled=!canClaim(c);
      chestState(stage,c);
      q(".chest-clock strong").textContent=clock(c.stored);
      q(".bar i").style.width=c.stored/CHEST_LIMIT*100+"%";
      q(".chest-caption").textContent=full?"宝箱已满":claim.disabled?"积累中":"待领取";
      rewardList(loot,{gems:quantity(c.gems),stars:quantity(c.stars),loot:c.loot});
      timer.textContent=nextRoll(c);
      return full?0:1000;
    });
  };
}
