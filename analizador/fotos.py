"""Imágenes para la Revisión del Visor, sacadas del video al terminar el análisis.

Van adentro de partido.json (JPEG chiquitos en base64), así el Visor las muestra
aunque el partido se vea con el link de YouTube y sin tener el archivo a mano:

  foto de cada seguimiento   recorte vertical centrado en el jugador, con su caja
                             marcada (para saber quién es sin volver a ver el partido)
  clip de cada jugada dudosa unos pocos cuadros alrededor del momento, con los
                             jugadores marcados («da», «recibe», «pierde»…) y la pelota;
                             el Visor los pasa en loop o congelados en el momento clave

El video se lee una sola vez de corrido (salteando con grab, que no decodifica), y
salta sólo cuando el próximo cuadro pedido queda lejos.
"""
import base64

import cv2
import numpy as np

FOTO = (96, 160)            # ancho × alto del recorte de cada jugador
CLIP = (400, 225)           # ancho × alto de cada cuadro de las jugadas
CUADROS_CLIP = 7
CALIDAD_FOTO, CALIDAD_CLIP = 78, 68
COLOR = {'A': (237, 140, 51), 'B': (36, 102, 231), 'otros': (200, 200, 200)}  # BGR, como el Visor
AMARILLO = (0, 230, 255)
SALTO_MAX = 90              # más cuadros que esto hasta el próximo pedido: se salta en vez de leer de corrido


def _jpeg(img, calidad):
    ok, buf = cv2.imencode('.jpg', img, [cv2.IMWRITE_JPEG_QUALITY, calidad])
    return 'data:image/jpeg;base64,' + base64.b64encode(buf.tobytes()).decode('ascii') if ok else None


def _recortar(img, cx, cy, w, h, salida):
    """Recorta un rectángulo de w×h centrado en (cx, cy) (completa con negro si se sale) y lo escala."""
    H, W = img.shape[:2]
    x0, y0 = int(round(cx - w / 2)), int(round(cy - h / 2))
    x1, y1 = x0 + int(round(w)), y0 + int(round(h))
    lienzo = np.zeros((max(1, y1 - y0), max(1, x1 - x0), 3), np.uint8)
    ax0, ay0, ax1, ay1 = max(0, x0), max(0, y0), min(W, x1), min(H, y1)
    if ax1 > ax0 and ay1 > ay0:
        lienzo[ay0 - y0:ay1 - y0, ax0 - x0:ax1 - x0] = img[ay0:ay1, ax0:ax1]
    return cv2.resize(lienzo, salida, interpolation=cv2.INTER_AREA), (x0, y0, w / salida[0])


def foto_jugador(img, caja, equipo):
    x1, y1, x2, y2 = caja
    alto = (y2 - y1) * 1.5
    ancho = alto * FOTO[0] / FOTO[1]
    rec, (ox, oy, esc) = _recortar(img, (x1 + x2) / 2, (y1 + y2) / 2, ancho, alto, FOTO)
    p1 = (int((x1 - ox) / esc), int((y1 - oy) / esc))
    p2 = (int((x2 - ox) / esc), int((y2 - oy) / esc))
    cv2.rectangle(rec, p1, p2, COLOR.get(equipo, COLOR['otros']), 1, cv2.LINE_AA)
    return _jpeg(rec, CALIDAD_FOTO)


def _etiqueta(img, texto, x, y, color):
    (tw, th), _ = cv2.getTextSize(texto, cv2.FONT_HERSHEY_SIMPLEX, 0.42, 1)
    x = int(min(max(0, x), img.shape[1] - tw - 6))
    y = int(max(th + 6, y))
    cv2.rectangle(img, (x, y - th - 6), (x + tw + 6, y), color, -1)
    cv2.putText(img, texto, (x + 3, y - 4), cv2.FONT_HERSHEY_SIMPLEX, 0.42, (0, 0, 0), 1, cv2.LINE_AA)


def cuadro_clip(img, encuadre, marcas, pelota):
    """encuadre = (cx, cy, ancho); marcas = [(caja, equipo, texto)]; pelota = caja o None."""
    cx, cy, w = encuadre
    rec, (ox, oy, esc) = _recortar(img, cx, cy, w, w * CLIP[1] / CLIP[0], CLIP)
    a = lambda x, y: (int((x - ox) / esc), int((y - oy) / esc))  # noqa: E731
    for caja, equipo, texto in marcas:
        col = COLOR.get(equipo, COLOR['otros'])
        p1, p2 = a(caja[0], caja[1]), a(caja[2], caja[3])
        cv2.rectangle(rec, p1, p2, col, 2, cv2.LINE_AA)
        _etiqueta(rec, texto, p1[0], p1[1] - 2, col)
    if pelota:
        c = a((pelota[0] + pelota[2]) / 2, (pelota[1] + pelota[3]) / 2)
        cv2.circle(rec, c, max(7, int((pelota[2] - pelota[0]) / esc)), AMARILLO, 2, cv2.LINE_AA)
    return _jpeg(rec, CALIDAD_CLIP)


# ── qué hace falta de cada cuadro ───────────────────────────────────────────
def _quienes(e):
    """Los jugadores de la jugada y qué hizo cada uno."""
    if e['tipo'] == 'pase':
        return [(e['de'], 'da'), (e['a'], 'recibe')]
    if e['tipo'] == 'recuperacion':
        return [(e['de'], 'pierde'), (e['a'], 'recupera')]
    if e['tipo'] == 'remate':
        return [(e.get('id', e.get('quien')), 'remata')]
    return []


def para_revisar(e):
    return e['tipo'] == 'remate' or e.get('confianza') == 'baja'


def plan_clip(e, cuadros, ts):
    """Los cuadros del clip de una jugada y un encuadre fijo que muestra a todos los de la jugada."""
    quienes = _quienes(e)
    if not quienes:
        return None
    t0 = e['t'] - 0.8
    t1 = (e.get('t_fin', e['t']) + 0.6) if e['tipo'] != 'remate' else e['t'] + 1.2
    i0, i1 = int(np.searchsorted(ts, t0)), int(np.searchsorted(ts, t1, 'right'))
    if i1 <= i0:
        return None
    idx = sorted(set(np.linspace(i0, i1 - 1, min(CUADROS_CLIP, i1 - i0)).round().astype(int).tolist()))
    clave = min(range(len(idx)), key=lambda k: abs(ts[idx[k]] - e['t']))
    ids = {q for q, _ in quienes}
    xs, ys, alto = [], [], []
    for i in range(i0, i1):
        c = cuadros[i]
        for j in c.get('jugadores', []):
            if j['id'] in ids and j.get('caja'):
                x1, y1, x2, y2 = j['caja']
                xs += [x1, x2]
                ys += [y1, y2]
                alto.append(y2 - y1)
        p = c.get('pelota')
        if p and p.get('caja'):
            xs += [p['caja'][0], p['caja'][2]]
            ys += [p['caja'][1], p['caja'][3]]
    if not xs:
        return None
    h_jug = float(np.median(alto)) if alto else 80.0
    margen = h_jug * 0.8
    ancho = max(max(xs) - min(xs) + 2 * margen, (max(ys) - min(ys) + 2 * margen) * CLIP[0] / CLIP[1], h_jug * 7)
    encuadre = ((min(xs) + max(xs)) / 2, (min(ys) + max(ys)) / 2, ancho)
    etiquetas = dict(quienes)
    pasos = []
    for i in idx:
        c = cuadros[i]
        marcas = [(j['caja'], j.get('equipo', 'otros'), etiquetas[j['id']])
                  for j in c.get('jugadores', []) if j['id'] in etiquetas and j.get('caja')]
        p = c.get('pelota')
        pasos.append((c['frame'], round(c['t'], 2), marcas, p['caja'] if p and p.get('caja') else None))
    return {'encuadre': encuadre, 'pasos': pasos, 'clave': clave}


def _recorrer(ruta, pedidos):
    """Lee el video una vez, en orden, y le pasa cada cuadro pedido a sus funciones.
    No guarda los cuadros: en un partido entero serían miles de imágenes en memoria."""
    por_frame = {}
    for f, usar in pedidos:
        por_frame.setdefault(f, []).append(usar)
    cap = cv2.VideoCapture(ruta)
    if not cap.isOpened():
        return 0
    actual, hechos = None, 0
    for f in sorted(por_frame):
        if actual is None or f < actual or f - actual > SALTO_MAX:
            cap.set(cv2.CAP_PROP_POS_FRAMES, f)
            actual = f
        while actual < f:
            if not cap.grab():
                break
            actual += 1
        ok, img = cap.read()
        actual += 1
        if ok:
            for usar in por_frame[f]:
                usar(img)
                hechos += 1
    cap.release()
    return hechos


def agregar(datos, ruta_video, cuadros, log=print):
    """Agrega las fotos a datos['muestras'] y los clips a los eventos para revisar (en el lugar)."""
    por_t = {round(c['t'], 2): c for c in cuadros}
    pedidos = []      # (frame, función que usa la imagen)
    equipo = {str(k): v.get('equipo', 'otros') for k, v in (datos.get('roles') or {}).items()}

    for id_, lista in (datos.get('muestras') or {}).items():
        for m in lista:
            c = por_t.get(round(m['t'], 2))
            if c is None or 'frame' not in c:
                continue
            pedidos.append((c['frame'], lambda img, m=m, eq=equipo.get(id_, 'otros'): m.__setitem__('foto', foto_jugador(img, m['caja'], eq))))

    ts = np.array([c['t'] for c in cuadros])
    for e in datos.get('eventos', []):
        if not para_revisar(e):
            continue
        plan = plan_clip(e, cuadros, ts)
        if not plan:
            continue
        e['clip'] = {'t': [p[1] for p in plan['pasos']], 'clave': plan['clave'], 'cuadros': [None] * len(plan['pasos'])}
        for k, (frame, _, marcas, pelota) in enumerate(plan['pasos']):
            pedidos.append((frame, lambda img, e=e, k=k, marcas=marcas, pelota=pelota, enc=plan['encuadre']:
                            e['clip']['cuadros'].__setitem__(k, cuadro_clip(img, enc, marcas, pelota))))

    if not pedidos:
        return 0, 0
    log(f'Sacando las fotos para la revisión ({len(pedidos)} cuadros) …')
    _recorrer(ruta_video, pedidos)
    for e in datos.get('eventos', []):
        if 'clip' in e and not all(e['clip']['cuadros']):
            del e['clip']
    fotos = sum(1 for lista in (datos.get('muestras') or {}).values() for m in lista if m.get('foto'))
    return fotos, sum(1 for e in datos.get('eventos', []) if 'clip' in e)
