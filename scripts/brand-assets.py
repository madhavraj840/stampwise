# Makes the web logo files in public/brand/ from the originals in brand/. Run: python scripts/brand-assets.py
# Originals have solid backgrounds; this cuts the background out (alpha unmixing) so a logo sits on any page colour.
from PIL import Image
O=(228,87,46);BLK=(10,10,10);WHT=(255,255,255);LIGHT_TX=(242,242,240)
def unmix(px,bg,fg):  # alpha of fg over bg, from the channel where they differ most
    i=max(range(3),key=lambda k:abs(fg[k]-bg[k]));d=fg[i]-bg[i]
    return max(0.,min(1.,(px[i]-bg[i])/d)) if d else 0.
def cut(src,bg,pick,out,recolor=None,keep=None):
    im=Image.open(src).convert('RGB');W,H=im.size;o=Image.new('RGBA',(W,H));p=im.load();q=o.load()
    for y in range(H):
        for x in range(W):
            c=p[x,y]
            if keep and keep[0]<=x<keep[2] and keep[1]<=y<keep[3]:q[x,y]=c+(255,);continue
            fg=pick(c);a=unmix(c,bg,fg);fg=(recolor or {}).get(fg,fg);q[x,y]=fg+(round(a*255),)
    o=o.crop(o.getbbox());o.save(out,optimize=True);print(out,o.size)
gray=lambda c:max(c)-min(c)<24
# wordmark: one orange colour; light file cut from the white original, dark file from the black one
cut('brand/wordmark-light-bg@2x.png',WHT,lambda c:O,'public/brand/wordmark-light.png')
cut('brand/wordmark-dark-bg@2x.png',BLK,lambda c:O,'public/brand/wordmark-dark.png')
# wordmark + by Bunkwise: the yellow Bunkwise box is kept as it is; "by" is black (light) or recoloured light (dark)
im=Image.open('brand/wordmark-by-bunkwise@2x.png').convert('RGB');ys=[(x,y) for y in range(0,im.height,2) for x in range(0,im.width,2) if im.getpixel((x,y))==(255,224,0)]
box=(min(x for x,_ in ys),min(y for _,y in ys),max(x for x,_ in ys)+2,max(y for _,y in ys)+2)
pk=lambda c:BLK if gray(c) else O
cut('brand/wordmark-by-bunkwise@2x.png',WHT,pk,'public/brand/footer-light.png',keep=box)
cut('brand/wordmark-by-bunkwise@2x.png',WHT,pk,'public/brand/footer-dark.png',recolor={BLK:LIGHT_TX},keep=box)
# mark: orange stamp with white S and corner on black; cut-out for small logos in the UI
cut('brand/mark@2x.png',BLK,lambda c:WHT if gray(c) else O,'public/brand/mark.png')
# favicons: only the orange stamp, no black square. Browser tabs get the cut-out (transparent round the edge);
# home-screen icons cannot be transparent (iOS fills it black), so they sit on the stamp's own orange
m=Image.open('public/brand/mark.png');sq=max(m.size);t=Image.new('RGBA',(sq,sq));t.paste(m,((sq-m.width)//2,(sq-m.height)//2));m=t
m.resize((32,32),Image.LANCZOS).save('public/brand/favicon-32.png',optimize=True)
m.resize((48,48),Image.LANCZOS).save('public/favicon.ico',sizes=[(16,16),(32,32),(48,48)])
for s_,n in [(180,'apple-touch-icon.png'),(192,'icon-192.png'),(512,'icon-512.png')]:
    o=Image.new('RGB',(s_,s_),O);o.paste(m.resize((s_,s_),Image.LANCZOS),(0,0),m.resize((s_,s_),Image.LANCZOS));o.save('public/brand/'+n,optimize=True)
# web sizes: about twice the largest size each file is shown at
for n,h in [('wordmark-light',96),('wordmark-dark',96),('footer-light',176),('footer-dark',176),('mark',128)]:
    f='public/brand/'+n+'.png';i=Image.open(f);i.resize((round(i.width*h/i.height),h),Image.LANCZOS).save(f,optimize=True)
# check sheet (not shipped)
import os;sheet=Image.new('RGB',(900,560),(255,255,255));d=Image.new('RGB',(900,280),(10,10,10));sheet.paste(d,(0,280))
for n,y in [('wordmark-light',20),('footer-light',130)]:i=Image.open('public/brand/'+n+'.png');sheet.paste(i,(20,y),i)
for n,y in [('wordmark-dark',300),('footer-dark',410)]:i=Image.open('public/brand/'+n+'.png');sheet.paste(i,(20,y),i)
i=Image.open('public/brand/mark.png');sheet.paste(i,(700,40),i);u=Image.new('RGB',(160,160),(36,58,200));u.paste(i,(16,16),i);sheet.paste(u,(700,320))
sheet.save(os.environ.get('SHEET','sheet.png'))
