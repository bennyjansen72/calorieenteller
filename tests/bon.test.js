// Kassabonnen: node tests/bon.test.js  (vanuit de map van de app, met playwright)
// De tekstherkenning, Checkjebon, Open Prices en Open Food Facts worden nagebootst.
const http=require('http'),fs=require('fs'),path=require('path'),assert=require('assert');
const {chromium,devices}=require('playwright');
const root=path.join(__dirname,'..');
const types={'.html':'text/html','.js':'text/javascript','.css':'text/css','.json':'application/json','.png':'image/png'};
const srv=http.createServer((q,r)=>{const f=path.join(root,q.url.split('?')[0]==='/'?'index.html':q.url.split('?')[0]);fs.readFile(f,(e,d)=>{if(e){r.writeHead(404);r.end();return}r.writeHead(200,{'content-type':types[path.extname(f)]||'application/octet-stream'});r.end(d)})});

const AH=`Albert Heijn
Filiaal 1234 Dorpsstraat 1
AANTAL OMSCHRIJVING PRIJS BEDRAG
1 AH HALFVOLLE MELK 1,19
2 AH BANANEN 0,49 0,98
BONUS AHBANANEN -0,20
CALVE PINDAKAAS 3,79
BONUS CALVE PINDAKAAS 1,14-
KOMKOMMER 0,89
SUBTOTAAL 6,85
TOTAAL 5,51
PINNEN 5,51
BTW 9% 0,55
05-12-2026 14:33 KASSA 3`;
const JUMBO=`JUMBO
Supermarkten
Jumbo Halfvolle melk 1,15
2 x 0,89 1,78
Kipfilet 4,99
Jumbo Korting -1,00
Totaal 7,92
Pin 7,92
Datum: 03/12/26`;
const LIDL=`LIDL
Volle melk 1,09 A
Bananen
0,555 kg x 1,99 1,10 A
Volkoren brood 1,49 A
Te betalen 3,68
28.11.2026`;
const CJ=[{n:'ah',d:[{n:'AH Halfvolle melk',l:'wi1/x',p:1.19,s:'1 l'},{n:'Calvé Pindakaas',l:'wi2/x',p:3.79,s:'350 g'},{n:'AH Volle melk',l:'wi3/x',p:1.29,s:'1 l'}]},
  {n:'jumbo',d:[{n:'Jumbo Halfvolle Melk',l:'1',p:1.15,s:'1 l'},{n:'Calvé Pindakaas',l:'2',p:3.49,s:'350 g'}]},
  {n:'dirk',d:[{n:'Melkan halfvolle melk',l:'1',p:1.05,s:'1 l'},{n:'Calvé pindakaas',l:'2',p:3.29,s:'350 g'},{n:'Calvé pindakaas',l:'3',p:5.99,s:'650 g'}]}];
const OP={items:[{price:3.99,price_is_discounted:false,date:'2026-11-01',location:{osm_name:'Albert Heijn'}},{price:2.65,price_is_discounted:true,price_without_discount:3.99,date:'2026-10-01',location:{osm_name:'Albert Heijn'}},{price:3.59,price_is_discounted:false,date:'2026-09-15',location:{osm_name:'Jumbo'}}]};
const PROD={status:1,product:{product_name:'Pindakaas',brands:'Calvé',quantity:'350 g',nutriments:{'energy-kcal_100g':640,fat_100g:50,carbohydrates_100g:12,proteins_100g:25}}};

(async()=>{
  await new Promise(r=>srv.listen(0,r));const url='http://localhost:'+srv.address().port+'/index.html';
  const b=await chromium.launch();
  const c=await b.newContext({...devices['iPhone 14']}),p=await c.newPage();
  const errs=[];p.on('pageerror',e=>errs.push(e.message));
  let cjHits=0;
  await c.route('https://raw.githubusercontent.com/**',r=>{cjHits++;r.fulfill({contentType:'application/json',body:JSON.stringify(CJ),headers:{'access-control-allow-origin':'*'}})});
  await c.route('https://prices.openfoodfacts.org/**',r=>r.fulfill({contentType:'application/json',body:JSON.stringify(r.request().url().includes('8710000000001')?OP:{items:[]})}));
  await c.route('https://world.openfoodfacts.org/**',r=>r.fulfill({contentType:'application/json',body:JSON.stringify(r.request().url().includes('8710000000001')?PROD:{status:0})}));
  await p.goto(url);

  // ----- bonnen lezen -----
  const ah=await p.evaluate(t=>bon.parseReceipt(t),AH);
  assert.strictEqual(ah.s,'Albert Heijn'); assert.strictEqual(ah.d,'2026-12-05'); assert.strictEqual(ah.tot,5.51);
  assert.deepStrictEqual(ah.l.map(l=>[l.n,l.q,l.p,l.k]),[['Ah halfvolle melk',1,1.19,0],['Ah bananen',2,.98,.2],['Calve pindakaas',1,3.79,1.14],['Komkommer',1,.89,0]]);
  const ju=await p.evaluate(t=>bon.parseReceipt(t),JUMBO);
  assert.strictEqual(ju.s,'Jumbo'); assert.strictEqual(ju.d,'2026-12-03'); assert.strictEqual(ju.tot,7.92);
  assert.deepStrictEqual(ju.l.map(l=>[l.n,l.q,l.p,l.k]),[['Jumbo Halfvolle melk',1,1.15,0],['Product (2 × 0,89)',2,1.78,0],['Kipfilet',1,4.99,1]]);
  const li=await p.evaluate(t=>bon.parseReceipt(t),LIDL);
  assert.strictEqual(li.s,'Lidl'); assert.strictEqual(li.d,'2026-11-28'); assert.strictEqual(li.tot,3.68);
assert.deepStrictEqual(li.l.map(l=>[l.n,l.q,l.p,l.e]),[['Volle melk',1,1.09,''],['Bananen',.555,1.1,'kg'],['Volkoren brood',1,1.49,'']]);
  console.log('jumbo:',JSON.stringify(ju.l.map(l=>[l.n,l.q,l.p,l.k])));

  // ----- oordeel over een aanbieding -----
  const V=(a,b2,c2,d)=>p.evaluate(([a,b2,c2,d])=>bon.verdict(a,b2,c2,d),[a,b2,c2,d]);
  assert.strictEqual((await V(3.79,2.5,null,null)).t,'Echte aanbieding');
  assert.strictEqual((await V(3.79,3.5,null,null)).t,'Kleine korting');
  assert.strictEqual((await V(3.79,3.75,4.99,null)).t,'Geen echte aanbieding');
  assert((await V(3.79,3.75,4.99,null)).w.includes('van-prijs'),'opgeblazen van-prijs');
  assert.strictEqual((await V(3.79,4.5,null,null)).t,'Duurder dan normaal');
  assert.strictEqual((await V(null,2,null,null)).c,'na');
  assert.deepStrictEqual(await p.evaluate(()=>[bon.sizeOf('6 x 0,33 l'),bon.sizeOf('750 g'),bon.sizeOf('1,5 kg')]),[{v:1980,u:'ml'},{v:750,u:'g'},{v:1500,u:'g'}]);
  assert(await p.evaluate(()=>bon.score('halfvolle melk','AH HALFV MELK'))===1,'afkorting herkend');

  // ----- beginscherm: balk Kassabonnen -----
  assert(await p.isVisible('#hbon')); await p.click('#hbon'); await p.waitForSelector('text=Bon scannen');
  await p.screenshot({path:'/tmp/bon0.png'});
  // bon scannen: tekstherkenning nagebootst
  // de fotoverwerking wordt nagebootst: de tekst gaat wel door de echte bon-ontleding, met een strookje per regel
  await p.evaluate(t=>{window.bonScan.readReceipt=async(f,st,o)=>{st&&st('Tekst lezen… 50%');const r=BonParse.parseReceipt(t,o);const strips={};r.l.forEach(l=>strips[l.ri]='data:image/gif;base64,R0lGODlhAQABAAAAACw=');return {r,text:t,strips,image:'data:image/gif;base64,R0lGODlhAQABAAAAACw='}}},AH);
  await p.setInputFiles('#bnf2',path.join(root,'icon-180.png'));
  await p.waitForSelector('text=Bon controleren');
  assert.strictEqual(await p.$$eval('.bn-row',x=>x.length),4);
  assert.strictEqual(await p.textContent('#bnsum'),'€\u00a05,51');
  assert((await p.textContent('#bnwarn')).includes('Klopt'),'controle tegen het totaal');
  assert((await p.textContent('#bnchk')).includes('De optelling klopt met de bon'),'controle bovenaan');
  assert((await p.textContent('#bnchk')).includes('Subtotaal op de bon: €\u00a06,85'),'subtotaal gecontroleerd');
  assert.strictEqual(await p.$$eval('.bn-strip',x=>x.length),4,'strookje van de bon bij elke regel');
  assert(await p.isVisible('#bnmore'),'volgend stuk van de bon scannen');
  assert(await p.$('.bn-raw'),'gelezen tekst te bekijken');
  assert(await p.isVisible('.bn-st button.on:has-text("Albert Heijn")'));
  assert(await p.isVisible('#bnpic'),'foto van de bon');
  // verbeteren: naam aanpassen, korting die verkeerd gelezen is weghalen, regel toevoegen en verwijderen
  await p.fill('.bn-row[data-i="0"] .bn-n','Halfvolle melk');
  await p.fill('.bn-row[data-i="2"] [data-f=k]','');
  assert((await p.textContent('#bnwarn')).includes('€\u00a01,14 meer dan de bon'),'waarschuwing bij verschil');
  assert((await p.textContent('#bnchk')).includes('Verschil van €\u00a01,14'),'verschil bovenaan');
  // verschil als regel toevoegen en weer weghalen
  await p.click('#bnfix'); assert.strictEqual(await p.$$eval('.bn-row',x=>x.length),5); assert((await p.textContent('#bnwarn')).includes('Klopt'));
  await p.click('.bn-row[data-i="4"] .bn-del');
  await p.click('#bnadd'); await p.fill('.bn-row[data-i="4"] .bn-n','Tas'); await p.fill('.bn-row[data-i="4"] [data-f=p]','0,25');
  assert.strictEqual(await p.textContent('#bnsum'),'€\u00a06,90');
  await p.click('.bn-row[data-i="4"] .bn-del'); assert.strictEqual(await p.$$eval('.bn-row',x=>x.length),4);
  await p.fill('.bn-row[data-i="2"] [data-f=k]','1,14');
  assert((await p.textContent('#bnwarn')).includes('Klopt'),'klopt nu met de bon');
  // inhoud per pak: gram, ml en stuks; de prijs per kilo/liter/stuk rekent mee
  await p.fill('.bn-row[data-i="2"] [data-f=g]','350');
  assert.strictEqual(await p.textContent('.bn-row[data-i="2"] .bn-up'),'€\u00a07,57 per kg','pindakaas per kilo (met bonus)');
  await p.fill('.bn-row[data-i="0"] [data-f=g]','1000'); await p.fill('.bn-row[data-i="0"] [data-f=ml]','1000');
  assert.strictEqual(await p.inputValue('.bn-row[data-i="0"] [data-f=g]'),'','gram of ml, niet allebei');
  assert.strictEqual(await p.textContent('.bn-row[data-i="0"] .bn-up'),'€\u00a01,19 per liter');
  await p.fill('.bn-row[data-i="1"] [data-f=st]','6');
  assert.strictEqual(await p.textContent('.bn-row[data-i="1"] .bn-up'),'€\u00a00,07 per stuk','2 trossen van 6 bananen');
  await p.fill('.bn-row[data-i="1"] [data-f=st]','');
  assert((await p.textContent('#bnwarn')).includes('Klopt'),'inhoud verandert de optelling niet');
  await p.screenshot({path:'/tmp/bon1.png',fullPage:true});
  await p.click('#bnsave2'); await p.waitForSelector('#bnlist .lrow');
  assert((await p.textContent('#bnlist')).includes('€\u00a05,51'));
  // tweede bon zelf invullen (Jumbo) met dezelfde pindakaas voor een andere prijs
  await p.click('#bnself'); await p.click('.bn-st button:has-text("Jumbo")'); await p.fill('#bnd','2026-11-20');
  await p.fill('.bn-row[data-i="0"] .bn-n','Calve pindakaas'); await p.dispatchEvent('.bn-row[data-i="0"] .bn-n','change');
  assert.strictEqual(await p.inputValue('.bn-row[data-i="0"] [data-f=g]'),'350','inhoud van de vorige bon ingevuld');
  await p.fill('.bn-row[data-i="0"] [data-f=p]','3,69');
  await p.click('#bnsave'); await p.waitForSelector('#bnlist .lrow >> nth=1');
  // de geleerde naam: volgende AH-bon heet de melk meteen 'Halfvolle melk'
  assert.strictEqual(await p.evaluate(t=>bon.parseReceipt(t).l[0].n,AH),'Halfvolle melk');
  assert.deepStrictEqual(await p.evaluate(t=>{const l=bon.parseReceipt(t).l;return [l[0].m,l[0].u,l[2].m,l[2].u,l[1].st]},AH),[1000,'ml',350,'g',undefined],'inhoud geleerd bij de bonregel');
  assert.deepStrictEqual(await p.evaluate(()=>bon._data().alias['ah halfvolle melk']),{n:'Halfvolle melk',m:1000,u:'ml',st:0});
  // producten en prijshistorie
  await p.click('#bnview button[data-v=prod]');
  const prods=await p.$$eval('#bnlist .lrow .t',x=>x.map(e=>e.firstChild.textContent));
  assert(prods.includes('Calve pindakaas')&&prods.includes('Halfvolle melk'),prods.join());
  assert((await p.textContent('#bnlist .lrow:has-text("Halfvolle melk")')).includes('€\u00a01,19 per liter'),'prijs per liter in de lijst');
  await p.click('#bnlist .lrow:has-text("Calve pindakaas")'); await p.waitForSelector('.bp-big');
  assert.strictEqual(await p.textContent('.bp-big b >> nth=0'),'€\u00a03,74','mediaan van 3,79 en 3,69');
  assert.strictEqual(await p.textContent('.bp-big b >> nth=1'),'€\u00a02,65','laagste betaald (met bonus)');
  await p.fill('.bpv','4,99'); await p.fill('.bpp','3,49');
  assert.strictEqual(await p.textContent('.bp-v b'),'Kleine korting');
  assert(await p.isVisible('.bp-v em'),'waarschuwing van-prijs');
  // inhoud van het pak: vergelijken per kilo, ook voor een groter pak
  assert.strictEqual(await p.inputValue('.bpz'),'350 g');
  assert((await p.textContent('.bp-big')).includes('€\u00a010,69 per kg'),'normale prijs per kilo');
  assert((await p.textContent('.bp-v')).includes('€\u00a09,97 per kg'),'voor-prijs per kilo');
  await p.fill('.bpz','700 g'); assert.strictEqual(await p.textContent('.bp-big b >> nth=0'),'€\u00a07,48','omgerekend naar 700 g');
  assert.strictEqual(await p.textContent('.bp-v b'),'Echte aanbieding','3,49 voor 700 g is veel goedkoper');
  await p.fill('.bpz','350 g');
  // winkelprijzen ophalen (Checkjebon)
  await p.click('.bp-cj'); await p.waitForSelector('text=In de winkels');
  const shops=await p.$$eval('.bp-srcs ul >> nth=1 >> li',x=>x.map(e=>e.textContent));
  assert(shops.length===4&&shops[0].includes('Dirk')&&shops[0].includes('3,29'),shops.join(' | '));
  await p.screenshot({path:'/tmp/bon2.png',fullPage:true});
  // naam wijzigen voegt samen
  await p.fill('#bnren','Pindakaas Calvé'); await p.click('#bnrenok'); await p.waitForSelector('h1:has-text("Pindakaas Calvé")');
  // zoeken op een product dat je nooit kocht: alleen winkelprijzen
  await p.click('#rback'); await p.fill('#bnq','volle melk'); await p.waitForSelector('#bnqr button'); await p.click('#bnqr button[data-q]');
  await p.waitForSelector('text=In de winkels'); await p.fill('.bpp','0,99'); assert.strictEqual(await p.textContent('.bp-v b'),'Echte aanbieding');
  assert.strictEqual(cjHits,1,'winkelprijzen maar één keer opgehaald');
  // bon openen, verwijderen
  await p.click('#rback'); await p.click('#bnview button[data-v=bon]'); await p.click('#bnlist .lrow:has-text("Jumbo")');
  await p.waitForSelector('#bndel'); p.once('dialog',d=>d.accept()); await p.click('#bndel'); await p.waitForSelector('text=Bon verwijderd');
  assert.strictEqual(await p.evaluate(()=>bon._data().bonnen.length),1);
  // terug naar start
  await p.click('#rback'); await p.waitForSelector('#hbon'); assert(/Producten\s*\d+ producten/.test(await p.textContent('#hbon')),await p.textContent('#hbon'));

  // ----- in de supermarkt-scan: aanbieding checken met Open Prices -----
  await p.click('#hmkt'); await p.fill('#mkcode','8710000000001'); await p.click('#mkgo'); await p.waitForSelector('.mk-prod');
  await p.click('#mkpriceb'); await p.waitForSelector('#mkprice h4:has-text("Open Prices")');
  await p.fill('#mkprice .bpp','2,99'); assert(await p.isVisible('#mkprice .bp-v'));
  console.log('supermarkt:',await p.textContent('#mkprice .bp-how'), '|', await p.textContent('#mkprice .bp-v b'));
  await p.screenshot({path:'/tmp/bon3.png'});
  await p.click('#mkx');

  // ----- opnieuw laden: alles bewaard, #bonnen opent het scherm -----
  await p.goto(url+'#bonnen'); await p.reload(); await p.waitForSelector('text=Bon scannen');
  assert.strictEqual(await p.$eval('#bnview .on',x=>x.dataset.v),'prod','Producten staat voorop');
  await p.click('#bnview button[data-v=bon]');
  assert.strictEqual(await p.$$eval('#bnlist .lrow',x=>x.length),1);
  // back-up bevat de bonnen
  assert(await p.evaluate(()=>KEYS.includes('bonnen')&&KEYS.includes('bonalias')));
  assert.deepStrictEqual(errs,[],'geen fouten: '+errs.join(' | '));
  console.log('bon: alles goed');
  await b.close(); srv.close();
})().catch(e=>{console.error(e);process.exit(1)});
