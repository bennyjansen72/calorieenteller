// Waar is je lijst het goedkoopst (het rekenwerk): node tests/lijstprijs.test.js
// Optioneel met de echte winkelprijzen: CJ=pad/naar/supermarkets.json node tests/lijstprijs.test.js
const assert=require('assert');
const L=require('../lijstprijs.js');
let n=0; const t=(name,f)=>{ f(); n++; console.log('ok',name) };

t('namen: melk is geen melkchocolade, karnemelk wel melk',()=>{
  assert.strictEqual(L.score('melk','AH Halfvolle melk'),1);
  assert.strictEqual(L.score('melk','Milka melkchocolade'),0);
  assert.strictEqual(L.score('melk','Karnemelk'),1);
  assert.strictEqual(L.score('tomaten','Cherrytomaat'),1);
  assert.strictEqual(L.score('uien','1 de Beste Uien'),1);
});
t('samengestelde producten tellen niet als het product zelf',()=>{
  const no=[['appels','Rode kool met appel'],['kipfilet','Kipfilet met groenten'],['pasta','Pasta pakket Italiaans'],['kaas','Ham kaas croissant'],['zalm','Zalm salade'],
    ['kip','Kip maaltijdbox'],['hagelslag','Duo hagelslag mix'],['gehakt','Gehakt en worst combi'],['eieren','Kleer ei slaatje'],['pasta','Hondenvoer stoofpotje lam pasta groente'],
    ['bananen','Olvarit appel banaan 6+ maanden'],['zalm','Kattenpaté zalm'],['spaghetti','Spaghetti bolognese maaltijd'],['koffie','Slagroomijs koffie'],['suiker','Bitter lemon 0% suiker']];
  no.forEach(([q,nm])=>assert.ok(L.composite(q,nm),q+' bij '+nm+' hoort samengesteld te zijn'));
  const yes=[['melk','AH Halfvolle melk'],['pindakaas','Calvé Pindakaas'],['eieren','Vrije uitloop eieren 10 stuks'],['salade','AH Caesar salade'],['notenmix','Notenmix'],
    ['tomaten','Cherrytomaten'],['koffie','Douwe Egberts Aroma rood filterkoffie'],['bier','Heineken bier blik 6x330ml'],['wc papier','Page toiletpapier 8 rollen']];
  yes.forEach(([q,nm])=>assert.ok(!L.composite(L.syn(q),nm),q+' bij '+nm+' hoort het product zelf te zijn'));
});
t('inhoud van een pak, ook uit de naam',()=>{
  assert.deepStrictEqual(L.sizeOf('1,5 liter'),{m:1500,u:'ml',st:0});
  assert.deepStrictEqual(L.sizeOf('Per 350 g'),{m:350,u:'g',st:0});
  assert.deepStrictEqual(L.sizeOf('187 Milliliter'),{m:187,u:'ml',st:0});
  assert.deepStrictEqual(L.sizeOf('318 g','Jumbo Eieren M/L 6 Stuks'),{m:318,u:'g',st:6});
  assert.deepStrictEqual(L.sizeOf('','Heineken 6 x 0,33 l'),{m:1980,u:'ml',st:6});
  assert.strictEqual(L.sizeOf('',''),null);
});
t('hoeveel pakken: hoeveelheid van je lijst of de gangbare pakgrootte',()=>{
  assert.strictEqual(L.packs({v:1000,k:'ml'},{m:500,u:'ml'}),2);
  assert.strictEqual(L.packs({v:1000,k:'ml'},{m:990,u:'ml'}),1);
  assert.strictEqual(L.packs({v:500,k:'g'},{m:300,u:'g'}),2);
  assert.strictEqual(L.packs({v:10,k:'st'},{st:6}),2);
  assert.strictEqual(L.packs({v:6,k:'st'},{st:10}),1);
  // '2 pakken melk': 2 x de gangbare inhoud
  const tg=L.target({g:2,u:'st'},[{m:1000,u:'ml'},{m:1000,u:'ml'},{m:500,u:'ml'}]);
  assert.deepStrictEqual([tg.v,tg.k],[2000,'ml']);
  // '6 eieren': tellen
  assert.deepStrictEqual(L.target({g:6,u:'st'},[{st:6},{st:10},{m:300,u:'g',st:6}]).k,'st');
  assert.strictEqual(L.target({},[{m:400,u:'g'},{m:500,u:'g'},{m:1000,u:'ml'}]).v,400);
});
t('acties alleen als je aan de voorwaarden voldoet',()=>{
  const o={offer:true,a:{t:'nvoor',n:2,p:2.5},now:1.25,was:1.89};
  assert.deepStrictEqual([L.cost(o,1).cost,L.cost(o,1).deal],[1.89,false]);   // 1 stuk: gewone prijs
  assert.ok(L.cost(o,1).tip&&L.cost(o,1).tip.n===2);                          // wel een tip
  assert.deepStrictEqual([L.cost(o,2).cost,L.cost(o,2).deal],[2.5,true]);
  assert.strictEqual(L.cost(o,3).cost,4.39);                                   // 2 voor 2,50 + 1 x 1,89
  assert.strictEqual(L.cost({...o,was:null},1).cost,null);                     // gewone prijs onbekend: niet te rekenen
  const plus={offer:true,a:{t:'plus',b:1,f:1},was:3};
  assert.strictEqual(L.cost(plus,1).cost,3); assert.strictEqual(L.cost(plus,2).cost,3); assert.strictEqual(L.cost(plus,3).cost,6);
  const tw={offer:true,a:{t:'tweede',p:50},was:2};
  assert.strictEqual(L.cost(tw,2).cost,3); assert.strictEqual(L.cost(tw,1).cost,2);
  assert.deepStrictEqual([L.cost({offer:true,a:{t:'prijs'},now:.99,was:1.29},3).cost,L.cost({offer:true,a:{t:'prijs'},now:.99,was:1.29},3).deal],[2.97,true]);
  assert.strictEqual(L.cost({p:1.1},2).cost,2.2);
});

// een kleine supermarktwereld
const P=(s,n,p,z)=>({s,n,p,z,src:'cj'});
const W=[
  P('AH','AH Halfvolle melk',1.19,'1 l'),P('AH','AH Scharreleieren',2.59,'10 st'),P('AH','Calvé Pindakaas',3.79,'350 g'),P('AH','AH Rode kool met appel',.99,'350 g'),P('AH','AH Elstar appels',2.49,'1 kg'),
  P('Jumbo','Jumbo Halfvolle melk',.99,'1 l'),P('Jumbo','Jumbo Eieren',1.99,'6 st'),P('Jumbo','Calvé Pindakaas',3.69,'350 g'),P('Jumbo','Jumbo Appels',1.99,'1 kg'),P('Jumbo','Jumbo Pasta maaltijdpakket',1.5,'400 g'),
  P('Lidl','Milbona halfvolle melk',.89,'1 l'),P('Lidl','Eieren',1.59,'10 st'),P('Lidl','Pindakaas',1.25,'600 g'),
  P('Vomar','Melk halfvol',1.05,'1 l'),
  {s:'Jumbo',n:'Calvé Pindakaas',offer:true,a:{t:'nvoor',n:2,p:5},now:2.5,was:3.69,z:'350 g',lab:'2 voor € 5,00',src:'net'},
  {s:'AH',n:'AH Halfvolle melk',offer:true,a:{t:'prijs'},now:.89,was:1.19,z:'1 l',lab:'25% korting',src:'net'},
  {s:'AH',n:'AH Appels met kaneel taartvulling',offer:true,a:{t:'prijs'},now:.5,was:1,z:'400 g',lab:'Actie',src:'net'},
];
const LIST=[{id:'a',name:'melk',g:null,u:''},{id:'b',name:'eieren',g:10,u:'st'},{id:'c',name:'pindakaas',g:null,u:''},{id:'d',name:'appels',g:null,u:''},{id:'e',name:'saffraan',g:null,u:''}];

t('totaal per winkel, alleen vergelijkbaar over wat overal te vinden is',()=>{
  const ix=L.index(W.map(x=>({...x})));
  const r=L.compare(LIST,ix,{});
  // Vomar heeft alleen melk: te weinig om mee te doen
  assert.deepStrictEqual(r.few.map(x=>x.s),['Vomar']);
  // appels ontbreken bij Lidl, dus vergeleken op melk, eieren, pindakaas
  assert.deepStrictEqual(r.common.sort(),['a','b','c']);
  assert.strictEqual(r.nFound,4); assert.deepStrictEqual(r.missing,['saffraan']);
  const by=Object.fromEntries(r.rank.map(x=>[x.s,x]));
  assert.strictEqual(by.Lidl.total,r2(.89+1.59+1.25));
  assert.strictEqual(by.AH.total,r2(.89+2.59+3.79));            // melk in de aanbieding
  assert.strictEqual(by.Jumbo.total,r2(.99+2*1.99+3.69));       // 2 doosjes van 6 voor 10 eieren; 1 pot: geen '2 voor'
  assert.strictEqual(r.rank[0].s,'Lidl');
  assert.strictEqual(by.AH.diff,r2(by.AH.total-by.Lidl.total)); assert.strictEqual(by.AH.pct,Math.round((by.AH.total-by.Lidl.total)/by.Lidl.total*100));
  // AH: geen 'appels met kaneel' (samengesteld) en geen 'rode kool met appel'
  assert.strictEqual(r.rows[3].per.AH.n,'AH Elstar appels');
  // tip bij Jumbo: 2 voor 5,00 geldt pas bij 2 potten
  assert.ok(r.rows[2].per.Jumbo.tip&&r.rows[2].per.Jumbo.tip.n===2);
  // hele lijst bij Lidl als schatting: appels voor de mediaan van de andere winkels
  assert.ok(by.Lidl.miss.includes('appels')&&by.Lidl.est>by.Lidl.all);
});
t('2 voor de prijs telt wel als je er 2 nodig hebt',()=>{
  const ix=L.index(W.map(x=>({...x})));
  const r=L.compare([{id:'c',name:'pindakaas',g:700,u:'g'}],ix,{});
  const j=r.rows[0].per.Jumbo; assert.strictEqual(j.cost,5); assert.ok(j.deal); assert.strictEqual(j.packs,2);
});
t('slim verdelen: per product de goedkoopste winkel, en de beste twee',()=>{
  const ix=L.index(W.map(x=>({...x})));
  const r=L.compare(LIST.slice(0,3),ix,{stores:['AH','Jumbo','Lidl']});
  assert.ok(r.split); assert.strictEqual(r.split.save,0);   // Lidl is overal het goedkoopst
  const r2_=L.compare([{id:'a',name:'melk'},{id:'x',name:'appels'}],ix,{stores:['AH','Jumbo']});
  // melk bij AH (actie 0,89), appels bij Jumbo (1,99)
  assert.strictEqual(r2_.split.total,r2(.89+1.99)); assert.deepStrictEqual(r2_.split.by,{AH:['melk'],Jumbo:['appels']});
});
t('zelf kiezen wint, en "niet bij deze winkel" telt als niet gevonden',()=>{
  const ix=L.index(W.map(x=>({...x})));
  const r=L.compare(LIST.slice(0,3),ix,{choice:{melk:{Jumbo:{n:'Jumbo Halfvolle melk'},Lidl:{x:1}}, pindakaas:{Lidl:{n:'Pindakaas'}}}});
  assert.ok(r.rows[0].per.Jumbo.chosen);
  assert.ok(r.rows[0].per.Lidl.none);
  const lidl=r.rank.concat(r.few).find(x=>x.s==='Lidl'); assert.strictEqual(lidl.found,2,'melk telt niet meer bij Lidl');
  // een gekozen product dat niet meer bestaat: terug naar automatisch, met melding
  const r3=L.compare([{id:'a',name:'melk'}],ix,{choice:{melk:{AH:{n:'Bestaat niet meer'}}}});
  assert.strictEqual(r3.rows[0].per.AH.lost,'Bestaat niet meer');
  // kiezen uit alles van een winkel, ook als het niet op de naam lijkt
  const r4=L.compare([{id:'e',name:'saffraan'}],ix,{choice:{saffraan:{Lidl:{n:'Eieren'}}}});
  assert.strictEqual(r4.rows[0].per.Lidl.n,'Eieren');
  assert.ok(L.options(ix,{name:'melk'},'Jumbo','').some(o=>o.n==='Jumbo Halfvolle melk'));
  assert.ok(L.options(ix,{name:'melk'},'Jumbo','eier').some(o=>o.n==='Jumbo Eieren'));
});
function r2(x){ return Math.round(x*100)/100 }

// met de echte winkelprijzen van Checkjebon: een gewone lijst moet de goede soort producten vinden
if(process.env.CJ){
  const fs=require('fs'), N={ah:'Albert Heijn',jumbo:'Jumbo',lidl:'Lidl',plus:'Plus',dirk:'Dirk',hoogvliet:'Hoogvliet',dekamarkt:'DekaMarkt',spar:'Spar',vomar:'Vomar',poiesz:'Poiesz'};
  const items=[]; JSON.parse(fs.readFileSync(process.env.CJ)).forEach(st=>st.d.forEach(p=>{ if(p.n&&p.p>0) items.push({s:N[st.n]||st.n,n:p.n,p:p.p,z:p.s||''}) }));
  const ix=L.index(items), t0=Date.now();
  const list='melk;eieren;pindakaas;bananen;gehakt;kipfilet;spaghetti;rijst;yoghurt;appels;wc papier;cola;suiker;uien'.split(';').map((x,i)=>({id:'i'+i,name:x}));
  const r=L.compare(list,ix,{}); console.log('echte prijzen:',items.length,'producten,',Date.now()-t0,'ms');
  const bad={melk:/choco|dessert|rijst/i,eieren:/slaatje|salade|spaghetti|gevuld/i,bananen:/olvarit|drink|shot|gurt|breaker/i,gehakt:/spinazie|knoflook|plantaardig/i,spaghetti:/bolognese|saus/i,
    appels:/kool|moes|compote|afwas|sap/i,cola:/chupa|dips/i,suiker:/0%|lemon|cola/i,uien:/biet|chips|soep/i,'wc papier':/vochtig/i};
  r.rows.forEach(row=>Object.entries(row.per).forEach(([s,p])=>{ if(p.n&&bad[row.name]) assert.ok(!bad[row.name].test(p.n),row.name+' bij '+s+': '+p.n) }));
  assert.ok(r.nFound>=13,'gevonden: '+r.nFound); n++; console.log('ok echte winkelprijzen');
}
console.log(n+' tests geslaagd');
