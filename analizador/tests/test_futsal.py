import numpy as np

import eventos as E
import metricas as M
import roles as R

L, A = 40.0, 20.0
FPS = 10


def partido(seg=120, cambio_de_lado=None):
    """A defiende la izquierda y B la derecha (se invierte desde `cambio_de_lado`).
    Arqueros de otro color ('otros'), dos árbitros sobre las bandas.
    La pelota la tiene A: 1 -> 2 -> 3 (pases cada 3 s) y en t=9 s se la roba B (id 11)."""
    cuadros = []
    for k in range(int(seg * FPS)):
        t = k / FPS
        inv = cambio_de_lado is not None and t >= cambio_de_lado
        X = (lambda x: L - x) if inv else (lambda x: x)
        js = []
        for i, (x, y) in enumerate([(8, 5), (12, 15), (16, 10), (18, 4)], start=1):
            js.append({'id': i, 'equipo': 'A', 'x': X(x + np.sin(t + i)), 'y': y})
        for i, (x, y) in enumerate([(32, 5), (28, 15), (24, 10), (22, 16)], start=11):
            js.append({'id': i, 'equipo': 'B', 'x': X(x + np.sin(t + i)), 'y': y})
        js.append({'id': 21, 'equipo': 'otros', 'x': X(2.0), 'y': 10})   # arquero de A
        js.append({'id': 22, 'equipo': 'otros', 'x': X(38.0), 'y': 10})  # arquero de B
        js.append({'id': 31, 'equipo': 'otros', 'x': 14 + t % 10, 'y': -0.4})  # árbitros
        js.append({'id': 32, 'equipo': 'otros', 'x': 26 - t % 10, 'y': 20.5})
        cuadros.append({'t': round(t, 2), 'jugadores': js, 'pelota': None})
    return cuadros


def equipos_de(cuadros):
    return {j['id']: j['equipo'] for c in cuadros for j in c['jugadores']}


def test_arqueros_y_arbitros():
    cuadros = partido()
    roles = R.asignar_roles(cuadros, equipos_de(cuadros), L, A)
    assert roles[21] == {**roles[21], 'rol': 'arquero', 'equipo': 'A'}
    assert roles[22]['rol'] == 'arquero' and roles[22]['equipo'] == 'B'
    assert roles[31]['rol'] == roles[32]['rol'] == 'arbitro'
    assert roles[1] == {'rol': 'jugador', 'equipo': 'A'}


def test_arquero_despues_del_entretiempo():
    cuadros = partido(seg=240, cambio_de_lado=120)
    # en el segundo tiempo el arquero de A es otro seguimiento (id 23), ahora a la derecha
    for c in cuadros:
        for j in c['jugadores']:
            if j['id'] == 21 and c['t'] >= 120:
                j['id'] = 23
    roles = R.asignar_roles(cuadros, equipos_de(cuadros), L, A)
    assert roles[21]['equipo'] == 'A' and roles[21]['arco'] == 'izquierdo'
    assert roles[23]['equipo'] == 'A' and roles[23]['arco'] == 'derecho'
    lados = R.lados_por_ventana(cuadros, L)
    assert R.defiende_izquierdo(lados, 30) == 'A' and R.defiende_izquierdo(lados, 200) == 'B'


def poner_pelota(cuadros, guion):
    """guion: [(t_ini, t_fin, id)] la pelota pegada a ese jugador; entre tramos viaja en línea recta."""
    pos = {}
    for c in cuadros:
        for j in c['jugadores']:
            pos[(c['t'], j['id'])] = (j['x'], j['y'])
    for c in cuadros:
        t = c['t']
        for (a, b, jid), siguiente in zip(guion, guion[1:] + [None]):
            if a <= t <= b:
                x, y = pos[(t, jid)]
                c['pelota'] = {'x': x + 0.3, 'y': y, 'conf': .8}
            elif siguiente and b < t < siguiente[0]:
                x0, y0 = pos[(round(b, 2), jid)]
                x1, y1 = pos[(round(siguiente[0], 2), siguiente[2])]
                r = (t - b) / (siguiente[0] - b)
                c['pelota'] = {'x': x0 + r * (x1 - x0), 'y': y0 + r * (y1 - y0) + 2.5 * np.sin(np.pi * r), 'conf': .6}


def test_pases_recuperacion_y_posesion():
    cuadros = partido(seg=20)
    R.asignar_roles(cuadros, equipos_de(cuadros), L, A)
    poner_pelota(cuadros, [(0, 2, 1), (3, 5, 2), (6, 8, 3), (9, 12, 13), (13, 15, 12)])
    eventos, res = E.analizar(cuadros, L, A)
    tipos = [(e['tipo'], e['de'], e['a']) for e in eventos if e['tipo'] != 'remate']
    assert tipos == [('pase', 1, 2), ('pase', 2, 3), ('recuperacion', 3, 13), ('pase', 13, 12)]
    assert res['pases'] == {'A': 2, 'B': 1} and res['recuperaciones'] == {'A': 0, 'B': 1}
    p = res['posesion']
    assert 50 < p['A_pct'] < 65 and abs(p['A_pct'] + p['B_pct'] - 100) < 0.2
    assert p['cobertura_pct'] > 70


def test_remate_al_arco():
    cuadros = partido(seg=40)
    R.asignar_roles(cuadros, equipos_de(cuadros), L, A)
    poner_pelota(cuadros, [(30, 31, 4)])  # el 4 de A, a ~20 m del arco derecho
    x0, y0 = cuadros[310]['pelota']['x'], cuadros[310]['pelota']['y']
    for k, c in enumerate(cuadros[311:330], start=1):  # remate a 20 m/s al centro del arco derecho
        d = np.array([L - x0, A / 2 - y0])
        x, y = np.array([x0, y0]) + d / np.linalg.norm(d) * 20 * k / FPS
        c['pelota'] = {'x': float(min(x, L)), 'y': float(y), 'conf': .5}
    eventos, res = E.analizar(cuadros, L, A)
    rem = [e for e in eventos if e['tipo'] == 'remate']
    assert len(rem) == 1 and rem[0]['id'] == 4 and rem[0]['al_arco'] and 60 <= rem[0]['vel_kmh'] <= 80
    assert res['remates_candidatos'] == {'A': 1, 'B': 0}


def test_zonas_de_intensidad_y_sprints():
    # un jugador que camina 10 s, hace un pique de 3 s a 27 km/h y trota 10 s
    cuadros, x, t = [], 0.0, 0.0
    for v_kmh, dur in ((4, 10), (27, 3), (9, 10)):
        for _ in range(int(dur * FPS)):
            cuadros.append({'t': round(t, 2), 'jugadores': [{'id': 1, 'equipo': 'A', 'x': x, 'y': 5}]})
            x += v_kmh / 3.6 / FPS
            t += 1 / FPS
    fila = M.metricas(cuadros, {1: {'equipo': 'A', 'rol': 'jugador'}}, FPS)[0]
    assert fila['sprints'] == 1 and fila['esfuerzos_alta'] == 1
    # el suavizado redondea el arranque y el freno: unos metros pasan a la zona 'alta'
    assert 15 < fila['m_sprint'] <= 27 / 3.6 * 3
    assert abs(fila['m_sprint'] + fila['m_alta'] + fila['m_media'] - 27 / 3.6 * 3) < 3
    assert abs(fila['m_caminar'] - 4 / 3.6 * 10) < 3
    assert abs(fila['distancia_m'] - x) < 1.5


def test_no_suma_distancia_a_traves_de_un_hueco():
    cuadros = [{'t': k / FPS, 'jugadores': [{'id': 1, 'equipo': 'A', 'x': 5.0, 'y': 5}]} for k in range(20)]
    cuadros += [{'t': 5 + k / FPS, 'jugadores': [{'id': 1, 'equipo': 'A', 'x': 30.0, 'y': 5}]} for k in range(20)]
    fila = M.metricas(cuadros, {}, FPS)[0]
    assert fila['distancia_m'] < 0.5 and fila['sprints'] == 0
