"""Pelota parada: saques del medio, laterales, corners y saques de arco.

Mientras la pelota está afuera (o en la red) el partido está parado: no hay posesión, ni
pases, ni recuperaciones. Si no se tiene en cuenta, el que va a buscar la pelota "la
controla", y el lateral del rival cuenta como una recuperación.

Cómo se reconoce cada cosa:

- **Saque del medio**: los dos equipos, cada uno en su mitad; alguien parado en el punto
  central sin rivales a menos de 3 m (la regla); la pelota en el medio o sin verse. Dura
  por lo menos 1,5 s. No depende de ver la pelota.
  - El primero del video es el **inicio** (si el video empieza ahí).
  - Si los equipos cambiaron de lado, es el **segundo tiempo**.
  - Si no, **hubo un gol**: del equipo que NO saca. El goleador es el último de ese equipo
    que tuvo la pelota antes; su remate queda como "probable gol" para confirmar.
- **Lateral / corner**: la pelota quieta sobre la banda (o en una esquina) por lo menos 1 s,
  después de haberse ido afuera o de no verse un rato (así una pisada cerca de la línea no
  cuenta).
- **Saque de arco**: la pelota se fue por el fondo (afuera de los palos) y la toma el arquero
  en su área sin que nadie más la toque.

Todo queda "para revisar": la IA propone, la Revisión confirma.
"""
import numpy as np

import roles as R

ROLES = ('jugador', 'arquero')
MEDIO_RADIO_M = 1.5        # alguien a menos de esto del punto central
MEDIO_LIBRE_M = 2.5        # sin rivales a menos de esto (la regla dice 3 m)
MEDIO_MIN_S = 1.5
MEDIO_TOLERA_FUERA = 1     # cuántos jugadores (en total) pueden aparecer del lado equivocado
INICIO_S = 10.0            # un saque del medio en los primeros segundos del video es el inicio
QUIETA_M = 0.5             # la pelota "quieta": todas sus posiciones a menos de esto de la mediana
QUIETA_MIN_S = 1.0
BANDA_M = 0.8              # sobre la banda
ESQUINA_M = 1.5
ANTES_S = 6.0              # cuánto antes tiene que haberse ido afuera (o dejado de ver)
SIN_VER_MIN_S = 0.8
ARCO_TOMA_S = 10.0         # el arquero la toma a lo sumo esto después de irse por el fondo
AREA_M = 6.0
GOL_BUSCA_S = 90.0         # el gol fue a lo sumo esto antes del saque del medio
MAX_PARADA_S = 60.0
SACA_S = 0.6               # el toque del que saca puede terminar hasta esto antes del fin de la parada


def _vista(c):
    p = c.get('pelota')
    return p if p and not p.get('interpolada') else None


def _gente(c):
    return [j for j in c['jugadores'] if j.get('rol', 'jugador') in ROLES and j['equipo'] in ('A', 'B')]


def _en_su_mitad(j, izq, largo):
    medio = largo / 2
    return j['x'] <= medio + 0.5 if j['equipo'] == izq else j['x'] >= medio - 0.5


def saques_del_medio(cuadros, lados, largo, ancho):
    """[{'ini','fin','equipo'}]: tramos con la formación de un saque del medio."""
    cx, cy = largo / 2, ancho / 2
    marcas = []
    for c in cuadros:
        izq = R.defiende_izquierdo(lados, c['t'])
        if izq is None:
            marcas.append(None)
            continue
        gente = _gente(c)
        n = {e: sum(1 for j in gente if j['equipo'] == e) for e in ('A', 'B')}
        if min(n.values()) < 3:
            marcas.append(None)
            continue
        fuera = sum(1 for j in gente if not _en_su_mitad(j, izq, largo))
        en_medio = [j for j in gente if np.hypot(j['x'] - cx, j['y'] - cy) <= MEDIO_RADIO_M]
        if fuera > MEDIO_TOLERA_FUERA or not en_medio:
            marcas.append(None)
            continue
        saca = min(en_medio, key=lambda j: np.hypot(j['x'] - cx, j['y'] - cy))
        rival_cerca = any(j['equipo'] != saca['equipo'] and np.hypot(j['x'] - cx, j['y'] - cy) < MEDIO_LIBRE_M
                          for j in gente)
        cands = [p for p in (c.get('pelotas') or [])] + ([c['pelota']] if c.get('pelota') else [])
        pelota_ok = not cands or any(np.hypot(p['x'] - cx, p['y'] - cy) <= 1.2 for p in cands) or not _vista(c)
        marcas.append(saca['equipo'] if (not rival_cerca and pelota_ok) else None)
    out, actual = [], None
    for c, m in zip(cuadros, marcas):
        t = c['t']
        if m:
            if actual and t - actual['fin'] <= 0.5:
                actual['fin'] = t
                actual['votos'].append(m)
            else:
                if actual:
                    out.append(actual)
                actual = {'ini': t, 'fin': t, 'votos': [m]}
    if actual:
        out.append(actual)
    res = []
    for s in out:
        if s['fin'] - s['ini'] < MEDIO_MIN_S:
            continue
        ult = s['votos'][-max(1, len(s['votos']) // 3):]     # quién saca: el del final
        fin = s['fin']
        # el saque es cuando la pelota sale del centro (los jugadores siguen en su mitad un rato)
        en_centro = False
        for c in cuadros:
            if c['t'] < s['ini']:
                continue
            if c['t'] > s['fin'] + 1:
                break
            p = _vista(c)
            if not p:
                continue
            d = np.hypot(p['x'] - cx, p['y'] - cy)
            if d <= 1.0:
                en_centro = True
            elif en_centro and d > 1.5:
                fin = c['t'] - 0.1
                break
        res.append({'ini': s['ini'], 'fin': fin, 'equipo': max(set(ult), key=ult.count)})
    return res


def _tramos_quieta(cuadros):
    """Tramos con la pelota quieta: [(i0, i1, x, y)] (índices de cuadro)."""
    obs = [(i, c['t'], p['x'], p['y']) for i, c in enumerate(cuadros) for p in [_vista(c)] if p]
    out = []
    a = 0
    while a < len(obs):
        b = a
        # crecer mientras todo quede cerca y sin huecos largos
        while b + 1 < len(obs) and obs[b + 1][1] - obs[b][1] <= 0.5:
            xs = np.array([o[2] for o in obs[a:b + 2]])
            ys = np.array([o[3] for o in obs[a:b + 2]])
            if np.max(np.hypot(xs - np.median(xs), ys - np.median(ys))) > QUIETA_M:
                break
            b += 1
        if obs[b][1] - obs[a][1] >= QUIETA_MIN_S:
            xs = [o[2] for o in obs[a:b + 1]]
            ys = [o[3] for o in obs[a:b + 1]]
            out.append((obs[a][0], obs[b][0], float(np.median(xs)), float(np.median(ys))))
            a = b + 1
        else:
            a += 1
    return out


def _se_fue_antes(cuadros, i0, largo, ancho, lugar=None):
    """¿Antes del cuadro i0 la pelota se fue afuera o dejó de verse un rato?"""
    t0 = cuadros[i0]['t']
    sin_ver_desde = None
    for k in range(i0 - 1, -1, -1):
        c = cuadros[k]
        if t0 - c['t'] > ANTES_S:
            break
        p = _vista(c)
        if p is None:
            if sin_ver_desde is None:
                sin_ver_desde = c['t']
            if sin_ver_desde - c['t'] >= SIN_VER_MIN_S:
                return True
            continue
        sin_ver_desde = None
        if p['x'] < -0.1 or p['x'] > largo + 0.1 or p['y'] < -0.1 or p['y'] > ancho + 0.1:
            return True
    return False


def _ultimo_en_juego(cuadros, i0, largo, ancho, lugar):
    """El último momento antes de i0 con la pelota vista en la cancha y lejos de donde se saca."""
    t0 = cuadros[i0]['t']
    for k in range(i0 - 1, -1, -1):
        c = cuadros[k]
        if t0 - c['t'] > MAX_PARADA_S / 3:
            return c['t']
        p = _vista(c)
        if p is None:
            continue
        if p['x'] < -0.1 or p['x'] > largo + 0.1 or p['y'] < -0.1 or p['y'] > ancho + 0.1:
            continue
        if lugar is not None and np.hypot(p['x'] - lugar[0], p['y'] - lugar[1]) <= 1.5:
            continue
        return c['t']
    return cuadros[0]['t']


def _quien_saca(cuadros, i1, lugar, ctrl):
    """El equipo del primero que la toca después (o del más cercano a la pelota)."""
    t1 = cuadros[i1]['t']
    for k in ctrl:
        if k['ini'] >= t1 - 0.3 and k['ini'] <= t1 + 3:
            return k['equipo'], k['id']
    gente = _gente(cuadros[i1])
    if not gente:
        return None, None
    j = min(gente, key=lambda j: np.hypot(j['x'] - lugar[0], j['y'] - lugar[1]))
    return j['equipo'], j['id']


def laterales_y_corners(cuadros, ctrl, largo, ancho):
    out = []
    esquinas = [(0, 0), (largo, 0), (0, ancho), (largo, ancho)]
    for i0, i1, x, y in _tramos_quieta(cuadros):
        if min(np.hypot(x - ex, y - ey) for ex, ey in esquinas) <= ESQUINA_M:
            tipo = 'corner'
        elif min(y, ancho - y) <= BANDA_M and 1.0 <= x <= largo - 1.0:
            tipo = 'lateral'
        else:
            continue
        if not _se_fue_antes(cuadros, i0, largo, ancho):
            continue
        eq, quien = _quien_saca(cuadros, i1, (x, y), ctrl)
        out.append({'tipo': tipo, 'ini': _ultimo_en_juego(cuadros, i0, largo, ancho, (x, y)),
                    'fin': cuadros[i1]['t'], 'equipo': eq, 'id': quien, 'x': round(x, 2), 'y': round(y, 2)})
    return out


def saques_de_arco(cuadros, ctrl, roles, largo, ancho):
    """La pelota se va por el fondo (afuera de los palos) y la toma el arquero en su área."""
    c_arco = ancho / 2
    out = []
    ts = [c['t'] for c in cuadros]
    usado = -1e9
    for i, c in enumerate(cuadros):
        p = _vista(c)
        if not p or c['t'] < usado:
            continue
        fondo = 0.0 if p['x'] < -0.1 else largo if p['x'] > largo + 0.1 else None
        if fondo is None or abs(p['y'] - c_arco) <= 1.6:
            continue
        # el próximo control: tiene que ser del arquero de ese arco, en su área
        sig = next((k for k in ctrl if k['ini'] > c['t']), None)
        if not sig or sig['ini'] - c['t'] > ARCO_TOMA_S or roles.get(sig['id'], {}).get('rol') != 'arquero':
            continue
        if np.hypot(sig['x0'] - fondo, max(0.0, abs(sig['y0'] - c_arco) - 1.5)) > AREA_M:
            continue
        i0 = int(np.searchsorted(ts, c['t']))
        out.append({'tipo': 'arco', 'ini': _ultimo_en_juego(cuadros, i0, largo, ancho, None), 'fin': sig['fin'],
                    'equipo': sig['equipo'], 'id': sig['id'], 'x': round(sig['x1'], 2), 'y': round(sig['y1'], 2)})
        usado = sig['fin']
    return out


def _cambio_de_lado(lados, t_antes, t_despues):
    a, b = R.defiende_izquierdo(lados, t_antes), R.defiende_izquierdo(lados, t_despues)
    return a is not None and b is not None and a != b


def detectar(cuadros, ctrl, lados, roles, largo, ancho):
    """Las paradas del partido: [{'tipo','ini','fin','equipo',...}], ordenadas.
    tipo: 'inicio' | 'segundo_tiempo' | 'gol' | 'lateral' | 'corner' | 'arco'.
    En 'gol', 'equipo' es el que hizo el gol y 'goleador' el último de ese equipo que la tuvo."""
    if not cuadros:
        return []
    t_ini = cuadros[0]['t']
    paradas = []
    for s in saques_del_medio(cuadros, lados, largo, ancho):
        saca = s['equipo']
        base = {'fin': s['fin'], 'equipo_saca': saca, 'x': round(largo / 2, 2), 'y': round(ancho / 2, 2)}
        if s['ini'] - t_ini <= INICIO_S:
            paradas.append({**base, 'tipo': 'inicio', 'ini': t_ini, 'equipo': saca})
            continue
        if _cambio_de_lado(lados, s['ini'] - 30, s['fin'] + 30):
            paradas.append({**base, 'tipo': 'segundo_tiempo', 'ini': s['ini'], 'equipo': saca})
            continue
        hace = 'B' if saca == 'A' else 'A'
        previos = [k for k in ctrl if k['equipo'] == hace and s['ini'] - GOL_BUSCA_S <= k['fin'] < s['ini']]
        ult = previos[-1] if previos else None
        t_gol = ult['fin'] + 0.5 if ult else s['ini'] - 15
        paradas.append({**base, 'tipo': 'gol', 'ini': t_gol, 'equipo': hace,
                        'goleador': ult['id'] if ult else None, 't_toque': ult['fin'] if ult else None,
                        'x_toque': ult['x1'] if ult else None, 'y_toque': ult['y1'] if ult else None})
    paradas += laterales_y_corners(cuadros, ctrl, largo, ancho)
    paradas += saques_de_arco(cuadros, ctrl, roles, largo, ancho)
    paradas.sort(key=lambda p: p['ini'])
    # dos paradas que se pisan son la misma (p. ej. un corner que también parece lateral)
    out = []
    for p in paradas:
        if out and p['ini'] < out[-1]['fin'] - 0.2:
            prio = ('gol', 'segundo_tiempo', 'inicio', 'corner', 'arco', 'lateral')
            if prio.index(p['tipo']) < prio.index(out[-1]['tipo']):
                out[-1] = p
            continue
        out.append(p)
    for p in out:
        p['ini'] = max(p['ini'], p['fin'] - MAX_PARADA_S)
    return out


def recortar_controles(ctrl, paradas):
    """Saca los controles con la pelota parada (el que la va a buscar, el que la acomoda)."""
    out = []
    for k in ctrl:
        k = dict(k)
        ok = True
        for p in paradas:
            if k['fin'] <= p['ini'] or k['ini'] >= p['fin']:
                continue
            if k['ini'] < p['ini']:          # empezó en juego: termina cuando se paró
                k['fin'] = p['ini']
            elif k['fin'] > p['fin']:        # el que saca: cuenta desde que sacó
                k['ini'] = p['fin']
            elif k['fin'] >= p['fin'] - SACA_S:   # el que saca y le pega enseguida
                k['ini'] = k['fin']
            else:
                ok = False
                break
        if ok and k['fin'] >= k['ini']:
            out.append(k)
    return out


def cruza_parada(paradas, a, b):
    """¿Entre a y b el partido estuvo parado?"""
    return any(a < p['fin'] - SACA_S and b > p['ini'] for p in paradas)


NOMBRES = {'inicio': 'Saque inicial', 'segundo_tiempo': 'Saque del segundo tiempo', 'gol': 'Saque del medio (después del gol)',
           'lateral': 'Lateral', 'corner': 'Corner', 'arco': 'Saque de arco'}


def como_eventos(paradas):
    """Las paradas como eventos para la línea de tiempo y el Visor."""
    out = []
    for p in paradas:
        saca = p.get('equipo_saca', p.get('equipo'))
        out.append({'tipo': 'saque', 'saque': 'medio' if p['tipo'] in ('inicio', 'segundo_tiempo', 'gol') else p['tipo'],
                    'despues_de': p['tipo'], 't': round(p['fin'], 2), 'parado_desde': round(p['ini'], 2),
                    'equipo': saca, 'id': p.get('id'), 'x': p['x'], 'y': p['y'],
                    'confianza': 'media', 'origen': 'ia'})
    return out
