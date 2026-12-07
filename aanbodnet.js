// ---------- Online aanbiedingen: de folders van de supermarkten, vooraf ----------
// Bron: PrijsProfeet (https://www.prijsprofeet.nl), gratis zonder sleutel, met bronvermelding op elk scherm waar de data staat.
// Een geplande GitHub Action (tools/aanbod-sync.mjs) haalt elke ochtend de lopende en komende acties op en zet ze in
// Firebase (aanbod/meta en aanbod/<winkel>_<n>); alleen ingelogde leden lezen ze. Dit bestand bevat alleen pure functies,
// zodat de Action en de app dezelfde vertaling gebruiken en node ze kan testen.
(function(root){
'use strict';
const STORES={albert_heijn:'Albert Heijn',jumbo:'Jumbo',lidl:'Lidl',aldi:'Aldi',plus:'Plus',dirk:'Dirk',vomar:'Vomar',hoogvliet:'Hoogvliet',
  dekamarkt:'DekaMarkt',coop:'Coop',gewoon_coop:'Gewoon Coop',spar:'Spar',poiesz:'Poiesz',nettorama:'Nettorama',boni:'Boni',ekoplaza:'Ekoplaza',
  mcd:'MCD',boons_markt:"Boon's Markt",dagwinkel:'Dagwinkel',amazing_oriental:'Amazing Oriental'};
const DEFAULT=['albert_heijn','jumbo','lidl','aldi','plus','dirk'];
const SOURCE='PrijsProfeet', SOURCE_URL='https://www.prijsprofeet.nl';
const STALE_H=26;                                  // de bron vraagt: geen prijzen tonen die ouder zijn dan 24 uur (plus speling voor de Action)
const r2=n=>Math.round(n*100)/100;
const num=v=>typeof v==='number'&&isFinite(v)?v:null;
const fm=n=>Number(n).toFixed(2).replace('.',',');
const day=s=>{ const [y,m,d]=String(s).split('-').map(Number); return Date.UTC(y,m-1,d) };
const daysBetween=(a,b)=>Math.round((day(b)-day(a))/864e5);

// alleen echte acties die vandaag of binnenkort lopen
function keep(p,today){
  if(!p||!p.name||!STORES[p.retailer]) return false;
  if(!(num(p.price)>0.05)) return false;
  if(p.promotion_status&&!['active','upcoming'].includes(p.promotion_status)) return false;
  if(p.valid_until){ if(p.valid_until<today) return false }
  else if(!p.valid_from||daysBetween(p.valid_from,today)>14) return false;   // geen einddatum en al lang bezig: geen echte weekactie
  if(p.valid_from&&daysBetween(today,p.valid_from)>14) return false;
  return true;
}
// de actie in gewone woorden: liefst zoals de winkel hem noemt
const MECH=/gratis|voor\s*\d|halve|korting|%|op\s*=\s*op|\d+\s*\+\s*\d+/i;
function label(p){
  const kw=(p.promotional_keywords||[]).map(s=>String(s).trim()).find(s=>MECH.test(s)&&s.length<=40);
  if(kw){ const t=kw.toLowerCase().replace(/\s*\+\s*/g,'+').replace(/(\d)\.(\d\d)\b/g,'$1,$2').replace(/op=op/,'OP=OP'); return t.charAt(0).toUpperCase()+t.slice(1) }
  const q=num(p.multi_buy_quantity), m=num(p.multi_buy_price), was=num(p.original_price), pr=num(p.price);
  if(p.promotion_type==='multi_buy'&&q>1&&m>0) return q+' voor €\u00a0'+fm(m);
  if(p.promotion_type==='one_plus_one'&&q>1&&was>0&&m>0){ const f=Math.round(q-m/was); if(f>=1&&f<q) return (q-f)+'+'+f+' gratis' }
  if(was>pr&&pr>0){ const pct=Math.round((was-pr)/was*100); if(pct>=5) return pct+'% korting' }
  if(p.promotion_type==='limited') return 'OP=OP';
  return 'Actie';
}
// wat je per stuk betaalt (Aldi zet bij 'n voor' de prijs van het hele setje in price)
function each(p){
  const q=num(p.multi_buy_quantity), m=num(p.multi_buy_price), pr=num(p.price);
  if(q>1&&m>0) return r2(m/q);
  if(p.retailer==='aldi'&&q>1&&pr>0) return r2(pr/q);
  return pr;
}
// compact voor in Firebase: [id, naam, per stuk, van, aantal, samen, actie, van-datum, tot-datum, inhoud, link, categorie, geschat, ledenprijs, ledenprogramma, merk]
function pack(p){
  const q=num(p.multi_buy_quantity), m=num(p.multi_buy_price);
  const lp=p.loyalty_benefit==='card_credit'?null:num(p.loyalty_price);
  return [String(p.product_id||'').slice(0,80),String(p.name).slice(0,120),each(p),num(p.original_price),q>1?q:null,q>1&&m>0?m:null,label(p),
    p.valid_from||'',p.valid_until||'',p.quantity?String(p.quantity).slice(0,30):'',typeof p.product_url==='string'&&/^https:\/\//.test(p.product_url)?p.product_url.slice(0,300):'',
    p.unified_category||'',p.valid_until_estimated?1:0,lp,lp?String(p.loyalty_program||'').slice(0,30):'',p.brand?String(p.brand).slice(0,40):''];
}
// per winkel in stukken die in een Firebase-document passen (max 1 MB; ruim eronder blijven)
function chunk(rows,max=700000){
  const out=[]; let cur=[], size=2;
  rows.forEach(r=>{ const s=JSON.stringify(r).length+1; if(cur.length&&size+s>max){ out.push(cur); cur=[]; size=2 } cur.push(r); size+=s });
  if(cur.length) out.push(cur); return out;
}
function group(products,today){
  const by={}, seen=new Set();
  products.forEach(p=>{ if(!keep(p,today)) return; const k=p.retailer+'|'+(p.product_id||p.name)+'|'+(p.valid_from||''); if(seen.has(k)) return; seen.add(k);
    (by[p.retailer]=by[p.retailer]||[]).push(pack(p)) });
  Object.values(by).forEach(rs=>rs.sort((a,b)=>a[1].localeCompare(b[1],'nl')));
  return by;
}
// terug naar een aanbieding zoals aanbod.js die kent
function unpack(r,store){
  const [id,n,now,was,q,m,lab,from,end,qty,url,cat,est,lp,lprog,brand]=r;
  const o={id:'pp-'+store+'-'+id,s:STORES[store]||store,sk:store,n,o:'',d:'',z:{},now,was:was>now?was:null,end:end||'',eg:est?1:0,from:from||'',lab,url:url||'',cat:cat||'',qty:qty||'',src:'net',li:[],brand:brand||''};
  o.a=q>1&&m>0?{t:'nvoor',n:q,p:m}:{t:'prijs'};
  if(lp>0&&lp<now) { o.lp=lp; o.lprog=lprog||'' }
  return o;
}
const isStale=(t,now)=>!t||now-t>STALE_H*36e5;
const started=(o,today)=>!o.from||o.from<=today;
// maandag t/m zondag van de week waarin een datum valt
function weekOf(d){ const x=new Date(day(d)); const dow=(x.getUTCDay()+6)%7; const mon=new Date(x.getTime()-dow*864e5), sun=new Date(mon.getTime()+6*864e5);
  const iso=t=>t.toISOString().slice(0,10); return {mon:iso(mon),sun:iso(sun)} }
const CATS={'zuivel-eieren':'Zuivel en eieren','groente-fruit':'Groente en fruit','vlees-vis':'Vlees en vis','brood-bakkerij':'Brood en bakkerij','dranken':'Dranken',
  'snoep-koek-chips':'Snoep, koek en chips','diepvries':'Diepvries','kaas-vleeswaren':'Kaas en vleeswaren','ontbijt-beleg':'Ontbijt en beleg','drogisterij':'Drogisterij',
  'huishouden':'Huishouden','pasta-rijst-wereld':'Pasta, rijst en wereldkeuken','conserven-soepen-sauzen':'Conserven, soepen en sauzen','bier-wijn':'Bier en wijn','baby':'Baby','dier':'Dieren'};
const catName=c=>CATS[c]||(c?(c.charAt(0).toUpperCase()+c.slice(1)).replace(/-/g,' '):'Overig');

const api={STORES,DEFAULT,SOURCE,SOURCE_URL,STALE_H,keep,label,each,pack,chunk,group,unpack,isStale,started,weekOf,catName,daysBetween};
if(typeof module!=='undefined'&&module.exports) module.exports=api; else root.AanbodNet=api;
})(typeof self!=='undefined'?self:this);
