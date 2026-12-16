"""Fotos y clips para la Revisión: salen del video, van dentro de partido.json y son livianos."""
import base64
import json
import subprocess
import sys

import cv2
import numpy as np

import fotos as FO

AQUI = __import__('os').path.dirname(__import__('os').path.dirname(__import__('os').path.abspath(__file__)))


def _img(data_url):
    raw = base64.b64decode(data_url.split(',', 1)[1])
    return cv2.imdecode(np.frombuffer(raw, np.uint8), cv2.IMREAD_COLOR)


def test_partido_con_fotos_y_clips(tmp_path):
    salida, video = tmp_path / 'partido.json', tmp_path / 'sim.mp4'
    subprocess.run([sys.executable, 'simular.py', '--segundos', '45', '--salida', str(salida), '--video', str(video)],
                   cwd=AQUI, check=True, capture_output=True)
    d = json.loads(salida.read_text(encoding='utf-8'))

    fotos = [m['foto'] for lista in d['muestras'].values() for m in lista if m.get('foto')]
    total = sum(len(lista) for lista in d['muestras'].values())
    assert fotos and len(fotos) == total, 'cada muestra tiene que tener su foto'
    assert _img(fotos[0]).shape[:2] == (FO.FOTO[1], FO.FOTO[0])
    assert max(len(f) for f in fotos) < 12_000

    revisar = [e for e in d['eventos'] if FO.para_revisar(e)]
    con_clip = [e for e in revisar if 'clip' in e]
    assert con_clip and len(con_clip) >= len(revisar) * 0.8
    for e in con_clip:
        c = e['clip']
        assert len(c['cuadros']) == len(c['t']) and 2 <= len(c['cuadros']) <= FO.CUADROS_CLIP
        assert c['t'] == sorted(c['t']) and 0 <= c['clave'] < len(c['t'])
        assert abs(c['t'][c['clave']] - e['t']) < 0.6, 'el momento clave es el de la jugada'
        assert _img(c['cuadros'][0]).shape[:2] == (FO.CLIP[1], FO.CLIP[0])
    # los eventos que no hay que revisar no cargan imágenes
    assert not any('clip' in e for e in d['eventos'] if not FO.para_revisar(e))


def test_jugadores_de_la_jugada():
    assert FO._quienes({'tipo': 'pase', 'de': 3, 'a': 5}) == [(3, 'da'), (5, 'recibe')]
    assert FO._quienes({'tipo': 'recuperacion', 'de': 3, 'a': 9}) == [(3, 'pierde'), (9, 'recupera')]
    assert FO._quienes({'tipo': 'remate', 'id': 4}) == [(4, 'remata')]


def test_recorte_en_el_borde_no_se_rompe():
    img = np.full((100, 200, 3), 128, np.uint8)
    f = FO.foto_jugador(img, [-20, -30, 15, 40], 'A')
    assert _img(f).shape[:2] == (FO.FOTO[1], FO.FOTO[0])


def test_sin_video_no_agrega_nada(tmp_path):
    datos = {'muestras': {'1': [{'t': 0.0, 'caja': [0, 0, 10, 20]}]}, 'eventos': [], 'roles': {}}
    FO.agregar(datos, str(tmp_path / 'no_existe.mp4'), [{'t': 0.0, 'frame': 0, 'jugadores': []}], log=lambda *a: None)
    assert 'foto' not in datos['muestras']['1'][0]
