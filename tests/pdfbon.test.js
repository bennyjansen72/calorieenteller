// PDF-kassabon lezen: node tests/pdfbon.test.js  (vanuit de map van de app, met playwright)
// ah.pdf heeft een tekstlaag (digitale bon); scan.pdf is alleen een plaatje en gaat naar de foto-OCR (hier nagebootst).
const http=require('http'),fs=require('fs'),path=require('path'),assert=require('assert');
const {chromium,devices}=require('playwright');
const root=path.join(__dirname,'..');
const types={'.html':'text/html','.js':'text/javascript','.mjs':'text/javascript','.css':'text/css','.json':'application/json','.png':'image/png'};
const srv=http.createServer((q,r)=>{const f=path.join(root,q.url.split('?')[0]==='/'?'index.html':q.url.split('?')[0]);fs.readFile(f,(e,d)=>{if(e){r.writeHead(404);r.end();return}r.writeHead(200,{'content-type':types[path.extname(f)]||'application/octet-stream'});r.end(d)})});
(async()=>{
  await new Promise(r=>srv.listen(0,r));const url='http://localhost:'+srv.address().port+'/index.html';
  const b=await chromium.launch(), c=await b.newContext({...devices['iPhone 14']}), p=await c.newPage();
  const errs=[];p.on('pageerror',e=>errs.push(e.message));
  await c.route('https://raw.githubusercontent.com/**',r=>r.fulfill({contentType:'application/json',body:'[]',headers:{'access-control-allow-origin':'*'}}));
  await p.goto(url);
  await p.click('#hbon'); await p.waitForSelector('text=PDF lezen');
  await p.screenshot({path:'/tmp/pdf0.png'});
  // digitale bon: tekstlaag
  let ocr=0; await p.exposeFunction('ocrUsed',()=>ocr++);
  await p.evaluate(()=>{const o=bonScan.readReceipt; bonScan.readReceipt=async(f,st,x)=>{ocrUsed(); return o(f,st,x)}});
  await p.setInputFiles('#bnf4',path.join(__dirname,'pdfbon','ah.pdf'));
  await p.waitForSelector('text=Bon controleren',{timeout:30000});
  const rows=await p.$$eval('.bn-row .bn-n',x=>x.map(i=>i.value));
  console.log('pdf-regels:',rows);
  assert.deepStrictEqual(rows,['Ah halfvolle melk','Ah bananen','Calve pindakaas','Komkommer']);
  assert.strictEqual(await p.textContent('#bnsum'),'€ 5,51');
  assert((await p.textContent('#bnwarn')).includes('Klopt'),'optelling klopt');
  assert(await p.isVisible('.bn-st button.on:has-text("Albert Heijn")'));
  assert.strictEqual(await p.inputValue('#bnd'),'2026-12-05');
  assert.strictEqual(await p.$$eval('.bn-strip',x=>x.length),4,'strookje bij elke regel');
  assert(await p.isVisible('#bnpic'),'plaatje van de bon');
  assert(!(await p.$('#bnmore')),'geen "volgend stuk scannen" bij een PDF');
  assert.strictEqual(ocr,0,'tekstlaag gelezen zonder OCR');
  await p.screenshot({path:'/tmp/pdf1.png',fullPage:true});
  // ingescande PDF: tekenen en naar de foto-OCR
  await p.goto('about:blank'); await p.goto(url); await p.click('#hbon'); await p.waitForSelector('#bnpdf');
  await p.evaluate(()=>{bonScan.readReceipt=async(f,st,o)=>{ const bmp=await createImageBitmap(f); window._ocrImg=[f.type,bmp.width,bmp.height];
    const r=BonParse.parseReceipt('Jumbo\nKipfilet 4,99\nTotaal 4,99',o); return {r,text:'x',strips:{},image:''} }});
  await p.setInputFiles('#bnf4',path.join(__dirname,'pdfbon','scan.pdf'));
  await p.waitForSelector('text=Bon controleren',{timeout:30000});
  const im=await p.evaluate(()=>window._ocrImg); console.log('ocr-plaatje:',im);
  assert.strictEqual(im[0],'image/png'); assert(im[1]>=1000,'scherp genoeg getekend');
  assert.deepStrictEqual(await p.$$eval('.bn-row .bn-n',x=>x.map(i=>i.value)),['Kipfilet']);
  // geen PDF met prijzen
  await p.goto('about:blank'); await p.goto(url); await p.click('#hbon'); await p.waitForSelector('#bnpdf');
  await p.setInputFiles('#bnf4',{name:'leeg.pdf',mimeType:'application/pdf',buffer:Buffer.from('geen pdf')});
  await p.waitForFunction(()=>/niet lezen/.test(document.getElementById('bnstat').textContent),null,{timeout:15000});
  assert.deepStrictEqual(errs,[],'geen fouten: '+errs.join('; '));
  console.log('pdfbon: alles goed');
  await b.close(); srv.close();
})().catch(e=>{console.error(e);process.exit(1)});
