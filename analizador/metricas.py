"""Métricas físicas por seguimiento, con las zonas de intensidad que se usan en futsal.

Zonas (km/h), las habituales en los estudios de futsal:
  caminar < 6 · trote 6-12 · media 12-18 · alta 18-25 · sprint > 25
Un "esfuerzo de alta intensidad" es pasar los 18 km/h durante al menos 1 s; un sprint,
pasar los 25 km/h durante al menos 1 s. Para no contar dos veces un mismo esfuerzo que
oscila alrededor del umbral, se sale recién 2 km/h por debajo (histéresis).

Las distancias se suman sólo entre muestras seguidas y válidas: nunca a través de un
hueco del seguimiento ni de un salto imposible.

Cajas cortadas: cuando al jugador le tapan las piernas (el arco, la red, otro jugador) la caja
termina más arriba y el "pie" se proyecta metros más lejos. Al arquero le pasa todo el tiempo,
y cada vez suma distancia que no corrió. Como la parte de arriba de la caja (la cabeza) no se
corta, se compara el alto de cada caja con el alto normal de una persona cuya cabeza está a esa
altura de la imagen (lo que se ve en todo el partido). Las muy bajas no se usan para medir.

La velocidad máxima es la mayor sostenida durante 1 s (como la miden los GPS de los equipos):
un pico de un cuadro es ruido, no una carrera.
"""
import numpy as np

VEL_MAX_REAL = 9.0       # m/s (32 km/h): más que esto es un salto del seguimiento, no una carrera
HUECO_MAX_S = 0.5        # más que esto sin ver al jugador corta la serie (no se suaviza ni se suma a través)
SUAVIZADO_S = 0.6
ZONAS_KMH = [('caminar', 0, 6), ('trote', 6, 12), ('media', 12, 18), ('alta', 18, 25), ('sprint', 25, 1e9)]
UMBRAL_ALTA_KMH, UMBRAL_SPRINT_KMH = 18.0, 25.0
HISTERESIS_KMH = 2.0
ESFUERZO_MIN_S = 1.0
VEL_MAX_VENTANA_S = 1.0
CORTADA_REL = 0.72       # una caja más baja que esto (respecto de lo normal a esa altura) está cortada


def cajas_cortadas(cuadros, bandas=24):
    """Marca p['cortada'] en las detecciones de personas con las piernas tapadas.
    Devuelve cuántas marcó."""
    tops, altos = [], []
    for c in cuadros:
        for p in c['personas']:
            x1, y1, x2, y2 = p['caja']
            tops.append(y1)
            altos.append(y2 - y1)
    if len(tops) < 200:
        return 0
    tops, altos = np.array(tops, float), np.array(altos, float)
    bordes = np.quantile(tops, np.linspace(0, 1, bandas + 1))
    centros, normal = [], []
    for a, b in zip(bordes, bordes[1:]):
        m = (tops >= a) & (tops <= b)
        if m.sum() >= 20:
            centros.append(float(np.median(tops[m])))
            normal.append(float(np.percentile(altos[m], 70)))   # parados: los agachados y cortados son menos
    if len(centros) < 3:
        return 0
    n = 0
    for c in cuadros:
        for p in c['personas']:
            x1, y1, x2, y2 = p['caja']
            esperado = np.interp(y1, centros, normal)
            if esperado > 0 and (y2 - y1) < CORTADA_REL * esperado:
                p['cortada'] = True
                n += 1
    return n


def suavizar(v, n):
    if len(v) < n or n < 2:
        return v
    if n % 2 == 0:
        n += 1  # ventana centrada: no corre la posición medio cuadro
    k = np.ones(n) / n
    pad = np.pad(v, (n // 2, n // 2), mode='edge')
    return np.convolve(pad, k, mode='valid')


def contar_esfuerzos(t, vel_kmh, validos, umbral, minimo_s=ESFUERZO_MIN_S, histeresis=HISTERESIS_KMH):
    """Cuántas veces se supera `umbral` durante al menos `minimo_s` (con histéresis)."""
    n, adentro, desde = 0, False, 0.0
    for k in range(len(vel_kmh)):
        v = vel_kmh[k] if validos[k] else -1
        if not adentro and v >= umbral:
            adentro, desde = True, t[k]
        elif adentro and v < umbral - histeresis:
            adentro = False
            if t[k] - desde >= minimo_s:
                n += 1
    if adentro and t[-1] - desde >= minimo_s:
        n += 1
    return n


def _tramos(t):
    """Índices donde empieza cada tramo continuo (sin huecos de más de HUECO_MAX_S)."""
    cortes = np.flatnonzero(np.diff(t) > HUECO_MAX_S) + 1
    return np.split(np.arange(len(t)), cortes)


def metricas(cuadros, info_ids, fps_real):
    """Una fila por seguimiento. info_ids: {id: {'equipo':..., 'rol':...}}."""
    series = {}
    for c in cuadros:
        for j in c['jugadores']:
            if not j.get('cortada'):
                series.setdefault(j['id'], []).append((c['t'], j['x'], j['y']))
    n_suave = max(2, int(round(fps_real * SUAVIZADO_S)))
    filas = []
    for tid, s in series.items():
        s = np.array(s)
        if len(s) < 2:
            continue
        info = info_ids.get(tid, {})
        dist_zona = {z: 0.0 for z, _, _ in ZONAS_KMH}
        v_todas, alta, sprints, segundos_vistos, v_max_sost = [], 0, 0, 0.0, 0.0
        x_todos, y_todos = [], []
        for idx in _tramos(s[:, 0]):
            if len(idx) < 2:
                continue
            t = s[idx, 0]
            x, y = suavizar(s[idx, 1], n_suave), suavizar(s[idx, 2], n_suave)
            x_todos.append(x)
            y_todos.append(y)
            segundos_vistos += float(t[-1] - t[0])
            dt = np.diff(t)
            paso = np.hypot(np.diff(x), np.diff(y))
            vel = np.where(dt > 0, paso / np.maximum(dt, 1e-6), 0)
            validos = vel <= VEL_MAX_REAL
            kmh = vel * 3.6
            for z, a, b in ZONAS_KMH:
                m = validos & (kmh >= a) & (kmh < b)
                dist_zona[z] += float(paso[m].sum())
            v_todas.append(vel[validos])
            # la mayor velocidad sostenida durante VEL_MAX_VENTANA_S
            if t[-1] - t[0] >= VEL_MAX_VENTANA_S:
                dist_acum = np.concatenate(([0.0], np.cumsum(np.where(validos, paso, 0.0))))
                fin = np.searchsorted(t, t + VEL_MAX_VENTANA_S)
                ok = fin < len(t)
                if ok.any():
                    i = np.flatnonzero(ok)
                    v_sost = (dist_acum[fin[i]] - dist_acum[i]) / (t[fin[i]] - t[i])
                    v_max_sost = max(v_max_sost, float(v_sost.max()))
            alta += contar_esfuerzos(t[1:], kmh, validos, UMBRAL_ALTA_KMH)
            sprints += contar_esfuerzos(t[1:], kmh, validos, UMBRAL_SPRINT_KMH)
        if segundos_vistos <= 0:
            continue
        v_ok = np.concatenate(v_todas) if v_todas else np.zeros(0)
        dist = sum(dist_zona.values())
        fila = {
            'id': tid, 'equipo': info.get('equipo', 'otros'), 'rol': info.get('rol', 'jugador'),
            'segundos': round(segundos_vistos, 1),
            'distancia_m': round(dist, 1), 'm_por_min': round(dist / segundos_vistos * 60, 1),
            'vel_max_kmh': round(v_max_sost * 3.6, 1),
            'vel_media_kmh': round(float(v_ok.mean()) * 3.6, 1) if len(v_ok) else 0,
            'esfuerzos_alta': alta, 'sprints': sprints,
            'x_media': round(float(np.concatenate(x_todos).mean()), 1),
            'y_media': round(float(np.concatenate(y_todos).mean()), 1),
        }
        for z in dist_zona:
            fila[f'm_{z}'] = round(dist_zona[z], 1)
        filas.append(fila)
    filas.sort(key=lambda r: (r['equipo'], r['rol'] != 'jugador', -r['segundos']))
    return filas
