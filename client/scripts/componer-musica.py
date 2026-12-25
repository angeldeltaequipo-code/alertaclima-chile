"""Compone y graba la música de fondo de ZUMI con instrumentos muestreados (no pitidos).

Cinco temas cortos y tranquilos, uno por clima: despejado, nublado, lluvia, viento y noche. La composición
es propia (está escrita aquí abajo) y los instrumentos salen del banco GeneralUser GS, cuya licencia
permite usarlo sin restricciones para crear música, también comercial. No hay derechos de terceros.

  pip install --no-deps tinysoundfont numpy
  curl -L -o gu.sf2 https://raw.githubusercontent.com/mrbumpy409/GeneralUser-GS/main/GeneralUser-GS.sf2
  python3 client/scripts/componer-musica.py gu.sf2 client/public/zumi/musica
"""
import os
import random
import subprocess
import sys

import numpy as np
import tinysoundfont

SR = 44100
SF, SALIDA = sys.argv[1], sys.argv[2]

# instrumentos (General MIDI)
PIANO, EPIANO, CAJITA, VIBRAFONO, MARIMBA, GUITARRA, BAJO, ARPA, CUERDAS, FLAUTA, ZAMPONA, PAD = 0, 4, 10, 11, 12, 24, 32, 46, 49, 73, 75, 89


class Tema:
    def __init__(self, bpm, semilla):
        self.negra = 60 / bpm
        self.ev = []  # (segundo, canal, nota, fuerza, duración en segundos)
        self.inst = {}
        self.rnd = random.Random(semilla)

    def canal(self, inst, volumen=100, pan=64):
        c = len(self.inst)
        self.inst[c] = (inst, volumen, pan)
        return c

    def nota(self, c, tiempo, midi, dur, fuerza=70):
        """tiempo y dur en negras. Se toca «a mano»: nunca exactamente a tiempo ni con la misma fuerza."""
        t = tiempo * self.negra + self.rnd.uniform(-0.012, 0.012)
        f = max(20, min(118, int(fuerza + self.rnd.uniform(-7, 7))))
        self.ev.append((max(0, t), c, midi, f, dur * self.negra))


def grabar(tema, negras):
    """Toca el tema dos veces seguidas y se queda con la segunda vuelta: así el final de cada nota
    (y la sala) ya viene sonando cuando el tema vuelve a empezar, y la repetición no se nota."""
    largo = negras * tema.negra
    s = tinysoundfont.Synth(samplerate=SR, gain=-6)
    sf = s.sfload(SF)
    for c, (inst, vol, pan) in tema.inst.items():
        s.program_select(c, sf, 0, inst)
        s.control_change(c, 7, vol)
        s.control_change(c, 10, pan)
    acciones = []
    for vuelta in (0, 1):
        for t, c, n, f, d in tema.ev:
            acciones.append((t + vuelta * largo, 1, c, n, f))
            acciones.append((t + vuelta * largo + d, 0, c, n, 0))
    acciones.sort(key=lambda a: (a[0], a[1]))
    total = int((2 * largo + 6) * SR)
    audio = np.zeros((total, 2), np.float32)
    pos = 0
    for t, on, c, n, f in acciones:
        hasta = min(total, int(t * SR))
        if hasta > pos:
            audio[pos:hasta] = np.frombuffer(s.generate(hasta - pos), np.float32).reshape(-1, 2)
            pos = hasta
        (s.noteon(c, n, f) if on else s.noteoff(c, n))
    if pos < total:
        audio[pos:] = np.frombuffer(s.generate(total - pos), np.float32).reshape(-1, 2)
    audio = sala(audio)
    n = int(largo * SR)
    vuelta = audio[n : 2 * n].copy()
    pico = np.abs(vuelta).max() or 1
    return vuelta * (0.7 / pico)


def sala(x, segundos=2.4, mezcla=0.2):
    """Reverberación: una sala tranquila hecha con ruido que se apaga (más oscura hacia el final)."""
    n = int(segundos * SR)
    rnd = np.random.default_rng(7)
    t = np.arange(n) / SR
    y = x.copy()
    for canal in (0, 1):
        ir = rnd.standard_normal(n) * np.exp(-t * 3.2)
        ir = np.convolve(ir, np.ones(24) / 24, mode='same')  # quita el brillo metálico
        ir[: int(0.012 * SR)] = 0
        ir /= np.sqrt((ir**2).sum())
        m = 1 << int(np.ceil(np.log2(len(x) + n)))
        mojada = np.fft.irfft(np.fft.rfft(x[:, canal], m) * np.fft.rfft(ir, m), m)[: len(x)]
        y[:, canal] = x[:, canal] * (1 - mezcla * 0.4) + mojada.astype(np.float32) * mezcla
    return y


def guardar(nombre, audio):
    os.makedirs(SALIDA, exist_ok=True)
    crudo = (np.clip(audio, -1, 1) * 32767).astype('<i2').tobytes()
    subprocess.run(
        ['ffmpeg', '-v', 'error', '-y', '-f', 's16le', '-ar', str(SR), '-ac', '2', '-i', '-', '-af', 'loudnorm=I=-20:TP=-2:LRA=9', '-ar', '44100', '-c:a', 'libmp3lame', '-b:a', '96k', f'{SALIDA}/{nombre}.mp3'],
        input=crudo,
        check=True,
    )
    print(nombre, f'{len(audio) / SR:.1f} s')


def melodia(t, c, compases, acordes, escala, base, rnd, densidad=0.6, largo=(1, 2), fuerza=62):
    """Melodía que canta: en el primer tiempo cae en una nota del acorde y se mueve por pasos cortos."""
    grado = len(escala) // 2
    for comp in range(compases):
        ac = acordes[comp % len(acordes)]
        tiempo = 0.0
        while tiempo < 4:
            dur = rnd.choice(largo)
            if tiempo == 0 or rnd.random() < densidad:
                if tiempo == 0:
                    cerca = min(range(len(escala)), key=lambda i: (min(abs((escala[i] - a) % 12) for a in ac), abs(i - grado)))
                    grado = cerca
                else:
                    grado = max(0, min(len(escala) - 1, grado + rnd.choice([-2, -1, -1, 1, 1, 2])))
                t.nota(c, comp * 4 + tiempo, base + escala[grado], dur * 0.95, fuerza + (8 if tiempo == 0 else 0))
            tiempo += dur


def despejado():
    """Sol: guitarra de nylon que arpegia, bajo y una marimba que canta. Re mayor, I–V–vi–IV."""
    t = Tema(92, 1)
    g, b, m, p = t.canal(GUITARRA, 96, 50), t.canal(BAJO, 92, 64), t.canal(MARIMBA, 84, 80), t.canal(PAD, 46, 64)
    ac = [[62, 66, 69], [57, 61, 64], [59, 62, 66], [55, 59, 62]]
    for comp in range(16):
        a = ac[comp % 4]
        t.nota(p, comp * 4, a[0], 4, 40)
        t.nota(p, comp * 4, a[2], 4, 36)
        t.nota(b, comp * 4, a[0] - 24, 1.8, 74)
        t.nota(b, comp * 4 + 2.5, a[0] - 24 + 7, 0.5, 58)
        t.nota(b, comp * 4 + 3, a[0] - 24, 0.9, 64)
        for i, (k, o) in enumerate([(0, 0), (1, 0), (2, 0), (0, 12), (2, 0), (1, 0), (2, 0), (1, 12)]):
            t.nota(g, comp * 4 + i * 0.5, a[k] + o, 1.4, 66 if i % 2 == 0 else 54)
    melodia(t, m, 16, ac, [0, 2, 4, 7, 9, 12, 14, 16], 74, t.rnd, 0.55, (1, 1, 2), 60)
    return t, 64


def nublado():
    """Nublado: piano eléctrico en acordes suaves, vibráfono espaciado. Do mayor, sin apuro."""
    t = Tema(76, 2)
    e, v, b, p = t.canal(EPIANO, 92, 58), t.canal(VIBRAFONO, 80, 76), t.canal(BAJO, 84, 64), t.canal(PAD, 50, 64)
    ac = [[60, 64, 67, 71], [57, 60, 64, 67], [53, 57, 60, 64], [55, 59, 62, 65]]
    for comp in range(12):
        a = ac[comp % 4]
        for n in a:
            t.nota(e, comp * 4 + t.rnd.uniform(0, 0.06), n, 3.6, 52)
        t.nota(e, comp * 4 + 2.5, a[1] + 12, 1.2, 44)
        t.nota(b, comp * 4, a[0] - 24, 3.2, 62)
        t.nota(p, comp * 4, a[0], 4, 38)
    melodia(t, v, 12, ac, [0, 2, 4, 7, 9, 12, 14], 72, t.rnd, 0.35, (2, 2, 1), 54)
    return t, 48


def lluvia():
    """Lluvia: piano que gotea notas sobre cuerdas lentas. La menor."""
    t = Tema(66, 3)
    p, c, b = t.canal(PIANO, 94, 60), t.canal(CUERDAS, 58, 64), t.canal(BAJO, 70, 64)
    ac = [[57, 60, 64, 67], [53, 57, 60, 64], [48, 52, 55, 59], [55, 59, 62, 65]]
    for comp in range(12):
        a = ac[comp % 4]
        t.nota(c, comp * 4, a[0], 4.2, 44)
        t.nota(c, comp * 4, a[2], 4.2, 40)
        t.nota(b, comp * 4, a[0] - 12, 3.5, 54)
        for i, k in enumerate([0, 2, 1, 3, 2, 1]):
            t.nota(p, comp * 4 + i * (2 / 3), a[k] + 12, 2.2, 50 - i * 2)
    melodia(t, p, 12, ac, [0, 3, 5, 7, 10, 12, 15], 81, t.rnd, 0.3, (2, 2, 4), 52)
    return t, 48


def viento():
    """Viento: zampoña lejana, arpa que sube y baja. Sol, con aire de cordillera."""
    t = Tema(60, 4)
    z, a_, p = t.canal(ZAMPONA, 74, 72), t.canal(ARPA, 90, 54), t.canal(PAD, 54, 64)
    ac = [[55, 62, 67, 71], [52, 59, 64, 67], [48, 55, 60, 64], [50, 57, 62, 66]]
    for comp in range(10):
        a = ac[comp % 4]
        t.nota(p, comp * 4, a[0], 4.2, 40)
        t.nota(p, comp * 4, a[1], 4.2, 36)
        for i, k in enumerate([0, 1, 2, 3, 2, 1]):
            t.nota(a_, comp * 4 + i * 0.5 + (0 if i < 4 else 0.5), a[k] + (12 if i == 3 else 0), 2.5, 56 - i * 2)
    melodia(t, z, 10, ac, [0, 2, 4, 7, 9, 12, 14], 79, t.rnd, 0.3, (2, 4, 2), 58)
    return t, 40


def noche():
    """Noche: cajita de música muy espaciada sobre un colchón tibio. Fa mayor, casi una canción de cuna."""
    t = Tema(54, 5)
    c, e, p = t.canal(CAJITA, 78, 74), t.canal(EPIANO, 76, 54), t.canal(PAD, 58, 64)
    ac = [[53, 57, 60, 64], [50, 53, 57, 60], [46, 50, 53, 57], [48, 52, 55, 58]]
    for comp in range(10):
        a = ac[comp % 4]
        t.nota(p, comp * 4, a[0], 4.3, 42)
        t.nota(p, comp * 4, a[2], 4.3, 38)
        for i, k in enumerate([0, 2, 1]):
            t.nota(e, comp * 4 + i * 1.0, a[k], 3.0, 46 - i * 3)
    melodia(t, c, 10, ac, [0, 2, 4, 7, 9, 12, 14], 77, t.rnd, 0.25, (2, 4, 2), 50)
    return t, 40


for nombre, f in (('despejado', despejado), ('nublado', nublado), ('lluvia', lluvia), ('viento', viento), ('noche', noche)):
    tema, negras = f()
    guardar(nombre, grabar(tema, negras))
