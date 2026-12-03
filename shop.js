// ---------- boodschappenlijst ----------
// Gebruikt helpers uit app.js en recipes.js ($, esc, norm, load, save, ic, toast, recipes, rn, r1, rid). Het scherm is de tab Boodschappen.
let shop=load('cal.shop',[]);
const saveShop=()=>{try{save('cal.shop',shop)}catch(e){toast('Opslaan lukt niet: de opslag van je telefoon is vol.')} if(typeof renderCounts==='function')renderCounts()};
const LIQUID=/\b(melk|water|olie|azijn|room|slagroom|bouillon|wijn|sap|yoghurt|yoghurt|vla|karnemelk|sojasaus|saus|bier|cola|limonade)\b/i;
const unitOf=(name,u)=>u==='ml'||(!u&&LIQUID.test(name))?'ml':'g';
function fmtAmt(g,u){
  if(!g) return '';
  if(g>=1000) return String(Math.round(g/100)/10).replace('.',',')+(u==='ml'?' l':' kg');
  return Math.round(g)+(u==='ml'?' ml':' g');
}
function shopAdd(name,g,u,src){
  name=String(name||'').trim(); if(!name) return false;
  g=g?Math.round(g):null; const k=norm(name);
  const hit=shop.find(i=>!i.done&&norm(i.name)===k&&(i.g==null)===(g==null)&&(i.u||'')===(g==null?'':u||''));
  if(hit){ if(g!=null) hit.g+=g; if(src&&!(hit.src||'').includes(src)) hit.src=hit.src?hit.src+', '+src:src; return true }
  shop.push({id:rid(),name,g,u:g!=null?u:'',src:src||'',done:false});
  return true;
}
// zet de ingrediënten van een recept (geschaald naar n porties) op de lijst
function shopFromRecipe(r,n){
  const f=(rn(n)||rn(r.por)||1)/Math.max(.5,rn(r.por)||1); let c=0;
  (r.ings||[]).forEach(i=>{ if(!String(i.name||'').trim()) return;
    const g=rn(i.g)*f; shopAdd(i.name,g>0?g:null,unitOf(i.name,i.u),r.name); c++ });
  return c;
}
const shopText=()=>'Boodschappenlijst\n'+shop.filter(i=>!i.done).map(i=>'- '+i.name+(i.g?' ('+fmtAmt(i.g,i.u)+')':'')).join('\n');

function renderShop(){
  const names=()=>[...new Set([...shop.map(i=>i.name),...(typeof recipes!=='undefined'?recipes:[]).flatMap(r=>(r.ings||[]).map(i=>i.name))].filter(Boolean))].sort((a,b)=>a.localeCompare(b,'nl'));
  $('pg-shop').innerHTML=`<header class="lt"><div><small id="shcount"></small><h1>Boodschappen</h1></div><div class="acts"><button class="ib" id="shshare" aria-label="Deel lijst">${ic('share')}</button></div></header>
  <div class="shopadd"><input class="rin" id="shin" type="text" list="shdl" placeholder="Wat moet je halen?" enterkeyhint="done" autocomplete="off" autocapitalize="sentences"><button id="shgo" aria-label="Toevoegen">${ic('plus')}</button></div>
  <datalist id="shdl">${names().map(n=>`<option value="${esc(n)}">`).join('')}</datalist>
  <div id="shlist"></div>`;
  const draw=()=>{
    const todo=shop.filter(i=>!i.done), done=shop.filter(i=>i.done);
    $('shcount').textContent=shop.length?(todo.length?todo.length+' nog te halen':'Alles gehaald'):'Lijst is leeg';
    const row=i=>`<div class="srow${i.done?' done':''}" data-id="${i.id}"><span class="rck">${ic('check')}</span><div class="stx"><b>${esc(i.name)}</b>${(i.g||i.src)?`<small>${[i.g?fmtAmt(i.g,i.u):'',i.src?'voor '+esc(i.src):''].filter(Boolean).join(' · ')}</small>`:''}</div><button class="sdel" data-del="${i.id}" aria-label="Verwijder ${esc(i.name)}">${ic('x')}</button></div>`;
    $('shlist').innerHTML=(!shop.length?`<div class="card emptyst"><div class="eic">${ic('cart')}</div><b>Je lijst is leeg</b><p>Typ hierboven wat je nodig hebt, of zet de ingrediënten van een recept op de lijst.</p><div class="pbtn"><button id="shrec">${ic('book')}Naar mijn recepten</button></div></div>`:'')
      +(todo.length?`<div class="card">${todo.map(row).join('')}</div>`:(shop.length?`<div class="card emptyst"><div class="eic">${ic('check')}</div><b>Alles gehaald</b><p>Goed gedaan. Wis de gehaalde boodschappen om opnieuw te beginnen.</p></div>`:''))
      +(done.length?`<h2 class="hrow">Gehaald (${done.length})<button class="linkbtn" id="shclear">Wis gehaald</button></h2><div class="card">${done.map(row).join('')}</div>`:'');
    if($('shrec')) $('shrec').onclick=()=>showTab('recipes');
    if($('shclear')) $('shclear').onclick=()=>{shop=shop.filter(i=>!i.done);saveShop();draw()};
    $('shshare').disabled=!todo.length;
  };
  const add=()=>{const v=$('shin').value; if(!shopAdd(v,null,'','')) return; $('shin').value=''; saveShop(); draw(); $('shin').focus()};
  $('shgo').onclick=add; $('shin').onkeydown=e=>{if(e.key==='Enter'){e.preventDefault();add()}};
  $('shlist').onclick=e=>{
    const d=e.target.closest('[data-del]'); if(d){shop=shop.filter(i=>i.id!==d.dataset.del);saveShop();draw();return}
    const r=e.target.closest('.srow'); if(!r) return; const it=shop.find(i=>i.id===r.dataset.id); if(it){it.done=!it.done;saveShop();draw()}
  };
  $('shshare').onclick=async()=>{
    const t=shopText();
    try{ if(navigator.share){await navigator.share({title:'Boodschappenlijst',text:t});return} }catch(e){ if(e.name==='AbortError') return }
    try{await navigator.clipboard.writeText(t);toast('Lijst gekopieerd. Plak hem in een bericht.')}catch(e){toast('Delen lukt hier niet.')}
  };
  draw();
}
function shopSheet(){ showTab('shop') }
