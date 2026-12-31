import os; os.environ['H']='96'
from comp import *
n=key('PL-A0-RUN.png')
AN=[(138,175),(134,200),(136,173)]          # shoulder in cell coords
HIP=[262,285,268]; SPLIT=[172,178,166]      # hip line / x separating legs
FOOT=[357,358,358]
def cell(i): return n[0:378,336*i:336*i+336].copy()
def tint(c,i,side,m=(.62,.62,.70)):
    h,w=c.shape[:2];Y,X=np.mgrid[:h,:w];r,g,b=c[...,0],c[...,1],c[...,2]
    coat=(r-b>62)&(Y<HIP[i]+38)
    reg=(Y>HIP[i]-12)&~coat&((X<SPLIT[i]) if side=='L' else (X>=SPLIT[i]))
    if i==0: reg&=~((side=='L')&(Y<262))
    for k in range(3): c[...,k]=np.where(reg,c[...,k]*m[k],c[...,k])
    return c
def lift(c,i,d):   # raise upper body by d px, stretching only the legs
    if not d: return c
    im=Image.fromarray(c.clip(0,255).astype('uint8'),'RGBA');h=HIP[i];f=FOOT[i]+2
    out=Image.new('RGBA',im.size);out.paste(im.crop((0,d,336,h)),(0,0));out.paste(im.crop((0,h,336,f)).resize((336,f-h+d),Image.BICUBIC),(0,h-d))
    return np.array(out).astype(float)
# (cell, lift, air px, dark side when near leg leads, ticks of 20ms)
HALF=[(0,0,0,'L',3),(1,17,0,'L',4),(2,0,0,'R',4),(0,0,4,'R',3)]
CYC=[]
for half in(0,1):
    for i,d,air,dark,t in HALF:
        s=dark if half==0 else {'L':'R','R':'L'}[dark]
        c=lift(tint(cell(i),i,s),i,d);ax,ay=AN[i]
        CYC.append(((place(Image.fromarray(c.clip(0,255).astype('uint8'),'RGBA'),(ax,ay-d),K),(FOOT[i]-ay+d)*K,None),air,t))
OLD=[((RUN[i][0],RUN[i][1],None),0,5) for i in(0,1,2)]
if __name__=='__main__':
    sh=Image.new('RGBA',(8*110,130),(150,150,142,255))
    for k,(f,air,t) in enumerate(CYC): draw(sh,f,42+k*110,118-air,0)
    sh.resize((1760,260),0).convert('RGB').save('out/run_sheet.png')
    from PIL import ImageDraw
    def seq(C):
        o=[]
        for f,a,t in C:o+=[(f,a)]*t
        return o
    A=seq(OLD);B=seq(CYC);T=28*3;per=95.2*1.15;W=300
    rng=np.random.default_rng(1);tile=Image.new('RGB',(110,40),(108,106,98));d=ImageDraw.Draw(tile);d.line((0,0,110,0),fill=(150,146,134))
    for _ in range(16):
        x,y=rng.integers(0,100),rng.integers(4,38);d.line((x,y,x+rng.integers(3,9),y),fill=(82,80,74))
    F=[]
    for t in range(0,T):
        im=Image.new('RGBA',(W*2+6,160),(176,174,164,255));off=round(t*110*3/T)%110
        for x in range(-1,7): im.paste(tile,(x*110-off,125))
        ImageDraw.Draw(im).rectangle((W,0,W+5,160),fill=(30,30,30,255))
        f,a=A[t%15];draw(im,f,120,130-a,0)
        f,a=B[t%28];draw(im,f,W+126,130-a,0)
        F.append(im.convert('RGB').resize((1212,320),0))
    P=F[0].quantize(128);Q=[f.quantize(palette=P,dither=0) for f in F]
    Q[0].save('out/run_before_after.gif',save_all=True,append_images=Q[1:],duration=20,loop=0)
