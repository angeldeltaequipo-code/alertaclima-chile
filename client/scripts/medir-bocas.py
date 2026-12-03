"""Mide qué tan abierta está la boca de ZUMI en cada cuadro de sus tomas hablando (habla*.mp4) y lo
guarda en <escena>/boca.json (un dígito 0-9 por cuadro, a 24 cuadros por segundo). La app lo usa para
que la boca calce con la voz: en silencio busca un cuadro con la boca cerrada.
Uso: python3 scripts/medir-bocas.py   (desde client/)"""
import glob, json, os, subprocess
import numpy as np
RAIZ = 'public/zumi/marioneta'
for esc in sorted(os.listdir(RAIZ)):
    clips = sorted(glob.glob(f'{RAIZ}/{esc}/habla*.mp4'))
    if not clips: continue
    p = json.load(open(f'{RAIZ}/{esc}/pieza.json'))
    k = 540 / p['ancho']
    mx, my, mw, mh = p['pos']['mandibula']
    x, y, w, h = [int(v * k) // 2 * 2 for v in (mx - 20, my - 10, mw + 40, mh + 30)]
    salida = {'fps': 24}
    for c in clips:
        raw = subprocess.run(['ffmpeg', '-v', 'error', '-i', c, '-vf', f'crop={w}:{h}:{x}:{y},format=gray', '-f', 'rawvideo', '-'], capture_output=True).stdout
        v = np.array([(f < 60).mean() for f in np.frombuffer(raw, np.uint8).reshape(-1, h, w)])
        lo, hi = np.percentile(v, 5), np.percentile(v, 95)
        n = np.clip((v - lo) / max(hi - lo, 1e-6), 0, 1)
        salida[os.path.basename(c)[:-4]] = ''.join(str(min(9, int(a * 10))) for a in n)
    json.dump(salida, open(f'{RAIZ}/{esc}/boca.json', 'w'), separators=(',', ':'))
    print(esc, len(clips), 'tomas')
