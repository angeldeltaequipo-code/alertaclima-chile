#!/usr/bin/env python3
"""Recorta la carita de cada look para el guardarropa flotante.

Uso: python3 scripts/caras-looks.py            (todos los looks de public/zumi/looks/bocas.json)
     python3 scripts/caras-looks.py nuevo-look  (uno; su foto debe estar en public/zumi/looks/<id>.webp)

Para agregar un look: 1) pon la foto 720×1291 en public/zumi/looks/<id>.webp (y sus videos si tiene),
2) agrega su nariz y escala en public/zumi/looks/bocas.json (o se usa la de «casual»),
3) agrégalo a LOOKS en src/components/ZumiLooks.jsx, 4) corre este script.
"""
import json, sys
from pathlib import Path
from PIL import Image

base = Path(__file__).resolve().parents[1] / 'public' / 'zumi' / 'looks'
b = json.loads((base / 'bocas.json').read_text())
(base / 'caras').mkdir(exist_ok=True)
ids = sys.argv[1:] or [p.stem for p in base.glob('*.webp')]
for lid in ids:
    foto = base / f'{lid}.webp'
    if not foto.exists():
        print('no existe', foto); continue
    im = Image.open(foto).convert('RGB')
    m = b['looks'].get(lid) or b['looks']['casual']
    nx, ny = m['nariz']; d = m['d']
    s = int(d * 4.3); cx, cy = nx, ny - int(d * 0.9)
    im.crop((cx - s // 2, cy - s // 2, cx + s // 2, cy + s // 2)).resize((144, 144), Image.LANCZOS).save(base / 'caras' / f'{lid}.webp', quality=82, method=6)
    print('ok', lid)
