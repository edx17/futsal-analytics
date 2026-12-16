"""Que un seguimiento sea una sola persona, y que haya un solo arquero por arco.

Con el partido simulado (sabe quién es quién de verdad) y colores mal leídos a propósito,
como pasa con dos jugadores superpuestos, sombras o reflejos."""
import collections

import numpy as np
import pytest

pytest.importorskip('trackers')
import simular as S  # noqa: E402
import analizar as AN  # noqa: E402
import cancha as C  # noqa: E402


def _correr(semilla, ruido):
    C.configurar(S.L, S.A)
    cuadros = S.simular(150, semilla)
    rng = np.random.default_rng(semilla + 99)
    for c in cuadros:
        for p in c['personas']:
            if rng.random() < ruido:
                otro = S.LAB[rng.choice(list(S.LAB))]
                p['color'] = [float(v) for v in (np.array(p['color']) + np.array(otro)) / 2]
    roles, *_ = AN.procesar(cuadros, S.FPS)
    por = collections.defaultdict(collections.Counter)
    for c in cuadros:
        for j in c['jugadores']:
            por[j['id']][j['_verdad']] += 1
    return roles, por


@pytest.mark.parametrize('semilla', [1, 2])
def test_seguimientos_de_una_sola_persona(semilla):
    roles, por = _correr(semilla, 0.08)
    largos = [v for v in por.values() if sum(v.values()) >= 50]
    malos = sum(sum(v.values()) - v.most_common(1)[0][1] for v in largos)
    total = sum(sum(v.values()) for v in largos)
    assert malos / total < 0.03, f'{100 * malos / total:.1f} % de cuadros con la persona equivocada'


@pytest.mark.parametrize('semilla', [1, 2])
def test_un_arquero_por_arco(semilla):
    roles, por = _correr(semilla, 0.08)
    for k, r in roles.items():
        if r['rol'] == 'arquero':
            assert por[k].most_common(1)[0][0].startswith('arq'), f'#{k} no es arquero: {por[k].most_common(2)}'


def _huellas(cuadros, semilla):
    """Como un modelo de re-identificación: compañeros se parecen (misma ropa), cada uno con lo suyo."""
    rng = np.random.default_rng(semilla + 7)
    vec = {}

    def v(k):
        if k not in vec:
            x = rng.normal(size=64)
            vec[k] = x / np.linalg.norm(x)
        return vec[k]
    for i, c in enumerate(cuadros):
        if i % 5 == 0:
            for p in c['personas']:
                h = 0.8 * v('eq' + p['_verdad'].split('-')[0]) + 0.32 * v(p['_verdad']) + 0.04 * rng.normal(size=64)
                p['huella'] = (h / np.linalg.norm(h)).astype(np.float32)


def test_con_apariencia_no_empeora():
    C.configurar(S.L, S.A)
    resultados = []
    for usar in (False, True):
        cuadros = S.simular(150, 3)
        if usar:
            _huellas(cuadros, 3)
        roles, _, _, res_ev, *_ = AN.procesar(cuadros, S.FPS)
        por = collections.defaultdict(collections.Counter)
        for c in cuadros:
            for j in c['jugadores']:
                por[j['id']][j['_verdad']] += 1
        malos = sum(sum(v.values()) - v.most_common(1)[0][1] for v in por.values())
        resultados.append((malos, len(por), res_ev.get('apariencia')))
    (sin, n_sin, _), (con, n_con, cal) = resultados
    assert cal and cal['umbral'] is not None
    assert con <= sin and n_con <= n_sin + 2
