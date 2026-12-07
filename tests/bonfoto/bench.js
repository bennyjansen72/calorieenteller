// Fotobenchmark kassabon-scan. Maakt nagebootste bonfoto's (scheef, schaduw, witte ondergrond, vervaagd, lang) en meet hoeveel regels goed gelezen worden.
//   cd tests/bonfoto && mkdir -p img && python3 gen.py && node bench.js ../.. new
// Eigen foto's: zet ze als img/real_<naam>.jpg met de verwachte uitkomst in img/expected.json. Foto's niet in de repo zetten.
// node bench.js <appdir> [new|old] [namen...]   (old = de scan van versie 4.8, alleen als die nog in de app zit)
const http=require('http'),fs=require('fs'),path=require('path');
const {chromium}=require('playwright');
const root=path.resolve(process.argv[2]), mode=process.argv[3]||'new', only=process.argv.slice(4);
const types={'.html':'text/html','.js':'text/javascript','.css':'text/css','.json':'application/json','.png':'image/png','.gz':'application/gzip','.jpg':'image/jpeg'};
const srv=http.createServer((q,r)=>{let u=decodeURIComponent(q.url.split('?')[0]);const f=u.startsWith('/__img/')?path.join(__dirname,'img',u.slice(7)):path.join(root,u==='/'?'index.html':u);fs.readFile(f,(e,d)=>{if(e){r.writeHead(404);r.end();return}r.writeHead(200,{'content-type':types[path.extname(f)]||'application/octet-stream'});r.end(d)})});
const exp=JSON.parse(fs.readFileSync(path.join(__dirname,'img/expected.json')));
(async()=>{
  await new Promise(r=>srv.listen(0,r)); const base='http://localhost:'+srv.address().port;
  const b=await chromium.launch(); const p=await b.newPage(); p.on('console',m=>{if(m.type()==='error')console.log('console:',m.text())});
  await p.goto(base+'/index.html'); await p.waitForTimeout(500); if(process.env.LOG) await p.evaluate(()=>window.__LOG=1);
  let tot=0; const dump={};
  for(const name of Object.keys(exp).filter(n=>!only.length||only.includes(n))){
    const t0=Date.now();
    const res=await p.evaluate(async([name,mode])=>{
      const blob=await (await fetch('/__img/'+name+'.jpg')).blob(); const f=new File([blob],name+'.jpg',{type:'image/jpeg'});
      if(mode==='old'){const text=await ocrNlText(f,()=>{});return {text,r:bon.parseReceipt(text)}}
      const o=await bonScan.readReceipt(f,()=>{}); return {text:o.text+'\n--- '+JSON.stringify(o.info)+(window.__LOG?'\n'+JSON.stringify(o.log,null,1):''),r:o.r};
    },[name,mode]);
    const e=exp[name], got=res.r.l.map(l=>[+(+l.q).toFixed(3),l.p,l.k||0]);
    let ok=0; const used=new Set();
    e.l.forEach(x=>{const i=got.findIndex((g,j)=>!used.has(j)&&Math.abs(g[1]-x[1])<.005&&Math.abs(g[2]-x[2])<.005&&Math.abs(g[0]-x[0])<.005); if(i>=0){used.add(i);ok++}});
    const sum=Math.round(res.r.l.reduce((a,l)=>a+(l.p||0)-(l.k||0),0)*100)/100;
    tot+=ok/e.l.length; dump[name]=res.text;
    console.log(`== ${name} (${((Date.now()-t0)/1000).toFixed(1)}s): regels goed ${ok}/${e.l.length}, gelezen ${got.length}, totaal ${res.r.tot}/${e.tot}, som ${sum}, winkel ${res.r.s}, datum ${res.r.d}`);
    if(process.env.V){console.log(res.text);console.log(JSON.stringify(res.r.l.map(l=>[l.n,l.q,l.p,l.k])))}
  }
  console.log('score',tot.toFixed(2)); fs.writeFileSync(path.join(__dirname,'ocr_'+mode+'.json'),JSON.stringify(dump));
  await b.close(); srv.close();
})().catch(e=>{console.error(e);process.exit(1)});
