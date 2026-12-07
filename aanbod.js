// ---------- Aanbiedingen: folder, schap-etiket of bordje scannen, bewaren en koppelen aan je boodschappenlijst ----------
// Lezen gebeurt op de telefoon (aanbodscan.js + aanbodparse.js); daarna kun je alles verbeteren voor je bewaart.
// Per aanbieding: winkel, einddatum, actie (2 voor X, 1+1 gratis, 2e halve prijs, % korting) en wat je echt per stuk, kilo of liter betaalt.
// Staat iets op je boodschappenlijst dat in de aanbieding is, dan zie je dat op de lijst. De check of het een echte aanbieding is
// vergelijkt met je eigen bonnen en de winkelprijzen van Checkjebon (bon.js). Als de winkelprijzen worden bijgewerkt,
// kijkt de app ook of iets dat je vaak koopt in een winkel goedkoper is geworden (prijsdaling).
// Alles blijft op je telefoon: cal.aanbod (aanbiedingen), cal.aanbodalias (verbeterde namen), cal.cjwatch en cal.cjdrops (prijsdalingen).
// Gebruikt app.js ($, esc, norm, ic, toast, load, save, dkey), nav.js (openPage, pageHead, showTab), shop.js (shop, shopAdd, saveShop, stash),
// recipes.js (rid, openViewer), bon.js (bon), fotos.js (imgPut, imgDel, IMG, imgDB), aanbodscan.js en aanbodparse.js.
(function(){
'use strict';
const STORES=['Albert Heijn','Jumbo','Lidl','Aldi','Plus','Dirk','Coop','Vomar','Hoogvliet','DekaMarkt','Spar','Jan Linders'];
const KINDS=[['prijs','Prijs'],['nvoor','n voor €'],['plus','1+1 / 2+1'],['tweede','2e halve prijs'],['pct','% korting'],['eur','€ korting']];
let offers=load('cal.aanbod',[]);        // {id,s,n,o,d,z:{m,u,st},a:{t,n,p,b,f,k},now,was,end,eg (einddatum geschat),t,img,src:'scan'|'zelf'|'cj',li:[naam op je lijst],unit}
let oalias=load('cal.aanbodalias',{});    // gelezen naam (genormaliseerd) -> jouw naam
let watch=load('cal.cjwatch',{});         // winkel|product -> {p: laatst geziene prijs, t}
let drops=load('cal.cjdrops',[]);         // {k,s,n,z,was,now,q (jouw product),t}
const saveAll=()=>{ try{ save('cal.aanbod',offers); save('cal.aanbodalias',oalias) }catch(e){ toast('Opslaan lukt niet: de opslag van je telefoon is vol.') } };
const r2=n=>Math.round(n*100)/100;
const money=v=>{ const n=parseFloat(String(v==null?'':v).replace(/[€\s]/g,'').replace(',','.')); return isNaN(n)?null:n };
const fm=n=>n==null||isNaN(n)?'':Number(n).toFixed(2).replace('.',',');
const eur=n=>n==null||isNaN(n)?'–':'€ '+fm(n);
const today=()=>dkey(new Date());
const addDays=(d,n)=>{ const x=new Date(d+'T12:00'); x.setDate(x.getDate()+n); return dkey(x) };
const dEnd=d=>{ try{ return new Date(d+'T12:00').toLocaleDateString('nl-NL',{weekday:'short',day:'numeric',month:'short'}) }catch(e){ return d } };
const nk=s=>norm(String(s||''));
const sizeTxt=z=>z&&(z.m>0||z.st>0)?bon.sizeText(z):'';
const sizeIn=t=>{ const z=BonParse.sizeFrom(t||''); return z.m>0||z.st>0?z:null };

// ---------- namen vergelijken: 'melk' op je lijst hoort bij 'AH Halfvolle melk 1 l', maar niet bij 'melkchocolade' ----------
const STOP=new Set(['ah','jumbo','lidl','aldi','plus','dirk','coop','vomar','spar','de','het','een','en','met','van','per','stuk','stuks','st','g','gr','gram','kg','ml','l','cl','liter','x','pak','zak','fles','blik','pot','bak','doos','bio','biologisch','huismerk','alle','soorten','smaken','varianten','diverse','verschillende','of','à','a','nieuw','mini','groot','klein','vers','verse']);
// eenvoudige stam: meervoud en dubbele klinkers weg ('tomaten' en 'tomaat' worden allebei 'tomat')
const stem=w=>{ let s=w.replace(/(tjes|jes|en|s|'s)$/,''); if(s.length<3) s=w; return s.replace(/([aeou])\1/g,'$1') };
const toks=s=>nk(s).replace(/[,.;+'&]/g,' ').split(' ').filter(w=>w.length>1&&!STOP.has(w)&&!/^\d+$/.test(w)).map(stem);
// past woord w (van je lijst) bij woord x (van de aanbieding)? Samenstellingen eindigen op het hoofdwoord: 'karnemelk' is melk, 'melkchocolade' niet.
const hit=(w,x)=>x===w||(w.length>=4&&x.endsWith(w))||(x.startsWith(w)&&x.length-w.length<=2)||(w.length>=5&&x.length>=5&&lev(w,x)<=1);
function lev(a,b){ if(Math.abs(a.length-b.length)>1) return 9; let p=Array.from({length:b.length+1},(_,i)=>i);
  for(let i=1;i<=a.length;i++){ const c=[i]; for(let j=1;j<=b.length;j++) c[j]=Math.min(p[j]+1,c[j-1]+1,p[j-1]+(a[i-1]===b[j-1]?0:1)); p=c } return p[b.length] }
// deel van de woorden van je lijst dat in de naam van de aanbieding terugkomt
function score(list,name){ const a=toks(list), b=toks(name); if(!a.length||!b.length) return 0; return a.filter(w=>b.some(x=>hit(w,x))).length/a.length }
// alle namen waaronder je een aanbieding kunt kennen: de gelezen naam, wat je ervan maakte, en hoe het op je bonnen heet
function namesOf(o){
  const out=[o.n]; const a=oalias[nk(o.o)]; if(a) out.push(a);
  try{ const b=bon.aliasOf(o.o||o.n); if(b) out.push(typeof b==='string'?b:b.n) }catch(e){}
  try{ bon.names().forEach(p=>{ if(BonParse.nameScore(p,o.n)>=.8||BonParse.nameScore(o.n,p)>=.8) out.push(p) }) }catch(e){}
  return [...new Set(out.filter(Boolean))];
}
function matchScore(listName,o){
  if((o.li||[]).includes(nk(listName))) return 2;
  const need=toks(listName).length<=2?1:.67;
  const best=Math.max(0,...namesOf(o).map(n=>score(listName,n)));
  return best>=need?best:0;
}

// ---------- wat je echt betaalt, en of het een echte aanbieding is ----------
const isActive=o=>!o.end||o.end>=today();
// even onthouden binnen één keer tekenen (de lijst vraagt het per product op)
let memo=new Map(), memoT=0;
function calc(o){
  if(Date.now()-memoT>400){ memo=new Map(); memoT=Date.now() }
  const key=JSON.stringify([o.n,o.z,o.a,o.now,o.was]); if(!memo.has(key)) memo.set(key,calc0(o)); return memo.get(key);
}
function calc0(o){
  const ref=bon.refPrice(o.n,sizeTxt(o.z)), ef=AanbodParse.effective(o,ref.base);
  const pu=bon.packUnit(o.z), unit=ef.each!=null&&pu?{v:ef.each/pu.n,per:pu.per}:null;
  let v=null;
  if(ef.each!=null&&ref.base) v=bon.verdict(ref.base,ef.each,o.was,ref.low);
  else if(ef.each!=null&&o.was>0&&o.was>ef.each) v={c:'na',t:'Korting volgens de winkel: '+Math.round((o.was-ef.each)/o.was*100)+'%',x:'Nog geen eigen prijzen om dat te controleren.'};
  return {ef,ref,unit,v};
}
const PER={kg:'kg',l:'liter',st:'stuk'};
const unitTxt=u=>u?eur(u.v)+' per '+PER[u.per]:'';
const short={ok:'Echt',mid:'Klein',no:'Nep',na:'?'};
const pill=v=>v?`<i class="ao-pill ${v.c}">${short[v.c]==='Nep'&&/Duurder/.test(v.t)?'Duurder':short[v.c]}</i>`:'';
function eachTxt(o,c){
  const ef=c.ef; if(ef.each==null) return '';
  const u=c.unit&&!(c.unit.per==='st'&&o.z&&!o.z.m)?unitTxt(c.unit):'', plain=!o.a||o.a.t==='prijs';
  return [ef.need>1?eur(ef.each)+' per stuk bij '+ef.need+' stuks':plain?'':eur(ef.each)+' met korting',u].filter(Boolean).join(' · ');
}

// ---------- boodschappenlijst ----------
const listItems=()=>(typeof shop!=='undefined'?shop:[]).filter(i=>!i.done);
function onList(o){ return listItems().find(i=>matchScore(i.name,o)) }
// de beste aanbieding voor een product op je lijst
function bestFor(name){
  const ms=offers.filter(isActive).map(o=>({o,sc:matchScore(name,o)})).filter(x=>x.sc);
  if(!ms.length) return null;
  ms.sort((a,b)=>b.sc-a.sc||((calc(a.o).ef.each||99)-(calc(b.o).ef.each||99)));
  return {o:ms[0].o,n:ms.length};
}
// regeltje op de lijst (shop.js)
function chip(item){
  if(item.done) return '';
  const b=bestFor(item.name); if(!b) return '';
  const o=b.o;
  return `<button class="ao-chip" data-ao="${esc(o.id)}">${ic('tag')}<span>${esc(o.s||'Aanbieding')}: ${esc(AanbodParse.actionText(o)||eur(calc(o).ef.each))}${b.n>1?' <small>+'+(b.n-1)+'</small>':''}</span></button>`;
}
// melding boven de lijst
function banner(items){
  const n=(items||listItems()).filter(i=>bestFor(i.name)).length;
  return n?`<button class="ao-ban" id="aoban">${ic('tag')}<span><b>${n} ${n===1?'product':'producten'} op je lijst in de aanbieding</b><small>Tik om te zien waar en hoeveel</small></span>${ic('chevR','ch')}</button>`:'';
}
function addToList(o){
  const ef=calc(o).ef, nm=o.n||'Product';
  const it=shopAdd(nm,ef.need>1?ef.need:null,ef.need>1?'st':'',''); if(!it) return;
  o.li=[...new Set([...(o.li||[]),nk(it.name)])]; saveAll(); saveShop();
  toast(nm.charAt(0).toUpperCase()+nm.slice(1)+' op je boodschappenlijst gezet'+(ef.need>1?' ('+ef.need+' stuks voor de actie)':'')+'.');
}
const summary=()=>{ const act=offers.filter(isActive), m=act.filter(o=>onList(o)).length;
  return act.length?act.length+(act.length===1?' aanbieding':' aanbiedingen')+(m?' · '+m+' voor je lijst':''):'Scan een folder, etiket of bordje' };

// ---------- scherm Aanbiedingen ----------
let from='bon';
function open(o){ o=o||{}; if(o.from) from=o.from; cleanup(); drawMain(o) }
function back(){ if(from==='shop') showTab('shop',{anim:'pop'}); else if(from==='home') showTab('home',{anim:'pop'}); else if(window.bon) bon.open(); else showTab('home') }
function cleanup(){
  // verlopen aanbiedingen na 30 dagen weg, prijsdalingen na 14 dagen
  const cut=addDays(today(),-30), n=offers.length; offers=offers.filter(o=>!o.end||o.end>=cut); if(offers.length!==n){ saveAll(); dropImgs() }
  const dc=Date.now()-14*864e5, m=drops.length; drops=drops.filter(d=>d.t>dc); if(drops.length!==m) save('cal.cjdrops',drops);
}
function dropImgs(){ if(typeof imgDel!=='function'||typeof IMG==='undefined') return; const used=new Set(offers.map(o=>o.img).filter(Boolean).map(s=>s.slice(4)));
  const loose=[...IMG.keys()].filter(k=>k.startsWith('ao-')&&!used.has(k)); if(loose.length) imgDel(loose).catch(()=>{}) }
function row(o,showList){
  const c=calc(o), li=showList?onList(o):null;
  return `<div class="ao-row" data-id="${esc(o.id)}"><button class="ao-main" data-open="${esc(o.id)}"><span class="t">${esc(o.n||'Naamloos product')}${sizeTxt(o.z)?` <em>${esc(sizeTxt(o.z))}</em>`:''}
    <small><b>${esc(AanbodParse.actionText(o))}</b>${eachTxt(o,c)?' · '+esc(eachTxt(o,c)):''}</small>
    <small>${o.s?esc(o.s)+' · ':''}${o.end?'t/m '+dEnd(o.end)+(o.eg?' (geschat)':''):'geen einddatum'}${li?' · voor “'+esc(li.name)+'” op je lijst':''}</small></span>${pill(c.v)}</button>
    ${li?`<span class="ao-on" aria-label="Staat op je lijst">${ic('check')}</span>`:`<button class="ao-add" data-add="${esc(o.id)}" aria-label="Op boodschappenlijst">${ic('plus')}</button>`}</div>`;
}
function drawMain(o={}){
  const act=offers.filter(isActive), old=offers.filter(x=>!isActive(x)), mine=act.filter(x=>onList(x));
  const byStore=new Map(); act.forEach(x=>{ const s=x.s||'Andere winkel'; if(!byStore.has(s)) byStore.set(s,[]); byStore.get(s).push(x) });
  const info=bon.cjInfo(), dr=drops.slice().sort((a,b)=>b.t-a.t);
  openPage(`${pageHead({back:from==='shop'?'Boodschappen':from==='home'?'Start':'Kassabonnen',title:'Aanbiedingen'})}
  <h1 class="ptitle">Aanbiedingen</h1>
  <p class="pmeta">Fotografeer een folder, schap-etiket of bordje. Ik lees product, prijs en actie, en laat zien wat het per stuk of per kilo kost.</p>
  <div class="card bn-scan"><div class="pbtn"><button class="pri" id="aocam">${ic('camera')}Aanbieding scannen</button><button id="aolib">${ic('image')}Kies foto</button></div>
    <button class="lnk bn-self" id="aoself">Of vul een aanbieding zelf in</button><p class="sub" id="aostat"></p></div>
  <input type="file" id="aof1" accept="image/*" capture="environment" hidden><input type="file" id="aof2" accept="image/*" hidden>
  ${mine.length?`<h2 class="bn-h">Voor je boodschappenlijst <small>${mine.length}</small></h2><div class="card ao-list">${mine.map(x=>row(x,true)).join('')}</div>`:''}
  <h2 class="bn-h">Alle aanbiedingen <small>${act.length||''}</small></h2>
  ${act.length?[...byStore.entries()].sort((a,b)=>b[1].length-a[1].length).map(([s,xs])=>`<h3 class="ao-st">${esc(s)}</h3><div class="card ao-list">${xs.sort((a,b)=>(a.end||'9').localeCompare(b.end||'9')).map(x=>row(x,true)).join('')}</div>`).join('')
    :'<div class="card emptyst"><div class="eic">'+ic('tag')+'</div><b>Nog geen aanbiedingen</b><p>Houd de telefoon recht voor de folder of het etiket, in goed licht. Een hele folderpagina mag: ik zoek alle aanbiedingen erop.</p></div>'}
  ${old.length?`<p class="note">${old.length} verlopen ${old.length===1?'aanbieding':'aanbiedingen'}. <button class="lnk" id="aoold">Wis verlopen</button></p>`:''}
  <h2 class="bn-h">Prijsdalingen in de winkels <small>${dr.length||''}</small></h2>
  <div class="card ao-list" id="aodrops">${dr.length?dr.map(d=>`<div class="ao-row"><div class="ao-main"><span class="t">${esc(d.n)}${d.z?` <em>${esc(d.z)}</em>`:''}<small><b>${esc(d.s)}: ${eur(d.now)}</b> · was ${eur(d.was)} (−${Math.round((d.was-d.now)/d.was*100)}%)</small><small>Voor “${esc(d.q)}” · ${new Date(d.t).toLocaleDateString('nl-NL',{day:'numeric',month:'short'})}</small></span></div>
      <button class="ao-add" data-drop="${esc(d.k)}" aria-label="Bewaar als aanbieding">${ic('plus')}</button></div>`).join('')
    :`<p class="ao-empty">${Object.keys(watch).length?'Geen prijsdalingen gevonden bij de producten op je lijst en van je bonnen.':'Nog niet gemeten. Ik onthoud de winkelprijzen van je boodschappen en producten van je bonnen, en meld het als er een duidelijk goedkoper wordt.'}</p>`}
    <button class="btn sec2" id="aocj">${ic('down')}${info?'Winkelprijzen bijwerken':'Winkelprijzen ophalen'}</button></div>
  <p class="note">Aanbiedingen en foto's blijven op je telefoon. Prijsdalingen komen uit de open winkelprijzen van Checkjebon${info?' (bijgewerkt '+new Date(info.t).toLocaleDateString('nl-NL',{day:'numeric',month:'long'})+')':''}. Of een aanbieding echt is, vergelijk ik met je eigen bonnen en die winkelprijzen.</p>`,{tab:from==='shop'?'shop':'home',keep:o.keep,back:o.back});
  try{history.replaceState(null,'',location.pathname+location.search+'#aanbod')}catch(e){}
  $('rback').onclick=back;
  $('aocam').onclick=()=>$('aof1').click(); $('aolib').onclick=()=>$('aof2').click();
  $('aof1').onchange=()=>scan($('aof1').files[0]); $('aof2').onchange=()=>scan($('aof2').files[0]);
  $('aoself').onclick=()=>review({s:lastStore(),end:'',eg:true,offers:[blank()]},'','');
  if($('aoold')) $('aoold').onclick=()=>{ const keep=offers; offers=offers.filter(isActive); saveAll(); toast('Verlopen aanbiedingen gewist.',()=>{offers=keep;saveAll();drawMain({keep:true})}); drawMain({keep:true}) };
  $('aocj').onclick=async()=>{ const b=$('aocj'); b.disabled=true; b.textContent='Ophalen…';
    try{ const first=!Object.keys(watch).length; await bon.cjFetch(); if(first) toast('Winkelprijzen opgeslagen. Vanaf de volgende keer zie je hier wat goedkoper is geworden.'); drawMain({keep:true}) }
    catch(e){ console.error(e); b.disabled=false; b.textContent='Opnieuw proberen'; toast('Ophalen lukt nu niet. Controleer je internet.') } };
  const pg=$('pg-detail');
  pg.querySelectorAll('.ao-list').forEach(l=>l.onclick=e=>{
    const a=e.target.closest('[data-add]'); if(a){ const x=offers.find(y=>y.id===a.dataset.add); if(x){ addToList(x); drawMain({keep:true}) } return }
    const d=e.target.closest('[data-drop]'); if(d){ const x=drops.find(y=>y.k===d.dataset.drop); if(x) dropToOffer(x); return }
    const op=e.target.closest('[data-open]'); if(op) detail(op.dataset.open) });
  // winkelprijzen al eens opgehaald: in de achtergrond laden, dan kloppen de oordelen
  if(info&&!bon.cjReady()) bon.cjLoad().then(d=>{ if(d&&$('aocj')) drawMain({keep:true}) }).catch(()=>{});
}
const lastStore=()=>load('cal.aanbodwinkel','');
const blank=()=>({n:'',o:'',d:'',z:{},a:{t:'prijs'},now:null,was:null,w:''});

// ---------- foto lezen ----------
async function scan(f){
  $('aof1').value=''; $('aof2').value=''; if(!f) return;
  const st=t=>{ const e=$('aostat'); if(e) e.textContent=t };
  st('Aanbieding lezen… De eerste keer laadt de app de Nederlandse taaldata.');
  try{
    const res=await aanbodScan.readOffers(f,st,{today:today(),store:lastStore()});
    const r=res.r;
    if(!r.offers.length){ st('Ik kon geen prijs of actie lezen. Ga recht voor het etiket of de folder staan, met goed licht, en probeer het nog eens. Of vul het zelf in.');
      review({s:r.s||lastStore(),end:r.end,eg:!r.end,offers:[blank()]},res.image,res.text,'Ik kon geen aanbieding lezen. Vul hem hieronder zelf in.'); return }
    // eerder verbeterde namen terugzetten
    r.offers.forEach(o=>{ const a=oalias[nk(o.o||o.n)]; if(a){ o.n=a } });
    const n=r.offers.length;
    review({s:r.s||lastStore(),end:r.end,eg:!r.end,offers:r.offers},res.image,res.text,`Ik las ${n} ${n===1?'aanbieding':'aanbiedingen'}${r.s?' van '+r.s:''}. Controleer naam, actie en prijzen.`);
  }catch(e){ console.error(e); if(typeof ocrNl!=='undefined') ocrNl=null; st('Lezen is niet gelukt. De eerste keer heb je internet nodig. Probeer het opnieuw of vul het zelf in.') }
}

// ---------- controleren en verbeteren voor het bewaren ----------
// r: {s, end, eg, offers:[...]}; edit: id van een bewaarde aanbieding die je wijzigt
function review(r,img,text,note,edit){
  const L=r.offers.map(o=>({...o,z:o.z||{},a:{...(o.a||{t:'prijs'})},put:false}));
  let store=r.s||'', end=r.end||addDays(today(),6), eg=!r.end;
  openPage(`${pageHead({back:'Aanbiedingen',title:edit?'Wijzigen':'Controleren',right:'<button class="dsave" id="aosave">Bewaar</button>'})}
  <h1 class="ptitle">${edit?'Aanbieding wijzigen':'Aanbiedingen controleren'}</h1>
  ${note?`<p class="pmeta">${esc(note)}</p>`:''}
  ${img?`<button class="bn-pic" id="aopic"><img src="${img}" alt="Foto"><span>${ic('search')}Foto vergroten</span></button>`:''}
  <div class="card bn-meta"><label>Winkel</label><div class="bn-st" id="aost">${STORES.map(s=>`<button data-s="${esc(s)}" class="${store===s?'on':''}">${esc(s)}</button>`).join('')}</div>
    <input type="text" id="aosx" placeholder="Andere winkel" value="${STORES.includes(store)?'':esc(store)}">
    <label>Geldig tot en met</label><input type="date" id="aoend" value="${esc(end)}"><small class="ao-eg" id="aoeg">${eg?'Geen datum gelezen: ik heb een week aangehouden. Pas aan als dat niet klopt.':''}</small></div>
  <div id="aorows"></div>
  ${edit?'':`<button class="btn sec2" id="aoadd">${ic('plus')}Aanbieding toevoegen</button>`}
  <button class="btn" id="aosave2">${edit?'Bewaren':'Bewaar aanbiedingen'}</button>
  ${edit?`<button class="btn del" id="aodel">Aanbieding verwijderen</button>`:''}
  ${text?`<details class="bn-raw"><summary>Gelezen tekst bekijken</summary><pre>${esc(text)}</pre></details>`:''}
  <p class="note">Tip: verbeter je een naam, dan onthoudt de app dat voor de volgende keer.</p>`,{tab:from==='shop'?'shop':'home'});
  const field=(i,f,lab,val,ph,mode)=>`<label><span>${lab}</span><input data-i="${i}" data-f="${f}" type="text" inputmode="${mode||'decimal'}" value="${esc(String(val==null?'':val))}" placeholder="${ph||'—'}"></label>`;
  const fields=(o,i)=>{ const a=o.a;
    if(a.t==='nvoor') return field(i,'an','Aantal',a.n||'','2','numeric')+field(i,'ap','Voor samen',fm(a.p),'0,00')+field(i,'was','Normaal per stuk',fm(o.was));
    if(a.t==='plus') return field(i,'ab','Betalen',a.b||'','1','numeric')+field(i,'af','Gratis',a.f||'','1','numeric')+field(i,'was','Prijs per stuk',fm(o.was));
    if(a.t==='tweede') return field(i,'ap2','2e % korting',a.p||50,'50','numeric')+field(i,'was','Prijs per stuk',fm(o.was));
    if(a.t==='pct') return field(i,'ap2','% korting',a.p||'','25','numeric')+field(i,'now','Nu (als bekend)',fm(o.now))+field(i,'was','Normaal',fm(o.was));
    if(a.t==='eur') return field(i,'ak','€ korting',fm(a.k),'0,50')+field(i,'now','Nu',fm(o.now))+field(i,'was','Normaal',fm(o.was));
    return field(i,'was','Van (doorgestreept)',fm(o.was))+field(i,'now','Voor',fm(o.now),'0,00');
  };
  const live=(o,i)=>{ const c=calc(o), li=listItems().find(it=>matchScore(it.name,o));
    const et=eachTxt(o,c)||(c.ef.each!=null?eur(c.ef.each):'');
    return `${et?`<b>${esc(et)}</b>`:'<span>Vul de prijs in.</span>'}${c.v?`<span class="ao-v ${c.v.c}">${esc(c.v.t)}</span>`:''}
      ${li?`<span class="ao-li">${ic('check')}Staat op je lijst als “${esc(li.name)}”</span>`:`<label class="ao-put"><input type="checkbox" data-i="${i}" data-f="put" ${o.put?'checked':''}> Ook op mijn boodschappenlijst</label>`}` };
  const rows=()=>{
    $('aorows').innerHTML=L.map((o,i)=>`<div class="bn-row ao-ed${o.w?' chk':''}" data-i="${i}">
      <input class="bn-n" data-i="${i}" data-f="n" type="text" value="${esc(o.n||'')}" placeholder="Product">
      <div class="ao-kinds">${KINDS.map(([k,l])=>`<button data-i="${i}" data-k="${k}" class="${o.a.t===k?'on':''}">${l}</button>`).join('')}</div>
      <div class="bn-nums">${fields(o,i)}</div>
      <div class="bn-nums bn-size"><label><span>Inhoud</span><input data-i="${i}" data-f="z" type="text" value="${esc(sizeTxt(o.z))}" placeholder="bijv. 500 g, 1 l of 6 st"></label><button class="bn-del" data-del="${i}" aria-label="Verwijderen">${ic('trash')}</button></div>
      <div class="ao-live" id="aolv${i}">${live(o,i)}</div>
      ${o.w?`<div class="bn-w">${ic('alert')}<span>Controleer: ${esc(o.w)}</span><button data-okw="${i}">Klopt</button></div>`:''}
      ${o.d?`<small class="bn-o">${esc(o.d)}</small>`:''}</div>`).join('')||'<p class="note">Geen aanbiedingen. Voeg er een toe.</p>';
  };
  rows();
  let dirty=false;
  $('aorows').oninput=e=>{ const f=e.target.dataset.f, i=+e.target.dataset.i; if(!f||isNaN(i)) return; const o=L[i], v=e.target.value; dirty=true;
    if(f==='n') o.n=v; else if(f==='z') o.z=sizeIn(v)||{}; else if(f==='put') o.put=e.target.checked;
    else if(f==='an') o.a.n=Math.round(money(v))||null; else if(f==='ap') { o.a.p=money(v); o.now=o.a.p } else if(f==='ab') o.a.b=Math.round(money(v))||null; else if(f==='af') o.a.f=Math.round(money(v))||null;
    else if(f==='ap2') o.a.p=money(v); else if(f==='ak') o.a.k=money(v); else o[f]=money(v);
    if(f!=='put'){ const lv=$('aolv'+i); if(lv) lv.innerHTML=live(o,i) } };
  $('aorows').addEventListener('change',e=>{ if(e.target.dataset.f==='put'){ L[+e.target.dataset.i].put=e.target.checked; dirty=true } });
  $('aorows').onclick=e=>{
    const k=e.target.closest('[data-k]'); if(k){ const o=L[+k.dataset.i], t=k.dataset.k; if(o.a.t===t) return; const old=o.a;
      o.a={t}; if(t==='nvoor'){ o.a.n=old.n||2; o.a.p=old.t==='nvoor'?old.p:null; o.now=o.a.p } else if(t==='plus'){ o.a.b=1; o.a.f=1; if(o.was==null) o.was=o.now; o.now=null } else if(t==='tweede'){ o.a.p=50; if(o.was==null) o.was=o.now; o.now=null } else if(t==='pct') o.a.p=old.p||25; else if(t==='eur') o.a.k=null;
      if(t==='prijs'&&old.t==='nvoor'&&old.n>0) o.now=r2(old.p/old.n);
      dirty=true; rows(); return }
    const ok=e.target.closest('[data-okw]'); if(ok){ L[+ok.dataset.okw].w=''; rows(); return }
    const d=e.target.closest('[data-del]'); if(d){ L.splice(+d.dataset.del,1); dirty=true; rows() } };
  if($('aoadd')) $('aoadd').onclick=()=>{ L.push(blank()); dirty=true; rows(); const ins=$('aorows').querySelectorAll('.bn-n'); ins[ins.length-1].focus() };
  $('aost').onclick=e=>{ const y=e.target.closest('button[data-s]'); if(!y) return; store=y.dataset.s; $('aosx').value=''; dirty=true; $('aost').querySelectorAll('button').forEach(z=>z.classList.toggle('on',z===y)) };
  $('aosx').oninput=()=>{ store=$('aosx').value.trim(); dirty=true; $('aost').querySelectorAll('button').forEach(y=>y.classList.toggle('on',y.dataset.s===store)) };
  $('aoend').oninput=()=>{ end=$('aoend').value; eg=false; $('aoeg').textContent=''; dirty=true };
  if(img) $('aopic').onclick=()=>{ if(typeof openViewer==='function') openViewer(img) };
  leaveGuard=()=>!dirty||confirm('Je aanbiedingen zijn nog niet bewaard. Toch teruggaan?');
  $('rback').onclick=()=>{ if(!leaveGuard()) return; leaveGuard=null; edit?detail(edit):drawMain({back:true}) };
  const doSave=async()=>{
    const keep=L.filter(o=>(o.n||'').trim()||o.now!=null||o.was!=null);
    if(!keep.length){ toast('Er is niets om te bewaren.'); return }
    if(store) save('cal.aanbodwinkel',store);
    let imgRef='';
    if(img&&!edit&&typeof imgDB!=='undefined'&&imgDB){ try{ const id='ao-'+rid(); await imgPut([[id,img]]); imgRef='idb:'+id }catch(e){} }
    let put=0;
    keep.forEach(o=>{
      const x={id:o.id||rid(),s:store,n:(o.n||'').trim()||'Onbekend product',o:o.o||'',d:o.d||'',z:o.z&&(o.z.m>0||o.z.st>0)?o.z:{},a:o.a,now:o.now,was:o.was,end:end||'',eg:eg?1:0,
        t:o.t||Date.now(),img:o.img||imgRef,src:o.src||(img?'scan':'zelf'),li:o.li||[]};
      if(o.unit) x.unit=o.unit; if(x.a.t==='nvoor') x.now=x.a.p;
      if(o.o&&nk(o.o)!==nk(x.n)) oalias[nk(o.o)]=x.n;
      const i=offers.findIndex(y=>y.id===x.id); if(i>=0) offers[i]=x; else offers.push(x);
      if(o.put&&!onList(x)){ const ef=calc(x).ef, it=shopAdd(x.n,ef.need>1?ef.need:null,ef.need>1?'st':'',''); if(it){ x.li=[...new Set([...x.li,nk(it.name)])]; put++ } }
    });
    saveAll(); if(put) saveShop(); leaveGuard=null;
    toast(keep.length===1?'Aanbieding bewaard.':keep.length+' aanbiedingen bewaard.'+(put?' '+put+' op je lijst gezet.':''));
    if(edit) detail(edit); else drawMain({back:true});
  };
  $('aosave').onclick=doSave; $('aosave2').onclick=doSave;
  if(edit) $('aodel').onclick=()=>{ if(!confirm('Deze aanbieding verwijderen?')) return; offers=offers.filter(y=>y.id!==edit); saveAll(); dropImgs(); leaveGuard=null; toast('Aanbieding verwijderd.'); drawMain({back:true}) };
}

// ---------- één aanbieding ----------
function detail(id){
  const o=offers.find(x=>x.id===id); if(!o){ drawMain({back:true}); return }
  const c=calc(o), li=onList(o), pic=o.img&&o.img.startsWith('idb:')&&typeof IMG!=='undefined'?IMG.get(o.img.slice(4)):'';
  openPage(`${pageHead({back:'Aanbiedingen',title:esc(o.n),right:'<button class="dsave" id="aoed">Wijzig</button>'})}
  <h1 class="ptitle">${esc(o.n)}</h1>
  <p class="pmeta">${o.s?esc(o.s)+' · ':''}${o.end?'t/m '+dEnd(o.end)+(o.eg?' (geschat)':''):'geen einddatum'}${isActive(o)?'':' · verlopen'}</p>
  <div class="card ao-big"><b>${esc(AanbodParse.actionText(o))}</b>${eachTxt(o,c)?`<span>${esc(eachTxt(o,c))}</span>`:''}${sizeTxt(o.z)?`<small>Inhoud: ${esc(sizeTxt(o.z))}</small>`:''}${o.d?`<small>${esc(o.d)}</small>`:''}
    ${o.unit?`<small>Op het etiket: ${eur(o.unit.v)} per ${o.unit.per==='l'?'liter':o.unit.per==='100'?'100 g':'kg'}</small>`:''}</div>
  ${li?`<div class="card ao-onl">${ic('check')}<span>Staat op je boodschappenlijst als “${esc(li.name)}”${c.ef.need>1?'. Voor de actie heb je er '+c.ef.need+' nodig.':'.'}</span></div>`
    :`<button class="btn" id="aoput">${ic('cart')}Op boodschappenlijst${c.ef.need>1?' ('+c.ef.need+' stuks)':''}</button>`}
  <button class="btn sec2" id="aolink">${ic('link')}${(o.li||[]).length?'Koppeling met je lijst wijzigen':'Koppel aan een product op je lijst'}</button>
  ${pic?`<button class="bn-pic" id="aopic"><img src="${pic}" alt="Foto van de aanbieding"><span>${ic('search')}Foto vergroten</span></button>`:''}
  <h2 class="bn-h">Is het een echte aanbieding?</h2>
  <div class="card bn-pc" id="aopc"></div>`,{tab:from==='shop'?'shop':'home'});
  $('rback').onclick=()=>drawMain({back:true});
  $('aoed').onclick=()=>review({s:o.s,end:o.end,eg:o.eg,offers:[o]},'','','',o.id);
  if($('aoput')) $('aoput').onclick=()=>{ addToList(o); detail(id) };
  $('aolink').onclick=()=>linkSheet(o);
  if(pic) $('aopic').onclick=()=>{ if(typeof openViewer==='function') openViewer(pic) };
  const ef=c.ef, note=o.a&&o.a.t!=='prijs'?AanbodParse.actionText(o)+(ef.each!=null?(ef.need>1?': '+eur(ef.each)+' per stuk als je er '+ef.need+' koopt.':': '+eur(ef.each)+' per stuk.'):''):'';
  bon.priceCheck($('aopc'),{name:o.n,key:'',code:'',size:sizeTxt(o.z),was:o.was,now:ef.each,note});
}
function linkSheet(o){
  const items=listItems();
  openSheet(`<h3 style="text-transform:none">Koppel aan je lijst</h3><p>Bij welk product op je boodschappenlijst hoort “${esc(o.n)}”? Dan zie je de aanbieding daar.</p>
  ${items.length?`<div class="fchips wrap" id="aolk">${items.map(i=>`<button data-n="${esc(nk(i.name))}" class="${(o.li||[]).includes(nk(i.name))?'on':''}">${esc(i.name)}</button>`).join('')}</div>`:'<p>Je lijst is leeg.</p>'}
  <button class="btn" id="aolkok" style="margin-top:16px">Klaar</button>`);
  if($('aolk')) $('aolk').onclick=e=>{ const b=e.target.closest('button'); if(!b) return; b.classList.toggle('on') };
  $('aolkok').onclick=()=>{ if($('aolk')) o.li=[...$('aolk').querySelectorAll('button.on')].map(b=>b.dataset.n); saveAll(); closeSheet(); detail(o.id) };
}

// ---------- prijsdalingen uit de winkelprijzen (Checkjebon) ----------
// welke producten ik in de gaten houd: wat op je lijst en in je stash staat, en wat je het vaakst koopt
function watchNames(){
  const out=new Map(), add=n=>{ const k=nk(n); if(k&&toks(n).length&&!out.has(k)) out.set(k,n) };
  listItems().forEach(i=>add(i.name)); (typeof stash!=='undefined'?stash:[]).forEach(s=>add(s.name));
  try{ bon.names().slice(0,40).forEach(add) }catch(e){}
  return [...out.values()].slice(0,80);
}
function cjUpdate(){
  const now=Date.now(), seen=new Set(), found=[];
  watchNames().forEach(q=>{
    // per winkel het best passende product, zodat 'melk' niet tien soorten melk geeft
    const hits=bon.cjFind(q), per=new Map(); hits.forEach(h=>{ if(!per.has(h.s)) per.set(h.s,h) });
    per.forEach(h=>{ const k=h.s+'|'+(h.l||h.n)+'|'+(h.z||''); if(seen.has(k)) return; seen.add(k);
      const prev=watch[k];
      if(prev&&prev.p>0&&h.p<=prev.p*.9&&prev.p-h.p>=.1) found.push({k,s:h.s,n:h.n,z:h.z||'',was:prev.p,now:h.p,q,t:now});
      // de normale prijs onthouden: bij een daling de oude prijs vasthouden (een aanbieding duurt meestal een week of twee)
      watch[k]={p:prev&&h.p<prev.p*.9&&now-prev.t<21*864e5?prev.p:h.p,t:prev&&h.p<prev.p*.9?prev.t:now} }) });
  // oude metingen opruimen
  const ks=Object.keys(watch); if(ks.length>600) ks.sort((a,b)=>watch[a].t-watch[b].t).slice(0,ks.length-600).forEach(k=>delete watch[k]);
  found.forEach(f=>{ drops=drops.filter(d=>d.k!==f.k); drops.push(f) });
  try{ save('cal.cjwatch',watch); save('cal.cjdrops',drops) }catch(e){}
  return found.length;
}
function dropToOffer(d){
  const z=sizeIn(d.z)||{};
  const x={id:rid(),s:d.s,n:d.n,o:'',d:'',z,a:{t:'prijs'},now:d.now,was:d.was,end:addDays(today(),6),eg:1,t:Date.now(),img:'',src:'cj',li:[]};
  offers.push(x); drops=drops.filter(y=>y.k!==d.k); saveAll(); save('cal.cjdrops',drops);
  toast('Bewaard bij je aanbiedingen.'); detail(x.id);
}

window.aanbod={open,chip,banner,summary,cjUpdate,detail:(id,f)=>{ if(f) from=f; detail(id) },score,matchScore,bestFor,_data:()=>({offers,watch,drops})};
if(location.hash==='#aanbod') setTimeout(()=>open({from:'home'}),0);
})();
