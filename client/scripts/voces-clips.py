"""Doblaje de los clips de ZUMI: genera, con SU voz (la del servidor), lo que dice en cada video y lo deja
calzado con su boca. Cada parte de la frase se recorta (sin silencios), se ajusta de velocidad para durar
lo mismo que la boca abierta en el clip (entre 0,85× y 1,3×) y se ubica en su momento exacto. El archivo
resultante empieza justo cuando ZUMI abre la boca por primera vez.
Uso (desde client/): python3 scripts/voces-clips.py   · necesita ffmpeg y acceso a la API."""
import hashlib, json, os, subprocess, sys, time, urllib.parse, urllib.request

API = os.environ.get('API', 'https://alertaclima-api.onrender.com')
VOZ = 'autonoe-canchero'
SAL = 'public/zumi/looks/voces'
os.makedirs(SAL, exist_ok=True)
datos = json.load(open('src/data/vocesClips.json'))
sello_ruta = f'{SAL}/sellos.json'
sellos = json.load(open(sello_ruta)) if os.path.exists(sello_ruta) else {}

TEXTO_VOZ = lambda t: t.replace('«', '').replace('»', '').replace('"', '')

def run(*a):
    return subprocess.run(a, capture_output=True, text=True)

def dur(p):
    return float(run('ffprobe', '-v', 'error', '-show_entries', 'format=duration', '-of', 'csv=p=0', p).stdout or 0)

def pedir(texto, destino):
    url = f'{API}/api/voz?' + urllib.parse.urlencode({'t': texto, 'f': 'mp3', 'v': VOZ})
    for i in range(4):
        try:
            with urllib.request.urlopen(url, timeout=90) as r:
                b = r.read()
            if len(b) > 1500:
                open(destino, 'wb').write(b)
                return True
        except Exception as e:
            print('  reintento', i + 1, e)
        time.sleep(25)
    return False

mal = 0
for clave, d in datos.items():
    sello = hashlib.sha1(json.dumps(d, ensure_ascii=False, sort_keys=True).encode()).hexdigest()[:12]
    nombre = clave.replace('@', '--')
    final = f'{SAL}/{nombre}.mp3'
    if sellos.get(clave) == sello and os.path.exists(final):
        print(clave, 'ya estaba'); continue
    ini0 = d['partes'][0]['ini']
    entradas, filtros, mezcla = [], [], []
    ok = True
    for n, p in enumerate(d['partes']):
        cruda, limpia = f'/tmp/v-{nombre}-{n}.mp3', f'/tmp/v-{nombre}-{n}.wav'
        if not pedir(p['t'], cruda):
            ok = False; break
        # sin silencio al comienzo ni al final
        run('ffmpeg', '-v', 'error', '-y', '-i', cruda, '-af',
            'silenceremove=start_periods=1:start_threshold=-42dB,areverse,silenceremove=start_periods=1:start_threshold=-42dB,areverse',
            '-ar', '24000', '-ac', '1', limpia)
        largo, ventana = dur(limpia), p['fin'] - p['ini']
        tempo = min(1.3, max(0.85, largo / ventana)) if largo and ventana > 0 else 1
        print(f"  {clave}[{n}] voz {largo:.2f}s · boca {ventana:.2f}s · tempo {tempo:.2f}")
        entradas += ['-i', limpia]
        filtros.append(f'[{n}:a]atempo={tempo:.3f},adelay={int((p["ini"] - ini0) * 1000)}[a{n}]')
        mezcla.append(f'[a{n}]')
    if not ok:
        print(clave, 'SIN VOZ'); mal += 1; continue
    grafo = ';'.join(filtros) + f';{"".join(mezcla)}amix=inputs={len(mezcla)}:normalize=0,loudnorm=I=-17:TP=-1.5[o]'
    r = run('ffmpeg', '-v', 'error', '-y', *entradas, '-filter_complex', grafo, '-map', '[o]', '-ar', '24000', '-ac', '1', '-b:a', '56k', final)
    if r.returncode or not os.path.exists(final):
        print(clave, 'ERROR', r.stderr[-300:]); mal += 1; continue
    sellos[clave] = sello
    print(clave, 'listo', f'{dur(final):.2f}s')
# Frases fijas (explicaciones de botones): tal cual, sin ajustar a ninguna boca
os.makedirs('public/zumi/voces', exist_ok=True)
for clave, texto in json.load(open('src/data/vocesFijas.json')).items():
    sello = hashlib.sha1(texto.encode()).hexdigest()[:12]
    final = f'public/zumi/voces/{clave}.mp3'
    if sellos.get('fija:' + clave) == sello and os.path.exists(final):
        print(clave, 'ya estaba'); continue
    if pedir(TEXTO_VOZ(texto), final):
        sellos['fija:' + clave] = sello; print(clave, 'listo', f'{dur(final):.2f}s')
    else:
        print(clave, 'SIN VOZ'); mal += 1
json.dump(sellos, open(sello_ruta, 'w'), indent=1, sort_keys=True)
sys.exit(1 if mal > 3 else 0)
