import {createRequire} from "node:module";import {createServer} from "node:http";import {createReadStream,statSync} from "node:fs";import path from "node:path";import assert from "node:assert/strict";
const {chromium}=createRequire(import.meta.url)(process.env.PLAYWRIGHT_MODULE||"playwright"),root=path.resolve('web');
const types={".js":"text/javascript",".html":"text/html",".css":"text/css",".json":"application/json",".woff":"font/woff",".png":"image/png",".webp":"image/webp"};
const srv=createServer((req,res)=>{let n=new URL(req.url,'http://localhost').pathname,p=path.resolve(root,'.'+(n==='/'?'/index.html':n));try{if(!p.startsWith(root+path.sep)||!statSync(p).isFile())throw 0;res.setHeader('Content-Type',types[path.extname(p)]||'application/octet-stream');createReadStream(p).pipe(res);}catch{res.writeHead(404).end();}});
await new Promise(ok=>srv.listen(0,'127.0.0.1',ok));const b=await chromium.launch({channel:process.env.CHROME_CHANNEL||'chrome'});
try{
 const p=await b.newPage({viewport:{width:804,height:360},isMobile:true,hasTouch:true}),errors=[];p.on('pageerror',e=>errors.push(e.message));
 await p.addInitScript(()=>{localStorage.setItem('ai-girls-dungeon-v1',JSON.stringify({tutorialSeen:true,chars:['deepseek','gpt'],sel:'deepseek',sound:false,music:false}));const RD=Date;window.qdate=(d)=>{window.qnow=new RD(2026,11,d,12).getTime();};window.qdate(19);window.Date=class extends RD{constructor(...a){super(...(a.length?a:[window.qnow]));}static now(){return window.qnow;}};});
 await p.goto('http://127.0.0.1:'+srv.address().port);await p.waitForSelector('.play-btn',{timeout:20000});
 const fixture=await p.evaluate(async()=>{window.S=await import('./js/save.js');window.D=await import('./js/daily.js');window.L=await import('./js/lobby.js');const T=await import('./js/titles.js');const m=S.load();m.story.high=6;m.story.notices=[];m.story.mineInvite=false;m.story.compensation=[];m.story.pending=false;m.seenUnlock=['deepseek','gpt','glm','claude','grok','qwen','doubao'];T.checkTitles();T.titleState().seen=Object.keys(T.titleState().own);
 // Pick an unowned available hero on a known date (the daily rotation must not be ownership-filtered).
 let day=19;while(m.chars.includes(D.dailyOf().cid)&&day<27)qdate(++day);
 const dd=D.dailyOf();if(m.chars.includes(dd.cid))throw Error('no locked guest date');S.save();L.showLobby();return{day,key:dd.key,cid:dd.cid,tokens:m.tokens};});
 const open=async()=>{await p.locator('.lm-tab[data-g=daily]').tap();await p.locator('.play-btn').tap();await p.locator('.daily-p').waitFor();};
 const launch=async()=>{await p.locator('.daily-p .dl-acts button').tap();await p.locator('.doors').waitFor();};
 const presented=async()=>{await p.waitForFunction(()=>__app.game?.opt.daily&&!document.querySelector('.doors')&&!__app.dailyEntryPending,{timeout:20000});};
 await open();assert.equal(await p.locator('.dl-stamp').count(),0);assert.equal(await p.evaluate(()=>D.checkedToday()),false);
 await launch();assert.equal(await p.evaluate(()=>D.checkedToday()),false);await presented();
 assert.equal(await p.evaluate(()=>D.checkedToday()),true);assert.equal(await p.evaluate(()=>S.load().tokens),fixture.tokens+200);assert.equal(await p.evaluate(()=>__app.me.cid),fixture.cid);
 assert.equal(await p.evaluate(()=>S.load().daily.days[D.dayKey()].runs),0);
 // Exit immediately, actual durable stamp is still present, returned panel clearly says already entered.
 await p.evaluate(()=>__app.toLobby());await open();assert.equal(await p.locator('.dl-stamp').count(),1);assert((await p.locator('.dl-rules').textContent()).includes('今日已进入挑战'));assert.equal(await p.locator('.daily-p .dl-acts button').textContent(),'再次挑战');
 await launch();await presented();assert.equal(await p.evaluate(()=>S.load().tokens),fixture.tokens+200);
 await p.evaluate(()=>__app.game.victory());assert.equal(await p.evaluate(()=>S.load().daily.days[D.dayKey()].win),true);const once=await p.evaluate(()=>S.load().tokens);await p.evaluate(()=>__app.endRun(true));assert.equal(await p.evaluate(()=>S.load().tokens),once);
 // A failed initialization behind closed loading doors does not create an entry receipt.
 await p.evaluate(({day})=>{__app.toLobby();qdate(day+1);const dd=D.dailyOf();window.cfg={mode:'solo',seed:dd.seed,players:[{id:1,cid:dd.cid,name:'QA',kit:S.makeKit(dd.cid)}],myId:1,opt:{map:dd.map,changes:dd.changes,daily:dd.key}};window.origBegin=__app.begin;__app.begin=()=>{throw Error('QA simulated failed load');};window.failed=__app.beginLoading(cfg).catch(()=>true);},fixture);
 await p.waitForFunction(()=>!document.querySelector('.doors'));await p.evaluate(async()=>{await failed;__app.begin=origBegin;});assert.equal(await p.evaluate(()=>D.checkedToday()),false);
 // A fresh run loading before midnight gets the actual next day's check-in after doors are removed.
 await p.evaluate(({day})=>{const dd=D.dailyOf();window.cross=__app.beginLoading({mode:'solo',seed:dd.seed,players:[{id:1,cid:dd.cid,name:'QA',kit:S.makeKit(dd.cid)}],myId:1,opt:{map:dd.map,changes:dd.changes,daily:dd.key}});qdate(day+2);},fixture);
 await presented();assert.equal(await p.evaluate(()=>D.checkedToday()),true);assert.equal(await p.evaluate(()=>S.load().daily.last),await p.evaluate(()=>D.dayKey()));assert.equal(await p.evaluate(()=>S.load().daily.streak),1);
 assert.deepEqual(errors,[]);console.log('PASS actual daily panel, no loading check-in, locked hero, first visible frame +200, immediate exit retains stamp and no result needed, repeat/clear, failed load, midnight fresh entry');
}finally{await b.close();srv.close();}
