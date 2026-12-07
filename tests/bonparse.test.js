// Kassabon ontleden: node tests/bonparse.test.js  (geen browser nodig)
// Voorbeeldbonnen zoals ze gedrukt zijn, plus echte uitvoer van de tekstherkenning (met leesfouten) van foto's.
const assert=require('assert'), P=require('../bonparse.js');
const B={
  ah:"\n        Albert Heijn\n     Dorpsstraat 12, Utrecht\n       Tel. 030-1234567\n\nAANTAL OMSCHRIJVING          PRIJS  BEDRAG\n       BONUSKAART                   xx1234\n1      AH HALFVOLLE MELK              1,19\n2      AH BANANEN              0,49   0,98\n1      CALVE PINDAKAAS                3,79\n1      KOMKOMMER                      0,89\n1      AH KIPFILET 500G               6,49\n3      COCA COLA 1,5L          2,29   6,87\n1      STATIEGELD                     0,45\n1      AH VOLKORENBROOD               2,15\n0,412KG BOSPEEN                       2,49\n12     SUBTOTAAL                     25,30\n\n       BONUS AH BANANEN              -0,20\n       BONUS CALVE PINDAKAAS         -1,14\n       BONUS COCA COLA               -2,29\n\n       UW VOORDEEL                    3,63\n       waarvan                            \n       BONUS BOX                      0,00\n\n       TOTAAL                        21,67\n\n       PINNEN                        21,67\n\nBTW      OVER      EUR                    \n9%       19,84     1,79                   \n\n05-12-2026 14:33   2345   12   345\n     Vragen over je boodschappen?\n       Bedankt en tot ziens",
  jumbo:"\n           JUMBO\n    Jumbo Utrecht Centrum\n     www.jumbo.com\n\nJumbo Halfvolle Melk 1L               1,15\nHak Bruine Bonen                      1,39\n2 x 0,89                                  \nJumbo Yoghurt Vol                     1,78\nKipfilet 1kg                          9,99\n  Korting Kipfilet                   -2,00\nJumbo Appels Elstar                   1,99\nLays Paprika                          2,19\nStatiegeld                            0,15\nStatiegeldbon                        -0,75\n\nTotaal                               15,89\nPin                                  15,89\n\nAantal artikelen: 9                       \nDatum: 03/12/26 18:02\n  Bedankt voor uw bezoek",
  lidl:"\n             LIDL\n   Lidl Nederland GmbH\n     Amsterdamseweg 5\n\n                                       EUR\nVolle melk                          1,09 A\nBananen                                   \n  0,555 kg x 1,99 EUR/kg            1,10 A\nVolkoren brood                      1,49 A\nRoomboter croissant                       \n  4 x 0,39                          1,56 A\nPindakaas                           1,79 A\nLidl Plus korting                    -0,30\nWc-papier 8 rol                     3,49 B\n\nTe betalen                           10,22\nPinnen                               10,22\n\nBTW%   Netto   BTW   Bruto                \nA 9%   6,34   0,57   6,91                 \n\n28.11.2026  17:45  Kassa 2",
  plus:"\n            PLUS\n     PLUS Jansen Zeist\n\n\nPLUS Magere yoghurt                   1,29\nUnox rookworst                        3,49\n  Actie 2e halve prijs               -1,75\nUnox rookworst                        3,49\nBrinta                                2,89\nTomaten tros                          2,29\nHeineken 6x33cl                       6,99\nStatiegeld                            0,90\n\nTotaal                               19,59\nBetaald PIN                          19,59\n\nDatum 01-12-2026 10:12\n  Bedankt en graag tot ziens",
  ahlong:"\n        Albert Heijn\n     Stationsplein 3, Zeist\n\nAANTAL OMSCHRIJVING          PRIJS  BEDRAG\n       BONUSKAART                   xx1234\n1      AH HALFVOLLE MELK              7,60\n2      AH BANANEN             5,41   10,82\n1      CALVE PINDAKAAS                6,67\n1      KOMKOMMER                      3,30\n1      AH KIPFILET                    7,32\n1      AH VOLKORENBROOD               0,87\n2      HAK BRUINE BONEN        3,68   7,36\n1      AH JONGE KAAS 48+              1,26\n2      UNOX ROOKWORST          1,03   2,06\n3      AH EIEREN 10ST          1,51   4,53\n1      DOUWE EGBERTS AROMA            5,26\n3      AH PAPRIKA MIX         7,60   22,80\n3      LAY'S NATUREL          4,92   14,76\n1      AH YOGHURT GRIEKS              7,81\n1      HEINZ TOMATO KETCHUP           4,71\n1      AH SPAGHETTI                   2,73\n1      BERTOLLI OLIJFOLIE             4,59\n3      AH ROERBAKGROENTE       2,87   8,61\n1      CHIQUITA ANANAS                1,35\n3      AH APPELSAP            5,32   15,96\n1      DR OETKER PIZZA                1,31\n1      AH WC-PAPIER                   4,77\n3      DREFT AFWASMIDDEL       2,11   6,33\n3      AH TOMATEN             3,75   11,25\n1      CONIMEX BOEMBOE                4,04\n2      AH AARDAPPELEN          3,27   6,54\n44     SUBTOTAAL                    174,61\n\n       BONUS AH BANANEN              -0,50\n       BONUS AH KIPFILET             -1,25\n       BONUS AH EIEREN 10ST          -2,10\n\n       UW VOORDEEL                    3,85\n\n       TOTAAL                       170,76\n\n       PINNEN                       170,76\n\n02-12-2026 19:05   2345   12   345\n       Bedankt en tot ziens",
  // echte Albert Heijn-bon (Haarlem), zoals de nieuwe scan hem las
  ahEcht:"+ Aipert Heijn 1195\nSoendaplein 18\n2022 BA Haarlem\nAANTAL OMSCHRIJVING PRIJS BEDRAG\nBONUSKAART xx1229\n1 GOURMET 8,99\n1 AH WASMIDDEL 4,45\nÎ AH EXC WIJN 5,99 B\n1 KOFFIELEPEL 5,99\nï SAINT LOUIS 4,49\nÎ ARLA MELK 1,99\n2 AH PISTOLETS 1,59 3,18\n1 CAMP KWARK 3,59 :\n1 EIEREN 5,99\ni BAREBELLS 2,99 ‚\n1 BAREBELLS 2,99\n1 AH _ZALMSNIP 7,49\n1 AH RUCOLA 1,09\n1 AH SPINAZIE 1,89 BB\n1,323kg CHIQUITA LOS 3,03\nPrijs per kg 2,29\nÎ ROMAAT JES 2,29\n17 SUBTOTAAL 66,43\ned\nBBOX _ahkvpkoog -0,28\nBONUS EXCELLENT ,FA -1,00 |\n|\nJOUW VOORDEEL 1.28 |\nwaarvan\nBONUS BOX 0,28\nTOTAAL 65,15\nSPAARACTIES: D\n,\n18 eSPAARZEGELS .\n",
  // uitvoer van de oude scan (zonder rechtzetten): randrommel, verloren komma's en min-tekens
  oud_jumbo:"JUMBO\nÌ Jumbo Utrecht Centrum\n| WWW. jumbo .com\n} Jumbo Halfvolle Melk IL 1,15\nÄ Hak Bruine Bonen 1,39\n8 2 x 0,89\n| Jumbo Yoghurt Vol 1,78\n| Kipfilet 1kg 9,99\n| Korting Kipfilet -2,00\nJumbo Appels Elstar 1,99 |\nLays Paprika 2,19\nStatiegeld 0,15\nStatiegeldbon \"0,75 B\nTotaal 15,89 f\nPin 15,89\nAantal artikelen: g }\nDatum: 03/12/26 18:02\nBedankt voor Uw bezoek |",
  oud_lidl:"| LIDL |\nLidl Nederland GmbH |\nAmsterdamseweg 5\nEUR KK\n| Volle melk 1,09 A\nBananen\n0,555 kg x 1,99 EUR/kg 1,10 A EK\n8 Volkoren brood 1,49 A\n| Roomboter croissant\n| 4 x 0,39 1,56 A |\n8 Pindakaas 1,79 A\n8 Lidl Plus korting -0,30 EÈ\n8 wc-papier 8 rol 3,49 B KE\n8 Te betalen 10,22\n8 Pinnen 10,22\nË BTW% Netto BTW Bruto\n| A 9% 6,34 0,57 6,91\n8 28.11.2026 17:45 Kassa 2 |",
  oud_ah_hard:"Albert Heijn\nporpsstraat 12, ytrecht\nrel. 930-1234567\nÎ AANTAL OMSCHRIJVING PRIJS BEDRAG\nBONUSKAART xx1234 WR\nR 1 AH HALFVOLLE MELK 1,19\nRm 2 AH BANANEN 0,49 0,98\nMR 1 CALVE PINDAKAAS 3,79\nRR 1 KOMKOMMER o,89\n1 An KIPFILET 500G 6,49\n3 COCA COLA 1,5L 2,29 6,87\n1 STATIEGELD 0,45 WR\n1 AH VOLKORENBROOD 2,15\nN o, 4126 BOSPEEN 2,49\n12 SUBTOTAAL 25,30\nBONUS AH BANANEN -Q, 20\nBONUS CALVÉ PINDAKAAS 1,14 KE\nBONUS COCA COLA 2,2 Kk\nuw VOORDEEL 3,63\nwaarvan |\nBONUS BOX @,00\nTOTAAL 21,67\nä PINNEN 21,67 7\nBTW OVER EUR\nR 9% 19,84 1,79\n95-12-2026 14:33 2345 12 345\nvragen over je boodschappen?\n| gedankt eN tot ziens",
};
const rows=r=>r.l.map(l=>[l.n,+(+l.q).toFixed(3),l.p,l.k||0]);
const sums=r=>[r.tot,r.chk.sum,r.chk.ok];
let n=0; const t=(name,f)=>{ f(); n++; };

t('Albert Heijn: aantallen, gewicht, bonus na het subtotaal, statiegeld',()=>{
  const r=P.parseReceipt(B.ah);
  assert.strictEqual(r.s,'Albert Heijn'); assert.strictEqual(r.d,'2026-12-05');
  assert.deepStrictEqual(rows(r),[['Ah halfvolle melk',1,1.19,0],['Ah bananen',2,.98,.2],['Calve pindakaas',1,3.79,1.14],['Komkommer',1,.89,0],['Ah kipfilet 500g',1,6.49,0],
    ['Coca cola 1,5l',3,6.87,2.29],['Statiegeld',1,.45,0],['Ah volkorenbrood',1,2.15,0],['Bospeen',.412,2.49,0]]);
  assert.deepStrictEqual(sums(r),[21.67,21.67,true]); assert.strictEqual(r.sub,25.3); assert.strictEqual(r.cnt,12); assert.strictEqual(r.vd,3.63);
  assert(r.chk.subOk&&r.chk.cntOk);
});
t('Jumbo: aantal-regel vóór het product, korting, statiegeldbon telt negatief',()=>{
  const r=P.parseReceipt(B.jumbo);
  assert.strictEqual(r.s,'Jumbo'); assert.strictEqual(r.d,'2026-12-03');
  assert.deepStrictEqual(rows(r),[['Jumbo Halfvolle Melk 1L',1,1.15,0],['Hak Bruine Bonen',1,1.39,0],['Jumbo Yoghurt Vol',2,1.78,0],['Kipfilet 1kg',1,9.99,2],
    ['Jumbo Appels Elstar',1,1.99,0],['Lays Paprika',1,2.19,0],['Statiegeld',1,.15,0],['Statiegeldbon',1,-.75,0]]);
  assert.deepStrictEqual(sums(r),[15.89,15.89,true]);
});
t('Lidl: btw-letters, gewicht en aantal op de volgregel, Lidl Plus korting',()=>{
  const r=P.parseReceipt(B.lidl);
  assert.strictEqual(r.s,'Lidl'); assert.strictEqual(r.d,'2026-11-28');
  assert.deepStrictEqual(rows(r),[['Volle melk',1,1.09,0],['Bananen',.555,1.1,0],['Volkoren brood',1,1.49,0],['Roomboter croissant',4,1.56,0],['Pindakaas',1,1.79,.3],['Wc-papier 8 rol',1,3.49,0]]);
  assert.deepStrictEqual(sums(r),[10.22,10.22,true]);
});
t('Plus: actie 2e halve prijs hoort bij het product erboven',()=>{
  const r=P.parseReceipt(B.plus);
  assert.strictEqual(r.s,'Plus'); assert.strictEqual(r.l[1].k,1.75); assert.strictEqual(r.l[2].k,0);
  assert.deepStrictEqual(sums(r),[19.59,19.59,true]);
});
t('Lange bon: 26 regels, bonus bij het juiste product (op naam)',()=>{
  const r=P.parseReceipt(B.ahlong);
  assert.strictEqual(r.l.length,26); assert(r.chk.ok&&r.chk.subOk&&r.chk.cntOk,JSON.stringify(r.chk));
  assert.strictEqual(r.l.find(l=>/eieren/i.test(l.n)).k,2.1); assert.strictEqual(r.l.find(l=>/kipfilet/i.test(l.n)).k,1.25);
});
t('Echte AH-bon: 17 artikelen, Bonus Box, 1,323 kg, prijs per kg geen product, toeslagletters',()=>{
  const r=P.parseReceipt(B.ahEcht);
  assert.strictEqual(r.s,'Albert Heijn'); assert.strictEqual(r.sub,66.43); assert.strictEqual(r.cnt,17); assert.strictEqual(r.tot,65.15); assert.strictEqual(r.vd,1.28);
  assert.deepStrictEqual(sums(r),[65.15,65.15,true]); assert(r.chk.subOk&&r.chk.cntOk);
  assert.strictEqual(r.l.filter(l=>l.p>0).length,16);
  assert.deepStrictEqual(rows(r).find(l=>/pistolets/i.test(l[0])),['Ah pistolets',2,3.18,0]);
  assert.deepStrictEqual(rows(r).find(l=>/chiquita/i.test(l[0])),['Chiquita los',1.323,3.03,0]);
  assert(!r.l.some(l=>/prijs per kg|bonuskaart|spaar|waarvan/i.test(l.n)),'geen rommelregels');
  assert.strictEqual(r.l.filter(l=>/barebells/i.test(l.n)).length,2);
  assert.deepStrictEqual(rows(r).find(l=>l[0]==='Bonus Box'),['Bonus Box',1,-.28,0]);
  assert.strictEqual(r.l.find(l=>/wijn/i.test(l.n)).k,1,'bonus excellent bij de wijn');
});
t('Leesfouten: rommel aan de rand, Xx als keer-teken, komma met spatie',()=>{
  const j=P.parseReceipt(B.oud_jumbo); assert.deepStrictEqual(sums(j),[15.89,15.89,true]);
  assert.strictEqual(j.l.find(l=>/yoghurt/i.test(l.n)).q,2);
  const l=P.parseReceipt(B.oud_lidl); assert.strictEqual(l.l.length,6); assert.strictEqual(l.tot,10.22);
  assert.strictEqual(l.l[0].n,'Volle melk');
});
t('Rij opschonen',()=>{
  assert.strictEqual(P.fixRow('CALVE PINDAKAAS 1,14-'),'CALVE PINDAKAAS -1,14');
  assert.strictEqual(P.fixRow('Statiegeld Oo, 15'),'Statiegeld 00,15');
  assert.strictEqual(P.fixRow('Jumbo Yoghurt vol 1, 78'),'Jumbo Yoghurt vol 1,78');
  assert.strictEqual(P.fixRow('KOMKOMMER O,89'),'KOMKOMMER 0,89');
  assert.strictEqual(P.fixRow('2 Xx 0,89'),'2 x 0,89');
  assert.strictEqual(P.fixRow('o,412K6G BOSPEEN 2,49'),'0,412 kg BOSPEEN 2,49');
  assert.strictEqual(P.fixRow('| 4 x 0,39 1,56 A HE'),'4 x 0,39 1,56 A HE');
});
t('TOTAAL en bedrag op twee rijen gelezen',()=>{
  const r=P.parseReceipt('JUMBO\nKaas 4,99\nBrood 2,19\nTotaal\n7,18\nPin\n7,18');
  assert.deepStrictEqual(sums(r),[7.18,7.18,true]);
});
t('Optelling klopt niet: één verkeerd gelezen cijfer wordt verbeterd en gemarkeerd',()=>{
  const r=P.parseReceipt('AH\nMelk 1,19\nKomkommer 9,89\nKaas 4,49\nTOTAAL 6,57');
  assert(r.chk.ok,'klopt na verbeteren'); assert.strictEqual(r.l[1].p,.89); assert(/verbeterd van 9,89/.test(r.l[1].w));
});
t('Optelling klopt niet, meerdere mogelijkheden: niets raden, wel de kandidaten markeren',()=>{
  const r=P.parseReceipt('AH\nMelk 1,10\nKaas 3,30\nTOTAAL 5,00');
  assert(!r.chk.ok); assert.strictEqual(r.chk.diff,.6); assert.strictEqual(r.l.filter(l=>/misschien/.test(l.w||'')).length,2);
});
t('Aantal × prijs klopt niet met het regelbedrag: regelbedrag verbeterd',()=>{
  const r=P.parseReceipt('AANTAL OMSCHRIJVING PRIJS BEDRAG\n2 AH BANANEN 0,49 6,98\n1 KAAS 4,00\n2 SUBTOTAAL 4,98\nTOTAAL 4,98');
  assert.strictEqual(r.l[0].p,.98); assert.strictEqual(r.l[0].q,2); assert(r.chk.ok);
});
t('Totaal: bij twijfel het bedrag dat ook bij pinnen staat',()=>{
  const r=P.parseReceipt('AH\nMelk 1,19\nKaas 4,49\nTOTAAL 5,63\nPINNEN 5,68');
  assert.strictEqual(r.tot,5.68);
});
t('Geleerde namen',()=>{
  const r=P.parseReceipt(B.ah,{alias:o=>/halfvolle/i.test(o)?'Halfvolle melk':null});
  assert.strictEqual(r.l[0].n,'Halfvolle melk'); assert.strictEqual(r.l[0].o,'Ah halfvolle melk');
});
t('Inhoud per pak uit de naam: gram, ml en stuks',()=>{
  const z=t=>{const o=P.sizeFrom(t);return [o.m||0,o.u||'',o.st||0]};
  assert.deepStrictEqual(z('AH KIPFILET 500G'),[500,'g',0]); assert.deepStrictEqual(z('COCA COLA 1,5L'),[1500,'ml',0]);
  assert.deepStrictEqual(z('Heineken 6x33cl'),[1980,'ml',6]); assert.deepStrictEqual(z('AH EIEREN 10ST'),[0,'',10]);
  assert.deepStrictEqual(z('Wc-papier 8 rol'),[0,'',8]); assert.deepStrictEqual(z('Kipfilet 1kg'),[1000,'g',0]); assert.deepStrictEqual(z('Melk 1 ltr'),[1000,'ml',0]);
  assert.deepStrictEqual(z('2 x 0,89'),[0,'',0]); assert.deepStrictEqual(z('Ah jonge kaas 48+'),[0,'',0]); assert.deepStrictEqual(z('Calve pindakaas'),[0,'',0]);
  const r=P.parseReceipt(B.ah), g=n=>r.l.find(l=>l.n===n);
  assert.strictEqual(g('Ah kipfilet 500g').m,500); assert.strictEqual(g('Coca cola 1,5l').u,'ml'); assert(!('m' in g('Bospeen')),'gewogen: geen inhoud');
  assert(!('m' in g('Ah halfvolle melk'))&&!('st' in g('Ah halfvolle melk')),'onbekend blijft leeg');
  // geleerde inhoud gaat voor, ook bij een naam die niets zegt
  const r2=P.parseReceipt(B.ah,{alias:o=>/halfvolle/i.test(o)?{n:'Halfvolle melk',m:1000,u:'ml',st:0}:/kipfilet/i.test(o)?{n:'Kipfilet',m:0,u:'',st:2}:null});
  assert.deepStrictEqual([r2.l[0].n,r2.l[0].m,r2.l[0].u],['Halfvolle melk',1000,'ml']);
  const k=r2.l.find(l=>l.n==='Kipfilet'); assert.deepStrictEqual([k.m,k.st],[undefined,2]);
});
console.log('bonparse: '+n+' tests goed');
