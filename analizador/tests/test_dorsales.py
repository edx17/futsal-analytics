import os

import cv2
import numpy as np
import pytest

import dorsales as D


def logits(texto, conf=0.95, largo=33):
    """Logits que hacen que el lector «vea» texto con esa confianza por letra."""
    n = len(D.VOCAB) + 1
    lg = np.zeros((largo, n), np.float32)
    for k, ch in enumerate(list(texto) + [None]):
        i = D.VOCAB.index(ch) if ch is not None else len(D.VOCAB)
        lg[k, :] = 0
        lg[k, i] = np.log(conf * (n - 1) / (1 - conf))
    return lg


def test_decodificar_numero():
    t, c = D.decodificar(logits('10'))
    assert t == '10' and c > 0.8


def test_decodificar_letras_no_vota():
    # el lector ve «AB»: se eligen cifras igual, pero con poquísima confianza
    t, c = D.decodificar(logits('AB'))
    assert c < D.CONF_MIN


def test_decodificar_tres_cifras_no_es_dorsal():
    t, _ = D.decodificar(logits('123'))
    assert not D.NUMERO.match(t)


def test_votar():
    assert D.votar([('10', .9), ('10', .8), ('16', .75)])['numero'] == '10'
    assert D.votar([('10', .9)]) is None                         # una sola lectura no alcanza
    assert D.votar([('10', .9), ('10', .5)]) is None             # la segunda no tiene confianza
    assert D.votar([('10', .9), ('10', .9), ('16', .9), ('16', .9)]) is None   # empate: no se sabe
    assert D.votar([('', .99), ('1a', .99)]) is None


def test_elegir_filtra_y_reparte():
    cuadros = []
    for k in range(100):
        t = k * 0.1
        cuadros.append({'t': t, 'frame': k, 'jugadores': [
            {'id': 1, 'caja': [100, 100, 140, 200 + k % 3]},                  # grande y solo
            {'id': 2, 'caja': [400, 100, 430, 160]},                          # chico
            {'id': 3, 'caja': [600, 100, 640, 200]},                          # grande pero tapado por 4
            {'id': 4, 'caja': [610, 110, 650, 210]},
            {'id': 5, 'caja': [800, 100, 840, 200]},                          # árbitro
        ]})
    roles = {1: {'rol': 'jugador'}, 2: {'rol': 'jugador'}, 3: {'rol': 'jugador'}, 4: {'rol': 'jugador'}, 5: {'rol': 'arbitro'}}
    e = D.elegir(cuadros, roles)
    assert set(e) == {1}
    ts = [t for _, _, t in e[1]]
    assert len(ts) <= D.POR_SEGUIMIENTO and all(b - a >= D.SEPARACION_S - 1e-9 for a, b in zip(ts, ts[1:]))


def test_torsos_dentro_de_la_imagen():
    img = np.zeros((100, 100, 3), np.uint8)
    rs = D.torsos(img, (80, -20, 130, 90))
    assert rs and all(r.size for r in rs)


def jugador(num, alto):
    w = int(alto * 0.42)
    img = np.full((alto + 40, w + 40, 3), (60, 120, 60), np.uint8)
    cv2.rectangle(img, (20, 20 + int(alto * .15)), (20 + w, 20 + int(alto * .55)), (40, 40, 200), -1)
    esc, grosor = alto / 260, max(1, alto // 50)
    (tw, th), _ = cv2.getTextSize(num, cv2.FONT_HERSHEY_DUPLEX, esc, grosor)
    cv2.putText(img, num, (20 + (w - tw) // 2, 20 + int(alto * .22) + th), cv2.FONT_HERSHEY_DUPLEX, esc, (240, 240, 240), grosor, cv2.LINE_AA)
    return cv2.GaussianBlur(img, (3, 3), 0), (20, 20, 20 + w, 20 + alto)


@pytest.mark.skipif(not os.path.exists(D.MODELO_ARCHIVO), reason='sin el lector bajado')
def test_lee_dorsales_dibujados():
    lector = D.cargar(log=lambda *a: None)
    for num in ('7', '10', '23', '99'):
        img, caja = jugador(num, 130)
        texto, conf = max(lector(D.torsos(img, caja)), key=lambda x: x[1])
        assert texto == num and conf >= D.CONF_MIN
