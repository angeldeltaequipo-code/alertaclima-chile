#!/usr/bin/env python3
"""Los sonidos sin palabras de ZUMI (tararea, risa, «¿oh?», bostezo), tocados con instrumentos de verdad
(ocarina y un colchón de voces) en vez de pitidos. Mismo banco de sonidos que la música.

  pip install --no-deps tinysoundfont numpy
  python3 client/scripts/componer-sonidos.py gu.sf2 client/public/zumi/sonidos
"""
import subprocess
import sys

import numpy as np
import tinysoundfont

SR = 44100
OCARINA, VOCES = 79, 53  # General MIDI: ocarina y «voice oohs»


def tocar(eventos, largo, programa=OCARINA, rango=12):
    """eventos: (t, 'on'|'off'|'bend', nota_o_valor, vel). Devuelve estéreo int16."""
    s = tinysoundfont.Synth(samplerate=SR, gain=-4)
    s.program_select(0, s.sfload(sys.argv[1]), 0, programa)
    s.pitchbend_range(0, rango)
    s.control_change(0, 91, 40)
    out = []
    t = 0.0
    for te, tipo, a, b in sorted(eventos, key=lambda e: e[0]):
        n = int((te - t) * SR)
        if n > 0:
            out.append(np.frombuffer(s.generate(n), dtype=np.float32).copy())
            t = te
        if tipo == 'on':
            s.noteon(0, a, b)
        elif tipo == 'off':
            s.noteoff(0, a)
        else:
            s.pitchbend(0, a)
    out.append(np.frombuffer(s.generate(int((largo - t) * SR)), dtype=np.float32).copy())
    return np.concatenate(out)


def nota(t, n, dur, vel=96):
    return [(t, 'on', n, vel), (t + dur, 'off', n, 0)]


def desliza(t0, t1, desde, hasta, pasos=40):
    """Curva de «pitch bend» (8192 = sin cambio; ±12 semitonos de rango)."""
    return [(t0 + (t1 - t0) * i / pasos, 'bend', int(8192 + (desde + (hasta - desde) * (i / pasos) ** 1.4) * 8191 / 12), 0) for i in range(pasos + 1)]


SONIDOS = {
    # el arranque del tema de ZUMI, tarareado
    'tararea': lambda: tocar(sum([nota(i * 0.21, n, 0.19, 84) for i, n in enumerate([79, 81, 83, 81, 86])], []), 1.6),
    # tres notas cortas que saltan hacia arriba, como una risita
    'risa': lambda: tocar(sum([nota(0.0, 91, 0.07, 100), nota(0.1, 93, 0.07, 104), nota(0.2, 96, 0.1, 108)], []), 0.8),
    # una nota que sube: «¿oh?»
    'oh': lambda: tocar(nota(0, 76, 0.3, 92) + desliza(0.02, 0.28, 0, 5), 0.8),
    # una nota larga que cae y se apaga: bostezo
    'bostezo': lambda: tocar(nota(0, 76, 1.15, 70) + desliza(0.1, 1.15, 2, -9), 1.9, VOCES),
}

if __name__ == '__main__':
    destino = sys.argv[2]
    for nombre, f in SONIDOS.items():
        audio = f()
        pcm = (np.clip(audio, -1, 1) * 32767).astype('<i2').tobytes()
        subprocess.run(['ffmpeg', '-v', 'error', '-y', '-f', 's16le', '-ar', str(SR), '-ac', '2', '-i', '-', '-af', 'loudnorm=I=-22:TP=-3,afade=t=out:st=%.2f:d=0.25' % (len(audio) / 2 / SR - 0.25), '-ar', '44100', '-c:a', 'libmp3lame', '-b:a', '96k', f'{destino}/{nombre}.mp3'], input=pcm, check=True)
        print(nombre, round(len(audio) / 2 / SR, 2), 's', 'pico', round(float(np.abs(audio).max()), 3))
