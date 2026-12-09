const http=require('http'),fs=require('fs'),path=require('path'),assert=require('assert');
const {chromium,devices}=require('playwright');
// Draaien: node tests/hoeveelheid.test.js (vanuit de map van de app)
const root=path.join(__dirname,'..');
const types={'.html':'text/html','.js':'text/javascript','.css':'text/css','.json':'application/json','.png':'image/png'};
const srv=http.createServer((q,r)=>{const f=path.join(root,q.url.split('?')[0]==='/'?'index.html':q.url.split('?')[0]);fs.readFile(f,(e,d)=>{if(e){r.writeHead(404);r.end();return}r.writeHead(200,{'content-type':types[path.extname(f)]||'application/octet-stream'});r.end(d)})});
(async()=>{
  await new Promise(r=>srv.listen(0,r));const url='http://localhost:'+srv.address().port+'/index.html';
  const b=await chromium.launch(),c=await b.newContext({...devices['iPhone 14'],serviceWorkers:'block'}),p=await c.newPage();
  const errs=[];p.on('pageerror',e=>errs.push(e.message));
  await p.goto(url);await p.click('#hcal');
  await p.evaluate(()=>{const t=Date.now();entries.push(
    {id:1,d:dkey(day),t:atTime(8,0),name:'boterham',amt:'2 × boterham (70 g)',kcal:160,sc:'g',cat:'brood',count:2,unit:'boterham',per:35,liq:false,m:{p:6,c:28,f:2}},
    {id:2,d:dkey(day),t:atTime(12,30),name:'kip',amt:'200 g',kcal:300,sc:'g',cat:'vlees',m:{p:54,c:0,f:10}},
    {id:3,d:dkey(day),t:atTime(18,0),name:'lasagne',amt:'1 × portie',kcal:600,sc:'m',cat:'eigen'});save('cal.entries',entries);render()});
  const tot=async()=>+(await p.textContent('#total')).replace(/\D/g,'');
  assert.strictEqual(await tot(),1060);
  const open=async id=>{await p.evaluate(i=>edit(i),id);await p.waitForSelector('#eq')};
  // stuks: + maakt 3 boterhammen
  await open(1);await p.click('#eplus');assert.strictEqual(await p.inputValue('#ek'),'240');
  
  await p.click('#eok');await p.waitForTimeout(300);
  let e=await p.evaluate(()=>entries.find(x=>x.id===1));assert.strictEqual(e.count,3);assert.strictEqual(e.amt,'3 × boterham (105 g)');assert.strictEqual(e.m.p,9);
  // gram: typ 150
  await open(2);await p.fill('#eq','150');assert.strictEqual(await p.inputValue('#ek'),'225');await p.click('#eok');await p.waitForTimeout(300);
  e=await p.evaluate(()=>entries.find(x=>x.id===2));assert.strictEqual(e.amt,'150 g');assert.strictEqual(e.kcal,225);assert.strictEqual(e.m.p,40.5);
  // portie: ½ en sluiten zonder opslaan verandert niets
  await open(3);await p.click('#eqc button[data-f="0.5"]');assert.strictEqual(await p.inputValue('#ek'),'300');await p.click('#sx');await p.waitForTimeout(300);
  e=await p.evaluate(()=>entries.find(x=>x.id===3));assert.strictEqual(e.kcal,600);
  await open(3);await p.click('#eqc button[data-f="1.5"]');await p.click('#eok');await p.waitForTimeout(300);
  e=await p.evaluate(()=>entries.find(x=>x.id===3));assert.strictEqual(e.amt,'1,5 × portie');assert.strictEqual(e.kcal,900);
  await open(3);assert.strictEqual(await p.inputValue('#eq'),'1,5');await p.click('#emin');await p.click('#eok');await p.waitForTimeout(300);
  e=await p.evaluate(()=>entries.find(x=>x.id===3));assert.strictEqual(e.kcal,750);assert.strictEqual(e.amt,'1,25 × portie');
  assert.strictEqual(await tot(),240+225+750);
  // via momentscherm
  await p.evaluate(()=>momentSheet(momentOf(entries.find(x=>x.id===2))));await p.waitForTimeout(300);await p.click('#logrows .row[data-id="2"] .t');await p.waitForSelector('#eq');
  
  assert.deepStrictEqual(errs,[]);console.log('OK');await b.close();srv.close();
})().catch(e=>{console.error(e);process.exit(1)});
