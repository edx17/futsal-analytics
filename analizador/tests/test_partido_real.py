"""Un partido REAL: 2026, fecha 21, Tercera, Libertadores de San Cristóbal (A) vs 25 de Mayo (B).
Son los datos del analizador (posiciones y cajas, sin video ni fotos) de los primeros 5 minutos.
Lo que se sabe que pasó (lo contó el DT mirando el video):
- 25 de Mayo sacó del medio al empezar;
- hubo un gol de Libertadores y 25 de Mayo volvió a sacar del medio;
- un solo arquero por arco.
Esta prueba cuida que los cambios no rompan lo que ya anda con un video de verdad."""
import gzip
import json
import os
import sys

import numpy as np
import pytest

AQUI = os.path.dirname(os.path.abspath(__file__))
sys.path.insert(0, os.path.dirname(AQUI))

import exportar as EX  # noqa: E402

RUTA = os.path.join(AQUI, 'reales', '2026-f21-3ra-vs-25-de-mayo', 'datos.json.gz')


@pytest.fixture(scope='module')
def partido():
    with gzip.open(RUTA, 'rt', encoding='utf-8') as fh:
        d = json.load(fh)
    return EX.rearmar(d, 40.0, 20.0)


def test_saque_inicial_y_gol(partido):
    _, _, eventos, res = partido
    paradas = res['paradas']
    inicio = [p for p in paradas if p['tipo'] == 'inicio']
    assert inicio and inicio[0]['equipo'] == 'B'
    goles = [p for p in paradas if p['tipo'] == 'gol']
    assert len(goles) == 1
    g = goles[0]
    assert g['equipo'] == 'A' and 170 <= g['ini'] <= 180
    # el festejo y el saque del medio de 25 de Mayo: pelota parada hasta ~3:20
    assert 195 <= g['fin'] <= 205
    assert sum(1 for e in eventos if e.get('gol_probable')) == 1
    assert res['goles_probables'] == {'A': 1, 'B': 0}


def test_los_dos_equipos_completos(partido):
    """Las camisetas de 25 de Mayo con sombra se leían grises y quedaban como "otros"."""
    cuadros, _, _, res = partido
    por_cuadro = {e: np.mean([sum(1 for j in c['jugadores'] if j['equipo'] == e and j['rol'] in ('jugador', 'arquero'))
                              for c in cuadros]) for e in ('A', 'B')}
    otros = np.mean([sum(1 for j in c['jugadores'] if j['rol'] == 'otro') for c in cuadros])
    assert por_cuadro['B'] >= 3.2 and por_cuadro['A'] >= 3.5
    assert otros < 0.5
    pos = res['posesion']
    assert 35 <= pos['A_pct'] <= 65


def test_sin_laterales_de_la_mesa(partido):
    """Algo quieto en la mitad de la banda (la mesa de control) se tomaba por la pelota."""
    _, _, _, res = partido
    for p in res['paradas']:
        if p['tipo'] == 'lateral':
            assert not (abs(p['x'] - 19.7) < 1.0 and p['y'] > 19.5), p


def test_un_arquero_por_arco_a_la_vez(partido):
    # casi nunca dos "arqueros" en la misma mitad (pasa un instante cuando se unen dos tramos del
    # mismo arquero, o cuando el arquero cruza la cancha a festejar un gol)
    cuadros, _, _, _ = partido
    dobles = 0
    for c in cuadros:
        arq = [j for j in c['jugadores'] if j['rol'] == 'arquero']
        dobles += any(sum(1 for j in arq if (j['x'] < 20) == izq) > 1 for izq in (True, False))
    assert dobles <= 0.01 * len(cuadros)
