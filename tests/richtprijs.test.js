// Richtprijzen per aangevinkte supermarkt in Producten (v4.34): node tests/richtprijs.test.js [screenshot-prefix]
// Checkjebon wordt nagebootst; met CJ=/pad/naar/supermarkets.json gebruikt de test de echte data (alleen voor schermafbeeldingen).
const http=require('http'),fs=require('fs'),path=require('path'),assert=require('assert');
const {chromium,devices}=require('playwright');
const LP=require('../lijstprijs.js');
const root=path.join(__dirname,'..');
const types={'.html':'text/html','.js':'text/javascript','.css':'text/css','.json':'application/json','.png':'image/png'};
const srv=http.createServer((q,r)=>{const f=path.join(root,q.url.split('?')[0]==='/'?'index.html':q.url.split('?')[0]);fs.readFile(f,(e,d)=>{if(e){r.writeHead(404);r.end();return}r.writeHead(200,{'content-type':types[path.extname(f)]||'application/octet-stream'});r.end(d)})});
const shot=process.argv[2];
const CJ=process.env.CJ?JSON.parse(fs.readFileSync(process.env.CJ,'utf8')):[
  {n:'ah',d:[{n:'AH Halfvolle melk',p:1.29,s:'1 l'},{n:'AH Biologisch Halfvolle melk',p:1.19,s:'1 l'},{n:'AH Melkchocolade reep',p:.99,s:'100 g'},{n:'AH Houdbare halfvolle melk',p:.99,s:'1 l'},
    {n:'AH Citroenen',p:1.29,s:'500 g'},{n:'AH Citroenlimonade',p:.89,s:'1,5 l'},{n:'AH Pindakaas',p:2.49,s:'350 g'},{n:'AH Bananen tros',p:1.35,s:'Tros'}]},
  {n:'jumbo',d:[{n:'Jumbo Halfvolle Melk 1 L',p:.99,s:'1 l'},{n:'Jumbo Citroen Afwasmiddel',p:1.19,s:'500 ml'},{n:'Jumbo Pindakaas Naturel 600 g',p:1.79,s:'600 g'},{n:'Jumbo Bananen 5 stuks',p:1.99,s:'5 stuks'}]},
  {n:'lidl',d:[{n:'Verse halfvolle melk',p:1.57,s:'2 l'},{n:'Citroenen',p:.99,s:'4 stuks'},{n:'Pindakaas',p:1.23,s:'600 g'}]},
  {n:'plus',d:[{n:'PLUS Halfvolle melk',p:1.09,s:'1 l'}]},
];
(async()=>{
  // ----- het rekenwerk zonder scherm -----
  if(!process.env.CJ){
    const list=[]; CJ.forEach(s=>s.d.forEach(p=>list.push({s:{ah:'Albert Heijn',jumbo:'Jumbo',lidl:'Lidl',plus:'Plus'}[s.n],n:p.n,p:p.p,z:p.s})));
    const ix=LP.index(list), r=LP.plain(ix,{name:'Halfvolle melk',g:1000,u:'ml'},['Albert Heijn','Jumbo','Lidl']);
    assert.strictEqual(r['Albert Heijn'].n,'AH Halfvolle melk','gewone melk, geen bio, houdbaar of chocolade');
    assert.deepStrictEqual(r['Albert Heijn'].u,{per:'l',v:1.29});
    assert.strictEqual(r.Lidl.u.v,.79,'2 l: per liter');
    assert.ok(!r.Plus,'alleen de gekozen winkels');
  }
  await new Promise(r=>srv.listen(0,r));const url='http://localhost:'+srv.address().port+'/index.html';
  const b=await chromium.launch(),c=await b.newContext({...devices['iPhone 14'],serviceWorkers:'block',colorScheme:'light'}),p=await c.newPage();
  const errs=[];p.on('pageerror',e=>errs.push(e.message));p.on('console',m=>{if(m.type()==='error'&&!/Failed to load resource/.test(m.text()))errs.push(m.text())});
  let hits=0;
  await c.route('https://raw.githubusercontent.com/**',r=>{ hits++; r.fulfill({contentType:'application/json',body:JSON.stringify(CJ),headers:{'access-control-allow-origin':'*'}}) });
  await c.addInitScript(()=>{ if(localStorage.getItem('seeded'))return; localStorage.setItem('seeded','1');
    localStorage.setItem('cal.bonnen',JSON.stringify([{id:'b1',s:'Albert Heijn',d:'2026-12-08',t:1,l:[{n:'Halfvolle melk',p:1.29,q:1,m:1000,u:'ml'},{n:'Citroen',p:.59,q:1},{n:'Pindakaas',p:2.49,q:1,m:350,u:'g'},{n:'Bananen',p:1.69,q:1},{n:'Saffraan',p:4.99,q:1}]}])) });
  await p.goto(url);await p.click('#hbon');await p.waitForSelector('#bnlist h2.aisle');
  // nog niets gekozen: een knop, geen prijzen, niets opgehaald
  assert.ok((await p.textContent('#bnrp')).includes('Richtprijzen per winkel'));
  assert.strictEqual(await p.$('.rp-row'),null); assert.strictEqual(hits,0);
  // winkels aanvinken
  await p.click('#bnrp');await p.waitForSelector('#rpsts');
  await p.click('#rpsts [data-s="Albert Heijn"]');await p.click('#rpsts [data-s="Jumbo"]');await p.click('#rpsts [data-s="Lidl"]');
  await p.click('#rpok');
  await p.waitForSelector('.rp-row.done .rp-c',{timeout:15000});
  assert.strictEqual(hits,1,'prijzen eenmalig opgehaald');
  assert.deepStrictEqual(JSON.parse(await p.evaluate(()=>localStorage.getItem('cal.richtwinkels'))),['Albert Heijn','Jumbo','Lidl']);
  assert.ok((await p.textContent('.bn-rpbar')).includes('Albert Heijn, Jumbo, Lidl'));
  await p.waitForFunction(()=>![...document.querySelectorAll('[data-rp]')].some(e=>!e.classList.contains('done')));
  const row=async n=>(await p.textContent(`.rp-row[data-rp="${n}"]`)).replace(/\s+/g,' ');
  if(!process.env.CJ){
    const melk=await row('Halfvolle melk');
    assert.ok(/AH€ 1,29€1,29\/l/.test(melk.replace(/\u00a0/g,' ').replace(/ (?=€1)/g,'')),melk);
    assert.ok(await p.$('.rp-row[data-rp="Halfvolle melk"] .rp-c.best:has-text("Lidl")'),'Lidl per liter het goedkoopst');
    // citroen: geen citroenlimonade of afwasmiddel
    const cit=await row('Citroen'); assert.ok(cit.includes('1,29')&&!cit.includes('0,89'),cit);
    assert.ok(await p.$('.rp-row[data-rp="Citroen"] .rp-c.no:has-text("Jumbo")'),'Jumbo heeft alleen afwasmiddel citroen');
    const sf=await row('Saffraan'); assert.ok(/AH–.*Jumbo–.*Lidl–/.test(sf.replace(/\s/g,'')),sf);
    // pindakaas: jij koopt 350 g, maar 600 g per kilo goedkoper telt ook
    assert.ok((await row('Pindakaas')).includes('2,49'));
  }
  if(shot){ await p.evaluate(()=>scrollTo(0,document.querySelector('.bn-rpbar').getBoundingClientRect().top+scrollY-70)); await p.waitForTimeout(300); await p.screenshot({path:shot+'-lijst.png'}) }
  // productpagina: per winkel welk product
  await p.click('.bn-prow[data-k="halfvolle melk"] .t');await p.waitForSelector('#bnrpc .rp-l li');
  const card=(await p.textContent('#bnrpc')).replace(/\s+/g,' ');
  assert.ok(card.includes('Richtprijs per winkel')&&card.includes('AH Halfvolle melk')&&card.includes('Checkjebon'),card);
  if(!process.env.CJ) assert.ok(card.includes('Verse halfvolle melk')&&card.includes('2 l'),card);
  if(shot){ await p.evaluate(()=>scrollTo(0,document.querySelector('#bnrpc').getBoundingClientRect().top+scrollY-120)); await p.waitForTimeout(300); await p.screenshot({path:shot+'-product.png'}) }
  // winkels wijzigen op de productpagina
  await p.click('#rpchg');await p.waitForSelector('#rpsts');await p.click('#rpsts [data-s="Lidl"]');await p.click('#rpok');
  await p.waitForFunction(()=>document.querySelectorAll('#bnrpc .rp-l li').length===2);
  // uitzetten: alles uitvinken
  await p.click('#rback');await p.waitForSelector('#bnrp');await p.click('#bnrp');await p.waitForSelector('#rpsts');
  for(const s of ['Albert Heijn','Jumbo']) await p.click(`#rpsts [data-s="${s}"]`);
  await p.click('#rpok');await p.waitForTimeout(300);
  assert.strictEqual(await p.$('.rp-row'),null);
  assert.ok((await p.textContent('#bnrp')).includes('Richtprijzen per winkel'));
  assert.deepStrictEqual(errs,[]);
  console.log('richtprijs: alles goed');
  await b.close();srv.close();
})().catch(e=>{console.error(e);process.exit(1)});
