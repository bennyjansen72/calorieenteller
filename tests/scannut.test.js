const http=require('http'),fs=require('fs'),path=require('path'),assert=require('assert');
const {chromium,devices}=require('playwright');
// Draaien: node tests/scannut.test.js [screenshot-prefix]. Product gevonden maar zonder voedingswaarden: zelf invullen (v4.32).
const root=path.join(__dirname,'..');
const types={'.html':'text/html','.js':'text/javascript','.css':'text/css','.json':'application/json','.png':'image/png'};
const srv=http.createServer((q,r)=>{const f=path.join(root,q.url.split('?')[0]==='/'?'index.html':q.url.split('?')[0]);fs.readFile(f,(e,d)=>{if(e){r.writeHead(404);r.end();return}r.writeHead(200,{'content-type':types[path.extname(f)]||'application/octet-stream'});r.end(d)})});
const shot=process.argv[2];
const PROD={status:1,product:{product_name:'Zuurdesem crackers',brands:'Fine Bakery',quantity:'200 g',nutriments:{}}};
(async()=>{
  await new Promise(r=>srv.listen(0,r));const url='http://localhost:'+srv.address().port+'/index.html';
  const b=await chromium.launch(),c=await b.newContext({...devices['iPhone 14'],serviceWorkers:'block'}),p=await c.newPage();
  const errs=[];p.on('pageerror',e=>errs.push(e.message));
  let calls=0;
  await c.route('https://world.openfoodfacts.org/**',r=>{calls++;r.fulfill({contentType:'application/json',body:JSON.stringify(r.request().url().includes('8710000000001')?PROD:{status:0})})});
  await p.goto(url);await p.evaluate(()=>markt.open());await p.waitForSelector('#mkcode');
  await p.fill('#mkcode','8710000000001');await p.click('#mkgo');await p.waitForSelector('.mk-prod');
  assert.ok(await p.isVisible('text=Voedingswaarden ontbreken'));assert.ok(!(await p.$('#mkaddb')),'zonder kcal niet toevoegen');
  if(shot){await p.waitForTimeout(500);await p.screenshot({path:shot+'-ontbreekt.png'})}
  await p.click('#mknself');await p.waitForSelector('.mk-form');
  assert.strictEqual(await p.inputValue('#mfn'),'Fine Bakery Zuurdesem crackers');
  await p.fill('.mk-grid [data-k=kcal]','410');await p.fill('.mk-grid [data-k=prot]','12');await p.fill('#mfs','10');
  await p.click('#mfok');await p.waitForSelector('.mk-prod');
  assert.strictEqual((await p.$$eval('.mk-big b',x=>x.map(e=>e.textContent)))[0],'410');
  assert.ok((await p.textContent('.mk-head')).includes('Fine Bakery')&&(await p.textContent('.mk-head')).includes('200 g'),'merk en inhoud blijven');
  assert.ok(await p.$('#mkaddb'),'nu wel toevoegen');
  // naar Producten met de ingevulde waarden
  await p.click('#mkprodb');await p.click('#mkpok');
  const n=await p.evaluate(()=>bon.nutLinked('8710000000001'));assert.strictEqual(n.v.kcal,410);
  // volgende scan: eigen waarden meteen, zonder opnieuw te vragen
  const c0=calls;await p.fill('#mkcode','8710000000001');await p.click('#mkgo');await p.waitForSelector('.mk-prod');
  assert.strictEqual((await p.$$eval('.mk-big b',x=>x.map(e=>e.textContent)))[0],'410');assert.strictEqual(calls,c0,'eigen waarden gaan voor');
  assert.deepStrictEqual(errs,[]);
  console.log('scannut: alles goed');
  await b.close();srv.close();
})().catch(e=>{console.error(e);process.exit(1)});
