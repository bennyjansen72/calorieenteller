// Online aanbiedingen in de app: node tests/aanbodnet-app.test.js  (vanuit de map van de app, met playwright)
// Firebase (samen.js) wordt nagebootst: aanbodRead geeft verzonnen aanbiedingen in het formaat dat de GitHub Action wegschrijft.
const http=require('http'),fs=require('fs'),path=require('path'),assert=require('assert');
const {chromium,devices}=require('playwright');
const N=require('../aanbodnet.js');
const root=path.join(__dirname,'..');
const types={'.html':'text/html','.js':'text/javascript','.css':'text/css','.json':'application/json','.png':'image/png'};
const srv=http.createServer((q,r)=>{const f=path.join(root,q.url.split('?')[0]==='/'?'index.html':q.url.split('?')[0]);fs.readFile(f,(e,d)=>{if(e){r.writeHead(404);r.end();return}r.writeHead(200,{'content-type':types[path.extname(f)]||'application/octet-stream'});r.end(d)})});
const today=new Date().toLocaleDateString('sv-SE');
const plus=n=>{ const x=new Date(today+'T12:00:00'); x.setDate(x.getDate()+n); return x.toLocaleDateString('sv-SE') };
const P=o=>({product_id:'x',name:'x',brand:null,price:1,original_price:null,multi_buy_quantity:null,multi_buy_price:null,quantity:'',product_url:'https://www.voorbeeld.nl/p',
  retailer:'jumbo',promotion_type:'percentage',promotion_status:'active',promotional_keywords:[],valid_from:plus(-2),valid_until:plus(4),unified_category:'zuivel-eieren',...o});
const PRODUCTS=[
  P({product_id:'j1',name:'Jumbo Halfvolle melk',price:0.99,original_price:1.19,quantity:'1 l',promotional_keywords:['ACTIE']}),
  P({product_id:'j2',name:'Calvé Pindakaas',retailer:'jumbo',price:1.25,original_price:3.79,multi_buy_quantity:2,multi_buy_price:2.5,promotion_type:'multi_buy',promotional_keywords:['2 VOOR 2.50'],unified_category:'ontbijt-beleg',quantity:'350 g'}),
  P({product_id:'j3',name:'Milka melkchocolade',retailer:'jumbo',price:1.5,original_price:2,unified_category:'snoep-koek-chips'}),
  P({product_id:'j4',name:'Jumbo Kerststol',retailer:'jumbo',price:3,original_price:4,promotion_status:'upcoming',valid_from:plus(3),valid_until:plus(9),unified_category:'brood-bakkerij'}),
  P({product_id:'a1',name:'AH Halfvolle melk',retailer:'albert_heijn',price:1.09,original_price:1.29}),
  P({product_id:'a2',name:'AH Volkoren pasta',retailer:'albert_heijn',price:0.99,original_price:1.39,unified_category:'pasta-rijst-wereld'}),
  P({product_id:'l1',name:'Milbona halfvolle melk',retailer:'lidl',price:0.89,original_price:1.05,loyalty_price:0.79,loyalty_program:'Lidl Plus',loyalty_benefit:'checkout_price'}),
  P({product_id:'d1',name:'Dirk Appels Elstar',retailer:'dirk',price:1.99,original_price:2.79,unified_category:'groente-fruit'}),
  P({product_id:'s1',name:'Spar Halfvolle melk',retailer:'spar',price:0.95,original_price:1.2}),
];
function firebase(t){
  const by=N.group(PRODUCTS,today), meta={t,day:today,bron:'PrijsProfeet',s:{}}, docs={};
  Object.entries(by).forEach(([s,rows])=>{ const cs=N.chunk(rows); meta.s[s]={n:rows.length,c:cs.length}; cs.forEach((c,i)=>docs[s+'_'+i]=JSON.stringify(c)) });
  return {meta,docs};
}
// samen.js vervangen door een nagebootste versie
const STUB=`window.samen={on:true,name:'Thuis',uid:'u1',me:'Benny',members:[],push(){},open(){window.__samenOpen=1},
  async aanbodRead(ids){ window.__reads=(window.__reads||0)+1; const f=window.__fb; if(f.err) return {err:f.err}; if(f.hang) await new Promise(()=>{});
    const want=typeof ids==='function'?ids(f.meta):ids; window.__want=want; const docs={}; want.forEach(id=>{ if(f.docs[id]) docs[id]=f.docs[id] }); return {meta:f.meta,docs} }};`;

(async()=>{
  await new Promise(r=>srv.listen(0,r));const url='http://localhost:'+srv.address().port+'/index.html';
  const b=await chromium.launch();
  const c=await b.newContext({...devices['iPhone 14']}),p=await c.newPage();
  const errs=[];p.on('pageerror',e=>errs.push(e.message));p.on('console',m=>{if(m.type()==='error'&&!/Failed to load resource/.test(m.text()))errs.push(m.text())});
  await c.route('**/samen.js',r=>r.fulfill({contentType:'text/javascript',body:STUB}));
  await c.route('https://raw.githubusercontent.com/**',r=>r.fulfill({contentType:'application/json',body:'[]',headers:{'access-control-allow-origin':'*'}}));
  let fb=firebase(Date.now()-2*36e5);
  await c.addInitScript(f=>{ window.__fb=f },fb);
  await p.goto(url);
  await p.evaluate(()=>{ localStorage.setItem('cal.shop',JSON.stringify([{id:'s1',name:'melk',g:null,u:'',src:'',done:false},{id:'s2',name:'pindakaas',g:null,u:'',src:'',done:false},{id:'s3',name:'kiwi',g:null,u:'',src:'',done:false}])) });
  await p.reload();

  // ----- ophalen: alleen de winkels die je kiest (standaard AH, Jumbo, Lidl, Aldi, Plus, Dirk) -----
  await p.waitForFunction(()=>aanbod._data().netList.length>0,null,{timeout:8000});
  const want=await p.evaluate(()=>window.__want);
  assert.deepStrictEqual(want.sort(),['albert_heijn_0','dirk_0','jumbo_0','lidl_0'],'Spar niet gekozen, dus niet geladen');
  // nog eens: binnen drie uur niet opnieuw
  assert.strictEqual(await p.evaluate(()=>aanbod.netMaybe()),null);

  // ----- op de boodschappenlijst -----
  await p.click('#hshop'); await p.waitForSelector('#aoban');
  assert((await p.textContent('#aoban')).includes('2 producten op je lijst in de aanbieding'),await p.textContent('#aoban'));
  assert((await p.textContent('#aoban')).includes('Bij 3 winkels'),'melk bij drie winkels');
  assert.strictEqual(await p.getAttribute('#shao .ao-src a','href'),'https://www.prijsprofeet.nl','bron met link op de lijst');
  const chips=await p.$$eval('.ao-chip',x=>x.map(e=>e.textContent));
  assert(chips.some(t=>t.startsWith('Lidl')&&t.includes('+2')),'goedkoopste melk bij Lidl, en nog 2: '+chips.join(' | '));
  assert(chips.some(t=>t.startsWith('Jumbo: 2 voor 2,50')),'pindakaas: '+chips.join(' | '));
  assert(!chips.some(t=>/chocolade/i.test(t)));

  // ----- één online aanbieding vanaf de lijst -----
  await p.click('.ao-chip:has-text("Jumbo")'); await p.waitForSelector('.ao-onl');
  assert((await p.textContent('.ao-onl')).includes('Staat op je boodschappenlijst als “pindakaas”. Voor de actie heb je er 2 nodig.'));
  assert((await p.textContent('.ao-big')).includes('€ 1,25 per stuk als je er 2 koopt'));
  assert((await p.textContent('.ao-big')).includes('Normaal € 3,79'));
  assert.strictEqual(await p.getAttribute('a.btn.sec2','href'),'https://www.voorbeeld.nl/p');
  assert(await p.isVisible('#pg-detail .ao-src a'),'bron op de detailpagina');
  await p.click('#rback'); await p.waitForSelector('#aoban');

  // ----- scherm Aanbiedingen -----
  await p.click('#aoban'); await p.waitForSelector('text=Online in de folders');
  const groups=await p.$$eval('#pg-detail h3.ao-st',x=>x.map(e=>e.textContent));
  assert.deepStrictEqual(groups,['melk','pindakaas'],groups.join());
  const melk=await p.evaluate(()=>[...document.querySelector('#pg-detail h3.ao-st').nextElementSibling.querySelectorAll('.ao-row small:last-child')].map(e=>e.textContent.split(' · ')[0]));
  assert.deepStrictEqual(melk,['Lidl','Jumbo','Albert Heijn'],'melk per winkel, goedkoopste eerst: '+melk);
  const stores=await p.$$eval('.ao-net [data-store]',x=>x.map(e=>e.textContent.replace(/\s+/g,' ').trim()));
  assert(stores.find(t=>t.startsWith('JUJumbo')||t.includes('Jumbo')).includes('3 acties · 1 volgende week · 2 voor je lijst'),stores.join(' | '));
  assert(stores.find(t=>t.includes('Aldi')).includes('Geen acties gevonden'));
  assert((await p.textContent('#pg-detail')).includes('Bijgewerkt vandaag'));
  assert(await p.isVisible('#pg-detail .ao-src a'),'bron op het scherm Aanbiedingen');
  await p.screenshot({path:'/tmp/aanbodnet1.png',fullPage:true});

  // ----- zoeken in alle aanbiedingen, over alle winkels -----
  await p.fill('#aoq','MELK'); await p.waitForTimeout(50);
  assert(await p.isHidden('#aomain'),'rest verborgen tijdens zoeken');
  assert(await p.isVisible('#aores .ao-src a'),'bron bij de zoekresultaten');
  await p.screenshot({path:'/tmp/aanbodzoek.png'});
  const zs=await p.$$eval('#aores h3.ao-st',x=>x.map(e=>e.firstChild.textContent.trim()));
  assert.strictEqual(zs[0],'Lidl','goedkoopste winkel eerst: '+zs);
  ['Albert Heijn','Jumbo'].forEach(w=>assert(zs.includes(w),w+' in '+zs));
  assert((await p.textContent('#aores')).includes('Jumbo Kerststol')===false);
  await p.fill('#aoq','kerststol'); await p.waitForTimeout(50);
  assert((await p.textContent('#aores')).includes('vanaf'),'ook volgende week');
  await p.fill('#aoq','volkoren pasta'); await p.waitForTimeout(50);
  await p.click('#aores .ao-row:has-text("pasta") .ao-add');
  assert(await p.evaluate(()=>shop.some(i=>/pasta/i.test(i.name))),'pasta op de lijst');
  assert.strictEqual(await p.inputValue('#aoq'),'volkoren pasta','zoekterm blijft staan');
  assert(await p.$('#aores .ao-row:has-text("pasta") .ao-on'),'staat nu op je lijst');
  await p.fill('#aoq','qqqzz'); await p.waitForTimeout(50);
  assert((await p.textContent('#aores')).includes('Niets gevonden'));
  await p.fill('#aoq',''); await p.waitForTimeout(50);
  assert(await p.isVisible('#aomain'),'alles weer zichtbaar');

  // ----- weekoverzicht van Jumbo -----
  await p.click('[data-store=jumbo]'); await p.waitForSelector('#aonq');
  assert((await p.textContent('.pmeta')).includes('3 acties deze week, 1 vanaf volgende week'));
  assert.strictEqual(await p.$$eval('#aonmain h2.bn-h:has-text("Voor je boodschappenlijst") + .card .ao-row',x=>x.length),2);
  await p.click('summary:has-text("Volgende week")'); await p.waitForSelector('[data-cat="__next"] .ao-row');
  assert((await p.textContent('[data-cat="__next"]')).includes('Kerststol')&&(await p.textContent('[data-cat="__next"]')).includes('vanaf'));
  await p.click('summary:has-text("Snoep")'); await p.waitForSelector('[data-cat^="Snoep"] .ao-row');
  assert((await p.textContent('#aonmain')).includes('Milka melkchocolade'));
  await p.fill('#aonq','chocola'); await p.waitForTimeout(50);
  assert((await p.textContent('#aonres')).includes('Milka'),'zoeken in de folder');
  assert(await p.isHidden('#aonmain'));
  await p.fill('#aonq','');
  // zet de chocolade op de lijst
  await p.click('#aonmain .ao-row:has-text("Milka") .ao-add');
  assert(await p.evaluate(()=>shop.some(i=>/milka/i.test(i.name))),'op de lijst gezet');
  assert(await p.isVisible('#pg-detail .ao-src a'),'bron op het weekoverzicht');
  await p.screenshot({path:'/tmp/aanbodnet2.png',fullPage:true});
  await p.click('#rback'); await p.waitForSelector('text=Online in de folders');

  // ----- winkels kiezen -----
  await p.click('#aonetpick'); await p.waitForSelector('#aonps');
  await p.click('#aonps [data-k=lidl]'); await p.click('#aonps [data-k=spar]'); await p.click('#aonpok');
  await p.waitForFunction(()=>aanbod._data().netList.some(o=>o.sk==='spar'));
  assert(await p.evaluate(()=>!aanbod._data().netList.some(o=>o.sk==='lidl')),'Lidl weg');
  assert.deepStrictEqual(await p.evaluate(()=>window.__want),['spar_0'],'alleen Spar erbij gehaald');
  assert.deepStrictEqual(await p.evaluate(()=>JSON.parse(localStorage.getItem('cal.aanbodnetwinkels'))),['albert_heijn','jumbo','aldi','plus','dirk','spar']);

  // ----- uit de cache na opnieuw openen, ook als Firebase (nog) niet antwoordt -----
  await p.evaluate(()=>{ window.__fb.hang=1 });
  await c.addInitScript(()=>{ window.__fb.hang=1 });
  await p.reload();
  await p.waitForFunction(()=>aanbod._data().netList.length>0,null,{timeout:5000});
  await p.evaluate(()=>showTab('shop')); await p.waitForSelector('#aoban');

  // ----- verouderd (de Action draait niet): niets tonen -----
  await p.evaluate(t=>{ const d=aanbod._data(); aanbod._setNet({t,day:'',rows:d.net.rows,n:d.net.n}) },Date.now()-30*36e5);
  await p.waitForTimeout(100);
  assert(!(await p.$('.ao-chip')),'oude prijzen niet tonen');
  await p.evaluate(()=>aanbod.open({from:'shop'})); await p.waitForSelector('text=Online in de folders');
  assert((await p.textContent('.ao-netmsg')).includes('ouder dan een dag'),await p.textContent('.ao-net')+JSON.stringify(await p.evaluate(()=>aanbod._data().netState)));

  // ----- niet ingelogd -----
  const c2=await b.newContext({...devices['iPhone 14']}),p2=await c2.newPage(); p2.on('pageerror',e=>errs.push(e.message));
  await c2.route('**/samen.js',r=>r.fulfill({contentType:'text/javascript',body:STUB}));
  await c2.addInitScript(()=>{ window.__fb={err:'login'} });
  await p2.goto(url); await p2.evaluate(()=>aanbod.open({from:'home'})); await p2.waitForSelector('text=Online in de folders');
  await p2.waitForFunction(()=>window.__reads>=1); await p2.evaluate(()=>aanbod.open({from:'home'}));
  assert((await p2.textContent('.ao-netmsg')).includes('Log in bij Samen delen'));
  await p2.click('#aonetlogin'); assert(await p2.evaluate(()=>window.__samenOpen===1));

  assert.deepStrictEqual(errs,[],errs.join('\n'));
  await b.close(); srv.close();
  console.log('aanbodnet-app: alles goed');
})().catch(e=>{ console.error(e); process.exit(1) });
