// Aanbiedingen ontleden: node tests/aanbodparse.test.js  (geen browser nodig)
// Folders, schap-etiketten en bordjes zoals ze gedrukt zijn, en woorden met hun plek zoals de tekstherkenning ze geeft.
const assert=require('assert'), A=require('../aanbodparse.js');
const T='2026-12-07'; // maandag
let n=0; const t=(name,f)=>{ try{ f(); n++ }catch(e){ console.error('FOUT in '+name); throw e } };
const one=(txt,o)=>{ const r=A.parseOffers(txt,{today:T,...o}); assert.strictEqual(r.offers.length,1,'aantal aanbiedingen in: '+txt+'\n'+JSON.stringify(r.offers,null,1)); return r.offers[0] };

t('n voor bedrag',()=>{
  const o=one('Unox Rookworst\n2 voor 5,00');
  assert.strictEqual(o.n,'Unox Rookworst'); assert.deepStrictEqual(o.a,{t:'nvoor',n:2,p:5}); assert.strictEqual(o.now,5);
  assert.strictEqual(A.effective(o).each,2.5); assert.strictEqual(A.effective(o).need,2);
  assert.strictEqual(A.actionText(o),'2 voor € 5,00');
});
t('2 voor 3,- en 3 voor € 5',()=>{
  assert.deepStrictEqual(one('Lay\'s chips\n2 VOOR 3,-').a,{t:'nvoor',n:2,p:3});
  assert.deepStrictEqual(one('Coca-Cola 1,5 liter\n3 voor € 5').a,{t:'nvoor',n:3,p:5});
  const o=one('Coca-Cola 1,5 liter\n3 voor € 5'); assert.deepStrictEqual(o.z,{m:1500,u:'ml'}); assert.strictEqual(o.n,'Coca-Cola');
});
t('halen en betalen, 1+1, 2+1',()=>{
  assert.deepStrictEqual(one('Robijn wasmiddel\n3 halen 2 betalen\n9,99').a,{t:'plus',b:2,f:1});
  const o=one('Robijn wasmiddel\n3 halen 2 betalen\n9,99'); assert.strictEqual(o.was,9.99); assert.strictEqual(A.effective(o).each,6.66); assert.strictEqual(A.effective(o).need,3);
  const p=one('Douwe Egberts Aroma Rood 500 g\n1+1 GRATIS\n6,49');
  assert.deepStrictEqual(p.a,{t:'plus',b:1,f:1}); assert.strictEqual(p.was,6.49); assert.strictEqual(A.effective(p).each,3.245); assert.deepStrictEqual(p.z,{m:500,u:'g'});
  assert.deepStrictEqual(one('Pampers\n2+1 gratis').a,{t:'plus',b:2,f:1});
});
t('2e halve prijs en 2e gratis',()=>{
  const o=one('Ben & Jerry\'s ijs\n2e halve prijs\n6,99');
  assert.deepStrictEqual(o.a,{t:'tweede',p:50}); assert.strictEqual(A.effective(o).each,5.243);
  assert.deepStrictEqual(one('Hertog Jan pils\n2e GRATIS').a,{t:'plus',b:1,f:1});
  assert.deepStrictEqual(one('Dove douche\n2e 70% korting\n3,49').a,{t:'tweede',p:70});
});
t('procent korting',()=>{
  const o=one('Alle Calvé pindakaas\n25% korting');
  assert.deepStrictEqual(o.a,{t:'pct',p:25}); assert.strictEqual(o.now,null); assert.strictEqual(A.effective(o,4).each,3);
  const p=one('Kipfilet 1 kg\n30% korting\n6,99'); assert.strictEqual(p.now,6.99); assert.strictEqual(p.was,9.99); assert.ok(p.w.includes('uitgerekend'));
});
t('van-voor',()=>{
  const o=one('AH Halfvolle melk 1 liter\nvan 1,29 voor 0,99');
  assert.strictEqual(o.was,1.29); assert.strictEqual(o.now,0.99); assert.strictEqual(o.a.t,'prijs'); assert.deepStrictEqual(o.z,{m:1000,u:'ml'});
  const p=one('Hak bruine bonen\n2,19\n1,49'); assert.strictEqual(p.was,2.19); assert.strictEqual(p.now,1.49);
  const q=one('Brinta\nnormaal 2,89\nnu 2,29'); assert.strictEqual(q.was,2.89); assert.strictEqual(q.now,2.29);
});
t('schap-etiket met prijs per kilo',()=>{
  const o=one('AH Basmati rijst\n1 kg\n2,49\nPrijs per kg 2,49\nArt.nr 123456');
  assert.strictEqual(o.n,'AH Basmati rijst'); assert.strictEqual(o.now,2.49); assert.strictEqual(o.was,null); assert.deepStrictEqual(o.unit,{v:2.49,per:'kg'});
  assert.deepStrictEqual(o.z,{m:1000,u:'g'});
});
t('euro korting',()=>{ const o=one('Kipdijfilet\n€ 1,50 korting\n5,49'); assert.deepStrictEqual(o.a,{t:'eur',k:1.5}); assert.strictEqual(o.now,5.49); assert.strictEqual(o.was,6.99) });
t('leesfouten in prijzen',()=>{
  assert.strictEqual(one('Komkommer\nO,79').now,0.79);
  assert.strictEqual(one('Komkommer\n0. 79').now,0.79);
  assert.strictEqual(one('Komkommer\n€ l,19').now,1.19);
  const o=one('Bananen\n199'); assert.strictEqual(o.now,1.99); assert.ok(o.w.includes('komma'));
});
t('einddatum',()=>{
  assert.strictEqual(A.endOf('Geldig t/m zondag 13 december',T),'2026-12-13');
  assert.strictEqual(A.endOf('geldig van wo 9 dec t/m di 15 dec',T),'2026-12-15');
  assert.strictEqual(A.endOf('tot en met 13-12',T),'2026-12-13');
  assert.strictEqual(A.endOf('t/m 3 januari',T),'2027-01-03');
  assert.strictEqual(A.endOf('Bonus week 50',T),'2026-12-13');
  assert.strictEqual(A.endOf('alleen t/m zaterdag',T),'2026-12-12');
  assert.strictEqual(A.endOf('7 - 13 dec',T),'2026-12-13');
  assert.strictEqual(A.endOf('geen datum',T),'');
});
t('folder in tekst: meerdere aanbiedingen',()=>{
  const r=A.parseOffers(`BONUS
Geldig t/m zondag 13 december

AH Halfvolle melk
1 liter

2 voor 2,00

Unox Rookworst 275 g
1+1 gratis
3,49

Lay's chips alle soorten
2e halve prijs
2,29

Komkommer
0,69`,{today:T});
  assert.strictEqual(r.s,'Albert Heijn'); assert.strictEqual(r.end,'2026-12-13');
  assert.deepStrictEqual(r.offers.map(o=>[o.n,o.a.t,o.now,o.was]),[['AH Halfvolle melk','nvoor',2,null],['Unox Rookworst','plus',null,3.49],["Lay's chips alle soorten",'tweede',null,2.29],['Komkommer','prijs',0.69,null]]);
  assert.deepStrictEqual(r.offers[1].z,{m:275,u:'g'});
});
// ---------- woorden met hun plek ----------
const W=(t,x,y,h,c)=>{ const w=t.length*h*.55; return {t,x0:x,y0:y,x1:x+w,y1:y+h,c:c||90} };
const words=(line,x,y,h)=>{ let cx=x; return line.split(' ').map(s=>{ const o=W(s,cx,y,h); cx=o.x1+h*.35; return o }) };
t('folderpagina met twee kolommen en kleine centen',()=>{
  const ws=[
    ...words('Jumbo',40,20,50), ...words('Geldig van wo 9 t/m di 15 december',40,80,18),
    // kolom 1: naam, inhoud, grote prijs met kleine centen erboven
    ...words('Jumbo Pindakaas',40,200,30), ...words('600 gram',40,240,20),
    W('2',60,300,110), W('49',125,302,55), ...words('van 3,29',40,425,20),
    // kolom 2: naam en een actie
    ...words('Lipton Ice Tea',520,200,30), ...words('alle soorten 1,5 liter',520,240,20),
    ...words('2 voor',530,300,60), ...words('3,00',530,370,70),
    // onderaan: losse voorwaarden
    ...words('Op = Op. Zolang de voorraad strekt.',40,700,14),
  ];
  const r=A.parseOffers(ws,{today:T});
  assert.strictEqual(r.s,'Jumbo'); assert.strictEqual(r.end,'2026-12-15');
  assert.strictEqual(r.offers.length,2,JSON.stringify(r.offers,null,1));
  const [a,b]=r.offers;
  assert.strictEqual(a.n,'Jumbo Pindakaas'); assert.strictEqual(a.now,2.49); assert.strictEqual(a.was,3.29); assert.deepStrictEqual(a.z,{m:600,u:'g'});
  assert.strictEqual(b.n,'Lipton Ice Tea'); assert.deepStrictEqual(b.a,{t:'nvoor',n:2,p:3}); assert.deepStrictEqual(b.z,{m:1500,u:'ml'});
});
t('schap-etiket met woorden',()=>{
  const ws=[...words('AH Griekse yoghurt',20,20,26), ...words('1 kg',20,56,18), W('3',300,30,90), W('29',352,32,44), ...words('per kg 3,29',20,120,14)];
  const o=A.parseOffers(ws,{today:T}).offers; assert.strictEqual(o.length,1); assert.strictEqual(o[0].now,3.29); assert.strictEqual(o[0].n,'AH Griekse yoghurt'); assert.deepStrictEqual(o[0].unit,{v:3.29,per:'kg'});
});
t('bonus-sticker naast de naam',()=>{
  const ws=[...words('Hak',30,30,28), ...words('rode kidneybonen',30,64,28), ...words('BONUS',300,10,22), ...words('1+1',300,40,60), ...words('GRATIS',300,106,22), ...words('1,79',40,120,30)];
  const o=A.parseOffers(ws,{today:T}).offers; assert.strictEqual(o.length,1,JSON.stringify(o)); assert.strictEqual(o[0].n,'Hak rode kidneybonen'); assert.deepStrictEqual(o[0].a,{t:'plus',b:1,f:1}); assert.strictEqual(o[0].was,1.79);
});
console.log('aanbodparse: '+n+' tests goed');
