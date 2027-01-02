const {chromium}=require(process.env.PLAYWRIGHT_MODULE||'../.cache/qa/node_modules/playwright');
const assert=require('node:assert/strict');
(async()=>{const b=await chromium.launch({channel:'chrome',args:['--mute-audio']});try{
const p=await b.newPage({viewport:{width:804,height:360}}),errors=[];p.on('pageerror',e=>errors.push(e.message));
await p.addInitScript(()=>{localStorage.setItem('ai-girls-dungeon-v1',JSON.stringify({name:'QA',sel:'deepseek',chars:['deepseek'],tutorialSeen:true,music:false,sound:false,tokens:484,stats:{kills:0},story:{v:1,high:10,legacy:false,history:{},keep:[],pool:[],shovels:{},notices:[],tips:{pull:true},paid:{},credit:[],warehouse:true,hatched:true,compensation:[]}}));});
await p.goto(process.env.PREVIEW_URL||'http://127.0.0.1:9059/');await p.waitForSelector('.lb-welfare');
await p.evaluate(()=>window.__app.startSolo({stage:1}));await p.waitForFunction(()=>window.__app.game?.opt.stage===1&&!document.querySelector('.doors'),{timeout:30000});
await p.evaluate(()=>window.__app.game.victory());await p.waitForSelector('.modal.result');
const count=()=>p.evaluate(()=>JSON.parse(localStorage.getItem('ai-girls-dungeon-v1')).welfare?.count);
assert.equal(await count(),1);await p.evaluate(()=>window.__app.endRun(true));assert.equal(await count(),1);assert.deepEqual(errors,[]);
console.log('PASS stage win through actual Game.victory -> App.endRun -> saveManager and repeated endRun guard');
}finally{await b.close()}})().catch(e=>{console.error(e);process.exit(1)});
