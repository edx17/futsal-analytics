"""Cámara lejana: jugadores de los recortes, umbrales y color de camisetas chicas."""
import numpy as np
import pytest

pytest.importorskip('supervision')
pytest.importorskip('trackers')
import analizar as A


def test_recortes_suman_jugadores_sin_repetir_ni_cortados():
    zonas = [(0, 0, 576, 576), (480, 0, 1056, 576)]
    full = ([[100, 100, 130, 180]], [0.6])  # uno que ya se veía en el cuadro entero
    por_zona = [
        ([[100, 101, 130, 181], [300, 200, 315, 240]], [0.5, 0.4]),  # el mismo de antes + uno lejano nuevo
        ([[0, 50, 20, 120], [200, 300, 215, 340]], [0.7, 0.3]),  # uno cortado por el borde izquierdo + otro nuevo
    ]
    cajas, confs = A.personas_recortes(full, por_zona, zonas, alto=1080, ancho=1920)
    assert sorted(map(tuple, cajas.astype(int).tolist())) == [(100, 100, 130, 180), (300, 200, 315, 240),
                                                            (680, 300, 695, 340)]
    assert len(confs) == 3


def test_recortes_vacios():
    cajas, confs = A.personas_recortes((np.zeros((0, 4)), np.zeros(0)), [([], [])], [(0, 0, 576, 576)], 1080, 1920)
    assert len(cajas) == 0 and len(confs) == 0


def test_color_de_jugador_chico():
    img = np.zeros((200, 200, 3), np.uint8)
    img[:] = (40, 120, 40)  # piso
    img[100:112, 95:105] = (20, 20, 220)  # camiseta roja de un jugador lejano (caja de 10 × 40 px)
    assert A.color_torso(img, (95, 96, 105, 136), None) is not None


def test_umbrales_para_jugadores_lejanos():
    assert A.UMBRAL_PERSONA <= 0.25
