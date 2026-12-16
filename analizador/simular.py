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

    def a_px(x, y):
        q = H @ np.array([x, y, 1.0])
        return q[:2] / q[2]

    def caja(x, y):
        u, v = a_px(x, y)
        alto = 60 + 70 * (y / A)        # cerca se ve más grande
        return [u - alto * 0.22, v - alto, u + alto * 0.22, v]
    return a_px, caja, cancha, img


class Jugador:
    def __init__(self, equipo, camiseta, base, rng):
        self.eq, self.cam, self.base = equipo, camiseta, np.array(base, float)
        self.p = np.array(base, float) + rng.normal(0, 1, 2)
        self.v = np.zeros(2)
        self.en_cancha = True
        self.dorsal = None


def simular(segundos=300, semilla=7):
    rng = np.random.default_rng(semilla)
    a_px, caja, _, _ = camara()

    def lado(eq, x):  # A defiende la izquierda
        return x if eq == 'A' else L - x

    equipo = {e: [Jugador(e, e, (lado(e, bx), by), rng) for bx, by in ROMBO] for e in ('A', 'B')}
    arqueros = {'A': Jugador('A', 'arqA', (1.2, 10), rng), 'B': Jugador('B', 'arqB', (L - 1.2, 10), rng)}
    suplentes = {e: Jugador(e, e, (lado(e, 14), A + 0.8), rng) for e in ('A', 'B')}
    for s in suplentes.values():
        s.en_cancha = False
    arbitros = [Jugador('-', 'arb', (12, -0.7), rng), Jugador('-', 'arb', (28, A + 0.7), rng)]
    for e, dorsales in (('A', (4, 7, 10, 9)), ('B', (3, 8, 11, 6))):
        for j, d in zip(equipo[e], dorsales):
            j.dorsal = d
        arqueros[e].dorsal, suplentes[e].dorsal = 1, 14 if e == 'A' else 15

    todos_campo = lambda e: [j for j in equipo[e] if j.en_cancha]  # noqa: E731
    dueño = equipo['A'][0]
    pelota = dueño.p.copy()
    vuelo = None   # (desde, hasta, t0, dur, destinatario, tipo)
    proxima_accion = 2.0
    cuadros = []
    cambio_hecho = {'A': False, 'B': False}

    for k in range(int(segundos * FPS)):
        t = k / FPS
        dt = 1 / FPS
        # cambios: a los 40% y 65% del partido entra el suplente
        for e, cuando in (('A', 0.4), ('B', 0.65)):
            if not cambio_hecho[e] and t >= cuando * segundos and vuelo is None and dueño.eq != e:
                sale = equipo[e][2]
                sale.en_cancha = False
                s = suplentes[e]
                s.en_cancha, s.base = True, sale.base.copy()
                equipo[e][2] = s
                cambio_hecho[e] = True
        # la pelota
        if vuelo:
            p0, p1, t0, dur, dest, tipo = vuelo
            r = min(1.0, (t - t0) / dur)
            pelota = p0 + (p1 - p0) * r
            if r >= 1.0:
                dueño, vuelo = dest, None
                proxima_accion = t + rng.uniform(1.2, 3.5)
        else:
            pelota = dueño.p + np.array([0.35 if dueño.eq == 'A' else -0.35, 0.0])
            if t >= proxima_accion:
                rival = 'B' if dueño.eq == 'A' else 'A'
                arco_rival = np.array([lado(dueño.eq, L), A / 2])
                dist_arco = np.linalg.norm(arco_rival - dueño.p)
                if dist_arco < 15 and rng.random() < 0.35:   # remate
                    destino = arco_rival + np.array([0, rng.uniform(-1.3, 1.3)])
                    dest = arqueros[rival]
                    vuelo = (pelota.copy(), destino, t, np.linalg.norm(destino - pelota) / rng.uniform(17, 24), dest, 'remate')
                elif rng.random() < 0.2:                    # se la roban
                    dest = min(todos_campo(rival), key=lambda j: np.linalg.norm(j.p - dueño.p))
                    vuelo = (pelota.copy(), dest.p.copy(), t, 0.4, dest, 'robo')
                else:                                       # pase
                    comp = [j for j in todos_campo(dueño.eq) if j is not dueño] + ([arqueros[dueño.eq]] if rng.random() < .1 else [])
                    dest = comp[rng.integers(len(comp))]
                    d = np.linalg.norm(dest.p - pelota)
                    vuelo = (pelota.copy(), dest.p.copy(), t, max(0.3, d / rng.uniform(9, 14)), dest, 'pase')
        # los jugadores: el bloque se corre con la pelota; el más cercano rival presiona
        for e in ('A', 'B'):
            ataca = dueño.eq == e
            corrimiento = (pelota[0] - L / 2) * 0.45 + (lado(e, 5) - lado(e, 0)) * (1.2 if ataca else -0.8)
            presiona = None if ataca else min(todos_campo(e), key=lambda j: np.linalg.norm(j.p - pelota))
            for j in todos_campo(e):
                objetivo = j.base + np.array([corrimiento, (pelota[1] - A / 2) * 0.25])
                vmax = 5.5
                if j is presiona:
                    objetivo, vmax = pelota.copy(), 7.2
                if j is dueño and not vuelo:
                    objetivo = j.p + np.array([1.5 if e == 'A' else -1.5, rng.normal(0, 1)])
                    vmax = 4.5
                objetivo = np.clip(objetivo, [0.5, 0.5], [L - 0.5, A - 0.5])
                des = (objetivo - j.p) * 1.2 + rng.normal(0, 0.6, 2)
                n = np.linalg.norm(des)
                if n > vmax:
                    des *= vmax / n
                j.v = 0.8 * j.v + 0.2 * des
                j.p = j.p + j.v * dt
        for e, g in arqueros.items():
            gx = lado(e, 1.2 + 0.08 * abs(pelota[0] - lado(e, 0)))
            obj = np.array([min(gx, L - 0.8) if e == 'B' else max(gx, 0.8), A / 2 + (pelota[1] - A / 2) * 0.25])
            if dueño is g and not vuelo:
                obj = g.p
            g.p = g.p + np.clip(obj - g.p, -0.4, 0.4)
        for s in suplentes.values():
            if not s.en_cancha:
                s.p = np.array([s.p[0] + 0.05 * np.sin(t / 3), s.p[1]])
        for i, r in enumerate(arbitros):  # siguen la jugada por afuera de la banda, a paso de árbitro
            obj_x = np.clip(pelota[0] + (4 if i else -4), 4, L - 4)
            r.p = np.array([r.p[0] + np.clip(obj_x - r.p[0], -0.3, 0.3), r.p[1]])
        # lo que "ve" el detector
        visibles = [*equipo['A'], *equipo['B'], *arqueros.values(), *arbitros,
                    *[s for s in suplentes.values() if not s.en_cancha]]
        personas = []
        for j in visibles:
            # a veces alguien queda tapado unos segundos (detrás de otro, de un poste, de la red)
            if t >= getattr(j, 'tapado_hasta', -1) and j.cam in ('A', 'B') and rng.random() < 0.0012:
                j.tapado_hasta = t + rng.uniform(4.5, 7)
            if t < getattr(j, 'tapado_hasta', -1) or rng.random() < 0.04:
                continue
            x, y = j.p + rng.normal(0, 0.06, 2)
            personas.append({'caja': [float(v) for v in caja(x, y)], 'conf': 0.8, 'x': float(x), 'y': float(y),
                             'color': [float(v) for v in np.array(LAB[j.cam]) + rng.normal(0, 5, 3)],
                             '_verdad': f'{j.cam}-{j.dorsal}-{id(j) % 1000}'})
        pelotas = []
        alto_vuelo = vuelo is not None and vuelo[5] == 'pase' and np.linalg.norm(vuelo[1] - vuelo[0]) > 12
        if rng.random() < (0.55 if alto_vuelo else 0.78):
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
    datos = EX.partido(meta, cuadros, roles, filas, eventos, res, EV.controles(cuadros), TAM)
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
