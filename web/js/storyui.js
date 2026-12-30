import { mapPreview } from "./lobby.js";
import { MAPS, MAP_ORDER, pactLevel } from "./data.js";
import { load, save, settleOnce, profileCurrent } from "./save.js";
import { loadRun, offerResume } from "./runsave.js";
import { stage, stages, current, capacity, cardInfo, recipe, expanded, cost, used, milestones, rate, tickChest, quantity, takeChest } from "./campaign.js";
import { eligibleRegions, MATS } from "./world.js";
import { btn, toast, uiRoot, cardIcon } from "./ui.js";
import { el } from "./util.js";
import { iconURL } from "./icons.js";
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
function price(n) {
  const [g,s]=rate(n).map(x=>+x.toFixed(2));
  return CUR.gem()+g+" 晶石　"+CUR.star()+s+" 星砂 / 时";
}
export function showBuild(done) {
  const m=load(), s=m.story, cap=capacity(m), {body,foot,close}=sheet("跨关构筑","build-sheet");
  const rest=s.keep.slice(), picks=new Set();
  s.pool.forEach((id,i)=>{const j=rest.indexOf(id);if(j>=0){picks.add(i);rest.splice(j,1);}});
  const selected=()=>[...picks].map(i=>s.pool[i]);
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
        if(picks.has(i))picks.delete(i);
        else if(total+cost(id)>cap)return toast("已用 "+total+"/"+cap+" · 装入后 "+(total+cost(id))+"/"+cap+"，请先移除卡牌");
        else picks.add(i);
        const top=body.scrollTop; redraw(); body.scrollTop=top;
      };
      grid.append(card);
    });
    if(!s.pool.length)grid.classList.add("empty"),grid.textContent="击败主线首领后，在这里选择下关要保留的卡牌。";
    body.querySelector(".build-summary span").textContent=next?next.name+(next.gap?"还缺 "+next.text:" · 下次选卡可觉醒"):"全部觉醒";
  };
  foot.append(el("span","","点选保留，再点移除。觉醒与前置一起携带。"),btn("保存构筑","",()=>{
    if(used(selected())>cap)return toast("超出容量，请先移除卡牌");
    if(selected().some(id=>cardInfo[id].fuse===m.sel))return toast("请移除与当前角色冲突的卡牌");
    s.keep=selected(); s.pending=false; save(); close(); done?.();
  }));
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
  const cleared=Math.max(0, Math.min(10,s.high-base));
  const {body,foot,close}=sheet(MAPS[id].name+" · "+(trial?"噩梦试炼":"主线 "+(zone+1)+"/7"),"scene-sheet");
  const draw=k=>{
    const d=stage(k), old=k<=s.high, locked=trial?cleared<10:k>current(m);
    const saved=loadRun(old);
    const here=saved && (!old||saved.cfg.opt.stage===k);
    const left=el("div","scene-map",'<img alt="" src="'+mapPreview(id)+'">');
    const right=el("div","scene-detail");
    body.replaceChildren(left,right);
    if(trial){
      left.append(el("span","outline","本次 "+pactLevel(m.pact)+" 级"));
      right.append(el("b","", "最高纪录　"+(m.pactBest[id]?m.pactBest[id]+" 级":"未挑战")),
        el("div","", "战斗晶石 ×"+(1+.08*pactLevel(m.pact)).toFixed(2)),
        el("p","","七房独立挑战，主线构筑和进度保留。"));
    }else{
      const choices=el("div","level-grid");
      left.append(el("span","scene-progress","已通关 "+cleared+"/10"),choices);
      for(const q of stages(id)){
        const state=q.n<=s.high?"已通关":q.n===current(m)?"当前":"未开放";
        const cell=el("button","level-choice"+(q.n<=s.high?" clear":q.n===current(m)?" current":" locked"),q.n);
        cell.setAttribute("aria-label","第 "+q.n+" 关 "+state);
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
      const row=(title,n)=>{
        const [g,st]=rate(n).map(x=>+x.toFixed(2));
        return "<span>"+title+"</span><span>"+CUR.gem()+" "+g+"</span><span>"+CUR.star()+" "+st+"</span>";
      };
      right.append(info,el("div","stage-hint",d.hint),
        el("div","stage-rate",row("当前时产",s.high)+row("第 "+k+" 关时产",k)));
    }
    foot.replaceChildren();
    if(!trial)foot.append(el("span","stage-note",here?"已保存进度":old?"回刷保留主线进度":milestones[k]?.replaceAll("已","")||""));
    if(!trial)foot.append(btn("构筑 "+used(s.keep)+"/"+capacity(m),"blue",()=>showBuild(()=>draw(k))));
    if(here&&!trial&&!saved.victory)foot.append(btn("整关重打","gray",()=>confirmRestart(app,saved,k)));
    const action=btn(locked?"需通关第 "+(trial?base+10:k-1)+" 关":trial?"开始试炼":here?saved.victory?"领取结算":saved.retry?"首领再战":"继续第 "+(saved.game.roomIdx+1)+" 房":old?"回刷第 "+k+" 关":"开始第 "+k+" 关","",()=>{
      if(!body.isConnected)return;
      close();
      if(trial)app.startSolo({map:id,trial:true,pact:m.pact});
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
const H=3600000;
const time=ms=>Math.floor(ms/H)+" 小时 "+Math.floor(ms%H/60000)+" 分";
const label={base:"普通蛋",ur:"稀有蛋",hur:"史诗蛋",dew:"淬灵露",flow:"流彩晶",stash:"积攒点"};
const lootText=c=>Object.entries(c.loot).map(([k,n])=>(label[k]||MATS[+k.slice(3)].name)+" ×"+n).join("　");
if(typeof document!=="undefined")document.addEventListener("visibilitychange",()=>{
  if(document.hidden && document.querySelector("button.dream-chest") && profileCurrent()){accrue();save();}
});
function accrue(){
  const m=load(), c=m.story.chest, before=c?.rolls, chest=tickChest(m,Date.now(),eligibleRegions());
  if(chest && before!==chest.rolls && profileCurrent())save();
  return chest;
}
export function mountChest(island) {
  const locked=load().story.high<2;
  const button=el(locked?"span":"button","dream-chest",'<i class="chest-sprite"></i>');
  button.title="梦境宝箱"; button.setAttribute("aria-label",button.title);
  const refresh=()=>{
    if(!button.isConnected)return;
    const c=accrue();
    button.classList.toggle("ready",!!(quantity(c.gems)||quantity(c.stars)||lootText(c)));
    button.classList.toggle("full",c.stored>=24*H);
    setTimeout(refresh,5000);
  };
  // The hero sprite is a full square with transparent margins above the island.
  const center=island.parentNode;
  center.querySelector(".chest-hit")?.remove();
  const hit=el("div","chest-hit");
  hit.append(button);center.append(hit);
  if(locked){
    button.classList.add("decor");
    button.setAttribute("aria-hidden","true");button.removeAttribute("title");
    return;
  }
  refresh();
  button.onclick=()=>{
    if(document.querySelector(".chest-sheet"))return;
    sfx("click");
    let receipt=null,openedAt=0;
    const {md,body,foot,close}=sheet("梦境宝箱","chest-sheet",()=>{
      if(!receipt)return;
      // Egg rewards rebuild the lobby. Animate the replacement chest after it mounts.
      const elapsed=performance.now()-openedAt;
      const settleLid=()=>{
        const target=document.querySelector("button.dream-chest:not(.ready)");
        if(!target||matchMedia("(prefers-reduced-motion: reduce)").matches)return;
        // Closing via the header or backdrop can interrupt the opening strip.
        // Start at the matching lid position, even during the claim cooldown.
        const sprite=target.firstElementChild;
        const lid=sprite.animate([{backgroundPosition:"0% 100%"},{backgroundPosition:"50% 100%"}],
          {duration:550,easing:"steps(5,end)"});
        lid.currentTime=Math.max(0,4-Math.floor(elapsed/100))*110;
      };
      if(["base","ur","hur"].some(k=>receipt.loot[k])){
        import("./lobby.js").then(L=>{L.showLobby();settleLid();});
      }else settleLid();
    });
    body.innerHTML=`<div class="chest-stage"><i class="chest-sprite"></i><span class="outline"></span></div>
      <div class="chest-ledger"><div class="chest-clock"></div><div class="bar"><i></i></div>
      <div class="chest-rate">${price(load().story.high)}</div>
      <section class="chest-loot" aria-live="polite"></section><div class="chest-timer"></div></div>`;
    const q=k=>body.querySelector(k);
    const claim=btn("全部领取","",()=>{
      if(receipt)return close();
      if(!profileCurrent())return toast("存档已更换，请重新打开游戏");
      const c=accrue();
      if(!quantity(c.gems)&&!quantity(c.stars)&&!lootText(c))return;
      try{receipt=settleOnce(()=>takeChest(load()));}
      catch{return toast("存储空间不足，奖励仍在箱中");}
      document.querySelector(".tok").textContent=load().tokens;
      button.classList.remove("ready","full");
      claim.textContent="收下";claim.disabled=true;
      openedAt=performance.now();
      q(".chest-stage").className="chest-stage opened";
      q(".chest-stage span").textContent="已领取";
      q(".chest-clock").textContent="本次收获已入账";
      q(".chest-timer").textContent="继续积累中";
      q(".bar i").style.width="0%";
      sfx("pickup");
      const loot=q(".chest-loot");
      loot.classList.add("claimed");
      loot.innerHTML=rewards(receipt.gems,receipt.stars,lootText(receipt));
      setTimeout(()=>{if(md.isConnected){claim.disabled=false;sfx("coin");}},650);
    });
    const rewards=(g,s,rare)=>'<div>'+CUR.gem()+'晶石 <b>'+g+'</b></div><div>'+CUR.star()+'星砂 <b>'+s+'</b></div>'+
      (rare?'<small>'+rare+'</small>':'');
    foot.append(el("span","","提前领取保留稀有奖励计时"),claim);
    const tick=()=>{
      if(!md.isConnected||receipt)return;
      const c=accrue(),rare=lootText(c),a=quantity(c.gems),b=quantity(c.stars),full=c.stored>=24*H;
      claim.disabled=!a&&!b&&!rare;
      const state=full?"full":claim.disabled?"empty":"ready";
      q(".chest-stage").className="chest-stage "+state;
      q(".chest-stage span").textContent=full?"已满":claim.disabled?"积累中":"可领取";
      q(".chest-clock").textContent="已积累 "+time(c.stored)+" / 24 小时";
      q(".bar i").style.width=c.stored/(24*H)*100+"%";
      q(".chest-loot").innerHTML=rewards(a,b,rare);
      const left=4*H-c.rare;
      q(".chest-timer").textContent=full?"存储已满，领取后继续积累":"距下次稀有判定 "+(left<60000?"不足 1 分钟":time(Math.ceil(left/60000)*60000));
      setTimeout(tick,1000);
    };
    tick();
  };
}
