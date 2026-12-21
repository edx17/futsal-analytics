"""VirtualClub · Analizador de video (prueba local).

Ejemplos:
  python analizar.py --video "https://youtu.be/XXXX" --desde 65 --duracion 300 --salida resultados/prueba
  python analizar.py --video partido.mp4 --desde 0 --duracion 120 --salida resultados/corto
  python analizar.py --video partido.mp4 --calib resultados/prueba/calibracion.json --salida resultados/otra

Qué hace:
  1. Baja el tramo del video (si es un link) o usa el archivo.
  2. Te pide marcar puntos de la cancha en un cuadro (calibración), salvo que pases --calib.
  3. Detecta personas y pelota cuadro a cuadro (RF-DETR) y sigue a cada uno (ByteTrack).
  4. Pasa todo a metros sobre la cancha, separa los equipos por color, reconoce arqueros y
     árbitros, y elige el recorrido más probable de la pelota.
  5. Calcula distancias por zona de intensidad, sprints, posesión, pases, recuperaciones y
     candidatos a remate (todo marcado como estimación, con su confianza).
  6. Arma resultado.mp4 (video + radar), mapas de calor, jugadores.csv, eventos.csv, datos.json
     e informe.html.

La detección se guarda por bloques de un minuto en <salida>/deteccion: si se corta, volvé a
correr el mismo comando y sigue desde donde quedó.
"""
import argparse
import json
import os
import shutil
import subprocess
import sys
import time
import webbrowser

def _chequear_instalacion():
    faltan = []
    for modulo, paquete in (('torch', 'torch (ver README, paso 5)'), ('cv2', 'opencv-python'), ('numpy', 'numpy'),
                            ('supervision', 'supervision'), ('sklearn', 'scikit-learn'), ('rfdetr', 'rfdetr'),
                            ('trackers', 'trackers'), ('yt_dlp', 'yt-dlp'), ('imageio_ffmpeg', 'imageio-ffmpeg')):
        try:
            __import__(modulo)
        except ImportError:
            faltan.append(paquete)
    if faltan:
        print('Faltan paquetes en este entorno de Python:', ', '.join(faltan))
        print(f'Python {sys.version.split()[0]} en {sys.executable}')
        if sys.version_info >= (3, 13):
            print('Ojo: con Python 3.13 o más nuevo torch puede no instalarse. Usá Python 3.11 o 3.12 (ver README).')
        print('Con el entorno activado (.venv), corré:  pip install -r requirements.txt  y mirá si da algún error.')
        sys.exit(1)


_chequear_instalacion()

import cv2  # noqa: E402
import numpy as np  # noqa: E402
import supervision as sv  # noqa: E402
from sklearn.cluster import KMeans  # noqa: E402

import bloques as BL  # noqa: E402
import cancha as C  # noqa: E402
import eventos as EV  # noqa: E402
import exportar as EX  # noqa: E402
import dorsales as DO  # noqa: E402
import fotos as FO  # noqa: E402
import apariencia as AP  # noqa: E402
import reanudaciones as RE  # noqa: E402
import metricas as M  # noqa: E402
import pelota as PE  # noqa: E402
import roles as RO  # noqa: E402

PERSONA, PELOTA = 1, 37            # clases COCO del modelo preentrenado
# 0,25: los jugadores lejanos (cámara alta en la esquina) suelen salir con 0,25-0,40; lo que no está en
# la cancha se descarta igual por dónde pisa
UMBRAL_PERSONA, UMBRAL_PELOTA = 0.25, 0.20
UMBRAL_PELOTA_FUTSAL = 0.30
MODELO_PELOTA = os.path.join(os.path.dirname(os.path.abspath(__file__)), 'modelos', 'pelota_futsal.pth')
MARGEN_CANCHA = 1.0                # metros fuera de las líneas que todavía cuentan como "en cancha"
TRACK_MIN_S = 3.0                  # seguimientos más cortos no van a la tabla por jugador
# seguimiento: cortar cuando pasa a ser otra persona y unir sólo cuando no hay dudas
ARQUERO_ZONA_M, BANDA_ZONA_M = 6.0, 1.5   # para saber si un color "juega en el medio"
ESCALA_COLOR = np.array([0.5, 1, 1], np.float32)  # la luz cambia el brillo más que el tono
COLOR_LEJOS = 22.0        # una detección más lejos que esto de todos los colores es dudosa
COLOR_AMBIGUO = 5.0       # o si está casi igual de cerca de dos
CAMBIO_COLOR = 20.0       # la camiseta del seguimiento cambió (en la misma escala)
CAMBIO_COLOR_S = 0.4      # ... y se mantiene distinta al menos este tiempo
SALTO_MAX_MS = 10.0       # nadie corre más rápido: si la caja "salta" más, es otra persona
UNIR_HUECO_S = 2.5        # hueco máximo entre dos tramos para unirlos solos
UNIR_VEL_MS = 4.5         # radio de búsqueda: lo que se corre en promedio en ese hueco
UNIR_COLOR = 18.0         # camiseta distinta al final de uno y al principio del otro: no se unen
UNIR_MARGEN = 1.5         # si el segundo candidato está así de cerca del primero, no se une
PERDIDO_S = 3.0                    # cuánto se espera a un jugador tapado antes de darlo por perdido
# BGR. Los mismos del Visor: azul #338ced y naranja #e76624 (se distinguen también con daltonismo)
COLORES_EQUIPO = {'A': (237, 140, 51), 'B': (36, 102, 231), 'otros': (200, 200, 200)}


def log(*a):
    print(*a, flush=True)


# ── 1. VIDEO ────────────────────────────────────────────────────────────────
def ruta_ffmpeg():
    """El ffmpeg del sistema o, si no hay, el que trae el paquete imageio-ffmpeg."""
    if shutil.which('ffmpeg'):
        return shutil.which('ffmpeg')
    try:
        import imageio_ffmpeg
        return imageio_ffmpeg.get_ffmpeg_exe()
    except Exception:  # noqa: BLE001
        return None


def conseguir_video(fuente, desde, duracion, carpeta):
    if os.path.exists(fuente):
        return fuente, desde
    ffmpeg = ruta_ffmpeg()
    if not ffmpeg:
        sys.exit('Falta ffmpeg. Corré:  pip install imageio-ffmpeg')
    destino = os.path.join(carpeta, 'tramo.mp4')
    if os.path.exists(destino):
        log('Uso el tramo ya bajado:', destino)
        return destino, 0
    hasta = desde + duracion
    log(f'Bajando el tramo {desde}s → {hasta}s …')
    cmd = [sys.executable, '-m', 'yt_dlp', '-f', 'bv*[height<=1080][ext=mp4]/bv*[height<=1080]/b',
           '--download-sections', f'*{desde}-{hasta}', '--force-keyframes-at-cuts', '--ffmpeg-location', ffmpeg,
           '-o', destino, fuente]
    r = subprocess.run(cmd)
    if r.returncode != 0 or not os.path.exists(destino):
        sys.exit('No se pudo bajar el video. Probá actualizar yt-dlp: python -m pip install -U yt-dlp')
    return destino, 0


def leer_cuadro(ruta, segundo):
    cap = cv2.VideoCapture(ruta)
    cap.set(cv2.CAP_PROP_POS_MSEC, segundo * 1000)
    ok, img = cap.read()
    cap.release()
    if not ok:
        sys.exit(f'No pude leer el video en el segundo {segundo}.')
    return img


# ── 2. DETECCIÓN Y SEGUIMIENTO ───────────────────────────────────────────────
def puntos_piso(cal, alto, ancho):
    """Píxeles de la imagen que caen dentro de la cancha (para estimar el color del piso)."""
    xs, ys = np.meshgrid(np.linspace(1, C.LARGO - 1, 40), np.linspace(1, C.ANCHO - 1, 20))
    px = cal.a_imagen(np.c_[xs.ravel(), ys.ravel()])
    px = px[np.isfinite(px).all(1)].astype(int)
    ok = (px[:, 0] >= 0) & (px[:, 0] < ancho) & (px[:, 1] >= 0) & (px[:, 1] < alto)
    return px[ok]


def color_piso(img, pts):
    if len(pts) == 0:
        return None
    lab = cv2.cvtColor(img, cv2.COLOR_BGR2LAB)
    return np.median(lab[pts[:, 1], pts[:, 0]].astype(np.float32), axis=0)


def color_torso(img, caja, piso):
    """Color de la camiseta: el centro del torso, sin los píxeles que se parecen al piso."""
    x1, y1, x2, y2 = [int(v) for v in caja]
    h, w = y2 - y1, x2 - x1
    # jugador lejano (caja chica): el centro del torso son dos o tres píxeles; se toma una franja más ancha
    a, b, lado = (.15, .55, .20) if h < 60 else (.20, .45, .30)
    torso = img[max(0, y1 + int(h * a)):max(0, y1 + int(h * b)), max(0, x1 + int(w * lado)):max(0, x2 - int(w * lado))]
    if torso.size < 30:
        return None
    lab = cv2.cvtColor(torso, cv2.COLOR_BGR2LAB).reshape(-1, 3).astype(np.float32)
    if piso is not None:
        lejos = np.linalg.norm(lab - piso, axis=1) > 22
        if lejos.sum() >= max(6, 0.2 * len(lab)):
            lab = lab[lejos]
    return np.median(lab, axis=0)


def zonas_pelota(cal, alto, ancho, lado=576, solape=96):
    """Recortes del tamaño nativo del modelo que cubren la cancha (con 2 m de margen).
    La pelota en el lado lejano mide pocos píxeles: achicando el cuadro entero desaparece;
    mirándolo por partes a tamaño real, se ve."""
    borde = C._densificar([(-2, -2), (C.LARGO + 2, -2), (C.LARGO + 2, C.ANCHO + 2), (-2, C.ANCHO + 2), (-2, -2)], 1.0)
    px = cal.a_imagen(borde)
    px = px[np.isfinite(px).all(1)]
    if len(px) == 0:
        return []
    x0, y0 = np.clip(px.min(0), 0, [ancho - 1, alto - 1]).astype(int)
    x1, y1 = np.clip(px.max(0), 0, [ancho, alto]).astype(int)
    zonas = []
    paso = lado - solape
    for y in range(y0, max(y0 + 1, y1 - solape), paso):
        for x in range(x0, max(x0 + 1, x1 - solape), paso):
            xa, ya = min(x, max(0, ancho - lado)), min(y, max(0, alto - lado))
            zonas.append((xa, ya, min(ancho, xa + lado), min(alto, ya + lado)))
    return sorted(set(zonas))


def personas_recortes(full, por_zona, zonas, alto, ancho, borde=3):
    """Junta las personas del cuadro entero con las de los recortes a tamaño real (cámara lejana).
    full: (cajas, confs) del cuadro entero; por_zona: [(cajas, confs)] en coordenadas del recorte.
    Se tiran las cajas cortadas por el borde de un recorte (los pies quedarían mal) y los repetidos."""
    cajas, confs = [np.asarray(full[0], dtype=float).reshape(-1, 4)], [np.asarray(full[1], dtype=float).reshape(-1)]
    for (x0, y0, x1, y1), (cz, cf) in zip(zonas, por_zona):
        cz, cf = np.asarray(cz, dtype=float).reshape(-1, 4), np.asarray(cf, dtype=float).reshape(-1)
        if not len(cz):
            continue
        cz = cz + [x0, y0, x0, y0]
        ok = (((cz[:, 0] > x0 + borde) | (x0 == 0)) & ((cz[:, 1] > y0 + borde) | (y0 == 0))
              & ((cz[:, 2] < x1 - borde) | (x1 >= ancho)) & ((cz[:, 3] < y1 - borde) | (y1 >= alto)))
        cajas.append(cz[ok])
        confs.append(cf[ok])
    cajas, confs = np.concatenate(cajas), np.concatenate(confs)
    if not len(cajas):
        return cajas, confs
    d = sv.Detections(xyxy=cajas, confidence=confs, class_id=np.zeros(len(cajas), int)).with_nms(threshold=0.5)
    return d.xyxy, d.confidence


def px_por_metro(cal, x, y):
    """Cuántos píxeles mide un metro de piso en ese punto de la imagen (None si no es piso)."""
    P = cal.a_cancha([[x, y]])[0]
    if not np.isfinite(P).all():
        return None
    q = cal.a_imagen([P, P + [1, 0], P + [0, 1]])
    if not np.isfinite(q).all():
        return None
    return float((np.linalg.norm(q[1] - q[0]) + np.linalg.norm(q[2] - q[0])) / 2)


def zonas_zoom(cal, alto, ancho, lado=288, solape=48, max_px_m=35):
    """Recortes chicos de la parte lejana de la cancha, para mirarlos agrandados al doble: ahí un
    jugador mide pocos píxeles y ni a tamaño real lo ve el detector."""
    zonas = []
    for z in zonas_pelota(cal, alto, ancho, lado, solape):
        e = px_por_metro(cal, (z[0] + z[2]) / 2, (z[1] + z[3]) / 2)
        if e is not None and e < max_px_m:
            zonas.append(z)
    return zonas


VERDE, NARANJA, ROJO = (60, 200, 60), (0, 150, 255), (40, 40, 230)


def dibujar_diagnostico(img, cal, dets, zonas=(), zonas_z=()):
    """Una imagen para ver dónde se pierden jugadores: cada detección con su seguridad.
    dets: [(caja, conf, motivo)] con motivo None (aceptada), 'baja' o 'fuera'."""
    out = C.dibujar_sobre_video(img, cal, (0, 200, 200), 1)
    for (x0, y0, x1, y1) in zonas:
        cv2.rectangle(out, (x0, y0), (x1 - 1, y1 - 1), (120, 120, 120), 1)
    for (x0, y0, x1, y1) in zonas_z:
        cv2.rectangle(out, (x0, y0), (x1 - 1, y1 - 1), (200, 120, 0), 1)
    for caja, conf, motivo in dets:
        x1, y1, x2, y2 = [int(v) for v in caja]
        color = VERDE if motivo is None else (NARANJA if motivo == 'baja' else ROJO)
        cv2.rectangle(out, (x1, y1), (x2, y2), color, 2)
        cv2.putText(out, f'{conf:.2f}', (x1, max(12, y1 - 4)), cv2.FONT_HERSHEY_SIMPLEX, 0.45, color, 1, cv2.LINE_AA)
    n = {k: sum(1 for d in dets if d[2] == k) for k in (None, 'baja', 'fuera')}
    textos = [(f'Verde: jugador aceptado ({n[None]})', VERDE),
              (f'Naranja: poca seguridad, se descarta ({n["baja"]})', NARANJA),
              (f'Rojo: pisa fuera de la cancha, se descarta ({n["fuera"]})', ROJO)]
    if zonas_z:
        textos.append(('Celeste: zona lejana mirada con zoom x2', (200, 120, 0)))
    cv2.rectangle(out, (0, 0), (520, 14 + 22 * len(textos)), (0, 0, 0), -1)
    for i, (t, c) in enumerate(textos):
        cv2.putText(out, t, (8, 24 + 22 * i), cv2.FONT_HERSHEY_SIMPLEX, 0.55, c, 1, cv2.LINE_AA)
    return out


def firma_modelo(ruta):
    """Algo que cambia si se reentrena el modelo (para no mezclar detecciones de dos modelos)."""
    if not ruta or not os.path.exists(ruta):
        return None
    return f'{os.path.getsize(ruta)}-{int(os.path.getmtime(ruta))}'


def detectar(ruta, desde, duracion, cal, fps_an, lote, modelo_nombre, pelota_fina, carpeta, firma_calib,
             modelo_pelota=None, lejana=False):
    """Pasada 1: personas, color de camiseta y candidatos a pelota en cada cuadro (sin seguir todavía).
    Se guarda por bloques de un minuto: si se corta, al volver a correr sigue desde donde quedó."""
    cap = cv2.VideoCapture(ruta)
    fps = cap.get(cv2.CAP_PROP_FPS) or 30
    total = int(cap.get(cv2.CAP_PROP_FRAME_COUNT))
    alto, ancho = int(cap.get(cv2.CAP_PROP_FRAME_HEIGHT)), int(cap.get(cv2.CAP_PROP_FRAME_WIDTH))
    ini = int(round(desde * fps))
    fin = min(total, int(round((desde + duracion) * fps))) if duracion else total
    paso = max(1, round(fps / fps_an))
    fps_real = fps / paso
    plan = BL.plan(ini, fin, paso, fps)
    cache = BL.Cache(carpeta, {'video': os.path.basename(ruta), 'tam_bytes': os.path.getsize(ruta), 'ini': ini,
                               'fin': fin, 'paso': paso, 'modelo': modelo_nombre, 'pelota_fina': bool(pelota_fina),
                               'pelota_futsal': firma_modelo(modelo_pelota),
                               'calibracion': firma_calib, 'umbral_persona': UMBRAL_PERSONA,
                               'camara_lejana': 'zoom2' if lejana else False})
    faltan = [b for b in plan if not cache.listo(b[0])]
    n_total = (fin - ini + paso - 1) // paso
    log(f'Video: {fps:.2f} cuadros/s · analizo {fps_real:.1f} por segundo · {n_total} cuadros en {len(plan)} bloques'
        + (f' · {len(plan) - len(faltan)} ya hechos' if len(faltan) < len(plan) else ''))

    t0 = time.time()
    if faltan:
        import torch
        from rfdetr import RFDETRMedium, RFDETRNano, RFDETRSmall
        clases = {'nano': RFDETRNano, 'small': RFDETRSmall, 'medium': RFDETRMedium}
        gpu = torch.cuda.is_available()
        log('GPU:', torch.cuda.get_device_name(0) if gpu else 'no (se usa el procesador, va a ser lento)')
        modelo = clases[modelo_nombre]()
        try:
            modelo.optimize_for_inference()
        except Exception:  # noqa: BLE001 — en CPU o versiones viejas no hace falta
            pass
        pts_piso = puntos_piso(cal, alto, ancho)
        modelo_pel = None
        if modelo_pelota:
            # el detector entrenado con pelotas de futsal (entrenar_pelota.py): mira los recortes
            from rfdetr import RFDETR
            modelo_pel = RFDETR.from_checkpoint(modelo_pelota, trust_checkpoint=True)
            try:
                modelo_pel.optimize_for_inference()
            except Exception:  # noqa: BLE001
                pass
            log('Pelota: uso el detector entrenado con futsal en los recortes')
        zonas = zonas_pelota(cal, alto, ancho) if (pelota_fina or modelo_pel or lejana) else []
        if zonas:
            log(f'Pelota: además del cuadro entero, {len(zonas)} recortes a tamaño real por cuadro')
        zonas_z = zonas_zoom(cal, alto, ancho) if lejana else []
        if lejana and zonas:
            log(f'Cámara lejana: los jugadores también se buscan en los recortes y en {len(zonas_z)} '
                'zonas lejanas agrandadas al doble (más lento)')
        diag = {'hecho': False}

        def candidatos(dets_ball, offset=(0, 0)):
            ox, oy = offset
            return [(float(c), [x1 + ox, y1 + oy, x2 + ox, y2 + oy])
                    for (x1, y1, x2, y2), c in zip(dets_ball.xyxy, dets_ball.confidence)]

        def correr(lote_imgs, salida_bloque):
            imgs = [im[:, :, ::-1].copy() for _, im in lote_imgs]
            dets = modelo.predict(imgs if len(imgs) > 1 else imgs[0], threshold=UMBRAL_PELOTA, include_source_image=False)
            if not isinstance(dets, list):
                dets = [dets]
            for (fr, img), rgb, det in zip(lote_imgs, imgs, dets):
                t = (fr - ini) / fps
                pers = det[det.class_id == PERSONA]  # todas (>= UMBRAL_PELOTA): se filtran abajo
                recortes = [rgb[y0:y1, x0:x1] for x0, y0, x1, y1 in zonas] if zonas else []
                dz_gen, por_zona, zonas_p = None, [], []
                if lejana and recortes:
                    # el modelo general en los recortes: personas (y pelota, si no hay modelo de futsal)
                    dz_gen = modelo.predict(recortes if len(recortes) > 1 else recortes[0], threshold=UMBRAL_PELOTA,
                                            include_source_image=False)
                    if not isinstance(dz_gen, list):
                        dz_gen = [dz_gen]
                    por_zona += [(d.xyxy[d.class_id == PERSONA], d.confidence[d.class_id == PERSONA]) for d in dz_gen]
                    zonas_p += zonas
                if zonas_z:
                    # lo lejano, agrandado al doble: el jugador pasa de ~20 a ~40 píxeles
                    grandes = [cv2.resize(rgb[y0:y1, x0:x1], None, fx=2, fy=2, interpolation=cv2.INTER_LINEAR)
                               for x0, y0, x1, y1 in zonas_z]
                    dzz = modelo.predict(grandes if len(grandes) > 1 else grandes[0], threshold=UMBRAL_PELOTA,
                                         include_source_image=False)
                    if not isinstance(dzz, list):
                        dzz = [dzz]
                    por_zona += [(d.xyxy[d.class_id == PERSONA] / 2, d.confidence[d.class_id == PERSONA]) for d in dzz]
                    zonas_p += zonas_z
                cajas_p, confs_p = personas_recortes((pers.xyxy, pers.confidence), por_zona, zonas_p, alto, ancho)
                pies = cal.a_cancha(np.column_stack([(cajas_p[:, 0] + cajas_p[:, 2]) / 2, cajas_p[:, 3]])
                                    if len(cajas_p) else np.zeros((0, 2)))
                piso = color_piso(img, pts_piso)
                personas, vistas = [], []
                for caja, conf, (X, Y) in zip(cajas_p, confs_p, pies):
                    m = MARGEN_CANCHA
                    if conf < UMBRAL_PERSONA:
                        vistas.append((caja, float(conf), 'baja'))
                        continue
                    if not (np.isfinite(X) and -m < X < C.LARGO + m and -m < Y < C.ANCHO + m):
                        vistas.append((caja, float(conf), 'fuera'))
                        continue
                    vistas.append((caja, float(conf), None))
                    c = color_torso(img, caja, piso)
                    personas.append({'caja': [int(v) for v in caja], 'conf': round(float(conf), 3),
                                     'x': round(float(X), 3), 'y': round(float(Y), 3),
                                     'color': None if c is None else [round(float(v), 1) for v in c]})
                if not diag['hecho']:
                    diag['hecho'] = True
                    ruta_d = os.path.join(carpeta, 'diagnostico.jpg')
                    cv2.imwrite(ruta_d, dibujar_diagnostico(img, cal, vistas, zonas if lejana else (), zonas_z))
                    log(f'Diagnóstico de un cuadro: {len(personas)} jugadores aceptados, '
                        f'{sum(v[2] == "baja" for v in vistas)} con poca seguridad, '
                        f'{sum(v[2] == "fuera" for v in vistas)} fuera de la cancha → {ruta_d}')
                # pelota: TODOS los candidatos (del cuadro entero y de los recortes); se elige después
                cands = candidatos(det[det.class_id == PELOTA])
                if zonas and (pelota_fina or modelo_pel):
                    if modelo_pel or dz_gen is None:
                        m_rec = modelo_pel or modelo
                        dz = m_rec.predict(recortes if len(recortes) > 1 else recortes[0],
                                           threshold=UMBRAL_PELOTA_FUTSAL if modelo_pel else UMBRAL_PELOTA,
                                           include_source_image=False)
                        if not isinstance(dz, list):
                            dz = [dz]
                    else:
                        dz = dz_gen  # ya corrió el modelo general en los recortes: no repetir
                    for (x0, y0, _, _), d in zip(zonas, dz):
                        # el modelo de futsal sólo conoce la pelota: todas sus detecciones cuentan
                        cands += candidatos(d if modelo_pel else d[d.class_id == PELOTA], (x0, y0))
                pelotas = []
                for conf, caja in cands:
                    P = cal.a_cancha([[(caja[0] + caja[2]) / 2, (caja[1] + caja[3]) / 2]])[0]
                    if not np.isfinite(P).all() or not PE.tamaño_plausible(cal, caja, P[0], P[1]):
                        continue
                    pelotas.append({'x': round(float(P[0]), 2), 'y': round(float(P[1]), 2), 'conf': round(conf, 3),
                                    'caja': [int(v) for v in caja]})
                salida_bloque.append({'t': round(t, 3), 'frame': fr, 'personas': personas,
                                      'pelotas': PE.depurar_candidatos(pelotas)})

        hechos = 0
        for k, (n, f0, f1) in enumerate(faltan, start=1):
            cap.set(cv2.CAP_PROP_POS_FRAMES, f0)
            if int(cap.get(cv2.CAP_PROP_POS_FRAMES)) != f0:
                log(f'  Ojo: el video no permite ir justo al cuadro {f0}; el bloque {n} puede quedar corrido.')
            salida, pendientes, f = [], [], f0
            while f < f1:
                if not cap.grab():
                    break
                if (f - ini) % paso == 0:
                    _, img = cap.retrieve()
                    pendientes.append((f, img))
                    if len(pendientes) >= lote:
                        correr(pendientes, salida)
                        pendientes = []
                f += 1
            if pendientes:
                correr(pendientes, salida)
            cache.guardar(n, salida)
            hechos += len(salida)
            vel = hechos / max(1e-6, time.time() - t0)
            resta = sum((b[2] - b[1]) // paso for b in faltan[k:]) / max(vel, 1e-6)
            log(f'  bloque {k}/{len(faltan)} listo · {vel:.1f} cuadros/s · faltan ~{resta / 60:.1f} min')
    cap.release()
    cuadros = []
    for n, _, _ in plan:
        cuadros += cache.leer(n)
    return cuadros, fps_real, time.time() - t0


# ── 3. EQUIPOS ──────────────────────────────────────────────────────────────
def asignar_equipos(cuadros, grupos=5, misma_camiseta=12.0):
    """Pasada 2: el equipo de CADA detección, cuadro por cuadro, por el color de la camiseta.
    En futsal hay hasta cinco colores en cancha: los dos equipos, dos arqueros (cada uno de un
    color distinto) y los árbitros. Se agrupa en 5 colores; los grupos casi iguales (la misma
    camiseta con luz y con sombra) se juntan; los dos más grandes son los equipos y el resto
    va a "otros" (arqueros y árbitros, que se separan después por dónde están)."""
    feats = np.array([p['color'] for c in cuadros for p in c['personas'] if p['color'] is not None], dtype=np.float32)
    xy = np.array([(p['x'], p['y']) for c in cuadros for p in c['personas'] if p['color'] is not None], dtype=np.float32)
    if len(feats) < 30:
        for c in cuadros:
            for p in c['personas']:
                p['equipo'] = 'otros'
        return
    escala = np.array([0.5, 1, 1], np.float32)  # la luz cambia el brillo más que el tono
    elegidos = np.random.default_rng(0).choice(len(feats), min(len(feats), 20000), replace=False)
    muestra, xy_m = feats[elegidos], xy[elegidos]
    k = min(grupos, len(np.unique(muestra, axis=0)))
    km = KMeans(n_clusters=k, n_init=10, random_state=0).fit(muestra * escala)
    tam = np.bincount(km.labels_, minlength=k)
    centros = km.cluster_centers_
    nombre, equipos_centros = {}, []
    for g in np.argsort(tam)[::-1]:
        g = int(g)
        cerca = [(np.linalg.norm(centros[g] - c), eq) for c, eq in equipos_centros]
        cerca = [x for x in cerca if x[0] < misma_camiseta]
        if cerca:
            nombre[g] = min(cerca)[1]
        elif len(equipos_centros) < 2 and tam[g] >= 0.1 * len(muestra):
            eq = 'A' if not equipos_centros else 'B'
            equipos_centros.append((centros[g], eq))
            nombre[g] = eq
        else:
            nombre[g] = 'otros'
    # Un grupo grande de "otros" que juega en el medio de la cancha (no en la banda como los
    # árbitros ni en el arco como los arqueros) y con un color parecido al de un equipo es ese
    # equipo con otra luz: pasó con unas camisetas claras que con sombra se leían grises.
    interior = ((xy_m[:, 0] > ARQUERO_ZONA_M) & (xy_m[:, 0] < C.LARGO - ARQUERO_ZONA_M)
                & (xy_m[:, 1] > BANDA_ZONA_M) & (xy_m[:, 1] < C.ANCHO - BANDA_ZONA_M))
    for g in list(nombre):
        if nombre[g] != 'otros' or len(equipos_centros) < 2:
            continue
        mio = km.labels_ == g
        if tam[g] < 0.08 * len(muestra) or interior[mio].mean() < 0.5:
            continue
        d = sorted((float(np.linalg.norm(centros[g] - c)), eq) for c, eq in equipos_centros)
        if d[0][0] < 2.2 * misma_camiseta and d[1][0] > 1.6 * d[0][0]:
            nombre[g] = d[0][1]
    nombres = sorted(set(nombre.values()))
    for c in cuadros:
        cols = [p for p in c['personas'] if p['color'] is not None]
        if cols:
            dist = km.transform(np.array([p['color'] for p in cols], np.float32) * escala)
            for p, fila in zip(cols, dist):
                # la distancia a cada "nombre" (A, B, otros): la del grupo más cercano con ese nombre
                por_nombre = sorted((min(fila[g] for g in nombre if nombre[g] == n), n) for n in nombres)
                p['equipo'] = por_nombre[0][1]
                # dudosa: lejos de todos los colores (dos personas superpuestas, sombra, reflejo) o a
                # mitad de camino entre dos. Se decide después por con quién viene en el cuadro anterior.
                p['dudoso'] = bool(por_nombre[0][0] > COLOR_LEJOS or
                                   (len(por_nombre) > 1 and por_nombre[1][0] - por_nombre[0][0] < COLOR_AMBIGUO))
        for p in c['personas']:
            p.setdefault('equipo', 'otros')
            p.setdefault('dudoso', True)


# ── 4. SEGUIMIENTO ──────────────────────────────────────────────────────────
def seguir(cuadros, fps_real):
    """Pasada 3: un seguimiento por equipo. Así dos jugadores de distinto equipo que se cruzan
    no pueden intercambiar el número."""
    from trackers import ByteTrackTracker
    # Ojo: lost_track_buffer se expresa en cuadros de un video de 30 fps (la librería lo escala
    # con frame_rate). Antes se pasaba fps_real * 3 y a 10 fps eso era 1 s en vez de 3 s.
    trackers = {eq: ByteTrackTracker(lost_track_buffer=int(round(30 * PERDIDO_S)), frame_rate=fps_real,
                                     track_activation_threshold=0.30, high_conf_det_threshold=0.40)
                for eq in ('A', 'B', 'otros')}
    base = {'A': 1000, 'B': 2000, 'otros': 3000}
    previos = []
    for c in cuadros:
        for p in c['personas']:
            if p.get('dudoso') and previos:
                iou, eq = max((_iou(p['caja'], j['caja']), j['equipo']) for j in previos)
                if iou >= 0.3:
                    p['equipo'] = eq
        jugadores = []
        for eq, trk in trackers.items():
            ps = [p for p in c['personas'] if p.get('equipo') == eq]
            if ps:
                det = sv.Detections(xyxy=np.array([p['caja'] for p in ps], np.float32),
                                    confidence=np.array([p['conf'] for p in ps], np.float32),
                                    class_id=np.zeros(len(ps), int))
            else:
                det = sv.Detections.empty()
            out = trk.update(det)
            if len(out) == 0:
                continue
            for caja, tid in zip(out.xyxy, out.tracker_id):
                if tid < 0:
                    continue
                # la posición en metros de la detección original más parecida a la caja seguida
                d = min(ps, key=lambda p: sum(abs(a - b) for a, b in zip(p['caja'], caja)))
                j = {'id': base[eq] + int(tid), 'equipo': eq, 'x': round(d['x'], 2), 'y': round(d['y'], 2),
                     'caja': [int(v) for v in caja], 'color': d.get('color')}
                if d.get('huella') is not None:
                    j['huella'] = d['huella']
                if d.get('cortada'):
                    j['cortada'] = True
                if '_verdad' in d:  # sólo en el partido simulado: quién es de verdad, para medir errores
                    j['_verdad'] = d['_verdad']
                jugadores.append(j)
        c['jugadores'] = jugadores
        previos = jugadores


def _iou(a, b):
    x1, y1, x2, y2 = max(a[0], b[0]), max(a[1], b[1]), min(a[2], b[2]), min(a[3], b[3])
    inter = max(0, x2 - x1) * max(0, y2 - y1)
    union = (a[2] - a[0]) * (a[3] - a[1]) + (b[2] - b[0]) * (b[3] - b[1]) - inter
    return inter / union if union > 0 else 0.0


def _dist_color(a, b):
    return float(np.linalg.norm((np.asarray(a, np.float32) - np.asarray(b, np.float32)) * ESCALA_COLOR))


def cortar_tramos(cuadros, fps_real):
    """Corta un seguimiento donde claramente pasa a ser otra persona: el seguidor sólo mira cajas,
    y cuando dos jugadores se cruzan o uno queda tapado puede seguir con el que no era.
    Se corta si la caja salta más de lo que alguien puede correr, o si la camiseta cambia de color
    y se mantiene distinta (no un cuadro suelto con sombra)."""
    obs = {}
    for i, c in enumerate(cuadros):
        for j in c['jugadores']:
            obs.setdefault(j['id'], []).append((i, j))
    nuevo_id = max([0] + list(obs)) + 1
    cortes = 0
    seguidos = max(3, int(round(fps_real * CAMBIO_COLOR_S)))
    for k, lista in obs.items():
        segmento, ref = [], []
        for n, (i, j) in enumerate(lista):
            corta = False
            if segmento:
                i0, j0 = segmento[-1]
                dt = (cuadros[i]['t'] - cuadros[i0]['t']) or 1e-3
                d = float(np.hypot(j['x'] - j0['x'], j['y'] - j0['y']))
                if d > 1.5 and d / dt > SALTO_MAX_MS:
                    corta = True
                elif j.get('color') is not None and len(ref) >= seguidos:
                    centro = np.median(np.array(ref[-30:]), axis=0)
                    sig = [x.get('color') for _, x in lista[n:n + seguidos]]
                    if len(sig) == seguidos and all(x is not None for x in sig):
                        lejos = all(_dist_color(x, centro) > CAMBIO_COLOR for x in sig)
                        juntos = all(_dist_color(x, np.median(np.array(sig), axis=0)) < CAMBIO_COLOR * 0.7 for x in sig)
                        corta = lejos and juntos
            if corta:
                cortes += 1
                for _, x in lista[n:]:
                    x['id'] = nuevo_id
                nuevo_id += 1
                segmento, ref = [], []
            segmento.append((i, j))
            if j.get('color') is not None:
                ref.append(j['color'])
    return cortes


def cortar_por_apariencia(cuadros, umbral):
    """Corta un seguimiento donde la huella de apariencia cambia: el seguidor pasó a otra persona
    (típico: dos compañeros que se cruzan, con la misma camiseta). Devuelve cuántos cortes hizo."""
    if umbral is None:
        return 0
    por_tramo = AP.huellas_por_tramo(cuadros)
    cortes = {k: AP.cambios(lista, umbral) for k, lista in por_tramo.items()}
    cortes = {k: v for k, v in cortes.items() if v}
    if not cortes:
        return 0
    nuevo_id = max(j['id'] for c in cuadros for j in c['jugadores']) + 1
    ids = {}
    for k, ts in cortes.items():
        ids[k] = [k] + list(range(nuevo_id, nuevo_id + len(ts)))
        nuevo_id += len(ts)
    for c in cuadros:
        for j in c['jugadores']:
            if j['id'] in cortes:
                parte = sum(1 for t in cortes[j['id']] if c['t'] >= t)
                j['id'] = ids[j['id']][parte]
    return sum(len(v) for v in cortes.values())


def unir_seguimientos(cuadros, vel_media=UNIR_VEL_MS, hueco_max=UNIR_HUECO_S, umbral_ap=None):
    """Une los pedazos: si un seguimiento termina y otro del MISMO equipo empieza poco después,
    cerca de donde se lo esperaba (siguiendo su carrera) y con la misma camiseta, son el mismo
    jugador. Si hay dos candidatos parecidos no se une: un tramo cortado se une en la revisión
    con un toque; uno mal unido mezcla a dos jugadores y no se ve."""
    tramos = {}
    for c in cuadros:
        for j in c['jugadores']:
            tr = tramos.setdefault(j['id'], {'eq': j['equipo'], 'ini': c['t'], 'fin': c['t'], 'p_ini': (j['x'], j['y']),
                                             'pos': [], 'col': []})
            tr['fin'], tr['p_fin'] = c['t'], (j['x'], j['y'])
            tr['pos'].append((c['t'], j['x'], j['y']))
            if j.get('color') is not None:
                tr['col'].append(j['color'])
    huellas = AP.huellas_por_tramo(cuadros) if umbral_ap is not None else {}
    for k, tr in tramos.items():
        if k in huellas:
            tr['ap_ini'] = AP.huella_media(huellas[k], hasta=tr['ini'] + 2.0)
            tr['ap_fin'] = AP.huella_media(huellas[k], desde=tr['fin'] - 2.0)
    for tr in tramos.values():
        # velocidad al final (último medio segundo) para estimar dónde reaparece
        ult = [p for p in tr['pos'] if p[0] >= tr['fin'] - 0.5]
        dt = ult[-1][0] - ult[0][0] if len(ult) > 1 else 0
        tr['v_fin'] = ((ult[-1][1] - ult[0][1]) / dt, (ult[-1][2] - ult[0][2]) / dt) if dt > 0.2 else (0.0, 0.0)
        tr['col_ini'] = np.median(np.array(tr['col'][:10]), axis=0) if tr['col'] else None
        tr['col_fin'] = np.median(np.array(tr['col'][-10:]), axis=0) if tr['col'] else None
        del tr['pos'], tr['col']
    antes = len(tramos)
    padre = {k: k for k in tramos}

    def raiz(k):
        while padre[k] != k:
            padre[k] = padre[padre[k]]
            k = padre[k]
        return k

    intervalos = {k: [(tramos[k]['ini'], tramos[k]['fin'])] for k in tramos}  # por raíz
    candidatos = {}
    ids = sorted(tramos, key=lambda k: tramos[k]['ini'])
    for b in ids:
        tb = tramos[b]
        for a in ids:
            ta = tramos[a]
            if a == b or ta['eq'] != tb['eq']:
                continue
            hueco = tb['ini'] - ta['fin']
            if not 0 < hueco <= hueco_max:
                continue
            # la apariencia sólo veta: si no se parecen, no se unen aunque todo lo demás cierre.
            # (No se usa para unir de más: dos compañeros con la misma ropa pueden parecerse
            # tanto como uno consigo mismo. Esas uniones las sugiere el Visor, ordenadas por parecido.)
            ap = (AP.coseno(ta['ap_fin'], tb['ap_ini'])
                  if ta.get('ap_fin') is not None and tb.get('ap_ini') is not None else None)
            if ap is not None and ap < umbral_ap:
                continue
            h = min(hueco, 1.0)  # la carrera se proyecta como mucho un segundo
            esperado = (ta['p_fin'][0] + ta['v_fin'][0] * h, ta['p_fin'][1] + ta['v_fin'][1] * h)
            d = float(np.hypot(tb['p_ini'][0] - esperado[0], tb['p_ini'][1] - esperado[1]))
            if d > 1.0 + vel_media * hueco:
                continue
            if ta['col_fin'] is not None and tb['col_ini'] is not None and _dist_color(ta['col_fin'], tb['col_ini']) > UNIR_COLOR:
                continue
            candidatos.setdefault(b, []).append((d + 2 * hueco, a))
    # para cada tramo que empieza, el mejor que terminó; si hay dos casi iguales, no se arriesga
    pares, por_a = [], {}
    for b, lista in candidatos.items():
        lista.sort()
        if len(lista) > 1 and lista[1][0] - lista[0][0] < UNIR_MARGEN:
            continue
        pares.append((lista[0][0], lista[0][1], b))
        por_a.setdefault(lista[0][1], []).append(lista[0][0])
    usados_a, usados_b = set(), set()
    for puntaje, a, b in sorted(pares):
        if a in usados_a or b in usados_b:
            continue
        otros = sorted(por_a[a])
        if len(otros) > 1 and otros[1] - otros[0] < UNIR_MARGEN:
            continue  # dos tramos nuevos que podrían ser la continuación de este
        ra, rb = raiz(a), raiz(b)
        if ra == rb:
            continue
        # nunca unir dos cadenas que estuvieron en cancha al mismo tiempo
        if any(i1 <= f2 and i2 <= f1 for i1, f1 in intervalos[ra] for i2, f2 in intervalos[rb]):
            continue
        padre[rb] = ra
        intervalos[ra] += intervalos.pop(rb)
        usados_a.add(a)
        usados_b.add(b)
    nuevo = {}
    for c in cuadros:
        vistos = set()
        jugs = []
        for j in c['jugadores']:
            r = raiz(j['id'])
            if r in vistos:
                continue
            vistos.add(r)
            j['id'] = nuevo.setdefault(r, len(nuevo) + 1)
            jugs.append(j)
        c['jugadores'] = jugs
    return antes, len(nuevo)


def sacar_quietos_afuera(cuadros, fps_real):
    """Gente que no juega: el banco, el cuerpo técnico, el público y los suplentes que entran en calor.
    Se descarta a quien está casi siempre fuera de las líneas y quieto, o fuera y con camiseta de
    equipo. A los árbitros de futsal (caminan por afuera de la banda, con otro color) se los deja:
    después se los reconoce como árbitros."""
    pos, eqs = {}, {}
    for c in cuadros:
        for j in c['jugadores']:
            pos.setdefault(j['id'], []).append((j['x'], j['y']))
            eqs.setdefault(j['id'], []).append(j['equipo'])
    fuera = set()
    for k, ps in pos.items():
        ps = np.array(ps)
        afuera = ((ps[:, 0] < 0) | (ps[:, 0] > C.LARGO) | (ps[:, 1] < 0) | (ps[:, 1] > C.ANCHO)).mean()
        rango = float(np.ptp(ps[:, 0]) + np.ptp(ps[:, 1]))
        quieto = rango < 2.0 and len(ps) > fps_real * 10
        de_equipo = max(set(eqs[k]), key=eqs[k].count) != 'otros'
        if quieto or (afuera > 0.6 and (rango < 3.0 or de_equipo)):
            fuera.add(k)
    for c in cuadros:
        c['jugadores'] = [j for j in c['jugadores'] if j['id'] not in fuera]
    return len(fuera)


# ── 5. RESUMEN ──────────────────────────────────────────────────────────────
def resumen(cuadros, filas, segundos_proceso, duracion_video, limpieza, info_pelota, roles, cal, res_eventos):
    n = len(cuadros)
    por_eq = {'A': [], 'B': [], 'otros': []}
    for c in cuadros:
        cuenta = {'A': 0, 'B': 0, 'otros': 0}
        for j in c['jugadores']:
            cuenta[j['equipo'] if j.get('rol', 'jugador') == 'jugador' else 'otros'] += 1
        for k in cuenta:
            por_eq[k].append(cuenta[k])
    con_pelota = sum(1 for c in cuadros if c['pelota'] and not c['pelota'].get('interpolada'))
    con_pelota_int = sum(1 for c in cuadros if c['pelota'])
    largos = [r for r in filas if r['segundos'] >= TRACK_MIN_S]
    cuenta_roles = {}
    for r in roles.values():
        cuenta_roles[r['rol']] = cuenta_roles.get(r['rol'], 0) + 1
    return {
        'cancha_m': [C.LARGO, C.ANCHO],
        'calibracion_error_m': cal.error_m,
        'lente_k1': cal.lente.k1,
        'cuadros_analizados': n,
        'segundos_de_video': round(duracion_video, 1),
        'minutos_de_proceso': round(segundos_proceso / 60, 1),
        'velocidad_proceso': f'{n / max(segundos_proceso, 1e-6):.1f} cuadros/s',
        'personas_por_cuadro': {k: round(float(np.mean(v)), 1) if v else 0 for k, v in por_eq.items()},
        'pelota_vista_pct': round(100 * con_pelota / max(n, 1), 1),
        'pelota_con_huecos_completados_pct': round(100 * con_pelota_int / max(n, 1), 1),
        'pelota': info_pelota,
        'seguimientos_antes_de_unir': limpieza['antes'],
        'seguimientos_totales': len(filas),
        'descartados_fuera_de_cancha': limpieza['sacados'],
        'seguimientos_de_3s_o_mas': len(largos),
        'roles': cuenta_roles,
        'distancia_total_m': {k: round(sum(r['distancia_m'] for r in filas if r['equipo'] == k), 0) for k in ('A', 'B')},
        **{k: v for k, v in res_eventos.items() if k not in ('toques_por_id',)},
    }


# ── 6. SALIDAS ──────────────────────────────────────────────────────────────
def mapa_calor(puntos, ruta, titulo):
    radar = C.Radar(1000)
    acum = np.zeros((radar.h, radar.w), np.float32)
    for p in radar.px(puntos) if len(puntos) else []:
        if 0 <= p[0] < radar.w and 0 <= p[1] < radar.h:
            acum[p[1], p[0]] += 1
    acum = cv2.GaussianBlur(acum, (0, 0), radar.esc * 1.2)
    if acum.max() > 0:
        acum = acum / acum.max()
    color = cv2.applyColorMap((acum * 255).astype(np.uint8), cv2.COLORMAP_JET)
    lienzo = radar.lienzo()
    mezcla = np.where(acum[..., None] > 0.05, cv2.addWeighted(lienzo, 0.35, color, 0.65, 0), lienzo)
    for linea in C.lineas_cancha() + C.arcos_radar():
        cv2.polylines(mezcla, [radar.px(linea)], False, (235, 235, 235), 2, cv2.LINE_AA)
    cv2.putText(mezcla, titulo, (12, 28), cv2.FONT_HERSHEY_SIMPLEX, 0.8, (255, 255, 255), 2)
    cv2.imwrite(ruta, mezcla)


def video_resultado(ruta_video, cuadros, fps_real, salida):
    """Arriba el video con cajas; abajo el radar 2D. Lee el video de corrido (sin saltar cuadro por cuadro)."""
    radar = C.Radar(1280)
    alto = 720 + radar.h
    tmp = salida + '.tmp.mp4'
    vw = cv2.VideoWriter(tmp, cv2.VideoWriter_fourcc(*'mp4v'), fps_real, (1280, alto))
    cap = cv2.VideoCapture(ruta_video)
    cap.set(cv2.CAP_PROP_POS_FRAMES, cuadros[0]['frame'])
    f = cuadros[0]['frame']
    estela, estela_pelota = {}, []
    for c in cuadros:
        while f < c['frame']:
            if not cap.grab():
                break
            f += 1
        ok, img = cap.read()
        f += 1
        if not ok:
            break
        lienzo = radar.lienzo()
        for j in c['jugadores']:
            col = COLORES_EQUIPO[j['equipo']]
            rol = j.get('rol', 'jugador')
            x1, y1, x2, y2 = j['caja']
            cv2.rectangle(img, (x1, y1), (x2, y2), col, 2)
            etiqueta = {'arquero': f"{j['id']} ARQ", 'arbitro': 'ARB'}.get(rol, str(j['id']))
            cv2.putText(img, etiqueta, (x1, y1 - 6), cv2.FONT_HERSHEY_SIMPLEX, 0.7, col, 2)
            e = estela.setdefault(j['id'], [])
            e.append((j['x'], j['y']))
            del e[:-int(fps_real * 2)]
            if len(e) > 1 and rol != 'arbitro':
                cv2.polylines(lienzo, [radar.px(e)], False, col, 1, cv2.LINE_AA)
            p = tuple(int(v) for v in radar.px([(j['x'], j['y'])])[0])
            if rol == 'arbitro':
                cv2.circle(lienzo, p, 7, (40, 40, 40), -1, cv2.LINE_AA)
                continue
            cv2.circle(lienzo, p, 11, col, -1, cv2.LINE_AA)
            if rol == 'arquero':
                cv2.circle(lienzo, p, 14, (255, 255, 255), 2, cv2.LINE_AA)
            cv2.putText(lienzo, str(j['id']), (p[0] - 8, p[1] + 5), cv2.FONT_HERSHEY_SIMPLEX, 0.45, (0, 0, 0), 1)
        if c['pelota']:
            pe = c['pelota']
            estela_pelota.append((pe['x'], pe['y']))
            p = tuple(int(v) for v in radar.px([(pe['x'], pe['y'])])[0])
            if pe.get('caja'):
                x1, y1, x2, y2 = pe['caja']
                cv2.rectangle(img, (x1 - 6, y1 - 6), (x2 + 6, y2 + 6), (0, 255, 255), 2)
                cv2.circle(lienzo, p, 6, (255, 255, 255), -1, cv2.LINE_AA)
            else:  # interpolada: hueca
                cv2.circle(lienzo, p, 6, (255, 255, 255), 1, cv2.LINE_AA)
        else:
            estela_pelota.clear()  # nunca unir la estela a través de un hueco
        del estela_pelota[:-int(fps_real)]
        if len(estela_pelota) > 1:
            cv2.polylines(lienzo, [radar.px(estela_pelota)], False, (0, 255, 255), 1, cv2.LINE_AA)
        arriba = cv2.resize(img, (1280, 720))
        cv2.putText(arriba, f"{c['t']:.1f}s", (12, 34), cv2.FONT_HERSHEY_SIMPLEX, 1, (255, 255, 255), 2)
        vw.write(np.vstack([arriba, lienzo]))
    vw.release()
    cap.release()
    ffmpeg = ruta_ffmpeg()
    if ffmpeg:
        subprocess.run([ffmpeg, '-y', '-loglevel', 'error', '-i', tmp, '-c:v', 'libx264', '-pix_fmt', 'yuv420p',
                        '-crf', '23', salida])
        os.remove(tmp)
    else:
        os.replace(tmp, salida)


def guardar_csv(ruta, filas):
    cols = []
    for r in filas:
        cols += [k for k in r if k not in cols]
    with open(ruta, 'w', encoding='utf-8') as fh:
        fh.write(','.join(cols) + '\n')
        for r in filas:
            fh.write(','.join('' if r.get(c) is None else str(r.get(c)) for c in cols) + '\n')


def informe_html(carpeta, res, filas, eventos, args):
    from html import escape

    def tabla(eq):
        rs = [r for r in filas if r['equipo'] == eq and r['segundos'] >= TRACK_MIN_S]
        if not rs:
            return '<p>Sin seguimientos largos.</p>'
        cab = ''.join(f'<th>{h}</th>' for h in ['ID', 'Rol', 'Seg. visto', 'Distancia (m)', 'm/min', 'Vel. máx (km/h)',
                                                'Alta int. (m)', 'Sprint (m)', 'Esfuerzos >18', 'Sprints >25', 'Toques'])
        cuerpo = ''.join(
            f"<tr><td>{r['id']}</td><td>{escape(r['rol'])}</td><td>{r['segundos']}</td><td>{r['distancia_m']}</td>"
            f"<td>{r['m_por_min']}</td><td>{r['vel_max_kmh']}</td><td>{r['m_alta']}</td><td>{r['m_sprint']}</td>"
            f"<td>{r['esfuerzos_alta']}</td><td>{r['sprints']}</td><td>{r.get('toques', 0)}</td></tr>" for r in rs)
        return f'<table><tr>{cab}</tr>{cuerpo}</table>'

    def lista_eventos():
        if not eventos:
            return '<p>Sin eventos.</p>'
        filas_ev = []
        for e in eventos:
            if e['tipo'] == 'remate':
                vel = f" a {e['vel_kmh']} km/h" if e.get('vel_kmh') else ''
                d = (f"#{e['id']} remata{vel} desde {e['distancia_m']} m" + (' (al arco)' if e['al_arco'] else '')
                     + (' · PROBABLE GOL (después hubo saque del medio)' if e.get('gol_probable') else ''))
            elif e['tipo'] == 'saque':
                d = RE.NOMBRES.get(e['despues_de'], e['saque']) + f" · parado desde {e['parado_desde']:.1f} s"
            elif e['tipo'] == 'pase':
                d = f"#{e['de']} → #{e['a']} ({e['largo_m']} m)"
            else:
                d = f"#{e['a']} le roba a #{e['de']}"
            filas_ev.append(f"<tr><td>{e['t']:.1f}</td><td>{e['tipo']}</td><td>{e['equipo']}</td><td>{escape(d)}</td>"
                            f"<td>{e['confianza']}</td></tr>")
        return ('<table><tr><th>Seg.</th><th>Tipo</th><th>Equipo</th><th>Qué</th><th>Confianza</th></tr>'
                + ''.join(filas_ev) + '</table>')

    ppc = res['personas_por_cuadro']
    pos = res.get('posesion') or {}
    pa, pb = pos.get('A_pct'), pos.get('B_pct')
    err = res['calibracion_error_m']
    err_txt = 'sin medir (marcá 5 puntos o más)' if err is None else f'{err:.2f} m'
    roles = res.get('roles', {})
    pel = res['pelota']
    html = f"""<!doctype html><html lang="es"><meta charset="utf-8"><title>Analizador · {escape(os.path.basename(carpeta))}</title>
<style>body{{background:#0b0b0b;color:#eee;font-family:system-ui,sans-serif;max-width:1300px;margin:auto;padding:24px}}
h1{{color:#00ff88}} h2{{margin-top:32px}} .kpis{{display:grid;grid-template-columns:repeat(auto-fit,minmax(200px,1fr));gap:12px}}
.k{{background:#151515;border:1px solid #2a2a2a;border-radius:10px;padding:14px}} .k b{{font:700 1.6rem 'JetBrains Mono',monospace;color:#00ff88;display:block}}
table{{border-collapse:collapse;width:100%;font-size:.9rem}} td,th{{border-bottom:1px solid #2a2a2a;padding:6px;text-align:right}} th{{color:#999}}
td:first-child,th:first-child{{text-align:left}} img,video{{max-width:100%;border-radius:10px;border:1px solid #2a2a2a}}
.grid{{display:grid;grid-template-columns:1fr 1fr;gap:12px}} .nota{{color:#aaa;font-size:.9rem}}
.aviso{{background:#2a2200;border:1px solid #665500;border-radius:10px;padding:10px 14px;color:#ffd866}}</style>
<h1>Análisis de futsal por IA</h1>
<p class="nota">Video: {escape(str(args.video))} · desde el segundo {args.desde} · {res['segundos_de_video']} s analizados ·
modelo RF-DETR {args.modelo} · {args.fps} cuadros/s · cancha {C.LARGO:g} × {C.ANCHO:g} m · error de calibración {err_txt}
{' · lente gran angular corregido' if res['lente_k1'] else ''}</p>
<h2>Calidad de la detección</h2>
<div class="kpis">
<div class="k"><b>{ppc['A']} / {ppc['B']}</b>Jugadores de campo por cuadro (A / B). Lo ideal: 4 / 4</div>
<div class="k"><b>{roles.get('arquero', 0)} · {roles.get('arbitro', 0)}</b>Seguimientos de arquero · de árbitro</div>
<div class="k"><b>{res['pelota_vista_pct']}%</b>Cuadros con la pelota ({res['pelota_con_huecos_completados_pct']}% completando huecos de hasta 0,6 s)</div>
<div class="k"><b>{pel['descartados_quietos']}</b>Candidatos a pelota descartados por quietos (marcas del piso, pelotas de repuesto) de {pel['candidatos']}</div>
<div class="k"><b>{res['seguimientos_totales']}</b>Seguimientos después de unir tramos (antes: {res['seguimientos_antes_de_unir']}; {res['seguimientos_de_3s_o_mas']} de 3 s o más). Lo ideal: ~14</div>
<div class="k"><b>{res['minutos_de_proceso']} min</b>Tiempo de proceso ({res['velocidad_proceso']})</div>
</div>
<h2>El juego (estimaciones)</h2>
<p class="aviso">Posesión, pases, recuperaciones y remates salen de "qué jugador está pegado a la pelota". Son estimaciones para
revisar, no datos confirmados. Con la pelota parada (lateral, corner, saque de arco, festejo de un gol) no se cuentan.
Un saque del medio en medio del partido quiere decir que hubo un gol: confirmalo en la Revisión del Visor.</p>
<div class="kpis">
<div class="k"><b>{'—' if pa is None else f'{pa:.0f}% / {pb:.0f}%'}</b>Posesión A / B (sobre el {pos.get('cobertura_pct', 0)}% del tiempo que se pudo asignar)</div>
<div class="k"><b>{res['pases']['A']} / {res['pases']['B']}</b>Pases A / B</div>
<div class="k"><b>{res['recuperaciones']['A']} / {res['recuperaciones']['B']}</b>Recuperaciones A / B</div>
<div class="k"><b>{res['remates_candidatos']['A']} / {res['remates_candidatos']['B']}</b>Candidatos a remate A / B</div>
<div class="k"><b>{res.get('goles_probables', {}).get('A', 0)} / {res.get('goles_probables', {}).get('B', 0)}</b>Goles probables A / B (por el saque del medio que sigue)</div>
<div class="k"><b>{'—' if res.get('tiempo_efectivo_pct') is None else f"{res['tiempo_efectivo_pct']:.0f}%"}</b>Tiempo con la pelota en juego</div>
<div class="k"><b>{res['toques_en_area_rival']['A']} / {res['toques_en_area_rival']['B']}</b>Toques en el área rival A / B</div>
</div>
<h2>Video con el radar</h2><video src="resultado.mp4" controls muted></video>
<h2>Mapas de calor</h2><div class="grid"><img src="calor_A.png"><img src="calor_B.png"><img src="calor_pelota.png"></div>
<h2>Equipo A (azul)</h2>{tabla('A')}<h2>Equipo B (naranja)</h2>{tabla('B')}<h2>Otros (gris)</h2>{tabla('otros')}
<p class="nota">Zonas de intensidad de futsal: alta = 18-25 km/h, sprint = más de 25 km/h. Un esfuerzo o sprint cuenta si dura 1 s o más.
Cada ID es un seguimiento, no un jugador: cuando dos se cruzan o alguien queda tapado, el seguimiento se corta y
sigue con otro número. En la versión final esos tramos se unen con los cambios de la toma en vivo y una revisión corta.</p>
<h2>Eventos</h2>{lista_eventos()}
</html>"""
    open(os.path.join(carpeta, 'informe.html'), 'w', encoding='utf-8').write(html)


def procesar(cuadros, fps_real):
    """Todo lo que viene después de detectar: equipos, seguimiento, roles, pelota, eventos y métricas."""
    log('Separando equipos, siguiendo jugadores y uniendo tramos …')
    asignar_equipos(cuadros)
    n_cortadas = M.cajas_cortadas(cuadros)
    seguir(cuadros, fps_real)
    cortar_tramos(cuadros, fps_real)
    cal_ap = AP.calibrar(cuadros) if any(j.get('huella') is not None for c in cuadros for j in c['jugadores']) else None
    umbral_ap = cal_ap and cal_ap['umbral']
    if cal_ap:
        if umbral_ap is None:
            log('Apariencia: en este video no alcanza para distinguir a los jugadores; sigo sin ella.')
        else:
            n = cortar_por_apariencia(cuadros, umbral_ap)
            log(f'Apariencia: umbral {umbral_ap:.2f} (distintos ≤ {cal_ap["distintas_p90"]:.2f}, '
                f'mismo ≈ {cal_ap["mismas_p50"]:.2f}) · {n} cortes donde cambió la persona')
    sacados = sacar_quietos_afuera(cuadros, fps_real)
    antes, _ = unir_seguimientos(cuadros, umbral_ap=umbral_ap)
    # el equipo de cada seguimiento final: el que más veces tuvo
    votos = {}
    for c in cuadros:
        for j in c['jugadores']:
            votos.setdefault(j['id'], []).append(j['equipo'])
    equipos = {k: max(set(v), key=v.count) for k, v in votos.items()}
    # el equipo que más se le vio, sin contar "otros": sirve si al final no es arquero ni árbitro
    de_equipo = {}
    for k, v in votos.items():
        n = {e: v.count(e) for e in ('A', 'B')}
        e = max(n, key=n.get)
        if n[e] >= 0.25 * len(v):
            de_equipo[k] = e
    for c in cuadros:
        for j in c['jugadores']:
            j['equipo'] = equipos[j['id']]
    log('Arqueros, árbitros y pelota …')
    roles = RO.asignar_roles(cuadros, equipos, C.LARGO, C.ANCHO, de_equipo)
    info_pelota = PE.recorrido(cuadros, C.LARGO, C.ANCHO)
    eventos, res_ev = EV.analizar(cuadros, C.LARGO, C.ANCHO)
    filas = M.metricas(cuadros, roles, fps_real)
    for r in filas:
        r['toques'] = res_ev.get('toques_por_id', {}).get(r['id'], 0)
    res_ev['apariencia'] = cal_ap
    total_det = sum(len(c['personas']) for c in cuadros)
    res_ev['cajas_cortadas_pct'] = round(100 * n_cortadas / total_det, 1) if total_det else 0
    return roles, info_pelota, eventos, res_ev, filas, antes, sacados


# ── PRINCIPAL ───────────────────────────────────────────────────────────────
def main():
    ap = argparse.ArgumentParser(description='VirtualClub · análisis de video de futsal')
    ap.add_argument('--video', required=True, help='Link de YouTube/Vimeo/Drive o archivo .mp4')
    ap.add_argument('--desde', type=float, default=0, help='Segundo del video donde empezar')
    ap.add_argument('--duracion', type=float, default=300, help='Segundos a analizar (0 = todo)')
    ap.add_argument('--salida', default='resultados/prueba', help='Carpeta de resultados')
    ap.add_argument('--calib', help='calibracion.json ya hecho (para no marcar de nuevo)')
    ap.add_argument('--largo', type=float, help='Largo de la cancha en metros (por defecto 40, o el de la calibración)')
    ap.add_argument('--ancho', type=float, help='Ancho de la cancha en metros (por defecto 20, o el de la calibración)')
    ap.add_argument('--fps', type=float, default=10, help='Cuadros por segundo a analizar (10 alcanza; 25 para la pelota)')
    ap.add_argument('--modelo', choices=['nano', 'small', 'medium'], default='medium')
    ap.add_argument('--lote', type=int, default=0, help='Cuadros por tanda (0 = automático)')
    ap.add_argument('--pelota-futsal', choices=['auto', 'no'], default='auto',
                    help='Usar el detector de pelota entrenado con futsal (modelos/pelota_futsal.pth) si está')
    ap.add_argument('--pelota-fina', choices=['auto', 'si', 'no'], default='auto',
                    help='Buscar la pelota también en recortes a tamaño real (más lento; auto = sí con GPU)')
    ap.add_argument('--camara-lejana', choices=['si', 'no'], default='no',
                    help='Cámara alta o lejana: buscar jugadores también en recortes a tamaño real (2 a 3 veces más lento)')
    ap.add_argument('--apariencia', choices=['si', 'no'], default='si',
                    help='Reconocer a cada jugador por su apariencia para no mezclarlos (baja un modelo de 8,7 MB)')
    ap.add_argument('--dorsales', choices=['si', 'no'], default='si',
                    help='Intentar leer el número de la camiseta (experimental; baja un lector de 34,5 MB)')
    ap.add_argument('--no-abrir', action='store_true', help='No abrir el informe al terminar')
    args = ap.parse_args()

    os.makedirs(args.salida, exist_ok=True)
    ruta, desde = conseguir_video(args.video, args.desde, args.duracion, args.salida)
    duracion = args.duracion

    ruta_calib = os.path.join(args.salida, 'calibracion.json')
    origen = args.calib or (ruta_calib if os.path.exists(ruta_calib) else None)
    if origen:
        calib = C.cargar_calib(origen)  # trae las medidas con las que se calibró
        if args.largo or args.ancho:
            if calib.get('largo') and (args.largo or C.LARGO, args.ancho or C.ANCHO) != (calib['largo'], calib['ancho']):
                sys.exit('Esa calibración se hizo con otras medidas de cancha: borrala y volvé a calibrar.')
            C.configurar(args.largo or C.LARGO, args.ancho or C.ANCHO)
        if os.path.abspath(origen) != os.path.abspath(ruta_calib):
            shutil.copy(origen, ruta_calib)
        else:
            log('Uso la calibración guardada:', ruta_calib, '(borrala para marcar de nuevo)')
    else:
        C.configurar(args.largo or 40, args.ancho or 20)
        log(f'Calibración (cancha de {C.LARGO:g} × {C.ANCHO:g} m): marcá los puntos de la cancha en la ventana que se abre.')
        calib = C.calibrar_interactivo(leer_cuadro(ruta, desde + 1), ruta_calib)
    cal = C.Calibracion(calib)
    if cal.error_m is not None:
        log(f'Error de la calibración: {cal.error_m:.2f} m' + (' (alto: conviene rehacerla)' if cal.error_m > 0.5 else ''))
    cv2.imwrite(os.path.join(args.salida, 'calibracion.jpg'), C.dibujar_sobre_video(leer_cuadro(ruta, desde + 1), cal))
    firma_calib = [calib['img'], calib['cancha'], calib.get('k1', 0), C.LARGO, C.ANCHO]

    import torch
    lote = args.lote or (8 if torch.cuda.is_available() else 1)
    fina = args.pelota_fina == 'si' or (args.pelota_fina == 'auto' and torch.cuda.is_available())
    m_pel = MODELO_PELOTA if args.pelota_futsal == 'auto' and os.path.exists(MODELO_PELOTA) else None
    cuadros, fps_real, seg = detectar(ruta, desde, duracion, cal, args.fps, lote, args.modelo, fina, args.salida, firma_calib,
                                      m_pel, args.camara_lejana == 'si')
    if not cuadros:
        sys.exit('No se analizó ningún cuadro.')
    if args.apariencia == 'si':
        modelo_ap = AP.cargar_modelo(log)
        if modelo_ap:
            log('Reconociendo a cada jugador por su apariencia' + (' (placa de video)' if modelo_ap.en_gpu else '') + ' …')
            t_ap = time.time()
            n = AP.calcular(ruta, cuadros, modelo_ap, args.salida,
                            f'{os.path.basename(ruta)}|{os.path.getsize(ruta)}|{args.fps}|{args.modelo}', log)
            log(f'Apariencia: {n} huellas en {time.time() - t_ap:.0f} s')
    roles, info_pelota, eventos, res_ev, filas, antes, sacados = procesar(cuadros, fps_real)
    res = resumen(cuadros, filas, seg, cuadros[-1]['t'] - cuadros[0]['t'], {'antes': antes, 'sacados': sacados},
                  info_pelota, roles, cal, res_ev)
    log(json.dumps({k: v for k, v in res.items() if k != 'lados'}, ensure_ascii=False, indent=1))

    log('Armando el video y los mapas …')
    for eq in ('A', 'B'):
        pts = [(j['x'], j['y']) for c in cuadros for j in c['jugadores'] if j['equipo'] == eq]
        mapa_calor(np.array(pts), os.path.join(args.salida, f'calor_{eq}.png'),
                   'Equipo A (azul)' if eq == 'A' else 'Equipo B (naranja)')
    mapa_calor(np.array([(c['pelota']['x'], c['pelota']['y']) for c in cuadros
                         if c['pelota'] and not c['pelota'].get('interpolada')]),
               os.path.join(args.salida, 'calor_pelota.png'), 'Pelota')
    video_resultado(ruta, cuadros, fps_real, os.path.join(args.salida, 'resultado.mp4'))

    guardar_csv(os.path.join(args.salida, 'jugadores.csv'), filas)
    guardar_csv(os.path.join(args.salida, 'eventos.csv'), eventos)
    parecidos = AP.parecidos(cuadros, roles, (res.get('apariencia') or {}).get('umbral'))
    for c in cuadros:
        c.pop('personas', None)
        c.pop('pelotas', None)
        for j in c['jugadores']:
            j.pop('huella', None)
    with open(os.path.join(args.salida, 'eventos.json'), 'w', encoding='utf-8') as fh:
        json.dump(eventos, fh, ensure_ascii=False, indent=1)
    with open(os.path.join(args.salida, 'datos.json'), 'w', encoding='utf-8') as fh:
        json.dump({'resumen': res, 'roles': {str(k): v for k, v in roles.items()},
                   'equipos': {str(k): v['equipo'] for k, v in roles.items()},
                   'calibracion': calib, 'eventos': eventos, 'cuadros': cuadros}, fh)
    informe_html(args.salida, res, filas, eventos, args)
    meta = {'titulo': os.path.basename(os.path.normpath(args.salida)), 'video_fuente': args.video, 'desde': args.desde,
            'video_descargado': not os.path.exists(args.video), 'fps': round(fps_real, 3), 'largo': C.LARGO,
            'ancho': C.ANCHO, 'calibracion_error_m': cal.error_m, 'modelo': args.modelo}
    datos_visor = EX.partido(meta, cuadros, roles, filas, eventos, res, EV.controles_en_juego(cuadros, res_ev), calib.get('tam_video'), parecidos)
    n_fotos, n_clips = FO.agregar(datos_visor, ruta, cuadros, log)
    log(f'Fotos para la revisión: {n_fotos} de jugadores, {n_clips} jugadas en clip')
    if args.dorsales == 'si':
        n_dor = DO.agregar(datos_visor, ruta, cuadros, datos_visor.get('roles') or {}, args.salida, log)
        log(f'Dorsales leídos: {n_dor} (mirá dorsales.html para ver qué se pudo leer)')
    EX.guardar(os.path.join(args.salida, 'partido.json'), datos_visor)
    log('Para verlo en el Visor: abrí', os.path.abspath(os.path.join(args.salida, 'partido.json')))
    ruta_inf = os.path.abspath(os.path.join(args.salida, 'informe.html'))
    log('Listo:', ruta_inf)
    if not args.no_abrir:
        webbrowser.open('file://' + ruta_inf)


if __name__ == '__main__':
    main()
