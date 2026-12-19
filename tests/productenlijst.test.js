const http=require('http'),fs=require('fs'),path=require('path'),assert=require('assert');
const {chromium,devices}=require('playwright');
// Draaien: node tests/productenlijst.test.js [screenshot-prefix]. Producten per soort, met knoppen naar boodschappen en calorieën (v4.26).
const root=path.join(__dirname,'..');
const types={'.html':'text/html','.js':'text/javascript','.css':'text/css','.json':'application/json','.png':'image/png'};
const srv=http.createServer((q,r)=>{const f=path.join(root,q.url.split('?')[0]==='/'?'index.html':q.url.split('?')[0]);fs.readFile(f,(e,d)=>{if(e){r.writeHead(404);r.end();return}r.writeHead(200,{'content-type':types[path.extname(f)]||'application/octet-stream'});r.end(d)})});
const shot=process.argv[2];
(async()=>{
  await new Promise(r=>srv.listen(0,r));const url='http://localhost:'+srv.address().port+'/index.html';
  const b=await chromium.launch(),c=await b.newContext({...devices['iPhone 14'],serviceWorkers:'block',colorScheme:'light'}),p=await c.newPage();
  const errs=[];p.on('pageerror',e=>errs.push(e.message));
  await c.addInitScript(()=>{ if(localStorage.getItem('seeded'))return; localStorage.setItem('seeded','1');
    localStorage.setItem('cal.bonnen',JSON.stringify([{id:'b1',s:'Albert Heijn',d:'2026-12-08',t:1,l:[{n:'Griekse yoghurt',p:2.49,q:1},{n:'Kattenvoer',p:3.1,q:1},{n:'Halfvolle melk',p:1.19,q:1,m:1000,u:'ml'},{n:'Bananen',p:1.69,q:1},{n:'Volkoren brood',p:2.19,q:1},{n:'Kipfilet',p:5.49,q:1},{n:'Jonge kaas plakken',p:3.29,q:1},{n:'Achterham',p:1.99,q:1},{n:'Kipfilet plakjes',p:1.89,q:1},{n:'Hagelslag puur',p:2.15,q:1},{n:'Havermout',p:1.29,q:1},{n:'AH Bananen',p:1.79,q:1},{n:'Lactofree melk',p:1.65,q:1},{n:'Coca cola',p:2.49,q:1,m:1500,u:'ml'},{n:'Coca cola blikjes',p:5.49,q:1,m:1980,u:'ml',st:6}]},
      {id:'b2',s:'Jumbo',d:'2026-12-12',t:2,l:[{n:'Halfvolle melk',p:1.15,q:1,m:1000,u:'ml'},{n:'Bananen',p:1.59,q:1},{n:'Cola zero',p:2.39,q:1,m:1500,u:'ml'},{n:'Lactofree halfvolle melk',p:1.69,q:1},{n:'Coca cola',p:2.39,q:1,m:1500,u:'ml'},{n:'Coca cola',p:0.99,q:1,m:330,u:'ml'}]}]));
    localStorage.setItem('cal.prodnut',JSON.stringify({'griekse yoghurt':{n:'Griekse yoghurt',code:'1',v:{kcal:121,prot:4.5,carb:3.5,fat:10,sat:7,sug:3.5},serving:150,t:1},
      'pindakaas':{n:'Pindakaas',code:'2',v:{kcal:620,prot:25,carb:12,fat:50},serving:null,qty:'350 g',t:2}}));
    localStorage.setItem('cal.entries',JSON.stringify([1,2,3].map(i=>({id:i,d:'2026-12-1'+i,t:i,name:'Kipfilet',kcal:150,sc:'g',cat:'eigen'})).concat([{id:9,d:'2026-12-14',t:9,name:'bananen',kcal:90,sc:'g',cat:'fruit'}])))});
  await p.goto(url);await p.click('#hbon');await p.waitForSelector('#bnlist h2.aisle');
  // dubbele producten: vragen of ze samen moeten (v4.29)
  await p.waitForSelector('.bn-dup');
  let dup=await p.textContent('.bn-dup p');assert.ok(dup.includes('AH Bananen')&&dup.includes('Bananen'),dup);
  if(shot){await p.waitForTimeout(700);await p.evaluate(()=>scrollTo(0,330));await p.waitForTimeout(200);await p.screenshot({path:shot+'-dubbel.png'});await p.evaluate(()=>scrollTo(0,0))}
  await p.click('.bn-dup [data-dup=ja]');await p.waitForTimeout(200);
  let all=await p.$$eval('#bnlist .lrow .t',x=>x.map(e=>e.firstChild.textContent));
  assert.ok(all.includes('Bananen')&&!all.includes('AH Bananen'),all.join());
  assert.ok((await p.textContent('#bnlist .lrow:has-text("Bananen")')).includes('3× gekocht'));
  // twee vragen over halfvolle melk; 'niet hetzelfde' en dan de volgende
  const asked=[];
  while(await p.$('.bn-dup')){ asked.push(await p.textContent('.bn-dup p')); await p.click('.bn-dup [data-dup=nee]');await p.waitForTimeout(200); assert.ok(asked.length<4) }
  assert.ok(asked.some(d=>d.includes('Lactofree melk')&&d.includes('Lactofree halfvolle melk')),asked.join(' / '));
  assert.ok(!asked.some(d=>d.includes('Coca cola')),'andere inhoud');
  // cola 1,5 l en blikjes: andere inhoud, niet voorstellen
  assert.ok(!(await p.$('.bn-dup')),'geen vraag meer: '+(await p.$('.bn-dup')?await p.textContent('.bn-dup p'):''));
  assert.ok(JSON.parse(await p.evaluate(()=>localStorage.getItem('cal.notsame')))['lactofree halfvolle melk|lactofree melk']);
  await p.reload();await p.waitForSelector('#bnlist h2.aisle');assert.ok(!(await p.$('.bn-dup')),'nee blijft onthouden');
  const heads=await p.$$eval('#bnlist h2.aisle',x=>x.map(e=>e.childNodes[1].textContent));
  assert.deepStrictEqual(heads.slice(0,4),['Groente en fruit','Brood en gebak','Vlees, vis en vega','Vleeswaren'],heads.join());
  assert.ok(heads.includes('Drogisterij en huishouden')&&heads.includes('Dranken')&&heads.includes('Beleg'),heads.join());
  // aparte soorten kaas, vleeswaren en beleg (v4.27)
  const inCat=c=>p.$$eval('#bnlist .lrow .t',x=>x.map(e=>e.firstChild.textContent));
  await p.click('#bncat button[data-c=vleeswaren]');assert.deepStrictEqual((await inCat()).sort(),['Achterham','Kipfilet plakjes']);
  await p.click('#bncat button[data-c=kaas]');assert.deepStrictEqual(await inCat(),['Jonge kaas plakken']);
  await p.click('#bncat button[data-c=beleg]');assert.deepStrictEqual((await inCat()).sort(),['Hagelslag puur','Pindakaas']);
  await p.click('#bncat button[data-c=ontbijt]');assert.deepStrictEqual(await inCat(),['Havermout']);
  await p.click('#bncat button[data-c=""]');
  if(shot){await p.waitForTimeout(700);await p.screenshot({path:shot+'-lijst.png'});await p.evaluate(()=>scrollTo(0,420));await p.waitForTimeout(200);await p.screenshot({path:shot+'-lijst2.png'})}
  // soort kiezen met de chips
  await p.click('#bncat button[data-c=zuivel]');
  assert.deepStrictEqual(await p.$$eval('#bnlist .lrow .t',x=>x.map(e=>e.firstChild.textContent)).then(a=>a.slice(0,2)),['Halfvolle melk','Griekse yoghurt'],'vaakst gekocht bovenaan');
  await p.click('#bncat button[data-c=""]');
  // zoeken
  await p.fill('#bnq','ban');assert.deepStrictEqual(await p.$$eval('#bnlist .lrow .t',x=>x.map(e=>e.firstChild.textContent)),['Bananen']);
  assert.ok(await p.$('#bnqr button[data-q]'));
  await p.fill('#bnq','xyzzy');await p.waitForSelector('#bnlist .emptyst');
  await p.fill('#bnq','');
  // op de boodschappenlijst, en ongedaan maken
  await p.click('#bnlist .lrow:has-text("Halfvolle melk") button[data-a=shop]');
  assert.ok(await p.evaluate(()=>shop.some(i=>i.name==='Halfvolle melk'&&!i.done)));
  assert.ok(await p.$('#bnlist .lrow:has-text("Halfvolle melk") button[data-a=shop].on'));
  await p.click('#undo');await p.waitForTimeout(200);
  assert.ok(!(await p.evaluate(()=>shop.some(i=>i.name==='Halfvolle melk'))));
  assert.ok(!(await p.$('#bnlist .lrow:has-text("Halfvolle melk") button[data-a=shop].on')));
  await p.click('#bnlist .lrow:has-text("Bananen") button[data-a=shop]');await p.waitForTimeout(150);
  await p.click('#bnlist .lrow:has-text("Bananen") button[data-a=shop]');
  assert.strictEqual(await p.evaluate(()=>shop.filter(i=>i.name==='Bananen').length),0,'nog een keer tikken haalt hem eraf');
  assert.ok(!(await p.$('#bnlist .lrow:has-text("Bananen") button[data-a=shop].on')));
  await p.click('#bnlist .lrow:has-text("Bananen") button[data-a=shop]');assert.strictEqual(await p.evaluate(()=>shop.filter(i=>i.name==='Bananen').length),1);
  // bij de calorieën
  await p.click('#bnlist .lrow:has-text("Griekse yoghurt") button[data-a=cal]');await p.waitForSelector('#pqv');
  assert.strictEqual(await p.inputValue('#pqv'),'150');await p.click('#pok');await p.waitForTimeout(300);
  const e=await p.evaluate(()=>entries[entries.length-1]);assert.strictEqual(e.name,'Griekse yoghurt');assert.strictEqual(e.kcal,182);
  assert.strictEqual(e.d,await p.evaluate(()=>dkey(new Date())));
  assert.ok(await p.$('#bnlist'),'blijft op Producten');
  // productpagina: soort wijzigen, geldt ook bij Boodschappen
  await p.click('#bnlist .lrow:has-text("Kattenvoer") .t');await p.waitForSelector('#bncatb');
  assert.strictEqual(await p.$eval('#bncat2 .on',x=>x.dataset.c),'huishouden');
  await p.click('#bnshop');assert.strictEqual(await p.textContent('#bnshop'),'Op je lijst');
  await p.click('#bnshop');assert.strictEqual(await p.textContent('#bnshop'),'Op boodschappenlijst');assert.ok(!(await p.evaluate(()=>onShop('Kattenvoer'))));
  await p.click('#bnshop');
  if(shot){await p.waitForTimeout(4700);await p.click('#bncatb');await p.waitForTimeout(300);await p.screenshot({path:shot+'-product.png'});await p.click('#bncatb')}
  await p.click('#bncatb');await p.click('#bncat2 button[data-c=overig]');assert.strictEqual(await p.$eval('#bncat2 .on',x=>x.dataset.c),'overig');
  assert.strictEqual(await p.evaluate(()=>aisleFor('Kattenvoer')),'overig');
  await p.click('#bncatb');await p.click('#bncat2 button[data-c=huishouden]');assert.strictEqual(await p.evaluate(()=>JSON.parse(localStorage.getItem('cal.aisle'))['kattenvoer']),undefined);
  await p.click('#bncatb');await p.click('#bncat2 button[data-c=snoep]');
  await p.click('#rback');await p.waitForSelector('#bncat button[data-c=snoep]');
  assert.ok((await p.textContent('#bncat button[data-c=snoep]')).includes('1'));
  // binnen een soort: vaakst gekocht bovenaan, dan vaakst gegeten (v4.27)
  const names=()=>p.$$eval('#bnlist .lrow .t',x=>x.map(e=>e.firstChild.textContent));
  await p.click('#bncat button[data-c=zuivel]');assert.deepStrictEqual((await names()).slice(0,2),['Halfvolle melk','Griekse yoghurt']);
  await p.click('#bncat button[data-c=""]');
  assert.ok((await p.textContent('#bnlist .lrow:has-text("Kipfilet")')).includes('3× gegeten'));
  if(shot){await p.waitForTimeout(4700);await p.evaluate(()=>scrollTo(0,330));await p.waitForTimeout(200);await p.screenshot({path:shot+'-gegeten.png'})}
  assert.deepStrictEqual(errs,[]);
  console.log('productenlijst: alles goed');
  await b.close();srv.close();
})().catch(e=>{console.error(e);process.exit(1)});
