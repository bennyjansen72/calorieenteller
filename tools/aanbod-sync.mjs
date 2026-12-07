// Haalt elke ochtend de supermarktaanbiedingen op bij PrijsProfeet en zet ze in Firebase, voor de Calorieënteller.
// Draait in de GitHub Action .github/workflows/aanbiedingen.yml (Node 20, zonder extra pakketten).
//   FIREBASE_SA  de sleutel (JSON) van een serviceaccount van het Firebase-project, als geheim in GitHub
//   node tools/aanbod-sync.mjs            ophalen en in Firebase zetten
//   node tools/aanbod-sync.mjs --dry      alleen ophalen en tellen, niets wegschrijven
// Waarom via Firebase en niet als bestand op GitHub Pages: de voorwaarden van PrijsProfeet staan niet toe dat de data
// als openbaar bestand of in een openbare repository komt. In Firebase lezen alleen ingelogde leden van je huishouden mee.
// Volgens die voorwaarden mag je de lopende acties dagelijks via de lijst-endpoints ophalen; we blijven onder 30 per minuut.
import {createRequire} from 'module';
import {createSign} from 'crypto';
import {fileURLToPath} from 'url';
const require=createRequire(import.meta.url);
const N=require('../aanbodnet.js');

const API='https://www.prijsprofeet.nl/api/v1/products/promotional/all';
const UA='Calorieenteller/4.13 (+https://bennyjansen72.github.io/calorieenteller/)';
const FS='https://firestore.googleapis.com/v1';
const sleep=ms=>new Promise(r=>setTimeout(r,ms));
const todayNL=()=>new Date().toLocaleDateString('sv-SE',{timeZone:'Europe/Amsterdam'});

export async function fetchAll({fetch=globalThis.fetch,wait=2100,log=console.log,maxPages=400}={}){
  const out=[]; let page=1, pages=1;
  while(page<=pages&&page<=maxPages){
    let res, tries=0;
    for(;;){
      res=await fetch(`${API}?page_size=100&page=${page}`,{headers:{'user-agent':UA,accept:'application/json'}});
      if(res.status===429||res.status>=500){ if(++tries>5) throw new Error('PrijsProfeet antwoordt '+res.status);
        const ra=+(res.headers.get&&res.headers.get('retry-after'))||30; log(`  wacht ${ra}s (${res.status})`); await sleep(ra*1000*(wait?1:0)); continue }
      break;
    }
    if(!res.ok) throw new Error('PrijsProfeet antwoordt '+res.status+' op pagina '+page);
    const d=await res.json();
    if(!Array.isArray(d.products)) throw new Error('Onverwacht antwoord op pagina '+page);
    out.push(...d.products);
    pages=Math.max(1,Math.ceil((d.total||0)/(d.page_size||100)));
    if(page%20===0) log(`  pagina ${page}/${pages}`);
    page++; if(page<=pages) await sleep(wait);
  }
  return out;
}

// ----- Firebase: inloggen als serviceaccount en schrijven via de REST-API -----
const b64u=s=>Buffer.from(s).toString('base64').replace(/=+$/,'').replace(/\+/g,'-').replace(/\//g,'_');
export function jwt(sa,now=Math.floor(Date.now()/1000)){
  const head=b64u(JSON.stringify({alg:'RS256',typ:'JWT'}));
  const body=b64u(JSON.stringify({iss:sa.client_email,scope:'https://www.googleapis.com/auth/datastore',aud:sa.token_uri||'https://oauth2.googleapis.com/token',iat:now,exp:now+3600}));
  const sig=createSign('RSA-SHA256').update(head+'.'+body).sign(sa.private_key,'base64').replace(/=+$/,'').replace(/\+/g,'-').replace(/\//g,'_');
  return head+'.'+body+'.'+sig;
}
async function token(sa,fetch){
  const r=await fetch(sa.token_uri||'https://oauth2.googleapis.com/token',{method:'POST',headers:{'content-type':'application/x-www-form-urlencoded'},
    body:new URLSearchParams({grant_type:'urn:ietf:params:oauth:grant-type:jwt-bearer',assertion:jwt(sa)}).toString()});
  const d=await r.json(); if(!r.ok||!d.access_token) throw new Error('Inloggen bij Firebase lukt niet: '+(d.error_description||d.error||r.status));
  return d.access_token;
}
const val=v=>v==null?{nullValue:null}:typeof v==='number'?(Number.isInteger(v)?{integerValue:String(v)}:{doubleValue:v}):typeof v==='string'?{stringValue:v}
  :Array.isArray(v)?{arrayValue:{values:v.map(val)}}:{mapValue:{fields:Object.fromEntries(Object.entries(v).map(([k,x])=>[k,val(x)]))}};
const unval=v=>!v?null:'stringValue' in v?v.stringValue:'integerValue' in v?+v.integerValue:'doubleValue' in v?v.doubleValue:'nullValue' in v?null
  :'arrayValue' in v?(v.arrayValue.values||[]).map(unval):'mapValue' in v?Object.fromEntries(Object.entries(v.mapValue.fields||{}).map(([k,x])=>[k,unval(x)])):null;

export async function write(by,{sa,fetch=globalThis.fetch,log=console.log,day=todayNL(),now=Date.now()}){
  const pid=sa.project_id, root=`projects/${pid}/databases/(default)/documents`, tok=await token(sa,fetch);
  const H={authorization:'Bearer '+tok,'content-type':'application/json'};
  // wat er vorige keer stond, om oude stukken op te ruimen
  let prev={};
  const pr=await fetch(`${FS}/${root}/aanbod/meta`,{headers:H});
  if(pr.ok){ const d=await pr.json(); prev=unval(d.fields&&d.fields.s)||{} } else if(pr.status!==404) throw new Error('Firebase lezen lukt niet: '+pr.status);
  const docs=[], meta={};
  Object.entries(by).forEach(([s,rows])=>{ const cs=N.chunk(rows); meta[s]={n:rows.length,c:cs.length}; cs.forEach((c,i)=>docs.push({name:`${root}/aanbod/${s}_${i}`,fields:{d:val(JSON.stringify(c)),t:val(now)}})) });
  const del=[]; Object.entries(prev).forEach(([s,x])=>{ const keepN=meta[s]?meta[s].c:0; for(let i=keepN;i<((x&&x.c)||0);i++) del.push(`${root}/aanbod/${s}_${i}`) });
  // in delen van hooguit ~8 MB, de stukken eerst en de meta als laatste: de app leest pas als de meta zegt dat alles er is
  const commit=async writes=>{ const r=await fetch(`${FS}/${root}:commit`,{method:'POST',headers:H,body:JSON.stringify({writes})}); if(!r.ok) throw new Error('Firebase schrijven lukt niet: '+r.status+' '+(await r.text()).slice(0,300)) };
  let batch=[], size=0;
  for(const d of docs){ const s=JSON.stringify(d).length; if(batch.length&&(size+s>8e6||batch.length>=400)){ await commit(batch); batch=[]; size=0 } batch.push({update:d}); size+=s }
  if(batch.length) await commit(batch);
  await commit([{update:{name:`${root}/aanbod/meta`,fields:{t:val(now),day:val(day),bron:val(N.SOURCE),s:val(meta)}}}]);
  if(del.length) await commit(del.map(name=>({delete:name})));
  log(`  ${docs.length} documenten geschreven, ${del.length} oude weg`);
  return {docs:docs.length,del:del.length,meta};
}

// De sleutel zoals hij in GitHub geplakt is. Vergeeft wat er bij kopiëren vaak misgaat: spaties of aanhalingstekens eromheen,
// slimme aanhalingstekens (iPhone, Notities, Word), of de sleutel als base64. Zegt anders wat er mis is, zonder iets van de sleutel te tonen.
export function readKey(raw){
  let t=String(raw||'').replace(/^\uFEFF/,'').trim().replace(/^[`'"]+|[`'"]+$/g,'').trim();
  if(!t.startsWith('{')&&/^[A-Za-z0-9+/=\s]+$/.test(t)){ try{ const d=Buffer.from(t,'base64').toString('utf8').trim(); if(d.startsWith('{')) t=d }catch(e){} }
  t=t.replace(/[\u201C\u201D\u201E\u201F\u2033]/g,'"').replace(/[\u2018\u2019]/g,"'").replace(/\u00A0/g,' ');
  let sa=null; try{ sa=JSON.parse(t) }catch(e){}
  if(!sa||typeof sa!=='object'){
    const why=!t.startsWith('{')?'hij begint niet met {':!t.endsWith('}')?'hij eindigt niet met } (niet alles gekopieerd?)':'de tekst is beschadigd';
    throw new Error('FIREBASE_SA is geen geldige sleutel: '+why+' ('+t.length+' tekens). Plak de hele inhoud van het .json-bestand opnieuw.');
  }
  const miss=['client_email','private_key','project_id'].filter(k=>!sa[k]);
  if(miss.length) throw new Error('FIREBASE_SA mist '+miss.join(', ')+'. Gebruik de sleutel van Projectinstellingen > Serviceaccounts in Firebase.');
  return sa;
}

export async function main({argv=process.argv,env=process.env,fetch=globalThis.fetch,wait,log=console.log}={}){
  const dry=argv.includes('--dry'), day=todayNL();
  log('Aanbiedingen ophalen bij PrijsProfeet…');
  const all=await fetchAll({fetch,wait,log});
  const by=N.group(all,day), n=Object.values(by).reduce((a,r)=>a+r.length,0);
  log(`  ${all.length} acties binnen, ${n} bewaard voor ${Object.keys(by).length} winkels`);
  Object.entries(by).sort((a,b)=>b[1].length-a[1].length).forEach(([s,r])=>log(`   ${N.STORES[s].padEnd(18)} ${r.length}`));
  // veiligheid: bij een half antwoord niet de goede data van gisteren overschrijven
  if(n<200) throw new Error('Te weinig aanbiedingen ('+n+'): niets weggeschreven.');
  if(dry){ log('Proefrit: niets weggeschreven.'); return {by} }
  if(!env.FIREBASE_SA) throw new Error('Het geheim FIREBASE_SA ontbreekt in GitHub (Settings > Secrets and variables > Actions).');
  const sa=readKey(env.FIREBASE_SA);
  const r=await write(by,{sa,fetch,log,day});
  return {by,...r};
}

if(process.argv[1]===fileURLToPath(import.meta.url)) main().catch(e=>{ console.error('Mislukt: '+e.message); process.exit(1) });
