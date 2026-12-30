const APP_VERSION='4.35.0';
// ---------- helpers ----------
const $=id=>document.getElementById(id);
const norm=s=>s.toLowerCase().normalize('NFD').replace(/[̀-ͯ]/g,'').replace(/[^a-z0-9,.;+ ]/g,' ').replace(/\s+/g,' ').trim();
const esc=s=>s.replace(/[&<>"]/g,c=>({'&':'&amp;','<':'&lt;','>':'&gt;','"':'&quot;'}[c]));
const DEFW=75;   // gemiddeld gewicht voor schattingen zolang je je eigen gewicht nog niet hebt ingevuld
const dkey=d=>d.getFullYear()+'-'+String(d.getMonth()+1).padStart(2,'0')+'-'+String(d.getDate()).padStart(2,'0');
const load=(k,f)=>{try{return JSON.parse(localStorage.getItem(k))??f}catch(e){return f}};
const save=(k,v)=>localStorage.setItem(k,JSON.stringify(v));
// ---------- iconen: eigen lijntekeningen op 24×24, kleur volgt de tekst ----------
const ICONS={
  plus:'<path d="M12 5v14M5 12h14"/>', x:'<path d="M6.5 6.5l11 11M17.5 6.5l-11 11"/>', check:'<path d="M5 12.5l4.5 4.5L19 7.5"/>',
  chevL:'<path d="M15 5l-7 7 7 7"/>', chevR:'<path d="M9 5l7 7-7 7"/>',
  more:'<circle class="fill" cx="5.5" cy="12" r="1.7"/><circle class="fill" cx="12" cy="12" r="1.7"/><circle class="fill" cx="18.5" cy="12" r="1.7"/>',
  camera:'<path d="M3.5 8.5A2.5 2.5 0 0 1 6 6h1.8l1.6-2h5.2l1.6 2H18a2.5 2.5 0 0 1 2.5 2.5v9A2.5 2.5 0 0 1 18 20H6a2.5 2.5 0 0 1-2.5-2.5z"/><circle cx="12" cy="13" r="3.6"/>',
  image:'<rect x="3.5" y="4.5" width="17" height="15" rx="3"/><circle cx="9" cy="10" r="1.7"/><path d="M20.5 15.5l-4.8-4.8L6 19.5"/>',
  scan:'<path d="M4 8V6.5A2.5 2.5 0 0 1 6.5 4H8M16 4h1.5A2.5 2.5 0 0 1 20 6.5V8M20 16v1.5a2.5 2.5 0 0 1-2.5 2.5H16M8 20H6.5A2.5 2.5 0 0 1 4 17.5V16M8 9h8M8 12h8M8 15h5"/>',
  text:'<path d="M5 6h14M5 10h14M5 14h9M5 18h6"/>', file:'<path d="M14 3H7a2 2 0 0 0-2 2v14a2 2 0 0 0 2 2h10a2 2 0 0 0 2-2V8z"/><path d="M14 3v5h5M9 13h6M9 17h4"/>', clip:'<path d="M19 11.5l-7 7a4.6 4.6 0 0 1-6.5-6.5l7.5-7.5a3 3 0 0 1 4.3 4.3l-7.4 7.4a1.5 1.5 0 0 1-2.1-2.1l6.7-6.7"/>',
  search:'<circle cx="11" cy="11" r="6.5"/><path d="M20 20l-4.2-4.2"/>', share:'<path d="M12 3.5v11M7.5 8 12 3.5 16.5 8"/><path d="M6 11.5v7A2.5 2.5 0 0 0 8.5 21h7a2.5 2.5 0 0 0 2.5-2.5v-7"/>',
  trash:'<path d="M4.5 7h15M9.5 7V4.5h5V7M6.5 7l.9 12.2a2 2 0 0 0 2 1.8h5.2a2 2 0 0 0 2-1.8L17.5 7"/>', edit:'<path d="M4 20h4.2L19.4 8.8a2.3 2.3 0 0 0-3.2-3.2L5 16.8z"/><path d="M14.5 7.3l3.2 3.2"/>',
  copy:'<rect x="8.5" y="8.5" width="12" height="12" rx="2.5"/><path d="M15.5 8.5V6A2.5 2.5 0 0 0 13 3.5H6A2.5 2.5 0 0 0 3.5 6v7A2.5 2.5 0 0 0 6 15.5h2.5"/>',
  play:'<path d="M8 5.8v12.4a1 1 0 0 0 1.5.9l10-6.2a1 1 0 0 0 0-1.8l-10-6.2A1 1 0 0 0 8 5.8z"/>', clock:'<circle cx="12" cy="12" r="8.5"/><path d="M12 7.5V12l3 2"/>',
  chart:'<path d="M6 19v-7M12 19V6M18 19v-4"/>', user:'<circle cx="12" cy="8.5" r="4"/><path d="M4.5 20.5c1.2-3.6 4-5.5 7.5-5.5s6.3 1.9 7.5 5.5"/>',
  book:'<path d="M12 6.5C10.3 5 8.2 4.5 3.5 4.5v14c4.7 0 6.8.5 8.5 2 1.7-1.5 3.8-2 8.5-2v-14c-4.7 0-6.8.5-8.5 2zM12 6.5v14"/>',
  cart:'<path d="M3 4h2.3l2.2 10.3a2 2 0 0 0 2 1.6h7.4a2 2 0 0 0 1.9-1.5L20.6 8H6.2"/><circle cx="10" cy="19.6" r="1.3"/><circle cx="17" cy="19.6" r="1.3"/>',
  bowl:'<path d="M3.5 11.5h17a8.5 8.5 0 0 1-17 0z"/><path d="M9 4.5c-.9 1.1.9 2.1 0 3.4M13 4.5c-.9 1.1.9 2.1 0 3.4M17 4.5c-.9 1.1.9 2.1 0 3.4"/>',
  chat:'<path d="M20 11.5a8 8 0 0 1-11.7 7.1L4 19.8l1.2-4A8 8 0 1 1 20 11.5z"/>', shield:'<path d="M12 3l7.5 3v5.5c0 4.5-3.2 8-7.5 9.5-4.3-1.5-7.5-5-7.5-9.5V6z"/><path d="M8.8 12l2.2 2.2 4.3-4.4"/>',
  down:'<path d="M12 4v11M7.5 10.5 12 15l4.5-4.5M5 19.5h14"/>', up:'<path d="M12 15V4M7.5 8.5 12 4l4.5 4.5M5 19.5h14"/>',
  mic:'<rect x="9" y="3" width="6" height="11" rx="3"/><path d="M5.5 11a6.5 6.5 0 0 0 13 0M12 17.5V21"/>', bolt:'<path d="M13 3 5 13.5h6L10 21l8-10.5h-6z"/>',
  sunrise:'<path d="M7 17a5 5 0 0 1 10 0M12 6.5V9M5.3 10.3l1.8 1.8M18.7 10.3l-1.8 1.8M3.5 17h17M8 20.5h8"/>',
  sun:'<circle cx="12" cy="12" r="4"/><path d="M12 3v2M12 19v2M3 12h2M19 12h2M5.6 5.6 7 7M17 17l1.4 1.4M5.6 18.4 7 17M17 7l1.4-1.4"/>',
  moon:'<path d="M19.5 14.5A8 8 0 0 1 9.5 4.5a8 8 0 1 0 10 10z"/>',
  apple:'<path d="M12 7.5c-1.4-1-3-1.3-4.4-.8C5 7.6 4 10.5 4.8 13.8c.8 3.4 3 6.7 5.2 6.7.8 0 1.3-.4 2-.4s1.2.4 2 .4c2.2 0 4.4-3.3 5.2-6.7.8-3.3-.2-6.2-2.8-7.1-1.4-.5-3-.2-4.4.8zM12 7.5c0-2 1-3.5 3-4"/>',
  steps:'<path d="M8.5 3.5c1.6 0 2.5 1.8 2.5 4s-.7 4-2.5 4S6 9.7 6 7.5s1-4 2.5-4zM6.5 14.5h4l-.3 2.3a1.9 1.9 0 0 1-3.8-.2zM15.5 6.5c1.6 0 2.5 1.8 2.5 4s-.7 4-2.5 4-2.5-1.8-2.5-4 1-4 2.5-4zM13.5 17.5h4l-.3 2.3a1.9 1.9 0 0 1-3.8-.2z"/>',
  barcode:'<path d="M4 8V6.5A2.5 2.5 0 0 1 6.5 4H8M16 4h1.5A2.5 2.5 0 0 1 20 6.5V8M20 16v1.5a2.5 2.5 0 0 1-2.5 2.5H16M8 20H6.5A2.5 2.5 0 0 1 4 17.5V16M8 8.5v7M11 8.5v7M14 8.5v7M16.5 8.5v7"/>',
  heart:'<path d="M12 20s-7.5-4.6-7.5-10.2A4.3 4.3 0 0 1 12 7.3a4.3 4.3 0 0 1 7.5 2.5C19.5 15.4 12 20 12 20z"/>',
  grid:'<rect x="4" y="4" width="7" height="7" rx="2"/><rect x="13" y="4" width="7" height="7" rx="2"/><rect x="4" y="13" width="7" height="7" rx="2"/><rect x="13" y="13" width="7" height="7" rx="2"/>',
  list:'<path d="M9 6.5h11M9 12h11M9 17.5h11"/><circle class="fill" cx="5" cy="6.5" r="1.2"/><circle class="fill" cx="5" cy="12" r="1.2"/><circle class="fill" cx="5" cy="17.5" r="1.2"/>',
  pot:'<path d="M4 11h16v5.5a3.5 3.5 0 0 1-3.5 3.5h-9A3.5 3.5 0 0 1 4 16.5zM2.5 11h19M8.5 7.5c-.7-.9.7-1.6 0-2.8M12 7.5c-.7-.9.7-1.6 0-2.8M15.5 7.5c-.7-.9.7-1.6 0-2.8"/>',
  timer:'<circle cx="12" cy="13.5" r="7.5"/><path d="M12 9.5v4l2.6 1.6M9.5 3h5"/>',
  tag:'<path d="M3.5 12.2V5A1.5 1.5 0 0 1 5 3.5h7.2a1.5 1.5 0 0 1 1 .4l7.3 7.3a1.5 1.5 0 0 1 0 2.1l-7.2 7.2a1.5 1.5 0 0 1-2.1 0l-7.3-7.3a1.5 1.5 0 0 1-.4-1z"/><circle cx="8.5" cy="8.5" r="1.4"/>',
  users:'<circle cx="9" cy="8.5" r="3.5"/><path d="M2.5 19.5c.9-3.2 3.3-5 6.5-5s5.6 1.8 6.5 5"/><path d="M15.5 5.3a3.5 3.5 0 0 1 0 6.4M17.5 14.8c2 .6 3.4 2.2 4 4.7"/>',
  box:'<path d="M3.5 7.5 12 3.5l8.5 4v9L12 20.5l-8.5-4z"/><path d="M3.5 7.5 12 11.5l8.5-4M12 11.5v9"/>',
  link:'<path d="M10 14a4 4 0 0 0 5.7 0l3.1-3.1a4 4 0 0 0-5.7-5.7L11.6 6.7"/><path d="M14 10a4 4 0 0 0-5.7 0l-3.1 3.1a4 4 0 0 0 5.7 5.7l1.5-1.5"/>',
  cloud:'<path d="M7 18.5a4.5 4.5 0 0 1-.6-9 6 6 0 0 1 11.5 1.5A3.8 3.8 0 0 1 17.5 18.5z"/>',
  alert:'<path d="M12 4.2 21 19.5H3z"/><path d="M12 10v4.2"/><circle class="fill" cx="12" cy="16.9" r="1"/>',
  info:'<circle cx="12" cy="12" r="8.5"/><path d="M12 11v5.2"/><circle class="fill" cx="12" cy="7.9" r="1"/>',
  flame:'<path d="M12 21c-3.9 0-6.5-2.6-6.5-6.2 0-3.4 2.5-5.6 3.6-8.3.4 1.6 1.3 2.6 2.4 3.1C11.6 6.5 13 4.4 15 3c.2 2.8 1.6 4.4 2.6 6 .9 1.5 1.4 3 1.4 4.6C19 18 16 21 12 21z"/>'
};
const ic=(n,c)=>'<svg class="i'+(c?' '+c:'')+'" viewBox="0 0 24 24" aria-hidden="true">'+(ICONS[n]||'')+'</svg>';

// ---------- data ----------
let entries=load('cal.entries',[]);
let meals=load('cal.meals',{});
let lastAmt=load('cal.last',{});
let steps=load('cal.steps',{});
let weights=load('cal.weights',{});
let wtimes=load('cal.wtimes',{}); // tijdstip per weegdag {datum:'HH:MM'}
function setWeight(v){const n=new Date(),k=dkey(n);weights[k]=v;wtimes[k]=String(n.getHours()).padStart(2,'0')+':'+String(n.getMinutes()).padStart(2,'0');save('cal.weights',weights);save('cal.wtimes',wtimes)}
let custom=load('cal.custom',[]);   // {alias,kcal,sc}
let day=new Date();
const SC={g:'Goede keuze',m:'Met mate',s:'Minder goed'};

// ---------- food matching ----------
let aliasList=[];
function buildIndex(){
  aliasList=[];
  custom.forEach(c=>aliasList.push([norm(c.alias),['',c.kcal,100,'portie',c.sc,'eigen']]));
  FOODS.forEach(f=>f[0].split('|').forEach(a=>aliasList.push([norm(a),f])));
  aliasList.sort((a,b)=>b[0].length-a[0].length);
  aliasList.forEach(x=>x[2]=new RegExp('(^| )'+x[0].replace(/[.*+?^${}()|[\]\\]/g,'\\$&')+'(s|en|men|n|je|jes|tjes|etjes)?( |$)'));
}
function findFood(seg){
  for(const [a,f,re] of aliasList){ if(re.test(seg)) return {alias:a,food:f}; }
  return null;
}

// ---------- parsing ----------
const NUM={een:1,eentje:1,twee:2,drie:3,vier:4,vijf:5,zes:6,zeven:7,acht:8,negen:9,tien:10,elf:11,twaalf:12};
function parseSeg(seg,prev){
  const addon=prev&&prev.addon;
  let hit=findFood(seg); if(!hit) return {unknown:seg};
  const f=hit.food; let [,k100,portion,unit,sc,cat,addG]=f;
  let qty=null,grams=null,liquid=false,explicit=false,given=false,perU=portion;
  // explicit weight/volume
  let m=seg.match(/(\d+(?:[.,]\d+)?)\s*(kg|kilo|gram|gr|g|ml|cl|dl|liter|l)\b/);
  if(m){let v=parseFloat(m[1].replace(',','.')),u=m[2];
    if(u==='kg'||u==='kilo'){grams=v*1000}else if(u==='cl'){grams=v*10;liquid=true}else if(u==='dl'){grams=v*100;liquid=true}else if(u==='liter'||u==='l'){grams=v*1000;liquid=true}else{grams=v;liquid=(u==='ml')}
    explicit=true;given=true;}
  else if(/anderhalve? (liter|l)\b/.test(seg)){grams=1500;liquid=true;explicit=true;given=true}
  else if(/halve? (liter|l)\b/.test(seg)){grams=500;liquid=true;explicit=true;given=true}
  if(!explicit){
    if(/anderhalf|anderhalve/.test(seg)) qty=1.5;
    else if(/\b(half|halve)\b/.test(seg)) qty=.5;
    else { const mm=seg.match(/\b(\d+(?:[.,]\d+)?|een|eentje|twee|drie|vier|vijf|zes|zeven|acht|negen|tien|elf|twaalf)\b/);
      if(mm) qty=isNaN(mm[1].replace(',','.'))?NUM[mm[1]]:parseFloat(mm[1].replace(',','.')); }
    if(/\bpaar\b/.test(seg)) qty=2;
    let size=1; if(/\b(grote?|extra grote?|dubbele?)\b/.test(seg)) size=1.5; else if(/\b(kleine?|klein|mini)\b/.test(seg)) size=.7;
    let per=addon&&addG?addG:portion;
    if(/\b(blikje|blik|blikjes)\b/.test(seg)&&['glas','kop','flesje','blikje'].includes(unit)) per=330;
    else if(/\b(fles|flessen)\b/.test(seg)&&['glas','kop','flesje','blikje'].includes(unit)) per=500;
    given=qty!=null;
    if(qty==null){ qty=(addon&&prev.count)?prev.count:1; }
    perU=per*size; grams=qty*perU;
    liquid=['glas','kop','flesje','blikje','kom'].includes(unit)&&cat!=='maaltijd'||['water','koffie','frisdrank','sap','alcohol','light','sport'].includes(cat);
  }
  const kcal=Math.round(k100*grams/100);
  let amt; if(explicit) amt=Math.round(grams)+(liquid?' ml':' g'); else amt=(qty%1?qty.toString().replace('.',','):qty)+' × '+unit;
  return {name:hit.alias,kcal,sc,cat,amt,count:explicit?null:qty,unit:explicit?null:unit,known:true,k100,per:perU,grams,liq:liquid,given:explicit,m100:f.m100||null};
}
function parse(text){
  const t=norm(text).replace(/(\d)\s*x\b/g,'$1 ').replace(/\bx\s*(\d)/g,'$1');
  const segs=t.split(/\s*(?:,|;|\+| en ook | en | daarna | plus | daarnaast )\s*/).filter(Boolean);
  const items=[],unknown=[];
  segs.forEach(s=>{
    const parts=s.split(/ (?:met|op|bij|erbij|erop) /).filter(Boolean);
    let prev=null;
    parts.forEach((p,i)=>{
      const r=parseSeg(p,i?{addon:true,count:prev&&prev.count}:null);
      if(r.unknown){ if(!i||p.length>2) unknown.push(r.unknown); }
      else{ items.push(r); if(!i) prev=r; }
    });
  });
  return {items,unknown};
}

// ---------- macro's (grof geschat per categorie, tenzij exact bekend) ----------
const MACP={brood:[15,73,12],graan:[12,78,10],aardappel:[10,85,5],groente:[20,65,15],fruit:[5,90,5],peulvrucht:[28,60,12],eiwit:[55,5,40],vis:[55,0,45],vlees:[35,2,63],zuivel:[28,35,37],vet:[0,0,100],noten:[13,12,75],zoet:[5,55,40],snack:[6,45,49],fastfood:[14,38,48],saus:[3,25,72],maaltijd:[20,50,30],frisdrank:[0,100,0],sap:[3,95,2],sport:[0,100,0]};
function macros(kcal,cat,name){
  if(['water','koffie','light','alcohol'].includes(cat)) return {p:0,c:0,f:0};
  let pc=MACP[cat];
  if(cat==='zuivel'&&/kaas|feta|mozzarella|burrata/.test(name)) pc=[28,2,70];
  if(!pc) return null;
  return {p:+(kcal*pc[0]/100/4).toFixed(1),c:+(kcal*pc[1]/100/4).toFixed(1),f:+(kcal*pc[2]/100/9).toFixed(1)};
}
// ---------- adding ----------
let undoFn=null;
function stamp(){ const d=new Date(day); const n=new Date(); if(dkey(d)===dkey(n)) return n.getTime(); d.setHours(12,0,0,0); return d.getTime(); }
const WN={een:1,twee:2,drie:3,vier:4,vijf:5,zes:6,zeven:7,acht:8,negen:9,tien:10,elf:11,twaalf:12};
function atTime(h,m){const d=new Date(day);d.setHours(h,m,0,0);return d.getTime()}
// haalt een tijdstip uit gesproken tekst ("om half 9", "om 20:15", "vanavond"); geeft {text,t} terug
function extractTime(raw){
  let t=raw.toLowerCase(), h=null,m=0;
  const rx=/\b(?:om|rond|sinds|vanaf)\s+(?:(kwart over|kwart voor|half)\s+)?(\d{1,2}|een|twee|drie|vier|vijf|zes|zeven|acht|negen|tien|elf|twaalf)(?:[:.](\d{2}))?(?:\s*uur)?(?:\s+(\d{2}))?/;
  const mm=t.match(rx);
  if(mm){
    h=isNaN(mm[2])?WN[mm[2]]:parseInt(mm[2]); m=mm[3]?+mm[3]:(mm[4]?+mm[4]:0);
    if(mm[1]==='half'){h-=1;m=30} else if(mm[1]==='kwart over'){m=15} else if(mm[1]==='kwart voor'){h-=1;m=45}
    t=t.replace(mm[0],' ');
  }
  const part=(t.match(/\b(vanmorgen|vanochtend|'?s ?ochtends|vanmiddag|'?s ?middags|vanavond|'?s ?avonds|vannacht)\b/)||[])[1];
  if(part) t=t.replace(part,' ');
  const pm=part&&/middag|avond|nacht/.test(part), am=part&&/morgen|ochtend/.test(part);
  const now=new Date(), isToday=dkey(day)===dkey(now);
  let ts=null;
  if(h!==null&&h<=24){
    if(h<12&&pm&&h>=1) h+=12;
    ts=atTime(h%24,m);
    if(!part&&isToday&&ts>now.getTime()&&h<12&&atTime(h+12,m)<=now.getTime()) ts=atTime(h+12,m);
  } else if(part){
    ts=atTime(am?8:/middag/.test(part)?13:19,0);
    if(isToday&&ts>now.getTime()) ts=null;
  }
  return {text:t.replace(/\s+/g,' ').trim(),t:ts};
}
// ---------- momenten van de dag: ontbijt, lunch, avondeten, tussendoor ----------
const MOMENTS=[['ontbijt','Ontbijt','sunrise','#f08c00'],['lunch','Lunch','sun','#d4a000'],['diner','Avondeten','moon','#5e5ce6'],['snack','Tussendoor','apple','#2fa84f']];
const MOQ={ontbijt:1,lunch:1,diner:1,snack:1};
// een regel hoort bij het moment dat je koos, anders bij de tijd waarop je het at
function momentOf(e){
  if(e.mo&&MOQ[e.mo]) return e.mo;
  const d=new Date(e.t), m=d.getHours()*60+d.getMinutes();
  return m>=240&&m<630?'ontbijt':m>=690&&m<870?'lunch':m>=1020&&m<1290?'diner':'snack';
}
let addMoment=null;
// na + bij een maaltijd gaat alles wat je daarna invoert naar dat moment, tot je het label in de balk wegtikt,
// een ander moment kiest of het scherm Calorieën verlaat; het label laat zien waarheen
function setMoment(k){
  addMoment=MOQ[k]?k:null; const tag=$('motag'), m=MOMENTS.find(x=>x[0]===addMoment);
  tag.hidden=!m; tag.innerHTML=m?esc(m[1])+ic('x'):''; tag.setAttribute('aria-label',m?'Invoer gaat naar '+m[1]+'. Tik om te stoppen.':'');
  $('txt').placeholder=m?'Wat at je?':'Wat heb je gegeten?';
  moTime=null; moRow();
  if(m) $('txt').focus(); typeChips();
}
// het uur bij het gekozen moment: staat boven het invoerveld en geldt voor alles wat je daarna invoert.
// Zegt of typt iemand zelf een tijd ("om half 9"), dan gaat die voor.
let moTime=null, moTimes=load('cal.motimes',{}); // moTimes: het uur dat je de vorige keer per moment koos
const MOUR={ontbijt:'08:00',lunch:'12:30',diner:'18:30'};
const MOPICK={ontbijt:['06:30','07:00','07:30','08:00','08:30','09:00','09:30','10:00'],lunch:['11:30','12:00','12:30','13:00','13:30','14:00'],diner:['17:00','17:30','18:00','18:30','19:00','19:30','20:00','20:30'],snack:['10:00','11:00','14:00','15:00','16:00','17:00','20:00','21:00','22:00']};
// voorstel: het uur dat je koos, anders dat van wat er al bij dit moment staat, anders nu (als het er de tijd voor is), anders je gewone uur
function moClock(){
  if(moTime) return moTime;
  const k=addMoment, now=Date.now(), today=dkey(day)===dkey(new Date());
  if(k==='snack') return hm(stamp());
  const es=entries.filter(e=>e.d===dkey(day)&&momentOf(e)===k); if(es.length) return hm(Math.max(...es.map(e=>e.t)));
  if(today&&momentOf({t:now})===k) return hm(now);
  const u=moTimes[k]||MOUR[k];
  return today&&u>hm(now)?hm(now):u;
}
function moStamp(){ if(!addMoment) return null; const [h,m]=moClock().split(':'); return atTime(+h,+m); }
function moRow(){
  const el=$('motime'), k=addMoment; el.hidden=!k; document.body.classList.toggle('mot',!!k); if(!k) return;
  const v=moClock(), n=hm(Date.now()), today=dkey(day)===dkey(new Date()), at=$('mopick').scrollLeft;
  $('moclock').textContent=v; if($('moin').value!==v) $('moin').value=v;
  $('mopick').innerHTML=(today?`<button data-t="${n}" class="${v===n?'on':''}">Nu</button>`:'')+MOPICK[k].filter(t=>!today||t<=n).map(t=>`<button data-t="${t}" class="${v===t?'on':''}">${t}</button>`).join('');
  $('mopick').scrollLeft=at;
}
function pickTime(v){ if(!/^\d\d:\d\d$/.test(v)||!addMoment) return; moTime=v; if(addMoment!=='snack'){moTimes[addMoment]=v;save('cal.motimes',moTimes)} moRow(); }
$('mopick').onmousedown=e=>e.preventDefault(); // het toetsenbord blijft open
$('mopick').onclick=e=>{const b=e.target.closest('button');if(b)pickTime(b.dataset.t)};
$('moin').oninput=()=>pickTime($('moin').value);
function addItems(items,tm,img){
  const t=tm||moStamp()||stamp(), ids=[];
  items.forEach((it,i)=>{const e={id:Date.now()+i+Math.random(),d:dkey(day),t:t+i,name:it.name,amt:it.amt,kcal:it.kcal,sc:it.sc,cat:it.cat,count:it.count??null,unit:it.unit??null,per:it.per??null,liq:it.liq??null};const mm=it.m||(it.m100&&it.k100>=0?(it.k100>0?{p:+(it.m100[0]*it.kcal/it.k100).toFixed(1),c:+(it.m100[1]*it.kcal/it.k100).toFixed(1),f:+(it.m100[2]*it.kcal/it.k100).toFixed(1)}:{p:0,c:0,f:0}):macros(it.kcal,it.cat,it.name));if(mm)e.m=mm;if(img)e.img=img;if(addMoment)e.mo=addMoment;entries.push(e);ids.push(e.id)});
  save('cal.entries',entries); render(); // het gekozen moment blijft staan, zodat je er meer aan kunt toevoegen
  const k=items.reduce((a,b)=>a+b.kcal,0), hm=new Date(t).toLocaleTimeString('nl-NL',{hour:'2-digit',minute:'2-digit'});
  toast(items.map(i=>i.name).join(', ')+' · '+k+' kcal · '+hm,()=>{entries=entries.filter(e=>!ids.includes(e.id));save('cal.entries',entries);render()});
}
let pending=null;
const SPORT_KW=[['hardlopen',/hardlop|hardgelopen|gerend|rennen|gerend|joggen|gejogd|running/],['surfen',/surf|gesurfd|golfsurf/],['wingfoilen',/wingfoil|wing foil|wing/],['roeien',/roei|geroeid|rower/],['kracht',/kracht|gym|fitness|gewicht|trainen|getraind|sporten|gesport/]];
function trySport(text,tm){
  const t=text.toLowerCase(); const sp=SPORT_KW.find(([,r])=>r.test(t)); if(!sp) return false;
  const d=t.match(/(\d+(?:[.,]\d+)?|een|anderhalf|half|twee|drie)\s*(minuten|minuut|min|uur|uurtje)/); if(!d) return false;
  let n=isNaN(d[1])?({een:1,anderhalf:1.5,half:.5,twee:2,drie:3}[d[1]]):parseFloat(d[1].replace(',','.'));
  const min=/uur/.test(d[2])?Math.round(n*60):Math.round(n);
  const lvl=/rustig|licht|makkelijk/.test(t)?0:/\bhard\b|intens|zwaar|flink/.test(t)?2:1;
  addWorkout({type:sp[0],min,lvl,t:tm});return true;
}
function submit(text){
  text=text.trim(); if(!text) return;
  const x=extractTime(text);
  if(trySport(x.text,x.t)) return;
  let txt=(typeof recipeLog==='function')?recipeLog(x.text,x.t):x.text; if(!txt.trim()) return; const mealItems=[];
  Object.keys(meals).sort((a,b)=>b.length-a.length).forEach(k=>{const re=new RegExp('(^| )'+norm(k).replace(/[.*+?^${}()|[\]\\]/g,'\\$&')+'( |$)');if(re.test(norm(txt))){txt=norm(txt).replace(re,' ').trim();meals[k].items.forEach(it=>mealItems.push({...it,kcal:Math.round(it.k100*it.grams/100),amt:'',known:true,given:false}))}});
  const r=parse(txt);
  r.items=[...mealItems,...r.items];
  const after=()=>{ if(r.unknown.length){ pending={unknown:r.unknown,text,t:x.t}; askUnknown(); } };
  if(r.items.some(i=>!i.given)){ qtySheet(r.items,x.t,after); return; }
  if(r.items.length) addItems(r.items,x.t);
  if(r.unknown.length){ pending={unknown:r.unknown,text,t:x.t}; askUnknown(); }
  else if(!r.items.length) toast('Niet begrepen. Probeer bijv. “twee boterhammen met kaas om half 9”.');
}
// vraagt altijd naar de precieze hoeveelheid (aantal of gram/ml) als je die niet noemde
function qtySheet(items,tm,after){
  const g=items.map(i=>(!i.given&&lastAmt[i.name])?lastAmt[i.name]:i.grams), fmt=n=>String(Math.round(n*100)/100).replace('.',',');
  const cnt=items.map(i=>i.count!==null);
  openSheet(`<h3 style="text-transform:none">Hoeveel precies?</h3><p>Aantal en gram of ml hangen aan elkaar: pas er één aan. Een standaardportie is een gemiddelde.</p>`+
    items.map((it,i)=>`<div class="mrow"><div class="h"><span>${esc(it.name)}</span><span id="qk${i}"></span></div>
      <div class="grid" style="margin-top:8px">${cnt[i]?`<div><label>Aantal (${esc(it.unit)})</label><input type="number" step="0.5" inputmode="decimal" id="qc${i}" value="${fmt(g[i]/it.per)}"></div>`:'<div></div>'}
      <div><label>${it.liq?'Milliliter':'Gram'}</label><input type="number" inputmode="numeric" id="qg${i}" value="${Math.round(g[i])}"></div></div>
      ${cnt[i]?`<p class="sub" style="margin:-4px 0 0;font-size:12px">1 ${esc(it.unit)} ≈ ${Math.round(it.per)} ${it.liq?'ml':'g'}</p>`:''}</div>`).join('')+
    (items.length>1?`<div class="mrow"><label style="margin:0 0 6px">Bewaar als eigen maaltijd (optioneel)</label><input type="text" id="qmeal" placeholder="bijv. mijn ontbijt" style="width:100%;height:44px;border:0;border-radius:12px;background:var(--in);color:var(--tx);font-size:16px;padding:0 14px"></div>`:'')+`<p class="big" id="qtot" style="margin:14px 0 10px"></p><button class="btn" id="qok">Toevoegen</button>`);
  const upd=()=>{let t=0;items.forEach((it,i)=>{const k=Math.round(it.k100*g[i]/100);t+=k;$('qk'+i).textContent=k+' kcal'});$('qtot').textContent='Totaal: '+t+' kcal'};
  items.forEach((it,i)=>{
    $('qg'+i).oninput=()=>{g[i]=parseFloat($('qg'+i).value)||0;if(cnt[i])$('qc'+i).value=fmt(g[i]/it.per);upd()};
    if(cnt[i])$('qc'+i).oninput=()=>{const c=parseFloat($('qc'+i).value.replace(',','.'))||0;g[i]=c*it.per;$('qg'+i).value=Math.round(g[i]);upd()};
  });
  upd();
  $('qok').onclick=()=>{
    const out=items.map((it,i)=>{const gr=Math.round(g[i]),u=it.liq?'ml':'g';
      if(cnt[i]){const c=Math.round(g[i]/it.per*100)/100;return {...it,kcal:Math.round(it.k100*g[i]/100),count:c,amt:fmt(c)+' × '+it.unit+' ('+gr+' '+u+')'}}
      return {...it,kcal:Math.round(it.k100*g[i]/100),amt:gr+' '+u}}).filter(o=>o.kcal>=0&&g[items.indexOf(items.find(x=>x.name===o.name&&x.amt!==undefined))]!==0||true);
    items.forEach((it,i)=>{lastAmt[it.name]=Math.round(g[i])}); save('cal.last',lastAmt);
    const mn=$('qmeal')?$('qmeal').value.trim():'';
    if(mn){meals[mn.toLowerCase()]={label:mn,items:items.map((it,i)=>({name:it.name,m100:it.m100,k100:it.k100,per:it.per,unit:it.unit,liq:it.liq,sc:it.sc,cat:it.cat,count:it.count,grams:Math.round(g[i])}))};save('cal.meals',meals)}
    closeSheet(); addItems(out,tm); if(after) setTimeout(after,250);
  };
}
function askUnknown(){
  const name=pending.unknown[0]; let sc='m';
  openSheet(`<h3>${esc(name)}</h3><p>Dit ken ik nog niet. Hoeveel calorieën zit er in één portie? Ik onthoud het.</p>
  <input type="number" id="uk" inputmode="numeric" placeholder="kcal per portie">
  <div class="seg" id="seg"><button data-s="g">Goed</button><button data-s="m" class="sel">Met mate</button><button data-s="s">Minder goed</button></div>
  <button class="btn" id="ukok">Toevoegen</button><button class="btn del" id="ukno">Overslaan</button>`);
  $('seg').onclick=e=>{const b=e.target.closest('button');if(!b)return;sc=b.dataset.s;[...$('seg').children].forEach(x=>x.classList.toggle('sel',x===b))};
  $('ukok').onclick=()=>{const k=parseInt($('uk').value);if(!k)return;
    custom.push({alias:name,kcal:k,sc});save('cal.custom',custom);buildIndex();
    addItems([{name,kcal:k,sc,cat:'eigen',amt:'1 × portie'}],pending.t);nextUnknown()};
  $('ukno').onclick=nextUnknown;
}
function nextUnknown(){ pending.unknown.shift(); closeSheet(); if(pending.unknown.length) setTimeout(askUnknown,250); else pending=null; }

// ---------- edit ----------
// hoeveelheid achteraf aanpassen: in stuks, in gram/ml of als portie (× wat je eerst invulde); kcal en macro's rekenen mee
const nlnum=n=>String(+(+n).toFixed(2)).replace('.',',');
function qtyOf(e){
  if(e.count&&e.unit)return {k:'c',v:e.count,u:e.unit};
  const g=/^(\d+(?:[.,]\d+)?)\s*(g|ml)$/.exec(String(e.amt||'').trim());
  if(g)return {k:'g',v:parseFloat(g[1].replace(',','.')),u:g[2]};
  return {k:'f',v:e.fx||1,u:'portie'};
}
const qtyStep=q=>q.k==='g'?(q.v<50?5:q.v<300?10:25):q.k==='c'?(q.v<1?.5:1):.25;
function edit(id){
  const e=entries.find(x=>x.id===id); if(!e) return;
  const q0=qtyOf(e), k0=e.kcal, m0=e.m?{...e.m}:null, bamt=e.bamt||e.amt;
  let v=q0.v, kcal=k0, manual=false;
  const unitTxt=()=>q0.k==='c'?' × '+q0.u:q0.k==='g'?' '+q0.u:'× portie';
  const amtOf=()=>q0.k==='c'?nlnum(v)+' × '+e.unit+(e.per?' ('+Math.round(v*e.per)+(e.liq?' ml)':' g)'):''):q0.k==='g'?nlnum(v)+' '+q0.u:(v===1?bamt:nlnum(v)+' × '+bamt.replace(/^1 × /,''));
  const macOf=k=>m0&&k0>0?{p:+(m0.p*k/k0).toFixed(1),c:+(m0.c*k/k0).toFixed(1),f:+(m0.f*k/k0).toFixed(1)}:m0;
  const chips=[[.5,'½'],[.75,'¾'],[1,'1×'],[1.5,'1½'],[2,'2×']];
  openSheet(`<h3>Aanpassen</h3><label>Naam</label><input type="text" id="en" value="${esc(e.name)}" style="width:100%;height:52px;border:0;border-radius:14px;background:var(--in);color:var(--tx);font-size:18px;padding:0 16px;margin-bottom:10px">
  <label>Hoeveelheid</label>
  <div class="step qstep"><button id="emin" aria-label="Minder">−</button><span class="qv"><input type="text" id="eq" inputmode="decimal" value="${nlnum(v)}" aria-label="Hoeveelheid"><b>${esc(unitTxt())}</b></span><button id="eplus" aria-label="Meer">+</button></div>
  <div class="seg qchips" id="eqc">${chips.map(([f,l])=>`<button data-f="${f}">${l}</button>`).join('')}</div>
  <p class="sub" id="eamt" style="margin:-2px 0 10px;font-size:13px"></p>
  <label>Calorieën</label><input type="number" id="ek" inputmode="numeric" value="${e.kcal}">
  <label>Tijd</label><input type="time" id="et" value="${hm(e.t)}">
  <label>Hoort bij</label><div class="seg four" id="emo">${MOMENTS.map(([k,l])=>`<button data-m="${k}" class="${momentOf(e)===k?'sel':''}">${l}</button>`).join('')}</div>
  <button class="btn" id="eok">Opslaan</button><button class="btn del" id="edel">Verwijderen</button>`);
  const show=()=>{const m=macOf(kcal);$('eamt').textContent=amtOf()+(m?' · E '+Math.round(m.p)+' g · K '+Math.round(m.c)+' g · V '+Math.round(m.f)+' g':'');
    [...$('eqc').children].forEach(b=>b.classList.toggle('sel',Math.abs(+b.dataset.f*q0.v-v)<1e-9))};
  const setV=(n,fromInput)=>{n=Math.round(n*100)/100;if(!(n>0))return;v=n;kcal=Math.round(k0*v/q0.v);manual=false;$('ek').value=kcal;if(!fromInput)$('eq').value=nlnum(v);show()};
  $('eplus').onclick=()=>{const s=qtyStep({k:q0.k,v});setV(Math.floor(v/s+1e-9)*s+s)};
  $('emin').onclick=()=>{const s=qtyStep({k:q0.k,v:v-1e-9});const n=Math.ceil(v/s-1e-9)*s-s;if(n>0)setV(n)};
  $('eq').oninput=()=>setV(parseFloat($('eq').value.replace(',','.')),true);
  $('eq').onblur=()=>{$('eq').value=nlnum(v)};
  $('eqc').onclick=ev=>{const b=ev.target.closest('button');if(b)setV(+b.dataset.f*q0.v)};
  $('ek').oninput=()=>{const k=parseInt($('ek').value);if(k>=0){kcal=k;manual=true;show()}};
  show();
  let mo=null;
  $('emo').onclick=ev=>{const b=ev.target.closest('button');if(!b)return;mo=b.dataset.m;[...$('emo').children].forEach(x=>x.classList.toggle('sel',x===b))};
  $('eok').onclick=()=>{
    if(v!==q0.v){e.amt=amtOf();if(q0.k==='c')e.count=v;if(q0.k==='f'){e.fx=v;e.bamt=bamt}}
    if(kcal!==k0){e.kcal=kcal;if(m0)e.m=macOf(kcal)}
    const nn=$('en').value.trim();if(nn)e.name=nn;setTime(e,$('et').value);if(mo)e.mo=mo;save('cal.entries',entries);render();closeSheet();backToLog()};
  $('edel').onclick=()=>{entries=entries.filter(x=>x!==e);save('cal.entries',entries);render();closeSheet();backToLog();toast(e.name.charAt(0).toUpperCase()+e.name.slice(1)+' verwijderd.',()=>{entries.push(e);save('cal.entries',entries);render()})};
}
let sheetT=0;
function openSheet(h){clearTimeout(sheetT);$('sheet').innerHTML='<div class="grab"></div><button class="xbtn" id="sx" aria-label="Sluiten">'+ic('x')+'</button>'+h;$('sheetbg').classList.remove('out');$('sheetbg').classList.add('show');$('sheet').scrollTop=0;$('sx').onclick=()=>{closeSheet();pending=null}}
function closeSheet(){const bg=$('sheetbg');if(!bg.classList.contains('show')||bg.classList.contains('out'))return;bg.classList.add('out');clearTimeout(sheetT);sheetT=setTimeout(()=>bg.classList.remove('show','out'),200)}
// een vel sluit je ook door het bovenaan omlaag te vegen
(()=>{const sh=$('sheet');let y0=null,dy=0;
  sh.addEventListener('touchstart',e=>{if(sh.scrollTop>0||e.target.closest('input,textarea,select,.step,.rstep,.seg'))return;y0=e.touches[0].clientY;dy=0},{passive:true});
  sh.addEventListener('touchmove',e=>{if(y0==null)return;dy=e.touches[0].clientY-y0;if(dy>0&&sh.scrollTop<=0){sh.style.transition='none';sh.style.transform='translateY('+dy+'px)'}else if(dy<0){y0=null;sh.style.transform=''}},{passive:true});
  sh.addEventListener('touchend',()=>{if(y0==null)return;y0=null;sh.style.transition='';sh.style.transform='';if(dy>110){closeSheet();pending=null}});
})();
$('sheetbg').onclick=e=>{if(e.target===$('sheetbg')){closeSheet();if(pending){pending=null}}};

document.addEventListener('keydown',e=>{if(e.key==='Escape'){closeSheet();pending=null;if($('scan').classList.contains('show'))scanStop()}});
// ---------- toast ----------
let tt;
// melding onderin; alleen met undo erbij staat er een knop Ongedaan
// toast(tekst, actie, knoptekst): de knop verschijnt alleen als er een actie is; standaard is dat Ongedaan
// Ongedaan staat 1 seconde in beeld; een andere knop (zoals Prijs) 9 seconden, een gewone melding 4,5
function toast(msg,undo,label){ $('toasttxt').textContent=msg; undoFn=undo||null; $('undo').hidden=!undoFn; $('undo').textContent=label||'Ongedaan'; $('toast').classList.add('show'); clearTimeout(tt); tt=setTimeout(()=>{$('toast').classList.remove('show');undoFn=null},!undoFn?4500:label?9000:1000); }
$('undo').onclick=()=>{const f=undoFn;undoFn=null;$('toast').classList.remove('show');if(f)f()};

// ---------- render ----------
const hm=t=>new Date(t).toLocaleTimeString('nl-NL',{hour:'2-digit',minute:'2-digit'});
function setTime(o,v){ if(!/^\d\d:\d\d$/.test(v)) return; const d=new Date(o.t); const [H,M]=v.split(':'); d.setHours(+H,+M,0,0); o.t=d.getTime(); }
const CATI={brood:'🍞',graan:'🌾',aardappel:'🥔',groente:'🥦',fruit:'🍎',peulvrucht:'🫘',eiwit:'🥚',vis:'🐟',vlees:'🥩',zuivel:'🥛',vet:'🧈',noten:'🥜',zoet:'🍫',snack:'🍿',fastfood:'🍔',saus:'🥫',maaltijd:'🍝',water:'💧',koffie:'☕',frisdrank:'🥤',sap:'🧃',alcohol:'🍺',light:'🥤',sport:'⚡',eigen:'🍽️'};
// macro's van de dag in de kop, zodat je in één blik ziet wat je binnen hebt
function renderMacroRow(list){
  const M=list.filter(e=>e.m), el=$('macrorow');
  if(!M.length){el.innerHTML='';return}
  const s=k=>Math.round(M.reduce((a,e)=>a+e.m[k],0)), kk={p:s('p')*4,c:s('c')*4,f:s('f')*9}, kt=Math.max(1,kk.p+kk.c+kk.f);
  // het streepje toont welk deel van je calorieën uit eiwit, koolhydraten of vet komt
  el.innerHTML=[['p','Eiwit'],['c','Koolhydraten'],['f','Vet']].map(([k,l])=>`<div><b>${s(k)} g</b><span>${l}</span><i title="${Math.round(kk[k]/kt*100)}% van je calorieën"><em style="width:${Math.round(kk[k]/kt*100)}%"></em></i></div>`).join('');
}
// de ring: hoeveel je nog kunt eten tot je dagdoel, of tot je verbruik als je geen doel hebt ingesteld
function dayGoal(){ const bo=burnOf(dkey(day)); if(prof.goal) return {g:prof.goal,lab:'Doel',bo}; if(bo) return {g:bo.total,lab:'Verbruik',bo}; return null }
function renderRing(total){
  const G=dayGoal(), C=2*Math.PI*52, el=$('ringprg'), nl=n=>Math.round(n).toLocaleString('nl-NL');
  el.style.strokeDasharray=C; el.style.strokeDashoffset=C*(1-(G?Math.min(1,total/G.g):0));
  el.classList.toggle('over',!!G&&total>G.g);
  $('hgoal').hidden=$('hsport').hidden=!G;
  if(!G){$('ringn').textContent=nl(total);$('ringl').textContent='kcal gegeten';return}
  const left=G.g-total;
  $('ringn').textContent=nl(Math.abs(left));
  $('ringl').textContent=left>=0?(prof.goal?'kcal te gaan':'kcal tot je verbruik'):(prof.goal?'kcal boven je doel':'kcal boven je verbruik');
  $('goallab').textContent=G.lab; $('goaln').textContent=nl(G.g);
  $('sportn').textContent=G.bo?nl(G.bo.sport+G.bo.st):'0';
}
// secties onder het dagverloop kunnen in- en uitklappen; de keuze blijft bewaard
let fold=load('cal.fold',{analysis:true});
function applyFold(){['balance','sport','analysis'].forEach(id=>$(id).classList.toggle('closed',!!fold[id]))}
['balance','sport','analysis'].forEach(id=>$(id).addEventListener('click',e=>{if(!e.target.closest('h2'))return;fold[id]=!fold[id];save('cal.fold',fold);applyFold()}));
let logRows=[], logReturn=false;
// het rode getal op de tab Boodschappen: hoeveel je nog moet halen
function renderCounts(){
  const n=typeof shop!=='undefined'?shop.filter(i=>!i.done).length:0, b=$('shopbadge');
  b.hidden=!n; b.textContent=n>99?'99+':n;
  if(document.body.dataset.tab==='home'&&typeof renderHome==='function') renderHome(); // beginscherm actueel houden
}
function render(){
  typeChips(); moRow(); renderCounts();
  const k=dkey(day), today=dkey(new Date()), list=entries.filter(e=>e.d===k).sort((a,b)=>a.t-b.t);
  const ws=workouts.filter(w=>w.d===k), plan=plans[k];
  const total=list.reduce((a,e)=>a+e.kcal,0);
  const diff=Math.round((new Date(today)-new Date(k))/864e5);
  $('dayname').textContent=diff===0?'Vandaag':diff===1?'Gisteren':day.toLocaleDateString('nl-NL',{weekday:'long'});
  $('daydate').textContent=day.toLocaleDateString('nl-NL',diff<=1?{weekday:'long',day:'numeric',month:'long'}:{day:'numeric',month:'long'});
  if(document.body.dataset.tab==='today')$('toptitle').textContent=$('dayname').textContent;
  $('next').disabled=diff<=0;
  $('total').textContent=total.toLocaleString('nl-NL');
  renderRest(total,ws); renderRing(total);
  renderPlanner(diff===0,plan,ws);
  const rows=[...list.map(e=>({t:e.t,h:entryRow(e)})),
    ...ws.map(w=>({t:w.t,h:`<div class="row tl" data-k="w" data-id="${w.id}">${tcell(w.t)}<span class="ico w">${SPORTS[w.type].icon}</span><div class="t"><b>${SPORTS[w.type].label}</b><span>${w.min} min · ${esc(w.x||LVL[w.lvl])}</span></div><div class="k w">−${w.kcal} <small>kcal</small></div></div>`})),
    ...(plan&&plan.type&&!ws.length?[{t:atTime(...plan.time.split(':').map(Number)),h:`<div class="row tl plan" data-k="p"><time>${plan.time}</time><span class="ico p">${SPORTS[plan.type].icon}</span><div class="t"><b>${SPORTS[plan.type].label} gepland</b><span>${plan.min} min</span></div></div>`}]:[])]
    .sort((a,b)=>a.t-b.t);
  logRows=rows;
  const by={}; list.forEach(e=>{const m=momentOf(e);(by[m]=by[m]||[]).push(e)});
  $('list').innerHTML=`<h2 class="hrow">Maaltijden${rows.length?`<button class="linkbtn" id="logopen">Dagverloop${ic('chevR')}</button>`:''}</h2>
  <div class="card mlist">${MOMENTS.map(([k,l,icn,c])=>{const es=by[k]||[], kc=es.reduce((a,e)=>a+e.kcal,0);
    return `<div class="mom${es.length?'':' none'}" data-mo="${k}"><span class="moi" style="--c:${c}">${ic(icn)}</span><div class="t"><b>${l}</b><span>${es.length?esc(es.map(e=>e.name).join(', ')):'Nog niets'}</span></div>${es.length?`<span class="k">${kc.toLocaleString('nl-NL')} <small>kcal</small></span>`:''}<button class="madd" data-add="${k}" aria-label="Voeg toe aan ${l.toLowerCase()}">${ic('plus')}</button></div>`}).join('')}</div>
  ${list.length?'':'<p class="note">Tik op + bij een maaltijd en typ of zeg wat je at, bijvoorbeeld “een bruine boterham met kaas en een glas melk”.</p>'}`;
  renderBalance(total,ws,diff===0);
  renderSport(ws,diff===0);
  $('analysis').innerHTML=list.length?analyse(list,total):'';
  renderMacroRow(list); applyFold();
  if(document.body.dataset.tab==='me'&&typeof renderMe==='function') renderMe(); // gegevens op Ik actueel houden
}
// de tijd in het dagverloop: tik erop om hem te verzetten (het tijdwiel van de iPhone opent)
const tcell=t=>`<label class="tedit"><time>${hm(t)}</time><input type="time" value="${hm(t)}" aria-label="Tijd aanpassen"></label>`;
const entryRow=e=>`<div class="row tl" data-k="e" data-id="${e.id}">${tcell(e.t)}${e.img?`<img class="th" src="${e.img}">`:`<span class="ico ${e.sc}">${CATI[e.cat]||'🍽️'}</span>`}<div class="t"><b>${esc(e.name)}</b><span>${esc(e.amt)}</span></div><div class="k">${e.kcal} <small>kcal</small></div></div>`;
$('list').onclick=e=>{
  if(e.target.closest('#logopen')) return logSheet();
  const a=e.target.closest('[data-add]'); if(a) return setMoment(a.dataset.add);
  const m=e.target.closest('.mom'); if(!m) return;
  if(m.classList.contains('none')) setMoment(m.dataset.mo); else momentSheet(m.dataset.mo);
};
// één moment bekijken: de regels, aanpassen door erop te tikken, en iets toevoegen
function momentSheet(k){
  const m=MOMENTS.find(x=>x[0]===k), es=entries.filter(e=>e.d===dkey(day)&&momentOf(e)===k).sort((a,b)=>a.t-b.t), kc=es.reduce((a,e)=>a+e.kcal,0);
  logReturn=false;
  openSheet(`<h3 style="text-transform:none">${m[1]}</h3><p>${es.length?kc.toLocaleString('nl-NL')+' kcal · '+es.length+' '+(es.length===1?'regel':'regels')+'. Tik op een tijd om die te verzetten, of op een regel om de hoeveelheid aan te passen.':'Nog niets genoteerd.'}</p>
  <div id="logrows">${es.map(entryRow).join('')}</div><button class="btn sec2" id="moadd" style="margin-top:14px">${ic('plus')}Iets toevoegen</button>`);
  timeEdits(()=>momentSheet(k));
  $('logrows').onclick=e=>{if(e.target.closest('.tedit'))return;const r=e.target.closest('.row');if(!r)return;logReturn=()=>momentSheet(k);edit(+r.dataset.id)};
  $('moadd').onclick=()=>{closeSheet();setMoment(k)};
}
function logSheet(){
  logReturn=false;
  openSheet(`<h3 style="text-transform:none">Dagverloop</h3><p>${esc($('dayname').textContent)} · ${esc($('daydate').textContent)}. Tik op een tijd om die te verzetten, of op een regel om de hoeveelheid aan te passen.</p><div id="logrows">${logRows.map(r=>r.h).join('')}</div>`);
  timeEdits(logSheet);
  $('logrows').onclick=e=>{if(e.target.closest('.tedit'))return;const r=e.target.closest('.row');if(!r)return;logReturn=true;
    if(r.dataset.k==='e')edit(+r.dataset.id);else if(r.dataset.k==='w')workoutSheet(workouts.find(w=>w.id===+r.dataset.id));else if(r.dataset.k==='p')planSheet()};
}
// tijd verzetten vanuit de lijst: opslaan, alles opnieuw tellen en de lijst op de nieuwe volgorde zetten
function timeEdits(again){
  $('logrows').querySelectorAll('.tedit input').forEach(inp=>{
    const r=inp.closest('.row'), o=r.dataset.k==='e'?entries.find(x=>x.id===+r.dataset.id):workouts.find(x=>x.id===+r.dataset.id);
    if(!o) return;
    const commit=()=>{if(!/^\d\d:\d\d$/.test(inp.value)||inp.value===hm(o.t))return;const m0=r.dataset.k==='e'&&momentOf(o);setTime(o,inp.value);
      if(r.dataset.k==='e')save('cal.entries',entries);else save('cal.workouts',workouts);render();again();
      const n=$('logrows').querySelector(`.row[data-k="${r.dataset.k}"][data-id="${o.id}"]`);if(n){n.classList.add('moved');n.scrollIntoView({block:'nearest'})}
      if(m0&&momentOf(o)!==m0)toast('Nu bij '+MOMENTS.find(x=>x[0]===momentOf(o))[1].toLowerCase()+'.')};
    inp.addEventListener('input',()=>{if(/^\d\d:\d\d$/.test(inp.value))inp.previousElementSibling.textContent=inp.value});
    // op de iPhone pas opslaan als het tijdwiel dicht is, anders verspringt de lijst tijdens het draaien
    inp.addEventListener('change',()=>{if(document.activeElement!==inp)commit()});
    inp.addEventListener('blur',commit);
  });
}
function backToLog(){if(logReturn){const f=typeof logReturn==='function'?logReturn:logSheet;logReturn=false;setTimeout(f,250)}}

function analyse(list,total){
  const sum=f=>list.filter(f).reduce((a,e)=>a+e.kcal,0), cnt=f=>list.filter(f).length;
  const kg=sum(e=>e.sc==='g'),km=sum(e=>e.sc==='m'),ks=sum(e=>e.sc==='s');
  const t=Math.max(total,1), pg=kg/t*100, pm=km/t*100, ps=ks/t*100;
  const veg=cnt(e=>e.cat==='groente'), fruit=cnt(e=>e.cat==='fruit');
  const sweetDrink=sum(e=>e.cat==='frisdrank'||e.cat==='sap');
  const alc=cnt(e=>e.cat==='alcohol'), alcK=sum(e=>e.cat==='alcohol');
  const water=cnt(e=>e.cat==='water'), koffie=cnt(e=>e.cat==='koffie');
  const eiwit=cnt(e=>['eiwit','vis','peulvrucht'].includes(e.cat));
  const junk=sum(e=>['fastfood','snack','zoet'].includes(e.cat));
  const tips=[];
  if(ps>=40) tips.push(['⚠️',`${Math.round(ps)}% van je calorieën komt uit minder goede keuzes.`]);
  else if(pg>=50) tips.push(['✅',`Mooi: ${Math.round(pg)}% van je calorieën komt uit goede keuzes.`]);
  veg?tips.push(['✅','Groente gehad. Top.']):tips.push(['💡','Nog geen groente vandaag.']);
  fruit?tips.push(['✅','Fruit gehad.']):tips.push(['💡','Nog geen fruit vandaag.']);
  if(sweetDrink>=100) tips.push(['⚠️',`${sweetDrink} kcal uit suikerhoudende drank, ongeveer ${Math.round(sweetDrink/16)} suikerklontjes. Water of een light variant scheelt veel.`]);
  if(alc) tips.push(['⚠️',`${alc} ${alc===1?'alcoholische drank':'alcoholische drankjes'} (${alcK} kcal). Alcohol geeft calorieën zonder voedingswaarde.`]);
  if(junk>0&&junk/t>.35) tips.push(['⚠️',`Veel snacks, zoet of fastfood: ${Math.round(junk/t*100)}% van je dag.`]);
  if(eiwit) tips.push(['✅','Eiwitbron gehad (ei, vis, vlees, zuivel of peulvruchten).']);
  else tips.push(['💡','Nog geen duidelijke eiwitbron.']);
  if(water>=4) tips.push(['💧',`${water} glazen water of thee. Goed bezig.`]);
  else tips.push(['💧',`${water} ${water===1?'glas':'glazen'} water of thee tot nu toe.`+(koffie?` Plus ${koffie}× koffie.`:'')]);
  const M=list.filter(e=>e.m), mp=M.reduce((a,e)=>a+e.m.p,0), mc=M.reduce((a,e)=>a+e.m.c,0), mf=M.reduce((a,e)=>a+e.m.f,0);
  const mk=mp*4+mc*4+mf*9, unk=list.length-M.length;
  if(M.length&&mp>0){const w=prof.w||DEFW; tips.push(['💪',`Eiwit ${Math.round(mp)} g, dat is ${(mp/w).toFixed(1).replace('.',',')} g per kg lichaamsgewicht. Veel sporters mikken op ongeveer 1,2 tot 2 g per kg per dag (algemene richtlijn).`])}
  const macroHtml=M.length&&mk>0?`<div class="bar" style="margin-top:16px"><i style="width:${mp*4/mk*100}%;background:#5e5ce6"></i><i style="width:${mc*4/mk*100}%;background:#ffd60a"></i><i style="width:${mf*9/mk*100}%;background:#ff6482"></i></div>
    <div class="leg"><span style="--c:#5e5ce6">Eiwit <b>${Math.round(mp)} g</b></span><span style="--c:#ffd60a">Koolhydraten <b>${Math.round(mc)} g</b></span><span style="--c:#ff6482">Vet <b>${Math.round(mf)} g</b></span></div>
    <p class="note" style="margin:8px 0 0;text-align:left">Macro's zijn schattingen op basis van gemiddelde waarden per product${unk?`, ${unk} ${unk===1?'regel telt':'regels tellen'} niet mee`:''}. Bij gescande producten komen ze van het etiket (Open Food Facts).</p>`:'';
  return `<h2>Analyse van deze dag</h2><div class="card pad">
    <div class="bar"><i style="width:${pg}%;background:var(--g)"></i><i style="width:${pm}%;background:var(--m)"></i><i style="width:${ps}%;background:var(--s)"></i></div>
    <div class="leg"><span style="--c:var(--g)">Goed <b>${Math.round(pg)}%</b></span><span style="--c:var(--m)">Met mate <b>${Math.round(pm)}%</b></span><span style="--c:var(--s)">Minder goed <b>${Math.round(ps)}%</b></span></div>
    ${macroHtml}
    <div class="tips">${tips.map(([i,x])=>`<div class="tip"><em>${i}</em><div>${x}</div></div>`).join('')}</div></div>`;
}

// ---------- streepjescode ----------
let codes=load('cal.codes',{}), zxReader=null;
async function zx(){ if(!window.ZXing) await loadScript('lib/zxing.min.js'); return window.ZXing; }
function scanStop(){ try{ zxReader&&zxReader.reset() }catch(e){} $('scan').classList.remove('show'); }
async function scanStart(){
  $('scan').classList.add('show'); $('scanmsg').textContent='Camera starten…';
  try{
    const Z=await zx(); const h=new Map(); h.set(Z.DecodeHintType.POSSIBLE_FORMATS,[Z.BarcodeFormat.EAN_13,Z.BarcodeFormat.EAN_8,Z.BarcodeFormat.UPC_A,Z.BarcodeFormat.UPC_E,Z.BarcodeFormat.QR_CODE,Z.BarcodeFormat.DATA_MATRIX]);
    zxReader=new Z.BrowserMultiFormatReader(h);
    await zxReader.decodeFromConstraints({video:{facingMode:{ideal:'environment'}}},'scanvideo',(res)=>{ if(res){ const c=res.getText(); scanStop(); handleScan(c); } });
    $('scanmsg').textContent='Houd de streepjescode in het kader';
  }catch(e){ console.error(e); $('scanmsg').textContent='Geen toegang tot de camera. Kies een foto of typ de cijfers.'; }
}
$('addbtn').onclick=addSheet; $('motag').onclick=()=>setMoment(null); $('scanx').onclick=()=>{window.recipeScan=null;scanStop()};
$('scango').onclick=()=>{const c=$('scancode').value.replace(/\D/g,'');if(c.length>=8){scanStop();handleScan(c)}};
$('scanpic').onclick=()=>$('scanfile').click();
$('scanfile').onchange=async()=>{
  const f=$('scanfile').files[0]; if(!f) return; $('scanmsg').textContent='Foto lezen…';
  try{ const Z=await zx(); const r=new Z.BrowserMultiFormatReader(); const url=URL.createObjectURL(f); const res=await r.decodeFromImageUrl(url); scanStop(); handleScan(res.getText()); }
  catch(e){ $('scanmsg').textContent='Geen streepjescode gevonden op de foto. Probeer scherper of typ de cijfers.'; }
  $('scanfile').value='';
};
// QR/streepjescode: haal er een productnummer uit, anders melden wat erin staat
function handleScan(text){
  text=(text||'').trim();
  let code=null;
  if(/^\d{8,14}$/.test(text)) code=text;
  else{
    const m=text.match(/\/01\/(\d{14})/)||text.match(/[?&](?:gtin|ean|barcode|upc|code)=(\d{8,14})/i)||text.match(/\b(\d{13})\b/);
    if(m) code=m[1];
  }
  if(code){ if(code.length===14&&code[0]==='0') code=code.slice(1); lookup(code); return; }
  if(window.recipeScan){const cb=window.recipeScan;window.recipeScan=null;toast('Deze code bevat geen productnummer. Vul de waarden zelf in.');cb(null,null);return}
  const isUrl=/^https?:\/\//i.test(text);
  openSheet(`<h3>QR-code gelezen</h3><p>${isUrl?'Deze code bevat een webadres, maar geen productnummer. Ik kan die pagina niet vanuit de app openen om er calorieën uit te halen.':'Deze code bevat geen productnummer dat ik herken.'}</p>
  <p style="word-break:break-all;color:var(--tx);font-size:13px">${esc(text.slice(0,200))}</p>
  <button class="btn" id="qmanual">Zelf invullen</button>${isUrl?'<button class="btn del" id="qopen" style="color:var(--ac2)">Pagina openen in Safari</button>':''}`);
  $('qmanual').onclick=()=>{closeSheet();barcodeSheet('qr'+Date.now(),{name:'',kcal100:null,serving:null,sc:'m',missing:true,noRemember:true})};
  if(isUrl)$('qopen').onclick=()=>window.open(text,'_blank','noopener');
}
function prodFrom(q){
  const n=q.nutriments||{}, k=n['energy-kcal_100g']??(n['energy_100g']?n['energy_100g']/4.184:null), g=q.nutriscore_grade;
  return {name:[(q.brands||'').split(',')[0],q.product_name].filter(Boolean).join(' ')||'Product '+(q.code||''),kcal100:k!=null?Math.round(k):null,serving:parseFloat(q.serving_quantity)||null,sc:g?(g<='b'?'g':g==='c'?'m':'s'):'m',code:q.code,p100:n.proteins_100g??null,c100:n.carbohydrates_100g??null,f100:n.fat_100g??null};
}
async function lookup(code){
  let p=codes[code];
  if(!p){
    toast('Product opzoeken…');
    try{
      const r=await fetch('https://world.openfoodfacts.org/api/v2/product/'+code+'.json?fields=product_name,brands,nutriments,serving_quantity,nutriscore_grade');
      const j=await r.json();
      if(j.status===1&&j.product){p=prodFrom(j.product)}
    }catch(e){ console.error(e) }
  }
  if(window.recipeScan){const cb=window.recipeScan;window.recipeScan=null;cb(code,p||null);return}
  barcodeSheet(code,p||{name:'',kcal100:null,serving:null,sc:'m',missing:true});
}
function searchSheet(q0){
  openSheet(`<h3>Ander product zoeken</h3><p>Zoek op naam in Open Food Facts en kies het juiste product.</p>
  <input type="text" id="sq" value="${esc(q0||'')}" placeholder="bijv. halfvolle melk campina" style="width:100%;height:52px;border:0;border-radius:14px;background:var(--in);color:var(--tx);font-size:18px;padding:0 16px;margin-bottom:10px">
  <button class="btn" id="sgo">Zoeken</button><div id="sres"></div>`);
  const go=async()=>{
    const q=$('sq').value.trim(); if(!q)return; $('sres').innerHTML='<p class="sub" style="margin-top:12px">Zoeken…</p>';
    try{
      const r=await fetch('https://world.openfoodfacts.org/cgi/search.pl?search_simple=1&action=process&json=1&page_size=8&cc=nl&lc=nl&fields=code,product_name,brands,nutriments,serving_quantity,nutriscore_grade&search_terms='+encodeURIComponent(q));
      const j=await r.json(); const list=(j.products||[]).map(prodFrom).filter(x=>x.kcal100!=null&&x.name);
      if(!list.length){$('sres').innerHTML='<p class="sub" style="margin-top:12px">Niets gevonden. Probeer andere woorden, of vul het zelf in.</p>';return}
      $('sres').innerHTML='<div style="margin-top:12px">'+list.map((x,i)=>`<div class="mrow" data-i="${i}" style="cursor:pointer"><div class="h"><span>${esc(x.name)}</span><span>${x.kcal100} kcal</span></div><span class="sub" style="margin:0">per 100 g of ml</span></div>`).join('')+'</div>';
      $('sres').onclick=e=>{const r=e.target.closest('.mrow');if(r)barcodeSheet(list[+r.dataset.i].code||('zoek'+Date.now()),list[+r.dataset.i])};
    }catch(e){$('sres').innerHTML='<p class="sub" style="margin-top:12px">Zoeken lukt nu niet. Controleer je internet of vul het zelf in.</p>'}
  };
  $('sgo').onclick=go;
}
function barcodeSheet(code,p){
  let sc=p.sc; const known=p.kcal100!=null;
  openSheet(`<h3>${esc(p.name||'Onbekend product')}</h3><p>${known?'Per 100 gram of ml: '+p.kcal100+' kcal. Bron: Open Food Facts.':(p.missing?'Dit product staat niet in de database. Vul het zelf in, dan onthoud ik het.':'Calorieën ontbreken. Vul ze zelf in.')}</p>
  ${p.name?'':'<label>Naam</label><input type="text" id="bn" style="width:100%;height:52px;border:0;border-radius:14px;background:var(--in);color:var(--tx);font-size:18px;padding:0 16px;margin-bottom:12px">'}
  ${known?'':'<label>Calorieën per 100 gram of ml</label><input type="number" id="bk" inputmode="numeric">'}
  <label>Hoeveel heb je gehad? (gram of ml)</label><input type="number" id="bg" inputmode="numeric" value="${p.serving||100}">
  <p id="bres" style="font-size:20px;font-weight:600;color:var(--tx);margin:-2px 0 12px"></p>
  <div class="seg" id="bsc"><button data-s="g" class="${sc==='g'?'sel':''}">Goed</button><button data-s="m" class="${sc==='m'?'sel':''}">Met mate</button><button data-s="s" class="${sc==='s'?'sel':''}">Minder goed</button></div>
  <button class="btn" id="bok">Toevoegen</button>
  <div class="pbtn"><button id="brescan">Scan opnieuw</button><button id="bsearch">Ander product zoeken</button></div>`);
  $('brescan').onclick=()=>{closeSheet();scanStart()};
  $('bsearch').onclick=()=>searchSheet(p.name);
  const k100=()=>known?p.kcal100:(parseFloat($('bk').value)||0);
  const upd=()=>{$('bres').textContent=Math.round(k100()*(parseFloat($('bg').value)||0)/100)+' kcal'};
  $('bg').oninput=upd; if(!known)$('bk').oninput=upd; upd();
  $('bsc').onclick=e=>{const b=e.target.closest('button');if(!b)return;sc=b.dataset.s;[...$('bsc').children].forEach(x=>x.classList.toggle('sel',x===b))};
  $('bok').onclick=()=>{
    const name=p.name||($('bn')?$('bn').value.trim():'')||'Product '+code, k=k100(), g=parseFloat($('bg').value)||0; if(!k||!g) return;
    if(!p.noRemember){codes[code]={name,kcal100:k,serving:g,sc,p100:p.p100,c100:p.c100,f100:p.f100}; save('cal.codes',codes);}
    addItems([{name,kcal:Math.round(k*g/100),sc,cat:'eigen',amt:g+' g',m:(p.p100!=null&&p.c100!=null&&p.f100!=null)?{p:+(p.p100*g/100).toFixed(1),c:+(p.c100*g/100).toFixed(1),f:+(p.f100*g/100).toFixed(1)}:null}]); closeSheet();
  };
}
// ---------- uit Producten: wat je kocht (kassabon) of scande (supermarkt-scan) ----------
// keuzelijst met zoeken; daarna hoeveelheid kiezen zoals bij Aanpassen, kcal en macro's rekenen mee
const prodCat=()=>window.bon&&bon.catalog?bon.catalog():[];
const prodRank=(n,q)=>{n=norm(n);return !q?0:n.startsWith(q)?0:n.split(' ').some(w=>w.startsWith(q))?1:n.includes(q)?2:9};
function prodScore(v){ if(!v)return 'm'; if((v.sug>=15)||(v.sat>=5)||(v.kcal>=450&&!(v.prot>=20)))return 's'; if((v.fib>=3||v.prot>=10)&&v.kcal<300&&!(v.sug>=10))return 'g'; return 'm' }
function productsSheet(q0){
  openSheet(`<h3 style="text-transform:none">Producten</h3><p>Wat je kocht of scande. Kies een product en zeg hoeveel.</p>
  <div class="psearch">${ic('search')}<input type="text" id="pq" value="${esc(q0||'')}" placeholder="Zoek in je producten" autocomplete="off" autocapitalize="off"></div>
  <div id="pres"></div>`);
  let list=[];
  const draw=()=>{
    const q=norm($('pq').value), all=prodCat();
    list=all.filter(p=>prodRank(p.n,q)<9).sort((a,b)=>prodRank(a.n,q)-prodRank(b.n,q)||(!!b.x-!!a.x));
    $('pres').innerHTML=!all.length?`<div class="pempty"><b>Nog geen producten</b><p class="sub">Scan een kassabon, of voeg in de Scanner een product toe aan Producten. Dan kun je het hier kiezen.</p></div>`
      :!list.length?`<p class="sub" style="margin-top:12px">Niets gevonden in je producten. Typ het in de balk onderin, dan zoek ik het in de ingebouwde lijst.</p>`
      :list.slice(0,60).map((p,i)=>`<div class="mealrow prow" data-i="${i}"><div class="t"><b>${esc(p.n)}</b><span>${p.bought?p.bought+'× gekocht'+(p.s?' · '+esc(p.s):''):'Gescand'}</span></div><span class="k">${p.x&&p.x.v.kcal!=null?(p.x.est?'± ':'')+Math.round(p.x.v.kcal)+' <small>kcal/100</small>':'<small>kcal onbekend</small>'}</span></div>`).join('');
  };
  $('pq').oninput=draw; draw();
  $('pres').onclick=ev=>{const r=ev.target.closest('.prow');if(r)prodSheet(list[+r.dataset.i],()=>productsSheet($('pq')?$('pq').value:''))};
}
function prodSheet(p,back){
  const x=p.x, known=!!(x&&x.v&&x.v.kcal!=null), u=p.liq?'ml':'g';
  const base=Math.round(lastAmt[p.n]||(x&&x.serving)||100), chips=[[.5,'½'],[1,'1×'],[1.5,'1½'],[2,'2×']];
  let v=base, sc=prodScore(known?x.v:null);
  openSheet(`<h3 style="text-transform:none">${esc(p.n)}</h3>
  <p>${known?(x.est?'± ':'')+Math.round(x.v.kcal)+' kcal per 100 '+u+'. '+esc(x.src)+'.':'De calorieën van dit product ken ik nog niet. Vul ze in van het etiket, dan bewaar ik ze bij Producten.'}</p>
  ${known?'':`<label>Calorieën per 100 ${u}</label><input type="number" id="pk100" inputmode="decimal">`}
  <label>Hoeveel heb je gehad?</label>
  <div class="step qstep"><button id="pmin" aria-label="Minder">−</button><span class="qv"><input type="text" id="pqv" inputmode="decimal" value="${v}" aria-label="Hoeveelheid"><b>${u}</b></span><button id="pplus" aria-label="Meer">+</button></div>
  <div class="seg qchips" id="pqc">${chips.map(([f,l])=>`<button data-f="${f}">${l}</button>`).join('')}</div>
  <p class="sub" style="margin:-2px 0 4px;font-size:13px">${x&&x.serving?'1× = een portie van '+Math.round(x.serving)+' '+u:lastAmt[p.n]?'1× = wat je de vorige keer had':'1× = 100 '+u}</p>
  <p class="big" id="pres2" style="margin:10px 0 2px"></p><p class="sub" id="pmac" style="margin:0 0 12px;font-size:13px"></p>
  <div class="seg" id="psc"><button data-s="g">Goed</button><button data-s="m">Met mate</button><button data-s="s">Minder goed</button></div>
  <button class="btn" id="pok">Toevoegen</button>${back?'<button class="btn del" id="pback" style="color:var(--ac2)">Ander product</button>':''}`);
  const k100=()=>known?x.v.kcal:(parseFloat(String($('pk100').value).replace(',','.'))||0);
  const mac=()=>{const w=known?x.v:null;return w&&w.prot!=null&&w.carb!=null&&w.fat!=null?{p:+(w.prot*v/100).toFixed(1),c:+(w.carb*v/100).toFixed(1),f:+(w.fat*v/100).toFixed(1)}:null};
  const show=()=>{$('pres2').textContent=Math.round(k100()*v/100)+' kcal';const m=mac();$('pmac').textContent=m?'E '+Math.round(m.p)+' g · K '+Math.round(m.c)+' g · V '+Math.round(m.f)+' g':'';
    [...$('pqc').children].forEach(b=>b.classList.toggle('sel',Math.abs(+b.dataset.f*base-v)<1e-9));[...$('psc').children].forEach(b=>b.classList.toggle('sel',b.dataset.s===sc))};
  const setV=(n,fromInput)=>{n=Math.round(n);if(!(n>0))return;v=n;if(!fromInput)$('pqv').value=v;show()};
  $('pplus').onclick=()=>{const s=qtyStep({k:'g',v});setV(Math.floor(v/s+1e-9)*s+s)};
  $('pmin').onclick=()=>{const s=qtyStep({k:'g',v:v-1e-9});const n=Math.ceil(v/s-1e-9)*s-s;if(n>0)setV(n)};
  $('pqv').oninput=()=>setV(parseFloat($('pqv').value.replace(',','.')),true);
  $('pqv').onblur=()=>{$('pqv').value=v};
  $('pqc').onclick=ev=>{const b=ev.target.closest('button');if(b)setV(+b.dataset.f*base)};
  $('psc').onclick=ev=>{const b=ev.target.closest('button');if(b){sc=b.dataset.s;show()}};
  if(!known)$('pk100').oninput=show;
  if(back)$('pback').onclick=back;
  show();
  $('pok').onclick=()=>{
    const k=k100(); if(!k){toast('Vul de calorieën per 100 '+u+' in.');return}
    if(!known&&window.bon)bon.nutAdd(p.n,{v:{kcal:k},own:true});
    lastAmt[p.n]=v; save('cal.last',lastAmt);
    closeSheet(); addItems([{name:p.n,kcal:Math.round(k*v/100),sc,cat:'eigen',amt:v+' '+u,liq:p.liq,m:mac()}]);
  };
}
// ---------- foto + omschrijving ----------
async function thumb(file){
  const bmp=await createImageBitmap(file); const sc=Math.min(1,360/Math.max(bmp.width,bmp.height));
  const c=document.createElement('canvas');c.width=Math.round(bmp.width*sc);c.height=Math.round(bmp.height*sc);
  c.getContext('2d').drawImage(bmp,0,0,c.width,c.height); return c.toDataURL('image/jpeg',.6);
}
function dictate(cb){
  if(!SR){toast('Spraak werkt hier niet. Gebruik de microfoon op je toetsenbord.');return}
  const r=new SR();r.lang='nl-NL';r.interimResults=false;r.onresult=e=>cb(e.results[0][0].transcript);r.onerror=()=>{};r.start();
}
const EXTRAS=[['saus','pastasaus'],['kaas','kaas'],['olie of boter','olijfolie'],['dressing','dressing'],['mayonaise','mayonaise'],['frietsaus','frietsaus'],['room','slagroom']];
function mealSheet(){
  let img=null, items=[], unknown=[];
  openSheet(`<h3>Wat eet je?</h3><p>Foto's blijven op je telefoon. De app kan zelf geen foto's herkennen: vertel wat het is, dan schat ik de calorieën met je hulp.</p>
  <img class="photo" id="mph" alt="">
  <div class="pbtn" style="margin:0 0 12px"><button id="mcam">${ic('camera')}Foto maken</button><button id="mlib">${ic('image')}Kies foto</button></div>
  <input type="file" id="mf1" accept="image/*" capture="environment" hidden><input type="file" id="mf2" accept="image/*" hidden>
  <label>Wat is het? Typ of spreek</label>
  <div style="display:flex;gap:8px;margin-bottom:12px"><input type="text" id="mtx" placeholder="bijv. pasta met kip en room" style="flex:1;height:52px;border:0;border-radius:14px;background:var(--in);color:var(--tx);font-size:17px;padding:0 16px;min-width:0"><button id="mmic" aria-label="Spreek in" style="width:52px;border:0;border-radius:14px;background:var(--in);color:var(--tx);display:grid;place-items:center">${ic('mic')}</button></div>
  <button class="btn" id="mgo">Schatten</button><div id="mres"></div>`);
  const setImg=async f=>{if(!f)return;img=await thumb(f);$('mph').src=img;$('mph').classList.add('on')};
  $('mcam').onclick=()=>$('mf1').click(); $('mlib').onclick=()=>$('mf2').click();
  $('mf1').onchange=()=>setImg($('mf1').files[0]); $('mf2').onchange=()=>setImg($('mf2').files[0]);
  $('mmic').onclick=()=>dictate(t=>{$('mtx').value=($('mtx').value+' '+t).trim()});
  const total=()=>items.reduce((a,i)=>a+Math.round(i.kcal*i.mult),0)+unknown.reduce((a,u)=>a+(parseInt(u.k)||0),0);
  const draw=()=>{
    $('mres').innerHTML=`<h2 style="margin:18px 0 4px">Schatting</h2>
    ${items.map((i,n)=>`<div class="mrow"><div class="h"><span>${esc(i.name)} <small style="color:var(--mu);font-weight:400">${esc(i.amt)}</small></span><span>${Math.round(i.kcal*i.mult)} kcal</span></div>
      <div class="seg" data-n="${n}">${[['klein',.7],['normaal',1],['groot',1.5],['dubbel',2]].map(([l,m])=>`<button data-m="${m}" class="${i.mult===m?'sel':''}">${l}</button>`).join('')}</div></div>`).join('')}
    ${unknown.map((u,n)=>`<div class="mrow"><div class="h"><span>${esc(u.name)}</span></div><p class="sub" style="margin:4px 0 6px">Dit ken ik niet. Hoeveel calorieën denk je?</p><input type="number" inputmode="numeric" class="uk" data-n="${n}" value="${u.k||''}" placeholder="kcal" style="width:100%;height:44px;border:0;border-radius:12px;background:var(--in);color:var(--tx);font-size:17px;padding:0 14px"></div>`).join('')}
    <p class="sub" style="margin:12px 0 0">Zat er ook nog iets bij?</p>
    <div class="chp" id="mex">${EXTRAS.map(([l])=>`<button data-l="${l}">+ ${l}</button>`).join('')}</div>
    <p class="big" style="margin:6px 0 10px">Totaal: ${total()} kcal</p>
    <button class="btn" id="madd">Toevoegen</button>`;
    document.querySelectorAll('#mres .seg').forEach(sg=>sg.onclick=e=>{const b=e.target.closest('button');if(!b)return;items[+sg.dataset.n].mult=parseFloat(b.dataset.m);draw()});
    document.querySelectorAll('#mres .uk').forEach(inp=>inp.oninput=()=>{unknown[+inp.dataset.n].k=inp.value;const t=document.querySelector('#mres .big');if(t)t.textContent='Totaal: '+total()+' kcal'});
    $('mex').onclick=e=>{const b=e.target.closest('button');if(!b)return;const ex=EXTRAS.find(x=>x[0]===b.dataset.l);const r=parseSeg(ex[1],null);if(r&&r.kcal){r.mult=1;items.push(r);draw()}};
    $('madd').onclick=()=>{
      const out=items.map(i=>({...i,kcal:Math.round(i.kcal*i.mult),amt:i.mult!==1?i.amt+' ('+(i.mult<1?'klein':i.mult===1.5?'groot':'dubbel')+')':i.amt}));
      unknown.forEach(u=>{const k=parseInt(u.k);if(k)out.push({name:u.name,kcal:k,sc:'m',cat:'eigen',amt:'schatting'})});
      if(!out.length)return; addItems(out,null,img); closeSheet();
    };
  };
  $('mgo').onclick=()=>{
    const x=extractTime($('mtx').value); const r=parse(x.text);
    if(!r.items.length&&!r.unknown.length){toast('Vertel kort wat het is, bijvoorbeeld “lasagne” of “pizza met salami”.');return}
    items=r.items.map(i=>({...i,mult:1})); unknown=r.unknown.map(n=>({name:n,k:''})); draw();
  };
}
// ---------- toevoegen: alles wat je niet typt of zegt, achter één knop ----------
function addSheet(){
  const b=(id,c,icn,t,s)=>`<button id="${id}"><span class="lic" style="--c:${c}">${ic(icn)}</span><span><b>${t}</b><small>${s}</small></span></button>`;
  openSheet(`<h3 style="text-transform:none">Toevoegen</h3><p>Typen of inspreken kan altijd in de balk onderin. Of kies hier:</p>
  <div class="addgrid">${b('ad-prod','#ff2d55','tag','Producten','Wat je kocht of scande').replace('<button','<button class="wide"')}${b('ad-scan','#0a84ff','barcode','Streepjescode','Scan een verpakking')}${b('ad-photo','#ff9500','camera','Foto','Van je bord')}
  ${b('ad-rec','#34c759','book','Recept','Uit je kookboek')}${b('ad-meal','#af52de','bowl','Maaltijd','Die je bewaarde')}
  ${b('ad-sport','#ff3b30','bolt','Sport','Training of wedstrijd')}${b('ad-steps','#30b0c7','steps','Stappen','Van je horloge')}</div>
  <button class="btn ghost" id="ad-mkt" style="margin-top:12px">${ic('barcode')}Alleen bekijken wat erin zit</button>`);
  $('ad-mkt').onclick=()=>{closeSheet();markt.open()};
  $('ad-prod').onclick=()=>productsSheet('');
  $('ad-scan').onclick=()=>{closeSheet();scanStart()}; $('ad-photo').onclick=mealSheet;
  $('ad-rec').onclick=()=>{closeSheet();showTab('recipes')}; $('ad-meal').onclick=()=>{closeSheet();mealsSheet()};
  $('ad-sport').onclick=()=>workoutSheet(null); $('ad-steps').onclick=stepsSheet;
}
// ---------- vraag aan Claude (zonder API: kopieer je gegevens, plak ze in de Claude-app) ----------
function buildPrompt(q,days){
  const k=dkey(day), L=[];
  L.push('Gedraag je als mijn persoonlijke diëtist en voedingsadviseur. Wees eerlijk, praktisch en creatief. Stel waar nuttig concrete gerechten voor met ingrediënten en een schatting van de calorieën, en houd rekening met wat ik lekker vind. Bij medische vragen verwijs je me naar een arts of diëtist. Antwoord in het Nederlands.');
  L.push('');
  const b=bmr(); L.push('Over mij: '+(prof.s==='m'?'man':prof.s==='f'?'vrouw':'')+(prof.a?', '+prof.a+' jaar':'')+(prof.w?', '+prof.w+' kg':'')+(prof.h?', '+prof.h+' cm':'')+(b?', rustverbruik ongeveer '+b+' kcal per dag':'')+'. Ik sport: hardlopen, surfen, wingfoilen, indoor roeien en kracht.');
  const dayLog=d=>{const es=entries.filter(e=>e.d===d).sort((a,c)=>a.t-c.t), ws=workouts.filter(w=>w.d===d);
    return {es,ws,kcal:es.reduce((a,e)=>a+e.kcal,0),sport:ws.reduce((a,w)=>a+w.kcal,0)}};
  const t=dayLog(k);
  L.push('');L.push('Vandaag ('+k+'):');
  if(!t.es.length) L.push('- nog niets genoteerd');
  t.es.forEach(e=>L.push('- '+hm(e.t)+' '+e.name+' ('+e.amt+') '+e.kcal+' kcal'));
  t.ws.forEach(w=>L.push('- '+hm(w.t)+' sport: '+SPORTS[w.type].label+', '+w.min+' min, ongeveer '+w.kcal+' kcal verbrand'+(w.x?' ('+w.x+')':'')));
  const bo=burnOf(k); const M=t.es.filter(e=>e.m); if(M.length)L.push('Macro\'s (grof): eiwit '+Math.round(M.reduce((a,e)=>a+e.m.p,0))+' g, koolhydraten '+Math.round(M.reduce((a,e)=>a+e.m.c,0))+' g, vet '+Math.round(M.reduce((a,e)=>a+e.m.f,0))+' g');
  L.push('Totaal gegeten: '+t.kcal+' kcal'+(bo?'; totaal verbruik (rust, sport, stappen) ongeveer '+bo.total+' kcal; verschil '+(t.kcal-bo.total)+' kcal':''));
  const pl=plans[k]; if(pl&&pl.type) L.push('Gepland: '+SPORTS[pl.type].label+' om '+pl.time+' ('+pl.min+' min)');
  if(days>1){
    L.push('');L.push('Eerdere dagen (totaal gegeten / sport verbrand):');
    for(let i=1;i<days;i++){const d=new Date(day);d.setDate(d.getDate()-i);const dk=dkey(d),x=dayLog(dk);if(x.es.length||x.ws.length)L.push('- '+dk+': '+x.kcal+' kcal, sport '+x.sport+' kcal')}
    const cnt={};entries.filter(e=>e.d<=k).forEach(e=>{cnt[e.name]=(cnt[e.name]||0)+1});
    const fav=Object.entries(cnt).sort((a,c)=>c[1]-a[1]).slice(0,12).map(([n,c])=>n+' ('+c+'x)');
    if(fav.length){L.push('');L.push('Wat ik vaak eet (mijn smaak): '+fav.join(', '))}
  }
  L.push('');L.push('Mijn vraag: '+(q||'(vul zelf aan)'));
  return L.join('\n');
}
function askSheet(){
  openSheet(`<h3 style="text-transform:none">Vraag het aan Claude</h3><p>De app stuurt zelf niets weg. Je kopieert je gegevens met je vraag en plakt ze in de Claude-app. Dat valt onder je abonnement, zonder extra kosten.</p>
  <label>Je vraag</label><textarea id="aq" rows="3" placeholder="bijv. Wat kan ik vanavond eten met veel eiwit en weinig calorieën?" style="width:100%;border:0;border-radius:14px;background:var(--in);color:var(--tx);font-size:17px;padding:12px 16px;margin-bottom:12px;font-family:inherit"></textarea>
  <div class="seg" id="ad"><button data-d="1">Alleen vandaag</button><button data-d="7" class="sel">Laatste 7 dagen</button></div>
  <button class="btn" id="acopy">Kopieer en open Claude</button><p class="sub" id="astat" style="margin:10px 0 0"></p>`);
  let days=7;
  $('ad').onclick=e=>{const b=e.target.closest('button');if(!b)return;days=+b.dataset.d;[...$('ad').children].forEach(x=>x.classList.toggle('sel',x===b))};
  $('acopy').onclick=async()=>{
    const txt=buildPrompt($('aq').value.trim(),days);
    try{await navigator.clipboard.writeText(txt)}catch(e){const ta=document.createElement('textarea');ta.value=txt;document.body.appendChild(ta);ta.select();document.execCommand('copy');ta.remove()}
    $('astat').textContent='Gekopieerd. Claude gaat open: plak daar je bericht (houd je vinger in het veld en kies Plak).';
    setTimeout(()=>{closeSheet();window.open('https://claude.ai/new','_blank')},900);
  };
}
// ---------- veelgebruikt ----------
// suggesties tijdens het typen: eerder gebruikte producten en je recepten
let typeTop=[];
function typeChips(){
  const el=$('chips'), q=norm($('txt').value).replace(/^(\d+(?:[.,]\d+)?|een|twee|drie|vier|vijf|half|halve)?\s*(gram|gr|g|ml|cl|dl|l|liter|glas|kop|stuk|stuks|portie|porties)?\s*/,'');
  const m={};
  entries.forEach(e=>{const k=e.name+'|'+e.amt;(m[k]=m[k]||{n:0,e:null,mo:{}}).n++;m[k].e=e;const mo=momentOf(e);m[k].mo[mo]=(m[k].mo[mo]||0)+1});
  const hist=Object.values(m).map(x=>({n:x.n,name:x.e.name,sub:x.e.amt,kcal:x.e.kcal,e:x.e,mo:x.mo}));
  if(q.length<1){
    // leeg veld met het toetsenbord open: wat jij het vaakst invult, bij een gekozen moment wat je dan meestal eet
    const mo=addMoment, sc=x=>mo?(x.mo[mo]||0)*3+x.n:x.n;
    typeTop=document.activeElement===$('txt')?hist.filter(x=>x.n>=2||(mo&&x.mo[mo])).sort((a,b)=>sc(b)-sc(a)||b.e.t-a.e.t).slice(0,6):[];
    el.innerHTML=typeTop.map((x,i)=>`<button data-i="${i}">${esc(x.name)} <small>${esc(x.sub)} · ${x.kcal} kcal</small></button>`).join('');
    return;
  }
  const recs=(typeof recipes!=='undefined'?recipes:[]).filter(r=>!hist.some(h=>norm(h.name)===norm(r.name))).map(r=>{const t=recTotals(r);return {n:0,name:r.name,sub:'1 × portie',kcal:Math.round(t.per.k),r}});
  const rank=x=>{const n=norm(x.name);return n.startsWith(q)?0:n.split(' ').some(w=>w.startsWith(q))?1:n.includes(q)?2:9};
  typeTop=[...hist,...recs].filter(x=>rank(x)<9&&norm(x.name)!==q).sort((a,b)=>rank(a)-rank(b)||b.n-a.n||(b.e?b.e.t:0)-(a.e?a.e.t:0)).slice(0,6);
  // ook je Producten (gekocht of gescand) die nog niet in de lijst staan
  const prods=prodCat().filter(p=>prodRank(p.n,q)<9&&!typeTop.some(x=>norm(x.name)===norm(p.n))).sort((a,b)=>prodRank(a.n,q)-prodRank(b.n,q)).slice(0,Math.max(2,6-typeTop.length)).map(p=>({name:p.n,p}));
  typeTop=[...typeTop.slice(0,6-prods.length),...prods];
  el.innerHTML=typeTop.map((x,i)=>x.p?`<button data-i="${i}" class="pchip">${ic('tag')}${esc(x.name)} <small>${x.p.x&&x.p.x.v.kcal!=null?(x.p.x.est?'± ':'')+Math.round(x.p.x.v.kcal)+' kcal/100':'Producten'}</small></button>`:`<button data-i="${i}">${esc(x.name)} <small>${esc(x.sub)} · ${x.kcal} kcal</small></button>`).join('');
}
$('chips').onmousedown=ev=>ev.preventDefault(); // het toetsenbord blijft open bij tikken op een suggestie
$('chips').onclick=ev=>{const b=ev.target.closest('button');if(!b)return;const x=typeTop[+b.dataset.i];if(!x)return;
  $('txt').value='';$('dock').classList.remove('typing');typeChips();
  if(x.p) prodSheet(x.p);
  else if(x.r) logRecipe(x.r,1);
  else{const e=x.e;addItems([{name:e.name,amt:e.amt,kcal:e.kcal,sc:e.sc,cat:e.cat,count:e.count,unit:e.unit,per:e.per,liq:e.liq,m:e.m||null}])}};
// ---------- screenshot lezen (lokaal, tesseract.js) ----------
let ocrWorker=null;
function loadScript(src){return new Promise((ok,no)=>{const e=document.createElement('script');e.src=src;e.onload=ok;e.onerror=no;document.head.appendChild(e)})}
async function prepImage(file){
  const bmp=await createImageBitmap(file);
  const sc=Math.min(2,1800/bmp.width), W=Math.round(bmp.width*sc), H=Math.round(bmp.height*sc);
  const c=document.createElement('canvas');c.width=W;c.height=H;const x=c.getContext('2d');x.drawImage(bmp,0,0,W,H);
  const im=x.getImageData(0,0,W,H),d=im.data;let sum=0;
  for(let i=0;i<d.length;i+=4){const g=.3*d[i]+.59*d[i+1]+.11*d[i+2];d[i]=d[i+1]=d[i+2]=g;sum+=g}
  const dark=sum/(d.length/4)<110;
  for(let i=0;i<d.length;i+=4){let g=d[i];if(dark)g=255-g;g=Math.max(0,Math.min(255,(g-128)*1.4+128));d[i]=d[i+1]=d[i+2]=g}
  x.putImageData(im,0,0);return c;
}
async function ocrText(file){
  if(!window.Tesseract) await loadScript('ocr/tesseract.min.js');
  if(!ocrWorker) ocrWorker=await Tesseract.createWorker('eng',1,{workerPath:'ocr/worker.min.js',corePath:'ocr/core',langPath:'ocr/lang',gzip:true});
  const c=await prepImage(file);
  const r=await ocrWorker.recognize(c);
  return r.data.text;
}
const MON={jan:0,feb:1,mrt:2,mar:2,apr:3,mei:4,may:4,jun:5,jul:6,aug:7,sep:8,okt:9,oct:9,nov:10,dec:11};
function parseShot(text){
  const t=text.replace(/\r/g,''), low=t.toLowerCase(), out={};
  const sp=SPORT_KW.find(([,r])=>r.test(low.replace(/hardlopen|hardlop/g,'hardlop')));
  if(/hardlop|running|\brun\b/.test(low)) out.type='hardlopen'; else if(sp) out.type=sp[0];
  const dm=low.match(/(\d{1,2})\s*(jan|feb|mrt|mar|apr|mei|may|jun|jul|aug|sep|okt|oct|nov|dec)[a-z]*\.?\s*[@a-z]*\s*(\d{1,2})[:.](\d{2})/);
  if(dm){const d=new Date();d.setMonth(MON[dm[2]],+dm[1]);out.date=d;out.time=String(+dm[3]).padStart(2,'0')+':'+dm[4]}
  else{const m=low.match(/@\s*(\d{1,2})[:.](\d{2})/);if(m)out.time=String(+m[1]).padStart(2,'0')+':'+m[2]}
  const du=t.match(/\b(\d{1,2}):(\d{2}):(\d{2})\b/);
  if(du) out.min=Math.round(+du[1]*60+ +du[2]+ +du[3]/60);
  // calorieën: getal op dezelfde regel of net boven het woord 'calorie'
  const lines=t.split('\n').map(l=>l.trim()).filter(Boolean);
  const clean=l=>l.replace(/\d{1,2}:\d{2}(:\d{2})?/g,' ').replace(/\d+[.,]\d+/g,' ');
  const ci=lines.findIndex(l=>/calori|kcal|calor/i.test(l));
  if(ci>=0){for(const j of [ci,ci-1,ci+1]){if(j<0||j>=lines.length)continue;const m=clean(lines[j]).match(/\b(\d{2,4})\b/g);if(m){const v=m.map(Number).filter(n=>n>=30&&n<=6000);if(v.length){out.kcal=v[v.length-1];break}}}}
  const km=t.match(/(\d+[.,]\d+)\s*km/i);
  const hr=t.match(/\b(\d{2,3})\s*bpm/i);
  const ex=[km&&km[1].replace('.',',')+' km',hr&&'gem. '+hr[1]+' bpm'].filter(Boolean).join(' · ');
  if(ex) out.extra=ex;
  return out;
}
async function readShot(file){const text=await ocrText(file);window.__ocr=text;return parseShot(text)}

// ---------- sport ----------
const SPORTS={
  hardlopen:{label:'Hardlopen',icon:'🏃',met:[8.3,9.8,11.8],dur:45,guess:false},
  surfen:{label:'Surfen',icon:'🏄',met:[3,4.5,6],dur:90,guess:true},
  wingfoilen:{label:'Wingfoilen',icon:'🪁',met:[4,6,8],dur:90,guess:true},
  roeien:{label:'Indoor roeien',icon:'🚣',met:[4.8,7,8.5],dur:30,guess:false},
  kracht:{label:'Kracht',icon:'🏋️',met:[3.5,5,6],dur:60,guess:false}
};
const LVL=['rustig','gemiddeld','hard'];
let workouts=load('cal.workouts',[]);
let plans=load('cal.plans',{});
const weight=()=>prof.w||DEFW;
// netto verbranding bovenop je rustverbruik: (MET-1) x kg x uren
const burn=(type,min,lvl)=>Math.round((SPORTS[type].met[lvl]-1)*weight()*min/60);
function addWorkout({type,min,lvl,t,kcal,d,x}){
  const w={id:Date.now()+Math.random(),d:d||dkey(day),x:x||null,t:t||stamp(),type,min,lvl,kcal:kcal??burn(type,min,lvl)};
  workouts.push(w);save('cal.workouts',workouts);render();
  toast(SPORTS[type].icon+' '+SPORTS[type].label+' · '+min+' min · −'+w.kcal+' kcal',()=>{workouts=workouts.filter(x=>x.id!==w.id);save('cal.workouts',workouts);render()});
}
function workoutSheet(w){
  const isNew=!w; let type=w?w.type:'hardlopen', lvl=w?w.lvl:1, manual=!!w&&w.kcal!==burn(w.type,w.min,w.lvl);
  const now=new Date(), pl=plans[dkey(day)];
  let wdate=null,wextra=null;
  const t0=w?hm(w.t):(pl&&pl.type?pl.time:hm(now));
  if(!w&&pl&&pl.type){type=pl.type}
  openSheet(`<h3>${isNew?'Sport toevoegen':'Sport aanpassen'}</h3><p>Verbranding is een schatting (MET x gewicht x tijd). Heb je een horloge, pas het getal dan aan.</p>
  ${isNew?'<button class="btn" id="wshot" style="background:var(--in);color:var(--tx);margin-bottom:6px">📷 Screenshot van je horloge inlezen</button><input type="file" id="wfile" accept="image/*" hidden><p class="sub" id="wstat" style="margin-bottom:14px">Wordt op je telefoon gelezen. Er wordt niets verstuurd.</p>':''}
  <div class="seg" id="wt">${Object.entries(SPORTS).map(([k,v])=>`<button data-t="${k}" class="${k===type?'sel':''}">${v.icon} ${v.label}</button>`).join('')}</div>
  <div class="grid"><div><label>Duur (min)</label><input type="number" id="wm" inputmode="numeric" value="${w?w.min:(pl&&pl.type===type?pl.min:SPORTS[type].dur)}"></div>
  <div><label>Starttijd</label><input type="time" id="wtm" value="${t0}"></div></div>
  <label>Inspanning</label><div class="seg" id="wl">${LVL.map((l,i)=>`<button data-l="${i}" class="${i===lvl?'sel':''}">${l[0].toUpperCase()+l.slice(1)}</button>`).join('')}</div>
  <label>Verbrande calorieën (netto)</label><input type="number" id="wk" inputmode="numeric" value="${w?w.kcal:0}">
  <label>Of: totaal van je horloge (Garmin e.d.)</label><input type="number" id="wg2" inputmode="numeric" placeholder="calorieën zoals je horloge ze noemt">
  <p class="sub" style="margin:-6px 0 12px">Een horloge telt je rustverbruik tijdens de training mee. Ik trek dat er af, zodat het niet dubbel telt.</p>
  <p id="wg" style="margin:-4px 0 12px"></p>
  <button class="btn" id="wok">Opslaan</button>${isNew?'':'<button class="btn del" id="wdel">Verwijderen</button>'}`);
  const calc=()=>{const m=parseInt($('wm').value)||0; if(!manual)$('wk').value=burn(type,m,lvl); $('wg').textContent=SPORTS[type].guess?'Voor deze sport is de MET-waarde een grove schatting.':''};
  $('wt').onclick=e=>{const b=e.target.closest('button');if(!b)return;type=b.dataset.t;[...$('wt').children].forEach(x=>x.classList.toggle('sel',x===b));if(isNew&&!manual)$('wm').value=SPORTS[type].dur;calc()};
  $('wl').onclick=e=>{const b=e.target.closest('button');if(!b)return;lvl=+b.dataset.l;[...$('wl').children].forEach(x=>x.classList.toggle('sel',x===b));calc()};
  $('wg2').oninput=()=>{const g=parseInt($('wg2').value)||0,m=parseInt($('wm').value)||0;const rest=Math.round((bmr()||0)/1440*m);if(g){manual=true;$('wk').value=Math.max(0,g-rest)}};
  $('wm').oninput=calc; $('wk').oninput=()=>{manual=true}; calc();
  if(isNew){
    $('wshot').onclick=()=>$('wfile').click();
    $('wfile').onchange=async()=>{
      const f=$('wfile').files[0]; if(!f) return;
      $('wstat').textContent='Bezig met lezen… de eerste keer kan dit even duren.';
      try{
        const r=await readShot(f);
        if(r.type){type=r.type;[...$('wt').children].forEach(x=>x.classList.toggle('sel',x.dataset.t===type))}
        if(r.min) $('wm').value=r.min;
        if(r.time) $('wtm').value=r.time;
        if(r.date) wdate=r.date;
        wextra=r.extra||null;
        manual=false; calc();
        if(r.kcal){ $('wg2').value=r.kcal; $('wg2').oninput(); }
        const got=[r.type&&SPORTS[r.type].label,r.min&&r.min+' min',r.time&&'start '+r.time,r.kcal&&r.kcal+' kcal'].filter(Boolean);
        $('wstat').textContent=got.length?'Gelezen: '+got.join(', ')+'. Controleer en tik op Opslaan.':'Ik kon er niets uit lezen. Vul het zelf in.';
      }catch(err){ $('wstat').textContent='Lezen is niet gelukt. Vul het zelf in.'; console.error(err) }
      $('wfile').value='';
    };
  }
  $('wok').onclick=()=>{const min=parseInt($('wm').value);if(!min)return;const kc=parseInt($('wk').value)||0;
    const o=w||null; const tt=new Date(stamp()); 
    if(w){w.type=type;w.min=min;w.lvl=lvl;w.kcal=kc;setTime(w,$('wtm').value);save('cal.workouts',workouts);render()}
    else{const d=new Date(wdate||day);const [H,M]=$('wtm').value.split(':').map(Number);d.setHours(H||0,M||0,0,0);addWorkout({type,min,lvl,t:d.getTime(),kcal:kc,d:dkey(d),x:wextra})}
    closeSheet()};
  if(!isNew)$('wdel').onclick=()=>{workouts=workouts.filter(x=>x!==w);save('cal.workouts',workouts);render();closeSheet()};
}
function renderSport(ws,isToday){
  $('sport').innerHTML=`<h2>Sport</h2><div class="card pad"><div class="pbtn" style="margin-top:0"><button class="pri" id="addw">${ic('plus')}Prestatie toevoegen</button><button id="addst">👟 Stappen</button></div>${ws.length?'':'<p class="sub" style="margin:10px 0 0">Nog geen sport genoteerd. Je kunt ook zeggen: “45 minuten hardlopen” of “een uur surfen”.</p>'}</div>`;
  $('addw').onclick=()=>workoutSheet(null);
  $('addst').onclick=stepsSheet;
}
function stepsSheet(){
  const k=dkey(day);
  openSheet(`<h3 style="text-transform:none">Stappen</h3><p>Vul het aantal stappen van deze dag in (uit je horloge of telefoon). Ik reken dat om naar extra calorieën. Een wandeling die je als sport hebt genoteerd, tel je hier niet dubbel.</p><input type="number" id="sti" inputmode="numeric" value="${steps[k]||''}" placeholder="aantal stappen"><button class="btn" id="stok">Opslaan</button>`);
  $('stok').onclick=()=>{const n=parseInt($('sti').value)||0;if(n)steps[k]=n;else delete steps[k];save('cal.steps',steps);closeSheet();render()};
}
function planSheet(){
  const k=dkey(day), cur=plans[k]; let type=cur&&cur.type||'hardlopen';
  const n=new Date(); const def=cur&&cur.time||(String(Math.min(n.getHours()+2,22)).padStart(2,'0')+':00');
  openSheet(`<h3>Wat ga je doen?</h3><p>Dan geef ik een suggestie voor wanneer en wat je het beste kunt eten.</p>
  <div class="seg" id="pt">${Object.entries(SPORTS).map(([k2,v])=>`<button data-t="${k2}" class="${k2===type?'sel':''}">${v.icon} ${v.label}</button>`).join('')}</div>
  <div class="grid"><div><label>Starttijd</label><input type="time" id="ptm" value="${def}"></div><div><label>Duur (min)</label><input type="number" id="pm" inputmode="numeric" value="${cur&&cur.min||SPORTS[type].dur}"></div></div>
  <button class="btn" id="pok">Opslaan</button>${cur&&cur.type?'<button class="btn del" id="pdel">Plan verwijderen</button>':''}`);
  $('pt').onclick=e=>{const b=e.target.closest('button');if(!b)return;type=b.dataset.t;[...$('pt').children].forEach(x=>x.classList.toggle('sel',x===b));$('pm').value=SPORTS[type].dur};
  $('pok').onclick=()=>{plans[k]={type,time:$('ptm').value||def,min:parseInt($('pm').value)||SPORTS[type].dur};save('cal.plans',plans);closeSheet();render()};
  if(cur&&cur.type)$('pdel').onclick=()=>{delete plans[k];save('cal.plans',plans);closeSheet();render()};
}
const addMin=(hhmm,m)=>{const [H,M]=hhmm.split(':').map(Number);let t=((H*60+M+m)%1440+1440)%1440;return String(Math.floor(t/60)).padStart(2,'0')+':'+String(t%60).padStart(2,'0')};
function suggest(p){
  const T=p.type, long=p.min>=60, out=[];
  const meal={hardlopen:'pasta, rijst of havermout met wat eiwit (kip, ei of kwark). Weinig vet en vezels, zodat je maag rustig blijft.',
    roeien:'pasta, rijst of brood met een beetje eiwit. Niet te vet of te zwaar.',
    surfen:'havermout of brood met ei of pindakaas en een banaan. Voldoende drinken, want je merkt het op het water niet.',
    wingfoilen:'havermout of brood met ei of pindakaas en een banaan. Drink genoeg en neem water mee.',
    kracht:'koolhydraten met eiwit: bijvoorbeeld kip met rijst, of brood met ei, kwark en fruit.'}[T];
  const snack={hardlopen:'een banaan of een rijstwafel met honing',roeien:'een banaan of een paar dadels',surfen:'een banaan of een stuk fruit',wingfoilen:'een banaan of een handje dadels of rozijnen',kracht:'een banaan of kwark met fruit'}[T];
  const after={hardlopen:'kwark of een eiwitshake met een banaan, later een maaltijd met rijst of pasta en eiwit',roeien:'kwark of een eiwitshake met fruit, later een maaltijd met koolhydraten en eiwit',surfen:'een warme maaltijd met koolhydraten en eiwit, bijvoorbeeld rijst met kip of vis. Daarbij water of thee.',wingfoilen:'een warme maaltijd met koolhydraten en eiwit, bijvoorbeeld rijst met kip of vis. Daarbij water of thee.',kracht:'eiwit (25 tot 40 gram, bijvoorbeeld kwark, eiwitshake, kip of eieren) met koolhydraten zoals rijst, brood of fruit'}[T];
  const h=+p.time.split(':')[0];
  if(h>=9) out.push([addMin(p.time,-150),'Laatste echte maaltijd: '+meal]);
  out.push([addMin(p.time,-45),'Kleine snack: '+snack+'.']);
  if(long) out.push([p.time,'Tijdens: ongeveer een halve liter water per uur'+(p.min>=90?', en iets te eten of een sportdrank.':'.')]);
  out.push([addMin(p.time,p.min+30),'Binnen een uur na afloop: '+after+'.']);
  return out;
}
function renderPlanner(isToday,plan,ws){
  const el=$('planner'); if(!isToday){el.innerHTML='';return}
  if(!plan){ el.innerHTML=`<div class="card pad"><p class="big">Ga je vandaag sporten?</p><p class="sub">Hardlopen, surfen, wingfoilen, indoor roeien of kracht. Dan help ik met eten en timing.</p><div class="pbtn" style="margin-top:0"><button class="pri" id="pyes">Ja</button><button id="pno">Nee, vandaag niet</button></div></div>`;
    $('pyes').onclick=planSheet; $('pno').onclick=()=>{plans[dkey(day)]={no:true};save('cal.plans',plans);render()}; return; }
  if(plan.no){ el.innerHTML='<div style="text-align:center"><button class="linkbtn" id="pagain">Toch sporten? Plan het hier</button></div>'; $('pagain').onclick=planSheet; return; }
  const endT=atTime(...plan.time.split(':').map(Number))+plan.min*60000;
  if(ws.length||endT<Date.now()){
    el.innerHTML=ws.length?'':'<div style="text-align:center"><button class="linkbtn" id="plog">Heb je gesport? Voeg je prestatie toe</button></div>';
    if(!ws.length)$('plog').onclick=()=>workoutSheet(null);
    return;
  }
  const sp=SPORTS[plan.type], est=burn(plan.type,plan.min,1);
  const items=suggest(plan);
  const past=atTime(...plan.time.split(':').map(Number))<Date.now();
  el.innerHTML=`<div class="card pad"><p class="big">${sp.icon} ${sp.label} om ${plan.time}</p><p class="sub">${plan.min} min, ongeveer ${est} kcal verbranding (schatting${sp.guess?', grof voor deze sport':''}).</p>
  ${items.map(([t,x])=>`<div class="sug"><time>${t}</time><div>${x}</div></div>`).join('')}
  <div class="pbtn"><button id="pedit">Aanpassen</button>${past&&!ws.length?'<button class="pri" id="pdone">Gedaan, toevoegen</button>':''}</div>
  <p class="note" style="margin:10px 0 0">Algemene richtlijn, geen persoonlijk dieetadvies. Alle waarden zijn schattingen.</p></div>`;
  $('pedit').onclick=planSheet; if($('pdone'))$('pdone').onclick=()=>workoutSheet(null);
}
function renderBalance(total,ws,isToday){
  const bo=burnOf(dkey(day));
  if(!bo){ $('balance').innerHTML=''; return; }
  const diff=total-bo.total, st=steps[dkey(day)]||0;
  $('balance').innerHTML=`<h2>Energiebalans</h2><div class="card pad"><div class="bal">
  <span>Gegeten en gedronken</span><b>${total.toLocaleString('nl-NL')} kcal</b>
  <span>Rustverbruik (hele dag)</span><b>${bo.b.toLocaleString('nl-NL')} kcal</b>
  <span>Sport</span><b>${bo.sport.toLocaleString('nl-NL')} kcal</b>
  <span>Stappen${st?' ('+st.toLocaleString('nl-NL')+')':''}</span><b>${bo.st.toLocaleString('nl-NL')} kcal</b>
  <span>Totaal verbruik</span><b>${bo.total.toLocaleString('nl-NL')} kcal</b>
  <span class="tot">${diff<=0?'Tekort':'Overschot'}</span><b class="tot">${diff<=0?'−':'+'}${Math.abs(diff).toLocaleString('nl-NL')} kcal</b></div>
  <p class="note" style="margin:12px 0 0">${isToday?'De dag is nog niet voorbij: je verbrandt nog verder. ':''}Schatting: rustverbruik ${prof.bm?'door jou ingevuld':'via Mifflin-St Jeor (kan ongeveer 10% afwijken)'}, sport via MET, stappen via gewicht. Vul stappen onder Sport in.</p></div>`;
}
// ---------- dagverbruik ----------
const stepKcal=n=>Math.round((n||0)*0.0004*(prof.w||DEFW));
function burnOf(dk){ const b=bmr(); if(!b) return null; const sport=workouts.filter(w=>w.d===dk).reduce((a,w)=>a+w.kcal,0), st=stepKcal(steps[dk]); return {b,sport,st,total:b+sport+st}; }
// ---------- profiel / rustverbruik ----------
// je eigen gegevens staan alleen op deze telefoon; wie de app nieuw gebruikt, begint leeg en vult ze zelf in
let prof=load('cal.prof',{});
function bmr(){ if(prof.bm) return prof.bm; if(!prof.a||!prof.s||!prof.w||!prof.h) return null; return Math.round(10*prof.w+6.25*prof.h-5*prof.a+(prof.s==='m'?5:-161)); }
function renderRest(){
  const el=$('rest');
  if(!bmr()&&!prof.goal){el.className='rest todo';el.textContent='Vul je gegevens in voor een dagdoel';return}
  el.className='rest'; el.innerHTML=ic('flame')+(prof.goal?'Dagdoel '+prof.goal.toLocaleString('nl-NL'):'Dagdoel instellen');
}
function profileSheet(){
  let sx=prof.s;
  openSheet(`<h3 style="text-transform:none">Jouw gegevens</h3><p>Hiermee reken ik je rustverbruik uit. Alles blijft op je telefoon.</p>
  <div class="grid"><div><label>Gewicht (kg)</label><input type="number" id="pw" inputmode="decimal" value="${prof.w||''}"></div>
  <div><label>Lengte (cm)</label><input type="number" id="ph" inputmode="numeric" value="${prof.h||''}"></div></div>
  <label>Leeftijd (jaar)</label><input type="number" id="pa" inputmode="numeric" value="${prof.a||''}">
  <label>Geslacht</label><div class="seg" id="psx"><button data-s="m" class="${sx==='m'?'sel':''}">Man</button><button data-s="f" class="${sx==='f'?'sel':''}">Vrouw</button></div>
  <label>Eigen rustverbruik (optioneel, bijv. uit je horloge)</label><input type="number" id="pbm" inputmode="numeric" value="${prof.bm||''}" placeholder="laat leeg voor de berekening">
  <label>Dagdoel in kcal (optioneel)</label><input type="number" id="pgoal" inputmode="numeric" value="${prof.goal||''}" placeholder="leeg = je verbruik van die dag">
  <p style="margin:-6px 4px 14px;font-size:12px">De ring op Vandaag laat zien hoeveel je nog kunt eten tot dit doel. Zonder doel rekent hij met je verbruik: rust, sport en stappen.</p>
  <button class="btn" id="pok">Opslaan</button>`);
  $('psx').onclick=e=>{const b=e.target.closest('button');if(!b)return;sx=b.dataset.s;[...$('psx').children].forEach(x=>x.classList.toggle('sel',x===b))};
  $('pok').onclick=()=>{const w=parseFloat($('pw').value.replace(',','.'))||null;prof={w,h:parseFloat($('ph').value)||null,a:parseInt($('pa').value)||null,s:sx,bm:parseInt($('pbm').value)||null,goal:parseInt($('pgoal').value)||null};save('cal.prof',prof);if(w)setWeight(w);render();closeSheet()};
}
$('rest').onclick=profileSheet;

// ---------- week + gewicht ----------
function weekSheet(){
  const rows=[]; let sumIn=0,sumDiff=0,n=0,sportN=0,sportMin=0;
  for(let i=6;i>=0;i--){const d=new Date(day);d.setDate(d.getDate()-i);const dk=dkey(d);
    const es=entries.filter(e=>e.d===dk), ws=workouts.filter(w=>w.d===dk), bo=burnOf(dk);
    const kin=es.reduce((a,e)=>a+e.kcal,0);
    sportN+=ws.length; sportMin+=ws.reduce((a,w)=>a+w.min,0);
    const logged=es.length>0;
    if(logged&&bo){sumIn+=kin;sumDiff+=kin-bo.total;n++}
    rows.push({lab:d.toLocaleDateString('nl-NL',{weekday:'short',day:'numeric'}),kin,out:bo?bo.total:0,logged,ws});
  }
  const mx=Math.max(1,...rows.map(r=>Math.max(r.kin,r.out)));
  const wk=Object.keys(weights).sort().slice(-30).map(k=>[k,weights[k]]);
  let spark='';
  if(wk.length>1){const v=wk.map(x=>x[1]),lo=Math.min(...v),hi=Math.max(...v),rg=Math.max(.5,hi-lo);
    spark=`<svg viewBox="0 0 300 70" style="width:100%;height:70px"><polyline fill="none" stroke="var(--ac)" stroke-width="3" stroke-linejoin="round" points="${wk.map((x,i)=>(i/(wk.length-1)*290+5)+','+(62-(x[1]-lo)/rg*52)).join(' ')}"/></svg><p class="sub" style="margin:0">${String(wk[0][1]).replace('.',',')} kg → ${String(wk[wk.length-1][1]).replace('.',',')} kg</p>`}
  openSheet(`<h3 style="text-transform:none">Afgelopen 7 dagen</h3>
  ${rows.map(r=>`<div class="wk"><span>${r.lab}</span><div class="wb"><i style="width:${r.kin/mx*100}%;background:var(--ac)"></i><i style="width:${r.out/mx*100}%;background:var(--mu);opacity:.5"></i></div><b>${r.logged?r.kin:'–'}</b></div>`).join('')}
  <p class="sub" style="margin:6px 0 12px"><span style="color:var(--ac2)">■</span> gegeten, <span>▒</span> verbruik (rust, sport, stappen). Dagen zonder invoer tellen niet mee.</p>
  <div class="bal" style="margin-bottom:12px"><span>Gemiddeld gegeten per dag</span><b>${n?Math.round(sumIn/n).toLocaleString('nl-NL'):'–'} kcal</b>
  <span>Gemiddeld ${sumDiff<=0?'tekort':'overschot'} per dag</span><b>${n?Math.abs(Math.round(sumDiff/n)).toLocaleString('nl-NL'):'–'} kcal</b>
  <span>Sportsessies</span><b>${sportN} (${sportMin} min)</b></div>
  ${n>=3?`<p class="sub">Alleen ter indicatie: een tekort van ongeveer 7.700 kcal komt neer op zo'n 1 kg lichaamsvet. Dit is een grove regel.</p>`:''}
  <h2 style="margin:16px 0 6px">Gewicht</h2>${spark}<div id="wtl">${weighTimeline(false)}</div>
  <div class="grid" style="margin-top:8px"><div><input type="number" id="wkg" inputmode="decimal" placeholder="kg vandaag"></div><div><button class="btn" id="wkok" style="height:52px;margin:0">Opslaan</button></div></div>`);
  $('wkok').onclick=()=>{const v=parseFloat($('wkg').value.replace(',','.'));if(!v)return;setWeight(v);prof.w=v;save('cal.prof',prof);closeSheet();render();setTimeout(weekSheet,200)};
  wtlBind();
}
// tijdlijn van de weegmomenten: nieuwste boven, met verschil t.o.v. de vorige meting
function weighTimeline(all){
  const ks=Object.keys(weights).filter(k=>weights[k]).sort().reverse();
  if(!ks.length)return '<p class="sub" style="margin:8px 0 0">Nog geen weegmomenten. Vul hieronder je gewicht in.</p>';
  const kg=v=>(+v).toFixed(1).replace('.',','), show=all?ks:ks.slice(0,8), today=dkey(new Date());
  const rows=show.map((k,i)=>{const v=weights[k],pk=ks[ks.indexOf(k)+1],pv=pk?weights[pk]:null,d=pv==null?null:Math.round((v-pv)*10)/10;
    const dt=new Date(k+'T12:00'),lab=k===today?'Vandaag':dt.toLocaleDateString('nl-NL',{weekday:'short',day:'numeric',month:'short',...(dt.getFullYear()!==new Date().getFullYear()?{year:'numeric'}:{})});
    const gap=pk?Math.round((dt-new Date(pk+'T12:00'))/864e5):0;
    const dc=d==null?'':d<0?'dn':d>0?'up':'eq', dtx=d==null?'eerste meting':(d>0?'+':d<0?'−':'±')+kg(Math.abs(d))+' kg';
    return `<div class="wtr${i===0?' last':''}" data-k="${k}"><i class="wdot"></i><div class="t"><b>${lab}</b><span>${[wtimes[k]?wtimes[k]+' uur':'',gap>1?gap+' dagen na de vorige':''].filter(Boolean).join(' · ')||'&nbsp;'}</span></div><div class="wv"><b>${kg(v)} <small>kg</small></b><span class="${dc}">${dtx}</span></div></div>`}).join('');
  return `<div class="wtl">${rows}</div>${ks.length>show.length?`<button class="linkbtn" id="wtall">Toon alle ${ks.length} weegmomenten</button>`:''}<p class="sub" style="margin:4px 0 0;font-size:12px">Tik op een weegmoment om het te verwijderen.</p>`;
}
function wtlBind(all){
  const box=$('wtl');if(!box)return;
  const a=$('wtall');if(a)a.onclick=()=>{box.innerHTML=weighTimeline(true);wtlBind(true)};
  box.querySelectorAll('.wtr').forEach(r=>r.onclick=()=>{const k=r.dataset.k,lab=r.querySelector('b').textContent;
    if(!confirm('Weegmoment van '+lab.toLowerCase()+' ('+String(weights[k]).replace('.',',')+' kg) verwijderen?'))return;
    delete weights[k];delete wtimes[k];save('cal.weights',weights);save('cal.wtimes',wtimes);
    const ks=Object.keys(weights).sort();if(ks.length)prof.w=weights[ks[ks.length-1]],save('cal.prof',prof);
    closeSheet();render();setTimeout(weekSheet,200)});
}
$('weekbtn').onclick=weekSheet;

// ---------- menu, back-up, maaltijden, diagnose ----------
const KEYS=['entries','custom','workouts','plans','codes','prof','meals','last','steps','weights','wtimes','motimes','recipes','shop','stash','aisle','shophist','bonnen','bonalias','aanbod','aanbodalias','aanbodwinkel','prodnut','notsame'];
async function exportData(){
  const data={app:'calorieenteller',version:APP_VERSION,at:new Date().toISOString()};
  KEYS.forEach(k=>data[k]=load('cal.'+k,null));
  if(typeof inlineImgs==='function'){ await imgsReady; data.recipes=inlineImgs(data.recipes) } // foto's uit de database mee in het bestand
  const blob=new Blob([JSON.stringify(data)],{type:'application/json'}), name='calorieenteller-backup-'+dkey(new Date())+'.json';
  const file=new File([blob],name,{type:'application/json'});
  try{ if(navigator.canShare&&navigator.canShare({files:[file]})){await navigator.share({files:[file],title:'Back-up calorieënteller'});localStorage.setItem('cal.lastbackup',Date.now());return true} }catch(e){ if(e.name==='AbortError')return false }
  const a=document.createElement('a');a.href=URL.createObjectURL(blob);a.download=name;document.body.appendChild(a);a.click();a.remove();
  localStorage.setItem('cal.lastbackup',Date.now());return true;
}
function importData(file){
  const r=new FileReader();
  r.onload=()=>{try{const d=JSON.parse(r.result);if(d.app!=='calorieenteller')throw 0;
    if(!confirm('Je huidige gegevens op deze telefoon worden vervangen door de back-up. Doorgaan?'))return;
    (async()=>{ if(d.recipes&&typeof storeAllImgs==='function') d.recipes=await storeAllImgs(d.recipes); // foto's eerst naar de database
      KEYS.forEach(k=>{if(d[k]!=null)localStorage.setItem('cal.'+k,JSON.stringify(d[k]))});location.reload() })().catch(()=>toast('Terugzetten lukt niet: de opslag is vol.'))}catch(e){toast('Dit is geen geldige back-up van deze app.')}};
  r.readAsText(file);
}
async function diagSheet(){
  const ok=(b,t,f)=>`<div class="tip"><em>${b?'✅':'⚠️'}</em><div>${b?t:f}</div></div>`;
  const standalone=navigator.standalone||matchMedia('(display-mode: standalone)').matches;
  let persisted=false,usage='';
  try{persisted=await navigator.storage.persisted();const e=await navigator.storage.estimate();usage=' ('+Math.round(e.usage/1048576)+' MB gebruikt)'}catch(e){}
  const lb=+localStorage.getItem('cal.lastbackup')||0, old=!lb||Date.now()-lb>14*864e5;
  openSheet(`<h3 style="text-transform:none">Controleer mijn telefoon</h3><div class="tips">
  ${ok(!!SR,'Spraakherkenning beschikbaar.','Spraakherkenning werkt hier niet. Gebruik de microfoon op je toetsenbord in het tekstveld.')}
  ${ok(!!(navigator.mediaDevices&&navigator.mediaDevices.getUserMedia)&&location.protocol==='https:','Camera beschikbaar voor scannen.','Camera niet beschikbaar. Open de app via de https-link, of kies bij het scannen een foto.')}
  ${ok(standalone,'Je gebruikt de app vanaf het beginscherm.','Je zit in Safari. Zet de app op je beginscherm voor het beste resultaat.')}
  ${ok(persisted,'Opslag is beveiligd tegen opruimen door je telefoon'+usage+'.','Je telefoon mag de opslag opruimen als je de app lang niet gebruikt'+usage+'. Maak daarom regelmatig een back-up.')}
  ${ok(!old,'Recente back-up aanwezig.','Je back-up is oud of ontbreekt. Maak er een via Ik.')}
  ${ok(navigator.onLine,'Je bent online.','Je bent offline. Scannen en opzoeken van producten werkt dan niet.')}
  </div><p class="sub">Tip: als spraak in de beginscherm-app niet werkt, werkt het meestal wel in Safari of via het toetsenbord.</p>`);
}
// ---------- updatemelding en opslag beveiligen ----------
try{navigator.storage&&navigator.storage.persist&&navigator.storage.persist()}catch(e){}
(function(){const lb=+localStorage.getItem('cal.lastbackup')||0;if(entries.length>=15&&(!lb||Date.now()-lb>14*864e5)&&localStorage.getItem('cal.nudge')!==dkey(new Date())){localStorage.setItem('cal.nudge',dkey(new Date()));setTimeout(()=>toast('Tip: maak een back-up via Ik, onderaan in de balk.'),1500)}})();
// ---------- nav ----------
$('prev').onclick=()=>{moTime=null;day.setDate(day.getDate()-1);render()};
$('next').onclick=()=>{moTime=null;day.setDate(day.getDate()+1);render()};

// ---------- input ----------
const txt=$('txt');
txt.oninput=()=>{$('dock').classList.toggle('typing',txt.value.trim().length>0);typeChips()};
const go=()=>{const v=txt.value;txt.value='';$('dock').classList.remove('typing');typeChips();submit(v)};
$('send').onclick=go;
txt.onkeydown=e=>{if(e.key==='Enter'){e.preventDefault();go();txt.blur()}};
txt.addEventListener('focus',()=>{document.body.classList.add('kb');typeChips();kbFit()});
txt.addEventListener('blur',()=>setTimeout(()=>{if(document.activeElement!==txt){document.body.classList.remove('kb');if(!txt.value.trim())typeChips()}kbFit()},150));
// het invoerveld altijd boven het toetsenbord houden: op de iPhone schuift het toetsenbord soms over vaste balken heen
function kbFit(){
  const v=window.visualViewport; if(!v) return;
  const off=Math.max(0,Math.round(window.innerHeight-v.height-v.offsetTop));
  document.documentElement.style.setProperty('--kbo',(document.body.classList.contains('kb')&&off>40?off:0)+'px');
}
if(window.visualViewport){visualViewport.addEventListener('resize',kbFit);visualViewport.addEventListener('scroll',kbFit)}

// ---------- voice ----------
const SR=window.SpeechRecognition||window.webkitSpeechRecognition;
let rec=null,listening=false;
$('mic').onclick=()=>{
  if(!SR){ toast('Spraak werkt hier niet. Tik in het tekstveld en gebruik de microfoon op je toetsenbord.'); txt.focus(); return; }
  if(listening){ rec&&rec.stop(); return; }
  rec=new SR(); rec.lang='nl-NL'; rec.interimResults=true; rec.continuous=false;
  let finalText='';
  rec.onstart=()=>{listening=true;$('mic').classList.add('on');$('live').hidden=false;$('livetxt').textContent='Ik luister…'};
  rec.onresult=e=>{let s='';for(let i=0;i<e.results.length;i++){s+=e.results[i][0].transcript}finalText=s;$('livetxt').textContent=s||'Ik luister…'};
  rec.onerror=e=>{ if(e.error==='not-allowed'||e.error==='service-not-allowed') toast('Geen toegang tot de microfoon. Zet dit aan bij Instellingen > Safari of voor deze app.'); };
  rec.onend=()=>{listening=false;$('mic').classList.remove('on');$('live').hidden=true; if(finalText.trim()) submit(finalText)};
  try{rec.start()}catch(e){}
};

if('serviceWorker' in navigator && location.protocol.startsWith('http')){
  navigator.serviceWorker.register('sw.js').then(reg=>{
    reg.addEventListener('updatefound',()=>{const nw=reg.installing;nw&&nw.addEventListener('statechange',()=>{if(nw.state==='installed'&&navigator.serviceWorker.controller)$('upd').classList.add('show')})});
  }).catch(()=>{});
}
$('upd').onclick=()=>location.reload();
buildIndex(); render();
window.__t={parse,buildIndex,parseShot,macros}; // voor testen
