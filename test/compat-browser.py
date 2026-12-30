"""Exercise Settings import/export against two isolated registries and the actual daily entry."""
from pathlib import Path
from http.server import SimpleHTTPRequestHandler, ThreadingHTTPServer
import os,json,threading,datetime
from playwright.sync_api import sync_playwright
repo=Path(__file__).resolve().parents[1]
out=Path(os.getenv('OUT',repo/'.cache/compat'))
out.mkdir(parents=True,exist_ok=True)
class Handler(SimpleHTTPRequestHandler):
    def __init__(self,*a,**kw):super().__init__(*a,directory=str(repo/'web'),**kw)
    def log_message(self,*args):pass
server=ThreadingHTTPServer(('127.0.0.1',0),Handler)
threading.Thread(target=server.serve_forever,daemon=True).start()
url=f'http://127.0.0.1:{server.server_port}/'
errors=[]
def future_catalog(page):
    # Simulate a build that registers a previously opaque module, without
    # adding a new storage key to any shipping build.
    def register(route):
        src=(repo/'web/js/savemodules.js').read_text()
        route.fulfill(body=src.replace("Object.freeze([", """Object.freeze([
          {id:'future',version:8,optional:true,key:'test-moon',validate:d=>Number.isFinite(d.moon?.balance)},""",1),
          content_type='text/javascript')
    page.route('**/js/savemodules.js',register)
def tab(old=False,entry=url,future=False):
    page=browser.new_page(viewport={'width':960,'height':450},has_touch=True)
    page.on('pageerror',lambda e:(print(e,flush=True),errors.append(e.stack[:240])))
    page.clock.set_fixed_time(datetime.datetime(2027,1,8,12))
    if future:future_catalog(page)
    if old:
        def change(route):
            path=route.request.url.split('/')[-1]
            src=(repo/'web/js'/path).read_text()
            # Same reader contract, earlier catalog. Never alter the source checkout.
            src+={'data.js':"""\nCHAR_ORDER.pop();delete CHARS.qwen; CARDS.splice(CARDS.findIndex(c=>c.id==='kill_boom'),1);GACHA.pool.splice(GACHA.pool.findIndex(t=>t.id==='u_kill_boom'),1); GACHA.pool.splice(GACHA.pool.findIndex(t=>t.id==='t_chain'),1);MAP_ORDER.pop();delete MAPS.lava;""",
                'petdata.js':"\nPET_ORDER.pop();delete PETS.phoenix; SKIN_POOL.dragon.splice(SKIN_POOL.dragon.indexOf('gold'),1);",'route.js':"\ndelete NPCS.altar;"}[path]
            route.fulfill(body=src,content_type='text/javascript')
        for f in ['data','petdata','route']:page.route('**/js/'+f+'.js',change)
        page.qwen_files=[]
        page.on('request',lambda r:page.qwen_files.append(r.url) if '/heroes/qwen/' in r.url else None)
    page.add_init_script("""if(!localStorage.getItem('ai-girls-dungeon-v1'))localStorage.setItem('ai-girls-dungeon-v1',
      JSON.stringify({chars:['deepseek','gpt'],sel:'deepseek',tokens:11,name:'回归',tutorialSeen:true,sound:false,music:false}))""")
    print('enter',entry,old,flush=True)
    page.goto(entry,timeout=180000)
    page.wait_for_selector('.play-btn',timeout=20000 if entry==url else 180000)
    page.wait_for_timeout(950)
    return page
def open_save(p,action):
    if p.locator(".ttl-new button").count():p.locator(".ttl-new button").first.click()
    p.locator(".set-btn").click()
    p.get_by_role('button',name=action+'存档',exact=True).click()
def export(p):
    open_save(p,'导出')
    return p.locator('.save-code').input_value()
def restore(p,code):
    print('restore',flush=True)
    open_save(p,'导入')
    ta=p.locator('.save-code')
    before=p.evaluate('JSON.stringify(localStorage)')
    ta.fill(code[:-6])
    p.wait_for_timeout(320)
    assert p.get_by_role('button',name='覆盖存档').is_disabled()
    assert p.evaluate('JSON.stringify(localStorage)')==before
    ta.fill(code)
    p.get_by_role('button',name='覆盖存档').click()
    with p.expect_navigation():p.get_by_role('button',name='确认覆盖').click()
    p.wait_for_selector('.play-btn',timeout=120000)
    p.wait_for_timeout(900)
def transfer():
    new=tab()
    new.evaluate("""async()=>{
      const {load,save}=await import('/js/save.js');
      const {dayKey}=await import('/js/daily.js');
      const m=load();
      Object.assign(m,{tokens:321,stash:44,chars:['deepseek','gpt','qwen'],seenUnlock:['qwen'],sel:'qwen',
        redeemedChars:{qwen:true},characterXP:{qwen:330},cores:{qwen:1},talents:{t_chain:1,u_kill_boom:1},cards:['kill_boom'],
        loadout:{deepseek:['t_chain',null],qwen:['t_chain',null]},maps:{grass:3,ice:1,lava:9},playMode:{map:'lava'},
        wallet:{moon:67},relics:{future:{level:14}},pets:{v:2,equipped:'new',list:['dragon','phoenix'].map((id,i)=>({uid:i?'new':'old',
        id,q:2,traits:[['dmg',10],['rate',12]],stage:2,xp:200,rune:{tier:7}})),eggs:{base:3,newEgg:5},
        stats:{hatch:2},slots:[{kind:"newEgg",t0:42,dur:1234}],items:{},dex:{},dexClaim:[3,99]}});
      save();
      localStorage.setItem('ai-girls-dungeon-world-v1',JSON.stringify({v:1,matIds:['moon','ice','grass','lava','isle','desert','forest','cloud'],mats:[71,1,9,2,3,4,5,6],opened:[88888],
        gates:[99999],fog:'',npcProgress:{altar:{level:4,done:true}},quests:{day:dayKey(),bonus:false,list:[
        {kind:'kill',b:0,n:1,prog:1,claimed:true,mat:2,matId:'grass',npcId:'altar',gems:10,matN:1},
        {kind:'elite',n:2,prog:0,claimed:false,mat:1,gems:10,matN:1}]}}));
      localStorage.setItem('ai-girls-dungeon-home-v1',JSON.stringify({v:1,lv:{farm:2,observatory:7},future:{x:9},
        slots:[{uid:'new',mat:3,matId:'lava',t:Date.now(),acc:5},
               {uid:'drop',mat:1,t:Date.now(),acc:2}]}));
      const {saveManager}=await import('/js/savemanager.js');
      const snap=saveManager.collect(),v=snap.modules.main.data.pets;
      snap.modules.main.data.mine={stars:100};
      v.slots[2]={kind:'base',dur:900000,t0:Date.now(),extra:{tag:7}};
      v.v=3;v.items={ur:1,moonShard:8};v.stats.future={won:17};
      v.list[0].skin='gold';v.list[0].traits[0].push({rank:4});
      v.dex={dragon:{skins:['gold'],notes:{moon:87}}};
      v.list.push({uid:'drop',id:'fox',xp:210,stage:1,q:2,traits:[['dmg',1],['rate',1]]});
      snap.modules.future={version:8,data:{moon:{balance:45,claimed:['a']}}};
      snap.modules.main.tag={schema:'test'};
      saveManager.apply({snapshot:snap});
    }""")
    new.reload();new.wait_for_selector('.play-btn');new.wait_for_timeout(1200)
    code=export(new)
    old=tab(True)
    restore(old,code)
    assert old.locator('.rcard[data-cid=qwen]').count()==0
    old.screenshot(path=str(out/'older.png'))
    result=old.evaluate("""async()=>{
      const {load,save,makeKit,grantCharacterXP}=await import('/js/save.js');
      const {finishDaily,dayKey}=await import('/js/daily.js');
      const {homeState,homeSave,homeTick}=await import('/js/home.js');
      const {supportedQuest,questBump}=await import('/js/worldevents.js');
      const {loadWorldSave,worldSaveNow}=await import('/js/world.js');
      const {incubate,releasePet,useItem,claimDex,speedSlot}=await import('/js/petsave.js');
      if (!incubate('base').ok || !load().pets.slots[1]) throw Error('inactive egg was overwritten');
      if (!speedSlot(2).ok || speedSlot(2).ok)throw Error('acceleration repeat');
      const h=homeTick(homeState());
      if(!useItem('drop').ok || !releasePet('drop').ok || releasePet('drop').ok || claimDex(3).ok)
        throw Error('item, release or duplicate reward');
      homeTick(h);h.lv.hut=1;homeSave(h);
      if (localStorage.getItem('test-moon') || localStorage.getItem('future')) throw Error('foreign storage key');
      if (load().cards.includes('kill_boom') || load().pets.items.moonShard || load().pets.list[0].skin)
        throw Error('unavailable resources exposed');
      const w=loadWorldSave(),ws={...w,fog:new Uint8Array(4096),opened:new Set([4]),gates:new Set([3]),
        cracked:[],mats:[10,1,2,3,4,5,6],visits:2,bossDay:{},nodeDay:{},miles:[]};
      if(w.mats[0]!==9 || w.mats[7]!==71)throw Error('material identity');
      questBump(ws,'elite');
      worldSaveNow({ws,players:[],map:{}});
      const m=load();m.pets.list[0].xp+=1;grantCharacterXP('deepseek',23);
      finishDaily(dayKey(),true,7);finishDaily(dayKey(),true,7);save();
      return [m.sel,m.chars,m.playMode.map,m.pets.list.length,makeKit(m.sel).eq,m.pets.equipped,
        m.tokens,h.slots.length,ws.quests.list.map(supportedQuest)];
    }""")
    assert result==['deepseek',['deepseek','gpt'],'grass',1,{},None,821,0,[False,True]],result
    old.locator('.play-btn').click()
    old.wait_for_function("window.__app?.me?.cid==='deepseek' && __app.game.map")
    old.wait_for_timeout(1000)
    old.keyboard.down("j")
    old.wait_for_function('__app.me.atkCount>0')
    old.keyboard.up("j")
    old.reload();old.wait_for_selector(".play-btn");old.wait_for_timeout(900)
    nextcode=export(old)
    if os.getenv('BRIDGE_URL'):
        bridge=tab(entry=os.environ['BRIDGE_URL'])
        restore(bridge,nextcode)
        bridge.screenshot(path=str(out/'bridge.png'))
        nextcode=export(bridge)
        print('PASS built Settings import, reload and re-export',flush=True)
    target=tab(future=True)
    restore(target,nextcode)
    async_probe="""async()=>{
      const {load,makeKit}=await import('/js/save.js');
      const {finishDaily,dayKey}=await import('/js/daily.js');
      const {homeState}=await import('/js/home.js');
      const {supportedQuest}=await import('/js/worldevents.js');
      const {loadWorldSave}=await import('/js/world.js');
      const w=loadWorldSave(),m=load(),h=homeState();
      const {saveManager}=await import('/js/savemanager.js');
      const snap=saveManager.collect();
      if (JSON.parse(localStorage.getItem("test-moon"))?.moon.balance!==45) throw Error('missing registered module');
      const duplicate=finishDaily(dayKey(),true,7);
      return {module:snap.modules.future,tag:snap.modules.main.tag,wallet:m.wallet,dispatch:snap.modules.home.data.slots,
        matIds:w.matIds,sel:m.sel,xp:m.characterXP,kit:makeKit(m.sel),tokens:m.tokens,stash:m.stash,
        map:m.playMode.map,maps:m.maps,p:JSON.parse(localStorage.getItem('ai-girls-dungeon-v1')).pets,
        h,qs:w.quests.list.map(supportedQuest),q:w.quests.list,npc:w.npcProgress,mats:w.mats,
        relic:m.relics.future.level,opened:w.opened,gates:w.gates,duplicate};
    }"""
    def check(p):
        r=p.evaluate(async_probe)
        print('restored',r['sel'],r['map'],r['tokens'],r['xp'],flush=True)
        pets=r['p']
        print('round trip',dict(v=pets['v'],traits=pets['list'][0]['traits'],uids=[p['uid'] for p in pets['list']],
            dispatch=[s['uid'] for s in r['dispatch']],dex=pets['dex']['dragon'],mats=r['mats'],ids=r['matIds'],
            wallet=r['wallet'],items=pets['items'],module=r['module']),flush=True)
        assert r['module']==dict(version=8,data=dict(moon=dict(balance=45,claimed=['a']))) and r['tag']==dict(schema='test')
        assert r['wallet']==dict(moon=67) and 'kill_boom' in r['kit']['cards']
        assert pets['items']['ur']==0 and pets['items']['moonShard']==8 and pets['eggs']['base']==2
        assert {p['uid'] for p in pets['list']}=={'old','new'} and [s['uid'] for s in r['dispatch']]==['new']
        assert pets['list'][0]['skin']=='gold' and pets['dex']['dragon']==dict(skins=['gold'],notes=dict(moon=87))
        assert pets['v']==3 and pets['stats']['future']==dict(won=17) and pets['list'][0]['traits'][0][2]==dict(rank=4)
        assert r['h']['slots'][0]['mat']==2 and r['q'][0]['mat']==0
        assert dict(zip(r['matIds'],r['mats']))==dict(grass=10,ice=1,lava=2,isle=3,desert=4,forest=5,cloud=6,moon=71)
        assert r['sel']=='qwen' and r['xp']=={'qwen':330,'deepseek':23} and r['kit']['core']==1,r
        assert r['tokens']==821 and r['stash']==44 and not r['duplicate'] and r['relic']==14
        assert r['kit']['eq']=={'t_chain':1} and r['kit']['pet']['id']=='phoenix' and r['map']=='lava' and r['maps']['lava']==9
        assert r['mats']==[10,1,2,3,4,5,6,71] and r['npc']['altar']['level']==4 and r['qs']==[True,True]
        assert r['q'][0]['claimed'] and r['q'][1]['prog']==1 and set(r['opened'])=={4,88888} and set(r['gates'])=={3,99999}
        assert r['p']['list'][0]['xp']==201 and all(x['rune']['tier']==7 for x in r['p']['list'])
        assert r['p']['slots'][2]['extra']==dict(tag=7)
        assert r['p']['slots'][0]==dict(kind='newEgg',t0=42,dur=1234) and r['p']['slots'][1]['kind']=='base'
        assert r['p']['eggs']['newEgg']==5 and r['p']['dexClaim']==[3,99]
        assert r['h']['future']['x']==9 and r['h']['slots'][0]['acc']==5 and r['h']['lv']['hut']==1
    check(target)
    target.screenshot(path=str(out/'restored.png'))
    assert not old.qwen_files,old.qwen_files
    assert old.evaluate("""async()=>{
      const {loadRun,saveRun,clearRun}=await import('/js/runsave.js');
      const key="ai-girls-dungeon-run-v1";
      const {restoreRun}=await import('/js/runsave.js');
      const saved={v:1,extra:{a:1},cfg:{seed:89,opt:{map:'grass',trail:{n:2}},players:[{cid:'gpt',custom:{n:3}}]},
        game:{roomIdx:1,runStats:{extra:{n:4}},custom:{n:5}},player:{st:{extra:{n:6}},custom:{n:7},coins:51}};
      localStorage.setItem(key,JSON.stringify(saved));
      const d=loadRun(),app={cfg:d.cfg,game:{mode:'solo',roomDef:()=>({}),loadRoom(){}},me:{}};
      restoreRun(app,d);
      if(app.game.custom || app.me.custom)return false;
      app.me.coins-=38;app.game.roomIdx++;saveRun(app);
      const next=loadRun();
      if(next.player.coins!==13 || next.game.roomIdx!==2 || next.extra.a!==1 ||
        next.cfg.opt.trail.n!==2 || next.cfg.players[0].custom.n!==3 || next.game.runStats.extra.n!==4 ||
        next.game.custom.n!==5 || next.player.st.extra.n!==6 || next.player.custom.n!==7)return false;
      clearRun();if(localStorage.getItem(key))return false;
      const prior={v:1,cfg:{players:[{cid:'deepseek'}],seed:123},game:{roomIdx:2},player:{links:['qwen']}};
      localStorage.setItem(key,JSON.stringify(prior));
      if(loadRun())return false;
      prior.player.links=[];prior.game.npcId="altar";
      localStorage.setItem(key,JSON.stringify(prior));
      if(loadRun())return false;
      prior.cfg.players[0].cid="qwen";
      localStorage.setItem(key,JSON.stringify(prior));
      clearRun();
      saveRun({game:{mode:'solo',roomIdx:1},cfg:{players:[{cid:'deepseek'}],seed:456},me:{hp:5}});
      if(loadRun()?.cfg.seed!==456)return false;
      clearRun();
      return loadRun()===null && localStorage.getItem(key)===JSON.stringify(prior);
    }""")
    old.unroute_all()
    future_catalog(old)
    old.reload();old.wait_for_selector('.rcard[data-cid=qwen]',state='attached')
    check(old)
    assert old.evaluate("async()=> (await import('/js/runsave.js')).loadRun()?.cfg.seed") == 123
    print('PASS nested run fields, coin spend, ended run, unavailable link and NPC, local checkpoint and upgrade',flush=True)
    assert old.qwen_files
    for p in (old,target):
        assert p.evaluate("""async()=>{
          const {saveManager}=await import('/js/savemanager.js');
          const r=JSON.parse(localStorage.getItem('test-moon'));
          r.moon.balance-=9;
          localStorage.setItem('test-moon',JSON.stringify(r));
          if(saveManager.collect().modules.future.data.moon.balance!==36)return false;
          localStorage.removeItem('test-moon');
          return saveManager.collect().modules.future.data===null;
        }""")
    assert target.evaluate("""async()=>{
      const {hatchSlot,incubate}=await import('/js/petsave.js');
      const {saveManager}=await import('/js/savemanager.js');
      if(!hatchSlot(2) || hatchSlot(2) || !incubate('base').ok) return false;
      const out=saveManager.collect().modules.main.data;
      return out.mine.stars===50 && !out.pets.slots[2].extra && out.pets.eggs.base===1;
    }""")
    print('PASS accelerated slot metadata, hatch once and reuse without stale fields',flush=True)
    print('PASS registered v8 module restored, spent and deleted without resurrection',flush=True)
    print('PASS Settings new -> reduced catalog -> play, save, export -> new + in-place upgrade',flush=True)
def battle(entry):
    page=tab(entry=entry)
    page.locator('.lm-dots >> text=每日').click()
    page.locator('.play-btn').click()
    page.wait_for_selector('.daily-p')
    assert 'qwen' in page.locator('.dl-hero').get_attribute('src')
    page.screenshot(path=str(out/'daily.png'))
    page.get_by_role('button',name='开始挑战').click()
    page.wait_for_function("window.__app?.me?.cid==='qwen'&&__app.game.map&&__dbg.input.enabled",timeout=60000)
    page.wait_for_timeout(650)
    result=page.evaluate("""()=>{
      const app=__app,g=app.game,p=app.me,m=g.map;
      app.paused=true;g.enemies=[];g.bullets=[];g.phase='fight';g.waveDelay=999;
      const x=112,y=176, at=i=>5*m.W+i;
      p.x=x;p.y=y;p.st.crit=0;p.face=0;p.st.range=1;p.input={atk:true,aim:0};
      m.t.fill(0);m.mud.fill(0);m.crates={};m.spikes=[];m.groundDirty=true;
      const spawn=(kind,dx)=>{const e=g.spawnEnemy(kind,x+dx,y,false,0);e.hp=e.maxHp=1000;e.spawnT=0;e.stunT=99;return e;};
      const shoot=()=>{
        p.atkCd=0;p.input={atk:true,aim:0};g.updatePlayer(p,1/60);
        const b=g.bullets.find(b=>b.kind==='qwen');
        if(!b)throw Error('no blade '+p.atkCount);
        for(let i=0;i<180&&!b.back;i++)g.updateBullets(1/120);
        return b;
      };
      const b=shoot();p.x-=30;
      m.t[at(7)]=1;m.t[at(8)]=4;m.t[at(5)]=5;
      m.crates[at(8)]={hp:15};m.crates[at(5)]={hp:3};
      let explosions=0;const orig=g.explodeAt;g.explodeAt=function(...args){explosions++;return orig.apply(this,args)};
      const e=spawn('boss_eye',195),f=spawn('slime_blue',9);
      for(let i=0;i<180&&g.bullets.includes(b);i++)g.updateBullets(1/120);
      const ret=[m.crates[at(8)].hp,m.t[at(5)],explosions,m.t[at(7)],!g.bullets.includes(b),
        Math.hypot(b.x-p.x,b.y+20-p.y)<7,e.hp<1000,f.hp<1000];
      g.enemies=[];g.bullets=[];g.quills=[];p.x=x;p.y=y;p.st.crit=0;
      const boss=spawn('boss_eye',190),mob=spawn('slime_blue',166),far=spawn('slime_blue',290);
      p.ult=1;p.input={ult:true};g.updatePlayer(p,1/60);
      const fans=g.quills.filter(f=>f.type==='seek');
      const lock=[fans.length,new Set(fans.map(f=>f.e.id)).size,fans.some(f=>f.e===far),p.ult];
      for(let i=0;i<130;i++)g.update(1/60);
      g.enemies=[far];far.x=p.x+290;far.y=p.y;p.ult=1;p.input={ult:true};g.updatePlayer(p,1/60);
      return {ret,lock,hits:[boss.hp<1000,mob.hp<1000,far.hp===1000],charge:p.ult};
    }""")
    print('daily battle',result,flush=True)
    assert result==dict(ret=[12,0,1,1,True,True,True,True],lock=[6,2,False,0],hits=[True]*3,charge=1)

with sync_playwright() as w:
    browser=w.chromium.launch(channel='chrome')
    if not os.getenv("BATTLE_ONLY"):transfer()
    battle(os.getenv("GAME_URL",url))
    assert not errors,errors
    browser.close()
server.shutdown()
