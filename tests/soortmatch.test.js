const http=require('http'),fs=require('fs'),path=require('path'),assert=require('assert');
const {chromium}=require('playwright');
// Draaien: node tests/soortmatch.test.js. Aanbiedingen en winkelprijzen alleen bij hetzelfde soort product (v4.30).
const root=path.join(__dirname,'..');
const types={'.html':'text/html','.js':'text/javascript','.css':'text/css','.json':'application/json','.png':'image/png'};
const srv=http.createServer((q,r)=>{const f=path.join(root,q.url.split('?')[0]==='/'?'index.html':q.url.split('?')[0]);fs.readFile(f,(e,d)=>{if(e){r.writeHead(404);r.end();return}r.writeHead(200,{'content-type':types[path.extname(f)]||'application/octet-stream'});r.end(d)})});
(async()=>{
  await new Promise(r=>srv.listen(0,r));const url='http://localhost:'+srv.address().port+'/index.html';
  const b=await chromium.launch(),c=await b.newContext({serviceWorkers:'block'}),p=await c.newPage();
  const errs=[];p.on('pageerror',e=>errs.push(e.message));
  await p.goto(url);await p.waitForFunction(()=>window.LijstPrijs&&window.aanbod);
  const m=await p.evaluate(()=>[
    ['citroen','AH Citroenen 4 stuks'],['citroen','Citroenlimonade'],['citroen','Dreft afwasmiddel citroen'],['citroen','Lipton ice tea citroen'],
    ['bananen','Chiquita bananen'],['melk','AH Halfvolle melk 1 l'],['melk','Melkchocolade reep'],['spaghetti','Barilla spaghetti 500 g'],['pasta','Pastasaus basilico'],
    ['kipfilet','AH Kipfilet 500 g'],['aardbeien','Aardbeienjam']].map(([q,n])=>[q,n,productMatch(q,n)]));
  const want={'AH Citroenen 4 stuks':true,'Citroenlimonade':false,'Dreft afwasmiddel citroen':false,'Lipton ice tea citroen':false,'Chiquita bananen':true,'AH Halfvolle melk 1 l':true,
    'Melkchocolade reep':false,'Barilla spaghetti 500 g':true,'Pastasaus basilico':false,'AH Kipfilet 500 g':true,'Aardbeienjam':false};
  m.forEach(([q,n,v])=>assert.strictEqual(v,want[n],q+' / '+n));
  // de soort die je zelf koos telt: 'citroen' bij Dranken gezet -> verse citroenen passen dan niet
  assert.strictEqual(await p.evaluate(()=>{ setAisle('citroen','dranken'); const r=productMatch('citroen','AH Citroenen 4 stuks'); setAisle('citroen','fruit'); return r }),false);
  // groente, fruit en verse kruiden apart (v4.33)
  const a=await p.evaluate(()=>['tomaten','aardappelen','appels','bananen','verse basilicum','peterselie','gedroogde basilicum','kruidenboter','fruitsalade','avocado','komkommer','citroen'].map(n=>aisleFor(n)));
  assert.deepStrictEqual(a,['groente','groente','fruit','fruit','kruiden','kruiden','bakken','zuivel','fruit','fruit','groente','fruit']);
  assert.deepStrictEqual(errs,[]);
  console.log('soortmatch: alles goed');
  await b.close();srv.close();
})().catch(e=>{console.error(e);process.exit(1)});
