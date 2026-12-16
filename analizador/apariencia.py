"""Reconocer a cada persona por su apariencia (re-identificación).

Un modelo entrenado para eso (OSNet-AIN, Zhou y otros, MIT) convierte el recorte de una
persona en una "huella" de 512 números: dos recortes de la misma persona dan huellas
parecidas (coseno alto) aunque cambie la pose, la luz o el tamaño. Mira la complexión,
las piernas, el calzado, el pelo, además de la ropa.

Con eso el seguimiento puede:
  - cortar un tramo donde la persona cambió (dos compañeros que se cruzan y el seguidor
    se queda con el otro: la camiseta es la misma, la huella no);
  - unir tramos de la misma persona aunque haya pasado más tiempo entre uno y otro;
  - sugerir en el Visor con quién unir cada tramo, de más a menos parecido.

Compañeros de equipo se parecen mucho (misma ropa), así que el umbral no es fijo: se mide
en cada partido, comparando personas que están en cancha AL MISMO TIEMPO (seguro son
distintas) con un mismo tramo consigo mismo un rato después (casi seguro la misma).

El modelo (8,7 MB) se baja la primera vez de Hugging Face y se verifica su SHA-256. Corre
con onnxruntime, en el procesador (o en la placa si está onnxruntime-gpu). Se calcula una
huella cada medio segundo por persona y se guarda en apariencia.npz: si se corta o se
vuelve a correr, no se recalcula.
"""
import hashlib
import os
import urllib.request

import cv2
import numpy as np

MODELO_URL = 'https://huggingface.co/mprib/osnet-ain-x1-0-msmt17-onnx/resolve/main/osnet_ain_x1_0_msmt17.onnx'
MODELO_SHA256 = 'f11a8fa82c3980f13f563210ddf197346bbd8d1bd0dca364c4ad6c4e39794116'
MODELO_ARCHIVO = os.path.join(os.path.dirname(os.path.abspath(__file__)), 'modelos', 'osnet_ain_x1_0_msmt17.onnx')
ENTRADA = (128, 256)       # ancho × alto que espera el modelo
MEDIA = np.array([0.485, 0.456, 0.406], np.float32)
DESVIO = np.array([0.229, 0.224, 0.225], np.float32)
PASO_S = 0.5               # una huella cada medio segundo por persona
ALTO_MIN_PX = 40           # recortes más chicos no dicen nada
LOTE = 32
VERSION_CACHE = 1


# ── el modelo ───────────────────────────────────────────────────────────────
def _sha256(ruta):
    h = hashlib.sha256()
    with open(ruta, 'rb') as fh:
        for bloque in iter(lambda: fh.read(1 << 20), b''):
            h.update(bloque)
    return h.hexdigest()


def bajar_modelo(log=print):
    """Ruta al modelo, bajándolo si hace falta. None si no se pudo (sin internet, etc.)."""
    if os.path.exists(MODELO_ARCHIVO) and _sha256(MODELO_ARCHIVO) == MODELO_SHA256:
        return MODELO_ARCHIVO
    os.makedirs(os.path.dirname(MODELO_ARCHIVO), exist_ok=True)
    tmp = MODELO_ARCHIVO + '.bajando'
    try:
        log('Bajando el modelo de apariencia (8,7 MB, una sola vez) …')
        with urllib.request.urlopen(MODELO_URL, timeout=60) as r, open(tmp, 'wb') as fh:
            while True:
                bloque = r.read(1 << 20)
                if not bloque:
                    break
                fh.write(bloque)
        if _sha256(tmp) != MODELO_SHA256:
            os.remove(tmp)
            log('El modelo de apariencia bajó mal (no coincide la verificación): sigo sin él.')
            return None
        os.replace(tmp, MODELO_ARCHIVO)
        return MODELO_ARCHIVO
    except OSError as e:
        log(f'No pude bajar el modelo de apariencia ({e}): sigo sin él.')
        try:
            os.remove(tmp)
        except OSError:
            pass
        return None


class Modelo:
    """Recortes BGR → huellas normalizadas (N × D)."""

    def __init__(self, ruta):
        import onnxruntime as ort
        disponibles = ort.get_available_providers()
        proveedores = [p for p in ('CUDAExecutionProvider', 'CPUExecutionProvider') if p in disponibles]
        self.sesion = ort.InferenceSession(ruta, providers=proveedores)
        self.entrada = self.sesion.get_inputs()[0].name
        self.en_gpu = self.sesion.get_providers()[0] == 'CUDAExecutionProvider'

    def __call__(self, recortes):
        if not recortes:
            return np.zeros((0, 1), np.float32)
        x = np.stack([cv2.resize(r, ENTRADA, interpolation=cv2.INTER_LINEAR) for r in recortes])
        x = (x[..., ::-1].astype(np.float32) / 255.0 - MEDIA) / DESVIO          # BGR → RGB, ImageNet
        x = np.ascontiguousarray(x.transpose(0, 3, 1, 2))
        return normalizar(self.sesion.run(None, {self.entrada: x})[0])


def normalizar(v):
    v = np.asarray(v, np.float32)
    return v / np.maximum(np.linalg.norm(v, axis=-1, keepdims=True), 1e-6)


def cargar_modelo(log=print):
    try:
        import onnxruntime  # noqa: F401
    except ImportError:
        log('Falta onnxruntime: sigo sin reconocer por apariencia (instalalo con «Instalar lo que falta»).')
        return None
    ruta = bajar_modelo(log)
    return Modelo(ruta) if ruta else None


# ── huellas de las detecciones ──────────────────────────────────────────────
def recorte(img, caja):
    x1, y1, x2, y2 = [int(v) for v in caja]
    h, w = img.shape[:2]
    x1, y1, x2, y2 = max(0, x1), max(0, y1), min(w, x2), min(h, y2)
    if y2 - y1 < ALTO_MIN_PX or x2 - x1 < 8:
        return None
    return img[y1:y2, x1:x2]


def elegir_cuadros(cuadros, paso_s=PASO_S):
    """Los índices de cuadro en los que se calcula la huella (uno cada paso_s)."""
    out, ultimo = [], -1e9
    for i, c in enumerate(cuadros):
        if c['t'] - ultimo >= paso_s - 1e-6:
            out.append(i)
            ultimo = c['t']
    return out


def calcular(ruta_video, cuadros, modelo, carpeta=None, firma='', log=print):
    """Pone p['huella'] en las personas de un cuadro cada medio segundo. Usa la caché si está."""
    elegidos = elegir_cuadros(cuadros)
    ruta_cache = os.path.join(carpeta, 'apariencia.npz') if carpeta else None
    clave = f'{VERSION_CACHE}|{firma}|{len(cuadros)}|{cuadros[0]["frame"] if cuadros else 0}'
    if ruta_cache and os.path.exists(ruta_cache):
        try:
            z = np.load(ruta_cache, allow_pickle=False)
            if str(z['clave']) == clave:
                for (i, k), h in zip(z['donde'], z['huellas']):
                    ps = cuadros[int(i)]['personas']
                    if int(k) < len(ps):
                        ps[int(k)]['huella'] = h.astype(np.float32)
                log(f'Uso las huellas de apariencia ya calculadas ({len(z["huellas"])}).')
                return len(z['huellas'])
        except (OSError, KeyError, ValueError):
            pass
    pedidos = {cuadros[i]['frame']: i for i in elegidos}
    cap = cv2.VideoCapture(ruta_video)
    if not cap.isOpened():
        return 0
    donde, huellas, lote_r, lote_d = [], [], [], []

    def vaciar():
        if lote_r:
            huellas.extend(modelo(lote_r))
            donde.extend(lote_d)
            lote_r.clear()
            lote_d.clear()

    actual, hechos, total = None, 0, len(pedidos)
    for f in sorted(pedidos):
        if actual is None or f < actual or f - actual > 90:
            cap.set(cv2.CAP_PROP_POS_FRAMES, f)
            actual = f
        while actual < f:
            if not cap.grab():
                break
            actual += 1
        ok, img = cap.read()
        actual += 1
        hechos += 1
        if not ok:
            continue
        i = pedidos[f]
        for k, p in enumerate(cuadros[i]['personas']):
            r = recorte(img, p['caja'])
            if r is not None:
                lote_r.append(r)
                lote_d.append((i, k))
        if len(lote_r) >= LOTE:
            vaciar()
        if hechos % 200 == 0:
            log(f'Apariencia: {hechos}/{total} cuadros')
    vaciar()
    cap.release()
    for (i, k), h in zip(donde, huellas):
        cuadros[i]['personas'][k]['huella'] = h
    if ruta_cache and huellas:
        np.savez_compressed(ruta_cache, clave=np.array(clave), donde=np.array(donde, np.int32),
                            huellas=np.array(huellas, np.float16))
    return len(huellas)


# ── usar las huellas ────────────────────────────────────────────────────────
def coseno(a, b):
    return float(np.dot(normalizar(a), normalizar(b)))


def huellas_por_tramo(cuadros):
    """{id: [(t, huella), ...]} de los jugadores ya seguidos."""
    out = {}
    for c in cuadros:
        for j in c['jugadores']:
            h = j.get('huella')
            if h is not None:
                out.setdefault(j['id'], []).append((c['t'], h))
    return out


def calibrar(cuadros, minimo=20):
    """El umbral de "misma persona" para ESTE partido.

    distintas: huellas de dos personas del mismo equipo en el mismo cuadro (seguro distintas);
    mismas:    un tramo consigo mismo 1-3 s después (casi siempre la misma).
    El umbral queda entre las dos, más cerca del lado de "distintas" alto (el percentil 90):
    es mejor no unir que unir mal. Devuelve None si no hay datos para calibrar."""
    distintas, mismas = [], []
    for c in cuadros:
        js = [j for j in c['jugadores'] if j.get('huella') is not None and j['equipo'] in ('A', 'B')]
        for a in range(len(js)):
            for b in range(a + 1, len(js)):
                if js[a]['equipo'] == js[b]['equipo']:
                    distintas.append(coseno(js[a]['huella'], js[b]['huella']))
    for lista in huellas_por_tramo(cuadros).values():
        for n in range(len(lista)):
            for m in range(n + 1, len(lista)):
                dt = lista[m][0] - lista[n][0]
                if dt > 3:
                    break
                if dt >= 1:
                    mismas.append(coseno(lista[n][1], lista[m][1]))
    if len(distintas) < minimo or len(mismas) < minimo:
        return None
    d90, m50 = float(np.percentile(distintas, 90)), float(np.median(mismas))
    if m50 <= d90:  # el modelo no separa a estos jugadores: no se usa
        return {'umbral': None, 'distintas_p90': d90, 'mismas_p50': m50}
    return {'umbral': d90 + 0.25 * (m50 - d90), 'distintas_p90': d90, 'mismas_p50': m50}


def cambios(lista, umbral, ventana=3):
    """En la secuencia de huellas de un tramo, los tiempos donde parece que pasa a ser otra persona:
    el promedio de las `ventana` huellas de antes y el de las de después quedan por debajo del umbral."""
    if umbral is None or len(lista) < 2 * ventana:
        return []
    hs = normalizar(np.array([h for _, h in lista]))
    sims = []
    for i in range(ventana, len(hs) - ventana + 1):
        sims.append((coseno(hs[i - ventana:i].mean(0), hs[i:i + ventana].mean(0)), i))
    peor, i = min(sims)
    if peor >= umbral:
        return []
    corte = lista[i][0]
    return sorted(cambios(lista[:i], umbral, ventana) + [corte] + cambios(lista[i:], umbral, ventana))


def huella_media(lista, desde=None, hasta=None):
    hs = [h for t, h in lista if (desde is None or t >= desde) and (hasta is None or t <= hasta)]
    return normalizar(np.mean(hs, axis=0)) if hs else None


def parecidos(cuadros, roles, umbral, n=5):
    """Para el Visor: para cada seguimiento, los n tramos del mismo equipo (que nunca estuvieron
    en cancha a la vez) más parecidos de apariencia. {id: [[otro_id, coseno], ...]}"""
    por_tramo = huellas_por_tramo(cuadros)
    if umbral is None or not por_tramo:
        return None
    ids = sorted(por_tramo)
    media = {k: huella_media(por_tramo[k]) for k in ids}
    rango = {}
    for c in cuadros:
        for j in c['jugadores']:
            r = rango.setdefault(j['id'], [c['t'], c['t']])
            r[1] = c['t']
    equipo = {k: (roles.get(k) or {}).get('equipo', 'otros') for k in ids}
    M = np.array([media[k] for k in ids])
    sims = M @ M.T
    out = {}
    for a, ka in enumerate(ids):
        lista = []
        for b, kb in enumerate(ids):
            if a == b or equipo[ka] != equipo[kb] or equipo[ka] not in ('A', 'B'):
                continue
            (i1, f1), (i2, f2) = rango[ka], rango[kb]
            if i1 < f2 - 0.5 and i2 < f1 - 0.5:
                continue  # estuvieron a la vez: no son la misma persona
            lista.append((float(sims[a, b]), kb))
        lista.sort(reverse=True)
        if lista:
            out[str(ka)] = [[kb, round(s, 3)] for s, kb in lista[:n]]
    return out
