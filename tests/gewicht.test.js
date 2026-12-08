// Tijdlijn weegmomenten in Week en gewicht. Draaien: node tests/gewicht.test.js (vanuit de map van de app)
const http=require('http'),fs=require('fs'),path=require('path'),assert=require('assert');
const {chromium,devices}=require('playwright');
const root=path.join(__dirname,'..');
const types={'.html':'text/html','.js':'text/javascript','.css':'text/css','.json':'application/json','.png':'image/png'};
const srv=http.createServer((q,r)=>{const f=path.join(root,q.url.split('?')[0]==='/'?'index.html':q.url.split('?')[0]);fs.readFile(f,(e,d)=>{if(e){r.writeHead(404);r.end();return}r.writeHead(200,{'content-type':types[path.extname(f)]||'application/octet-stream'});r.end(d)})});
(async()=>{
  await new Promise(r=>srv.listen(0,r));const url='http://localhost:'+srv.address().port+'/index.html';
  const b=await chromium.launch(),c=await b.newContext({...devices['iPhone 14']}),p=await c.newPage();
  const errs=[];p.on('pageerror',e=>errs.push(e.message));p.on('dialog',d=>d.accept());
  await p.goto(url);
  // oude gegevens zonder tijd blijven werken
  await p.evaluate(()=>{const d=n=>{const x=new Date();x.setDate(x.getDate()-n);return dkey(x)};
    weights={};[[40,106.2],[30,105.4],[21,105.8],[14,104.9],[10,104.6],[7,104.1],[5,104.3],[3,103.8],[1,103.5]].forEach(([n,v])=>weights[d(n)]=v);
    save('cal.weights',weights);wtimes={[d(1)]:'07:12'};save('cal.wtimes',wtimes);prof={w:103.5,h:185,a:54,s:'m'};save('cal.prof',prof)});
  await p.click('#hcal');await p.click('#weekbtn');
  assert.strictEqual(await p.locator('.wtr').count(),8,'laatste 8 weegmomenten');
  assert(await p.isVisible('text=07:12 uur'),'tijd zichtbaar');
  assert(await p.isVisible('text=−0,3 kg'),'verschil met vorige meting');
  assert(await p.isVisible('text=7 dagen na de vorige'),'oude meting zonder tijd');
  // nieuw gewicht krijgt een tijd
  await p.fill('#wkg','103.1');await p.click('#wkok');await p.waitForTimeout(400);
  assert(await p.isVisible('.wtr >> text=Vandaag'),'vandaag bovenaan');
  const t=await p.evaluate(()=>wtimes[dkey(new Date())]);assert(/^\d\d:\d\d$/.test(t),'tijd opgeslagen');
  assert(await p.evaluate(()=>KEYS.includes('wtimes')),'in de back-up');
  await p.locator('.wtl').scrollIntoViewIfNeeded();
  await p.screenshot({path:process.env.SHOT||'/tmp/gewicht.png',fullPage:false});
  await p.click('#wtall');assert.strictEqual(await p.locator('.wtr').count(),10,'toon alles');
  // verwijderen
  await p.locator('.wtr').first().click();await p.waitForTimeout(400);
  assert.strictEqual(await p.evaluate(()=>Object.keys(weights).length),9,'verwijderd');
  assert.strictEqual(await p.evaluate(()=>prof.w),103.5,'profielgewicht = laatste meting');
  assert.deepStrictEqual(errs,[]);
  console.log('gewicht: alles goed');await b.close();srv.close();
})().catch(e=>{console.error(e);process.exit(1)});
