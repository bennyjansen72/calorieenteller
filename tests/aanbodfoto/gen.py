# Nagebootste foto's van folders, schap-etiketten en bordjes voor de fotobenchmark (tests/aanbodfoto/bench.js).
#   cd tests/aanbodfoto && mkdir -p img && python3 gen.py
# Elke foto krijgt de verwachte aanbiedingen in img/expected.json: [naam-woord, actie, nu, van, extra].
import json, numpy as np
from PIL import Image, ImageDraw, ImageFont, ImageFilter
B='/usr/share/fonts/opentype/inter/Inter-Bold.otf'; X='/usr/share/fonts/opentype/inter/Inter-Black.otf'; R='/usr/share/fonts/opentype/inter/Inter-Regular.otf'
D='/usr/share/fonts/truetype/dejavu/DejaVuSans-Bold.ttf'; DR='/usr/share/fonts/truetype/dejavu/DejaVuSans.ttf'
F=lambda p,s: ImageFont.truetype(p,s)

def price(d,x,y,eur,cents,size,fill,font=X):
    """grote euro's met kleine, hoge centen, zoals in folders"""
    f=F(font,size); fc=F(font,int(size*.48))
    d.text((x,y),eur,font=f,fill=fill); w=d.textbbox((x,y),eur,font=f)[2]
    d.text((w+size*.04,y+size*.08),cents,font=fc,fill=fill)
    return d.textbbox((w,y),cents,font=fc)[2]

def blob(d,box,seed):
    rnd=np.random.default_rng(seed); x0,y0,x1,y1=box
    d.rectangle(box,fill=tuple(int(v) for v in rnd.integers(150,235,3)))
    for _ in range(6):
        cx,cy=rnd.integers(x0,x1),rnd.integers(y0,y1); r=rnd.integers(20,70)
        d.ellipse((cx-r,cy-r,cx+r,cy+r),fill=tuple(int(v) for v in rnd.integers(60,220,3)))

def tile(im,x,y,w,h,t,seed):
    d=ImageDraw.Draw(im)
    blob(d,(x+20,y+20,x+w-20,y+int(h*.42)),seed)
    d.text((x+24,y+int(h*.46)),t['name'],font=F(B,int(w*.075)),fill=(25,25,25))
    if t.get('sub'): d.text((x+24,y+int(h*.46)+int(w*.1)),t['sub'],font=F(R,int(w*.05)),fill=(70,70,70))
    py=y+int(h*.66)
    if t.get('act'):
        col=t.get('col',(225,20,30))
        d.rounded_rectangle((x+20,py,x+int(w*.55),py+int(h*.3)),radius=24,fill=col)
        lines=t['act']; fs=int(w*.085)
        for i,l in enumerate(lines): d.text((x+40,py+20+i*int(fs*1.25)),l,font=F(X,fs),fill=(255,255,255))
    if t.get('p'):
        e,c=t['p']
        d.rectangle((x+int(w*.58),py,x+w-20,py+int(h*.3)),fill=(255,220,0))
        price(d,x+int(w*.6),py+10,e,c,int(w*.17),(0,0,0))
    if t.get('van'): d.text((x+int(w*.6),py+int(h*.3)+6),'van '+t['van'],font=F(R,int(w*.045)),fill=(60,60,60))

def folder(tiles,header,foot,seed,W=1600,H=2100):
    im=Image.new('RGB',(W,H),(250,250,248)); d=ImageDraw.Draw(im)
    d.rectangle((0,0,W,150),fill=(0,100,200)); d.text((40,30),header,font=F(X,80),fill=(255,255,255))
    d.text((40,170),foot,font=F(R,34),fill=(30,30,30))
    cols=2; tw=(W-60)//cols; th=(H-260)//((len(tiles)+1)//2)
    for i,t in enumerate(tiles): tile(im,30+(i%cols)*tw,240+(i//cols)*th,tw,th,t,seed+i)
    return im

def label(name,sub,e,c,unit,bonus=None,W=1100,H=560):
    im=Image.new('RGB',(W,H),(246,246,240)); d=ImageDraw.Draw(im)
    d.text((40,30),name,font=F(D,62),fill=(20,20,20)); d.text((40,110),sub,font=F(DR,40),fill=(60,60,60))
    price(d,560,170,e,c,230,(10,10,10),D)
    d.text((40,460),unit,font=F(DR,34),fill=(40,40,40))
    if bonus:
        d.rectangle((40,200,500,420),fill=(255,120,0))
        for i,l in enumerate(bonus): d.text((70,220+i*95),l,font=F(D,78),fill=(255,255,255))
    return im

def sign(lines,colbg,W=1200,H=900):
    im=Image.new('RGB',(W,H),colbg); d=ImageDraw.Draw(im); y=60
    for txt,size,fnt in lines:
        f=F(fnt,size); w=d.textbbox((0,0),txt,font=f)[2]; d.text(((W-w)//2,y),txt,font=f,fill=(255,255,255)); y+=int(size*1.25)
    return im

def photo(im,rot,persp,seed,blur=1.2,bg=(120,110,95),out=(3024,4032),fill=.86,shade=True):
    rnd=np.random.default_rng(seed); p=im.rotate(rot,expand=True,fillcolor=bg,resample=Image.BICUBIC)
    W,H=p.size; k=min(out[0]*fill/W,out[1]*fill/H); p=p.resize((int(W*k),int(H*k)),Image.BICUBIC)
    canvas=Image.new('RGB',out,bg); canvas.paste(p,((out[0]-p.size[0])//2,(out[1]-p.size[1])//2))
    if persp:
        w,h=out; dx=w*persp
        canvas=canvas.transform(out,Image.QUAD,(dx,0,0,h,w,h,w-dx,0),resample=Image.BICUBIC,fillcolor=bg)
    a=np.array(canvas).astype(float)
    if shade:
        yy,xx=np.mgrid[0:out[1],0:out[0]]; a*=(0.72+0.28*np.clip(xx/out[0]+0.3*np.sin(yy/out[1]*3),0,1))[...,None]
    a+=rnd.normal(0,6,a.shape)
    img=Image.fromarray(np.clip(a,0,255).astype('uint8')).filter(ImageFilter.GaussianBlur(blur))
    return img

exp={}
def save(name,img,offers,store='',end=''):
    img.save('img/'+name+'.jpg',quality=85); exp[name]={'s':store,'end':end,'o':offers}

T1=[{'name':'Jumbo Pindakaas','sub':'600 gram','p':('2','49'),'van':'3,29'},
    {'name':'Lipton Ice Tea','sub':'alle soorten 1,5 liter','act':['2 VOOR','3,00']},
    {'name':'Unox Rookworst','sub':'275 gram','act':['1+1','GRATIS'],'p':('3','49')},
    {'name':'Komkommer','sub':'per stuk','p':('0','69')}]
f1=folder(T1,'JUMBO','Geldig van wo 9 t/m di 15 december',1)
save('folder_jumbo',photo(f1,1.5,.03,1),[['pindakaas','prijs',2.49,3.29],['ice tea','nvoor',3.0,None,2],['rookworst','plus',None,3.49],['komkommer','prijs',0.69,None]],'Jumbo','2026-12-15')
T2=[{'name':'AH Halfvolle melk','sub':'1 liter','act':['2 VOOR','2,00'],'col':(0,120,220)},
    {'name':"Lay's chips",'sub':'alle soorten 225 gram','act':['2e HALVE','PRIJS'],'col':(255,120,0),'p':('2','29')},
    {'name':'Douwe Egberts','sub':'Aroma Rood 500 gram','act':['25%','KORTING'],'col':(255,120,0)},
    {'name':'Hak bruine bonen','sub':'720 gram','p':('1','49'),'van':'2,19'}]
f2=folder(T2,'BONUS','Bonus week 50: geldig t/m zondag 13 december',7)
save('folder_ah',photo(f2,-2.0,.04,2,blur=1.6),[['melk','nvoor',2.0,None,2],['chips','tweede',None,2.29],['douwe','pct',None,None],['bonen','prijs',1.49,2.19]],'Albert Heijn','2026-12-13')
save('etiket_rijst',photo(label('AH Basmati rijst','1 kg','2','49','Prijs per kg 2,49'),2,.0,3,out=(3024,2268),fill=.8),[['basmati','prijs',2.49,None]])
save('etiket_bonus',photo(label('Hak kidneybonen','400 gram','1','79','Prijs per kg 4,48',['1+1','GRATIS']),-3,.05,4,out=(3024,2268),fill=.8),[['kidneybonen','plus',None,1.79]])
save('bordje_rood',photo(sign([('Coca-Cola',110,X),('1,5 liter',70,R),('3 voor 5,00',150,X),('t/m zaterdag',60,R)],(210,20,30)),0,.02,5,out=(3024,2268),fill=.8),[['coca','nvoor',5.0,None,3]],'','2026-12-12')
T3=[{'name':'Milsani yoghurt','sub':'1 liter','p':('0','99'),'van':'1,29'},
    {'name':'Rundergehakt','sub':'500 gram','act':['3 VOOR','10,-'],'col':(0,80,170)},
    {'name':'Bananen','sub':'per kilo','p':('1','49')},
    {'name':'Chocolade reep','sub':'200 gram','act':['50%','KORTING'],'col':(220,0,40)},
    {'name':'Spaghetti','sub':'500 gram','act':['2+1','GRATIS'],'col':(220,0,40),'p':('1','19')},
    {'name':'Appelsap','sub':'1,5 liter','p':('1','79'),'van':'2,39'}]
f3=folder(T3,'LIDL','Deze week: geldig t/m zondag 13 december',11,W=1600,H=2600)
save('folder_lidl',photo(f3,3.5,.06,6,blur=2.2,shade=True),[['yoghurt','prijs',0.99,1.29],['gehakt','nvoor',10.0,None,3],['bananen','prijs',1.49,None],['chocolade','pct',None,None],['spaghetti','plus',None,1.19],['appelsap','prijs',1.79,2.39]],'Lidl','2026-12-13')
dim=photo(label('Calve Pindakaas','350 gram','3','29','Prijs per kg 9,40'),-1,.08,8,out=(3024,2268),fill=.7,blur=2.0)
from PIL import ImageEnhance
save('etiket_donker',ImageEnhance.Brightness(dim).enhance(.55),[['pindakaas','prijs',3.29,None]])
exp_file=open('img/expected.json','w'); json.dump(exp,exp_file,indent=1); exp_file.close()
print('ok',len(exp))
