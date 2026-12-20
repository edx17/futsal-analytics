"""El lanzador (la pantalla del Analizador): seguir el avance, armar el comando y correr tareas."""
import json
import os
import sys
import time

import pytest

import lanzador as L


def test_lee_el_avance_del_analizador():
    av = L.nuevo_avance()
    for linea in ['Bajando el tramo 65.0s → 365.0s …', '[download]  42.5% of 80.00MiB at 5.00MiB/s']:
        L.leer_linea(av, linea)
    assert av['etapa'] == 'video' and av['pct'] == 42.5
    L.leer_linea(av, 'Calibración (cancha de 40 × 20 m): marcá los puntos de la cancha en la ventana que se abre.')
    assert av['etapa'] == 'calibracion'
    L.leer_linea(av, 'Error de la calibración: 0.31 m')
    assert av['error_calib_m'] == 0.31
    L.leer_linea(av, 'Video: 25.00 cuadros/s · analizo 10.0 por segundo · 3000 cuadros en 5 bloques · 2 ya hechos')
    assert av['etapa'] == 'deteccion' and av['bloques'] == 3 and 'Retomo' in av['detalle']
    L.leer_linea(av, '  bloque 2/3 listo · 31.4 cuadros/s · faltan ~1.5 min')
    assert av['pct'] == pytest.approx(66.7) and av['falta_min'] == 1.5
    L.leer_linea(av, 'Reconociendo a cada jugador por su apariencia …')
    assert av['etapa'] == 'apariencia' and av['pct'] == 0
    L.leer_linea(av, '  Apariencia: 50/200 cuadros')
    assert av['pct'] == 25
    L.leer_linea(av, 'Separando equipos, siguiendo jugadores y uniendo tramos …')
    assert av['etapa'] == 'calculos' and av['falta_min'] is None
    L.leer_linea(av, 'Para verlo en el Visor: abrí /x/resultados/p/partido.json')
    L.leer_linea(av, 'Listo: /x/resultados/p/informe.html')
    assert av['etapa'] == 'listo' and av['partido_json'] == '/x/resultados/p/partido.json'


def test_los_mensajes_que_sigue_existen_en_el_analizador():
    # si alguien cambia un mensaje del analizador, el lanzador deja de ver el avance
    fuente = open(os.path.join(L.AQUI, 'analizar.py'), encoding='utf-8').read()
    for texto in ["log(f'Bajando el tramo", "log('Uso el tramo ya bajado:'", "log(f'Calibración (cancha de",
                  "log('Uso la calibración guardada:'", "log(f'Error de la calibración: {cal.error_m:.2f} m'",
                  "cuadros en {len(plan)} bloques'", "} ya hechos'", "log('GPU:'",
                  "log(f'  bloque {k}/{len(faltan)} listo · {vel:.1f} cuadros/s · faltan ~{resta / 60:.1f} min')",
                  "log('Separando equipos", "log('Armando el video", "log('Para verlo en el Visor: abrí'", "log('Listo:'"]:
        assert texto in fuente, texto


def test_tiempos():
    assert L.segundos('1:05') == 65
    assert L.segundos('65') == 65
    assert L.segundos('1:02:03') == 3723
    assert L.segundos('', 300) == 300
    with pytest.raises(ValueError):
        L.segundos('7:xx')


def test_armar_comando(tmp_path, monkeypatch):
    monkeypatch.setattr(L, 'RESULTADOS', str(tmp_path))
    video = tmp_path / 'partido.mp4'
    video.write_bytes(b'x')
    cmd, carpeta = L.armar_comando({'video': str(video), 'nombre': '2026-09-22 vs 25 de Mayo', 'desde': '1:05',
                                    'duracion': '5:00', 'largo': '38', 'ancho': '19', 'calidad': 'rapida'})
    assert carpeta == str(tmp_path / '2026-09-22 vs 25 de Mayo')
    i = cmd.index
    assert cmd[i('--desde') + 1] == '65' and cmd[i('--duracion') + 1] == '300'
    assert cmd[i('--fps') + 1] == '5' and cmd[i('--modelo') + 1] == 'small'
    assert cmd[i('--largo') + 1] == '38' and '--no-abrir' in cmd
    assert cmd[i('--camara-lejana') + 1] == 'no'
    # hasta el final
    cmd, _ = L.armar_comando({'video': 'https://youtu.be/x', 'nombre': 'p', 'todo': True})
    assert cmd[cmd.index('--duracion') + 1] == '0'
    cmd, _ = L.armar_comando({'video': 'https://youtu.be/x', 'nombre': 'p', 'lejana': True})
    assert cmd[cmd.index('--camara-lejana') + 1] == 'si'


@pytest.mark.parametrize('pedido, error', [
    ({'video': ''}, 'Falta el video'),
    ({'video': '/no/existe.mp4'}, 'No encuentro'),
    ({'video': 'https://youtu.be/x', 'largo': '60'}, 'mide de 25 a 42'),
    ({'video': 'https://youtu.be/x', 'duracion': '0'}, 'mayor a cero'),
    ({'video': 'https://youtu.be/x', 'calib_de': 'no-hay'}, 'calibración'),
])
def test_armar_comando_rechaza(tmp_path, monkeypatch, pedido, error):
    monkeypatch.setattr(L, 'RESULTADOS', str(tmp_path))
    with pytest.raises(ValueError, match=error):
        L.armar_comando(dict({'nombre': 'p'}, **pedido))


def test_nombre_de_carpeta_sin_trucos():
    assert L.carpeta_segura('../../Windows') == 'Windows'
    assert L.carpeta_segura('C:\\x/y') == 'Cxy'
    assert L.carpeta_segura('vs Ñuñoa · 2ª') .startswith('vs Ñuñoa')
    assert L.carpeta_segura('') != ''


def _esperar(tarea, s=20):
    t0 = time.time()
    while tarea.estado == 'corriendo' and time.time() - t0 < s:
        time.sleep(0.05)


def _script(tmp_path, cuerpo):
    p = tmp_path / 'falso.py'
    p.write_text(cuerpo, encoding='utf-8')
    return [sys.executable, str(p)]


def test_tarea_que_falla_muestra_el_motivo(tmp_path):
    cmd = _script(tmp_path, "import sys\nprint('Calibración (cancha de 40 × 20 m): …', flush=True)\n"
                            "print('RuntimeError: CUDA out of memory.', flush=True)\nsys.exit(1)\n")
    t = L.Tarea('analisis', {'carpeta': 'p'})
    L.analizar(L.Estado(None), t, cmd, str(tmp_path / 'p'), recalibrar=False)
    assert t.estado == 'error' and 'out of memory' in t.mensaje
    assert (tmp_path / 'p' / 'pedido.json').exists()


def test_detener_y_recalibrar(tmp_path):
    carpeta = tmp_path / 'p'
    carpeta.mkdir()
    (carpeta / 'calibracion.json').write_text('{}')
    cmd = _script(tmp_path, "import time\nprint('Video: … en 9 bloques', flush=True)\ntime.sleep(30)\n")
    t = L.Tarea('analisis', {})
    import threading
    h = threading.Thread(target=L.analizar, args=(L.Estado(None), t, cmd, str(carpeta), True))
    h.start()
    time.sleep(1)
    t.detener()
    h.join(10)
    assert t.estado == 'detenido' and 'sigue desde ahí' in t.mensaje
    assert not (carpeta / 'calibracion.json').exists()  # la vieja quedó apartada, no borrada
    assert list(carpeta.glob('calibracion_vieja_*.json'))


def test_porcentajes_con_retorno_de_carro(tmp_path):
    cmd = _script(tmp_path, "import sys\nfor i in (10, 50, 90):\n    sys.stdout.write(f'\\r[download]  {i}.0% of 1MiB')\n"
                            "sys.stdout.flush()\nprint()\nprint('Listo: x', flush=True)\n")
    t = L.Tarea('analisis', {})
    L.analizar(L.Estado(None), t, cmd, str(tmp_path / 'q'), recalibrar=False)
    assert any('90.0%' in x for x in t.lineas)
    assert t.estado == 'ok'


def test_ofrece_actualizar_a_partidos_de_una_version_anterior(tmp_path):
    def resumen(nombre, meta):
        pj = tmp_path / nombre
        pj.write_text(json.dumps({'meta': meta, 'cuadros': [], 'muestras': {'1': [{'foto': 'x'}]}}))
        return L._resumen_partido(str(pj))
    assert not resumen('a.json', {'firma_seguimientos': 'abc'})['actual']  # sin apariencia
    assert resumen('b.json', {'firma_seguimientos': 'abc', 'analisis': L.EX.ANALISIS})['actual']


def test_arregla_opencv_sin_ventanas_antes_de_analizar(tmp_path, monkeypatch):
    """rfdetr/supervision traen opencv-python-headless: sin arreglo, la ventana de calibración no abre."""
    corridos = []
    monkeypatch.setattr(L, 'opencv_sin_ventanas', lambda: True)
    t = L.Tarea('analisis', {})
    monkeypatch.setattr(t, 'correr', lambda cmd, cwd=None: corridos.append(cmd) or 0)
    L.analizar(L.Estado('uv'), t, ['analizar'], str(tmp_path / 'p'), recalibrar=False)
    assert corridos[0][:3] == ['uv', 'pip', 'uninstall'] and 'opencv-python-headless' in corridos[0]
    assert 'opencv-python' in corridos[1] and '--reinstall-package' in corridos[1]
    assert corridos[2] == ['analizar']


def test_si_no_se_puede_arreglar_opencv_no_analiza(tmp_path, monkeypatch):
    corridos = []
    monkeypatch.setattr(L, 'opencv_sin_ventanas', lambda: True)
    t = L.Tarea('analisis', {})
    monkeypatch.setattr(t, 'correr', lambda cmd, cwd=None: corridos.append(cmd) or 1)
    L.analizar(L.Estado(None), t, ['analizar'], str(tmp_path / 'p'), recalibrar=False)
    assert t.estado == 'error' and 'OpenCV' in t.mensaje
    assert ['analizar'] not in corridos and '-y' in corridos[0]
