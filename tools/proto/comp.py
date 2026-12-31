from PIL import Image,ImageDraw
import numpy as np,math
S='';I='assets-raw/'
def key(f):
    n=np.array(Image.open(I+f).convert('RGB')).astype(float);m=np.maximum(n[...,0],n[...,2]);k=n[...,1]-m
    a=np.clip((100-k)/70,0,1);n[...,1]=np.minimum(n[...,1],m+4)
    return np.dstack([n,a*255])
def pre(n):
    o=n;return Image.fromarray(o.round().clip(0,255).astype('uint8'),'RGBA')
def fin(im,th=120):
    n=np.array(im).astype(float);n[...,3]=(n[...,3]>th)*255
    return Image.fromarray(n.clip(0,255).astype('uint8'),'RGBA')
def place(src,anc,scale,ang=0,size=160):
    # affine: output px -> source px, supersampled; anchor lands at centre
    q=6;N=size*q;c=N/2;s=1/(scale*q);t=math.radians(ang);co,si=math.cos(t)*s,math.sin(t)*s
    m=(co,-si,anc[0]-co*c+si*c, si,co,anc[1]-si*c-co*c)
    return fin(src.transform((N,N),Image.AFFINE,m,Image.BILINEAR).resize((size,size),Image.BOX))
import os
H=int(os.environ.get('H','80'));Z=H/80
K=H/325
def cells(f,sh):
    n=key(f);out=[]
    for i,(x,y) in enumerate(sh):
        cx,cy=336*(i%4),378*(i//4);c=np.zeros_like(n);c[cy:cy+378,cx:cx+336]=n[cy:cy+378,cx:cx+336]
        if f=='PL-A0-ROL.png' and i==5: c[:cy+22]=0; c[cy+22:cy+45,:cx+112]=0; c[cy+22:cy+45,cx+158:]=0
        ys,xs=np.where(c[...,3]>150);b=ys.max()
        out.append((place(pre(c),(x,y),K),(b-y)*K,(xs.min(),ys.min(),xs.max(),b)))
    return out
R=[(138,175),(470,200),(808,173),(1145,170)];R+=[(x,y+378) for x,y in R]
RUN=cells('PL-A0-RUN.png',R)
ACT=cells('PL-A0-ACT.png',[(130,182),(463,181),(800,155),(1131,154),(131,577),(465,600),(764,613),(1117,567)])
ROL=cells('PL-A0-ROL.png',[(165,190),(500,230),(800,230),(1130,210),(100,560),(490,560),(815,600),(1190,680)])
for n,l in(('RUN',RUN),('ACT',ACT),('ROL',ROL)): print(n,[(b[2]-b[0],b[3]-b[1]) for _,_,b in l],'base',[b[3]%378 for _,_,b in l])
arm=pre(key('PL-A0-ARM.png'));gun=pre(key('W-HG-1.png'))
KA=.095*Z;KG=.034*Z
def rig(ang):
    return ang
cache={}
def part(n,ang):
    ang=round(ang/11.25)*11.25
    if (n,ang) not in cache:
        cache[n,ang]={'f':lambda:place(arm.crop((0,0,512,512)),(95,268),KA,ang),'b':lambda:place(arm.crop((512,512,1024,1024)),(110,228),KA,ang),'g':lambda:place(gun,(235,400),KG,ang)}[n]()
    return cache[n,ang]
def P(c,im,x,y): c.alpha_composite(im,(int(round(x))-80,int(round(y))-80))
def rot(dx,dy,a):
    t=math.radians(a);return dx*math.cos(t)+dy*math.sin(t),-dx*math.sin(t)+dy*math.cos(t)
def draw(c,fr,x,ground,ang=None,flash=False):
    im,b,_=fr;y=ground-b
    if ang is None: P(c,im,x,y);return
    a=round(ang/11.25)*11.25
    P(c,part('b',a),x+9*Z,y)
    P(c,im,x,y)
    hx,hy=rot((345-95)*KA,(278-268)*KA,a);P(c,part('g',a),x+hx,y+hy);P(c,part('f',a),x,y)
    if flash:
        mx,my=rot((345-95)*KA+(1250-235)*KG+4,(278-268)*KA+(248-400)*KG,a);d=ImageDraw.Draw(c);mx+=x;my+=y
        d.ellipse((mx-5,my-4,mx+7,my+4),fill=(255,190,80,255));d.ellipse((mx-3,my-2,mx+4,my+2),fill=(255,250,210,255))
if __name__=='__main__':
    sc=Image.new('RGBA',(640,360),(70,74,74,255));g=110
    for i,a in enumerate((0,22.5,45,-22.5,-45)): draw(sc,ACT[0],50+i*125,g,a,i==0)
    for i in range(8): draw(sc,RUN[i],40+i*78,225,0)
    for i in range(2,8): draw(sc,ACT[i],40+(i-2)*100,345-(15 if i in(2,3) else 0),0)
    sc.resize((1920,1080),0).convert('RGB').save(S+'out/rig.png')
