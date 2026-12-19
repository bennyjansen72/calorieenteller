// ---------- boodschappenlijst ----------
// Gebruikt helpers uit app.js en recipes.js ($, esc, norm, load, save, ic, toast, recipes, rn, rid, findFood). Het scherm is de tab Boodschappen,
// met bovenin een keuze tussen de gewone Lijst en de Stash (voorraad die je aanvult tegen de beste prijs).
// Deel je met je huishouden, dan stuurt samen.js elke wijziging door en komen wijzigingen van anderen binnen via applyRemote.
let shop=load('cal.shop',[]);
let stash=load('cal.stash',[]);        // {id,name,status:'ok'|'low'|'out',price,store,date}
let aisleOf=load('cal.aisle',{});      // jouw eigen keuze van afdeling, per product
let shopHist=load('cal.shophist',{});  // wat je vaak haalt, voor de suggesties
const saveShop=()=>{try{save('cal.shop',shop)}catch(e){toast('Opslaan lukt niet: de opslag van je telefoon is vol.')} if(typeof renderCounts==='function')renderCounts(); if(window.samen)samen.push('shop')};
const saveStash=()=>{try{save('cal.stash',stash)}catch(e){toast('Opslaan lukt niet: de opslag van je telefoon is vol.')} if(window.samen)samen.push('stash')};
let shopView=load('cal.shopview','list'), shopDraw=null;
// vaste volgorde van velden, zodat twee kopieën van een lijst te vergelijken zijn
const canon=v=>JSON.stringify(v,(k,x)=>x&&typeof x==='object'&&!Array.isArray(x)?Object.keys(x).sort().reduce((o,y)=>(o[y]=x[y],o),{}):x);
// ----- delen met het huishouden (samen.js) voor de onderdelen die als {sleutel: waarde} bewaard worden -----
// Zo'n opslag gaat online als losse items {id,k,v}, één per sleutel, zodat twee mensen tegelijk iets kunnen wijzigen.
const shareId=k=>'k'+encodeURIComponent(k).replace(/\./g,'%2E').slice(0,700);
function shareMap(name,get,put,o={}){
  (window.SHARED=window.SHARED||{})[name]={...o,
    get:()=>Object.entries(get()).map(([k,v])=>({id:shareId(k),k,v})),
    set:items=>{ const m={}; items.forEach(i=>{ if(i&&typeof i.k==='string') m[i.k]=i.v }); if(canon(m)!==canon(get())) put(m) }};
}
const sharePush=k=>{ if(window.samen) samen.push(k) };
// een scherm opnieuw tekenen na een wijziging van een ander, maar niet terwijl je iets aan het typen bent
const typing=()=>{ const a=document.activeElement; return !!a&&/^(INPUT|TEXTAREA|SELECT)$/.test(a.tagName) };
shareMap('aisle',()=>aisleOf,m=>{ aisleOf=m; try{save('cal.aisle',m)}catch(e){}
  if(typeof tab!=='undefined'&&tab==='shop'&&$('pg-detail').hidden&&shopDraw&&!typing()) shopDraw() });
// wijzigingen van anderen in het huishouden (of van je eigen tweede telefoon)
function applyRemote(kind,items){
  if(kind==='recipes') return recApply(items);
  if(canon(kind==='shop'?shop:stash)===canon(items)) return false;
  try{ if(kind==='shop'){shop=items;save('cal.shop',shop)} else {stash=items;save('cal.stash',stash)} }catch(e){}
  if(typeof renderCounts==='function') renderCounts();
  if(typeof tab!=='undefined'&&tab==='shop'&&$('pg-detail').hidden&&shopDraw) shopDraw();
  return true;
}
const meUid=()=>window.samen&&samen.uid||'';
const euro=p=>'€ '+Number(p).toFixed(2).replace('.',',');
const shortDate=d=>{try{return new Date(d+'T12:00').toLocaleDateString('nl-NL',{day:'numeric',month:'short'})}catch(e){return ''}};
const bestTxt=s=>s&&s.price>0?euro(s.price)+(s.store?' bij '+s.store:'')+(s.date?' · '+shortDate(s.date):''):'';
const LIQUID=/\b(melk|water|olie|azijn|room|slagroom|bouillon|wijn|sap|yoghurt|yoghurt|vla|karnemelk|sojasaus|saus|bier|cola|limonade)\b/i;
const unitOf=(name,u)=>u==='ml'||(!u&&LIQUID.test(name))?'ml':'g';
function fmtAmt(g,u){
  if(!g) return '';
  if(u==='st') return String(Math.round(g*10)/10).replace('.',',')+'×';
  if(g>=1000) return String(Math.round(g/100)/10).replace('.',',')+(u==='ml'?' l':' kg');
  return Math.round(g)+(u==='ml'?' ml':' g');
}

// ----- afdelingen, in de volgorde waarin je meestal door de supermarkt loopt -----
const AISLES=[['groente','Groente','🥦'],['fruit','Fruit','🍎'],['kruiden','Verse kruiden','🌿'],['brood','Brood en gebak','🍞'],['vlees','Vlees, vis en vega','🥩'],['vleeswaren','Vleeswaren','🥓'],['kaas','Kaas','🧀'],['zuivel','Zuivel en eieren','🥛'],
  ['beleg','Beleg','🍯'],['ontbijt','Ontbijt','🥣'],['pasta','Pasta, rijst en wereldkeuken','🍝'],['conserven','Soepen, sauzen en conserven','🥫'],['bakken','Bakken, kruiden en olie','🧂'],
  ['koffie','Koffie en thee','☕'],['snoep','Snoep, koek en chips','🍪'],['dranken','Dranken','🥤'],['diepvries','Diepvries','🧊'],['huishouden','Drogisterij en huishouden','🧴'],['overig','Overig','🛒']];
const AISLE=Object.fromEntries(AISLES.map(a=>[a[0],a]));
// de volgorde van deze regels telt: 'pindakaas' moet bij ontbijt landen voordat 'kaas' het pakt
const AISLE_RX=[
  ['huishouden',/wc ?papier|toiletpapier|keukenrol|keukenpapier|tissue|zakdoek|afwas|vaatwas|wasmiddel|wasverzachter|schoonmaak|reiniger|bleek|vuilniszak|afvalzak|tandpasta|tandenborstel|shampoo|conditioner|douche|zeep|deo|scheer|luier|billendoek|maandverband|tampon|pleister|paracetamol|ibuprofen|vitamine|batterij|\b(alu|aluminium|vershoud|huishoud)?folie\b|bakpapier|diepvrieszak|boterhamzak|kaars|spons|aansteker|lucifer|kattenvoer|hondenvoer|dierenvoer|kattenbak/],
  ['diepvries',/diepvries|bevroren|roomijs|\bijs(je|jes)?\b|ijsblok|visstick|friet(?!saus)|patat(?!saus)|kroket|frikandel|bitterbal|pizza/],
  // 'pindakaas' moet bij beleg landen voordat 'kaas' het pakt
  ['beleg',/pindakaas|hagelslag|chocoladevlokken|vlokken|\bjam\b|confituur|\bstroop\b|honing|chocopasta|chocoladepasta|nutella|muisjes|speculoospasta|appelstroop|hummus|smeerkaas|\bbeleg\b|sandwichspread|notenpasta|amandelpasta/],
  ['ontbijt',/ontbijtkoek|peperkoek|cornflakes|muesli|granola|cruesli|havermout|brinta|ontbijtgranen|beschuit|cracker|rijstwafel|knackebro/],
  ['koffie',/koffie|espresso|cappuccino|\bthee|theezak|rooibos|kamille|cacao(?!poeder)/],
  ['pasta',/pasta(?!saus)|spaghetti|macaroni|penne|fusilli|farfalle|tagliatelle|lasagne|\brijst|basmati|risotto|noedel|\bmie\b|\bbami|\bnasi|couscous|bulgur|quinoa|tortilla|wrap|taco|burrito|kokosmelk|sojasaus|ketjap|sambal|curry|boemboe|woksaus|teriyaki|gnocchi|tahin/],
  ['conserven',/tomatenpuree|passata|tomatenblok|gepelde tomat|tomatensaus|pastasaus|soep(?!groente)|bouillon|\bblik|in blik|bruine bonen|witte bonen|kidneybonen|kikkererwt|linzen|spliterwt|\bmais\b|augurk|zilverui|olijven|kappertjes|appelmoes|mayo|ketchup|mosterd|saus\b|pesto|dressing|piccalilly/],
  ['bakken',/\bbloem\b|meel\b|zelfrijzend|suiker|vanille|bakpoeder|\bgist\b|maizena|custard|cacaopoeder|chocoladedruppel|pannenkoekmix|pannenkoekenmix|olie\b|azijn|\bzout\b|\bpeper\b|(?<!verse )(?<!vers )kruiden(?!boter)|paprikapoeder|kaneel|nootmuskaat|oregano|kerrie|komijn|laurier|gedroogde|gemalen|paneermeel|rozijnen|sesam/],
  ['kruiden',/verse kruiden|kruidenmix vers|peterselie|bieslook|basilicum|koriander|\bmunt\b|munt vers|dille|citroengras|rozemarijn|\btijm\b|\bsalie\b|dragon|kervel|marjolein|\bkruidenpotje|kruiden vers/],
  ['zuivel',/melk|yoghurt|kwark|skyr|\bvla\b|room\b|slagroom|kookroom|creme fraiche|boter|margarine|halvarine|\beieren|\bei\b|eitjes|toetje|pudding|kefir|chocomel|zuivel|griesmeel/],
  ['vleeswaren',/vleeswaren|\bham\b|achterham|beenham|salami|rookvlees|filet americain|leverworst|boterhamworst|cervelaat|chorizo|pate\b|smeerworst|gerookte zalm|zalm gerookt|(kip|kalkoen)(filet)? ?(plakjes|plakken|beleg)|gebraden gehakt|pastrami|prosciutto|serrano|coppa|fricandeau|ontbijtspek|grillworst|katenspek|runderrookvlees/],
  ['kaas',/kaas|feta|mozzarella|parmez|parmigiano|ricotta|mascarpone|brie\b|camembert|gouda|burrata|halloumi|geitenkaas|roomkaas/],
  ['vlees',/vlees|gehakt|\bkip|kippen|drumstick|biefstuk|steak|varken|speklap|\bspek\b|spekjes|bacon|worst|hamburger|schnitzel|karbonade|ossenhaas|\blam\b|lams|shoarma|gyros|kalkoen|\bvis|zalm|kabeljauw|tonijn|garnal|mossel|pangasius|tilapia|makreel|haring|tofu|tempeh|vega|falafel|schol|forel/],
  ['brood',/brood|bolletje|stokbrood|croissant|krentenbol|pistolet|bagel|pita|naan|ciabatta|focaccia|taart|gebak|cake|muffin|tompouce|donut|stol\b/],
  ['dranken',/sap\b|sappen|jus d orange|water\b|\bspa\b|frisdrank|\bcola|fanta|sprite|ice ?tea|limonade|siroop|ranja|\bbier|\bpils|wijn|prosecco|cava\b|champagne|energy|tonic|cassis|smoothie|kombucha|drinken/],
  ['fruit',/fruit|(?<!aard)appel|\bpeer|peren|banaan|bananen|sinaasappel|mandarijn|citroen|limoen|druif|druiven|aardbei|framboos|frambozen|bessen|\bbes\b|kiwi|mango|ananas|meloen|perzik|nectarine|pruim|avocado|vijgen|dadels|granaatappel|blauwe bes|bosbes|kersen|\bkers\b|grapefruit|lychee|passievrucht|papaja|clementine|fruitsalade/],
  ['groente',/groente|tomaat|tomaten|cherrytomaat|komkommer|paprika|courgette|aubergine|\bui\b|\buien|uitje|sjalot|knoflook|prei|wortel|winterpeen|\bpeen|bloemkool|broccoli|spinazie|\bsla\b|ijsberg|rucola|veldsla|andijvie|boerenkool|zuurkool|spruit|witlof|\bkool|champignon|paddenstoel|sperzie|snijbonen|boontjes|doperwt|erwtjes|peultjes|aardappel|krieltjes|bieten|\bbiet|selderij|venkel|radijs|pompoen|asperge|gember|tauge|lente ?ui|bosui|pastinaak|rabarber|salade|soepgroente|wokgroente|roerbak|rode peper|spitskool|knolselderij/],
  ['snoep',/chips|nootjes|noten|pinda|cashew|amandel|walnoot|popcorn|chocola|\breep\b|snoep|\bdrop\b|winegum|koek|biscuit|stroopwafel|speculaas|zoutjes|toastjes|nacho|kauwgom|pepermunt/],
];
// productcategorie uit de calorielijst als laatste houvast
const CAT_AISLE={brood:'brood',graan:'ontbijt',aardappel:'groente',groente:'groente',fruit:'fruit',peulvrucht:'conserven',eiwit:'vlees',vis:'vlees',vlees:'vlees',zuivel:'zuivel',vet:'bakken',noten:'snoep',zoet:'snoep',snack:'snoep',fastfood:'diepvries',saus:'conserven',water:'dranken',koffie:'koffie',frisdrank:'dranken',sap:'dranken',alcohol:'dranken',light:'dranken'};
function guessAisle(name){
  const k=norm(String(name||'')); if(!k) return 'overig';
  for(const [a,re] of AISLE_RX) if(re.test(k)) return a;
  try{const h=typeof findFood==='function'&&findFood(k); if(h&&CAT_AISLE[h.food[5]]) return CAT_AISLE[h.food[5]]}catch(e){}
  return 'overig';
}
const aisleFor=name=>{const own=aisleOf[norm(String(name||''))];return AISLE[own]?own:guessAisle(name)};
// hoort een winkelproduct of aanbieding echt bij jouw product? Niet als het een andere soort is
// (bij 'citroen' geen citroenlimonade of afwasmiddel citroen) of een samengesteld product (LijstPrijs.composite).
function sameKind(q,name){ const a=aisleFor(q), b=guessAisle(name); return a==='overig'||b==='overig'||a===b }
function productMatch(q,name){ const LP=window.LijstPrijs; if(LP&&LP.composite(LP.syn(q),name)) return false; return sameKind(q,name) }
// afdeling kiezen (ook vanuit Producten): alleen bewaren als die afwijkt van de gok
function setAisle(name,a){ const k=norm(String(name||'')); if(!k||!AISLE[a]) return; if(a===guessAisle(name)) delete aisleOf[k]; else aisleOf[k]=a; try{save('cal.aisle',aisleOf)}catch(e){} sharePush('aisle') }

// "500 g gehakt", "2 pakken melk", "6 eieren": hoeveelheid apart, de naam zonder verpakking
function parseShop(t){
  t=String(t||'').trim().replace(/\s+/g,' ');
  let m=t.match(/^(\d+(?:[.,]\d+)?)\s*(kg|kilo|gram|gr|g|ml|cl|dl|liter|l)\.?\s+(.+)$/i);
  if(m){const v=parseFloat(m[1].replace(',','.')),u=m[2].toLowerCase(),f={kg:1000,kilo:1000,cl:10,dl:100,liter:1000,l:1000}[u]||1;return {name:m[3],g:v*f,u:/^(ml|cl|dl|liter|l)$/.test(u)?'ml':'g'}}
  m=t.match(/^(\d+(?:[.,]\d+)?)(?:\s*(?:x|×|keer))?\s+(?:(?:pak|pakken|pakje|pakjes|zak|zakken|zakje|zakjes|blik|blikken|blikje|blikjes|fles|flessen|flesje|flesjes|pot|potten|potje|potjes|doos|dozen|doosje|doosjes|bos|bossen|bosje|bosjes|krop|kroppen|stuk|stuks|bak|bakjes|bakje|net|netje|rol|rollen|tros|trossen)\s+)?(.+)$/i);
  if(m&&!/^\d/.test(m[2])){const n=parseFloat(m[1].replace(',','.'));if(n>0&&n<100)return {name:m[2],g:n,u:'st'}}
  return {name:t,g:null,u:''};
}
function shopAdd(name,g,u,src){
  name=String(name||'').trim(); if(!name) return false;
  g=g?(u==='st'?Math.round(g*10)/10:Math.round(g)):null; const k=norm(name);
  const hit=shop.find(i=>!i.done&&norm(i.name)===k&&(i.g==null)===(g==null)&&(i.u||'')===(g==null?'':u||''));
  if(hit){ if(g!=null) hit.g=Math.round((hit.g+g)*10)/10; if(src&&!(hit.src||'').includes(src)) hit.src=hit.src?hit.src+', '+src:src; return hit }
  const it={id:rid(),name,g,u:g!=null?u:'',src:src||'',done:false}; shop.push(it);
  return it;
}
// zet de ingrediënten van een recept (geschaald naar n porties) op de lijst
function shopFromRecipe(r,n){
  const f=(rn(n)||rn(r.por)||1)/Math.max(.5,rn(r.por)||1); let c=0;
  (r.ings||[]).forEach(i=>{ if(!String(i.name||'').trim()) return;
    // stuks blijven stuks; bij een eetlepel of theelepel koop je een heel pak, dus zonder hoeveelheid
    if(i.u==='st'){ const q=rn(i.q)*f; shopAdd(i.name,q>0?Math.round(q*10)/10:null,'st',r.name); c++; return }
    if(i.u==='el'||i.u==='tl'){ shopAdd(i.name,null,'',r.name); c++; return }
    const g=rn(i.g)*f; shopAdd(i.name,g>0?g:null,i.u==='cup'?(densOf(i.name)===1?'ml':'g'):unitOf(i.name,i.u),r.name); c++ });
  return c;
}
// ongedaan maken van iets dat de hele lijst verandert
function shopUndo(before){ return ()=>{ shop=JSON.parse(before); saveShop(); if(typeof tab!=='undefined'&&tab==='shop'&&$('pg-detail').hidden) renderShop() } }
// gehaald: onthoud het voor de suggesties "Vaak gehaald"
function noteBought(i){ const k=norm(i.name); if(!k) return; const h=shopHist[k]||{name:i.name,n:0}; h.name=i.name; h.n++; h.t=Date.now(); shopHist[k]=h;
  const ks=Object.keys(shopHist); if(ks.length>150) ks.sort((a,b)=>shopHist[a].t-shopHist[b].t).slice(0,ks.length-150).forEach(x=>delete shopHist[x]);
  try{save('cal.shophist',shopHist)}catch(e){} }
const byAisle=items=>AISLES.map(a=>[a,items.filter(i=>aisleFor(i.name)===a[0])]).filter(x=>x[1].length);
const shopText=()=>'Boodschappenlijst\n'+byAisle(shop.filter(i=>!i.done)).map(([a,is])=>'\n'+a[2]+' '+a[1]+'\n'+is.map(i=>'- '+i.name+(i.g?' ('+fmtAmt(i.g,i.u)+')':'')).join('\n')).join('\n');

function renderShop(){
  const st=shopView==='stash';
  $('pg-shop').innerHTML=`<header class="lt"><div><small id="shcount"></small><h1>Boodschappen</h1></div><div class="acts">${window.samen&&samen.on?`<button class="ib" id="shsamen" aria-label="Gedeeld met ${esc(samen.name)}">${ic('users')}</button>`:''}${st||!window.aanbod?'':`<button class="ib" id="shao2" aria-label="Aanbiedingen">${ic('tag')}</button>`}${st?'':`<button class="ib" id="shshare" aria-label="Deel lijst">${ic('share')}</button>`}</div></header>
  <div class="segc shview" id="shview" role="tablist"><button data-v="list" role="tab" aria-selected="${!st}" class="${st?'':'on'}">Lijst<span id="shvn1"></span></button><button data-v="stash" role="tab" aria-selected="${st}" class="${st?'on':''}">Stash<span id="shvn2"></span></button></div>
  <div id="shbody"></div>`;
  if($('shsamen')) $('shsamen').onclick=()=>samen.open();
  if($('shao2')) $('shao2').onclick=()=>aanbod.open({from:'shop'});
  $('shview').onclick=e=>{const b=e.target.closest('button');if(!b||b.dataset.v===shopView)return;shopView=b.dataset.v;save('cal.shopview',shopView);renderShop()};
  if(st) stashBody(); else listBody();
}
const segCounts=()=>{const a=shop.filter(i=>!i.done).length,b=stash.filter(s=>s.status!=='ok').length;if($('shvn1'))$('shvn1').textContent=a?' '+a:'';if($('shvn2'))$('shvn2').textContent=b?' '+b:''};
function listBody(){
  const names=()=>[...new Set([...shop.map(i=>i.name),...Object.values(shopHist).map(h=>h.name),...stash.map(s=>s.name),...(typeof recipes!=='undefined'?recipes:[]).flatMap(r=>(r.ings||[]).map(i=>i.name))].filter(Boolean))].sort((a,b)=>a.localeCompare(b,'nl'));
  $('shbody').innerHTML=`<div class="shopadd"><input class="rin" id="shin" type="text" placeholder="Wat moet je halen?" enterkeyhint="done" autocomplete="off" autocorrect="off" autocapitalize="sentences" aria-autocomplete="list" aria-controls="shac"><button id="shgo" aria-label="Toevoegen">${ic('plus')}</button></div>
  <div class="card shac" id="shac" role="listbox" hidden></div>
  <div class="shprog" id="shprog" hidden><i></i></div>
  <div id="shao"></div>
  <div id="shsug"></div>
  <div id="shlist"></div>`;
  let redrawT=null, lastSwipe=0;
  const row=i=>{const s=i.st&&stash.find(x=>x.id===i.st), me=meUid();
    const sub=[i.g?fmtAmt(i.g,i.u):'',i.src?'voor '+esc(i.src):'',s&&s.price>0?'beste prijs '+esc(euro(s.price)+(s.store?' bij '+s.store:'')):'',i.by&&me&&i.by!==me&&i.byName?'door '+esc(i.byName):''].filter(Boolean).join(' · ');
    return `<div class="srow${i.done?' done':''}" data-id="${i.id}" role="button" aria-pressed="${i.done}"><span class="rck">${ic('check')}</span><div class="stx"><b>${esc(i.name)}</b>${sub?`<small>${sub}</small>`:''}${window.aanbod?aanbod.chip(i):''}</div><button class="sdel" data-ed="${i.id}" aria-label="Wijzig ${esc(i.name)}">${ic('more')}</button></div>`};
  const draw=()=>{
    clearTimeout(redrawT); if(!$('shlist')) return;
    const todo=shop.filter(i=>!i.done), done=shop.filter(i=>i.done);
    $('shcount').textContent=shop.length?(todo.length?todo.length+' nog te halen':'Alles gehaald'):''; segCounts();
    $('shprog').hidden=!done.length||!todo.length; $('shprog').firstElementChild.style.width=(shop.length?done.length/shop.length*100:0)+'%';
    // aanbiedingen voor wat op je lijst staat (aanbod.js)
    if(window.aanbod){ $('shao').innerHTML=aanbod.banner(todo); if($('aoban')) $('aoban').onclick=()=>aanbod.open({from:'shop'}) }
    // waar is je lijst het goedkoopst (prijsvergelijk.js)
    if(window.prijs){ $('shao').insertAdjacentHTML('beforeend',prijs.entry(todo.length)); if($('pvent')) $('pvent').onclick=()=>prijs.open() }
    // suggesties: wat je vaak haalt en nu niet op de lijst staat
    const onList=new Set(todo.map(i=>norm(i.name)));
    const sug=Object.entries(shopHist).filter(([k,h])=>!onList.has(k)&&h.n>=1).sort((a,b)=>b[1].n-a[1].n||b[1].t-a[1].t).slice(0,10).map(x=>x[1].name);
    $('shsug').innerHTML=sug.length?`<p class="shsugl">Vaak gehaald</p><div class="fchips" id="shsugc">${sug.map(n=>`<button data-n="${esc(n)}">${ic('plus')}${esc(n)}</button>`).join('')}</div>`:'';
    $('shlist').innerHTML=(!shop.length?`<div class="card emptyst"><div class="eic">${ic('cart')}</div><b>Je lijst is leeg</b><p>Typ hierboven wat je nodig hebt, bijvoorbeeld “2 pakken melk” of “500 g gehakt”, of zet de ingrediënten van een recept op de lijst. Alles komt vanzelf bij de goede afdeling.</p><div class="pbtn"><button id="shrec">${ic('book')}Naar mijn recepten</button></div></div>`:'')
      +(todo.length?byAisle(todo).map(([a,is])=>`<h2 class="aisle"><span class="aem" aria-hidden="true">${a[2]}</span>${a[1]}<span class="an">${is.length}</span></h2><div class="card">${is.map(row).join('')}</div>`).join('')
        :(shop.length?`<div class="card emptyst"><div class="eic">${ic('check')}</div><b>Alles gehaald</b><p>Goed gedaan. Wis de gehaalde boodschappen om opnieuw te beginnen.</p></div>`:''))
      +(done.length?`<h2 class="hrow">Gehaald (${done.length})<button class="linkbtn" id="shclear">Wis gehaald</button></h2><div class="card">${done.map(row).join('')}</div>`:'')
      +(todo.length?`<p class="note">Tik om af te vinken. Veeg naar links om te verwijderen.</p>`:'');
    if($('shrec')) $('shrec').onclick=()=>showTab('recipes');
    if($('shclear')) $('shclear').onclick=()=>{const b=JSON.stringify(shop),n=done.length;shop=shop.filter(i=>!i.done);saveShop();draw();toast(n+(n===1?' gehaald product':' gehaalde producten')+' gewist.',shopUndo(b))};
    if($('shsugc')) $('shsugc').onclick=e=>{const b=e.target.closest('button');if(!b)return;shopAdd(b.dataset.n,null,'','');saveShop();draw()};
    $('shshare').disabled=!todo.length;
  };
  shopDraw=draw;
  // suggesties tijdens het typen: eerst je Producten (gekocht of gescand), dan wat je eerder op de lijst zette of in recepten staat
  let acList=[], acTop=[];
  const acSrc=()=>{ if(acList.length) return acList; const seen=new Set(), out=[];
    const put=(n,sub,pr)=>{const k=norm(n||''); if(!k||seen.has(k)) return; seen.add(k); out.push({n,k,sub,pr})};
    (window.bon&&bon.catalog?bon.catalog():[]).forEach(p=>put(p.n,p.bought?p.bought+'× gekocht'+(p.s?' · '+p.s:''):'In Producten',2));
    names().forEach(n=>{const h=shopHist[norm(n)]; put(n,h&&h.n?h.n+'× gehaald':'',h&&h.n?1:0)});
    return acList=out };
  const acDraw=()=>{ const box=$('shac'); if(!box) return; const p=parseShop($('shin').value), q=norm(p.name||'');
    if(q.length<2){acTop=[];box.hidden=true;box.innerHTML='';return}
    const rank=k=>k.startsWith(q)?0:k.split(' ').some(w=>w.startsWith(q))?1:k.includes(q)?2:9;
    const onList=new Set(shop.filter(i=>!i.done).map(i=>norm(i.name)));
    acTop=acSrc().map(x=>({...x,r:rank(x.k)})).filter(x=>x.r<9&&x.k!==q&&!onList.has(x.k)).sort((a,b)=>a.r-b.r||b.pr-a.pr||a.n.localeCompare(b.n,'nl')).slice(0,5);
    box.hidden=!acTop.length;
    box.innerHTML=acTop.map((x,i)=>`<button class="acrow" role="option" data-i="${i}">${x.pr===2?ic('tag'):ic('plus')}<span><b>${esc(x.n)}</b>${x.sub?`<small>${esc(x.sub)}</small>`:''}</span><em>${p.g?esc(fmtAmt(p.g,p.u)):''}</em></button>`).join('') };
  const add=()=>{const p=parseShop($('shin').value); if(!shopAdd(p.name,p.g,p.u,'')) return; $('shin').value=''; acDraw(); saveShop(); draw(); $('shin').focus()};
  $('shin').oninput=acDraw;
  // niet uit het veld springen bij tikken op een suggestie, dan blijft het toetsenbord open
  $('shac').onmousedown=e=>e.preventDefault();
  $('shac').onclick=e=>{const b=e.target.closest('[data-i]'); if(!b) return; const x=acTop[+b.dataset.i]; if(!x) return; const p=parseShop($('shin').value);
    shopAdd(x.n,p.g,p.u,''); $('shin').value=''; acDraw(); saveShop(); draw(); $('shin').focus()};
  const del=id=>{const b=JSON.stringify(shop),it=shop.find(i=>i.id===id);if(!it)return;shop=shop.filter(i=>i.id!==id);saveShop();draw();toast(it.name.charAt(0).toUpperCase()+it.name.slice(1)+' verwijderd.',shopUndo(b))};
  $('shgo').onclick=add; $('shin').onkeydown=e=>{if(e.key==='Enter'){e.preventDefault();add()}};
  const list=$('shlist');
  list.onclick=e=>{
    if(Date.now()-lastSwipe<400) return;
    const ed=e.target.closest('[data-ed]'); if(ed){shopEdit(ed.dataset.ed,draw,del);return}
    const ao=e.target.closest('[data-ao]'); if(ao&&window.aanbod){aanbod.detail(ao.dataset.ao,'shop');return}
    const r=e.target.closest('.srow'); if(!r) return; const it=shop.find(i=>i.id===r.dataset.id); if(!it) return;
    it.done=!it.done; if(it.done) noteBought(it); saveShop();
    if(it.done&&it.st) stashRestocked(it.st);
    // eerst het vinkje laten zien, dan pas verplaatsen naar Gehaald
    r.classList.toggle('done',it.done); r.setAttribute('aria-pressed',it.done); clearTimeout(redrawT); redrawT=setTimeout(draw,450);
  };
  // vegen naar links verwijdert een product
  let sw=null;
  list.addEventListener('touchstart',e=>{const r=e.target.closest('.srow');sw=r?{r,x:e.touches[0].clientX,y:e.touches[0].clientY,dx:0,lock:null}:null},{passive:true});
  list.addEventListener('touchmove',e=>{if(!sw)return;const dx=e.touches[0].clientX-sw.x,dy=e.touches[0].clientY-sw.y;
    if(sw.lock==null&&(Math.abs(dx)>10||Math.abs(dy)>10))sw.lock=Math.abs(dx)>Math.abs(dy)?'x':'y';
    if(sw.lock!=='x')return;sw.dx=Math.min(0,dx);sw.r.classList.add('swiping');sw.r.style.transform=`translateX(${sw.dx}px)`},{passive:true});
  const endSwipe=()=>{if(!sw)return;const {r,dx,lock}=sw;sw=null;if(lock!=='x')return;lastSwipe=Date.now();r.classList.remove('swiping');
    if(dx<-Math.min(110,r.offsetWidth*.35)){r.classList.add('gone');setTimeout(()=>del(r.dataset.id),180)}else r.style.transform=''};
  list.addEventListener('touchend',endSwipe); list.addEventListener('touchcancel',endSwipe);
  $('shshare').onclick=async()=>{
    const t=shopText();
    try{ if(navigator.share){await navigator.share({title:'Boodschappenlijst',text:t});return} }catch(e){ if(e.name==='AbortError') return }
    try{await navigator.clipboard.writeText(t);toast('Lijst gekopieerd. Plak hem in een bericht.')}catch(e){toast('Delen lukt hier niet.')}
  };
  draw();
}
// een product wijzigen: naam, hoeveelheid en afdeling (die onthoud ik voor de volgende keer)
function shopEdit(id,redraw,del){
  const it0=shop.find(i=>i.id===id); if(!it0) return;
  let a=aisleFor(it0.name), u=it0.u||'st';
  const amt=it0.g?String(it0.g).replace('.',','):'';
  openSheet(`<h3 style="text-transform:none">Wijzigen</h3><p>Pas het product aan, of zet het bij een andere afdeling.</p>
  <label for="shn">Product</label><input type="text" id="shn" class="shf" value="${esc(it0.name)}" autocomplete="off">
  <label for="shg">Hoeveelheid</label><div class="shq"><input type="text" inputmode="decimal" id="shg" class="shf" value="${amt}" placeholder="—"><div class="seg" id="shu">${[['st','stuks'],['g','gram'],['ml','ml']].map(([k,l])=>`<button data-u="${k}" class="${u===k?'sel':''}">${l}</button>`).join('')}</div></div>
  <label>Afdeling</label><div class="fchips wrap" id="sha">${AISLES.map(x=>`<button data-a="${x[0]}" class="${a===x[0]?'on':''}">${x[2]} ${x[1]}</button>`).join('')}</div>
  <button class="btn" id="shok" style="margin-top:16px">Bewaren</button><button class="btn del" id="shdel">Verwijderen</button>`);
  $('shu').onclick=e=>{const b=e.target.closest('button');if(!b)return;u=b.dataset.u;[...$('shu').children].forEach(x=>x.classList.toggle('sel',x===b))};
  $('sha').onclick=e=>{const b=e.target.closest('button');if(!b)return;a=b.dataset.a;[...$('sha').children].forEach(x=>x.classList.toggle('on',x===b))};
  $('shok').onclick=()=>{
    const n=$('shn').value.trim().replace(/\s+/g,' '); if(!n){$('shn').focus();return}
    // opnieuw opzoeken: iemand anders kan de lijst intussen hebben bijgewerkt
    const it=shop.find(i=>i.id===id); if(!it){closeSheet();toast('Iemand anders heeft dit product net van de lijst gehaald.');redraw();return}
    const g=parseFloat($('shg').value.replace(',','.'));
    it.name=n; it.g=g>0?(u==='st'?Math.round(g*10)/10:Math.round(g)):null; it.u=it.g?u:'';
    setAisle(n,a);
    saveShop(); closeSheet(); redraw();
  };
  $('shdel').onclick=()=>{closeSheet();del(id)};
}
function shopSheet(){ showTab('shop') }
// vanuit Producten: staat het al op de lijst, en zet het er met één tik op (geeft een ongedaan-functie terug)
const onShop=name=>{const k=norm(String(name||''));return shop.some(i=>!i.done&&norm(i.name)===k)};
// vanuit Producten: weer van de lijst halen (alles met die naam dat nog niet gehaald is)
function shopDrop(name){ const k=norm(String(name||'')), before=JSON.stringify(shop), n=shop.length; shop=shop.filter(i=>i.done||norm(i.name)!==k); if(shop.length===n) return null; saveShop(); return shopUndo(before) }
function shopQuick(name){ const before=JSON.stringify(shop); if(!shopAdd(name,null,'','')) return null; saveShop(); return shopUndo(before) }

// ---------- Stash: wat je in huis wilt houden, met de beste prijs ----------
const STATUS={ok:['Genoeg','ok'],low:['Bijna op','low'],out:['Op','out']}, NEXT={ok:'low',low:'out',out:'ok'};
const STORES=['Albert Heijn','Jumbo','Lidl','Aldi','Plus','Dirk','Coop','Hoogvliet','Vomar','DekaMarkt','Spar','Kruidvat','Action','Makro'];
const onListFor=sid=>shop.find(i=>!i.done&&i.st===sid);
function stashToList(sid){
  const s=stash.find(x=>x.id===sid); if(!s) return;
  if(onListFor(sid)){toast(s.name.charAt(0).toUpperCase()+s.name.slice(1)+' staat al op de lijst.');return}
  const b=JSON.stringify(shop), it=shopAdd(s.name,null,'',''); if(!it) return; it.st=sid; saveShop();
  toast(s.name.charAt(0).toUpperCase()+s.name.slice(1)+' staat op de lijst'+(s.price>0?', met je beste prijs erbij.':'.'),shopUndo(b));
}
// gehaald op de lijst: weer genoeg in huis, en vraag eventueel wat het kostte
function stashRestocked(sid){
  const s=stash.find(x=>x.id===sid); if(!s) return;
  if(s.status!=='ok'){s.status='ok';saveStash()}
  toast(s.name.charAt(0).toUpperCase()+s.name.slice(1)+' staat weer op Genoeg in je Stash.',()=>stashPrice(sid),'Prijs');
}
function stashPrice(sid){
  const s=stash.find(x=>x.id===sid); if(!s) return;
  openSheet(`<h3 style="text-transform:none">Wat kostte ${esc(s.name)}?</h3><p>${s.price>0?'Je beste prijs is '+esc(euro(s.price)+(s.store?' bij '+s.store:''))+'. Is deze lager, dan wordt dat je nieuwe beste prijs.':'Vul de prijs in, dan onthoud ik die als beste prijs.'}</p>
  <div class="shq stq"><input type="text" inputmode="decimal" id="ppr" class="shf" placeholder="€ 0,00" autocomplete="off"><input type="text" id="pwi" class="shf" list="stwl" placeholder="Winkel" value="${esc(s.store||'')}" autocomplete="off"></div>
  <datalist id="stwl">${storeNames().map(n=>`<option value="${esc(n)}">`).join('')}</datalist>
  <button class="btn" id="ppok">Bewaren</button>`);
  $('ppr').focus();
  $('ppok').onclick=()=>{
    const p=parsePrice($('ppr').value), w=$('pwi').value.trim(), cur=stash.find(x=>x.id===sid);
    if(!(p>0)){$('ppr').focus();return} closeSheet(); if(!cur) return;
    if(!(cur.price>0)||p<cur.price){cur.price=p;cur.store=w;cur.date=dkey(new Date());saveStash();toast('Nieuwe beste prijs: '+euro(p)+(w?' bij '+w:'')+'.')}
    else if(p===cur.price){cur.date=dkey(new Date());if(w)cur.store=w;saveStash();toast('Even goedkoop als je beste prijs.')}
    else toast('Je beste prijs blijft '+euro(cur.price)+(cur.store?' bij '+cur.store:'')+'.');
    if(shopDraw&&tab==='shop')shopDraw();
  };
}
const parsePrice=t=>{const v=parseFloat(String(t||'').replace(/[€\s]/g,'').replace(',','.'));return v>0?Math.round(v*100)/100:null};
const storeNames=()=>[...new Set([...stash.map(s=>s.store).filter(Boolean),...STORES])];
function stashBody(){
  $('shbody').innerHTML=`<div class="shopadd"><input class="rin" id="stin" type="text" placeholder="Wat wil je in huis houden?" enterkeyhint="done" autocomplete="off" autocapitalize="sentences"><button id="stgo" aria-label="Toevoegen aan Stash">${ic('plus')}</button></div>
  <div id="stlist"></div>`;
  const row=s=>{const on=!!onListFor(s.id), b=bestTxt(s);
    return `<div class="strow" data-id="${s.id}"><button class="stx" data-ed="${s.id}"><b>${esc(s.name)}</b><small>${b?esc(b):'Nog geen prijs'}</small></button>
    <button class="stp ${s.status}" data-s="${s.id}" aria-label="Voorraad ${esc(s.name)}: ${STATUS[s.status][0]}. Tik om te wijzigen">${STATUS[s.status][0]}</button>
    <button class="stc${on?' on':''}" data-l="${s.id}" aria-label="${on?esc(s.name)+' staat op de lijst':'Zet '+esc(s.name)+' op de lijst'}">${ic(on?'check':'cart')}</button></div>`};
  const draw=()=>{
    if(!$('stlist')) return;
    const low=stash.filter(s=>s.status!=='ok').sort((a,b)=>(a.status==='out'?0:1)-(b.status==='out'?0:1)||a.name.localeCompare(b.name,'nl')), ok=stash.filter(s=>s.status==='ok').sort((a,b)=>a.name.localeCompare(b.name,'nl'));
    $('shcount').textContent=stash.length?(low.length?low.length+' bijna op of op':'Alles in huis'):''; segCounts();
    $('stlist').innerHTML=!stash.length?`<div class="card emptyst"><div class="eic">${ic('box')}</div><b>Je Stash is nog leeg</b><p>Zet hier wat je altijd in huis wilt hebben en dat lang goed blijft, zoals rijst, pasta, koffie of wc-papier. Onthoud de beste prijs, tik op de voorraad als iets bijna op is, en zet het met één tik op de lijst.</p></div>`
      :(low.length?`<h2>Bijna op of op</h2><div class="card">${low.map(row).join('')}</div>`:'')
      +(ok.length?`<h2>Op voorraad</h2><div class="card">${ok.map(row).join('')}</div>`:'')
      +`<p class="note">Tik op de voorraad om die te wijzigen. Met het karretje zet je iets op de lijst.</p>`;
  };
  shopDraw=draw;
  const add=()=>{const n=parseShop($('stin').value).name.trim(); if(!n) return; const k=norm(n);
    if(stash.some(s=>norm(s.name)===k)){toast(n.charAt(0).toUpperCase()+n.slice(1)+' staat al in je Stash.');return}
    stash.push({id:rid(),name:n,status:'ok',price:null,store:'',date:''}); $('stin').value=''; saveStash(); draw(); $('stin').focus()};
  $('stgo').onclick=add; $('stin').onkeydown=e=>{if(e.key==='Enter'){e.preventDefault();add()}};
  $('stlist').onclick=e=>{
    const p=e.target.closest('[data-s]'); if(p){const s=stash.find(x=>x.id===p.dataset.s);if(!s)return;s.status=NEXT[s.status]||'ok';saveStash();draw();return}
    const l=e.target.closest('[data-l]'); if(l){stashToList(l.dataset.l);draw();return}
    const ed=e.target.closest('[data-ed]'); if(ed) stashEdit(ed.dataset.ed,draw);
  };
  draw();
}
function stashEdit(id,redraw){
  const s0=stash.find(x=>x.id===id); if(!s0) return; let status=s0.status;
  openSheet(`<h3 style="text-transform:none">Stash</h3><p>${s0.date&&s0.price>0?'Beste prijs gezien op '+esc(shortDate(s0.date))+'.':'Houd de beste prijs bij, dan weet iedereen waar het het goedkoopst is.'}</p>
  <label for="stn">Product</label><input type="text" id="stn" class="shf" value="${esc(s0.name)}" autocomplete="off">
  <label>Voorraad</label><div class="seg" id="sts">${Object.entries(STATUS).map(([k,v])=>`<button data-k="${k}" class="${status===k?'sel':''}">${v[0]}</button>`).join('')}</div>
  <label for="stpr">Beste prijs en winkel</label><div class="shq stq"><input type="text" inputmode="decimal" id="stpr" class="shf" value="${s0.price>0?String(s0.price.toFixed(2)).replace('.',','):''}" placeholder="€ 0,00" autocomplete="off"><input type="text" id="stwi" class="shf" list="stwl" value="${esc(s0.store||'')}" placeholder="Winkel" autocomplete="off"></div>
  <datalist id="stwl">${storeNames().map(n=>`<option value="${esc(n)}">`).join('')}</datalist>
  <button class="btn" id="stok" style="margin-top:6px">Bewaren</button><button class="btn sec2" id="stlst" style="margin-top:8px">${ic('cart')}Op de boodschappenlijst</button><button class="btn del" id="stdel">Verwijderen</button>`);
  $('sts').onclick=e=>{const b=e.target.closest('button');if(!b)return;status=b.dataset.k;[...$('sts').children].forEach(x=>x.classList.toggle('sel',x===b))};
  const commit=()=>{
    const n=$('stn').value.trim().replace(/\s+/g,' '); if(!n){$('stn').focus();return false}
    const s=stash.find(x=>x.id===id); if(!s){closeSheet();toast('Iemand anders heeft dit product net uit de Stash gehaald.');redraw();return false}
    const p=parsePrice($('stpr').value), w=$('stwi').value.trim();
    if(p&&s.price>0&&p>s.price&&!confirm('Dit is duurder dan je beste prijs van '+euro(s.price)+(s.store?' bij '+s.store:'')+'. Toch bewaren als beste prijs?')) return false;
    if(p!==(s.price>0?s.price:null)||w!==(s.store||'')) s.date=p?dkey(new Date()):'';
    s.name=n; s.status=status; s.price=p; s.store=p?w:'';
    saveStash(); return true;
  };
  $('stok').onclick=()=>{if(commit()){closeSheet();redraw()}};
  $('stlst').onclick=()=>{if(commit()){closeSheet();stashToList(id);redraw()}};
  $('stdel').onclick=()=>{const b=JSON.stringify(stash),s=stash.find(x=>x.id===id);closeSheet();if(!s)return;stash=stash.filter(x=>x.id!==id);saveStash();redraw();
    toast(s.name.charAt(0).toUpperCase()+s.name.slice(1)+' uit je Stash gehaald.',()=>{stash=JSON.parse(b);saveStash();if(shopDraw&&tab==='shop')shopDraw()})};
}
