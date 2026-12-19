// ---------- Waar is je boodschappenlijst het goedkoopst? Het rekenwerk, zonder scherm ----------
// Per product op je lijst zoek ik in elke winkel wat erop lijkt (de winkelprijzen van Checkjebon en de aanbiedingen die vandaag gelden),
// reken uit hoeveel pakken je nodig hebt en wat dat kost (een actie als '2 voor €2,50' alleen als je er ook 2 nodig hebt),
// en kies per winkel het goedkoopste dat echt bij je product past. Daarna: totaal per winkel, alleen eerlijk vergelijken over
// producten die bij alle getoonde winkels te vinden zijn, en de beste verdeling over meerdere winkels.
// Pure functies: de app (prijsvergelijk.js) en node (tests/lijstprijs.test.js) gebruiken hetzelfde. De woordvergelijking
// gebruikt aanbod.js ook, zodat 'melk' overal hetzelfde betekent.
(function(root){
'use strict';
const BP=root.BonParse||(typeof require==='function'?require('./bonparse.js'):null);
const r2=n=>Math.round(n*100)/100;
const nrm=s=>String(s||'').toLowerCase().normalize('NFD').replace(/[̀-ͯ]/g,'').replace(/[^a-z0-9,.;+'& ]/g,' ').replace(/\s+/g,' ').trim();

// ---------- namen vergelijken: 'melk' op je lijst hoort bij 'AH Halfvolle melk 1 l', maar niet bij 'melkchocolade' ----------
const STOP=new Set(['ah','jumbo','lidl','aldi','plus','dirk','coop','vomar','spar','de','het','een','en','met','van','per','stuk','stuks','st','g','gr','gram','kg','ml','l','cl','liter','x','pak','zak','fles','blik','pot','bak','doos','bio','biologisch','huismerk','alle','soorten','smaken','varianten','diverse','verschillende','of','à','a','nieuw','mini','groot','klein','vers','verse']);
// eenvoudige stam: meervoud en dubbele klinkers weg ('tomaten' en 'tomaat' worden allebei 'tomat')
const IRREG={uien:'ui',ei:'eier',eitjes:'eier'};
const stem=w=>{ if(IRREG[w]) return IRREG[w]; let s=/ijs$/.test(w)?w:w.replace(/(tjes|jes|en|s|'s)$/,''); if(s.length<3) s=w; return s.replace(/([aeou])\1/g,'$1') };
const toks0=s=>nrm(s).replace(/[,.;+'&]/g,' ').split(' ').filter(w=>w.length>1&&!STOP.has(w)&&!/^\d+$/.test(w)).map(stem);
const tokMemo=new Map();
const toks=s=>{ s=String(s||''); let v=tokMemo.get(s); if(!v){ v=toks0(s); if(tokMemo.size>30000) tokMemo.clear(); tokMemo.set(s,v) } return v };
function lev(a,b){ if(Math.abs(a.length-b.length)>1) return 9; let p=Array.from({length:b.length+1},(_,i)=>i);
  for(let i=1;i<=a.length;i++){ const c=[i]; for(let j=1;j<=b.length;j++) c[j]=Math.min(p[j]+1,c[j-1]+1,p[j-1]+(a[i-1]===b[j-1]?0:1)); p=c } return p[b.length] }
// past woord w (van je lijst) bij woord x (van het product)? Samenstellingen eindigen op het hoofdwoord: 'karnemelk' is melk, 'melkchocolade' niet.
const hit=(w,x)=>x===w||(w.length>=4&&x.endsWith(w))||(x.startsWith(w)&&x.length-w.length<=2)||(w.length>=5&&x.length>=5&&lev(w,x)<=1);
// deel van de woorden van je lijst dat in de productnaam terugkomt
function score(list,name){ const a=toks(list), b=toks(name); if(!a.length||!b.length) return 0; return a.filter(w=>b.some(x=>hit(w,x))).length/a.length }
const needOf=q=>toks(q).length<=2?1:.67;
// hoe winkels iets anders noemen dan jij
const SYN={'wc papier':'toiletpapier','wcpapier':'toiletpapier','wc rol':'toiletpapier','wc rollen':'toiletpapier','keukenrol':'keukenpapier','keukenrollen':'keukenpapier'};
const syn=q=>{ const k=nrm(q).replace(/-/g,' '); return SYN[k]||q };
// soorten producten: staat zo'n woord in de productnaam maar niet op je lijst, dan is het waarschijnlijk iets anders
// ('rijstdessert' bij melk, 'kool met appel' bij appels, 'hondenvoer met pasta' bij pasta). Zulke producten komen pas aan bod als er niets beters is.
const TYPE=('dessert pudding vla toetje mousse soep saus dressing chips ijs koek koekje taart cake croissant broodje wafel reep chocolade choco snoep drop '+
  'drank sap smoothie shake drink drinkontbijt limonade siroop kwark yoghurt melk kaas ham worst salade spread pasta spaghetti macaroni rijst noedel mie pizza lasagne '+
  'hond kat hondenvoer kattenvoer brokje snack voeding fruithapje knijpfruit olvarit bonbebe baby maand mnd creamer koffiemelk '+
  'thee boon groente fruit aardbei banaan appel peer kiwi mango ananas sinaasappel citroen framboos bosbes kers perzik abrikoos druif meloen '+
  'tomat komkommer paprika ui knoflook spinazie kool wortel aardappel prei champignon broccoli bloemkool mais erwt sla courgette '+
  'kip kipfilet rund varken gehakt spek bacon zalm tonijn vis garnal kroket frikandel '+
  'peper zout suiker boter margarine olie bloem ei noot pinda rozijn honing jam stroop mosterd mayonaise ketchup azijn '+
  'gratin schotel maaltijd wrap tortilla nasi bami poffertje pannenkoek stroopwafel beschuit cracker toast popcorn ontbijtkoek '+
  'smeerkaas roomkaas kruidenkaas boterham brood pita bol tosti hagelslag pindakaas cornflakes muesli granola havermout cereal '+
  'milk shot gurt protein nectar flips knabbel tortellini ravioli olijv cordonbleu nugget burger schnitzel plantaardig vega vegan veggie ijssalon '+
  'vulling cordon licht lamp bolognese carbonara roerbak tagliatelle penne fusilli '+
  'smaak flavour flavor stengel stick pate cola bier wijn moes vanille pod capsule wasmiddel '+
  'biscuit compote crumble breaker vochtig gevuld gekookt miso '+
  'gebak kano spritsen gevulde lollie lolly ijslollie waterijs '+
  'afwasmiddel wasmiddel middel shampoo douche zeep tandpasta kaars luchtverfrisser reiniger').split(' ').map(stem);
// ook de meervouden: 'groenten' wordt 'groent', 'groente' blijft 'groente'
const TYPES=new Set(TYPE.concat(...TYPE.map(t=>[stem(t+'n'),stem(t+'en'),stem(t+'s')])));
const isType=x=>TYPES.has(x)||TYPE.some(t=>t.length>=3&&x.length>t.length+2&&x.endsWith(t));
// een tweede deel van de naam ('met appel', 'voor in de koffie') zegt waar het bij hoort, niet wat het is
const TAIL=/\s(met|voor|zonder|in|op|uit|à la|a la)\s/;
// hoe goed past een product bij je lijst: hoeveel van je woorden staan in het hoofddeel van de naam, en hoeveel andere soorten producten erin staan
// voor dieren of baby's: alleen als dat op je lijst staat
const PETBABY=/\b(kat|katten|kitten|hond|honden|puppy|whiskas|felix|sheba|gourmet|pedigree|brokjes|baby|adult|kauwstrip|kauwsnack|olvarit|bonbebe|fruithapje|knijpfruit)|katten|honden|voer\b|\d+\s*(m|mnd|maanden)\s*\+|\d+\+\s*(m|mnd|maanden)\b/;
// '0% suiker', 'zonder zout': dat woord zegt wat er níet in zit
const WITHOUT=/\b(0|zonder|minder|weinig|geen|vrij van)\s+(toegevoegde\s+)?[a-z]+/g;
function purity(q,name){
  const a=toks(q), raw=nrm(name).replace(WITHOUT,' '), cut=raw.search(TAIL), head=cut>0?toks(raw.slice(0,cut)):toks(raw), b=toks(name);
  const inHead=a.filter(w=>head.some(x=>hit(w,x))).length, exact=a.filter(w=>head.includes(w)).length;
  let foreign=b.filter(x=>isType(x)&&!a.some(w=>hit(w,x)||hit(x,w))).length;
  if(PETBABY.test(nrm(name))&&!PETBABY.test(nrm(q))) foreign+=2;
  return {inHead,exact,foreign};
}
// samengesteld: een maaltijd, box, pakket, mix of gerecht waar jouw product maar een deel van is ('Kipfilet met groenten', 'Pasta pakket',
// 'Ham kaas croissant'). Daar geldt een aanbieding of prijs niet voor jouw product, dus die tellen niet mee (behalve als je hem zelf kiest).
const COMBO=/\b(box|boxen|pakket|pakketten|mix|mixen|combi|combideal|combinatie|maaltijd|maaltijden|maaltijdbox|maaltijdsalade|menu|kit|set|duo|trio|assorti|assortiment|bundel|bundle|giftbox|cadeau|kerstpakket|schotel|ovenschotel|gerecht|gerechten|salade|slaatje|rauwkost|spread|wrap|wraps|sandwich|sandwiches|tosti|lunch|ontbijtbox|proefpakket|verrassing|actiepakket)\b|\b\w+(box|pakket|mix|schotel|salade|maaltijd)\b/;
function composite(q,name){
  const p=purity(q,name), a=toks(q); if(!a.length) return false;
  if(!p.inHead||p.foreign>0) return true;
  // 'met ...': er zit iets anders bij (behalve een eigenschap als 'met zeezout' of 'met huid')
  const tl=nrm(name).match(/\smet\s+(.+)$/);
  if(tl&&!/^(een\s+)?(snufje\s+)?(zeezout|zout|calcium|vitamine\w*|vezels|huid|been|bot|schil|deksel|dop|klep|tuit|rietje|handvat)\b/.test(tl[1])&&toks(tl[1]).some(x=>!a.some(w=>hit(w,x)))) return true;
  const n=nrm(name).replace(/[^a-z ]/g,' '), qq=nrm(q);
  const m=n.match(COMBO); if(m&&!qq.includes(m[0].trim())&&!a.some(w=>hit(w,stem(m[0].trim())))) return true;
  return false;
}
// geen echte producten: bonnen, statiegeld, testlabels
const JUNK=/voucher|coupon|testsie|verspilmijniet|statiegeld|cadeaukaart|giftcard|tegoed/i;
const junk=c=>!c.offer&&(!(c.p>=.15)||JUNK.test(c.n));

// ---------- inhoud van een pak ----------
// uit '1,5 liter', 'Per 350 g', '330ML', '187 Milliliter', '6 x 0,33 l' of '10 stuks'; staat het er niet bij, dan uit de naam
function sizeOf(z,name){
  const fix=t=>String(t||'').toLowerCase().replace(/milliliters?/g,'ml').replace(/centiliters?/g,'cl').replace(/kilo(gram)?s?\b/g,'kg').replace(/grams?\b/g,'g').replace(/\bper\b/g,' ');
  if(!BP) return null;
  const a=z?BP.sizeFrom(fix(z)):{}, b=name?BP.sizeFrom(fix(name)):{};
  const m=a.m>0?a:b.m>0?b:null, st=a.st>0?a.st:b.st>0?b.st:0;
  if(!m&&!st) return null;
  return {m:m?m.m:0,u:m?m.u:'',st};
}
const kindOf=z=>!z?'':z.m>0?(z.u==='ml'?'ml':'g'):z.st>0?'st':'';

// ---------- zoeken in duizenden producten tegelijk: eerst de woordenlijst, dan de producten ----------
// items: [{s:winkel, n:naam, p:prijs, z:inhoud als tekst, ...}]
function index(items){
  const vocab=new Map();
  items.forEach((it,i)=>{ const ts=toks(it.n); it._t=ts; new Set(ts).forEach(t=>{ let a=vocab.get(t); if(!a) vocab.set(t,a=[]); a.push(i) }) });
  return {items,vocab,keys:[...vocab.keys()],memo:new Map()};
}
// welke woorden uit de woordenlijst passen bij woord w van je lijst (en of dat precies hetzelfde woord is)
function wordHits(ix,w){
  let m=ix.memo.get(w); if(m) return m;
  m=new Map(); for(const x of ix.keys) if(hit(w,x)) m.set(x,x===w); ix.memo.set(w,m); return m;
}
// producten die bij de naam op je lijst passen: {i, sc (deel van je woorden), ex (zoveel woorden precies goed)}
function find(ix,q){
  const a=[...new Set(toks(q))]; if(!a.length||!ix) return [];
  const need=needOf(q), cnt=new Map();
  a.forEach(w=>{ const seen=new Set(); wordHits(ix,w).forEach((exact,x)=>{ ix.vocab.get(x).forEach(i=>{ if(seen.has(i)&&!exact) return;
    let c=cnt.get(i); if(!c) cnt.set(i,c={w:new Set(),ex:new Set()}); c.w.add(w); if(exact) c.ex.add(w); seen.add(i) }) }) });
  const out=[]; cnt.forEach((c,i)=>{ const sc=c.w.size/a.length; if(sc>=need) out.push({i,sc,ex:c.ex.size}) });
  return out;
}

// rangorde van een match: eerst alles van je woorden precies, dan in het hoofddeel van de naam, dan zo min mogelijk andere soorten producten
function rate(ix,q,h){ const c=ix.items[h.i], p=purity(q,c.n); h.ex=Math.min(h.ex,p.exact); h.q=h.ex*4+p.inHead*2-p.foreign*5+h.sc; h.inHead=p.inHead; h.foreign=p.foreign; return h }
// ---------- hoeveel heb je nodig, en hoeveel pakken is dat ----------
// wat op je lijst staat ({g, u:'g'|'ml'|'st'}), of anders de gangbare pakgrootte van wat de winkels hebben
// '2 pakken melk' wordt 2 x de gangbare pakgrootte, zodat 2 blikjes niet goedkoper lijken dan 2 flessen
function target(item,sizes){
  const by={g:[],ml:[],st:[]}; sizes.forEach(z=>{ const k=kindOf(z); if(k) by[k].push(k==='st'?z.st:z.m) });
  const k=['g','ml','st'].sort((a,b)=>by[b].length-by[a].length)[0];
  const med=by[k].length?by[k].sort((a,b)=>a-b)[(by[k].length-1)>>1]:null;
  if(item&&item.g>0){
    if(item.u==='st'){
      // telbare dingen (eieren, flesjes in een sixpack) tellen; anders zoveel keer de gangbare inhoud van één stuk
      const counted=sizes.filter(z=>z.st>0).length;
      if(!sizes.length||counted>=sizes.length*.5) return {v:+item.g,k:'st',own:true};
      const one=sizes.filter(z=>z.m>0).map(z=>({k:z.u==='ml'?'ml':'g',v:z.st>1?z.m/z.st:z.m})), k1=one.filter(x=>x.k==='ml').length*2>one.length?'ml':'g';
      const vs=one.filter(x=>x.k===k1).map(x=>x.v).sort((a,b)=>a-b);
      return vs.length?{v:Math.round(item.g*vs[(vs.length-1)>>1]),k:k1,own:true,n:+item.g}:{v:+item.g,k:'st',own:true};
    }
    return {v:+item.g,k:item.u==='ml'?'ml':'g',own:true};
  }
  return med?{v:med,k,own:false}:null;
}
// een beetje speling: voor 1 liter is een pak van 990 ml genoeg, en voor 500 g is 2 x 300 g ook goed
function packs(t,z){
  if(!t) return 1;
  const k=kindOf(z);
  if(t.k==='st'){ if(z&&z.st>0) return Math.max(1,Math.ceil(t.v/z.st-.1)); return t.own?Math.max(1,Math.round(t.v)):1 }
  if(!k||k==='st') return 1;
  // gram en ml: bij eten maakt dat voor de hoeveelheid weinig uit
  return Math.max(1,Math.min(50,Math.ceil(t.v/z.m-.15)));
}

// past de verpakking bij wat je nodig hebt? Geen inhoud bekend, gram tegenover ml (bananen tegenover bananendrank), of tien piepkleine zakjes: lager
function fitPen(t,z,n){
  if(!t) return 0; if(!z) return 2;
  const k=kindOf(z); let p=0;
  if(k&&k!=='st'&&t.k!=='st'&&k!==t.k) p+=1.5;
  if(t.k==='st'&&!(z.st>0)) p+=1.5;   // je telt stuks (eieren), dit pak heeft geen aantal: waarschijnlijk iets anders
  if(n>4) p+=2;
  return p;
}
// ---------- wat kost het, met de voorwaarden van de actie ----------
// c: {p} gewone prijs per pak, of een aanbieding {now, was, a:{t:'nvoor'|'plus'|'tweede'|'pct'|'eur'|'prijs', n,p,b,f,k}}
function cost(c,n){
  if(!c.offer) return c.p>0?{cost:r2(c.p*n),n,deal:false}:null;
  const a=c.a||{t:'prijs'}, reg=c.was>0?c.was:(c.reg>0?c.reg:null);
  const each=c.now>0?c.now:null;
  if(a.t==='nvoor'&&a.n>1&&a.p>0){
    const g=Math.floor(n/a.n), rest=n%a.n, tip={n:a.n,p:a.p,each:r2(a.p/a.n)};
    if(!g){ return reg?{cost:r2(n*reg),n,deal:false,tip}:{cost:null,n,tip} }
    if(rest&&!reg) return {cost:null,n,tip};
    return {cost:r2(g*a.p+rest*(reg||0)),n,deal:true,used:g*a.n};
  }
  if(a.t==='plus'&&a.b>0){
    const need=a.b+(a.f||0), g=Math.floor(n/need), tip={n:need,txt:a.b+'+'+(a.f||0)+' gratis'};
    if(!reg) return {cost:null,n,tip};
    if(!g) return {cost:r2(n*reg),n,deal:false,tip};
    return {cost:r2((g*a.b+n%need)*reg),n,deal:true,used:g*need};
  }
  if(a.t==='tweede'){
    const tip={n:2,txt:'2e '+(a.p===100?'gratis':a.p===50||!a.p?'halve prijs':a.p+'% korting')};
    if(!reg) return {cost:null,n,tip};
    if(n<2) return {cost:r2(n*reg),n,deal:false,tip};
    const pairs=Math.floor(n/2); return {cost:r2(pairs*reg*(2-(a.p||50)/100)+(n%2)*reg),n,deal:true,used:pairs*2};
  }
  let e=each;
  if(e==null&&reg){ if(a.t==='pct') e=reg*(1-(a.p||0)/100); else if(a.t==='eur') e=Math.max(0,reg-(a.k||0)) }
  if(!(e>0)) return null;
  return {cost:r2(e*n),n,deal:!reg||e<reg};
}

// ---------- alles samen ----------
// items: [{id,name,g,u}]   ix: index() van alle producten en aanbiedingen (offer:true, a, now, was), elk met s (winkel)
// opts: {stores: winkels om te tonen (anders alles), ok(naam, product): extra controle of het hetzelfde soort product is, choice: {naam op je lijst: {winkel: {n: gekozen product} of {x:1} = niet bij deze winkel}}, min: deel van de producten dat een winkel moet hebben om mee te doen}
function compare(items,ix,opts){
  opts=opts||{}; const choice=opts.choice||{}, only=opts.stores&&opts.stores.length?new Set(opts.stores):null;
  const rows=items.map(it=>{
    const key=nrm(it.name), ch=choice[key]||{}, nw=new Set(toks(syn(it.name))).size;
    const q=syn(it.name), hits=find(ix,q).filter(h=>(!only||only.has(ix.items[h.i].s))&&!junk(ix.items[h.i])&&!composite(q,ix.items[h.i].n)&&(!opts.ok||opts.ok(it.name,ix.items[h.i].n))).map(h=>rate(ix,q,h));
    // de beste woordmatch telt: zijn er producten met precies jouw woorden, dan alleen die (geen 'karnemelk' bij 'melk' als er gewone melk is)
    const sizes=new Map(); hits.forEach(h=>{ const c=ix.items[h.i]; if(!sizes.has(h.i)) sizes.set(h.i,c._z===undefined?(c._z=sizeOf(c.z,c.n)):c._z) });
    const top=hits.length?Math.max(...hits.map(h=>h.q)):0;
    const tgt=target(it,hits.filter(h=>h.q>=top-1).map(h=>sizes.get(h.i)).filter(Boolean));
    const per={}, tips={}, byStore=new Map();
    hits.forEach(h=>{ const s=ix.items[h.i].s; if(!byStore.has(s)) byStore.set(s,[]); byStore.get(s).push(h) });
    byStore.forEach((hs,s)=>{
      const pick=ch[s];
      if(pick&&pick.x){ per[s]={none:true,chosen:true}; return }
      const opt=hs.map(h=>{ const c=ix.items[h.i], z=sizes.get(h.i), n=packs(tgt,z), r=cost(c,n);
        return r?{i:h.i,c,z,q:h.q-fitPen(tgt,z,n),ex:h.ex,foreign:h.foreign,...r}:null }).filter(Boolean);
      const best=Math.max(0,...opt.filter(o=>o.cost!=null).map(o=>o.q));
      opt.forEach(o=>{ if(o.tip&&o.c.offer&&(!tips[s]||tips[s].each>o.tip.each)) tips[s]={...o.tip,name:o.c.n,lab:o.c.lab||''} });
      let win=null;
      if(pick&&pick.n){ win=opt.filter(o=>o.cost!=null&&nrm(o.c.n)===nrm(pick.n)).sort((a,b)=>a.cost-b.cost)[0]||null; if(win) win={...win,chosen:true} }
      if(!win){ win=opt.filter(o=>o.cost!=null&&o.q>=best).sort((a,b)=>a.cost-b.cost||b.q-a.q)[0]||null; if(win&&pick&&pick.n) win={...win,lost:pick.n} }
      if(win) per[s]={i:win.i,n:win.c.n,z:win.z,packs:win.n,cost:win.cost,deal:!!win.deal,offer:!!win.c.offer,lab:win.c.lab||'',end:win.c.end||'',src:win.c.src||'',
        unsure:(win.ex<nw||win.foreign>0)&&!win.chosen,chosen:!!win.chosen,lost:win.lost||'',tip:tips[s]&&!win.deal?tips[s]:null};
    });
    // zelf toegevoegd bij een winkel waar ik niets vond (gekozen uit alles van die winkel)
    Object.entries(ch).forEach(([s,pick])=>{ if(per[s]||!pick||pick.x||(only&&!only.has(s))) return;
      const i=ix.items.findIndex(c=>c.s===s&&nrm(c.n)===nrm(pick.n)); if(i<0) return;
      const c=ix.items[i], z=c._z===undefined?(c._z=sizeOf(c.z,c.n)):c._z, n=packs(tgt,z), r=cost(c,n);
      if(r&&r.cost!=null) per[s]={i,n:c.n,z,packs:n,cost:r.cost,deal:!!r.deal,offer:!!c.offer,lab:c.lab||'',end:c.end||'',src:c.src||'',chosen:true,unsure:false} });
    return {id:it.id,name:it.name,key,tgt,per};
  });
  return summarize(rows,opts);
}
const found=(r,s)=>r.per[s]&&!r.per[s].none&&r.per[s].cost!=null;
function summarize(rows,opts){
  opts=opts||{};
  const all=new Set(); rows.forEach(r=>Object.keys(r.per).forEach(s=>{ if(found(r,s)) all.add(s) }));
  const stores=[...all].map(s=>({s,found:rows.filter(r=>found(r,s)).length}));
  const max=Math.max(0,...stores.map(x=>x.found)), min=Math.max(1,Math.ceil(max*(opts.min!=null?opts.min:.75)));
  const main=stores.filter(x=>x.found>=min).map(x=>x.s), few=stores.filter(x=>x.found<min).sort((a,b)=>b.found-a.found);
  const common=rows.filter(r=>main.length&&main.every(s=>found(r,s)));
  const sum=(s,rs)=>r2(rs.reduce((a,r)=>a+(found(r,s)?r.per[s].cost:0),0));
  // schatting voor de hele lijst: wat ontbreekt telt mee voor wat het bij de andere winkels gemiddeld (mediaan) kost
  const med=r=>{ const v=main.filter(s=>found(r,s)).map(s=>r.per[s].cost).sort((a,b)=>a-b); return v.length?v.length%2?v[v.length>>1]:(v[v.length/2-1]+v[v.length/2])/2:null };
  const anyRows=rows.filter(r=>main.some(s=>found(r,s)));
  const rank=main.map(s=>{ const miss=anyRows.filter(r=>!found(r,s));
    return {s,total:sum(s,common),found:rows.filter(r=>found(r,s)).length,all:sum(s,rows),est:r2(sum(s,anyRows)+miss.reduce((a,r)=>a+(med(r)||0),0)),miss:miss.map(r=>r.name),
      deals:common.filter(r=>r.per[s].deal).length} });
  rank.sort((a,b)=>a.total-b.total||b.found-a.found||a.est-b.est);
  const best=rank[0]||null;
  rank.forEach(x=>{ x.diff=best?r2(x.total-best.total):0; x.pct=best&&best.total>0?Math.round((x.total-best.total)/best.total*100):0 });
  // verdelen: per product de goedkoopste winkel, en de beste combinatie van twee winkels
  const cheapest=(r,ss)=>ss.filter(s=>found(r,s)).sort((a,b)=>r.per[a].cost-r.per[b].cost)[0];
  let split=null;
  if(best&&main.length>1&&common.length){
    const pick=common.map(r=>({r,s:cheapest(r,main)})), total=r2(pick.reduce((a,x)=>a+x.r.per[x.s].cost,0));
    const by={}; pick.forEach(x=>(by[x.s]=by[x.s]||[]).push(x.r.name));
    split={total,save:r2(best.total-total),pct:best.total>0?Math.round((best.total-total)/best.total*100):0,stores:Object.keys(by).sort((a,b)=>by[b].length-by[a].length),by,pick:pick.map(x=>({id:x.r.id,s:x.s}))};
    let pair=null;
    for(let i=0;i<main.length;i++) for(let j=i+1;j<main.length;j++){ const ss=[main[i],main[j]];
      const t=r2(common.reduce((a,r)=>a+r.per[cheapest(r,ss)].cost,0)); if(!pair||t<pair.total) pair={stores:ss,total:t} }
    if(pair){ const by2={}; common.forEach(r=>{ const s=cheapest(r,pair.stores); (by2[s]=by2[s]||[]).push(r.name) });
      pair.stores=pair.stores.filter(s=>by2[s]).sort((a,b)=>by2[b].length-by2[a].length); pair.by=by2; pair.save=r2(best.total-pair.total);
      pair.pct=best.total>0?Math.round(pair.save/best.total*100):0; split.pair=pair.stores.length>1&&pair.save>0?pair:null }
  }
  const missing=rows.filter(r=>!main.some(s=>found(r,s))).map(r=>r.name);
  return {rows,rank,few,main,common:common.map(r=>r.id),n:rows.length,nFound:anyRows.length,missing,split};
}
// producten van één winkel om uit te kiezen: eerst wat bij je product past, goedkoopste eerst; met zoekterm alles van die winkel
function options(ix,item,store,q){
  const out=[], qq=(q||'').trim();
  const hs=find(ix,qq||item.name).filter(h=>ix.items[h.i].s===store);
  const raw=qq?nrm(qq):'';
  if(qq&&hs.length<5) ix.items.forEach((c,i)=>{ if(c.s===store&&nrm(c.n).includes(raw)&&!hs.some(h=>h.i===i)) hs.push({i,sc:.5,ex:0}) });
  const sizes=hs.map(h=>{ const c=ix.items[h.i]; return c._z===undefined?(c._z=sizeOf(c.z,c.n)):c._z }).filter(Boolean);
  const tgt=target(item,sizes);
  hs.forEach(h=>{ const c=ix.items[h.i], z=c._z===undefined?(c._z=sizeOf(c.z,c.n)):c._z, n=packs(tgt,z), r=cost(c,n); if(r&&r.cost!=null) out.push({i:h.i,n:c.n,z,packs:n,cost:r.cost,deal:!!r.deal,offer:!!c.offer,lab:c.lab||'',q:h.ex+h.sc}) });
  return out.sort((a,b)=>b.q-a.q||a.cost-b.cost).slice(0,60);
}

// ---------- richtprijs: wat kost jouw product gewoonlijk bij deze winkels ----------
// Per winkel het gewoonste product dat bij je naam past: al je woorden erin, zo min mogelijk extra woorden ('Houdbare', 'Light', 'Gerookte', een merk),
// geen andere soort of samengesteld product. Bij gelijke stand het goedkoopste per kilo, liter of stuk. Geen aanbiedingen: dit is de normale prijs.
// item: {name, g, u} (g/u: de inhoud die je zelf koopt, mag leeg)   ok(naam, product): extra controle op de soort (shop.js productMatch)
const BIO=/\b(bio|biologisch|biologische|eko|fairtrade|premium|excellent|finest|deluxe|selection)\b/;
const END=/(en|s|n|e)$/;
const FILL=new Set(['ca','los','naturel','vers','stuk','per','pak','gram','tros','net','zak','schaal','bakje','kilo','voordeelverpakking'].map(stem));
function unitOf(p,z){ if(!z) return null; if(z.m>0&&(z.u==='g'||z.u==='ml')) return {per:z.u==='g'?'kg':'l',v:r2(p/(z.m/1000))}; if(z.st>0) return {per:'st',v:r2(p/z.st)}; return null }
function plain(ix,item,stores,ok){
  const q=syn(item.name), a=[...new Set(toks(q))], only=stores&&stores.length?new Set(stores):null, out={};
  if(!ix||!a.length) return out;
  const szOf=c=>c._z===undefined?(c._z=sizeOf(c.z,c.n)):c._z;
  const hs=find(ix,q).filter(h=>{ const c=ix.items[h.i]; return (!only||only.has(c.s))&&!c.offer&&!junk(c)&&!composite(q,c.n)&&(!ok||ok(item.name,c.n)) }).map(h=>rate(ix,q,h));
  if(!hs.length) return out;
  // alleen als je zelf weet welke inhoud je koopt, telt de inhoud mee
  const tgt=item&&item.g>0?target(item,hs.map(h=>szOf(ix.items[h.i])).filter(Boolean)):null;
  hs.forEach(h=>{ const c=ix.items[h.i], z=szOf(c), extra=toks(c.n).filter(x=>!FILL.has(x)&&!BIO.test(x)&&!a.some(w=>hit(w,x)||hit(x,w))).length;
    const k=kindOf(z), same=!tgt||!k?0:(k===tgt.k?1:0), u=unitOf(c.p,z);
    // bio, fairtrade of luxe: ook goed, maar niet de gewone prijs. Dezelfde inhoud als wat jij koopt: beter.
    const fancy=BIO.test(nrm(c.n))&&!BIO.test(nrm(q))?2:0, near=same&&tgt&&(k==='st'?z.st:z.m)>0&&Math.abs((k==='st'?z.st:z.m)/tgt.v-1)<=.15?1:0;
    // hetzelfde woord, ook enkelvoud/meervoud ('citroen' en 'citroenen'), telt als precies; 'karnemelk' bij 'melk' niet
    const nt=toks(c.n), ex=a.filter(w=>nt.some(x=>x===w||x.replace(END,'')===w||w.replace(END,'')===x)).length;
    const sc=ex*4+h.inHead*2-h.foreign*5+h.sc-extra*1.5-fancy-(z?0:.25)+same+near, cur=out[c.s];
    const better=!cur||sc>cur.sc+.01||(Math.abs(sc-cur.sc)<=.01&&((u&&cur.u&&u.per===cur.u.per?u.v<cur.u.v:c.p<cur.p)));
    if(better) out[c.s]={n:c.n,p:c.p,z,u,sc,extra,unsure:ex<a.length||h.foreign>0} });
  Object.values(out).forEach(o=>delete o.sc);
  return out;
}

const api={composite,purity,syn,nrm,toks,hit,score,needOf,stem,STOP,sizeOf,kindOf,index,find,target,packs,cost,compare,summarize,options,plain,unitOf};
if(typeof module!=='undefined'&&module.exports) module.exports=api; else root.LijstPrijs=api;
})(typeof self!=='undefined'?self:this);
