// Producten, kassabonnen en aanbiedingen delen met het huishouden (4.23), tegen de lokale Firebase-emulator. Draaien vanuit de map van de app:
//   npm i firebase@13.4.0 firebase-tools
//   npx firebase emulators:exec --only firestore,auth --project demo-calorieenteller "node tests/delen.test.js"
// Controleert ook dat de calorieënteller (eten, gewicht, sport) nooit online komt.
const http=require('http'),fs=require('fs'),path=require('path'),assert=require('assert');
const {chromium,devices}=require('playwright');
const root=path.join(__dirname,'..');
const sdk=process.env.FIREBASE_SDK||path.dirname(require.resolve('firebase/package.json'));
const types={'.html':'text/html','.js':'text/javascript','.css':'text/css','.json':'application/json','.png':'image/png','.webmanifest':'application/manifest+json'};
const srv=http.createServer((q,r)=>{const u=q.url.split('?')[0].split('#')[0],f=path.join(root,u==='/'?'index.html':u);fs.readFile(f,(e,d)=>{if(e){r.writeHead(404);r.end();return}r.writeHead(200,{'content-type':types[path.extname(f)]||'application/octet-stream'});r.end(d)})});
const wait=(p,fn,arg,ms=10000)=>p.waitForFunction(fn,arg,{timeout:ms});
const FS='http://127.0.0.1:8080/v1/projects/demo-calorieenteller/databases/(default)/documents/';
const rest=(p,o={})=>fetch(FS+p,{...o,headers:{'content-type':'application/json',...(o.owner===false?{}:{authorization:'Bearer owner'})}}).then(async r=>({status:r.status,body:await r.json().catch(()=>null)}));
const V=(kcal,t)=>({kcal,prot:5,carb:10,fat:3});
(async()=>{
  await new Promise(r=>srv.listen(0,r));const url='http://localhost:'+srv.address().port+'/index.html';
  const b=await chromium.launch(), errs=[];
  const phone=async name=>{
    const c=await b.newContext({...devices['iPhone 14'],serviceWorkers:'block'});
    await c.addInitScript(()=>{window.SAMEN_EMU={projectId:'demo-calorieenteller'};window.SAMEN_BK_WAIT=300});
    await c.route('https://www.gstatic.com/firebasejs/13.4.0/*',r=>r.fulfill({path:path.join(sdk,path.basename(new URL(r.request().url()).pathname)),contentType:'text/javascript',headers:{'access-control-allow-origin':'*'}}));
    const p=await c.newPage(); p.on('pageerror',e=>errs.push(name+': '+e.message+(process.env.DEBUG?e.stack:''))); if(process.env.DEBUG) p.on('console',m=>console.log('  ['+name+']',m.text().slice(0,300))); p.on('dialog',d=>d.accept());
    return {c,p};
  };
  const login=async(p,name,mail)=>{ await p.waitForSelector('#smgo'); await p.fill('#smname',name); await p.fill('#smmail',mail); await p.fill('#smpw','geheim123'); await p.click('#smgo') };
  const nut=p=>p.evaluate(()=>JSON.parse(localStorage.getItem('cal.prodnut')||'{}'));
  const names=async p=>Object.values(await nut(p)).map(x=>x.n).sort();
  const bons=p=>p.evaluate(()=>JSON.parse(localStorage.getItem('cal.bonnen')||'[]'));
  const offers=p=>p.evaluate(()=>JSON.parse(localStorage.getItem('cal.aanbod')||'[]'));

  // --- Benny: gescande producten, een bon met foto, een aanbieding, een eigen afdeling, en wat hij at en woog ---
  const A=await phone('Benny'), a=A.p; await a.goto(url);
  await a.evaluate(V=>{
    bon.nutAdd('Merk Muesli krokant',{code:'8712345678906',brand:'Merk',qty:'750 g',v:{kcal:440,prot:9.8,carb:62,fat:15},serving:45});
    bon.nutAdd('Halfvolle melk',{code:'8710000000001',v:{kcal:46,prot:3.5,carb:4.7,fat:1.5}});
    localStorage.setItem('cal.bonnen',JSON.stringify([{id:'bon-benny',s:'Albert Heijn',d:'2026-12-05',tot:3.97,img:'idb:bon-bon-benny',t:1,l:[{n:'AH Muesli krokant',q:1,p:2.99,k:0,e:''},{n:'Bananen',q:1,p:.98,k:0,e:''}]}]));
    localStorage.setItem('cal.bonalias',JSON.stringify({'ah musli krok':'AH Muesli krokant'}));
    localStorage.setItem('cal.aanbod',JSON.stringify([{id:'ao-benny',s:'Jumbo',n:'Pindakaas',o:'',d:'',z:{},a:{t:'prijs'},now:2.49,was:3.19,end:'2099-01-01',eg:0,t:1,img:'idb:ao-x',src:'scan',li:[]}]));
    localStorage.setItem('cal.aisle',JSON.stringify({'pindakaas':'ontbijt'}));
    entries.push({id:'e1',name:'geheim ontbijt',kcal:512,t:Date.now(),day:dkey(new Date())}); save('cal.entries',entries);
    save('cal.weights',{[dkey(new Date())]:106.4});
  });
  await a.reload();
  await a.click('#tab-me'); await a.click('#msamen'); await login(a,'Benny','benny@test.nl');
  await a.waitForSelector('#smhn'); await a.fill('#smhn','Familie Test'); await a.click('#smmk');
  await a.waitForSelector('#sminv[data-link*="#samen="]');
  const link=await a.getAttribute('#sminv','data-link'), hid=await a.evaluate(()=>JSON.parse(localStorage.getItem('cal.samen')).hid);
  if(process.env.OLD_RULES){
    // met de oude beveiligingsregels: niemand vliegt eruit, de lijst loopt gewoon mee, de producten blijven op de telefoon
    await a.waitForSelector('.smerr:has-text("nog niet gedeeld")',{timeout:15000});
    await a.evaluate(()=>{shopAdd('kaas',null,'','');saveShop()}); await a.waitForTimeout(2000);
    assert.ok(await a.evaluate(()=>!!localStorage.getItem('cal.samen')),'nog steeds lid');
    assert.strictEqual((await rest('households/'+hid+'/shop')).body.documents.length,1,'lijst loopt mee');
    assert.deepStrictEqual(await names(a),['Halfvolle melk','Merk Muesli krokant'],'producten blijven op de telefoon');
    assert.deepStrictEqual(errs,[]); await b.close(); srv.close(); console.log('Oude regels: alles blijft werken'); return;
  }
  await wait(a,()=>!document.querySelector('.smhh .sync.wait'),null,15000);
  assert((await a.textContent('.smwhat')).includes('Producten met voedingswaarde'),'scherm noemt wat gedeeld wordt');
  console.log('✓ Benny maakt een huishouden; zijn producten, bon en aanbieding gaan online');

  // --- Anna heeft hetzelfde product (zelfde streepjescode, andere naam), een eigen product en een eigen bon ---
  const B=await phone('Anna'), bb=B.p; await bb.goto(url);
  await bb.evaluate(()=>{
    bon.nutAdd('Muesli',{code:'8712345678906',v:{kcal:440,prot:9.8,carb:62,fat:15}});
    bon.nutAdd('Griekse yoghurt',{code:'8710000000002',brand:'Fage',v:{kcal:97,prot:9,carb:3,fat:5}});
    bon.nutAdd('Halfvolle melk',{code:'8710000000001',v:{kcal:46,prot:3.5,carb:4.7,fat:1.5}});
    localStorage.setItem('cal.bonnen',JSON.stringify([{id:'bon-anna',s:'Lidl',d:'2026-12-06',tot:1.29,t:2,l:[{n:'Yoghurt',q:1,p:1.29,k:0,e:''}]}]));
  });
  await bb.reload();
  await bb.goto(link.replace(/^http:\/\/localhost:\d+\/index.html/,url)); await bb.reload();
  await login(bb,'Anna','anna@test.nl'); await bb.waitForSelector('#smjoin'); await bb.click('#smjoin'); await bb.waitForSelector('.smhh');
  const want=['Griekse yoghurt','Halfvolle melk','Merk Muesli krokant'];
  for(const p of [a,bb]) await wait(p,w=>{const n=Object.values(JSON.parse(localStorage.getItem('cal.prodnut')||'{}')).map(x=>x.n).sort();return JSON.stringify(n)===JSON.stringify(w)},want,15000);
  assert.deepStrictEqual(await names(a),want); assert.deepStrictEqual(await names(bb),want);
  assert.strictEqual(Object.values(await nut(bb)).filter(x=>x.code==='8712345678906').length,1,'één streepjescode = één product');
  console.log('✓ Anna doet mee: haar producten komen erbij, zonder dubbele (zelfde streepjescode)');

  for(const p of [a,bb]) await wait(p,()=>JSON.parse(localStorage.getItem('cal.bonnen')||'[]').length===2,null,15000);
  const ab=await bons(a), bbn=await bons(bb);
  assert.strictEqual(ab.find(x=>x.id==='bon-benny').img,'idb:bon-bon-benny','Benny houdt zijn foto');
  assert.ok(!bbn.find(x=>x.id==='bon-benny').img,'de foto gaat niet online');
  assert.strictEqual(bbn.find(x=>x.id==='bon-benny').l[0].p,2.99,'prijzen gaan mee');
  await wait(bb,()=>JSON.parse(localStorage.getItem('cal.bonalias')||'{}')['ah musli krok']==='AH Muesli krokant');
  await wait(bb,()=>JSON.parse(localStorage.getItem('cal.aanbod')||'[]').some(o=>o.n==='Pindakaas'&&!o.img));
  await wait(bb,()=>JSON.parse(localStorage.getItem('cal.aisle')||'{}').pindakaas==='ontbijt');
  // in de app zelf: Kassabonnen > Producten laat ze zien
  await bb.evaluate(()=>bon.open()); await bb.click('#bnview [data-v=prod]');
  await bb.waitForSelector('#bnlist:has-text("Merk Muesli krokant")');
  console.log('✓ kassabonnen (zonder foto), geleerde namen, aanbiedingen en afdelingen staan bij allebei');

  // --- live: Anna scant iets nieuws, Benny ziet het meteen; Benny haalt iets weg, bij Anna ook weg ---
  await a.evaluate(()=>bon.open()); await a.click('#bnview [data-v=prod]');
  await bb.evaluate(()=>bon.nutAdd('Volkoren brood',{code:'8710000000003',v:{kcal:240,prot:10,carb:40,fat:3}}));
  await a.waitForSelector('#bnlist:has-text("Volkoren brood")',{timeout:10000});
  console.log('✓ Anna scant een product en het staat binnen een paar tellen bij Benny');

  // weghalen in de app: productpagina > Weghalen
  await bb.evaluate(()=>bon.open()); await bb.click('#bnview [data-v=prod]');
  await bb.click('#bnlist >> text=Halfvolle melk'); await bb.waitForSelector('#bnndel'); await bb.click('#bnndel');
  await wait(a,()=>!Object.values(JSON.parse(localStorage.getItem('cal.prodnut'))).some(x=>x.n==='Halfvolle melk'),null,10000);
  console.log('✓ weghalen uit Producten gaat bij iedereen weg');

  // --- de calorieënteller komt nooit online ---
  const cols=(await rest('households/'+hid+':listCollectionIds',{method:'POST',body:'{}'})).body.collectionIds.sort();
  const allowed=['backupdata','backups','d_aanbod','d_aanbodalias','d_aisle','d_bonalias','d_bonnen','d_prodnut','members','photos','recipes','shop','stash'];
  cols.forEach(c=>assert.ok(allowed.includes(c),'onverwachte collectie online: '+c));
  const dump=JSON.stringify((await Promise.all(cols.map(c=>rest('households/'+hid+'/'+c+'?pageSize=300')))).map(r=>r.body));
  assert.ok(!dump.includes('geheim ontbijt')&&!dump.includes('106.4')&&!dump.includes('idb:bon-bon-benny'),'eten, gewicht en foto-verwijzing van de bon staan niet online');
  assert.ok(dump.includes('Merk Muesli krokant'),'producten wel online');
  // en wie geen lid is, kan er niet bij
  assert.strictEqual((await rest('households/'+hid+'/d_prodnut',{owner:false})).status,403,'niet-leden geweigerd');
  assert.strictEqual(await a.evaluate(()=>entries.length),1,'eigen dagboek blijft staan');
  assert.strictEqual(await bb.evaluate(()=>entries.length),0,'Anna ziet Benny zijn eten niet');
  assert.ok(!(await bb.evaluate(()=>localStorage.getItem('cal.weights')||'')).includes('106'),'Anna ziet Benny zijn gewicht niet');
  console.log('✓ wat je eet en je gewicht blijven alleen op je eigen telefoon');

  // --- een tweede keer opstarten voegt niets dubbel toe ---
  await bb.reload(); await wait(bb,()=>window.samen&&samen.on); await bb.waitForTimeout(1500);
  assert.strictEqual(Object.keys(await nut(bb)).length,3); assert.strictEqual((await bons(bb)).length,2); assert.strictEqual((await offers(bb)).length,1);
  console.log('✓ opnieuw opstarten: niets dubbel');

  assert.deepStrictEqual(errs,[]);
  await b.close(); srv.close();
  console.log('Alle deel-controles geslaagd');
})().catch(e=>{console.error(e);process.exit(1)});
