// ---------- navigatie: tabbalk onderin, schermen met een terugknop, en het scherm Ik ----------
// Gebruikt app.js (render, renderCounts, ic, sheets), recipes.js (renderRecipes), shop.js (renderShop) en samen.js (Samen delen).
const TABS={home:{t:'Start',h:''},today:{t:'Vandaag',h:'vandaag'},recipes:{t:'Recepten',h:'recepten'},shop:{t:'Boodschappen',h:'boodschappen'},me:{t:'Ik',h:'ik'}};
let tab='home', leaveGuard=null; const tabY={};

function setTabUI(t){
  tab=t; document.body.dataset.tab=t;
  document.querySelectorAll('.tabbar button').forEach(b=>{const on=b.dataset.tab===t;b.classList.toggle('on',on);if(on)b.setAttribute('aria-current','page');else b.removeAttribute('aria-current')});
}
function renderTab(t){ if(t==='recipes')renderRecipes(); else if(t==='shop')renderShop(); else if(t==='me')renderMe(); else if(t==='home')renderHome(); else render(); }
// toon een tab; o.top: begin bovenaan, o.anim: 'pop' als je terugkomt uit een recept
function showTab(t,o={}){
  if(!TABS[t]) t='home';
  if(leaveGuard&&!leaveGuard()) return false;
  leaveGuard=null;
  const det=$('pg-detail');
  if(det.hidden) tabY[tab]=scrollY;
  det.hidden=true; det.innerHTML=''; det.className='page detail';
  document.body.classList.remove('indetail','selecting');
  if(t!=='today'&&typeof addMoment!=='undefined'&&addMoment) setMoment(null); // weg van Calorieën: niet meer naar ontbijt/lunch
  setTabUI(t);
  document.querySelectorAll('.page[data-tab]').forEach(p=>{p.hidden=p.dataset.tab!==t;p.classList.remove('push','pop')});
  renderTab(t);
  const pg=$('pg-'+t); if(o.anim){void pg.offsetWidth;pg.classList.add(o.anim)}
  try{history.replaceState(null,'',TABS[t].h?'#'+TABS[t].h:location.pathname+location.search)}catch(e){}
  $('toptitle').textContent=t==='today'?$('dayname').textContent:TABS[t].t;
  scrollTo(0,o.top?0:(tabY[t]||0)); onScroll();
  return true;
}
// open een scherm met een terugknop (recept, bewerken, inscannen); o.keep: zelfde scherm opnieuw tekenen zonder te verspringen
function openPage(html,o={}){
  const det=$('pg-detail');
  if(det.hidden) tabY[tab]=scrollY;
  if(o.tab&&o.tab!==tab) setTabUI(o.tab);
  document.querySelectorAll('.page[data-tab]').forEach(p=>p.hidden=true);
  document.body.classList.remove('selecting'); document.body.classList.add('indetail');
  const y=scrollY;
  det.className='page detail'; det.innerHTML=html; det.hidden=false;
  if(o.keep) scrollTo(0,y); else { scrollTo(0,0); void det.offsetWidth; det.classList.add(o.back?'pop':'push') }
  onScroll();
}
// kop van zo'n scherm: terugknop links, titel in het midden (verschijnt bij scrollen), knoppen rechts
function pageHead(o){
  return `<header class="dh${o.onphoto?' onphoto':''}"><button class="dback${o.txt?' txt':''}" id="rback"${o.txt?'':` aria-label="Terug naar ${o.back}"`}>${o.txt?'':ic('chevL')}<span>${o.back}</span></button><b class="dt">${o.title||''}</b><div class="dacts">${o.right||''}</div></header>`;
}
function onScroll(){
  const y=scrollY, dh=document.querySelector('#pg-detail:not([hidden]) .dh');
  document.body.classList.toggle('scrolled',y>48);
  if(dh){const h=document.querySelector('#pg-detail .rhero');dh.classList.toggle('solid',h?y>h.offsetHeight-100:y>6)}
}
addEventListener('scroll',onScroll,{passive:true});

// tabbalk: nog een keer op de actieve tab tikken brengt je terug naar boven, of terug uit een recept
document.querySelector('.tabbar').onclick=e=>{
  const b=e.target.closest('button[data-tab]'); if(!b) return; const t=b.dataset.tab;
  if(t===tab&&$('pg-detail').hidden){scrollTo({top:0,behavior:'smooth'});return}
  showTab(t,t===tab?{anim:'pop'}:{});
};

// ---------- het scherm Ik ----------
function renderMe(){
  const b=bmr(), lb=+localStorage.getItem('cal.lastbackup')||0, sm=load('cal.samen',null);
  const facts=[prof.w?String(prof.w).replace('.',',')+' kg':'',prof.h?prof.h+' cm':'',prof.a?prof.a+' jaar':''].filter(Boolean).join(' · ')||'Vul je gegevens in';
  let n=0,sum=0; for(let i=0;i<7;i++){const d=new Date();d.setDate(d.getDate()-i);const k=dkey(d),es=entries.filter(e=>e.d===k);if(es.length){n++;sum+=es.reduce((a,e)=>a+e.kcal,0)}}
  const row=(id,c,icon,t,sub)=>`<button class="lrow" id="${id}"><span class="lic" style="--c:${c}">${ic(icon)}</span><span class="t">${t}${sub?`<small>${sub}</small>`:''}</span>${ic('chevR','ch')}</button>`;
  $('pg-me').innerHTML=`<header class="lt"><div><h1>Ik</h1></div></header>
  <button class="card profile" id="m1"><span class="avatar">${ic('user')}</span><span class="t"><b>Mijn gegevens</b><span>${facts}</span></span>${ic('chevR','ch')}</button>
  <div class="stats"><div class="card"><b>${b?b.toLocaleString('nl-NL'):'–'}</b><span>rustverbruik</span></div><div class="card"><b>${n?Math.round(sum/n).toLocaleString('nl-NL'):'–'}</b><span>gem. per dag</span></div><div class="card"><b>${recipes.length}</b><span>${recipes.length===1?'recept':'recepten'}</span></div></div>
  <h2>Samen</h2><div class="card lrows">${row('msamen','#ff2d55','users','Samen delen',sm?esc(sm.name||'Huishouden')+' · '+(sm.n||1)+((sm.n||1)===1?' lid':' leden'):'Deel recepten en boodschappen met je huishouden')}</div>
  <h2>Voortgang</h2><div class="card lrows">${row('mweek','#0a84ff','chart','Week en gewicht','Gegeten, verbruik en je gewicht')}</div>
  <h2>Hulp</h2><div class="card lrows">${row('mask','#af52de','chat','Vraag het aan Claude','Je diëtist en kookadviseur, via je eigen abonnement')}${row('m5','#ff9500','shield','Controleer mijn telefoon')}</div>
  <h2>Bewaren</h2><div class="card lrows">${row('m3','#34c759','down','Back-up maken')}${row('m4','#8e8e93','up','Back-up terugzetten')}</div>
  <input type="file" id="m4f" accept=".json,application/json" hidden>
  <p class="foot">${lb?'Laatste back-up: '+new Date(lb).toLocaleDateString('nl-NL',{day:'numeric',month:'long'})+'.':'Je hebt nog geen back-up gemaakt. Je gegevens staan alleen op deze telefoon.'}</p>
  <p class="ver">Calorieënteller · versie ${APP_VERSION}</p>`;
  $('msamen').onclick=()=>{ if(window.samen) samen.open(); else toast('Samen delen werkt niet in deze browser. Werk iOS bij of gebruik Safari.') };
  $('m1').onclick=profileSheet; $('mweek').onclick=weekSheet; $('mask').onclick=askSheet; $('m5').onclick=diagSheet;
  $('m3').onclick=async()=>{if(await exportData()){toast('Back-up gemaakt. Bewaar het bestand veilig, bijvoorbeeld in iCloud Drive.');renderMe()}};
  $('m4').onclick=()=>$('m4f').click(); $('m4f').onchange=()=>{if($('m4f').files[0])importData($('m4f').files[0])};
}

// ---------- het beginscherm: grote balken naar Calorieën en Boodschappen, daaronder Scanner, Producten en Recepten ----------
function renderHome(){
  const h=new Date().getHours(), hi=h<6?'Goedenacht':h<12?'Goedemorgen':h<18?'Goedemiddag':'Goedenavond';
  const sm=load('cal.samen',null), nl=n=>Math.round(n).toLocaleString('nl-NL');
  const open=shop.filter(i=>!i.done).length, low=stash.filter(s=>s.status!=='ok').length;
  const nf=recipes.filter(isFav).length, nb=load('cal.bonnen',[]).length, np=window.bon&&bon.count?bon.count():0;
  const tk=dkey(new Date()), eaten=entries.filter(e=>e.d===tk).reduce((a,e)=>a+e.kcal,0), d0=day; day=new Date(); const G=dayGoal(); day=d0;
  const pct=G&&G.g?Math.min(100,Math.round(eaten/G.g*100)):0;
  const bar=(id,cls,icon,title,sub,extra)=>`<button class="hbar ${cls}" id="${id}"><span class="hbi">${ic(icon)}</span><span class="hbt"><b>${title}</b><span>${sub}</span>${extra||''}</span>${ic('chevR','hbc')}<span class="hbbg">${ic(icon)}</span></button>`;
  const small=(id,cls,icon,title,sub)=>`<button class="hmkt${cls?' '+cls:''}" id="${id}"><span class="hbi">${ic(icon)}</span><span class="hbt"><b>${title}</b><span>${sub}</span></span>${ic('chevR','hbc')}</button>`;
  const psub=(np?np+(np===1?' product':' producten')+' · ':nb?nb+(nb===1?' bon':' bonnen')+' · ':'')+(window.aanbod?aanbod.summary():'Prijzen, voedingswaarde en aanbiedingen');
  $('pg-home').innerHTML=`<header class="lt home-h"><div><small>${new Date().toLocaleDateString('nl-NL',{weekday:'long',day:'numeric',month:'long'})}</small><h1>${hi}</h1>${sm&&sm.name?`<p class="hfam">${ic('users')}${esc(sm.name)}</p>`:''}</div></header>
  <div class="hbars">
  ${bar('hcal','cal','flame','Calorieën',G?nl(eaten)+' van '+nl(G.g)+' kcal vandaag':nl(eaten)+' kcal gegeten vandaag',G?`<i class="hprog"><i style="width:${pct}%"></i></i>`:'')}
  ${bar('hshop','shop','cart','Boodschappen',open?open+(open===1?' product':' producten')+' op de lijst':'Nog niets op de lijst',low?`<em>${low} in de stash bijna op</em>`:'')}
  </div>
  ${small('hmkt','','barcode','Scanner','Scan een product en zie wat erin zit')}
  ${small('hbon','hbon','tag','Producten',esc(psub))}
  ${small('hrec','hrecs','book','Recepten',recipes.length?recipes.length+(recipes.length===1?' recept':' recepten')+(nf?' · '+nf+' favoriet':''):'Voeg je eerste recept toe')}`;
  $('hmkt').onclick=()=>markt.open();
  $('hbon').onclick=()=>{ if(window.bon) bon.open() };
  $('hshop').onclick=()=>showTab('shop',{top:true,anim:'push'});
  $('hrec').onclick=()=>showTab('recipes',{top:true,anim:'push'});
  $('hcal').onclick=()=>{day=new Date();showTab('today',{top:true,anim:'push'})};
}

// ---------- starten: open de tab uit het adres (handig na herladen), anders het beginscherm ----------
// een uitnodigingslink (#samen=…) bewaren voor samen.js, voordat het adres hieronder wordt opgeschoond
if(location.hash.indexOf('#samen=')===0) window.inviteHash=location.hash;
showTab({'#vandaag':'today','#recepten':'recipes','#boodschappen':'shop','#ik':'me'}[location.hash]||'home',{top:true});
renderCounts();
