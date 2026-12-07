// ---------- Aanbiedingen fotograferen en lezen, helemaal op de telefoon ----------
// Folders, schap-etiketten en bordjes hebben grote en kleine letters door elkaar, en vaak witte letters op een gekleurde sticker.
// 1. de foto op een vaste maat brengen en omzetten naar grijs, met schaduw en ongelijk licht weggewerkt;
// 2. zwart-wit maken met een drempel per stukje foto, zodat donkere letters op licht papier scherp worden;
// 3. Tesseract (Nederlands) zoekt in de hele foto naar losse stukken tekst (psm 11), met per woord de plek en hoe zeker het is;
// 4. donkere of gekleurde vlakken (stickers, bordjes) worden apart nog eens gelezen, omgekeerd: wit op rood wordt zwart op wit;
// 5. de woorden gaan naar aanbodparse.js, dat er producten, prijzen en acties van maakt.
// Gebruikt recipes.js (ocrNlWorker) en aanbodparse.js (AanbodParse).
(function(){
'use strict';
const LONG=2200, MINLONG=1500;

function integral(g,W,H){
  const S=new Float64Array((W+1)*(H+1));
  for(let y=0;y<H;y++){ let row=0; for(let x=0;x<W;x++){ row+=g[y*W+x]; S[(y+1)*(W+1)+x+1]=S[y*(W+1)+x+1]+row } }
  return S;
}
const boxMean=(S,W,H,x,y,r)=>{ const x0=Math.max(0,x-r),x1=Math.min(W-1,x+r),y0=Math.max(0,y-r),y1=Math.min(H-1,y+r);
  return (S[(y1+1)*(W+1)+x1+1]-S[y0*(W+1)+x1+1]-S[(y1+1)*(W+1)+x0]+S[y0*(W+1)+x0])/((x1-x0+1)*(y1-y0+1)) };

// foto inladen op werkmaat: grijs (voor de letters) en hoe donker/gekleurd elk stukje is (voor de stickers)
async function load(file){
  const bmp=await createImageBitmap(file);
  const L=Math.max(bmp.width,bmp.height), sc=L>LONG?LONG/L:L<MINLONG?MINLONG/L:1, W=Math.round(bmp.width*sc), H=Math.round(bmp.height*sc);
  const c=document.createElement('canvas'); c.width=W; c.height=H; const x=c.getContext('2d',{willReadFrequently:true});
  x.imageSmoothingQuality='high'; x.drawImage(bmp,0,0,W,H); if(bmp.close) bmp.close();
  const d=x.getImageData(0,0,W,H).data, g=new Uint8Array(W*H), dark=new Uint8Array(W*H);
  for(let i=0,j=0;i<g.length;i++,j+=4){ const r=d[j],gg=d[j+1],b=d[j+2], mx=Math.max(r,gg,b), mn=Math.min(r,gg,b);
    g[i]=(r*77+gg*150+b*29)>>8;
    // 'donker vlak': weinig licht, of sterk gekleurd (rood, blauw, groen) waar witte letters op kunnen staan
    dark[i]=mx-mn>90&&g[i]<170?1:0 }
  // donker tegenover de rest van de foto (een donkere foto is niet overal 'sticker')
  const hist=new Uint32Array(256); for(let i=0;i<g.length;i+=7) hist[g[i]]++; let acc=0, med=128; const half=Math.ceil(g.length/7)/2; for(let v=0;v<256;v++){ acc+=hist[v]; if(acc>=half){ med=v; break } }
  const dk=Math.min(110,med*.55); for(let i=0;i<g.length;i++) if(g[i]<dk) dark[i]=1;
  c.width=c.height=1;
  return {g,dark,W,H};
}
// zwart-wit: donkere letters op licht papier
function binarize(g,W,H,r,inv){
  const S=integral(g,W,H), out=new Uint8ClampedArray(W*H);
  for(let y=0;y<H;y++) for(let x=0;x<W;x++){ const m=boxMean(S,W,H,x,y,r), v=g[y*W+x];
    out[y*W+x]=inv?(v>m*1.12+6?0:255):(v<m*.86-2?0:255) }
  return out;
}
function toCanvas(b,W,H){
  const c=document.createElement('canvas'); c.width=W; c.height=H; const x=c.getContext('2d'), im=x.createImageData(W,H), d=im.data;
  for(let i=0,j=0;i<b.length;i++,j+=4){ d[j]=d[j+1]=d[j+2]=b[i]; d[j+3]=255 }
  x.putImageData(im,0,0); return c;
}
// donkere of gekleurde vlakken zoeken (op een grof raster), als rechthoeken
function darkBoxes(dark,W,H){
  const cs=Math.max(8,Math.round(Math.max(W,H)/90)), cw=Math.ceil(W/cs), ch=Math.ceil(H/cs), cell=new Uint8Array(cw*ch);
  for(let cy=0;cy<ch;cy++) for(let cx=0;cx<cw;cx++){ let n=0,t=0;
    for(let y=cy*cs;y<Math.min(H,(cy+1)*cs);y+=2) for(let x=cx*cs;x<Math.min(W,(cx+1)*cs);x+=2){ t++; n+=dark[y*W+x] }
    cell[cy*cw+cx]=n>t*.5?1:0 }
  const seen=new Uint8Array(cw*ch), boxes=[];
  for(let i=0;i<cell.length;i++){ if(!cell[i]||seen[i]) continue;
    let x0=1e9,y0=1e9,x1=-1,y1=-1,n=0; const st=[i]; seen[i]=1;
    while(st.length){ const k=st.pop(), x=k%cw, y=(k/cw)|0; n++; x0=Math.min(x0,x);x1=Math.max(x1,x);y0=Math.min(y0,y);y1=Math.max(y1,y);
      [[1,0],[-1,0],[0,1],[0,-1]].forEach(([dx,dy])=>{ const X=x+dx,Y=y+dy; if(X<0||Y<0||X>=cw||Y>=ch) return; const j=Y*cw+X; if(cell[j]&&!seen[j]){seen[j]=1;st.push(j)} }) }
    const bw=x1-x0+1, bh=y1-y0+1;
    // te klein voor tekst, of bijna de hele foto (dan is de foto gewoon donker): overslaan
    if(n<6||bw<3||bh<2||n<bw*bh*.35) continue;
    const pad=cs; boxes.push({x0:Math.max(0,x0*cs-pad),y0:Math.max(0,y0*cs-pad),x1:Math.min(W,(x1+1)*cs+pad),y1:Math.min(H,(y1+1)*cs+pad)});
  }
  return boxes.sort((a,b)=>(b.x1-b.x0)*(b.y1-b.y0)-(a.x1-a.x0)*(a.y1-a.y0)).slice(0,8);
}
function shrink(g,W,H,w,h){
  const out=new Uint8Array(w*h), fx=W/w, fy=H/h;
  for(let y=0;y<h;y++) for(let x=0;x<w;x++){ let t=0,n=0; for(let yy=Math.floor(y*fy);yy<Math.min(H,Math.floor((y+1)*fy));yy++) for(let xx=Math.floor(x*fx);xx<Math.min(W,Math.floor((x+1)*fx));xx++){t+=g[yy*W+xx];n++} out[y*w+x]=n?t/n:255 }
  return out;
}
// zwarte vlakken die de rand raken (de omgeving van de sticker) wit maken
function clearEdges(b,W,H){
  const st=[]; const push=i=>{ if(!b[i]){ b[i]=255; st.push(i) } };
  for(let x=0;x<W;x++){ push(x); push((H-1)*W+x) } for(let y=0;y<H;y++){ push(y*W); push(y*W+W-1) }
  while(st.length){ const k=st.pop(), x=k%W, y=(k/W)|0; if(x>0) push(k-1); if(x<W-1) push(k+1); if(y>0) push(k-W); if(y<H-1) push(k+W) }
  return b;
}
function crop(g,W,H,b){
  const w=b.x1-b.x0, h=b.y1-b.y0, out=new Uint8Array(w*h);
  for(let y=0;y<h;y++) out.set(g.subarray((b.y0+y)*W+b.x0,(b.y0+y)*W+b.x0+w),y*w);
  return {g:out,W:w,H:h};
}
function wordsOf(data,dx,dy,minC){
  const out=[];
  (data.blocks||[]).forEach(bl=>(bl.paragraphs||[]).forEach(pa=>(pa.lines||[]).forEach(li=>(li.words||[]).forEach(w=>{
    const t=String(w.text||'').trim(); if(!t||w.confidence<(minC||0)) return;
    if(!/[a-z0-9€%+]/i.test(t)) return;
    out.push({t,c:w.confidence,x0:w.bbox.x0+dx,y0:w.bbox.y0+dy,x1:w.bbox.x1+dx,y1:w.bbox.y1+dy}) }))));
  return out;
}
// ---------- grote prijzen: losse cijfers zoeken (samenhangende zwarte vlekken) en per groep lezen ----------
function components(b,W,H){
  const lab=new Int32Array(W*H).fill(-1), comps=[]; const st=new Int32Array(W*H);
  for(let i=0;i<W*H;i++){ if(b[i]||lab[i]>=0) continue;
    let sp=0; st[sp++]=i; lab[i]=comps.length; let x0=W,y0=H,x1=0,y1=0,n=0;
    while(sp){ const k=st[--sp], x=k%W, y=(k/W)|0; n++; if(x<x0)x0=x; if(x>x1)x1=x; if(y<y0)y0=y; if(y>y1)y1=y;
      if(x>0&&!b[k-1]&&lab[k-1]<0){lab[k-1]=comps.length;st[sp++]=k-1} if(x<W-1&&!b[k+1]&&lab[k+1]<0){lab[k+1]=comps.length;st[sp++]=k+1}
      if(y>0&&!b[k-W]&&lab[k-W]<0){lab[k-W]=comps.length;st[sp++]=k-W} if(y<H-1&&!b[k+W]&&lab[k+W]<0){lab[k+W]=comps.length;st[sp++]=k+W} }
    comps.push({x0,y0,x1:x1+1,y1:y1+1,n}) }
  return comps;
}
function cropBin(b,W,H,r,th){
  // stukje zwart-wit, met witte rand, geschaald naar een letterhoogte van th pixels
  const pad=Math.round((r.y1-r.y0)*.25), x0=Math.max(0,r.x0-pad), y0=Math.max(0,r.y0-pad), x1=Math.min(W,r.x1+pad), y1=Math.min(H,r.y1+pad);
  const f=th/(r.y1-r.y0), w=Math.max(8,Math.round((x1-x0)*f)), h=Math.max(8,Math.round((y1-y0)*f));
  const c=document.createElement('canvas'); c.width=w; c.height=h; const x=c.getContext('2d'), im=x.createImageData(w,h), d=im.data;
  for(let yy=0;yy<h;yy++) for(let xx=0;xx<w;xx++){ const v=b[Math.min(H-1,y0+Math.floor(yy/f))*W+Math.min(W-1,x0+Math.floor(xx/f))], j=(yy*w+xx)*4; d[j]=d[j+1]=d[j+2]=v; d[j+3]=255 }
  x.putImageData(im,0,0); return c;
}
async function readLine(canvas,st,white,psm){
  const wk=await ocrNlWorker(st,'Prijzen lezen…');
  await wk.setParameters({tessedit_pageseg_mode:psm||'7',tessedit_char_whitelist:white||'',user_defined_dpi:'300'});
  const r=await wk.recognize(canvas,{},{text:true});
  await wk.setParameters({tessedit_char_whitelist:''});
  return {t:String(r.data.text||'').replace(/\s+/g,''),c:r.data.confidence||0};
}
async function bigPrices(b,W,H,mh,dx,dy,st){
  const cs=components(b,W,H), out=[];
  const big=cs.filter(c=>{ const h=c.y1-c.y0, w=c.x1-c.x0, fill=c.n/(w*h);
    return h>=mh*1.7&&h<=H*.45&&w<=h*2.2&&w>=h*.12&&fill>.15&&fill<.7 });
  big.sort((a,b)=>a.x0-b.x0);
  // cijfers naast elkaar met dezelfde hoogte vormen één groep
  const runs=[];
  big.forEach(c=>{ const h=c.y1-c.y0;
    const r=runs.find(r=>{ const rh=r.y1-r.y0; return h/rh>.8&&h/rh<1.25&&Math.abs(c.y0-r.y0)<rh*.15&&c.x0-r.x1<rh*.45&&c.x0-r.x1>-rh*.2 });
    if(r){ r.x1=Math.max(r.x1,c.x1); r.y0=Math.min(r.y0,c.y0); r.y1=Math.max(r.y1,c.y1); r.n++ } else runs.push({x0:c.x0,y0:c.y0,x1:c.x1,y1:c.y1,n:1,c0:c}) });
  for(const r of runs.slice(0,14)){
    if(r.n>4) continue;
    const rh=r.y1-r.y0;
    // kleine centen rechtsboven
    const sm=cs.filter(c=>{ const h=c.y1-c.y0, w=c.x1-c.x0; return c.x0>=r.x1-rh*.05&&c.x0-r.x1<rh*1.4&&h>=rh*.28&&h<=rh*.68&&c.y0>=r.y0-rh*.15&&c.y1<=r.y0+rh*.75&&w<=h*2.6&&c.n/(w*h)>.12 });
    let cents=null;
    if(sm.length){ sm.sort((a,b)=>a.x0-b.x0); } if(sm.length&&sm[0].x0-r.x1<rh*.5){ const g=[sm[0]]; sm.slice(1).forEach(c=>{ if(c.x0-g[g.length-1].x1<(c.y1-c.y0)*.6) g.push(c) });
      const cr={x0:Math.min(...g.map(c=>c.x0)),y0:Math.min(...g.map(c=>c.y0)),x1:Math.max(...g.map(c=>c.x1)),y1:Math.max(...g.map(c=>c.y1))};
      const t=await readLine(cropBin(b,W,H,cr,48),st,'0123456789-','8'); if(/^(\d{2}|-{1,2})$/.test(t.t)) cents={t:t.t==='-'||t.t==='--'?'00':t.t,c:t.c,r:cr} }
    const ec=cropBin(b,W,H,r,48); let e=await readLine(ec,st,'0123456789,.-','7');
    if(!/\d/.test(e.t)) for(const m of ['8','10']){ e=await readLine(ec,st,'0123456789,.-',m); if(/\d/.test(e.t)) break }
    let t=e.t.replace(/\.$/,'');
    // een ronde '0' (prijs onder een euro) leest Tesseract los soms niet
    if(!/\d/.test(t)&&cents&&r.n===1){ const c=r.c0, w=c.x1-c.x0, h=c.y1-c.y0; if(w/h>.45&&w/h<.95&&b[Math.round((c.y0+c.y1)/2)*W+Math.round((c.x0+c.x1)/2)]){ t='0'; e={t,c:70} } }
    if(!/^\d{1,3}([,.]\d{2}|[,.]-+)?$/.test(t)) continue;
    if(cents&&/^\d{1,3}$/.test(t)) t=t+','+cents.t;
    else if(/^\d{1,3}[,.]-+$/.test(t)) t=t.replace(/[,.]-+$/,',00');
    else if(!/[,.]/.test(t)) continue; // los getal zonder centen: kan een aantal zijn ('2 voor'), dat leest de gewone ronde al
    const x1=cents?Math.max(r.x1,cents.r.x1):r.x1;
    out.push({t:t.replace('.',','),c:cents?Math.max(e.c,cents.c):e.c,x0:r.x0+dx,y0:r.y0+dy,x1:x1+dx,y1:r.y1+dy,big:1});
  }
  return out;
}
const overlap=(a,b)=>{ const w=Math.min(a.x1,b.x1)-Math.max(a.x0,b.x0), h=Math.min(a.y1,b.y1)-Math.max(a.y0,b.y0); if(w<=0||h<=0) return 0; return w*h/Math.min((a.x1-a.x0)*(a.y1-a.y0),(b.x1-b.x0)*(b.y1-b.y0)) };
async function ocr(canvas,st,label){
  const wk=await ocrNlWorker(st,label);
  await wk.setParameters({tessedit_pageseg_mode:'11',preserve_interword_spaces:'0',user_defined_dpi:'300'});
  const r=await wk.recognize(canvas,{},{text:true,blocks:true});
  return r.data;
}
// readOffers(file, st, {today, store}) -> {r (uitkomst van AanbodParse), words, image (kleine foto, jpg)}
async function readOffers(file,st,opts){
  opts=opts||{}; st=st||(()=>{});
  st('Foto voorbereiden…');
  const P=await load(file), {g,W,H}=P, L=Math.max(W,H);
  const bin=binarize(g,W,H,Math.round(L/40)), main=toCanvas(bin,W,H);
  const d=await ocr(main,st,'Aanbieding lezen…');
  let words=wordsOf(d,0,0,25);
  const hs=words.map(w=>w.y1-w.y0).sort((a,b)=>a-b), mh=hs[hs.length>>1]||L/80;
  // nieuwe woorden erbij: waar ze over oude woorden heen vallen, wint de betere lezing (of altijd de nieuwe, bij prefer)
  const merge=(extra,minC,prefer)=>{
    extra.forEach(w=>{ if(w.c<minC) return;
      const hits=words.filter(v=>overlap(v,w)>.3);
      if(!hits.length){ words.push(w); return }
      if(prefer&&hits.every(v=>v.c<w.c+15)||hits.every(v=>v.c<w.c-10)){ words=words.filter(v=>!hits.includes(v)); words.push(w) } }) };
  // grote prijzen, ook met kleine centen erboven ('2⁴⁹'): per cijfergroep apart lezen
  st('Prijzen zoeken…');
  merge(await bigPrices(bin,W,H,mh,0,0,st),40,true);
  // stickers en bordjes: omgekeerd nog eens lezen
  const boxes=darkBoxes(P.dark,W,H);
  for(let i=0;i<boxes.length;i++){
    const b=boxes[i], c=crop(g,W,H,b), r=Math.max(8,Math.round(Math.max(c.W,c.H)/12));
    const cb=clearEdges(binarize(c.g,c.W,c.H,r,true),c.W,c.H), cv=toCanvas(cb,c.W,c.H);
    const dd=await ocr(cv,st,'Stickers lezen ('+(i+1)+'/'+boxes.length+')…');
    const ws=wordsOf(dd,b.x0,b.y0,30).filter(w=>/[a-z0-9]{2}|\d/i.test(w.t));
   
    merge(ws,50,true);
    merge(await bigPrices(cb,c.W,c.H,mh,b.x0,b.y0,st),40,true);
  }
  const r=AanbodParse.parseOffers(words,{today:opts.today,store:opts.store});
  // kleine foto om bij de aanbieding te bewaren
  const bmp=await createImageBitmap(file), s=Math.min(1,1000/Math.max(bmp.width,bmp.height)), ic=document.createElement('canvas');
  ic.width=Math.round(bmp.width*s); ic.height=Math.round(bmp.height*s); ic.getContext('2d').drawImage(bmp,0,0,ic.width,ic.height); if(bmp.close) bmp.close();
  return {r,words,boxes,image:ic.toDataURL('image/jpeg',.7),text:r.text};
}

window.aanbodScan={readOffers,_load:load,_darkBoxes:darkBoxes,_binarize:binarize};
})();
