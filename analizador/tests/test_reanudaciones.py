"""Pelota parada, goles, remates y distancias contra lo que pasó de verdad en el partido simulado
(que ahora tiene goles con su saque del medio, laterales, corners, saques de arco, pases de primera
y cajas con el ruido de un detector real)."""
import collections
import os
import sys

import numpy as np
import pytest

sys.path.insert(0, os.path.dirname(os.path.dirname(os.path.abspath(__file__))))

import simular as S  # noqa: E402
import analizar as AN  # noqa: E402
import cancha as C  # noqa: E402


@pytest.fixture(scope='module')
def partido():
    C.configurar(S.L, S.A)
    v = {}
    cuadros = S.simular(300, 2, v)
    roles, _, eventos, res, filas, _, _ = AN.procesar(cuadros, S.FPS)
    # el análisis le pone A y B a los equipos a su manera: se traduce al de la simulación
    votos = collections.defaultdict(collections.Counter)
    for c in cuadros:
        for j in c['jugadores']:
            if j['equipo'] in ('A', 'B') and j.get('_verdad', '')[:1] in ('A', 'B'):
                votos[j['equipo']][j['_verdad'][0]] += 1
    nombre = {e: votos[e].most_common(1)[0][0] for e in votos}
    for e in eventos:
        if e.get('equipo') in nombre:
            e['equipo'] = nombre[e['equipo']]
    return cuadros, v, eventos, res, filas


def test_cada_gol_sale_del_saque_del_medio(partido):
    _, v, eventos, res, _ = partido
    assert v['goles'], 'el partido simulado tiene que tener goles'
    probables = [e for e in eventos if e.get('gol_probable')]
    for g in v['goles']:
        assert any(e['equipo'] == g['equipo'] and abs(e['t'] - g['t']) < 3 for e in probables), g
    assert len(probables) == len(v['goles'])
    assert sum(res['goles_probables'].values()) == len(v['goles'])
    # el primer saque del medio es el inicio, no un gol
    assert any(e['tipo'] == 'saque' and e['despues_de'] == 'inicio' for e in eventos)


def test_laterales_y_pelota_parada(partido):
    _, v, eventos, res, _ = partido
    laterales = [s for s in v['saques'] if s['tipo'] == 'lateral']
    ia = [e for e in eventos if e['tipo'] == 'saque' and e['despues_de'] == 'lateral']
    assert laterales
    assert sum(1 for s in laterales if any(abs(e['t'] - s['t']) < 2 for e in ia)) >= len(laterales) - 1
    assert res['pelota_parada_s'] > 0 and res['tiempo_efectivo_pct'] < 100
    # con la pelota parada no hay pases ni recuperaciones
    for e in eventos:
        if e['tipo'] in ('pase', 'recuperacion'):
            for p in res['paradas']:
                assert not (e['t'] < p['fin'] - 0.6 and e['t_fin'] > p['ini']), (e, p)


def test_remates_sin_pases_disfrazados(partido):
    _, v, eventos, _, _ = partido
    rem = [e for e in eventos if e['tipo'] == 'remate']
    reales = [r['t'] for r in v['remates']]
    falsos = [e for e in rem if not any(abs(e['t'] - t) < 1.0 for t in reales)]
    assert len(falsos) <= 1, falsos
    assert len(rem) - len(falsos) >= len(reales) - 1


def test_pases(partido):
    _, v, eventos, _, _ = partido
    ia = [e for e in eventos if e['tipo'] == 'pase']
    ok = sum(1 for p in v['pases'] if any(abs(e['t_fin'] - p['t_fin']) < 0.6 for e in ia))
    assert ok >= 0.8 * len(v['pases'])
    falsos = sum(1 for e in ia if not any(abs(e['t_fin'] - p['t_fin']) < 0.6 for p in v['pases']))
    assert falsos <= 0.1 * len(ia)


def test_distancias_y_velocidad(partido):
    cuadros, v, _, _, filas = partido
    quien = collections.defaultdict(collections.Counter)
    rango = {}
    for c in cuadros:
        for j in c['jugadores']:
            quien[j['id']][j.get('_verdad')] += 1
            r = rango.setdefault(j['id'], [c['t'], c['t']])
            r[1] = c['t']
    errores = []
    for f in filas:
        if f['segundos'] < 20 or f['rol'] not in ('jugador', 'arquero'):
            continue
        k, n = quien[f['id']].most_common(1)[0]
        if k not in v['pos'] or n < 0.9 * sum(quien[f['id']].values()):
            continue
        s = np.array([p for p in v['pos'][k] if rango[f['id']][0] <= p[0] <= rango[f['id']][1]])
        real = np.hypot(np.diff(s[:, 1]), np.diff(s[:, 2])).sum() / f['segundos'] * 60
        errores.append((f['rol'], (f['m_por_min'] - real) / real))
    jug = [e for r, e in errores if r == 'jugador']
    arq = [e for r, e in errores if r == 'arquero']
    assert abs(np.mean(jug)) < 0.05 and np.mean(np.abs(jug)) < 0.08
    # al arquero lo tapan los palos y la red: sin descartar las cajas cortadas daba ~20 % de más
    assert arq and max(arq) < 0.16
