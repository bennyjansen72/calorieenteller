// Aanbiedingen: node tests/aanbod.test.js  (vanuit de map van de app, met playwright)
// De fotoverwerking en Checkjebon worden nagebootst; de gelezen woorden gaan wel door de echte aanbod-ontleding.
const http=require('http'),fs=require('fs'),path=require('path'),assert=require('assert');
const {chromium,devices}=require('playwright');
const root=path.join(__dirname,'..');
const types={'.html':'text/html','.js':'text/javascript','.css':'text/css','.json':'application/json','.png':'image/png'};
const srv=http.createServer((q,r)=>{const f=path.join(root,q.url.split('?')[0]==='/'?'index.html':q.url.split('?')[0]);fs.readFile(f,(e,d)=>{if(e){r.writeHead(404);r.end();return}r.writeHead(200,{'content-type':types[path.extname(f)]||'application/octet-stream'});r.end(d)})});
// een folderpagina zoals de tekstherkenning hem teruggeeft: woorden met hun plek
const W=(t,x,y,h)=>({t,x0:x,y0:y,x1:x+t.length*h*.55,y1:y+h,c:92});
const words=(line,x,y,h)=>{ let cx=x; return line.split(' ').map(s=>{ const o=W(s,cx,y,h); cx=o.x1+h*.35; return o }) };
const FOLDER=[...words('Jumbo',40,20,50),...words('Geldig t/m di 15 december',40,80,18),
  ...words('Jumbo Halfvolle melk',40,200,30),...words('1 liter',40,240,20),...words('2 voor',40,300,60),...words('2,00',40,370,70),
  ...words('Calvé Pindakaas',520,200,30),...words('350 gram',520,240,20),W('2',530,300,110),W('49',595,302,55),...words('van 3,79',520,425,20),
  ...words('Unox Rookworst',40,600,30),...words('1+1',40,650,60),...words('GRATIS',40,720,30),...words('3,49',300,650,70)];
let CJ=[{n:'ah',d:[{n:'AH Halfvolle melk',l:'a1',p:1.19,s:'1 l'},{n:'Calvé Pindakaas',l:'a2',p:3.79,s:'350 g'},{n:'Unox Rookworst',l:'a3',p:3.49,s:'275 g'}]},
  {n:'dirk',d:[{n:'Calvé pindakaas',l:'d2',p:3.29,s:'350 g'},{n:'Sinaasappelsap',l:'d4',p:2.49,s:'1,5 l'}]}];

(async()=>{
  await new Promise(r=>srv.listen(0,r));const url='http://localhost:'+srv.address().port+'/index.html';
  const b=await chromium.launch();
  const c=await b.newContext({...devices['iPhone 14']}),p=await c.newPage();
  const errs=[];p.on('pageerror',e=>errs.push(e.message));p.on('console',m=>{if(m.type()==='error')errs.push(m.text())});
  await c.route('https://raw.githubusercontent.com/**',r=>r.fulfill({contentType:'application/json',body:JSON.stringify(CJ),headers:{'access-control-allow-origin':'*'}}));
  await p.goto(url);
  // een eerdere bon met de pindakaas, en een boodschappenlijst
  await p.evaluate(()=>{ localStorage.setItem('cal.bonnen',JSON.stringify([{id:'b1',s:'Albert Heijn',d:'2026-11-20',tot:3.79,t:1,l:[{n:'Calve pindakaas',o:'CALVE PINDAKAAS',q:1,p:3.79,k:0,e:'',m:350,u:'g'}]}]));
    localStorage.setItem('cal.shop',JSON.stringify([{id:'s1',name:'melk',g:null,u:'',src:'',done:false},{id:'s2',name:'pindakaas',g:null,u:'',src:'',done:false},{id:'s3',name:'melkchocolade',g:null,u:'',src:'',done:false},{id:'s4',name:'appels',g:null,u:'',src:'',done:false}])) });
  await p.reload();

  // ----- namen koppelen -----
  const S=(a,o)=>p.evaluate(([a,o])=>aanbod.matchScore(a,o),[a,o]);
  assert(await S('melk',{n:'Jumbo Halfvolle melk'}),'melk past bij halfvolle melk');
  assert(await S('karnemelk',{n:'Jumbo karnemelk 1 l'}),'samenstelling');
  assert(!(await S('melk',{n:'Milka melkchocolade'})),'melkchocolade is geen melk');
  assert(await S('tomaten',{n:'Trostomaat'}),'meervoud en samenstelling');
  assert(!(await S('halfvolle melk',{n:'Volle melk'})),'halfvolle is niet volle');
  assert(await S('pindakaas',{n:'Calvé Pindakaas'}));

  // ----- via de boodschappenlijst naar Aanbiedingen -----
  await p.click('#hshop'); await p.waitForSelector('#shao2');
  assert(!(await p.$('.ao-chip')),'nog geen aanbiedingen');
  await p.click('#shao2'); await p.waitForSelector('text=Aanbieding scannen');
  assert((await p.textContent('#aodrops')).includes('Nog niet gemeten'));
  // scannen: de fotoverwerking nagebootst, de woorden gaan door de echte ontleding
  await p.evaluate(ws=>{ aanbodScan.readOffers=async(f,st,o)=>{ st&&st('Aanbieding lezen… 50%'); const r=AanbodParse.parseOffers(ws,{today:'2026-12-07',...o}); return {r,words:ws,image:'data:image/gif;base64,R0lGODlhAQABAAAAACw=',text:r.text} } },FOLDER);
  await p.setInputFiles('#aof2',path.join(root,'icon-180.png'));
  await p.waitForSelector('text=Aanbiedingen controleren');
  assert.strictEqual(await p.$$eval('.ao-ed',x=>x.length),3,'drie aanbiedingen op de foto');
  assert(await p.isVisible('#aost button.on:has-text("Jumbo")'),'winkel gelezen');
  assert.strictEqual(await p.inputValue('#aoend'),'2026-12-15','einddatum gelezen');
  assert.strictEqual(await p.inputValue('.ao-ed[data-i="0"] .bn-n'),'Jumbo Halfvolle melk');
  assert(await p.isVisible('.ao-ed[data-i="0"] .ao-kinds button.on:has-text("n voor")'));
  assert((await p.textContent('#aolv0')).includes('€ 1,00 per stuk bij 2 stuks'),await p.textContent('#aolv0'));
  assert((await p.textContent('#aolv0')).includes('per liter'),'per liter');
  assert((await p.textContent('#aolv0')).includes('Staat op je lijst als “melk”'));
  // pindakaas: 2,49 tegen 3,79 op je eigen bon
  assert.strictEqual(await p.inputValue('.ao-ed[data-i="1"] [data-f=now]'),'2,49');
  assert.strictEqual(await p.inputValue('.ao-ed[data-i="1"] [data-f=was]'),'3,79');
  assert((await p.textContent('#aolv1')).includes('Echte aanbieding'),await p.textContent('#aolv1'));
  assert.strictEqual(await p.textContent('#aolv1 b'),'€\u00a07,11 per kg','prijs per kilo, niet dubbel');
  // rookworst: 1+1 gratis, niet op de lijst; wel zetten
  assert(await p.isVisible('.ao-ed[data-i="2"] .ao-kinds button.on:has-text("1+1")'));
  assert((await p.textContent('#aolv2')).includes('€ 1,75 per stuk bij 2 stuks'),await p.textContent('#aolv2'));
  await p.check('.ao-ed[data-i="2"] [data-f=put]');
  // verbeteren: naam aanpassen (wordt onthouden), actie wisselen en terug
  await p.fill('.ao-ed[data-i="0"] .bn-n','Halfvolle melk');
  await p.click('.ao-ed[data-i="0"] .ao-kinds button:has-text("Prijs")');
  assert.strictEqual(await p.inputValue('.ao-ed[data-i="0"] [data-f=now]'),'1,00','2 voor 2,00 wordt 1,00 per stuk');
  await p.click('.ao-ed[data-i="0"] .ao-kinds button:has-text("n voor")'); await p.fill('.ao-ed[data-i="0"] [data-f=ap]','2,00');
  await p.screenshot({path:'/tmp/aanbod1.png',fullPage:true});
  await p.click('#aosave2'); await p.waitForSelector('text=Voor je boodschappenlijst');
  // per product op je lijst een kaartje met de beste aanbieding per winkel
  const mine=await p.evaluate(()=>{ const h=[...document.querySelectorAll('#pg-detail h2.bn-h')].find(e=>e.textContent.startsWith('Voor je boodschappenlijst')); const out=[];
    for(let e=h.nextElementSibling;e&&e.tagName!=='H2';e=e.nextElementSibling) e.querySelectorAll('.ao-row .t').forEach(t=>out.push(t.firstChild.textContent.trim())); return out });
  assert.deepStrictEqual(mine.sort(),['Calvé Pindakaas','Halfvolle melk','Unox Rookworst'],mine.join());
  assert.strictEqual(await p.evaluate(()=>shop.filter(i=>/rookworst/i.test(i.name)).map(i=>[i.g,i.u])[0].join()),'2,st','rookworst met 2 stuks op de lijst');
  assert(await p.evaluate(()=>aanbod._data().offers.every(o=>o.s==='Jumbo'&&o.end==='2026-12-15')));
  assert.strictEqual(await p.evaluate(()=>JSON.parse(localStorage.getItem('cal.aanbodalias'))['jumbo halfvolle melk']),'Halfvolle melk','naam geleerd');
  await p.screenshot({path:'/tmp/aanbod2.png',fullPage:true});

  // ----- één aanbieding: echte-aanbieding-check met de prijzen van de actie -----
  await p.click('.ao-main:has-text("Calvé Pindakaas") >> nth=0'); await p.waitForSelector('.bp-big');
  assert.strictEqual(await p.inputValue('.bpp'),'2,49'); assert.strictEqual(await p.inputValue('.bpv'),'3,79');
  assert.strictEqual(await p.textContent('.bp-v b'),'Echte aanbieding');
  assert(await p.isVisible('.ao-onl'),'staat op je lijst');
  await p.screenshot({path:'/tmp/aanbod3.png',fullPage:true});
  // koppelen aan een ander product op de lijst
  await p.click('#aolink'); await p.click('#aolk button:has-text("appels")'); await p.click('#aolkok');
  assert(await p.evaluate(()=>aanbod._data().offers.find(o=>/Pindakaas/.test(o.n)).li.includes('appels')));
  // wijzigen en verwijderen werken vanaf de detailpagina
  await p.click('#aoed'); await p.waitForSelector('text=Aanbieding wijzigen'); await p.fill('.ao-ed[data-i="0"] [data-f=now]','2,29'); await p.click('#aosave');
  await p.waitForSelector('.bp-big'); assert.strictEqual(await p.inputValue('.bpp'),'2,29');

  // ----- op de boodschappenlijst -----
  await p.click('#rback'); await p.click('#rback'); await p.waitForSelector('#aoban');
  assert((await p.textContent('#aoban')).includes('in de aanbieding'));
  const chips=await p.$$eval('.srow',x=>x.map(r=>[r.querySelector('.stx b').textContent,!!r.querySelector('.ao-chip')]));
  assert.deepStrictEqual(chips.filter(x=>x[1]).map(x=>x[0]).sort(),['appels','melk','pindakaas','Unox Rookworst'].sort(),JSON.stringify(chips));
  assert((await p.textContent('.srow:has-text("melk") .ao-chip >> nth=0')).includes('Jumbo: 2 voor'),'actie op de lijst');
  // tik op het regeltje: naar de aanbieding, zonder af te vinken
  await p.click('.srow:has-text("pindakaas") .ao-chip'); await p.waitForSelector('.bp-big');
  assert.strictEqual(await p.evaluate(()=>shop.find(i=>i.name==='pindakaas').done),false,'niet afgevinkt');
  await p.click('#rback'); await p.click('#rback'); await p.waitForSelector('#aoban');
  // afgevinkt: geen regeltje meer
  await p.click('.srow:has-text("appels")'); await p.waitForTimeout(600);
  assert(!(await p.$('#shlist .srow.done .ao-chip:visible')));

  // ----- prijsdalingen uit de winkelprijzen -----
  await p.click('#aoban'); await p.waitForSelector('#aocj');
  await p.click('#aocj'); await p.waitForSelector('text=Winkelprijzen opgeslagen');
  assert(await p.evaluate(()=>Object.keys(aanbod._data().watch).length>0),'eerste meting bewaard');
  // een week later: pindakaas bij Dirk goedkoper
  await p.evaluate(()=>{ const w=aanbod._data().watch; Object.values(w).forEach(x=>x.t-=8*864e5) });
  CJ[1].d[0].p=2.49;
  await p.click('#aocj'); await p.waitForSelector('#aodrops .ao-row');
  assert((await p.textContent('#aodrops')).includes('Dirk: € 2,49'),await p.textContent('#aodrops'));
  assert((await p.textContent('#aodrops')).includes('was € 3,29'));
  await p.screenshot({path:'/tmp/aanbod4.png',fullPage:true});
  await p.click('#aodrops [data-drop]'); await p.waitForSelector('.bp-big');
  assert(await p.evaluate(()=>aanbod._data().offers.some(o=>o.src==='cj'&&o.s==='Dirk'&&o.now===2.49)));

  // ----- zelf invullen, verlopen aanbiedingen -----
  await p.click('#rback'); await p.click('#aoself'); await p.waitForSelector('text=Aanbiedingen controleren');
  await p.fill('.ao-ed[data-i="0"] .bn-n','Appelsap'); await p.click('.ao-ed[data-i="0"] .ao-kinds button:has-text("% korting")');
  await p.fill('.ao-ed[data-i="0"] [data-f=ap2]','25'); await p.fill('.ao-ed[data-i="0"] [data-f=was]','2,00');
  assert((await p.textContent('#aolv0')).includes('€ 1,50'),await p.textContent('#aolv0'));
  await p.fill('#aoend','2026-01-01'); await p.click('#aosave'); await p.waitForSelector('#aoold');
  assert(!(await p.textContent('#pg-detail')).includes('Appelsap'),'verlopen niet bij de actieve');
  await p.click('#aoold'); await p.waitForSelector('text=Verlopen aanbiedingen gewist');

  // ----- Kassabonnen en beginscherm laten de aanbiedingen zien; #aanbod opent het scherm -----
  await p.goto(url); await p.waitForSelector('#hbon'); assert((await p.textContent('#hbon')).includes('aanbieding'),await p.textContent('#hbon'));
  await p.click('#hbon'); await p.waitForSelector('#bnao'); await p.click('#bnao'); await p.waitForSelector('text=Aanbieding scannen');
  await p.goto(url+'#aanbod'); await p.reload(); await p.waitForSelector('text=Aanbieding scannen');
  assert(await p.evaluate(()=>KEYS.includes('aanbod')&&KEYS.includes('aanbodalias')),'in de back-up');
  assert.deepStrictEqual(errs,[],'geen fouten: '+errs.join(' | '));
  console.log('aanbod: alles goed');
  await b.close(); srv.close();
})().catch(e=>{console.error(e);process.exit(1)});
