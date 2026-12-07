// ---------- Kassabon lezen: van herkende tekst naar winkel, datum, regels, korting en totaal ----------
// Losse functies zonder scherm, zodat ze ook buiten de app te testen zijn (node tests/bonparse.test.js).
// Invoer: de tekst van de bon, of de rijen die bonscan.js teruggeeft: [{t:tekst, c:zekerheid 0-100 van de bedragen, cn:zekerheid naam, i:rijnummer}].
// Uitvoer: {s:winkel, d:'jjjj-mm-dd', tot, sub, cnt, vd, l:[{n,o,q,p,k,e,w,ri}], chk}
//   q aantal (of kilo bij e:'kg'), p regelprijs, k korting op die regel, w: waarom je deze regel moet controleren, ri: rij op de foto,
//   m inhoud van één pak (u:'g' of 'ml'), st stuks per pak: uit de naam gehaald ('500G', '1,5L', '6X33CL', '10ST') of geleerd, anders leeg.
(function(root){
'use strict';
const r2=n=>Math.round(n*100)/100;
const STORES=[['Albert Heijn',/albert\s*heijn|\bah\.nl\b|^\W*ah\W*$/m],['Jumbo',/jumbo/],['Lidl',/\blidl\b/],['Aldi',/\baldi\b/],['Plus',/\bplus\b(?!\s*korting)/],['Dirk',/\bdirk\b/],
  ['Coop',/\bcoop\b/],['Vomar',/vomar/],['Hoogvliet',/hoogvliet/],['DekaMarkt',/deka\s*markt/],['Spar',/\bspar\b/],['Jan Linders',/jan\s*linders/],['Poiesz',/poiesz/],['Picnic',/picnic/],['Ekoplaza',/ekoplaza/],
  ['Albert Heijn',/\bbonuskaart\b|\bbonus box\b|\bah\b/]];
function storeOf(text){
  const low=String(text||'').toLowerCase(), head=low.split('\n').slice(0,8).join('\n');
  for(const [n,re] of STORES) if(re.test(head)) return n;
  for(const [n,re] of STORES) if(re.test(low)) return n;
  return '';
}
function dateOf(text){
  const t=String(text||'').replace(/(\d)\s*[oO]\b/g,'$10');
  const re=/(?:^|[^\d])(\d{1,2})\s*[-\/.]\s*(\d{1,2})\s*[-\/.]\s*(20\d{2}|\d{2})(?!\d)/g; let m;
  while((m=re.exec(t))){
    const d=+m[1], mo=+m[2], y=m[3].length===2?2000+ +m[3]:+m[3];
    if(d>=1&&d<=31&&mo>=1&&mo<=12&&y>=2015&&y<=2099) return y+'-'+String(mo).padStart(2,'0')+'-'+String(d).padStart(2,'0');
  }
  return '';
}

// ---------- één rij opschonen: typische leesfouten in bedragen herstellen ----------
const DIG={a:'4',A:'4',O:'0',o:'0',D:'0',Q:'0',I:'1',l:'1','|':'1','!':'1',i:'1',L:'1',Z:'2',z:'2',S:'5',s:'5',B:'8',G:'6',b:'6',g:'9',q:'9'};
const toDig=s=>s.replace(/[aAOoDQIl|!iLZzSsBGbgq]/g,c=>DIG[c]);
function fixRow(t){
  let s=' '+String(t||'').replace(/[€]/g,' ').replace(/[“”"‘’`´]/g,"'").replace(/[–—~_]/g,'-').replace(/\s+/g,' ')+' ';
  // komma of punt los van de cijfers: '1, 78' '1 ,78' '0 . 20'
  s=s.replace(/(\d)\s*([,.])\s+(\d{2})(?=[\s\-A-Da-d]|$)/g,'$1$2$3').replace(/(\d)\s+([,.])(\d{2})(?=[\s\-A-Da-d]|$)/g,'$1$2$3');
  // letters die op cijfers lijken, maar alleen in iets dat duidelijk een bedrag is: 'O,89' '1,1O' '2,4g' 'l,19'
  s=s.replace(/(^|\s)(-?)([0-9OoDQIlSB|]{1,3}) ?([,.]) ?([0-9OoDQIlSBgZ]{2})(-?)(?=[\sA-D]|$)/g,(m,a,neg,x,sep,y,neg2)=>{
    if(!/\d/.test(x+y)) return m; return a+neg+toDig(x)+','+toDig(y)+neg2 });
  s=s.replace(/(\d)\s?([,.])\s(\d{3})\s?(?=k)/gi,'$1$2$3');
  // gewicht: 'o,412K6G' '0.555 kq'
  s=s.replace(/(^|\s)([0-9Oo])[,.]([0-9OoSBAa]{3})\s*k\s*[a-z0-9]?[g6q9]\b/gi,(m,a,x,y)=>a+toDig(x)+','+toDig(y)+' kg ');
  // aantal x prijs: '2x 0,89', '2 X 0,89', '2 * 0,89'
  s=s.replace(/(^|\s)(\d{1,3})\s*[xX×*]{1,2}\s*(?=\d)/g,'$1$2 x ');
  // aanhalingsteken of streepje vlak voor een bedrag is meestal een verkeerd gelezen min
  s=s.replace(/(^|\s)['^](?=\d{1,4},\d{2}(\s|$))/g,'$1-');
  // min-teken achter of los voor het bedrag: '1,14-' '- 0,20'
  s=s.replace(/(^|\s)-\s+(\d{1,4},\d{2})(?=\s)/g,'$1-$2').replace(/(\s)(\d{1,4},\d{2})-(?=\s)/g,'$1-$2');
  s=s.replace(/(^|\s)[|!¦:;.,'`^°«»&]+(?=\s|$)/g,'$1');
  return s.replace(/\s+/g,' ').trim();
}
const isAmt=w=>/^-?\d{1,4}[.,]\d{2}-?[A-Da-d]?$/.test(w);
const amtVal=w=>{const neg=/^-|-[A-Da-d]?$/.test(w);const v=parseFloat(w.replace(/[^0-9.,]/g,'').replace(',','.'));return neg?-v:v};
const isJunk=w=>w.length<=3&&!/\d/.test(w)&&!/^(ah|kg|st|g|l|ml|cl|x)$/i.test(w);

// rij uiteenhalen: voorloop (aantal), naam, bedragen aan het eind
function split(t){
  const w=t.split(' ').filter(Boolean); let end=w.length;
  // rommel achteraan (btw-letter, randjes van de foto): hooguit drie korte woordjes zonder cijfers
  let j=end; while(j>1&&end-j<3&&isJunk(w[j-1])) j--; if(j<end&&isAmt(w[j-1])) end=j;
  const amts=[]; let i=end;
  while(i>0&&isAmt(w[i-1])){amts.unshift(amtVal(w[i-1]));i--}
  // los 'EUR' of 'EUR/kg' tussen de bedragen
  return {w,amts,head:w.slice(0,i)};
}
// een bedrag zonder komma aan het eind ('020' '119'), als er niets anders staat
function looseAmt(t){
  const m=t.match(/^(.*[a-zà-ÿ].*?)\s(-?)(\d{3,4})(-?)((?:\s[^\s\d]{1,3}){0,2})$/i); if(!m) return null;
  const d=m[3]; if(d.length===4&&d[0]!=='0'&&+d>2999) return null;
  return {t:m[1]+' '+m[2]+d.slice(0,-2)+','+d.slice(-2)+m[4]};
}

// ---------- wat voor rij is het ----------
const RX={
  sub:/\bsub\s*-?\s*tota+l|\bsubtot/,
  total:/^\W{0,3}(\S{1,3}\s+)?(totaal|te betalen|totaal te betalen|eindtotaal|te voldoen|total|tota+l\s*eur|bedrag)\b/,
  notTotal:/voordeel|korting|bespaar|aantal|artikel|btw|punten|zegel|spaar/,
  pay:/^\W{0,3}(\S{1,2}\s+)?(pinnen|pin\b|gepind|betaald|betaling|contant|maestro|v ?pay|visa|mastercard|debit|apple ?pay|creditcard|cadeaukaart|wisselgeld|terug)/,
  saved:/uw voordeel|je voordeel|totaal voordeel|voordeel totaal|bespaard|bespaart|totale korting|korting totaal|u bespaart|waarvan/,
  skip:/\bbtw\b|\bbtw%|kassa(?!korting)|terminal|transactie|bonnr|bon nr|bonnummer|klant|bedankt|tot ziens|graag tot|www\.|\.nl\b|\.com\b|\btel\b|telefoon|\bkvk\b|filiaal|openingstijd|air ?miles|zegel|punten|bespaar|artikelen|^\W*aantal\b|omschrijving|autoris|auth\.? ?code|merchant|\bpoi\b|periode|leesmethode|kaartnr|kaart\b|bonuskaart|bonus box|token|\bcard\b|\bnetto\b|\bbruto\b|vragen over|^\W*eur\W*$|^\W*prijs|bedrag\s*$|datum|^\W*tijd\b|kassabon|ontvangst|\bgmbh\b|\bb\.?v\.?\b/,
  disc:/bonus|korting|actie|voordeel|aanbieding|\d+\s*%|2e\s*(halve|gratis)|halve prijs|gratis|stapel|coupon|kortingsbon|prijsvoordeel|lidl plus|plus voordeel|extra|kassakorting|\bkort\b|\bkrt\b/,
  ret:/statiegeld\s*(bon|retour)|retour|emballage|leeggoed|inname/,
  qty:/^(?:\S{1,2} )?(\d{1,3}) x (\d{1,4},\d{2})(?:\s.*)?$/,
  kg:/(\d,\d{3}) kg x (\d{1,4},\d{2})/
};
const DISCW=/\b(bonus|korting|actie|voordeel|aanbieding|prijsvoordeel|kassakorting|coupon|kortingsbon|lidl plus|plus|extra|stapel|halve prijs|2e halve prijs|2e gratis|gratis|\d+\s*%|kort|krt|op|de|het)\b/g;

// ---------- namen ----------
function cleanName(s){
  s=String(s||'').replace(/(^|\s)[-_]+(?=[a-z])/gi,'$1').replace(/[*#_~=<>"'|\\\[\]{}]+/g,' ').replace(/^[^a-z0-9à-ÿ]+/i,'').replace(/\s+[A-Da-d]$/,'').replace(/\s+/g,' ').trim();
  // losse rommel vooraan: één letter of teken voor de echte naam ('a 1 statiegeld', 'b coca cola')
  s=s.replace(/^(?:[^\s\d]\s+)(?=\S{2,})/,'');
  if(s&&s===s.toUpperCase()) s=s.toLowerCase();
  return s.charAt(0).toUpperCase()+s.slice(1);
}
const nkey=s=>String(s||'').toLowerCase().normalize('NFD').replace(/[̀-ͯ]/g,'').replace(/[^a-z0-9 ]/g,' ').replace(/\s+/g,' ').trim();
const STOPW=new Set(['ah','jumbo','lidl','plus','de','het','een','en','met','van','per','st','stuks']);
const ntoks=s=>nkey(s).split(' ').filter(w=>w.length>1&&!STOPW.has(w)&&!/^\d+$/.test(w));
function nameScore(a,b){
  const x=ntoks(a), y=ntoks(b); if(!x.length||!y.length) return 0;
  const sim=(u,v)=>u===v||(u.length>=3&&v.startsWith(u))||(v.length>=3&&u.startsWith(v))||(u.length>=4&&v.length>=4&&lev(u,v)<=Math.max(1,Math.floor(Math.min(u.length,v.length)/4)));
  return x.filter(u=>y.some(v=>sim(u,v))).length/x.length;
}
function lev(a,b){
  const m=a.length,n=b.length; if(Math.abs(m-n)>3) return 9; let p=Array.from({length:n+1},(_,i)=>i);
  for(let i=1;i<=m;i++){const c=[i];for(let j=1;j<=n;j++)c[j]=Math.min(p[j]+1,c[j-1]+1,p[j-1]+(a[i-1]===b[j-1]?0:1));p=c}
  return p[n];
}

// ---------- inhoud van een pak uit de tekst: gram of ml en het aantal stuks ----------
const UF={kg:[1000,'g'],kilo:[1000,'g'],g:[1,'g'],gr:[1,'g'],gram:[1,'g'],l:[1000,'ml'],lt:[1000,'ml'],ltr:[1000,'ml'],liter:[1000,'ml'],ml:[1,'ml'],cl:[10,'ml'],dl:[100,'ml']};
const UNIT='(kg|kilo|gram|gr|g|liter|ltr|lt|l|ml|cl|dl)(?![a-z])', NUM='(\\d+(?:\\.\\d+)?)', PRE='(?:^|[^\\d.])';
const RX_MULTI=new RegExp(PRE+'(\\d{1,2})\\s*[x×*]\\s*'+NUM+'\\s*'+UNIT), RX_SIZE=new RegExp(PRE+NUM+'\\s*'+UNIT),
  RX_ST=/(?:^|[^\d.])(\d{1,3})\s*-?\s*(st|stk|stuks?|pcs|pack|pak|rol|rollen|tabs|zakjes|eieren)(?![a-z])/;
function sizeFrom(text){
  const s=' '+String(text||'').toLowerCase().replace(/(\d)\s*,\s*(\d)/g,'$1.$2')+' ', out={};
  let m=s.match(RX_MULTI);
  if(m){ const f=UF[m[3]], v=Math.round(+m[1]*+m[2]*f[0]); if(+m[1]>1&&v>0&&v<=50000){ out.st=+m[1]; out.m=v; out.u=f[1]; return out } }
  m=s.match(RX_SIZE);
  if(m){ const f=UF[m[2]], v=Math.round(+m[1]*f[0]); if(v>=5&&v<=50000){ out.m=v; out.u=f[1] } }
  m=s.match(RX_ST); if(m&&+m[1]>1&&+m[1]<=500) out.st=+m[1];
  return out;
}

// ---------- de bon lezen ----------
function parseReceipt(input,opts){
  opts=opts||{};
  const alias=opts.alias||{}, rows=(Array.isArray(input)?input:String(input||'').replace(/\r/g,'').split('\n').map((t,i)=>({t,i})))
    .map((r,i)=>({...r,i:r.i==null?i:r.i,raw:r.t,t:fixRow(r.t)})).filter(r=>r.t);
  const text=rows.map(r=>r.raw).join('\n');
  const lines=[], tots=[], pays=[]; let plab=null, sub=null, cnt=null, vd=null, prev=null, pend=null, pendQty=null, done=false, started=false, afterSub=false;
  // heeft deze bon een kolom met aantallen vooraan (zoals Albert Heijn)?
  const lead=rows.filter(r=>/[a-z]{3}/i.test(r.t)&&split(r.t).amts.length&&/^\W?\s?\d{1,2}\s+[a-z]/i.test(r.t)).length;
  const items=rows.filter(r=>/[a-z]{3}/i.test(r.t)&&split(r.t).amts.length).length;
  const qcol=/aantal\s+omschrijving/i.test(text)||(items>=4&&lead>=items*.5);
  const add=(o,r,why)=>{const l={o:o.n,n:o.n,q:o.q||1,p:o.p,k:0,e:o.e||'',ri:r?r.i:null};const w=[];
    if(why) w.push(why); if(r&&r.c!=null&&r.c<70) w.push('bedrag slecht leesbaar'); if(r&&r.cn!=null&&r.cn<55) w.push('naam slecht leesbaar');
    if(w.length) l.w=w.join(', '); lines.push(l); prev=l; return l};
  const flag=(l,why)=>{l.w=l.w?l.w+', '+why:why};

  for(const r of rows){
    let t=r.t, low=t.toLowerCase(), sp=split(t), why='';
    if(!sp.amts.length&&!RX.qty.test(t)){ const la=looseAmt(t); if(la&&(RX.disc.test(low)||RX.total.test(low)||RX.sub.test(low)||started)){ t=la.t; low=t.toLowerCase(); sp=split(t); why='komma niet gelezen' } }
    let as=sp.amts, last=as.length?as[as.length-1]:null; const letters=(t.match(/[a-zà-ÿ]/gi)||[]).length;
    // 'TOTAAL' en het bedrag op twee rijen gelezen: het bedrag hoort bij het woord erboven
    if(plab&&letters<2&&last!=null){ t=plab+' '+t; low=t.toLowerCase(); }
    else if(plab&&letters>=2) plab=null;
    if(!as.length&&(RX.sub.test(low)||(RX.total.test(low)&&!RX.notTotal.test(low))||RX.pay.test(low)||RX.saved.test(low))&&!/waarvan/.test(low)){ plab=t; continue }
    plab=null;
    if(RX.sub.test(low)){ if(last!=null){sub=Math.abs(last); const m=t.match(/^\W?\s?(\d{1,3})\s/); if(m) cnt=+m[1]} afterSub=true; pend=null; continue }
    if(RX.total.test(low)&&!RX.notTotal.test(low)){ if(last!=null){tots.push(Math.abs(last));done=true} pend=null; continue }
    if(RX.pay.test(low)){ if(last!=null&&started) pays.push(Math.abs(last)); if(started) done=true; pend=null; continue }
    if(RX.saved.test(low)){ if(last!=null&&!/waarvan/.test(low)) vd=Math.abs(last); pend=null; continue }
    if(done) continue;
    if(RX.ret.test(low)&&last!=null){ add({n:cleanName(sp.head.join(' '))||'Statiegeld retour',p:-Math.abs(last)},r,why); started=true; pend=null; continue }
    if(RX.skip.test(low)){ pend=null; continue }
    if(last===0) continue;
    // gewicht: 0,555 kg x 1,99 (per kg)
    let m=t.match(RX.kg);
    if(m&&!/[a-z]{4}/i.test(t.replace(/eur|kg/gi,''))){ const q=+m[1].replace(',','.'), u=+m[2].replace(',','.'), p=as.length&&Math.abs(last-u)>.001?Math.abs(last):r2(q*u);
      if(pend){add({n:pend,q,e:'kg',p},r,why);pend=null}
      else if(prev&&!prev.e&&prev.q===1){prev.q=q;prev.e='kg';if(!prev.p)prev.p=p}
      started=true; continue }
    // aantal op een eigen regel: 2 x 0,89 (soms met het regeltotaal erachter)
    m=t.match(RX.qty);
    if(m&&letters<=4){ const q=+m[1], u=+m[2].replace(',','.'), p=as.length>1?Math.abs(last):r2(q*u);
      if(pend){add({n:pend,q,p},r,why);pend=null}
      else if(prev&&Math.abs(prev.p-p)<.011&&prev.q===1){prev.q=q}
      else if(prev&&Math.abs(prev.p-u)<.011&&prev.q===1&&!afterSub){prev.q=q;prev.p=p}
      else if(as.length>1) add({n:'Product ('+q+' × '+m[2]+')',q,p},r,'naam niet gelezen');
      else pendQty={q,p};
      started=true; continue }
    // korting of bonus: hoort bij een product
    const neg=as.some(a=>a<0);
    if(last!=null&&(RX.disc.test(low)||(neg&&letters>=2))&&started){
      const a=Math.abs(last), nm=nkey(sp.head.join(' ')).replace(DISCW,' ').trim();
      let best=null, bs=0;
      if(nm.length>=3) lines.forEach(l=>{ if(l.p<=0) return; const s=nameScore(nm,l.o)+(l.k?-.01:0); if(s>bs&&a<=l.p+.001){bs=s;best=l} });
      if(!(bs>=.5)) best=(!afterSub&&prev&&prev.p>0&&a<=prev.p+.001&&prev===lines[lines.length-1])?prev:null;
      if(best){ best.k=r2((best.k||0)+a); if(r.c!=null&&r.c<70) flag(best,'korting slecht leesbaar'); if(why) flag(best,why) }
      else add({n:/bbox|bonus ?box/i.test(low)?'Bonus Box':(cleanName(sp.head.join(' '))||'Korting'),p:-a},r,why||(/bbox|bonus ?box/i.test(low)?'':'korting zonder product'));
      pend=null; continue }
    if(letters>=2&&as.length){
      let head=sp.head.slice(), q=1, e='', qw='', fixP=null;
      // 'Volkoren brood 2 x 0,75 1,50'
      const xi=head.indexOf('x'); let unit=null;
      if(xi>0&&/^\d{1,3}$/.test(head[xi-1])&&as.length>=2&&head.length===xi+1){ q=+head[xi-1]; unit=as[as.length-2]; head=head.slice(0,xi-1) }
      // aantal of gewicht vooraan
      const lead=[]; while(head.length>1&&(/^\d{1,3}$/.test(head[0])||/^\d,\d{3}$/.test(head[0])||head[0]==='kg'||(isJunk(head[0])&&/^\d/.test(head[1]||''))||/^(\d,)?\d{3}kg$/i.test(head[0]))) lead.push(head.shift());
      const kgm=lead.join(' ').match(/(\d,\d{3}|\b\d{3}(?=kg))\s*kg/i);
      if(kgm){ q=kgm[1].includes(',')?+kgm[1].replace(',','.'):+kgm[1]/1000; e='kg'; if(!kgm[1].includes(',')) qw='gewicht nagaan' }
      else { const ints=lead.filter(x=>/^\d{1,3}$/.test(x)).map(Number), qi=ints.length?ints[ints.length-1]:null;
        if(qi!=null&&qi>=1&&qi<=99){ const u2=as.length>=2?as[as.length-2]:null;
          if(u2!=null&&Math.abs(u2*qi-last)<.011) {q=qi;unit=u2}
          else if(u2!=null&&qi>1&&variants(last).includes(r2(u2*qi))) {q=qi;unit=u2;fixP=r2(u2*qi);qw='bedrag verbeterd van '+last.toFixed(2).replace('.',',')+' (aantal × prijs)'}
          else if(u2!=null&&qi>1&&variants(u2).some(v=>Math.abs(v*qi-last)<.011)) {q=qi;unit=u2}
          else if(qcol) {q=qi; if(qi>1&&as.length<2) qw='aantal nagaan'} } }
      let name=cleanName(head.join(' '));
      if(name.replace(/[^a-z]/gi,'').length<2){ if(pend) name=pend; else continue }
      let p=fixP!=null?fixP:last;
      if(unit==null&&as.length>1&&q===1){ const u=as[as.length-2], k=p/u; if(u>0&&k>=2&&Math.abs(k-Math.round(k))<.03&&Math.round(k)<=50) q=Math.round(k) }
      if(pendQty&&q===1&&Math.abs(pendQty.p-p)<.011){ q=pendQty.q } pendQty=null;
      if(pend&&pend!==name&&!started) pend=null;
      add({n:name,q,p,e},r,[why,qw].filter(Boolean).join(', ')); started=true; pend=null; continue;
    }
    if(letters>=3&&!as.length){ if(!RX.skip.test(low)) pend=cleanName(t); continue }
    if(letters<2&&as.length===1&&pend&&last>0){ add({n:pend,q:1,p:last},r,why); pend=null; continue }
  }
  // het totaal: het getal dat het vaakst terugkomt (totaal, pinnen) en het best klopt met de regels
  const sum=r2(lines.reduce((a,l)=>a+l.p-(l.k||0),0)), cands=[...tots,...pays];
  let tot=null;
  if(cands.length){
    const fit=cands.find(c=>Math.abs(c-sum)<.005);
    if(fit!=null) tot=fit;
    else { const cnt2=new Map(); cands.forEach(c=>cnt2.set(c,(cnt2.get(c)||0)+1)); const top=[...cnt2.entries()].sort((a,b)=>b[1]-a[1]);
      tot=top[0][1]>1?top[0][0]:(tots.length?tots[0]:pays[0]) }
  }
  const look=typeof alias==='function'?alias:(o=>alias[nkey(o)]||alias[String(o||'').toLowerCase()]);
  // inhoud uit de naam op de bon; wat je zelf eerder invulde (geleerd) gaat voor
  lines.forEach(x=>{ if(!x.e&&x.o) Object.assign(x,sizeFrom(x.o));
    const a=look(x.o); if(!a) return; if(typeof a==='string'){ x.n=a; return }
    if(a.n) x.n=a.n;
    if(!x.e&&('m' in a||'st' in a)){ delete x.m; delete x.u; delete x.st; if(a.m>0&&a.u){x.m=a.m;x.u=a.u} if(a.st>0) x.st=a.st } });
  const res={s:storeOf(text),d:dateOf(text),tot,sub,cnt,vd,l:lines};
  res.chk=reconcile(res);
  // klopt alles tot op de cent, dan waren de bedragen goed gelezen: die twijfels niet meer tonen
  if(res.chk.ok&&res.chk.subOk!==false) lines.forEach(l=>{ if(!l.w) return; const w=l.w.split(', ').filter(x=>!/^(bedrag slecht leesbaar|korting slecht leesbaar|komma niet gelezen)$/.test(x)); if(w.length) l.w=w.join(', '); else delete l.w });
  return res;
}

// ---------- controleren tegen de bon, en als het net niet klopt: één cijfer verkeerd gelezen? ----------
const CONF={'0':'8689','1':'74','2':'7','3':'8598','4':'19','5':'6389','6':'5809','7':'12','8':'036952','9':'0843'};
function variants(v){
  const s=Math.abs(v).toFixed(2), out=new Set();
  for(let i=0;i<s.length;i++){ const c=s[i]; if(!CONF[c]) continue; for(const d of CONF[c]){ const n=s.slice(0,i)+d+s.slice(i+1); const x=+n; if(x>0&&!(n[0]==='0'&&n[1]!=='.')) out.add(r2(v<0?-x:x)) } }
  return [...out];
}
function totals(b){
  const items=r2(b.l.reduce((a,l)=>a+(l.p>0?l.p:0),0)), neg=r2(b.l.reduce((a,l)=>a+(l.p<0?-l.p:0),0)), disc=r2(b.l.reduce((a,l)=>a+(l.k||0),0));
  return {items,neg,disc,sum:r2(items-neg-disc)};
}
function reconcile(b,noFix){
  const T=totals(b), fixes=[];
  const ok=(x,y)=>x!=null&&y!=null&&Math.abs(x-y)<.005;
  if(!noFix&&b.tot!=null&&!ok(T.sum,b.tot)&&b.l.length){
    // eerst de artikelen tegen het subtotaal, dan het geheel tegen het totaal
    const fmt=v=>v.toFixed(2).replace('.',',');
    const weakL=l=>l.w&&/slecht leesbaar|komma/.test(l.w);
    // alle manieren om met één verkeerd gelezen cijfer op het doel uit te komen
    const singles=(target,field,cur,only)=>{ const found=[];
      b.l.forEach((l,i)=>{ if(only&&!only(l)) return; const v=field==='k'?(l.k||0):l.p; if(!v) return;
        for(const x of variants(v)){ const nsum=r2(cur+(field==='k'?(v-x):(x-v))); if(Math.abs(nsum-target)<.005) found.push({i,field,from:v,to:x}) } });
      return found };
    const pairs=(target,cur,only)=>{ const opts=[]; b.l.forEach((l,i)=>{ if(only&&!only(l)||!l.p) return; variants(l.p).forEach(x=>opts.push({i,field:'p',from:l.p,to:x,d:r2(x-l.p)})) });
      const need=r2(target-cur), out=[]; for(let a=0;a<opts.length&&out.length<3;a++) for(let c=a+1;c<opts.length;c++){ if(opts[a].i===opts[c].i) continue; if(Math.abs(opts[a].d+opts[c].d-need)<.005){ out.push([opts[a],opts[c]]); if(out.length>2) break } }
      return out };
    const apply=f=>{ const l=b.l[f.i]; l[f.field]=f.to; l.w=(l.w?l.w+', ':'')+(f.field==='k'?'korting':'prijs')+' verbeterd van '+fmt(f.from)+' zodat het klopt'; fixes.push(f) };
    const hint=fs=>fs.forEach(f=>{ const l=b.l[f.i], t='misschien '+fmt(f.to)+' in plaats van '+fmt(f.from)+'?'; if(!(l.w||'').includes(t)) l.w=(l.w?l.w+', ':'')+t });
    for(let round=0;round<3;round++){
      const T=totals(b); let target,cur,field='p',only=l=>l.p>0;
      if(b.sub!=null&&!ok(T.items-T.neg,b.sub)&&!ok(T.items,b.sub)){ target=b.sub; cur=r2(T.items-T.neg) }
      else if(!ok(T.sum,b.tot)){ target=b.tot; cur=T.sum; only=null }
      else break;
      let fs=singles(target,'p',cur,only); if(target===b.tot&&b.sub==null||target===b.tot&&b.sub!=null&&ok(T.items-T.neg,b.sub)) fs=fs.concat(singles(target,'k',cur,l=>l.k>0));
      // past het subtotaal al, dan zit de fout in de kortingen
      if(target===b.tot&&b.sub!=null&&(ok(T.items-T.neg,b.sub)||ok(T.items,b.sub))) fs=singles(target,'k',cur,l=>l.k>0);
      if(fs.length===1){ apply(fs[0]); continue }
      const wk=fs.filter(f=>weakL(b.l[f.i])); if(fs.length>1&&wk.length===1){ apply(wk[0]); continue }
      if(fs.length>1){ if(fs.length<=4) hint(fs); break }
      const ps=target===b.sub||b.sub==null?pairs(target,cur,only):[];
      if(ps.length===1){ ps[0].forEach(apply); continue }
      break;
    }
  }
  const T2=totals(b);
  return {...T2,tot:b.tot,sub:b.sub,diff:b.tot!=null?r2(b.tot-T2.sum):null,ok:b.tot!=null&&ok(T2.sum,b.tot),subOk:b.sub==null?null:ok(T2.items-T2.neg,b.sub)||ok(T2.items,b.sub),
    cntOk:b.cnt==null?null:Math.round(b.l.filter(l=>l.p>0).reduce((a,l)=>a+(l.e?1:l.q),0))===b.cnt,fixes};
}

const api={parseReceipt,sizeFrom,reconcile,totals,fixRow,storeOf,dateOf,cleanName,nameScore,variants};
if(typeof module!=='undefined'&&module.exports) module.exports=api; else root.BonParse=api;
})(typeof self!=='undefined'?self:this);
