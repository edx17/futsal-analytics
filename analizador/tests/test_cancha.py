import numpy as np
import pytest

import cancha as C

TAM = (1920, 1080)


def camara_sintetica(k1=0.0):
    """Una cámara de tribuna: perspectiva fija + lente con deformación conocida."""
    C.configurar(40, 20)
    cancha = np.float64([[0, 0], [40, 0], [40, 20], [0, 20]])
    img = np.float64([[420, 300], [1500, 300], [1840, 980], [80, 980]])
    import cv2
    Hinv, _ = cv2.findHomography(cancha, img)  # metros -> px sin lente
    lente = C.Lente(k1, TAM)

    def a_video(pts):
        q = np.c_[np.asarray(pts, float), np.ones(len(pts))] @ Hinv.T
        return lente.poner(q[:, :2] / q[:, 2:3])
    return a_video


def test_puntos_reglamentarios():
    C.configurar(40, 20)
    p = {n: xy for n, xy, _ in C.puntos()}
    assert p['Punto penal IZQUIERDO (6 m)'] == (6.0, 10.0)
    assert p['Doble penal DERECHO (10 m)'] == (30.0, 10.0)
    assert p['Área IZQUIERDA: donde toca la línea de fondo ARRIBA'] == (0.0, 2.5)
    assert p['Arco DERECHA: base del palo de ABAJO'] == (40.0, 11.5)
    assert len(set(p.values())) == len(p)  # ningún punto repetido


def test_medidas_fuera_de_reglamento():
    with pytest.raises(ValueError):
        C.configurar(105, 68)
    C.configurar(38, 18)
    assert C.LARGO == 38 and dict((n, xy) for n, xy, _ in C.puntos())['Centro de la cancha'] == (19, 9)
    C.configurar(40, 20)


def test_lente_ida_y_vuelta():
    lente = C.Lente(-0.3, TAM)
    px = np.float64([[10, 10], [960, 540], [1900, 1000], [500, 700]])
    assert np.allclose(lente.poner(lente.sacar(px)), px, atol=1e-6)


def test_calibracion_sin_lente_es_exacta():
    a_video = camara_sintetica(0.0)
    sel = [p for p in C.puntos() if p[2] in ('Bordes', 'Centro', 'Penales')]
    cancha = np.float64([xy for _, xy, _ in sel])
    calib = C.ajustar(a_video(cancha), cancha, TAM)
    assert calib['k1'] == 0.0
    assert calib['error_m'] < 0.01
    cal = C.Calibracion(calib)
    assert np.allclose(cal.a_cancha(a_video([[13.3, 7.7]])), [[13.3, 7.7]], atol=0.01)


def test_calibracion_recupera_el_gran_angular():
    a_video = camara_sintetica(-0.25)
    sel = [p for p in C.puntos() if p[2] in ('Bordes', 'Centro', 'Penales')]
    cancha = np.float64([xy for _, xy, _ in sel])
    px = a_video(cancha)
    sin_corregir = C.ajustar(px, cancha, TAM, probar_lente=False)
    con = C.ajustar(px, cancha, TAM)
    assert sin_corregir['error_m'] > 0.3        # la deformación se nota
    assert abs(con['k1'] + 0.25) <= 0.02         # y se recupera
    assert con['error_m'] < 0.1
    cal = C.Calibracion(con)
    assert np.allclose(cal.a_cancha(a_video([[35, 3]])), [[35, 3]], atol=0.1)
    # y de vuelta al video (para dibujar las líneas encima)
    assert np.allclose(cal.a_imagen([[35, 3]]), a_video([[35, 3]]), atol=2)


def test_calibracion_vieja_sin_lente_sigue_andando():
    a_video = camara_sintetica(0.0)
    cancha = np.float64([[0, 0], [40, 0], [40, 20], [20, 10]])
    cal = C.Calibracion({'img': a_video(cancha).tolist(), 'cancha': cancha.tolist()})
    assert np.allclose(cal.a_cancha(a_video([[30, 15]])), [[30, 15]], atol=0.01)


def test_radar_y_lineas():
    C.configurar(40, 20)
    r = C.Radar(1000)
    assert r.fondo.shape[1] == 1000 and r.h > 0
    assert len(C.lineas_cancha()) > 5


def test_horizonte_no_depende_de_la_escala_de_H():
    a_video = camara_sintetica(0.0)
    cancha = np.float64([[0, 0], [40, 0], [40, 20], [0, 20], [20, 10]])
    cal = C.Calibracion({'img': a_video(cancha).tolist(), 'cancha': cancha.tolist()})
    cal.H = -cal.H  # misma homografía, otro signo
    cal.signo_img = -cal.signo_img
    assert np.allclose(cal.a_cancha(a_video([[30, 15]])), [[30, 15]], atol=0.01)
    assert np.isnan(cal.a_cancha([[960, -5000]])).all()  # arriba del horizonte: no es piso
