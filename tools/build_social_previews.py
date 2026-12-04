"""Generate the 1280x640 social preview images for the GitHub repositories.
Run from the repo root: python tools/build_social_previews.py -> docs/social-previews/<repo>-social-preview.png
Upload each one in the repository Settings -> Social preview."""
from PIL import Image, ImageDraw, ImageFont, ImageFilter
W,H=1280,640; INK=(14,14,16); RED=(215,20,31); MUTED=(154,154,163); WHITE=(255,255,255)
MS='/usr/share/fonts/truetype/google-fonts/ofl/montserrat/Montserrat[wght].ttf'
IN='/usr/share/fonts/opentype/inter/'
def mont(sz,w='ExtraBold'):
    f=ImageFont.truetype(MS,sz)
    try: f.set_variation_by_name(w)
    except Exception: pass
    return f
inter=lambda sz,w='Regular': ImageFont.truetype(IN+f'Inter-{w}.otf',sz)
P='site/assets/proyectos/'
R=[('calculadora','Kalkulathor','Calculator with operator precedence, history and keyboard support.','Flutter · Dart · Material 3',P+'kalkulathor.webp'),
('wheather-api','Meteo','Weather for any city, your location or coordinates.','JavaScript · Open-Meteo · Playwright',P+'meteo.webp'),
('pokedex','Pokédex','Browse, search and filter all 1,025 Pokémon.','React 19 · TypeScript · Vite',P+'pokedex.webp'),
('expressProject','Contacts API','Production-ready REST API with validation and rate limiting.','Express 5 · Zod 4 · SQLite · Docker',P+'contacts-api.webp'),
('pythonUdemy','Python projects','Six typed, tested CLI projects with a Rich menu.','Python 3.12–3.14 · Rich · uv',P+'python.webp'),
('djangocrud','Tareas','Multi-user task manager, ready for production.','Django 6.1 · PostgreSQL · Docker',P+'tareas-django.webp'),
('html-css-counter','Contador','Named counters, undo and shortcuts. Installable.','HTML · CSS · JavaScript',P+'contador.webp'),
('vocabularyBank','Palabras del día','A word a day from six vocabularies, with Spanish meanings.','JavaScript · Node.js',P+'palabras.webp'),
('sos-racisme-redesign','SOS Racisme redesign','Concept redesign · bootcamp team project (2021).','React 19 · Vite · Node.js',  'docs/social-previews/_src/sos-racisme-redesign.png'),
('portfolio','atoperez.dev','Projects, research and an AI lab comparing 6 LLM providers.','HTML · CSS · JS · Cloudflare Workers','docs/social-previews/_src/portfolio.png'),
]
def wrap(d,text,font,maxw):
    words=text.split(); lines=[]; cur=''
    for w in words:
        t=(cur+' '+w).strip()
        if d.textlength(t,font=font)<=maxw: cur=t
        else: lines.append(cur); cur=w
    lines.append(cur); return lines
logo=Image.open('site/assets/logo-atolabs.png').convert('RGBA')
for repo,name,tag,stack,shot in R:
    im=Image.new('RGB',(W,H),INK); d=ImageDraw.Draw(im)
    for x in range(0,W,40): d.line([(x,0),(x,H)],fill=(24,24,27))
    for y in range(0,H,40): d.line([(0,y),(W,y)],fill=(24,24,27))
    # screenshot card on the right
    s=Image.open(shot).convert('RGB'); sw=600; sh=int(s.height*sw/s.width)
    if sh>470: s=s.crop((0,0,s.width,int(470*s.width/sw))); sh=470
    s=s.resize((sw,sh),Image.LANCZOS)
    sx,sy=W-sw-56,(H-sh)//2
    sh_img=Image.new('RGBA',(sw+60,sh+60),(0,0,0,0)); ImageDraw.Draw(sh_img).rounded_rectangle((30,30,sw+30,sh+30),16,fill=(0,0,0,170))
    im.paste(sh_img.filter(ImageFilter.GaussianBlur(14)),(sx-30,sy-22),sh_img.filter(ImageFilter.GaussianBlur(14)))
    mask=Image.new('L',(sw,sh),0); ImageDraw.Draw(mask).rounded_rectangle((0,0,sw-1,sh-1),14,fill=255)
    im.paste(s,(sx,sy),mask); d.rounded_rectangle((sx,sy,sx+sw-1,sy+sh-1),14,outline=(60,60,66),width=2)
    # left text
    L=64; maxw=sx-L-48
    lg=logo.resize((56,56),Image.LANCZOS); im.paste(lg,(L,56),lg)
    d.text((L+70,62),'ATO PÉREZ',font=mont(20),fill=WHITE); d.text((L+70,88),'ATO LABS',font=inter(14,'Medium'),fill=MUTED)
    f=mont(58); lines=wrap(d,name,f,maxw)
    while len(lines)>2: f=mont(f.size-6); lines=wrap(d,name,f,maxw)
    y=200
    for ln in lines: d.text((L,y),ln,font=f,fill=WHITE); y+=f.size+8
    d.rectangle((L,y+12,L+64,y+17),fill=RED); y+=44
    for ln in wrap(d,tag,inter(25),maxw): d.text((L,y),ln,font=inter(25),fill=(220,220,226)); y+=35
    d.text((L,H-112),stack,font=inter(19,'SemiBold'),fill=RED)
    d.text((L,H-76),f'github.com/DARKATOV/{repo}',font=inter(18),fill=MUTED)
    im.save(f'docs/social-previews/{repo}-social-preview.png',optimize=True)
    print(repo)
