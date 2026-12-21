"""Sube la resolución de las fotos de los looks de ZUMI al doble (720 → 1440 px de ancho) con Real-ESRGAN,
para que se vean nítidas en pantallas de teléfono (que tienen 1.100 px o más de ancho real).
Uso (desde client/): python3 scripts/nitidez-fotos.py [patrón]  · necesita torch, spandrel, pillow, numpy"""
import glob, os, sys, urllib.request
import numpy as np, torch
from PIL import Image
from spandrel import ModelLoader

PESO = '/tmp/RealESRGAN_x4plus.pth'
if not os.path.exists(PESO):
    urllib.request.urlretrieve('https://github.com/xinntao/Real-ESRGAN/releases/download/v0.1.0/RealESRGAN_x4plus.pth', PESO)
modelo = ModelLoader().load_from_file(PESO).model.eval()
torch.set_num_threads(os.cpu_count())

def escalar(img, lado=256, borde=16):
    a = torch.from_numpy(np.asarray(img.convert('RGB'), np.float32) / 255).permute(2, 0, 1)[None]
    _, _, H, W = a.shape
    sal = torch.zeros(1, 3, H * 4, W * 4)
    for y in range(0, H, lado):
        for x in range(0, W, lado):
            y0, x0, y1, x1 = max(0, y - borde), max(0, x - borde), min(H, y + lado + borde), min(W, x + lado + borde)
            with torch.no_grad():
                o = modelo(a[:, :, y0:y1, x0:x1])
            sal[:, :, y * 4:min(H, y + lado) * 4, x * 4:min(W, x + lado) * 4] = \
                o[:, :, (y - y0) * 4:(y - y0) * 4 + (min(H, y + lado) - y) * 4, (x - x0) * 4:(x - x0) * 4 + (min(W, x + lado) - x) * 4]
    return Image.fromarray((sal[0].clamp(0, 1).permute(1, 2, 0).numpy() * 255).round().astype(np.uint8))

for f in sorted(glob.glob(sys.argv[1] if len(sys.argv) > 1 else 'public/zumi/looks/*.webp')):
    img = Image.open(f)
    if img.width >= 1400:
        print(f, 'ya estaba'); continue
    g = escalar(img).resize((img.width * 2, img.height * 2), Image.LANCZOS)
    g.save(f, 'WEBP', quality=88, method=6)
    print(f, g.size, os.path.getsize(f) // 1024, 'KB', flush=True)
