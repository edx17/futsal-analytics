"""Leer el número de la camiseta de cada seguimiento (experimental).

La idea es la de Koshkina y Elder (CVPR 2024, "A General Framework for Jersey Number
Recognition in Sports Video"): de cada seguimiento se eligen los momentos en que el
jugador se ve grande y solo, se recorta el torso, un lector de texto (PARSeq) intenta
leer un número de 1 o 2 cifras, y los intentos se votan. Leer mal en un cuadro es lo
normal (de frente no hay número, de costado se ve medio, de lejos son 10 píxeles): por
eso vale sólo lo que se repite.

El lector es PARSeq (Bautista y Atienza, ECCV 2022) en la versión ONNX de OnnxTR
(Apache 2.0, 34,5 MB, se baja la primera vez de GitHub y se verifica su SHA-256). Corre
con onnxruntime, igual que el modelo de apariencia. No está entrenado con camisetas: en
la tribuna de una cancha de futsal lee los dorsales de los que pasan cerca de la cámara y
casi nunca los del otro lado. Por eso es una ayuda para la Revisión (un chip «¿10?» y
mejores sugerencias de unión), no un nombre puesto.

Deja también dorsales.html en la carpeta del partido: los mejores recortes de cada
seguimiento con lo que leyó, para juzgar a ojo si en ese video los números se pueden leer.
"""
import base64
import hashlib
import html
import os
import re
import urllib.request
from collections import defaultdict

import cv2
import numpy as np

MODELO_URL = 'https://github.com/felixdittrich92/OnnxTR/releases/download/v0.1.2/parseq_dynamic_8_bit-5b04d9f7.onnx'
MODELO_SHA256 = '5b04d9f75d0d397aa194fa6c3113b82c05b2a9079d9adb6ab8b7edc7ed4f2b66'
MODELO_ARCHIVO = os.path.join(os.path.dirname(os.path.abspath(__file__)), 'modelos', 'parseq_8bit.onnx')
VOCAB = ('0123456789abcdefghijklmnopqrstuvwxyzABCDEFGHIJKLMNOPQRSTUVWXYZ!"#$%&\'()*+,-./:;<=>?@[\\]^_`{|}~'
         '°£€¥¢฿àâéèêëîïôùûüçÀÂÉÈÊËÎÏÔÙÛÜÇ')
MEDIA = np.array([0.694, 0.695, 0.693], np.float32)
DESVIO = np.array([0.299, 0.296, 0.301], np.float32)
ENTRADA = (128, 32)          # ancho × alto que espera el lector

ALTO_MIN_PX = 80             # personas más chicas: el número tiene menos de ~12 píxeles
TAPADO_MAX = 0.12            # parte de la caja tapada por otra persona
POR_SEGUIMIENTO = 24         # intentos por seguimiento
SEPARACION_S = 0.6           # entre intentos del mismo seguimiento
CONF_MIN = 0.7               # una lectura con menos confianza no vota
VOTOS_MIN = 2                # lecturas iguales para dar un número
PARTE_MIN = 0.6              # del total de votos, lo que tiene que llevarse el ganador
LOTE = 32
NUMERO = re.compile(r'^\d{1,2}$')


# ── el modelo ───────────────────────────────────────────────────────────────
def _sha256(ruta):
    h = hashlib.sha256()
    with open(ruta, 'rb') as fh:
        for bloque in iter(lambda: fh.read(1 << 20), b''):
            h.update(bloque)
    return h.hexdigest()


def bajar_modelo(log=print):
    if os.path.exists(MODELO_ARCHIVO) and _sha256(MODELO_ARCHIVO) == MODELO_SHA256:
        return MODELO_ARCHIVO
    os.makedirs(os.path.dirname(MODELO_ARCHIVO), exist_ok=True)
    tmp = MODELO_ARCHIVO + '.bajando'
    try:
        log('Bajando el lector de dorsales (34,5 MB, una sola vez) …')
        with urllib.request.urlopen(MODELO_URL, timeout=60) as r, open(tmp, 'wb') as fh:
            while True:
                bloque = r.read(1 << 20)
                if not bloque:
                    break
                fh.write(bloque)
        if _sha256(tmp) != MODELO_SHA256:
            os.remove(tmp)
            log('El lector de dorsales bajó mal (no coincide la verificación): sigo sin él.')
            return None
        os.replace(tmp, MODELO_ARCHIVO)
        return MODELO_ARCHIVO
    except OSError as e:
        log(f'No pude bajar el lector de dorsales ({e}): sigo sin él.')
        try:
            os.remove(tmp)
        except OSError:
            pass
        return None


def preparar(img):
    """Recorte BGR → entrada del lector: se achica sin deformar y se completa con negro."""
    h, w = img.shape[:2]
    f = min(ENTRADA[1] / h, ENTRADA[0] / w)
    r = cv2.resize(img, (max(1, round(w * f)), max(1, round(h * f))), interpolation=cv2.INTER_AREA if f < 1 else cv2.INTER_CUBIC)
    lienzo = np.zeros((ENTRADA[1], ENTRADA[0], 3), np.uint8)
    lienzo[:r.shape[0], :r.shape[1]] = r
    x = (lienzo[..., ::-1].astype(np.float32) / 255.0 - MEDIA) / DESVIO
    return x.transpose(2, 0, 1)


SOLO_NUMEROS = np.array(list(range(10)) + [len(VOCAB)])   # las cifras y el fin


def decodificar(logits):
    """Logits (largo × vocab+1) → (texto, confianza). El último índice es el fin.
    Sólo se eligen cifras (o el fin), pero la confianza es la probabilidad sobre TODO el
    vocabulario: si el lector ve letras o rayas, la cifra elegida tiene poca y no vota."""
    p = np.exp(logits - logits.max(1, keepdims=True))
    p /= p.sum(1, keepdims=True)
    texto, conf = '', 1.0
    for fila in p[:3]:
        k = int(SOLO_NUMEROS[fila[SOLO_NUMEROS].argmax()])
        conf *= float(fila[k])
        if k >= len(VOCAB):
            break
        texto += VOCAB[k]
    else:
        conf *= float(p[3][len(VOCAB)]) if len(p) > 3 else 1.0
        texto = texto + '+'   # tres cifras: no es un dorsal
    return texto, conf


class Lector:
    def __init__(self, ruta):
        import onnxruntime as ort
        disponibles = ort.get_available_providers()
        proveedores = [p for p in ('CUDAExecutionProvider', 'CPUExecutionProvider') if p in disponibles]
        self.sesion = ort.InferenceSession(ruta, providers=proveedores)
        self.entrada = self.sesion.get_inputs()[0].name

    def __call__(self, recortes):
        if not recortes:
            return []
        x = np.ascontiguousarray(np.stack([preparar(r) for r in recortes]).astype(np.float32))
        return [decodificar(lg) for lg in self.sesion.run(None, {self.entrada: x})[0]]


def cargar(log=print):
    try:
        import onnxruntime  # noqa: F401
    except ImportError:
        log('Falta onnxruntime: sigo sin leer dorsales.')
        return None
    ruta = bajar_modelo(log)
    return Lector(ruta) if ruta else None


# ── qué recortes ────────────────────────────────────────────────────────────
FRANJAS = ((0.14, 0.40), (0.22, 0.48))   # de la altura de la caja: dos franjas del torso


def torsos(img, caja):
    """Recortes de la espalda (o el pecho), sin los brazos. El lector achica todo a 32 píxeles
    de alto: el torso entero deja el número en 6 o 7 píxeles; dos franjas más angostas, que
    seguro tienen al número entero en una de las dos, lo dejan en 12 o más."""
    x1, y1, x2, y2 = caja
    w, h = x2 - x1, y2 - y1
    H, W = img.shape[:2]
    a, b = max(0, int(round(x1 + 0.15 * w))), min(W, int(round(x2 - 0.15 * w)))
    out = []
    for f0, f1 in FRANJAS:
        c, d = max(0, int(round(y1 + f0 * h))), min(H, int(round(y1 + f1 * h)))
        if b - a >= 8 and d - c >= 8:
            out.append(img[c:d, a:b])
    return out


def _tapado(caja, otras):
    x1, y1, x2, y2 = caja
    area = max(1.0, (x2 - x1) * (y2 - y1))
    peor = 0.0
    for o in otras:
        ix = min(x2, o[2]) - max(x1, o[0])
        iy = min(y2, o[3]) - max(y1, o[1])
        if ix > 0 and iy > 0:
            peor = max(peor, ix * iy / area)
    return peor


def elegir(cuadros, roles):
    """{id: [(frame, caja)]}: los mejores momentos de cada seguimiento para leerle el número.
    Grande, solo (nadie encima) y con las piernas a la vista; repartidos en el tiempo."""
    opciones = defaultdict(list)
    for c in cuadros:
        js = [j for j in c.get('jugadores', []) if j.get('caja')]
        for j in js:
            rol = (roles.get(j['id']) or roles.get(str(j['id'])) or {}).get('rol', j.get('rol'))
            if rol not in ('jugador', 'arquero') or j.get('cortada'):
                continue
            x1, y1, x2, y2 = j['caja']
            if y2 - y1 < ALTO_MIN_PX:
                continue
            if _tapado(j['caja'], [o['caja'] for o in js if o is not j]) > TAPADO_MAX:
                continue
            opciones[j['id']].append((y2 - y1, c['t'], c['frame'], tuple(j['caja'])))
    elegidos = {}
    for id_, lista in opciones.items():
        lista.sort(key=lambda x: -x[0])
        tomados = []
        for alto, t, frame, caja in lista:
            if all(abs(t - u) >= SEPARACION_S for _, u, _, _ in tomados):
                tomados.append((alto, t, frame, caja))
                if len(tomados) >= POR_SEGUIMIENTO:
                    break
        elegidos[id_] = [(frame, caja, t) for _, t, frame, caja in sorted(tomados, key=lambda x: x[1])]
    return elegidos


# ── votar ───────────────────────────────────────────────────────────────────
def votar(lecturas):
    """lecturas = [(texto, conf)] de un seguimiento → {'numero', 'votos', 'parte', 'intentos'} o None."""
    votos = defaultdict(float)
    cuenta = defaultdict(int)
    for texto, conf in lecturas:
        if conf >= CONF_MIN and NUMERO.match(texto):
            votos[texto] += conf
            cuenta[texto] += 1
    if not votos:
        return None
    gana = max(votos, key=votos.get)
    parte = votos[gana] / sum(votos.values())
    if cuenta[gana] < VOTOS_MIN or parte < PARTE_MIN:
        return None
    return {'numero': gana, 'votos': cuenta[gana], 'parte': round(parte, 2), 'intentos': len(lecturas)}


def leer(ruta_video, cuadros, roles, lector, log=print):
    """{id: resultado de votar} y, para la hoja de control, {id: [(recorte, texto, conf)]}."""
    import fotos as FO
    elegidos = elegir(cuadros, roles)
    pedidos, recortes = [], defaultdict(list)
    for id_, lista in elegidos.items():
        for frame, caja, t in lista:
            def usar(img, id_=id_, caja=caja, t=t):
                rs = torsos(img, caja)
                if rs:
                    recortes[id_].append((t, [r.copy() for r in rs]))
            pedidos.append((frame, usar))
    if not pedidos:
        return {}, {}
    log(f'Dorsales: intento leer {len(elegidos)} seguimientos ({len(pedidos)} recortes) …')
    FO._recorrer(ruta_video, pedidos)
    planos = [(id_, t, r) for id_, lista in recortes.items() for t, rs in lista for r in rs]
    salida = []
    for k in range(0, len(planos), LOTE):
        salida += lector([r for _, _, r in planos[k:k + LOTE]])
    # de las franjas de un mismo momento vale la lectura más segura
    mejor = {}
    for (id_, t, r), (texto, conf) in zip(planos, salida):
        if (id_, t) not in mejor or conf > mejor[(id_, t)][2]:
            mejor[(id_, t)] = (r, texto, conf, t)
    por_id = defaultdict(list)
    for (id_, _), v in mejor.items():
        por_id[id_].append(v)
    resultados = {}
    for id_, lista in por_id.items():
        v = votar([(texto, conf) for _, texto, conf, _ in lista])
        if v:
            resultados[id_] = v
    return resultados, por_id


def hoja(carpeta, por_id, resultados, roles):
    """dorsales.html: para mirar si en este video los números se pueden leer."""
    filas = []
    for id_ in sorted(por_id, key=lambda x: int(x) if str(x).isdigit() else 0):
        eq = (roles.get(id_) or roles.get(str(id_)) or {}).get('equipo', '?')
        v = resultados.get(id_)
        celdas = []
        for r, texto, conf, t in sorted(por_id[id_], key=lambda x: -x[2])[:12]:
            alto = 72
            img = cv2.resize(r, (max(1, round(r.shape[1] * alto / r.shape[0])), alto), interpolation=cv2.INTER_CUBIC)
            ok, buf = cv2.imencode('.jpg', img, [cv2.IMWRITE_JPEG_QUALITY, 80])
            if not ok:
                continue
            src = 'data:image/jpeg;base64,' + base64.b64encode(buf.tobytes()).decode('ascii')
            vale = conf >= CONF_MIN and NUMERO.match(texto)
            celdas.append(f'<figure class="{"si" if vale else "no"}"><img src="{src}"><figcaption>{html.escape(texto) or "—"} '
                          f'<small>{conf:.2f} · {int(t // 60)}:{int(t % 60):02d}</small></figcaption></figure>')
        titulo = f'#{id_} · equipo {eq} · ' + (f'<b>dorsal {v["numero"]}</b> ({v["votos"]} de {v["intentos"]} intentos)' if v else 'sin número')
        filas.append(f'<section><h2>{titulo}</h2><div class="fila">{"".join(celdas)}</div></section>')
    doc = f"""<!doctype html><meta charset="utf-8"><title>Dorsales</title>
<style>body{{font:14px system-ui;background:#111;color:#eee;margin:24px}}h2{{font-size:15px;font-weight:500}}
.fila{{display:flex;flex-wrap:wrap;gap:8px}}figure{{margin:0;padding:4px;border:2px solid #333;border-radius:6px}}
figure.si{{border-color:#2e9e5b}}figcaption{{font-size:13px;margin-top:2px}}small{{color:#999}}</style>
<h1>Dorsales leídos (experimental)</h1>
<p>Los recortes de cada seguimiento con lo que leyó el lector y su confianza. En verde, los que votan.
Un número se da por leído si sale al menos {VOTOS_MIN} veces y se lleva el {int(PARTE_MIN * 100)} % de los votos.</p>
{''.join(filas) or '<p>No hubo jugadores lo bastante grandes en pantalla para intentarlo.</p>'}"""
    ruta = os.path.join(carpeta, 'dorsales.html')
    with open(ruta, 'w', encoding='utf-8') as fh:
        fh.write(doc)
    return ruta


def agregar(datos, ruta_video, cuadros, roles, carpeta=None, log=print):
    """Pone datos['dorsales'] = {id: {numero, votos, parte, intentos}}. Devuelve cuántos leyó."""
    lector = cargar(log)
    if not lector:
        return 0
    resultados, por_id = leer(ruta_video, cuadros, roles, lector, log)
    if carpeta and por_id:
        hoja(carpeta, por_id, resultados, roles)
    if resultados:
        datos['dorsales'] = {str(k): v for k, v in resultados.items()}
    return len(resultados)
