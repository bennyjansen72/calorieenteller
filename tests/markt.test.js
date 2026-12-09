// Supermarkt-scan: node tests/markt.test.js  (vanuit de map van de app, met playwright)
// Open Food Facts wordt nagebootst, de camera is de nepcamera van Chromium.
const http=require('http'),fs=require('fs'),path=require('path'),assert=require('assert');
const {chromium,devices}=require('playwright');
const root=path.join(__dirname,'..');
const types={'.html':'text/html','.js':'text/javascript','.css':'text/css','.json':'application/json','.png':'image/png'};
const srv=http.createServer((q,r)=>{const f=path.join(root,q.url.split('?')[0]==='/'?'index.html':q.url.split('?')[0]);fs.readFile(f,(e,d)=>{if(e){r.writeHead(404);r.end();return}r.writeHead(200,{'content-type':types[path.extname(f)]||'application/octet-stream'});r.end(d)})});
const PROD={status:1,product:{product_name:'Muesli krokant',brands:'Merk',quantity:'750 g',nutriscore_grade:'c',serving_quantity:'45',serving_size:'45 g',
  nutriments:{'energy-kcal_100g':440,fat_100g:15,'saturated-fat_100g':2.1,carbohydrates_100g:62,sugars_100g:18,fiber_100g:7.5,proteins_100g:9.8,salt_100g:.05}}};
(async()=>{
  await new Promise(r=>srv.listen(0,r));const url='http://localhost:'+srv.address().port+'/index.html';
  const b=await chromium.launch({args:['--use-fake-ui-for-media-stream','--use-fake-device-for-media-stream']});
  const c=await b.newContext({...devices['iPhone 14'],permissions:['camera']}),p=await c.newPage();
  const errs=[];p.on('pageerror',e=>errs.push(e.message));
  await c.route('https://world.openfoodfacts.org/**',r=>{const u=r.request().url();
    r.fulfill({contentType:'application/json',body:JSON.stringify(u.includes('8712345678906')?PROD:u.includes('search.pl')?{products:[{code:'111',...PROD.product}]}:{status:0})})});
  await p.goto(url);
  // knop op het beginscherm opent de supermarkt-weergave
  await p.click('#hmkt'); assert(await p.isVisible('#markt'),'supermarkt open');
  assert(await p.isVisible('text=Scan een verpakking'));
  await p.waitForFunction(()=>/Richt op|Geen toegang/.test(document.getElementById('mkmsg').textContent),null,{timeout:8000});
  console.log('camera:',await p.textContent('#mkmsg'));
  await p.screenshot({path:'/tmp/mk0.png'});
  const n0=await p.evaluate(()=>entries.length);
  // code intypen
  await p.fill('#mkcode','8712345678906');await p.click('#mkgo');
  await p.waitForSelector('.mk-prod');
  const big=await p.$$eval('.mk-big b',x=>x.map(e=>e.textContent));
  assert.deepStrictEqual(big,['440','198'],'kcal per 100 g en per portie');
  const rows=await p.$$eval('.mk-tab tbody tr',x=>x.map(r=>[...r.children].map(c=>c.textContent)));
  assert.deepStrictEqual(rows[0],['Vetmiddel','15 g','6,8 g']);
  assert.deepStrictEqual(rows[6],['Zoutlaag','0,05 g','0,02 g']);
  assert(await p.isVisible('.mk-ns.nc'),'nutri-score');
  assert.strictEqual(await p.evaluate(()=>entries.length),n0,'alleen kijken: niets toegevoegd');
  await p.screenshot({path:'/tmp/mk1.png'});
  await p.screenshot({path:'/tmp/mk1full.png',fullPage:false});
  // optioneel toevoegen
  await p.click('#mkaddb'); await p.fill('#mkg','60'); assert.strictEqual(await p.textContent('#mkkc'),'264 kcal');
  await p.click('#mkok'); assert(await p.isVisible('text=Toegevoegd aan vandaag'));
  assert.strictEqual(await p.evaluate(()=>entries.length),n0+1,'na Toevoegen staat het in het dagboek');
  // niet gevonden
  await p.fill('#mkcode','8700000000001');await p.click('#mkgo'); await p.waitForSelector('text=Niet gevonden');
  await p.screenshot({path:'/tmp/mk2.png'});
  await p.click('#mkself'); await p.fill('#mfn','Huismerk koek');
  await p.fill('.mk-grid [data-k=kcal]','480'); await p.fill('.mk-grid [data-k=fat]','22'); await p.click('#mfok');
  await p.waitForSelector('.mk-prod'); assert((await p.textContent('.mk-head h2')).includes('Huismerk koek'));
  // eerder gescand: beide producten staan in de lijst, tikken toont ze weer
  assert.strictEqual(await p.$$eval('#mkhist button[data-c]',x=>x.length),2);
  await p.click('#mkhist button[data-c] >> nth=1'); assert((await p.textContent('.mk-head h2')).includes('Muesli'));
  // zelf ingevuld product wordt opnieuw gevonden zonder internet
  await p.fill('#mkcode','8700000000001');await p.click('#mkgo'); await p.waitForSelector('.mk-prod'); assert((await p.textContent('.mk-head h2')).includes('Huismerk'));
  // zoeken op naam
  await p.click('#mkname'); await p.fill('#mksq','muesli'); await p.click('#mksgo'); await p.waitForSelector('#mksres button'); await p.click('#mksres button'); await p.waitForSelector('.mk-prod');
  // QR zonder productnummer
  await p.evaluate(()=>{});
  // etiket-tekst lezen
  const L=await p.evaluate(()=>markt.parseLabel(`Voedingswaarde per 100 g per portie (30 g)
Energie 1854 kJ / 443 kcal 556 kJ / 133 kcal
Vetten 15,2 g 4,6 g
- waarvan verzadigde vetzuren 2,1 g 0,6 g
Koolhydraten 62 g 18,6 g
- waarvan suikers 18 g 5,4 g
Voedingsvezel 7,5 g 2,3 g
Eiwitten 9,8 g 2,9 g
Zout 0,05 g 0,02 g`));
  assert.deepStrictEqual(L,{v:{kcal:443,sat:2.1,fat:15.2,sug:18,carb:62,fib:7.5,prot:9.8,salt:0.05},serving:30});
  const L2=await p.evaluate(()=>markt.parseLabel('Energy 1500 kJ\nFat 3.0g\nof which saturates 0.5g\nCarbohydrate 70g\nof which sugars 4g\nProtein 12g\nSalt 1.1g'));
  assert.deepStrictEqual(L2.v,{kcal:359,sat:.5,fat:3,sug:4,carb:70,prot:12,salt:1.1});
  // dicht en de app is gewoon terug
  await p.click('#mkx'); assert(!(await p.isVisible('#markt'))); assert(await p.isVisible('#hcal'));
  // via het adres #supermarkt (handig als bladwijzer)
  await p.goto(url+'#supermarkt'); await p.reload(); await p.waitForSelector('#markt:not([hidden])');
  // vanuit Toevoegen op Vandaag
  await p.click('#mkx'); await p.click('#hcal'); await p.click('#addbtn'); await p.click('#ad-mkt'); assert(await p.isVisible('#markt'));
  assert.deepStrictEqual(errs,[],'geen fouten: '+errs.join(' | '));
  console.log('markt: alles goed');
  await b.close(); srv.close();
})().catch(e=>{console.error(e);process.exit(1)});
