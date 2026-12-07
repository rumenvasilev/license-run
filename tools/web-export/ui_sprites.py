import asyncio
from PIL import Image, ImageDraw
import os, sys
O=(sys.argv[1] if len(sys.argv)>1 else os.path.join(os.path.dirname(os.path.abspath(__file__)),'..','..','Assets','Resources','UI'))+'/'
S=4
def rr(name,size,rad,fill=(255,255,255,255),outline=None,w=0):
    im=Image.new('RGBA',(size*S,size*S),(0,0,0,0));d=ImageDraw.Draw(im)
    d.rounded_rectangle([0,0,size*S-1,size*S-1],rad*S,fill=fill,outline=outline,width=w*S)
    im.resize((size,size),Image.LANCZOS).save(O+name)
rr('panel.png',64,14)
rr('panel_line.png',64,14,fill=(255,255,255,0),outline=(255,255,255,255),w=1)
rr('button.png',48,10)
rr('round6.png',32,6)
def circ(name,size,fill,ring=None,rw=0):
    im=Image.new('RGBA',(size*S,size*S),(0,0,0,0));d=ImageDraw.Draw(im)
    d.ellipse([0,0,size*S-1,size*S-1],fill=ring or fill)
    if ring: d.ellipse([rw*S,rw*S,size*S-1-rw*S,size*S-1-rw*S],fill=fill)
    im.resize((size,size),Image.LANCZOS).save(O+name)
circ('circle.png',256,(255,255,255,255))
circ('limit.png',128,(255,255,255,255),(216,30,42,255),18)
rr('limit_adv.png',128,16,fill=(28,91,176,255),outline=(255,255,255,255),w=8)
im=Image.new('RGBA',(4,64));d=ImageDraw.Draw(im)
for y in range(64): d.line([(0,y),(3,y)],fill=(255,255,255,int(255*(y/63))))
im.save(O+'vgrad.png')
im=Image.new('RGBA',(64,4))
for x in range(64): ImageDraw.Draw(im).line([(x,0),(x,3)],fill=(255,255,255,int(255*(1-x/63)*0.94+0.06*255*(1-x/63))))
im.save(O+'hgrad.png')
ARW={'L':'<path d="M30 42V22H14v7L3 18 14 7v7h24v28z" fill="#ffb627"/>','R':'<path d="M18 42V22h16v7l11-11L34 7v7H10v28z" fill="#ffb627"/>','S':'<path d="M20 44V18h-8L24 4l12 14h-8v26z" fill="#ffb627"/>','follow':'<path d="M14 44c0-14 20-14 20-28V12h-7l9-9 9 9h-7v4c0 18-20 16-20 28z" fill="#ffb627"/>','dest':'<path d="M12 44V5h3v2c8-4 14 4 22 0v18c-8 4-14-4-22 0v19z" fill="#4be38a"/>','U':'<path d="M14 44V18a10 10 0 0 1 20 0v10h7l-10 12-10-12h7V18a4 4 0 0 0-8 0v26z" fill="#ffb627"/>'}
IND={'indL':'<path d="M2 15 14 4v7h14v8H14v7z" fill="#4be38a"/>','indR':'<path d="M28 15 16 4v7H2v8h14v7z" fill="#4be38a"/>'}
from playwright.async_api import async_playwright
async def main():
    async with async_playwright() as p:
        b=await p.chromium.launch();pg=await b.new_page(viewport={'width':200,'height':200})
        for k,v in list(ARW.items())+list(IND.items()):
            vb='0 0 48 48' if k in ARW else '0 0 30 30'
            await pg.set_content(f'<html><body style="margin:0;background:transparent"><svg xmlns="http://www.w3.org/2000/svg" viewBox="{vb}" width="128" height="128">{v}</svg></body></html>')
            await pg.locator('svg').screenshot(path=O+f'arrow_{k}.png',omit_background=True)
        await b.close()
asyncio.run(main())
