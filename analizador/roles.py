"""Quién es quién en futsal: jugadores de campo, arqueros y árbitros.

Los arqueros visten de otro color, así que el agrupamiento por camiseta los manda al
grupo "otros", junto con los árbitros. En futsal se distinguen por dónde están:
- los árbitros caminan por las bandas (casi siempre sobre la línea o afuera);
- el arquero pasa casi todo el tiempo cerca de su arco.
El arquero es del equipo que defiende ese arco en ese momento (los equipos cambian de
lado en el entretiempo), y eso se deduce de dónde están sus jugadores de campo.

Nada de esto vale para el arquero-jugador (5 contra 4) con camiseta de arquero en
campo contrario: queda como "otros" y se resuelve en la revisión.
"""
import numpy as np

BANDA_ARBITRO_M = 1.5    # a esta distancia de la banda (o afuera) se mueven los árbitros
ZONA_ARQUERO_M = 9.0     # el arquero suele estar a menos de esto de su línea de fondo
VENTANA_LADO_S = 60.0


def lado_de_cada_equipo(cuadros, desde, hasta, largo):
    """¿Qué equipo defiende el arco IZQUIERDO entre desde y hasta? 'A', 'B' o None.
    Se mira el promedio de X de los jugadores de campo: en promedio cada equipo está
    más cerca de su propio arco."""
    xs = {'A': [], 'B': []}
    for c in cuadros:
        if desde <= c['t'] <= hasta:
            for j in c['jugadores']:
                if j['equipo'] in xs and j.get('rol', 'jugador') == 'jugador':
                    xs[j['equipo']].append(j['x'])
    if len(xs['A']) < 20 or len(xs['B']) < 20:
        return None
    a, b = float(np.mean(xs['A'])), float(np.mean(xs['B']))
    if abs(a - b) < 0.05 * largo:
        return None
    return 'A' if a < b else 'B'


def asignar_roles(cuadros, equipos, largo, ancho, de_equipo=None):
    """Pone 'rol' a cada jugador de cada cuadro y corrige 'equipo' de los arqueros.
    de_equipo: {id: 'A'|'B'} para los seguimientos "otros" en los que igual se vio bastante una
    camiseta de equipo (un jugador con el color mal leído en parte del tramo).
    Devuelve {id: {'rol':..., 'equipo':...}}."""
    de_equipo = de_equipo or {}
    pos = {}
    for c in cuadros:
        for j in c['jugadores']:
            pos.setdefault(j['id'], []).append((c['t'], j['x'], j['y']))
    out = {}
    for k, s in pos.items():
        eq = equipos.get(k, 'otros')
        if eq != 'otros':
            out[k] = {'rol': 'jugador', 'equipo': eq}
            continue
        s = np.array(s)
        x, y = np.median(s[:, 1]), np.median(s[:, 2])
        cerca_banda = (np.minimum(s[:, 2], ancho - s[:, 2]) < BANDA_ARBITRO_M).mean()
        cerca_fondo = min(x, largo - x)
        if cerca_banda > 0.5 or min(y, ancho - y) < BANDA_ARBITRO_M:
            out[k] = {'rol': 'arbitro', 'equipo': 'otros'}
        elif cerca_fondo < ZONA_ARQUERO_M:
            out[k] = {'rol': 'arquero', 'equipo': 'otros', 'arco': 'izquierdo' if x < largo / 2 else 'derecho',
                      'desde': float(s[0, 0]), 'hasta': float(s[-1, 0])}
        else:
            out[k] = {'rol': 'otro', 'equipo': 'otros'}
    # un solo arquero por arco a la vez: el que más se vio se queda con el puesto; los otros
    # "arqueros" de ese arco que estaban al mismo tiempo son jugadores con el color mal leído
    # (o alguien detrás del arco)
    for arco in ('izquierdo', 'derecho'):
        cands = sorted((k for k, r in out.items() if r['rol'] == 'arquero' and r['arco'] == arco),
                       key=lambda k: -len(pos[k]))
        aceptados = []
        for k in cands:
            r = out[k]
            d0, d1 = r['desde'] - 0.05, r['hasta'] + 0.05  # un tramo de un solo cuadro también dura algo
            pisa = sum(max(0.0, min(d1, out[a]['hasta']) - max(d0, out[a]['desde'])) for a in aceptados)
            if k in de_equipo or pisa > 0.2 * (d1 - d0):
                out[k] = {'rol': 'jugador', 'equipo': de_equipo[k]} if k in de_equipo else {'rol': 'otro', 'equipo': 'otros'}
            else:
                aceptados.append(k)
    for k, r in out.items():
        if r['rol'] == 'otro' and k in de_equipo:
            out[k] = {'rol': 'jugador', 'equipo': de_equipo[k]}
    otros_con_color_de_equipo(cuadros, out, pos, largo, ancho)
    # los arqueros: de qué equipo son
    for c in cuadros:
        for j in c['jugadores']:
            j['rol'] = out[j['id']]['rol']
    for k, r in out.items():
        if r['rol'] != 'arquero':
            continue
        medio = (r['desde'] + r['hasta']) / 2
        izq = lado_de_cada_equipo(cuadros, min(r['desde'], medio - VENTANA_LADO_S / 2),
                                  max(r['hasta'], medio + VENTANA_LADO_S / 2), largo)
        if izq is None:
            continue
        otro = 'B' if izq == 'A' else 'A'
        r['equipo'] = izq if r['arco'] == 'izquierdo' else otro
    for c in cuadros:
        for j in c['jugadores']:
            j['equipo'] = out[j['id']]['equipo']
    return out


ESCALA_COLOR = np.array([0.5, 1, 1])
COLOR_MISMO_EQUIPO = 26.0   # distancia de color (con el brillo a la mitad) hasta la que es el mismo equipo


def otros_con_color_de_equipo(cuadros, out, pos, largo, ancho):
    """Un "otro" que juega en el medio de la cancha con un color parecido al de un equipo es de
    ese equipo (la camiseta con otra luz). Se compara su color típico con el de cada equipo."""
    colores = {}
    for c in cuadros:
        for j in c['jugadores']:
            if j.get('color') is not None:
                colores.setdefault(j['id'], []).append(j['color'])
    tipico = {k: np.median(np.array(v, float), axis=0) * ESCALA_COLOR for k, v in colores.items() if len(v) >= 3}
    por_eq = {}
    for k, r in out.items():
        if r['rol'] == 'jugador' and r['equipo'] in ('A', 'B') and k in tipico:
            por_eq.setdefault(r['equipo'], []).append((len(pos[k]), tipico[k]))
    if len(por_eq) < 2:
        return 0
    centro = {e: np.average(np.array([v for _, v in l]), axis=0, weights=[n for n, _ in l]) for e, l in por_eq.items()}
    n = 0
    for k, r in out.items():
        if r['rol'] != 'otro' or k not in tipico:
            continue
        s = np.array(pos[k])
        dentro = ((s[:, 1] > 6) & (s[:, 1] < largo - 6) & (s[:, 2] > 1.5) & (s[:, 2] < ancho - 1.5)).mean()
        if dentro < 0.5:
            continue
        d = sorted((float(np.linalg.norm(tipico[k] - c)), e) for e, c in centro.items())
        if d[0][0] < COLOR_MISMO_EQUIPO and d[1][0] > 1.5 * d[0][0]:
            out[k] = {'rol': 'jugador', 'equipo': d[0][1]}
            n += 1
    return n


def lados_por_ventana(cuadros, largo, ventana=VENTANA_LADO_S):
    """Para cada ventana de tiempo, qué equipo defiende el arco izquierdo (cambia en el entretiempo)."""
    if not cuadros:
        return []
    t0, t1 = cuadros[0]['t'], cuadros[-1]['t']
    out = []
    t = t0
    while t <= t1:
        out.append((t, t + ventana, lado_de_cada_equipo(cuadros, t, t + ventana, largo)))
        t += ventana
    # ventanas sin dato: heredan la vecina más cercana
    for i, (a, b, l) in enumerate(out):
        if l is None:
            for d in range(1, len(out)):
                for k in (i - d, i + d):
                    if 0 <= k < len(out) and out[k][2] is not None:
                        out[i] = (a, b, out[k][2])
                        break
                if out[i][2] is not None:
                    break
    return out


def defiende_izquierdo(lados, t):
    for a, b, l in lados:
        if a <= t < b:
            return l
    return lados[-1][2] if lados else None
