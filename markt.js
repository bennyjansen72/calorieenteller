// ---------- Supermarkt: scan een verpakking en zie in grote letters wat erin zit ----------
// Alleen kijken: er gaat niets naar je dagboek, tenzij je zelf op "Toevoegen aan vandaag" tikt.
// De camera blijft aan, dus je kunt het ene product na het andere scannen.
// Gebruikt app.js ($, esc, ic, toast, zx, loadScript, ocrText, codes, addItems, save, load).
(function(){
const OFF='https://world.openfoodfacts.org/api/v2/product/';
const FIELDS='product_name,product_name_nl,brands,nutriments,serving_quantity,serving_size,nutriscore_grade,quantity,image_front_small_url';
// voedingswaarden zoals op het etiket: sleutel, naam, eenheid, Open Food Facts-naam, ingesprongen ("waarvan")
const ROWS=[['kcal','Energie','kcal','energy-kcal'],['fat','Vet','g','fat'],['sat','verzadigd','g','saturated-fat',1],['carb','Koolhydraten','g','carbohydrates'],['sug','suikers','g','sugars',1],['fib','Vezels','g','fiber'],['prot','Eiwit','g','proteins'],['salt','Zout','g','salt']];
// laag / middel / hoog per 100 g (de Britse 'verkeerslicht'-grenzen)
const LIGHT={fat:[3,17.5],sat:[1.5,5],sug:[5,22.5],salt:[.3,1.5]};
let target=null, onDone=null; // geopend vanuit een product in Kassabonnen > Producten: onder die naam bewaren
let db=load('cal.markt',{}), hist=load('cal.markthist',[]), reader=null, cur=null, last={c:'',t:0}, busy=false, actx=null;
const num=v=>v==null||v===''||isNaN(v)?null:+v;
const fmt=(v,u)=>v==null?'–':(u==='kcal'?Math.round(v):v<1&&v>0?(Math.round(v*100)/100).toString().replace('.',','):v<10?(Math.round(v*10)/10).toString().replace('.',','):Math.round(v))+(u==='kcal'?'':' '+u);

// ---------- scherm ----------
const el=document.createElement('div'); el.className='markt'; el.id='markt'; el.hidden=true;
el.innerHTML=`<div class="mk-cam"><video id="mkvideo" playsinline muted></video><div class="mk-frame" id="mkframe"></div>
  <button class="mk-x" id="mkx">Klaar</button><p class="mk-msg" id="mkmsg">Camera starten…</p></div>
  <div class="mk-panel" id="mkpanel"><div id="mkbody"></div>
  <div class="mk-tools"><div class="mk-r"><input id="mkcode" inputmode="numeric" placeholder="of typ de cijfers"><button id="mkgo">Zoek</button></div>
  <div class="mk-r"><button id="mkpic">${ic('image')}Foto kiezen</button><button id="mkname">${ic('search')}Zoek op naam</button></div>
  <input type="file" id="mkfile" accept="image/*" hidden><input type="file" id="mklabel" accept="image/*" capture="environment" hidden></div>
  <div id="mkhist"></div></div>`;
document.body.appendChild(el);

function open(o={}){
  target=o.target||null; onDone=o.done||null;
  el.hidden=false; document.body.classList.add('inmarkt');
  try{ actx=actx||new (window.AudioContext||window.webkitAudioContext)(); actx.resume&&actx.resume() }catch(e){}
  if(target||!cur) showEmpty(); drawHist(); startCam();
  try{history.replaceState(null,'',location.pathname+location.search+'#supermarkt')}catch(e){}
}
function close(){
  stopCam(); el.hidden=true; document.body.classList.remove('inmarkt');
  const d=onDone; target=null; onDone=null; if(d) try{d()}catch(e){console.error(e)}
  try{const h=typeof TABS!=='undefined'&&TABS[tab]?TABS[tab].h:''; history.replaceState(null,'',h?'#'+h:location.pathname+location.search)}catch(e){}
}
function msg(t){$('mkmsg').textContent=t}
async function startCam(){
  stopCam(); msg('Camera starten…');
  if(!(navigator.mediaDevices&&navigator.mediaDevices.getUserMedia)){msg('Camera niet beschikbaar. Typ de cijfers of kies een foto.');return}
  try{
    const Z=await zx(); const h=new Map();
    h.set(Z.DecodeHintType.POSSIBLE_FORMATS,[Z.BarcodeFormat.EAN_13,Z.BarcodeFormat.EAN_8,Z.BarcodeFormat.UPC_A,Z.BarcodeFormat.UPC_E,Z.BarcodeFormat.QR_CODE,Z.BarcodeFormat.DATA_MATRIX]);
    reader=new Z.BrowserMultiFormatReader(h);
    await reader.decodeFromConstraints({video:{facingMode:{ideal:'environment'},width:{ideal:1280},height:{ideal:720}}},'mkvideo',res=>{ if(res) gotText(res.getText()) });
    msg('Richt op de streepjescode');
  }catch(e){ console.error(e); msg('Geen toegang tot de camera. Typ de cijfers of kies een foto.') }
}
function stopCam(){ try{reader&&reader.reset()}catch(e){} reader=null }
// na een foto maken of terugkomen in de app staat de camera soms stil: dan opnieuw starten
document.addEventListener('visibilitychange',()=>{ if(el.hidden) return; if(document.hidden) stopCam(); else startCam() });

function beep(){
  try{ const o=actx.createOscillator(), g=actx.createGain(); o.frequency.value=1250; g.gain.value=.06; o.connect(g); g.connect(actx.destination); o.start(); o.stop(actx.currentTime+.09) }catch(e){}
  const f=$('mkframe'); f.classList.remove('hit'); void f.offsetWidth; f.classList.add('hit');
}
// zelfde code die nog in beeld is: niet steeds opnieuw opzoeken
function gotText(t){
  const code=codeFrom(t), key=code||t, now=Date.now();
  if(busy||(key===last.c&&now-last.t<4000)) { if(key===last.c) last.t=now; return }
  if(document.activeElement&&/INPUT/.test(document.activeElement.tagName)&&el.contains(document.activeElement)) return;
  last={c:key,t:now}; beep();
  if(code) show(code); else showQr(t);
}
function codeFrom(text){
  text=(text||'').trim(); let c=null;
  if(/^\d{8,14}$/.test(text)) c=text;
  else{const m=text.match(/\/01\/(\d{14})/)||text.match(/[?&](?:gtin|ean|barcode|upc|code)=(\d{8,14})/i)||text.match(/\b(\d{13})\b/); if(m) c=m[1]}
  if(c&&c.length===14&&c[0]==='0') c=c.slice(1);
  return c;
}

// ---------- product opzoeken ----------
function fromOff(code,q){
  const n=q.nutriments||{}, v={}, sv={};
  ROWS.forEach(([k,,,o])=>{v[k]=num(n[o+'_100g']); sv[k]=num(n[o+'_serving'])});
  if(v.kcal==null&&n['energy_100g']!=null) v.kcal=n['energy_100g']/4.184;
  if(sv.kcal==null&&n['energy_serving']!=null) sv.kcal=n['energy_serving']/4.184;
  const name=q.product_name_nl||q.product_name||'';
  return {code,brand:(q.brands||'').split(',')[0].trim(),name,qty:q.quantity||'',img:q.image_front_small_url||'',ns:q.nutriscore_grade&&/^[a-e]$/.test(q.nutriscore_grade)?q.nutriscore_grade:'',
    serving:num(parseFloat(q.serving_quantity))||null,servTxt:q.serving_size||'',v,sv,src:'Open Food Facts',t:Date.now()};
}
async function fetchProduct(code){
  const r=await fetch(OFF+code+'.json?fields='+FIELDS); const j=await r.json();
  return j.status===1&&j.product?fromOff(code,j.product):null;
}
async function show(code){
  busy=true; $('mkcode').value=''; $('mkcode').blur();
  $('mkbody').innerHTML=`<div class="mk-wait"><span class="spin"></span>Opzoeken…<small>${esc(code)}</small></div>`; msg('Opzoeken…');
  let p=null, err=false;
  if(db[code]&&db[code].own) p=db[code]; // zelf ingevuld of van het etiket: dat gaat voor
  else if(navigator.onLine===false) p=db[code]||null, err=!p;
  else{ try{ p=await fetchProduct(code) }catch(e){ console.error(e); err=true; p=db[code]||null } }
  busy=false; msg('Richt op de volgende streepjescode');
  if(p){ if(!p.own){db[code]=p; trimDb()} remember(p); cur=p; drawProduct(p) }
  else if(err) drawOffline(code);
  else { cur=null; drawMissing(code) }
}
function trimDb(){ const ks=Object.keys(db).filter(k=>!db[k].own).sort((a,b)=>db[b].t-db[a].t); ks.slice(60).forEach(k=>delete db[k]); save('cal.markt',db) }
function remember(p){ hist=[p.code,...hist.filter(c=>c!==p.code)].slice(0,20); save('cal.markthist',hist); drawHist() }

// ---------- tekenen ----------
function showEmpty(){
  $('mkbody').innerHTML=`<div class="mk-empty">${ic('barcode')}<b>Scan een verpakking</b><p>Je ziet meteen calorieën, vet, koolhydraten, eiwit en meer. Er gaat niets naar je dagboek, tenzij je dat zelf kiest.</p></div>`;
}
function title(p){ return p.name||(p.brand?'':'Onbekend product') }
function light(k,v){ const L=LIGHT[k]; if(!L||v==null) return ''; const i=v<=L[0]?0:v>L[1]?2:1; return `<i class="mk-l l${i}">${['laag','middel','hoog'][i]}</i>` }
function drawProduct(p){
  const v=p.v, sv=p.sv||{}, s=p.serving, per=k=>sv[k]!=null?sv[k]:(s&&v[k]!=null?v[k]*s/100:null);
  const sTxt=s?(p.servTxt&&!/^\s*\d+([.,]\d+)?\s*(g|ml)\s*$/i.test(p.servTxt)?esc(p.servTxt):s+' g'):'';
  $('mkbody').innerHTML=`<div class="mk-prod">
    <div class="mk-head">${p.img?`<img src="${esc(p.img)}" alt="" onerror="this.remove()">`:''}<div><small>${esc([p.brand,p.qty].filter(Boolean).join(' · '))}</small><h2>${esc(title(p))}</h2></div>${p.ns?`<span class="mk-ns n${p.ns}" title="Nutri-Score">${p.ns.toUpperCase()}</span>`:''}</div>
    ${v.kcal==null?`<div class="mk-miss mk-nonut"><b>Voedingswaarden ontbreken</b><p>Het product is gevonden, maar de calorieën staan er nog niet bij. Fotografeer het etiket of vul ze zelf in, dan bewaar ik ze bij dit product.</p>
      <button class="btn" id="mknocr">${ic('camera')}Etiket fotograferen</button><button class="btn ghost" id="mknself">${ic('edit')}Zelf invullen</button></div>`:''}
    ${ROWS.every(([k])=>v[k]==null)?'':`<div class="mk-big"><div><b>${fmt(v.kcal,'kcal')}</b><span>kcal per 100 g</span></div>${s?`<div><b>${fmt(per('kcal'),'kcal')}</b><span>kcal per portie<br>${sTxt}</span></div>`:`<div class="na"><b>–</b><span>portie onbekend</span></div>`}</div>
    <table class="mk-tab"><thead><tr><th></th><th>per 100 g</th>${s?'<th>per portie</th>':''}</tr></thead><tbody>
    ${ROWS.slice(1).map(([k,n,u,,sub])=>`<tr class="${sub?'sub':''}"><th>${n}${light(k,v[k])}</th><td>${fmt(v[k],u)}</td>${s?`<td>${fmt(per(k),u)}</td>`:''}</tr>`).join('')}
    </tbody></table>`}
    <p class="mk-src">${p.own?'Zelf ingevuld of van het etiket gelezen.':'Bron: Open Food Facts. Controleer bij twijfel het etiket.'} <button class="lnk" id="mkedit">Aanpassen</button></p>
    ${v.kcal==null?'':`<div id="mkadd"><button class="btn ghost" id="mkaddb">${ic('plus')}Toevoegen aan vandaag</button></div>`}
    ${window.bon&&v.kcal!=null?`<div id="mkprod"></div>`:''}
    ${window.bon?`<div id="mkprice"><button class="btn ghost" id="mkpriceb">${ic('tag')}Aanbieding checken</button></div>`:''}</div>`;
  if($('mkaddb')) $('mkaddb').onclick=()=>drawAdd(p); $('mkedit').onclick=()=>drawForm(p.code,p);
  if($('mknself')) $('mknself').onclick=()=>drawForm(p.code,p); if($('mknocr')) $('mknocr').onclick=()=>labelPhoto(p.code,p);
  if($('mkprod')) drawProdBtn(p);
  if($('mkpriceb')) $('mkpriceb').onclick=()=>bon.priceCheck($('mkprice'),{name:[p.brand,p.name].filter(Boolean).join(' ')||p.code,code:p.code,size:p.qty||''});
}
function drawAdd(p){
  $('mkadd').innerHTML=`<label class="mk-lab">Hoeveel neem je? (gram of ml)</label>
    <div class="mk-r"><input type="number" id="mkg" inputmode="decimal" value="${p.serving||100}"><button class="pri" id="mkok">Toevoegen</button></div><p class="mk-kc" id="mkkc"></p>`;
  const upd=()=>{$('mkkc').textContent=Math.round((p.v.kcal||0)*(parseFloat($('mkg').value)||0)/100)+' kcal'}; $('mkg').oninput=upd; upd();
  $('mkok').onclick=()=>{
    const g=parseFloat($('mkg').value)||0; if(!g||p.v.kcal==null){toast('Vul de hoeveelheid in.');return}
    const name=[p.brand,p.name].filter(Boolean).join(' ')||'Product '+p.code, k=p.v.kcal, ns=p.ns, sc=ns?(ns<='b'?'g':ns==='c'?'m':'s'):'m';
    const m=(p.v.prot!=null&&p.v.carb!=null&&p.v.fat!=null)?{p:+(p.v.prot*g/100).toFixed(1),c:+(p.v.carb*g/100).toFixed(1),f:+(p.v.fat*g/100).toFixed(1)}:null;
    codes[p.code]={name,kcal100:Math.round(k),serving:g,sc,p100:p.v.prot,c100:p.v.carb,f100:p.v.fat}; save('cal.codes',codes);
    day=new Date(); addItems([{name,kcal:Math.round(k*g/100),sc,cat:'eigen',amt:g+' g',m}]);
    $('mkadd').innerHTML=`<p class="mk-done">${ic('check')}Toegevoegd aan vandaag</p>`;
  };
  $('mkg').focus(); $('mkg').select();
}
// ---------- naar de lijst Producten (Kassabonnen), met de voedingswaarden ----------
function drawProdBtn(p){
  const box=$('mkprod'), have=bon.nutLinked(p.code);
  if(have&&!(target&&have.n!==target)){
    box.innerHTML=`<p class="mk-done">${ic('check')}In Producten als “${esc(have.n)}”</p><button class="lnk mk-pch" id="mkpch">Andere naam</button>`;
    $('mkpch').onclick=()=>drawProdForm(p); return;
  }
  box.innerHTML=`<button class="btn ghost" id="mkprodb">${ic('list')}${target?'Bewaar bij “'+esc(target)+'”':'Toevoegen aan Producten'}</button>`;
  $('mkprodb').onclick=()=>target?saveProd(p,target):drawProdForm(p);
}
function drawProdForm(p){
  const box=$('mkprod'), name=bon.nutName(p), sug=bon.matches([p.brand,p.name].filter(Boolean).join(' ')||name).filter(n=>n!==name);
  box.innerHTML=`<label class="mk-lab">Naam in Producten</label><div class="mk-r"><input type="text" id="mkpn" value="${esc(name)}"><button class="pri" id="mkpok">Bewaar</button></div>
    ${sug.length?`<p class="mk-src">Of hoort het bij een product van je bonnen?</p><div class="mk-chips" id="mkpsug">${sug.map(n=>`<button data-n="${esc(n)}">${esc(n)}</button>`).join('')}</div>`:''}`;
  $('mkpok').onclick=()=>saveProd(p,$('mkpn').value);
  if($('mkpsug')) $('mkpsug').onclick=e=>{const b=e.target.closest('button[data-n]'); if(b) saveProd(p,b.dataset.n)};
}
function saveProd(p,name){
  const r=bon.nutAdd(name,p); if(!r){toast('Vul een naam in.');return}
  toast('Toegevoegd aan Producten, met de voedingswaarden.'); drawProdBtn(p); drawHist();
}
function drawMissing(code){
  $('mkbody').innerHTML=`<div class="mk-miss"><b>Niet gevonden</b><p>Dit product (${esc(code)}) staat nog niet in Open Food Facts. Fotografeer het etiket met de voedingswaarden, dan lees ik de getallen voor je. Of vul ze zelf in.</p>
    <button class="btn" id="mkocr">${ic('camera')}Etiket fotograferen</button><button class="btn ghost" id="mkself">Zelf invullen</button></div>`;
  $('mkocr').onclick=()=>labelPhoto(code); $('mkself').onclick=()=>drawForm(code,null);
}
function drawOffline(code){
  $('mkbody').innerHTML=`<div class="mk-miss"><b>Geen internet</b><p>Opzoeken lukt nu niet. Producten die je eerder scande zie je wel. Je kunt ook het etiket fotograferen.</p>
    <button class="btn" id="mkretry">Opnieuw proberen</button><button class="btn ghost" id="mkocr">${ic('camera')}Etiket fotograferen</button></div>`;
  $('mkretry').onclick=()=>show(code); $('mkocr').onclick=()=>labelPhoto(code);
}
function showQr(t){
  const url=/^https?:\/\//i.test(t);
  $('mkbody').innerHTML=`<div class="mk-miss"><b>QR-code zonder productnummer</b><p>${url?'Deze code verwijst naar een website. Daar kan ik geen voedingswaarden uit halen.':'Deze code bevat geen productnummer dat ik herken.'} Scan liever de gewone streepjescode, of fotografeer het etiket.</p>
    <p class="mk-raw">${esc(t.slice(0,160))}</p>${url?'<button class="btn ghost" id="mkurl">Website openen</button>':''}</div>`;
  if(url) $('mkurl').onclick=()=>window.open(t,'_blank','noopener');
}
function drawHist(){
  const list=hist.map(c=>db[c]).filter(p=>p&&p.v);
  const todo=window.bon?Object.values(db).filter(p=>p&&p.v&&p.v.kcal!=null&&!bon.nutLinked(p.code)).length:0;
  $('mkhist').innerHTML=list.length?`<h3 class="mk-hh">Eerder gescand${todo?`<button class="lnk" id="mkall">Alle ${todo} naar Producten</button>`:''}</h3><div class="mk-hl">${list.map(p=>`<button data-c="${esc(p.code)}"><span>${esc([p.brand,title(p)].filter(Boolean).join(' '))}</span><b>${fmt(p.v.kcal,'kcal')}<small> kcal/100 g</small></b></button>`).join('')}</div>`:'';
}
$('mkhist').onclick=e=>{
  if(e.target.closest('#mkall')){ const n=bon.nutAddAll(Object.values(db)); toast(n?n+(n===1?' product':' producten')+' met voedingswaarden toegevoegd aan Producten.':'Alles stond al in Producten.'); drawHist(); if(cur&&$('mkprod')) drawProdBtn(cur); return }
  const b=e.target.closest('button[data-c]'); if(!b) return; const p=db[b.dataset.c]; if(!p) return; cur=p; drawProduct(p); $('mkpanel').scrollTo({top:0,behavior:'smooth'})};

// ---------- zelf invullen (ook na het etiket lezen) ----------
function drawForm(code,p,note){
  const v=(p&&p.v)||{};
  $('mkbody').innerHTML=`<div class="mk-form"><b>${note?'Gelezen van het etiket':'Voedingswaarden invullen'}</b><p>${note||'Neem de getallen per 100 g of ml over van de verpakking.'}</p>
    <label class="mk-lab">Naam</label><input type="text" id="mfn" value="${esc(p?[p.brand,p.name].filter(Boolean).join(' '):'')}" placeholder="bijv. Muesli krokant">
    <div class="mk-grid">${ROWS.map(([k,n,u])=>`<label><span>${n} <small>${u}</small></span><input type="number" inputmode="decimal" step="any" data-k="${k}" value="${v[k]!=null?+(+v[k]).toFixed(1):''}"></label>`).join('')}
    <label><span>Portie <small>g</small></span><input type="number" inputmode="decimal" id="mfs" value="${p&&p.serving||''}"></label></div>
    <button class="btn" id="mfok">Bewaren en bekijken</button>${note?`<button class="btn ghost" id="mfagain">${ic('camera')}Nog een foto</button>`:''}</div>`;
  if(note) $('mfagain').onclick=()=>labelPhoto(code);
  $('mfok').onclick=()=>{
    const nv={}; el.querySelectorAll('.mk-grid [data-k]').forEach(i=>nv[i.dataset.k]=num(parseFloat(i.value)));
    if(nv.kcal==null){toast('Vul in elk geval de calorieën in.');return}
    // gevonden product zonder voedingswaarden: merk, inhoud en foto blijven, jouw getallen komen erbij
    const nm=$('mfn').value.trim(), same=p&&nm===[p.brand,p.name].filter(Boolean).join(' ');
    const q={code,brand:same?p.brand||'':'',name:same?p.name||nm:nm||'Product '+code,qty:(p&&p.qty)||'',img:(p&&p.img)||'',ns:(p&&p.ns)||'',serving:num(parseFloat($('mfs').value)),servTxt:'',v:nv,sv:{},own:true,t:Date.now()};
    db[code]=q; save('cal.markt',db); if(window.bon) bon.nutSync(q); remember(q); cur=q; drawProduct(q);
    toast('Voedingswaarden bewaard. Bij de volgende scan zie je ze meteen.');
  };
}
// etiket fotograferen en lokaal lezen (zelfde tekstherkenning als bij sportscreenshots, geen internet nodig)
let labelCode=null, labelP=null;
function labelPhoto(code,p){ labelCode=code; labelP=p||null; $('mklabel').click() }
$('mklabel').onchange=async()=>{
  const f=$('mklabel').files[0]; $('mklabel').value=''; if(!f) return;
  $('mkbody').innerHTML=`<div class="mk-wait"><span class="spin"></span>Etiket lezen…<small>De eerste keer duurt dit wat langer</small></div>`;
  try{
    const text=await ocrText(f), r=parseLabel(text), n=Object.keys(r.v).length;
    const lp=labelP&&labelP.code===labelCode?labelP:null;
    drawForm(labelCode,{...(lp||{name:'',brand:''}),v:{...((lp&&lp.v)||{}),...r.v},serving:r.serving||(lp&&lp.serving)},n?`Ik las ${n} van de 8 waarden. Controleer ze met het etiket en vul aan wat ontbreekt.`:'Ik kon geen getallen lezen. Probeer een scherpere foto, recht van voren, of vul ze zelf in.');
  }catch(e){ console.error(e); drawForm(labelCode,labelP&&labelP.code===labelCode?labelP:null,'Het etiket lezen lukte niet. Vul de getallen zelf in.') }
};
// haal de getallen per 100 g uit de tekst van een voedingswaardetabel (Nederlands, Engels, Duits)
function parseLabel(text){
  const v={}, lines=(text||'').replace(/\r/g,'').split('\n').map(l=>l.trim()).filter(Boolean);
  const nums=l=>(l.replace(/(\d)\s*[,.]\s*(\d)/g,'$1.$2').match(/\d+(?:\.\d+)?/g)||[]).map(Number);
  const pick=(re,k,not)=>{ if(v[k]!=null) return; for(const l of lines){ const low=l.toLowerCase(); if(re.test(low)&&!(not&&not.test(low))){ const after=low.slice(low.search(re)); const n=nums(after.replace(/^[^\d]*/,'')); if(n.length){v[k]=n[0];return} } } };
  // energie: het getal voor 'kcal' (of na kJ), anders kJ omrekenen
  for(const l of lines){ const low=l.toLowerCase().replace(/(\d)\s*,\s*(\d)/g,'$1.$2');
    if(!/energ|kcal|kj/.test(low)) continue;
    const m=low.match(/(\d+(?:\.\d+)?)\s*kcal/)||low.match(/kj\s*[\/|]?\s*(\d+(?:\.\d+)?)/);
    if(m){v.kcal=+m[1];break}
    const kj=low.match(/(\d+(?:\.\d+)?)\s*kj/); if(kj){v.kcal=Math.round(+kj[1]/4.184);break} }
  pick(/verzadig|saturat|gesätt|gesatt/,'sat');
  pick(/\bvet|\bfat|\bfett/,'fat',/verzadig|saturat|gesätt|gesatt|onverzad/);
  pick(/suiker|sugar|zucker/,'sug');
  pick(/koolhydr|carbohyd|kohlenh/,'carb');
  pick(/vezel|fibre|fiber|ballast/,'fib');
  pick(/eiwit|protein|eiwei/,'prot');
  pick(/\bzout|\bsalt|\bsalz/,'salt');
  if(v.kcal!=null&&(v.kcal<0||v.kcal>950)) delete v.kcal;
  ['fat','sat','carb','sug','fib','prot','salt'].forEach(k=>{if(v[k]!=null&&v[k]>100) delete v[k]});
  const pm=(text||'').toLowerCase().match(/(?:portie|serving|portion)[^\d]{0,12}(\d+(?:[.,]\d+)?)\s*(?:g|ml)/);
  return {v,serving:pm?parseFloat(pm[1].replace(',','.')):null};
}

// ---------- typen, foto van de code, zoeken op naam ----------
const typed=()=>{const c=$('mkcode').value.replace(/\D/g,''); if(c.length>=8){last={c,t:Date.now()};show(c)} else toast('Typ de 8 of 13 cijfers onder de streepjes.')};
$('mkgo').onclick=typed; $('mkcode').onkeydown=e=>{if(e.key==='Enter')typed()};
$('mkpic').onclick=()=>$('mkfile').click();
$('mkfile').onchange=async()=>{
  const f=$('mkfile').files[0]; $('mkfile').value=''; if(!f) return; msg('Foto lezen…');
  try{ const Z=await zx(), r=new Z.BrowserMultiFormatReader(), res=await r.decodeFromImageUrl(URL.createObjectURL(f)); gotText(res.getText()) }
  catch(e){ msg('Geen streepjescode op de foto gevonden'); toast('Geen streepjescode gevonden. Probeer een scherpere foto of typ de cijfers.') }
};
$('mkname').onclick=()=>{
  $('mkbody').innerHTML=`<div class="mk-form"><b>Zoek op naam</b><div class="mk-r"><input type="text" id="mksq" placeholder="bijv. volkoren crackers" enterkeyhint="search"><button class="pri" id="mksgo">Zoek</button></div><div id="mksres"></div></div>`;
  const go=async()=>{
    const q=$('mksq').value.trim(); if(!q) return; $('mksres').innerHTML='<p class="mk-src">Zoeken…</p>';
    try{
      const r=await fetch('https://world.openfoodfacts.org/cgi/search.pl?search_simple=1&action=process&json=1&page_size=10&cc=nl&lc=nl&fields=code,'+FIELDS+'&search_terms='+encodeURIComponent(q));
      const j=await r.json(), list=(j.products||[]).filter(x=>x.code).map(x=>fromOff(x.code,x)).filter(x=>x.v.kcal!=null&&(x.name||x.brand));
      if(!list.length){$('mksres').innerHTML='<p class="mk-src">Niets gevonden. Probeer andere woorden.</p>';return}
      $('mksres').innerHTML='<div class="mk-hl">'+list.map((x,i)=>`<button data-i="${i}"><span>${esc([x.brand,x.name].filter(Boolean).join(' '))}</span><b>${fmt(x.v.kcal,'kcal')}<small> kcal/100 g</small></b></button>`).join('')+'</div>';
      $('mksres').onclick=e=>{const b=e.target.closest('button[data-i]'); if(!b) return; const p=list[+b.dataset.i]; db[p.code]=p; trimDb(); remember(p); cur=p; drawProduct(p)};
    }catch(e){ $('mksres').innerHTML='<p class="mk-src">Zoeken lukt nu niet. Controleer je internet.</p>' }
  };
  $('mksgo').onclick=go; $('mksq').onkeydown=e=>{if(e.key==='Enter')go()}; $('mksq').focus();
};
$('mkx').onclick=close;
document.addEventListener('keydown',e=>{if(e.key==='Escape'&&!el.hidden)close()});

window.markt={open,close,show,parseLabel,_db:()=>db};
if(location.hash==='#supermarkt') setTimeout(open,0);
})();
