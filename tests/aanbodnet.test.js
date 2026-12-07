// Online aanbiedingen, zonder browser: node tests/aanbodnet.test.js  (vanuit de map van de app)
// Test de vertaling van PrijsProfeet naar de app (aanbodnet.js) en het ophaalscript van de GitHub Action, met nagebootst internet.
// Alle data hier is verzonnen: echte data van PrijsProfeet hoort niet in een openbare repository.
const assert=require('assert'),crypto=require('crypto'),path=require('path');
const N=require('../aanbodnet.js');
const T='2026-12-07';
const P=(o)=>({product_id:'x1',name:'Halfvolle melk',brand:'Merk',price:1.09,original_price:1.29,multi_buy_quantity:null,multi_buy_price:null,quantity:'1 l',
  product_url:'https://www.voorbeeld.nl/p/1',retailer:'jumbo',promotion_type:'percentage',promotion_status:'active',promotional_keywords:[],valid_from:'2026-12-03',valid_until:'2026-12-09',
  unified_category:'zuivel-eieren',valid_until_estimated:null,loyalty_price:null,loyalty_program:null,loyalty_benefit:null,...o});

(async()=>{
  // ----- wat blijft er over -----
  assert(N.keep(P(),T),'gewone actie');
  assert(!N.keep(P({valid_until:'2026-12-06'}),T),'verlopen');
  assert(N.keep(P({promotion_status:'upcoming',valid_from:'2026-12-10',valid_until:'2026-12-16'}),T),'volgende week');
  assert(!N.keep(P({valid_from:'2026-12-30',valid_until:'2027-01-05'}),T),'te ver vooruit');
  assert(!N.keep(P({valid_until:null,valid_from:'2022-08-01'}),T),'al jaren "actie" zonder einddatum');
  assert(!N.keep(P({price:0.01}),T),'prijs van een cent is geen echte actie');
  assert(!N.keep(P({retailer:'delhaize'}),T),'Belgische winkel niet');
  assert(!N.keep(P({promotion_status:'historical'}),T),'oude prijs');

  // ----- de actie in woorden -----
  assert.strictEqual(N.label(P({promotional_keywords:['ACTIE','1 + 1 GRATIS']})),'1+1 gratis');
  assert.strictEqual(N.label(P({promotional_keywords:['2 VOOR 1.49']})),'2 voor 1,49');
  assert.strictEqual(N.label(P({promotional_keywords:['25% KORTING']})),'25% korting');
  assert.strictEqual(N.label(P({promotional_keywords:['50% Op=Op korting']})),'50% OP=OP korting');
  assert.strictEqual(N.label(P({promotion_type:'multi_buy',multi_buy_quantity:3,multi_buy_price:5})),'3 voor € 5,00');
  assert.strictEqual(N.label(P({promotion_type:'one_plus_one',price:0.69,original_price:1.39,multi_buy_quantity:2,multi_buy_price:1.39})),'1+1 gratis');
  assert.strictEqual(N.label(P({promotion_type:'one_plus_one',price:2,original_price:3,multi_buy_quantity:3,multi_buy_price:6})),'2+1 gratis');
  assert.strictEqual(N.label(P()),'16% korting');
  assert.strictEqual(N.label(P({original_price:null,promotion_type:null})),'Actie');

  // ----- per stuk -----
  assert.strictEqual(N.each(P({multi_buy_quantity:2,multi_buy_price:3})),1.5);
  assert.strictEqual(N.each(P({retailer:'aldi',price:0.79,multi_buy_quantity:2,multi_buy_price:null})),0.4,'Aldi: price is het hele setje');
  assert.strictEqual(N.each(P()),1.09);

  // ----- inpakken en uitpakken -----
  const o=N.unpack(N.pack(P({promotion_type:'multi_buy',multi_buy_quantity:2,multi_buy_price:2,price:1})),'jumbo');
  assert.strictEqual(o.s,'Jumbo'); assert.strictEqual(o.src,'net'); assert.deepStrictEqual(o.a,{t:'nvoor',n:2,p:2});
  assert.strictEqual(o.now,1); assert.strictEqual(o.was,1.29); assert.strictEqual(o.end,'2026-12-09'); assert.strictEqual(o.from,'2026-12-03');
  assert.strictEqual(o.url,'https://www.voorbeeld.nl/p/1'); assert.strictEqual(o.qty,'1 l');
  assert.strictEqual(N.unpack(N.pack(P({product_url:'javascript:alert(1)'})),'jumbo').url,'','alleen https-links');
  const lp=N.unpack(N.pack(P({retailer:'lidl',loyalty_price:0.89,loyalty_program:'Lidl Plus',loyalty_benefit:'checkout_price'})),'lidl');
  assert.strictEqual(lp.lp,0.89); assert.strictEqual(lp.lprog,'Lidl Plus');
  assert(!N.unpack(N.pack(P({loyalty_price:0.5,loyalty_benefit:'card_credit'})),'jumbo').lp,'tegoed op een kaart is geen korting nu');
  // de actieteksten uit de app
  const AP=require('../aanbodparse.js');
  assert.strictEqual(AP.actionText({...o,lab:'2 voor 2,00'}),'2 voor 2,00');
  assert.strictEqual(AP.actionText({lab:'16% korting',now:1.09,a:{t:'prijs'}}),'16% korting · € 1,09');
  assert.strictEqual(AP.effective(o,null).each,1);

  // ----- groeperen en in stukken -----
  const many=[];
  for(let i=0;i<3000;i++) many.push(P({product_id:'a'+i,name:'Product '+i+' '+'x'.repeat(100),retailer:i%3?'albert_heijn':'lidl'}));
  many.push(P({product_id:'a1',name:'Product 1 '+'x'.repeat(100),retailer:'albert_heijn'}));   // dubbel
  const by=N.group(many,T);
  assert.strictEqual(by.albert_heijn.length,2000,'dubbele eruit'); assert.strictEqual(by.lidl.length,1000);
  const cs=N.chunk(by.albert_heijn,200000);
  assert(cs.length>1&&cs.every(c=>JSON.stringify(c).length<=200000),'stukken passen');
  assert.strictEqual(cs.flat().length,2000);
  assert(N.isStale(Date.now()-27*36e5,Date.now())&&!N.isStale(Date.now()-3*36e5,Date.now()),'na een dag niet meer tonen');
  assert.deepStrictEqual(N.weekOf('2026-12-09'),{mon:'2026-12-07',sun:'2026-12-13'});

  // ----- het ophaalscript van de GitHub Action, met nagebootste PrijsProfeet en Firebase -----
  const S=await import(path.join(__dirname,'..','tools','aanbod-sync.mjs'));
  const {privateKey,publicKey}=crypto.generateKeyPairSync('rsa',{modulusLength:2048,privateKeyEncoding:{type:'pkcs8',format:'pem'},publicKeyEncoding:{type:'spki',format:'pem'}});
  const sa={project_id:'demo-x',client_email:'sync@demo-x.iam.gserviceaccount.com',private_key:privateKey,token_uri:'https://oauth2.googleapis.com/token'};
  // de sleutel ondertekent echt
  const j=S.jwt(sa,1000).split('.'); assert(crypto.verify('RSA-SHA256',Buffer.from(j[0]+'.'+j[1]),publicKey,Buffer.from(j[2].replace(/-/g,'+').replace(/_/g,'/'),'base64')),'JWT klopt');
  assert.strictEqual(JSON.parse(Buffer.from(j[1],'base64').toString()).scope,'https://www.googleapis.com/auth/datastore');
  const today=new Date().toLocaleDateString('sv-SE',{timeZone:'Europe/Amsterdam'});
  const plus=(d,n)=>{ const x=new Date(d+'T12:00:00Z'); x.setUTCDate(x.getUTCDate()+n); return x.toISOString().slice(0,10) };
  const api=[]; for(let i=0;i<250;i++) api.push(P({product_id:'p'+i,name:'Artikel '+i,retailer:['albert_heijn','jumbo','dirk'][i%3],valid_from:plus(today,-2),valid_until:plus(today,4)}));
  api.push(P({product_id:'oud',valid_until:plus(today,-1)}));
  const calls=[], commits=[]; let hits429=0;
  const res=(st,body,h={})=>({ok:st>=200&&st<300,status:st,headers:{get:k=>h[k.toLowerCase()]||null},json:async()=>body,text:async()=>JSON.stringify(body)});
  const fake=async(url,opt={})=>{
    calls.push(url);
    if(url.startsWith('https://www.prijsprofeet.nl/')){
      assert(!/bot|crawler|spider/i.test(opt.headers['user-agent']),'geen bot-naam in de User-Agent');
      const u=new URL(url), pg=+u.searchParams.get('page'), size=+u.searchParams.get('page_size');
      if(pg===2&&!hits429++) return res(429,{},{'retry-after':'0'});
      return res(200,{total:api.length,page:pg,page_size:size,products:api.slice((pg-1)*size,pg*size)});
    }
    if(url==='https://oauth2.googleapis.com/token'){ assert(/assertion=/.test(opt.body)); return res(200,{access_token:'tok'}) }
    if(url.endsWith('/aanbod/meta')&&!opt.method){ assert.strictEqual(opt.headers.authorization,'Bearer tok');
      return res(200,{fields:{s:{mapValue:{fields:{albert_heijn:{mapValue:{fields:{n:{integerValue:'5'},c:{integerValue:'3'}}}},spar:{mapValue:{fields:{c:{integerValue:'1'}}}}}}}}}) }
    if(url.endsWith(':commit')){ commits.push(JSON.parse(opt.body).writes); return res(200,{}) }
    throw new Error('onverwacht adres '+url);
  };
  const logs=[];
  // proefrit: niets schrijven
  const dry=await S.main({argv:['node','x','--dry'],env:{},fetch:fake,wait:0,log:m=>logs.push(m)});
  assert.strictEqual(Object.values(dry.by).flat().length,250,'verlopen actie eruit');
  assert.strictEqual(commits.length,0,'proefrit schrijft niets');
  assert.strictEqual(calls.filter(u=>u.includes('prijsprofeet')).length,4,'3 pagina\'s en één keer opnieuw na 429');
  // echt
  hits429=1;
  await assert.rejects(S.main({argv:['node','x'],env:{},fetch:fake,wait:0,log:()=>{}}),/FIREBASE_SA/);
  const r=await S.main({argv:['node','x'],env:{FIREBASE_SA:JSON.stringify(sa)},fetch:fake,wait:0,log:()=>{}});
  assert.strictEqual(commits.length,3,'stukken, meta, opruimen');
  const docs=commits[0].map(w=>w.update.name.split('/').pop()).sort();
  assert.deepStrictEqual(docs,['albert_heijn_0','dirk_0','jumbo_0']);
  assert(commits[0][0].update.name.startsWith('projects/demo-x/databases/(default)/documents/aanbod/'));
  const rows=JSON.parse(commits[0].find(w=>w.update.name.endsWith('jumbo_0')).update.fields.d.stringValue);
  assert.strictEqual(rows.length,83); assert.strictEqual(N.unpack(rows[0],'jumbo').s,'Jumbo');
  const meta=commits[1][0].update; assert(meta.name.endsWith('/aanbod/meta'),'meta als laatste');
  assert.strictEqual(meta.fields.s.mapValue.fields.jumbo.mapValue.fields.n.integerValue,'83');
  assert.deepStrictEqual(commits[2].map(w=>w.delete.split('/').pop()).sort(),['albert_heijn_1','albert_heijn_2','spar_0'],'oude stukken weg');
  assert.strictEqual(r.docs,3);
  // de sleutel zoals hij geplakt is: slimme aanhalingstekens, spaties, base64
  const js=JSON.stringify(sa);
  assert.strictEqual(S.readKey('  '+js+'\n').client_email,sa.client_email);
  assert.strictEqual(S.readKey(js.replace(/"/g,(m,i)=>i%2?'\u201C':'\u201D')).project_id,'demo-x','slimme aanhalingstekens');
  assert.strictEqual(S.readKey(Buffer.from(js).toString('base64')).project_id,'demo-x','base64');
  assert.throws(()=>S.readKey(js.slice(0,200)),/eindigt niet met \}/);
  assert.throws(()=>S.readKey('calorieenteller-84699-abc.json'),/begint niet met \{/);
  assert.throws(()=>S.readKey('{"type":"x"}'),/mist client_email/);
  assert(!/BEGIN|PRIVATE/.test((()=>{ try{ S.readKey(js.slice(0,-3)) }catch(e){ return e.message } })()),'foutmelding toont de sleutel niet');
  // te weinig binnen (storing): niets overschrijven
  commits.length=0; const keepApi=api.splice(0); api.push(...keepApi.slice(0,50));
  await assert.rejects(S.main({argv:['node','x'],env:{FIREBASE_SA:JSON.stringify(sa)},fetch:fake,wait:0,log:()=>{}}),/Te weinig/);
  assert.strictEqual(commits.length,0);
  console.log('aanbodnet: alles goed');
})().catch(e=>{ console.error(e); process.exit(1) });
