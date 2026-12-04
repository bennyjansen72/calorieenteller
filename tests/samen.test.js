// Samen delen met twee (en drie) telefoons tegelijk, tegen de lokale Firebase-emulator. Draaien vanuit de map van de app:
//   npm i firebase@13.4.0 firebase-tools playwright
//   npx firebase emulators:exec --only firestore,auth --project demo-calorieenteller "node tests/samen.test.js"
// De emulator gebruikt firestore.rules, dus de beveiligingsregels worden meegetest.
const http=require('http'),fs=require('fs'),path=require('path'),assert=require('assert');
const {chromium,devices}=require('playwright');
const root=path.join(__dirname,'..');
const sdk=process.env.FIREBASE_SDK||path.dirname(require.resolve('firebase/package.json'));
const types={'.html':'text/html','.js':'text/javascript','.css':'text/css','.json':'application/json','.png':'image/png','.webmanifest':'application/manifest+json'};
const srv=http.createServer((q,r)=>{const u=q.url.split('?')[0].split('#')[0],f=path.join(root,u==='/'?'index.html':u);fs.readFile(f,(e,d)=>{if(e){r.writeHead(404);r.end();return}r.writeHead(200,{'content-type':types[path.extname(f)]||'application/octet-stream'});r.end(d)})});
const wait=(p,fn,arg,ms=10000)=>p.waitForFunction(fn,arg,{timeout:ms});
(async()=>{
  await new Promise(r=>srv.listen(0,r));const url='http://localhost:'+srv.address().port+'/index.html';
  const b=await chromium.launch(), errs=[];
  const phone=async(name,app)=>{
    const c=await b.newContext({...devices['iPhone 14'],serviceWorkers:'block'});
    await c.addInitScript(()=>{window.SAMEN_EMU={projectId:'demo-calorieenteller'}});
    // app: de app op het beginscherm van de iPhone (los van Safari)
    if(app) await c.addInitScript(()=>Object.defineProperty(navigator,'standalone',{get:()=>true}));
    // de Firebase-bibliotheek komt in de test uit node_modules in plaats van van gstatic.com
    await c.route('https://www.gstatic.com/firebasejs/13.4.0/*',r=>r.fulfill({path:path.join(sdk,path.basename(new URL(r.request().url()).pathname)),contentType:'text/javascript',headers:{'access-control-allow-origin':'*'}}));
    const p=await c.newPage(); p.on('pageerror',e=>errs.push(name+': '+e.message)); if(process.env.DEBUG) p.on('console',m=>console.log('  ['+name+']',m.text().slice(0,300))); p.on('dialog',d=>d.accept());
    return {c,p};
  };
  const login=async(p,mode,name,mail)=>{
    await p.waitForSelector('#smgo');
    if(mode==='old') await p.click('#smmode [data-m=old]'); else await p.fill('#smname',name);
    await p.fill('#smmail',mail); await p.fill('#smpw','geheim123'); await p.click('#smgo');
  };
  const items=(p,k='shop')=>p.evaluate(k=>(k==='shop'?shop:stash).map(i=>i.name+(i.done?'✓':'')).sort(),k);
  const has=(p,k,n)=>wait(p,([k,n])=>(k==='shop'?shop:stash).some(i=>i.name===n),[k,n]);

  // --- Benny heeft al een lijst en een Stash, en maakt het huishouden ---
  const A=await phone('Benny'), a=A.p;
  await a.goto(url);
  await a.evaluate(()=>{shopAdd('melk',2,'st','');saveShop();stash.push({id:'s1',name:'rijst',status:'low',price:1.89,store:'Lidl',date:'2026-11-12'});saveStash()});
  await a.click('#tab-me'); assert(await a.isVisible('text=Deel je boodschappen met je huishouden'),'rij Samen delen bij Ik');
  await a.click('#msamen'); await login(a,'new','Benny','benny@test.nl');
  await a.waitForSelector('#smhn'); await a.fill('#smhn','Familie Test'); await a.click('#smmk');
  await a.waitForSelector('#sminv[data-link*="#samen="]');
  assert((await a.textContent('.smhh')).includes('Familie Test'),'huishouden gemaakt');
  const link=await a.getAttribute('#sminv','data-link');
  assert(/#samen=[A-Za-z0-9]+\.[A-Za-z0-9]{24}\.Familie%20Test$/.test(link),'uitnodigingslink: '+link);
  console.log('✓ Benny maakt een huishouden en krijgt een uitnodigingslink');

  // --- Anna opent de link op haar telefoon, met al iets op haar eigen lijst ---
  const B=await phone('Anna'); let bb=B.p;
  await bb.goto(url); await bb.evaluate(()=>{shopAdd('brood',null,'','');saveShop()});
  await bb.goto(link.replace(/^http:\/\/localhost:\d+\/index.html/,url)); await bb.reload();
  await bb.waitForSelector('.sminv'); assert((await bb.textContent('.sminv')).includes('Familie Test'),'uitnodiging zichtbaar');
  assert(!bb.url().includes('#samen'),'code uit het adres gehaald');
  await login(bb,'new','Anna','anna@test.nl');
  await bb.waitForSelector('#smjoin'); assert(await bb.isChecked('#smmerge'),'eigen producten meenemen staat aan');
  await bb.click('#smjoin'); await bb.waitForSelector('.smhh');
  await wait(bb,()=>document.querySelectorAll('#smmem .smm').length===2);
  assert((await bb.textContent('#smmem')).includes('Benny')&&(await bb.textContent('#smmem')).includes('Beheerder'),'leden zichtbaar');
  if(process.env.DEBUG){await bb.waitForTimeout(3000);for(const [n,p] of [['A',a],['B',bb]]) console.log(n,await p.evaluate(()=>JSON.stringify({shop,stash,st:localStorage.getItem('cal.samen')})))}
  await has(bb,'shop','melk'); await has(a,'shop','brood'); await has(bb,'stash','rijst');
  assert.deepStrictEqual(await items(a),['brood','melk']); assert.deepStrictEqual(await items(bb),['brood','melk']);
  console.log('✓ Anna doet mee; haar brood en Benny\'s melk en Stash staan bij allebei');

  // --- toevoegen en afvinken lopen direct mee ---
  await a.click('#tab-shop'); await a.fill('#shin','500 g kaas'); await a.press('#shin','Enter');
  await bb.click('#tab-shop'); await bb.waitForSelector('.srow:has-text("kaas")');
  assert((await bb.textContent('.srow:has-text("kaas")')).includes('door Benny'),'wie het toevoegde');
  assert(!(await a.textContent('.srow:has-text("kaas")')).includes('door'),'bij jezelf geen naam');
  await bb.click('.srow:has-text("melk")'); await wait(a,()=>shop.find(i=>i.name==='melk').done);
  await a.waitForSelector('#shlist h2.hrow'); assert((await a.textContent('#shlist')).includes('Gehaald (1)'),'afgevinkt bij Benny');
  // tegelijk verschillende dingen afvinken: allebei blijft bewaard
  await Promise.all([a.click('.srow:has-text("kaas")'),bb.click('.srow:has-text("brood")')]);
  await wait(a,()=>shop.filter(i=>i.done).length===3); await wait(bb,()=>shop.filter(i=>i.done).length===3);
  console.log('✓ toevoegen en afvinken komen binnen een paar tellen bij de ander, ook tegelijk');

  // --- zonder bereik: wijzigingen gaan mee zodra je weer online bent ---
  await B.c.setOffline(true); await bb.evaluate(()=>window.dispatchEvent(new Event('offline')));
  await bb.fill('#shin','eieren'); await bb.press('#shin','Enter');
  assert(await bb.isVisible('.srow:has-text("eieren")'),'zonder bereik gewoon toevoegen');
  await a.waitForTimeout(1500); assert(!(await items(a)).includes('eieren'),'nog niet bij Benny');
  await B.c.setOffline(false); await bb.evaluate(()=>window.dispatchEvent(new Event('online')));
  await has(a,'shop','eieren',20000);
  // zonder bereik iets toevoegen en de app meteen afsluiten: bij de volgende keer openen gaat het alsnog mee
  await B.c.setOffline(true); await bb.evaluate(()=>window.dispatchEvent(new Event('offline')));
  await bb.fill('#shin','yoghurt'); await bb.press('#shin','Enter'); await bb.waitForTimeout(300); await bb.close();
  await B.c.setOffline(false); bb=await B.c.newPage(); bb.on('pageerror',e=>errs.push('Anna: '+e.message)); bb.on('dialog',d=>d.accept());
  await bb.goto(url); await has(a,'shop','yoghurt',20000);
  assert((await items(bb)).includes('yoghurt'),'yoghurt staat nog bij Anna');
  await bb.click('#tab-shop');
  console.log('✓ zonder bereik verder werken; daarna komt het vanzelf mee, ook als de app tussendoor dicht was');

  // --- Stash: met één tik op de lijst, afvinken zet de voorraad weer op Genoeg ---
  await bb.click('#shview [data-v=stash]'); await bb.waitForSelector('.strow:has-text("rijst")');
  assert((await bb.textContent('.strow:has-text("rijst")')).includes('€ 1,89 bij Lidl'),'beste prijs bij Anna');
  await bb.click('.strow:has-text("rijst") [data-l]'); await has(a,'shop','rijst');
  await a.waitForSelector('.srow:has-text("rijst")');
  assert((await a.textContent('.srow:has-text("rijst")')).includes('beste prijs € 1,89 bij Lidl'),'prijs op de lijst');
  await a.click('.srow:has-text("rijst")'); await wait(bb,()=>stash.find(s=>s.name==='rijst').status==='ok');
  assert.strictEqual(await a.textContent('#undo'),'Prijs','vraagt om de prijs');
  await a.click('#undo'); await a.fill('#ppr','1,69'); await a.fill('#pwi','Aldi'); await a.click('#ppok');
  await wait(bb,()=>stash.find(s=>s.name==='rijst').price===1.69);
  await bb.waitForSelector('.strow:has-text("€ 1,69 bij Aldi")');
  console.log('✓ Stash: op de lijst met de beste prijs, en een nieuwe laagste prijs komt bij iedereen');

  // --- Benny's tweede telefoon: inloggen is genoeg, het huishouden komt vanzelf mee ---
  const C=await phone('Benny 2'), cc=C.p;
  await cc.goto(url); await cc.click('#tab-me'); await cc.click('#msamen'); await login(cc,'old','','benny@test.nl');
  await cc.waitForSelector('.smhh'); assert((await cc.textContent('.smhh')).includes('Familie Test'),'huishouden hersteld');
  await has(cc,'shop','eieren'); await has(cc,'stash','rijst');
  await C.c.close();
  console.log('✓ op een tweede telefoon is inloggen genoeg');

  // --- Sanne gebruikt de app op haar beginscherm: ze plakt de uitnodiging uit WhatsApp in de app ---
  const D=await phone('Sanne'), dd=D.p;
  await dd.goto(url); await dd.click('#tab-me'); await dd.click('#msamen'); await login(dd,'new','Sanne','sanne@test.nl');
  await dd.waitForSelector('#smpaste'); await dd.fill('#smpaste','Doe je mee? Open deze link:\nhttps://example.nl/nee'); await dd.click('#smpgo');
  assert((await dd.textContent('#smerr2')).includes('geen uitnodigingslink'),'verkeerde tekst geweigerd');
  const cur=await a.evaluate(()=>location.origin+location.pathname+'#samen='+JSON.parse(localStorage.getItem('cal.samen')).hid+'.'+JSON.parse(localStorage.getItem('cal.samen')).invite+'.Familie%20Test');
  await dd.fill('#smpaste','Doe je mee met “Familie Test”? Open deze link op je telefoon:\n'+cur); await dd.click('#smpgo');
  await dd.waitForSelector('#smjoin'); await dd.click('#smjoin'); await dd.waitForSelector('.smhh'); await has(dd,'shop','yoghurt');
  console.log('✓ uitnodiging in de app plakken werkt (voor de app op het beginscherm)');

  // --- Opa logt in Safari in met Google en doet mee; in de app op zijn beginscherm werkt Google niet, dus hij stelt een wachtwoord in ---
  const G=await phone('Opa'), gg=G.p;
  await gg.goto(cur.replace(/^http:\/\/localhost:\d+\/index.html/,url)); await gg.reload(); await gg.waitForSelector('#smg');
  await gg.evaluate(()=>samenEmu.google('{"sub":"opa-google","email":"opa@test.nl","email_verified":true,"name":"Opa Test"}'));
  await gg.waitForSelector('#smjoin'); await gg.click('#smjoin'); await gg.waitForSelector('.smhh'); await has(gg,'shop','yoghurt');
  assert((await gg.textContent('#smapphint')).includes('Inloggen met Google werkt daar niet'),'uitleg voor de app op het beginscherm');
  await gg.click('#smsetpw'); await gg.fill('#smnpw','kort'); await gg.click('#smnpwok');
  assert((await gg.textContent('#smpwerr')).includes('minstens 6'),'te kort wachtwoord geweigerd');
  await gg.fill('#smnpw','opa-geheim'); await gg.click('#smnpwok'); await gg.waitForSelector('#smsetpw:has-text("Ingesteld")');
  assert(!(await gg.isVisible('#smhintpw')),'uitleg aangepast na het instellen');
  const H=await phone('Opa app',true), hh=H.p;
  await hh.goto(url); await hh.click('#tab-me'); await hh.click('#msamen'); await hh.waitForSelector('#smgapp');
  assert(!(await hh.isVisible('.gbtn'))&&(await hh.textContent('#smgapp')).includes('Google werkt niet'),'in de app geen Google-knop maar uitleg');
  assert(await hh.isHidden('#smnamew'),'begint bij Ik heb al een account');
  await hh.fill('#smmail','opa@test.nl'); await hh.fill('#smpw','opa-geheim'); await hh.click('#smgo');
  await hh.waitForSelector('.smhh'); assert((await hh.textContent('.smhh')).includes('Familie Test'),'zelfde huishouden in de app');
  await has(hh,'shop','yoghurt');
  assert.strictEqual(await hh.evaluate(()=>JSON.parse(localStorage.getItem('cal.samen')).uid),await gg.evaluate(()=>JSON.parse(localStorage.getItem('cal.samen')).uid),'zelfde account');
  // Opa gaat weer uit het huishouden: hij houdt zijn kopie
  await hh.click('#smleave'); await wait(hh,()=>!localStorage.getItem('cal.samen'),null,15000); assert((await items(hh)).includes('yoghurt'),'Opa houdt zijn kopie');
  await G.c.close(); await H.c.close();
  console.log('✓ Google in Safari, wachtwoord erbij, en zo inloggen in de app op het beginscherm');

  // --- de beheerder haalt Anna eruit: zij houdt haar kopie, de oude link werkt niet meer ---
  await a.click('#tab-me'); await a.click('#msamen'); await a.waitForSelector('#smmem [data-rm]');
  const oldLink=link; await a.click('#smmem [data-rm]');
  await wait(bb,()=>!localStorage.getItem('cal.samen'),null,15000);
  assert((await items(bb)).includes('eieren')&&(await bb.textContent('#toasttxt')).includes('niet meer lid'),'Anna houdt haar kopie');
  await wait(a,()=>document.querySelectorAll('#smmem .smm').length===2);
  await bb.goto(oldLink.replace(/^http:\/\/localhost:\d+\/index.html/,url)); await bb.reload();
  await bb.waitForSelector('#smjoin'); await bb.click('#smjoin'); await bb.waitForSelector('#smerr:not(:empty)');
  assert((await bb.textContent('#smerr')).includes('werkt niet'),'oude link geweigerd: '+await bb.textContent('#smerr'));
  console.log('✓ lid verwijderen: zij houdt een kopie en de oude link werkt niet meer');

  // --- opheffen: alles online weg, Benny houdt zijn lijsten ---
  const before=await items(a); await a.click('#smleave'); await wait(a,()=>!localStorage.getItem('cal.samen'),null,15000);
  await a.waitForSelector('#smhn'); assert.deepStrictEqual(await items(a),before,'lijsten blijven op de telefoon');
  await wait(dd,()=>!localStorage.getItem('cal.samen'),null,15000); assert((await items(dd)).includes('yoghurt'),'Sanne houdt haar kopie');
  console.log('✓ huishouden opheffen; ieder houdt zijn lijsten');

  assert.deepStrictEqual(errs,[]);
  await b.close(); srv.close();
  console.log('Alle samen-controles geslaagd');
})().catch(e=>{console.error(e);process.exit(1)});
