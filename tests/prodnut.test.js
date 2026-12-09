// Gescande producten met voedingswaarden in Kassabonnen > Producten: node tests/prodnut.test.js  (vanuit de map van de app, met playwright)
// Open Food Facts wordt nagebootst.
const http=require('http'),fs=require('fs'),path=require('path'),assert=require('assert');
const {chromium,devices}=require('playwright');
const root=path.join(__dirname,'..'), SHOT=process.env.SHOT||'/tmp/pn';
fs.mkdirSync(SHOT,{recursive:true});
const types={'.html':'text/html','.js':'text/javascript','.css':'text/css','.json':'application/json','.png':'image/png'};
const srv=http.createServer((q,r)=>{const f=path.join(root,q.url.split('?')[0]==='/'?'index.html':q.url.split('?')[0]);fs.readFile(f,(e,d)=>{if(e){r.writeHead(404);r.end();return}r.writeHead(200,{'content-type':types[path.extname(f)]||'application/octet-stream'});r.end(d)})});
const BONNEN=[{id:'a',s:'Albert Heijn',d:'2026-12-05',t:3,l:[{n:'AH Muesli krokant',q:1,p:2.99,k:0,e:''},{n:'AH Bananen',q:2,p:.98,k:0,e:''},{n:'Kattenvoer met kip',q:1,p:4.5,k:0,e:''},{n:'Wasmiddel',q:1,p:8.99,k:0,e:''}]}];
const PROD={status:1,product:{product_name:'Muesli krokant',brands:'Merk',quantity:'750 g',serving_quantity:'45',serving_size:'45 g',
  nutriments:{'energy-kcal_100g':440,fat_100g:15,'saturated-fat_100g':2.1,carbohydrates_100g:62,sugars_100g:18,fiber_100g:7.5,proteins_100g:9.8,salt_100g:.05}}};
const YOG={status:1,product:{product_name:'Griekse yoghurt',brands:'Fage',quantity:'500 g',nutriments:{'energy-kcal_100g':97,fat_100g:5,proteins_100g:9,carbohydrates_100g:3}}};
(async()=>{
  await new Promise(r=>srv.listen(0,r));const url='http://localhost:'+srv.address().port+'/index.html';
  const b=await chromium.launch({args:['--use-fake-ui-for-media-stream','--use-fake-device-for-media-stream']});
  const c=await b.newContext({...devices['iPhone 14'],permissions:['camera']}),p=await c.newPage();
  const errs=[];p.on('pageerror',e=>errs.push(e.message));
  await c.route(u=>u.protocol==='https:',r=>{const u=r.request().url();
    if(!u.startsWith('https://world.openfoodfacts.org/')) return r.abort();
    r.fulfill({contentType:'application/json',body:JSON.stringify(u.includes('8712345678906')?PROD:u.includes('8710000000002')?YOG:{status:0})})});
  await c.addInitScript(d=>{ if(!localStorage.getItem('cal.bonnen')) localStorage.setItem('cal.bonnen',d) },JSON.stringify(BONNEN));
  await p.goto(url);
  // ingebouwde schatting alleen als de hele naam klopt
  const est=await p.evaluate(()=>[bon.nutOf('AH Bananen'),bon.nutOf('Kattenvoer met kip'),bon.nutOf('Wasmiddel')]);
  assert.ok(est[0]&&est[0].est&&est[0].v.kcal>50,'bananen: schatting'); assert.strictEqual(est[1],null,'kattenvoer is geen kip'); assert.strictEqual(est[2],null);
  // scan: toevoegen aan Producten, met een product van de bon als keuze
  await p.click('#hmkt'); await p.fill('#mkcode','8712345678906'); await p.click('#mkgo'); await p.waitForSelector('#mkprodb');
  assert.strictEqual(await p.evaluate(()=>entries.length),0,'niets naar het dagboek');
  await p.click('#mkprodb'); await p.waitForSelector('#mkpn');
  assert.strictEqual(await p.inputValue('#mkpn'),'Merk Muesli krokant');
  assert.ok((await p.textContent('#mkpsug')).includes('AH Muesli krokant'),'bonproduct als keuze');
  await p.screenshot({path:SHOT+'/scan-form.png'});
  await p.click('#mkpsug button[data-n="AH Muesli krokant"]'); await p.waitForSelector('text=In Producten als “AH Muesli krokant”');
  await p.screenshot({path:SHOT+'/scan-done.png'});
  let nut=await p.evaluate(()=>JSON.parse(localStorage.getItem('cal.prodnut')));
  assert.deepStrictEqual(Object.keys(nut),['ah muesli krokant']); assert.strictEqual(nut['ah muesli krokant'].v.prot,9.8); assert.strictEqual(nut['ah muesli krokant'].code,'8712345678906');
  // tweede product, dan alle bekende in één keer (zonder dubbelen)
  await p.fill('#mkcode','8710000000002'); await p.click('#mkgo'); await p.waitForSelector('#mkprodb');
  await p.waitForSelector('#mkall'); assert.strictEqual(await p.textContent('#mkall'),'Alle 1 naar Producten');
  await p.click('#mkall'); await p.waitForSelector('text=In Producten als “Fage Griekse yoghurt”');
  assert.strictEqual(await p.locator('#mkall').count(),0);
  nut=await p.evaluate(()=>JSON.parse(localStorage.getItem('cal.prodnut')));
  assert.deepStrictEqual(Object.keys(nut).sort(),['ah muesli krokant','fage griekse yoghurt']);
  assert.strictEqual(await p.evaluate(()=>bon.nutAddAll(Object.values(markt._db()))),0,'tweede keer niets dubbel');
  // aanpassen in de scanner past de waarden in Producten mee aan
  await p.click('#mkedit'); await p.fill('.mk-grid [data-k=kcal]','100'); await p.click('#mfok'); await p.waitForSelector('.mk-prod');
  assert.strictEqual(await p.evaluate(()=>JSON.parse(localStorage.getItem('cal.prodnut'))['fage griekse yoghurt'].v.kcal),100);
  await p.click('#mkx');
  // Kassabonnen > Producten
  await p.evaluate(()=>bon.open()); await p.click('#bnview button[data-v=prod]'); await p.waitForSelector('#bnlist .lrow');
  const rows=await p.$$eval('#bnlist .lrow .t',x=>x.map(e=>e.textContent));
  assert.strictEqual(rows.length,5,rows.join('|'));
  assert.ok(rows.find(r=>r.startsWith('AH Muesli krokant')).includes('440 kcal per 100 g · 9,8 g eiwit'));
  assert.ok(rows.find(r=>r.startsWith('Fage Griekse yoghurt')).includes('Gescand, nog niet op een bon'));
  assert.ok(rows.find(r=>r.startsWith('AH Bananen')).includes('± '));
  assert.ok(!/kcal/.test(rows.find(r=>r.startsWith('Wasmiddel'))));
  await p.screenshot({path:SHOT+'/producten.png',fullPage:true});
  // productpagina: voedingswaarde
  await p.click('#bnlist .lrow:has-text("AH Muesli krokant")'); await p.waitForSelector('#bnnut .mk-tab');
  const tab=await p.$$eval('#bnnut .mk-tab tr',x=>x.map(r=>[...r.children].map(c=>c.textContent)));
  assert.deepStrictEqual(tab[0],['Energie','440 kcal']); assert.deepStrictEqual(tab[7],['Zout','0,05 g']);
  await p.screenshot({path:SHOT+'/product.png',fullPage:true});
  // onbekend product: zelf invullen
  await p.click('#rback'); await p.click('#bnview button[data-v=prod]'); await p.click('#bnlist .lrow:has-text("Wasmiddel")'); await p.waitForSelector('#bnnself');
  await p.click('#bnnself'); await p.fill('#bnnut [data-k=kcal]','0'); await p.click('#bnnok'); await p.waitForSelector('#bnnut .mk-tab');
  // alleen gescand: verwijderen uit Producten
  await p.click('#rback'); await p.click('#bnview button[data-v=prod]'); await p.click('#bnlist .lrow:has-text("Fage")'); await p.waitForSelector('#bnndel');
  assert.strictEqual(await p.textContent('#bnndel'),'Verwijder uit Producten'); await p.click('#bnndel');
  await p.click('#bnview button[data-v=prod]'); assert.strictEqual(await p.locator('#bnlist .lrow').count(),4);
  // vanaf de productpagina scannen: bewaart onder die naam
  await p.click('#bnlist .lrow:has-text("AH Bananen")'); await p.waitForSelector('#bnnscan'); await p.click('#bnnscan');
  await p.fill('#mkcode','8710000000002'); await p.click('#mkgo'); await p.waitForSelector('#mkprodb');
  assert.ok((await p.textContent('#mkprodb')).includes('Bewaar bij “AH Bananen”')); await p.click('#mkprodb'); await p.waitForSelector('text=In Producten als “AH Bananen”');
  await p.click('#mkx'); await p.waitForSelector('#bnnut .mk-tab'); assert.ok((await p.textContent('#bnnut')).includes('100 kcal'),'waarden van de scan bij bananen');
  // back-up neemt het mee
  assert.ok(await p.evaluate(()=>KEYS.includes('prodnut')));
  assert.deepStrictEqual(errs,[],errs.join('\n'));
  console.log('prodnut: alles goed'); await b.close(); srv.close();
})().catch(e=>{console.error(e);process.exit(1)});
