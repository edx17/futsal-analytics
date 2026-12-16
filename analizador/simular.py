"""Un partido de futsal simulado, pasado por el circuito real del analizador.

Sirve para probar el Visor sin GPU ni video: genera lo que "vería" el detector
(personas con su caja y color de camiseta, candidatos a pelota con falsos positivos)
y lo pasa por lo mismo que un partido de verdad: colores, seguimiento, unión de
tramos, roles, pelota, eventos y métricas. Por eso tiene los mismos defectos que
los datos reales (seguimientos cortados, cambios de jugador, pelota que no se ve).

  python simular.py --segundos 300 --salida ../visor/public/ejemplo/partido.json

Necesita numpy, opencv, scikit-learn, supervision y trackers (no torch ni rfdetr).
"""
import argparse
import os
import sys
import types

import numpy as np

for _m in ('torch', 'rfdetr', 'yt_dlp', 'imageio_ffmpeg'):  # sólo se usan para detectar/bajar video
    if _m not in sys.modules:
        try:
            __import__(_m)
        except ImportError:
            _mod = types.ModuleType(_m)
            _mod.Tensor = type('Tensor', (), {})
            sys.modules[_m] = _mod

import sklearn.cluster  # noqa: E402,F401  (antes que analizar)

import analizar as AN  # noqa: E402
import cancha as C  # noqa: E402
import eventos as EV  # noqa: E402
import exportar as EX  # noqa: E402

FPS = 10
L, A = 40.0, 20.0
TAM = (1920, 1080)
LAB = {'A': (120, 140, 80), 'B': (150, 175, 190), 'arqA': (225, 120, 215), 'arqB': (70, 160, 120), 'arb': (30, 128, 128)}
# Rombo 1-2-1 visto desde el arco propio (x hacia adelante), en metros
ROMBO = [(7, 10), (14, 4.5), (14, 15.5), (21, 10)]


def camara():
    """Una cámara de tribuna a mitad de cancha: perspectiva fija."""
    import cv2
    cancha = np.float64([[0, 0], [L, 0], [L, A], [0, A]])
    img = np.float64([[330, 260], [1590, 260], [1880, 1000], [40, 1000]])
    H, _ = cv2.findHomography(cancha, img)
    Hi = np.linalg.inv(H)

    def a_px(x, y):
        q = H @ np.array([x, y, 1.0])
        return q[:2] / q[2]

    def a_cancha(u, v):
        q = Hi @ np.array([u, v, 1.0])
        return q[:2] / q[2]

    def alto_px(y):
        return 60 + 70 * (y / A)        # cerca se ve más grande

    def caja(x, y, pie=None):
        u, v = a_px(x, y) if pie is None else pie
        alto = alto_px(y)
        return [u - alto * 0.22, v - alto, u + alto * 0.22, v]
    camara.a_cancha, camara.alto_px = a_cancha, alto_px
    return a_px, caja, cancha, img


class Jugador:
    def __init__(self, equipo, camiseta, base, rng):
        self.eq, self.cam, self.base = equipo, camiseta, np.array(base, float)
        self.p = np.array(base, float) + rng.normal(0, 1, 2)
        self.v = np.zeros(2)
        self.en_cancha = True
        self.dorsal = None
        self.ruido = np.zeros(2)   # el pie de la caja bambolea con la zancada (en píxeles)

    @property
    def clave(self):
        return f'{self.cam}-{self.dorsal}-{id(self) % 1000}'


# Ruido de las cajas, como el de un detector real (en píxeles de un video 1920×1080):
RUIDO_PX = 3.0          # bamboleo del pie de la caja, que dura unos cuadros (la zancada)
CORTADA_P = 0.05        # cuadros en que la caja sale cortada (piernas tapadas): el pie sube
CORTADA_ARQ_P = 0.12    # al arquero lo tapan más (palos, red, defensores)


def simular(segundos=300, semilla=7, verdad=None, ruido=True):
    """Devuelve los cuadros como los ve el detector. Si se pasa `verdad` (un dict), deja ahí
    lo que pasó de verdad: recorrido de cada jugador, pases, remates, goles y saques."""
    rng = np.random.default_rng(semilla)
    a_px, caja, _, _ = camara()
    a_cancha, alto_px = camara.a_cancha, camara.alto_px
    v = verdad if verdad is not None else {}
    v.update(pos={}, pases=[], robos=[], remates=[], goles=[], saques=[])

    def lado(eq, x):  # A defiende la izquierda
        return x if eq == 'A' else L - x

    equipo = {e: [Jugador(e, e, (lado(e, bx), by), rng) for bx, by in ROMBO] for e in ('A', 'B')}
    arqueros = {'A': Jugador('A', 'arqA', (1.2, 10), rng), 'B': Jugador('B', 'arqB', (L - 1.2, 10), rng)}
    suplentes = {e: Jugador(e, e, (lado(e, 14), A + 0.8), rng) for e in ('A', 'B')}
    for sp in suplentes.values():
        sp.en_cancha = False
    arbitros = [Jugador('-', 'arb', (12, -0.7), rng), Jugador('-', 'arb', (28, A + 0.7), rng)]
    for e, dorsales in (('A', (4, 7, 10, 9)), ('B', (3, 8, 11, 6))):
        for j, d in zip(equipo[e], dorsales):
            j.dorsal = d
        arqueros[e].dorsal, suplentes[e].dorsal = 1, 14 if e == 'A' else 15
    rival_de = {'A': 'B', 'B': 'A'}

    todos_campo = lambda e: [j for j in equipo[e] if j.en_cancha]  # noqa: E731
    # el partido empieza con saque del medio del visitante (B)
    for e in ('A', 'B'):
        for j, (bx, by) in zip(equipo[e], ROMBO):
            j.p = np.array([lado(e, min(bx, 16) * 0.8 + 1), by], float)
    dueño = equipo['B'][3]
    dueño.p = np.array([L / 2 + 0.4, A / 2])
    pelota = np.array([L / 2, A / 2])
    parada = {'tipo': 'medio', 'equipo': 'B', 'lugar': pelota.copy(), 'pateador': dueño,
              't_colocar': 0.0, 't_patear': 2.5, 'inicio': True}
    vuelo = None   # (desde, hasta, t0, dur, destinatario, tipo)
    proxima_accion = 2.0
    cuadros = []
    cambio_hecho = {'A': False, 'B': False}

    def pase_a_compañero(t, de, rapido=False):
        comp = [j for j in todos_campo(de.eq) if j is not de]
        dest = comp[rng.integers(len(comp))]
        d = np.linalg.norm(dest.p - pelota)
        vel = rng.uniform(14, 18) if rapido else rng.uniform(9, 14)
        return (pelota.copy(), dest.p.copy(), t, max(0.3, d / vel), dest, 'pase')

    def formacion(e, j_idx):
        bx, by = ROMBO[j_idx]
        return np.array([lado(e, min(bx, 16) * 0.8 + 1), by], float)

    for k in range(int(segundos * FPS)):
        t = k / FPS
        dt = 1 / FPS
        # cambios: a los 40% y 65% del partido entra el suplente
        for e, cuando in (('A', 0.4), ('B', 0.65)):
            if (not cambio_hecho[e] and t >= cuando * segundos and vuelo is None and parada is None
                    and dueño.eq != e):
                sale = equipo[e][2]
                sale.en_cancha = False
                sp = suplentes[e]
                sp.en_cancha, sp.base = True, sale.base.copy()
                equipo[e][2] = sp
                cambio_hecho[e] = True
        visible_pelota = True
        # la pelota
        if parada:
            if t < parada['t_colocar']:
                pelota = parada['afuera']            # afuera, en la red o en la mano de alguien
                visible_pelota = parada.get('se_ve_afuera', False)
            elif t < parada['t_patear']:
                pelota = parada['lugar']             # quieta donde se saca
            else:
                pat = parada['pateador']
                dueño = pat
                v['saques'].append({'t': round(t, 2), 'tipo': parada['tipo'], 'equipo': parada['equipo'],
                                    'inicio': parada.get('inicio', False)})
                vuelo = pase_a_compañero(t, pat, rapido=parada['tipo'] == 'arco')
                vuelo = (*vuelo[:5], 'saque')
                parada = None
        elif vuelo:
            p0, p1, t0, dur, dest, tipo = vuelo
            r = min(1.0, (t - t0) / dur)
            pelota = p0 + (p1 - p0) * r
            if r >= 1.0:
                vuelo = None
                if tipo in ('pase', 'saque', 'robo'):
                    if tipo != 'robo':
                        v['pases'].append({'t': round(t0, 2), 't_fin': round(t, 2), 'equipo': dest.eq,
                                           'de': dueño.clave, 'a': dest.clave, 'saque': tipo == 'saque'})
                    dueño = dest
                    # en futsal muchos pases son de primera
                    proxima_accion = t + (rng.uniform(0.1, 0.3) if rng.random() < 0.3 else rng.uniform(1.2, 3.5))
                elif tipo == 'gol':
                    eq = rival_de[dest.eq]
                    v['goles'].append({'t': round(t, 2), 'equipo': eq})
                    # festejo y saque del medio del que lo recibió
                    pat = equipo[dest.eq][3]
                    parada = {'tipo': 'medio', 'equipo': dest.eq, 'lugar': np.array([L / 2, A / 2]), 'pateador': pat,
                              'afuera': pelota.copy(), 't_colocar': t + rng.uniform(12, 20)}
                    parada['t_patear'] = parada['t_colocar'] + rng.uniform(3, 6)
                elif tipo == 'atajada':
                    dueño = dest
                    proxima_accion = t + rng.uniform(1.5, 3)
                    if rng.random() < 0.6:
                        # el arquero se queda con la pelota y saca rápido con la mano
                        parada = {'tipo': 'arco_mano', 'equipo': dest.eq, 'lugar': pelota.copy(), 'pateador': dest,
                                  'afuera': pelota.copy(), 'se_ve_afuera': True, 't_colocar': t,
                                  't_patear': t + rng.uniform(1.5, 3.5)}
                elif tipo in ('afuera_lateral', 'afuera_fondo'):
                    dueño_previo = dueño
                    if tipo == 'afuera_lateral':
                        lugar = np.array([np.clip(pelota[0], 1, L - 1), 0.1 if pelota[1] < A / 2 else A - 0.1])
                        eq = rival_de[dueño_previo.eq]
                        tipo_saque = 'lateral'
                    else:
                        # por el fondo: corner si la tocó el arquero, si no saque de arco
                        arco_izq = pelota[0] < L / 2
                        defensor = 'A' if arco_izq else 'B'
                        if rng.random() < 0.5:
                            tipo_saque, eq = 'corner', rival_de[defensor]
                            lugar = np.array([0.1 if arco_izq else L - 0.1, 0.1 if pelota[1] < A / 2 else A - 0.1])
                        else:
                            tipo_saque, eq = 'arco', defensor
                            lugar = np.array([1.5 if arco_izq else L - 1.5, A / 2 + rng.uniform(-2, 2)])
                    if tipo_saque == 'arco':
                        pat = arqueros[eq]
                    else:
                        pat = min(todos_campo(eq), key=lambda j: np.linalg.norm(j.p - lugar))
                    parada = {'tipo': tipo_saque, 'equipo': eq, 'lugar': lugar, 'pateador': pat,
                              'afuera': pelota.copy(), 't_colocar': t + rng.uniform(1.5, 3.5)}
                    parada['t_patear'] = parada['t_colocar'] + rng.uniform(1.5, 3.0)
        else:
            pelota = dueño.p + np.array([0.35 if dueño.eq == 'A' else -0.35, 0.0])
            if t >= proxima_accion:
                rival = rival_de[dueño.eq]
                arco_rival = np.array([lado(dueño.eq, L), A / 2])
                dist_arco = np.linalg.norm(arco_rival - dueño.p)
                if dueño.cam.startswith('arq'):                   # el arquero la saca rápido a un compañero
                    vuelo = pase_a_compañero(t, dueño, rapido=True)
                elif dist_arco < 15 and rng.random() < 0.35:   # remate
                    r = rng.random()
                    vel = rng.uniform(17, 24)
                    if r < 0.3:
                        destino = arco_rival + np.array([lado(dueño.eq, 0.6) - lado(dueño.eq, 0), rng.uniform(-1.3, 1.3)])
                        tipo = 'gol'
                    elif r < 0.7:
                        destino = arco_rival + np.array([0, rng.uniform(-1.3, 1.3)])
                        tipo = 'atajada'
                    else:
                        destino = arco_rival + np.array([lado(dueño.eq, 2.5) - lado(dueño.eq, 0), rng.choice([-1, 1]) * rng.uniform(2.5, 5)])
                        tipo = 'afuera_fondo'
                    v['remates'].append({'t': round(t, 2), 'equipo': dueño.eq, 'de': dueño.clave, 'resultado': tipo})
                    vuelo = (pelota.copy(), destino, t, np.linalg.norm(destino - pelota) / vel, arqueros[rival], tipo)
                elif rng.random() < 0.2:                    # se la roban
                    dest = min(todos_campo(rival), key=lambda j: np.linalg.norm(j.p - dueño.p))
                    v['robos'].append({'t': round(t, 2), 'equipo': rival})
                    vuelo = (pelota.copy(), dest.p.copy(), t, 0.4, dest, 'robo')
                elif rng.random() < 0.1:                    # pase que se va por la banda
                    y_fuera = -1.6 if pelota[1] < A / 2 else A + 1.6
                    destino = np.array([np.clip(pelota[0] + rng.uniform(-6, 6), 1, L - 1), y_fuera])
                    vuelo = (pelota.copy(), destino, t, np.linalg.norm(destino - pelota) / 10, dueño, 'afuera_lateral')
                else:                                       # pase
                    comp = [j for j in todos_campo(dueño.eq) if j is not dueño] + ([arqueros[dueño.eq]] if rng.random() < .1 else [])
                    dest = comp[rng.integers(len(comp))]
                    d = np.linalg.norm(dest.p - pelota)
                    vuelo = (pelota.copy(), dest.p.copy(), t, max(0.3, d / rng.uniform(9, 14)), dest, 'pase')
        # los jugadores: el bloque se corre con la pelota; el más cercano rival presiona
        en_medio = parada is not None and parada['tipo'] == 'medio'
        for e in ('A', 'B'):
            ataca = dueño.eq == e
            corrimiento = (pelota[0] - L / 2) * 0.45 + (lado(e, 5) - lado(e, 0)) * (1.2 if ataca else -0.8)
            presiona = None if (ataca or parada) else min(todos_campo(e), key=lambda j: np.linalg.norm(j.p - pelota))
            for idx, j in enumerate(todos_campo(e)):
                objetivo = j.base + np.array([corrimiento, (pelota[1] - A / 2) * 0.25])
                vmax = 5.5
                if en_medio:
                    objetivo, vmax = formacion(e, idx), 3.0       # cada uno a su mitad
                if parada and j is parada['pateador']:
                    lug = parada['lugar']
                    objetivo, vmax = lug + np.array([0.4 if e == 'B' else -0.4, 0]), 6.0
                elif j is presiona:
                    objetivo, vmax = pelota.copy(), 7.2
                elif j is dueño and not vuelo and not parada:
                    objetivo = j.p + np.array([1.5 if e == 'A' else -1.5, rng.normal(0, 1)])
                    vmax = 4.5
                objetivo = np.clip(objetivo, [0.5, 0.5], [L - 0.5, A - 0.5])
                if parada and j is parada['pateador'] and np.linalg.norm(objetivo - j.p) < 0.3:
                    j.v = np.zeros(2)
                    continue
                des = (objetivo - j.p) * 1.2 + rng.normal(0, 0.6, 2)
                n = np.linalg.norm(des)
                if n > vmax:
                    des *= vmax / n
                j.v = 0.8 * j.v + 0.2 * des
                j.p = j.p + j.v * dt
        for e, g in arqueros.items():
            gx = lado(e, 1.2 + 0.08 * abs(pelota[0] - lado(e, 0)))
            obj = np.array([min(gx, L - 0.8) if e == 'B' else max(gx, 0.8), A / 2 + (pelota[1] - A / 2) * 0.25])
            if parada and g is parada['pateador']:
                obj = parada['lugar'] + np.array([0.3 if e == 'B' else -0.3, 0])
            elif dueño is g and not vuelo:
                obj = g.p
            g.p = g.p + np.clip(obj - g.p, -0.4, 0.4)
        for sp in suplentes.values():
            if not sp.en_cancha:
                sp.p = np.array([sp.p[0] + 0.05 * np.sin(t / 3), sp.p[1]])
        for i, r in enumerate(arbitros):  # siguen la jugada por afuera de la banda, a paso de árbitro
            obj_x = np.clip(pelota[0] + (4 if i else -4), 4, L - 4)
            r.p = np.array([r.p[0] + np.clip(obj_x - r.p[0], -0.3, 0.3), r.p[1]])
        # lo que "ve" el detector
        visibles = [*equipo['A'], *equipo['B'], *arqueros.values(), *arbitros,
                    *[sp for sp in suplentes.values() if not sp.en_cancha]]
        for j in [*equipo['A'], *equipo['B'], *arqueros.values()]:
            v['pos'].setdefault(j.clave, []).append((t, float(j.p[0]), float(j.p[1])))
        personas = []
        for j in visibles:
            # a veces alguien queda tapado unos segundos (detrás de otro, de un poste, de la red)
            if t >= getattr(j, 'tapado_hasta', -1) and j.cam in ('A', 'B') and rng.random() < 0.0012:
                j.tapado_hasta = t + rng.uniform(4.5, 7)
            if t < getattr(j, 'tapado_hasta', -1) or rng.random() < 0.04:
                continue
            if ruido:
                # el detector marca el pie de la caja con error: bamboleo de la zancada y, a veces,
                # la caja cortada (piernas tapadas), que sube el pie y lo "aleja" de la cámara
                j.ruido = 0.6 * j.ruido + rng.normal(0, RUIDO_PX * 0.8, 2)
                u, vv = a_px(*j.p) + j.ruido
                cj = caja(*j.p, pie=(u, vv))          # la cabeza queda donde está
                if rng.random() < (CORTADA_ARQ_P if j.cam.startswith('arq') else CORTADA_P):
                    vv -= rng.uniform(0.15, 0.4) * alto_px(j.p[1])   # sólo sube el pie
                    cj[3] = vv
                x, y = a_cancha(u, vv)
            else:
                x, y = j.p + rng.normal(0, 0.06, 2)
                cj = caja(x, y)
            personas.append({'caja': [float(q) for q in cj], 'conf': 0.8, 'x': float(x), 'y': float(y),
                             'color': [float(q) for q in np.array(LAB[j.cam]) + rng.normal(0, 5, 3)],
                             '_verdad': j.clave})
        pelotas = []
        alto_vuelo = vuelo is not None and vuelo[5] == 'pase' and np.linalg.norm(vuelo[1] - vuelo[0]) > 12
        dentro = -1 <= pelota[0] <= L + 1 and -1 <= pelota[1] <= A + 1
        if visible_pelota and dentro and rng.random() < (0.55 if alto_vuelo else 0.78):
            pelotas.append({'x': float(pelota[0] + rng.normal(0, .12)), 'y': float(pelota[1] + rng.normal(0, .12)),
                            'conf': float(rng.uniform(.35, .8))})
        pelotas.append({'x': C.PENAL, 'y': A / 2, 'conf': 0.85})        # el punto penal
        if rng.random() < 0.12:                                          # cabezas, luces
            pelotas.append({'x': float(rng.uniform(0, L)), 'y': float(rng.uniform(0, A)), 'conf': float(rng.uniform(.2, .5))})
        # lo que hay "de verdad" (sólo para dibujar el video simulado; el análisis no lo usa)
        real = [(float(j.p[0]), float(j.p[1]), j.cam, j.dorsal) for j in visibles]
        cuadros.append({'t': round(t, 2), 'frame': k, 'personas': personas, 'pelotas': pelotas,
                        '_real': real, '_pelota': [float(pelota[0]), float(pelota[1])]})
    return cuadros


def color_bgr(cam):
    import cv2
    return tuple(int(v) for v in cv2.cvtColor(np.uint8([[LAB[cam]]]), cv2.COLOR_LAB2BGR)[0, 0])  # LAB está en la escala de OpenCV


def video_simulado(cuadros, ruta):
    """Un video de mentira con lo que pasó "de verdad": cancha, jugadores con dorsal y pelota.
    Sirve para probar las fotos y los clips de la Revisión sin un partido filmado."""
    import cv2
    a_px, caja, cancha, img_pts = camara()
    fondo = np.full((TAM[1], TAM[0], 3), (40, 70, 45), np.uint8)
    cv2.fillPoly(fondo, [img_pts.astype(np.int32)], (60, 120, 70))
    cv2.polylines(fondo, [img_pts.astype(np.int32)], True, (235, 235, 235), 3, cv2.LINE_AA)
    medio = np.array([a_px(L / 2, 0), a_px(L / 2, A)], np.int32)
    cv2.line(fondo, tuple(medio[0]), tuple(medio[1]), (235, 235, 235), 3, cv2.LINE_AA)
    colores = {c: color_bgr(c) for c in LAB}
    vw = cv2.VideoWriter(ruta, cv2.VideoWriter_fourcc(*'mp4v'), FPS, TAM)
    for c in cuadros:
        img = fondo.copy()
        for x, y, cam, dorsal in sorted(c.get('_real', []), key=lambda r: r[1]):
            x1, y1, x2, y2 = (int(v) for v in caja(x, y))
            h = y2 - y1
            col = colores[cam]
            cv2.rectangle(img, (x1 + h // 10, y1 + int(h * .55)), (x2 - h // 10, y2), (30, 30, 30), -1)    # piernas
            cv2.rectangle(img, (x1, y1 + int(h * .18)), (x2, y1 + int(h * .58)), col, -1)               # camiseta
            cv2.circle(img, ((x1 + x2) // 2, y1 + int(h * .1)), max(4, int(h * .1)), (140, 170, 210), -1)  # cabeza
            if dorsal is not None:
                txt = str(dorsal)
                esc = h / 110
                (tw, th), _ = cv2.getTextSize(txt, cv2.FONT_HERSHEY_SIMPLEX, esc, 2)
                cv2.putText(img, txt, ((x1 + x2 - tw) // 2, y1 + int(h * .38) + th // 2), cv2.FONT_HERSHEY_SIMPLEX,
                            esc, (255, 255, 255), 2, cv2.LINE_AA)
        if c.get('_pelota'):
            u, v = a_px(*c['_pelota'])
            cv2.circle(img, (int(u), int(v) - 6), 7, (250, 250, 250), -1, cv2.LINE_AA)
        vw.write(img)
    vw.release()


def main():
    ap = argparse.ArgumentParser(description='Partido de futsal simulado para probar el Visor')
    ap.add_argument('--segundos', type=int, default=300)
    ap.add_argument('--semilla', type=int, default=7)
    ap.add_argument('--salida', default=os.path.join('..', 'visor', 'public', 'ejemplo', 'partido.json'))
    ap.add_argument('--video', help='Además, dibujar un video simulado acá y sacar de él las fotos de la Revisión')
    args = ap.parse_args()
    C.configurar(L, A)
    cuadros = simular(args.segundos, args.semilla)
    _, _, cancha, img = camara()
    cal = C.Calibracion(C.ajustar(img, cancha, TAM))
    roles, info_pelota, eventos, res_ev, filas, antes, sacados = AN.procesar(cuadros, FPS)
    res = AN.resumen(cuadros, filas, 0, cuadros[-1]['t'] - cuadros[0]['t'], {'antes': antes, 'sacados': sacados},
                     info_pelota, roles, cal, res_ev)
    meta = {'titulo': 'Partido de ejemplo (simulado)', 'simulado': True, 'video_fuente': None, 'desde': 0,
            'video_descargado': False, 'fps': FPS, 'largo': L, 'ancho': A, 'calibracion_error_m': cal.error_m}
    datos = EX.partido(meta, cuadros, roles, filas, eventos, res, EV.controles_en_juego(cuadros, res_ev), TAM)
    if args.video:
        import fotos as FO
        video_simulado(cuadros, args.video)
        n_fotos, n_clips = FO.agregar(datos, args.video, cuadros)
        print(f'Fotos: {n_fotos} de jugadores, {n_clips} jugadas en clip')
    os.makedirs(os.path.dirname(os.path.abspath(args.salida)), exist_ok=True)
    EX.guardar(args.salida, datos)
    print(f"Listo: {args.salida} · {len(filas)} seguimientos · {len(eventos)} eventos · "
          f"posesión {res_ev['posesion']} · pases {res_ev['pases']} · remates {res_ev['remates_candidatos']}")


if __name__ == '__main__':
    main()
