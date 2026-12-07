// Waar is je lijst het goedkoopst, in de app: node tests/prijsvergelijk.test.js  (vanuit de map van de app, met playwright)
// Checkjebon en Firebase (samen.js) worden nagebootst; de online aanbiedingen gaan door de echte vertaling (aanbodnet.js).
const http=require('http'),fs=require('fs'),path=require('path'),assert=require('assert');
const {chromium,devices}=require('playwright');
const N=require('../aanbodnet.js');
const root=path.join(__dirname,'..');
const types={'.html':'text/html','.js':'text/javascript','.css':'text/css','.json':'application/json','.png':'image/png'};
const srv=http.createServer((q,r)=>{const f=path.join(root,q.url.split('?')[0]==='/'?'index.html':q.url.split('?')[0]);fs.readFile(f,(e,d)=>{if(e){r.writeHead(404);r.end();return}r.writeHead(200,{'content-type':types[path.extname(f)]||'application/octet-stream'});r.end(d)})});
const today=new Date().toLocaleDateString('sv-SE');
const plus=n=>{ const x=new Date(today+'T12:00:00'); x.setDate(x.getDate()+n); return x.toLocaleDateString('sv-SE') };
// winkelprijzen zoals Checkjebon ze levert
const CJ=[
  {n:'ah',d:[{n:'AH Halfvolle melk',l:'a1',p:1.19,s:'1 l'},{n:'AH Scharreleieren',l:'a2',p:2.59,s:'10 st'},{n:'Calvé Pindakaas',l:'a3',p:3.79,s:'350 g'},{n:'AH Elstar appels',l:'a4',p:2.49,s:'1 kg'},{n:'AH Rode kool met appel',l:'a5',p:.99,s:'350 g'}]},
  {n:'jumbo',d:[{n:'Jumbo Halfvolle melk',l:'j1',p:.99,s:'1 l'},{n:'Jumbo Eieren',l:'j2',p:1.99,s:'6 st'},{n:'Calvé Pindakaas',l:'j3',p:3.69,s:'350 g'},{n:'Jumbo Appels',l:'j4',p:1.99,s:'1 kg'},{n:'Jumbo Pindakaas naturel',l:'j5',p:1.79,s:'600 g'}]},
  {n:'lidl',d:[{n:'Milbona halfvolle melk',l:'l1',p:.89,s:'1 l'},{n:'Eieren',l:'l2',p:1.59,s:'10 st'},{n:'Pindakaas',l:'l3',p:1.25,s:'600 g'}]},
  {n:'vomar',d:[{n:'Melk halfvol',l:'v1',p:1.05,s:'1 l'}]},
];
const P=o=>({product_id:'x',name:'x',brand:null,price:1,original_price:null,multi_buy_quantity:null,multi_buy_price:null,quantity:'',product_url:'https://www.voorbeeld.nl/p',
  retailer:'jumbo',promotion_type:'percentage',promotion_status:'active',promotional_keywords:[],valid_from:plus(-2),valid_until:plus(4),unified_category:'zuivel-eieren',...o});
const PRODUCTS=[
  P({product_id:'j3',name:'Calvé Pindakaas',retailer:'jumbo',price:2.5,original_price:3.69,multi_buy_quantity:2,multi_buy_price:5,promotion_type:'multi_buy',promotional_keywords:['2 VOOR 5.00'],quantity:'350 g'}),
  P({product_id:'a1',name:'AH Halfvolle melk',retailer:'albert_heijn',price:.79,original_price:1.19,quantity:'1 l'}),
  P({product_id:'a9',name:'AH Appels met kaneel taartvulling',retailer:'albert_heijn',price:.5,original_price:1.5,quantity:'400 g'}),
  P({product_id:'a8',name:'AH Pasta maaltijdbox met melk',retailer:'albert_heijn',price:.3,original_price:4,quantity:'1 l'}),
];
function firebase(t){
  const by=N.group(PRODUCTS,today), meta={t,day:today,bron:'PrijsProfeet',s:{}}, docs={};
  Object.entries(by).forEach(([s,rows])=>{ const cs=N.chunk(rows); meta.s[s]={n:rows.length,c:cs.length}; cs.forEach((c,i)=>docs[s+'_'+i]=JSON.stringify(c)) });
  return {meta,docs};
}
const STUB=`window.samen={on:true,name:'Thuis',uid:'u1',me:'Benny',members:[],push(){},open(){},
  async aanbodRead(ids){ const f=window.__fb; const want=typeof ids==='function'?ids(f.meta):ids; const docs={}; want.forEach(id=>{ if(f.docs[id]) docs[id]=f.docs[id] }); return {meta:f.meta,docs} }};`;
const LIST=[{id:'s1',name:'melk',g:null,u:'',src:'',done:false},{id:'s2',name:'eieren',g:10,u:'st',src:'',done:false},{id:'s3',name:'pindakaas',g:null,u:'',src:'',done:false},
  {id:'s4',name:'appels',g:null,u:'',src:'',done:false},{id:'s5',name:'saffraan',g:null,u:'',src:'',done:false},{id:'s6',name:'brood',g:null,u:'',src:'',done:true}];
const txt=async(p,s)=>(await p.textContent(s)).replace(/\s+/g,' ').replace(/ /g,' ');

(async()=>{
  await new Promise(r=>srv.listen(0,r));const url='http://localhost:'+srv.address().port+'/index.html';
  const b=await chromium.launch();
  const c=await b.newContext({...devices['iPhone 14']}),p=await c.newPage();
  const errs=[];p.on('pageerror',e=>errs.push(e.message));p.on('console',m=>{if(m.type()==='error'&&!/Failed to load resource/.test(m.text()))errs.push(m.text())});
  await c.route('**/samen.js',r=>r.fulfill({contentType:'text/javascript',body:STUB}));
  let cjHits=0;
  await c.route('https://raw.githubusercontent.com/**',r=>{ cjHits++; r.fulfill({contentType:'application/json',body:JSON.stringify(CJ),headers:{'access-control-allow-origin':'*'}}) });
  await c.addInitScript(f=>{ window.__fb=f },firebase(Date.now()-36e5));
  await p.goto(url);
  await p.evaluate(l=>{ localStorage.setItem('cal.shop',JSON.stringify(l)) },LIST);
  await p.reload();
  await p.waitForFunction(()=>aanbod._data().netList.length>0,null,{timeout:8000});

  // ----- ingang op de boodschappenlijst -----
  await p.click('#hshop'); await p.waitForSelector('#pvent');
  assert((await txt(p,'#pvent')).includes('Waar is je lijst het goedkoopst?'));

  // ----- nog geen winkelprijzen: eerst ophalen -----
  await p.click('#pvent'); await p.waitForSelector('#pvfetch');
  assert.strictEqual(cjHits,0,'niet zomaar 10 MB ophalen');
  await p.click('#pvfetch'); await p.waitForSelector('.pv-hero');
  assert.strictEqual(cjHits,1);
  const meta=await txt(p,'#pg-detail .pmeta');
  assert(meta.includes('4 van 5 producten gevonden'),meta);
  assert(meta.includes('Vergeleken op de 3 producten die bij alle 3 winkels te vinden zijn'),meta);
  // ranglijst: Lidl goedkoopst (0,89 + 1,59 + 1,25 = 3,73), AH met de melkaanbieding (0,79 + 2,59 + 3,79 = 7,17), Jumbo (0,99 + 2x1,99 + 1,79 = 6,76: grote pot pindakaas, geen '2 voor')
  const rows=await p.$$eval('.pv-r',x=>x.map(e=>e.textContent.replace(/\s+/g,' ').replace(/ /g,' ').trim()));
  assert(rows[0].includes('Lidl')&&rows[0].includes('€ 3,73')&&rows[0].includes('goedkoopst'),rows[0]);
  assert(rows[1].includes('Jumbo')&&rows[1].includes('€ 6,76')&&rows[1].includes('+€ 3,03')&&rows[1].includes('+81%'),rows[1]);
  assert(rows[2].includes('Albert Heijn')&&rows[2].includes('€ 7,17')&&rows[2].includes('+€ 3,44')&&rows[2].includes('+92%'),rows[2]);
  assert(rows[0].includes('3 van 5 gevonden')&&rows[0].includes('hele lijst ≈'),'Lidl heeft geen appels: '+rows[0]);
  assert((await txt(p,'.pv-hero')).includes('Scheelt tot € 3,44 (92%) met Albert Heijn'),await txt(p,'.pv-hero'));
  assert((await txt(p,'.pv-hero')).includes('Bij Lidl niet gevonden: appels'));
  assert((await txt(p,'#pg-detail')).includes('Te weinig gevonden om eerlijk te vergelijken: Vomar (1 van 5)'));
  // per product, ook wat niet gevonden is
  const items=await p.$$eval('.pv-i',x=>x.map(e=>e.textContent.replace(/\s+/g,' ').replace(/ /g,' ').trim()));
  assert.strictEqual(items.length,5,'gehaald telt niet mee');
  assert(items.find(t=>t.startsWith('saffraan')).includes('Niet gevonden'));
  assert(items.find(t=>t.startsWith('eieren')).includes('10 st'));
  // verdelen
  // melk is bij AH in de aanbieding (0,79), de rest het goedkoopst bij Lidl
  const sp0=await txt(p,'.pv-split');
  assert(sp0.includes('€ 3,63 als je elk product haalt waar het het goedkoopst is: € 0,10 (3%) minder dan alles bij Lidl, verdeeld over 2 winkels'),sp0);
  // bronnen
  assert.strictEqual(await p.getAttribute('#pg-detail .ao-src a[href*=checkjebon]','href'),'https://github.com/supermarkt/checkjebon');
  assert.strictEqual(await p.getAttribute('#pg-detail .ao-src a[href*=prijsprofeet]','href'),'https://www.prijsprofeet.nl','PrijsProfeet: AH-melk komt uit hun aanbiedingen');
  await p.screenshot({path:'/tmp/pv1.png',fullPage:true});

  // ----- één winkel: Albert Heijn -----
  await p.click('.pv-r[data-store="Albert Heijn"]'); await p.waitForSelector('.pv-tot');
  const ah=await txt(p,'#pg-detail');
  assert(ah.includes('AH Halfvolle melk')&&ah.includes('25% korting')||ah.includes('34% korting'),'melk in de aanbieding: '+ah);
  assert(ah.includes('AH Elstar appels'),'gewone appels');
  assert(!ah.includes('kaneel')&&!ah.includes('Rode kool')&&!ah.includes('maaltijdbox'),'geen samengestelde producten: '+ah);
  assert(ah.includes('Niet gevonden')&&ah.includes('saffraan'));
  await p.screenshot({path:'/tmp/pv2.png',fullPage:true});
  await p.click('#rback'); await p.waitForSelector('.pv-hero');

  // ----- één product: pindakaas, met de actie-tip bij Jumbo -----
  await p.click('.pv-i[data-item=s3]'); await p.waitForSelector('.pv-p[data-s]');
  const pk=await txt(p,'#pg-detail');
  assert(pk.includes('Jumbo Pindakaas naturel'),pk);
  assert(pk.includes('2 voor 5,00')&&pk.includes('geldt pas bij 2 stuks'),'tip: '+pk);
  // ----- zelf kiezen: bij Jumbo de Calvé -----
  await p.click('.pv-p[data-s=Jumbo]'); await p.waitForSelector('#pvos .pv-o');
  await p.fill('#pvq','calv'); await p.waitForTimeout(350);
  await p.click('#pvos .pv-o:has-text("Calvé")'); await p.waitForSelector('.pv-tag.me');
  assert((await txt(p,'.pv-p[data-s=Jumbo]')).includes('Calvé Pindakaas')&&(await txt(p,'.pv-p[data-s=Jumbo]')).includes('Jouw keuze'));
  assert.deepStrictEqual(await p.evaluate(()=>JSON.parse(localStorage.getItem('cal.lijstkeuze'))),{pindakaas:{Jumbo:{n:'Calvé Pindakaas'}}});
  // niet te koop bij Lidl
  await p.click('.pv-p[data-s=Lidl]'); await p.waitForSelector('#pvnone');
  await p.click('#pvnone'); await p.waitForTimeout(200);
  assert((await txt(p,'#pg-detail')).includes('Je gaf aan: niet bij deze winkel'));
  await p.click('#rback'); await p.waitForSelector('.pv-hero');
  // Lidl heeft nu nog maar 2 van de 4: te weinig om eerlijk mee te vergelijken
  assert((await txt(p,'#pg-detail')).includes('Te weinig gevonden om eerlijk te vergelijken: Lidl (2 van 5)'),'pindakaas telt niet meer bij Lidl');
  assert((await txt(p,'#pg-detail .pmeta')).includes('Alle prijzen zijn te vergelijken'));
  // weer automatisch
  await p.click('.pv-i[data-item=s3]'); await p.waitForSelector('.pv-p[data-s]');
  await p.click('.pv-p[data-s=Lidl]'); await p.click('#pvauto'); await p.waitForTimeout(200);
  await p.click('.pv-p[data-s=Jumbo]'); await p.click('#pvauto'); await p.waitForTimeout(200);
  assert.deepStrictEqual(await p.evaluate(()=>JSON.parse(localStorage.getItem('cal.lijstkeuze'))),{});

  // ----- winkels kiezen: alleen AH en Jumbo -----
  await p.click('#rback'); await p.waitForSelector('#pvst');
  await p.click('#pvst'); await p.waitForSelector('#pvsts');
  await p.click('#pvsts [data-s=Lidl]'); await p.click('#pvsts [data-s=Vomar]'); await p.click('#pvstok'); await p.waitForTimeout(300);
  const rows2=await p.$$eval('.pv-r',x=>x.map(e=>e.getAttribute('data-store')));
  assert.deepStrictEqual(rows2,['Jumbo','Albert Heijn']);
  // melk bij AH (actie), de rest bij Jumbo: verdelen scheelt wat
  const sp=await txt(p,'.pv-split');
  assert(/als je elk product haalt waar het het goedkoopst is: € [\d,]+ \(\d+%\) minder dan alles bij Jumbo, verdeeld over 2 winkels/.test(sp),sp);
  assert.deepStrictEqual(await p.evaluate(()=>JSON.parse(localStorage.getItem('cal.lijstwinkels'))),['Albert Heijn','Jumbo']);
  await p.screenshot({path:'/tmp/pv3.png',fullPage:true});

  // ----- de aanbiedingen op de lijst: geen samengestelde producten -----
  await p.evaluate(()=>showTab('shop')); await p.waitForSelector('#aoban');
  const chips=await p.$$eval('.ao-chip',x=>x.map(e=>e.textContent));
  assert(!chips.some(t=>/kaneel|maaltijdbox/i.test(t)),'appels met kaneel en maaltijdbox horen niet bij appels of melk: '+chips.join(' | '));
  assert(chips.some(t=>t.startsWith('Albert Heijn')),'wel de echte melk: '+chips.join(' | '));

  assert.deepStrictEqual(errs,[],errs.join('\n'));
  await b.close(); srv.close();
  console.log('prijsvergelijk: alles goed');
})().catch(e=>{ console.error(e); process.exit(1) });
