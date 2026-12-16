"""Re-identificación por apariencia: calibrar el umbral por partido, cortar donde cambia la
persona, no unir a dos que no se parecen, y leer el video con un modelo ONNX."""
import numpy as np
import pytest

import apariencia as AP


def _unit(v):
    return (v / np.linalg.norm(v)).astype(np.float32)


def test_cambios_encuentra_donde_cambia_la_persona():
    rng = np.random.default_rng(0)
    equipo, a, b = (_unit(rng.normal(size=32)) for _ in range(3))
    lista = [(t * 0.5, _unit(0.8 * equipo + 0.5 * (a if t < 12 else b) + 0.05 * rng.normal(size=32))) for t in range(24)]
    cortes = AP.cambios(lista, umbral=0.9)
    assert len(cortes) == 1 and abs(cortes[0] - 6.0) <= 0.5
    # la misma persona todo el tiempo: no se corta
    misma = [(t * 0.5, _unit(0.8 * equipo + 0.5 * a + 0.05 * rng.normal(size=32))) for t in range(24)]
    assert AP.cambios(misma, umbral=0.9) == []


def test_calibrar_umbral_entre_distintos_y_mismos():
    rng = np.random.default_rng(1)
    equipo = _unit(rng.normal(size=32))
    gente = [_unit(rng.normal(size=32)) for _ in range(4)]
    cuadros = []
    for i in range(60):
        js = [{'id': k, 'equipo': 'A', 'huella': _unit(0.8 * equipo + 0.5 * g + 0.05 * rng.normal(size=32))}
              for k, g in enumerate(gente)]
        cuadros.append({'t': i * 0.5, 'jugadores': js})
    cal = AP.calibrar(cuadros)
    assert cal['distintas_p90'] < cal['umbral'] < cal['mismas_p50']


def test_calibrar_sin_separacion_no_se_usa():
    rng = np.random.default_rng(2)
    equipo = _unit(rng.normal(size=32))
    cuadros = [{'t': i * 0.5, 'jugadores': [{'id': k, 'equipo': 'A', 'huella': _unit(equipo + 0.3 * rng.normal(size=32))}
                                            for k in range(4)]} for i in range(60)]
    assert AP.calibrar(cuadros)['umbral'] is None


def test_parecidos_solo_compatibles():
    h = {1: _unit(np.array([1, 0, 0.])), 2: _unit(np.array([0.9, 0.1, 0])), 3: _unit(np.array([0, 1, 0.])), 4: _unit(np.array([1, 0, 0.]))}
    cuadros = [{'t': 0.0, 'jugadores': [{'id': 1, 'huella': h[1]}, {'id': 4, 'huella': h[4]}]},
               {'t': 5.0, 'jugadores': [{'id': 2, 'huella': h[2]}, {'id': 3, 'huella': h[3]}]}]
    roles = {1: {'equipo': 'A'}, 2: {'equipo': 'A'}, 3: {'equipo': 'A'}, 4: {'equipo': 'B'}}
    p = AP.parecidos(cuadros, roles, 0.5)
    assert [x[0] for x in p['1']] == [2, 3]   # el 4 es del otro equipo; el 2 es el más parecido
    assert AP.parecidos(cuadros, roles, None) is None


def test_modelo_onnx_y_cache(tmp_path):
    onnx = pytest.importorskip('onnx')
    pytest.importorskip('onnxruntime')
    cv2 = pytest.importorskip('cv2')
    from onnx import TensorProto, helper
    # un "modelo" con la misma entrada y salida que el real: el color medio de cada canal
    g = helper.make_graph(
        [helper.make_node('GlobalAveragePool', ['x'], ['p']), helper.make_node('Flatten', ['p'], ['y'])], 'falso',
        [helper.make_tensor_value_info('x', TensorProto.FLOAT, ['N', 3, 256, 128])],
        [helper.make_tensor_value_info('y', TensorProto.FLOAT, ['N', 3])])
    ruta = tmp_path / 'falso.onnx'
    m = helper.make_model(g, opset_imports=[helper.make_opsetid('', 17)])
    m.ir_version = 8  # el que entienden todas las versiones de onnxruntime
    onnx.save(m, str(ruta))
    modelo = AP.Modelo(str(ruta))

    video = tmp_path / 'v.mp4'
    vw = cv2.VideoWriter(str(video), cv2.VideoWriter_fourcc(*'mp4v'), 10, (320, 240))
    for f in range(30):
        img = np.zeros((240, 320, 3), np.uint8)
        img[40:200, 20:80] = (0, 0, 255)     # rojo
        img[40:200, 200:260] = (255, 0, 0)   # azul
        vw.write(img)
    vw.release()
    cuadros = [{'t': f / 10, 'frame': f, 'personas': [{'caja': [20, 40, 80, 200]}, {'caja': [200, 40, 260, 200]}, {'caja': [0, 0, 5, 5]}]}
               for f in range(30)]
    n = AP.calcular(str(video), cuadros, modelo, str(tmp_path), 'firma')
    assert n == 2 * len(AP.elegir_cuadros(cuadros))
    rojo, azul = cuadros[0]['personas'][0]['huella'], cuadros[0]['personas'][1]['huella']
    assert AP.coseno(rojo, azul) < 0.5 and 'huella' not in cuadros[0]['personas'][2]   # la caja chica no
    assert 'huella' not in cuadros[1]['personas'][0]          # una cada medio segundo
    # segunda vez: de la caché, sin leer el video
    otra = [{'t': c['t'], 'frame': c['frame'], 'personas': [dict(caja=p['caja']) for p in c['personas']]} for c in cuadros]
    assert AP.calcular('no-existe.mp4', otra, modelo, str(tmp_path), 'firma', log=lambda *a: None) == n
    assert np.allclose(otra[0]['personas'][0]['huella'], rojo, atol=1e-2)
