// Uur kiezen bij ontbijt, lunch en avondeten (v4.35): node tests/uur.test.js [map-voor-schermafbeeldingen]
const http=require('http'),fs=require('fs'),path=require('path'),assert=require('assert');
const {chromium,devices}=require('playwright');
const root=path.join(__dirname,'..'), shot=process.argv[2];
const types={'.html':'text/html','.js':'text/javascript','.css':'text/css','.json':'application/json','.png':'image/png'};
const srv=http.createServer((q,r)=>{const f=path.join(root,q.url.split('?')[0]==='/'?'index.html':q.url.split('?')[0]);fs.readFile(f,(e,d)=>{if(e){r.writeHead(404);r.end();return}r.writeHead(200,{'content-type':types[path.extname(f)]||'application/octet-stream'});r.end(d)})});
(async()=>{
  await new Promise(r=>srv.listen(0,r));
  const b=await chromium.launch(),c=await b.newContext({...devices['iPhone 14'],serviceWorkers:'block',timezoneId:'Europe/Amsterdam'}),p=await c.newPage();
  const errs=[];p.on('pageerror',e=>errs.push(e.message));
  await p.clock.setFixedTime(new Date('2026-12-30T15:10:00+01:00')); // middag: ontbijt en lunch achteraf invullen
  await p.goto('http://localhost:'+srv.address().port+'/index.html');
  const add=async t=>{await p.fill('#txt',t);await p.press('#txt','Enter');await p.waitForTimeout(100);if(await p.isVisible('#qok')){await p.click('#qok');await p.waitForTimeout(300)}};
  const last=()=>p.evaluate(()=>{const e=entries[entries.length-1];return [e.d,hm(e.t),momentOf(e)]});
  const clock=()=>p.textContent('#moclock');
  await p.click('#hcal');assert(await p.isHidden('#motime'),'zonder moment geen uur');
  // ontbijt: gewoon uur staat klaar, één tik kiest een ander, toetsenbord blijft open
  await p.click('[data-add=ontbijt]');assert.strictEqual(await clock(),'08:00');
  await p.click('#mopick button:has-text("07:30")');assert.strictEqual(await clock(),'07:30');
  assert.strictEqual(await p.evaluate(()=>document.activeElement.id),'txt','toetsenbord blijft open');
  if(shot)await p.screenshot({path:shot+'/uur-ontbijt.png'});
  await add('2 boterhammen');assert.deepStrictEqual(await last(),['2026-12-30','07:30','ontbijt']);
  assert.strictEqual(await clock(),'07:30','blijft staan voor het volgende product');
  // zelf een tijd noemen gaat voor
  await add('1 banaan om 9 uur');assert.deepStrictEqual(await last(),['2026-12-30','09:00','ontbijt']);
  // lunch met het tijdwiel
  await p.evaluate(()=>setMoment('lunch'));assert.strictEqual(await clock(),'12:30');
  await p.fill('#moin','13:05');assert.strictEqual(await clock(),'13:05');
  await add('1 appel');assert.deepStrictEqual(await last(),['2026-12-30','13:05','lunch']);
  // avondeten is nog niet geweest: nu, en geen uren in de toekomst; tussendoor: nu
  await p.evaluate(()=>setMoment('diner'));assert.strictEqual(await clock(),'15:10');
  assert.strictEqual((await p.textContent('#mopick')).trim(),'Nu');
  await p.evaluate(()=>setMoment('snack'));assert.strictEqual(await clock(),'15:10');
  // gisteren: het uur van de vorige keer, op de goede dag
  await p.click('#prev');await p.evaluate(()=>setMoment('ontbijt'));assert.strictEqual(await clock(),'07:30');
  await add('1 appel');assert.deepStrictEqual(await last(),['2026-12-29','07:30','ontbijt']);
  await p.evaluate(()=>setMoment('diner'));await p.click('#mopick button:has-text("19:00")');await add('1 appel');
  assert.deepStrictEqual(await last(),['2026-12-29','19:00','diner']);
  // terug naar vandaag met avondeten nog open: niet stiekem 19:00 in de toekomst
  await p.click('#next');assert.strictEqual(await clock(),'15:10');
  // indeling: suggesties en melding niet over de uurbalk
  const o=await p.evaluate(()=>{const r=i=>$(i).getBoundingClientRect();$('txt').focus();typeChips();return [r('bottombar').top,$('chips').innerHTML?r('chips').bottom:0,r('toast').bottom,document.documentElement.scrollWidth,innerWidth]});
  assert(o[1]<=o[0]+1&&o[3]<=o[4],JSON.stringify(o));
  await p.evaluate(()=>setMoment(null));assert(await p.isHidden('#motime'));
  assert.deepStrictEqual(errs,[]);console.log('uur: alles goed');
  await b.close();srv.close();
})().catch(e=>{console.error('MISLUKT:',e.message);process.exit(1)});
