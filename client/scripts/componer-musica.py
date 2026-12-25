"""La banda sonora de ZUMI, compuesta y grabada con instrumentos muestreados (orquesta, no pitidos).

Como en un videojuego, todo nace de UN tema: el «tema de ZUMI» (ocho compases que se pueden tararear) y
su segunda parte. Cada clima y cada momento del juego es ese mismo tema con otra orquesta, otro tempo y
otro ánimo: aventura con sol, paseo con nubes, piano y chelo con lluvia, zampoña y bombo con viento,
canción de cuna de noche, acción en el juego, tensión cuando corre el reloj y fanfarria al ganar.
La composición es propia (está escrita aquí abajo) y los instrumentos salen del banco GeneralUser GS,
cuya licencia permite usarlo sin restricciones para crear música, también comercial.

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
PIANO, CELESTA, CAMPANITAS, GUITARRA, BAJO, CHELO, CONTRABAJO, PIZZICATO, ARPA, TIMBAL, CUERDAS, CUERDAS_LENTAS, CORO, TROMPETA, CORNO, OBOE, CLARINETE, FLAUTA, ZAMPONA = 0, 8, 9, 24, 32, 42, 43, 45, 46, 47, 48, 49, 52, 56, 60, 68, 71, 73, 75
BATERIA = 'bateria'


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


def grabar(tema, negras, repetir=True):
    """Toca el tema dos veces seguidas y se queda con la segunda vuelta: así el final de cada nota
    (y la sala) ya viene sonando cuando el tema vuelve a empezar, y la repetición no se nota."""
    largo = negras * tema.negra
    s = tinysoundfont.Synth(samplerate=SR, gain=-6)
    sf = s.sfload(SF)
    for c, (inst, vol, pan) in tema.inst.items():
        if inst == BATERIA:
            s.program_select(c, sf, 128, 0, True)
        else:
            s.program_select(c, sf, 0, inst)
        s.control_change(c, 7, vol)
        s.control_change(c, 10, pan)
    acciones = []
    for vuelta in (0, 1) if repetir else (0,):
        for t, c, n, f, d in tema.ev:
            acciones.append((t + vuelta * largo, 1, c, n, f))
            acciones.append((t + vuelta * largo + d, 0, c, n, 0))
    acciones.sort(key=lambda a: (a[0], a[1]))
    total = int(((2 if repetir else 1) * largo + 6) * SR)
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
    vuelta = audio[n : 2 * n].copy() if repetir else audio[: n + 3 * SR].copy()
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
        ['ffmpeg', '-v', 'error', '-y', '-f', 's16le', '-ar', str(SR), '-ac', '2', '-i', '-', '-af', 'loudnorm=I=-20:TP=-2:LRA=9', '-ar', '44100', '-c:a', 'libmp3lame', '-joint_stereo', '0', '-b:a', '112k', f'{SALIDA}/{nombre}.mp3'],
        input=crudo,
        check=True,
    )
    print(nombre, f'{len(audio) / SR:.1f} s')



MAYOR, MENOR = [0, 2, 4, 5, 7, 9, 11], [0, 2, 3, 5, 7, 8, 10]

# ---------- el tema de ZUMI ----------
# (grado de la escala 1–7, octava, duración en negras); None = silencio. Cuatro tiempos por compás.
TEMA_A = [
    (5, 0, 1), (1, 1, 1), (7, 0, .5), (1, 1, .5), (2, 1, 1),
    (3, 1, 2), (1, 1, 1), (5, 0, 1),
    (6, 0, 1), (1, 1, 1), (7, 0, .5), (6, 0, .5), (5, 0, 1),
    (5, 0, 3), (None, 0, 1),
    (5, 0, 1), (1, 1, 1), (7, 0, .5), (1, 1, .5), (2, 1, 1),
    (4, 1, 2), (3, 1, 1), (1, 1, 1),
    (2, 1, 1), (3, 1, .5), (2, 1, .5), (1, 1, 1), (7, 0, 1),
    (1, 1, 4),
]
ACORDES_A = [1, 6, 4, 5, 1, 4, 5, 1]
TEMA_B = [
    (3, 1, 1.5), (2, 1, .5), (1, 1, 1), (6, 0, 1),
    (6, 0, 1), (1, 1, 1), (4, 1, 2),
    (3, 1, 1.5), (2, 1, .5), (1, 1, 1), (5, 0, 1),
    (2, 1, 3), (None, 0, 1),
    (3, 1, 1), (5, 1, 1), (4, 1, .5), (3, 1, .5), (2, 1, 1),
    (1, 1, 2), (6, 0, 1), (1, 1, 1),
    (2, 1, 2), (3, 1, 1), (4, 1, 1),
    (5, 1, 2), (2, 1, 2),
]
ACORDES_B = [6, 4, 1, 5, 6, 4, 2, 5]


class Orquesta(Tema):
    def __init__(self, bpm, semilla, tonica, escala):
        super().__init__(bpm, semilla)
        self.tonica, self.escala = tonica, escala

    def grado(self, g, octava=0):
        return self.tonica + self.escala[(g - 1) % 7] + 12 * (octava + (g - 1) // 7)

    def acorde(self, raiz):
        return [self.grado(raiz), self.grado(raiz + 2), self.grado(raiz + 4)]

    def cantar(self, c, tema, inicio, octava=0, fuerza=78, ligado=0.96, doble=None):
        t = inicio
        for g, o, d in tema:
            if g is not None:
                self.nota(c, t, self.grado(g, o + octava), d * ligado, fuerza + (6 if t % 4 == 0 else 0))
                if doble is not None:
                    self.nota(doble, t, self.grado(g, o + octava + 1), d * ligado, fuerza - 14)
            t += d

    def colchon(self, c, acordes, inicio, octava=-1, fuerza=48):
        for i, r in enumerate(acordes):
            for n in self.acorde(r):
                self.nota(c, inicio + i * 4, n + 12 * octava, 4.1, fuerza)

    def bajos(self, c, acordes, inicio, patron=((0, 2), (2, 1), (3, 1)), fuerza=74):
        for i, r in enumerate(acordes):
            for tiempo, d in patron:
                self.nota(c, inicio + i * 4 + tiempo, self.grado(r, -2), d * 0.9, fuerza)

    def ostinato(self, c, acordes, inicio, paso=0.5, octava=0, fuerza=56, orden=(0, 1, 2, 1)):
        for i, r in enumerate(acordes):
            a = self.acorde(r)
            for k in range(int(4 / paso)):
                self.nota(c, inicio + i * 4 + k * paso, a[orden[k % len(orden)]] + 12 * octava, paso * 0.7, fuerza + (8 if k % 4 == 0 else 0))

    def contracanto(self, c, acordes, inicio, octava=0, fuerza=58):
        """Segunda voz: notas largas que bajan por grados mientras canta el tema."""
        for i, r in enumerate(acordes):
            a = self.acorde(r)
            self.nota(c, inicio + i * 4, a[2] + 12 * octava, 2, fuerza)
            self.nota(c, inicio + i * 4 + 2, a[1] + 12 * octava, 2, fuerza - 4)

    def ritmo(self, c, inicio, compases, estilo='suave', fuerza=62):
        BOMBO, CAJA, ARO, PLATO, CHARLES, TOM, PANDERO = 36, 38, 37, 49, 42, 45, 54
        for i in range(compases):
            b = inicio + i * 4
            if estilo == 'suave':
                for k in range(8):
                    self.nota(c, b + k * 0.5, CHARLES, 0.2, fuerza - 18 + (8 if k % 2 == 0 else 0))
                self.nota(c, b, BOMBO, 0.3, fuerza)
                self.nota(c, b + 2.5, BOMBO, 0.3, fuerza - 8)
                self.nota(c, b + 1, ARO, 0.2, fuerza - 6)
                self.nota(c, b + 3, ARO, 0.2, fuerza - 6)
            elif estilo == 'accion':
                for k in range(8):
                    self.nota(c, b + k * 0.5, CHARLES, 0.2, fuerza - 10 + (10 if k % 2 == 0 else 0))
                for k in (0, 1.5, 2, 3.5):
                    self.nota(c, b + k, BOMBO, 0.3, fuerza + 12)
                for k in (1, 3):
                    self.nota(c, b + k, CAJA, 0.3, fuerza + 8)
                if i % 4 == 3:
                    for k in (3, 3.25, 3.5, 3.75):
                        self.nota(c, b + k, TOM, 0.2, fuerza + 6)
            elif estilo == 'huayno':  # bombo andino: largo, corto-corto
                for k, f in ((0, 10), (1, 0), (1.5, -6), (2, 10), (3, 0), (3.5, -6)):
                    self.nota(c, b + k, TOM, 0.4, fuerza + f)
                for k in range(8):
                    self.nota(c, b + k * 0.5, PANDERO, 0.2, fuerza - 20)
            if i % 8 == 0 and estilo != 'huayno':
                self.nota(c, b, PLATO, 2, fuerza - 4)

    def redoble(self, c, tiempo, fuerza=70):
        for k in range(8):
            self.nota(c, tiempo + k * 0.125, self.grado(1, -2), 0.12, fuerza - 20 + k * 4)
        self.nota(c, tiempo + 1, self.grado(1, -2), 2, fuerza + 14)


def despejado():
    """Aventura: el tema completo, de la flauta sola a toda la orquesta. Re mayor."""
    o = Orquesta(104, 1, 62, MAYOR)
    fl, cam, piz, cu, co, tr, ba, ti, dr, ar = (o.canal(i, v, p) for i, v, p in ((FLAUTA, 96, 72), (CAMPANITAS, 70, 84), (PIZZICATO, 96, 48), (CUERDAS, 78, 60), (CORNO, 84, 44), (TROMPETA, 80, 76), (CONTRABAJO, 96, 64), (TIMBAL, 96, 64), (BATERIA, 82, 64), (ARPA, 84, 30)))
    # A: flauta sola sobre pizzicatos
    o.ostinato(piz, ACORDES_A, 0)
    o.bajos(ba, ACORDES_A, 0, ((0, 1), (2, 1)))
    o.cantar(fl, TEMA_A, 0, 1, 80)
    # A: se suman campanitas, arpa y batería suave
    o.ostinato(piz, ACORDES_A, 32)
    o.ostinato(ar, ACORDES_A, 32, 0.5, 1, 46, (0, 2, 1, 2))
    o.bajos(ba, ACORDES_A, 32)
    o.colchon(cu, ACORDES_A, 32, 0, 44)
    o.cantar(fl, TEMA_A, 32, 1, 82, doble=cam)
    o.ritmo(dr, 32, 8, 'suave', 58)
    # B: el corno canta la segunda parte, las cuerdas responden
    o.colchon(cu, ACORDES_B, 64, 0, 56)
    o.contracanto(cu, ACORDES_B, 64, 1, 60)
    o.bajos(ba, ACORDES_B, 64)
    o.ostinato(piz, ACORDES_B, 64, 0.5, 0, 50)
    o.cantar(co, TEMA_B, 64, 0, 92)
    o.ritmo(dr, 64, 8, 'suave', 60)
    o.redoble(ti, 94.9)
    # A final: toda la orquesta
    o.colchon(cu, ACORDES_A, 96, 0, 66)
    o.cantar(cu, TEMA_A, 96, 1, 88)
    o.cantar(tr, TEMA_A, 96, 0, 84)
    o.cantar(fl, TEMA_A, 96, 2, 70, doble=None)
    o.contracanto(co, ACORDES_A, 96, 0, 70)
    o.bajos(ba, ACORDES_A, 96, ((0, 1), (1, 1), (2, 1), (3, 1)), 84)
    o.ostinato(ar, ACORDES_A, 96, 0.5, 1, 50, (0, 2, 1, 2))
    o.ritmo(dr, 96, 8, 'accion', 60)
    for i in range(0, 8, 2):
        o.nota(ti, 96 + i * 4, o.grado(ACORDES_A[i], -2), 2, 84)
    return o, 128


def nublado():
    """Paseo: clarinete y piano, sin apuro. Do mayor."""
    o = Orquesta(84, 2, 60, MAYOR)
    cl, pi, piz, cu, ba, ob = (o.canal(i, v, p) for i, v, p in ((CLARINETE, 92, 70), (PIANO, 84, 54), (PIZZICATO, 84, 48), (CUERDAS_LENTAS, 62, 64), (CONTRABAJO, 84, 64), (OBOE, 78, 40)))
    for ini, ac in ((0, ACORDES_A), (32, ACORDES_B), (64, ACORDES_A)):
        o.ostinato(pi, ac, ini, 1, 0, 48, (0, 2, 1, 2))
        o.bajos(ba, ac, ini, ((0, 2), (2, 2)), 62)
        o.colchon(cu, ac, ini, 0, 40)
    o.cantar(cl, TEMA_A, 0, 0, 78)
    o.cantar(ob, TEMA_B, 32, 0, 74)
    o.ostinato(piz, ACORDES_B, 32, 0.5, 0, 44)
    o.cantar(cl, TEMA_A, 64, 0, 80)
    o.contracanto(ob, ACORDES_A, 64, 0, 56)
    o.ostinato(piz, ACORDES_A, 64, 0.5, 0, 44)
    return o, 96


def lluvia():
    """Lluvia: el mismo tema en menor, piano y chelo. La menor."""
    o = Orquesta(72, 3, 57, MENOR)
    pi, ch, cu, ar, ba = (o.canal(i, v, p) for i, v, p in ((PIANO, 96, 58), (CHELO, 86, 72), (CUERDAS_LENTAS, 66, 64), (ARPA, 80, 40), (CONTRABAJO, 76, 64)))
    for ini, ac in ((0, ACORDES_A), (32, ACORDES_B), (64, ACORDES_A)):
        o.ostinato(ar, ac, ini, 2 / 3, 0, 44, (0, 1, 2, 1, 2, 1))
        o.colchon(cu, ac, ini, 0, 42 if ini == 0 else 50)
        o.bajos(ba, ac, ini, ((0, 3.5),), 56)
    o.cantar(pi, TEMA_A, 0, 1, 70)
    o.cantar(ch, TEMA_B, 32, 0, 82)
    o.cantar(pi, TEMA_A, 64, 1, 74)
    o.contracanto(ch, ACORDES_A, 64, 0, 66)
    return o, 96


def viento():
    """Cordillera: zampoña, guitarra y bombo, con aire de huayno. Mi menor."""
    o = Orquesta(88, 4, 64, MENOR)
    za, gu, gu2, ba, dr, cu = (o.canal(i, v, p) for i, v, p in ((ZAMPONA, 98, 70), (GUITARRA, 92, 44), (GUITARRA, 78, 84), (BAJO, 88, 64), (BATERIA, 74, 64), (CUERDAS_LENTAS, 52, 64)))
    for ini, ac in ((0, ACORDES_A), (32, ACORDES_B), (64, ACORDES_A)):
        o.ostinato(gu, ac, ini, 0.5, 0, 58, (0, 2, 1, 2))
        o.ostinato(gu2, ac, ini, 0.25, 1, 40, (2, 1, 0, 1))
        o.bajos(ba, ac, ini, ((0, 1.5), (1.5, .5), (2, 1.5), (3.5, .5)), 70)
        o.ritmo(dr, ini, 8, 'huayno', 60)
    o.cantar(za, TEMA_A, 0, 1, 84)
    o.cantar(za, TEMA_B, 32, 1, 86)
    o.colchon(cu, ACORDES_B, 32, 0, 46)
    o.cantar(za, TEMA_A, 64, 1, 88, doble=None)
    o.cantar(gu, TEMA_A, 64, 1, 60)
    o.colchon(cu, ACORDES_A, 64, 0, 50)
    return o, 96


def noche():
    """Canción de cuna: celesta sobre cuerdas dormidas. Fa mayor."""
    o = Orquesta(60, 5, 65, MAYOR)
    ce, cu, ar, co = (o.canal(i, v, p) for i, v, p in ((CELESTA, 92, 70), (CUERDAS_LENTAS, 66, 64), (ARPA, 74, 44), (CORO, 44, 64)))
    for ini, ac in ((0, ACORDES_A), (32, ACORDES_B)):
        o.colchon(cu, ac, ini, 0, 42)
        o.ostinato(ar, ac, ini, 1, 0, 40, (0, 1, 2, 1))
    o.cantar(ce, TEMA_A, 0, 1, 66)
    o.cantar(ce, TEMA_B, 32, 1, 68)
    o.colchon(co, ACORDES_B, 32, 0, 40)
    return o, 64


def juego():
    """Ciudad Segura: el tema con pulso de acción, cuerdas cortas y metales. Mi menor."""
    o = Orquesta(126, 6, 64, MENOR)
    piz, cu, tr, co, ba, dr, ti, fl = (o.canal(i, v, p) for i, v, p in ((PIZZICATO, 96, 44), (CUERDAS, 84, 62), (TROMPETA, 86, 76), (CORNO, 84, 48), (BAJO, 100, 64), (BATERIA, 92, 64), (TIMBAL, 92, 64), (FLAUTA, 84, 80)))
    for ini, ac in ((0, ACORDES_A), (32, ACORDES_B), (64, ACORDES_A)):
        o.ostinato(cu, ac, ini, 0.5, 0, 62, (0, 0, 2, 0, 1, 0, 2, 0))
        o.ostinato(piz, ac, ini, 0.5, 1, 54, (0, 2, 1, 2))
        o.bajos(ba, ac, ini, ((0, .75), (.75, .75), (1.5, .5), (2, .75), (2.75, .75), (3.5, .5)), 84)
        o.ritmo(dr, ini, 8, 'accion', 62)
    o.cantar(co, TEMA_A, 0, 0, 92)
    o.cantar(tr, TEMA_B, 32, 0, 90)
    o.contracanto(co, ACORDES_B, 32, 0, 70)
    o.redoble(ti, 62.9)
    o.cantar(tr, TEMA_A, 64, 0, 92)
    o.cantar(fl, TEMA_A, 64, 2, 74)
    o.contracanto(co, ACORDES_A, 64, 0, 74)
    return o, 96


def tension():
    """Corre el reloj (sismo, tsunami): pulso grave que no suelta, timbales y el tema a medias."""
    o = Orquesta(144, 7, 62, MENOR)
    ch, cu, ti, dr, co, cor = (o.canal(i, v, p) for i, v, p in ((CONTRABAJO, 104, 60), (CUERDAS, 86, 64), (TIMBAL, 100, 64), (BATERIA, 90, 64), (CORNO, 86, 50), (CORO, 60, 64)))
    ac = [1, 1, 6, 6, 4, 4, 5, 5]
    for ini in (0, 32):
        o.ostinato(ch, ac, ini, 0.5, -2, 78, (0, 0, 0, 2, 0, 0, 1, 0))
        o.ostinato(cu, ac, ini, 0.25, 0, 54, (0, 2, 1, 2))
        o.ritmo(dr, ini, 8, 'accion', 66)
        for i in range(8):
            o.nota(ti, ini + i * 4, o.grado(ac[i], -2), 1, 88)
            o.nota(ti, ini + i * 4 + 2.5, o.grado(ac[i], -2), .5, 74)
    o.colchon(cor, ac, 0, 0, 50)
    o.cantar(co, TEMA_A[:13], 32, 0, 94)
    o.colchon(cor, ac, 32, 0, 58)
    return o, 64


def victoria():
    """Misión cumplida: fanfarria corta con el arranque del tema."""
    o = Orquesta(132, 8, 62, MAYOR)
    tr, co, cu, ti, dr, cam = (o.canal(i, v, p) for i, v, p in ((TROMPETA, 100, 70), (CORNO, 92, 50), (CUERDAS, 90, 64), (TIMBAL, 100, 64), (BATERIA, 90, 64), (CAMPANITAS, 84, 84)))
    fan = [(5, 0, .5), (1, 1, .5), (3, 1, .5), (5, 1, 1.5), (4, 1, .5), (5, 1, .5), (1, 2, 4)]
    o.cantar(tr, fan, 0, 0, 104, doble=cam)
    for n in o.acorde(1):
        o.nota(cu, 0, n, 3, 80)
        o.nota(cu, 4, n + 12, 4, 92)
        o.nota(co, 4, n, 4, 88)
    o.redoble(ti, 3)
    o.nota(dr, 4, 49, 3, 96)
    return o, 8


def calma():
    """Calma: el tema muy lento, casi detenido, sobre un colchón que respira. Para bajar las revoluciones."""
    o = Orquesta(46, 9, 60, MAYOR)
    pad, co, ar, ce = (o.canal(i, v, p) for i, v, p in ((89, 80, 64), (CORO, 46, 64), (ARPA, 70, 48), (CELESTA, 60, 76)))
    ac = [1, 4, 6, 4, 1, 4, 5, 1]
    o.colchon(pad, ac, 0, -1, 46)
    o.colchon(pad, ac, 0, 0, 38)
    o.colchon(co, ac, 0, 0, 34)
    for i, r in enumerate(ac):
        a = o.acorde(r)
        o.nota(ar, i * 4 + 1, a[0] + 12, 3, 40)
        o.nota(ar, i * 4 + 2.5, a[2] + 12, 2, 36)
    o.cantar(ce, [(g, oc, d * 2) for g, oc, d in TEMA_A[:13]], 0, 1, 44)
    return o, 32


def pulso_binaural(audio, base=180.0, diferencia=6.0, nivel=0.035):
    """Dos tonos graves casi iguales, uno por oído (con audífonos se percibe un pulso lento de 6 Hz).
    Va muy bajo, debajo de la música. Las frecuencias son múltiplos exactos del largo para repetirse sin salto."""
    n = len(audio)
    dur = n / SR
    t = np.arange(n) / SR
    fi = round(base * dur) / dur
    fd = round((base + diferencia) * dur) / dur
    audio[:, 0] += nivel * np.sin(2 * np.pi * fi * t).astype(np.float32)
    audio[:, 1] += nivel * np.sin(2 * np.pi * fd * t).astype(np.float32)
    return audio


TEMAS = (('calma', calma), ('despejado', despejado), ('nublado', nublado), ('lluvia', lluvia), ('viento', viento), ('noche', noche), ('juego', juego), ('tension', tension), ('victoria', victoria))
for nombre, f in TEMAS:
    if len(sys.argv) > 3 and nombre not in sys.argv[3:]:
        continue
    tema, negras = f()
    audio = grabar(tema, negras, repetir=nombre != 'victoria')
    guardar(nombre, pulso_binaural(audio) if nombre == 'calma' else audio)
