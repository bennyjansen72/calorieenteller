const http=require('http'),fs=require('fs'),path=require('path'),assert=require('assert');
const {chromium,devices}=require('playwright');
// Draaien: node tests/hernoemen.test.js [screenshot-prefix]. Product hernoemen naar een algemene naam; oude schrijfwijze wordt herkend (v4.31).
const root=path.join(__dirname,'..');
const types={'.html':'text/html','.js':'text/javascript','.css':'text/css','.json':'application/json','.png':'image/png'};
const srv=http.createServer((q,r)=>{const f=path.join(root,q.url.split('?')[0]==='/'?'index.html':q.url.split('?')[0]);fs.readFile(f,(e,d)=>{if(e){r.writeHead(404);r.end();return}r.writeHead(200,{'content-type':types[path.extname(f)]||'application/octet-stream'});r.end(d)})});
const shot=process.argv[2];
(async()=>{
  await new Promise(r=>srv.listen(0,r));const url='http://localhost:'+srv.address().port+'/index.html';
  const b=await chromium.launch(),c=await b.newContext({...devices['iPhone 14'],serviceWorkers:'block'}),p=await c.newPage();
  const errs=[];p.on('pageerror',e=>errs.push(e.message));
  await c.addInitScript(()=>{ if(localStorage.getItem('seeded'))return; localStorage.setItem('seeded','1');
    localStorage.setItem('cal.bonnen',JSON.stringify([{id:'b1',s:'Albert Heijn',d:'2026-12-08',t:1,l:[{n:'AH Lactose vrije halfvolle melk',o:'AH LACTOSEVR HV MELK',p:1.65,q:1},{n:'Komkommer',p:.89,q:1}]},
      {id:'b2',s:'Jumbo',d:'2026-12-12',t:2,l:[{n:'Lactofree melk',p:1.69,q:1}]}]));
    localStorage.setItem('cal.notsame',JSON.stringify({'ah lactose vrije halfvolle melk|lactofree melk':1}))});
  await p.goto(url);await p.click('#hbon');await p.waitForSelector('#bnlist .lrow');
  await p.click('#bnlist .lrow:has-text("AH Lactose vrije") .t');await p.waitForSelector('#bnren');
  await p.fill('#bnren','Lactofree melk');await p.click('#bnrenok');await p.waitForTimeout(300);
  assert.strictEqual(await p.textContent('.ptitle'),'Lactofree melk');
  assert.ok((await p.textContent('.pmeta')).startsWith('2×'),'samengevoegd');
  const sp=await p.$$eval('.bn-sp i',x=>x.map(e=>e.textContent));
  assert.ok(sp.includes('AH LACTOSEVR HV MELK')&&sp.some(x=>x.toLowerCase()==='ah lactose vrije halfvolle melk'),sp.join());
  if(shot){await p.waitForTimeout(600);await p.evaluate(()=>scrollTo(0,250));await p.waitForTimeout(200);await p.screenshot({path:shot+'-naam.png'})}
  // volgende bon: de oude schrijfwijze wordt herkend en krijgt de algemene naam
  const r=await p.evaluate(()=>bon.parseReceipt(`Albert Heijn\nAANTAL OMSCHRIJVING PRIJS BEDRAG\nAH LACTOSEVR HV MELK 1,65\nKOMKOMMER 0,89\nTOTAAL 2,54\nPINNEN 2,54`));
  assert.ok(r.l.some(l=>l.n==='Lactofree melk'),JSON.stringify(r.l.map(l=>l.n)));
  // zelf getypt met de oude naam
  assert.strictEqual(await p.evaluate(()=>bon.generalName('AH Lactose vrije halfvolle melk')),'Lactofree melk');
  // streepjescode met de oude naam
  assert.strictEqual(await p.evaluate(()=>bon.nutName({name:'Lactose vrije halfvolle melk',brand:'AH',code:'87'})),'Lactofree melk');
  // na herladen nog steeds
  await p.reload();await p.waitForSelector('#bnlist .lrow');
  const names=await p.$$eval('#bnlist .lrow .t',x=>x.map(e=>e.firstChild.textContent));
  assert.ok(names.includes('Lactofree melk')&&!names.some(n=>/AH Lactose/.test(n)),names.join());
  assert.deepStrictEqual(errs,[]);
  console.log('hernoemen: alles goed');
  await b.close();srv.close();
})().catch(e=>{console.error(e);process.exit(1)});
