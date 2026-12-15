"""El circuito completo después de la detección (equipos por color, ByteTrack, unión de tramos,
roles, pelota, eventos y métricas), con detecciones simuladas: no hace falta GPU ni video."""
import os
import sys
import types

import numpy as np
import pytest

pytest.importorskip('trackers')
pytest.importorskip('supervision')
pytest.importorskip('sklearn')
import sklearn.cluster  # noqa: E402,F401  (antes de los módulos falsos: scipy mira si hay torch)
import trackers  # noqa: E402,F401

for falta in ('torch', 'rfdetr', 'yt_dlp', 'imageio_ffmpeg'):  # sólo se usan para detectar y bajar videos
    if falta not in sys.modules:
        try:
            __import__(falta)
        except ImportError:
            m = types.ModuleType(falta)
            m.Tensor = type('Tensor', (), {})
            sys.modules[falta] = m

import analizar as AN  # noqa: E402
import cancha as C  # noqa: E402

FPS = 10
PX = 40  # píxeles por metro de la "cámara" simulada (vista cenital)
LAB = {'A': (140, 70, 180), 'B': (130, 190, 170), 'arqA': (220, 120, 215), 'arqB': (90, 150, 70), 'arb': (30, 128, 128)}


def simular(seg=60, semilla=0):
    rng = np.random.default_rng(semilla)
    gente = []  # (camiseta, funcion t -> (x, y))
    for i, (x, y) in enumerate([(8, 5), (12, 15), (16, 9), (18, 3)]):
        gente.append(('A', lambda t, x=x, y=y, i=i: (x + 2 * np.sin(t / 4 + i), y + 1.5 * np.cos(t / 5 + i))))
    for i, (x, y) in enumerate([(32, 5), (28, 15), (24, 11), (22, 17)]):
        gente.append(('B', lambda t, x=x, y=y, i=i: (x + 2 * np.sin(t / 4 + i), y + 1.5 * np.cos(t / 5 + i))))
    gente.append(('arqA', lambda t: (1.5 + 0.5 * np.sin(t), 10 + np.sin(t / 3))))
    gente.append(('arqB', lambda t: (38.5 - 0.5 * np.sin(t), 10 + np.cos(t / 3))))
    gente.append(('arb', lambda t: (12 + 6 * np.sin(t / 10), -0.6)))
    gente.append(('arb', lambda t: (28 - 6 * np.sin(t / 10), 20.6)))
    cuadros = []
    for k in range(seg * FPS):
        t = k / FPS
        personas, pos = [], []
        for cam, f in gente:
            x, y = f(t)
            pos.append((x, y))
            if rng.random() < 0.05:  # a veces no se detecta
                continue
            caja = [x * PX - 12, y * PX - 60, x * PX + 12, y * PX]
            personas.append({'caja': caja, 'conf': 0.8, 'x': x + rng.normal(0, .05), 'y': y + rng.normal(0, .05),
                             'color': list(np.array(LAB[cam]) + rng.normal(0, 4, 3))})
        # la pelota: rota entre los cuatro de A cada 2,5 s, y en 30-45 s la tiene B
        dueño = (int(t // 2.5) % 4) + (4 if 30 <= t < 45 else 0)
        dx, dy = pos[dueño]
        pelotas = [{'x': dx + 0.4, 'y': dy, 'conf': 0.6}] if rng.random() < 0.75 else []
        pelotas.append({'x': C.PENAL, 'y': 10.0, 'conf': 0.9})  # el punto penal confundido con pelota
        cuadros.append({'t': round(t, 2), 'frame': k, 'personas': personas, 'pelotas': pelotas})
    return cuadros


def test_circuito_completo():
    C.configurar(40, 20)
    cuadros = simular()
    roles, info_pelota, eventos, res_ev, filas, antes, sacados = AN.procesar(cuadros, FPS)
    cuenta = {}
    for r in roles.values():
        cuenta[r['rol']] = cuenta.get(r['rol'], 0) + 1
    assert cuenta.get('arbitro', 0) >= 2
    arqueros = [r for r in roles.values() if r['rol'] == 'arquero']
    assert {r['equipo'] for r in arqueros} == {'A', 'B'}
    # 8 jugadores de campo: el seguimiento no tendría que romperse en mil pedazos
    campo = [f for f in filas if f['rol'] == 'jugador' and f['segundos'] >= 3]
    assert 8 <= len(campo) <= 12
    assert all(f['vel_max_kmh'] < 20 for f in campo)  # se mueven despacio: sin saltos de seguimiento
    assert info_pelota['descartados_quietos'] > 500  # el punto penal no es la pelota
    p = res_ev['posesion']
    assert p['A_pct'] > 60 and p['cobertura_pct'] > 50
    assert res_ev['pases']['A'] >= 5
    res = AN.resumen(cuadros, filas, 10, 60, {'antes': antes, 'sacados': sacados}, info_pelota, roles,
                     C.Calibracion({'img': [[0, 0], [1600, 0], [1600, 800], [0, 800]],
                                    'cancha': [[0, 0], [40, 0], [40, 20], [0, 20]]}), res_ev)
    assert 3 <= res['personas_por_cuadro']['A'] <= 4.2


def test_buffer_de_seguimiento_en_segundos_reales():
    from trackers import ByteTrackTracker
    trk = ByteTrackTracker(lost_track_buffer=int(round(30 * AN.PERDIDO_S)), frame_rate=10)
    assert abs(trk.maximum_frames_without_update - AN.PERDIDO_S * 10) <= 1


def test_salidas(tmp_path):
    import argparse
    import cv2
    C.configurar(40, 20)
    cuadros = simular(seg=20)
    roles, info_pelota, eventos, res_ev, filas, antes, sacados = AN.procesar(cuadros, FPS)
    cal = C.Calibracion({'img': [[0, 0], [1600, 0], [1600, 800], [0, 800]], 'cancha': [[0, 0], [40, 0], [40, 20], [0, 20]]})
    res = AN.resumen(cuadros, filas, 10, 20, {'antes': antes, 'sacados': sacados}, info_pelota, roles, cal, res_ev)
    ruta = str(tmp_path / 'v.mp4')
    vw = cv2.VideoWriter(ruta, cv2.VideoWriter_fourcc(*'mp4v'), FPS, (1600, 800))
    for _ in cuadros:
        vw.write(np.full((800, 1600, 3), 60, np.uint8))
    vw.release()
    AN.video_resultado(ruta, cuadros, FPS, str(tmp_path / 'resultado.mp4'))
    cap = cv2.VideoCapture(str(tmp_path / 'resultado.mp4'))
    assert int(cap.get(cv2.CAP_PROP_FRAME_COUNT)) == len(cuadros)
    AN.mapa_calor(np.array([(j['x'], j['y']) for c in cuadros for j in c['jugadores']]), str(tmp_path / 'calor.png'), 'x')
    assert os.path.getsize(tmp_path / 'calor.png') > 1000
    AN.guardar_csv(str(tmp_path / 'eventos.csv'), eventos)
    args = argparse.Namespace(video='<script>', desde=0, modelo='nano', fps=FPS)
    AN.informe_html(str(tmp_path), res, filas, eventos, args)
    html = open(tmp_path / 'informe.html', encoding='utf-8').read()
    assert 'Posesión A / B' in html and '<script>' not in html  # el texto del usuario se escapa
