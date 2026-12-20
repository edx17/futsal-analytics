"""La cancha de futsal: medidas, dibujo 2D y calibración contra el video.

Sistema de coordenadas (en metros), tal como se ve la cancha en el video:
  X de 0 a LARGO, de izquierda a derecha.
  Y de 0 a ANCHO, desde la banda LEJANA (arriba en la imagen) a la CERCANA (abajo).

Las marcas siguen el reglamento de futsal (FIFA): las medidas del rectángulo cambian
de cancha en cancha (largo 25-42 m, ancho 15-25 m), pero las marcas no: círculo central
de 3 m, área de cuartos de círculo de 6 m desde cada palo, arco de 3 m, punto penal a
6 m y doble penal a 10 m. Por eso todo se calcula a partir de LARGO y ANCHO.
"""
import json

import cv2
import numpy as np

LARGO, ANCHO = 40.0, 20.0

RADIO_CIRCULO = 3.0
RADIO_AREA = 6.0
MEDIO_ARCO = 1.5          # el arco mide 3 m entre palos
PENAL, DOBLE_PENAL = 6.0, 10.0
ZONA_CAMBIOS = (5.0, 10.0)  # desde la mitad de cancha, sobre la banda de los bancos


def configurar(largo=40.0, ancho=20.0):
    """Cambia las medidas de la cancha (medila si podés: 2 m de error en el largo son 5% en las distancias)."""
    global LARGO, ANCHO
    largo, ancho = float(largo), float(ancho)
    if not (25 <= largo <= 42 and 15 <= ancho <= 25 and largo > ancho):
        raise ValueError(f'Medidas fuera del reglamento de futsal: {largo} x {ancho} m '
                         '(largo 25-42 m, ancho 15-25 m)')
    LARGO, ANCHO = largo, ancho


# ── PUNTOS DE CALIBRACIÓN ───────────────────────────────────────────────────
def puntos():
    """Los puntos que se pueden marcar: (nombre, (x, y), grupo). Ordenados de más a menos útiles."""
    L, A = LARGO, ANCHO
    c = A / 2
    p = [
        ('Esquina lejana IZQUIERDA', (0, 0), 'Bordes'),
        ('Mitad de cancha, banda LEJANA', (L / 2, 0), 'Bordes'),
        ('Esquina lejana DERECHA', (L, 0), 'Bordes'),
        ('Esquina cercana DERECHA', (L, A), 'Bordes'),
        ('Mitad de cancha, banda CERCANA', (L / 2, A), 'Bordes'),
        ('Esquina cercana IZQUIERDA', (0, A), 'Bordes'),
        ('Centro de la cancha', (L / 2, c), 'Centro'),
        ('Círculo central, punto de ARRIBA', (L / 2, c - RADIO_CIRCULO), 'Centro'),
        ('Círculo central, punto de ABAJO', (L / 2, c + RADIO_CIRCULO), 'Centro'),
        ('Círculo central, punto IZQUIERDO', (L / 2 - RADIO_CIRCULO, c), 'Centro'),
        ('Círculo central, punto DERECHO', (L / 2 + RADIO_CIRCULO, c), 'Centro'),
        ('Punto penal IZQUIERDO (6 m)', (PENAL, c), 'Penales'),
        ('Punto penal DERECHO (6 m)', (L - PENAL, c), 'Penales'),
        ('Doble penal IZQUIERDO (10 m)', (DOBLE_PENAL, c), 'Penales'),
        ('Doble penal DERECHO (10 m)', (L - DOBLE_PENAL, c), 'Penales'),
    ]
    for lado, x0, s in (('IZQUIERDA', 0.0, 1), ('DERECHA', L, -1)):
        g = f'Área {lado.lower()}'
        p += [
            (f'Arco {lado}: base del palo de ARRIBA', (x0, c - MEDIO_ARCO), g),
            (f'Arco {lado}: base del palo de ABAJO', (x0, c + MEDIO_ARCO), g),
            (f'Área {lado}: donde toca la línea de fondo ARRIBA', (x0, c - MEDIO_ARCO - RADIO_AREA), g),
            (f'Área {lado}: donde toca la línea de fondo ABAJO', (x0, c + MEDIO_ARCO + RADIO_AREA), g),
            (f'Área {lado}: punta de ARRIBA de la recta', (x0 + s * RADIO_AREA, c - MEDIO_ARCO), g),
            (f'Área {lado}: punta de ABAJO de la recta', (x0 + s * RADIO_AREA, c + MEDIO_ARCO), g),
        ]
    for banda, y in (('LEJANA', 0.0), ('CERCANA', A)):
        g = f'Zona de cambios banda {banda.lower()}'
        a, b = ZONA_CAMBIOS
        p += [
            (f'Zona de cambios {banda}, izquierda: marca a {b:.0f} m de la mitad', (L / 2 - b, y), g),
            (f'Zona de cambios {banda}, izquierda: marca a {a:.0f} m de la mitad', (L / 2 - a, y), g),
            (f'Zona de cambios {banda}, derecha: marca a {a:.0f} m de la mitad', (L / 2 + a, y), g),
            (f'Zona de cambios {banda}, derecha: marca a {b:.0f} m de la mitad', (L / 2 + b, y), g),
        ]
    return [(n, (float(x), float(y)), g) for n, (x, y), g in p]


# ── LÍNEAS ──────────────────────────────────────────────────────────────────
def _densificar(linea, paso=0.25):
    """Agrega puntos intermedios: con lente gran angular una recta se ve curva."""
    out = [linea[0]]
    for (x0, y0), (x1, y1) in zip(linea, linea[1:]):
        n = max(1, int(np.ceil(np.hypot(x1 - x0, y1 - y0) / paso)))
        out += [(x0 + (x1 - x0) * k / n, y0 + (y1 - y0) * k / n) for k in range(1, n + 1)]
    return out


def _circulo(cx, cy, r, a0=0.0, a1=2 * np.pi, paso=0.1):
    n = max(4, int(np.ceil(abs(a1 - a0) * r / paso)))
    return [(cx + r * np.cos(a), cy + r * np.sin(a)) for a in np.linspace(a0, a1, n + 1)]


def lineas_cancha():
    """Las líneas pintadas en el piso, como listas de puntos en metros."""
    L, A = LARGO, ANCHO
    c = A / 2
    lineas = [
        _densificar([(0, 0), (L, 0), (L, A), (0, A), (0, 0)]),
        _densificar([(L / 2, 0), (L / 2, A)]),
        _circulo(L / 2, c, RADIO_CIRCULO),
    ]
    # Áreas: cuartos de círculo de 6 m desde cada palo, unidos por una recta de 3 m.
    for x0, s in ((0.0, 1), (L, -1)):
        arco = [(x0 + s * RADIO_AREA * np.cos(a), c - MEDIO_ARCO + RADIO_AREA * np.sin(a))
                for a in np.linspace(-np.pi / 2, 0, 40)]
        arco += [(x0 + s * RADIO_AREA * np.cos(a), c + MEDIO_ARCO + RADIO_AREA * np.sin(a))
                 for a in np.linspace(0, np.pi / 2, 40)]
        lineas.append(arco)
        for d in (PENAL, DOBLE_PENAL):
            lineas.append(_circulo(x0 + s * d, c, 0.12, paso=0.05))
    # Arcos de esquina (25 cm).
    for x0, y0, a0 in ((0, 0, 0), (L, 0, np.pi / 2), (L, A, np.pi), (0, A, 3 * np.pi / 2)):
        lineas.append(_circulo(x0, y0, 0.25, a0, a0 + np.pi / 2, paso=0.05))
    return lineas


def arcos_radar():
    """Los arcos (3 m x 1 m de profundidad aprox.) detrás de cada línea de fondo, sólo para el radar."""
    c = ANCHO / 2
    return [[(0, c - MEDIO_ARCO), (-1, c - MEDIO_ARCO), (-1, c + MEDIO_ARCO), (0, c + MEDIO_ARCO)],
            [(LARGO, c - MEDIO_ARCO), (LARGO + 1, c - MEDIO_ARCO), (LARGO + 1, c + MEDIO_ARCO), (LARGO, c + MEDIO_ARCO)]]


# ── LENTE (gran angular) ────────────────────────────────────────────────────
# Modelo de división de un parámetro: p_sin = centro + (p_con - centro) / (1 + k1 * r²),
# con r normalizado por la media diagonal. k1 < 0 corrige el efecto "barril" de las
# cámaras de acción. Es el modelo más simple que se puede estimar con los mismos
# puntos de la calibración, sin tablero de ajedrez.
class Lente:
    def __init__(self, k1=0.0, tam=None):
        self.k1 = float(k1 or 0.0)
        if tam:
            w, h = tam
            self.c = np.array([w / 2, h / 2], np.float64)
            self.s = float(np.hypot(w, h) / 2)
        else:
            self.c, self.s, self.k1 = np.zeros(2), 1.0, 0.0

    def sacar(self, px):
        """Píxel del video -> píxel sin deformación."""
        px = np.asarray(px, np.float64).reshape(-1, 2)
        if self.k1 == 0:
            return px
        d = (px - self.c) / self.s
        r2 = (d ** 2).sum(1, keepdims=True)
        return self.c + d / (1 + self.k1 * r2) * self.s

    def poner(self, pu):
        """Píxel sin deformación -> píxel del video (inversa exacta del modelo)."""
        pu = np.asarray(pu, np.float64).reshape(-1, 2)
        if self.k1 == 0:
            return pu
        d = (pu - self.c) / self.s
        ru = np.hypot(d[:, 0], d[:, 1])
        k = self.k1
        disc = 1 - 4 * k * ru ** 2
        with np.errstate(invalid='ignore', divide='ignore'):
            rd = np.where(ru < 1e-12, ru, (1 - np.sqrt(np.where(disc >= 0, disc, np.nan))) / (2 * k * ru))
            f = np.where(ru < 1e-12, 1.0, rd / ru)
        return self.c + d * f[:, None] * self.s


# ── CALIBRACIÓN ─────────────────────────────────────────────────────────────
def _ajustar_H(img_u, cancha):
    H, _ = cv2.findHomography(np.float64(img_u), np.float64(cancha), 0)
    return H


def _proyectar(H, pts, signo=0):
    """Aplica la homografía. Con `signo` (el de los puntos calibrados) marca como NaN lo que
    queda del otro lado del horizonte, que no puede ser un punto del piso."""
    pts = np.asarray(pts, np.float64).reshape(-1, 2)
    if len(pts) == 0:
        return np.zeros((0, 2))
    q = np.c_[pts, np.ones(len(pts))] @ H.T
    with np.errstate(invalid='ignore', divide='ignore'):
        out = q[:, :2] / q[:, 2:3]
    if signo:
        out[q[:, 2] * signo <= 0] = np.nan
    return out


def _signo(H, pts):
    q = np.c_[np.asarray(pts, np.float64).reshape(-1, 2), np.ones(len(pts))] @ H.T
    return 1.0 if np.median(q[:, 2]) > 0 else -1.0


def errores_dejando_uno(img_u, cancha):
    """Error de cada punto cuando se calibra SIN él (en metros). Es la forma honesta de
    medir la calibración: el error con todos los puntos adentro siempre da chico."""
    img_u, cancha = np.float64(img_u), np.float64(cancha)
    n = len(img_u)
    if n < 5:
        return None
    errs = np.full(n, np.nan)
    for i in range(n):
        m = np.arange(n) != i
        H = _ajustar_H(img_u[m], cancha[m])
        if H is None:
            continue
        errs[i] = float(np.linalg.norm(_proyectar(H, img_u[i:i + 1])[0] - cancha[i]))
    return errs


def ajustar(img_pts, cancha_pts, tam=None, probar_lente=True):
    """Calcula la calibración. Con 6 puntos o más y el tamaño del video, prueba también
    corregir la deformación del lente y se queda con eso sólo si mejora de verdad."""
    img_pts, cancha_pts = np.float64(img_pts), np.float64(cancha_pts)
    if len(img_pts) < 4:
        return None

    def rms(k):
        e = errores_dejando_uno(Lente(k, tam).sacar(img_pts), cancha_pts)
        return np.inf if e is None or np.isnan(e).any() else float(np.sqrt(np.mean(e ** 2)))

    k1 = 0.0
    if probar_lente and tam and len(img_pts) >= 6:
        base = rms(0.0)
        grilla = np.round(np.arange(-0.5, 0.501, 0.01), 3)
        valores = [rms(k) for k in grilla]
        mejor = int(np.argmin(valores))
        if np.isfinite(valores[mejor]) and valores[mejor] < 0.85 * base:
            k1 = float(grilla[mejor])
    lente = Lente(k1, tam)
    H = _ajustar_H(lente.sacar(img_pts), cancha_pts)
    if H is None or not np.isfinite(H).all():
        return None
    errs = errores_dejando_uno(lente.sacar(img_pts), cancha_pts)
    return {
        'img': img_pts.tolist(), 'cancha': cancha_pts.tolist(), 'tam_video': list(tam) if tam else None,
        'largo': LARGO, 'ancho': ANCHO, 'k1': k1,
        'error_m': None if errs is None else round(float(np.sqrt(np.nanmean(errs ** 2))), 3),
        'errores_por_punto_m': None if errs is None else [round(float(e), 3) for e in errs],
    }


class Calibracion:
    """Pasa de píxeles del video a metros de la cancha y al revés (con la corrección del lente)."""

    def __init__(self, d):
        self.d = d
        self.lente = Lente(d.get('k1', 0.0), d.get('tam_video'))
        self.H = _ajustar_H(self.lente.sacar(d['img']), d['cancha'])
        if self.H is None:
            raise ValueError('Con esos puntos no se puede calibrar (¿están todos en una línea?).')
        self.Hinv = np.linalg.inv(self.H)
        self.signo_img = _signo(self.H, self.lente.sacar(d['img']))
        self.signo_cancha = _signo(self.Hinv, d['cancha'])
        self.error_m = d.get('error_m')

    def a_cancha(self, px):
        px = np.asarray(px, np.float64).reshape(-1, 2)
        if len(px) == 0:
            return np.zeros((0, 2), np.float32)
        return _proyectar(self.H, self.lente.sacar(px), self.signo_img).astype(np.float32)

    def a_imagen(self, pts):
        pts = np.asarray(pts, np.float64).reshape(-1, 2)
        if len(pts) == 0:
            return np.zeros((0, 2))
        return self.lente.poner(_proyectar(self.Hinv, pts, self.signo_cancha))


def homografia(calib):
    """Compatibilidad: devuelve un objeto Calibracion."""
    return Calibracion(calib)


def a_cancha(cal, pts):
    """Compatibilidad: píxeles -> metros."""
    return cal.a_cancha(pts)


def cargar_calib(ruta):
    with open(ruta, encoding='utf-8') as fh:
        d = json.load(fh)
    if d.get('largo') and d.get('ancho'):
        configurar(d['largo'], d['ancho'])
    return d


def guardar_calib(ruta, calib):
    with open(ruta, 'w', encoding='utf-8') as fh:
        json.dump(calib, fh, indent=1, ensure_ascii=False)


def _polilinea_img(cal, linea):
    """Proyecta una línea de la cancha al video, cortándola donde sale de la imagen válida."""
    p = cal.a_imagen(linea)
    tramos, actual = [], []
    for q in p:
        if np.isfinite(q).all() and abs(q[0]) < 1e5 and abs(q[1]) < 1e5:
            actual.append(q)
        elif actual:
            tramos.append(actual)
            actual = []
    if actual:
        tramos.append(actual)
    return [np.array(t).round().astype(np.int32) for t in tramos if len(t) > 1]


def dibujar_sobre_video(img, cal, color=(0, 255, 255), grosor=2):
    """Proyecta las líneas de la cancha sobre el cuadro del video (para verificar la calibración)."""
    out = img.copy()
    for linea in lineas_cancha():
        for t in _polilinea_img(cal, linea):
            cv2.polylines(out, [t], False, color, grosor, cv2.LINE_AA)
    return out


class Radar:
    """Dibuja la cancha vista desde arriba."""

    def __init__(self, ancho_px=1280, margen=40):
        self.m = margen
        self.esc = (ancho_px - 2 * margen) / LARGO
        self.w = ancho_px
        self.h = int(ANCHO * self.esc + 2 * margen)
        self.fondo = np.full((self.h, self.w, 3), (28, 70, 36), np.uint8)
        for linea in lineas_cancha():
            cv2.polylines(self.fondo, [self.px(linea)], False, (235, 235, 235), 2, cv2.LINE_AA)
        for arco in arcos_radar():
            cv2.polylines(self.fondo, [self.px(arco)], False, (235, 235, 235), 2, cv2.LINE_AA)

    def px(self, pts):
        pts = np.asarray(pts, dtype=np.float32).reshape(-1, 2)
        return (pts * self.esc + self.m).astype(np.int32)

    def lienzo(self):
        return self.fondo.copy()


# ── VENTANA DE CALIBRACIÓN ──────────────────────────────────────────────────
def _mini_cancha(objetivo, marcados_xy, ancho=300):
    """Cancha chica con el punto pedido resaltado, para no confundir izquierda/derecha."""
    r = Radar(ancho, margen=12)
    img = r.lienzo()
    for xy in marcados_xy:
        cv2.circle(img, tuple(int(v) for v in r.px([xy])[0]), 4, (0, 200, 0), -1, cv2.LINE_AA)
    if objetivo is not None:
        p = tuple(int(v) for v in r.px([objetivo])[0])
        cv2.circle(img, p, 9, (0, 255, 255), 2, cv2.LINE_AA)
        cv2.circle(img, p, 3, (0, 255, 255), -1, cv2.LINE_AA)
    return img


def calibrar_interactivo(img, ruta_salida):
    """Ventana para marcar los puntos de la cancha. Devuelve el dict de calibración."""
    PUNTOS = puntos()
    alto, ancho = img.shape[:2]
    esc = min(1.0, 1500 / ancho, 850 / alto)
    base = cv2.resize(img, (int(ancho * esc), int(alto * esc)))
    marcados = []  # (indice_punto, (x, y) en px del video)
    estado = {'i': 0, 'clic': None}

    def on_mouse(ev, x, y, *_):
        if ev == cv2.EVENT_LBUTTONDOWN:
            estado['clic'] = (x / esc, y / esc)

    ventana = 'Calibrar cancha - VirtualClub'
    try:
        cv2.namedWindow(ventana, cv2.WINDOW_AUTOSIZE)
    except cv2.error:
        raise SystemExit('Este OpenCV no puede abrir ventanas (está instalado opencv-python-headless). '
                         'Cerrá y volvé a abrir el Analizador y tocá «Analizar»: lo arregla solo. '
                         'A mano: pip uninstall opencv-python-headless  y  pip install --force-reinstall --no-deps opencv-python')
    cv2.setMouseCallback(ventana, on_mouse)

    while True:
        vis = base.copy()
        for idx, (x, y) in marcados:
            cv2.circle(vis, (int(x * esc), int(y * esc)), 6, (0, 255, 0), -1)
            cv2.putText(vis, str(idx + 1), (int(x * esc) + 8, int(y * esc) - 8), cv2.FONT_HERSHEY_SIMPLEX, 0.6, (0, 255, 0), 2)
        i = estado['i']
        if i < len(PUNTOS):
            texto = f'{i + 1}/{len(PUNTOS)} [{PUNTOS[i][2]}]  Clic en: {PUNTOS[i][0]}'
        else:
            texto = 'No hay mas puntos: ENTER para terminar.'
        ayuda = 'S = no se ve   G = saltear el grupo   Z = deshacer   ENTER = terminar (min. 4, mejor 8+)   ESC = salir'
        cv2.rectangle(vis, (0, 0), (vis.shape[1], 58), (0, 0, 0), -1)
        cv2.putText(vis, texto, (10, 24), cv2.FONT_HERSHEY_SIMPLEX, 0.6, (0, 255, 255), 2)
        cv2.putText(vis, ayuda + f'   ({len(marcados)} marcados)', (10, 48), cv2.FONT_HERSHEY_SIMPLEX, 0.45, (255, 255, 255), 1)
        mini = _mini_cancha(PUNTOS[i][1] if i < len(PUNTOS) else None, [PUNTOS[k][1] for k, _ in marcados],
                            min(300, vis.shape[1] // 4))
        mh, mw = mini.shape[:2]
        if mh + 70 < vis.shape[0]:
            vis[vis.shape[0] - mh - 8:vis.shape[0] - 8, vis.shape[1] - mw - 8:vis.shape[1] - 8] = mini
        cv2.imshow(ventana, vis)
        tecla = cv2.waitKey(30) & 0xFF

        if estado['clic'] is not None and i < len(PUNTOS):
            marcados.append((i, estado['clic']))
            estado['clic'] = None
            estado['i'] += 1
        elif estado['clic'] is not None:
            estado['clic'] = None
        if tecla in (ord('s'), ord('S')) and i < len(PUNTOS):
            estado['i'] += 1
        elif tecla in (ord('g'), ord('G')) and i < len(PUNTOS):
            grupo = PUNTOS[i][2]
            while estado['i'] < len(PUNTOS) and PUNTOS[estado['i']][2] == grupo:
                estado['i'] += 1
        elif tecla in (ord('z'), ord('Z')) and marcados:
            ultimo, _ = marcados.pop()
            estado['i'] = ultimo
        elif tecla == 27:
            cv2.destroyWindow(ventana)
            raise SystemExit('Calibración cancelada.')
        elif tecla in (13, 10):
            if len(marcados) < 4:
                print('Faltan puntos: marcá al menos 4.')
                continue
            calib = ajustar([p for _, p in marcados], [PUNTOS[k][1] for k, _ in marcados], (ancho, alto))
            if calib is None:
                print('Con esos puntos no se puede calibrar (¿están todos en una línea?). Marcá otros.')
                continue
            calib['nombres'] = [PUNTOS[k][0] for k, _ in marcados]
            cal = Calibracion(calib)
            check = cv2.resize(dibujar_sobre_video(img, cal), base.shape[1::-1])
            cv2.rectangle(check, (0, 0), (check.shape[1], 58), (0, 0, 0), -1)
            if calib['error_m'] is None:
                calidad = 'Con 4 puntos no se puede medir el error: marca 5 o mas para saberlo.'
            else:
                peor = int(np.nanargmax(calib['errores_por_punto_m']))
                calidad = (f"Error estimado {calib['error_m']:.2f} m"
                           f"{'  (lente corregido)' if calib['k1'] else ''}.  "
                           f"Peor punto: {calib['nombres'][peor]} ({calib['errores_por_punto_m'][peor]:.2f} m)")
            cv2.putText(check, 'Las lineas amarillas tienen que caer sobre las de la cancha.  ENTER = OK   R = rehacer',
                        (10, 23), cv2.FONT_HERSHEY_SIMPLEX, 0.6, (0, 255, 255), 2)
            cv2.putText(check, calidad, (10, 48), cv2.FONT_HERSHEY_SIMPLEX, 0.5, (255, 255, 255), 1)
            print(calidad)
            cv2.imshow(ventana, check)
            while True:
                t = cv2.waitKey(0) & 0xFF
                if t in (13, 10, ord('r'), ord('R'), 27):
                    break
            if t in (13, 10):
                cv2.destroyWindow(ventana)
                guardar_calib(ruta_salida, calib)
                return calib
            if t == 27:
                cv2.destroyWindow(ventana)
                raise SystemExit('Calibración cancelada.')
            marcados.clear()
            estado['i'] = 0
