// Gekochte producten per supermarkt: node tests/gekocht.test.js  (vanuit de map van de app, met playwright)
const http=require('http'),fs=require('fs'),path=require('path'),assert=require('assert');
const {chromium,devices}=require('playwright');
const root=path.join(__dirname,'..');
const types={'.html':'text/html','.js':'text/javascript','.css':'text/css','.json':'application/json','.png':'image/png'};
const srv=http.createServer((q,r)=>{const f=path.join(root,q.url.split('?')[0]==='/'?'index.html':q.url.split('?')[0]);fs.readFile(f,(e,d)=>{if(e){r.writeHead(404);r.end();return}r.writeHead(200,{'content-type':types[path.extname(f)]||'application/octet-stream'});r.end(d)})});
const BONNEN=[
  {id:'a',s:'Albert Heijn',d:'2026-12-05',t:3,l:[{n:'AH Halfvolle melk',q:1,p:1.19,k:0,e:'',m:1000,u:'ml'},{n:'AH Bananen',q:2,p:.98,k:.2,e:''},{n:'Calve pindakaas',q:1,p:3.79,k:1.14,e:'',m:350,u:'g'},{n:'Kip met rijst',q:1,p:4.5,k:0,e:''},{n:'Korting',q:1,p:-1,k:0,e:''}]},
  {id:'b',s:'Jumbo',d:'2026-12-03',t:2,l:[{n:'Jumbo halfvolle melk',q:1,p:2.18,k:0,e:'',m:2000,u:'ml'},{n:'Kip',q:1,p:4.99,k:0,e:'',m:500,u:'g'},{n:'Eieren',q:1,p:3.2,k:0,e:'',st:10}]},
  {id:'c',s:'Lidl',d:'2026-11-28',t:1,l:[{n:'Bananen',q:.555,p:1.10,k:0,e:'kg'},{n:'Volle melk',q:1,p:1.09,k:0,e:'',m:1000,u:'ml'}]},
  {id:'d',s:'Albert Heijn',d:'2026-11-20',t:0,l:[{n:'AH Halfvolle melk',q:1,p:1.09,k:0,e:'',m:1000,u:'ml'}]}];
(async()=>{
  await new Promise(r=>srv.listen(0,r));const url='http://localhost:'+srv.address().port+'/index.html';
  const b=await chromium.launch(), c=await b.newContext({...devices['iPhone 14']}), p=await c.newPage();
  const errs=[];p.on('pageerror',e=>errs.push(e.message));
  await c.route('https://**',r=>r.abort());
  await c.addInitScript(d=>{ if(!localStorage.getItem('cal.bonnen')) localStorage.setItem('cal.bonnen',d) },JSON.stringify(BONNEN));
  await p.goto(url+'#bonnen'); await p.waitForSelector('#bnview');
  const t=await p.evaluate(()=>bon.storeTable());
  assert.deepStrictEqual(t.stores,['Albert Heijn','Jumbo','Lidl']);
  const row=n=>t.rows.find(r=>r.n===n);
  assert.deepStrictEqual(t.rows.map(r=>r.n),['Bananen','Calve pindakaas','Eieren','Halfvolle melk','Kip','Kip met rijst','Volle melk']);
  const m=row('Halfvolle melk');
  assert.strictEqual(m.c['Albert Heijn'].v,1.19,'laatste AH-prijs'); assert.strictEqual(m.c['Albert Heijn'].x,2);
  assert.strictEqual(m.c['Jumbo'].v,1.09); assert.strictEqual(m.c['Jumbo'].per,'l');
  assert.ok(m.c['Jumbo'].best&&!m.c['Albert Heijn'].best,'Jumbo per liter goedkoper');
  const ban=row('Bananen'); assert.strictEqual(ban.c['Albert Heijn'].per,'st'); assert.strictEqual(ban.c['Albert Heijn'].known,false); assert.strictEqual(ban.c['Lidl'].per,'kg');
  assert.ok(!ban.c['Lidl'].best&&!ban.c['Albert Heijn'].best,'stuk en kilo niet vergelijken');
  assert.strictEqual(row('Calve pindakaas').c['Albert Heijn'].v,10.83); assert.strictEqual(row('Eieren').c['Jumbo'].v,.32);
  assert.ok(!row('Kip').c['Albert Heijn'],'kip met rijst niet bij kip');
  assert.ok(!t.rows.some(r=>/korting/i.test(r.n)));
  const csv=await p.evaluate(()=>bon.storeCsv()), L=csv.split('\n');
  assert.strictEqual(L[0],'Product;Albert Heijn (prijs);Jumbo (prijs);Lidl (prijs);Albert Heijn (per);Jumbo (per);Lidl (per);Goedkoopst');
  assert.ok(L.includes('Halfvolle melk;1,19;1,09;;liter;liter;;Jumbo'),csv);
  // scherm
  await p.click('#bnview button[data-v=win]');
  await p.waitForSelector('table.gk');
  assert.strictEqual(await p.locator('table.gk tbody tr').count(),7);
  assert.strictEqual(await p.locator('table.gk td.best').count(),1);
  await p.screenshot({path:process.env.SHOT||'/tmp/gk/gekocht.png',fullPage:true});
  await p.click('table.gk tbody tr:has-text("Halfvolle melk")'); await p.waitForSelector('#bnpc');
  assert.deepStrictEqual(errs,[]);
  console.log('gekocht.test.js: alles goed');
  await b.close(); srv.close();
})().catch(e=>{console.error(e);process.exit(1)});
