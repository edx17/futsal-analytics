"""Detección por bloques: que encajen sin repetir ni saltear cuadros, y que al cortarse se retome."""
import os
import sys
import types

import cv2
import numpy as np
import pytest

import bloques as BL

pytest.importorskip('supervision')
import sklearn.cluster  # noqa: E402,F401
import supervision as sv  # noqa: E402
import trackers  # noqa: E402,F401


def test_plan_encaja():
    plan = BL.plan(ini=7, fin=1000, paso=3, fps=30, seg_bloque=10)
    assert plan[0][1] == 7 and plan[-1][2] == 1000
    assert all(a[2] == b[1] for a, b in zip(plan, plan[1:]))
    assert all((f0 - 7) % 3 == 0 for _, f0, _ in plan)


def test_cache_aparta_si_cambia_la_config(tmp_path):
    c = BL.Cache(str(tmp_path), {'fps': 10})
    c.guardar(0, [{'t': 0}])
    assert BL.Cache(str(tmp_path), {'fps': 10}).listo(0)
    assert not BL.Cache(str(tmp_path), {'fps': 5}).listo(0)
    assert any(n.startswith('deteccion_vieja_') for n in os.listdir(tmp_path))


def poner_marca(im, n):
    """El número de cuadro en base 6, en cinco cuadrados de grises bien separados (el códec no los confunde)."""
    for k in range(5):
        im[0:16, 16 * k:16 * k + 16] = 20 + 40 * ((n // 6 ** k) % 6)


def leer_marca(im):
    return sum(int(round((im[4:12, 16 * k + 4:16 * k + 12].mean() - 20) / 40)) * 6 ** k for k in range(5))


class DetectorFalso:
    """Lee el número de cuadro escrito en los píxeles y 'detecta' una persona y una pelota."""
    llamadas = []

    def __init__(self, *a, **k):
        pass

    def optimize_for_inference(self):
        pass

    def predict(self, imgs, threshold, include_source_image):
        imgs = imgs if isinstance(imgs, list) else [imgs]
        out = []
        for im in imgs:
            fr = leer_marca(im)
            DetectorFalso.llamadas.append(fr)
            x = 40 + fr % 200
            out.append(sv.Detections(xyxy=np.float32([[x, 100, x + 20, 160], [x + 30, 150, x + 36, 156]]),
                                     confidence=np.float32([.9, .5]), class_id=np.array([1, 37])))
        return out if len(out) > 1 else out[0]


@pytest.fixture
def video(tmp_path):
    ruta = str(tmp_path / 'v.mp4')
    vw = cv2.VideoWriter(ruta, cv2.VideoWriter_fourcc(*'mp4v'), 10, (320, 240))
    for fr in range(1300):  # 130 s a 10 fps: 3 bloques
        im = np.full((240, 320, 3), 90, np.uint8)
        poner_marca(im, fr)
        vw.write(im)
    vw.release()
    return ruta


def test_detectar_por_bloques_y_retomar(tmp_path, video, monkeypatch):
    torch = types.ModuleType('torch')
    torch.Tensor = type('Tensor', (), {})
    torch.cuda = types.SimpleNamespace(is_available=lambda: False)
    rfdetr = types.ModuleType('rfdetr')
    rfdetr.RFDETRNano = rfdetr.RFDETRSmall = rfdetr.RFDETRMedium = DetectorFalso
    for nombre, mod in (('torch', torch), ('rfdetr', rfdetr)):
        monkeypatch.setitem(sys.modules, nombre, mod)
    for falta in ('yt_dlp', 'imageio_ffmpeg'):
        if falta not in sys.modules:
            monkeypatch.setitem(sys.modules, falta, types.ModuleType(falta))
    import analizar as AN
    import cancha as C
    C.configurar(40, 20)
    cal = C.Calibracion({'img': [[0, 0], [320, 0], [320, 240], [0, 240]], 'cancha': [[0, 0], [40, 0], [40, 20], [0, 20]]})
    salida = str(tmp_path / 'res')
    os.makedirs(salida)
    # el detector falso escribe el cuadro en el canal rojo/verde: lo leemos en RGB invertido
    args = (video, 0, 0, cal, 5, 4, 'nano', False, salida, ['x'])
    DetectorFalso.llamadas = []
    cuadros, fps_real, _ = AN.detectar(*args)
    assert fps_real == 5
    frames = [c['frame'] for c in cuadros]
    assert frames == list(range(0, 1300, 2))  # ni repetidos ni salteados
    assert DetectorFalso.llamadas == frames  # cada cuadro es el que dice ser (el salto a cada bloque es exacto)
    # se corta: falta el bloque del medio
    os.remove(os.path.join(salida, 'deteccion', 'bloque_0001.json.gz'))
    DetectorFalso.llamadas = []
    cuadros2, _, _ = AN.detectar(*args)
    assert DetectorFalso.llamadas == frames[300:600]  # sólo rehace ese minuto
    assert [c['frame'] for c in cuadros2] == frames
    assert cuadros2[400]['personas'][0]['x'] == cuadros[400]['personas'][0]['x']
