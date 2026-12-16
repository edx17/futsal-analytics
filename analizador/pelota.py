"""La pelota: de varios candidatos por cuadro al recorrido más probable.

El detector ve "pelotas" que no lo son: el punto penal, una pelota de repuesto al lado
del banco, una cabeza, una luz. Quedarse con el candidato de más confianza de cada
cuadro hace que la pelota salte de un lado a otro. En cambio:

1. Se guardan todos los candidatos de cada cuadro (hasta 6).
2. Se descartan los de tamaño imposible y los que se quedan quietos en el mismo lugar
   mucho tiempo (marcas del piso, pelotas de repuesto).
3. Se elige, mirando todo el tramo, la secuencia de candidatos que suma más confianza
   y que se puede recorrer a una velocidad posible. "La pelota no se ve" es una opción
   válida: corta la secuencia en vez de inventar.
4. Sólo se completan huecos cortos y se marcan como interpolados: nunca cuentan como dato.
"""
import numpy as np

VEL_MAX = 35.0          # m/s: un remate fuerte de futsal ronda los 25-30 m/s
TOLERANCIA_M = 0.6      # error de proyección y de detección
HUECO_MAX_S = 1.0       # hasta cuánto tiempo sin verla se puede seguir la misma secuencia
PENAL_HUECO = 0.3       # costo por segundo sin verla dentro de una secuencia
PENAL_INICIO = 0.35     # costo de arrancar una secuencia nueva (un candidato suelto débil no alcanza)
INTERPOLAR_MAX_S = 0.6  # sólo se completan huecos así de cortos
MARGEN_M = 1.0          # fuera de las líneas, hasta acá todavía puede estar
DIAMETRO_M = 0.2        # pelota de futsal: 62-64 cm de circunferencia


def tamaño_plausible(cal, caja, X, Y, minimo=0.3, maximo=5.0):
    """¿El ancho de la caja se parece al de una pelota de futsal en ese lugar de la cancha?
    Si la pelota va por el aire se proyecta más lejos y se ve más grande de lo esperado:
    por eso el máximo es generoso."""
    p = cal.a_imagen([[X, Y], [X + DIAMETRO_M, Y], [X, Y + DIAMETRO_M]])
    if not np.isfinite(p).all():
        return True
    esperado = (np.linalg.norm(p[1] - p[0]) + np.linalg.norm(p[2] - p[0])) / 2
    if esperado < 1e-6:
        return True
    lado = max(caja[2] - caja[0], caja[3] - caja[1])
    return minimo <= lado / max(esperado, 2.0) <= maximo


def depurar_candidatos(cands, radio=0.3, maximo=6):
    """Junta candidatos casi en el mismo lugar (el cuadro entero y un recorte ven la misma pelota)."""
    out = []
    for c in sorted(cands, key=lambda c: -c['conf']):
        if all(np.hypot(c['x'] - o['x'], c['y'] - o['y']) > radio for o in out):
            out.append(c)
        if len(out) >= maximo:
            break
    return out


def _quietos(cuadros, largo, ancho, celda=0.5, ventana_s=10.0, ocupacion=0.5):
    """Lugares donde aparece una 'pelota' en la mitad de los cuadros durante 20 s o más.
    Devuelve el conjunto de (ventana, celda_x, celda_y) a descartar."""
    if not cuadros:
        return set()
    t0 = cuadros[0]['t']
    nx, ny = int((largo + 2 * MARGEN_M) / celda) + 3, int((ancho + 2 * MARGEN_M) / celda) + 3
    por_ventana = {}
    cuadros_por_ventana = {}
    for c in cuadros:
        w = int((c['t'] - t0) // ventana_s)
        cuadros_por_ventana[w] = cuadros_por_ventana.get(w, 0) + 1
        vistas = set()
        for p in c.get('pelotas') or []:
            cx, cy = int((p['x'] + MARGEN_M) / celda) + 1, int((p['y'] + MARGEN_M) / celda) + 1
            for dx in (-1, 0, 1):
                for dy in (-1, 0, 1):
                    vistas.add((cx + dx, cy + dy))
        occ = por_ventana.setdefault(w, np.zeros((nx + 2, ny + 2), np.int32))
        for cx, cy in vistas:
            if 0 <= cx < nx + 2 and 0 <= cy < ny + 2:
                occ[cx, cy] += 1
    llenas = {w: (occ >= ocupacion * cuadros_por_ventana[w]) for w, occ in por_ventana.items()}
    fuera = set()
    for w, m in llenas.items():
        vecinas = [llenas[v] for v in (w - 1, w + 1) if v in llenas]
        if not vecinas:
            continue
        persistente = m & np.logical_or.reduce(vecinas)
        for cx, cy in zip(*np.nonzero(persistente)):
            fuera.add((w, int(cx), int(cy)))
    return fuera, t0, ventana_s, celda


FIJO_CELDA = 0.5
FIJO_VENTANA_S = 60.0
FIJO_MIN_S = 1.5            # en cada minuto, al menos esto de tiempo en el mismo lugar
FIJO_MINUTOS = 0.6          # ... en al menos esta parte de los minutos del video (y en 3 o más)
FIJO_LIBRE_CENTRO_M = 1.0   # el punto central nunca: ahí está la pelota en cada saque del medio


def puntos_fijos(cuadros, largo, ancho):
    """Celdas donde aparece una "pelota" casi todos los minutos: marcas del piso (el doble penal,
    el punto penal), la mesa de control, una pelota de repuesto. En un partido real eran 1 de
    cada 4 pelotas "vistas". La pelota de verdad no se queda en el mismo lugar minuto tras minuto.
    Usa los candidatos (c['pelotas']) si están, si no la pelota elegida. Devuelve un set de celdas."""
    if len(cuadros) < 2:
        return set()
    dt = float(np.median(np.diff([c['t'] for c in cuadros])))
    t0 = cuadros[0]['t']
    n_vent = int((cuadros[-1]['t'] - t0) // FIJO_VENTANA_S) + 1
    if n_vent < 3:
        return set()
    usar_cands = any(c.get('pelotas') for c in cuadros)
    pres = {}
    for c in cuadros:
        if usar_cands:
            ps = c.get('pelotas') or []
        else:
            ps = [c['pelota']] if c.get('pelota') and not c['pelota'].get('interpolada') else []
        w = int((c['t'] - t0) // FIJO_VENTANA_S)
        vistas = set()
        for p in ps:
            cx, cy = int(np.floor(p['x'] / FIJO_CELDA)), int(np.floor(p['y'] / FIJO_CELDA))
            for dx in (-1, 0, 1):
                for dy in (-1, 0, 1):
                    vistas.add((cx + dx, cy + dy))
        for k in vistas:
            pres.setdefault(k, {}).setdefault(w, 0)
            pres[k][w] += 1
    fijos = set()
    for k, por_vent in pres.items():
        x, y = (k[0] + 0.5) * FIJO_CELDA, (k[1] + 0.5) * FIJO_CELDA
        if np.hypot(x - largo / 2, y - ancho / 2) <= FIJO_LIBRE_CENTRO_M:
            continue
        minutos = sum(1 for n in por_vent.values() if n * dt >= FIJO_MIN_S)
        if minutos >= max(3, FIJO_MINUTOS * n_vent):
            fijos.add(k)
    return fijos


def en_punto_fijo(fijos, x, y):
    return (int(np.floor(x / FIJO_CELDA)), int(np.floor(y / FIJO_CELDA))) in fijos


def limpiar_elegida(cuadros, largo, ancho):
    """Para datos sin candidatos (un datos.json): saca la pelota elegida de los puntos fijos."""
    fijos = puntos_fijos(cuadros, largo, ancho)
    n = 0
    for c in cuadros:
        p = c.get('pelota')
        if p and en_punto_fijo(fijos, p['x'], p['y']):
            c['pelota'] = None
            n += 1
    return n


def recorrido(cuadros, largo, ancho):
    """Elige la pelota de cada cuadro (c['pelota']) a partir de c['pelotas'].
    Devuelve números para el informe."""
    info = {'candidatos': 0, 'descartados_quietos': 0, 'fuera_de_cancha': 0, 'elegidos': 0,
            'interpolados': 0, 'secuencias': 0}
    q = _quietos(cuadros, largo, ancho)
    fuera, t0, vent, celda = q if q else (set(), 0, 10.0, 0.5)
    fijos = puntos_fijos(cuadros, largo, ancho)
    info['puntos_fijos'] = len(fijos)
    info['descartados_puntos_fijos'] = 0

    # 1. candidatos válidos, en orden de tiempo
    cand = []  # (indice_cuadro, t, x, y, conf, dict)
    for i, c in enumerate(cuadros):
        for p in c.get('pelotas') or []:
            info['candidatos'] += 1
            if not (-MARGEN_M <= p['x'] <= largo + MARGEN_M and -MARGEN_M <= p['y'] <= ancho + MARGEN_M):
                info['fuera_de_cancha'] += 1
                continue
            if en_punto_fijo(fijos, p['x'], p['y']):
                info['descartados_puntos_fijos'] += 1
                continue
            w = int((c['t'] - t0) // vent)
            if (w, int((p['x'] + MARGEN_M) / celda) + 1, int((p['y'] + MARGEN_M) / celda) + 1) in fuera:
                info['descartados_quietos'] += 1
                continue
            cand.append((i, c['t'], p['x'], p['y'], p['conf'], p))
    for c in cuadros:
        c['pelota'] = None
    if not cand:
        return info

    n = len(cand)
    fr = np.array([k[0] for k in cand])
    ts = np.array([k[1] for k in cand], np.float64)
    xy = np.array([[k[2], k[3]] for k in cand], np.float64)
    w = np.array([k[4] for k in cand], np.float64)
    dt_cuadro = float(np.median(np.diff([c['t'] for c in cuadros]))) if len(cuadros) > 1 else 0.1

    # 2. programación dinámica: mejor suma de confianza terminando en cada candidato
    mejor = np.full(n, -np.inf)
    previo = np.full(n, -1, np.int64)     # el candidato anterior en la misma secuencia
    nueva = np.zeros(n, bool)             # empieza una secuencia nueva
    antes_de = np.full(n, -1, np.int64)   # si es nueva: el final de la secuencia anterior
    G, G_idx = 0.0, -1                     # el mejor final de todo lo que ya pasó
    inicio_vent = 0
    i = 0
    while i < n:
        j_fin = i
        while j_fin < n and fr[j_fin] == fr[i]:
            j_fin += 1
        while ts[inicio_vent] < ts[i] - HUECO_MAX_S - 1e-9:
            inicio_vent += 1
        prev = np.arange(inicio_vent, i)
        for k in range(i, j_fin):
            val, p, es_nueva = G - PENAL_INICIO, -1, True
            if len(prev):
                dt = ts[k] - ts[prev]
                d = np.linalg.norm(xy[prev] - xy[k], axis=1)
                ok = d <= VEL_MAX * dt + TOLERANCIA_M
                if ok.any():
                    cands = prev[ok]
                    v = mejor[cands] - PENAL_HUECO * np.maximum(0.0, dt[ok] - dt_cuadro)
                    b = int(np.argmax(v))
                    if v[b] > val:
                        val, p, es_nueva = float(v[b]), int(cands[b]), False
            mejor[k] = w[k] + val
            previo[k] = p
            nueva[k] = es_nueva
            antes_de[k] = G_idx if es_nueva else -1
        # recién ahora estos candidatos pueden ser "el final de una secuencia anterior"
        b = i + int(np.argmax(mejor[i:j_fin]))
        if mejor[b] > G:
            G, G_idx = float(mejor[b]), b
        i = j_fin

    # 3. reconstruir el camino
    camino, seg = [], []
    k = G_idx
    s = 0
    while k >= 0:
        camino.append(k)
        seg.append(s)
        if nueva[k]:
            s += 1
            k = antes_de[k]
        else:
            k = previo[k]
    camino.reverse()
    seg = [s - 1 - x for x in reversed(seg)]
    info['secuencias'] = (max(seg) + 1) if seg else 0
    for k, sg in zip(camino, seg):
        p = cand[k][5]
        cuadros[fr[k]]['pelota'] = {'x': round(float(xy[k, 0]), 2), 'y': round(float(xy[k, 1]), 2),
                                    'conf': round(float(w[k]), 2), 'caja': p.get('caja'), 'secuencia': int(sg)}
        info['elegidos'] += 1

    # 4. completar huecos cortos dentro de la misma secuencia
    for (a, sa), (b, sb) in zip(zip(camino, seg), list(zip(camino, seg))[1:]):
        if sa != sb or fr[b] - fr[a] < 2 or ts[b] - ts[a] > INTERPOLAR_MAX_S:
            continue
        for f in range(fr[a] + 1, fr[b]):
            r = (cuadros[f]['t'] - ts[a]) / (ts[b] - ts[a])
            cuadros[f]['pelota'] = {'x': round(float(xy[a, 0] + r * (xy[b, 0] - xy[a, 0])), 2),
                                    'y': round(float(xy[a, 1] + r * (xy[b, 1] - xy[a, 1])), 2),
                                    'conf': 0, 'caja': None, 'interpolada': True, 'secuencia': int(sa)}
            info['interpolados'] += 1
    return info
