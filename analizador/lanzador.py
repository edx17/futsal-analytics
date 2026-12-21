"""El Analizador con pantalla: instalar, elegir el partido, analizar y abrir el resultado.

Se abre con doble clic en "Abrir Analizador.bat" (Windows). Levanta una página sólo en
esta compu (127.0.0.1), la abre en el navegador y desde ahí se hace todo sin escribir
comandos. El video no sale de la compu.

Usa sólo la biblioteca estándar de Python: tiene que andar antes de instalar nada.
"""
import argparse
import datetime as dt
import importlib.metadata as md
import json
import os
import platform
import re
import secrets
import shutil
import subprocess
import sys
import threading
import time
import webbrowser
from http.server import BaseHTTPRequestHandler, ThreadingHTTPServer
from urllib.parse import parse_qs, urlparse

import exportar as EX

AQUI = os.path.dirname(os.path.abspath(__file__))
RESULTADOS = os.path.join(AQUI, 'resultados')
VISOR_URL = 'https://virtual-club.ar/video-analytics'
# para probar la pantalla sin la IA: un script que imita al analizador
SCRIPT = os.environ.get('LANZADOR_SCRIPT') or os.path.join(AQUI, 'analizar.py')

PAQUETES = [  # (nombre del paquete, para qué, obligatorio)
    ('torch', 'La IA (el "motor")', True),
    ('rfdetr', 'Detector de jugadores y pelota', True),
    ('trackers', 'Seguimiento de cada jugador', True),
    ('supervision', 'Herramientas de video', True),
    ('opencv-python', 'Leer el video y la ventana de calibración', True),
    ('scikit-learn', 'Separar los equipos por color', True),
    ('numpy', 'Cálculos', True),
    ('yt-dlp', 'Bajar videos de YouTube', True),
    ('imageio-ffmpeg', 'Cortar el video', True),
    ('onnxruntime', 'Reconocer a cada jugador por su apariencia', True),
]

CALIDADES = {
    'rapida': {'fps': 5, 'modelo': 'small', 'nombre': 'Rápida'},
    'normal': {'fps': 10, 'modelo': 'medium', 'nombre': 'Normal'},
    'pelota': {'fps': 25, 'modelo': 'medium', 'nombre': 'Máxima (pelota)'},
}


# ── lo que hay en la compu ──────────────────────────────────────────────────
def version(paquete):
    try:
        return md.version(paquete)
    except md.PackageNotFoundError:
        if paquete == 'opencv-python':  # sirve cualquiera de las variantes
            for alt in ('opencv-python-headless', 'opencv-contrib-python'):
                try:
                    return md.version(alt)
                except md.PackageNotFoundError:
                    pass
        return None


def opencv_sin_ventanas():
    """La IA (rfdetr, supervision) trae opencv-python-headless, que es OpenCV SIN ventanas. Si está
    instalado pisa al OpenCV normal y la ventana para marcar la cancha no se abre
    («The function is not implemented… namedWindowImpl»)."""
    try:
        md.version('opencv-python-headless')
        return True
    except md.PackageNotFoundError:
        return False


def pasos_arreglar_opencv(est):
    """Saca el OpenCV sin ventanas y reinstala el normal (comparten carpeta: hay que reponerlo entero)."""
    if est.uv:
        return [[est.uv, 'pip', 'uninstall', '--python', sys.executable, 'opencv-python-headless'],
                [est.uv, 'pip', 'install', '--python', sys.executable, '--reinstall-package', 'opencv-python', 'opencv-python']]
    return [[sys.executable, '-m', 'pip', 'uninstall', '-y', 'opencv-python-headless'],
            [sys.executable, '-m', 'pip', 'install', '--disable-pip-version-check', '--force-reinstall', '--no-deps', 'opencv-python']]


def arreglar_opencv(est, tarea):
    """Si hace falta, deja OpenCV con ventanas. Devuelve False si no se pudo."""
    if not opencv_sin_ventanas():
        return True
    tarea.anotar('Arreglo OpenCV para que se abra la ventana de calibración (una sola vez)…')
    return all(tarea.correr(cmd) == 0 for cmd in pasos_arreglar_opencv(est))


_gpu = {'listo': False, 'nombre': None}


def placa_nvidia():
    """El nombre de la placa NVIDIA, o None. Se pregunta una sola vez."""
    if not _gpu['listo']:
        _gpu['listo'] = True
        smi = shutil.which('nvidia-smi')
        if smi:
            try:
                r = subprocess.run([smi, '--query-gpu=name', '--format=csv,noheader'], capture_output=True,
                                   text=True, timeout=10)
                if r.returncode == 0 and r.stdout.strip():
                    _gpu['nombre'] = r.stdout.strip().splitlines()[0]
            except (OSError, subprocess.SubprocessError):
                pass
    return _gpu['nombre']


_cuda = {'version_torch': None, 'ok': None}


def torch_usa_gpu():
    """Si el torch instalado ve la placa. Se vuelve a preguntar si cambió la versión de torch."""
    v = version('torch')
    if v is None:
        return None
    if _cuda['version_torch'] != v:
        try:
            r = subprocess.run([sys.executable, '-c', 'import torch; print(torch.cuda.is_available())'],
                               capture_output=True, text=True, timeout=120)
            _cuda['ok'] = r.stdout.strip() == 'True'
        except (OSError, subprocess.SubprocessError):
            _cuda['ok'] = False
        _cuda['version_torch'] = v
    return _cuda['ok']


def carpeta_segura(nombre):
    """El nombre del partido como nombre de carpeta: sin barras ni caracteres raros."""
    limpio = re.sub(r'[^\w\- .áéíóúñÁÉÍÓÚÑüÜ]', '', nombre or '').strip(' .')
    return limpio[:80] or dt.date.today().isoformat()


_resumenes = {}


def _resumen_partido(pj):
    """Lo que la lista necesita de un partido.json (que puede pesar varios MB): se lee una
    vez y se recuerda mientras el archivo no cambie."""
    try:
        clave = (pj, os.path.getmtime(pj))
    except OSError:
        return {}
    if clave not in _resumenes:
        r = {}
        try:
            with open(pj, encoding='utf-8') as fh:
                d = json.load(fh)
            r['error_m'] = d.get('meta', {}).get('calibracion_error_m')
            cs = d.get('cuadros') or []
            r['duracion_s'] = round(cs[-1][0] - cs[0][0]) if len(cs) > 1 else None
            r['fotos'] = any(m.get('foto') for lista in (d.get('muestras') or {}).values() for m in lista)
            r['actual'] = r['fotos'] and (d.get('meta', {}).get('analisis') or 0) >= EX.ANALISIS
        except (OSError, ValueError, KeyError, IndexError, TypeError, AttributeError):
            pass
        _resumenes[clave] = r
    return _resumenes[clave]


def partidos():
    """Las carpetas de resultados, de la más nueva a la más vieja."""
    if not os.path.isdir(RESULTADOS):
        return []
    lista = []
    for n in os.listdir(RESULTADOS):
        c = os.path.join(RESULTADOS, n)
        if not os.path.isdir(c):
            continue
        pj = os.path.join(c, 'partido.json')
        info = {'nombre': n, 'terminado': os.path.exists(pj), 'calibrado': os.path.exists(os.path.join(c, 'calibracion.json')),
                'diagnostico': os.path.exists(os.path.join(c, 'diagnostico.jpg')),
                'fecha': os.path.getmtime(c), 'error_m': None, 'duracion_s': None, 'pedido': None}
        try:
            with open(os.path.join(c, 'pedido.json'), encoding='utf-8') as fh:
                info['pedido'] = json.load(fh)
        except (OSError, ValueError):
            pass
        if info['terminado']:
            info.update(_resumen_partido(pj))
        lista.append(info)
    return sorted(lista, key=lambda x: -x['fecha'])


# ── seguir el avance leyendo lo que escribe el analizador ───────────────────
ETAPAS = ['video', 'calibracion', 'deteccion', 'apariencia', 'calculos', 'armado', 'listo']


def nuevo_avance():
    return {'etapa': 'video', 'pct': None, 'detalle': '', 'error_calib_m': None, 'bloques': None,
            'bloque': 0, 'falta_min': None, 'velocidad': None, 'gpu': None, 'partido_json': None}


def leer_linea(av, linea):
    """Actualiza el avance con una línea del analizador. Devuelve el avance."""
    s = linea.strip()
    if not s:
        return av
    m = re.search(r'\[download\]\s+([\d.]+)%', s)
    if m:
        av['etapa'] = 'video'
        av['pct'] = float(m.group(1))
        av['detalle'] = f'Bajando el video: {float(m.group(1)):.0f} %'
        return av
    if s.startswith('Bajando el tramo'):
        av.update(etapa='video', pct=0, detalle='Bajando el video de internet…')
    elif s.startswith('Uso el tramo ya bajado'):
        av.update(etapa='video', pct=100, detalle='El video ya estaba bajado.')
    elif s.startswith('Calibración ('):
        av.update(etapa='calibracion', pct=None, detalle='Marcá los puntos de la cancha en la ventana que se abrió.')
    elif s.startswith('Uso la calibración guardada'):
        av.update(etapa='calibracion', detalle='Uso la calibración guardada.')
    elif s.startswith('Error de la calibración'):
        m = re.search(r'([\d.]+) m', s)
        if m:
            av['error_calib_m'] = float(m.group(1))
    elif s.startswith('Video:'):
        m = re.search(r'en (\d+) bloques(?: · (\d+) ya hechos)?', s)
        av.update(etapa='deteccion', pct=0, detalle='Buscando jugadores y pelota…')
        if m:
            total, hechos = int(m.group(1)), int(m.group(2) or 0)
            av['bloques'] = total - hechos
            if hechos:
                av['detalle'] = f'Retomo: {hechos} de {total} minutos ya estaban hechos.'
            if total == hechos:
                av['pct'] = 100
    elif s.startswith('GPU:'):
        av['gpu'] = s[4:].strip()
    elif s.startswith('bloque '):
        m = re.match(r'bloque (\d+)/(\d+) listo · ([\d.]+) cuadros/s · faltan ~([\d.]+) min', s)
        if m:
            k, n = int(m.group(1)), int(m.group(2))
            av.update(etapa='deteccion', bloque=k, bloques=n, pct=round(100 * k / n, 1),
                      velocidad=float(m.group(3)), falta_min=float(m.group(4)),
                      detalle=f'Minuto {k} de {n} listo')
    elif s.startswith('Bajando el modelo de apariencia'):
        av.update(etapa='apariencia', pct=None, falta_min=None, detalle='Bajando el modelo de apariencia (una sola vez)…')
    elif s.startswith('Reconociendo a cada jugador'):
        av.update(etapa='apariencia', pct=0, falta_min=None, detalle='Reconociendo a cada jugador por su apariencia…')
    elif s.startswith('Apariencia:'):
        m = re.match(r'Apariencia: (\d+)/(\d+)', s)
        if m and int(m.group(2)):
            av.update(etapa='apariencia', pct=round(100 * int(m.group(1)) / int(m.group(2)), 1),
                      detalle=f'Apariencia: {m.group(1)} de {m.group(2)} cuadros')
    elif s.startswith('Uso las huellas de apariencia'):
        av.update(etapa='apariencia', pct=100, detalle='La apariencia ya estaba calculada.')
    elif s.startswith('Separando equipos') or s.startswith('Arqueros, árbitros'):
        av.update(etapa='calculos', pct=None, falta_min=None, detalle='Separando equipos, arqueros, árbitros y pelota…')
    elif s.startswith('Armando el video'):
        av.update(etapa='armado', pct=None, detalle='Armando el video marcado y los mapas…')
    elif s.startswith('Para verlo en el Visor: abrí'):
        av['partido_json'] = s.split('abrí', 1)[1].strip()
    elif s.startswith('Listo:'):
        av.update(etapa='listo', pct=100, detalle='¡Listo!')
    return av


# ── las tareas largas (instalar y analizar), de a una ───────────────────────
def leer_linea_entrenar(av, linea):
    """El avance de entrenar_pelota.py."""
    s = linea.strip()
    if s.startswith('Preparando'):
        av.update(etapa='preparar', pct=None, detalle='Preparando las imágenes…')
    elif s.startswith('Imágenes:') or s.startswith('Recortes:'):
        av['detalle'] = s
    elif s.startswith('Instalando'):
        av.update(etapa='preparar', pct=None, detalle=s)
    elif s.startswith('Entrenando'):
        m = re.search(r'Entrenando (\d+)', s)
        av.update(etapa='entrenar', pct=0, detalle='Entrenando… la primera época tarda más', epocas=int(m.group(1)) if m else None)
    elif s.startswith('Época '):
        m = re.match(r'Época (\d+)/(\d+)', s)
        if m:
            k, n = int(m.group(1)), int(m.group(2))
            f = re.search(r'faltan ~([\d.]+) min', s)
            av.update(etapa='entrenar', pct=max(av.get('pct') or 0, round(100 * k / n, 1)), detalle=re.sub(r' · faltan.*$', '', s),
                      falta_min=float(f.group(1)) if f else None)
    elif s.startswith('Avance '):
        m = re.match(r'Avance ([\d.]+)% · (.*?)(?: · faltan ~([\d.]+) min)?$', s)
        if m:
            av.update(etapa='entrenar', pct=float(m.group(1)), detalle='Entrenando: ' + m.group(2),
                      falta_min=float(m.group(3)) if m.group(3) else av.get('falta_min'))
    elif s.startswith('Diagnóstico:'):
        av.update(etapa='entrenar', pct=0, detalle='Midiendo la velocidad (unos minutos)…')
    elif s.startswith('Placa'):
        av['placa'] = ' · '.join(x for x in (av.get('placa'), s) if x)
    elif s.startswith('Tiempos por lote'):
        av['resultado'] = s
    elif s.startswith('Lento:'):
        av['aviso'] = s[6:].strip()
    elif s.startswith('GPU:'):
        av['gpu'] = s[4:].strip()
    elif s.startswith('Midiendo'):
        av.update(etapa='medir', pct=None, falta_min=None, detalle='Midiendo con las imágenes de prueba…')
    elif s.startswith('En la prueba'):
        av['resultado'] = s
    elif s.startswith('Listo: modelo'):
        av.update(etapa='listo', pct=100, detalle='¡Listo! El analizador ya usa el detector nuevo.')
    return av


def detector_pelota():
    """El detector de pelota entrenado, si hay."""
    info = os.path.join(AQUI, 'modelos', 'pelota_futsal.json')
    if not os.path.exists(os.path.join(AQUI, 'modelos', 'pelota_futsal.pth')):
        return None
    try:
        with open(info, encoding='utf-8') as fh:
            return json.load(fh)
    except (OSError, ValueError):
        return {}


def buscar_datasets():
    """La ventana de "Abrir archivo" para elegir uno o más .zip de Roboflow."""
    try:
        import tkinter as tk
        from tkinter import filedialog
    except ImportError:
        return []
    resultado = {}

    def pedir():
        try:
            raiz = tk.Tk()
            raiz.withdraw()
            raiz.attributes('-topmost', True)
            resultado['rutas'] = list(filedialog.askopenfilenames(
                parent=raiz, title='Elegí el o los datasets (.zip en formato COCO)',
                filetypes=[('Dataset COCO', '*.zip'), ('Todos', '*.*')]))
            raiz.destroy()
        except Exception:  # noqa: BLE001
            resultado['rutas'] = []
    h = threading.Thread(target=pedir)
    h.start()
    h.join()
    return resultado.get('rutas') or []


def entrenar(est, tarea, fuentes, epocas, diagnostico=False):
    import importlib.util
    if importlib.util.find_spec('pytorch_lightning') is None:
        tarea.anotar('Instalando lo que hace falta para entrenar (una sola vez)…')
        pip = ([est.uv, 'pip', 'install', '--python', sys.executable] if est.uv
               else [sys.executable, '-m', 'pip', 'install', '--disable-pip-version-check'])
        if tarea.correr(pip + ['rfdetr[train,loggers]']) != 0 or not arreglar_opencv(est, tarea):
            tarea.estado, tarea.mensaje, tarea.fin = 'error', 'No se pudo instalar lo de entrenamiento.', time.time()
            return
    cmd = [sys.executable, '-u', os.path.join(AQUI, 'entrenar_pelota.py'), *fuentes, '--epocas', str(epocas)]
    codigo = tarea.correr(cmd + (['--diagnostico'] if diagnostico else []))
    if tarea.estado == 'detenido':
        tarea.mensaje = 'Lo detuviste. Para entrenar hay que empezar de nuevo.'
    elif diagnostico and codigo == 0:
        tarea.estado = 'ok'
        tarea.mensaje = ' · '.join(x for x in (tarea.avance.get('placa'), tarea.avance.get('resultado')) if x) or 'Listo.'
    elif codigo == 0 and tarea.avance.get('etapa') == 'listo':
        tarea.estado = 'ok'
        tarea.mensaje = tarea.avance.get('resultado') or 'Listo.'
    else:
        tarea.estado = 'error'
        ultimas = [x for x in tarea.lineas[-12:] if x.strip()]
        tarea.mensaje = ultimas[-1] if ultimas else 'El entrenamiento se cortó.'
    tarea.fin = time.time()


class Tarea:
    def __init__(self, tipo, pedido=None):
        self.tipo = tipo
        self.pedido = pedido or {}
        self.lineas = []
        self.estado = 'corriendo'  # corriendo | ok | error | detenido
        self.avance = nuevo_avance()
        self.proc = None
        self.inicio = time.time()
        self.fin = None
        self.mensaje = ''
        self._lock = threading.Lock()

    def anotar(self, texto):
        with self._lock:
            for linea in texto.splitlines() or ['']:
                self.lineas.append(linea)
                if self.tipo == 'analisis':
                    leer_linea(self.avance, linea)
                elif self.tipo == 'entrenamiento':
                    leer_linea_entrenar(self.avance, linea)
            del self.lineas[:-3000]

    def correr(self, cmd, cwd=AQUI):
        """Corre un comando y va guardando lo que escribe. Devuelve el código de salida."""
        self.anotar('$ ' + ' '.join(cmd))
        env = dict(os.environ, PYTHONUNBUFFERED='1', PYTHONIOENCODING='utf-8')
        try:
            self.proc = subprocess.Popen(cmd, cwd=cwd, stdout=subprocess.PIPE, stderr=subprocess.STDOUT, env=env)
        except OSError as e:
            self.anotar(f'No se pudo ejecutar: {e}')
            return 1
        resto = b''
        while True:
            trozo = self.proc.stdout.read1(4096) if hasattr(self.proc.stdout, 'read1') else self.proc.stdout.read(4096)
            if not trozo:
                break
            resto += trozo
            # yt-dlp y pip escriben el porcentaje con \r: también es fin de línea
            partes = re.split(rb'\r\n|\n|\r', resto)
            resto = partes.pop()
            for p in partes:
                self.anotar(p.decode('utf-8', 'replace'))
        if resto:
            self.anotar(resto.decode('utf-8', 'replace'))
        return self.proc.wait()

    def detener(self):
        if self.proc and self.proc.poll() is None:
            self.estado = 'detenido'
            self.proc.terminate()

    def json(self, desde=0):
        with self._lock:
            return {'id': f'{self.tipo}-{self.inicio:.3f}', 'tipo': self.tipo, 'estado': self.estado, 'avance': self.avance, 'pedido': self.pedido,
                    'mensaje': self.mensaje, 'segundos': round((self.fin or time.time()) - self.inicio),
                    'lineas': self.lineas[desde:], 'total_lineas': len(self.lineas)}


class Estado:
    def __init__(self, uv):
        self.uv = uv
        self.tarea = None

    def ocupado(self):
        return self.tarea is not None and self.tarea.estado == 'corriendo'


def instalar(est, tarea):
    nvidia = placa_nvidia()
    if est.uv:
        pip = [est.uv, 'pip', 'install', '--python', sys.executable]
    else:
        pip = [sys.executable, '-m', 'pip', 'install', '--disable-pip-version-check']
    pasos = []
    if version('torch') is None or (nvidia and not torch_usa_gpu()):
        if nvidia:
            tarea.anotar(f'Placa NVIDIA: {nvidia}. Instalo la versión de la IA que la usa (es grande: unos 3 GB).')
            pasos.append(pip + ['torch', 'torchvision', '--index-url', 'https://download.pytorch.org/whl/cu128']
                         + (['--reinstall-package', 'torch', '--reinstall-package', 'torchvision'] if est.uv and version('torch') else []))
        else:
            tarea.anotar('Sin placa NVIDIA: instalo la versión de la IA para el procesador.')
            pasos.append(pip + ['torch', 'torchvision'])
    pasos.append(pip + ['-r', os.path.join(AQUI, 'requirements.txt')])
    for cmd in pasos:
        if tarea.correr(cmd) != 0:
            tarea.estado = 'error'
            tarea.mensaje = 'La instalación se cortó. Fijate la conexión a internet y probá de nuevo.'
            break
    else:
        _cuda['version_torch'] = None
        if arreglar_opencv(est, tarea):
            tarea.estado = 'ok'
            tarea.mensaje = 'Todo instalado.'
        else:
            tarea.estado = 'error'
            tarea.mensaje = 'No se pudo dejar lista la ventana de calibración. Fijate la conexión a internet y probá de nuevo.'
    tarea.fin = time.time()


def segundos(texto, defecto=0.0):
    """'1:05', '65' o '1:02:03' → segundos."""
    texto = str(texto or '').strip()
    if not texto:
        return defecto
    try:
        partes = [float(p) for p in texto.split(':')]
    except ValueError:
        raise ValueError(f'No entiendo el tiempo "{texto}". Escribilo como minutos:segundos, por ejemplo 1:05.')
    s = 0.0
    for p in partes:
        s = s * 60 + p
    if s < 0:
        raise ValueError('El tiempo no puede ser negativo.')
    return s


def armar_comando(p):
    """El comando del analizador a partir de lo que se eligió en la pantalla. Valida todo."""
    video = (p.get('video') or '').strip().strip('"')
    if not video:
        raise ValueError('Falta el video: elegí un archivo o pegá un link.')
    if not re.match(r'https?://', video) and not os.path.isfile(video):
        raise ValueError('No encuentro ese archivo de video. Usá el botón «Buscar…».')
    calidad = CALIDADES.get(p.get('calidad') or 'normal')
    if not calidad:
        raise ValueError('Calidad desconocida.')
    largo = float(p.get('largo') or 40)
    ancho = float(p.get('ancho') or 20)
    if not (25 <= largo <= 42 and 15 <= ancho <= 25):
        raise ValueError('La cancha de futsal mide de 25 a 42 m de largo y de 15 a 25 m de ancho.')
    desde = segundos(p.get('desde'), 0)
    duracion = 0 if p.get('todo') else segundos(p.get('duracion'), 300)
    if not p.get('todo') and duracion <= 0:
        raise ValueError('La duración tiene que ser mayor a cero (o tildá «hasta el final»).')
    carpeta = os.path.join(RESULTADOS, carpeta_segura(p.get('nombre')))
    cmd = [sys.executable, SCRIPT, '--video', video, '--desde', f'{desde:g}', '--duracion', f'{duracion:g}',
           '--salida', carpeta, '--fps', str(calidad['fps']), '--modelo', calidad['modelo'],
           '--largo', f'{largo:g}', '--ancho', f'{ancho:g}', '--no-abrir',
           '--camara-lejana', 'si' if p.get('lejana') else 'no']
    otra = (p.get('calib_de') or '').strip()
    if otra:
        ruta = os.path.join(RESULTADOS, carpeta_segura(otra), 'calibracion.json')
        if not os.path.isfile(ruta):
            raise ValueError('Ese partido no tiene una calibración guardada.')
        if os.path.abspath(os.path.dirname(ruta)) != os.path.abspath(carpeta):
            cmd += ['--calib', ruta]
    return cmd, carpeta


def analizar(est, tarea, cmd, carpeta, recalibrar):
    os.makedirs(carpeta, exist_ok=True)
    if recalibrar:
        vieja = os.path.join(carpeta, 'calibracion.json')
        if os.path.exists(vieja):
            os.replace(vieja, os.path.join(carpeta, f'calibracion_vieja_{int(time.time())}.json'))
    with open(os.path.join(carpeta, 'pedido.json'), 'w', encoding='utf-8') as fh:
        json.dump(tarea.pedido, fh, ensure_ascii=False, indent=1)
    if not arreglar_opencv(est, tarea):
        tarea.estado = 'error'
        tarea.mensaje = 'No se pudo arreglar OpenCV para la ventana de calibración. Fijate la conexión a internet y «Analizar» de nuevo.'
        tarea.fin = time.time()
        return
    codigo = tarea.correr(cmd)
    if tarea.estado == 'detenido':
        tarea.mensaje = 'Lo detuviste. Lo que ya estaba hecho queda guardado: «Analizar» de nuevo y sigue desde ahí.'
    elif codigo == 0 and tarea.avance['etapa'] == 'listo':
        tarea.estado = 'ok'
        tarea.mensaje = 'Listo.'
    else:
        tarea.estado = 'error'
        ultimas = [x for x in tarea.lineas[-12:] if x.strip()]
        tarea.mensaje = (ultimas[-1] if ultimas else 'El análisis se cortó.')
    tarea.fin = time.time()


# ── abrir cosas en la compu ─────────────────────────────────────────────────
def abrir(ruta_o_url, seleccionar=False):
    sistema = platform.system()
    if ruta_o_url.startswith('http'):
        webbrowser.open(ruta_o_url)
    elif sistema == 'Windows':
        if seleccionar:
            subprocess.Popen(['explorer', '/select,', os.path.normpath(ruta_o_url)])
        else:
            os.startfile(ruta_o_url)  # noqa: S606 (sólo rutas de la carpeta de resultados)
    elif sistema == 'Darwin':
        subprocess.Popen(['open'] + (['-R'] if seleccionar else []) + [ruta_o_url])
    else:
        subprocess.Popen(['xdg-open', os.path.dirname(ruta_o_url) if seleccionar else ruta_o_url])


def buscar_video():
    """La ventana de "Abrir archivo" del sistema. None si no hay o se canceló."""
    try:
        import tkinter as tk
        from tkinter import filedialog
    except ImportError:
        return None
    resultado = {}

    def pedir():
        try:
            raiz = tk.Tk()
            raiz.withdraw()
            raiz.attributes('-topmost', True)
            resultado['ruta'] = filedialog.askopenfilename(
                parent=raiz, title='Elegí el video del partido',
                filetypes=[('Videos', '*.mp4 *.mov *.mkv *.avi *.m4v *.webm'), ('Todos', '*.*')])
            raiz.destroy()
        except Exception:  # noqa: BLE001 (sin pantalla, sin tk: se escribe la ruta a mano)
            resultado['ruta'] = None

    h = threading.Thread(target=pedir)
    h.start()
    h.join()
    return resultado.get('ruta') or None


# ── el servidor (sólo en esta compu) ────────────────────────────────────────
def crear_manejador(est, token, pagina):
    class Manejador(BaseHTTPRequestHandler):
        def log_message(self, *a):  # sin ruido en la consola
            pass

        def _json(self, datos, codigo=200):
            cuerpo = json.dumps(datos, ensure_ascii=False).encode('utf-8')
            self.send_response(codigo)
            self.send_header('Content-Type', 'application/json; charset=utf-8')
            self.send_header('Cache-Control', 'no-store')
            self.send_header('Content-Length', str(len(cuerpo)))
            self.end_headers()
            self.wfile.write(cuerpo)

        def _autorizado(self):
            # sólo la página que abrimos nosotros (otra página del navegador no conoce el token)
            return secrets.compare_digest(self.headers.get('X-Token', ''), token)

        def do_GET(self):
            url = urlparse(self.path)
            if url.path == '/':
                q = parse_qs(url.query)
                if q.get('t', [''])[0] != token:
                    cuerpo = ('<!doctype html><meta charset="utf-8"><body style="font:16px system-ui;background:#111;'
                              'color:#eee;padding:40px"><h2>Esta dirección del Analizador es vieja</h2>'
                              '<p>Cerrá esta pestaña y abrí el Analizador con «Abrir Analizador»: se abre solo en la '
                              'dirección correcta.</p>').encode('utf-8')
                    self.send_response(403)
                    self.send_header('Content-Type', 'text/html; charset=utf-8')
                    self.send_header('Content-Length', str(len(cuerpo)))
                    self.end_headers()
                    self.wfile.write(cuerpo)
                    return
                    return
                cuerpo = pagina.replace('__TOKEN__', token).encode('utf-8')
                self.send_response(200)
                self.send_header('Content-Type', 'text/html; charset=utf-8')
                self.send_header('Cache-Control', 'no-store')
                self.send_header('Content-Security-Policy',
                                 "default-src 'self'; style-src 'self' 'unsafe-inline' https://fonts.googleapis.com; "
                                 "font-src https://fonts.gstatic.com; script-src 'unsafe-inline'; connect-src 'self'")
                self.send_header('Content-Length', str(len(cuerpo)))
                self.end_headers()
                self.wfile.write(cuerpo)
                return
            if not self._autorizado():
                self._json({'error': 'no autorizado'}, 403)
                return
            if url.path == '/api/estado':
                desde = int(parse_qs(url.query).get('desde', ['0'])[0] or 0)
                v = sys.version_info
                self._json({
                    'python': f'{v.major}.{v.minor}.{v.micro}', 'python_ok': (3, 10) <= (v.major, v.minor) <= (3, 12),
                    'sistema': platform.system(), 'nvidia': placa_nvidia(), 'torch_gpu': torch_usa_gpu(),
                    'paquetes': [{'nombre': n, 'para': para, 'version': version(n)} for n, para, _ in PAQUETES],
                    'calidades': CALIDADES, 'partidos': partidos(), 'visor': VISOR_URL,
                    'detector_pelota': detector_pelota(),
                    'hay_recortes': os.path.exists(os.path.join(AQUI, 'entrenamiento', 'recortes', 'train', '_annotations.coco.json')),
                    'tarea': est.tarea.json(desde) if est.tarea else None,
                })
            else:
                self._json({'error': 'no existe'}, 404)

        def do_POST(self):
            if not self._autorizado():
                self._json({'error': 'no autorizado'}, 403)
                return
            largo = int(self.headers.get('Content-Length') or 0)
            try:
                p = json.loads(self.rfile.read(largo) or b'{}') if largo else {}
            except ValueError:
                self._json({'error': 'pedido inválido'}, 400)
                return
            ruta = urlparse(self.path).path
            try:
                if ruta == '/api/instalar':
                    if est.ocupado():
                        raise ValueError('Ya hay algo corriendo.')
                    est.tarea = Tarea('instalacion')
                    threading.Thread(target=instalar, args=(est, est.tarea), daemon=True).start()
                    self._json({'ok': True})
                elif ruta == '/api/analizar':
                    if est.ocupado():
                        raise ValueError('Ya hay algo corriendo.')
                    faltan = [n for n, _, oblig in PAQUETES if oblig and version(n) is None]
                    if faltan and not os.environ.get('LANZADOR_SCRIPT'):
                        raise ValueError('Primero instalá lo que falta (paso 1).')
                    cmd, carpeta = armar_comando(p)
                    est.tarea = Tarea('analisis', dict(p, carpeta=os.path.basename(carpeta)))
                    threading.Thread(target=analizar, args=(est, est.tarea, cmd, carpeta, bool(p.get('recalibrar'))),
                                     daemon=True).start()
                    self._json({'ok': True, 'carpeta': os.path.basename(carpeta)})
                elif ruta == '/api/detener':
                    if est.tarea:
                        est.tarea.detener()
                    self._json({'ok': True})
                elif ruta == '/api/buscar-dataset':
                    self._json({'rutas': buscar_datasets()})
                elif ruta == '/api/entrenar':
                    if est.ocupado():
                        raise ValueError('Ya hay algo corriendo.')
                    fuentes = [f for f in (p.get('fuentes') or []) if isinstance(f, str) and os.path.exists(f)]
                    diag = bool(p.get('diagnostico'))
                    hay_recortes = os.path.exists(os.path.join(AQUI, 'entrenamiento', 'recortes', 'train', '_annotations.coco.json'))
                    if not fuentes and not (diag and hay_recortes):
                        raise ValueError('Elegí al menos un dataset (.zip).')
                    epocas = max(5, min(200, int(p.get('epocas') or 40)))
                    est.tarea = Tarea('entrenamiento', {'fuentes': [os.path.basename(f) for f in fuentes], 'epocas': epocas, 'diagnostico': diag})
                    threading.Thread(target=entrenar, args=(est, est.tarea, fuentes, epocas, diag), daemon=True).start()
                    self._json({'ok': True})
                elif ruta == '/api/buscar-video':
                    self._json({'ruta': buscar_video()})
                elif ruta == '/api/abrir':
                    que = p.get('que')
                    if que == 'visor':
                        abrir(VISOR_URL)
                    else:
                        carpeta = os.path.join(RESULTADOS, carpeta_segura(p.get('partido')))
                        archivo = {'carpeta': carpeta, 'json': os.path.join(carpeta, 'partido.json'),
                                   'informe': os.path.join(carpeta, 'informe.html'),
                                   'video': os.path.join(carpeta, 'resultado.mp4'),
                                   'calibracion': os.path.join(carpeta, 'calibracion.jpg'),
                                   'diagnostico': os.path.join(carpeta, 'diagnostico.jpg')}.get(que)
                        if not archivo or not os.path.exists(archivo):
                            raise ValueError('Ese archivo no está.')
                        abrir(archivo, seleccionar=(que == 'json'))
                    self._json({'ok': True})
                else:
                    self._json({'error': 'no existe'}, 404)
            except ValueError as e:
                self._json({'error': str(e)}, 400)

    return Manejador


def clave_guardada():
    """La clave de la página: la misma en cada arranque, así una pestaña o un favorito de antes sigue
    sirviendo. Queda en un archivo de esta carpeta (no se sube a GitHub)."""
    ruta = os.path.join(AQUI, '.clave_lanzador')
    try:
        with open(ruta, encoding='utf-8') as fh:
            t = fh.read().strip()
        if len(t) >= 24:
            return t
    except OSError:
        pass
    t = secrets.token_urlsafe(24)
    try:
        with open(ruta, 'w', encoding='utf-8') as fh:
            fh.write(t)
    except OSError:
        pass
    return t


def main():
    ap = argparse.ArgumentParser(description='El Analizador de futsal con pantalla')
    ap.add_argument('--uv', help='Ruta de uv (lo pasa "Abrir Analizador.bat"): instala mucho más rápido')
    ap.add_argument('--puerto', type=int, default=0, help='0 = el primero libre desde 8765')
    ap.add_argument('--no-navegador', action='store_true')
    args = ap.parse_args()

    with open(os.path.join(AQUI, 'lanzador.html'), encoding='utf-8') as fh:
        pagina = fh.read()
    token = clave_guardada()
    est = Estado(args.uv if args.uv and (shutil.which(args.uv) or os.path.isfile(args.uv)) else None)
    servidor = None
    for puerto in ([args.puerto] if args.puerto else range(8765, 8790)):
        try:
            servidor = ThreadingHTTPServer(('127.0.0.1', puerto), crear_manejador(est, token, pagina))
            break
        except OSError:
            continue
    if servidor is None:
        sys.exit('No encontré un puerto libre.')
    url = f'http://127.0.0.1:{servidor.server_address[1]}/?t={token}'
    print('Analizador de futsal')
    print('Se abrió en el navegador. Si no, copiá esta dirección:')
    print('  ' + url)
    print('Dejá esta ventana abierta mientras lo usás. Para salir, cerrala.')
    if not args.no_navegador:
        threading.Timer(0.6, lambda: webbrowser.open(url)).start()
    try:
        servidor.serve_forever()
    except KeyboardInterrupt:
        pass
    finally:
        if est.tarea:
            est.tarea.detener()


if __name__ == '__main__':
    main()
