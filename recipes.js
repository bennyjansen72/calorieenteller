// ---------- recepten ----------
// Gebruikt de helpers uit app.js ($, esc, norm, load, save, openSheet, closeSheet, addItems, toast, scanStart, findFood, macros, codes).
let recipes=load('cal.recipes',[]);
const rn=v=>{const n=parseFloat(String(v==null?'':v).replace(',','.'));return isFinite(n)?n:0};
const r1=n=>String(Math.round(n*10)/10).replace('.',',');
const E=v=>esc(String(v==null?'':v));
const rid=()=>Date.now().toString(36)+Math.random().toString(36).slice(2,6);
const saveRecipes=()=>{try{save('cal.recipes',recipes);if(typeof renderTiles==='function')renderTiles();return true}catch(e){toast('Opslaan lukt niet: de opslag van je telefoon is vol. Maak een back-up en verwijder een foto.');return false}};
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

// ----- lijst -----
let rsel={};
const fmtP=n=>String(n).replace('.',',')+(n===1?' portie':' porties');
function recipesSheet(){
  const rs=[...recipes].sort((a,b)=>a.name.localeCompare(b.name,'nl'));
  rsel={};
  openSheet(`<h3 style="text-transform:none">Mijn recepten</h3><p>${rs.length?'Tik op recepten om ze te kiezen en voeg ze in één keer toe aan je dagboek. Met › open je een recept.':'Maak een recept met ingrediënten. Je ziet de voedingswaarde per portie.'}</p>
  <div id="rlist">${rs.length?'':'<p class="sub">Nog geen recepten.</p>'}</div>
  <div class="pbtn" style="margin-top:8px"><button id="rnew">+ Nieuw recept</button><button id="rscan">📷 Foto inscannen</button></div>
  <div class="stk" id="rbar" hidden><button class="btn" id="rall"></button><button class="linkbtn" id="rshop" style="width:100%;margin-top:4px"></button></div>`);
  const draw=()=>{
    $('rlist').innerHTML=rs.map(r=>{const t=recTotals(r),n=rsel[r.id];
      return `<div class="mrow rrow${n?' on':''}" data-id="${r.id}"><span class="rck">${n?'✓':''}</span>${safeImg(r.img)?`<img class="rth" src="${r.img}" alt="">`:''}<div class="rtx"><div class="h"><span>${esc(r.name)}</span><span>${Math.round(t.per.k)} kcal</span></div><span class="sub" style="margin:0">per portie · ${t.n} ${t.n===1?'portie':'porties'}</span>
      ${n?`<div class="rstep"><button data-d="-.5" data-id="${r.id}">−</button><b>${fmtP(n)}</b><button data-d=".5" data-id="${r.id}">+</button></div>`:''}</div><button class="linkbtn rview" data-id="${r.id}" aria-label="Open recept">›</button></div>`}).join('');
    const sel=rs.filter(r=>rsel[r.id]), kc=sel.reduce((a,r)=>a+recTotals(r).per.k*rsel[r.id],0);
    $('rbar').hidden=!sel.length;
    $('rall').textContent=sel.length?`Voeg ${sel.length} ${sel.length===1?'recept':'recepten'} toe · ${Math.round(kc)} kcal`:'';
    $('rshop').textContent=sel.length?`🛒 Ingrediënten van ${sel.length===1?'dit recept':'deze '+sel.length+' recepten'} op de boodschappenlijst`:'';
  };
  $('rlist').onclick=e=>{
    const v=e.target.closest('.rview'); if(v){recipeView(v.dataset.id);return}
    const st=e.target.closest('.rstep button');
    if(st){const id=st.dataset.id,n=Math.round((rsel[id]+parseFloat(st.dataset.d))*10)/10;if(n>=.5)rsel[id]=n;draw();return}
    if(e.target.closest('.rstep'))return;
    const row=e.target.closest('.rrow'); if(!row)return;
    const id=row.dataset.id; if(rsel[id])delete rsel[id]; else rsel[id]=1; draw();
  };
  $('rshop').onclick=()=>{const sel=rs.filter(r=>rsel[r.id]);let c=0;sel.forEach(r=>c+=shopFromRecipe(r,r.por));rsel={};saveShop();toast(c+' ingrediënten op de boodschappenlijst gezet.');shopSheet()};
  $('rall').onclick=()=>{const items=rs.filter(r=>rsel[r.id]).map(r=>recipeItem(r,rsel[r.id]));rsel={};closeSheet();addItems(items)};
  $('rnew').onclick=()=>recipeEdit({id:rid(),name:'',por:'4',notes:'',ings:[blankIng()],isNew:true});
  $('rscan').onclick=scanRecipeSheet;
  draw();
}

// ----- bekijken en toevoegen aan het dagboek -----
function recipeView(id,eat){
  const r=recipes.find(x=>x.id===id); if(!r) return recipesSheet();
  eat=eat||1;
  const t=recTotals(r), fmt=n=>String(n).replace('.',',');
  const vu=safeUrl(r.video);
  openSheet(`<button class="linkbtn" id="rback" style="padding:0 0 6px">‹ Alle recepten</button>${safeImg(r.img)?`<img class="rphoto" data-view src="${r.img}" alt="${esc(r.name)}">`:''}<h3 style="text-transform:none">${esc(r.name)}</h3><p>${t.n} ${t.n===1?'portie':'porties'}</p>
  <p class="big" style="font-size:34px;margin:0;color:var(--tx)">${Math.round(t.per.k)} <small style="font-size:16px;font-weight:500;color:var(--mu)">kcal per portie</small></p>
  <p class="sub" style="margin:2px 0 12px">${macroLine(t.per)}</p>
  <p class="sub">Hele recept: ${Math.round(t.total.k)} kcal · ${macroLine(t.total)}</p>
  <div class="step"><button id="rmin">−</button><b id="reat"></b><button id="rplus">+</button></div>
  <button class="btn" id="radd"></button>
  <h2 style="margin:18px 0 4px">Ingrediënten</h2>
  ${(r.ings||[]).map(i=>`<div class="mrow"><div class="h"><span>${esc(i.name)||'(zonder naam)'}</span><span>${Math.round(ingNut(i).k)} kcal</span></div><span class="sub" style="margin:0">${r1(rn(i.g))} g of ml</span></div>`).join('')}
  <div class="shopbox"><div class="shr"><span>Boodschappen voor</span><div class="rstep"><button id="smin">−</button><b id="sn"></b><button id="splus">+</button></div></div><button class="btn sec2" id="rshop1">🛒 Op de boodschappenlijst zetten</button></div>
  ${(r.notes||(r.tpics||[]).some(safeImg))?`<h2 style="margin:18px 0 4px">Bereiding</h2>${r.notes?`<p style="white-space:pre-wrap;color:var(--tx);font-size:16px;line-height:1.5">${esc(r.notes)}</p>`:''}
  ${(r.tpics||[]).some(safeImg)?`<div class="tthumbs">${r.tpics.filter(safeImg).map((s,i)=>`<div class="tth"><img src="${s}" data-view alt="Foto ${i+1}"></div>`).join('')}</div><p class="sub" style="margin:2px 0 0;font-size:12px">Tik op een foto om hem schermvullend te bekijken.</p>`:''}`:''}
  ${vu?`<a class="btn vlink" href="${esc(vu)}" target="_blank" rel="noopener">▶ Bekijk video</a>`:''}
  <div class="pbtn"><button id="redit">Bewerken</button><button id="rdup">Dupliceren</button></div>
  <button class="btn del" id="rdel">Verwijderen</button>`);
  const upd=()=>{$('reat').textContent=fmt(eat)+(eat===1?' portie':' porties');$('radd').textContent='Voeg '+Math.round(t.per.k*eat)+' kcal toe aan het dagboek'};
  let sn=Math.max(.5,rn(r.por)||1); const supd=()=>{$('sn').textContent=String(sn).replace('.',',')+(sn===1?' portie':' porties')}; supd();
  $('splus').onclick=()=>{sn=Math.round((sn+1)*10)/10;supd()}; $('smin').onclick=()=>{if(sn>1){sn=Math.round((sn-1)*10)/10;supd()}};
  $('rshop1').onclick=()=>{const c=shopFromRecipe(r,sn);saveShop();toast(c+' ingrediënten op de boodschappenlijst gezet.');shopSheet()};
  $('rback').onclick=recipesSheet;
  document.querySelectorAll('#sheet [data-view]').forEach(el=>el.onclick=()=>openViewer(el.getAttribute('src')));
  $('rplus').onclick=()=>{eat=Math.round((eat+.5)*10)/10;upd()};
  $('rmin').onclick=()=>{if(eat>.5){eat=Math.round((eat-.5)*10)/10;upd()}};
  $('radd').onclick=()=>{logRecipe(r,eat);closeSheet()};
  $('redit').onclick=()=>recipeEdit(JSON.parse(JSON.stringify(r)));
  $('rdup').onclick=()=>{const c=JSON.parse(JSON.stringify(r));c.id=rid();c.name+=' (kopie)';recipes.push(c);saveRecipes();recipeView(c.id)};
  $('rdel').onclick=()=>{if(!confirm('"'+r.name+'" verwijderen?'))return;recipes=recipes.filter(x=>x.id!==r.id);saveRecipes();recipesSheet()};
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
  const ingHTML=(i,n)=>`<div class="ing"><div class="r1"><div style="flex:1;min-width:0"><label>Ingrediënt</label><input class="rin" type="text" data-n="${n}" data-f="name" value="${E(i.name)}" placeholder="bijv. bloem"></div>
    <div style="width:92px"><label>Gram of ml</label><input class="rin" inputmode="decimal" data-n="${n}" data-f="g" value="${E(i.g)}"></div></div>
    <div class="g4"><div><label>kcal /100</label><input class="rin" inputmode="decimal" data-n="${n}" data-f="k" value="${E(i.k)}"></div>
    <div><label>eiwit</label><input class="rin" inputmode="decimal" data-n="${n}" data-f="p" value="${E(i.p)}"></div>
    <div><label>koolh.</label><input class="rin" inputmode="decimal" data-n="${n}" data-f="c" value="${E(i.c)}"></div>
    <div><label>vet</label><input class="rin" inputmode="decimal" data-n="${n}" data-f="f" value="${E(i.f)}"></div></div>
    <div class="pbtn" style="margin-top:8px"><button data-scan="${n}">Scan product</button><button data-rm="${n}">Verwijder</button></div>
    <p class="sub" id="ik${n}" style="margin:6px 0 0;font-size:12px"></p></div>`;
  const draw=()=>{
    openSheet(`<h3 style="text-transform:none">${d.isNew?'Nieuw recept':'Recept bewerken'}</h3>
    ${d.fromScan?`<div class="rnote">📷 Dit is een concept uit je foto. Controleer de namen, hoeveelheden en voedingswaarden.${d.raw?`<details><summary>Gelezen tekst bekijken</summary><pre>${E(d.raw)}</pre></details>`:''}</div>`:''}
    <label>Naam</label><input class="rin" type="text" id="rname" value="${E(d.name)}" placeholder="bijv. lasagne van oma" style="margin-bottom:10px">
    <label>Aantal porties</label><input class="rin" inputmode="decimal" id="rpor" value="${E(d.por)}">
    <label style="margin-top:10px">Foto van het gerecht</label>
    ${safeImg(d.img)?`<img class="rphoto" src="${d.img}" alt="" style="margin-bottom:8px"><div class="pbtn" style="margin:0 0 6px"><button id="rcam">📷 Nieuwe foto</button><button id="rlib">🖼 Kies foto</button><button id="rpx">Verwijder</button></div>`
      :`<div class="rempty"><span>🍽️</span><p>Nog geen foto</p><div class="pbtn" style="margin:0"><button id="rcam">📷 Foto maken</button><button id="rlib">🖼 Kies foto</button></div></div>`}
    <input type="file" id="rf1" accept="image/*" capture="environment" hidden><input type="file" id="rf2" accept="image/*" hidden>
    <h2 style="margin:18px 0 2px">Ingrediënten</h2><p class="sub" style="margin-bottom:0">Voedingswaarde per 100 g of 100 ml, zoals op de verpakking. Scan een streepjescode, of typ een naam: bekende producten vul ik zelf in.</p>
    <div id="rings">${d.ings.map(ingHTML).join('')}</div>
    <button class="linkbtn" id="radd2">+ Ingrediënt</button>
    <h2 style="margin:18px 0 6px">Bereiding</h2>
    <div class="pbtn" style="margin:0 0 8px"><button id="rtcam">📷 Foto naar tekst</button><button id="rtlib">🖼 Kies foto</button></div>
    <input type="file" id="rtf1" accept="image/*" capture="environment" hidden><input type="file" id="rtf2" accept="image/*" hidden>
    <p class="sub" id="rtst" style="margin:0 4px 8px;font-size:13px"></p>
    <div class="pbtn" style="margin:0 0 8px"><button id="rtadd">📎 Foto van de tekst bijvoegen</button></div>
    <input type="file" id="rtf3" accept="image/*" hidden>
    <div class="tthumbs" id="rtth">${(d.tpics||[]).filter(safeImg).map((s,i)=>`<div class="tth"><img src="${s}" data-view alt="Foto ${i+1}"><button data-tx="${i}" aria-label="Verwijder foto">✕</button></div>`).join('')}</div>
    <textarea class="rin" id="rnotes" placeholder="Hoe maak je het? Schrijf de stappen op." style="height:170px;padding:12px;resize:vertical;line-height:1.45">${E(d.notes)}</textarea>
    <h2 style="margin:18px 0 6px">Video</h2><input class="rin" type="url" inputmode="url" id="rvid" placeholder="Plak een link, bijvoorbeeld van YouTube" value="${E(d.video||'')}" autocapitalize="off" autocorrect="off">
    <p class="sub" style="margin:6px 4px 0;font-size:12px">Een videobestand past niet in de app. Met een link open je de video in je browser.</p>
    <p class="big" id="rtot" style="margin:14px 0 10px"></p>
    <button class="btn" id="rsave">Opslaan</button>`);
    $('rname').oninput=()=>d.name=$('rname').value;
    $('rpor').oninput=()=>{d.por=$('rpor').value;tot()};
    $('rnotes').oninput=()=>d.notes=$('rnotes').value;
    $('rvid').oninput=()=>d.video=$('rvid').value;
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
    document.querySelectorAll('#sheet [data-view]').forEach(el=>el.onclick=()=>openViewer(el.getAttribute('src')));
    $('rtcam').onclick=()=>$('rtf1').click(); $('rtlib').onclick=()=>$('rtf2').click();
    $('rtf1').onchange=()=>readText($('rtf1').files[0]); $('rtf2').onchange=()=>readText($('rtf2').files[0]);
    const pick=async f=>{if(!f)return;try{d.img=await recPhoto(f);draw()}catch(e){toast('Deze foto kan ik niet lezen. Probeer een andere.')}};
    $('rcam').onclick=()=>$('rf1').click(); $('rlib').onclick=()=>$('rf2').click();
    $('rf1').onchange=()=>pick($('rf1').files[0]); $('rf2').onchange=()=>pick($('rf2').files[0]);
    if($('rpx')) $('rpx').onclick=()=>{d.img='';draw()};
    document.querySelectorAll('#rings input').forEach(inp=>{
      inp.oninput=()=>{d.ings[+inp.dataset.n][inp.dataset.f]=inp.value;tot()};
      if(inp.dataset.f==='name') inp.onchange=()=>autofill(+inp.dataset.n);
    });
    document.querySelectorAll('#rings [data-rm]').forEach(b=>b.onclick=()=>{d.ings.splice(+b.dataset.rm,1);if(!d.ings.length)d.ings.push(blankIng());draw()});
    document.querySelectorAll('#rings [data-scan]').forEach(b=>b.onclick=()=>scanInto(+b.dataset.scan));
    $('radd2').onclick=()=>{d.ings.push(blankIng());draw();const l=document.querySelectorAll('#rings input[data-f=name]');l[l.length-1].focus()};
    $('rsave').onclick=save1;
    tot();
  };
  const tot=()=>{
    const t=recTotals(d);
    $('rtot').textContent='Per portie: '+Math.round(t.per.k)+' kcal';
    d.ings.forEach((i,n)=>{const e=$('ik'+n);if(e)e.textContent=rn(i.g)&&rn(i.k)?Math.round(ingNut(i).k)+' kcal in deze hoeveelheid':''});
  };
  const autofill=n=>{
    const i=d.ings[n]; if(rn(i.k)||rn(i.p)||rn(i.c)||rn(i.f)) return;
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
        if(!rn(i.g)&&p.serving) i.g=p.serving;
        if(code) codes[code]={name:p.name,kcal100:p.kcal100,serving:p.serving,sc:p.sc,p100:p.p100,c100:p.c100,f100:p.f100}, save('cal.codes',codes);
      } else toast('Product niet gevonden. Vul de waarden zelf in.');
      draw();
    };
    scanStart();
  };
  const save1=()=>{
    if(!d.name.trim()){toast('Geef het recept een naam.');return}
    const out=JSON.parse(JSON.stringify(d)); delete out.isNew; delete out.fromScan; delete out.raw; out.tpics=(out.tpics||[]).filter(safeImg);
    out.name=out.name.trim(); out.ings=out.ings.filter(i=>i.name.trim()||rn(i.g));
    if(!out.ings.length){toast('Voeg minstens één ingrediënt toe.');return}
    if(out.video&&!safeUrl(out.video)){toast('De videolink klopt niet. Controleer hem of maak het veld leeg.');return}
    out.video=out.video?safeUrl(out.video):'';
    const x=recipes.findIndex(r=>r.id===out.id), old=x>=0?recipes[x]:null; if(x>=0) recipes[x]=out; else recipes.push(out);
    if(!saveRecipes()){ if(old) recipes[x]=old; else recipes.pop(); return }
    recipeView(out.id);
  };
  draw();
}

// ----- recept inscannen: foto -> tekst (op je telefoon, geen internet nodig na de eerste keer) -> concept -----
const RU={g:1,gr:1,gram:1,kg:1000,kilo:1000,ml:1,cl:10,dl:100,l:1000,liter:1000,el:15,eetlepel:15,eetlepels:15,tl:5,theelepel:5,theelepels:5,kopje:150,kopjes:150};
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
    if(n!=null&&u&&RU[u]) g=Math.round(n*RU[u]);
    else if(n!=null&&(!u||/^stuks?$/.test(u))){ const hit=findFood(norm(name)); if(hit&&hit.food[2]) g=Math.round(n*hit.food[2]); }
    return {ing:{name:name.toLowerCase(),g:g===''?'':String(g),k:'',p:'',c:'',f:'',...(['ml','cl','dl','l','liter'].includes(u)?{u:'ml'}:{})},hasQty:n!=null};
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
// leest Nederlandse tekst uit een foto; st(tekst) toont de voortgang
async function ocrNlText(file,st){
  st('Foto voorbereiden…');
  if(!window.Tesseract) await loadScript('ocr/tesseract.min.js');
  if(!ocrNl) ocrNl=await Tesseract.createWorker('nld',1,{workerPath:'ocr/worker.min.js',corePath:'ocr/core',langPath:'ocr/lang',gzip:true,
    logger:m=>{ if(/loading/.test(m.status||'')) st('Taaldata laden…'); else if(m.status==='recognizing text') st('Tekst lezen… '+Math.round((m.progress||0)*100)+'%') }});
  const r=await ocrNl.recognize(await prepForText(file));
  return String(r.data.text||'').replace(/[ \t]+\n/g,'\n').replace(/\n{3,}/g,'\n\n').trim();
}
function scanRecipeSheet(){
  openSheet(`<button class="linkbtn" id="rsback" style="padding:0 0 6px">‹ Alle recepten</button><h3 style="text-transform:none">Recept inscannen</h3>
  <p>Maak een foto van een recept uit een kookboek, tijdschrift of website. Ik lees de tekst en maak er een concept van dat je daarna kunt aanpassen. Het werkt het best met gedrukte tekst, goed licht en een rechte foto.</p>
  <div class="pbtn" style="margin:0 0 12px"><button id="rscam">📷 Foto maken</button><button id="rslib">🖼 Kies foto</button></div>
  <input type="file" id="rsf1" accept="image/*" capture="environment" hidden><input type="file" id="rsf2" accept="image/*" hidden>
  <p class="sub" id="rsstat" style="margin:0"></p>
  <p class="sub" style="margin-top:12px;font-size:12px">De foto blijft op je telefoon. De eerste keer laadt de app de Nederlandse taaldata (ongeveer 6 MB).</p>`);
  const st=t=>{const e=$('rsstat');if(e)e.textContent=t};
  $('rsback').onclick=recipesSheet; $('rscam').onclick=()=>$('rsf1').click(); $('rslib').onclick=()=>$('rsf2').click();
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
