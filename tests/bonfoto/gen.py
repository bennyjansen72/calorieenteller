import sys,json,random,numpy as np
from PIL import Image,ImageDraw,ImageFont,ImageFilter
from receipts import ALL
def render(lines,font,fs,ink):
    f=ImageFont.truetype(font,fs); cw=f.getbbox('M'*42)[2]; lh=int(fs*1.35)
    W=cw+fs*3; H=lh*len(lines)+fs*4
    im=Image.new('L',(W,H),245); d=ImageDraw.Draw(im)
    for i,l in enumerate(lines): d.text((fs*1.5,fs*2+i*lh),l,fill=ink,font=f)
    return im
def thermal(paper,seed):
    rnd=np.random.default_rng(seed); a=np.array(paper).astype(float)
    W,H=paper.size
    # smaller lettertype: horizontaal samendrukken (smalle bonprinter-letters), lage resolutie
    small=paper.resize((int(W*0.42),int(H*0.5)),Image.BILINEAR).resize((int(W*0.8),H),Image.NEAREST)
    a=np.array(small).astype(float)
    ink=a<160
    fade=rnd.uniform(0.0,1.0,a.shape)<0.18           # uitgevallen puntjes
    a[ink&fade]=230
    cols=np.clip(rnd.normal(1,0.35,a.shape[1]),0.3,1.0)  # verticale strepen (printkop)
    a=255-(255-a)*cols[None,:]
    rows=np.linspace(0.7,1.0,a.shape[0])[:,None]; a=255-(255-a)*rows
    return Image.fromarray(np.clip(a,0,255).astype('uint8'))
def curl(im,amp,seed):
    a=np.array(im); H,W=a.shape[:2]; out=np.empty_like(a)
    for x in range(W):
        dy=int(amp*np.sin(x/W*np.pi*1.3+seed)); out[:,x]=np.roll(a[:,x],dy,axis=0)
    return Image.fromarray(out)
def photo(paper,rot,persp,seed,outW=3024,outH=4032,blur=1.0,shadow=True,bg=(110,90,70),fill=0.86,band=False):
    rnd=np.random.default_rng(seed)
    p=paper.convert('RGB')
    # papier op achtergrond, ~70% van de hoogte
    sc=outH*fill/p.height; p=p.resize((int(p.width*sc),int(p.height*sc)),Image.BICUBIC)
    canvas=Image.new('RGB',(outW,outH),bg)
    noise=rnd.normal(0,12,(outH,outW,1)); canvas=Image.fromarray(np.clip(np.array(canvas)+noise,0,255).astype('uint8'))
    mask=Image.new('L',p.size,255)
    p=p.rotate(rot,expand=True,resample=Image.BICUBIC,fillcolor=(0,0,0)); mask=mask.rotate(rot,expand=True)
    x=(outW-p.width)//2; y=(outH-p.height)//2; canvas.paste(p,(x,y),mask)
    # perspectief: bovenkant smaller
    if persp:
        w,h=canvas.size; d=persp*w
        coeffs=find_coeffs([(0,0),(w,0),(w,h),(0,h)],[(-d,0),(w+d,0),(w,h),(0,h)])
        canvas=canvas.transform((w,h),Image.PERSPECTIVE,coeffs,Image.BICUBIC,fillcolor=bg)
    a=np.array(canvas).astype(float)
    if shadow:
        yy,xx=np.mgrid[0:outH,0:outW]; g=0.62+0.38*(xx/outW)*0.6+0.38*(yy/outH)*0.4
        a*=g[...,None]
    if band:
        a[:, :int(outW*0.45)]*=0.45
    a+=rnd.normal(0,6,a.shape)
    im=Image.fromarray(np.clip(a,0,255).astype('uint8')).filter(ImageFilter.GaussianBlur(blur))
    return im
def find_coeffs(pa,pb):
    m=[]
    for p1,p2 in zip(pa,pb):
        m.append([p1[0],p1[1],1,0,0,0,-p2[0]*p1[0],-p2[0]*p1[1]]); m.append([0,0,0,p1[0],p1[1],1,-p2[1]*p1[0],-p2[1]*p1[1]])
    A=np.array(m,float); B=np.array(pb).reshape(8)
    return np.linalg.lstsq(A,B,rcond=None)[0]
out={}
FONTS=['/usr/share/fonts/truetype/dejavu/DejaVuSansMono.ttf','/usr/share/fonts/truetype/liberation/LiberationMono-Regular.ttf']
cases=[('ah_thermal',0,2,0.03,1.2,dict(thermal=True)),('jumbo_thermal',1,-3,0.02,1.4,dict(thermal=True,curl=25)),('ahlong_thermal',0,1,0.02,1.2,dict(thermal=True,fill=0.95)),('lidl_curl',0,2,0.04,1.3,dict(curl=15)),('jumbo_far',0,2,0.03,1.6,dict(fill=0.5)),('lidl_shadow',1,-2,0.02,1.2,dict(band=True)),('plus_faded',0,1,0.03,1.3,dict(ink=165)),('ah_white',1,3,0.03,1.1,dict(bg=(225,222,215))),('ahlong_x',1,1.5,0.03,1.2,dict(fill=0.95)),('ah',0,2.5,0.04,1.0),('jumbo',1,-3.5,0.0,1.2),('lidl',0,1.5,0.06,1.4),('plus',1,-1.0,0.02,0.8),('ah_hard',1,6,0.07,1.6)]
cases=[c if len(c)==6 else c+(dict(),) for c in cases]
for name,fi,rot,persp,blur,kw in cases:
    L,exp=ALL[name.split('_')[0]]()
    ink=kw.pop('ink',70 if 'hard' not in name else 110)
    paper=render(L,FONTS[fi],40,ink)
    if kw.pop('thermal',False): paper=thermal(paper,7)
    c=kw.pop('curl',0)
    if c: paper=curl(paper,c,1)
    photo(paper,rot,persp,sum(map(ord,name)),blur=blur,**kw).save(f'img/{name}.jpg',quality=85)
    out[name]=exp
import os
old=json.load(open('img/expected.json')) if os.path.exists('img/expected.json') else {}
out.update({k:v for k,v in old.items() if k.startswith('real')}); json.dump(out,open('img/expected.json','w'))
open('img/texts.json','w').write(json.dumps({k:'\n'.join(f()[0]) for k,f in ALL.items()}))
