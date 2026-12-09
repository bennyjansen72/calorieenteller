const http=require('http'),fs=require('fs'),path=require('path'),assert=require('assert');
const {chromium,devices}=require('playwright');
// Draaien: node tests/producten.test.js (vanuit de map van de app). Producten kiezen bij 'Wat heb je gegeten'.
const root=path.join(__dirname,'..');
const types={'.html':'text/html','.js':'text/javascript','.css':'text/css','.json':'application/json','.png':'image/png'};
const srv=http.createServer((q,r)=>{const f=path.join(root,q.url.split('?')[0]==='/'?'index.html':q.url.split('?')[0]);fs.readFile(f,(e,d)=>{if(e){r.writeHead(404);r.end();return}r.writeHead(200,{'content-type':types[path.extname(f)]||'application/octet-stream'});r.end(d)})});
const shot=process.argv[2];
(async()=>{
  await new Promise(r=>srv.listen(0,r));const url='http://localhost:'+srv.address().port+'/index.html';
  const b=await chromium.launch(),c=await b.newContext({...devices['iPhone 14'],serviceWorkers:'block',colorScheme:'dark'}),p=await c.newPage();
  const errs=[];p.on('pageerror',e=>errs.push(e.message));
  await c.addInitScript(()=>{ if(localStorage.getItem('seeded'))return; localStorage.setItem('seeded','1');
    localStorage.setItem('cal.bonnen',JSON.stringify([{id:'b1',s:'Albert Heijn',d:'2026-12-08',t:1,l:[{n:'Griekse yoghurt',p:2.49,q:1},{n:'Kattenvoer',p:3.1,q:1},{n:'Halfvolle melk',p:1.19,q:1,m:1000,u:'ml'},{n:'Fuze tea perzik hibiscus',p:2.29,q:1,m:1500,u:'ml'}]}]));
    localStorage.setItem('cal.prodnut',JSON.stringify({'griekse yoghurt':{n:'Griekse yoghurt',code:'1',v:{kcal:121,prot:4.5,carb:3.5,fat:10,sat:7,sug:3.5},serving:150,t:1},
      'pindakaas':{n:'Pindakaas',code:'2',v:{kcal:620,prot:25,carb:12,fat:50},serving:null,qty:'350 g',t:2}}))});
  await p.goto(url);await p.click('#hcal');
  // via + > Producten
  await p.click('#addbtn');await p.click('#ad-prod');await p.waitForSelector('#pq');
  const rows=await p.$$eval('#pres .prow b',x=>x.map(e=>e.textContent));
  assert.ok(rows.includes('Griekse yoghurt')&&rows.includes('Pindakaas')&&rows.includes('Kattenvoer'),rows.join());
  if(shot)await p.screenshot({path:shot+'-lijst.png'});
  await p.fill('#pq','yog');assert.deepStrictEqual(await p.$$eval('#pres .prow b',x=>x.map(e=>e.textContent)),['Griekse yoghurt']);
  await p.click('#pres .prow');await p.waitForSelector('#pqv');
  assert.strictEqual(await p.inputValue('#pqv'),'150');assert.strictEqual(await p.textContent('#pres2'),'182 kcal');
  await p.click('#pqc button[data-f="2"]');assert.strictEqual(await p.inputValue('#pqv'),'300');assert.strictEqual(await p.textContent('#pres2'),'363 kcal');
  await p.fill('#pqv','200');assert.strictEqual(await p.textContent('#pres2'),'242 kcal');
  if(shot)await p.screenshot({path:shot+'-hoeveel.png'});
  await p.click('#pok');await p.waitForTimeout(300);
  let e=await p.evaluate(()=>entries[entries.length-1]);
  assert.strictEqual(e.name,'Griekse yoghurt');assert.strictEqual(e.amt,'200 g');assert.strictEqual(e.kcal,242);assert.deepStrictEqual(e.m,{p:9,c:7,f:20});assert.strictEqual(e.sc,'s');
  // achteraf aanpassen werkt ook (v4.19)
  await p.evaluate(id=>edit(id),e.id);await p.waitForSelector('#eq');await p.fill('#eq','100');assert.strictEqual(await p.inputValue('#ek'),'121');await p.click('#sx');await p.waitForTimeout(300);
  // tijdens typen: chip uit Producten
  await p.fill('#txt','pinda');await p.waitForSelector('.chips .pchip');
  if(shot)await p.screenshot({path:shot+'-chip.png'});
  await p.click('.chips .pchip');await p.waitForSelector('#pqv');assert.strictEqual(await p.inputValue('#pqv'),'100');
  assert.strictEqual(await p.$eval('#psc .sel',x=>x.dataset.s),'m');
  await p.click('#pok');await p.waitForTimeout(300);
  e=await p.evaluate(()=>entries[entries.length-1]);assert.strictEqual(e.kcal,620);assert.strictEqual(await p.inputValue('#txt'),'');
  // melk: schatting uit de ingebouwde lijst, in ml
  await p.click('#addbtn');await p.click('#ad-prod');await p.fill('#pq','melk');await p.click('#pres .prow');await p.waitForSelector('#pqv');
  assert.strictEqual(await p.textContent('.qstep .qv b'),'ml');assert.ok((await p.textContent('#sheet p')).startsWith('± '));await p.click('#sx');await p.waitForTimeout(300);
  // calorieën onbekend -> invullen en bewaren in Producten
  await p.click('#addbtn');await p.click('#ad-prod');await p.fill('#pq','fuze');await p.click('#pres .prow');await p.waitForSelector('#pk100');
  if(shot)await p.screenshot({path:shot+'-onbekend.png'});
  await p.click('#pok');await p.waitForTimeout(200);assert.ok(await p.$('#pk100'),'zonder kcal niet toevoegen');
  await p.fill('#pk100','18');await p.fill('#pqv','250');await p.click('#pok');await p.waitForTimeout(300);
  e=await p.evaluate(()=>entries[entries.length-1]);assert.strictEqual(e.amt,'250 ml');assert.strictEqual(e.kcal,45);
  const n=await p.evaluate(()=>JSON.parse(localStorage.getItem('cal.prodnut'))['fuze tea perzik hibiscus']);assert.strictEqual(n.v.kcal,18);assert.ok(n.own);
  // volgende keer onthoudt hij 250 ml en de calorieën
  await p.click('#addbtn');await p.click('#ad-prod');await p.fill('#pq','fuze');await p.click('#pres .prow');await p.waitForSelector('#pqv');
  assert.strictEqual(await p.inputValue('#pqv'),'250');assert.ok(!(await p.$('#pk100')));
  assert.deepStrictEqual(errs,[]);console.log('OK');await b.close();srv.close();
})().catch(e=>{console.error(e);process.exit(1)});
