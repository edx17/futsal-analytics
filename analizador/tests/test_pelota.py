import numpy as np

import pelota as P

L, A = 40.0, 20.0


def partido_sintetico(seg=60, fps=10, semilla=0):
    """Una pelota que va y viene, un punto penal que el detector confunde siempre con la pelota,
    falsos positivos sueltos y cuadros donde la pelota no se ve."""
    rng = np.random.default_rng(semilla)
    cuadros, real = [], []
    for k in range(int(seg * fps)):
        t = k / fps
        x = 20 + 15 * np.sin(t / 3)
        y = 10 + 7 * np.sin(t / 2.1)
        real.append((x, y))
        pel = []
        if rng.random() > 0.3:  # se ve el 70% del tiempo
            pel.append({'x': x + rng.normal(0, .15), 'y': y + rng.normal(0, .15), 'conf': rng.uniform(.3, .8)})
        pel.append({'x': 6.0, 'y': 10.0, 'conf': .9})              # el punto penal, siempre y con mucha confianza
        if rng.random() < 0.2:                                      # cabezas, luces…
            pel.append({'x': rng.uniform(0, L), 'y': rng.uniform(0, A), 'conf': rng.uniform(.2, .6)})
        cuadros.append({'t': round(t, 3), 'pelotas': pel})
    return cuadros, np.array(real)


def test_el_punto_penal_no_es_la_pelota():
    cuadros, real = partido_sintetico()
    info = P.recorrido(cuadros, L, A)
    assert info['descartados_quietos'] >= 590
    elegidos = [(i, c['pelota']) for i, c in enumerate(cuadros) if c['pelota'] and not c['pelota'].get('interpolada')]
    errores = np.array([np.hypot(p['x'] - real[i][0], p['y'] - real[i][1]) for i, p in elegidos])
    assert len(elegidos) > 0.6 * len(cuadros)
    assert (errores < 1.0).mean() > 0.97


def test_los_huecos_cortos_se_completan_y_se_marcan():
    cuadros, real = partido_sintetico(semilla=1)
    P.recorrido(cuadros, L, A)
    interp = [(i, c['pelota']) for i, c in enumerate(cuadros) if c['pelota'] and c['pelota'].get('interpolada')]
    assert interp, 'tendría que haber huecos completados'
    assert all(p['conf'] == 0 and p['caja'] is None for _, p in interp)
    err = [np.hypot(p['x'] - real[i][0], p['y'] - real[i][1]) for i, p in interp]
    assert np.median(err) < 0.6


def test_un_salto_imposible_corta_la_secuencia():
    cuadros = []
    for k in range(20):
        x = 5 + 0.5 * k if k < 10 else 35 - 0.5 * (k - 10)   # a los 1.0 s aparece a 25 m: imposible en 0.1 s
        cuadros.append({'t': k / 10, 'pelotas': [{'x': x, 'y': 10, 'conf': .7}]})
    info = P.recorrido(cuadros, L, A)
    assert info['secuencias'] == 2
    assert {c['pelota']['secuencia'] for c in cuadros} == {0, 1}
    # y no se inventa nada en el medio
    assert not any(c['pelota'].get('interpolada') for c in cuadros)


def test_un_candidato_suelto_debil_no_cuenta():
    cuadros = [{'t': k / 10, 'pelotas': []} for k in range(30)]
    cuadros[15]['pelotas'] = [{'x': 12, 'y': 4, 'conf': .25}]
    P.recorrido(cuadros, L, A)
    assert all(c['pelota'] is None for c in cuadros)


def test_depurar_candidatos():
    c = P.depurar_candidatos([{'x': 1, 'y': 1, 'conf': .5}, {'x': 1.1, 'y': 1, 'conf': .7}, {'x': 9, 'y': 9, 'conf': .3}])
    assert [round(p['conf'], 1) for p in c] == [.7, .3]
