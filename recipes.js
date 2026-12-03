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
async function recPhoto(file){
  const bmp=await createImageBitmap(file), sc=Math.min(1,900/Math.max(bmp.width,bmp.height));
  const c=document.createElement('canvas'); c.width=Math.round(bmp.width*sc); c.height=Math.round(bmp.height*sc);
  c.getContext('2d').drawImage(bmp,0,0,c.width,c.height);
  return c.toDataURL('image/jpeg',.72);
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
  <button class="${rs.length?'linkbtn':'btn'}" id="rnew" style="${rs.length?'padding:12px 4px':'margin-top:12px'}">+ Nieuw recept</button>
  <div class="stk" id="rbar" hidden><button class="btn" id="rall"></button></div>`);
  const draw=()=>{
    $('rlist').innerHTML=rs.map(r=>{const t=recTotals(r),n=rsel[r.id];
      return `<div class="mrow rrow${n?' on':''}" data-id="${r.id}"><span class="rck">${n?'✓':''}</span>${safeImg(r.img)?`<img class="rth" src="${r.img}" alt="">`:''}<div class="rtx"><div class="h"><span>${esc(r.name)}</span><span>${Math.round(t.per.k)} kcal</span></div><span class="sub" style="margin:0">per portie · ${t.n} ${t.n===1?'portie':'porties'}</span>
      ${n?`<div class="rstep"><button data-d="-.5" data-id="${r.id}">−</button><b>${fmtP(n)}</b><button data-d=".5" data-id="${r.id}">+</button></div>`:''}</div><button class="linkbtn rview" data-id="${r.id}" aria-label="Open recept">›</button></div>`}).join('');
    const sel=rs.filter(r=>rsel[r.id]), kc=sel.reduce((a,r)=>a+recTotals(r).per.k*rsel[r.id],0);
    $('rbar').hidden=!sel.length;
    $('rall').textContent=sel.length?`Voeg ${sel.length} ${sel.length===1?'recept':'recepten'} toe · ${Math.round(kc)} kcal`:'';
  };
  $('rlist').onclick=e=>{
    const v=e.target.closest('.rview'); if(v){recipeView(v.dataset.id);return}
    const st=e.target.closest('.rstep button');
    if(st){const id=st.dataset.id,n=Math.round((rsel[id]+parseFloat(st.dataset.d))*10)/10;if(n>=.5)rsel[id]=n;draw();return}
    if(e.target.closest('.rstep'))return;
    const row=e.target.closest('.rrow'); if(!row)return;
    const id=row.dataset.id; if(rsel[id])delete rsel[id]; else rsel[id]=1; draw();
  };
  $('rall').onclick=()=>{const items=rs.filter(r=>rsel[r.id]).map(r=>recipeItem(r,rsel[r.id]));rsel={};closeSheet();addItems(items)};
  $('rnew').onclick=()=>recipeEdit({id:rid(),name:'',por:'4',notes:'',ings:[blankIng()],isNew:true});
  draw();
}

// ----- bekijken en toevoegen aan het dagboek -----
function recipeView(id,eat){
  const r=recipes.find(x=>x.id===id); if(!r) return recipesSheet();
  eat=eat||1;
  const t=recTotals(r), fmt=n=>String(n).replace('.',',');
  const vu=safeUrl(r.video);
  openSheet(`<button class="linkbtn" id="rback" style="padding:0 0 6px">‹ Alle recepten</button>${safeImg(r.img)?`<img class="rphoto" src="${r.img}" alt="${esc(r.name)}">`:''}<h3 style="text-transform:none">${esc(r.name)}</h3><p>${t.n} ${t.n===1?'portie':'porties'}</p>
  <p class="big" style="font-size:34px;margin:0;color:var(--tx)">${Math.round(t.per.k)} <small style="font-size:16px;font-weight:500;color:var(--mu)">kcal per portie</small></p>
  <p class="sub" style="margin:2px 0 12px">${macroLine(t.per)}</p>
  <p class="sub">Hele recept: ${Math.round(t.total.k)} kcal · ${macroLine(t.total)}</p>
  <div class="step"><button id="rmin">−</button><b id="reat"></b><button id="rplus">+</button></div>
  <button class="btn" id="radd"></button>
  <h2 style="margin:18px 0 4px">Ingrediënten</h2>
  ${(r.ings||[]).map(i=>`<div class="mrow"><div class="h"><span>${esc(i.name)||'(zonder naam)'}</span><span>${Math.round(ingNut(i).k)} kcal</span></div><span class="sub" style="margin:0">${r1(rn(i.g))} g of ml</span></div>`).join('')}
  ${r.notes?`<h2 style="margin:18px 0 4px">Bereiding</h2><p style="white-space:pre-wrap;color:var(--tx);font-size:16px;line-height:1.5">${esc(r.notes)}</p>`:''}
  ${vu?`<a class="btn vlink" href="${esc(vu)}" target="_blank" rel="noopener">▶ Bekijk video</a>`:''}
  <div class="pbtn"><button id="redit">Bewerken</button><button id="rdup">Dupliceren</button></div>
  <button class="btn del" id="rdel">Verwijderen</button>`);
  const upd=()=>{$('reat').textContent=fmt(eat)+(eat===1?' portie':' porties');$('radd').textContent='Voeg '+Math.round(t.per.k*eat)+' kcal toe aan het dagboek'};
  $('rback').onclick=recipesSheet;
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
    <label>Naam</label><input class="rin" type="text" id="rname" value="${E(d.name)}" placeholder="bijv. lasagne van oma" style="margin-bottom:10px">
    <label>Aantal porties</label><input class="rin" inputmode="decimal" id="rpor" value="${E(d.por)}">
    <label style="margin-top:10px">Foto van het gerecht</label>
    ${safeImg(d.img)?`<img class="rphoto" src="${d.img}" alt="" style="margin-bottom:8px"><div class="pbtn" style="margin:0 0 6px"><button id="rcam">📷 Nieuwe foto</button><button id="rlib">🖼 Kies foto</button><button id="rpx">Verwijder</button></div>`
      :`<div class="rempty"><span>🍽️</span><p>Nog geen foto</p><div class="pbtn" style="margin:0"><button id="rcam">📷 Foto maken</button><button id="rlib">🖼 Kies foto</button></div></div>`}
    <input type="file" id="rf1" accept="image/*" capture="environment" hidden><input type="file" id="rf2" accept="image/*" hidden>
    <h2 style="margin:18px 0 2px">Ingrediënten</h2><p class="sub" style="margin-bottom:0">Voedingswaarde per 100 g of 100 ml, zoals op de verpakking. Scan een streepjescode, of typ een naam: bekende producten vul ik zelf in.</p>
    <div id="rings">${d.ings.map(ingHTML).join('')}</div>
    <button class="linkbtn" id="radd2">+ Ingrediënt</button>
    <h2 style="margin:18px 0 6px">Bereiding</h2><textarea class="rin" id="rnotes" placeholder="Hoe maak je het? Schrijf de stappen op." style="height:170px;padding:12px;resize:vertical;line-height:1.45">${E(d.notes)}</textarea>
    <h2 style="margin:18px 0 6px">Video</h2><input class="rin" type="url" inputmode="url" id="rvid" placeholder="Plak een link, bijvoorbeeld van YouTube" value="${E(d.video||'')}" autocapitalize="off" autocorrect="off">
    <p class="sub" style="margin:6px 4px 0;font-size:12px">Een videobestand past niet in de app. Met een link open je de video in je browser.</p>
    <p class="big" id="rtot" style="margin:14px 0 10px"></p>
    <button class="btn" id="rsave">Opslaan</button>`);
    $('rname').oninput=()=>d.name=$('rname').value;
    $('rpor').oninput=()=>{d.por=$('rpor').value;tot()};
    $('rnotes').oninput=()=>d.notes=$('rnotes').value;
    $('rvid').oninput=()=>d.video=$('rvid').value;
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
    const out=JSON.parse(JSON.stringify(d)); delete out.isNew;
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
