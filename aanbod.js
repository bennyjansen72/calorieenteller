// ---------- Aanbiedingen: folder, schap-etiket of bordje scannen, bewaren en koppelen aan je boodschappenlijst ----------
// Lezen gebeurt op de telefoon (aanbodscan.js + aanbodparse.js); daarna kun je alles verbeteren voor je bewaart.
// Per aanbieding: winkel, einddatum, actie (2 voor X, 1+1 gratis, 2e halve prijs, % korting) en wat je echt per stuk, kilo of liter betaalt.
// Staat iets op je boodschappenlijst dat in de aanbieding is, dan zie je dat op de lijst. De check of het een echte aanbieding is
// vergelijkt met je eigen bonnen en de winkelprijzen van Checkjebon (bon.js). Als de winkelprijzen worden bijgewerkt,
// kijkt de app ook of iets dat je vaak koopt in een winkel goedkoper is geworden (prijsdaling).
// Opslag: cal.aanbod (aanbiedingen) en cal.aanbodalias (verbeterde namen) worden gedeeld met je huishouden (samen.js, foto's blijven op je telefoon);
// cal.cjwatch en cal.cjdrops (prijsdalingen) blijven op je telefoon.
// Online aanbiedingen (v4.13): de folders van de supermarkten vooraf, via PrijsProfeet en Firebase (aanbodnet.js, samen.js).
// Bewaard in de cache van de app (cal-aanbodnet), je winkels in cal.aanbodnetwinkels. Op elk scherm met die data staat de bron.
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
const saveAll=()=>{ try{ save('cal.aanbod',offers); save('cal.aanbodalias',oalias) }catch(e){ toast('Opslaan lukt niet: de opslag van je telefoon is vol.') } sharePush('aanbod'); sharePush('aanbodalias') };
// delen met het huishouden (samen.js): de aanbiedingen en verbeterde namen; de foto blijft op de telefoon die hem maakte
shareMap('aanbodalias',()=>oalias,m=>{ oalias=m; try{save('cal.aanbodalias',m)}catch(e){} });
window.SHARED.aanbod={local:['img'], key:o=>[o.s,norm(o.n||''),o.end||''].join('|'), get:()=>offers,
  set:items=>{ const had=new Map(offers.map(o=>[o.id,o]));
    const no=items.map(i=>{ const o=had.get(i.id); return o&&o.img?{...i,img:o.img}:i });
    if(canon(no)===canon(offers)) return; offers=no; try{save('cal.aanbod',offers)}catch(e){} if(!leaveGuard&&!typing()) redraw() }};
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
// De woordvergelijking staat in lijstprijs.js (ook gebruikt voor 'Waar is je lijst het goedkoopst?'), zodat 'melk' overal hetzelfde betekent.
const LP=window.LijstPrijs, toks=LP.toks, hit=LP.hit;
// deel van de woorden van je lijst dat in de naam van de aanbieding terugkomt
function score(list,name){ const a=toks(list), b=toks(name); if(!a.length||!b.length) return 0; return a.filter(w=>b.some(x=>hit(w,x))).length/a.length }
// alle namen waaronder je een aanbieding kunt kennen: de gelezen naam, wat je ervan maakte, en hoe het op je bonnen heet
function namesOf(o){
  if(o.src==='net') return [o.n];
  const out=[o.n]; const a=oalias[nk(o.o)]; if(a) out.push(a);
  try{ const b=bon.aliasOf(o.o||o.n); if(b) out.push(typeof b==='string'?b:b.n) }catch(e){}
  try{ bon.names().forEach(p=>{ if(BonParse.nameScore(p,o.n)>=.8||BonParse.nameScore(o.n,p)>=.8) out.push(p) }) }catch(e){}
  return [...new Set(out.filter(Boolean))];
}
// een aanbieding geldt alleen voor het product zelf, niet voor een maaltijd, box, pakket of gerecht waar het in zit (LijstPrijs.composite)
function matchScore(listName,o){
  if((o.li||[]).includes(nk(listName))) return 2;
  const need=toks(listName).length<=2?1:.67;
  const kind=typeof sameKind==='function'?sameKind:()=>true;
  const best=Math.max(0,...namesOf(o).filter(n=>!LP.composite(LP.syn(listName),n)&&kind(listName,n)).map(n=>score(LP.syn(listName),n)));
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
const eachOf=o=>o.src==='net'?(calc0net(o)||99):(calc(o).ef.each||99);
const calc0net=o=>AanbodParse.effective(o,null).each;
let bfMemo=new Map(), bfKey='';
function matchesFor(name){
  const k=netVer+'|'+offers.length+'|'+today(); if(k!==bfKey||Date.now()-bfT>1500){ bfMemo=new Map(); bfKey=k; bfT=Date.now() }
  if(bfMemo.has(name)) return bfMemo.get(name);
  const ms=offers.filter(isActive).concat(netNow()).map(o=>({o,sc:matchScore(name,o)})).filter(x=>x.sc);
  ms.sort((a,b)=>b.sc-a.sc||(eachOf(a.o)-eachOf(b.o)));
  bfMemo.set(name,ms); return ms;
}
let bfT=0;
function bestFor(name){
  const ms=matchesFor(name);
  if(!ms.length) return null;
  return {o:ms[0].o,n:ms.length,net:ms.some(x=>x.o.src==='net')};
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
  netMaybe();
  const bs=(items||listItems()).map(i=>bestFor(i.name)).filter(Boolean), n=bs.length;
  const shops=new Set(); (items||listItems()).forEach(i=>matchesFor(i.name).forEach(x=>{ if(x.o.s) shops.add(x.o.s) }));
  return n?`<button class="ao-ban" id="aoban">${ic('tag')}<span><b>${n} ${n===1?'product':'producten'} op je lijst in de aanbieding</b><small>${shops.size>1?'Bij '+shops.size+' winkels. ':''}Tik om te zien waar en hoeveel</small></span>${ic('chevR','ch')}</button>${bs.some(b=>b.net)?srcLine():''}`:'';
}
function addToList(o){
  const ef=calc(o).ef, nm=o.n||'Product';
  const it=shopAdd(nm,ef.need>1?ef.need:null,ef.need>1?'st':'',''); if(!it) return;
  o.li=[...new Set([...(o.li||[]),nk(it.name)])]; saveAll(); saveShop();
  toast(nm.charAt(0).toUpperCase()+nm.slice(1)+' op je boodschappenlijst gezet'+(ef.need>1?' ('+ef.need+' stuks voor de actie)':'')+'.');
}
const summary=()=>{ const act=offers.filter(isActive), nn=netNow().length, m=listItems().filter(i=>bestFor(i.name)).length, n=act.length+nn;
  return n?n+(n===1?' aanbieding':' aanbiedingen')+(m?' · '+m+' voor je lijst':''):'Scan een folder, etiket of bordje' };

// ---------- scherm Aanbiedingen ----------
let from='bon';
function open(o){ o=o||{}; if(o.from) from=o.from; cleanup(); drawMain(o); netMaybe() }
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
  view='main';
  const act=offers.filter(isActive), old=offers.filter(x=>!isActive(x));
  // per product op je lijst: de beste aanbieding per winkel (eigen scans en online), goedkoopste eerst
  const forList=listItems().map(i=>{ const per=new Map(); matchesFor(i.name).forEach(x=>{ const k=x.o.s||x.o.id; if(!per.has(k)) per.set(k,x.o) });
    return {i,os:[...per.values()].sort((a,b)=>eachOf(a)-eachOf(b)).slice(0,4)} }).filter(x=>x.os.length);
  const byStore=new Map(); act.forEach(x=>{ const s=x.s||'Andere winkel'; if(!byStore.has(s)) byStore.set(s,[]); byStore.get(s).push(x) });
  const info=bon.cjInfo(), dr=drops.slice().sort((a,b)=>b.t-a.t);
  openPage(`${pageHead({back:from==='shop'?'Boodschappen':from==='home'?'Start':'Producten',title:'Aanbiedingen'})}
  <h1 class="ptitle">Aanbiedingen</h1>
  <p class="pmeta">De folders van je supermarkten staan hieronder, elke ochtend bijgewerkt. In de winkel kun je ook een etiket of bordje fotograferen.</p>
  <input type="file" id="aof1" accept="image/*" capture="environment" hidden><input type="file" id="aof2" accept="image/*" hidden>
  <div class="psearch ao-psq">${ic('search')}<input type="search" id="aoq" placeholder="Zoek een product in alle aanbiedingen" autocomplete="off" autocapitalize="off" enterkeyhint="search" value="${esc(mq)}"></div>
  <div id="aores"></div>
  <div id="aomain">
  ${forList.length?`<h2 class="bn-h">Voor je boodschappenlijst <small>${forList.length}</small></h2>${forList.map(x=>`<h3 class="ao-st">${esc(x.i.name)}</h3><div class="card ao-list">${x.os.map(y=>netOrRow(y,x.i)).join('')}</div>`).join('')}`:''}
  ${netCard()}
  <h2 class="bn-h">In de winkel gescand <small>${act.length||''}</small></h2>
  <div class="card bn-scan"><div class="pbtn"><button class="pri" id="aocam">${ic('camera')}Aanbieding scannen</button><button id="aolib">${ic('image')}Kies foto</button></div>
    <button class="lnk bn-self" id="aoself">Of vul een aanbieding zelf in</button><p class="sub" id="aostat"></p></div>
  ${act.length?[...byStore.entries()].sort((a,b)=>b[1].length-a[1].length).map(([s,xs])=>`<h3 class="ao-st">${esc(s)}</h3><div class="card ao-list">${xs.sort((a,b)=>(a.end||'9').localeCompare(b.end||'9')).map(x=>row(x,true)).join('')}</div>`).join('')
    :netNow().length?'<p class="note">Zie je in de winkel een aanbieding die niet in de folder staat? Fotografeer het etiket of bordje.</p>':'<div class="card emptyst"><div class="eic">'+ic('tag')+'</div><b>Nog geen aanbiedingen</b><p>Houd de telefoon recht voor de folder of het etiket, in goed licht. Een hele folderpagina mag: ik zoek alle aanbiedingen erop.</p></div>'}
  ${old.length?`<p class="note">${old.length} verlopen ${old.length===1?'aanbieding':'aanbiedingen'}. <button class="lnk" id="aoold">Wis verlopen</button></p>`:''}
  <h2 class="bn-h">Prijsdalingen in de winkels <small>${dr.length||''}</small></h2>
  <div class="card ao-list" id="aodrops">${dr.length?dr.map(d=>`<div class="ao-row"><div class="ao-main"><span class="t">${esc(d.n)}${d.z?` <em>${esc(d.z)}</em>`:''}<small><b>${esc(d.s)}: ${eur(d.now)}</b> · was ${eur(d.was)} (−${Math.round((d.was-d.now)/d.was*100)}%)</small><small>Voor “${esc(d.q)}” · ${new Date(d.t).toLocaleDateString('nl-NL',{day:'numeric',month:'short'})}</small></span></div>
      <button class="ao-add" data-drop="${esc(d.k)}" aria-label="Bewaar als aanbieding">${ic('plus')}</button></div>`).join('')
    :`<p class="ao-empty">${Object.keys(watch).length?'Geen prijsdalingen gevonden bij de producten op je lijst en van je bonnen.':'Nog niet gemeten. Ik onthoud de winkelprijzen van je boodschappen en producten van je bonnen, en meld het als er een duidelijk goedkoper wordt.'}</p>`}
    <button class="btn sec2" id="aocj">${ic('down')}${info?'Winkelprijzen bijwerken':'Winkelprijzen ophalen'}</button></div>
  </div>
  <p class="note">${window.samen&&samen.on?'Aanbiedingen deel je met '+esc(samen.name||'je huishouden')+'; foto\'s blijven op je telefoon.':'Aanbiedingen en foto\'s blijven op je telefoon.'} Prijsdalingen komen uit de open winkelprijzen van Checkjebon${info?' (bijgewerkt '+new Date(info.t).toLocaleDateString('nl-NL',{day:'numeric',month:'long'})+')':''}. Of een aanbieding echt is, vergelijk ik met je eigen bonnen en die winkelprijzen.</p>`,{tab:from==='shop'?'shop':'home',keep:o.keep,back:o.back});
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
    const a=e.target.closest('[data-add]'); if(a){ const x=offers.find(y=>y.id===a.dataset.add)||netItems().find(y=>y.id===a.dataset.add); if(x){ addToList(x); drawMain({keep:true}) } return }
    const d=e.target.closest('[data-drop]'); if(d){ const x=drops.find(y=>y.k===d.dataset.drop); if(x) dropToOffer(x); return }
    const op=e.target.closest('[data-open]'); if(op) detail(op.dataset.open) });
  bindNet();
  $('aoq').oninput=()=>{ mq=$('aoq').value; searchAll() }; if(mq.trim().length>=2) searchAll();
  // winkelprijzen al eens opgehaald: in de achtergrond laden, dan kloppen de oordelen
  if(info&&!bon.cjReady()) bon.cjLoad().then(d=>{ if(d&&$('aocj')) drawMain({keep:true}) }).catch(()=>{});
}
// ---------- zoeken in alle aanbiedingen: online folders (deze en volgende week) en wat je zelf scande, over alle winkels ----------
let mq='';
function searchHits(q){
  q=String(q||'').trim(); if(q.length<2) return null;
  const need=toks(q).length<=2?1:.67, d=today();
  const all=netItems().filter(x=>!x.end||x.end>=d).concat(offers.filter(isActive));
  const loose=all.filter(x=>score(q,x.n||'')>=need||nk(x.n).includes(nk(q)));
  // echt het product, niet alleen het woord: bij 'citroen' geen citroenlimonade; vind ik zo niets, dan alles met het woord
  const ok=typeof productMatch==='function'?loose.filter(x=>productMatch(q,x.n||'')):loose;
  return (ok.length?ok:loose).sort((a,b)=>eachOf(a)-eachOf(b)).slice(0,120);
}
function searchAll(){
  const res=$('aores'), mainEl=$('aomain'); if(!res||!mainEl) return;
  const q=mq.trim(), hits=searchHits(q);
  if(!hits){ res.innerHTML=''; mainEl.hidden=false; return }
  mainEl.hidden=true;
  if(!hits.length){ res.innerHTML=`<p class="note">Niets gevonden voor “${esc(q)}”${netItems().length?' in de folders en je eigen scans':''}.</p>`; return }
  // per winkel, de winkel met het goedkoopste product eerst
  const by=new Map(); hits.forEach(x=>{ const s=x.s||'Andere winkel'; if(!by.has(s)) by.set(s,[]); by.get(s).push(x) });
  res.innerHTML=`<p class="pmeta ao-qn">${hits.length===120?'Meer dan 100':hits.length} ${hits.length===1?'aanbieding':'aanbiedingen'} bij ${by.size} ${by.size===1?'winkel':'winkels'}, goedkoopste eerst</p>`
    +[...by.entries()].map(([s,xs])=>`<h3 class="ao-st">${esc(s)} <small>${xs.length}</small></h3><div class="card ao-list">${xs.map(x=>x.src==='net'?netRow(x,onList(x)):row(x,true)).join('')}</div>`).join('')+(hits.some(x=>x.src==='net')?srcLine():'');
  bindRows(res,()=>drawMain({keep:true}));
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
  view='';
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
  view='';
  const o=offers.find(x=>x.id===id)||netItems().find(x=>x.id===id); if(!o){ drawMain({back:true}); return }
  if(o.src==='net') return netDetail(o);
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

// ---------- online aanbiedingen: de folders van de supermarkten, vooraf (aanbodnet.js, samen.js) ----------
const NET=window.AanbodNet||null;
let netStores=load('cal.aanbodnetwinkels',null)||(NET?NET.DEFAULT.slice():[]);
let net={t:0,day:'',rows:{}}, netList=[], netVer=0, netState='', netBusy=null, view='';
const NETC='cal-aanbodnet', NETK='./__aanbodnet.json';
const srcLine=()=>NET?`<p class="ao-src">Aanbiedingen van de supermarkten via <a href="${NET.SOURCE_URL}" target="_blank" rel="noopener">${NET.SOURCE}</a>. Prijzen kunnen afwijken: kijk bij de winkel.</p>`:'';
function setNet(d){
  net={t:d.t||0,day:d.day||'',rows:d.rows||{}}; netList=[];
  netStores.forEach(sk=>(net.rows[sk]||[]).forEach(r=>{ try{ netList.push(NET.unpack(r,sk)) }catch(e){} }));
  netVer++;
}
const netStale=()=>!net.t||NET.isStale(net.t,Date.now());
// alles wat online staat (ook volgende week) en wat er vandaag geldt
const netItems=()=>netStale()?[]:netList;
const netNow=()=>{ const d=today(); return netItems().filter(o=>NET.started(o,d)&&(!o.end||o.end>=d)) };
const netNext=()=>{ const d=today(); return netItems().filter(o=>!NET.started(o,d)) };
async function netCacheLoad(){
  if(!NET||typeof caches==='undefined') return;
  try{ const r=await (await caches.open(NETC)).match(NETK); if(r){ setNet(await r.json()); redraw() } }catch(e){}
}
async function netCacheSave(d){ try{ await (await caches.open(NETC)).put(NETK,new Response(JSON.stringify(d),{headers:{'content-type':'application/json'}})) }catch(e){} }
// ophalen als het nodig is: hooguit eens per drie uur, of als je andere winkels kiest
function netMaybe(force){
  if(!NET||netBusy) return netBusy;
  const last=load('cal.aanbodnetcheck',0);
  if(!force&&!netStale()&&Date.now()-last<3*36e5&&netStores.every(sk=>net.rows[sk]||!(net.n||{})[sk])) return null;
  if(!force&&netState&&netState!=='oud'&&Date.now()-last<10*6e4) return null;   // net mislukt: even wachten
  if(!window.samen||typeof samen.aanbodRead!=='function') return null;   // samen.js laadt als laatste; de timer hieronder probeert het zo opnieuw
  netBusy=(async()=>{
    try{
      save('cal.aanbodnetcheck',Date.now());
      const res=await samen.aanbodRead(m=>{
        const same=m.t===net.t;
        return netStores.filter(sk=>m.s&&m.s[sk]&&(!same||!net.rows[sk])).flatMap(sk=>Array.from({length:m.s[sk].c||0},(_,i)=>sk+'_'+i)) });
      if(res.err){ netState=res.err; return }
      const m=res.meta, rows=m.t===net.t?{...net.rows}:{};
      Object.keys(m.s||{}).forEach(sk=>{ const c=m.s[sk].c||0, ids=Array.from({length:c},(_,i)=>sk+'_'+i);
        if(ids.every(id=>res.docs[id])) rows[sk]=ids.flatMap(id=>{ try{ return JSON.parse(res.docs[id]) }catch(e){ return [] } }) });
      const d={t:m.t,day:m.day,rows}; d.n=Object.fromEntries(Object.entries(m.s||{}).map(([k,v])=>[k,v.n]));
      setNet(d); net.n=d.n; await netCacheSave(d);
      netState=netStale()?'oud':'';
      redraw();
    }catch(e){ console.warn('aanbiedingen online',e); netState='net' }
    finally{ netBusy=null }
  })();
  return netBusy;
}
// na het ophalen het scherm bijwerken dat open staat
function redraw(){
  try{
    if(view==='main'&&location.hash==='#aanbod') drawMain({keep:true});
    else if(view.startsWith('store:')) openStore(view.slice(6),{keep:true});
    else if(typeof tab!=='undefined'&&tab==='shop'&&$('pg-detail').hidden&&typeof renderShop==='function') renderShop();
  }catch(e){}
}
const whenTxt=t=>{ const d=new Date(t), td=new Date(); const same=d.toDateString()===td.toDateString();
  return (same?'vandaag':d.toLocaleDateString('nl-NL',{weekday:'long',day:'numeric',month:'long'}))+' om '+d.toLocaleTimeString('nl-NL',{hour:'2-digit',minute:'2-digit'}) };
const NETMSG={login:'Log in bij Samen delen om de aanbiedingen van de supermarkten te zien. Ze komen elke ochtend binnen.',
  regels:'De online aanbiedingen staan nog niet aan. Plak de nieuwe beveiligingsregels (firestore.rules) in Firebase bij Firestore Database > Regels en kies Publiceren.',
  leeg:'Er zijn nog geen aanbiedingen opgehaald. Zet de dagelijkse ophaalactie aan op GitHub (Actions > Aanbiedingen).',
  net:'Ophalen lukt nu niet. Controleer je internet.',
  oud:'De aanbiedingen zijn ouder dan een dag en worden nu niet getoond. De ophaalactie op GitHub draait waarschijnlijk niet.'};
// per winkel: hoeveel acties, en hoeveel voor je lijst
function listMatchesByStore(){
  const by=new Map();
  listItems().forEach(i=>{ const per=new Map(); matchesFor(i.name).forEach(x=>{ const sk=x.o.s||'?'; if(!per.has(sk)) per.set(sk,x.o) });
    per.forEach((o,sk)=>{ if(!by.has(sk)) by.set(sk,[]); by.get(sk).push({i,o}) }) });
  return by;
}
function netCard(){
  if(!NET) return '';
  const now=netNow(), nx=netNext(), lm=listMatchesByStore();
  const st=netState&&!now.length?netState:netStale()&&net.t?'oud':'';
  const rows=netStores.map(sk=>{ const nm=NET.STORES[sk], a=now.filter(o=>o.sk===sk).length, b=nx.filter(o=>o.sk===sk).length, m=(lm.get(nm)||[]).length;
    return `<button class="lrow" data-store="${esc(sk)}"><span class="lic ao-sic" style="--c:${storeColor(sk)}">${esc(nm.slice(0,2))}</span><span class="t">${esc(nm)}<small>${a?a+(a===1?' actie':' acties'):'Geen acties gevonden'}${b?' · '+b+' volgende week':''}${m?` · <b class="ao-mine">${m} voor je lijst</b>`:''}</small></span>${ic('chevR','ch')}</button>` }).join('');
  return `<h2 class="bn-h">Online in de folders <small>${now.length||''}</small></h2>
  <div class="card lrows ao-net">${st?`<p class="ao-netmsg">${esc(NETMSG[st]||'')}</p>${st==='login'?`<button class="btn sec2" id="aonetlogin">${ic('users')}Naar Samen delen</button>`:''}`:''}
    ${!st||now.length?rows:''}
    <button class="lrow" id="aonetpick"><span class="lic" style="--c:#8e8e93">${ic('edit')}</span><span class="t">Mijn winkels<small>${esc(netStores.map(k=>NET.STORES[k]).join(', ')||'Nog geen winkels gekozen')}</small></span>${ic('chevR','ch')}</button></div>
  ${net.t&&!st?`<p class="note">Bijgewerkt ${esc(whenTxt(net.t))}. <button class="lnk" id="aonetnow">Nu ophalen</button></p>`:''}${now.length||nx.length?srcLine():''}`;
}
const COLORS={albert_heijn:'#00a0e2',jumbo:'#f5b800',lidl:'#0050aa',aldi:'#00205b',plus:'#e2001a',dirk:'#e30613',vomar:'#e4002b',hoogvliet:'#0070b8',dekamarkt:'#e30613',coop:'#f37021',spar:'#00843d',poiesz:'#e2001a',ekoplaza:'#7ab51d'};
const storeColor=sk=>COLORS[sk]||'#ff9500';
function bindNet(){
  const pg=$('pg-detail');
  pg.querySelectorAll('[data-store]').forEach(b=>b.onclick=()=>openStore(b.dataset.store));
  if($('aonetpick')) $('aonetpick').onclick=pickStores;
  if($('aonetnow')) $('aonetnow').onclick=()=>{ $('aonetnow').textContent='Ophalen…'; netState=''; (netMaybe(true)||Promise.resolve()).then(()=>{ if(view==='main') drawMain({keep:true}) }) };
  if($('aonetlogin')) $('aonetlogin').onclick=()=>{ if(window.samen) samen.open(); else toast('Samen delen laadt nog. Probeer het zo nog eens.') };
}
function pickStores(){
  openSheet(`<h3 style="text-transform:none">Mijn winkels</h3><p>Van welke supermarkten wil je de aanbiedingen zien? Hoe minder winkels, hoe sneller het laden gaat.</p>
  <div class="fchips wrap" id="aonps">${Object.entries(NET.STORES).map(([k,n])=>`<button data-k="${k}" class="${netStores.includes(k)?'on':''}">${esc(n)}</button>`).join('')}</div>
  <button class="btn" id="aonpok" style="margin-top:16px">Klaar</button>`);
  $('aonps').onclick=e=>{ const b=e.target.closest('button'); if(b) b.classList.toggle('on') };
  $('aonpok').onclick=()=>{ netStores=[...$('aonps').querySelectorAll('button.on')].map(b=>b.dataset.k); save('cal.aanbodnetwinkels',netStores); closeSheet();
    setNet({...net}); netState=''; drawMain({keep:true}); netMaybe(true) };
}
// een regel voor een online aanbieding (lichter dan row(): duizenden regels, geen prijscheck per regel)
function netRow(o,li){
  const ef=calc0net(o), per=o.a.t==='nvoor'&&ef?eur(ef)+' per stuk':'';
  return `<div class="ao-row" data-id="${esc(o.id)}"><button class="ao-main" data-open="${esc(o.id)}"><span class="t">${esc(o.n)}${o.qty?` <em>${esc(o.qty)}</em>`:''}
    <small><b>${esc(AanbodParse.actionText(o))}</b>${per?' · '+per:''}${o.lp?' · '+esc(o.lprog||'app')+': '+eur(o.lp):''}</small>
    <small>${esc(o.s)} · ${NET.started(o,today())?(o.end?'t/m '+dEnd(o.end)+(o.eg?' (geschat)':''):'zolang het duurt'):'vanaf '+dEnd(o.from)}${li?' · voor “'+esc(li.name)+'” op je lijst':''}</small></span></button>
    ${li?`<span class="ao-on" aria-label="Staat op je lijst">${ic('check')}</span>`:`<button class="ao-add" data-add="${esc(o.id)}" aria-label="Op boodschappenlijst">${ic('plus')}</button>`}</div>`;
}
function bindRows(root,redo){
  root.querySelectorAll('.ao-list').forEach(l=>l.onclick=e=>{
    const a=e.target.closest('[data-add]'); if(a){ const x=offers.find(y=>y.id===a.dataset.add)||netItems().find(y=>y.id===a.dataset.add); if(x){ addToList(x); redo() } return }
    const op=e.target.closest('[data-open]'); if(op) detail(op.dataset.open) });
}
// ---------- weekoverzicht van één winkel ----------
function openStore(sk,o={}){
  view='store:'+sk;
  const nm=NET.STORES[sk]||sk, d=today(), all=netItems().filter(x=>x.sk===sk), now=all.filter(x=>NET.started(x,d)&&(!x.end||x.end>=d)), nx=all.filter(x=>!NET.started(x,d));
  const lm=listMatchesByStore().get(nm)||[];
  // voor jou: wat je vaak koopt of in je Stash staat (niet al op je lijst)
  const listIds=new Set(lm.map(x=>x.o.id)), mine=[];
  watchNames().forEach(q=>{ if(listItems().some(i=>nk(i.name)===nk(q))) return; const need=toks(q).length<=2?1:.67;
    const best=now.filter(x=>!listIds.has(x.id)&&score(q,x.n)>=need&&!LP.composite(q,x.n)).sort((a,b)=>(calc0net(a)||99)-(calc0net(b)||99))[0]; if(best&&!mine.some(m=>m.o.id===best.id)) mine.push({q,o:best}) });
  const cats=new Map(); now.forEach(x=>{ const c=NET.catName(x.cat); if(!cats.has(c)) cats.set(c,[]); cats.get(c).push(x) });
  const ends=[...new Set(now.map(x=>x.end).filter(Boolean))].sort(), endTxt=ends.length?'Meeste acties t/m '+dEnd(ends.reduce((a,b,_,arr)=>arr.filter(x=>x===b).length>arr.filter(x=>x===a).length?b:a)):'';
  openPage(`${pageHead({back:'Aanbiedingen',title:esc(nm)})}
  <h1 class="ptitle">${esc(nm)}</h1>
  <p class="pmeta">${now.length} ${now.length===1?'actie':'acties'} deze week${nx.length?', '+nx.length+' vanaf volgende week':''}. ${esc(endTxt)}</p>
  <div class="card ao-q"><input type="search" id="aonq" placeholder="Zoek in de folder van ${esc(nm)}" autocomplete="off"></div>
  <div id="aonres"></div>
  <div id="aonmain">
  ${lm.length?`<h2 class="bn-h">Voor je boodschappenlijst <small>${lm.length}</small></h2><div class="card ao-list">${lm.map(x=>netOrRow(x.o,x.i)).join('')}</div>`:''}
  ${mine.length?`<h2 class="bn-h">Wat je vaak koopt <small>${mine.length}</small></h2><div class="card ao-list">${mine.slice(0,15).map(x=>netRow(x.o)).join('')}</div>`:''}
  ${nx.length?`<details class="ao-cat"><summary>Volgende week <small>${nx.length}</small></summary><div class="card ao-list" data-cat="__next"></div></details>`:''}
  <h2 class="bn-h">Alle acties</h2>
  ${[...cats.entries()].sort((a,b)=>a[0].localeCompare(b[0],'nl')).map(([c,xs])=>`<details class="ao-cat"><summary>${esc(c)} <small>${xs.length}</small></summary><div class="card ao-list" data-cat="${esc(c)}"></div></details>`).join('')||'<p class="note">Geen acties gevonden.</p>'}
  </div>
  ${srcLine()}`,{tab:from==='shop'?'shop':'home',keep:o.keep,back:o.back});
  $('rback').onclick=()=>drawMain({back:true});
  const pg=$('pg-detail'), redo=()=>openStore(sk,{keep:true});
  pg.querySelectorAll('details.ao-cat').forEach(dt=>dt.addEventListener('toggle',()=>{ const box=dt.querySelector('[data-cat]'); if(!dt.open||box.dataset.done) return;
    const c=box.dataset.cat, xs=c==='__next'?nx:cats.get(c)||[]; box.innerHTML=xs.map(x=>netRow(x)).join(''); box.dataset.done=1; bindRows(dt,redo) }));
  bindRows(pg,redo);
  $('aonq').oninput=()=>{ const q=$('aonq').value.trim(); const res=$('aonres'), mainEl=$('aonmain');
    if(q.length<2){ res.innerHTML=''; mainEl.hidden=false; return }
    const need=toks(q).length<=2?1:.67, hits=all.filter(x=>score(q,x.n)>=need||nk(x.n).includes(nk(q))).slice(0,80);
    mainEl.hidden=true; res.innerHTML=hits.length?`<div class="card ao-list">${hits.map(x=>netRow(x)).join('')}</div>`:`<p class="note">Niets gevonden voor “${esc(q)}” bij ${esc(nm)}.</p>`; bindRows(res,redo) };
}
const netOrRow=(o,li)=>o.src==='net'?netRow(o,li):row(o,true);
// ---------- één online aanbieding ----------
function netDetail(o){
  const li=onList(o), ef=calc0net(o), d=today();
  openPage(`${pageHead({back:'Terug',title:esc(o.n)})}
  <h1 class="ptitle">${esc(o.n)}</h1>
  <p class="pmeta">${esc(o.s)} · ${NET.started(o,d)?(o.end?'t/m '+dEnd(o.end)+(o.eg?' (geschat)':''):'zolang het duurt'):'vanaf '+dEnd(o.from)+(o.end?' t/m '+dEnd(o.end):'')}</p>
  <div class="card ao-big"><b>${esc(AanbodParse.actionText(o))}</b>${o.a.t==='nvoor'&&ef?`<span>${eur(ef)} per stuk als je er ${o.a.n} koopt</span>`:''}${o.was?`<small>Normaal ${eur(o.was)}</small>`:''}${o.qty?`<small>Inhoud: ${esc(o.qty)}</small>`:''}
    ${o.lp?`<small>Met ${esc(o.lprog||'de app van de winkel')}: ${eur(o.lp)}</small>`:''}</div>
  ${li?`<div class="card ao-onl">${ic('check')}<span>Staat op je boodschappenlijst als “${esc(li.name)}”${o.a.t==='nvoor'?'. Voor de actie heb je er '+o.a.n+' nodig.':'.'}</span></div>`
    :`<button class="btn" id="aoput">${ic('cart')}Op boodschappenlijst${o.a.t==='nvoor'?' ('+o.a.n+' stuks)':''}</button>`}
  ${o.url?`<a class="btn sec2" href="${esc(o.url)}" target="_blank" rel="noopener">${ic('link')}Bekijk bij ${esc(o.s)}</a>`:''}
  <h2 class="bn-h">Is het een echte aanbieding?</h2>
  <div class="card bn-pc" id="aopc"></div>
  ${srcLine()}`,{tab:from==='shop'?'shop':'home'});
  const prev=view; view='detail';
  $('rback').onclick=()=>{ if(prev.startsWith('store:')) openStore(prev.slice(6),{back:true}); else if(from==='shop'&&prev!=='main') showTab('shop',{anim:'pop'}); else drawMain({back:true}) };
  if($('aoput')) $('aoput').onclick=()=>{ addToList(o); view=prev; netDetail(o) };
  try{ bon.priceCheck($('aopc'),{name:o.n,key:'',code:'',size:o.qty,was:o.was,now:ef,note:o.a.t!=='prijs'?AanbodParse.actionText(o)+(ef?': '+eur(ef)+' per stuk.':''):''}) }catch(e){ $('aopc').innerHTML='<p class="ao-empty">Nog geen eigen prijzen om mee te vergelijken.</p>' }
}

window.aanbod={open,chip,banner,summary,cjUpdate,srcLine,
  // voor 'Waar is je lijst het goedkoopst?' (prijsvergelijk.js): de aanbiedingen die vandaag gelden, online en zelf gescand
  forCompare:()=>({net:netNow(),scan:offers.filter(isActive),t:net.t,ver:netVer+'.'+offers.length}),colorOf:name=>{ const sk=NET&&Object.keys(NET.STORES).find(k=>NET.STORES[k]===name); return sk?storeColor(sk):'#ff9500' },detail:(id,f)=>{ if(f) from=f; detail(id) },score,matchScore,bestFor,netMaybe,openStore,
  _data:()=>({offers,watch,drops,net,netList,netState,netStores}),_setNet:d=>{ setNet(d); net.n=d.n; redraw() }};
netCacheLoad();
setTimeout(()=>netMaybe(),2500);
document.addEventListener('visibilitychange',()=>{ if(!document.hidden) netMaybe() });
if(location.hash==='#aanbod') addEventListener('DOMContentLoaded',()=>setTimeout(()=>open({from:'home'}),0));
})();
