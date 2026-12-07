// ---------- foto's van recepten in IndexedDB ----------
// localStorage heeft maar zo'n 5 MB; IndexedDB heeft op een iPhone veel meer ruimte.
// In een recept staat dan 'idb:<id>'. De foto zelf (een data-URL) staat in de database en, voor snel tekenen, in IMG.
// Lukt IndexedDB niet, dan blijven foto's gewoon in het recept staan zoals vroeger.
const IMG=new Map(); let imgDB=null;
const isRef=s=>typeof s==='string'&&s.startsWith('idb:');
const isData=s=>typeof s==='string'&&s.startsWith('data:');
// geeft een bruikbare (en veilige) afbeelding terug voor wat er in een recept staat, of ''
function imgOf(s){ return safeImg(isRef(s)?IMG.get(s.slice(4))||'':s) }

function idbOpen(){
  return new Promise((ok,no)=>{
    if(!window.indexedDB) return no(new Error('geen IndexedDB'));
    const r=indexedDB.open('calorieenteller',1);
    r.onupgradeneeded=()=>r.result.createObjectStore('img');
    r.onsuccess=()=>ok(r.result); r.onerror=()=>no(r.error); r.onblocked=()=>no(new Error('geblokkeerd'));
  });
}
function idbRun(mode,fn){
  return new Promise((ok,no)=>{const tx=imgDB.transaction('img',mode);fn(tx.objectStore('img'));tx.oncomplete=()=>ok();tx.onerror=tx.onabort=()=>no(tx.error||new Error('afgebroken'))});
}
const imgPut=pairs=>idbRun('readwrite',st=>pairs.forEach(([k,v])=>st.put(v,k))).then(()=>pairs.forEach(([k,v])=>IMG.set(k,v)));
// een foto die van iemand anders in het huishouden komt: in de database, of alleen in het geheugen als die er niet is
const imgKeep=(id,d)=>imgDB?imgPut([[id,d]]).catch(()=>IMG.set(id,d)):Promise.resolve(IMG.set(id,d));
const imgDel=keys=>idbRun('readwrite',st=>keys.forEach(k=>st.delete(k))).then(()=>keys.forEach(k=>IMG.delete(k)));
function imgLoadAll(){
  return new Promise((ok,no)=>{const tx=imgDB.transaction('img'),c=tx.objectStore('img').openCursor();
    c.onsuccess=()=>{const cur=c.result;if(cur){IMG.set(String(cur.key),cur.value);cur.continue()}};tx.oncomplete=ok;tx.onerror=()=>no(tx.error)});
}
// zet de foto's van één recept in de database; geeft een kopie met verwijzingen terug (of het origineel als dat niet lukt)
async function storeRecipeImgs(r){
  if(!imgDB) return r;
  const put=[], ref=s=>{if(!isData(s)||!safeImg(s))return s;const id=rid();put.push([id,s]);return 'idb:'+id};
  const out={...r,img:ref(r.img),tpics:(r.tpics||[]).map(ref)};
  if(!put.length) return r;
  try{await imgPut(put);return out}catch(e){console.warn('foto opslaan in IndexedDB mislukt',e);return r}
}
// voor de back-up: verwijzingen weer vervangen door de foto's zelf, zodat het bestand compleet is
function inlineImgs(rs){
  if(!Array.isArray(rs)) return rs;
  const v=s=>isRef(s)?IMG.get(s.slice(4))||'':s;
  return rs.map(r=>({...r,img:v(r.img)||'',tpics:(r.tpics||[]).map(v).filter(Boolean)}));
}
// bij terugzetten: foto's eerst in de database, zodat localStorage niet volloopt
async function storeAllImgs(rs){
  await imgsReady; if(!imgDB||!Array.isArray(rs)) return rs;
  const out=[]; for(const r of rs) out.push(await storeRecipeImgs(r)); return out;
}
// opstarten: database openen, foto's laden, oude recepten verhuizen en losse foto's opruimen
const imgsReady=(async()=>{
  try{
    imgDB=await idbOpen(); await imgLoadAll();
    let moved=0;
    for(let i=0;i<recipes.length;i++){const r=recipes[i];if(isData(r.img)||(r.tpics||[]).some(isData)){const n=await storeRecipeImgs(r);if(n!==r){recipes[i]=n;moved++}}}
    if(moved) saveRecipes();
    const used=new Set(); recipes.forEach(r=>[r.img,...(r.tpics||[])].forEach(s=>{if(isRef(s))used.add(s.slice(4))}));
    load('cal.bonnen',[]).forEach(b=>{if(isRef(b.img))used.add(b.img.slice(4))}); // foto's van kassabonnen (bon.js)
    load('cal.aanbod',[]).forEach(o=>{if(isRef(o.img))used.add(o.img.slice(4))}); // foto's van aanbiedingen (aanbod.js)
    const loose=[...IMG.keys()].filter(k=>!used.has(k)); if(loose.length) await imgDel(loose);
    return true;
  }catch(e){ console.warn('IndexedDB niet beschikbaar; foto\'s blijven in het recept staan',e); imgDB=null; return false }
})();
// staat Recepten al open bij het starten, teken dan opnieuw zodra de foto's er zijn
imgsReady.then(()=>{ if(document.body.dataset.tab==='recipes'&&!document.body.classList.contains('indetail')) renderRecipes() });
