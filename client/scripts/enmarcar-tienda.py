"""Enmarca las capturas crudas de la app (tienda/crudas) con titular, teléfono y ZUMI vestido, para las
fichas de Google Play (1080 × 1920) y App Store (1320 × 2868), y arma el gráfico destacado (1024 × 500).
   python3 client/scripts/enmarcar-tienda.py        (desde la raíz del repo)
"""
import os
from PIL import Image, ImageDraw, ImageFilter, ImageFont

T = 'tienda'
F = f'{T}/recortes/archivo.ttf'
AMBAR = (255, 184, 64)
ESCENAS = [
    ('inicio', 'Te cuenta qué pasa', 'y qué hacer', 'El clima, los sismos y los incendios de tu comuna, en simple.', 'saludo', 'izq'),
    ('riesgos', 'Alertas oficiales', 'que se entienden', 'Tsunami, sismos, volcanes e incendios: qué pasa y qué hacer.', 'locutor', 'izq'),
    ('mapa', 'Chile entero,', 'en vivo', 'Radar de lluvia, sismos y reportes de tus vecinos.', 'ok', 'der'),
    ('ruta', 'Viaja con el clima', 'del camino', 'Lluvia, nieve o viento en cada tramo, a la hora que pasas.', 'verano', 'der'),
    ('juego', 'Juega y aprende', 'a cuidarte', 'Ciudad Segura: evacúa a tiempo, ayuda a tus vecinos y arma tu mochila.', 'corazon', 'izq'),
    ('ciudades', 'Cinco ciudades', 'de Chile en 3D', 'De día, al atardecer o de noche. Con 11 misiones para aprender.', 'ok', 'der'),
    ('paseo', 'Recorre Chile', 'en 3D', 'Lugares reales con preguntas de ZUMI. Junta sellos en tu pasaporte.', 'leyendo', 'izq'),
]


def fuente(px, peso=900, ancho=62):
    f = ImageFont.truetype(F, px)
    f.set_variation_by_axes([peso, ancho])
    return f


def fondo(w, h):
    # azul noche con un resplandor arriba a la derecha (se calcula chico y se agranda: es un degradado suave)
    b = Image.new('RGB', (w // 8, h // 8))
    px = b.load()
    for y in range(b.height):
        for x in range(b.width):
            d = (((x / b.width - 0.85) ** 2 + (y / b.height - 0.32) ** 2) ** 0.5) / 0.9
            k = max(0.0, 1 - d)
            px[x, y] = (int(10 + 22 * k), int(22 + 62 * k), int(48 + 110 * k))
    return b.resize((w, h), Image.BICUBIC)


def partir(d, texto, f, ancho):
    lineas, act = [], ''
    for p in texto.split():
        pr = (act + ' ' + p).strip()
        if d.textlength(pr, font=f) <= ancho:
            act = pr
        else:
            lineas.append(act)
            act = p
    return lineas + [act]


def telefono(cap, ancho):
    alto = round(ancho * cap.height / cap.width)
    cap = cap.resize((ancho, alto), Image.LANCZOS)
    r, m = round(ancho * 0.085), round(ancho * 0.028)
    marco = Image.new('RGBA', (ancho + 2 * m, alto + 2 * m), (0, 0, 0, 0))
    d = ImageDraw.Draw(marco)
    d.rounded_rectangle((0, 0, marco.width - 1, marco.height - 1), r + m, fill=(8, 10, 14, 255), outline=(70, 80, 100, 255), width=max(2, m // 5))
    mask = Image.new('L', cap.size, 0)
    ImageDraw.Draw(mask).rounded_rectangle((0, 0, ancho - 1, alto - 1), r, fill=255)
    marco.paste(cap, (m, m), mask)
    return marco


def sombra(img, radio, opacidad=150):
    a = img.split()[-1].point(lambda v: v * opacidad // 255)
    s = Image.new('RGBA', img.size, (0, 0, 0, 0))
    s.putalpha(a)
    return s.filter(ImageFilter.GaussianBlur(radio))


def lamina(w, h, cruda, t1, t2, sub, pose, lado):
    u = w / 1080
    im = fondo(w, h).convert('RGBA')
    d = ImageDraw.Draw(im)
    mx = round(76 * u)
    f1 = fuente(round(124 * u))
    y = round(h * 0.068)
    for txt, color in ((t1, 'white'), (t2, AMBAR)):
        d.text((mx, y), txt, font=f1, fill=color)
        y += round(128 * u)
    fs = fuente(round(46 * u), 400, 100)
    y += round(34 * u)
    for l in partir(d, sub, fs, w - 2 * mx):
        d.text((mx, y), l, font=fs, fill=(205, 218, 240))
        y += round(62 * u)
    tel = telefono(Image.open(f'{T}/crudas/{cruda}.png').convert('RGB'), round(770 * u))
    tx, ty = (w - tel.width) // 2, y + round(70 * u)
    im.alpha_composite(sombra(tel, round(30 * u)), (tx, ty + round(24 * u)))
    im.alpha_composite(tel, (tx, ty))
    z = Image.open(f'{T}/recortes/{pose}.png').convert('RGBA')
    zh = round(h * 0.30)
    z = z.resize((round(z.width * zh / z.height), zh), Image.LANCZOS)
    zx = -round(z.width * 0.10) if lado == 'izq' else w - round(z.width * 0.90)
    zy = h - round(zh * 0.93)
    im.alpha_composite(sombra(z, round(22 * u), 120), (zx + round(10 * u), zy + round(16 * u)))
    im.alpha_composite(z, (zx, zy))
    return im.convert('RGB')


def destacado():
    w, h = 1024, 500
    im = fondo(w, h).convert('RGBA')
    d = ImageDraw.Draw(im)
    d.text((64, 86), 'ZUMI · Chile', font=fuente(30, 800, 100), fill=AMBAR)
    y = 132
    for l in ('Te cuida cuando', 'llueve, tiembla o se', 'quema el cerro.'):
        d.text((64, y), l, font=fuente(66), fill='white')
        y += 68
    y += 22
    for l in ('Alertas oficiales, el clima de tu comuna', 'y tu familia en un mapa.'):
        d.text((64, y), l, font=fuente(24, 400, 100), fill=(205, 218, 240))
        y += 33
    z = Image.open(f'{T}/recortes/saludo.png').convert('RGBA')
    zh = 440
    z = z.resize((round(z.width * zh / z.height), zh), Image.LANCZOS)
    im.alpha_composite(sombra(z, 18, 110), (w - z.width - 34, 52))
    im.alpha_composite(z, (w - z.width - 44, 40))
    return im.convert('RGB')


for carpeta, (w, h) in (('capturas-android', (1080, 1920)), ('capturas-iphone', (1320, 2868))):
    os.makedirs(f'{T}/{carpeta}', exist_ok=True)
    for i, e in enumerate(ESCENAS, 1):
        lamina(w, h, *e).save(f'{T}/{carpeta}/zumi-{i}.jpg', quality=90)
destacado().save(f'{T}/google-play-destacado.jpg', quality=92)
print('listo')
