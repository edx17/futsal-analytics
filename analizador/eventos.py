"""Eventos con la pelota: posesión, pases, pérdidas/recuperaciones y candidatos a remate.

Todo esto es una ESTIMACIÓN y se guarda con su confianza. En la prueba de jotadcc
(cancha chica, una cámara) acertaron ~27 de 40 pases y ~13 de 20 cambios de posesión
revisados a mano. Por eso:
- la posesión se informa junto con la cobertura (qué parte del tiempo se pudo asignar);
- un cambio de equipo es "pérdida/recuperación", no "pase errado" (no sabemos si fue un pase);
- los remates son candidatos para revisar, y los goles salen de la toma en vivo, no de acá.
"""
import numpy as np

import reanudaciones as RE
import roles as R

RADIO_CONTROL_M = 1.0     # pelota a menos de esto de los pies = la controla (en futsal se juega muy pegado)
MARGEN_DISPUTA_M = 0.3    # si un rival está casi igual de cerca, es una disputa, no una posesión
CONTROL_MIN_S = 0.15      # hay que tenerla al menos esto para contar como control
UNIR_CONTROL_S = 0.5      # el mismo jugador, con huecos más cortos que esto, es un solo control (conducción)
TRANSICION_MAX_S = 3.0    # más que esto entre dos controles: no se puede decir qué pasó
PASE_MIN_M = 2.0          # un pase mueve la pelota por lo menos esto
ROCE_S = 0.25             # un rival que "la tiene" menos que esto entre dos del mismo equipo, la rozó
REMATE_VEL_MS = 12.0      # ~43 km/h
REMATE_VEL_MAX_MS = 36.0  # ~130 km/h: más rápido es un salto de la pelota (otra cosa detectada)
REMATE_LEJOS_M = 20.0     # desde más lejos (la otra mitad) sólo cuenta si se ve llegar al arco
DESPUES_S = 2.5           # el que la toca después dice si fue remate o pase
CERCA_ARCO_M = 3.0
VUELO_S = 1.5             # hasta cuánto después del toque se busca dónde llegó la pelota
ROLES_CON_PELOTA = ('jugador', 'arquero')


def poseedor(c):
    """(id, equipo, 'control'|'disputa') o None."""
    p = c.get('pelota')
    if not p:
        return None
    cerca = []
    for j in c['jugadores']:
        if j.get('rol', 'jugador') not in ROLES_CON_PELOTA or j['equipo'] not in ('A', 'B'):
            continue
        d = float(np.hypot(j['x'] - p['x'], j['y'] - p['y']))
        if d <= RADIO_CONTROL_M:
            cerca.append((d, j['id'], j['equipo']))
    if not cerca:
        return None
    cerca.sort()
    d0, i0, e0 = cerca[0]
    for d, _, e in cerca[1:]:
        if e != e0 and d - d0 < MARGEN_DISPUTA_M:
            return (i0, e0, 'disputa')
    return (i0, e0, 'control')


def controles(cuadros):
    """Tramos en que un jugador tiene la pelota: [{'id','equipo','ini','fin','x0','y0','x1','y1','observada'}]."""
    out = []
    actual = None
    for c in cuadros:
        p = poseedor(c)
        if p and p[2] == 'control':
            jid, eq, _ = p
            pel = c['pelota']
            if actual and actual['id'] == jid and c['t'] - actual['fin'] <= UNIR_CONTROL_S:
                actual['fin'] = c['t']
                actual['x1'], actual['y1'] = pel['x'], pel['y']
                actual['observada'] += 0 if pel.get('interpolada') else 1
                actual['n'] += 1
            else:
                if actual:
                    out.append(actual)
                actual = {'id': jid, 'equipo': eq, 'ini': c['t'], 'fin': c['t'], 'x0': pel['x'], 'y0': pel['y'],
                          'x1': pel['x'], 'y1': pel['y'], 'observada': 0 if pel.get('interpolada') else 1, 'n': 1}
    if actual:
        out.append(actual)
    return [k for k in out if k['observada'] >= 1 and (k['fin'] - k['ini'] >= CONTROL_MIN_S or k['n'] >= 2)]


def _vista_entre(cuadros, ts, a, b):
    """Qué parte de los cuadros entre a y b tiene la pelota vista de verdad."""
    i, j = np.searchsorted(ts, a, 'right'), np.searchsorted(ts, b, 'left')
    if j <= i:
        return 1.0
    seg = cuadros[i:j]
    return sum(1 for c in seg if c.get('pelota') and not c['pelota'].get('interpolada')) / len(seg)


def sin_roces(ctrl):
    """Saca los "controles" cortísimos de un rival entre dos del mismo equipo: el que marca
    pegado rozó la pelota (o pasó por al lado), pero el equipo siguió con ella."""
    out = []
    for i, k in enumerate(ctrl):
        if 0 < i < len(ctrl) - 1:
            a, b = ctrl[i - 1], ctrl[i + 1]
            if (k['fin'] - k['ini'] < ROCE_S and a['equipo'] == b['equipo'] != k['equipo']
                    and b['ini'] - a['fin'] <= TRANSICION_MAX_S):
                continue
        out.append(k)
    return out


def transiciones(cuadros, ctrl):
    """Entre dos controles seguidos: pase (mismo equipo, otro jugador) o pérdida/recuperación."""
    ctrl = sin_roces(ctrl)
    ts = np.array([c['t'] for c in cuadros])
    out = []
    for a, b in zip(ctrl, ctrl[1:]):
        hueco = b['ini'] - a['fin']
        if hueco > TRANSICION_MAX_S or a['id'] == b['id']:
            continue
        vista = _vista_entre(cuadros, ts, a['fin'], b['ini'])
        conf = 'media' if vista >= 0.6 else 'baja'
        base = {'t': round(a['fin'], 2), 't_fin': round(b['ini'], 2), 'de': a['id'], 'a': b['id'],
                'x0': a['x1'], 'y0': a['y1'], 'x1': b['x0'], 'y1': b['y0'],
                'pelota_vista_pct': round(100 * vista), 'confianza': conf, 'origen': 'ia'}
        if a['equipo'] == b['equipo']:
            largo = float(np.hypot(b['x0'] - a['x1'], b['y0'] - a['y1']))
            if largo < PASE_MIN_M:
                continue   # la pelota casi no se movió: es el mismo jugador con otro número (se cortó el seguimiento)
            out.append({**base, 'tipo': 'pase', 'equipo': a['equipo'], 'largo_m': round(largo, 1)})
        else:
            out.append({**base, 'tipo': 'recuperacion', 'equipo': b['equipo'], 'pierde': a['equipo']})
    return out


def posesion(cuadros, ctrl):
    """Segundos con la pelota de cada equipo. La posesión sigue entre dos controles del
    mismo equipo (el pase en el aire es del que lo dio)."""
    seg = {'A': 0.0, 'B': 0.0}
    for k in ctrl:
        seg[k['equipo']] += k['fin'] - k['ini']
    for a, b in zip(ctrl, ctrl[1:]):
        if a['equipo'] == b['equipo'] and b['ini'] - a['fin'] <= TRANSICION_MAX_S:
            seg[a['equipo']] += b['ini'] - a['fin']
    total = cuadros[-1]['t'] - cuadros[0]['t'] if len(cuadros) > 1 else 0
    asignado = seg['A'] + seg['B']
    return {
        'A_pct': round(100 * seg['A'] / asignado, 1) if asignado else None,
        'B_pct': round(100 * seg['B'] / asignado, 1) if asignado else None,
        'segundos_A': round(seg['A'], 1), 'segundos_B': round(seg['B'], 1),
        'cobertura_pct': round(100 * asignado / total, 1) if total else 0,
    }


def remates(cuadros, ctrl, lados, largo, ancho, roles=None, paradas=(), ventana_s=0.4):
    """Candidatos a remate: la pelota sale rápido, poco después de un control, y su
    trayectoria cruza la línea de fondo del arco rival cerca de los palos.
    No es remate si la recibe un compañero lejos del arco (es un pase, como el saque largo
    del arquero al pivot), ni si sale de la otra mitad y no se la ve llegar al arco."""
    c_arco = ancho / 2
    roles = roles or {}
    ts = np.array([c['t'] for c in cuadros])
    out = []
    ultimo = -1e9
    for n_k, k in enumerate(ctrl):
        if k['fin'] - ultimo < 1.0:
            continue
        # a dónde llega la pelota antes de que la toque otro (aunque en el vuelo no se la vea:
        # un remate fuerte casi nunca se ve entero)
        sig = ctrl[n_k + 1] if n_k + 1 < len(ctrl) else None
        lim = k['fin'] + VUELO_S
        if sig:
            lim = min(lim, sig['ini'])
        i = int(np.searchsorted(ts, k['fin'], 'right'))
        j = int(np.searchsorted(ts, lim, 'right'))
        pts = [(c['t'], c['pelota']['x'], c['pelota']['y']) for c in cuadros[i:j]
               if c.get('pelota') and not c['pelota'].get('interpolada')]
        if not pts:
            continue
        t0, x0, y0 = k['fin'], k['x1'], k['y1']
        # la dirección y la velocidad: del primer punto ya lejos del pie (después la pelota puede
        # rebotar, entrar al arco o desviarse)
        lejos = [q for q in pts if np.hypot(q[1] - x0, q[2] - y0) >= 2.5]
        if not lejos:
            continue
        t1, x1, y1 = lejos[0]
        if t1 - t0 < 0.1:
            continue
        vx, vy = (x1 - x0) / (t1 - t0), (y1 - y0) / (t1 - t0)
        vel = float(np.hypot(vx, vy))
        if vel < REMATE_VEL_MS or vel > REMATE_VEL_MAX_MS or abs(vx) < 1e-6:
            continue
        izq = R.defiende_izquierdo(lados, k['fin'])
        if izq is None:
            continue
        # el arco rival: el que defiende el otro equipo
        arco_x = 0.0 if izq != k['equipo'] else largo
        if (arco_x - x0) * vx <= 0:
            continue  # va para el otro lado
        y_cruce = y0 + vy * (arco_x - x0) / vx
        if abs(y_cruce - c_arco) > 1.5 + 1.5:   # entre palos, con 1,5 m de margen
            continue
        # quién la toca después
        if sig and sig['ini'] - k['fin'] <= DESPUES_S and not RE.cruza_parada(paradas, k['fin'], sig['ini']):
            if sig['equipo'] == k['equipo'] and sig['id'] != k['id'] and abs(sig['x0'] - arco_x) > CERCA_ARCO_M:
                continue  # la recibió un compañero: fue un pase
        dist = abs(arco_x - x0)
        if dist > REMATE_LEJOS_M or roles.get(k['id'], {}).get('rol') == 'arquero':
            # desde lejos sólo si se ve llegar al arco, o lo para el arquero rival, o sale por el fondo
            llega = any(abs(c['pelota']['x'] - arco_x) <= CERCA_ARCO_M for c in cuadros[i:int(np.searchsorted(ts, k['fin'] + 3))]
                        if c.get('pelota') and not c['pelota'].get('interpolada'))
            ataja = sig and sig['equipo'] != k['equipo'] and roles.get(sig['id'], {}).get('rol') == 'arquero' and abs(sig['x0'] - arco_x) <= 6
            if not (llega or ataja):
                continue
        out.append({'tipo': 'remate', 't': round(k['fin'], 2), 'id': k['id'], 'equipo': k['equipo'],
                    'x': round(x0, 2), 'y': round(y0, 2), 'vel_kmh': round(vel * 3.6),
                    'al_arco': abs(y_cruce - c_arco) <= 1.5, 'distancia_m': round(dist, 1),
                    'confianza': 'baja', 'origen': 'ia', 'estado': 'para revisar'})
        ultimo = k['fin']
    return out


def marcar_goles(rem, paradas, lados, largo, ancho):
    """Cada gol (deducido del saque del medio) marca su remate como "probable gol"; si la IA
    no había visto un remate, agrega uno con el último toque del que hizo el gol."""
    for p in paradas:
        if p['tipo'] != 'gol':
            continue
        cerca = [r for r in rem if r['equipo'] == p['equipo'] and p['ini'] - 8 <= r['t'] <= p['ini'] + 1]
        cerca = [r for r in cerca if not r.get('gol_probable')]
        if cerca:
            r = cerca[-1]
        else:
            # la IA no vio el remate: se agrega con el último toque de ese equipo (si lo hay;
            # si no, sin jugador, para completarlo en la Revisión)
            izq = R.defiende_izquierdo(lados, p['t_toque'])
            arco_x = 0.0 if izq != p['equipo'] else largo
            x = p['x_toque'] if p.get('x_toque') is not None else abs(arco_x - 6.0)
            y = p['y_toque'] if p.get('y_toque') is not None else ancho / 2
            r = {'tipo': 'remate', 't': round(p['t_toque'], 2), 'id': p.get('goleador'), 'equipo': p['equipo'],
                 'x': round(x, 2), 'y': round(y, 2), 'vel_kmh': None, 'al_arco': True,
                 'distancia_m': round(abs(arco_x - x), 1), 'confianza': 'baja', 'origen': 'gol sin remate visto',
                 'estado': 'para revisar'}
            rem.append(r)
        r['gol_probable'] = True
        r['gol_por'] = p.get('por', 'saque')   # 'arco' (se la vio adentro), 'saque' (del medio después) o las dos
        r['al_arco'] = True
    rem.sort(key=lambda r: r['t'])
    return rem


def toques_en_area_rival(ctrl, lados, largo, ancho):
    """Controles dentro del área rival (a menos de 6 m de la recta entre palos)."""
    c = ancho / 2
    n = {'A': 0, 'B': 0}
    for k in ctrl:
        izq = R.defiende_izquierdo(lados, k['ini'])
        if izq is None:
            continue
        arco_x = 0.0 if izq != k['equipo'] else largo
        dy = max(0.0, abs(k['y0'] - c) - 1.5)
        if np.hypot(k['x0'] - arco_x, dy) <= 6.0:
            n[k['equipo']] += 1
    return n


def analizar(cuadros, largo, ancho):
    """Todo junto. Devuelve (eventos, resumen)."""
    if not cuadros:
        return [], {}
    roles = {}
    for c in cuadros:
        for j in c['jugadores']:
            roles.setdefault(j['id'], {'rol': j.get('rol', 'jugador')})
    ctrl_todos = controles(cuadros)
    lados = R.lados_por_ventana(cuadros, largo)
    paradas = RE.detectar(cuadros, ctrl_todos, lados, roles, largo, ancho)
    ctrl = RE.recortar_controles(ctrl_todos, paradas)
    trans = [t for t in transiciones(cuadros, ctrl) if not RE.cruza_parada(paradas, t['t'], t['t_fin'])]
    rem = marcar_goles(remates(cuadros, ctrl, lados, largo, ancho, roles, paradas), paradas, lados, largo, ancho)
    saques = RE.como_eventos(paradas)
    toques = {}
    for k in ctrl:
        toques[k['id']] = toques.get(k['id'], 0) + 1
    total = cuadros[-1]['t'] - cuadros[0]['t'] if len(cuadros) > 1 else 0
    parado = sum(p['fin'] - p['ini'] for p in paradas)
    res = {
        'posesion': posesion(cuadros, ctrl),
        'controles': len(ctrl),
        'pases': {e: sum(1 for t in trans if t['tipo'] == 'pase' and t['equipo'] == e) for e in ('A', 'B')},
        'recuperaciones': {e: sum(1 for t in trans if t['tipo'] == 'recuperacion' and t['equipo'] == e) for e in ('A', 'B')},
        'remates_candidatos': {e: sum(1 for r in rem if r['equipo'] == e) for e in ('A', 'B')},
        'goles_probables': {e: sum(1 for p in paradas if p['tipo'] == 'gol' and p['equipo'] == e) for e in ('A', 'B')},
        'saques': {t: sum(1 for p in paradas if p['tipo'] == t) for t in RE.NOMBRES},
        'pelota_parada_s': round(parado, 1),
        'tiempo_efectivo_pct': round(100 * (1 - parado / total), 1) if total else None,
        'toques_en_area_rival': toques_en_area_rival(ctrl, lados, largo, ancho),
        'toques_por_id': toques,
        'paradas': [{k: (round(v, 2) if isinstance(v, float) else v) for k, v in p.items()} for p in paradas],
        'lados': [{'desde': round(a, 1), 'hasta': round(b, 1), 'defiende_izquierdo': l} for a, b, l in lados],
    }
    eventos = sorted(trans + rem + saques, key=lambda e: e['t'])
    return eventos, res


def controles_en_juego(cuadros, res):
    """Los controles sin los de pelota parada (para exportar al Visor)."""
    return RE.recortar_controles(controles(cuadros), (res or {}).get('paradas') or [])
