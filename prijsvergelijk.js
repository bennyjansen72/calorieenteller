// ---------- Waar is je boodschappenlijst het goedkoopst? ----------
// Per winkel het totaal van je lijst, met de aanbiedingen van vandaag (alleen als je aan de voorwaarden voldoet, zoals '2 voor €2,50' bij 2 stuks),
// hoeveel het scheelt met de andere winkels, en wat het oplevert als je verdeelt over meer winkels. Het rekenwerk staat in lijstprijs.js.
// Bronnen: de winkelprijzen van Checkjebon (bon.js, open data) en de aanbiedingen in aanbod.js (PrijsProfeet en wat je zelf scande).
// Klopt een gekozen product niet, dan kies je zelf; dat onthoud ik per product en winkel in cal.lijstkeuze. Je winkels in cal.lijstwinkels.
// Gebruikt app.js ($, esc, ic, toast, load, save, openSheet, closeSheet), nav.js (openPage, pageHead, showTab), shop.js (shop), bon.js (bon), aanbod.js (aanbod).
(function(){
'use strict';
const LP=window.LijstPrijs;
let choice=load('cal.lijstkeuze',{});     // naam op je lijst (genormaliseerd) -> {winkel: {n: gekozen product} of {x:1}: niet bij deze winkel}
let stores=load('cal.lijstwinkels',null); // winkels om te vergelijken; leeg = alle winkels met prijzen
let ix=null, ixKey='', res=null, view={p:'main'}, busy=false;
const fm=n=>Number(n).toFixed(2).replace('.',',');
const eur=n=>n==null||isNaN(n)?'–':'€ '+fm(n);
const signed=n=>(n>0?'+':n<0?'−':'')+'€ '+fm(Math.abs(n));
const items=()=>(typeof shop!=='undefined'?shop:[]).filter(i=>!i.done).map(i=>({id:i.id,name:i.name,g:i.g,u:i.u}));
const color=s=>window.aanbod&&aanbod.colorOf?aanbod.colorOf(s):'#ff9500';
const badge=s=>`<span class="lic pv-sic" style="--c:${color(s)}">${esc(s.slice(0,2))}</span>`;
const sizeTxt=z=>z&&(z.m>0||z.st>0)&&window.bon?bon.sizeText(z):'';
const dEnd=d=>{ try{ return new Date(d+'T12:00').toLocaleDateString('nl-NL',{weekday:'short',day:'numeric',month:'short'}) }catch(e){ return d } };

// ---------- gegevens: winkelprijzen en aanbiedingen in één zoekbare lijst ----------
function build(cj){
  const ao=window.aanbod&&aanbod.forCompare?aanbod.forCompare():{net:[],scan:[],ver:''};
  const key=cj.list.length+'|'+(load('cal.cjinfo',{}).t||0)+'|'+ao.ver;
  if(ix&&key===ixKey) return ix;
  const list=cj.list.map(p=>({s:p.s,n:p.n,p:p.p,z:p.z,src:'cj'}));
  const act=o=>AanbodParse.actionText(o);
  ao.net.forEach(o=>list.push({s:o.s,n:o.n,offer:true,a:o.a,now:o.now,was:o.was,z:o.qty,lab:act(o),end:o.end,src:'net',id:o.id}));
  ao.scan.forEach(o=>{ if(o.s) list.push({s:o.s,n:o.n,offer:true,a:o.a,now:o.now,was:o.was,z:sizeTxt(o.z),lab:act(o),end:o.end,src:'scan',id:o.id}) });
  ix=LP.index(list); ixKey=key; return ix;
}
async function run(fetchNew){
  if(busy) return; busy=true;
  try{
    const cj=fetchNew?await bon.cjFetch():await bon.cjLoad();
    if(!cj){ res={none:true}; return }
    await new Promise(r=>setTimeout(r,30));    // eerst 'Even rekenen' laten zien
    const it=items(); build(cj);
    res=it.length?LP.compare(it,ix,{stores:stores&&stores.length?stores:null,choice}):{empty:true};
  }catch(e){ console.warn('prijsvergelijk',e); res={err:true} }
  finally{ busy=false }
}
const saveChoice=()=>{ try{ save('cal.lijstkeuze',choice) }catch(e){ toast('Opslaan lukt niet: de opslag van je telefoon is vol.') } };

// ---------- ingang op de boodschappenlijst ----------
function entry(n){
  if(!n) return '';
  return `<button class="pv-ent" id="pvent">${ic('chart')}<span><b>Waar is je lijst het goedkoopst?</b><small>Vergelijk de supermarkten, met de aanbiedingen van vandaag</small></span>${ic('chevR','ch')}</button>`;
}
async function open(o={}){
  view={p:'main'}; drawWait();
  await run(!!o.fetch); draw();
}
function back(){ showTab('shop',{anim:'pop'}) }
function drawWait(){
  openPage(`${pageHead({back:'Boodschappen',title:'Goedkoopste winkel'})}<h1 class="ptitle">Waar is je lijst het goedkoopst?</h1>
  <div class="card pv-wait"><span class="spin"></span><p>Even rekenen: je lijst langs alle winkels…</p></div>`,{tab:'shop'});
  $('rback').onclick=back;
}
function draw(o={}){
  if(view.p==='store') return drawStore(view.s,o);
  if(view.p==='item') return drawItem(view.id,o);
  return drawMain(o);
}

// ---------- hoofdscherm: ranglijst, verdelen, per product ----------
function drawMain(o={}){
  view={p:'main'};
  let body='';
  if(!res||res.err) body=`<div class="card emptyst"><b>Rekenen lukt nu niet</b><p>Probeer het zo nog eens.</p></div>`;
  else if(res.none) body=`<div class="card emptyst"><div class="eic">${ic('cloud')}</div><b>Nog geen winkelprijzen</b><p>Haal eenmalig de prijzen van de supermarkten op (ongeveer 10 MB). Daarna werkt het ook zonder internet; je kunt ze altijd verversen.</p><div class="pbtn"><button class="pri" id="pvfetch">${ic('down')}Winkelprijzen ophalen</button></div></div>`;
  else if(res.empty) body=`<div class="card emptyst"><div class="eic">${ic('cart')}</div><b>Je lijst is leeg</b><p>Zet eerst iets op je boodschappenlijst.</p></div>`;
  else body=mainBody();
  const info=load('cal.cjinfo',null);
  openPage(`${pageHead({back:'Boodschappen',title:'Goedkoopste winkel'})}
  <h1 class="ptitle">Waar is je lijst het goedkoopst?</h1>
  ${body}
  ${res&&!res.none?`<div class="card lrows"><button class="lrow" id="pvst"><span class="lic" style="--c:#8e8e93">${ic('edit')}</span><span class="t">Winkels om te vergelijken<small>${esc(stores&&stores.length?stores.join(', '):'Alle winkels met prijzen')}</small></span>${ic('chevR','ch')}</button>
    <button class="lrow" id="pvre"><span class="lic" style="--c:#34c759">${ic('down')}</span><span class="t">Winkelprijzen verversen<small>${info&&info.t?'Bijgewerkt '+esc(new Date(info.t).toLocaleDateString('nl-NL',{day:'numeric',month:'long'})):'Nog niet opgehaald'}</small></span>${ic('chevR','ch')}</button></div>`:''}
  ${notes()}`,{tab:'shop',keep:o.keep,back:o.back});
  $('rback').onclick=back;
  bindMain();
}
function mainBody(){
  const r=res, best=r.rank[0];
  if(!best) return `<div class="card emptyst"><b>Niets gevonden</b><p>Ik vond je producten bij geen enkele winkel. Tik hieronder op een product om zelf te kiezen.</p></div>${itemsCard()}`;
  const last=r.rank[r.rank.length-1], nc=r.common.length;
  const meta=`${r.nFound} van ${r.n} ${r.n===1?'product':'producten'} gevonden. `+(r.rank.length>1?(nc===r.nFound?'Alle prijzen zijn te vergelijken.':`Vergeleken op de ${nc} ${nc===1?'product':'producten'} die bij alle ${r.rank.length} winkels te vinden ${nc===1?'is':'zijn'}.`):'');
  const hero=`<div class="card pv-hero"><small>Goedkoopst</small><div class="pv-hb">${badge(best.s)}<b>${esc(best.s)}</b><span>${eur(best.total)}</span></div>
    ${r.rank.length>1&&last.diff>0?`<p>Scheelt tot <b>${eur(last.diff)} (${last.pct}%)</b> met ${esc(last.s)}.</p>`:''}
    ${best.miss.length?`<p class="pv-warn">${ic('alert')}Bij ${esc(best.s)} niet gevonden: ${esc(best.miss.slice(0,4).join(', '))}${best.miss.length>4?' en nog '+(best.miss.length-4):''}.</p>`:''}</div>`;
  const rows=r.rank.map((x,i)=>`<button class="lrow pv-r" data-store="${esc(x.s)}">${badge(x.s)}<span class="t">${esc(x.s)}<small>${x.found} van ${r.n} gevonden${x.deals?' · '+x.deals+(x.deals===1?' aanbieding':' aanbiedingen'):''}${x.found<r.nFound||nc<r.nFound?' · hele lijst ≈ '+eur(x.est):''}</small></span>
    <span class="pv-v"><b>${eur(x.total)}</b><small class="${i?'up':'best'}">${i?signed(x.diff)+' · +'+x.pct+'%':'goedkoopst'}</small></span>${ic('chevR','ch')}</button>`).join('');
  const few=r.few.length?`<p class="note">Te weinig gevonden om eerlijk te vergelijken: ${r.few.map(x=>esc(x.s)+' ('+x.found+' van '+r.n+')').join(', ')}.</p>`:'';
  return `<p class="pmeta">${esc(meta)}</p>${hero}
  <h2 class="bn-h">Per winkel <small>${nc} ${nc===1?'product':'producten'}</small></h2><div class="card lrows">${rows}</div>${few}
  ${splitCard()}${itemsCard()}`;
}
function splitCard(){
  const sp=res.split, best=res.rank[0]; if(!sp) return '';
  const list=by=>Object.keys(by).sort((a,b)=>by[b].length-by[a].length).map(s=>`<li>${badge(s)}<span><b>${esc(s)}</b><small>${esc(by[s].join(', '))}</small></span></li>`).join('');
  const one=sp.save>0.004?`<b>${eur(sp.total)}</b> als je elk product haalt waar het het goedkoopst is: <b>${eur(sp.save)} (${sp.pct}%)</b> minder dan alles bij ${esc(best.s)}, verdeeld over ${sp.stores.length} winkels.`
    :`Verdelen over meer winkels levert niets op: ${esc(best.s)} is voor alles het goedkoopst.`;
  return `<h2 class="bn-h">Slim verdelen</h2>
  <div class="card pv-split"><p>${one}</p>${sp.save>0.004?`<details><summary>Wat waar</summary><ul class="pv-wl">${list(sp.by)}</ul></details>`:''}
  ${sp.pair&&sp.stores.length>2?`<p class="pv-pair">Met twee winkels: <b>${esc(sp.pair.stores.join(' + '))}</b> voor ${eur(sp.pair.total)}, ${eur(sp.pair.save)} (${sp.pair.pct}%) minder.</p><details><summary>Wat waar</summary><ul class="pv-wl">${list(sp.pair.by)}</ul></details>`:''}</div>`;
}
function itemsCard(){
  const main=res.main||[];
  const rows=res.rows.map(row=>{
    const got=main.filter(s=>row.per[s]&&row.per[s].cost!=null).sort((a,b)=>row.per[a].cost-row.per[b].cost), b=got[0], p=b&&row.per[b];
    const unsure=got.some(s=>row.per[s].unsure);
    return `<button class="lrow pv-i" data-item="${esc(row.id)}"><span class="t">${esc(row.name)}${row.tgt&&row.tgt.own?` <em>${esc(amtTxt(row.tgt))}</em>`:''}
      <small>${p?`Goedkoopst bij ${esc(b)}: ${eur(p.cost)}${p.deal?' · actie':''} · ${got.length} van ${main.length} winkels`:'<span class="pv-no">Niet gevonden</span>'}${unsure?' · <span class="pv-q">controleer</span>':''}</small></span>${ic('chevR','ch')}</button>`;
  }).join('');
  return `<h2 class="bn-h">Per product <small>tik om te kiezen</small></h2><div class="card lrows">${rows}</div>
  ${res.missing.length?`<p class="note">Niet gevonden: ${esc(res.missing.join(', '))}. Tik erop om zelf een product te kiezen, of geef het een andere naam op je lijst.</p>`:''}`;
}
const amtTxt=t=>t.n?t.n+' st':t.k==='st'?String(t.v).replace('.',',')+' st':t.v>=1000?String(t.v/1000).replace('.',',')+(t.k==='ml'?' l':' kg'):t.v+(t.k==='ml'?' ml':' g');
function notes(){
  if(!res||res.none) return '';
  const usedNet=res.rows&&res.rows.some(r=>Object.values(r.per).some(p=>p.src==='net'));
  return `<p class="note">Prijzen zijn een schatting. Aanbiedingen tellen alleen als ze vandaag gelden en je genoeg stuks koopt; ledenprijzen (app of bonuskaart) en statiegeld tellen niet mee. Maaltijden, pakketten en mixen waar je product maar een deel van is, tellen niet mee. Zonder hoeveelheid op je lijst reken ik met de gangbare pakgrootte.</p>
  <p class="ao-src">Winkelprijzen via <a href="https://github.com/supermarkt/checkjebon" target="_blank" rel="noopener">Checkjebon</a> (open data).</p>${usedNet&&window.aanbod?aanbod.srcLine():''}`;
}
function bindMain(){
  const pg=$('pg-detail');
  pg.querySelectorAll('[data-store]').forEach(b=>b.onclick=()=>drawStore(b.dataset.store));
  pg.querySelectorAll('[data-item]').forEach(b=>b.onclick=()=>drawItem(b.dataset.item));
  if($('pvfetch')) $('pvfetch').onclick=async()=>{ $('pvfetch').disabled=true; $('pvfetch').textContent='Ophalen…'; await run(true);
    if(res&&res.err) toast('Winkelprijzen ophalen lukt nu niet. Controleer je internet.'); drawMain({keep:true}) };
  if($('pvre')) $('pvre').onclick=async()=>{ $('pvre').querySelector('small').textContent='Ophalen…'; await run(true);
    if(res&&res.err) toast('Winkelprijzen ophalen lukt nu niet. Controleer je internet.'); drawMain({keep:true}) };
  if($('pvst')) $('pvst').onclick=pickStores;
}
function pickStores(){
  const all=ix?[...new Set(ix.items.map(c=>c.s))].sort((a,b)=>a.localeCompare(b,'nl')):[];
  const on=s=>!stores||!stores.length||stores.includes(s);
  openSheet(`<h3 style="text-transform:none">Winkels om te vergelijken</h3><p>Kies de supermarkten waar je echt komt. Dan vergelijk ik alleen die.</p>
  <div class="fchips wrap" id="pvsts">${all.map(s=>`<button data-s="${esc(s)}" class="${on(s)?'on':''}">${esc(s)}</button>`).join('')}</div>
  <button class="btn" id="pvstok" style="margin-top:16px">Klaar</button>`);
  $('pvsts').onclick=e=>{ const b=e.target.closest('button'); if(b) b.classList.toggle('on') };
  $('pvstok').onclick=async()=>{ const sel=[...$('pvsts').querySelectorAll('button.on')].map(b=>b.dataset.s);
    stores=sel.length&&sel.length<all.length?sel:null; save('cal.lijstwinkels',stores); closeSheet(); await run(false); drawMain({keep:true}) };
}

// ---------- één winkel: wat je daar koopt en wat het kost ----------
function prodLine(p){
  const sz=sizeTxt(p.z);
  return `${p.packs>1?p.packs+'× ':''}${esc(p.n)}${sz?` <em>${esc(sz)}</em>`:''}`;
}
function tags(p){
  const t=[];
  if(p.deal) t.push(`<i class="pv-tag deal">${esc(p.lab||'Actie')}${p.end?' · t/m '+esc(dEnd(p.end)):''}</i>`);
  if(p.chosen) t.push('<i class="pv-tag me">Jouw keuze</i>');
  else if(p.unsure) t.push('<i class="pv-tag q">Controleer</i>');
  if(p.lost) t.push(`<i class="pv-tag q">“${esc(p.lost)}” niet meer gevonden</i>`);
  return t.join('');
}
function tipTxt(p){ const t=p&&p.tip; if(!t) return '';
  return `<small class="pv-tip">${ic('tag')}${esc(t.name)}: ${esc(t.lab||(t.p?t.n+' voor '+eur(t.p):t.txt||''))}${t.each?' ('+eur(t.each)+' per stuk)':''} geldt pas bij ${t.n} stuks.</small>` }
function drawStore(s,o={}){
  view={p:'store',s};
  const x=res.rank.find(y=>y.s===s)||{s,total:0,found:0,miss:[]}, rows=res.rows;
  const have=rows.filter(r=>r.per[s]&&r.per[s].cost!=null), miss=rows.filter(r=>!(r.per[s]&&r.per[s].cost!=null));
  const best=res.rank[0], inRank=res.rank.some(y=>y.s===s);
  openPage(`${pageHead({back:'Vergelijken',title:esc(s)})}
  <h1 class="ptitle">${esc(s)}</h1>
  <p class="pmeta">${have.length} van ${rows.length} gevonden${inRank?` · vergelijkbaar totaal ${eur(x.total)}${best&&best.s!==s?', '+signed(x.diff)+' (+'+x.pct+'%) t.o.v. '+esc(best.s):', het goedkoopst'}`:''}.</p>
  <div class="card pv-tot"><span>Alles wat ik vond</span><b>${eur(have.reduce((a,r)=>a+r.per[s].cost,0))}</b></div>
  <div class="card pv-list">${have.map(r=>{ const p=r.per[s]; return `<button class="pv-p" data-item="${esc(r.id)}"><span class="t"><b>${esc(r.name)}</b><small>${prodLine(p)}</small>${tags(p)?`<span class="pv-tags">${tags(p)}</span>`:''}${tipTxt(p)}</span><span class="pv-pr">${eur(p.cost)}</span></button>` }).join('')||'<p class="ao-empty">Niets gevonden bij deze winkel.</p>'}</div>
  ${miss.length?`<h2 class="bn-h">Niet gevonden <small>${miss.length}</small></h2><div class="card pv-list">${miss.map(r=>`<button class="pv-p" data-item="${esc(r.id)}"><span class="t"><b>${esc(r.name)}</b><small>${r.per[s]&&r.per[s].none?'Je gaf aan: niet bij '+esc(s):'Tik om zelf te kiezen'}</small></span>${ic('chevR','ch')}</button>`).join('')}</div>`:''}
  ${notes()}`,{tab:'shop',keep:o.keep,back:o.back});
  $('rback').onclick=()=>drawMain({back:true});
  $('pg-detail').querySelectorAll('[data-item]').forEach(b=>b.onclick=()=>pick(b.dataset.item,s));
}

// ---------- één product: wat het bij elke winkel kost ----------
function drawItem(id,o={}){
  view={p:'item',id};
  const r=res.rows.find(x=>x.id===id); if(!r) return drawMain({back:true});
  const all=[...new Set([...(res.main||[]),...res.few.map(f=>f.s)])];
  const got=all.filter(s=>r.per[s]&&r.per[s].cost!=null).sort((a,b)=>r.per[a].cost-r.per[b].cost), not=all.filter(s=>!got.includes(s));
  openPage(`${pageHead({back:'Vergelijken',title:esc(r.name)})}
  <h1 class="ptitle">${esc(r.name)}</h1>
  <p class="pmeta">${r.tgt?'Gerekend met '+esc(amtTxt(r.tgt))+(r.tgt.own?' (van je lijst)':' (gangbare pakgrootte)')+'. ':''}Tik op een winkel om een ander product te kiezen.</p>
  <div class="card pv-list">${got.map((s,i)=>{ const p=r.per[s]; return `<button class="pv-p" data-s="${esc(s)}">${badge(s)}<span class="t"><b>${esc(s)}</b><small>${prodLine(p)}</small>${tags(p)?`<span class="pv-tags">${tags(p)}</span>`:''}${tipTxt(p)}</span><span class="pv-pr">${eur(p.cost)}${i?`<small>${signed(p.cost-r.per[got[0]].cost)}</small>`:''}</span></button>` }).join('')||'<p class="ao-empty">Bij geen enkele winkel gevonden.</p>'}</div>
  ${not.length?`<h2 class="bn-h">Niet gevonden <small>${not.length}</small></h2><div class="card pv-list">${not.map(s=>`<button class="pv-p" data-s="${esc(s)}">${badge(s)}<span class="t"><b>${esc(s)}</b><small>${r.per[s]&&r.per[s].none?'Je gaf aan: niet bij deze winkel':'Tik om zelf te kiezen'}</small></span>${ic('chevR','ch')}</button>`).join('')}</div>`:''}
  ${notes()}`,{tab:'shop',keep:o.keep,back:o.back});
  $('rback').onclick=()=>drawMain({back:true});
  $('pg-detail').querySelectorAll('[data-s]').forEach(b=>b.onclick=()=>pick(id,b.dataset.s));
}

// ---------- zelf kiezen welk product het is ----------
function pick(id,s){
  const r=res.rows.find(x=>x.id===id), it=items().find(x=>x.id===id); if(!r||!it) return;
  const cur=r.per[s], k=r.key;
  const list=q=>{ const os=LP.options(ix,it,s,q);
    return os.length?os.map(o=>`<button class="pv-o${cur&&cur.n===o.n?' on':''}" data-n="${esc(o.n)}"><span class="t">${o.packs>1?o.packs+'× ':''}${esc(o.n)}${sizeTxt(o.z)?` <em>${esc(sizeTxt(o.z))}</em>`:''}${o.deal||o.offer?`<small>${esc(o.lab||'Actie')}</small>`:''}</span><b>${eur(o.cost)}</b></button>`).join('')
      :`<p class="ao-empty">Niets gevonden${q?' voor “'+esc(q)+'”':''} bij ${esc(s)}.</p>` };
  openSheet(`<h3 style="text-transform:none">${esc(r.name)} bij ${esc(s)}</h3>
  <p>Kies wat je hier zou kopen. Ik onthoud het voor de volgende keer.</p>
  <input type="search" id="pvq" class="shf" placeholder="Zoek bij ${esc(s)}" autocomplete="off">
  <div class="pv-opts" id="pvos">${list('')}</div>
  <div class="pbtn" style="margin-top:12px">${choice[k]&&choice[k][s]?`<button id="pvauto">Automatisch kiezen</button>`:''}<button id="pvnone">Niet te koop bij ${esc(s)}</button></div>`);
  let t=null; $('pvq').oninput=()=>{ clearTimeout(t); t=setTimeout(()=>{ $('pvos').innerHTML=list($('pvq').value) },200) };
  const done=async msg=>{ saveChoice(); closeSheet(); await run(false); draw({keep:true}); if(msg) toast(msg) };
  $('pvos').onclick=e=>{ const b=e.target.closest('[data-n]'); if(!b) return; (choice[k]=choice[k]||{})[s]={n:b.dataset.n}; done('Onthouden: '+b.dataset.n+' bij '+s+'.') };
  $('pvnone').onclick=()=>{ (choice[k]=choice[k]||{})[s]={x:1}; done() };
  if($('pvauto')) $('pvauto').onclick=()=>{ delete choice[k][s]; if(!Object.keys(choice[k]).length) delete choice[k]; done() };
}

window.prijs={open,entry,_res:()=>res,_choice:()=>choice};
})();
