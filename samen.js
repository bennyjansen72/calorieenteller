// ---------- Samen delen: de boodschappenlijst en de Stash delen met je huishouden, via Firebase ----------
// Draait als module na de gewone scripts. Firebase wordt pas geladen als je het delen gebruikt of het scherm opent,
// dus wie niet deelt, merkt er niets van en de app blijft zonder internet werken zoals altijd.
// Gebruikt helpers uit app.js ($, esc, ic, load, save, toast, openSheet, closeSheet), nav.js (openPage, pageHead, showTab,
// renderMe, tab) en shop.js (shop, stash, applyRemote, canon, norm). Wat je eet, je gewicht en je profiel gaan nooit online.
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
const KINDS=['shop','stash'];
let U=null, S=null, auth=null, db=null, booting=null, user=null;
let st=load('cal.samen',null);         // bij welk huishouden deze telefoon hoort: {hid,name,uid,me,owner,ownerUid,invite,n}
let invite=load('cal.invite',null);    // een uitnodiging uit een link: {hid,code,name}
const remote={}, unsub={}, first={}, dirty={}, pend={}, sent={shop:new Map(),stash:new Map()};
let merge=null, members=[], unsubM=null, unsubH=null, mine=null, busy=false;

const setSt=v=>{st=v; if(v) save('cal.samen',v); else localStorage.removeItem('cal.samen')};
const setInvite=v=>{invite=v; if(v) save('cal.invite',v); else localStorage.removeItem('cal.invite')};
const listOf=k=>k==='shop'?shop:stash;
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
    // een kopie op de telefoon, zodat alles ook zonder bereik werkt en wijzigingen later meegaan
    db=S.initializeFirestore(app,{ignoreUndefinedProperties:true,localCache:S.persistentLocalCache({tabManager:S.persistentMultipleTabManager()})});
    if(EMU){U.connectAuthEmulator(auth,'http://127.0.0.1:'+(EMU.auth||9099),{disableWarnings:true});S.connectFirestoreEmulator(db,'127.0.0.1',EMU.firestore||8080)}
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
  const base=['households',st.hid];
  KINDS.forEach(k=>{
    first[k]=true;
    unsub[k]=S.onSnapshot(S.collection(db,...base,k),{includeMetadataChanges:true},snap=>onSnap(k,snap),lost);
  });
  unsubM=S.onSnapshot(S.collection(db,...base,'members'),snap=>{
    members=snap.docs.map(d=>({uid:d.id,...d.data()})).sort((a,b)=>(a.uid===st.ownerUid?-1:b.uid===st.ownerUid?1:0)||String(a.name||'').localeCompare(String(b.name||''),'nl'));
    if(st&&members.length&&st.n!==members.length){st.n=members.length;setSt(st)} paint();
  },lost);
  unsubH=S.onSnapshot(S.doc(db,...base),d=>{const h=d.data(); if(!h||!st) return;
    Object.assign(st,{name:h.name,ownerUid:h.owner,owner:h.owner===st.uid,invite:h.invite}); setSt(st); paint()},lost);
}
function stop(){
  KINDS.forEach(k=>{if(unsub[k])unsub[k](); unsub[k]=null; remote[k]=null; first[k]=true; pend[k]=false; sent[k].clear()});
  if(unsubM)unsubM(); if(unsubH)unsubH(); unsubM=unsubH=null; members=[]; merge=null;
}
function onSnap(k,snap){
  const byId=new Map(snap.docs.map(d=>{const x=d.data(); delete x.t; x.id=d.id; return [d.id,x]}));
  // wat deze telefoon net verstuurde gaat voor, tot het in een lijst van Firebase terugkomt (anders verspringt een vinkje even terug)
  for(const [id,c] of sent[k]){ const cur=byId.get(id); if((cur?canon(cur):null)===c){sent[k].delete(id);continue} if(c===null) byId.delete(id); else byId.set(id,JSON.parse(c)) }
  const items=[...byId.values()].sort((a,b)=>(a.o||0)-(b.o||0)||(a.id<b.id?-1:1));
  remote[k]=new Map(items.map(i=>[i.id,canon(i)]));
  const was=pend[k]; pend[k]=snap.metadata.hasPendingWrites; if(was!==pend[k]) paint();
  // de eerste keer en nog niets in de kopie van Firebase: wacht op de server in plaats van je eigen lijst leeg te maken
  if(first[k]&&snap.metadata.fromCache&&!snap.docs.length&&listOf(k).length) return;
  // net lid geworden of net aangemaakt: wacht op de lijst van de server en voeg dan je eigen producten toe
  if(merge&&merge[k]){
    if(snap.metadata.fromCache) return;
    const how=merge[k]; merge[k]=null; dirty[k]=false; first[k]=false;
    const have=new Set(items.filter(i=>k==='stash'||!i.done).map(i=>norm(i.name))), ids=new Set(items.map(i=>i.id));
    const own=how==='none'?[]:listOf(k).filter(i=>(how==='all'||!i.done)&&!ids.has(i.id)&&!have.has(norm(i.name)));
    applyRemote(k,items.concat(own)); push(k); return;
  }
  // iets gewijzigd voordat de gedeelde lijst geladen was: die wijzigingen gaan voor, er gaat niets verloren
  if(first[k]){ first[k]=false;
    if(dirty[k]){ dirty[k]=false; const loc=listOf(k), ids=new Set(items.map(i=>i.id));
      applyRemote(k,items.map(i=>loc.find(x=>x.id===i.id)||i).concat(loc.filter(x=>!ids.has(x.id)))); push(k,true); return }
  }
  applyRemote(k,items);
}
// ----- doorsturen: alleen wat echt veranderd is, per product, zodat twee mensen tegelijk kunnen afvinken -----
function push(k,keep){
  if(!st) return;
  if(!db||!user||!remote[k]||first[k]||(merge&&merge[k])){dirty[k]=true;return}
  const loc=listOf(k), r=remote[k], ops=[], ids=new Set(); let o=Date.now(), fix=false;
  loc.forEach(i=>{
    ids.add(i.id);
    if(i.o==null){i.o=o++;fix=true}
    if(!i.by){i.by=st.uid;i.byName=st.me||'';fix=true}
    const c=canon(i); if(r.get(i.id)===c) return;
    const {id,...data}=i; data.t=S.serverTimestamp(); ops.push(b=>b.set(ref('households',st.hid,k,id),data)); r.set(id,c); sent[k].set(id,c);
  });
  if(!keep) [...r.keys()].forEach(id=>{ if(!ids.has(id)){ops.push(b=>b.delete(ref('households',st.hid,k,id)));r.delete(id);sent[k].set(id,null)} });
  if(fix) try{save('cal.'+k,loc)}catch(e){}
  for(let i=0;i<ops.length;i+=450){const b=S.writeBatch(db); ops.slice(i,i+450).forEach(f=>f(b)); b.commit().catch(lost)}
}
function lost(e){
  console.warn('samen:',e&&e.code,e);
  if(e&&e.code==='permission-denied'&&st){
    const name=st.name; stop(); setSt(null); mine=null;
    toast('Je bent niet meer lid van '+(name||'het huishouden')+'. Je lijsten staan nog op deze telefoon.');
    paint(); if(typeof tab!=='undefined'&&tab==='me'&&$('pg-detail').hidden) renderMe();
  }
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
    'timeout':'Geen verbinding met Firebase. Controleer je internet en probeer het opnieuw.','unavailable':'Geen verbinding met Firebase. Controleer je internet en probeer het opnieuw.'
  })[c]||'Dat lukte niet'+(c?' ('+c+')':'')+'. Probeer het opnieuw.';
}
async function createHousehold(name){
  const hid=rnd(20), code=rnd(24), uid=user.uid, me=myName(), at=S.serverTimestamp();
  await withTimeout(S.setDoc(ref('households',hid),{name,owner:uid,invite:code,at}));
  await withTimeout(S.setDoc(ref('households',hid,'members',uid),{name:me,invite:code,at}));
  await withTimeout(S.setDoc(ref('users',uid),{hid}));
  setSt({hid,name,uid,me,owner:true,ownerUid:uid,invite:code,n:1});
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
  setSt({hid:inv.hid,name:h.name,uid,me,owner:h.owner===uid,ownerUid:h.owner,invite:h.invite});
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
  setSt({hid:h.hid,name:h.name,uid:user.uid,me:h.me||myName(),owner:h.owner===user.uid,ownerUid:h.owner,invite:h.invite});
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
    for(const k of ['shop','stash','recipes','photos']) await del((await withTimeout(S.getDocsFromServer(S.collection(db,'households',hid,k)))).docs.map(d=>d.ref));
  }catch(e){ start(); throw e }
  await withTimeout(S.deleteDoc(ref('households',hid,'members',uid)));
  await withTimeout(S.deleteDoc(ref('households',hid)));
  try{await withTimeout(S.setDoc(ref('users',uid),{hid:null}))}catch(e){}
  setSt(null); mine=null;
}
const inviteLink=()=>location.origin+location.pathname+'#samen='+st.hid+'.'+st.invite+'.'+encodeURIComponent(st.name||'');
async function shareInvite(){
  if(!st||!st.invite){toast('De uitnodigingslink is nog niet geladen. Probeer het zo opnieuw.');return}
  const url=inviteLink(), text='Doe je mee met “'+st.name+'” in de Calorieënteller? Dan delen we de boodschappenlijst en de Stash. Open deze link op je telefoon:\n'+url;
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
const standalone=()=>navigator.standalone===true||matchMedia('(display-mode: standalone)').matches;
const localCount=()=>shop.filter(i=>!i.done).length+stash.length;
const sharedLine=`<div class="card smwhat"><div><span class="lic" style="--c:#ff2d55">${ic('cart')}</span><span><b>Gedeeld</b>De boodschappenlijst en de Stash. Iedereen kan toevoegen en afvinken.</span></div><div><span class="lic" style="--c:#8e8e93">${ic('user')}</span><span><b>Alleen op je telefoon</b>Wat je eet, je sport, je gewicht en je gegevens.</span></div></div>`;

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
  root.innerHTML=`<p class="pmeta">Deel de boodschappenlijst en de Stash met je huishouden. Wat je eet en je gewicht blijven alleen op je eigen telefoon.</p>
  ${invite?`<div class="card sminv"><span class="lic" style="--c:#ff2d55">${ic('users')}</span><div><b>Je bent uitgenodigd</b><span>voor ${esc(invite.name||'een huishouden')}. Log in om mee te doen.</span></div></div>`:''}
  ${st?`<div class="card sminv"><span class="lic" style="--c:#ff9500">${ic('users')}</span><div><b>Log opnieuw in</b><span>om weer mee te doen met ${esc(st.name||'je huishouden')}.</span></div></div>`:''}
  <div class="card smcard">
    <button class="btn gbtn" id="smg">${GLOGO}Doorgaan met Google</button>
    <div class="smor"><span>of met e-mail</span></div>
    <div class="segc" id="smmode"><button data-m="new" class="on">Nieuw account</button><button data-m="old">Ik heb al een account</button></div>
    <div id="smnamew"><label for="smname">Je naam</label><input type="text" id="smname" class="shf" autocomplete="given-name" autocapitalize="words" placeholder="Zoals de anderen je zien"></div>
    <label for="smmail">E-mailadres</label><input type="email" id="smmail" class="shf" autocomplete="email" inputmode="email" autocapitalize="off" spellcheck="false">
    <label for="smpw">Wachtwoord</label><input type="password" id="smpw" class="shf" autocomplete="new-password" placeholder="Minstens 6 tekens">
    <p class="smerr" id="smerr" role="alert"></p>
    <button class="btn" id="smgo">Account maken</button>
    <button class="linkbtn smforgot" id="smforgot" hidden>Wachtwoord vergeten?</button>
  </div>
  <p class="note">Je blijft ingelogd, dus dit doe je maar één keer per telefoon.${standalone()?'':' Gebruik je de app vanaf je beginscherm? Log daar ook één keer in: Safari en de app op je beginscherm onthouden dit los van elkaar.'}</p>`;
  $('smmode').onclick=e=>{const b=e.target.closest('button');if(!b)return;mode=b.dataset.m;[...$('smmode').children].forEach(x=>x.classList.toggle('on',x===b));
    $('smnamew').hidden=mode!=='new'; $('smgo').textContent=mode==='new'?'Account maken':'Inloggen'; $('smforgot').hidden=mode==='new';
    $('smpw').setAttribute('autocomplete',mode==='new'?'new-password':'current-password'); $('smerr').textContent=''};
  $('smg').onclick=()=>run($('smg'),async()=>{const p=new U.GoogleAuthProvider();p.setCustomParameters({prompt:'select_account'});await U.signInWithPopup(auth,p)});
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
  root.innerHTML=`<div class="card emptyst"><div class="eic">${ic('users')}</div><b>Doe mee met ${esc(invite.name||'dit huishouden')}</b><p>Je deelt dan de boodschappenlijst en de Stash met de anderen. Wat je eet en je gewicht blijven alleen op je telefoon.</p>
  ${mergeBox()}<p class="smerr" id="smerr" role="alert"></p><button class="btn" id="smjoin">Meedoen</button><button class="linkbtn" id="smnoinv" style="margin-top:8px">Niet meedoen</button></div>${accountFoot()}`;
  $('smjoin').onclick=()=>run($('smjoin'),async()=>{await joinHousehold(invite,!!($('smmerge')&&$('smmerge').checked)); toast('Welkom bij '+st.name+'!')},'join');
  $('smnoinv').onclick=()=>{setInvite(null);paint()}; bindFoot();
}
function restoreView(root,h){
  root.innerHTML=`<div class="card emptyst"><div class="eic">${ic('users')}</div><b>Je hoort bij ${esc(h.name)}</b><p>Op deze telefoon lopen de boodschappenlijst en de Stash nu ook mee.</p>${mergeBox()}<button class="btn" id="smrest">Verder</button></div>${accountFoot()}`;
  $('smrest').onclick=()=>{restore(h,!!($('smmerge')&&$('smmerge').checked));paint()}; bindFoot();
}
function createView(root){
  root.innerHTML=`<p class="pmeta">Maak een huishouden en nodig je familie uit met een link. Daarna zien jullie elkaars wijzigingen binnen een paar tellen.</p>
  <div class="card smcard"><label for="smhn">Naam van je huishouden</label><input type="text" id="smhn" class="shf" placeholder="Bijvoorbeeld: Thuis" autocapitalize="words" maxlength="40">
  <p class="smerr" id="smerr" role="alert"></p><button class="btn" id="smmk">Huishouden maken</button></div>
  ${sharedLine}
  <p class="note">Je boodschappenlijst en Stash gaan mee naar het huishouden. Heb je een uitnodiging gekregen? Open dan die link op deze telefoon.</p>${accountFoot()}`;
  $('smmk').onclick=()=>run($('smmk'),async()=>{await createHousehold($('smhn').value.trim().replace(/\s+/g,' ')||'Thuis'); toast('Je huishouden is klaar. Nodig nu je familie uit.')});
  bindFoot();
}
const COLORS=['#0a84ff','#ff9500','#af52de','#34c759','#ff2d55','#5856d6','#a2845e','#30b0c7'];
function houseView(root){
  const off=navigator.onLine===false, waiting=pend.shop||pend.stash;
  const sync=off?'Zonder bereik. Wijzigingen gaan mee zodra je online bent.':waiting?'Bezig met bijwerken…':'Alles is bijgewerkt.';
  const n=members.length||st.n||1;
  root.innerHTML=`<div class="card smhh"><span class="avatar">${ic('users')}</span><span class="t"><b>${esc(st.name||'Huishouden')}</b><span>${n} ${n===1?'lid':'leden'} · <i class="sync${off?' off':waiting?' wait':''}"></i>${sync}</span></span></div>
  ${invite&&invite.hid!==st.hid?`<div class="card sminv"><span class="lic" style="--c:#ff9500">${ic('users')}</span><div><b>Uitnodiging voor ${esc(invite.name||'een ander huishouden')}</b><span>Je zit al in ${esc(st.name)}. Ga daar eerst uit om mee te doen.</span><button class="linkbtn" id="smnoinv">Negeren</button></div></div>`:''}
  <h2>Leden</h2><div class="card lrows" id="smmem">${(members.length?members:[{uid:st.uid,name:st.me}]).map((m,i)=>`<div class="lrow smm"><span class="lic" style="--c:${COLORS[i%COLORS.length]}">${esc((m.name||'?').charAt(0).toUpperCase())}</span><span class="t">${esc(m.name||'Naamloos')}${m.uid===st.uid?' (jij)':''}<small>${m.uid===st.ownerUid?'Beheerder':'Lid'}</small></span>${st.owner&&m.uid!==st.uid?`<button class="linkbtn" data-rm="${esc(m.uid)}">Verwijder</button>`:''}</div>`).join('')}</div>
  <div class="pbtn"><button class="pri" id="sminv" data-link="${st.invite?esc(inviteLink()):''}">${ic('link')}Nodig iemand uit</button></div>
  <p class="foot smhint">Stuur de link via WhatsApp. Wie hem opent en inlogt, zit daarna in ${esc(st.name||'jullie huishouden')}.</p>
  ${sharedLine}
  <h2>Jij</h2><div class="card lrows"><button class="lrow" id="smren"><span class="t">Je naam</span><span class="v">${esc(st.me||myName())}</span></button>
  ${st.owner?`<button class="lrow" id="smnew"><span class="t">Nieuwe uitnodigingslink<small>Oude links werken daarna niet meer</small></span></button>`:''}
  <button class="lrow danger" id="smleave"><span class="t">${st.owner?'Huishouden opheffen':'Uit het huishouden gaan'}</span></button></div>
  <p class="smerr" id="smerr" role="alert"></p>
  ${accountFoot()}`;
  $('sminv').onclick=shareInvite; bindFoot();
  if($('smnoinv')) $('smnoinv').onclick=()=>{setInvite(null);paint()};
  $('smren').onclick=renameSheet;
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
function renameSheet(){
  openSheet(`<h3 style="text-transform:none">Je naam</h3><p>Zo zien de anderen wie iets op de lijst zette.</p><input type="text" id="smnm" class="shf" value="${esc(st.me||myName())}" autocapitalize="words" maxlength="30"><button class="btn" id="smnmok">Bewaren</button>`);
  $('smnmok').onclick=async()=>{const n=$('smnm').value.trim().replace(/\s+/g,' '); if(!n){$('smnm').focus();return}
    closeSheet(); st.me=n; setSt(st); paint();
    S.updateDoc(ref('households',st.hid,'members',st.uid),{name:n}).catch(lost); if(user) U.updateProfile(user,{displayName:n}).catch(()=>{}) };
}

// ----- naar buiten: shop.js stuurt wijzigingen door, nav.js opent het scherm -----
window.samen={
  push, open,
  get uid(){return st&&st.uid||''},
  get on(){return !!st},
  get name(){return st&&st.name||''}
};
addEventListener('online',paint); addEventListener('offline',paint);
addEventListener('hashchange',()=>{ if(readInvite()) open() });
// met een uitnodigingslink geopend, of eerder geopend maar nog niet meegedaan: meteen naar Samen delen
if(readInvite()||(invite&&!st)) open();
else if(st) boot().catch(()=>{});
