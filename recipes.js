// ---------- recepten ----------
// Gebruikt de helpers uit app.js ($, esc, norm, load, save, ic, openSheet, addItems, toast, scanStart, findFood, macros, codes)
// en de navigatie uit nav.js (showTab, openPage, pageHead).
let recipes=load('cal.recipes',[]);
const rn=v=>{const n=parseFloat(String(v==null?'':v).replace(',','.'));return isFinite(n)?n:0};
const r1=n=>String(Math.round(n*10)/10).replace('.',',');
const E=v=>esc(String(v==null?'':v));
const rid=()=>Date.now().toString(36)+Math.random().toString(36).slice(2,6);
const saveRecipes=()=>{try{save('cal.recipes',recipes);if(typeof renderCounts==='function')renderCounts();if(window.samen)samen.push('recipes');return true}catch(e){toast('Opslaan lukt niet: de opslag van je telefoon is vol. Maak een back-up en verwijder een foto.');return false}};
// recepten van anderen in het huishouden (via samen.js). Foto's die alleen op deze
// telefoon in het recept zelf staan (als de fotodatabase niet werkt) blijven staan.
function recApply(items){
  const mine=new Map(recipes.map(r=>[r.id,r]));
  const out=items.map(i=>{ const m=mine.get(i.id); if(!m) return i; const o={...i};
    if(m.fav) o.fav=true;
    if(!o.img&&isData(m.img)) o.img=m.img;
    if(!(o.tpics||[]).length&&(m.tpics||[]).some(isData)) o.tpics=m.tpics.filter(isData);
    return o });
  if(canon(recipes)===canon(out)) return false;
  const was=new Map(recipes.map(r=>[r.id,canon(r)])), ch=new Set(out.filter(r=>was.get(r.id)!==canon(r)).map(r=>r.id));
  was.forEach((c,id)=>{ if(!out.some(r=>r.id===id)) ch.add(id) });
  recipes=out; try{save('cal.recipes',recipes)}catch(e){}
  if(typeof renderCounts==='function') renderCounts();
  recRefresh(ch);
  return true;
}
// ----- favorieten -----
// In een huishouden heeft iedereen eigen favorieten, en die zijn gedeeld: r.fv = {uid: naam}, zodat er "Favorieten Ben",
// "Favorieten Manon" enzovoort ontstaan en iedereen een recept ook bij een ander kan onderbrengen. Ze staan online, dus ze
// blijven bewaard als je de app verwijdert. Zonder huishouden is het zoals vroeger: r.fav, alleen op deze telefoon.
const inHouse=()=>!!(window.samen&&samen.on&&samen.uid);
const isFav=r=>inHouse()?!!(r.fv&&r.fv[samen.uid]):!!r.fav;
// de leden, plus wie nog favorieten heeft maar geen lid meer is
function favPeople(){
  if(!inHouse()) return [];
  const out=samen.members.map(m=>({uid:m.uid,name:m.name})), seen=new Set(out.map(m=>m.uid));
  recipes.forEach(r=>Object.entries(r.fv||{}).forEach(([u,n])=>{ if(!seen.has(u)){seen.add(u);out.push({uid:u,name:n})} }));
  return out;
}
function setFav(r,uid,name,on){
  if(!inHouse()){ if(on) r.fav=true; else delete r.fav; return }
  const fv={...(r.fv||{})}; if(on) fv[uid]=name||fv[uid]||''; else delete fv[uid];
  if(Object.keys(fv).length) r.fv=fv; else delete r.fv;
}
// eenmalig na meedoen: je oude favorieten van deze telefoon worden je gedeelde favorieten
function favMigrate(uid,name){
  let n=0; recipes.forEach(r=>{ if(!r.fav) return; if(!(r.fv&&r.fv[uid])) r.fv={...(r.fv||{}),[uid]:name}; delete r.fav; n++ });
  if(n) try{save('cal.recipes',recipes)}catch(e){}
  return n>0;
}
// opnieuw tekenen na wijzigingen van anderen of nieuwe foto's: de lijst, of het recept dat open staat (als dat veranderde)
function recRefresh(ids){
  if(typeof tab==='undefined'||tab!=='recipes') return;
  if($('pg-detail').hidden){ if(document.activeElement&&document.activeElement.id==='rq') return; return renderRecipes() }
  const id=$('pg-detail').dataset.rv; if(!id||(ids&&!ids.has(id))||!$('rfav')||document.querySelector('#sheetbg.show,.cook')) return;
  if(recipes.some(r=>r.id===id)) recipeView(id,null,true); else showTab('recipes',{anim:'pop'});
}
// foto's worden verkleind en als tekst bewaard; video's zijn een link (een videobestand past niet in de opslag van de app)
const safeImg=s=>typeof s==='string'&&/^data:image\/(jpeg|png|webp);base64,/.test(s)?s:'';
function safeUrl(u){try{const x=new URL(/^https?:\/\//i.test(String(u).trim())?String(u).trim():'https://'+String(u).trim());return /^https?:$/.test(x.protocol)&&x.hostname.includes('.')?x.href:''}catch(e){return ''}}
async function recPhoto(file,max=900,q=.72){
  const bmp=await createImageBitmap(file), sc=Math.min(1,max/Math.max(bmp.width,bmp.height));
  const c=document.createElement('canvas'); c.width=Math.round(bmp.width*sc); c.height=Math.round(bmp.height*sc);
  c.getContext('2d').drawImage(bmp,0,0,c.width,c.height);
  return c.toDataURL('image/jpeg',q);
}

function ingNut(i){const f=rn(i.g)/100;return {k:rn(i.k)*f,p:rn(i.p)*f,c:rn(i.c)*f,f:rn(i.f)*f}}
// ----- eenheden: gram en ml, of eetlepel, theelepel, cup en stuks -----
// Bij lepels, cups en stuks staat het aantal in i.q en rekent de app zelf het gewicht in i.g uit, want de voedingswaarde is per 100 g.
// AANNAME: 1 el = 15 ml, 1 tl = 5 ml, 1 cup = 240 ml (de Amerikaanse cup uit de meeste recepten online).
const UNITS=[['g','gram'],['ml','ml'],['el','el (tbsp)'],['tl','tl (tsp)'],['cup','cup'],['st','stuks']];
const UML={el:15,tl:5,cup:240};
const isQU=u=>u==='st'||!!UML[u];
// gram per ml voor wat vaak met lepels en cups wordt afgemeten; de rest rekent als water (1 ml = 1 g). Gemiddelden, afgerond.
// (ook de Engelse namen, voor recepten van internet)
const DENS=[[/bloem|meel|maizena|maïzena|zetmeel|flour|cornstarch/,.55],[/poedersuiker|powdered sugar|icing sugar/,.5],[/basterdsuiker|bruine suiker|brown sugar/,.8],[/suiker|sugar/,.85],
  [/cacao|cocoa/,.42],[/havermout|havervlok|oats/,.4],[/rijst|quinoa|couscous|rice/,.8],[/rozijn|krent|raisin/,.65],
  [/pindakaas|peanut butter/,1.08],[/noot|noten|amandel|pinda's|walnot|hazelnot|cashew|nuts|almond|walnut|pecan/,.6],
  [/geraspte kaas|kaas|cheese/,.45],[/boter|margarine|butter/,.95],[/olie|oil/,.92],[/honing|honey/,1.4],[/stroop|siroop|syrup/,1.35],
  [/bakpoeder|baking soda|baking powder|zuiveringszout/,.9],[/zout|salt/,1.2],[/kaneel|paprikapoeder|kerrie|kruiden|peper|cinnamon|pepper|spice/,.5]];
const densOf=name=>{const n=norm(name||'');for(const [re,d] of DENS) if(re.test(n)) return d; return 1};
// gewicht van één stuk: uit de ingebouwde lijst (een ei is 55 g), als die het weet
function pieceG(name){const h=findFood(norm(name||''));return h&&h.food[2]?h.food[2]:''}
// het gewicht in gram bijwerken na een wijziging van aantal, eenheid, naam of gewicht per stuk
function syncG(i){
  if(!isQU(i.u)) return;
  const q=rn(i.q);
  const g=i.u==='st'?q*rn(i.pg):q*UML[i.u]*densOf(i.name);
  i.g=g?String(Math.round(g*10)/10):'';
}
// een aantal leesbaar: 0,5 wordt ½ en 1,25 wordt 1¼
function fmtQ(n){
  const w=Math.floor(n+1e-9), r=n-w, F=[[.25,'¼'],[1/3,'⅓'],[.5,'½'],[2/3,'⅔'],[.75,'¾']];
  if(r<.04) return String(w); if(r>.96) return String(w+1);
  for(const [v,t] of F) if(Math.abs(r-v)<.04) return (w||'')+t;
  return String(Math.round(n*10)/10).replace('.',',');
}
// de hoeveelheid zoals je hem in een recept leest, omgerekend naar f keer zoveel porties
function ingAmt(i,f=1){
  if(isQU(i.u)){ const q=rn(i.q)*f; if(!q) return '';
    return fmtQ(q)+' '+(i.u==='st'?(q===1?'stuk':'stuks'):i.u); }
  const g=rn(i.g)*f; return g?fmtAmt(g,unitOf(i.name,i.u)):'';
}
function recTotals(r){
  const t={k:0,p:0,c:0,f:0};
  (r.ings||[]).forEach(i=>{const n=ingNut(i);for(const x in t)t[x]+=n[x]});
  const n=Math.max(.5,rn(r.por)||1), per={};
  for(const x in t)per[x]=t[x]/n;
  return {total:t,per,n};
}
const macroLine=t=>`${r1(t.p)} g eiwit · ${r1(t.c)} g koolhydraten · ${r1(t.f)} g vet`;

// zoekt voedingswaarde per 100 g voor een ingrediëntnaam: eerdere recepten, gescande producten, daarna de ingebouwde lijst
function recLookup(name){
  const n=norm(name); if(!n) return null;
  for(const r of recipes) for(const i of r.ings||[]) if(norm(i.name)===n&&rn(i.k)>0) return {k:i.k,p:i.p,c:i.c,f:i.f,src:'eerder recept'};
  for(const c of Object.values(codes||{})) if(c&&c.name&&norm(c.name)===n&&c.kcal100!=null) return {k:c.kcal100,p:c.p100??'',c:c.c100??'',f:c.f100??'',src:'gescand product'};
  const hit=findFood(n);
  if(hit){
    const f=hit.food, k=f[1], m=f.m100?{p:f.m100[0],c:f.m100[1],f:f.m100[2]}:macros(k,f[5],hit.alias);
    return {k,p:m?r1(m.p||0):'',c:m?r1(m.c||0):'',f:m?r1(m.f||0):'',src:'ingebouwde lijst, een schatting'};
  }
  return null;
}

// ----- het scherm Recepten: fotogrid of lijst, zoeken, labels, favorieten, kiezen voor vandaag -----
let rsel={}, rseg='rec', rq='', rf='all', rview=load('cal.rview','grid');
const fmtP=n=>String(n).replace('.',',')+(n===1?' portie':' porties');
const PH=['#c9733f','#5f8f6b','#b85c6e','#5c7fb8','#a07a3c','#7b67b0','#3f8f8f','#b0573f'];
const phColor=s=>PH[[...String(s)].reduce((a,c)=>a+c.charCodeAt(0),0)%PH.length];
const initial=r=>esc((r.name.trim()[0]||'?').toUpperCase());
const recThumb=r=>imgOf(r.img)?`<img class="rth" src="${imgOf(r.img)}" alt="">`:`<span class="rth ph" style="--c:${phColor(r.name)}">${initial(r)}</span>`;
const mealKcal=m=>Math.round((m.items||[]).reduce((a,i)=>a+(i.k100||0)*(i.grams||0)/100,0));
const TAGSUG=['Ontbijt','Lunch','Avondeten','Soep','Salade','Vegetarisch','Snel klaar','Bakken','Feestelijk','Familierecept'];
const allTags=()=>[...new Set(recipes.flatMap(r=>r.tags||[]))].sort((a,b)=>a.localeCompare(b,'nl'));
function renderRecipes(){
  const pg=$('pg-recipes'), nm=Object.keys(meals).length;
  pg.innerHTML=`<header class="lt"><div><h1>Recepten</h1></div><div class="acts"><button class="ib" id="rscan" aria-label="Recept inscannen">${ic('scan')}</button><button class="ib pri" id="rnew" aria-label="Nieuw recept">${ic('plus')}</button></div></header>
  <div class="segc" id="rseg" role="tablist"><button data-s="rec" class="${rseg==='rec'?'on':''}">Recepten <span>${recipes.length||''}</span></button><button data-s="meal" class="${rseg==='meal'?'on':''}">Maaltijden <span>${nm||''}</span></button></div>
  <div id="rbody"></div>
  <div class="selbar" id="rbar" hidden><div><button class="btn" id="rall"></button><div class="selrow"><button class="btn sec2" id="rshop"></button><button class="btn sec2" id="rmeal" hidden></button></div></div></div>`;
  $('rseg').onclick=e=>{const b=e.target.closest('button');if(!b||b.dataset.s===rseg)return;rseg=b.dataset.s;rsel={};renderRecipes()};
  $('rnew').onclick=()=>recipeEdit({id:rid(),name:'',por:'4',notes:'',ings:[blankIng()],tags:[],isNew:true});
  $('rscan').onclick=scanRecipeSheet;
  if(rseg==='meal') return drawMeals();
  const body=$('rbody');
  if(!recipes.length){
    body.innerHTML=`<div class="card emptyst"><div class="eic">${ic('book')}</div><b>Nog geen recepten</b><p>Maak een recept met ingrediënten, of scan er een uit een kookboek. Je ziet meteen de voedingswaarde per portie.</p>
    <div class="pbtn"><button class="pri" id="rnew2">${ic('plus')}Nieuw recept</button><button id="rscan2">${ic('scan')}Inscannen</button></div></div>`;
    $('rnew2').onclick=$('rnew').onclick; $('rscan2').onclick=scanRecipeSheet; document.body.classList.remove('selecting'); return;
  }
  const tags=allTags(); if(rf.startsWith('tag:')&&!tags.includes(rf.slice(4))) rf='all';
  const people=favPeople().filter(p=>recipes.some(r=>r.fv&&r.fv[p.uid]));
  if(rf==='fav'&&(inHouse()||!recipes.some(r=>r.fav))) rf='all';
  if(rf.startsWith('fv:')&&!people.some(p=>p.uid===rf.slice(3))) rf='all';
  const chip=(f,l)=>`<button data-f="${esc(f)}" class="${rf===f?'on':''}">${l}</button>`;
  const favChips=inHouse()?people.map(p=>chip('fv:'+p.uid,ic('heart')+'Favorieten '+esc(p.name||'?'))).join(''):recipes.some(r=>r.fav)?chip('fav',ic('heart')+'Favorieten'):'';
  body.innerHTML=`<div class="srow2"><label class="search">${ic('search')}<input id="rq" type="search" placeholder="Zoek op naam, ingrediënt of label" value="${E(rq)}" autocomplete="off" enterkeyhint="search"></label>
    <button class="ib vtog" id="rvtog" aria-label="${rview==='grid'?'Toon als lijst':'Toon als fotogrid'}">${ic(rview==='grid'?'list':'grid')}</button></div>
    ${(tags.length||favChips)?`<div class="fchips" id="rfil">${chip('all','Alles')}${favChips}${tags.map(t=>chip('tag:'+t,esc(t))).join('')}</div>`:''}
    <div id="rlist"></div><p class="note" id="rhelp"></p>`;
  const step=(id,n)=>`<div class="rstep"><button data-d="-.5" data-id="${id}" aria-label="Minder">−</button><b>${fmtP(n)}</b><button data-d=".5" data-id="${id}" aria-label="Meer">+</button></div>`;
  const draw=()=>{
    const q=norm(rq), rs=[...recipes].sort((a,b)=>(isFav(b)?1:0)-(isFav(a)?1:0)||a.name.localeCompare(b.name,'nl'))
      .filter(r=>rf==='all'||(rf==='fav'?r.fav:rf.startsWith('fv:')?!!(r.fv&&r.fv[rf.slice(3)]):(r.tags||[]).includes(rf.slice(4))))
      .filter(r=>!q||norm(r.name).includes(q)||(r.ings||[]).some(i=>norm(i.name||'').includes(q))||(r.tags||[]).some(t=>norm(t).includes(q)));
    const sub=r=>{const t=recTotals(r);return `${Math.round(t.per.k)} kcal per portie · ${fmtP(t.n)}`};
    $('rlist').innerHTML=!rs.length?`<p class="empty">Geen recept gevonden${rq?` voor “${esc(rq)}”`:''}.</p>`
      :rview==='grid'?`<div class="rgrid">${rs.map(r=>{const n=rsel[r.id],im=imgOf(r.img);
        return `<div class="rtile${n?' on':''}" data-id="${r.id}"><div class="rimg${im?'':' ph'}" style="--c:${phColor(r.name)}">${im?`<img src="${im}" alt="" loading="lazy">`:`<span>${initial(r)}</span>`}
          <button class="rck" aria-label="${n?'Niet kiezen':'Kies voor vandaag'}">${ic('check')}</button>${isFav(r)?`<span class="rfav">${ic('heart')}</span>`:''}</div>
          <div class="rtt"><b>${esc(r.name)}</b><span>${Math.round(recTotals(r).per.k)} kcal per portie</span>${n?step(r.id,n):''}</div></div>`}).join('')}</div>`
      :`<div class="card rlistc">${rs.map(r=>{const n=rsel[r.id];
        return `<div class="rrow${n?' on':''}" data-id="${r.id}"><button class="rck" aria-label="${n?'Niet kiezen':'Kies voor vandaag'}">${ic('check')}</button>${recThumb(r)}<div class="rtx"><b>${isFav(r)?`<span class="rfavs">${ic('heart')}</span>`:''}${esc(r.name)}</b><span>${sub(r)}</span>
        ${n?step(r.id,n):''}</div>${ic('chevR','ch')}</div>`}).join('')}</div>`;
    $('rhelp').textContent=rs.length?'Tik op het rondje om recepten voor vandaag te kiezen, of kies er een paar om er één maaltijd van te maken. Tik op een recept om het te openen.':'';
    const sel=recipes.filter(r=>rsel[r.id]), kc=sel.reduce((a,r)=>a+recTotals(r).per.k*rsel[r.id],0);
    $('rbar').hidden=!sel.length; document.body.classList.toggle('selecting',!!sel.length);
    $('rall').innerHTML=sel.length?`${ic('plus')}Voeg ${sel.length} ${sel.length===1?'recept':'recepten'} toe · ${Math.round(kc)} kcal`:'';
    const two=sel.length>=2; $('rmeal').hidden=!two;
    $('rshop').innerHTML=sel.length?`${ic('cart')}${two?'Op de lijst':'Ingrediënten op de boodschappenlijst'}`:'';
    $('rmeal').innerHTML=two?`${ic('book')}Maak maaltijd`:'';
  };
  $('rq').oninput=()=>{rq=$('rq').value;draw()};
  $('rvtog').onclick=()=>{rview=rview==='grid'?'list':'grid';save('cal.rview',rview);renderRecipes()};
  if($('rfil')) $('rfil').onclick=e=>{const b=e.target.closest('button');if(!b)return;rf=b.dataset.f;[...$('rfil').children].forEach(x=>x.classList.toggle('on',x===b));draw()};
  $('rlist').onclick=e=>{
    const st=e.target.closest('.rstep button');
    if(st){const id=st.dataset.id,n=Math.round((rsel[id]+parseFloat(st.dataset.d))*10)/10;if(n>=.5)rsel[id]=n;draw();return}
    if(e.target.closest('.rstep'))return;
    const row=e.target.closest('.rrow,.rtile'); if(!row)return; const id=row.dataset.id;
    if(e.target.closest('.rck')){ if(rsel[id])delete rsel[id]; else rsel[id]=1; draw(); return }
    recipeView(id);
  };
  $('rshop').onclick=()=>{const b=JSON.stringify(shop),sel=recipes.filter(r=>rsel[r.id]);let c=0;sel.forEach(r=>c+=shopFromRecipe(r,r.por));rsel={};saveShop();showTab('shop',{top:true});toast(c+' ingrediënten op de boodschappenlijst gezet.',shopUndo(b))};
  $('rall').onclick=()=>{const items=recipes.filter(r=>rsel[r.id]).map(r=>recipeItem(r,rsel[r.id]));rsel={};showTab('today',{top:true});addItems(items)};
  // in de volgorde waarin je ze aantikte
  $('rmeal').onclick=()=>{const sel=Object.keys(rsel).map(id=>[recipes.find(r=>r.id===id),rsel[id]]).filter(x=>x[0]);if(sel.length<2)return;rsel={};document.body.classList.remove('selecting');recipeEdit(mealDraft(sel))};
  draw();
}
// ----- een maaltijd uit meer recepten: de recepten onder elkaar in één nieuw recept -----
// Eén portie van de maaltijd is één portie van elk onderdeel (of meer, als je bij het kiezen meer porties koos).
// Het is een kopie: wijzig je later een los recept, dan blijft de maaltijd zoals hij is.
function mealDraft(sel){
  const P=Math.max(1,Math.round(rn(sel[0][0].por)||1));
  const d={id:rid(),name:sel.map(([r])=>r.name).join(' + '),por:String(P),notes:'',ings:[],tags:[],isNew:true,fromMeal:sel.length};
  const notes=[], tp=[];
  sel.forEach(([r,n])=>{
    const f=P*(n||1)/Math.max(.5,rn(r.por)||1), sc=v=>String(Math.round(rn(v)*f*100)/100);
    (r.ings||[]).forEach(i=>{ const c={...i,sec:r.name}; if(rn(c.g)) c.g=sc(c.g); if(rn(c.q)) c.q=sc(c.q); syncG(c); d.ings.push(c) });
    const t=String(r.notes||'').trim(); if(t) notes.push(r.name+':\n'+t);
    if(!d.img&&r.img) d.img=r.img;
    (r.tpics||[]).forEach(x=>tp.push(x)); (r.tags||[]).forEach(x=>{if(!d.tags.includes(x))d.tags.push(x)});
    if(!d.video&&r.video) d.video=r.video;
  });
  d.notes=notes.join('\n\n'); if(tp.length) d.tpics=tp;
  if(!d.ings.length) d.ings.push(blankIng());
  return d;
}
// kopjes boven de ingrediënten van elk onderdeel (alleen bij een maaltijd uit meer recepten)
const secHead=(ings,n,cls)=>{const i=ings[n],has=ings.some(x=>x.sec);if(!has)return '';const sec=i.sec||'Overig',prev=n?(ings[n-1].sec||'Overig'):null;return sec!==prev?`<div class="${cls}">${esc(sec)}</div>`:''};
function drawMeals(){
  document.body.classList.remove('selecting');
  const ks=Object.keys(meals).sort((a,b)=>meals[a].label.localeCompare(meals[b].label,'nl'));
  $('rbody').innerHTML=ks.length?`<p class="hint">Tik op een maaltijd om hem aan vandaag toe te voegen. Je kunt ook gewoon de naam typen of zeggen.</p>
    <div class="card" id="mlist">${ks.map(k=>`<div class="mealrow" data-k="${esc(k)}"><span class="ico tint plain">${ic('bowl')}</span><div class="t"><b>${esc(meals[k].label)}</b><span>${meals[k].items.map(i=>esc(i.name)).join(', ')}</span></div><span class="k">${mealKcal(meals[k])||''}${mealKcal(meals[k])?' <small>kcal</small>':''}</span><button class="sdel" data-del="${esc(k)}" aria-label="Verwijder ${esc(meals[k].label)}">${ic('trash')}</button></div>`).join('')}</div>`
    :`<div class="card emptyst"><div class="eic">${ic('bowl')}</div><b>Nog geen maaltijden</b><p>Voer je twee of meer producten tegelijk in, dan kun je ze als maaltijd bewaren. Daarna typ of zeg je alleen de naam, bijvoorbeeld “mijn ontbijt”.</p></div>`;
  if(!ks.length) return;
  $('mlist').onclick=e=>{
    const d=e.target.closest('[data-del]'); if(d){if(!confirm('"'+meals[d.dataset.del].label+'" verwijderen?'))return;delete meals[d.dataset.del];save('cal.meals',meals);renderRecipes();return}
    const row=e.target.closest('.mealrow'); if(row) submit(meals[row.dataset.k].label);
  };
}
// oude namen blijven werken
function recipesSheet(){ showTab('recipes') }
function mealsSheet(){ rseg='meal'; showTab('recipes') }

// ----- een recept bekijken: grote foto, voedingswaarde, eten, boodschappen, bereiding -----
// de bereiding als losse stappen, voor de stappenlijst en de kookmodus
// Een korte regel die eindigt op een dubbele punt ("Rijst:") begint een nieuw onderdeel, met eigen stappen.
const PSEC=/^([^\d].{0,40}):$/;
function prepSecs(t){
  const out=[]; let cur={t:'',lines:[]};
  String(t||'').split(/\r?\n/).forEach(l=>{const m=l.trim().match(PSEC); if(m){ if(cur.t||cur.lines.some(x=>x.trim())) out.push(cur); cur={t:m[1].trim(),lines:[]} } else cur.lines.push(l)});
  out.push(cur);
  return out.map(x=>({t:x.t,steps:prepSteps1(x.lines.join('\n'))})).filter(x=>x.steps.length);
}
const prepSteps=t=>prepSecs(t).flatMap(x=>x.steps);
function prepSteps1(t){
  const L=String(t||'').split(/\r?\n/).map(x=>x.trim()).filter(Boolean), num=/^(?:stap\s*)?\d{1,2}\s*[.):-]\s*/i;
  if(!L.length) return [];
  if(L.filter(l=>num.test(l)).length>=Math.ceil(L.length*.6)){const st=[];L.forEach(l=>{if(num.test(l)||!st.length)st.push(l.replace(num,''));else st[st.length-1]+=' '+l});return st}
  if(L.length===1&&L[0].length>180) return L[0].replace(/([.!?])\s+(?=[A-ZÀ-Ý])/g,'$1\n').split('\n').filter(Boolean); // geen lookbehind: die kent Safari pas sinds iOS 16.4
  return L;
}
// wie het recept het laatst wijzigde (alleen als je deelt met je huishouden)
function lastEdit(r){
  if(!window.samen||!samen.on||!r.et) return '';
  const d=new Date(r.et), t=new Date(); t.setHours(0,0,0,0);
  const day=d>=t?'vandaag':d>=t-864e5?'gisteren':'op '+d.toLocaleDateString('nl-NL',{day:'numeric',month:'short'});
  return 'Laatst gewijzigd door '+(r.eb===samen.uid?'jou':esc(r.ebName||'iemand'))+' '+day;
}
function recipeView(id,eat,keep){
  const r=recipes.find(x=>x.id===id); if(!r) return showTab('recipes');
  eat=eat||1;
  const t=recTotals(r), fmt=n=>String(n).replace('.',','), vu=safeUrl(r.video), photo=imgOf(r.img), tp=(r.tpics||[]).map(imgOf).filter(Boolean), secs=prepSecs(r.notes), steps=secs.flatMap(x=>x.steps);
  const g0=n=>Math.round(n)+' g', por=Math.max(.5,rn(r.por)||1);
  openPage(`${pageHead({back:'Recepten',title:esc(r.name),right:`<button class="dact fav${isFav(r)?' on':''}" id="rfav" aria-label="${isFav(r)?'Geen favoriet meer':'Maak favoriet'}" aria-pressed="${isFav(r)}">${ic('heart')}</button><button class="dact" id="redit2" aria-label="Bewerken">${ic('edit')}</button>`,onphoto:!!photo})}
  ${photo?`<div class="rhero"><img data-view src="${photo}" alt="${esc(r.name)}"></div>`:''}
  <div class="rbody">
  <h1 class="ptitle">${esc(r.name)}</h1><p class="pmeta">${fmtP(t.n)}${(r.ings||[]).length?' · '+r.ings.length+' ingrediënten':''}${steps.length?' · '+steps.length+' stappen':''}</p>
  ${(r.tags||[]).length?`<div class="tagrow">${r.tags.map(x=>`<span>${esc(x)}</span>`).join('')}</div>`:''}
  ${inHouse()?'<div class="favrow" id="rfavs"></div>':''}
  ${lastEdit(r)?`<p class="lastby">${ic('users')}${lastEdit(r)}</p>`:''}
  <div class="card nutri"><div class="kc"><b>${Math.round(t.per.k)}</b><span>kcal per portie</span></div><div><b>${g0(t.per.p)}</b><span>eiwit</span></div><div><b>${g0(t.per.c)}</b><span>koolh.</span></div><div><b>${g0(t.per.f)}</b><span>vet</span></div></div>
  <p class="wholer">Hele recept: ${Math.round(t.total.k).toLocaleString('nl-NL')} kcal · ${macroLine(t.total)}</p>
  <div class="card eatbox"><div class="step"><button id="rmin" aria-label="Minder">−</button><b id="reat"></b><button id="rplus" aria-label="Meer">+</button></div>
  <button class="btn" id="radd"></button></div>
  ${steps.length?`<button class="btn cookbtn" id="rcook">${ic('pot')}Kook stap voor stap</button>`:''}
  <h2>Ingrediënten</h2>
  <div class="card ingl"><div class="porrow"><span>Hoeveelheden voor</span><div class="rstep"><button id="smin" aria-label="Minder porties">−</button><b id="sn"></b><button id="splus" aria-label="Meer porties">+</button></div></div>
  <div id="ingrows"></div>
  <button class="btn sec2" id="rshop1">${ic('cart')}Op de boodschappenlijst</button></div>
  ${(r.notes||tp.length)?`<h2>Bereiding</h2><div class="card pad">${r.notes?(secs.some(x=>x.t)?secs.map(x=>`${x.t?`<div class="psec">${esc(x.t)}</div>`:''}<ol class="steps">${x.steps.map(y=>`<li>${esc(y)}</li>`).join('')}</ol>`).join(''):steps.length>=2?`<ol class="steps">${steps.map(x=>`<li>${esc(x)}</li>`).join('')}</ol>`:`<p class="prep">${esc(String(r.notes).trim())}</p>`):''}
  ${tp.length?`<div class="tthumbs" style="${r.notes?'margin-top:14px':''}">${tp.map((s,i)=>`<div class="tth"><img src="${s}" data-view alt="Foto ${i+1}"></div>`).join('')}</div><p class="sub" style="margin:2px 0 0;font-size:12px">Tik op een foto om hem schermvullend te bekijken.</p>`:''}</div>`:''}
  ${vu?`<a class="btn vlink" href="${esc(vu)}" target="_blank" rel="noopener">${ic('play')}Bekijk video</a>`:''}
  <h2>Recept</h2>
  <div class="card lrows"><button class="lrow" id="redit"><span class="lic" style="--c:#0a84ff">${ic('edit')}</span><span class="t">Bewerken</span>${ic('chevR','ch')}</button>
  <button class="lrow" id="rdup"><span class="lic" style="--c:#8e8e93">${ic('copy')}</span><span class="t">Dupliceren</span>${ic('chevR','ch')}</button>
  <button class="lrow danger" id="rdel"><span class="lic">${ic('trash')}</span><span class="t">Verwijderen</span></button></div>
  </div>`,{tab:'recipes',keep});
  $('pg-detail').dataset.rv=id;
  const upd=()=>{$('reat').textContent=fmt(eat)+(eat===1?' portie':' porties');$('radd').innerHTML=ic('plus')+'Voeg '+Math.round(t.per.k*eat)+' kcal toe aan vandaag'};
  // porties omrekenen: de hoeveelheden en de boodschappen volgen het aantal porties
  let sn=por;
  const supd=()=>{const f=sn/por;$('sn').textContent=fmtP(sn);
    $('ingrows').innerHTML=(r.ings||[]).map((i,n,all)=>{const a=ingAmt(i,f);return `${secHead(all,n,'isec')}<div class="ingr"><b>${esc(i.name)||'(zonder naam)'}</b>${a?`<span class="amt">${a}</span>`:''}<small>${Math.round(ingNut(i).k*f)} kcal</small></div>`}).join('');
    $('ingrows').classList.toggle('scaled',sn!==por)};
  supd();
  $('splus').onclick=()=>{sn=Math.round((sn+1)*10)/10;supd()}; $('smin').onclick=()=>{if(sn>1){sn=Math.round((sn-1)*10)/10;supd()}};
  $('rshop1').onclick=()=>{const b=JSON.stringify(shop),c=shopFromRecipe(r,sn);saveShop();showTab('shop',{top:true});toast(c+' ingrediënten op de boodschappenlijst gezet.',shopUndo(b))};
  if($('rcook')) $('rcook').onclick=()=>cookMode(r,sn);
  // altijd het recept zoals het nu is: het kan intussen door een ander gewijzigd zijn
  const now=()=>recipes.find(x=>x.id===r.id)||r;
  // favorieten: het hartje bovenaan is van jou; in een huishouden kun je het recept ook bij een ander onderbrengen
  const paintFav=()=>{ const r=now(), on=isFav(r), b=$('rfav'); b.classList.toggle('on',on); b.setAttribute('aria-pressed',on); b.setAttribute('aria-label',on?'Geen favoriet meer':'Maak favoriet');
    if($('rfavs')) $('rfavs').innerHTML=`<span>Favoriet van</span>${favPeople().map(p=>{const f=!!(r.fv&&r.fv[p.uid]);
      return `<button data-u="${esc(p.uid)}" class="${f?'on':''}" aria-pressed="${f}">${ic('heart')}${esc(p.name||'?')}</button>`}).join('')}` };
  paintFav();
  $('rfav').onclick=()=>{const r=now(), on=!isFav(r); setFav(r,window.samen&&samen.uid,window.samen&&samen.me,on); saveRecipes(); paintFav(); toast(on?'Bewaard bij je favorieten.':'Niet meer bij je favorieten.')};
  if($('rfavs')) $('rfavs').onclick=e=>{const x=e.target.closest('[data-u]'); if(!x) return; const r=now(), p=favPeople().find(p=>p.uid===x.dataset.u); if(!p) return;
    const on=!(r.fv&&r.fv[p.uid]); setFav(r,p.uid,p.name,on); saveRecipes(); paintFav();
    toast(on?'Bij Favorieten '+(p.name||'?')+' gezet.':'Niet meer bij Favorieten '+(p.name||'?')+'.')};
  $('rback').onclick=()=>showTab('recipes',{anim:'pop'});
  document.querySelectorAll('#pg-detail [data-view]').forEach(el=>el.onclick=()=>openViewer(el.getAttribute('src')));
  $('rplus').onclick=()=>{eat=Math.round((eat+.5)*10)/10;upd()};
  $('rmin').onclick=()=>{if(eat>.5){eat=Math.round((eat-.5)*10)/10;upd()}};
  $('radd').onclick=()=>{showTab('today',{top:true});logRecipe(r,eat)};
  $('redit').onclick=$('redit2').onclick=()=>recipeEdit(JSON.parse(JSON.stringify(now())));
  $('rdup').onclick=()=>{const c=JSON.parse(JSON.stringify(now()));c.id=rid();c.name+=' (kopie)';delete c.fav;delete c.fv;recipes.push(c);saveRecipes();recipeView(c.id);toast('Kopie gemaakt. Je kijkt nu naar de kopie.')};
  $('rdel').onclick=()=>{if(!confirm('"'+r.name+'" verwijderen?'))return;recipes=recipes.filter(x=>x.id!==r.id);saveRecipes();showTab('recipes',{anim:'pop'})};
  upd();
}
function recipeItem(r,n){
  const t=recTotals(r);
  return {name:r.name,kcal:Math.round(t.per.k*n),sc:'m',cat:'maaltijd',amt:String(n).replace('.',',')+' × portie',count:n,unit:'portie',per:null,liq:null,
    m:{p:+(t.per.p*n).toFixed(1),c:+(t.per.c*n).toFixed(1),f:+(t.per.f*n).toFixed(1)}};
}
function logRecipe(r,n,tm){ addItems([recipeItem(r,n)],tm); }
// herkent een receptnaam in getypte of gesproken tekst ("2 porties lasagne"), logt die en geeft de rest van de tekst terug
const RQ={een:1,twee:2,drie:3,vier:4,vijf:5,half:.5,halve:.5,'een half':.5,'een halve':.5,anderhalf:1.5,anderhalve:1.5};
function recipeLog(txt,tm){
  if(!recipes.length) return txt;
  let out=norm(txt), hit=false;
  [...recipes].sort((a,b)=>b.name.length-a.name.length).forEach(r=>{
    const nm=norm(r.name).replace(/[.*+?^${}()|[\]\\]/g,'\\$&'); if(!nm) return;
    const re=new RegExp('(^| )(?:(\\d+(?:[.,]\\d+)?|een halve|een half|anderhalve|anderhalf|halve|half|een|twee|drie|vier|vijf) )?(?:(?:porties?|bordjes?|bakjes?) )?(?:van )?(?:de |het |mijn )?'+nm+'( |$)');
    const m=out.match(re); if(!m) return;
    const q=m[2]?(RQ[m[2]]??parseFloat(m[2].replace(',','.'))):1;
    out=out.replace(re,' ').replace(/\s+/g,' ').trim(); hit=true;
    logRecipe(r,q>0?q:1,tm);
  });
  return hit?out:txt;
}

// ----- maken en bewerken -----
function blankIng(){return {name:'',g:'',k:'',p:'',c:'',f:''}}
function recipeEdit(d){
  const ingHTML=(i,n)=>`${secHead(d.ings,n,'isec')}<div class="ing"><div class="r1"><div style="flex:1;min-width:0"><label>Ingrediënt</label><input class="rin" type="text" data-n="${n}" data-f="name" value="${E(i.name)}" placeholder="bijv. bloem"></div>
    <div style="width:64px"><label>Hoeveel</label><input class="rin" inputmode="decimal" data-n="${n}" data-f="amt" value="${E(isQU(i.u)?i.q:i.g)}"></div>
    <div style="width:104px"><label>Eenheid</label><select class="rin rsel" data-n="${n}" data-f="u">${UNITS.map(([v,l])=>`<option value="${v}"${(i.u||unitOf(i.name,i.u))===v?' selected':''}>${l}</option>`).join('')}</select></div></div>
    ${i.u==='st'?`<div class="r1"><div style="flex:1"><label>Gram per stuk</label><input class="rin" inputmode="decimal" data-n="${n}" data-f="pg" value="${E(i.pg)}" placeholder="bijv. 55 voor een ei"></div></div>`:''}
    <div class="g4"><div><label>kcal /100</label><input class="rin" inputmode="decimal" data-n="${n}" data-f="k" value="${E(i.k)}"></div>
    <div><label>eiwit</label><input class="rin" inputmode="decimal" data-n="${n}" data-f="p" value="${E(i.p)}"></div>
    <div><label>koolh.</label><input class="rin" inputmode="decimal" data-n="${n}" data-f="c" value="${E(i.c)}"></div>
    <div><label>vet</label><input class="rin" inputmode="decimal" data-n="${n}" data-f="f" value="${E(i.f)}"></div></div>
    <div class="pbtn" style="margin-top:8px"><button data-scan="${n}">${ic('scan')}Scan product</button><button data-rm="${n}">${ic('trash')}Verwijder</button></div>
    <p class="sub" id="ik${n}" style="margin:6px 0 0;font-size:12px"></p></div>`;
  const start=(d.fromScan||d.fromMeal)?'':JSON.stringify(d), dirty=()=>JSON.stringify(d)!==start;
  let first=true;
  const draw=()=>{
    const ttl=d.isNew?'Nieuw recept':'Recept bewerken';
    openPage(`${pageHead({back:'Annuleer',txt:true,title:ttl,right:`<button class="dsave" id="rsave2">Bewaar</button>`})}
    <h1 class="ptitle">${ttl}</h1>
    ${d.fromMeal?`<div class="rnote">Een maaltijd van ${d.fromMeal} recepten, onder elkaar. De hoeveelheden zijn voor ${E(d.por)} ${rn(d.por)===1?'portie':'porties'}: één portie van elk onderdeel. Geef de maaltijd een naam en bewaar hem. Wijzig je later een los recept, dan blijft deze maaltijd zoals hij is.</div>`:''}
    ${d.fromScan?`<div class="rnote">Dit is een concept uit je foto. Controleer de namen, hoeveelheden en voedingswaarden.${d.raw?`<details><summary>Gelezen tekst bekijken</summary><pre>${E(d.raw)}</pre></details>`:''}</div>`:''}
    <div class="card pad form"><label>Naam</label><input class="rin" type="text" id="rname" value="${E(d.name)}" placeholder="bijv. lasagne van oma">
    <label>Aantal porties</label><input class="rin" inputmode="decimal" id="rpor" value="${E(d.por)}"></div>
    <h2>Foto van het gerecht</h2><div class="card pad">
    ${imgOf(d.img)?`<img class="rphoto" src="${imgOf(d.img)}" alt=""><div class="pbtn" style="margin:0"><button id="rcam">${ic('camera')}Nieuwe foto</button><button id="rlib">${ic('image')}Kies foto</button><button id="rpx" aria-label="Verwijder foto" style="flex:.5">${ic('trash')}</button></div>`
      :`<div class="rempty"><div class="eic">${ic('image')}</div><p>Nog geen foto</p><div class="pbtn" style="margin:0"><button id="rcam">${ic('camera')}Foto maken</button><button id="rlib">${ic('image')}Kies foto</button></div></div>`}
    <input type="file" id="rf1" accept="image/*" capture="environment" hidden><input type="file" id="rf2" accept="image/*" hidden></div>
    <h2>Ingrediënten</h2><p class="hint">Voedingswaarde per 100 g of 100 ml, zoals op de verpakking. Scan een streepjescode, of typ een naam: bekende producten vul ik zelf in. Kies je eetlepels, theelepels, cups of stuks, dan reken ik het gewicht zelf uit.</p>
    <div class="card pad"><div id="rings">${d.ings.map(ingHTML).join('')}</div>
    <div class="pbtn"><button id="radd2">${ic('plus')}Ingrediënt toevoegen</button></div></div>
    <h2>Bereiding</h2><div class="card pad">
    <div class="pbtn" style="margin:0 0 8px"><button id="rtcam">${ic('camera')}Foto naar tekst</button><button id="rtlib">${ic('image')}Kies foto</button></div>
    <input type="file" id="rtf1" accept="image/*" capture="environment" hidden><input type="file" id="rtf2" accept="image/*" hidden>
    <p class="sub" id="rtst" style="margin:0 4px 8px;font-size:13px"></p>
    <div class="pbtn" style="margin:0 0 10px"><button id="rtadd">${ic('clip')}Foto van de tekst bijvoegen</button></div>
    <input type="file" id="rtf3" accept="image/*" hidden>
    <div class="tthumbs" id="rtth">${(d.tpics||[]).map((s,i)=>imgOf(s)?`<div class="tth"><img src="${imgOf(s)}" data-view alt="Foto ${i+1}"><button data-tx="${i}" aria-label="Verwijder foto">✕</button></div>`:'').join('')}</div>
    <textarea class="rin" id="rnotes" placeholder="Hoe maak je het? Zet elke stap op een eigen regel, bijvoorbeeld 1. 2. 3." style="height:180px;padding:12px;resize:vertical;line-height:1.45">${E(d.notes)}</textarea></div>
    <h2>Labels</h2><div class="card pad"><div class="fchips wrap" id="rtags">${[...new Set([...TAGSUG,...allTags(),...(d.tags||[])])].map(t=>`<button data-t="${esc(t)}" class="${(d.tags||[]).includes(t)?'on':''}">${esc(t)}</button>`).join('')}</div>
    <div class="shopadd" style="margin:12px 0 0"><input class="rin" id="rtagin" type="text" placeholder="Eigen label, bijv. Kerst" autocomplete="off" enterkeyhint="done"><button id="rtaggo" aria-label="Label toevoegen">${ic('plus')}</button></div></div>
    <h2>Video</h2><div class="card pad"><input class="rin" type="url" inputmode="url" id="rvid" placeholder="Plak een link, bijvoorbeeld van YouTube" value="${E(d.video||'')}" autocapitalize="off" autocorrect="off">
    <p class="sub" style="margin:8px 4px 0;font-size:12px">Een videobestand past niet in de app. Met een link open je de video in je browser.</p></div>
    <p class="etot" id="rtot"></p>
    <button class="btn" id="rsave">Opslaan</button>`,{tab:'recipes',keep:!first});
    first=false; $('pg-detail').dataset.rv='';
    leaveGuard=()=>!dirty()||confirm('Je wijzigingen zijn nog niet bewaard. Weggooien?');
    $('rback').onclick=()=>{ if(!leaveGuard())return; leaveGuard=null; if(d.isNew||!recipes.some(r=>r.id===d.id)) showTab('recipes',{anim:'pop'}); else recipeView(d.id) };
    $('rsave2').onclick=()=>save1();
    $('rname').oninput=()=>d.name=$('rname').value;
    $('rpor').oninput=()=>{d.por=$('rpor').value;tot()};
    $('rnotes').oninput=()=>d.notes=$('rnotes').value;
    $('rvid').oninput=()=>d.video=$('rvid').value;
    $('rtags').onclick=e=>{const b=e.target.closest('button');if(!b)return;const t=b.dataset.t;d.tags=d.tags||[];
      if(d.tags.includes(t))d.tags=d.tags.filter(x=>x!==t);else d.tags.push(t);b.classList.toggle('on',d.tags.includes(t))};
    const addTag=()=>{const t=$('rtagin').value.trim().replace(/\s+/g,' ').slice(0,24);if(!t)return;const v=t[0].toUpperCase()+t.slice(1);d.tags=d.tags||[];if(!d.tags.includes(v))d.tags.push(v);draw()};
    $('rtaggo').onclick=addTag; $('rtagin').onkeydown=e=>{if(e.key==='Enter'){e.preventDefault();addTag()}};
    const readText=async f=>{
      if(!f) return; const st=t=>{const e=$('rtst');if(e)e.textContent=t};
      try{
        const t=await ocrNlText(f,st);
        if(!t){st('Ik kon geen tekst lezen. Probeer een scherpere foto met meer licht.');return}
        d.notes=(d.notes&&d.notes.trim()?d.notes.trim()+'\n\n':'')+t; draw(); $('rnotes').scrollIntoView({block:'center'}); toast('Tekst toegevoegd aan de bereiding. Controleer en pas aan.');
      }catch(e){console.error(e);ocrNl=null;st('Lezen is niet gelukt. Controleer je internet voor de eerste keer, of probeer een andere foto.')}
    };
    $('rtadd').onclick=()=>{ if((d.tpics||[]).length>=3){toast('Je kunt maximaal 3 foto\'s bijvoegen. Verwijder er eerst een.');return} $('rtf3').click() };
    $('rtf3').onchange=async()=>{const f=$('rtf3').files[0];if(!f)return;try{d.tpics=[...(d.tpics||[]),await recPhoto(f,1600,.62)];draw();$('rtth').scrollIntoView({block:'center'})}catch(e){toast('Deze foto kan ik niet lezen. Probeer een andere.')}};
    document.querySelectorAll('#rtth [data-tx]').forEach(b=>b.onclick=()=>{d.tpics.splice(+b.dataset.tx,1);draw()});
    document.querySelectorAll('#pg-detail [data-view]').forEach(el=>el.onclick=()=>openViewer(el.getAttribute('src')));
    $('rtcam').onclick=()=>$('rtf1').click(); $('rtlib').onclick=()=>$('rtf2').click();
    $('rtf1').onchange=()=>readText($('rtf1').files[0]); $('rtf2').onchange=()=>readText($('rtf2').files[0]);
    const pick=async f=>{if(!f)return;try{d.img=await recPhoto(f);draw()}catch(e){toast('Deze foto kan ik niet lezen. Probeer een andere.')}};
    $('rcam').onclick=()=>$('rf1').click(); $('rlib').onclick=()=>$('rf2').click();
    $('rf1').onchange=()=>pick($('rf1').files[0]); $('rf2').onchange=()=>pick($('rf2').files[0]);
    if($('rpx')) $('rpx').onclick=()=>{d.img='';draw()};
    document.querySelectorAll('#rings input').forEach(inp=>{
      inp.oninput=()=>{const i=d.ings[+inp.dataset.n],f=inp.dataset.f;
        if(f==='amt'){ if(isQU(i.u)) i.q=inp.value; else i.g=inp.value } else i[f]=inp.value;
        syncG(i); tot()};
      if(inp.dataset.f==='name') inp.onchange=()=>autofill(+inp.dataset.n);
    });
    // andere eenheid: het getal blijft staan en telt voortaan in de nieuwe eenheid (2 en dan el kiezen = 2 eetlepels)
    document.querySelectorAll('#rings select[data-f=u]').forEach(sel=>sel.onchange=()=>{
      const i=d.ings[+sel.dataset.n], was=i.u, u=sel.value, num=isQU(was)?i.q:i.g;
      i.u=u; if(isQU(u)){ i.q=num||''; if(u==='st'&&!rn(i.pg)) i.pg=String(pieceG(i.name)) } else { i.g=num||''; delete i.q }
      if(u!=='st') delete i.pg; syncG(i); draw() });
    document.querySelectorAll('#rings [data-rm]').forEach(b=>b.onclick=()=>{d.ings.splice(+b.dataset.rm,1);if(!d.ings.length)d.ings.push(blankIng());draw()});
    document.querySelectorAll('#rings [data-scan]').forEach(b=>b.onclick=()=>scanInto(+b.dataset.scan));
    $('radd2').onclick=()=>{d.ings.push(blankIng());draw();const l=document.querySelectorAll('#rings input[data-f=name]');l[l.length-1].focus()};
    $('rsave').onclick=save1;
    tot();
  };
  const tot=()=>{
    const t=recTotals(d);
    $('rtot').innerHTML='<span>Per portie</span><b>'+Math.round(t.per.k)+' kcal</b>';
    d.ings.forEach((i,n)=>{const e=$('ik'+n);if(!e)return;
      const kc=rn(i.g)&&rn(i.k)?Math.round(ingNut(i).k)+' kcal':'';
      if(i.u==='st'&&rn(i.q)&&!rn(i.pg)){e.textContent='Vul het gewicht per stuk in, dan reken ik de calorieën uit.';return}
      e.textContent=isQU(i.u)&&rn(i.g)?'≈ '+Math.round(rn(i.g))+' g'+(kc?' · '+kc:''):kc?kc+' in deze hoeveelheid':''});
  };
  const autofill=n=>{
    const i=d.ings[n];
    if(i.u==='st'&&!rn(i.pg)&&pieceG(i.name)){ i.pg=String(pieceG(i.name)); const el=document.querySelector(`#rings input[data-n="${n}"][data-f="pg"]`); if(el) el.value=i.pg }
    syncG(i); tot();
    if(rn(i.k)||rn(i.p)||rn(i.c)||rn(i.f)) return;
    const v=recLookup(i.name); if(!v) return;
    Object.assign(i,{k:v.k,p:v.p,c:v.c,f:v.f});
    ['k','p','c','f'].forEach(f=>{const el=document.querySelector(`#rings input[data-n="${n}"][data-f="${f}"]`);if(el)el.value=i[f]});
    tot();
    toast('Waarden ingevuld ('+v.src+'). Controleer ze even.');
  };
  const scanInto=n=>{
    window.recipeScan=(code,p)=>{
      const i=d.ings[n];
      if(p&&p.kcal100!=null){
        if(!i.name.trim()) i.name=p.name||'';
        i.k=p.kcal100; i.p=p.p100??''; i.c=p.c100??''; i.f=p.f100??'';
        if(!rn(i.g)&&p.serving&&!isQU(i.u)) i.g=p.serving;
        if(i.u==='st'&&!rn(i.pg)&&p.serving){ i.pg=p.serving; syncG(i) }
        if(code) codes[code]={name:p.name,kcal100:p.kcal100,serving:p.serving,sc:p.sc,p100:p.p100,c100:p.c100,f100:p.f100}, save('cal.codes',codes);
      } else toast('Product niet gevonden. Vul de waarden zelf in.');
      draw();
    };
    scanStart();
  };
  let saving=false;
  const save1=async()=>{
    if(saving) return;
    if(!d.name.trim()){toast('Geef het recept een naam.');return}
    // een foto van een ander die nog niet binnen is (alleen een verwijzing) blijft gewoon staan
    let out=JSON.parse(JSON.stringify(d)); delete out.isNew; delete out.fromScan; delete out.raw; delete out.fromMeal; out.tpics=(out.tpics||[]).filter(x=>imgOf(x)||isRef(x));
    if(!out.img||!(imgOf(out.img)||isRef(out.img))) delete out.img;
    out.tags=(out.tags||[]).filter(Boolean); if(!out.tags.length) delete out.tags;
    out.name=out.name.trim(); out.ings=out.ings.filter(i=>i.name.trim()||rn(i.g)||rn(i.q));
    out.ings.forEach(i=>{ if(!isQU(i.u)) delete i.q; if(i.u!=='st') delete i.pg; syncG(i) });
    if(!out.ings.length){toast('Voeg minstens één ingrediënt toe.');return}
    if(out.video&&!safeUrl(out.video)){toast('De videolink klopt niet. Controleer hem of maak het veld leeg.');return}
    out.video=out.video?safeUrl(out.video):'';
    saving=true; await imgsReady; out=await storeRecipeImgs(out); saving=false; // nieuwe foto's naar de database
    const x=recipes.findIndex(r=>r.id===out.id), old=x>=0?recipes[x]:null; if(x>=0) recipes[x]=out; else recipes.push(out);
    if(!saveRecipes()){ if(old) recipes[x]=old; else recipes.pop(); return }
    leaveGuard=null; recipeView(out.id);
  };
  draw();
}

// ----- recept inscannen: foto -> tekst (op je telefoon, geen internet nodig na de eerste keer) -> concept -----
const RU={g:1,gr:1,gram:1,kg:1000,kilo:1000,ml:1,cl:10,dl:100,l:1000,liter:1000,el:15,eetlepel:15,eetlepels:15,tbsp:15,tbs:15,tl:5,theelepel:5,theelepels:5,tsp:5,ts:5,cups:240,cup:240,kopje:150,kopjes:150};
// welke woorden uit een gescand recept bij welke eenheid in de app horen
const RUQ={el:'el',eetlepel:'el',eetlepels:'el',tbsp:'el',tbs:'el',tl:'tl',theelepel:'tl',theelepels:'tl',tsp:'tl',ts:'tl',cup:'cup',cups:'cup'};
const RCOUNT='stuk|stuks|stukje|stukjes|teen|tenen|bol|bos|bosje|blik|blikje|pak|pakje|zakje|plak|plakken|snufje|handje|takje|takjes|bundel|mespunt';
const RQTY='\\d+(?:[.,]\\d+)?(?:\\s*[-–]\\s*\\d+(?:[.,]\\d+)?)?|\\d+\\s*/\\s*\\d+|[½¼¾]|(?:een|twee|drie|vier|vijf)\\b';
const RLINE=new RegExp('^[-•*·o>]?\\s*(?:('+RQTY+')\\s*)?(?:('+Object.keys(RU).join('|')+'|'+RCOUNT+')\\.?\\s+)?(?:van\\s+)?(.{2,})$','i');
const WORDNUM={een:1,twee:2,drie:3,vier:4,vijf:5,'½':.5,'¼':.25,'¾':.75};
function qtyNum(q){
  if(!q) return null; q=q.toLowerCase().trim();
  if(WORDNUM[q]!=null) return WORDNUM[q];
  const fr=q.match(/^(\d+)\s*\/\s*(\d+)$/); if(fr) return +fr[1]/+fr[2];
  const m=q.match(/^\d+(?:[.,]\d+)?/); return m?parseFloat(m[0].replace(',','.')):null;
}
function parseRecipeText(text){
  const lines=String(text||'').split(/\r?\n/).map(l=>l.replace(/\s+/g,' ').trim()).filter(l=>l.replace(/[^a-z0-9à-ÿ]/gi,'').length>=2);
  const d={id:rid(),name:'',por:'4',notes:'',ings:[],isNew:true,fromScan:true,raw:String(text||'').trim()};
  const hIng=/^ingredi[eë]nten\b/i, hPrep=/^(bereiding(swijze)?|werkwijze|zo maak je het|instructies|aanpak|methode)\b/i;
  let mode='head'; const prep=[];
  const parseIng=(l)=>{
    const m=l.match(RLINE); if(!m) return null;
    let [,q,u,name]=m; const n=qtyNum(q);
    name=name.replace(/\(.*?\)/g,'').replace(/[,;:.]+$/,'').trim().replace(/^van\s+/i,'');
    if(name.length<2||!/[a-zà-ÿ]{2}/i.test(name)) return null;
    u=u?u.toLowerCase():''; let g='';
    name=name.toLowerCase();
    // lepels, cups en stuks blijven zo staan; de app rekent het gewicht zelf uit
    if(n!=null&&RUQ[u]){ const i={name,q:String(n),u:RUQ[u],g:'',k:'',p:'',c:'',f:''}; syncG(i); return {ing:i,hasQty:true} }
    if(n!=null&&!u&&n>=20) return {ing:{name,g:String(n),k:'',p:'',c:'',f:''},hasQty:true};   // "200 bloem": dat zijn grammen
    if(n!=null&&(!u||/^stuks?$/.test(u))){ const i={name,q:String(n),u:'st',pg:String(pieceG(name)),g:'',k:'',p:'',c:'',f:''}; syncG(i); return {ing:i,hasQty:true} }
    if(n!=null&&u&&RU[u]) g=Math.round(n*RU[u]);
    return {ing:{name,g:g===''?'':String(g),k:'',p:'',c:'',f:'',...(['ml','cl','dl','l','liter'].includes(u)?{u:'ml'}:{})},hasQty:n!=null};
  };
  for(const l of lines){
    const por=l.match(/(\d+)\s*(personen|persoon|porties|portie)\b/i); if(por&&mode==='head'&&!d.porFound){d.por=por[1];d.porFound=true}
    if(hIng.test(l)){mode='ing';continue}
    if(hPrep.test(l)){mode='prep';continue}
    if(mode==='head'){
      const p=parseIng(l);
      if(p&&p.hasQty&&d.name){mode='ing';d.ings.push(p.ing);continue}
      if(!d.name&&!por&&/[a-zà-ÿ]{3}/i.test(l)&&!/^\d/.test(l)){d.name=l.replace(/[.:;,\-–]+$/,'').trim();continue}
      continue;
    }
    if(mode==='ing'){
      const p=parseIng(l);
      if(p&&(p.hasQty||l.length<=28)&&!/[.!]$/.test(l)){d.ings.push(p.ing);continue}
      mode='prep';
    }
    prep.push(l);
  }
  delete d.porFound;
  d.notes=prep.join('\n');
  d.ings.forEach(i=>{const v=recLookup(i.name);if(v)Object.assign(i,{k:String(v.k),p:String(v.p),c:String(v.c),f:String(v.f)})});
  if(!d.ings.length) d.ings.push(blankIng());
  return d;
}
let ocrNl=null;
// Voorbewerking voor tekst op papier: schaal naar ~2200 px breed en maak zwart-wit met een lokale drempel,
// zodat schaduw en ongelijk licht op een telefoonfoto de tekst niet verpesten.
async function prepForText(file){
  const bmp=await createImageBitmap(file);
  const sc=Math.min(2200/bmp.width,3200/bmp.height,2), W=Math.max(8,Math.round(bmp.width*sc)), H=Math.max(8,Math.round(bmp.height*sc));
  const c=document.createElement('canvas'); c.width=W; c.height=H; const x=c.getContext('2d'); x.drawImage(bmp,0,0,W,H);
  const im=x.getImageData(0,0,W,H), d=im.data, g=new Float32Array(W*H);
  for(let i=0;i<W*H;i++) g[i]=.3*d[i*4]+.59*d[i*4+1]+.11*d[i*4+2];
  const S=new Uint32Array((W+1)*(H+1));
  for(let y=1;y<=H;y++){let row=0;for(let xx=1;xx<=W;xx++){row+=g[(y-1)*W+xx-1];S[y*(W+1)+xx]=S[(y-1)*(W+1)+xx]+row}}
  const r=Math.max(8,Math.round(W/48)); let dark=0;
  for(let y=0;y<H;y++){const y0=Math.max(0,y-r),y1=Math.min(H-1,y+r);
    for(let xx=0;xx<W;xx++){const x0=Math.max(0,xx-r),x1=Math.min(W-1,xx+r);
      const s=S[(y1+1)*(W+1)+x1+1]-S[y0*(W+1)+x1+1]-S[(y1+1)*(W+1)+x0]+S[y0*(W+1)+x0], n=(x1-x0+1)*(y1-y0+1);
      const v=g[y*W+xx]<(s/n)*.82?0:255; if(!v) dark++; const i=(y*W+xx)*4; d[i]=d[i+1]=d[i+2]=v}}
  if(dark>W*H*.55) for(let i=0;i<d.length;i+=4){d[i]=d[i+1]=d[i+2]=255-d[i]} // lichte letters op donker: omkeren
  x.putImageData(im,0,0); return c;
}
// één Nederlandse tekstherkenner voor de hele app (recepten en kassabonnen); st(tekst) toont de voortgang
let ocrNlSt=()=>{}, ocrNlLabel='';
async function ocrNlWorker(st,label){
  ocrNlSt=st||(()=>{}); ocrNlLabel=label||'';
  if(!window.Tesseract) await loadScript('ocr/tesseract.min.js');
  if(!ocrNl) ocrNl=await Tesseract.createWorker('nld',1,{workerPath:'ocr/worker.min.js',corePath:'ocr/core',langPath:'ocr/lang',gzip:true,
    logger:m=>{ if(/loading/.test(m.status||'')) ocrNlSt('Taaldata laden…'); else if(m.status==='recognizing text') ocrNlSt((ocrNlLabel||'Tekst lezen…')+' '+Math.round((m.progress||0)*100)+'%') }});
  return ocrNl;
}
// leest Nederlandse tekst uit een foto; st(tekst) toont de voortgang
async function ocrNlText(file,st){
  st('Foto voorbereiden…');
  const wk=await ocrNlWorker(st);
  await wk.setParameters({tessedit_pageseg_mode:'3',preserve_interword_spaces:'0',user_defined_dpi:'0'});
  const r=await wk.recognize(await prepForText(file));
  return String(r.data.text||'').replace(/[ \t]+\n/g,'\n').replace(/\n{3,}/g,'\n\n').trim();
}
function scanRecipeSheet(){
  openPage(`${pageHead({back:'Recepten',title:'Recept inscannen'})}
  <h1 class="ptitle">Recept inscannen</h1>
  <p class="pmeta">Maak een foto van een recept uit een kookboek, tijdschrift of website. Ik lees de tekst en maak er een concept van dat je daarna kunt aanpassen.</p>
  <div class="card emptyst"><div class="eic">${ic('scan')}</div><b>Gedrukte tekst werkt het best</b><p>Zorg voor goed licht en houd je telefoon recht boven de bladzijde.</p>
  <div class="pbtn"><button class="pri" id="rscam">${ic('camera')}Foto maken</button><button id="rslib">${ic('image')}Kies foto</button></div>
  <p class="sub" id="rsstat" style="margin:14px 0 0"></p></div>
  <input type="file" id="rsf1" accept="image/*" capture="environment" hidden><input type="file" id="rsf2" accept="image/*" hidden>
  <p class="note">De foto blijft op je telefoon. De eerste keer laadt de app de Nederlandse taaldata (ongeveer 6 MB).</p>`,{tab:'recipes'});
  const st=t=>{const e=$('rsstat');if(e)e.textContent=t};
  $('rback').onclick=()=>showTab('recipes',{anim:'pop'}); $('rscam').onclick=()=>$('rsf1').click(); $('rslib').onclick=()=>$('rsf2').click();
  const run=async f=>{
    if(!f) return;
    try{
      const text=await ocrNlText(f,st);
      const d=parseRecipeText(text);
      if(!d.raw){st('Ik kon geen tekst lezen. Probeer een scherpere foto met meer licht.');return}
      recipeEdit(d);
    }catch(e){ console.error(e); ocrNl=null; st('Lezen is niet gelukt. Controleer je internet voor de eerste keer, of probeer een andere foto.') }
  };
  $('rsf1').onchange=()=>run($('rsf1').files[0]); $('rsf2').onchange=()=>run($('rsf2').files[0]);
}

// ----- foto schermvullend bekijken: tik om in te zoomen, kruisje of tik ernaast om te sluiten -----
function openViewer(src){
  if(!safeImg(src)) return;
  const v=document.createElement('div'); v.className='iview';
  v.innerHTML=`<div class="ivs"><img src="${src}" alt=""></div><button class="ix" aria-label="Sluiten">✕</button><div class="ihint">Tik op de foto om in te zoomen</div>`;
  document.body.appendChild(v);
  const onKey=e=>{if(e.key==='Escape')close()}, close=()=>{v.remove();document.removeEventListener('keydown',onKey)};
  document.addEventListener('keydown',onKey);
  v.querySelector('.ix').onclick=close;
  const sc=v.querySelector('.ivs'); sc.onclick=e=>{if(e.target===sc)close()};
  v.querySelector('img').onclick=()=>{v.classList.toggle('zoom');v.querySelector('.ihint').textContent=v.classList.contains('zoom')?'Tik op de foto om uit te zoomen':'Tik op de foto om in te zoomen'};
  setTimeout(()=>{const h=v.querySelector('.ihint');if(h)h.style.opacity=0},2500);
}

// ----- kookmodus: één stap tegelijk in grote letters, ingrediënten om af te vinken, kookwekkers, scherm blijft aan -----
function cookMode(r,sn){
  const secs=prepSecs(r.notes), steps=secs.flatMap(x=>x.steps), stt=secs.flatMap(x=>x.steps.map(()=>x.t)); if(!steps.length) return;
  const por=Math.max(.5,rn(r.por)||1), f=(sn||por)/por, got=new Set(), timers=[];
  let i=0, view='steps', wl=null;
  const v=document.createElement('div'); v.className='cook'; v.setAttribute('role','dialog'); v.setAttribute('aria-label','Kookmodus '+r.name);
  v.innerHTML=`<header class="chead"><button class="cx" id="cx" aria-label="Kookmodus sluiten">${ic('x')}</button><div class="ct"><b>${esc(r.name)}</b><small id="cwl"></small></div><span class="cpad"></span></header>
  <div class="segc cseg" id="cseg"><button data-v="steps" class="on">Stappen</button><button data-v="ings">Ingrediënten · ${fmtP(sn||por)}</button></div>
  <div class="cbar"><i id="cprog"></i></div>
  <div class="cbody" id="cbody"></div>
  <div class="ctimers" id="ctimers"></div>
  <div class="cnav"><button id="cprev">${ic('chevL')}Vorige</button><button id="cnext" class="pri">Volgende${ic('chevR')}</button></div>`;
  document.body.appendChild(v); document.body.classList.add('cooking');
  const $c=id=>v.querySelector('#'+id);
  // kookwekkers uit de tekst halen: "20 minuten", "1 uur", "10-15 min"
  const TRX=/(\d+(?:[.,]\d+)?)(?:\s*(?:-|–|tot)\s*(\d+(?:[.,]\d+)?))?\s*(minuten|minuut|min\b|uur|kwartier|seconden|sec\b)/gi;
  const found=t=>[...t.matchAll(TRX)].map(m=>{const n=parseFloat((m[2]||m[1]).replace(',','.')),u=m[3].toLowerCase();return {s:Math.round(u.startsWith('uur')?n*3600:u.startsWith('kwart')?n*900:u.startsWith('sec')?n:n*60),l:m[0]}}).filter(x=>x.s>0&&x.s<=6*3600);
  const mmss=s=>{s=Math.max(0,Math.ceil(s));const h=Math.floor(s/3600),m=Math.floor(s%3600/60),x=s%60;return (h?h+':'+String(m).padStart(2,'0'):m)+':'+String(x).padStart(2,'0')};
  const draw=()=>{
    $c('cprog').style.width=((i+1)/steps.length*100)+'%';
    if(view==='steps'){
      const tm=found(steps[i]);
      $c('cbody').innerHTML=`<p class="cnum">${stt[i]?esc(stt[i])+' · ':''}Stap ${i+1} van ${steps.length}</p><p class="ctext">${esc(steps[i])}</p>
      ${tm.length?`<div class="ctm">${tm.map((x,k)=>`<button data-s="${x.s}" data-l="${esc(x.l)}">${ic('timer')}Kookwekker ${esc(x.l)}</button>`).join('')}</div>`:''}`;
      $c('cprev').disabled=i===0; $c('cnext').innerHTML=i===steps.length-1?ic('check')+'Klaar':'Volgende'+ic('chevR');
    }else{
      $c('cbody').innerHTML=`<div class="cings">${(r.ings||[]).map((g,k,all)=>{return `${secHead(all,k,'isec csec')}<button class="cing${got.has(k)?' on':''}" data-k="${k}"><span class="rck">${ic('check')}</span><b>${esc(g.name)||'(zonder naam)'}</b>${ingAmt(g,f)?`<span class="amt">${ingAmt(g,f)}</span>`:''}</button>`}).join('')}</div><p class="note">Tik een ingrediënt aan als je het klaar hebt staan.</p>`;
    }
    v.querySelector('.cnav').hidden=view!=='steps';
  };
  const go=d=>{const n=i+d;if(n<0)return;if(n>=steps.length){if(tryClose())toast('Eet smakelijk!');return}i=n;draw();$c('cbody').scrollTop=0};
  // een lopende kookwekker gaat verloren bij sluiten, dus eerst even vragen
  const tryClose=()=>{if(timers.some(t=>!t.done)&&!confirm('Er loopt nog een kookwekker. Kookmodus toch sluiten?'))return false;close();return true};
  // scherm aan houden zolang de kookmodus open is (werkt op iPhone met een recente iOS)
  const lock=async()=>{try{if('wakeLock' in navigator){wl=await navigator.wakeLock.request('screen');$c('cwl').textContent='Scherm blijft aan'}}catch(e){$c('cwl').textContent=''}};
  const onVis=()=>{if(document.visibilityState==='visible'&&v.isConnected)lock()};
  const onKey=e=>{if(e.key==='Escape')tryClose();else if(e.key==='ArrowRight')go(1);else if(e.key==='ArrowLeft')go(-1)};
  const tick=setInterval(()=>{const now=Date.now();timers.forEach(t=>{if(!t.done&&now>=t.end){t.done=true;ring(t)}});drawTimers()},1000);
  function ring(t){
    try{const a=cookMode.ac;if(a){a.resume&&a.resume();[0,.4,.8,1.6,2,2.4].forEach(s=>{const o=a.createOscillator(),g=a.createGain();o.frequency.value=880;g.gain.setValueAtTime(.0001,a.currentTime+s);g.gain.exponentialRampToValueAtTime(.5,a.currentTime+s+.02);g.gain.exponentialRampToValueAtTime(.0001,a.currentTime+s+.32);o.connect(g);g.connect(a.destination);o.start(a.currentTime+s);o.stop(a.currentTime+s+.34)})}}catch(e){}
    try{navigator.vibrate&&navigator.vibrate([300,150,300])}catch(e){}
    toast('Kookwekker klaar: '+t.l+' ('+t.step+')');
  }
  function drawTimers(){
    $c('ctimers').innerHTML=timers.map((t,k)=>`<div class="ctimer${t.done?' done':''}"><span>${ic('timer')}${t.done?'Klaar':mmss((t.end-Date.now())/1000)}<small>${esc(t.l)} · stap ${t.n}</small></span><button data-x="${k}" aria-label="Kookwekker stoppen">${ic('x')}</button></div>`).join('');
  }
  function close(){clearInterval(tick);document.removeEventListener('visibilitychange',onVis);document.removeEventListener('keydown',onKey);try{wl&&wl.release()}catch(e){}v.remove();document.body.classList.remove('cooking')}
  $c('cx').onclick=tryClose; $c('cprev').onclick=()=>go(-1); $c('cnext').onclick=()=>go(1);
  $c('cseg').onclick=e=>{const b=e.target.closest('button');if(!b)return;view=b.dataset.v;[...$c('cseg').children].forEach(x=>x.classList.toggle('on',x===b));draw()};
  $c('cbody').onclick=e=>{
    const tb=e.target.closest('[data-s]');
    if(tb){ try{const A=window.AudioContext||window.webkitAudioContext;if(A&&!cookMode.ac)cookMode.ac=new A();cookMode.ac&&cookMode.ac.resume&&cookMode.ac.resume()}catch(x){}
      timers.push({end:Date.now()+(+tb.dataset.s)*1000,l:tb.dataset.l,n:i+1,step:'stap '+(i+1),done:false});drawTimers();toast('Kookwekker gestart: '+tb.dataset.l+'.');return }
    const g=e.target.closest('.cing'); if(g){const k=+g.dataset.k;got.has(k)?got.delete(k):got.add(k);g.classList.toggle('on',got.has(k))}
  };
  $c('ctimers').onclick=e=>{const b=e.target.closest('[data-x]');if(b){timers.splice(+b.dataset.x,1);drawTimers()}};
  // vegen naar links of rechts gaat naar de volgende of vorige stap
  let x0=null; $c('cbody').addEventListener('touchstart',e=>{x0=e.touches[0].clientX},{passive:true});
  $c('cbody').addEventListener('touchend',e=>{if(x0==null||view!=='steps')return;const dx=e.changedTouches[0].clientX-x0;x0=null;if(Math.abs(dx)>60)go(dx<0?1:-1)},{passive:true});
  document.addEventListener('visibilitychange',onVis); document.addEventListener('keydown',onKey);
  lock(); draw();
}
