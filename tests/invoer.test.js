const http=require('http'),fs=require('fs'),path=require('path'),assert=require('assert');
const {chromium,devices}=require('playwright');
// Draaien: node tests/invoer.test.js [map-voor-schermafbeeldingen]  (vanuit de map van de app)
// Beginscherm-volgorde, typsuggesties bij Boodschappen en Calorieën, en het moment dat blijft staan (v4.25).
const root=path.join(__dirname,'..');
const types={'.html':'text/html','.js':'text/javascript','.css':'text/css','.json':'application/json','.png':'image/png'};
const srv=http.createServer((q,r)=>{const f=path.join(root,q.url.split('?')[0]==='/'?'index.html':q.url.split('?')[0]);fs.readFile(f,(e,d)=>{if(e){r.writeHead(404);r.end();return}r.writeHead(200,{'content-type':types[path.extname(f)]||'application/octet-stream'});r.end(d)})});
const shot=process.argv[2];
(async()=>{
  await new Promise(r=>srv.listen(0,r));const url='http://localhost:'+srv.address().port+'/index.html';
  const b=await chromium.launch(),c=await b.newContext({...devices['iPhone 14'],serviceWorkers:'block'}),p=await c.newPage();
  const errs=[];p.on('pageerror',e=>errs.push(e.message));
  await c.addInitScript(()=>{ if(localStorage.getItem('seeded'))return; localStorage.setItem('seeded','1');
    localStorage.setItem('cal.bonnen',JSON.stringify([{id:'b1',s:'Albert Heijn',d:'2026-12-08',t:1,l:[{n:'Griekse yoghurt',p:2.49,q:1},{n:'Halfvolle melk',p:1.19,q:1,m:1000,u:'ml'}]}]));
    localStorage.setItem('cal.prodnut',JSON.stringify({'pindakaas':{n:'Pindakaas',code:'2',v:{kcal:620,prot:25,carb:12,fat:50},t:2}}));
    const d=new Date(), k=d.getFullYear()+'-'+String(d.getMonth()+1).padStart(2,'0')+'-'+String(d.getDate()).padStart(2,'0'), y=Date.now()-864e5*2;
    const e=(n,amt,kcal,t,mo)=>({id:Math.random(),d:'2026-01-01',t,name:n,amt,kcal,sc:'g',cat:'',mo});
    localStorage.setItem('cal.entries',JSON.stringify([e('havermout','1 kom',300,y,'ontbijt'),e('havermout','1 kom',300,y-864e5,'ontbijt'),e('havermout','1 kom',300,y-2*864e5,'ontbijt'),
      e('koffie','1 kop',2,y,'snack'),e('koffie','1 kop',2,y-864e5,'snack'),e('koffie','1 kop',2,y-3*864e5,'snack'),e('koffie','1 kop',2,y-4*864e5,'snack'),e('koffie','1 kop',2,y-5*864e5,'snack')]));
  });
  await p.goto(url);
  // 1. beginscherm: Calorieën, Boodschappen, Scanner, Producten, Recepten
  const order=await p.$$eval('#pg-home button[id]',x=>x.map(e=>e.id));
  assert.deepStrictEqual(order,['hcal','hshop','hmkt','hbon','hrec']);
  const pt=await p.textContent('#hbon');assert(/Producten/.test(pt)&&/3 producten/.test(pt)&&!/Kassabon/.test(pt),pt);
  if(shot)await p.screenshot({path:shot+'/start.png'});
  await p.click('#hbon');await p.waitForSelector('#bnview');
  assert.strictEqual(await p.textContent('.ptitle'),'Producten');assert.strictEqual(await p.$eval('#bnview .on',x=>x.dataset.v),'prod');
  await p.click('#rback');
  // 2. boodschappen: suggesties uit Producten tijdens het typen
  await p.click('#hshop');await p.click('#shin');await p.type('#shin','gri');
  await p.waitForSelector('#shac:not([hidden]) .acrow');
  assert.strictEqual(await p.textContent('#shac .acrow b'),'Griekse yoghurt');assert((await p.textContent('#shac')).includes('1× gekocht · Albert Heijn'));
  await p.fill('#shin','2 pin');await p.dispatchEvent('#shin','input');
  if(shot)await p.screenshot({path:shot+'/boodschappen-suggestie.png'});
  await p.click('#shac .acrow');
  let it=await p.evaluate(()=>shop[shop.length-1]);assert.deepStrictEqual([it.name,it.g,it.u],['Pindakaas',2,'st']);
  assert.strictEqual(await p.inputValue('#shin'),'');assert(await p.isHidden('#shac'));
  await p.fill('#shin','pin');await p.dispatchEvent('#shin','input');assert(await p.isHidden('#shac'),'staat al op de lijst');
  await p.fill('#shin','x');await p.evaluate(()=>$('shin').blur());
  // 3. calorieën: moment blijft staan, suggesties bij leeg veld
  await p.click('#tab-today');await p.click('[data-add=ontbijt]');
  await p.waitForSelector('#chips button');
  assert.strictEqual(await p.textContent('#chips button >> nth=0').then(t=>t.split(' ')[0]),'havermout','bij ontbijt eerst wat je dan eet');
  assert((await p.textContent('#chips')).includes('koffie'),'ook wat je vaak invult');
  if(shot)await p.screenshot({path:shot+'/calorieen-ontbijt.png'});
  await p.click('#chips button >> nth=0');await p.waitForTimeout(200);
  await p.click('#chips button:has-text("koffie")');await p.waitForTimeout(200);
  const today=await p.evaluate(()=>entries.filter(e=>e.d===dkey(new Date())).map(e=>[e.name,e.mo]));
  assert.deepStrictEqual(today,[['havermout','ontbijt'],['koffie','ontbijt']]);
  assert(await p.isVisible('#motag'));
  // 4. invoerveld boven het toetsenbord: --kbo volgt de zichtbare ruimte
  await p.evaluate(()=>{Object.defineProperty(window,'visualViewport',{value:{height:innerHeight-300,offsetTop:0,addEventListener(){}},configurable:true});kbFit()});
  const bb=await p.$eval('#bottombar',x=>getComputedStyle(x).bottom);assert.strictEqual(bb,'300px');
  assert.deepStrictEqual(errs,[]);
  console.log('invoer: alles goed');
  await b.close();srv.close();
})().catch(e=>{console.error('MISLUKT:',e.message);process.exit(1)});
