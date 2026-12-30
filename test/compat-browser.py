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
def tab(old=False,entry=url):
    page=browser.new_page(viewport={'width':960,'height':450},has_touch=True)
    page.on('pageerror',lambda e:(print(e,flush=True),errors.append(e.stack[:240])))
    page.clock.set_fixed_time(datetime.datetime(2027,1,8,12))
    if old:
        def change(route):
            path=route.request.url.split('/')[-1]
            src=(repo/'web/js'/path).read_text()
            # Same reader contract, earlier catalog. Never alter the source checkout.
            src+={'data.js':"""\nCHAR_ORDER.pop();delete CHARS.qwen; GACHA.pool.splice(GACHA.pool.findIndex(t=>t.id==='t_chain'),1);MAP_ORDER.pop();delete MAPS.lava;""",
                'petdata.js':"\nPET_ORDER.pop();delete PETS.phoenix;",'route.js':"\ndelete NPCS.altar;"}[path]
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
    p.wait_for_selector('.play-btn')
    p.wait_for_timeout(900)
def transfer():
    new=tab()
    new.evaluate("""async()=>{
      const {load,save}=await import('/js/save.js');
      const {dayKey}=await import('/js/daily.js');
      const m=load();
      Object.assign(m,{tokens:321,stash:44,chars:['deepseek','gpt','qwen'],seenUnlock:['qwen'],sel:'qwen',
        redeemedChars:{qwen:true},characterXP:{qwen:330},cores:{qwen:1},talents:{t_chain:1},
        loadout:{deepseek:['t_chain',null],qwen:['t_chain',null]},maps:{grass:3,ice:1,lava:9},playMode:{map:'lava'},
        relics:{future:{level:14}},pets:{v:2,equipped:'new',list:['dragon','phoenix'].map((id,i)=>({uid:i?'new':'old',
        id,q:2,traits:[['dmg',10],['rate',12]],stage:2,xp:200,rune:{tier:7}})),eggs:{base:3,newEgg:5},
        stats:{hatch:2},slots:[{kind:"newEgg",t0:42,dur:1234}],items:{},dex:{},dexClaim:[3,99]}});
      save();
      localStorage.setItem('ai-girls-dungeon-world-v1',JSON.stringify({v:1,mats:[9,1,2,3,4,5,6,71],opened:[88888],
        gates:[99999],fog:'',npcProgress:{altar:{level:4,done:true}},quests:{day:dayKey(),bonus:false,list:[
        {kind:'kill',b:0,n:1,prog:1,claimed:true,mat:0,npcId:'altar',gems:10,matN:1},
        {kind:'elite',n:2,prog:0,claimed:false,mat:1,gems:10,matN:1}]}}));
      localStorage.setItem('ai-girls-dungeon-home-v1',JSON.stringify({v:1,lv:{farm:2,observatory:7},future:{x:9},
        slots:[{uid:'new',mat:2,t:Date.now(),acc:5}]}));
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
      const {incubate}=await import('/js/petsave.js');
      if (!incubate('base').ok || !load().pets.slots[1]) throw Error('inactive egg was overwritten');
      const h=homeTick(homeState());h.lv.hut=1;homeSave(h);
      const w=loadWorldSave(),ws={...w,fog:new Uint8Array(4096),opened:new Set([4]),gates:new Set([3]),
        cracked:[],mats:[10,1,2,3,4,5,6],visits:2,bossDay:{},nodeDay:{},miles:[]};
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
    target=tab()
    restore(target,nextcode)
    async_probe="""async()=>{
      const {load,makeKit}=await import('/js/save.js');
      const {finishDaily,dayKey}=await import('/js/daily.js');
      const {homeState}=await import('/js/home.js');
      const {supportedQuest}=await import('/js/worldevents.js');
      const {loadWorldSave}=await import('/js/world.js');
      const w=loadWorldSave(),m=load(),h=homeState();
      const duplicate=finishDaily(dayKey(),true,7);
      return {sel:m.sel,xp:m.characterXP,kit:makeKit(m.sel),tokens:m.tokens,stash:m.stash,
        map:m.playMode.map,maps:m.maps,p:JSON.parse(localStorage.getItem('ai-girls-dungeon-v1')).pets,
        h,qs:w.quests.list.map(supportedQuest),q:w.quests.list,npc:w.npcProgress,mats:w.mats,
        relic:m.relics.future.level,opened:w.opened,gates:w.gates,duplicate};
    }"""
    def check(p):
        r=p.evaluate(async_probe)
        print('restored',r['sel'],r['map'],r['tokens'],r['xp'],flush=True)
        assert r['sel']=='qwen' and r['xp']=={'qwen':330,'deepseek':23} and r['kit']['core']==1,r
        assert r['tokens']==821 and r['stash']==44 and not r['duplicate'] and r['relic']==14
        assert r['kit']['eq']=={'t_chain':1} and r['kit']['pet']['id']=='phoenix' and r['map']=='lava' and r['maps']['lava']==9
        assert r['mats']==[10,1,2,3,4,5,6,71] and r['npc']['altar']['level']==4 and r['qs']==[True,True]
        assert r['q'][0]['claimed'] and r['q'][1]['prog']==1 and set(r['opened'])=={4,88888} and set(r['gates'])=={3,99999}
        assert r['p']['list'][0]['xp']==201 and all(x['rune']['tier']==7 for x in r['p']['list'])
        assert r['p']['slots'][0]==dict(kind='newEgg',t0=42,dur=1234) and r['p']['slots'][1]['kind']=='base'
        assert r['p']['eggs']['newEgg']==5 and r['p']['dexClaim']==[3,99]
        assert r['h']['future']['x']==9 and r['h']['slots'][0]['acc']==5 and r['h']['lv']['hut']==1
    check(target)
    target.screenshot(path=str(out/'restored.png'))
    assert not old.qwen_files,old.qwen_files
    assert old.evaluate("""async()=>{
      const {loadRun,saveRun,clearRun}=await import('/js/runsave.js');
      const key="ai-girls-dungeon-run-v1";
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
    old.reload();old.wait_for_selector('.rcard[data-cid=qwen]',state='attached')
    check(old)
    assert old.evaluate("async()=> (await import('/js/runsave.js')).loadRun()?.cfg.seed") == 123
    print('PASS dormant run, unavailable link and NPC, local checkpoint and upgrade',flush=True)
    assert old.qwen_files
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
