// ---------- Kassabon fotograferen en lezen, helemaal op de telefoon ----------
// 1. de bon in de foto zoeken (licht papier op een donkerdere ondergrond) en recht trekken, ook als hij scheef of schuin gefotografeerd is;
// 2. schaduw en ongelijk licht wegwerken en de letters op de beste grootte voor de tekstherkenning zetten;
// 3. Tesseract (Nederlands) laten lezen als één kolom tekst, met per woord de plek en hoe zeker het is;
// 4. de woorden weer tot rijen maken (naam links, prijs rechts), en de bon ontleden met bonparse.js;
// 5. klopt de optelling niet met het totaal op de bon, dan nog een keer lezen met een andere voorbewerking en de beste uitkomst nemen.
// Gebruikt recipes.js (ocrNlWorker) en bonparse.js (BonParse).
(function(){
'use strict';
const MAXPX=12e6;                       // grotere foto's eerst verkleinen (iPhone-canvas kan niet groter dan ~16 MP)
const LINE=44, PITCH=60;                // gewenste hoogte van een tekstregel en regelafstand in pixels (hoofdletters ~30 px)

// ---------- foto inladen als grijswaarden ----------
async function loadGray(file){
  const bmp=await createImageBitmap(file);
  const sc=Math.min(1,Math.sqrt(MAXPX/(bmp.width*bmp.height))), W=Math.round(bmp.width*sc), H=Math.round(bmp.height*sc);
  const c=document.createElement('canvas'); c.width=W; c.height=H; const x=c.getContext('2d',{willReadFrequently:true}); x.drawImage(bmp,0,0,W,H);
  if(bmp.close) bmp.close();
  const d=x.getImageData(0,0,W,H).data, g=new Uint8Array(W*H);
  for(let i=0,j=0;i<g.length;i++,j+=4) g[i]=(d[j]*77+d[j+1]*150+d[j+2]*29)>>8;
  // klein plaatje met kleur voor het zoeken van het papier
  const s=Math.min(1,600/Math.max(W,H)), w=Math.max(8,Math.round(W*s)), h=Math.max(8,Math.round(H*s));
  const c2=document.createElement('canvas'); c2.width=w; c2.height=h; const x2=c2.getContext('2d',{willReadFrequently:true}); x2.drawImage(c,0,0,w,h);
  c.width=c.height=1;
  return {g,W,H,small:{d:x2.getImageData(0,0,w,h).data,w,h,s}};
}

// ---------- het papier vinden ----------
function otsu(hist,n){
  let sum=0; for(let i=0;i<256;i++) sum+=i*hist[i];
  let sB=0,wB=0,best=0,thr=128;
  for(let t=0;t<256;t++){ wB+=hist[t]; if(!wB) continue; const wF=n-wB; if(!wF) break; sB+=t*hist[t];
    const mB=sB/wB, mF=(sum-sB)/wF, v=wB*wF*(mB-mF)*(mB-mF); if(v>best){best=v;thr=t} }
  return thr;
}
function boxMinMax(m,w,h,r,isMax){
  const t=new Uint8Array(m.length), o=new Uint8Array(m.length);
  for(let y=0;y<h;y++) for(let x=0;x<w;x++){ let v=isMax?0:1; for(let k=-r;k<=r&&(isMax?!v:v);k++){ const xx=x+k; if(xx<0||xx>=w) continue; v=m[y*w+xx] } t[y*w+x]=v }
  for(let y=0;y<h;y++) for(let x=0;x<w;x++){ let v=isMax?0:1; for(let k=-r;k<=r&&(isMax?!v:v);k++){ const yy=y+k; if(yy<0||yy>=h) continue; v=t[yy*w+x] } o[y*w+x]=v }
  return o;
}
// rechte lijn door punten [t,v] (v = a*t + b), uitschieters weglaten
function fitLine(pts){
  if(pts.length<6) return null; let P=pts;
  for(let it=0;it<3;it++){
    let st=0,sv=0,stt=0,stv=0; const n=P.length; for(const [t,v] of P){st+=t;sv+=v;stt+=t*t;stv+=t*v}
    const d=n*stt-st*st; if(Math.abs(d)<1e-9) return null; const a=(n*stv-st*sv)/d, b=(sv-a*st)/n;
    if(it===2) return [a,b];
    const r=P.map(p=>Math.abs(p[1]-(a*p[0]+b))).sort((x,y)=>x-y), cut=Math.max(1.5,r[Math.floor(r.length*.6)]);
    P=P.filter(p=>Math.abs(p[1]-(a*p[0]+b))<=cut); if(P.length<6) return [a,b];
  }
}
function edgeQuad(lab,best,w,h,x0,x1,y0,y1){
  const L=[],R=[],T=[],B=[], bw=x1-x0, bh=y1-y0; let eL=0,eR=0,eT=0,eB=0,nr=0,nc=0;
  for(let y=y0;y<=y1;y++){ let a=-1,b=-1; for(let x=x0;x<=x1;x++) if(lab[y*w+x]===best){ if(a<0) a=x; b=x }
    if(a>=0&&b-a>bw*.3){ nr++; if(a>1) L.push([y,a]); else eL++; if(b<w-2) R.push([y,b+1]); else eR++ } }
  for(let x=x0;x<=x1;x++){ let a=-1,b=-1; for(let y=y0;y<=y1;y++) if(lab[y*w+x]===best){ if(a<0) a=y; b=y }
    if(a>=0&&b-a>bh*.3){ nc++; if(a>1) T.push([x,a]); else eT++; if(b<h-2) B.push([x,b+1]); else eB++ } }
  // rand die (grotendeels) buiten beeld valt: de rand van de foto zelf
  const side=(P,e,n,def)=>e>n*.3||P.length<Math.max(6,n*.25)?def:fitLine(P);
  const lL=side(L,eL,nr,[0,0]), lR=side(R,eR,nr,[0,w]), lT=side(T,eT,nc,[0,0]), lB=side(B,eB,nc,[0,h]);
  if(!lL||!lR||!lT||!lB) return null;
  // snijpunt van x = aL*y + bL en y = aT*x + bT
  const cross=(V,Hh)=>{ const y=(Hh[0]*V[1]+Hh[1])/(1-Hh[0]*V[0]); return [V[0]*y+V[1],y] };
  const q=[cross(lL,lT),cross(lR,lT),cross(lR,lB),cross(lL,lB)];
  if(q.some(p=>!isFinite(p[0])||!isFinite(p[1])||p[0]<-w*.2||p[0]>w*1.2||p[1]<-h*.2||p[1]>h*1.2)) return null;
  return q;
}
function findPaper(sm){
  const {d,w,h}=sm, n=w*h, sc=new Uint8Array(n), hist=new Uint32Array(256);
  for(let i=0,j=0;i<n;i++,j+=4){ const r=d[j],g=d[j+1],b=d[j+2], L=(r*77+g*150+b*29)>>8, S=Math.max(r,g,b)-Math.min(r,g,b);
    const v=Math.max(0,Math.min(255,(L-1.2*S)|0)); sc[i]=v; hist[v]++ }
  const thr=otsu(hist,n);
  // tweede, lagere drempel voor papier in de schaduw (alleen als het aansluit op het lichte papier)
  const h2=new Uint32Array(256); let n2=0; for(let i=0;i<=thr;i++){h2[i]=hist[i];n2+=hist[i]} const thr2=otsu(h2,n2);
  const comp=(lo)=>{
    let m=new Uint8Array(n); for(let i=0;i<n;i++) m[i]=sc[i]>lo?1:0;
    m=boxMinMax(boxMinMax(m,w,h,2,false),w,h,2,true);       // dunne verbindingen weg (opening)
    const lab=new Int32Array(n), st=new Int32Array(n); let best=0,bestA=0,cur=0;
    for(let i=0;i<n;i++){ if(!m[i]||lab[i]) continue; cur++; let sp=0,a=0,strong=0; st[sp++]=i; lab[i]=cur;
      while(sp){ const p=st[--sp]; a++; if(sc[p]>thr) strong++; const x=p%w, y=(p-x)/w;
        if(x>0&&m[p-1]&&!lab[p-1]){lab[p-1]=cur;st[sp++]=p-1} if(x<w-1&&m[p+1]&&!lab[p+1]){lab[p+1]=cur;st[sp++]=p+1}
        if(y>0&&m[p-w]&&!lab[p-w]){lab[p-w]=cur;st[sp++]=p-w} if(y<h-1&&m[p+w]&&!lab[p+w]){lab[p+w]=cur;st[sp++]=p+w} }
      if(a>bestA&&strong>a*.2){bestA=a;best=cur} }
    return {lab,best,bestA};
  };
  const quadOf=(c)=>{
    const {lab,best,bestA}=c; if(!best) return null;
    let tl=[0,0,1e9],tr=[0,0,-1e9],br=[0,0,-1e9],bl=[0,0,1e9], x0=w,x1=0,y0=h,y1=0, ins=0, out=0, ni=0;
    for(let i=0;i<n;i++){ if(lab[i]!==best){ out+=sc[i]; continue } ins+=sc[i]; ni++; const x=i%w, y=(i-x)/w;
      if(x+y<tl[2]) tl=[x,y,x+y]; if(x+y>br[2]) br=[x,y,x+y]; if(x-y>tr[2]) tr=[x,y,x-y]; if(x-y<bl[2]) bl=[x,y,x-y];
      if(x<x0)x0=x; if(x>x1)x1=x; if(y<y0)y0=y; if(y>y1)y1=y; }
    let q=[tl,tr,br,bl].map(p=>[p[0]+.5,p[1]+.5]);
    // beter: rechte lijnen door de vier randen passen en die snijden (werkt ook als een hoek in de schaduw ligt of buiten beeld valt)
    const fq=edgeQuad(lab,best,w,h,x0,x1,y0,y1); if(fq) q=fq;
    const qa=Math.abs(q.reduce((a,p,i)=>{const nq=q[(i+1)%4];return a+p[0]*nq[1]-nq[0]*p[1]},0))/2;
    const onEdge=(x0<=1)+(y0<=1)+(x1>=w-2)+(y1>=h-2);  // aantal zijden van de foto die het raakt
    return {q,qa,bestA,frac:bestA/n,box:[[x0,y0],[x1+1,y0],[x1+1,y1+1],[x0,y1+1]],onEdge,contrast:ins/Math.max(1,ni)-out/Math.max(1,n-ni)};
  };
  const quadLike=r=>r&&r.qa>=r.bestA*.8&&r.qa<=r.bestA*1.35;
  // mogelijke uitsnedes, de waarschijnlijkste eerst; null = de hele foto
  const ok=R=>R&&!(R.frac<.04||R.frac>.92||R.contrast<35||R.onEdge>=3);
  const cand=R=>quadLike(R)?{q:R.q,frac:R.frac}:{q:R.box,frac:R.frac,box:true};
  const out=[], R=quadOf(comp(thr));
  if(ok(R)) out.push(cand(R));
  if(R&&thr2>15&&thr2<thr-25){ const R2=quadOf(comp(thr2)); if(ok(R2)&&quadLike(R2)&&R2.frac<.85&&R2.onEdge<=2&&R2.bestA>R.bestA*1.15) out.push({...cand(R2),weak:true}) }
  out.push(null);
  return out;
}

// ---------- recht trekken: perspectief van de vier hoeken naar een rechthoek ----------
function solveH(src,dst){ // dst -> src
  const A=[],b=[];
  for(let i=0;i<4;i++){ const [x,y]=dst[i],[u,v]=src[i];
    A.push([x,y,1,0,0,0,-u*x,-u*y]); b.push(u); A.push([0,0,0,x,y,1,-v*x,-v*y]); b.push(v) }
  for(let c=0;c<8;c++){ let p=c; for(let r=c+1;r<8;r++) if(Math.abs(A[r][c])>Math.abs(A[p][c])) p=r;
    [A[c],A[p]]=[A[p],A[c]]; [b[c],b[p]]=[b[p],b[c]];
    for(let r=0;r<8;r++){ if(r===c) continue; const f=A[r][c]/A[c][c]; for(let k=c;k<8;k++) A[r][k]-=f*A[c][k]; b[r]-=f*b[c] } }
  return b.map((v,i)=>v/A[i][i]);
}
function warp(src,q,OW,OH){
  const {g,W,H}=src, h=solveH(q,[[0,0],[OW,0],[OW,OH],[0,OH]]), o=new Uint8Array(OW*OH);
  for(let y=0;y<OH;y++){ for(let x=0;x<OW;x++){
    const X=x+.5,Y=y+.5, z=h[6]*X+h[7]*Y+1, u=(h[0]*X+h[1]*Y+h[2])/z-.5, v=(h[3]*X+h[4]*Y+h[5])/z-.5;
    const xi=Math.floor(u), yi=Math.floor(v);
    if(xi<0||yi<0||xi>=W-1||yi>=H-1){ o[y*OW+x]=255; continue }
    const fx=u-xi, fy=v-yi, p=yi*W+xi;
    o[y*OW+x]=(g[p]*(1-fx)+g[p+1]*fx)*(1-fy)+(g[p+W]*(1-fx)+g[p+W+1]*fx)*fy } }
  return o;
}
const dist=(a,b)=>Math.hypot(a[0]-b[0],a[1]-b[1]);

// ---------- licht gelijk maken en zwart-wit ----------
function integral(g,W,H){
  const S=new Float64Array((W+1)*(H+1));
  for(let y=1;y<=H;y++){ let row=0; for(let x=1;x<=W;x++){ row+=g[(y-1)*W+x-1]; S[y*(W+1)+x]=S[(y-1)*(W+1)+x]+row } }
  return S;
}
function localMean(S,W,H,x,y,r){
  const x0=Math.max(0,x-r),x1=Math.min(W-1,x+r),y0=Math.max(0,y-r),y1=Math.min(H-1,y+r);
  return (S[(y1+1)*(W+1)+x1+1]-S[y0*(W+1)+x1+1]-S[(y1+1)*(W+1)+x0]+S[y0*(W+1)+x0])/((x1-x0+1)*(y1-y0+1));
}
// achtergrond schatten (grote vakken, alleen het lichte papier) en de foto daardoor delen: schaduw weg, papier wit
function flatten(g,W,H){
  const B=32, bw=Math.ceil(W/B), bh=Math.ceil(H/B), bg=new Float32Array(bw*bh);
  for(let by=0;by<bh;by++) for(let bx=0;bx<bw;bx++){ const h=new Uint32Array(64); let n=0;
    for(let y=by*B;y<Math.min(H,by*B+B);y+=2) for(let x=bx*B;x<Math.min(W,bx*B+B);x+=2){ h[g[y*W+x]>>2]++; n++ }
    let c=0,k=63; for(;k>0;k--){ c+=h[k]; if(c>=n*.25) break } bg[by*bw+bx]=Math.max(40,k*4+2) }
  // gladstrijken
  const sm=new Float32Array(bg.length);
  for(let by=0;by<bh;by++) for(let bx=0;bx<bw;bx++){ let s=0,n=0; for(let dy=-2;dy<=2;dy++) for(let dx=-2;dx<=2;dx++){ const X=bx+dx,Y=by+dy; if(X<0||Y<0||X>=bw||Y>=bh) continue; s+=bg[Y*bw+X]; n++ } sm[by*bw+bx]=s/n }
  const o=new Uint8Array(W*H);
  for(let y=0;y<H;y++){ const fy=Math.min(bh-1.001,Math.max(0,y/B-.5)), y0=Math.floor(fy), ty=fy-y0;
    for(let x=0;x<W;x++){ const fx=Math.min(bw-1.001,Math.max(0,x/B-.5)), x0=Math.floor(fx), tx=fx-x0;
      const b=(sm[y0*bw+x0]*(1-tx)+sm[y0*bw+x0+1]*tx)*(1-ty)+(sm[(y0+1)*bw+x0]*(1-tx)+sm[(y0+1)*bw+x0+1]*tx)*ty;
      o[y*W+x]=Math.max(0,Math.min(255,255*g[y*W+x]/b)) } }
  // contrast oprekken: de donkerste 1% wordt zwart
  const h=new Uint32Array(256); for(let i=0;i<o.length;i+=3) h[o[i]]++;
  let c=0,lo=0; const n=Math.ceil(o.length/3); for(;lo<200;lo++){ c+=h[lo]; if(c>n*.01) break }
  const f=255/Math.max(40,255-lo); for(let i=0;i<o.length;i++) o[i]=Math.max(0,Math.min(255,(o[i]-lo)*f));
  return o;
}
function binarize(g,W,H,r){
  const S=integral(g,W,H), o=new Uint8Array(W*H);
  for(let y=0;y<H;y++) for(let x=0;x<W;x++){ const m=localMean(S,W,H,x,y,r), v=g[y*W+x]; o[y*W+x]=(v<m*.86&&v<215)?0:255 }
  return o;
}
// afstand tussen twee tekstregels (regelafstand), uit de herhaling in het rijprofiel
function linePitch(b,W,H){
  const prof=new Float32Array(H); let mean=0;
  for(let y=0;y<H;y++){ let n=0; for(let x=0;x<W;x+=2) if(!b[y*W+x]) n++; prof[y]=n; mean+=n } mean/=H;
  for(let y=0;y<H;y++) prof[y]-=mean;
  const ac=[]; let mx=0; const L=Math.min(400,H>>2);
  for(let l=8;l<L;l++){ let s=0; for(let y=0;y+l<H;y++) s+=prof[y]*prof[y+l]; s/=(H-l); ac[l]=s; if(s>mx) mx=s }
  if(!(mx>0)) return null;
  // eerste duidelijke top (niet een veelvoud ervan)
  for(let l=9;l<L-1;l++) if(ac[l]>=mx*.6&&ac[l]>=ac[l-1]&&ac[l]>=ac[l+1]) return l;
  return null;
}
// kleine scheefstand rechtzetten: de hoek waarbij de rijen het scherpst gescheiden zijn
function skewAngle(b,W,H,max){
  const sw=Math.min(W,500), s=W/sw, sh=Math.round(H/s), pts=[];
  for(let y=0;y<sh;y++) for(let x=0;x<sw;x++) if(!b[Math.floor(y*s)*W+Math.floor(x*s)]) pts.push(x,y);
  if(pts.length<200) return 0;
  let best=0,bv=-1;
  for(let a=-max;a<=max+.001;a+=.25){ const t=Math.tan(a*Math.PI/180), prof=new Float32Array(sh+sw);
    for(let i=0;i<pts.length;i+=2){ const y=Math.round(pts[i+1]-pts[i]*t+sw*.5); if(y>=0&&y<prof.length) prof[y]++ }
    let v=0; for(let i=0;i<prof.length;i++) v+=prof[i]*prof[i]; if(v>bv+1e-9){bv=v;best=a} }
  return best;
}
function toCanvas(g,W,H){
  const c=document.createElement('canvas'); c.width=W; c.height=H; const x=c.getContext('2d'), im=x.createImageData(W,H), d=im.data;
  for(let i=0,j=0;i<g.length;i++,j+=4){ d[j]=d[j+1]=d[j+2]=g[i]; d[j+3]=255 }
  x.putImageData(im,0,0); return c;
}

// ---------- de hele voorbewerking ----------
async function prepReceipt(file,which){
  const src=file&&file.g?file:await loadGray(file), {W,H,small}=src;
  const cands=findPaper(small), pf=cands[Math.min(which||0,cands.length-1)];
  let q=pf?pf.q.map(p=>[p[0]/small.s,p[1]/small.s]):[[0,0],[W,0],[W,H],[0,H]];
  // een klein stukje van de rand af, daar zitten schaduw en tafel
  if(pf){ const cx=q.reduce((a,p)=>a+p[0],0)/4, cy=q.reduce((a,p)=>a+p[1],0)/4; q=q.map(p=>[p[0]+(cx-p[0])*.008,p[1]+(cy-p[1])*.008]) }
  const qw=(dist(q[0],q[1])+dist(q[3],q[2]))/2, qh=(dist(q[0],q[3])+dist(q[1],q[2]))/2;
  // eerst op ware grootte (max 1600 breed), dan de letters op de goede maat brengen
  let OW=Math.round(Math.min(1600,qw)), OH=Math.round(OW*qh/qw);
  if(OH>9000){ OH=9000; OW=Math.round(OH*qw/qh) }
  let g=flatten(warp(src,q,OW,OH),OW,OH), b=binarize(g,OW,OH,Math.max(10,Math.round(OW/40)));
  // scheefstand die na het rechttrekken nog over is (of als er geen papier gevonden is)
  const ang=skewAngle(b,OW,OH,pf&&!pf.box?2.5:8);
  const lh=linePitch(b,OW,OH)||PITCH, f=Math.max(.5,Math.min(3,PITCH/lh));
  if(Math.abs(f-1)>.12||Math.abs(ang)>=.5){
    // hoek en schaal samen terugrekenen naar de vier hoeken in de foto
    const t=ang*Math.PI/180, cs=Math.cos(t), sn=Math.sin(t), cx=OW/2, cy=OH/2;
    const H1=solveH(q,[[0,0],[OW,0],[OW,OH],[0,OH]]);
    const map=(x,y)=>{ const z=H1[6]*x+H1[7]*y+1; return [(H1[0]*x+H1[1]*y+H1[2])/z,(H1[3]*x+H1[4]*y+H1[5])/z] };
    const rot=(x,y)=>[cx+(x-cx)*cs-(y-cy)*sn, cy+(x-cx)*sn+(y-cy)*cs];
    q=[[0,0],[OW,0],[OW,OH],[0,OH]].map(p=>map(...rot(...p)));
    OW=Math.round(OW*f); OH=Math.round(OH*f);
    if(OW*OH>14e6){ const k=Math.sqrt(14e6/(OW*OH)); OW=Math.round(OW*k); OH=Math.round(OH*k) }
    g=flatten(warp(src,q,OW,OH),OW,OH); b=binarize(g,OW,OH,Math.round(LINE*1.6));
  } else b=binarize(g,OW,OH,Math.round(LINE*1.6*f));
  return {W:OW,H:OH,g,b,crop:!!pf,box:pf&&pf.box,ang,lh,f,src,n:cands.length};
}

// ---------- lezen en de woorden tot rijen maken ----------
function rowsOf(data){
  const words=[];
  (data.blocks||[]).forEach(bl=>(bl.paragraphs||[]).forEach(pa=>(pa.lines||[]).forEach(li=>(li.words||[]).forEach(w=>{
    const t=String(w.text||'').trim(); if(t) words.push({t,c:w.confidence,x0:w.bbox.x0,x1:w.bbox.x1,y0:w.bbox.y0,y1:w.bbox.y1}) }))));
  if(!words.length) return [];
  const hs=words.map(w=>w.y1-w.y0).sort((a,b)=>a-b), mh=hs[hs.length>>1]||20;
  words.sort((a,b)=>(a.y0+a.y1)-(b.y0+b.y1));
  const rows=[];
  for(const w of words){ const cy=(w.y0+w.y1)/2;
    let r=rows.find(r=>Math.abs(r.cy-cy)<mh*.55&&!r.w.some(o=>o.x0<w.x1-2&&w.x0<o.x1-2));
    if(!r){ r={cy,w:[]}; rows.push(r) } r.w.push(w); r.cy=r.w.reduce((a,o)=>a+(o.y0+o.y1)/2,0)/r.w.length }
  rows.sort((a,b)=>a.cy-b.cy);
  const isNum=t=>/\d[.,]\s?\d{2}/.test(t)||/^-?\d{3,4}-?$/.test(t);
  return rows.map((r,i)=>{ r.w.sort((a,b)=>a.x0-b.x0);
    const am=r.w.filter(w=>isNum(w.t)), al=r.w.filter(w=>/[a-z]{2}/i.test(w.t));
    return {i,t:r.w.map(w=>w.t).join(' '),c:am.length?Math.min(...am.map(w=>w.c)):null,cn:al.length?al.reduce((a,w)=>a+w.c,0)/al.length:null,
      y0:Math.min(...r.w.map(w=>w.y0)),y1:Math.max(...r.w.map(w=>w.y1)),x0:Math.min(...r.w.map(w=>w.x0)),x1:Math.max(...r.w.map(w=>w.x1))} });
}
async function ocrRows(canvas,st,label){
  const wk=await ocrNlWorker(st,label);
  await wk.setParameters({tessedit_pageseg_mode:'6',preserve_interword_spaces:'1',user_defined_dpi:'300'});
  const r=await wk.recognize(canvas,{},{text:true,blocks:true});
  return {rows:rowsOf(r.data),conf:r.data.confidence||0};
}
// een strookje van de foto bij elke regel, om naast de gelezen tekst te tonen
function strips(canvas,rows,res){
  const W=canvas.width, out={};
  res.l.forEach(l=>{ const r=rows.find(x=>x.i===l.ri); if(!r) return;
    const pad=Math.round((r.y1-r.y0)*.22), y0=Math.max(0,r.y0-pad), h=Math.min(canvas.height-y0,r.y1-r.y0+2*pad), s=Math.min(1,640/W);
    const c=document.createElement('canvas'); c.width=Math.round(W*s); c.height=Math.max(1,Math.round(h*s));
    c.getContext('2d').drawImage(canvas,0,y0,W,h,0,0,c.width,c.height); out[l.ri]=c.toDataURL('image/jpeg',.7) });
  return out;
}
const better=(a,b)=>{ // is uitkomst a beter dan b?
  if(!b) return true; const ca=a.r.chk, cb=b.r.chk;
  if(ca.ok!==cb.ok) return ca.ok;
  const da=ca.diff==null?99:Math.abs(ca.diff), db=cb.diff==null?99:Math.abs(cb.diff);
  if(Math.abs(da-db)>.004) return da<db;
  return a.r.l.length+a.conf/100>b.r.l.length+b.conf/100;
};
// readReceipt(file, st, {alias}) -> {text, r (uitkomst van BonParse), strips, image (rechtgetrokken bon, jpg), info}
async function readReceipt(file,st,opts){
  opts=opts||{}; st=st||(()=>{});
  st('Bon zoeken en rechtzetten…');
  let best=null, P=await prepReceipt(file,0), passes=0; const log=[];
  const src=P.src, nc=P.n;
  // per uitsnede eerst zwart-wit, dan grijs; stoppen zodra de optelling klopt (hooguit 4 keer lezen)
  for(let c=0;c<nc&&passes<4;c++){
    if(c>0){ st('Bon anders uitsnijden…'); P=await prepReceipt(src,c) }
    const gc=toCanvas(P.g,P.W,P.H);
    for(const kind of ['zwart-wit','grijs']){
      if(passes>=4) break;
      const cv=kind==='grijs'?gc:toCanvas(P.b,P.W,P.H), o=await ocrRows(cv,st,passes?'Nog een keer lezen…':'');
      passes++;
      const r=BonParse.parseReceipt(o.rows,{alias:opts.alias});
      const res={rows:o.rows,conf:o.conf,r,text:o.rows.map(x=>x.t).join('\n'),pass:kind+(c?' '+c:''),gc,P};
      log.push({pass:res.pass,ok:r.chk.ok,diff:r.chk.diff,n:r.l.length,text:res.text});
      if(better(res,best)) best=res;
      if(best.r.chk.ok) break;
    }
    if(best.r.chk.ok) break;
  }
  const {gc,P:BP}=best;
  best.strips=strips(gc,best.rows,best.r);
  const s=Math.min(1,900/BP.W), ic=document.createElement('canvas'); ic.width=Math.round(BP.W*s); ic.height=Math.round(BP.H*s); ic.getContext('2d').drawImage(gc,0,0,ic.width,ic.height);
  best.image=ic.toDataURL('image/jpeg',.7);
  best.info={crop:BP.crop,box:BP.box,ang:BP.ang,lh:BP.lh,f:BP.f,W:BP.W,H:BP.H,pass:best.pass,passes};
  best.log=log; delete best.gc; delete best.P;
  return best;
}

window.bonScan={readReceipt,strips,prepReceipt,findPaper,rowsOf,_toCanvas:toCanvas,_loadGray:loadGray};
})();
