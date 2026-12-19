// ---------- Kassabonnen: bon scannen, verbeteren, prijzen per product bijhouden en aanbiedingen checken ----------
// De bon wordt op de telefoon gelezen (zelfde Nederlandse tekstherkenning als bij recepten inscannen) en daarna kun je alles verbeteren.
// Bonnen en prijzen staan in cal.bonnen en worden gedeeld met je huishouden (samen.js); de foto van de bon blijft op je telefoon. Ter vergelijking haalt de app gratis open prijsdata op:
//  - Open Prices (Open Food Facts): prijzen van precies hetzelfde product, op streepjescode;
//  - Checkjebon: de huidige prijzen van vrijwel alle Nederlandse supermarkten, op naam (één bestand, alleen als je daarom vraagt).
// Gebruikt app.js ($, esc, norm, ic, toast, load, save, dkey, rid), nav.js (openPage, pageHead, showTab),
// recipes.js (openViewer), bonparse.js (BonParse: de bon ontleden en controleren), bonscan.js (bonScan: foto rechtzetten en lezen)
// en fotos.js (imgPut, imgDB, IMG).
(function(){
const STORES=[['Albert Heijn',/albert\s*heijn|\bah\b|ah\.nl/],['Jumbo',/jumbo/],['Lidl',/\blidl\b/],['Aldi',/\baldi\b/],['Plus',/\bplus\b/],['Dirk',/\bdirk\b/],
  ['Coop',/\bcoop\b/],['Vomar',/vomar/],['Hoogvliet',/hoogvliet/],['DekaMarkt',/deka\s*markt/],['Spar',/\bspar\b/],['Jan Linders',/jan\s*linders/],['Poiesz',/poiesz/],['Picnic',/picnic/],['Ekoplaza',/ekoplaza/]];
const CJ_URL='https://raw.githubusercontent.com/supermarkt/checkjebon/main/data/supermarkets.json', CJ_CACHE='cal-prijzen';
const CJ_NAMES={ah:'Albert Heijn',jumbo:'Jumbo',lidl:'Lidl',aldi:'Aldi',plus:'Plus',dirk:'Dirk',coop:'Coop',vomar:'Vomar',hoogvliet:'Hoogvliet',dekamarkt:'DekaMarkt',deka:'DekaMarkt',spar:'Spar',jan:'Jan Linders',janlinders:'Jan Linders',poiesz:'Poiesz',picnic:'Picnic',ekoplaza:'Ekoplaza'};
const OP_URL='https://prices.openfoodfacts.org/api/v1/prices';
let bonnen=load('cal.bonnen',[]);      // {id,s:winkel,d:'jjjj-mm-dd',tot:bedrag op de bon,img,t,l:[{n:naam,o:gelezen tekst,q:aantal,p:regelprijs,k:korting,e:'kg'|'',m:inhoud pak,u:'g'|'ml',st:stuks per pak}]}
let alias=load('cal.bonalias',{});     // gelezen tekst (genormaliseerd) -> jouw naam, of {n:naam,m,u,st} met de inhoud die je invulde
let view='prod', cj=null, cjBusy=null;
const saveBon=()=>{try{save('cal.bonnen',bonnen);save('cal.bonalias',alias)}catch(e){toast('Opslaan lukt niet: de opslag van je telefoon is vol.')} sharePush('bonnen'); sharePush('bonalias')};
const r2=n=>Math.round(n*100)/100;
const money=v=>{const n=parseFloat(String(v==null?'':v).replace(/\s/g,'').replace(',','.'));return isNaN(n)?null:n};
const fm=n=>n==null||isNaN(n)?'':Number(n).toFixed(2).replace('.',',');
const eur=n=>n==null||isNaN(n)?'–':'€\u00a0'+fm(n);
const qtx=n=>String(+(+n).toFixed(3)).replace('.',',');
const dShort=d=>{try{return new Date(d+'T12:00').toLocaleDateString('nl-NL',{weekday:'short',day:'numeric',month:'short'})}catch(e){return d||''}};
const median=a=>{if(!a.length)return null;const s=[...a].sort((x,y)=>x-y),m=s.length>>1;return s.length%2?s[m]:(s[m-1]+s[m])/2};
const lineSum=l=>r2((l.p||0)-(l.k||0));
const bonSum=b=>r2(b.l.reduce((a,l)=>a+lineSum(l),0));
const pk=n=>norm(n||'');

// ---------- inhoud van een pak (gram, ml, stuks) en de prijs per kilo, liter of stuk ----------
const hasSize=l=>l&&(l.m>0&&!!l.u||l.st>0);
// een pak als eenheid: {per:'kg'|'l'|'st', n: hoeveel kilo, liter of stuks er in één pak zit}
function packUnit(z){
  if(!z) return null;
  if(z.m>0&&(z.u==='g'||z.u==='ml')) return {per:z.u==='g'?'kg':'l',n:z.m/1000};
  if(z.st>0) return {per:'st',n:z.st};
  return null;
}
// hoeveel eenheden er in een bonregel zitten (gewogen: de kilo's)
function lineUnit(l){
  const q=l.q>0?l.q:1;
  if(l.e==='kg') return {per:'kg',n:q};
  const u=packUnit(l); return u?{per:u.per,n:u.n*q}:null;
}
const PER={kg:'kg',l:'liter',st:'stuk'};
const perTxt=(v,per)=>v>0&&per?eur(v)+' per '+PER[per]:'';
const num=n=>String(+(+n).toFixed(3)).replace('.',',');
function sizeText(z){
  if(!z) return '';
  const a=z.m>0&&z.u?(z.m>=1000&&z.m%10===0?num(z.m/1000)+(z.u==='g'?' kg':' l'):num(z.m)+' '+z.u):'';
  if(z.st>0&&a){ const per=z.m/z.st; return z.st+' x '+(z.u==='ml'&&per>=1000?num(per/1000)+' l':num(Math.round(per*10)/10)+' '+z.u) }
  return a||(z.st>0?z.st+' st':'');
}
const sizeParse=t=>{ const z=BonParse.sizeFrom(t); return hasSize(z)?z:null };
// geleerd bij deze gelezen tekst: naam en inhoud
function learn(l){
  if(!l.o) return; const k=pk(l.o);
  if(hasSize(l)) alias[k]={n:l.n,m:l.m>0?l.m:0,u:l.m>0?l.u:'',st:l.st>0?l.st:0};
  else if(k!==pk(l.n)) alias[k]=l.n;
  else if(alias[k]&&typeof alias[k]==='object') delete alias[k];
}
// de inhoud die je eerder bij dit product invulde (laatste bon eerst)
function sizeFor(name){
  const k=pk(name); if(!k) return null;
  const o=observations().find(x=>x.k===k&&hasSize(x)); return o?{m:o.m,u:o.u,st:o.st}:null;
}

// ---------- de tekst van een kassabon omzetten in winkel, datum, regels en totaal: zie bonparse.js ----------
const aliasOf=o=>alias[pk(o)];
// de algemene naam die je zelf gaf aan een schrijfwijze (van een bon, scan of typen), of null
const generalName=t=>{ const a=alias[pk(t)]; return a?(typeof a==='string'?a:a.n):null };
// alle schrijfwijzen die bij dit product horen (wat er op bonnen en etiketten stond)
function spellings(p){
  const out=new Map(), add=t=>{ t=String(t||'').trim(); if(t&&pk(t)!==p.k&&!out.has(pk(t))) out.set(pk(t),t) };
  bonnen.forEach(b=>b.l.forEach(l=>{ if(pk(l.n)===p.k) add(l.o) }));
  Object.keys(alias).forEach(a=>{ const v=alias[a]; if(pk(typeof v==='string'?v:v&&v.n)===p.k&&!out.has(a)) add(/[A-Z]/.test(a)?a:a.charAt(0).toUpperCase()+a.slice(1)) });
  return [...out.values()];
}
function parseReceipt(input){ return BonParse.parseReceipt(input,{alias:aliasOf}) }

// ---------- prijzen per product, uit je eigen bonnen ----------
function observations(){
  const out=[];
  bonnen.forEach(b=>b.l.forEach(l=>{ if(!l.n||!(l.p>0)) return; const q=l.q>0?l.q:1;
    const u=lineUnit(l);
    out.push({k:pk(l.n),n:l.n,s:b.s,d:b.d,r:r2(l.p/q),paid:r2(lineSum(l)/q),off:(l.k||0)>0,e:l.e||'',bid:b.id,
      m:l.m||0,u:l.u||'',st:l.st||0,per:u?u.per:'',ur:u?l.p/u.n:null,upaid:u?lineSum(l)/u.n:null}) }));
  return out.sort((a,b)=>(b.d||'').localeCompare(a.d||''));
}
function products(){
  const m=new Map(); observations().forEach(o=>{ if(!m.has(o.k)) m.set(o.k,{k:o.k,n:o.n,obs:[]}); m.get(o.k).obs.push(o) });
  return [...m.values()].sort((a,b)=>(b.obs[0].d||'').localeCompare(a.obs[0].d||'')||a.n.localeCompare(b.n));
}
// ---------- voedingswaarde bij je producten: uit de supermarkt-scan, zelf ingevuld, of een schatting ----------
// cal.prodnut: naam (genormaliseerd) -> {n:naam,code,brand,qty,v:{kcal,fat,sat,carb,sug,fib,prot,salt} per 100 g of ml,serving,own,t}
// Een product dat je scant maar nog niet kocht, staat ook in Producten. Eén streepjescode hoort bij één product (geen dubbelen).
let nut=load('cal.prodnut',{});
const NROWS=[['kcal','Energie','kcal'],['fat','Vet','g'],['sat','waarvan verzadigd','g',1],['carb','Koolhydraten','g'],['sug','waarvan suikers','g',1],['fib','Vezels','g'],['prot','Eiwit','g'],['salt','Zout','g']];
const saveNut=()=>{try{save('cal.prodnut',nut)}catch(e){toast('Opslaan lukt niet: de opslag van je telefoon is vol.')} sharePush('prodnut')};
// ---------- delen met het huishouden (samen.js): Producten, bonnen en geleerde namen zijn van iedereen ----------
// De foto van een bon blijft op de telefoon die hem scande; de regels, prijzen en voedingswaarden gaan mee.
// Eén streepjescode = één product, ook als twee mensen hem scannen: bij het samenvoegen telt de code.
function redrawShared(){ try{ if(location.hash==='#bonnen'&&$('bnview')&&!leaveGuard&&!typing()) drawMain({keep:true}) }catch(e){} }
shareMap('prodnut',()=>nut,m=>{ nut=m; try{save('cal.prodnut',m)}catch(e){} redrawShared() },
  {key:i=>i.v&&i.v.code?'c:'+i.v.code:i.id, newer:(a,b)=>((a.v&&a.v.t)||0)>((b.v&&b.v.t)||0)});
shareMap('bonalias',()=>alias,m=>{ alias=m; try{save('cal.bonalias',m)}catch(e){} });
window.SHARED.bonnen={local:['img'], key:b=>[b.s,b.d,b.tot,(b.l||[]).length].join('|'), get:()=>bonnen,
  set:items=>{ const had=new Map(bonnen.map(b=>[b.id,b]));
    const nb=items.map(i=>{ const o=had.get(i.id); return o&&o.img?{...i,img:o.img}:i });
    if(canon(nb)===canon(bonnen)) return; bonnen=nb; try{save('cal.bonnen',bonnen)}catch(e){} redrawShared() }};
const nv=v=>v==null||v===''||isNaN(v)?null:+v;
const fmtN=(v,u)=>v==null?'–':(u==='kcal'?String(Math.round(v)):(v<1&&v>0?String(Math.round(v*100)/100):v<10?String(Math.round(v*10)/10):String(Math.round(v))).replace('.',',')+' '+u);
const scanName=p=>[p.brand,p.name].filter(Boolean).join(' ')||'Product '+p.code;
// dezelfde woorden (winkelmerk en inhoud tellen niet): 'AH Halfvolle melk' = 'Halfvolle melk'
const sameName=(a,b)=>score(a,b)===1&&score(b,a)===1;
// alle producten in de lijst Producten: van je bonnen, plus wat je alleen scande
function listProducts(){
  const ps=products(), have=new Set(ps.map(p=>p.k));
  const extra=Object.entries(nut).filter(([k])=>!have.has(k)).map(([k,x])=>({k,n:x.n,obs:[]})).sort((a,b)=>(nut[b.k].t||0)-(nut[a.k].t||0));
  return [...ps,...extra];
}
// de ingebouwde lijst, maar alleen als de hele naam erdoor verklaard wordt ('kattenvoer met kip' is geen kip)
function builtIn(name){
  if(typeof findFood!=='function') return null;
  const n=norm(name), hit=findFood(n); if(!hit||!hit.food[0]||hit.food[5]==='eigen') return null;
  const re=new RegExp('(^| )'+hit.alias.replace(/[.*+?^${}()|[\]\\]/g,'\\$&')+'(s|en|men|n|je|jes|tjes|etjes)?( |$)');
  if(toks(n.replace(re,' ')).length) return null;
  const f=hit.food, m=f.m100;
  return {v:{kcal:f[1],prot:m?m[0]:null,carb:m?m[1]:null,fat:m?m[2]:null},src:'Schatting uit de ingebouwde lijst',est:true};
}
// wat bekend is over een product: eerst wat je bewaarde, dan een gescand product met dezelfde naam, dan de ingebouwde lijst
function nutOf(name){
  const k=pk(name); if(!k) return null;
  if(nut[k]) return {...nut[k],src:nut[k].own?'Zelf ingevuld of van het etiket':'Gescand, bron: Open Food Facts',saved:true};
  const db=window.markt?markt._db():{};
  for(const p of Object.values(db)) if(p&&p.v&&p.v.kcal!=null&&sameName(name,scanName(p))) return {code:p.code,v:p.v,serving:p.serving,src:'Gescand: '+scanName(p)};
  const cs=typeof codes!=='undefined'?codes:{};
  for(const c of Object.values(cs)) if(c&&c.name&&c.kcal100!=null&&sameName(name,c.name)) return {v:{kcal:c.kcal100,prot:nv(c.p100),carb:nv(c.c100),fat:nv(c.f100)},src:'Gescand: '+c.name};
  return builtIn(name);
}
// onder welke naam een gescand product in Producten komt: een product van je bonnen met dezelfde woorden, anders merk + naam
function nutName(p){
  const own=Object.values(nut).find(x=>p.code&&x.code===p.code); if(own) return own.n;
  const sn=scanName(p), g=generalName(sn)||generalName(p.name); if(g) return g;
  const hit=products().find(x=>sameName(x.n,sn)); return hit?hit.n:sn;
}
const nutKeyOfCode=code=>code?Object.keys(nut).find(k=>nut[k].code===code):null;
// gescand product bewaren in Producten (zelfde code onder een andere naam: verhuist)
function nutAdd(name,p){
  name=String(name||'').trim()||scanName(p); const k=pk(name); if(!k||!p||!p.v||p.v.kcal==null) return null;
  const old=nutKeyOfCode(p.code); if(old&&old!==k) delete nut[old];
  const v={}; NROWS.forEach(([x])=>v[x]=nv(p.v[x]));
  nut[k]={n:name,code:p.code||'',brand:p.brand||'',qty:p.qty||'',v,serving:nv(p.serving),own:!!p.own,t:Date.now()}; saveNut(); return nut[k];
}
// alle gescande producten met voedingswaarde in één keer; wat er al staat blijft staan
function nutAddAll(list){
  let n=0; (list||[]).forEach(p=>{ if(!p||!p.v||p.v.kcal==null||nutKeyOfCode(p.code)) return; const name=nutName(p); if(nut[pk(name)]) return; nutAdd(name,p); n++ });
  return n;
}
// een gescand product is aangepast: de waarden in Producten mee aanpassen
function nutSync(p){ const k=nutKeyOfCode(p&&p.code); if(k) nutAdd(nut[k].n,p) }
const nutLinked=code=>{const k=nutKeyOfCode(code); return k?nut[k]:null};
// woorden die bij het vergelijken van namen niets zeggen
const STOP=new Set(['ah','jumbo','lidl','aldi','plus','dirk','coop','de','het','een','en','met','van','per','stuk','stuks','st','g','gr','gram','kg','ml','l','cl','liter','x','pak','zak','fles','blik','pot','bak','doos','bio','biologisch','huismerk']);
const toks=s=>norm(s||'').replace(/[,.;+]/g,' ').split(' ').filter(w=>w.length>1&&!STOP.has(w)&&!/^\d+$/.test(w));
// hoeveel van de woorden uit de vraag terugkomen in de naam (ook afgekort, zoals 'halfv' voor 'halfvolle')
function score(q,name){
  const a=toks(q), b=toks(name); if(!a.length||!b.length) return 0;
  const hit=w=>b.some(x=>x===w||(w.length>=3&&x.startsWith(w))||(x.length>=3&&w.startsWith(x))||(w.length>=5&&x.includes(w)));
  return a.filter(hit).length/a.length;
}
// inhoud uit een tekst als '750 g' of '6 x 0,33 l', omgerekend naar gram of ml
function sizeOf(s){
  s=String(s||'').toLowerCase().replace(',','.');
  let m=s.match(/(\d+)\s*[x×]\s*(\d+(?:\.\d+)?)\s*(kg|g|gr|gram|l|liter|ml|cl)\b/), n=1;
  if(m){n=+m[1];m=[m[0],m[2],m[3]]} else m=s.match(/(\d+(?:\.\d+)?)\s*(kg|g|gr|gram|l|liter|ml|cl)\b/);
  if(!m) return null; const f={kg:1000,g:1,gr:1,gram:1,l:1000,liter:1000,ml:1,cl:10}[m[2]];
  return {v:Math.round(n*+m[1]*f),u:/l|cl|ml/.test(m[2])?'ml':'g'};
}
const sameSize=(a,b)=>a&&b&&a.u===b.u&&Math.abs(a.v-b.v)<=Math.max(2,a.v*.03);

// ---------- gekochte producten per supermarkt: prijs per kilo, liter of stuk ----------
// Producten worden samengevoegd op hun woorden zonder winkelmerk en inhoud ('AH Halfvolle melk' en 'Jumbo halfvolle melk 1 l' horen bij elkaar).
// Alleen precies dezelfde woorden: 'kip' en 'kip met rijst' blijven apart (geen samengestelde producten naast het product zelf).
// Per winkel staat de laatst betaalde normale prijs (zonder korting); weet de app de inhoud niet, dan is het de prijs per stuk zoals verkocht.
const SKIP=/^(onbekend product|ontbrekend artikel|korting|statiegeld|emballage|zegels?|spaarzegels?|tas|draagtas|plastic tas)$/;
const STORE_W=new Set(['ah','albert','heijn','jumbo','lidl','aldi','plus','dirk','coop','vomar','hoogvliet','deka','dekamarkt','spar','poiesz','picnic','ekoplaza']);
const groupKey=n=>{ const t=[...new Set(toks(n).filter(w=>!STORE_W.has(w)))].sort(); return t.length?t.join(' '):pk(n) };
const cleanName=n=>{ const w=String(n||'').trim().split(/\s+/); while(w.length>1&&STORE_W.has(norm(w[0]))) w.shift(); const t=w.join(' '); return t.charAt(0).toUpperCase()+t.slice(1) };
function storeTable(){
  const g=new Map(), cnt={};
  observations().forEach(o=>{ if(SKIP.test(o.k)) return; const s=o.s||'Onbekende winkel', k=groupKey(o.n);
    if(!g.has(k)) g.set(k,{k,n:cleanName(o.n),key:o.k,c:{}});
    const row=g.get(k); if(row.c[s]) { row.c[s].x++; return }   // observations staan op datum, nieuwste eerst
    const per=o.per||'st', v=o.per?o.ur:o.r, paid=o.per?o.upaid:o.paid;
    row.c[s]={v:r2(v),paid:r2(paid),off:o.off,per,known:!!o.per,d:o.d,n:o.n,x:1}; cnt[s]=(cnt[s]||0)+1 });
  const stores=Object.keys(cnt).sort((a,b)=>cnt[b]-cnt[a]||a.localeCompare(b));
  const rows=[...g.values()].sort((a,b)=>a.n.localeCompare(b.n,'nl'));
  rows.forEach(r=>{ const cs=Object.values(r.c); r.n2=cs.length;
    // goedkoopste alleen markeren bij dezelfde eenheid in minstens twee winkels
    ['kg','l','st'].forEach(per=>{ const same=cs.filter(c=>c.per===per&&c.v>0); if(same.length<2) return; const lo=Math.min(...same.map(c=>c.v));
      if(same.some(c=>c.v>lo+.004)) same.forEach(c=>{ if(c.v<=lo+.004) c.best=true }) }) });
  return {stores,rows};
}
const PER_S={kg:'kg',l:'l',st:'st'};
function storeCsv(){
  const {stores,rows}=storeTable(), q=v=>/[;"\n]/.test(v)?'"'+String(v).replace(/"/g,'""')+'"':v;
  const head=['Product',...stores.map(s=>s+' (prijs)'),...stores.map(s=>s+' (per)'),'Goedkoopst'];
  const lines=rows.map(r=>{ const best=stores.filter(s=>r.c[s]&&r.c[s].best);
    return [r.n,...stores.map(s=>r.c[s]?fm(r.c[s].v):''),...stores.map(s=>r.c[s]?PER[r.c[s].per]+(r.c[s].known?'':' (inhoud onbekend)'):''),best.join(' / ')].map(q).join(';') });
  return [head.map(q).join(';'),...lines].join('\n');
}
async function shareCsv(){
  const csv=storeCsv(), name='gekochte-producten-'+dkey(new Date())+'.csv';
  try{ const file=new File(['\ufeff'+csv],name,{type:'text/csv'});
    if(navigator.canShare&&navigator.canShare({files:[file]})){ await navigator.share({files:[file],title:'Gekochte producten'}); return } }catch(e){ if(e.name==='AbortError') return }
  try{ await navigator.clipboard.writeText(csv); toast('Lijst gekopieerd. Plak hem in Numbers, Excel of een bericht.') }catch(e){ toast('Delen lukt hier niet.') }
}
const SHORT={'Albert Heijn':'AH','Jan Linders':'J. Linders','DekaMarkt':'Deka','Onbekende winkel':'?'};

// ---------- Checkjebon: de prijzen van de supermarkten, één bestand voor alles ----------
async function cjCache(){ try{ return await caches.open(CJ_CACHE) }catch(e){ return null } }
function cjParse(j){
  const out=[], stores=new Set();
  (Array.isArray(j)?j:[]).forEach(st=>{ const code=String(st.n||'').toLowerCase(), name=CJ_NAMES[code.replace(/[^a-z]/g,'')]||(code.charAt(0).toUpperCase()+code.slice(1));
    (st.d||[]).forEach(p=>{ if(p&&p.n&&p.p>0){ out.push({s:name,n:p.n,p:+p.p,z:p.s||'',l:p.l||''}); stores.add(name) } }) });
  return {list:out,stores:[...stores]};
}
async function cjGet(fetchNew){
  if(cj&&!fetchNew) return cj;
  if(cjBusy) return cjBusy;
  cjBusy=(async()=>{
    const c=await cjCache(); let res=c&&!fetchNew?await c.match(CJ_URL):null;
    if(!res){ if(!fetchNew) return null; const r=await fetch(CJ_URL); if(!r.ok) throw new Error('HTTP '+r.status); if(c) await c.put(CJ_URL,r.clone()); res=r }
    const d=cjParse(await res.json()); if(!d.list.length) throw new Error('leeg');
    if(fetchNew) save('cal.cjinfo',{t:Date.now(),n:d.list.length,s:d.stores.length});
    cj=d;
    // nieuwe winkelprijzen: kijken of iets dat je vaak koopt goedkoper is geworden (aanbod.js)
    if(fetchNew&&window.aanbod) try{ aanbod.cjUpdate() }catch(e){ console.warn(e) }
    return cj;
  })();
  try{ return await cjBusy }finally{ cjBusy=null }
}
const cjInfo=()=>load('cal.cjinfo',null);
function cjFind(q,size){
  if(!cj) return [];
  const a=toks(q), need=a.length<=2?1:.67, sz=sizeOf(size||q);
  if(!a.length) return [];
  const ok=typeof productMatch==='function'?productMatch:()=>true;
  const hits=[]; for(const p of cj.list){ const sc=score(q,p.n); if(sc>=need&&ok(q,p.n)) hits.push({...p,sc}) }
  let list=hits; if(sz){ const same=hits.filter(p=>sameSize(sizeOf(p.z),sz)); if(same.length) list=same }
  return list.sort((x,y)=>y.sc-x.sc||x.p-y.p).slice(0,12);
}

// ---------- Open Prices: prijzen die anderen van precies dit product hebben ingevoerd ----------
const opMem={};
async function opGet(code){
  if(!code) return [];
  if(opMem[code]) return opMem[code];
  const r=await fetch(OP_URL+'?product_code='+encodeURIComponent(code)+'&currency=EUR&order_by=-date&size=50'); if(!r.ok) throw new Error('HTTP '+r.status);
  const j=await r.json(), cut=dkey(new Date(Date.now()-730*864e5));
  return opMem[code]=(j.items||[]).filter(i=>i&&i.price>0&&(!i.date||i.date>=cut)).map(i=>({s:(i.location&&(i.location.osm_name||i.location.osm_address_city))||'',d:i.date||'',
    r:+(i.price_is_discounted&&i.price_without_discount>0?i.price_without_discount:i.price),paid:+i.price,off:!!i.price_is_discounted}));
}

// ---------- het oordeel: echte of valse aanbieding ----------
// base: normale prijs, now: aanbiedingsprijs ('voor'), was: de doorgestreepte 'van'-prijs (mag leeg), low: laagste prijs die we kennen
function verdict(base,now,was,low){
  if(!(now>0)) return null;
  if(!(base>0)) return {c:'na',t:'Nog geen normale prijs bekend',x:'Scan een paar bonnen met dit product of haal de winkelprijzen op, dan kan ik het vergelijken.'};
  const pct=(base-now)/base, p=Math.round(Math.abs(pct)*100);
  let v;
  if(pct>=.15) v={c:'ok',t:'Echte aanbieding',x:p+'% onder de normale prijs van '+eur(base)+'.'};
  else if(pct>=.05) v={c:'mid',t:'Kleine korting',x:'Maar '+p+'% onder de normale prijs van '+eur(base)+'.'};
  else if(pct>-.05) v={c:'no',t:'Geen echte aanbieding',x:'Dit is ongeveer de normale prijs ('+eur(base)+').'};
  else v={c:'no',t:'Duurder dan normaal',x:p+'% boven de normale prijs van '+eur(base)+'.'};
  if(was>0&&was>base*1.08) v.w='Let op: de van-prijs ('+eur(was)+') is hoger dan normaal. De korting lijkt groter dan hij is: echt '+eur(Math.max(0,base-now))+' in plaats van '+eur(was-now)+'.';
  if(low>0&&now>low*1.05&&pct>=.05) v.l='Je hebt het al eens voor '+eur(low)+' gezien.';
  return v;
}

// ---------- blok 'Aanbieding checken', voor een product van je bonnen of uit de supermarkt-scan ----------
// q: {name, key (eigen product), code (streepjescode), size}
// Weet de app de inhoud van het pak (zelf ingevuld, van de bon of de streepjescode), dan vergelijkt hij per kilo, liter of stuk:
// zo kun je ook een pak van 500 g naast een pak van 1 kg zetten.
function priceCheck(box,q){
  const own=observations().filter(o=>q.key?o.k===q.key:score(q.name,o.n)>=.75);
  const S={own,op:null,opErr:false,cj:[]};
  const z0=sizeParse(q.size)||own.find(hasSize)||null;
  box.innerHTML=`<div class="bp">
    ${q.now>0?'':'<p class="bp-q">Zie je een aanbieding? Vul de prijzen van het schap in.</p>'}
    ${q.note?`<p class="bp-note">${esc(q.note)}</p>`:''}
    <div class="bp-in"><label><span>Van <small>(doorgestreept)</small></span><input class="bpv" type="text" inputmode="decimal" placeholder="—" value="${q.was>0?fm(q.was):''}"></label><label><span>Voor${q.now>0&&q.note?' <small>(per stuk)</small>':''}</span><input class="bpp" type="text" inputmode="decimal" placeholder="—" value="${q.now>0?fm(q.now):''}"></label></div>
    <label class="bp-z"><span>Inhoud van dit pak</span><input class="bpz" type="text" placeholder="bijv. 500 g, 1 l of 6 st" value="${esc(z0?sizeText(z0):'')}" autocomplete="off"></label>
    <div class="bp-vd"></div><div class="bp-base"></div><div class="bp-srcs"></div></div>`;
  const $$=s=>box.querySelector(s);
  const calc=()=>{
    const tz=packUnit(sizeParse($$('.bpz').value)); let conv=0;
    // alles omrekenen naar de prijs van dit pak
    const ownP=S.own.map(o=>{ if(tz&&o.per){ if(o.per!==tz.per||!(o.ur>0)) return null; if(Math.abs(o.ur*tz.n-o.r)>.005) conv++; return {r:o.ur*tz.n,paid:o.upaid*tz.n} } return {r:o.r,paid:o.paid} }).filter(Boolean);
    const opP=(S.op||[]).map(o=>({r:o.r,paid:o.paid}));
    let cjP=S.cj.map(p=>p.p);
    if(tz){ const u=S.cj.map(p=>{const c=packUnit(sizeParse(p.z));return c&&c.per===tz.per?p.p/c.n*tz.n:null}).filter(x=>x>0); if(u.length) cjP=u }
    const same=[...ownP.map(o=>o.r),...opP.map(o=>o.r)];
    let base=null, how='';
    if(same.length){ base=median(same); how=[ownP.length?ownP.length+'× op je bonnen':'',opP.length?opP.length+'× in Open Prices':''].filter(Boolean).join(' · ') }
    else if(cjP.length){ base=median(cjP); how='gemiddelde van '+cjP.length+' vergelijkbare producten in de winkels'; if(tz) conv++ }
    if(base&&tz&&conv) how+=' · omgerekend naar '+sizeText(sizeParse($$('.bpz').value));
    const low=Math.min(...[...ownP.map(o=>o.paid),...opP.map(o=>o.paid),...cjP].filter(x=>x>0));
    return {base:base!=null?r2(base):null,how,low:isFinite(low)?r2(low):null,tz};
  };
  const draw=()=>{
    const {base,how,low,tz}=calc(), now=money($$('.bpp').value), was=money($$('.bpv').value), v=verdict(base,now,was,low);
    $$('.bp-vd').innerHTML=v?`<div class="bp-v ${v.c}"><b>${v.t}</b><span>${v.x}</span>${v.w?`<em>${v.w}</em>`:''}${v.l?`<span>${v.l}</span>`:''}${tz?`<span class="bp-up">Dat is ${perTxt(now/tz.n,tz.per)}.</span>`:''}</div>`:'';
    $$('.bp-base').innerHTML=base?`<div class="bp-big"><div><b>${eur(base)}</b><span>normale prijs${tz?'<small>'+perTxt(base/tz.n,tz.per)+'</small>':''}</span></div>${low?`<div><b>${eur(low)}</b><span>laagste prijs${tz?'<small>'+perTxt(low/tz.n,tz.per)+'</small>':''}</span></div>`:''}</div><p class="bp-how">${esc(how)}</p>`
      :`<p class="bp-how">${S.op===null&&q.code?'Prijzen opzoeken…':'Nog geen prijzen voor dit product.'}</p>`;
    const uSm=(v,per)=>v>0&&per?`<small>${eur(v)}/${per==='st'?'stuk':per}</small>`:'';
    const own=S.own.slice(0,8).map(o=>`<li><span>${esc(o.s||'Winkel?')} · ${dShort(o.d)}${q.key?'':`<small>${esc(o.n)}</small>`}${hasSize(o)?`<small>${esc(sizeText(o))}</small>`:''}</span><b>${eur(o.paid)}${o.e?'<small>/kg</small>':''}${o.off?'<i>actie</i>':''}${!o.e?uSm(o.upaid,o.per):''}</b></li>`).join('');
    const op=(S.op||[]).slice(0,6).map(o=>`<li><span>${esc(o.s||'Onbekende winkel')} · ${dShort(o.d)}</span><b>${eur(o.paid)}${o.off?'<i>actie</i>':''}</b></li>`).join('');
    const cl=S.cj.slice(0,8).map(p=>{const c=packUnit(sizeParse(p.z));return `<li><span>${esc(p.s)}<small>${esc(p.n)}${p.z?' · '+esc(p.z):''}</small></span><b>${eur(p.p)}${c?uSm(p.p/c.n,c.per):''}</b></li>`}).join('');
    const info=cjInfo();
    $$('.bp-srcs').innerHTML=(own?`<h4>Jouw bonnen</h4><ul class="bp-l">${own}</ul>`:'')+(op?`<h4>Open Prices <small>zelfde streepjescode</small></h4><ul class="bp-l">${op}</ul>`:'')
      +(S.opErr?'<p class="bp-how">Open Prices is nu niet bereikbaar.</p>':'')
      +(cl?`<h4>In de winkels <small>Checkjebon${info?', '+new Date(info.t).toLocaleDateString('nl-NL',{day:'numeric',month:'short'}):''}</small></h4><ul class="bp-l">${cl}</ul>`
        :cj?'<p class="bp-how">Niet gevonden in de winkelprijzen. Probeer een kortere naam.</p>'
        :`<button class="btn ghost bp-cj">${ic('down')}Vergelijk met winkelprijzen</button><p class="bp-how">Haalt eenmalig de prijzen van 12 supermarkten op (Checkjebon, gratis, een paar MB). Daarna werkt het ook zonder internet.</p>`);
    const b=$$('.bp-cj'); if(b) b.onclick=async()=>{ b.disabled=true; b.textContent='Ophalen…';
      try{ await cjGet(true); S.cj=cjFind(q.name,q.size); draw() }catch(e){ console.error(e); b.disabled=false; b.textContent='Opnieuw proberen'; toast('Winkelprijzen ophalen lukt nu niet. Controleer je internet.') } };
  };
  $$('.bpp').oninput=draw; $$('.bpv').oninput=draw; $$('.bpz').oninput=draw;
  draw();
  cjGet(false).then(d=>{ if(d){S.cj=cjFind(q.name,q.size);draw()} }).catch(()=>{});
  if(q.code) opGet(q.code).then(x=>{S.op=x;draw()}).catch(e=>{console.warn(e);S.op=[];S.opErr=true;draw()}); else S.op=[];
}

// ---------- normale prijs zonder scherm: voor de aanbiedingen (aanbod.js) ----------
// geeft {base, low, how} per pak van deze inhoud (als die bekend is), uit je bonnen of anders de winkelprijzen (als die al geladen zijn)
function refPrice(name,size){
  const tz=packUnit(sizeParse(size)), own=observations().filter(o=>score(name,o.n)>=.75);
  const ownP=own.map(o=>{ if(tz&&o.per){ if(o.per!==tz.per||!(o.ur>0)) return null; return {r:o.ur*tz.n,paid:o.upaid*tz.n} } return {r:o.r,paid:o.paid} }).filter(Boolean);
  let base=null, how='', low=null;
  if(ownP.length){ base=median(ownP.map(o=>o.r)); low=Math.min(...ownP.map(o=>o.paid)); how=ownP.length+'× op je bonnen' }
  else if(cj){ const hits=cjFind(name,size); let ps=hits.map(p=>p.p);
    if(tz){ const u=hits.map(p=>{const c=packUnit(sizeParse(p.z));return c&&c.per===tz.per?p.p/c.n*tz.n:null}).filter(x=>x>0); if(u.length) ps=u }
    if(ps.length){ base=median(ps); low=Math.min(...ps); how='winkelprijzen ('+ps.length+'×)' } }
  return {base:base!=null?r2(base):null,low:low!=null&&isFinite(low)?r2(low):null,how};
}

// ---------- richtprijzen: wat je producten normaal kosten bij de supermarkten die jij aanvinkt ----------
// Uit dezelfde Checkjebon-prijzen (normale prijs, zonder aanbiedingen). Per winkel het gewoonste product met jouw naam, van dezelfde soort
// (shop.js productMatch: geen citroenlimonade bij citroen) en niet samengesteld (LijstPrijs.plain). Je keuze in cal.richtwinkels, alleen op deze telefoon.
const RP_ALL=['Albert Heijn','Jumbo','Lidl','Plus','Dirk','Hoogvliet','DekaMarkt','Spar','Vomar','Poiesz'];
let rpStores=load('cal.richtwinkels',[]), rpIx=null, rpOf=null;
const rpMemo=new Map();
const rpOn=()=>rpStores.length>0;
function rpIndex(){
  if(!cj||!window.LijstPrijs) return null;
  if(rpIx&&rpOf===cj) return rpIx;
  rpIx=LijstPrijs.index(cj.list); rpOf=cj; rpMemo.clear(); return rpIx;
}
// {winkel: {n: product, p: prijs per pak, z: inhoud, u: {per, v} prijs per kg/l/stuk, unsure}} of null als er (nog) niets te zoeken valt
function rpFor(name){
  if(!rpOn()) return null; const ix=rpIndex(); if(!ix) return null;
  const key=pk(name)+'|'+rpStores.join(','); if(rpMemo.has(key)) return rpMemo.get(key);
  const z=sizeFor(name), item={name,g:z?(z.m>0?z.m:z.st):null,u:z?(z.m>0?z.u:'st'):''};
  let r={}; try{ r=LijstPrijs.plain(ix,item,rpStores,typeof productMatch==='function'?productMatch:null) }catch(e){ console.warn('richtprijs',e) }
  rpMemo.set(key,r); return r;
}
// goedkoopste: per kilo, liter of stuk als die bij allemaal hetzelfde is, anders per pak
function rpBest(r){
  const xs=rpStores.map(s=>r[s]).filter(Boolean); if(xs.length<2) return null;
  const per=xs[0].u&&xs.every(x=>x.u&&x.u.per===xs[0].u.per)?xs[0].u.per:'';
  const v=x=>per?x.u.v:x.p, min=Math.min(...xs.map(v));
  return x=>x&&v(x)<=min+.001;
}
const uTxt=u=>u?eur(u.v).replace('€\u00a0','€')+'/'+(u.per==='st'?'st':u.per):'';
function rpChips(name){
  const r=rpFor(name); if(!r) return '';
  const best=rpBest(r);
  return rpStores.map(s=>{ const x=r[s];
    return x?`<i class="rp-c${best&&best(x)?' best':''}"><em>${esc(SHORT[s]||s)}</em>${eur(x.p)}${x.u?`<small>${uTxt(x.u)}</small>`:''}</i>`:`<i class="rp-c no"><em>${esc(SHORT[s]||s)}</em>–</i>` }).join('');
}
// de chips per product pas na het tekenen invullen, een paar tegelijk, zodat de lijst meteen te zien is
let rpRun=0;
function rpFill(box){
  if(!rpOn()) return;
  const go=()=>{ const id=++rpRun, els=[...box.querySelectorAll('[data-rp]:not(.done)')];
    const step=()=>{ if(id!==rpRun||!box.isConnected) return; const t=performance.now();
      while(els.length&&performance.now()-t<25){ const el=els.shift(); el.innerHTML=rpChips(el.dataset.rp); el.classList.add('done') }
      if(els.length) setTimeout(step,0) };
    setTimeout(step,0) };
  if(cj) return go();
  cjGet(false).then(d=>{ if(d) go(); else box.querySelectorAll('[data-rp]').forEach(el=>el.innerHTML='') }).catch(()=>{});
}
// bovenaan de lijst: welke winkels, en wijzigen
function rpBar(){
  if(!rpOn()) return `<button class="bn-rpbar" id="bnrp">${ic('tag')}<span><b>Richtprijzen per winkel</b><small>Vink je supermarkt aan, dan zie je bij elk product wat het daar normaal kost</small></span>${ic('chevR','ch')}</button>`;
  return `<div class="bn-rpbar on">${ic('tag')}<span>Richtprijzen van <b>${rpStores.map(s=>esc(s)).join(', ')}</b>${cjInfo()?'':'<small>Nog geen winkelprijzen op je telefoon.</small>'}</span><button class="lnk" id="bnrp">Wijzig</button></div>`;
}
function rpPick(done){
  const all=cj&&cj.stores.length?[...cj.stores].sort((a,b)=>RP_ALL.indexOf(a)-RP_ALL.indexOf(b)||a.localeCompare(b,'nl')):RP_ALL;
  openSheet(`<h3 style="text-transform:none">Richtprijzen van welke winkels?</h3><p>Vink de supermarkten aan waar je komt. Bij elk product zie je dan wat het daar normaal kost, per pak en per kilo, liter of stuk. Groen is het goedkoopst.</p>
  <div class="fchips wrap" id="rpsts">${all.map(s=>`<button data-s="${esc(s)}" class="${rpStores.includes(s)?'on':''}">${esc(s)}</button>`).join('')}</div>
  <p class="sub" style="margin-top:10px">Prijzen van Checkjebon (gratis open data), zonder aanbiedingen. Aldi en Ekoplaza staan daar nu niet in.</p>
  <button class="btn" id="rpok" style="margin-top:12px">Klaar</button>`);
  $('rpsts').onclick=e=>{ const b=e.target.closest('button'); if(b) b.classList.toggle('on') };
  $('rpok').onclick=async()=>{
    rpStores=[...$('rpsts').querySelectorAll('button.on')].map(b=>b.dataset.s); rpMemo.clear();
    try{ save('cal.richtwinkels',rpStores) }catch(e){}
    closeSheet();
    if(rpOn()&&!cj){ const d=await cjGet(false).catch(()=>null);
      if(!d){ toast('Winkelprijzen ophalen…'); try{ await cjGet(true) }catch(e){ toast('Winkelprijzen ophalen lukt nu niet. Controleer je internet.') } } }
    if(done) done();
  };
}
// op de productpagina: per aangevinkte winkel welk product en wat het kost
function rpCard(box,name){
  if(!box) return;
  if(!rpOn()){ box.innerHTML=`<b class="bn-nh">Richtprijs per winkel</b><p class="sub">Vink je supermarkten aan, dan zie je hier wat dit daar normaal kost.</p><div class="pbtn"><button id="rppick">${ic('tag')}Kies winkels</button></div>`; $('rppick').onclick=()=>rpPick(()=>rpCard(box,name)); return }
  const draw=()=>{
    const r=rpFor(name), info=cjInfo();
    if(!r){ box.innerHTML=`<b class="bn-nh">Richtprijs per winkel</b><p class="sub">Nog geen winkelprijzen op je telefoon.</p><div class="pbtn"><button id="rpget">${ic('down')}Winkelprijzen ophalen</button></div>`;
      $('rpget').onclick=async()=>{ const b=$('rpget'); b.disabled=true; b.textContent='Ophalen…'; try{ await cjGet(true); draw() }catch(e){ b.disabled=false; b.textContent='Opnieuw proberen'; toast('Ophalen lukt nu niet. Controleer je internet.') } };
      return }
    const best=rpBest(r);
    box.innerHTML=`<b class="bn-nh">Richtprijs per winkel <small>normale prijs</small></b>
      <ul class="bp-l rp-l">${rpStores.map(s=>{ const x=r[s];
        if(!x) return `<li><span><i class="gk-dot" style="--c:${colorOf(s)}"></i>${esc(s)}<small>Niet gevonden</small></span><b>–</b></li>`;
        const zt=x.z?sizeText(x.z):'';
        return `<li class="${best&&best(x)?'best':''}"><span><i class="gk-dot" style="--c:${colorOf(s)}"></i>${esc(s)}<small>${esc(x.n)}${zt&&!norm(x.n).includes(norm(zt))?' · '+esc(zt):''}${x.unsure?' · controleer':''}</small></span><b>${eur(x.p)}${x.u?`<small>${uTxt(x.u)}</small>`:''}</b></li>` }).join('')}</ul>
      <p class="mk-src">Checkjebon${info?', '+new Date(info.t).toLocaleDateString('nl-NL',{day:'numeric',month:'short'}):''}. Groen is het goedkoopst${best&&r[rpStores.find(s=>r[s])]&&r[rpStores.find(s=>r[s])].u?' per kilo, liter of stuk':''}. <button class="lnk" id="rpchg">Wijzig winkels</button></p>`;
    $('rpchg').onclick=()=>rpPick(()=>rpCard(box,name));
  };
  if(cj) return draw();
  box.innerHTML='<b class="bn-nh">Richtprijs per winkel</b><p class="sub">Even zoeken…</p>';
  cjGet(false).then(draw).catch(draw);
}

// ---------- scherm Producten (vroeger Kassabonnen): producten per soort, bonnen en per winkel ----------
// Soort = dezelfde afdelingen als bij Boodschappen (shop.js: AISLES, aisleFor, setAisle); een andere keuze geldt op beide plekken.
let pq='', pcat='';
const AIS=()=>typeof AISLES!=='undefined'?AISLES:[['overig','Overig','🛒']];
const catOf=n=>typeof aisleFor==='function'?aisleFor(n):'overig';
const catName=c=>{const a=AIS().find(x=>x[0]===c);return a?a[2]+' '+a[1]:''};
function open(){ view=view||'bon'; pq=''; pcat=''; drawMain() }
function drawMain(o={}){
  const info=cjInfo(), ps=listProducts(), spent=bonnen.reduce((a,b)=>a+bonSum(b),0);
  openPage(`${pageHead({back:'Start',title:'Producten'})}
  <h1 class="ptitle">Producten</h1>
  <p class="pmeta">Alles wat je koopt, per soort. Met prijs en voedingswaarde, en in één tik op je boodschappenlijst of bij je calorieën.</p>
  <div class="bn-tools"><button id="bncam">${ic('camera')}<span>Bon scannen</span></button><button id="bnlib">${ic('image')}<span>Foto van bon</span></button><button id="bnpdf">${ic('file')}<span>PDF-bon</span></button><button id="bnmkt">${ic('barcode')}<span>Product scannen</span></button></div>
  <button class="lnk bn-self" id="bnself">Of typ een bon zelf in</button><p class="sub bn-stat" id="bnstat"></p>
  <input type="file" id="bnf1" accept="image/*" capture="environment" hidden><input type="file" id="bnf2" accept="image/*" hidden><input type="file" id="bnf4" accept="application/pdf,.pdf" hidden>
  ${window.aanbod?`<div class="card lrows"><button class="lrow" id="bnao"><span class="lic" style="--c:#ff9500">${ic('tag')}</span><span class="t">Aanbiedingen<small>${esc(aanbod.summary())}</small></span>${ic('chevR','ch')}</button></div>`:''}
  <div class="segc" id="bnview"><button data-v="prod" class="${view==='prod'?'on':''}">Producten<span>${ps.length?' '+ps.length:''}</span></button><button data-v="bon" class="${view==='bon'?'on':''}">Bonnen<span>${bonnen.length?' '+bonnen.length:''}</span></button><button data-v="win" class="${view==='win'?'on':''}">Per winkel</button></div>
  <div id="bnsrch"${view==='prod'?'':' hidden'}><div class="psearch">${ic('search')}<input type="search" id="bnq" value="${esc(pq)}" placeholder="Zoek een product" enterkeyhint="search" autocomplete="off"></div><div id="bnqr"></div></div>
  <div id="bnlist"></div>
  <p class="note">${bonnen.length?'Samen '+eur(spent)+' op '+bonnen.length+(bonnen.length===1?' bon':' bonnen')+'. ':''}${window.samen&&samen.on?'Bonnen, prijzen en producten deel je met '+esc(samen.name||'je huishouden')+'. De foto van een bon blijft op de telefoon die hem scande.':'Bonnen en prijzen blijven op je telefoon.'}<br>
  Winkelprijzen: ${info?'Checkjebon, '+info.s+' winkels, bijgewerkt '+new Date(info.t).toLocaleDateString('nl-NL',{day:'numeric',month:'long'})+'. ':'nog niet opgehaald. '}<button class="lnk" id="bncj">${info?'Bijwerken':'Ophalen'}</button></p>`,{tab:'home',keep:o.keep,back:o.back});
  try{history.replaceState(null,'',location.pathname+location.search+'#bonnen')}catch(e){}
  $('rback').onclick=()=>showTab('home',{anim:'pop'});
  $('bncam').onclick=()=>$('bnf1').click(); $('bnlib').onclick=()=>$('bnf2').click();
  $('bnf1').onchange=()=>scan($('bnf1').files[0]); $('bnf2').onchange=()=>scan($('bnf2').files[0]);
  $('bnpdf').onclick=()=>$('bnf4').click(); $('bnf4').onchange=()=>scan($('bnf4').files[0]);
  $('bnmkt').onclick=()=>{ if(window.markt) markt.open() };
  $('bnself').onclick=()=>edit({id:'',s:'',d:dkey(new Date()),tot:null,l:[{n:'',o:'',q:1,p:null,k:0,e:''}]},'');
  if($('bnao')) $('bnao').onclick=()=>aanbod.open({from:'bon'});
  $('bnview').onclick=e=>{const b=e.target.closest('button[data-v]'); if(!b) return; view=b.dataset.v; $('bnview').querySelectorAll('button').forEach(x=>x.classList.toggle('on',x===b)); $('bnsrch').hidden=view!=='prod'; drawList()};
  $('bncj').onclick=async()=>{ const b=$('bncj'); b.textContent='Ophalen…'; try{ await cjGet(true); toast('Winkelprijzen bijgewerkt.'); drawMain({keep:true}) }catch(e){ b.textContent='Opnieuw proberen'; toast('Ophalen lukt nu niet. Controleer je internet.') } };
  $('bnq').oninput=()=>{ pq=$('bnq').value; suggest(); drawList() };
  $('bnq').onkeydown=e=>{if(e.key==='Enter'){const v=$('bnq').value.trim(); if(v){ $('bnq').blur(); productPage({name:v}) }}};
  suggest(); drawList();
  // eens per week de winkelprijzen verversen, als je ze al eens hebt opgehaald
  if(info&&Date.now()-info.t>7*864e5&&navigator.onLine!==false) cjGet(true).catch(()=>{});
}
// onder het zoekveld: prijzen van wat je typt checken in alle winkels (vroeger 'Aanbieding checken')
function suggest(){
  const v=$('bnq').value.trim(), box=$('bnqr'); if(!box) return; if(!v){box.innerHTML='';return}
  box.innerHTML=`<button class="bn-pchk" data-q="1">${ic('tag')}<span>Prijs checken: “${esc(v)}” in alle winkels</span>${ic('chevR')}</button>`;
  box.onclick=e=>{ if(e.target.closest('button[data-q]')) productPage({name:v}) };
}
// zoeken: begin van de naam of van een woord eerst, dan ergens in de naam
const pRank=(n,q)=>{n=norm(n);return !q?0:n.startsWith(q)?0:n.split(' ').some(w=>w.startsWith(q))?1:n.includes(q)?2:9};
// eén product zoals de keuzelijst bij Calorieën het gebruikt
// kaartje bovenaan Producten: lijken deze twee hetzelfde?
function dupHtml(){
  if(pq.trim()) return '';
  const ds=dupes(); if(!ds.length) return '';
  const d=ds[0], n=x=>{const z=sizeTxt(x);return `<b>${esc(x.n)}</b>${z&&!norm(x.n).includes(norm(z))?' ('+esc(z)+')':''}`};
  return `<div class="card bn-dup"><div class="bn-dh">${ic('copy')}<span>Zelfde product?</span>${ds.length>1?`<small>1 van ${ds.length}</small>`:''}</div>
    <p>${n(d.drop)} en ${n(d.keep)} lijken hetzelfde. Samenvoegen telt de bonnen, prijzen en voedingswaarde bij elkaar op.</p>
    <div class="pbtn"><button class="pri" data-dup="ja" data-i="0">Samenvoegen</button><button data-dup="nee" data-i="0">Niet hetzelfde</button></div></div>`;
}
function catItem(p){ const o=p.obs[0], q=(nut[p.k]&&nut[p.k].qty)||''; return {k:p.k,n:p.n,bought:p.obs.length,s:o?o.s:'',x:nutOf(p.n),liq:/\d\s*(ml|cl|dl|l|liter)\b/i.test(q)||!!(o&&o.u==='ml')} }
// op de boodschappenlijst zetten; ongedaan maken kan
function toShop(p,redraw){
  if(typeof shopQuick!=='function') return;
  // nog een keer tikken haalt het weer van de lijst
  if(onShop(p.n)){ const undo=shopDrop(p.n); if(!undo) return; toast(p.n+' van je boodschappenlijst gehaald.',()=>{ undo(); if(redraw) redraw() }); if(redraw) redraw(); return }
  const undo=shopQuick(p.n); if(!undo) return;
  toast(p.n+' staat op je boodschappenlijst.',()=>{ undo(); if(redraw) redraw() }); if(redraw) redraw();
}
// bij je calorieën van vandaag: hoeveelheid kiezen zoals bij 'Wat heb je gegeten'
function toCal(p){
  if(typeof prodSheet!=='function') return;
  try{ if(typeof day!=='undefined'&&dkey(day)!==dkey(new Date())) day=new Date() }catch(e){}
  prodSheet(catItem(p));
}
function drawList(){
  const box=$('bnlist'); if(!box) return;
  if(view==='win'){
    const {stores,rows}=storeTable();
    if(!rows.length){ box.innerHTML='<div class="card emptyst"><b>Nog geen producten</b><p>Scan een bon, dan zie je hier per supermarkt wat je producten per kilo, liter of stuk kosten.</p></div>'; box.onclick=null; return }
    const multi=rows.filter(r=>r.n2>1).length;
    box.innerHTML=`<div class="card gk-card"><div class="gk-top"><b>Gekochte producten</b><span>${rows.length} ${rows.length===1?'product':'producten'} · ${stores.length} ${stores.length===1?'winkel':'winkels'}${multi?' · '+multi+' in meer winkels':''}</span>
      <button class="btn sec2 gk-share" id="gkcsv">${ic('share')}Deel als lijst (CSV)</button></div>
      <div class="gk-wrap"><table class="gk"><thead><tr><th>Product</th>${stores.map(s=>`<th><span class="gk-dot" style="--c:${colorOf(s)}"></span>${esc(SHORT[s]||s)}</th>`).join('')}</tr></thead>
      <tbody>${rows.map(r=>`<tr data-k="${esc(r.key)}"><th>${esc(r.n)}</th>${stores.map(s=>{const c=r.c[s]; if(!c) return '<td class="gk-no">–</td>';
        return `<td class="${c.best?'best':''}${c.known?'':' unk'}"><b>${eur(c.v)}</b><small>per ${PER[c.per]}${c.known?'':'*'}</small>${c.off&&c.paid<c.v-.004?`<i>actie ${eur(c.paid)}</i>`:''}<em>${dShort(c.d)}</em></td>`}).join('')}</tr>`).join('')}</tbody></table></div></div>
      <p class="note">Per winkel de laatst betaalde normale prijs, zonder korting. Groen is het goedkoopst. *&nbsp;Inhoud onbekend: prijs per stuk zoals verkocht. Vul bij de bon gram, ml of stuks per pak in voor de prijs per kilo, liter of stuk.<br>
      Staat hetzelfde product er twee keer? Tik erop en geef het dezelfde naam.</p>`;
    $('gkcsv').onclick=shareCsv;
    box.onclick=e=>{const t=e.target.closest('tr[data-k]'); if(!t) return; const p=products().find(x=>x.k===t.dataset.k); if(p) productPage({name:p.n,key:p.k})};
    return;
  }
  if(view==='prod'){
    const all=listProducts(), q=norm(pq.trim());
    const kc=p=>{const x=nutOf(p.n); return x&&x.v.kcal!=null?`<small class="bn-kc">${x.est?'± ':''}${fmtN(x.v.kcal,'kcal')} kcal per 100 g${x.v.prot!=null?' · '+fmtN(x.v.prot,'g')+' eiwit':''}</small>`:''};
    if(!all.length){ box.innerHTML='<div class="card emptyst"><div class="eic">'+ic('cart')+'</div><b>Nog geen producten</b><p>Scan een bon, dan vult deze lijst zich vanzelf, netjes per soort. Of voeg een gescand product toe vanuit de Scanner.</p></div>'; box.onclick=null; return }
    // hoe vaak gegeten: items in je dagboek met dezelfde naam
    const ate={}; (typeof entries!=='undefined'?entries:[]).forEach(e=>{ const k=norm(String(e.name||'')); if(k) ate[k]=(ate[k]||0)+1 });
    const eaten=p=>ate[norm(p.n)]||0;
    const hit=all.map(p=>({p,c:catOf(p.n),r:pRank(p.n,q),b:p.obs.length,e:eaten(p)})).filter(x=>x.r<9);
    const cnt={}; hit.forEach(x=>cnt[x.c]=(cnt[x.c]||0)+1);
    if(pcat&&!cnt[pcat]) pcat='';
    // binnen elke soort: wat je het vaakst koopt bovenaan, dan wat je het vaakst eet
    const groups=AIS().map(a=>[a,hit.filter(x=>x.c===a[0]&&(!pcat||pcat===a[0])).sort((x,y)=>x.r-y.r||y.b-x.b||y.e-x.e||x.p.n.localeCompare(y.p.n,'nl'))]).filter(g=>g[1].length);
    const row=({p,e})=>{
      const ee=e?` · <span class="bn-eat">${e}× gegeten</span>`:'';
      const on=typeof onShop==='function'&&onShop(p.n);
      const acts=`<span class="bn-acts"><button class="bn-act${on?' on':''}" data-a="shop" aria-label="${on?'Van je boodschappenlijst halen':'Op je boodschappenlijst'}">${ic(on?'check':'cart')}</button><button class="bn-act cal" data-a="cal" aria-label="Bij je calorieën">${ic('plus')}</button></span>`;
      const rp=rpOn()?`<span class="rp-row" data-rp="${esc(p.n)}"></span>`:'';
      if(!p.obs.length) return `<div class="lrow bn-prow" data-k="${esc(p.k)}"><span class="t">${esc(p.n)}<small>Gescand, nog niet op een bon${ee}</small>${kc(p)}${rp}</span>${acts}</div>`;
      const o=p.obs[0],b=median(p.obs.map(x=>x.r));
      return `<div class="lrow bn-prow" data-k="${esc(p.k)}"><span class="t">${esc(p.n)}<small><b class="bn-np">${eur(b)}</b> · ${p.obs.length}× gekocht · laatst ${eur(o.paid)}${o.e?'/kg':''}${!o.e&&o.per?' ('+perTxt(o.upaid,o.per)+')':''}${o.s?' bij '+esc(o.s):''}${ee}</small>${kc(p)}${rp}</span>${acts}</div>`};
    box.innerHTML=rpBar()+`<div class="fchips bn-cats" id="bncat"><button data-c="" class="${pcat?'':'on'}">Alles <span>${hit.length}</span></button>${AIS().filter(a=>cnt[a[0]]).map(a=>`<button data-c="${a[0]}" class="${pcat===a[0]?'on':''}">${a[2]} ${esc(a[1].split(/,| en /)[0])} <span>${cnt[a[0]]}</span></button>`).join('')}</div>`
      +dupHtml()
      +(groups.length?groups.map(([a,xs])=>(`<h2 class="aisle"><span class="aem" aria-hidden="true">${a[2]}</span>${esc(a[1])}<span class="an">${xs.length}</span></h2>`)+`<div class="card lrows bn-plist">${xs.map(row).join('')}</div>`).join('')
        +`<p class="note">${ic('cart','ni')} zet een product op je boodschappenlijst (nog een keer tikken haalt het eraf), ${ic('plus','ni')} schrijft het bij je calorieën van vandaag. Per soort staat bovenaan wat je het vaakst koopt. Het bedrag vooraan is de normale prijs: het midden van wat je ervoor betaalde zonder korting. Groen is de voedingswaarde per 100 g of ml; ± is een schatting.${rpOn()?' Daaronder de richtprijs per pak bij je winkels (Checkjebon, zonder aanbiedingen), klein de prijs per kilo, liter of stuk; groen is het goedkoopst.':''} Staat iets bij de verkeerde soort? Tik erop en kies een andere.</p>`
        :`<div class="card emptyst"><b>Niets gevonden</b><p>Geen product met “${esc(pq.trim())}”. Check hierboven de prijs in alle winkels, of scan het product.</p></div>`);
    const redraw=()=>{ const y=scrollY; drawList(); scrollTo(0,y) };
    rpFill(box);
    box.onclick=e=>{
      if(e.target.closest('#bnrp')){ rpPick(redraw); return }
      const c=e.target.closest('#bncat button'); if(c){ pcat=c.dataset.c; drawList(); return }
      const dd=e.target.closest('[data-dup]'); if(dd){ const d=dupes()[+dd.dataset.i]; if(d){ (dd.dataset.dup==='ja'?mergeDupe:notDupe)(d,redraw) } return }
      const r=e.target.closest('[data-k]'); if(!r) return; const p=all.find(x=>x.k===r.dataset.k); if(!p) return;
      const a=e.target.closest('button[data-a]');
      if(!a) return productPage({name:p.n,key:p.k});
      if(a.dataset.a==='shop') toShop(p,redraw); else toCal(p);
    };
    return;
  }
  const list=[...bonnen].sort((a,b)=>(b.d||'').localeCompare(a.d||'')||b.t-a.t);
  box.innerHTML=list.length?`<div class="card lrows">${list.map(b=>`<button class="lrow" data-id="${esc(b.id)}"><span class="lic bn-ic" style="--c:${colorOf(b.s)}">${esc((b.s||'?').charAt(0))}</span><span class="t">${esc(b.s||'Onbekende winkel')}<small>${dShort(b.d)} · ${b.l.length} ${b.l.length===1?'artikel':'artikelen'}</small></span><span class="v">${eur(bonSum(b))}</span>${ic('chevR','ch')}</button>`).join('')}</div>`
    :`<div class="card emptyst"><div class="eic">${ic('scan')}</div><b>Nog geen bonnen</b><p>Leg de bon plat neer, in goed licht, en fotografeer hem recht van boven. Lange bon? Maak er twee foto's van.</p></div>`;
  box.onclick=e=>{const b=e.target.closest('button[data-id]'); if(!b) return; const x=bonnen.find(y=>y.id===b.dataset.id); if(x) edit(JSON.parse(JSON.stringify(x)),'')};
}
const COLORS={'Albert Heijn':'#0a84ff','Jumbo':'#f5b400','Lidl':'#0050aa','Aldi':'#00a3e0','Plus':'#e2001a','Dirk':'#d6001c','Coop':'#ff7a00','Vomar':'#c8102e','Hoogvliet':'#1d6fb8','DekaMarkt':'#e30613','Spar':'#00843d','Jan Linders':'#00539f'};
const colorOf=s=>COLORS[s]||'#8e8e93';

// ---------- bon fotograferen en lezen ----------
async function shrink(file){
  const bmp=await createImageBitmap(file), sc=Math.min(1,1400/Math.max(bmp.width,bmp.height));
  const c=document.createElement('canvas'); c.width=Math.round(bmp.width*sc); c.height=Math.round(bmp.height*sc); c.getContext('2d').drawImage(bmp,0,0,c.width,c.height);
  return c.toDataURL('image/jpeg',.6);
}
const blankLine=()=>({n:'',o:'',q:1,p:null,k:0,e:''});
// leest een foto; geeft {r, strips, image} of null (en zet zelf de melding)
async function readPhoto(f,st){
  const pdf=window.pdfBon&&pdfBon.isPdf(f);
  st(pdf?'PDF lezen…':'Bon lezen… De eerste keer laadt de app de Nederlandse taaldata.');
  try{
    const o=pdf?await pdfBon.readPdf(f,st,{alias:aliasOf}):await bonScan.readReceipt(f,st,{alias:aliasOf});
    if(pdf&&!o.r.l.length&&o.r.tot==null){ st('In deze PDF kon ik geen regels met prijzen vinden. Is het wel een kassabon? Je kunt de bon ook zelf intypen.'); return null }
    if(!o.r.l.length&&o.r.tot==null){ st('Ik kon geen regels met prijzen lezen. Leg de bon plat op een donkere ondergrond, in goed licht, en fotografeer recht van boven. Of typ de bon zelf in.'); return null }
    return o;
  }catch(e){ console.error(e); if(pdf&&e&&/password/i.test(e.name||'')){ st('Deze PDF is beveiligd met een wachtwoord. Die kan ik niet openen.'); return null }
    if(typeof ocrNl!=='undefined') ocrNl=null; st(pdf?'Deze PDF kon ik niet lezen. De eerste keer heb je internet nodig. Probeer het opnieuw of typ de bon zelf in.':'Lezen is niet gelukt. De eerste keer heb je internet nodig. Probeer het opnieuw of typ de bon zelf in.'); return null }
}
function scanNote(r){
  const c=r.chk||{}, n=r.l.length, base=`Ik las ${n} ${n===1?'regel':'regels'}${r.s?' van '+r.s:''}.`;
  if(c.ok) return base+' De optelling klopt met het totaal op de bon.';
  if(r.tot==null) return base+' Het totaal kon ik niet lezen: vul het onderaan in, dan controleer ik de optelling.';
  return base+' De optelling klopt nog niet met de bon: kijk vooral naar de gemarkeerde regels.';
}
async function scan(f){
  $('bnf1').value=''; $('bnf2').value=''; if($('bnf4')) $('bnf4').value=''; if(!f) return;
  const st=t=>{const e=$('bnstat'); if(e) e.textContent=t};
  const o=await readPhoto(f,st); if(!o) return;
  const r=o.r;
  edit({id:'',s:r.s,d:r.d||dkey(new Date()),tot:r.tot,l:r.l.length?r.l:[blankLine()]},o.image||await shrink(f).catch(()=>''),scanNote(r),
    {strips:o.strips,sub:r.sub,cnt:r.cnt,vd:r.vd,text:o.text,src:o.src,fixes:(r.chk&&r.chk.fixes||[]).length});
}

// ---------- bon bekijken en verbeteren ----------
// x (alleen direct na het scannen): {strips:{rij:plaatje}, sub, cnt, vd, text, fixes}
function edit(b,img,note,x){
  x=x||{}; const strips=x.strips||{};
  const isNew=!b.id, pic=img||(b.img&&typeof IMG!=='undefined'&&b.img.startsWith('idb:')?IMG.get(b.img.slice(4)):'')||'';
  const known=STORES.slice(0,12).map(s=>s[0]);
  openPage(`${pageHead({back:'Bonnen',title:esc(b.s||'Bon'),right:'<button class="dsave" id="bnsave">Bewaar</button>'})}
  <h1 class="ptitle">${isNew?'Bon controleren':'Bon'}</h1>
  ${note?`<p class="pmeta" id="bnnote">${esc(note)}</p>`:''}
  <div class="card bn-chkc" id="bnchk"></div>
  ${pic?`<button class="bn-pic" id="bnpic"><img src="${pic}" alt="Foto van de bon"><span>${ic('search')}Bon vergroten</span></button>`:''}
  <div class="card bn-meta"><label>Winkel</label><div class="bn-st" id="bnst">${known.map(s=>`<button data-s="${esc(s)}" class="${b.s===s?'on':''}">${esc(s)}</button>`).join('')}</div>
    <input type="text" id="bnsx" placeholder="Andere winkel" value="${known.includes(b.s)?'':esc(b.s||'')}">
    <label>Datum</label><input type="date" id="bnd" value="${esc(b.d||'')}"></div>
  <h2 class="bn-h">Regels <small id="bncount"></small></h2>
  <div id="bnrows"></div>
  <div class="bn-adds"><button class="btn sec2" id="bnadd">${ic('plus')}Regel toevoegen</button>
  ${isNew&&x.text!=null&&x.src!=='pdf'?`<button class="btn sec2" id="bnmore">${ic('camera')}Volgend stuk van de bon scannen</button><input type="file" id="bnf3" accept="image/*" hidden><p class="sub" id="bnstat2"></p>`:''}</div>
  <div class="card bn-tot" id="bntots"><div><span>Artikelen</span><b id="bnitems"></b></div><div id="bndiscr"><span>Korting en statiegeld terug</span><b id="bndisc"></b></div>
    <div class="bn-sum"><span>Opgeteld</span><b id="bnsum"></b></div><div><span>Totaal op de bon</span><input type="text" inputmode="decimal" id="bntot" value="${fm(b.tot)}" placeholder="—"></div><p id="bnwarn"></p></div>
  <button class="btn" id="bnsave2">Bon bewaren</button>
  ${isNew?'':`<button class="btn del" id="bndel">Bon verwijderen</button>`}
  ${x.text?`<details class="bn-raw"><summary>Gelezen tekst bekijken</summary><pre>${esc(x.text)}</pre></details>`:''}
  <p class="note">Tip: verbeter je een naam, dan onthoudt de app dat voor de volgende bon.</p>`,{tab:'home'});
  const unitLine=l=>{ const u=lineUnit(l); return u&&l.p>0?perTxt(lineSum(l)/u.n,u.per):'' };
  const rows=()=>{
    $('bnrows').innerHTML=b.l.map((l,i)=>`<div class="bn-row${(l.k||0)>0?' off':''}${l.w?' chk':''}${l.p<0?' neg':''}" data-i="${i}">
      ${strips[l.ri]?`<img class="bn-strip" src="${strips[l.ri]}" alt="Deze regel op de bon">`:''}
      <input class="bn-n" data-f="n" type="text" value="${esc(l.n||'')}" placeholder="Product">
      <div class="bn-nums"><label><span>${l.e==='kg'?'Kilo':'Aantal'}</span><input data-f="q" type="text" inputmode="decimal" value="${l.q!=null?qtx(l.q):''}"></label>
      <label><span>Prijs</span><input data-f="p" type="text" inputmode="decimal" value="${fm(l.p)}" placeholder="0,00"></label>
      <label><span>Korting</span><input data-f="k" type="text" inputmode="decimal" value="${l.k?fm(l.k):''}" placeholder="—"></label>
      <button class="bn-del" data-del="${i}" aria-label="Regel verwijderen">${ic('trash')}</button></div>
      ${l.e==='kg'?'':`<div class="bn-nums bn-size"><label><span>Gram</span><input data-f="g" type="text" inputmode="decimal" value="${l.u==='g'&&l.m>0?qtx(l.m):''}" placeholder="—"></label>
      <label><span>ml</span><input data-f="ml" type="text" inputmode="decimal" value="${l.u==='ml'&&l.m>0?qtx(l.m):''}" placeholder="—"></label>
      <label><span>Stuks per pak</span><input data-f="st" type="text" inputmode="numeric" value="${l.st>0?l.st:''}" placeholder="—"></label></div>`}
      <small class="bn-up">${unitLine(l)}</small>
      ${l.w?`<div class="bn-w">${ic('alert')}<span>Controleer: ${esc(l.w)}</span><button data-okw="${i}">Klopt</button></div>`:''}
      ${l.o&&pk(l.o)!==pk(l.n)?`<small class="bn-o">Op de bon: ${esc(l.o)}</small>`:''}</div>`).join('');
    sums();
  };
  const sums=()=>{
    const t=money($('bntot').value), T=BonParse.totals(b), s=T.sum, flagged=b.l.filter(l=>l.w).length, diff=t!=null?r2(t-s):null, bad=diff!=null&&Math.abs(diff)>.009;
    $('bnitems').textContent=eur(T.items); $('bndisc').textContent=T.disc+T.neg?'− '+eur(T.disc+T.neg):'–'; $('bndiscr').hidden=!(T.disc+T.neg);
    $('bnsum').textContent=eur(s); $('bncount').textContent=(b.l.length?b.l.length+'':'')+(flagged?` · ${flagged} nalopen`:'');
    $('bnwarn').innerHTML=bad?(diff>0?'Er ontbreekt '+eur(diff)+'. Mist er een regel of een prijs?':'Opgeteld is '+eur(-diff)+' meer dan de bon. Staat er een korting niet goed?')
      +` <button class="lnk" id="bnfix">Verschil als regel toevoegen</button>`:(t!=null&&b.l.length?'Klopt met de bon.':'');
    $('bnwarn').className=bad?'warn':'ok';
    // controle bovenaan: in één oogopslag of de bon klopt
    const sub=x.sub, subOk=sub==null?null:(Math.abs(T.items-T.neg-sub)<.009||Math.abs(T.items-sub)<.009);
    const cntN=Math.round(b.l.filter(l=>l.p>0).reduce((a,l)=>a+(l.e?1:(l.q||1)),0)), cntOk=x.cnt==null?null:cntN===x.cnt;
    const items=[];
    if(t==null) items.push(['mid','Totaal op de bon nog niet ingevuld','Vul het onderaan in, dan controleer ik de optelling.']);
    else if(!bad) items.push(['ok','De optelling klopt met de bon',eur(s)+' opgeteld, '+eur(t)+' op de bon.']);
    else items.push(['no','Verschil van '+eur(Math.abs(diff)),'Opgeteld '+eur(s)+', op de bon '+eur(t)+'.'+(flagged?' Kijk eerst naar de '+flagged+' gemarkeerde '+(flagged===1?'regel':'regels')+'.':'')]);
    if(sub!=null) items.push([subOk?'ok':'no','Subtotaal op de bon: '+eur(sub),subOk?'De artikelen kloppen daarmee.':'De artikelen samen zijn '+eur(T.items)+'. Een prijs of regel klopt niet.']);
    if(x.cnt!=null&&!cntOk) items.push(['no','Op de bon staan '+x.cnt+' artikelen','Ik heb er '+cntN+' gevonden. Mist er een regel of klopt een aantal niet?']);
    $('bnchk').innerHTML=items.map(([c,h,t2])=>`<div class="bn-ck ${c}">${ic(c==='ok'?'check':c==='no'?'alert':'info')}<div><b>${esc(h)}</b><span>${esc(t2)}</span></div></div>`).join('');
    $('bnchk').hidden=!isNew&&!bad&&t!=null;
    const fx=$('bnfix'); if(fx) fx.onclick=()=>{ b.l.push(diff>0?{n:'Ontbrekend artikel',o:'',q:1,p:diff,k:0,e:'',w:'zelf toegevoegd voor het verschil, geef het een naam'}:{n:'Korting',o:'',q:1,p:diff,k:0,e:''}); dirty=true; rows() };
  };
  rows();
  $('bnrows').oninput=e=>{ const r=e.target.closest('.bn-row'), f=e.target.dataset.f; if(!r||!f) return; const l=b.l[+r.dataset.i];
    const sz=f==='g'||f==='ml'||f==='st';
    if(f==='n') l.n=e.target.value;
    else if(sz){ const v=money(e.target.value);
      if(f==='st'){ if(v>0) l.st=Math.round(v); else delete l.st }
      else if(v>0){ l.m=v; l.u=f; const other=r.querySelector(`[data-f="${f==='g'?'ml':'g'}"]`); if(other) other.value='' }
      else if(l.u===f){ delete l.m; delete l.u } }
    else { const v=money(e.target.value); l[f]=f==='q'?(v>0?v:1):f==='k'?Math.abs(v||0):v; r.classList.toggle('off',(l.k||0)>0) }
    const up=r.querySelector('.bn-up'); if(up) up.textContent=unitLine(l);
    if(sz){ dirty=true; return }
    if(l.w&&f!=='n'){ delete l.w; r.classList.remove('chk'); const w=r.querySelector('.bn-w'); if(w) w.remove() }
    sums() };
  // nieuwe naam: inhoud uit de naam of van een vorige bon invullen, als die nog leeg is
  $('bnrows').addEventListener('change',e=>{ if(e.target.dataset.f!=='n') return; const r=e.target.closest('.bn-row'); if(!r) return; const l=b.l[+r.dataset.i];
    if(!l||l.e==='kg'||hasSize(l)) return; const z=sizeParse(l.n)||sizeFor(l.n); if(!z) return;
    if(z.m>0&&z.u){l.m=z.m;l.u=z.u} if(z.st>0) l.st=z.st; dirty=true; rows() });
  $('bnrows').onclick=e=>{
    const ok=e.target.closest('[data-okw]'); if(ok){ delete b.l[+ok.dataset.okw].w; dirty=true; rows(); return }
    const st=e.target.closest('.bn-strip'); if(st){ if(typeof openViewer==='function') openViewer(st.src); return }
    const d=e.target.closest('[data-del]'); if(!d) return; b.l.splice(+d.dataset.del,1); dirty=true; rows() };
  $('bnadd').onclick=()=>{ b.l.push(blankLine()); rows(); const ins=$('bnrows').querySelectorAll('.bn-n'); ins[ins.length-1].focus() };
  // lange bon: nog een foto, de regels komen erbij
  if($('bnmore')){ $('bnmore').onclick=()=>$('bnf3').click();
    $('bnf3').onchange=async()=>{ const f=$('bnf3').files[0]; $('bnf3').value=''; if(!f) return;
      const st=t=>{const e=$('bnstat2'); if(e) e.textContent=t};
      const o=await readPhoto(f,st); if(!o) return;
      const off=1000*(1+Object.keys(strips).reduce((a,k)=>Math.max(a,Math.floor(+k/1000)),0));
      let add=o.r.l.map(l=>({...l,ri:l.ri==null?null:l.ri+off}));
      Object.entries(o.strips||{}).forEach(([k,v])=>strips[+k+off]=v);
      // overlap: regels die onderaan de vorige foto al stonden niet dubbel tellen
      const same=(a,c)=>pk(a.o||a.n)===pk(c.o||c.n)&&Math.abs((a.p||0)-(c.p||0))<.005;
      let ov=0; for(let k=Math.min(6,add.length,b.l.length);k>0;k--){ if(add.slice(0,k).every((l,j)=>same(l,b.l[b.l.length-k+j]))){ov=k;break} }
      add=add.slice(ov);
      b.l=b.l.filter(l=>l.n||l.p!=null).concat(add);
      if(o.r.tot!=null){ b.tot=o.r.tot; $('bntot').value=fm(b.tot) }
      if(o.r.sub!=null) x.sub=o.r.sub; if(o.r.cnt!=null) x.cnt=o.r.cnt;
      if(!b.s&&o.r.s) b.s=o.r.s; x.text=(x.text||'')+'\n\n— volgende foto —\n'+o.text;
      const pre=document.querySelector('.bn-raw pre'); if(pre) pre.textContent=x.text;
      dirty=true; st(`${add.length} ${add.length===1?'regel':'regels'} toegevoegd${ov?' ('+ov+' dubbel overgeslagen)':''}.`); rows() } }
  $('bntot').oninput=sums;
  $('bnst').onclick=e=>{ const y=e.target.closest('button[data-s]'); if(!y) return; b.s=y.dataset.s; $('bnsx').value=''; $('bnst').querySelectorAll('button').forEach(z=>z.classList.toggle('on',z===y)) };
  $('bnsx').oninput=()=>{ b.s=$('bnsx').value.trim(); $('bnst').querySelectorAll('button').forEach(y=>y.classList.toggle('on',y.dataset.s===b.s)) };
  if(pic) $('bnpic').onclick=()=>{ if(typeof openViewer==='function') openViewer(pic) };
  let dirty=false; ['bnrows','bntot','bnsx','bnd'].forEach(id=>$(id).addEventListener('input',()=>dirty=true)); $('bnst').addEventListener('click',()=>dirty=true); $('bnadd').addEventListener('click',()=>dirty=true);
  leaveGuard=()=>!dirty||confirm('Je wijzigingen aan deze bon zijn nog niet bewaard. Toch teruggaan?');
  $('rback').onclick=()=>{ if(!leaveGuard()) return; leaveGuard=null; drawMain({back:true}) };
  const doSave=async()=>{
    b.d=$('bnd').value||dkey(new Date()); b.tot=money($('bntot').value);
    b.l=b.l.map(l=>{ const c={...l,n:(l.n||'').trim(),q:l.q>0?l.q:1}; delete c.w; delete c.ri;
      if(!(c.m>0&&c.u)||c.e==='kg'){ delete c.m; delete c.u } if(!(c.st>0)||c.e==='kg') delete c.st; return c }).filter(l=>l.n||(l.p!=null&&l.p!==0));
    // zelf getypt met een oude schrijfwijze ('AH Bananen'): onder de algemene naam bewaren
    b.l.forEach(l=>{ if(!l.n) l.n='Onbekend product'; if(!l.o){ const g=generalName(l.n); if(g&&g!==l.n){ l.o=l.n; l.n=g } } learn(l) });
    if(!b.l.length){ toast('Voeg minstens één regel toe.'); return }
    if(!b.id){ b.id=rid(); b.t=Date.now();
      if(img&&typeof imgDB!=='undefined'&&imgDB){ try{ const id='bon-'+b.id; await imgPut([[id,img]]); b.img='idb:'+id }catch(e){} } }
    const i=bonnen.findIndex(y=>y.id===b.id); if(i>=0) bonnen[i]=b; else bonnen.push(b);
    saveBon(); leaveGuard=null; toast('Bon bewaard: '+b.l.length+(b.l.length===1?' product':' producten')+'.'); view='bon'; drawMain({back:true});
  };
  $('bnsave').onclick=doSave; $('bnsave2').onclick=doSave;
  if(!isNew) $('bndel').onclick=()=>{ if(!confirm('Deze bon verwijderen?')) return; bonnen=bonnen.filter(y=>y.id!==b.id);
    if(b.img&&b.img.startsWith('idb:')&&typeof imgDel==='function') imgDel([b.img.slice(4)]).catch(()=>{});
    saveBon(); leaveGuard=null; toast('Bon verwijderd.'); drawMain({back:true}) };
}

// ---------- dubbele producten: 'AH Bananen' en 'Bananen' zijn hetzelfde; vragen of ze samen moeten ----------
// Een product hernoemen (of samenvoegen met een ander): alle bonregels krijgen de nieuwe naam, de voedingswaarde verhuist mee.
function renameProduct(k,n){
  const nk=pk(n), old=(listProducts().find(p=>p.k===k)||{}).n||(nut[k]&&nut[k].n);
  // de originele schrijfwijze blijft bewaard (l.o) en wordt herkend bij de volgende bon of scan
  bonnen.forEach(b=>b.l.forEach(l=>{ if(pk(l.n)===k){ if(!l.o) l.o=l.n; l.n=n; learn(l) } }));
  if(old&&pk(old)!==nk) alias[pk(old)]=n;
  Object.keys(alias).forEach(a=>{ const v=alias[a]; if(typeof v==='string'?pk(v)===k:v&&pk(v.n)===k){ if(typeof v==='string') alias[a]=n; else v.n=n } });
  saveBon();
  if(nut[k]&&nk!==k){ if(!nut[nk]) nut[nk]={...nut[k],n:n}; delete nut[k]; saveNut() } else if(nut[nk]){ nut[nk].n=n; saveNut() }
  return nk;
}
let notSame=load('cal.notsame',{});
// bekende inhoud van een product: uit de bonnen, de naam of het gescande etiket
const sizeTxt=p=>{ const z=sizeFor(p.n)||sizeParse(p.n)||(nut[p.k]&&nut[p.k].qty?sizeParse(nut[p.k].qty):null); return z?sizeText(z):'' };
const pairK=(a,b)=>[a,b].sort().join('|');
const coreT=n=>[...new Set(toks(n).filter(w=>!STORE_W.has(w)))];
// zelfde woorden zonder winkelmerk en inhoud, of één woord extra ('Lactofree melk' en 'Lactofree halfvolle melk');
// 'kip' en 'kip met rijst' blijven apart (samengesteld product)
function likeSame(a,b){
  if(/(^| )(met|en|of)( |$)/.test(norm(a)+' | '+norm(b))) return false;
  if(sameName(a,b)) return true;
  const x=coreT(a), y=coreT(b); if(!x.length||!y.length) return false;
  const [sm,lg]=x.length<=y.length?[x,y]:[y,x];
  return lg.length-sm.length<=1 && sm.every(w=>lg.includes(w)) && (sm.length>=2||lg.length<=2);
}
// paren die op elkaar lijken en waar je nog geen 'niet hetzelfde' op zei; het product dat je het vaakst kocht houdt zijn naam
function dupes(){
  const ps=listProducts().filter(p=>!SKIP.test(p.k)), out=[], used=new Set();
  for(let i=0;i<ps.length;i++) for(let j=i+1;j<ps.length;j++){
    const a=ps[i], b=ps[j]; if(used.has(a.k)||used.has(b.k)||notSame[pairK(a.k,b.k)]||!likeSame(a.n,b.n)) continue;
    // andere inhoud (cola 1,5 l en blikjes 33 cl) is een ander product: dan niet voorstellen
    const za=sizeTxt(a), zb=sizeTxt(b); if(za&&zb&&za!==zb) continue;
    const keep=(b.obs.length>a.obs.length||(b.obs.length===a.obs.length&&cleanName(b.n).length<cleanName(a.n).length))?b:a, drop=keep===a?b:a;
    out.push({keep,drop}); used.add(a.k); used.add(b.k);
  }
  return out;
}
function mergeDupe(d,done){
  const before=JSON.stringify({bonnen,nut,alias});
  const n=STORE_W.has(norm(String(d.keep.n).split(/\s+/)[0]))&&!STORE_W.has(norm(String(d.drop.n).split(/\s+/)[0]))?d.drop.n.length<d.keep.n.length?d.drop.n:cleanName(d.keep.n):d.keep.n;
  if(n!==d.keep.n) renameProduct(d.keep.k,n);
  renameProduct(d.drop.k,n);
  toast(d.drop.n+' en '+d.keep.n+' zijn nu één product.',()=>{ const o=JSON.parse(before); bonnen=o.bonnen; nut=o.nut; alias=o.alias; saveBon(); saveNut(); done() });
  done();
}
function notDupe(d,done){ notSame[pairK(d.keep.k,d.drop.k)]=1; try{save('cal.notsame',notSame)}catch(e){} done() }

// ---------- één product: prijshistorie, normale prijs en aanbieding checken ----------
function productPage(q){
  const p=q.key?listProducts().find(x=>x.k===q.key):null, bought=p&&p.obs.length;
  openPage(`${pageHead({back:'Producten',title:esc(q.name)})}
  <h1 class="ptitle">${esc(p?p.n:q.name)}</h1>
  <p class="pmeta">${bought?p.obs.length+'× op je bonnen'+(p.obs[0].s?' · laatst bij '+esc(p.obs[0].s):''):p?'Gescand, nog niet op een bon':'Gezocht in je bonnen en de winkelprijzen'}</p>
  ${p?`<div class="bn-pacts"><button class="pri" id="bnshop">${ic('cart')}<span></span></button><button id="bncal">${ic('plus')}Bij calorieën</button></div>
  <div class="card lrows bn-cat"><button class="lrow" id="bncatb"><span class="t">Soort</span><span class="v" id="bncatv"></span>${ic('chevR','ch')}</button><div class="fchips wrap" id="bncat2" hidden></div></div>`:''}
  ${p?`<div class="card bn-ren"><label for="bnren">Naam</label><div class="mk-r"><input type="text" id="bnren" value="${esc(p.n)}" autocomplete="off"><button id="bnrenok">Wijzig</button></div>
    <small>Geef producten die hetzelfde zijn dezelfde naam, dan worden ze samengevoegd. De oude schrijfwijze onthoud ik: staat die op een volgende bon of scan, dan komt het hier terecht.</small>
    ${(()=>{const sp=spellings(p);return sp.length?`<div class="bn-sp"><span>Herkent ook</span>${sp.slice(0,12).map(t=>`<i>${esc(t)}</i>`).join('')}</div>`:''})()}</div>`:''}
  ${p?'<div class="card bn-nut" id="bnnut"></div>':''}
  <div class="card bn-rp" id="bnrpc"></div>
  <div class="card bn-pc" id="bnpc"></div>
`,{tab:'home'});
  $('rback').onclick=()=>drawMain({back:true});
  const z=p&&nut[p.k]&&nut[p.k].qty?nut[p.k].qty:'';
  priceCheck($('bnpc'),{name:p?p.n:q.name,key:p?p.k:'',code:q.code||(p&&nut[p.k]?nut[p.k].code:''),size:q.size||z});
  if(p) drawNut(p);
  rpCard($('bnrpc'),p?p.n:q.name);
  if(p){
    const shopBtn=()=>{ const on=typeof onShop==='function'&&onShop(p.n), b=$('bnshop'); if(!b) return; b.classList.toggle('on',on); b.innerHTML=ic(on?'check':'cart')+'<span>'+(on?'Op je lijst':'Op boodschappenlijst')+'</span>' };
    const cats=()=>{ const c=catOf(p.n); $('bncatv').textContent=catName(c); $('bncat2').innerHTML=AIS().map(a=>`<button data-c="${a[0]}" class="${a[0]===c?'on':''}">${a[2]} ${esc(a[1])}</button>`).join('') };
    $('bncatb').onclick=()=>{ const h=$('bncat2'); h.hidden=!h.hidden; $('bncatb').classList.toggle('open',!h.hidden) };
    shopBtn(); cats();
    $('bnshop').onclick=()=>toShop(p,shopBtn);
    $('bncal').onclick=()=>toCal(p);
    $('bncat2').onclick=e=>{ const b=e.target.closest('button[data-c]'); if(!b||typeof setAisle!=='function') return; setAisle(p.n,b.dataset.c); cats(); $('bncat2').hidden=true; $('bncatb').classList.remove('open'); toast('Staat nu bij '+catName(b.dataset.c)+'.') };
  }
  if(p) $('bnrenok').onclick=()=>{
    const n=$('bnren').value.trim(); if(!n||n===p.n) return; const nk=renameProduct(p.k,n);
    toast('Naam gewijzigd.'); productPage({name:n,key:nk});
  };
}
// voedingswaarde op de productpagina: tonen, scannen, zelf invullen of weghalen
function drawNut(p,form){
  const box=$('bnnut'); if(!box) return; const x=nutOf(p.n);
  if(form){
    const v=(x&&x.v)||{};
    box.innerHTML=`<b class="bn-nh">Voedingswaarde invullen</b><p class="sub">Per 100 g of ml, zoals op de verpakking.</p>
      <div class="mk-grid">${NROWS.map(([k,n,u])=>`<label><span>${n.replace('waarvan ','')} <small>${u}</small></span><input type="number" inputmode="decimal" step="any" data-k="${k}" value="${v[k]!=null?+(+v[k]).toFixed(1):''}"></label>`).join('')}</div>
      <div class="pbtn"><button class="pri" id="bnnok">Bewaren</button><button id="bnnno">Annuleer</button></div>`;
    $('bnnno').onclick=()=>drawNut(p);
    $('bnnok').onclick=()=>{
      const v2={}; box.querySelectorAll('[data-k]').forEach(i=>v2[i.dataset.k]=nv(parseFloat(String(i.value).replace(',','.'))));
      if(v2.kcal==null){toast('Vul in elk geval de calorieën in.');return}
      const o=nut[p.k]||{}; nut[p.k]={n:p.n,code:o.code||'',brand:o.brand||'',qty:o.qty||'',v:v2,serving:o.serving||null,own:true,t:Date.now()}; saveNut();
      toast('Voedingswaarde bewaard.'); drawNut(p);
    };
    return;
  }
  const scanB=`<button id="bnnscan">${ic('barcode')}${x?'Opnieuw scannen':'Scan de streepjescode'}</button>`;
  if(!x){
    box.innerHTML=`<b class="bn-nh">Voedingswaarde</b><p class="sub">Nog niet bekend. Scan de streepjescode, dan bewaar ik de voedingswaarden bij dit product.</p>
      <div class="pbtn">${scanB}<button id="bnnself">${ic('edit')}Zelf invullen</button></div>`;
  }else{
    box.innerHTML=`<b class="bn-nh">Voedingswaarde <small>per 100 g of ml</small></b>
      <table class="mk-tab"><tbody>${NROWS.map(([k,n,u,sub])=>x.est&&x.v[k]==null?'':`<tr class="${sub?'sub':''}"><th>${n}</th><td>${x.est&&x.v[k]!=null?'± ':''}${fmtN(x.v[k],u)}${u==='kcal'&&x.v[k]!=null?' kcal':''}</td></tr>`).join('')}</tbody></table>
      <p class="mk-src">${esc(x.src)}${x.saved&&x.qty?' · '+esc(x.qty):''}</p>
      <div class="pbtn">${scanB}<button id="bnnself">${ic('edit')}${x.saved?'Aanpassen':'Zelf invullen'}</button></div>
      ${x.saved?`<button class="lnk bn-nrm" id="bnndel">${p.obs.length?'Voedingswaarde weghalen':'Verwijder uit Producten'}</button>`:''}`;
    if(x.saved) $('bnndel').onclick=()=>{ delete nut[p.k]; saveNut(); if(p.obs.length) drawNut(p); else { toast('Verwijderd uit Producten.'); drawMain({back:true}) } };
  }
  $('bnnself').onclick=()=>drawNut(p,true);
  $('bnnscan').onclick=()=>{ if(window.markt) markt.open({target:p.n,done:()=>{ const q=listProducts().find(y=>y.k===p.k); if(q) drawNut(q) }}) };
}

window.bon={open,storeTable,storeCsv,parseReceipt,verdict,priceCheck,score,sizeOf,sizeText,sizeParse,packUnit,lineUnit,cjParse,refPrice,
  cjLoad:()=>cjGet(false),richt:n=>rpFor(n),richtStores:()=>rpStores,cjFetch:()=>cjGet(true),cjFind:(q,z)=>cjFind(q,z),cjReady:()=>!!cj,cjInfo,
  names:()=>products().map(p=>p.n), count:()=>listProducts().length,
  catalog:()=>listProducts().map(catItem),nutOf,nutName,generalName,nutAdd,nutAddAll,nutSync,nutLinked,matches:n=>products().map(p=>({n:p.n,sc:score(n,p.n)})).filter(x=>x.sc>=.5).sort((a,b)=>b.sc-a.sc).slice(0,3).map(x=>x.n),aliasOf:o=>alias[pk(o)],_data:()=>({bonnen,alias})};
// pas openen als alle scripts er zijn (anders kan openPage uit nav.js nog ontbreken)
if(location.hash==='#bonnen') addEventListener('DOMContentLoaded',()=>setTimeout(open,0));
})();
