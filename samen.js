// ---------- Samen delen: de recepten, de boodschappenlijst en de Stash delen met je huishouden, via Firebase ----------
// Draait als module na de gewone scripts. Firebase wordt pas geladen als je het delen gebruikt of het scherm opent,
// dus wie niet deelt, merkt er niets van en de app blijft zonder internet werken zoals altijd.
// Sinds 4.23 ook de Producten, de kassabonnen en de aanbiedingen (zie XK hieronder).
// Gebruikt helpers uit app.js ($, esc, ic, load, save, toast, openSheet, closeSheet), nav.js (openPage, pageHead, showTab,
// renderMe, tab), shop.js (shop, stash, applyRemote, canon, norm), recipes.js (recipes, safeImg) en fotos.js (IMG, isRef,
// imgsReady, imgKeep). Wat je eet, je gewicht en je profiel gaan nooit online.
const FB='https://www.gstatic.com/firebasejs/13.4.0/';
// openbare instellingen van het Firebase-project: dit is geen geheim, de beveiliging zit in het inloggen en in firestore.rules
const CONFIG={
  apiKey:'AIzaSyBLmBK189_Nz4XaKC4o6-Vl9eY2xEYxWtw',
  authDomain:'calorieenteller-84699.firebaseapp.com',
  projectId:'calorieenteller-84699',
  storageBucket:'calorieenteller-84699.firebasestorage.app',
  messagingSenderId:'212108594766',
  appId:'1:212108594766:web:175a38dd6b3b0141007d1f'
};
const EMU=window.SAMEN_EMU||null;      // alleen in de tests: de lokale Firebase-emulator
const KINDS=['shop','stash','recipes'];
// Sinds 4.23 ook gedeeld: de Producten met voedingswaarde, de kassabonnen, de geleerde namen van bonnen en aanbiedingen,
// de zelf gescande aanbiedingen en je keuze van afdeling. Elk onderdeel meldt zich aan in window.SHARED[k] (bon.js, aanbod.js, shop.js):
//   get(): de items [{id,...}], set(items): wat gedeeld is overnemen, key(item): om dezelfde te herkennen bij het samenvoegen,
//   local: velden die alleen op deze telefoon blijven (foto's van bonnen en aanbiedingen), newer(a,b): bij dezelfde id, gaat a voor b?
// Ze staan in Firebase in households/{hid}/d_<naam>. Wat je eet, je gewicht en je sport blijven altijd alleen op je telefoon.
const XK=['prodnut','bonnen','bonalias','aanbod','aanbodalias','aisle'];
const ALL=KINDS.concat(XK), isX=k=>XK.includes(k), col=k=>isX(k)?'d_'+k:k;
const reg=k=>window.SHARED&&window.SHARED[k]||null;
let xErr=null;   // Firebase weigert de nieuwe onderdelen (beveiligingsregels nog niet bijgewerkt): de rest werkt gewoon door
let U=null, S=null, auth=null, db=null, booting=null, user=null;
let st=load('cal.samen',null);         // bij welk huishouden deze telefoon hoort: {hid,name,uid,me,owner,ownerUid,invite,n}
let invite=load('cal.invite',null);    // een uitnodiging uit een link: {hid,code,name}
// Bijhouden per lijst: base = wat Firebase het laatst liet zien, pendW = eigen wijzigingen die Firebase nog niet bevestigde.
// Beide staan ook in de opslag van de telefoon, zodat er niets verloren gaat als de app zonder bereik wordt afgesloten.
const unsub={}, ready={}, pend={};
let base=load('cal.sbase',{}), pendW=load('cal.spend',{});
ALL.forEach(k=>{base[k]=base[k]||{}; pendW[k]=pendW[k]||{}});
// foto's van recepten staan los in photos/{id}: pendP = wat nog online moet ('up') of daar weg moet ('del')
let pendP=load('cal.sphoto',{});
const saveSync=()=>{try{save('cal.sbase',base);save('cal.spend',pendW)}catch(e){}};
const savePQ=()=>{try{save('cal.sphoto',pendP)}catch(e){}};
const resetSync=()=>{ALL.forEach(k=>{base[k]={};pendW[k]={}});pendP={};saveSync();savePQ()};
let merge=null, members=[], unsubM=null, unsubH=null, mine=null, busy=false, live=false, hiddenAt=0, oN=0;
// automatische back-ups (zie onder): de lijst met back-ups, of de fout als Firebase ze (nog) weigert
let bks=null, bkErr=null, unsubB=null, bkBusy=false, bkTimer=null;

const setSt=v=>{st=v; if(v) save('cal.samen',v); else {localStorage.removeItem('cal.samen'); resetSync()}};
const setInvite=v=>{invite=v; if(v) save('cal.invite',v); else localStorage.removeItem('cal.invite')};
const listOf=k=>isX(k)?(reg(k)?reg(k).get():[]):k==='shop'?shop:k==='stash'?stash:recipes;
// wat er van een recept gedeeld wordt: alles behalve de oude favoriet van alleen deze telefoon; foto's alleen als verwijzing ('idb:<id>').
// De favorieten per persoon (fv: {uid: naam}) gaan wel mee, zodat iedereen ziet wat bij wie hoort.
function rep(k,i){
  if(isX(k)){ const L=reg(k)&&reg(k).local; if(!L) return i; const o={...i}; L.forEach(f=>delete o[f]); return o }
  if(k!=='recipes') return i;
  const o={...i}; delete o.fav;
  if(!isRef(o.img)) delete o.img;
  if(o.tpics){o.tpics=o.tpics.filter(isRef); if(!o.tpics.length) delete o.tpics}
  return o;
}
const refsOf=r=>[r.img,...(r.tpics||[])].filter(isRef).map(x=>x.slice(4));
const refsIn=m=>{const s=new Set(); Object.values(m).forEach(c=>refsOf(JSON.parse(c)).forEach(x=>s.add(x))); return s};
const rnd=n=>{const a='abcdefghijkmnpqrstuvwxyzABCDEFGHJKLMNPQRSTUVWXYZ23456789',b=crypto.getRandomValues(new Uint8Array(n));return Array.from(b,x=>a[x%a.length]).join('')};
const cap=s=>s?s.charAt(0).toUpperCase()+s.slice(1):s;
const withTimeout=(p,ms=15000)=>Promise.race([p,new Promise((_,rej)=>setTimeout(()=>rej({code:'timeout'}),ms))]);
const ref=(...p)=>S.doc(db,...p);
// ----- Firebase pas laden als het nodig is -----
function boot(){
  if(booting) return booting;
  booting=(async()=>{
    const [A,au,fs]=await Promise.all(['app','auth','firestore'].map(m=>import(FB+'firebase-'+m+'.js')));
    U=au; S=fs;
    const app=A.initializeApp(EMU&&EMU.projectId?{...CONFIG,projectId:EMU.projectId}:CONFIG);
    auth=U.getAuth(app); auth.languageCode='nl';
    // geen eigen database van Firebase op de telefoon: die raakt op de iPhone soms kapot als de app op de achtergrond staat.
    // De app bewaart zelf een kopie van de lijsten en van wat nog verstuurd moet worden (base en pendW).
    db=S.initializeFirestore(app,{ignoreUndefinedProperties:true,localCache:S.memoryLocalCache()});
    if(EMU){U.connectAuthEmulator(auth,'http://127.0.0.1:'+(EMU.auth||9099),{disableWarnings:true});S.connectFirestoreEmulator(db,'127.0.0.1',EMU.firestore||8080)}
    // alleen in de tests: inloggen met een nep-Google-account van de emulator
    if(EMU) window.samenEmu={google:t=>U.signInWithCredential(auth,U.GoogleAuthProvider.credential(t)),
      photo:async id=>(await S.getDocFromServer(ref('households',st.hid,'photos',id))).exists(),
      backups:()=>bks&&bks.map(b=>b.id), make:()=>bkMake(true),
      oldBackup:id=>S.writeBatch(db).set(ref('households',st.hid,'backups',id),{at:0,by:st.uid,byName:'Test',n:1,ph:[],nr:0,ns:0,nt:0})
        .set(ref('households',st.hid,'backupdata',id+'_0'),{d:'{"v":1,"recipes":[]}'}).commit(),
      part:async id=>(await S.getDocFromServer(ref('households',st.hid,'backupdata',id))).exists()};
    await new Promise(res=>U.onAuthStateChanged(auth,u=>{user=u;res();onAuth(u)}));
  })();
  booting.catch(e=>{console.warn('samen: laden lukt niet',e);booting=null});
  return booting;
}
function onAuth(u){
  if(st&&u&&u.uid===st.uid){ if(!unsub.shop) start() }
  else if(st&&u){ stop(); setSt(null) }        // een ander account op deze telefoon
  else if(st&&!u) stop();                      // uitgelogd: het delen staat stil tot je weer inlogt
  paint();
}

// ----- meelopen: wijzigingen van anderen binnenhalen -----
function start(){
  const m=merge; stop(); merge=m;
  const path=['households',st.hid];
  KINDS.forEach(k=>{ unsub[k]=S.onSnapshot(S.collection(db,...path,k),{includeMetadataChanges:true},snap=>onSnap(k,snap),lost) });
  // de nieuwe onderdelen niet via lost(): zijn de beveiligingsregels nog niet bijgewerkt, dan blijft alles daarvan gewoon op de telefoon
  xErr=null;
  XK.forEach(k=>{ if(!reg(k)) return; unsub[k]=S.onSnapshot(S.collection(db,...path,col(k)),{includeMetadataChanges:true},snap=>{ if(xErr){xErr=null;paint()} onSnap(k,snap) },
    e=>{ console.warn('samen: '+k,e&&e.code); if(unsub[k]) unsub[k](); unsub[k]=null; ready[k]=false; if(!xErr){xErr=e;paint()} }) });
  unsubM=S.onSnapshot(S.collection(db,...path,'members'),snap=>{
    members=snap.docs.map(d=>({uid:d.id,...d.data()})).sort((a,b)=>(a.uid===st.ownerUid?-1:b.uid===st.ownerUid?1:0)||String(a.name||'').localeCompare(String(b.name||''),'nl'));
    if(st&&members.length&&st.n!==members.length){st.n=members.length;setSt(st)} paint();
  },lost);
  bkWatch(path);
  unsubH=S.onSnapshot(S.doc(db,...path),d=>{const h=d.data(); if(!h||!st) return;
    Object.assign(st,{name:h.name,ownerUid:h.owner,owner:h.owner===st.uid,invite:h.invite}); setSt(st); paint()},lost);
}
function stop(){
  ALL.forEach(k=>{if(unsub[k])unsub[k](); unsub[k]=null; ready[k]=false; pend[k]=false});
  if(unsubM)unsubM(); if(unsubH)unsubH(); unsubM=unsubH=null; members=[]; merge=null; live=false;
  if(unsubB)unsubB(); unsubB=null; bks=null; bkErr=null; clearTimeout(bkTimer);
}
// de lijst zoals hij hoort te zijn: wat Firebase liet zien, met daaroverheen je eigen wijzigingen die nog onderweg zijn
function view(k){ const m=Object.assign({},base[k]); for(const [id,p] of Object.entries(pendW[k])){ if(p.c===null) delete m[id]; else m[id]=p.c } return m }
const itemsOf=m=>Object.values(m).map(c=>JSON.parse(c)).sort((a,b)=>(a.o||0)-(b.o||0)||(a.id<b.id?-1:1));
function stamp(k,i){ if(k==='recipes'||isX(k)) return false; let f=false; if(i.o==null){i.o=Date.now()+(oN++);f=true} if(!i.by){i.by=st.uid;i.byName=st.me||'';f=true} return f }
// wie een recept het laatst wijzigde, en wanneer
const edited=i=>{i.eb=st.uid;i.ebName=st.me||'';i.et=Date.now()};
const noStamp=c=>{const o=JSON.parse(c); ['fv','eb','ebName','et'].forEach(f=>delete o[f]); return canon(o)};
// foto's die er in de gedeelde recepten bij kwamen gaan online, foto's die nergens meer in staan gaan eraf
function notePhotos(before,after){
  let n=0;
  after.forEach(id=>{ if(!before.has(id)&&pendP[id]!=='up'){pendP[id]='up';n++} });
  before.forEach(id=>{ if(!after.has(id)&&pendP[id]!=='del'){pendP[id]='del';n++} });
  if(n) savePQ();
}
function onSnap(k,snap){
  const srv={}; snap.docs.forEach(d=>{const x=d.data(); if(!isX(k)) delete x.t; x.id=d.id; srv[d.id]=canon(x)});
  const fresh=!snap.metadata.fromCache, P=pendW[k];
  const was=pend[k]; pend[k]=snap.metadata.hasPendingWrites;
  if(fresh&&!live){live=true;paint()} else if(was!==pend[k]) paint();
  if(!ready[k]){
    // de eerste keer en nog niets binnen: wacht op de server in plaats van je eigen lijst leeg te maken
    if(!fresh&&!snap.docs.length&&listOf(k).length) return;
    if(isX(k)) return xFirst(k,srv,fresh);
    // je eigen recepten gaan altijd mee naar het huishouden (ook als je al meedeed voordat recepten gedeeld werden)
    const how=merge&&merge[k]||(k==='recipes'&&!st.rec?'all':null); let mergedRec=false;
    if(how){
      if(!fresh) return;
      if(merge) merge[k]=null; const items=itemsOf(srv);
      if(k==='recipes'){
        // hetzelfde recept (zelfde naam en ingrediënten) niet dubbel
        const same=r=>norm(r.name)+'|'+canon(r.ings||[]), have=new Set(items.map(same));
        listOf(k).filter(r=>!srv[r.id]&&!have.has(same(r))).forEach(r=>{edited(r);P[r.id]={c:canon(rep(k,r)),t:Date.now()}});
        try{save('cal.recipes',recipes)}catch(e){}
        st.rec=1; setSt(st); mergedRec=true;
      } else {
        // net lid geworden of net aangemaakt: je eigen producten gaan erbij, behalve wat er al op staat
        const have=new Set(items.filter(i=>k==='stash'||!i.done).map(i=>norm(i.name)));
        if(how!=='none') listOf(k).filter(i=>(how==='all'||!i.done)&&!srv[i.id]&&!have.has(norm(i.name))).forEach(i=>{stamp(k,i);P[i.id]={c:canon(i),t:Date.now()}});
      }
    }
    ready[k]=true; base[k]=srv;
    if(mergedRec) notePhotos(refsIn(srv),refsIn(view(k)));
    // wat Firebase al heeft, hoeft niet nog eens; de rest (bijvoorbeeld van zonder bereik) gaat nu alsnog mee
    for(const id of Object.keys(P)) if((srv[id]??null)===P[id].c) delete P[id];
    saveSync(); applyRemote(k,itemsOf(view(k))); flush(k);
    if(k==='recipes'){ if(typeof favMigrate==='function'&&favMigrate(st.uid,st.me||myName())) push('recipes'); getPhotos() }
    bkSoon(); return;
  }
  base[k]=srv;
  // Firebase heeft alles bevestigd: eigen wijzigingen hoeven dan niet meer voor te gaan
  if(fresh&&!snap.metadata.hasPendingWrites) for(const id of Object.keys(P)) if((srv[id]??null)===P[id].c||Date.now()-P[id].t>10000) delete P[id];
  saveSync(); if(isX(k)) reg(k).set(itemsOf(view(k))); else applyRemote(k,itemsOf(view(k))); if(k==='recipes') getPhotos();
}
// de eerste keer voor een nieuw onderdeel: wat je al op je telefoon had, gaat erbij. Wat er al staat (zelfde id, of hetzelfde
// product, bijvoorbeeld dezelfde streepjescode) niet nog eens, zodat er geen dubbele komen. Daarna geldt wat gedeeld is.
function xFirst(k,srv,fresh){
  const P=pendW[k], R=reg(k); st.x=st.x||{};
  if(!st.x[k]){
    if(!fresh) return;
    const items=itemsOf(srv), keys=new Set(items.map(i=>R.key?R.key(i):i.id)), now=Date.now();
    listOf(k).forEach(i=>{ const c=canon(rep(k,i));
      if(srv[i.id]){ if(srv[i.id]!==c&&R.newer&&R.newer(i,JSON.parse(srv[i.id]))) P[i.id]={c,t:now}; return }
      if(keys.has(R.key?R.key(i):i.id)) return;
      P[i.id]={c,t:now} });
    st.x[k]=1; setSt(st);
  }
  ready[k]=true; base[k]=srv;
  for(const id of Object.keys(P)) if((srv[id]??null)===P[id].c) delete P[id];
  saveSync(); R.set(itemsOf(view(k))); flush(k);
}
// ----- doorsturen: alleen wat echt veranderd is, per product, zodat twee mensen tegelijk kunnen afvinken -----
function push(k){
  if(!st||(isX(k)&&!reg(k))) return;
  const loc=listOf(k), cur=view(k), P=pendW[k], ids=new Set(), ch=[], now=Date.now(); let fix=false;
  loc.forEach(i=>{ ids.add(i.id); if(stamp(k,i)) fix=true; let c=canon(rep(k,i)); if(cur[i.id]===c) return;
    // een favoriet aan- of uitzetten is geen wijziging van het recept: dan blijft "laatst gewijzigd door" staan
    if(k==='recipes'&&(!cur[i.id]||noStamp(cur[i.id])!==noStamp(c))){ edited(i); fix=true; c=canon(rep(k,i)) }
    P[i.id]={c,t:now}; ch.push(i.id) });
  Object.keys(cur).forEach(id=>{ if(!ids.has(id)){ P[id]={c:null,t:now}; ch.push(id) } });
  if(fix) try{save('cal.'+k,loc)}catch(e){}
  if(!ch.length) return;
  if(k==='recipes') notePhotos(refsIn(cur),refsIn(view(k)));
  saveSync(); if(ready[k]) write(k,ch);   // nog niet verbonden: het gaat mee zodra de lijst binnen is
}
const flush=k=>{const ids=Object.keys(pendW[k]); if(ids.length||k==='recipes') write(k,ids)};
// recepten om de beurt: eerst de nieuwe foto's, dan de recepten, dan pas oude foto's weg.
// Firebase verstuurt alles in deze volgorde, dus een ander krijgt nooit een recept waarvan de foto nog niet online staat.
let wq=Promise.resolve();
function write(k,ids){
  if(!db||!user||!st) return;
  if(k!=='recipes') return commit(k,ids);
  wq=wq.then(()=>imgsReady).then(async()=>{ if(!st) return; await upPhotos(); commit(k,ids); delPhotos() }).catch(e=>console.warn('samen: recepten',e));
}
const sending=new Set();
// een foto past in Firestore tot 1 MB; is hij groter, dan eerst kleiner maken
function shrink(d,max=700000){
  if(d.length<=max) return Promise.resolve(d);
  return new Promise(ok=>{const im=new Image(); im.onload=()=>{const f=Math.sqrt(max/d.length)*.9, c=document.createElement('canvas');
    c.width=Math.max(1,Math.round(im.naturalWidth*f)); c.height=Math.max(1,Math.round(im.naturalHeight*f)); c.getContext('2d').drawImage(im,0,0,c.width,c.height);
    const out=c.toDataURL('image/jpeg',.7); ok(out.length<d.length?out:d)}; im.onerror=()=>ok(d); im.src=d});
}
async function upPhotos(){
  for(const [id,w] of Object.entries(pendP)){
    if(w!=='up'||sending.has(id)) continue;
    const d=IMG.get(id); if(!d||!safeImg(d)){delete pendP[id];savePQ();continue}
    const s=await shrink(d); if(s.length>1000000){console.warn('samen: foto te groot',id);delete pendP[id];savePQ();continue}
    sending.add(id);
    S.setDoc(ref('households',st.hid,'photos',id),{d:s,t:S.serverTimestamp()})
      .then(()=>{ if(pendP[id]==='up'){delete pendP[id];savePQ()} },e=>photoErr(id,e)).finally(()=>sending.delete(id));
  }
}
function delPhotos(){
  const keep=bkRefs(); if(!keep) return;   // nog niet bekend welke foto's in de back-ups staan: later
  for(const [id,w] of Object.entries(pendP)){
    if(w!=='del'||sending.has(id)) continue;
    // een back-up gebruikt deze foto nog: laten staan; hij gaat weg als die back-up opgeruimd wordt
    if(keep.has(id)){ delete pendP[id]; savePQ(); continue }
    sending.add(id);
    S.deleteDoc(ref('households',st.hid,'photos',id)).then(()=>{ if(pendP[id]==='del'){delete pendP[id];savePQ()} },e=>photoErr(id,e)).finally(()=>sending.delete(id));
  }
}
// zonder bereik wacht Firebase gewoon; een echte fout betekent dat het niet gaat lukken, dus niet blijven proberen
function photoErr(id,e){ if(pendP[id]){delete pendP[id];savePQ()} lost(e) }
function commit(k,ids){
  const P=pendW[k];
  for(let i=0;i<ids.length;i+=450){ const b=S.writeBatch(db);
    ids.slice(i,i+450).forEach(id=>{ const p=P[id]; if(!p) return; const r=ref('households',st.hid,col(k),id);
      if(p.c===null) b.delete(r); else { const data=JSON.parse(p.c); delete data.id; if(!isX(k)) data.t=S.serverTimestamp(); b.set(r,data) } });
    b.commit().catch(isX(k)?(e=>console.warn('samen: '+k,e&&e.code)):lost) }
}

// foto's van recepten van anderen ophalen: alleen wat nog niet op deze telefoon staat, drie tegelijk
const getting=new Set(), missing={}; let photoTimer=null, drawTimer=null;
async function getPhotos(){
  if(!db||!st) return; await imgsReady; if(!st) return;
  const want=new Set(); recipes.forEach(r=>refsOf(r).forEach(x=>want.add(x)));
  const todo=[...want].filter(id=>!IMG.has(id)&&!getting.has(id)&&(missing[id]||0)<5&&pendP[id]!=='up');
  if(!todo.length) return;
  const got=new Set(); let again=false; const hid=st.hid;
  const one=async id=>{ getting.add(id);
    try{ const x=(await S.getDoc(ref('households',hid,'photos',id))).data();
      if(x&&safeImg(x.d)){ await imgKeep(id,x.d); got.add(id) } else { missing[id]=(missing[id]||0)+1; again=true } }
    catch(e){ again=true }
    getting.delete(id) };
  for(let i=0;i<todo.length;i+=3) await Promise.all(todo.slice(i,i+3).map(one));
  if(got.size){ clearTimeout(drawTimer); drawTimer=setTimeout(()=>recRefresh(new Set(recipes.filter(r=>refsOf(r).some(x=>got.has(x))).map(r=>r.id))),150) }
  if(again&&!photoTimer&&navigator.onLine!==false) photoTimer=setTimeout(()=>{photoTimer=null;getPhotos()},20000);
}

function lost(e){
  console.warn('samen:',e&&e.code,e);
  if(e&&e.code==='permission-denied'&&st){
    const name=st.name; stop(); setSt(null); mine=null;
    toast('Je bent niet meer lid van '+(name||'het huishouden')+'. Je lijsten staan nog op deze telefoon.');
    paint(); if(typeof tab!=='undefined'&&tab==='me'&&$('pg-detail').hidden) renderMe();
  }
}

// ----- automatische back-up van wat jullie delen -----
// Wie als eerste van de dag de app opent, maakt een back-up in Firebase van de recepten (met favorieten), de boodschappenlijst
// en de Stash. Eén per dag (de naam is de datum, dus twee telefoons tegelijk maken geen dubbele), en alleen de laatste 20 blijven.
// Foto's worden niet nog eens opgeslagen: een back-up onthoudt welke foto's erbij horen, en die blijven online zolang een back-up ze nodig heeft.
// Een document in Firestore mag maximaal 1 MB zijn, dus een grote back-up gaat in stukken (backupdata/<datum>_0, _1, ...).
const BK_MAX=20, BK_PART=240000;
const bkDay=(d=new Date())=>d.getFullYear()+'-'+String(d.getMonth()+1).padStart(2,'0')+'-'+String(d.getDate()).padStart(2,'0');
function bkWatch(path){
  if(unsubB) unsubB();
  // niet via lost(): als de nieuwe beveiligingsregels nog niet gepubliceerd zijn, werkt al het andere gewoon door
  unsubB=S.onSnapshot(S.collection(db,...path,'backups'),snap=>{
    bks=snap.docs.map(d=>({id:d.id,...d.data()})).sort((a,b)=>a.id<b.id?1:-1); bkErr=null;
    bkSoon(); delPhotos(); paint();
  },e=>{ console.warn('samen: back-ups',e&&e.code); bks=null; bkErr=e; unsubB=null; delPhotos(); paint() });
}
// welke foto's een back-up nog nodig heeft; null = nog niet bekend
function bkRefs(){
  if(bkErr) return new Set();
  if(!bks) return null;
  const s=new Set(); bks.forEach(b=>(b.ph||[]).forEach(x=>s.add(x))); return s;
}
// even wachten na het openen, zodat de back-up de app niet ophoudt
function bkSoon(){ clearTimeout(bkTimer); bkTimer=setTimeout(()=>bkMake(false).catch(e=>console.warn('samen: back-up',e)),window.SAMEN_BK_WAIT??8000) }
async function bkMake(force){
  if(!st||!db||!user||bkBusy||!bks||!live||!KINDS.every(k=>ready[k])) return false;
  const id=bkDay(), hid=st.hid;
  if(!force&&bks.some(b=>b.id===id)) return false;
  const rs=itemsOf(view('recipes')), sh=itemsOf(view('shop')), sx=itemsOf(view('stash'));
  if(!rs.length&&!sh.length&&!sx.length) return false;
  bkBusy=true;
  try{
    const txt=canon({v:1,recipes:rs,shop:sh,stash:sx}), parts=[];
    for(let i=0;i<txt.length;i+=BK_PART) parts.push(txt.slice(i,i+BK_PART));
    const old=bks.find(b=>b.id===id), b=S.writeBatch(db);
    parts.forEach((d,i)=>b.set(ref('households',hid,'backupdata',id+'_'+i),{d}));
    for(let i=parts.length;i<(old&&old.n||0);i++) b.delete(ref('households',hid,'backupdata',id+'_'+i));
    b.set(ref('households',hid,'backups',id),{at:Date.now(),by:st.uid,byName:st.me||myName(),n:parts.length,
      ph:[...refsIn(view('recipes'))],nr:rs.length,ns:sh.length,nt:sx.length});
    await withTimeout(b.commit(),30000);
    await bkPrune(hid,id);
    return true;
  } finally { bkBusy=false }
}
// meer dan 20: de oudste weg, met hun stukken, en de foto's die nergens anders meer in staan
async function bkPrune(hid,made){
  const all=[...new Set([made,...bks.map(b=>b.id)])].sort().reverse(), gone=all.slice(BK_MAX);
  if(!gone.length) return;
  const goneB=bks.filter(b=>gone.includes(b.id)), keepB=bks.filter(b=>!gone.includes(b.id));
  const need=refsIn(view('recipes')); keepB.forEach(b=>(b.ph||[]).forEach(x=>need.add(x)));
  Object.keys(pendP).forEach(x=>need.add(x));
  const photos=new Set(); goneB.forEach(b=>(b.ph||[]).forEach(x=>{ if(!need.has(x)) photos.add(x) }));
  const refs=[...goneB.flatMap(b=>[ref('households',hid,'backups',b.id),...Array.from({length:b.n||0},(_,i)=>ref('households',hid,'backupdata',b.id+'_'+i))]),
    ...[...photos].map(x=>ref('households',hid,'photos',x))];
  for(let i=0;i<refs.length;i+=450){ const b=S.writeBatch(db); refs.slice(i,i+450).forEach(r=>b.delete(r)); await withTimeout(b.commit(),30000) }
}
async function bkLoad(b){
  const hid=st.hid, parts=await Promise.all(Array.from({length:b.n||0},(_,i)=>withTimeout(S.getDocFromServer(ref('households',hid,'backupdata',b.id+'_'+i)))));
  if(parts.some(p=>!p.exists())) throw {code:'not-found'};
  return JSON.parse(parts.map(p=>p.data().d).join(''));
}
const bkWhen=b=>{const d=new Date(b.at||b.id+'T12:00'), t=new Date(); t.setHours(0,0,0,0);
  const day=b.id===bkDay()?'vandaag':b.id===bkDay(new Date(t-864e5))?'gisteren':d.toLocaleDateString('nl-NL',{weekday:'short',day:'numeric',month:'short'});
  return day+(b.at?' om '+d.toLocaleTimeString('nl-NL',{hour:'2-digit',minute:'2-digit'}):'')};
function bkLine(){
  if(bkErr) return bkErr.code==='permission-denied'?'Staat nog uit: de beveiligingsregels in Firebase moeten nog bijgewerkt worden':'Nu niet bereikbaar';
  if(!bks) return 'Even laden…';
  if(!bks.length) return 'Elke dag één, de laatste 20 blijven bewaard. De eerste komt zo';
  return 'Laatste: '+bkWhen(bks[0])+(bks[0].byName?' door '+bks[0].byName:'')+' · '+bks.length+' bewaard';
}
function bkSheet(){
  const b0=bks||[];
  openSheet(`<h3 style="text-transform:none">Automatische back-up</h3>
  <p>Elke dag maakt de eerste die de app opent een back-up van de recepten (met favorieten), de boodschappenlijst en de Stash. De laatste ${BK_MAX} blijven bewaard; oudere gaan vanzelf weg. Is er per ongeluk een recept verwijderd of overschreven, dan zet je het hier terug.</p>
  ${bkErr&&bkErr.code==='permission-denied'?`<p class="smerr">De back-up staat nog uit. De beheerder plakt de nieuwe beveiligingsregels (firestore.rules) in Firebase bij Firestore Database > Regels en kiest Publiceren.</p>`:''}
  <div class="card lrows" id="bklist">${b0.length?b0.map(b=>`<button class="lrow" data-bk="${esc(b.id)}"><span class="t">${esc(cap(bkWhen(b)))}<small>${b.nr||0} recepten · ${b.ns||0} op de lijst · ${b.nt||0} in de Stash${b.byName?' · door '+esc(b.byName):''}</small></span>${ic('chevR','ch')}</button>`).join(''):'<p class="pmeta" style="padding:12px 16px">Nog geen back-ups.</p>'}</div>
  <p class="smerr" id="bkerr" role="alert"></p>
  ${bks?`<button class="btn sec2" id="bknow">${ic('cloud')}Maak nu een back-up</button>`:''}`);
  if($('bknow')) $('bknow').onclick=async()=>{ const btn=$('bknow'); btn.disabled=true;
    try{ await bkMake(true); toast('Back-up gemaakt.'); bkSheet() }catch(e){ btn.disabled=false; $('bkerr').textContent=errTxt(e) } };
  $('bklist').onclick=e=>{const x=e.target.closest('[data-bk]'); if(!x) return; const b=b0.find(y=>y.id===x.dataset.bk); if(b) bkOpen(b)};
}
// een back-up bekijken en terugzetten: wat er sindsdien verwijderd is komt terug; nieuwe recepten blijven altijd staan
async function bkOpen(b){
  openSheet(`<h3 style="text-transform:none">Back-up van ${esc(bkWhen(b))}</h3><p class="pmeta">Even laden…</p>`);
  let data;
  try{ data=await bkLoad(b) }catch(e){ openSheet(`<h3 style="text-transform:none">Back-up van ${esc(bkWhen(b))}</h3><p class="smerr">${esc(errTxt(e))}</p>`); return }
  const strip=r=>{const o={...r}; ['eb','ebName','et','t'].forEach(f=>delete o[f]); return canon(o)};
  const now=new Map(recipes.map(r=>[r.id,r])), back=data.recipes||[];
  const gone=back.filter(r=>!now.has(r.id)), changed=back.filter(r=>now.has(r.id)&&strip(r)!==strip(now.get(r.id)));
  const names=l=>l.slice(0,8).map(r=>esc(r.name)).join(', ')+(l.length>8?' en nog '+(l.length-8):'');
  openSheet(`<h3 style="text-transform:none">Back-up van ${esc(bkWhen(b))}</h3>
  <p>${back.length} recepten. ${gone.length?`Sindsdien verwijderd: ${names(gone)}.`:'Er is sindsdien geen recept verwijderd.'} ${changed.length?`Sindsdien gewijzigd: ${names(changed)}.`:''}</p>
  <p class="pmeta">Recepten die er later bij kwamen, blijven altijd staan.</p>
  ${gone.length?`<button class="btn" id="bkgone">Zet ${gone.length===1?'het verwijderde recept':'de '+gone.length+' verwijderde recepten'} terug</button>`:''}
  ${changed.length?`<button class="btn sec2" id="bkall">Zet ook de gewijzigde recepten terug zoals ze toen waren</button>`:''}`);
  const put=list=>{ const ids=new Set(list.map(r=>r.id));
    recipes=recipes.filter(r=>!ids.has(r.id)).concat(list.map(r=>{const o={...r}; delete o.t; return o}));
    saveRecipes(); closeSheet(); if(typeof tab!=='undefined'&&tab==='recipes'&&$('pg-detail').hidden) renderRecipes();
    toast(list.length===1?'1 recept teruggezet.':list.length+' recepten teruggezet.') };
  if($('bkgone')) $('bkgone').onclick=()=>put(gone);
  if($('bkall')) $('bkall').onclick=()=>{ if(confirm('De '+changed.length+' gewijzigde recepten terugzetten zoals ze op '+bkWhen(b)+' waren? Wat er sindsdien in veranderd is, gaat dan verloren.')) put([...gone,...changed]) };
}

// ----- inloggen, huishouden maken, meedoen, weggaan -----
const myName=()=>(st&&st.me)||(user&&user.displayName||'').trim().split(/\s+/)[0]||(user&&user.email||'').split('@')[0]||'Iemand';
function errTxt(e,what){
  const c=String(e&&e.code||'').replace(/^(auth|firestore)\//,'');
  return ({
    'invalid-email':'Dit e-mailadres klopt niet.','missing-email':'Vul je e-mailadres in.',
    'missing-password':'Vul een wachtwoord in.','weak-password':'Kies een wachtwoord van minstens 6 tekens.',
    'email-already-in-use':'Er is al een account met dit e-mailadres. Kies “Ik heb al een account”.',
    'invalid-credential':'E-mailadres of wachtwoord klopt niet.','wrong-password':'E-mailadres of wachtwoord klopt niet.','user-not-found':'E-mailadres of wachtwoord klopt niet.',
    'too-many-requests':'Te vaak geprobeerd. Wacht even en probeer het dan opnieuw.',
    'network-request-failed':'Geen internet. Probeer het opnieuw als je online bent.',
    'popup-blocked':'Het Google-venster werd tegengehouden. Probeer het nog eens, of log in met e-mail en wachtwoord.',
    'operation-not-supported-in-this-environment':'Inloggen met Google lukt hier niet. Log in met e-mail en wachtwoord.',
    'web-storage-unsupported':'Inloggen met Google lukt hier niet. Log in met e-mail en wachtwoord.',
    'operation-not-allowed':'Deze manier van inloggen staat nog niet aan in Firebase (Authentication > Sign-in method).',
    'unauthorized-domain':'Dit adres staat nog niet bij de geautoriseerde domeinen in Firebase (Authentication > Instellingen).',
    'permission-denied':what==='join'?'Deze uitnodiging werkt niet (meer). Vraag om een nieuwe link.':'Firebase weigert dit. Zijn de beveiligingsregels al gepubliceerd?',
    'not-found':what==='join'?'Dit huishouden bestaat niet meer. Vraag om een nieuwe link.':'De database bestaat nog niet. Maak hem aan bij Firestore Database in Firebase.',
    'requires-recent-login':'Log voor de zekerheid eerst opnieuw in met Google.',
    'credential-already-in-use':'Er is al een ander account met dit e-mailadres en een wachtwoord. Log daarmee in, of kies Wachtwoord vergeten.',
    'google-timeout':'Inloggen met Google lukt niet in de app op je beginscherm. Log in met je e-mailadres en wachtwoord.',
    'timeout':'Geen verbinding met Firebase. Controleer je internet en probeer het opnieuw.','unavailable':'Geen verbinding met Firebase. Controleer je internet en probeer het opnieuw.'
  })[c]||'Dat lukte niet'+(c?' ('+c+')':'')+'. Probeer het opnieuw.';
}
async function createHousehold(name){
  const hid=rnd(20), code=rnd(24), uid=user.uid, me=myName(), at=S.serverTimestamp();
  await withTimeout(S.setDoc(ref('households',hid),{name,owner:uid,invite:code,at}));
  await withTimeout(S.setDoc(ref('households',hid,'members',uid),{name:me,invite:code,at}));
  await withTimeout(S.setDoc(ref('users',uid),{hid}));
  resetSync(); setSt({hid,name,uid,me,owner:true,ownerUid:uid,invite:code,n:1});
  merge={shop:'all',stash:'all'}; start();
}
async function joinHousehold(inv,mergeIt){
  const uid=user.uid, me=myName(); let h=null;
  try{ h=(await withTimeout(S.getDocFromServer(ref('households',inv.hid)))).data() }catch(e){ if(e.code!=='permission-denied') throw e }
  if(!h){ // nog geen lid: meld je aan met de geheime code uit de link
    await withTimeout(S.setDoc(ref('households',inv.hid,'members',uid),{name:me,invite:inv.code,at:S.serverTimestamp()}));
    h=(await withTimeout(S.getDocFromServer(ref('households',inv.hid)))).data();
  }
  if(!h) throw {code:'not-found'};
  await withTimeout(S.setDoc(ref('users',uid),{hid:inv.hid}));
  resetSync(); setSt({hid:inv.hid,name:h.name,uid,me,owner:h.owner===uid,ownerUid:h.owner,invite:h.invite});
  setInvite(null); merge=mergeIt?{shop:'todo',stash:'all'}:{shop:'none',stash:'none'}; start();
}
// al lid (bijvoorbeeld op je tweede telefoon, of in de app op je beginscherm na meedoen in Safari)
async function findMine(){
  const u=(await withTimeout(S.getDocFromServer(ref('users',user.uid)))).data();
  if(!u||!u.hid) return null;
  try{ const h=(await withTimeout(S.getDocFromServer(ref('households',u.hid)))).data(); if(!h) return null;
    const m=(await withTimeout(S.getDocFromServer(ref('households',u.hid,'members',user.uid)))).data();
    return {hid:u.hid,name:h.name,owner:h.owner,invite:h.invite,me:m&&m.name} }
  catch(e){ if(e.code==='permission-denied') return null; throw e }
}
function restore(h,mergeIt){
  resetSync(); setSt({hid:h.hid,name:h.name,uid:user.uid,me:h.me||myName(),owner:h.owner===user.uid,ownerUid:h.owner,invite:h.invite});
  mine=null; merge=mergeIt?{shop:'todo',stash:'all'}:{shop:'none',stash:'none'}; start();
}
async function leave(){
  const {hid,uid}=st;
  stop();   // eerst stoppen met meelopen, zodat je eigen kopie blijft staan
  try{ await withTimeout(S.deleteDoc(ref('households',hid,'members',uid))) }catch(e){ start(); throw e }
  try{await withTimeout(S.setDoc(ref('users',uid),{hid:null}))}catch(e){}
  stop(); setSt(null); mine=null;
}
// de beheerder heft het huishouden op: alles online gaat weg, ieder houdt een kopie op de eigen telefoon
async function dissolve(){
  const {hid,uid}=st, del=async refs=>{for(let i=0;i<refs.length;i+=450){const b=S.writeBatch(db);refs.slice(i,i+450).forEach(r=>b.delete(r));await withTimeout(b.commit())}};
  // volgorde telt: eerst stoppen met meelopen en de anderen eruit, dan pas de lijsten wissen, zodat ieders kopie blijft staan
  stop();
  try{
    await del((await withTimeout(S.getDocsFromServer(S.collection(db,'households',hid,'members')))).docs.filter(d=>d.id!==uid).map(d=>d.ref));
    // foto's niet allemaal downloaden: welke er zijn, staat in de recepten
    const rs=(await withTimeout(S.getDocsFromServer(S.collection(db,'households',hid,'recipes')))).docs, ph=new Set();
    rs.forEach(d=>refsOf(d.data()).forEach(x=>ph.add(x)));
    await del([...ph].map(id=>ref('households',hid,'photos',id)));
    // de back-ups ook, en de foto's die alleen nog in een back-up stonden
    let bx=[]; try{ bx=(await withTimeout(S.getDocsFromServer(S.collection(db,'households',hid,'backups')))).docs }catch(e){ if(e.code!=='permission-denied') throw e }
    const bph=new Set(); bx.forEach(d=>(d.data().ph||[]).forEach(x=>{ if(!ph.has(x)) bph.add(x) }));
    await del([...bph].map(id=>ref('households',hid,'photos',id)));
    await del(bx.flatMap(d=>[d.ref,...Array.from({length:d.data().n||0},(_,i)=>ref('households',hid,'backupdata',d.id+'_'+i))]));
    for(const k of XK) try{ await del((await withTimeout(S.getDocsFromServer(S.collection(db,'households',hid,col(k))))).docs.map(d=>d.ref)) }catch(e){ if(e.code!=='permission-denied') throw e }
    for(const k of ['shop','stash','recipes']) await del((await withTimeout(S.getDocsFromServer(S.collection(db,'households',hid,k)))).docs.map(d=>d.ref));
  }catch(e){ start(); throw e }
  await withTimeout(S.deleteDoc(ref('households',hid,'members',uid)));
  await withTimeout(S.deleteDoc(ref('households',hid)));
  try{await withTimeout(S.setDoc(ref('users',uid),{hid:null}))}catch(e){}
  setSt(null); mine=null;
}
const inviteLink=()=>location.origin+location.pathname+'#samen='+st.hid+'.'+st.invite+'.'+encodeURIComponent(st.name||'');
async function shareInvite(){
  if(!st||!st.invite){toast('De uitnodigingslink is nog niet geladen. Probeer het zo opnieuw.');return}
  const url=inviteLink(), text='Doe je mee met “'+st.name+'” in de Calorieënteller? Dan delen we de recepten, de boodschappenlijst, de Stash, de producten, de kassabonnen en de aanbiedingen. Open deze link op je telefoon:\n'+url;
  try{ if(navigator.share){await navigator.share({title:'Uitnodiging',text});return} }catch(e){ if(e.name==='AbortError') return }
  try{await navigator.clipboard.writeText(text);toast('Uitnodiging gekopieerd. Plak hem in WhatsApp.')}catch(e){toast('Kopiëren lukt hier niet.')}
}
// een uitnodiging uit het adres halen: #samen=<huishouden>.<code>.<naam>
function readInvite(){
  const h=window.inviteHash||location.hash; window.inviteHash='';
  const m=h.match(/^#samen=([A-Za-z0-9]{6,40})\.([A-Za-z0-9]{16,64})(?:\.(.*))?$/); if(!m) return false;
  let name=''; try{name=decodeURIComponent(m[3]||'')}catch(e){}
  setInvite({hid:m[1],code:m[2],name:name.slice(0,60)});
  try{history.replaceState(null,'',location.pathname+location.search)}catch(e){}
  return true;
}

// ----- het scherm Samen delen (Ik > Samen delen) -----
const GLOGO='<svg class="g" viewBox="0 0 48 48" aria-hidden="true"><path fill="#EA4335" d="M24 9.5c3.5 0 6.6 1.2 9.1 3.6l6.8-6.8C35.8 2.4 30.3 0 24 0 14.6 0 6.6 5.4 2.7 13.3l7.9 6.1C12.5 13.6 17.8 9.5 24 9.5z"/><path fill="#4285F4" d="M46.1 24.6c0-1.6-.1-3.1-.4-4.6H24v9h12.4c-.5 2.9-2.2 5.3-4.6 6.9l7.4 5.8c4.3-4 6.9-9.9 6.9-17.1z"/><path fill="#FBBC05" d="M10.5 28.6c-.5-1.4-.8-3-.8-4.6s.3-3.2.8-4.6l-7.9-6.1C1 16.6 0 20.2 0 24s1 7.4 2.7 10.7l7.8-6.1z"/><path fill="#34A853" d="M24 48c6.5 0 11.9-2.1 15.9-5.8l-7.4-5.8c-2.1 1.4-4.8 2.3-8.5 2.3-6.2 0-11.5-4.1-13.4-9.8l-7.9 6.1C6.6 42.6 14.6 48 24 48z"/></svg>';
const ios=()=>/iPhone|iPad|iPod/.test(navigator.userAgent)||(navigator.platform==='MacIntel'&&navigator.maxTouchPoints>1);
const standalone=()=>navigator.standalone===true||matchMedia('(display-mode: standalone)').matches;
// in de app op het beginscherm van een iPhone blijft het Google-venster hangen: daar log je in met e-mail en wachtwoord
const iosApp=()=>ios()&&standalone();
const provs=()=>user?user.providerData.map(p=>p.providerId):[];
const viaGoogle=()=>provs().includes('google.com'), hasPw=()=>provs().includes('password');
const localCount=()=>shop.filter(i=>!i.done).length+stash.length;
const sharedLine=`<div class="card smwhat"><div><span class="lic" style="--c:#ff2d55">${ic('cart')}</span><span><b>Gedeeld</b>De recepten met ieders favorieten, de boodschappenlijst, de Stash, de Producten met voedingswaarde, de kassabonnen en de aanbiedingen. Scant iemand een product, dan staat het bij iedereen. Iedereen kan toevoegen, wijzigen en afvinken. Het staat online bewaard, dus het blijft er ook als je de app verwijdert: opnieuw inloggen is genoeg.</span></div><div><span class="lic" style="--c:#8e8e93">${ic('user')}</span><span><b>Alleen op je telefoon</b>De calorieënteller: wat je eet en drinkt, je sport, je gewicht en je gegevens.</span></div></div>`;

function open(){
  openPage(`${pageHead({back:'Ik',title:'Samen delen'})}<h1 class="ptitle">Samen delen</h1><div id="smroot"><p class="pmeta">Even laden…</p></div>`,{tab:'me'});
  $('rback').onclick=()=>showTab('me',{anim:'pop'});
  boot().then(paint,()=>{ if(!$('smroot')) return;
    $('smroot').innerHTML=`<div class="card emptyst"><div class="eic">${ic('cloud')}</div><b>Geen verbinding</b><p>Voor de eerste keer samen delen heb je internet nodig. Probeer het opnieuw als je online bent.</p><div class="pbtn"><button class="pri" id="smretry">Opnieuw proberen</button></div></div>`;
    $('smretry').onclick=open });
}
function paint(){
  const root=$('smroot'); if(!root||busy||!auth) return;
  if(!user) return loginView(root);
  if(st&&st.uid===user.uid) return houseView(root);
  if(invite) return joinView(root);
  if(!mine||mine.uid!==user.uid){ mine={uid:user.uid,loading:true}; root.innerHTML='<p class="pmeta">Even kijken of je al bij een huishouden hoort…</p>';
    findMine().then(h=>{mine={uid:user.uid,h}; if(h&&!localCount()) restore(h,false); paint()},e=>{mine={uid:user.uid,err:e};paint()}); return }
  if(mine.loading) return;
  if(mine.err){ const net=/timeout|unavailable|network/.test(String(mine.err.code||''));
    root.innerHTML=`<div class="card emptyst"><div class="eic">${ic(net?'cloud':'shield')}</div><b>${net?'Geen verbinding':'Dat lukte niet'}</b><p>${esc(errTxt(mine.err))}</p><div class="pbtn"><button class="pri" id="smretry">Opnieuw proberen</button></div></div>${accountFoot()}`;
    $('smretry').onclick=()=>{mine=null;paint()}; bindFoot(); return }
  if(mine.h) return restoreView(root,mine.h);
  createView(root);
}
// knoppen uitzetten terwijl iets loopt, en een foutmelding tonen als het misgaat
async function run(btn,fn,what){
  const e0=$('smerr'); if(e0) e0.textContent='';
  if(navigator.onLine===false){ if(e0) e0.textContent='Geen internet. Probeer het opnieuw als je online bent.'; return }
  busy=true; const txt=btn.innerHTML; btn.disabled=true; btn.classList.add('wait');
  try{ await fn(); busy=false; paint(); return true }
  catch(e){ console.warn('samen:',e); busy=false; btn.disabled=false; btn.classList.remove('wait'); btn.innerHTML=txt;
    if(e&&/popup-closed|cancelled-popup/.test(e.code||'')) return false;
    const el=$('smerr'); if(el) el.textContent=errTxt(e,what); return false }
}
function loginView(root){
  let mode='new';
  root.innerHTML=`<p class="pmeta">Deel de recepten, de boodschappenlijst, de Stash, de producten, de kassabonnen en de aanbiedingen met je huishouden. Wat je eet en je gewicht blijven alleen op je eigen telefoon.</p>
  ${invite?`<div class="card sminv"><span class="lic" style="--c:#ff2d55">${ic('users')}</span><div><b>Je bent uitgenodigd</b><span>voor ${esc(invite.name||'een huishouden')}. Log in om mee te doen.</span></div></div>`:''}
  ${st?`<div class="card sminv"><span class="lic" style="--c:#ff9500">${ic('users')}</span><div><b>Log opnieuw in</b><span>om weer mee te doen met ${esc(st.name||'je huishouden')}.</span></div></div>`:''}
  ${iosApp()?`<div class="card sminv" id="smgapp"><span class="lic" style="--c:#0a84ff">${ic('user')}</span><div><b>Log hier in met je e-mailadres</b><span>Inloggen met Google werkt niet in de app op je beginscherm. Heb je in Safari met Google ingelogd? Open de app dan in Safari, ga naar Ik > Samen delen en kies “Wachtwoord voor de app”. Daarna log je hier in met je e-mailadres en dat wachtwoord.</span></div></div>`:''}
  <div class="card smcard">
    ${iosApp()?'':`<button class="btn gbtn" id="smg">${GLOGO}Doorgaan met Google</button>
    <div class="smor"><span>of met e-mail</span></div>`}
    <div class="segc" id="smmode"><button data-m="new" class="on">Nieuw account</button><button data-m="old">Ik heb al een account</button></div>
    <div id="smnamew"><label for="smname">Je naam</label><input type="text" id="smname" class="shf" autocomplete="given-name" autocapitalize="words" placeholder="Zoals de anderen je zien"></div>
    <label for="smmail">E-mailadres</label><input type="email" id="smmail" class="shf" autocomplete="email" inputmode="email" autocapitalize="off" spellcheck="false">
    <label for="smpw">Wachtwoord</label><input type="password" id="smpw" class="shf" autocomplete="new-password" placeholder="Minstens 6 tekens">
    <p class="smerr" id="smerr" role="alert"></p>
    <button class="btn" id="smgo">Account maken</button>
    <button class="linkbtn smforgot" id="smforgot" hidden>Wachtwoord vergeten?</button>
  </div>
  ${iosApp()?`<p class="foot smhint"><button class="linkbtn" id="smg">Toch proberen met Google</button></p>`:''}
  <p class="note">Je blijft ingelogd, dus dit doe je maar één keer per telefoon.${standalone()?'':' Gebruik je de app vanaf je beginscherm? Log daar ook één keer in: Safari en de app op je beginscherm onthouden dit los van elkaar.'}</p>`;
  $('smmode').onclick=e=>{const b=e.target.closest('button');if(!b)return;mode=b.dataset.m;[...$('smmode').children].forEach(x=>x.classList.toggle('on',x===b));
    $('smnamew').hidden=mode!=='new'; $('smgo').textContent=mode==='new'?'Account maken':'Inloggen'; $('smforgot').hidden=mode==='new';
    $('smpw').setAttribute('autocomplete',mode==='new'?'new-password':'current-password'); $('smpw').placeholder=mode==='new'?'Minstens 6 tekens':''; $('smerr').textContent=''};
  $('smg').onclick=()=>run($('smg'),async()=>{const p=new U.GoogleAuthProvider();p.setCustomParameters({prompt:'select_account'});
    const go=U.signInWithPopup(auth,p); if(!iosApp()) return go;
    await Promise.race([go,new Promise((_,rej)=>setTimeout(()=>rej({code:'google-timeout'}),60000))])});
  // wie al een account heeft en opnieuw moet inloggen, begint meteen bij Ik heb al een account
  if(st||iosApp()) $('smmode').querySelector('[data-m=old]').click();
  const go=()=>{const name=$('smname').value.trim(), mail=$('smmail').value.trim(), pw=$('smpw').value;
    if(mode==='new'&&!name){$('smerr').textContent='Vul je naam in, zodat de anderen zien wie iets toevoegde.';$('smname').focus();return}
    run($('smgo'),async()=>{ if(mode==='new'){const c=await U.createUserWithEmailAndPassword(auth,mail,pw);await U.updateProfile(c.user,{displayName:name})} else await U.signInWithEmailAndPassword(auth,mail,pw) })};
  $('smgo').onclick=go; $('smpw').onkeydown=e=>{if(e.key==='Enter'){e.preventDefault();go()}};
  $('smforgot').onclick=()=>{const mail=$('smmail').value.trim(); if(!mail){$('smerr').textContent='Vul eerst je e-mailadres in.';$('smmail').focus();return}
    run($('smforgot'),async()=>{await U.sendPasswordResetEmail(auth,mail); toast('Kijk in je mail voor een link om een nieuw wachtwoord te kiezen.')})};
}
const accountFoot=()=>`<p class="foot smfoot">Ingelogd als ${esc(user.email||myName())}. <button class="linkbtn" id="smout">Uitloggen</button></p>`;
function bindFoot(){ if($('smout')) $('smout').onclick=async()=>{
  if(st&&!confirm('Uitloggen op deze telefoon? Je lijsten blijven staan, maar lopen niet meer mee tot je weer inlogt.')) return;
  stop(); setSt(null); mine=null; await U.signOut(auth); toast('Je bent uitgelogd.') } }
const mergeBox=()=>{const n=localCount(); return n?`<label class="smchk"><input type="checkbox" id="smmerge" checked><span>Zet mijn ${n} ${n===1?'product':'producten'} ook op de gedeelde lijsten</span></label>`:''};
function joinView(root){
  if(st&&invite.hid===st.hid){setInvite(null);return paint()}
  root.innerHTML=`<div class="card emptyst"><div class="eic">${ic('users')}</div><b>Doe mee met ${esc(invite.name||'dit huishouden')}</b><p>Je deelt dan de recepten, de boodschappenlijst, de Stash, de producten, de kassabonnen en de aanbiedingen met de anderen. Je eigen recepten, producten en bonnen gaan mee. Wat je eet en je gewicht blijven alleen op je telefoon.</p>
  ${mergeBox()}<p class="smerr" id="smerr" role="alert"></p><button class="btn" id="smjoin">Meedoen</button><button class="linkbtn" id="smnoinv" style="margin-top:8px">Niet meedoen</button></div>${accountFoot()}`;
  $('smjoin').onclick=()=>run($('smjoin'),async()=>{await joinHousehold(invite,!!($('smmerge')&&$('smmerge').checked)); toast('Welkom bij '+st.name+'!')},'join');
  $('smnoinv').onclick=()=>{setInvite(null);paint()}; bindFoot();
}
function restoreView(root,h){
  root.innerHTML=`<div class="card emptyst"><div class="eic">${ic('users')}</div><b>Je hoort bij ${esc(h.name)}</b><p>Op deze telefoon lopen de recepten, de boodschappenlijst, de Stash, de producten, de kassabonnen en de aanbiedingen nu ook mee.</p>${mergeBox()}<button class="btn" id="smrest">Verder</button></div>${accountFoot()}`;
  $('smrest').onclick=()=>{restore(h,!!($('smmerge')&&$('smmerge').checked));paint()}; bindFoot();
}
function createView(root){
  root.innerHTML=`<p class="pmeta">Maak een huishouden en nodig je familie uit met een link. Daarna zien jullie elkaars wijzigingen binnen een paar tellen.</p>
  <div class="card smcard"><label for="smhn">Naam van je huishouden</label><input type="text" id="smhn" class="shf" placeholder="Bijvoorbeeld: Thuis" autocapitalize="words" maxlength="40">
  <p class="smerr" id="smerr" role="alert"></p><button class="btn" id="smmk">Huishouden maken</button></div>
  <h2>Uitgenodigd?</h2><div class="card smcard"><label for="smpaste">Plak de uitnodiging uit WhatsApp</label><input type="text" id="smpaste" class="shf" placeholder="https://…#samen=…" autocapitalize="off" autocomplete="off" spellcheck="false">
  <p class="smerr" id="smerr2" role="alert"></p><button class="btn sec2" id="smpgo">Meedoen</button></div>
  ${sharedLine}
  <p class="note">Je recepten, boodschappenlijst, Stash, producten, kassabonnen en aanbiedingen gaan mee naar het huishouden.</p>${accountFoot()}`;
  $('smpgo').onclick=()=>{const m=String($('smpaste').value).match(/#samen=[^\s]+/); window.inviteHash=m?m[0]:'';
    if(readInvite()) paint(); else {$('smerr2').textContent='Dit is geen uitnodigingslink. Kopieer het hele bericht of de link uit WhatsApp.';$('smpaste').focus()}};
  $('smmk').onclick=()=>run($('smmk'),async()=>{await createHousehold($('smhn').value.trim().replace(/\s+/g,' ')||'Thuis'); toast('Je huishouden is klaar. Nodig nu je familie uit.')});
  bindFoot();
}
const COLORS=['#0a84ff','#ff9500','#af52de','#34c759','#ff2d55','#5856d6','#a2845e','#30b0c7'];
function houseView(root){
  const off=navigator.onLine===false, waiting=ALL.some(k=>pend[k])||Object.keys(pendP).length>0;
  const sync=off?'Zonder bereik. Wijzigingen gaan mee zodra je online bent.':!live?'Verbinden…':waiting?'Bezig met bijwerken…':'Alles is bijgewerkt.';
  const n=members.length||st.n||1;
  root.innerHTML=`<div class="card smhh"><span class="avatar">${ic('users')}</span><span class="t"><b>${esc(st.name||'Huishouden')}</b><span>${n} ${n===1?'lid':'leden'} · <i class="sync${off?' off':waiting||!live?' wait':''}"></i>${sync}</span></span></div>
  ${invite&&invite.hid!==st.hid?`<div class="card sminv"><span class="lic" style="--c:#ff9500">${ic('users')}</span><div><b>Uitnodiging voor ${esc(invite.name||'een ander huishouden')}</b><span>Je zit al in ${esc(st.name)}. Ga daar eerst uit om mee te doen.</span><button class="linkbtn" id="smnoinv">Negeren</button></div></div>`:''}
  ${ios()&&!standalone()?`<div class="card sminv" id="smapphint"><span class="lic" style="--c:#0a84ff">${ic('user')}</span><div><b>Gebruik je de app op je beginscherm?</b><span>${viaGoogle()&&!hasPw()?'Log daar ook in. Inloggen met Google werkt daar niet, dus stel eerst een wachtwoord in. Daarna log je in die app in met '+esc(user.email||'je e-mailadres')+' en dat wachtwoord.':'Open die app, ga naar Ik > Samen delen en log daar ook in'+(hasPw()?' met '+esc(user.email||'je e-mailadres')+' en je wachtwoord':'')+'. Safari en de app op je beginscherm onthouden dit los van elkaar.'}</span>${viaGoogle()&&!hasPw()?'<button class="linkbtn" id="smhintpw">Wachtwoord instellen</button>':''}</div></div>`:''}
  <h2>Leden</h2><div class="card lrows" id="smmem">${(members.length?members:[{uid:st.uid,name:st.me}]).map((m,i)=>`<div class="lrow smm"><span class="lic" style="--c:${COLORS[i%COLORS.length]}">${esc((m.name||'?').charAt(0).toUpperCase())}</span><span class="t">${esc(m.name||'Naamloos')}${m.uid===st.uid?' (jij)':''}<small>${m.uid===st.ownerUid?'Beheerder':'Lid'}</small></span>${st.owner&&m.uid!==st.uid?`<button class="linkbtn" data-rm="${esc(m.uid)}">Verwijder</button>`:''}</div>`).join('')}</div>
  <div class="pbtn"><button class="pri" id="sminv" data-link="${st.invite?esc(inviteLink()):''}">${ic('link')}Nodig iemand uit</button></div>
  <p class="foot smhint">Stuur de link via WhatsApp. Wie hem opent en inlogt, zit daarna in ${esc(st.name||'jullie huishouden')}.</p>
  ${xErr?`<p class="smerr">${xErr.code==='permission-denied'?'De Producten, kassabonnen en aanbiedingen worden nog niet gedeeld: de beheerder plakt de nieuwe beveiligingsregels (firestore.rules) in Firebase bij Firestore Database > Regels en kiest Publiceren. Tot die tijd blijven ze gewoon op je telefoon.':'De Producten, kassabonnen en aanbiedingen zijn nu niet bereikbaar. Ze blijven op je telefoon en gaan later mee.'}</p>`:''}
  ${sharedLine}
  <h2>Back-up</h2><div class="card lrows"><button class="lrow" id="smbk"><span class="lic" style="--c:#34c759">${ic('cloud')}</span><span class="t">Automatische back-up<small>${esc(bkLine())}</small></span>${ic('chevR','ch')}</button></div>
  <h2>Jij</h2><div class="card lrows"><button class="lrow" id="smren"><span class="t">Je naam</span><span class="v">${esc(st.me||myName())}</span></button>
  ${viaGoogle()&&user.email?`<button class="lrow" id="smsetpw"><span class="t">Wachtwoord voor de app<small>${hasPw()?'Ingesteld. Tik om een nieuw wachtwoord te kiezen':'Nodig voor de app op het beginscherm van je iPhone'}</small></span></button>`:''}
  ${st.owner?`<button class="lrow" id="smnew"><span class="t">Nieuwe uitnodigingslink<small>Oude links werken daarna niet meer</small></span></button>`:''}
  <button class="lrow danger" id="smleave"><span class="t">${st.owner?'Huishouden opheffen':'Uit het huishouden gaan'}</span></button></div>
  <p class="smerr" id="smerr" role="alert"></p>
  ${accountFoot()}`;
  $('sminv').onclick=shareInvite; bindFoot(); $('smbk').onclick=bkSheet;
  if($('smnoinv')) $('smnoinv').onclick=()=>{setInvite(null);paint()};
  $('smren').onclick=renameSheet;
  if($('smsetpw')) $('smsetpw').onclick=pwSheet; if($('smhintpw')) $('smhintpw').onclick=pwSheet;
  if($('smnew')) $('smnew').onclick=()=>{ if(!confirm('Een nieuwe link maken? Wie de oude link nog niet gebruikt heeft, heeft dan de nieuwe nodig.')) return;
    run($('smnew'),async()=>{await withTimeout(S.updateDoc(ref('households',st.hid),{invite:rnd(24)})); toast('Nieuwe uitnodigingslink gemaakt.')}) };
  $('smmem').onclick=e=>{const b=e.target.closest('[data-rm]'); if(!b) return; const m=members.find(x=>x.uid===b.dataset.rm); if(!m) return;
    if(!confirm((m.name||'Dit lid')+' uit het huishouden halen? Wie eruit gaat, houdt een kopie van de lijsten op de eigen telefoon.')) return;
    // meteen een nieuwe code, zodat een oude link niet meer werkt
    run(b,async()=>{await withTimeout(S.deleteDoc(ref('households',st.hid,'members',m.uid))); await withTimeout(S.updateDoc(ref('households',st.hid),{invite:rnd(24)})); toast((m.name||'Het lid')+' is uit het huishouden.')}) };
  $('smleave').onclick=()=>{
    if(st.owner){ if(!confirm('Het huishouden opheffen? De gedeelde lijsten verdwijnen online, voor iedereen. Ieder houdt een kopie op de eigen telefoon.')) return;
      run($('smleave'),async()=>{const name=st.name;await dissolve();toast(name+' is opgeheven. Je lijsten staan nog op je telefoon.')}) }
    else { if(!confirm('Uit '+st.name+' gaan? Je houdt een kopie van de lijsten op je telefoon.')) return;
      run($('smleave'),async()=>{const name=st.name;await leave();toast('Je bent uit '+name+'. Je lijsten staan nog op je telefoon.')}) }
  };
}
// Google-account: een wachtwoord erbij, zodat je in de app op je beginscherm kunt inloggen (Google werkt daar niet).
// Het blijft hetzelfde account, dus je huishouden komt daar vanzelf mee.
function pwSheet(){
  const had=hasPw();
  openSheet(`<h3 style="text-transform:none">${had?'Nieuw wachtwoord':'Wachtwoord voor de app'}</h3><p>Open daarna de app op je beginscherm, ga naar Ik > Samen delen en log in met ${esc(user.email)} en dit wachtwoord.</p>
  <input type="password" id="smnpw" class="shf" autocomplete="new-password" placeholder="Minstens 6 tekens"><p class="smerr" id="smpwerr" role="alert"></p><button class="btn" id="smnpwok">Bewaren</button>`);
  let again=false;
  // eerst koppelen; weigert Firebase dat omdat het e-mailadres al bij dit account hoort, dan het wachtwoord direct instellen
  const set=async pw=>{
    if(!hasPw()) try{ await U.linkWithCredential(user,U.EmailAuthProvider.credential(user.email,pw)); return }
      catch(e){ if(!/email-already-in-use|provider-already-linked|credential-already-in-use/.test(e.code||'')) throw e }
    await U.updatePassword(user,pw); await U.reload(user).catch(()=>{});
  };
  $('smnpwok').onclick=async()=>{
    const pw=$('smnpw').value, b=$('smnpwok'), er=$('smpwerr'); er.textContent='';
    if(pw.length<6){er.textContent='Kies een wachtwoord van minstens 6 tekens.';$('smnpw').focus();return}
    if(navigator.onLine===false){er.textContent='Geen internet. Probeer het opnieuw als je online bent.';return}
    b.disabled=true;
    try{
      if(again) await U.reauthenticateWithPopup(user,new U.GoogleAuthProvider());
      await set(pw);
      closeSheet(); toast('Wachtwoord bewaard. Log in de app op je beginscherm in met je e-mailadres en dit wachtwoord.'); paint();
    }catch(e){ console.warn('samen:',e); b.disabled=false;
      if(/popup-closed|cancelled-popup/.test(e.code||'')) return;
      if(String(e.code).includes('requires-recent-login')){again=true;b.textContent='Opnieuw inloggen met Google en bewaren'}
      er.textContent=errTxt(e) }
  };
}
function renameSheet(){
  openSheet(`<h3 style="text-transform:none">Je naam</h3><p>Zo zien de anderen wie iets op de lijst zette.</p><input type="text" id="smnm" class="shf" value="${esc(st.me||myName())}" autocapitalize="words" maxlength="30"><button class="btn" id="smnmok">Bewaren</button>`);
  $('smnmok').onclick=async()=>{const n=$('smnm').value.trim().replace(/\s+/g,' '); if(!n){$('smnm').focus();return}
    closeSheet(); st.me=n; setSt(st); paint();
    S.updateDoc(ref('households',st.hid,'members',st.uid),{name:n}).catch(lost); if(user) U.updateProfile(user,{displayName:n}).catch(()=>{}) };
}

// ----- supermarktaanbiedingen (aanbod.js): de GitHub Action zet ze elke ochtend in aanbod/meta en aanbod/<winkel>_<n> -----
// Alleen voor wie ingelogd is en bij een huishouden hoort; anders geeft dit {err:'login'}.
async function aanbodRead(ids){
  if(!st) return {err:'login'};
  try{
    await withTimeout(boot());
    if(!user||user.uid!==st.uid) return {err:'login'};
    const m=(await withTimeout(S.getDocFromServer(ref('aanbod','meta')))).data();
    if(!m) return {err:'leeg'};
    const want=(typeof ids==='function'?ids(m):ids)||[], docs={};
    await Promise.all(want.map(async id=>{ const d=(await withTimeout(S.getDocFromServer(ref('aanbod',id)),30000)).data(); if(d&&d.d) docs[id]=d.d }));
    return {meta:m,docs};
  }catch(e){ return {err:e&&e.code==='permission-denied'?'regels':'net'} }
}

// ----- naar buiten: shop.js stuurt wijzigingen door, nav.js opent het scherm -----
window.samen={
  push, open, aanbodRead,
  get uid(){return st&&st.uid||''},
  get me(){return st&&(st.me||myName())||''},
  // de leden, voor de favorieten per persoon: [{uid,name}]
  get members(){return st?(members.length?members:[{uid:st.uid,name:st.me||myName()}]).map(m=>({uid:m.uid,name:m.name||''})):[]},
  get on(){return !!st},
  get name(){return st&&st.name||''}
};
addEventListener('online',()=>{paint(); if(ready.recipes) getPhotos()}); addEventListener('offline',paint);
addEventListener('hashchange',()=>{ if(readInvite()) open() });
// terug na een tijd op de achtergrond: meteen opnieuw verbinden, zodat je de laatste stand ziet.
// De verbinding opnieuw opbouwen (in plaats van opnieuw beginnen) haalt alleen op wat er intussen veranderde.
document.addEventListener('visibilitychange',()=>{
  if(document.hidden){hiddenAt=Date.now();return}
  if(st&&user&&db&&unsub.shop&&hiddenAt&&Date.now()-hiddenAt>30000) S.disableNetwork(db).then(()=>S.enableNetwork(db)).catch(()=>start());
  hiddenAt=0;
});
// met een uitnodigingslink geopend, of eerder geopend maar nog niet meegedaan: meteen naar Samen delen
if(readInvite()||(invite&&!st)) open();
else if(st) boot().catch(()=>{});
