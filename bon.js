// ---------- Kassabonnen: bon scannen, verbeteren, prijzen per product bijhouden en aanbiedingen checken ----------
// De bon wordt op de telefoon gelezen (zelfde Nederlandse tekstherkenning als bij recepten inscannen) en daarna kun je alles verbeteren.
// Prijzen blijven op je telefoon (cal.bonnen). Ter vergelijking haalt de app gratis open prijsdata op:
//  - Open Prices (Open Food Facts): prijzen van precies hetzelfde product, op streepjescode;
//  - Checkjebon: de huidige prijzen van vrijwel alle Nederlandse supermarkten, op naam (één bestand, alleen als je daarom vraagt).
// Gebruikt app.js ($, esc, norm, ic, toast, load, save, dkey, rid), nav.js (openPage, pageHead, showTab),
// recipes.js (ocrNlText, openViewer) en fotos.js (imgPut, imgDB, IMG).
(function(){
const STORES=[['Albert Heijn',/albert\s*heijn|\bah\b|ah\.nl/],['Jumbo',/jumbo/],['Lidl',/\blidl\b/],['Aldi',/\baldi\b/],['Plus',/\bplus\b/],['Dirk',/\bdirk\b/],
  ['Coop',/\bcoop\b/],['Vomar',/vomar/],['Hoogvliet',/hoogvliet/],['DekaMarkt',/deka\s*markt/],['Spar',/\bspar\b/],['Jan Linders',/jan\s*linders/],['Poiesz',/poiesz/],['Picnic',/picnic/],['Ekoplaza',/ekoplaza/]];
const CJ_URL='https://raw.githubusercontent.com/supermarkt/checkjebon/main/data/supermarkets.json', CJ_CACHE='cal-prijzen';
const CJ_NAMES={ah:'Albert Heijn',jumbo:'Jumbo',lidl:'Lidl',aldi:'Aldi',plus:'Plus',dirk:'Dirk',coop:'Coop',vomar:'Vomar',hoogvliet:'Hoogvliet',dekamarkt:'DekaMarkt',deka:'DekaMarkt',spar:'Spar',jan:'Jan Linders',janlinders:'Jan Linders',poiesz:'Poiesz',picnic:'Picnic',ekoplaza:'Ekoplaza'};
const OP_URL='https://prices.openfoodfacts.org/api/v1/prices';
let bonnen=load('cal.bonnen',[]);      // {id,s:winkel,d:'jjjj-mm-dd',tot:bedrag op de bon,img,t,l:[{n:naam,o:gelezen tekst,q:aantal,p:regelprijs,k:korting,e:'kg'|''}]}
let alias=load('cal.bonalias',{});     // gelezen tekst (genormaliseerd) -> jouw naam, geleerd van je verbeteringen
let view='bon', cj=null, cjBusy=null;
const saveBon=()=>{try{save('cal.bonnen',bonnen);save('cal.bonalias',alias)}catch(e){toast('Opslaan lukt niet: de opslag van je telefoon is vol.')}};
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

// ---------- de tekst van een kassabon omzetten in winkel, datum, regels en totaal ----------
const AMT=/-?\d{1,4}[.,]\d{2}(?!\d)/g;
const SKIP=/subtot|\bbtw\b|\bpin\b|pinnen|gepind|betaal|wisselgeld|contant|kassa|terminal|transactie|bonnr|bon nr|klant|bedankt|tot ziens|www\.|\btel\b|telefoon|\bkvk\b|filiaal|openingstijd|air ?miles|spaar|zegel|punten|bespaard|bespaart|uw voordeel|je voordeel|totaal voordeel|voordeel totaal|artikelen|aantal|omschrijving|maestro|v ?pay|visa|mastercard|debit|autoris|auth\.? ?code|merchant|\bpoi\b|periode|leesmethode|kaartnr|bonuskaart|bonus box|token|\bcard\b|retour|wisselgeld|statiegeldbon/;
const TOTAL=/^\W*(totaal|te betalen|total|te voldoen|eindtotaal)\b|\btotaal\b|te betalen/;
const DISC=/bonus|korting|actie|voordeel|aanbieding|\d+\s*%|2e\s*halve|halve prijs|gratis|stapel|coupon|kortingsbon|prijsvoordeel/;
function fixLine(l){
  return l.replace(/[€]/g,' ').replace(/(\d)\s+([,.])\s*(\d{2})(?!\d)/g,'$1$2$3').replace(/(\d)([,.])\s+(\d{2})(?!\d)/g,'$1$2$3').replace(/[|]/g,' ').replace(/\s+/g,' ').trim();
}
function cleanName(s){
  s=s.replace(/[*#_~=<>"“”]+/g,' ').replace(/^\W+/,'').replace(/\s+[A-D0-9]$/,'').replace(/\s+/g,' ').trim();
  if(s&&s===s.toUpperCase()) s=s.toLowerCase();
  return s.charAt(0).toUpperCase()+s.slice(1);
}
function storeOf(text){
  const low=(text||'').toLowerCase(), head=low.split('\n').slice(0,8).join('\n');
  for(const [n,re] of STORES) if(re.test(head)) return n;
  for(const [n,re] of STORES) if(re.test(low)) return n;
  return '';
}
function dateOf(text){
  const re=/\b(\d{1,2})\s*[-\/.]\s*(\d{1,2})\s*[-\/.]\s*(20\d{2}|\d{2})\b/g; let m;
  while((m=re.exec(text||''))){
    const d=+m[1], mo=+m[2], y=m[3].length===2?2000+ +m[3]:+m[3];
    if(d>=1&&d<=31&&mo>=1&&mo<=12&&y>=2015&&y<=2099) return y+'-'+String(mo).padStart(2,'0')+'-'+String(d).padStart(2,'0');
  }
  return '';
}
function parseReceipt(text){
  const lines=[]; let total=null, prev=null, pend=null, done=false;
  for(const raw of String(text||'').replace(/\r/g,'').split('\n')){
    const l=fixLine(raw), low=l.toLowerCase(); if(!l) continue;
    const as=(l.match(AMT)||[]).map(a=>Math.abs(parseFloat(a.replace(',','.')))).filter(a=>a<1000);
    const letters=(l.match(/[a-zà-ÿ]/gi)||[]).length;
    const neg=/-\s*\d+[.,]\d{2}(?!\d)|\d+[.,]\d{2}\s*-(?!\s*\d)/.test(l);
    if(TOTAL.test(low)&&!/subtot/.test(low)&&!/voordeel|korting|bespaar|aantal/.test(low)){ if(as.length){total=as[as.length-1];done=true} pend=null; continue }
    if(done) continue;
    if(SKIP.test(low)){ pend=null; continue }
    // gewicht: 0,512 kg x 2,99 (per kg)
    let m=l.match(/(\d+[.,]\d{1,3})\s*kg\s*[x×*]\s*(\d+[.,]\d{2})/i);
    if(m){ const q=+m[1].replace(',','.'), u=+m[2].replace(',','.');
      if(pend){prev={o:pend,n:pend,q,e:'kg',p:as.length>1?as[as.length-1]:r2(q*u),k:0};lines.push(prev);pend=null}
      else if(prev&&!prev.e&&prev.q===1){prev.q=q;prev.e='kg';if(!prev.p)prev.p=r2(q*u)}
      continue }
    // aantal op een eigen regel: 2 x 0,89 (soms met het regeltotaal erachter)
    m=l.match(/^(\d{1,3})\s*[x×*]\s*(\d+[.,]\d{2})/i);
    if(m&&letters<=3){ const q=+m[1], u=+m[2].replace(',','.'), p=as.length>1?as[as.length-1]:r2(q*u);
      if(pend){prev={o:pend,n:pend,q,p,k:0,e:''};lines.push(prev);pend=null}
      else if(prev){prev.q=q;prev.p=Math.max(p,prev.p||0)}
      continue }
    // korting: hoort bij de regel erboven
    if((DISC.test(low)||neg)&&as.length){ const a=as[as.length-1]; if(prev&&a<=prev.p+.001) prev.k=r2((prev.k||0)+a); pend=null; continue }
    if(letters>=2&&as.length){
      let name=l.slice(0,l.search(/\d{1,4}[.,]\d{2}(?!\d)/)), q=1;
      const mq=name.match(/^\s*(\d{1,2})\s*[x×]?\s+(?=[a-zà-ÿ])/i); if(mq){q=+mq[1];name=name.slice(mq[0].length)}
      name=cleanName(name); if(name.replace(/[^a-z]/gi,'').length<2){ if(pend) name=pend; else continue }
      const p=as[as.length-1];
      if(as.length>1&&q===1){const u=as[0],k=p/u;if(u>0&&k>=2&&Math.abs(k-Math.round(k))<.03)q=Math.round(k)}
      prev={o:name,n:name,q,p,k:0,e:''}; lines.push(prev); pend=null; continue;
    }
    if(letters>=3&&!as.length){ pend=cleanName(l); continue }
    if(letters<2&&as.length===1&&pend){ prev={o:pend,n:pend,q:1,p:as[0],k:0,e:''}; lines.push(prev); pend=null; continue }
  }
  lines.forEach(x=>{const a=alias[pk(x.o)]; if(a) x.n=a});
  return {s:storeOf(text),d:dateOf(text),tot:total,l:lines};
}

// ---------- prijzen per product, uit je eigen bonnen ----------
function observations(){
  const out=[];
  bonnen.forEach(b=>b.l.forEach(l=>{ if(!l.n||!(l.p>0)) return; const q=l.q>0?l.q:1;
    out.push({k:pk(l.n),n:l.n,s:b.s,d:b.d,r:r2(l.p/q),paid:r2(lineSum(l)/q),off:(l.k||0)>0,e:l.e||'',bid:b.id}) }));
  return out.sort((a,b)=>(b.d||'').localeCompare(a.d||''));
}
function products(){
  const m=new Map(); observations().forEach(o=>{ if(!m.has(o.k)) m.set(o.k,{k:o.k,n:o.n,obs:[]}); m.get(o.k).obs.push(o) });
  return [...m.values()].sort((a,b)=>(b.obs[0].d||'').localeCompare(a.obs[0].d||'')||a.n.localeCompare(b.n));
}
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

// ---------- Checkjebon: de prijzen van de supermarkten, één bestand voor alles ----------
async function cjCache(){ try{ return await caches.open(CJ_CACHE) }catch(e){ return null } }
function cjParse(j){
  const out=[], stores=new Set();
  (Array.isArray(j)?j:[]).forEach(st=>{ const code=String(st.n||'').toLowerCase(), name=CJ_NAMES[code.replace(/[^a-z]/g,'')]||(code.charAt(0).toUpperCase()+code.slice(1));
    (st.d||[]).forEach(p=>{ if(p&&p.n&&p.p>0){ out.push({s:name,n:p.n,p:+p.p,z:p.s||''}); stores.add(name) } }) });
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
    cj=d; return cj;
  })();
  try{ return await cjBusy }finally{ cjBusy=null }
}
const cjInfo=()=>load('cal.cjinfo',null);
function cjFind(q,size){
  if(!cj) return [];
  const a=toks(q), need=a.length<=2?1:.67, sz=sizeOf(size||q);
  if(!a.length) return [];
  const hits=[]; for(const p of cj.list){ const sc=score(q,p.n); if(sc>=need) hits.push({...p,sc}) }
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
function priceCheck(box,q){
  const own=observations().filter(o=>q.key?o.k===q.key:score(q.name,o.n)>=.75);
  const S={own,op:null,opErr:false,cj:[]};
  box.innerHTML=`<div class="bp">
    <p class="bp-q">Zie je een aanbieding? Vul de prijzen van het schap in.</p>
    <div class="bp-in"><label><span>Van <small>(doorgestreept)</small></span><input class="bpv" type="text" inputmode="decimal" placeholder="—"></label><label><span>Voor</span><input class="bpp" type="text" inputmode="decimal" placeholder="—"></label></div>
    <div class="bp-vd"></div><div class="bp-base"></div><div class="bp-srcs"></div></div>`;
  const $$=s=>box.querySelector(s);
  const calc=()=>{
    const same=[...S.own.map(o=>o.r),...(S.op||[]).map(o=>o.r)], cjp=S.cj.map(p=>p.p);
    let base=null, how='';
    if(same.length){ base=median(same); how=[S.own.length?S.own.length+'× op je bonnen':'',S.op&&S.op.length?S.op.length+'× in Open Prices':''].filter(Boolean).join(' · ') }
    else if(cjp.length){ base=median(cjp); how='gemiddelde van '+cjp.length+' vergelijkbare producten in de winkels' }
    const low=Math.min(...[...S.own.map(o=>o.paid),...(S.op||[]).map(o=>o.paid),...cjp].filter(x=>x>0));
    return {base,how,low:isFinite(low)?low:null};
  };
  const draw=()=>{
    const {base,how,low}=calc(), now=money($$('.bpp').value), was=money($$('.bpv').value), v=verdict(base,now,was,low);
    $$('.bp-vd').innerHTML=v?`<div class="bp-v ${v.c}"><b>${v.t}</b><span>${v.x}</span>${v.w?`<em>${v.w}</em>`:''}${v.l?`<span>${v.l}</span>`:''}</div>`:'';
    $$('.bp-base').innerHTML=base?`<div class="bp-big"><div><b>${eur(base)}</b><span>normale prijs</span></div>${low?`<div><b>${eur(low)}</b><span>laagste prijs</span></div>`:''}</div><p class="bp-how">${esc(how)}</p>`
      :`<p class="bp-how">${S.op===null&&q.code?'Prijzen opzoeken…':'Nog geen prijzen voor dit product.'}</p>`;
    const own=S.own.slice(0,8).map(o=>`<li><span>${esc(o.s||'Winkel?')} · ${dShort(o.d)}${q.key?'':`<small>${esc(o.n)}</small>`}</span><b>${eur(o.paid)}${o.e?'<small>/kg</small>':''}${o.off?'<i>actie</i>':''}</b></li>`).join('');
    const op=(S.op||[]).slice(0,6).map(o=>`<li><span>${esc(o.s||'Onbekende winkel')} · ${dShort(o.d)}</span><b>${eur(o.paid)}${o.off?'<i>actie</i>':''}</b></li>`).join('');
    const cl=S.cj.slice(0,8).map(p=>`<li><span>${esc(p.s)}<small>${esc(p.n)}${p.z?' · '+esc(p.z):''}</small></span><b>${eur(p.p)}</b></li>`).join('');
    const info=cjInfo();
    $$('.bp-srcs').innerHTML=(own?`<h4>Jouw bonnen</h4><ul class="bp-l">${own}</ul>`:'')+(op?`<h4>Open Prices <small>zelfde streepjescode</small></h4><ul class="bp-l">${op}</ul>`:'')
      +(S.opErr?'<p class="bp-how">Open Prices is nu niet bereikbaar.</p>':'')
      +(cl?`<h4>In de winkels <small>Checkjebon${info?', '+new Date(info.t).toLocaleDateString('nl-NL',{day:'numeric',month:'short'}):''}</small></h4><ul class="bp-l">${cl}</ul>`
        :cj?'<p class="bp-how">Niet gevonden in de winkelprijzen. Probeer een kortere naam.</p>'
        :`<button class="btn ghost bp-cj">${ic('down')}Vergelijk met winkelprijzen</button><p class="bp-how">Haalt eenmalig de prijzen van 12 supermarkten op (Checkjebon, gratis, een paar MB). Daarna werkt het ook zonder internet.</p>`);
    const b=$$('.bp-cj'); if(b) b.onclick=async()=>{ b.disabled=true; b.textContent='Ophalen…';
      try{ await cjGet(true); S.cj=cjFind(q.name,q.size); draw() }catch(e){ console.error(e); b.disabled=false; b.textContent='Opnieuw proberen'; toast('Winkelprijzen ophalen lukt nu niet. Controleer je internet.') } };
  };
  $$('.bpp').oninput=draw; $$('.bpv').oninput=draw;
  draw();
  cjGet(false).then(d=>{ if(d){S.cj=cjFind(q.name,q.size);draw()} }).catch(()=>{});
  if(q.code) opGet(q.code).then(x=>{S.op=x;draw()}).catch(e=>{console.warn(e);S.op=[];S.opErr=true;draw()}); else S.op=[];
}

// ---------- scherm Kassabonnen ----------
function open(){ view=view||'bon'; drawMain() }
function drawMain(o={}){
  const info=cjInfo(), ps=products(), spent=bonnen.reduce((a,b)=>a+bonSum(b),0);
  openPage(`${pageHead({back:'Start',title:'Kassabonnen'})}
  <h1 class="ptitle">Kassabonnen</h1>
  <p class="pmeta">Scan je bon, verbeter wat niet goed gelezen is, en zie of een aanbieding echt goedkoper is.</p>
  <div class="card bn-scan"><div class="pbtn"><button class="pri" id="bncam">${ic('camera')}Bon scannen</button><button id="bnlib">${ic('image')}Kies foto</button></div>
    <button class="lnk bn-self" id="bnself">Of typ een bon zelf in</button><p class="sub" id="bnstat"></p></div>
  <input type="file" id="bnf1" accept="image/*" capture="environment" hidden><input type="file" id="bnf2" accept="image/*" hidden>
  <div class="card bn-chk"><b>${ic('tag')}Aanbieding checken</b><div class="mk-r"><input type="search" id="bnq" placeholder="Welk product? bijv. halfvolle melk" enterkeyhint="search" autocomplete="off"></div><div id="bnqr"></div>
    <button class="lnk" id="bnmkt">${ic('barcode')}Of scan de streepjescode</button></div>
  <div class="segc" id="bnview"><button data-v="bon" class="${view==='bon'?'on':''}">Bonnen<span>${bonnen.length?' '+bonnen.length:''}</span></button><button data-v="prod" class="${view==='prod'?'on':''}">Producten<span>${ps.length?' '+ps.length:''}</span></button></div>
  <div id="bnlist"></div>
  <p class="note">${bonnen.length?'Samen '+eur(spent)+' op '+bonnen.length+(bonnen.length===1?' bon':' bonnen')+'. ':''}Bonnen en prijzen blijven op je telefoon.<br>
  Winkelprijzen: ${info?'Checkjebon, '+info.s+' winkels, bijgewerkt '+new Date(info.t).toLocaleDateString('nl-NL',{day:'numeric',month:'long'})+'. ':'nog niet opgehaald. '}<button class="lnk" id="bncj">${info?'Bijwerken':'Ophalen'}</button></p>`,{tab:'home',keep:o.keep,back:o.back});
  try{history.replaceState(null,'',location.pathname+location.search+'#bonnen')}catch(e){}
  $('rback').onclick=()=>showTab('home',{anim:'pop'});
  $('bncam').onclick=()=>$('bnf1').click(); $('bnlib').onclick=()=>$('bnf2').click();
  $('bnf1').onchange=()=>scan($('bnf1').files[0]); $('bnf2').onchange=()=>scan($('bnf2').files[0]);
  $('bnself').onclick=()=>edit({id:'',s:'',d:dkey(new Date()),tot:null,l:[{n:'',o:'',q:1,p:null,k:0,e:''}]},'');
  $('bnmkt').onclick=()=>{ if(window.markt) markt.open() };
  $('bnview').onclick=e=>{const b=e.target.closest('button[data-v]'); if(!b) return; view=b.dataset.v; $('bnview').querySelectorAll('button').forEach(x=>x.classList.toggle('on',x===b)); drawList()};
  $('bncj').onclick=async()=>{ const b=$('bncj'); b.textContent='Ophalen…'; try{ await cjGet(true); toast('Winkelprijzen bijgewerkt.'); drawMain({keep:true}) }catch(e){ b.textContent='Opnieuw proberen'; toast('Ophalen lukt nu niet. Controleer je internet.') } };
  $('bnq').oninput=suggest; $('bnq').onkeydown=e=>{if(e.key==='Enter'){const v=$('bnq').value.trim(); if(v) productPage({name:v})}};
  drawList();
  // eens per week de winkelprijzen verversen, als je ze al eens hebt opgehaald
  if(info&&Date.now()-info.t>7*864e5&&navigator.onLine!==false) cjGet(true).catch(()=>{});
}
function suggest(){
  const v=$('bnq').value.trim(), box=$('bnqr'); if(!v){box.innerHTML='';return}
  const own=products().map(p=>({p,sc:score(v,p.n)})).filter(x=>x.sc>=.5).sort((a,b)=>b.sc-a.sc).slice(0,5);
  box.innerHTML=`<div class="mk-hl">${own.map(x=>`<button data-k="${esc(x.p.k)}"><span>${esc(x.p.n)}</span><b>${eur(x.p.obs[0].paid)}</b></button>`).join('')}
    <button data-q="1"><span>Zoek “${esc(v)}” in alle prijzen</span>${ic('chevR')}</button></div>`;
  box.onclick=e=>{const b=e.target.closest('button'); if(!b) return; if(b.dataset.k){const p=products().find(x=>x.k===b.dataset.k); if(p) productPage({name:p.n,key:p.k})} else productPage({name:v})};
}
function drawList(){
  const box=$('bnlist'); if(!box) return;
  if(view==='prod'){
    const ps=products();
    box.innerHTML=ps.length?`<div class="card lrows">${ps.map(p=>{const o=p.obs[0],b=median(p.obs.map(x=>x.r));
      return `<button class="lrow" data-k="${esc(p.k)}"><span class="t">${esc(p.n)}<small>${p.obs.length}× gekocht · laatst ${eur(o.paid)}${o.e?'/kg':''}${o.s?' bij '+esc(o.s):''}</small></span><span class="v">${eur(b)}</span>${ic('chevR','ch')}</button>`}).join('')}</div>
      <p class="note">Rechts staat de normale prijs: het midden van wat je ervoor betaalde zonder korting.</p>`
      :'<div class="card emptyst"><b>Nog geen producten</b><p>Scan een bon, dan zie je hier per product wat het kostte.</p></div>';
    box.onclick=e=>{const b=e.target.closest('button[data-k]'); if(!b) return; const p=ps.find(x=>x.k===b.dataset.k); if(p) productPage({name:p.n,key:p.k})};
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
async function scan(f){
  $('bnf1').value=''; $('bnf2').value=''; if(!f) return;
  const st=t=>{const e=$('bnstat'); if(e) e.textContent=t};
  st('Bon lezen… De eerste keer laadt de app de Nederlandse taaldata.');
  let img=''; try{ img=await shrink(f) }catch(e){}
  try{
    const text=await ocrNlText(f,st), r=parseReceipt(text);
    if(!r.l.length&&r.tot==null){ st('Ik kon geen regels met prijzen lezen. Probeer een scherpere foto, plat en recht van boven, of typ de bon zelf in.'); return }
    edit({id:'',s:r.s,d:r.d||dkey(new Date()),tot:r.tot,l:r.l.length?r.l:[{n:'',o:'',q:1,p:null,k:0,e:''}]},img,
      `Ik las ${r.l.length} ${r.l.length===1?'regel':'regels'}${r.s?' van '+r.s:''}. Vergelijk ze met de bon en tik op een veld om het te verbeteren.`);
  }catch(e){ console.error(e); st('Lezen is niet gelukt. De eerste keer heb je internet nodig. Probeer het opnieuw of typ de bon zelf in.') }
}

// ---------- bon bekijken en verbeteren ----------
function edit(b,img,note){
  const isNew=!b.id, pic=img||(b.img&&typeof IMG!=='undefined'&&b.img.startsWith('idb:')?IMG.get(b.img.slice(4)):'')||'';
  const known=STORES.slice(0,12).map(s=>s[0]);
  openPage(`${pageHead({back:'Bonnen',title:esc(b.s||'Bon'),right:'<button class="dsave" id="bnsave">Bewaar</button>'})}
  <h1 class="ptitle">${isNew?'Bon controleren':'Bon'}</h1>
  ${note?`<p class="pmeta">${esc(note)}</p>`:''}
  ${pic?`<button class="bn-pic" id="bnpic"><img src="${pic}" alt="Foto van de bon"><span>${ic('search')}Bon vergroten</span></button>`:''}
  <div class="card bn-meta"><label>Winkel</label><div class="bn-st" id="bnst">${known.map(s=>`<button data-s="${esc(s)}" class="${b.s===s?'on':''}">${esc(s)}</button>`).join('')}</div>
    <input type="text" id="bnsx" placeholder="Andere winkel" value="${known.includes(b.s)?'':esc(b.s||'')}">
    <label>Datum</label><input type="date" id="bnd" value="${esc(b.d||'')}"></div>
  <h2 class="bn-h">Regels <small id="bncount"></small></h2>
  <div id="bnrows"></div>
  <button class="btn sec2" id="bnadd">${ic('plus')}Regel toevoegen</button>
  <div class="card bn-tot"><div><span>Opgeteld</span><b id="bnsum"></b></div><div><span>Totaal op de bon</span><input type="text" inputmode="decimal" id="bntot" value="${fm(b.tot)}" placeholder="—"></div><p id="bnwarn"></p></div>
  <button class="btn" id="bnsave2">Bon bewaren</button>
  ${isNew?'':`<button class="btn del" id="bndel">Bon verwijderen</button>`}
  <p class="note">Tip: verbeter je een naam, dan onthoudt de app dat voor de volgende bon.</p>`,{tab:'home'});
  const rows=()=>{
    $('bnrows').innerHTML=b.l.map((l,i)=>`<div class="bn-row${(l.k||0)>0?' off':''}" data-i="${i}">
      <input class="bn-n" data-f="n" type="text" value="${esc(l.n||'')}" placeholder="Product">
      <div class="bn-nums"><label><span>${l.e==='kg'?'Kilo':'Aantal'}</span><input data-f="q" type="text" inputmode="decimal" value="${l.q!=null?qtx(l.q):''}"></label>
      <label><span>Prijs</span><input data-f="p" type="text" inputmode="decimal" value="${fm(l.p)}" placeholder="0,00"></label>
      <label><span>Korting</span><input data-f="k" type="text" inputmode="decimal" value="${l.k?fm(l.k):''}" placeholder="—"></label>
      <button class="bn-del" data-del="${i}" aria-label="Regel verwijderen">${ic('trash')}</button></div>
      ${l.o&&pk(l.o)!==pk(l.n)?`<small class="bn-o">Op de bon: ${esc(l.o)}</small>`:''}</div>`).join('');
    sums();
  };
  const sums=()=>{
    const s=bonSum(b), t=money($('bntot').value);
    $('bnsum').textContent=eur(s); $('bncount').textContent=b.l.length?b.l.length+'':'';
    $('bnwarn').textContent=t!=null&&Math.abs(t-s)>.009?(t>s?'Er ontbreekt '+eur(t-s)+'. Mist er een regel of een prijs?':'Opgeteld is '+eur(s-t)+' meer dan de bon. Staat er een korting niet goed?'):(t!=null&&b.l.length?'Klopt met de bon.':'');
    $('bnwarn').className=t!=null&&Math.abs(t-s)>.009?'warn':'ok';
  };
  rows();
  $('bnrows').oninput=e=>{ const r=e.target.closest('.bn-row'), f=e.target.dataset.f; if(!r||!f) return; const l=b.l[+r.dataset.i];
    if(f==='n') l.n=e.target.value; else { const v=money(e.target.value); l[f]=f==='q'?(v>0?v:1):f==='k'?Math.abs(v||0):v; r.classList.toggle('off',(l.k||0)>0) }
    sums() };
  $('bnrows').onclick=e=>{ const d=e.target.closest('[data-del]'); if(!d) return; b.l.splice(+d.dataset.del,1); dirty=true; rows() };
  $('bnadd').onclick=()=>{ b.l.push({n:'',o:'',q:1,p:null,k:0,e:''}); rows(); const ins=$('bnrows').querySelectorAll('.bn-n'); ins[ins.length-1].focus() };
  $('bntot').oninput=sums;
  $('bnst').onclick=e=>{ const x=e.target.closest('button[data-s]'); if(!x) return; b.s=x.dataset.s; $('bnsx').value=''; $('bnst').querySelectorAll('button').forEach(y=>y.classList.toggle('on',y===x)) };
  $('bnsx').oninput=()=>{ b.s=$('bnsx').value.trim(); $('bnst').querySelectorAll('button').forEach(y=>y.classList.toggle('on',y.dataset.s===b.s)) };
  if(pic) $('bnpic').onclick=()=>{ if(typeof openViewer==='function') openViewer(pic) };
  let dirty=false; ['bnrows','bntot','bnsx','bnd'].forEach(id=>$(id).addEventListener('input',()=>dirty=true)); $('bnst').addEventListener('click',()=>dirty=true); $('bnadd').addEventListener('click',()=>dirty=true);
  leaveGuard=()=>!dirty||confirm('Je wijzigingen aan deze bon zijn nog niet bewaard. Toch teruggaan?');
  $('rback').onclick=()=>{ if(!leaveGuard()) return; leaveGuard=null; drawMain({back:true}) };
  const doSave=async()=>{
    b.d=$('bnd').value||dkey(new Date()); b.tot=money($('bntot').value);
    b.l=b.l.map(l=>({...l,n:(l.n||'').trim(),q:l.q>0?l.q:1})).filter(l=>l.n||l.p>0);
    b.l.forEach(l=>{ if(!l.n) l.n='Onbekend product'; if(l.o&&pk(l.o)!==pk(l.n)) alias[pk(l.o)]=l.n });
    if(!b.l.length){ toast('Voeg minstens één regel toe.'); return }
    if(!b.id){ b.id=rid(); b.t=Date.now();
      if(img&&typeof imgDB!=='undefined'&&imgDB){ try{ const id='bon-'+b.id; await imgPut([[id,img]]); b.img='idb:'+id }catch(e){} } }
    const i=bonnen.findIndex(x=>x.id===b.id); if(i>=0) bonnen[i]=b; else bonnen.push(b);
    saveBon(); leaveGuard=null; toast('Bon bewaard: '+b.l.length+(b.l.length===1?' product':' producten')+'.'); view='bon'; drawMain({back:true});
  };
  $('bnsave').onclick=doSave; $('bnsave2').onclick=doSave;
  if(!isNew) $('bndel').onclick=()=>{ if(!confirm('Deze bon verwijderen?')) return; bonnen=bonnen.filter(x=>x.id!==b.id);
    if(b.img&&b.img.startsWith('idb:')&&typeof imgDel==='function') imgDel([b.img.slice(4)]).catch(()=>{});
    saveBon(); leaveGuard=null; toast('Bon verwijderd.'); drawMain({back:true}) };
}

// ---------- één product: prijshistorie, normale prijs en aanbieding checken ----------
function productPage(q){
  const p=q.key?products().find(x=>x.k===q.key):null;
  openPage(`${pageHead({back:'Kassabonnen',title:esc(q.name)})}
  <h1 class="ptitle">${esc(p?p.n:q.name)}</h1>
  <p class="pmeta">${p?p.obs.length+'× op je bonnen'+(p.obs[0].s?' · laatst bij '+esc(p.obs[0].s):''):'Gezocht in je bonnen en de winkelprijzen'}</p>
  ${p?`<div class="card bn-ren"><label>Naam</label><div class="mk-r"><input type="text" id="bnren" value="${esc(p.n)}"><button id="bnrenok">Wijzig</button></div><small>Zelfde product onder een andere naam? Geef het dezelfde naam, dan worden ze samengevoegd.</small></div>`:''}
  <div class="card bn-pc" id="bnpc"></div>`,{tab:'home'});
  $('rback').onclick=()=>drawMain({back:true});
  priceCheck($('bnpc'),{name:p?p.n:q.name,key:p?p.k:'',code:q.code||'',size:q.size||''});
  if(p) $('bnrenok').onclick=()=>{
    const n=$('bnren').value.trim(); if(!n||n===p.n) return;
    bonnen.forEach(b=>b.l.forEach(l=>{ if(pk(l.n)===p.k){ if(l.o) alias[pk(l.o)]=n; l.n=n } })); saveBon();
    toast('Naam gewijzigd.'); productPage({name:n,key:pk(n)});
  };
}

window.bon={open,parseReceipt,verdict,priceCheck,score,sizeOf,cjParse,_data:()=>({bonnen,alias})};
if(location.hash==='#bonnen') setTimeout(open,0);
})();
