// ---------- Aanbiedingen lezen: van herkende tekst (folder, schap-etiket, bordje) naar product, prijs en actie ----------
// Losse functies zonder scherm, zodat ze ook buiten de app te testen zijn (node tests/aanbodparse.test.js).
// Invoer: de tekst (lege regel = nieuw blok), of de woorden die de tekstherkenning teruggeeft met hun plek:
//   [{t:tekst, c:zekerheid 0-100, x0,y0,x1,y1}]. Met de plek van de woorden kan ik groot (prijs) en klein (naam, voorwaarden)
//   uit elkaar houden en meerdere aanbiedingen op één foto vinden.
// Uitvoer: {s:winkel, end:'jjjj-mm-dd', endGuess, offers:[{n, o, d, z:{m,u,st}, a:{t,n,b,f,p,k}, now, was, unit, w}], text}
//   a.t: 'prijs' (gewoon een prijs), 'nvoor' (n voor bedrag), 'plus' (b+f gratis, ook 3 halen 2 betalen), 'tweede' (2e voor p% minder),
//        'pct' (p% korting), 'eur' (k euro korting)
//   now: de actieprijs (bij 'nvoor' het bedrag voor n stuks), was: de normale prijs van één stuk (van-prijs), unit: prijs per kg/l op het etiket.
(function(root){
'use strict';
const BP=typeof module!=='undefined'&&module.exports?require('./bonparse.js'):root.BonParse;
const r2=n=>Math.round(n*100)/100;
const MONTHS={jan:1,januari:1,feb:2,februari:2,mrt:3,maart:3,mar:3,apr:4,april:4,mei:5,jun:6,juni:6,jul:7,juli:7,aug:8,augustus:8,sep:9,sept:9,september:9,okt:10,oktober:10,oct:10,nov:11,november:11,dec:12,december:12};
const DAYS={zo:0,zon:0,zondag:0,ma:1,maandag:1,di:2,dinsdag:2,wo:3,woensdag:3,do:4,donderdag:4,vr:5,vrijdag:5,za:6,zaterdag:6};
const pad=n=>String(n).padStart(2,'0');
const ymd=d=>d.getFullYear()+'-'+pad(d.getMonth()+1)+'-'+pad(d.getDate());
const day0=s=>{const [y,m,d]=String(s).split('-').map(Number);return new Date(y,m-1,d,12)};

// ---------- tekst opschonen: typische leesfouten in prijzen ----------
function clean(t){
  let s=' '+String(t||'').replace(/[‚¸]/g,',').replace(/[–—−]/g,'-').replace(/[“”"‘’`´]/g,"'").replace(/\s+/g,' ')+' ';
  s=s.replace(/€\s*/g,'€ ');
  // letters die op cijfers lijken, maar alleen als ze tussen cijfers of in een bedrag staan: 'l,99' '1,O9' '2,4g'
  s=s.replace(/(^|[\s€])([0-9OoIl|]{1,3})\s?([,.])\s?([0-9OoIlSB]{2})(?=[\s\-]|$)/g,(m,a,x,sep,y)=>/\d/.test(x+y)?a+x.replace(/[Oo]/g,'0').replace(/[Il|]/g,'1')+','+y.replace(/[Oo]/g,'0').replace(/[Il]/g,'1').replace('S','5').replace('B','8'):m);
  // '1. 99' '1 ,99'
  s=s.replace(/(\d)\s*([,.])\s+(\d{2})(?=\s|$)/g,'$1,$3').replace(/(\d)\s+([,.])(\d{2})(?=\s|$)/g,'$1,$3');
  // ',-' en '.-' als hele euro's
  s=s.replace(/(\d)\s?[,.]\s?-{1,2}(?=[\s'!]|$)/g,'$1,00');
  return s.replace(/\s+/g,' ').trim();
}
const PRICE=/(^|[^\d,.%])(\d{1,3})[,.](\d{2})(?![\d%])/g;
function pricesIn(s){ const out=[]; let m; PRICE.lastIndex=0; while((m=PRICE.exec(s))){ out.push({v:+(m[2]+'.'+m[3]),i:m.index+m[1].length,len:m[0].length-m[1].length}) } return out }
const money=s=>{const m=String(s).match(/(\d{1,3})(?:[,.](\d{2}))?/);return m?+(m[1]+'.'+(m[2]||'00')):null};

// ---------- wat staat er op een regel ----------
const RX={
  unit:/(per|\/)\s*(kilo|kg|kilogram|liter|ltr|l|100\s*g(ram)?|100\s*ml)\b|kilo ?prijs|liter ?prijs|prijs per|p\/kg|p\/l\b|eenheidsprijs/,
  date:/\b(t\/?m|tm|tot en met|tot|geldig|vanaf|week|wk)\b/,
  junk:/^(prijs|prijzen|halve prijs|bonus|aanbieding|aanbiedingen|actie|nu|deze week|op ?= ?op|alleen|extra|voordeel|prijsvoordeel|knaller|superdeal|weekknaller|topper|stunt|nieuw|bonus box|let op|scherp geprijsd|laagste prijs|vaste lage prijs|altijd laag|week\s*\d+)$/,
  store:/^(albert heijn|ah|jumbo|lidl|aldi|plus|dirk|coop|vomar|hoogvliet|dekamarkt|spar|jan linders|poiesz|picnic|ekoplaza)$/,
  cond:/\b(geldig|max(imaal)?\.?\s*\d|per klant|bij aankoop|combineren|mix\s*(&|en)\s*match|zolang de voorraad|niet in combinatie|art\.?\s*nr|alle varianten|keuze uit)\b/,
};
// de actie in een stuk tekst; geeft {a, used:[[van,tot]], van, voor}
function actionOf(s){
  const low=s.toLowerCase(), used=[]; let a=null, m;
  const take=mm=>used.push([mm.index,mm.index+mm[0].length]);
  // 3 halen, 2 betalen
  if(!a&&(m=low.match(/(\d)\s*halen\s*[,.]?\s*(\d)\s*betalen/))){ const n=+m[1],b=+m[2]; if(n>b&&b>0){a={t:'plus',b,f:n-b};take(m)} }
  // 1+1 gratis, 2+1 gratis, 2+2
  if(!a&&(m=low.match(/(?:^|[^\d,.])([1-5])\s*\+\s*([1-5])(?!\d)(\s*gratis)?/))){ a={t:'plus',b:+m[1],f:+m[2]}; take(m) }
  // 2e halve prijs, 2e gratis, 2e voor de helft, 2e 50% korting, tweede artikel 25%
  if(!a&&(m=low.match(/\b(?:2e|2de|tweede)\s*(?:stuk|product|artikel|pak|fles)?\s*(halve\s*prijs|voor\s*de\s*helft|gratis|(\d{1,2})\s*%(?:\s*korting)?)/))){
    if(/gratis/.test(m[1])) a={t:'plus',b:1,f:1}; else a={t:'tweede',p:m[2]?+m[2]:50}; take(m) }
  // 2 voor 3,00   3 voor € 5   2 stuks voor 2,50   4 voor 3 (= 4 halen, 3 betalen)
  if(!a&&(m=low.match(/(?:^|[^\d,.])(\d{1,2})\s*(?:stuks?|st\.?|pakken|pakjes|zakken|flessen|blikken|bakjes|potten|bossen|netten|dozen|x)?\s*(?:voor|vr\.?)\s*(€\s*)?(\d{1,3})(?:\s?[,.]\s?(\d{2}))?(\s*euro)?(?![\d,.%])/))){
    const n=+m[1], whole=m[4]==null, v=+(m[3]+'.'+(m[4]||'00'));
    if(n>=2&&n<=20&&v>0){
      if(whole&&!m[2]&&!m[5]&&v<n&&Number.isInteger(v)) a={t:'plus',b:v,f:n-v,amb:1};
      else a={t:'nvoor',n,p:v};
      take(m) } }
  // 25% korting
  if(!a&&(m=low.match(/(?:^|[^\d])(\d{1,2})\s*%\s*(korting|goedkoper|voordeel|off)?/))){ const p=+m[1]; if(p>=5&&p<=90){ a={t:'pct',p}; take(m) } }
  // 1 euro korting, € 0,50 korting
  if(!a&&(m=low.match(/(?:€\s*)?(\d{1,2})(?:[,.](\d{2}))?\s*(euro\s*)?korting/))){ const k=+(m[1]+'.'+(m[2]||'00')); if(k>0&&k<50){ a={t:'eur',k}; take(m) } }
  // los 'halve prijs'
  if(!a&&(m=low.match(/halve\s*prijs/))){ a={t:'pct',p:50}; take(m) }
  // van 2,99 voor 1,99 / normaal 2,99 / nu 1,99
  let van=null, voor=null;
  if((m=low.match(/\b(van|normaal|was|adviesprijs|elders|winkelprijs)\b\s*:?\s*(?:€\s*)?(\d{1,3})[,.]?\s?(\d{2})(?![\d,.])/))){ van=+(m[2]+'.'+m[3]); take(m) }
  if((m=low.match(/\b(voor|nu|actieprijs|nu voor|vandaag)\b\s*:?\s*(?:€\s*)?(\d{1,3})[,.](\d{2})(?!\d)/))&&!(a&&a.t==='nvoor')){ voor=+(m[2]+'.'+m[3]); take(m) }
  return {a,used,van,voor,opop:/op\s*=\s*op/.test(low)};
}

// ---------- de einddatum ----------
function yearFor(mo,d,today){
  const t=day0(today); let y=t.getFullYear();
  const c=new Date(y,mo-1,d,12); if(c-t<-120*864e5) y++; else if(c-t>240*864e5) y--;
  return y;
}
function endOf(text,today){
  const low=' '+String(text||'').toLowerCase().replace(/\s+/g,' ')+' ';
  const MON='(jan(?:uari)?|feb(?:ruari)?|mrt|maart|apr(?:il)?|mei|jun(?:i)?|jul(?:i)?|aug(?:ustus)?|sep(?:t(?:ember)?)?|okt(?:ober)?|nov(?:ember)?|dec(?:ember)?)\\.?';
  const valid=(y,mo,d)=>mo>=1&&mo<=12&&d>=1&&d<=31?y+'-'+pad(mo)+'-'+pad(d):'';
  // 't/m 10 december', 'tot en met zo 10-12', 'geldig t/m 10/12/2026'
  const tm='(?:t\\s*\\/\\s*m|t\\.m\\.|tm|tot en met|tot|geldig tot|einde actie|eind)';
  let m=low.match(new RegExp(tm+'\\s*(?:[a-z]{2,9}\\.?\\s+)?(\\d{1,2})\\s+'+MON));
  if(m){ const d=+m[1], mo=MONTHS[m[2]]; return valid(yearFor(mo,d,today),mo,d) }
  m=low.match(new RegExp(tm+'\\s*(?:[a-z]{2,9}\\.?\\s+)?(\\d{1,2})\\s*[-\\/.]\\s*(\\d{1,2})(?:\\s*[-\\/.]\\s*(20\\d{2}|\\d{2}))?(?!\\d)'));
  if(m){ const d=+m[1], mo=+m[2], y=m[3]?(m[3].length===2?2000+ +m[3]:+m[3]):yearFor(mo,d,today); return valid(y,mo,d) }
  // 'week 50' of 'wk 50': de zondag van die week
  m=low.match(/\b(?:week|wk)\s*(\d{1,2})\b/);
  if(m){ const w=+m[1]; if(w>=1&&w<=53){ const t=day0(today); let y=t.getFullYear(); const sun=isoSunday(y,w); if(sun-t<-120*864e5) return ymd(isoSunday(y+1,w)); return ymd(sun) } }
  // 't/m zondag'
  m=low.match(new RegExp(tm+'\\s*(zondag|maandag|dinsdag|woensdag|donderdag|vrijdag|zaterdag|zo|ma|di|wo|do|vr|za)\\b'));
  if(m){ const t=day0(today), want=DAYS[m[1]]; const d=new Date(t); d.setDate(t.getDate()+((want-t.getDay()+7)%7)); return ymd(d) }
  // een losse datumreeks '4 - 10 dec' of '4 dec - 10 dec'
  m=low.match(new RegExp('(\\d{1,2})\\s*(?:'+MON+')?\\s*-\\s*(\\d{1,2})\\s+'+MON));
  if(m){ const d=+m[3], mo=MONTHS[m[4]]; return valid(yearFor(mo,d,today),mo,d) }
  return '';
}
function isoSunday(y,w){ const j4=new Date(y,0,4,12), dow=(j4.getDay()+6)%7, mon=new Date(j4); mon.setDate(j4.getDate()-dow+(w-1)*7); const s=new Date(mon); s.setDate(mon.getDate()+6); return s }
function storeOf(text){
  const low=String(text||'').toLowerCase().replace(/\bl[i1l|]?d[l1i|]\b/g,'lidl').replace(/\bjurnbo\b/g,'jumbo');
  const s=BP?BP.storeOf(low):'';
  if(s&&!(s==='Albert Heijn'&&!/albert\s*heijn|\bah\b|bonus/.test(low))) return s;
  if(/\bbonus\b/.test(low)&&!/jumbo|plus|dirk|lidl|aldi/.test(low)) return 'Albert Heijn';
  return s||'';
}

// ---------- woorden met hun plek tot regels en blokken maken ----------
// prijs met kleine, hoge centen: '1' en '99' naast elkaar wordt 1,99
function joinCents(words){
  const out=[], skip=new Set();
  words.forEach((a,i)=>{
    if(skip.has(i)) return;
    const ma=a.t.match(/^€?(\d{1,3})[,.]?$/);
    if(ma){ const h=a.y1-a.y0;
      const j=words.findIndex((b,k)=>k!==i&&!skip.has(k)&&/^[,.]?\d{2}[,.\-]?$/.test(b.t)&&b.x0>=a.x1-h*.15&&b.x0-a.x1<=h*.6&&(b.y1-b.y0)<=h*.8&&b.y0>=a.y0-h*.25&&(b.y0+b.y1)/2<(a.y0+a.y1)/2);
      if(j>=0){ const b=words[j]; skip.add(j); out.push({...a,t:ma[1]+','+b.t.replace(/[^\d]/g,''),x1:Math.max(a.x1,b.x1),y0:Math.min(a.y0,b.y0),c:Math.min(a.c==null?99:a.c,b.c==null?99:b.c),big:1}); return } }
    out.push(a);
  });
  return out;
}
function linesOf(words){
  const ws=joinCents(words.filter(w=>w&&String(w.t||'').trim()).map(w=>({...w,t:String(w.t).trim()}))).map(w=>({...w,h:Math.max(1,w.y1-w.y0),cy:(w.y0+w.y1)/2}));
  ws.sort((a,b)=>a.x0-b.x0);
  const lines=[];
  for(const w of ws){
    let best=null, bd=1e9;
    for(const L of lines){
      const hh=Math.min(w.h,L.h), ratio=w.h/L.h;
      if(Math.abs(w.cy-L.lcy)>hh*.5||ratio<.55||ratio>1.8) continue;
      const gap=w.x0-L.x1; if(gap>Math.max(w.h,L.h)*1.6||gap<-hh) continue;
      if(gap<bd){bd=gap;best=L}
    }
    if(best){ best.w.push(w); best.x1=Math.max(best.x1,w.x1); best.y0=Math.min(best.y0,w.y0); best.y1=Math.max(best.y1,w.y1); const hs=best.w.map(x=>x.h).sort((a,b)=>a-b); best.h=hs[hs.length>>1]; best.cy=best.w.reduce((a,x)=>a+x.cy,0)/best.w.length; best.lcy=w.cy }
    else lines.push({w:[w],x0:w.x0,x1:w.x1,y0:w.y0,y1:w.y1,h:w.h,cy:w.cy,lcy:w.cy});
  }
  return lines.map(L=>({t:L.w.map(x=>x.t).join(' '),x0:L.x0,x1:L.x1,y0:L.y0,y1:L.y1,h:L.h,cy:(L.y0+L.y1)/2,c:Math.min(...L.w.map(x=>x.c==null?99:x.c))}));
}
function blocksOf(lines){
  const n=lines.length, par=lines.map((_,i)=>i), f=i=>par[i]===i?i:(par[i]=f(par[i]));
  for(let i=0;i<n;i++) for(let j=i+1;j<n;j++){
    const a=lines[i], b=lines[j], H=Math.max(a.h,b.h), hm=Math.min(a.h,b.h);
    const ov=Math.min(a.x1,b.x1)-Math.max(a.x0,b.x0), vg=Math.max(a.y0,b.y0)-Math.min(a.y1,b.y1);
    if(ov>-hm*.5&&vg<H*.75&&vg<hm*1.6) par[f(i)]=f(j);
  }
  const m=new Map(); lines.forEach((l,i)=>{const r=f(i); if(!m.has(r)) m.set(r,[]); m.get(r).push(l)});
  return [...m.values()].map(ls=>{ ls.sort((a,b)=>a.cy-b.cy||a.x0-b.x0); return mkBlock(ls) });
}
function mkBlock(ls){
  return {lines:ls,x0:Math.min(...ls.map(l=>l.x0)),x1:Math.max(...ls.map(l=>l.x1)),y0:Math.min(...ls.map(l=>l.y0)),y1:Math.max(...ls.map(l=>l.y1))};
}

// ---------- een blok bekijken: prijzen, actie, naam ----------
const SIZE_RX=/\b\d+(?:[.,]\d+)?\s*(kg|kilo|gram|gr|g|liter|ltr|l|ml|cl|stuks|st)\b\.?/gi;
const letters=s=>(s.match(/[a-zà-ÿ]/gi)||[]).length;
function lineKind(l){
  const s=clean(l.t), low=s.toLowerCase();
  const ac=actionOf(s), ps=pricesIn(s);
  if(RX.unit.test(low)&&ps.length) return {k:'unit',s,ps};
  const dateOnly=RX.date.test(low)&&/\d/.test(low)&&!ps.length&&!ac.a;
  if(dateOnly) return {k:'date',s};
  if(RX.cond.test(low)&&!ac.a&&!ps.length) return {k:'cond',s};
  return {k:'x',s,ps,ac};
}
function nameFrom(s,cap){
  let t=' '+s+' ';
  const ac=actionOf(t); ac.used.sort((a,b)=>b[0]-a[0]).forEach(([a,b])=>t=t.slice(0,a)+' '+t.slice(b));
  t=t.replace(PRICE,'$1 ').replace(/€\s*\d*/g,' ').replace(/\b\d{1,2}\s*%/g,' ')
    .replace(/\b(bonus|aanbieding|actie|nu|alleen|deze week|op\s*=\s*op|korting|gratis|halve prijs|halve|helft|2e|2de|tweede|halen|betalen|voor|van|normaal|per stuk|stuksprijs|elders|extra|voordeel|prijsvoordeel|knaller|nieuw|week\s*\d+|wk\s*\d+)\b/gi,' ')
    .replace(/[|_*#~=<>"\\\[\]{}!]+/g,' ').replace(/\s+/g,' ').trim();
  t=t.replace(/^[^a-z0-9à-ÿ]+/i,'').replace(/[\s,.:;\-+&]+$/,'');
  if(t&&t===t.toUpperCase()&&letters(t)>3) t=t.toLowerCase();
  return cap===false?t:t.charAt(0).toUpperCase()+t.slice(1);
}
function readBlock(b){
  const info={names:[],ps:[],unit:[],dates:[],conds:[],acts:[],raw:[],van:null,voor:null,opop:false,text:''};
  const all=[];
  b.lines.forEach(l=>{
    const k=lineKind(l); all.push(k.s);
    if(k.k==='unit'){ info.unit.push(...k.ps.map(p=>({v:p.v,per:/liter|ltr|\bl\b|ml/.test(k.s.toLowerCase())?'l':/100/.test(k.s)?'100':'kg'}))); return }
    if(k.k==='date'){ info.dates.push(k.s); return }
    if(k.k==='cond'){ info.conds.push(k.s); return }
    const ac=k.ac; if(ac.opop) info.opop=true; info.raw.push(k.s);
    if(ac.a) info.acts.push({a:ac.a,h:l.h});
    if(ac.van!=null) info.van=ac.van; if(ac.voor!=null) info.voor=ac.voor;
    // prijzen die niet al in de actie of bij van/voor zitten
    const free=k.ps.filter(p=>!ac.used.some(([x,y])=>p.i>=x-1&&p.i<y));
    free.forEach(p=>info.ps.push({v:p.v,h:l.h,big:l.h}));
    // los getal van drie cijfers in een grote letter: de komma is weggevallen ('199' = 1,99)
    if(!k.ps.length&&!ac.a){ const m=k.s.match(/^€?\s*(\d)(\d{2})\s*[,.\-]?$/); if(m) info.ps.push({v:+(m[1]+'.'+m[2]),h:l.h,loose:1}) }
    const name=nameFrom(k.s,false), bare=name.replace(SIZE_RX,' ').replace(/\b(alle soorten|alle smaken|per stuk|per pak)\b/gi,' ');
    if(letters(bare)>=3&&!RX.junk.test(name.toLowerCase())&&!RX.store.test(name.toLowerCase())){ info.names.push({t:name,h:l.h,raw:k.s}); const nb=info.nb; info.nb=nb?{x0:Math.min(nb.x0,l.x0),y0:Math.min(nb.y0,l.y0),x1:Math.max(nb.x1,l.x1),y1:Math.max(nb.y1,l.y1)}:{x0:l.x0,y0:l.y0,x1:l.x1,y1:l.y1} }
  });
  // actie over twee regels: '2 VOOR' en daaronder '3,00'
  if(!info.acts.length){ const joined=all.join(' '), ac=actionOf(joined); if(ac.a){ info.acts.push({a:ac.a,h:Math.max(...b.lines.map(l=>l.h))});
    if(ac.a.t==='nvoor'){ const v=ac.a.p; const i=info.ps.findIndex(p=>Math.abs(p.v-v)<.001); if(i>=0) info.ps.splice(i,1) } } }
  if(!info.acts.length&&all.some(x=>/(^|\s)\d{1,2}\s*(stuks?|pakken|x)?\s*voor\s*$|halen|betalen|\b(2e|tweede)\b|\+\s*\d|gratis|halve/i.test(x))) info.part=1;
  info.text=all.join('\n');
  return info;
}
const hasPrice=i=>i.ps.length||i.acts.length||i.van!=null||i.voor!=null||i.part;

// ---------- van een groep blokken één aanbieding maken ----------
function offerOf(infos,geo){
  const I={names:[],ps:[],unit:[],conds:[],acts:[],raw:[],van:null,voor:null,opop:false,text:[]};
  infos.forEach(i=>{ I.names.push(...i.names); I.ps.push(...i.ps); I.unit.push(...i.unit); I.conds.push(...i.conds); I.acts.push(...i.acts); I.raw.push(...i.raw);
    if(i.van!=null) I.van=i.van; if(i.voor!=null) I.voor=i.voor; if(i.opop) I.opop=true; I.text.push(i.text) });
  const o={n:'',o:'',d:'',z:{},a:{t:'prijs'},now:null,was:null,w:''};
  // de naam: de grootste regels, in leesvolgorde
  if(I.names.length){
    const mh=Math.max(...I.names.map(x=>x.h)), main=I.names.filter(x=>x.h>=mh*.72), rest=I.names.filter(x=>x.h<mh*.72);
    const pick=geo?main.slice(0,3):I.names.slice(0,1), other=geo?[...main.slice(3),...rest]:I.names.slice(1);
    o.n=pick.map(x=>x.t).join(' ').replace(/\s+/g,' ').trim(); o.o=pick.map(x=>x.raw).join(' ');
    o.d=other.map(x=>x.t).join(' · ');
  }
  // inhoud: uit de naam en de kleine letters
  const zt=[o.n,o.d,...I.raw.filter(x=>!pricesIn(x).length&&!actionOf(x).a),...I.conds].join(' ').replace(/(\d+)\s*(?:stuks?|pakken|flessen|zakken|blikken)?\s*(?:à|a|van)\s*(\d)/gi,'$2');
  const z=BP?BP.sizeFrom(zt):{}; if(z.m>0||z.st>0) o.z=z;
  o.n=o.n.replace(SIZE_RX,' ').replace(/\s+/g,' ').replace(/[\s,.\-]+$/,'').trim();
  if(o.n&&/^[a-zà-ÿ]/.test(o.n)) o.n=o.n.charAt(0).toUpperCase()+o.n.slice(1);
  // actie verdeeld over blokken ('2 VOOR' en los daarvan '3,00')
  if(!I.acts.length&&infos.length>1){ const ls=infos.flatMap(i=>i.b.lines).sort((a,b)=>a.y0-b.y0||a.x0-b.x0), ac=actionOf(ls.map(l=>clean(l.t)).join(' '));
    if(ac.a){ I.acts.push({a:ac.a,h:1}); if(ac.a.t==='nvoor'){ const k=I.ps.findIndex(p=>Math.abs(p.v-ac.a.p)<.001); if(k>=0) I.ps.splice(k,1) } } }
  // de actie: de grootste
  const act=I.acts.sort((a,b)=>b.h-a.h)[0];
  if(act) o.a={...act.a}; delete o.a.amb; if(act&&act.a.amb) o.w='staat er “'+(act.a.b+act.a.f)+' voor '+act.a.b+'” (halen/betalen) of '+(act.a.b+act.a.f)+' voor € '+act.a.b+'?';
  // de prijzen: groot is de actieprijs, een hogere (kleinere letter) de van-prijs
  const ps=I.ps.slice().sort((a,b)=>b.h-a.h||a.v-b.v);
  let was=I.van, now=I.voor;
  if(o.a.t==='nvoor'){ now=o.a.p; if(was==null){ const hi=ps.find(p=>p.v>o.a.p/o.a.n*1.02); if(hi) was=hi.v } }
  else if(o.a.t==='plus'||o.a.t==='tweede'){
    // bij 1+1 en 2e halve prijs staat er de gewone prijs van één stuk
    if(was==null) was=now!=null?now:(ps.length?ps[0].v:null); now=null;
  } else {
    if(now==null&&ps.length) now=ps[0].v;
    if(was==null){ const hi=ps.filter(p=>p.v>now+.004).sort((a,b)=>a.h-b.h||b.v-a.v)[0]; if(hi) was=hi.v }
    if(o.a.t==='pct'&&now!=null&&was==null&&I.van==null){ was=r2(now/(1-o.a.p/100)); o.w=o.w||'van-prijs uitgerekend uit '+o.a.p+'% korting: controleer'; o.wasCalc=1 }
    if(o.a.t==='eur'&&now!=null&&was==null){ was=r2(now+o.a.k) }
    if(o.a.t==='prijs'&&now!=null&&was!=null&&was<now){ const x=was; was=now; now=x }
  }
  o.now=now; o.was=was;
  if(I.unit.length) o.unit=I.unit[0];
  if(I.opop) o.opop=1;
  if(ps.some(p=>p.loose)&&(o.now===ps.find(p=>p.loose).v||o.was===ps.find(p=>p.loose).v)) o.w=(o.w?o.w+', ':'')+'komma niet gelezen';
  if(!o.n) o.w=(o.w?o.w+', ':'')+'naam niet gelezen';
  if(o.now==null&&o.was==null&&o.a.t!=='pct') o.w=(o.w?o.w+', ':'')+'prijs niet gelezen';
  o.text=I.text.join('\n');
  return o;
}

// ---------- wat je echt betaalt per stuk, en hoeveel je ervoor moet kopen ----------
// geeft {each: prijs per stuk met de actie, need: zoveel stuks moet je kopen, save: korting per stuk tegenover base}
function effective(o,base){
  const a=o.a||{t:'prijs'}, w=o.was>0?o.was:base>0?base:null;
  let each=null, need=1;
  if(a.t==='nvoor'&&a.n>0&&a.p>0){ each=a.p/a.n; need=a.n }
  else if(a.t==='plus'&&a.b>0){ need=a.b+(a.f||0); if(w) each=w*a.b/need }
  else if(a.t==='tweede'){ need=2; if(w) each=w*(2-(a.p||50)/100)/2 }
  else if(a.t==='pct'){ if(o.now>0) each=o.now; else if(w) each=w*(1-(a.p||0)/100) }
  else if(a.t==='eur'){ if(o.now>0) each=o.now; else if(w) each=Math.max(0,w-(a.k||0)) }
  else if(o.now>0) each=o.now;
  if(each!=null) each=Math.round(each*1000)/1000;
  const ref=w;
  return {each,need,ref,save:ref&&each!=null?r2(ref-each):null,pct:ref&&each!=null&&ref>0?Math.round((ref-each)/ref*100):null};
}
// korte omschrijving van de actie
function actionText(o){
  const a=o.a||{}, eur=v=>'€ '+Number(v).toFixed(2).replace('.',',');
  // online aanbiedingen hebben de actie al in woorden (zoals de winkel hem noemt)
  if(o.lab) return /€|\d,\d\d/.test(o.lab)||!(o.now>0)?o.lab:o.lab+' · '+eur(o.now);
  if(a.t==='nvoor') return a.n+' voor '+eur(a.p);
  if(a.t==='plus') return a.b+'+'+a.f+' gratis';
  if(a.t==='tweede') return a.p===50?'2e halve prijs':a.p===100?'2e gratis':'2e '+a.p+'% korting';
  if(a.t==='pct') return a.p+'% korting'+(o.now>0?' · '+eur(o.now):'');
  if(a.t==='eur') return eur(a.k)+' korting'+(o.now>0?' · '+eur(o.now):'');
  return o.now>0?eur(o.now)+(o.was>0?' (was '+eur(o.was)+')':''):'';
}

// ---------- alles samen ----------
function parseOffers(input,opts){
  opts=opts||{}; const today=opts.today||ymd(new Date());
  let blocks;
  if(Array.isArray(input)&&input.length&&input[0]&&input[0].x0!=null) blocks=blocksOf(linesOf(input));
  else {
    const txt=String(Array.isArray(input)?input.map(x=>x&&x.t!=null?x.t:x).join('\n'):input||'').replace(/\r/g,'');
    blocks=txt.split(/\n\s*\n/).map((p,bi)=>p.split('\n').filter(x=>x.trim())).filter(x=>x.length)
      .map((ls,bi)=>mkBlock(ls.map((t,li)=>({t,x0:0,x1:100,y0:bi*1000+li*10,y1:bi*1000+li*10+8,h:8,cy:bi*1000+li*10+4,c:null}))));
    blocks.forEach(b=>b.text=1);
  }
  const fullText=blocks.map(b=>b.lines.map(l=>l.t).join('\n')).join('\n\n');
  const infos=blocks.map(b=>({b,...readBlock(b)}));
  // blokken met alleen een naam koppelen aan het dichtstbijzijnde blok met alleen een prijs (en andersom)
  const geo=!blocks.some(b=>b.text);
  const dist=(a,b)=>{ const dx=Math.max(0,Math.max(a.x0,b.x0)-Math.min(a.x1,b.x1)), dy=Math.max(0,Math.max(a.y0,b.y0)-Math.min(a.y1,b.y1)); return Math.hypot(dx,dy) };
  const lh=i=>Math.max(...i.b.lines.map(l=>l.h)), allH=blocks.flatMap(b=>b.lines.map(l=>l.h)).sort((a,b)=>a-b), medH=allH[allH.length>>1]||10;
  const N=infos.filter(i=>i.names.length&&!hasPrice(i)), P=infos.filter(i=>(hasPrice(i)||i.unit.length)&&!i.names.length), B=infos.filter(i=>i.names.length&&hasPrice(i));
  const groups=new Map(); B.forEach(i=>groups.set(i,[i]));
  if(geo){
    // elk prijsblok bij de dichtstbijzijnde naam (een naam zonder prijs, of een blok dat al beide heeft als er niets dichterbij is)
    const owners=[...N,...B];
    P.forEach(p=>{ let best=null, bd=1e9; owners.forEach(n=>{ const nb=n.nb||n.b, d=dist(p.b,nb)/Math.max(lh(p),medH)+(B.includes(n)?1.2:0)
        // de naam staat meestal boven of links van de prijs: een naam rechts ervan of eronder is minder waarschijnlijk
        +(nb.x0>p.b.x1?2.5:0)+(nb.y0>p.b.y1?2:0); if(d<bd){bd=d;best=n} });
      if(best&&bd<12){ if(!groups.has(best)) groups.set(best,[best]); groups.get(best).push(p) } else groups.set(p,[p]) });
  } else {
    // tekst: een naam en direct daarna een prijs horen bij elkaar
    let last=null;
    infos.forEach(i=>{ if(N.includes(i)){ last=i; return }
      if(P.includes(i)){ if(last&&!groups.has(last)) groups.set(last,[last,i]); else if(last&&groups.get(last).length<4&&!groups.get(last).some(x=>B.includes(x))) groups.get(last).push(i); else groups.set(i,[i]); return }
      if(B.includes(i)) last=null });
  }
  const withPos=[...groups.values()].map(g=>({o:offerOf(g,geo),y:Math.min(...g.map(x=>x.b.y0)),x:Math.min(...g.map(x=>x.b.x0)),h:Math.max(...g.map(x=>x.b.y1))-Math.min(...g.map(x=>x.b.y0))}))
    .filter(({o})=>o.now!=null||o.was!=null||o.a.t!=='prijs');
  // volgorde: zoals je leest (boven naar beneden, links naar rechts; naast elkaar als ze op dezelfde hoogte beginnen)
  withPos.sort((a,b)=>Math.abs(a.y-b.y)<Math.min(a.h,b.h)*.5?a.x-b.x:a.y-b.y);
  const end=endOf(fullText,today);
  return {s:storeOf(fullText)||opts.store||'',end,endGuess:!end,offers:withPos.map(x=>x.o),text:fullText};
}

const api={parseOffers,effective,actionText,endOf,clean,pricesIn,actionOf,linesOf,blocksOf,storeOf,money};
if(typeof module!=='undefined'&&module.exports) module.exports=api; else root.AanbodParse=api;
})(typeof self!=='undefined'?self:this);
