// Fotobenchmark aanbiedingen scannen. Leest nagebootste foto's van folders, schap-etiketten en bordjes met de echte tekstherkenning
// en telt hoeveel aanbiedingen helemaal goed zijn (naam, actie en prijzen).
//   cd tests/aanbodfoto && mkdir -p img && python3 gen.py && node bench.js ../..
// Eigen foto's: zet ze als img/real_<naam>.jpg met de verwachte uitkomst in img/expected.json. Foto's niet in de repo zetten.
// V=1 toont alle gelezen woorden en aanbiedingen.
const http=require('http'),fs=require('fs'),path=require('path');
const {chromium}=require('playwright');
const root=path.resolve(process.argv[2]||'../..'), only=process.argv.slice(3);
const types={'.html':'text/html','.js':'text/javascript','.css':'text/css','.json':'application/json','.png':'image/png','.gz':'application/gzip','.jpg':'image/jpeg'};
const srv=http.createServer((q,r)=>{let u=decodeURIComponent(q.url.split('?')[0]);const f=u.startsWith('/__img/')?path.join(__dirname,'img',u.slice(7)):path.join(root,u==='/'?'index.html':u);fs.readFile(f,(e,d)=>{if(e){r.writeHead(404);r.end();return}r.writeHead(200,{'content-type':types[path.extname(f)]||'application/octet-stream'});r.end(d)})});
const exp=JSON.parse(fs.readFileSync(path.join(__dirname,'img/expected.json')));
const near=(a,b)=>a==null&&b==null||a!=null&&b!=null&&Math.abs(a-b)<.006;
(async()=>{
  await new Promise(r=>srv.listen(0,r)); const base='http://localhost:'+srv.address().port;
  const b=await chromium.launch(); const p=await b.newPage(); p.on('console',m=>{if(m.type()==='error')console.log('console:',m.text())});
  await p.goto(base+'/index.html'); await p.waitForTimeout(500);
  if(!(await p.evaluate(()=>!!window.aanbodScan))){ await p.addScriptTag({url:'/aanbodparse.js'}); await p.addScriptTag({url:'/aanbodscan.js'}) }
  let good=0, all=0, fp=0;
  for(const name of Object.keys(exp).filter(n=>!only.length||only.includes(n))){
    const t0=Date.now();
    const res=await p.evaluate(async([name])=>{
      const blob=await (await fetch('/__img/'+name+'.jpg')).blob(); const f=new File([blob],name+'.jpg',{type:'image/jpeg'});
      const o=await aanbodScan.readOffers(f,()=>{},{today:'2026-12-07'});
      return {r:o.r,words:o.words.map(w=>w.t+'('+Math.round(w.c)+')').join(' '),boxes:o.boxes.length};
    },[name]);
    const e=exp[name], used=new Set(); let ok=0; const miss=[];
    e.o.forEach(([w,t,now,was,n])=>{
      const i=res.r.offers.findIndex((o,j)=>!used.has(j)&&o.n.toLowerCase().includes(w)&&o.a.t===t&&(t==='nvoor'?near(o.a.p,now)&&o.a.n===n:near(o.now,now))&&(t==='pct'||near(o.was,was)));
      if(i>=0){used.add(i);ok++} else miss.push(w);
    });
    good+=ok; all+=e.o.length; fp+=res.r.offers.length-ok;
    console.log(`== ${name} (${((Date.now()-t0)/1000).toFixed(1)}s): goed ${ok}/${e.o.length}, gelezen ${res.r.offers.length}, winkel ${res.r.s||'-'}${e.s?'/'+e.s:''}, einde ${res.r.end||'-'}${e.end?'/'+e.end:''}, stickers ${res.boxes}${miss.length?' · mist: '+miss.join(', '):''}`);
    if(process.env.V){ console.log(res.words); res.r.offers.forEach(o=>console.log('  ',JSON.stringify([o.n,o.a,o.now,o.was,o.z,o.w]))) }
  }
  console.log(`score ${good}/${all}, extra (fout of dubbel) ${fp}`);
  await b.close(); srv.close();
})().catch(e=>{console.error(e);process.exit(1)});
