// Digitale kassabon als PDF lezen (Albert Heijn, Jumbo, Lidl en andere).
// 1. de tekstlaag van de PDF lezen met pdf.js (lib/pdfjs, pas geladen als je een PDF kiest);
// 2. de stukjes tekst weer tot rijen maken (zelfde vorm als bonScan.rowsOf) en ontleden met BonParse;
// 3. heeft de PDF geen tekst (een ingescande bon), dan de pagina's tekenen en door de gewone bon-OCR halen.
// Gebruikt bonparse.js (BonParse) en bonscan.js (bonScan).
(function(){
const LIB='lib/pdfjs/';
let lib=null;
async function pdfjs(){
  if(lib) return lib;
  const m=await import('./'+LIB+'pdf.min.mjs');
  m.GlobalWorkerOptions.workerSrc=new URL(LIB+'pdf.worker.min.mjs',document.baseURI).href;
  return lib=m;
}

// tekststukjes van alle pagina's -> rijen {i,t,c,cn,y0,y1,x0,x1} in beeldpunten op schaal sc
function textRows(pages,sc){
  const rows=[]; let off=0;
  for(const pg of pages){
    const vp=pg.vp, items=[];
    for(const it of pg.items){
      const s=String(it.str||''); if(!s.trim()) continue;
      const tr=it.transform, h=(Math.hypot(tr[2],tr[3])||it.height||8);
      const [x,y]=vp.convertToViewportPoint(tr[4],tr[5]);
      items.push({s,x0:x,x1:x+(it.width||0)*sc,y1:y+off,y0:y+off-h*sc,h:h*sc});
    }
    const hs=items.map(o=>o.h).sort((a,b)=>a-b), mh=hs[hs.length>>1]||10;
    items.sort((a,b)=>a.y1-b.y1);
    const rs=[];
    for(const o of items){ let r=rs.find(r=>Math.abs(r.y-o.y1)<mh*.45); if(!r){ r={y:o.y1,w:[]}; rs.push(r) } r.w.push(o) }
    rs.sort((a,b)=>a.y-b.y);
    for(const r of rs){
      r.w.sort((a,b)=>a.x0-b.x0); let t='', prev=null;
      for(const o of r.w){ // stukjes die tegen elkaar aan staan horen bij hetzelfde woord
        if(prev) t+=(o.x0-prev.x1>mh*.18||/\s$/.test(t)||/^\s/.test(o.s))?' ':'';
        t+=o.s; prev=o }
      t=t.replace(/\s+/g,' ').trim(); if(!t) continue;
      rows.push({i:rows.length,t,c:null,cn:null,y0:Math.min(...r.w.map(o=>o.y0)),y1:Math.max(...r.w.map(o=>o.y1)),x0:r.w[0].x0,x1:Math.max(...r.w.map(o=>o.x1))});
    }
    off+=vp.height;
  }
  return rows;
}

// alle pagina's onder elkaar op één canvas (hooguit ~14 miljoen beeldpunten, voor de iPhone)
async function renderAll(pages,width){
  const base=pages.map(p=>p.page.getViewport({scale:1}));
  const MW=Math.max(...base.map(v=>v.width)), H=base.reduce((a,v)=>a+v.height,0);
  let sc=width/MW;
  if(MW*sc*H*sc>14e6) sc=Math.sqrt(14e6/(MW*H));
  const vps=pages.map(p=>p.page.getViewport({scale:sc}));
  const c=document.createElement('canvas'); c.width=Math.ceil(Math.max(...vps.map(v=>v.width))); c.height=Math.ceil(vps.reduce((a,v)=>a+v.height,0));
  const x=c.getContext('2d'); x.fillStyle='#fff'; x.fillRect(0,0,c.width,c.height);
  let y=0;
  for(let i=0;i<pages.length;i++){
    const v=vps[i], pc=document.createElement('canvas'); pc.width=Math.ceil(v.width); pc.height=Math.ceil(v.height);
    await pages[i].page.render({canvasContext:pc.getContext('2d'),viewport:v,background:'#fff'}).promise;
    x.drawImage(pc,0,y); y+=v.height; pc.width=pc.height=1;
  }
  return {c,sc,vps};
}
const toBlob=c=>new Promise((ok,no)=>c.toBlob(b=>b?ok(b):no(new Error('toBlob')),'image/png'));

// readPdf(file, st, {alias}) -> zelfde vorm als bonScan.readReceipt: {text, r, strips, image, src:'pdf'|'ocr'}
async function readPdf(file,st,opts){
  opts=opts||{}; st=st||(()=>{});
  st('PDF openen…');
  const L=await pdfjs();
  const doc=await L.getDocument({data:new Uint8Array(await file.arrayBuffer()),cMapUrl:LIB+'cmaps/',cMapPacked:true,isEvalSupported:false}).promise;
  try{
    const n=Math.min(doc.numPages,8), pages=[];
    for(let i=1;i<=n;i++){ const page=await doc.getPage(i); pages.push({page,items:(await page.getTextContent()).items}) }
    const letters=pages.reduce((a,p)=>a+p.items.reduce((b,it)=>b+(String(it.str||'').match(/[a-z]/gi)||[]).length,0),0);
    if(letters>=15){
      st('Tekst uit de PDF lezen…');
      const {c,sc,vps}=await renderAll(pages,900);
      pages.forEach((p,i)=>p.vp=vps[i]);
      const rows=textRows(pages,sc);
      const r=BonParse.parseReceipt(rows,{alias:opts.alias});
      const strips=bonScan.strips?bonScan.strips(c,rows,r):{};
      const s=Math.min(1,900/c.width), ic=document.createElement('canvas'); ic.width=Math.round(c.width*s); ic.height=Math.round(c.height*s);
      ic.getContext('2d').drawImage(c,0,0,ic.width,ic.height);
      const image=ic.toDataURL('image/jpeg',.7); c.width=c.height=1;
      return {text:rows.map(x=>x.t).join('\n'),r,strips,image,src:'pdf'};
    }
    // geen tekstlaag: een ingescande bon, dus tekenen en lezen zoals een foto
    st('Deze PDF is een plaatje. Ik lees hem zoals een foto…');
    const {c}=await renderAll(pages,1600), blob=await toBlob(c); c.width=c.height=1;
    const o=await bonScan.readReceipt(blob,st,{alias:opts.alias}); o.src='ocr';
    return o;
  }finally{ try{ doc.destroy() }catch(e){} }
}
const isPdf=f=>!!f&&(f.type==='application/pdf'||/\.pdf$/i.test(f.name||''));

window.pdfBon={readPdf,isPdf,_textRows:textRows};
})();
