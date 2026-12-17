"""Entrena un detector de PELOTA DE FUTSAL a partir de imágenes etiquetadas (formato COCO).

El detector que trae el analizador (RF-DETR entrenado con COCO) ve "sports ball": cualquier
pelota en cualquier foto. En un video de futsal desde la tribuna la pelota mide pocos píxeles,
se confunde con marcas del piso y casi no se la ve cuando va rápido (en el primer partido real
se veía el 48 % del tiempo). Un modelo afinado con imágenes de futsal la ve mucho mejor.

1. Bajar un dataset de futsal con la pelota etiquetada, por ejemplo de Roboflow Universe
   (https://universe.roboflow.com, buscar "futsal ball"): Download Dataset → formato
   "COCO" → zip. Se pueden juntar varios.
2. python entrenar_pelota.py dataset1.zip [dataset2.zip ...] [--epocas 40]
3. El modelo queda en analizador/modelos/pelota_futsal.pth y el analizador lo usa solo.
   (Para no usarlo: --pelota-futsal no al analizar, o borrar el archivo.)

Qué hace:
- Se queda sólo con la pelota (las otras clases del dataset se ignoran: las personas las
  sigue viendo el modelo general).
- Arma recortes de 576×576 alrededor de cada pelota (y algunos sin pelota): es el mismo
  tamaño con el que el analizador busca la pelota, así no se achica y no desaparece.
- Entrena RF-DETR Nano (el más chico: entra en una GTX 1660 de 6 GB) y al final mide qué
  parte de las pelotas de prueba encuentra.

Necesita la GPU (en el procesador tarda días) y los paquetes de entrenamiento:
  pip install "rfdetr[train,loggers]"   (lo hace el Analizador con «Instalar lo que falta»)
"""
import argparse
import glob
import json
import os
import random
import re
import shutil
import sys
import tempfile
import time
import zipfile

import cv2
import numpy as np

AQUI = os.path.dirname(os.path.abspath(__file__))
MODELOS = os.path.join(AQUI, 'modelos')
MODELO = os.path.join(MODELOS, 'pelota_futsal.pth')
INFO = os.path.join(MODELOS, 'pelota_futsal.json')
LADO = 576                        # recortes de entrenamiento = recortes del analizador
ES_PELOTA = re.compile(r'ball|pelota|bal[oó]n|bola', re.I)
MAXIMO = {'train': 6000, 'valid': 800, 'test': 800}   # imágenes por parte: más no mejora y tarda horas
NEGATIVOS = 0.35                  # recortes sin pelota por cada imagen (para que aprenda qué NO es)


def log(*a):
    print(*a, flush=True)


# ── 1. los datos ────────────────────────────────────────────────────────────
def abrir(fuentes, tmp):
    """Cada fuente (zip o carpeta) → lista de (carpeta_imagenes, coco_json)."""
    out = []
    for i, f in enumerate(fuentes):
        antes = len(out)
        if f.lower().endswith('.zip'):
            dst = os.path.join(tmp, f'fuente{i}')
            with zipfile.ZipFile(f) as z:
                z.extractall(dst)
            f = dst
        for js in glob.glob(os.path.join(f, '**', '*.json'), recursive=True):
            try:
                with open(js, encoding='utf-8') as fh:
                    d = json.load(fh)
            except (OSError, ValueError):
                continue
            if isinstance(d, dict) and 'images' in d and 'annotations' in d and 'categories' in d:
                out.append((os.path.dirname(js), d, js))
        if len(out) == antes:            # no era COCO: ¿lo exportaron en formato YOLO?
            out += desde_yolo(f)
    return out


def _nombres_yolo(ruta):
    """Los nombres de clase de un data.yaml (sin depender de PyYAML)."""
    with open(ruta, encoding='utf-8') as fh:
        texto = fh.read()
    try:
        import yaml
        n = (yaml.safe_load(texto) or {}).get('names')
        if isinstance(n, dict):
            return [str(n[k]) for k in sorted(n, key=int)]
        if isinstance(n, list):
            return [str(x) for x in n]
    except ImportError:
        pass
    m = re.search(r'^names:\s*\[(.*?)\]', texto, re.M | re.S)
    if m:
        return [x.strip().strip('\'"') for x in m.group(1).split(',') if x.strip()]
    m = re.search(r'^names:\s*\n((?:[ \t]+.*\n?)+)', texto, re.M)
    if m:
        return [re.sub(r'^\s*(-|\d+:)\s*', '', x).strip().strip('\'"') for x in m.group(1).splitlines() if x.strip()]
    return []


def desde_yolo(carpeta):
    """Un dataset exportado en formato YOLO (data.yaml + */images + */labels) → como COCO."""
    yamls = glob.glob(os.path.join(carpeta, '**', 'data.yaml'), recursive=True)
    if not yamls:
        return []
    nombres = _nombres_yolo(yamls[0])
    out = []
    for imgs in glob.glob(os.path.join(carpeta, '**', 'images'), recursive=True):
        parte = os.path.dirname(imgs)
        labels = os.path.join(parte, 'labels')
        if not os.path.isdir(labels):
            continue
        d = {'images': [], 'annotations': [], 'categories': [{'id': i, 'name': n} for i, n in enumerate(nombres)]}
        for ruta in sorted(glob.glob(os.path.join(imgs, '*'))):
            if os.path.splitext(ruta)[1].lower() not in ('.jpg', '.jpeg', '.png', '.bmp', '.webp'):
                continue
            img = cv2.imread(ruta)
            if img is None:
                continue
            h, w = img.shape[:2]
            iid = len(d['images'])
            d['images'].append({'id': iid, 'file_name': os.path.join('images', os.path.basename(ruta)), 'width': w, 'height': h})
            txt = os.path.join(labels, os.path.splitext(os.path.basename(ruta))[0] + '.txt')
            if not os.path.exists(txt):
                continue
            with open(txt, encoding='utf-8') as fh:
                for linea in fh:
                    v = linea.split()
                    if len(v) != 5:          # polígonos (segmentación): no sirven acá
                        continue
                    c, cx, cy, bw, bh = int(float(v[0])), *map(float, v[1:])
                    d['annotations'].append({'id': len(d['annotations']), 'image_id': iid, 'category_id': c,
                                             'bbox': [(cx - bw / 2) * w, (cy - bh / 2) * h, bw * w, bh * h]})
        if d['images']:
            out.append((parte, d, os.path.join(parte, 'labels')))
    return out


def separar(coco_list, semilla=0):
    """Imágenes con sus pelotas: {'train': [...], 'valid': [...], 'test': [...]}.
    Cada una: (ruta, ancho, alto, [cajas xywh]). Si el dataset no trae valid/test, se separa."""
    rng = random.Random(semilla)
    partes = {'train': [], 'valid': [], 'test': []}
    sin_parte = []
    clases_vistas = set()
    for carpeta, d, ruta_js in coco_list:
        cats = {c['id']: c['name'] for c in d['categories']}
        clases_vistas.update(cats.values())
        pelotas = {k for k, n in cats.items() if ES_PELOTA.search(n or '')}
        por_img = {}
        for a in d['annotations']:
            if a.get('category_id') in pelotas and a.get('bbox'):
                por_img.setdefault(a['image_id'], []).append([float(v) for v in a['bbox']])
        nombre = os.path.basename(carpeta).lower()
        parte = 'train' if 'train' in nombre else 'valid' if 'valid' in nombre or 'val' == nombre else \
                'test' if 'test' in nombre else None
        for im in d['images']:
            ruta = os.path.join(carpeta, im['file_name'])
            if not os.path.exists(ruta):
                continue
            item = (ruta, im.get('width'), im.get('height'), por_img.get(im['id'], []))
            (partes[parte] if parte else sin_parte).append(item)
    if not any(i[3] for p in partes.values() for i in p) and not any(i[3] for i in sin_parte):
        raise SystemExit('No encontré ninguna pelota etiquetada. Clases del dataset: '
                         + ', '.join(sorted(clases_vistas)) + '. La clase tiene que llamarse "ball", "pelota" o parecido.')
    rng.shuffle(sin_parte)
    for item in sin_parte:
        r = rng.random()
        partes['valid' if r < 0.12 else 'test' if r < 0.2 else 'train'].append(item)
    # sin valid o test: se sacan del train
    for falta, frac in (('valid', 0.12), ('test', 0.08)):
        if not partes[falta] and partes['train']:
            rng.shuffle(partes['train'])
            n = max(1, int(len(partes['train']) * frac))
            partes[falta], partes['train'] = partes['train'][:n], partes['train'][n:]
    return partes


def _ventana(ancho, alto, cx, cy, rng):
    """Un recorte LADO×LADO que contiene (cx, cy), en un lugar al azar."""
    def eje(c, total):
        if total <= LADO:
            return 0
        lo, hi = max(0, int(c) - LADO + 24), min(total - LADO, int(c) - 24)
        return rng.randint(lo, max(lo, hi))
    return eje(cx, ancho), eje(cy, alto)


def achicar(partes, semilla=0):
    """Si hay más imágenes que MAXIMO, se queda con una muestra al azar (repartida entre datasets)."""
    rng = random.Random(semilla)
    return {p: (rng.sample(items, MAXIMO[p]) if len(items) > MAXIMO.get(p, len(items)) else items)
            for p, items in partes.items()}


def armar_recortes(partes, salida, semilla=0):
    """Escribe el dataset de recortes (formato COCO de Roboflow, que entiende RF-DETR).
    Devuelve {parte: (imagenes, pelotas)}."""
    import cv2
    rng = random.Random(semilla)
    resumen = {}
    for parte, items in partes.items():
        dst = os.path.join(salida, parte)
        os.makedirs(dst, exist_ok=True)
        imgs, anns = [], []
        for ruta, _, _, cajas in items:
            img = cv2.imread(ruta)
            if img is None:
                continue
            alto, ancho = img.shape[:2]
            ventanas = [_ventana(ancho, alto, x + w / 2, y + h / 2, rng) for x, y, w, h in cajas]
            if rng.random() < NEGATIVOS or not cajas:
                ventanas.append((rng.randint(0, max(0, ancho - LADO)), rng.randint(0, max(0, alto - LADO))))
            for x0, y0 in ventanas:
                rec = np.zeros((LADO, LADO, 3), np.uint8)
                trozo = img[y0:y0 + LADO, x0:x0 + LADO]
                rec[:trozo.shape[0], :trozo.shape[1]] = trozo
                nombre = f'{len(imgs):06d}.jpg'
                cv2.imwrite(os.path.join(dst, nombre), rec, [cv2.IMWRITE_JPEG_QUALITY, 92])
                id_img = len(imgs)
                imgs.append({'id': id_img, 'file_name': nombre, 'width': LADO, 'height': LADO})
                for x, y, w, h in cajas:
                    # la parte de la pelota que cae en el recorte (si queda casi entera)
                    a0, b0 = max(x, x0), max(y, y0)
                    a1, b1 = min(x + w, x0 + trozo.shape[1]), min(y + h, y0 + trozo.shape[0])
                    if a1 - a0 < 0.6 * w or b1 - b0 < 0.6 * h:
                        continue
                    anns.append({'id': len(anns), 'image_id': id_img, 'category_id': 1,
                                 'bbox': [a0 - x0, b0 - y0, a1 - a0, b1 - b0], 'area': (a1 - a0) * (b1 - b0), 'iscrowd': 0})
        coco = {'images': imgs, 'annotations': anns,
                'categories': [{'id': 0, 'name': 'pelotas', 'supercategory': 'none'},
                               {'id': 1, 'name': 'pelota', 'supercategory': 'pelotas'}]}
        with open(os.path.join(dst, '_annotations.coco.json'), 'w', encoding='utf-8') as fh:
            json.dump(coco, fh)
        resumen[parte] = (len(imgs), len(anns))
    return resumen


# ── 2. entrenar ─────────────────────────────────────────────────────────────
AVISO_CADA_S = 30                 # cada cuánto se informa el avance dentro de una época
LENTO_IMG_S = 3.0                 # menos imágenes por segundo que esto en la placa: algo anda mal


def _callback_avance(lote, tiempos=False):
    """Un callback de Lightning que informa el avance real: lotes hechos, imágenes por segundo,
    memoria de la placa, y cada época terminada con su precisión en validación."""
    import pytorch_lightning as pl
    import torch

    class Avance(pl.Callback):
        def on_train_start(self, trainer, module):
            self.t0 = time.time()
            self.ultimo = 0.0
            self.imgs = 0
            self.lento_avisado = False
            self.medidas = {}

        # tiempos por lote (sólo en el diagnóstico: sincronizar la placa frena un poco)
        def _ahora(self):
            if tiempos and torch.cuda.is_available():
                torch.cuda.synchronize()
            return time.perf_counter()

        def on_train_batch_start(self, trainer, module, batch, batch_idx):
            if tiempos:
                t = self._ahora()
                if getattr(self, 'fin_lote', None) is not None and batch_idx > 0:
                    self.medidas.setdefault('cargar las fotos', []).append(t - self.fin_lote)
                self.inicio_lote = t

        def on_before_backward(self, trainer, module, loss):
            if tiempos:
                self.t_atras = self._ahora()
                self.medidas.setdefault('cálculo hacia adelante', []).append(self.t_atras - self.inicio_lote)

        def on_after_backward(self, trainer, module):
            if tiempos:
                self.t_fin_atras = self._ahora()
                self.medidas.setdefault('cálculo hacia atrás', []).append(self.t_fin_atras - self.t_atras)

        def on_train_end(self, trainer, module):
            if tiempos and self.medidas:
                partes = [f'{k} {1000 * float(np.median(v[3:] or v)):.0f} ms' for k, v in self.medidas.items()]
                log('Tiempos por lote (mediana): ' + ' · '.join(partes))

        def on_train_batch_end(self, trainer, module, outputs, batch, batch_idx):
            if tiempos:
                t = self._ahora()
                if getattr(self, 't_fin_atras', None) is not None:
                    self.medidas.setdefault('corregir el modelo', []).append(t - self.t_fin_atras)
                self.fin_lote = t
            self.imgs += lote
            ahora = time.time()
            if ahora - self.ultimo < AVISO_CADA_S:
                return
            self.ultimo = ahora
            por_epoca = max(1, int(trainer.num_training_batches or 1))
            total = por_epoca * max(1, trainer.max_epochs or 1)
            hechos = trainer.current_epoch * por_epoca + batch_idx + 1
            pasado = ahora - self.t0
            ips = self.imgs / max(pasado, 1e-6)
            resta = pasado / hechos * (total - hechos)
            mem = ''
            if torch.cuda.is_available():
                usada = torch.cuda.max_memory_reserved() / 2 ** 30
                tiene = torch.cuda.get_device_properties(0).total_memory / 2 ** 30
                mem = f' · placa {usada:.1f} de {tiene:.1f} GB'
            log(f'Avance {100 * hechos / total:.1f}% · época {trainer.current_epoch + 1}/{trainer.max_epochs} · '
                f'lote {batch_idx + 1}/{por_epoca} · {ips:.1f} imágenes/s{mem} · faltan ~{resta / 60:.0f} min')
            if torch.cuda.is_available() and pasado > 120 and ips < LENTO_IMG_S and not self.lento_avisado:
                self.lento_avisado = True
                log(f'Lento: {ips:.1f} imágenes por segundo (con placa deberían ser más de 10). Si la memoria de la '
                    'placa está casi llena, Windows usa la memoria común y todo va decenas de veces más lento. '
                    'Detenelo y mandame el detalle técnico.')

        def on_validation_epoch_end(self, trainer, module):
            if trainer.sanity_checking:
                return
            m = trainer.callback_metrics
            clave = next((k for k in ('val/ema_mAP_50', 'val/mAP_50') if k in m), None)
            txt = f' · precisión en validación {float(m[clave]):.2f}' if clave else ''
            k, n = trainer.current_epoch + 1, trainer.max_epochs
            pasado = time.time() - self.t0
            log(f'Época {k}/{n} lista{txt} · faltan ~{pasado / k * (n - k) / 60:.0f} min')

    return Avance()


def _con_avance(callback, **extra_trainer):
    """RF-DETR arma el Trainer de Lightning adentro de train(): se le agrega el callback (y, para
    el diagnóstico, opciones del Trainer como el medidor de tiempos)."""
    import rfdetr.training as T
    original = T.build_trainer

    def build_trainer(*a, **k):
        k['extra_callbacks'] = list(k.get('extra_callbacks') or ()) + [callback]
        k.update(extra_trainer)
        return original(*a, **k)
    T.build_trainer = build_trainer
    return lambda: setattr(T, 'build_trainer', original)


def entrenar(carpeta_datos, epocas, lote, salida):
    try:
        import torch
        from rfdetr import RFDETRNano
    except ImportError:
        raise SystemExit('Falta rfdetr o torch. En el Analizador: «Instalar lo que falta».')
    gpu = torch.cuda.is_available()
    if not lote:
        gb = torch.cuda.get_device_properties(0).total_memory / 2 ** 30 if gpu else 0
        lote = 2 if gb < 7.5 else 4 if gb < 12 else 8      # 6 GB con Windows encima: 4 no entra
    log('GPU:', torch.cuda.get_device_name(0) if gpu else 'no (en el procesador tarda muchísimo: conviene una placa NVIDIA)')
    modelo = RFDETRNano()
    if gpu:
        log(f'Memoria de la placa: {torch.cuda.get_device_properties(0).total_memory / 2 ** 30:.1f} GB · lote {lote}')
    restaurar = _con_avance(_callback_avance(lote))
    try:
        modelo.train(dataset_dir=carpeta_datos, epochs=epocas, batch_size=lote, grad_accum_steps=max(1, 16 // lote),
                     lr=1e-4, output_dir=salida, resolution=LADO, early_stopping=True, early_stopping_patience=8,
                     num_workers=0 if os.name == 'nt' else 2, tensorboard=False, progress_bar=None)
    finally:
        restaurar()
    mejor = os.path.join(salida, 'checkpoint_best_total.pth')
    if not os.path.exists(mejor):
        cands = sorted(glob.glob(os.path.join(salida, '**', '*.pth'), recursive=True), key=os.path.getmtime)
        if not cands:
            raise SystemExit('El entrenamiento no dejó ningún modelo.')
        mejor = cands[-1]
    return mejor


def diagnostico(carpeta_datos, lote, salida, lotes=60):
    """Entrena unos pocos lotes midiendo cuánto tarda cada parte, para saber qué frena."""
    import torch
    from rfdetr import RFDETRNano
    log('Diagnóstico: entreno', lotes, 'lotes midiendo los tiempos …')
    if torch.cuda.is_available():
        p = torch.cuda.get_device_properties(0)
        log(f'Placa: {p.name} · {p.total_memory / 2 ** 30:.1f} GB · torch {torch.__version__} · CUDA {torch.version.cuda}')
        a = torch.randn(4096, 4096, device='cuda')
        for tipo in (torch.float32, torch.float16):
            x = a.to(tipo)
            torch.cuda.synchronize()
            t = time.time()
            for _ in range(20):
                x @ x
            torch.cuda.synchronize()
            log(f'Placa, cuentas en {str(tipo)[6:]}: {20 * 2 * 4096 ** 3 / (time.time() - t) / 1e12:.1f} TFLOPS')
    else:
        log('Placa: no la ve torch (entrenaría en el procesador)')
    t = time.time()
    rutas = sorted(glob.glob(os.path.join(carpeta_datos, 'train', '*.jpg')))[:100]
    for r in rutas:
        cv2.imread(r)
    log(f'Disco: leer una foto tarda {1000 * (time.time() - t) / max(1, len(rutas)):.0f} ms')
    lote = lote or 2
    restaurar = _con_avance(_callback_avance(lote, tiempos=True), limit_train_batches=lotes,
                            limit_val_batches=0, max_epochs=1)
    try:
        RFDETRNano().train(dataset_dir=carpeta_datos, epochs=1, batch_size=lote, grad_accum_steps=max(1, 16 // lote),
                           lr=1e-4, output_dir=salida, resolution=LADO, num_workers=0, tensorboard=False,
                           progress_bar=None)
    finally:
        restaurar()


# ── 3. medir ────────────────────────────────────────────────────────────────
def medir(ruta_modelo, carpeta_test, umbral=0.3):
    """Qué parte de las pelotas de prueba encuentra (centro a menos de 1,5 veces su tamaño) y
    cuántas pelotas falsas marca por recorte."""
    import cv2
    from rfdetr import RFDETR
    modelo = RFDETR.from_checkpoint(ruta_modelo, trust_checkpoint=True)
    with open(os.path.join(carpeta_test, '_annotations.coco.json'), encoding='utf-8') as fh:
        d = json.load(fh)
    reales = {}
    for a in d['annotations']:
        reales.setdefault(a['image_id'], []).append(a['bbox'])
    encontradas = total = falsas = 0
    for im in d['images']:
        img = cv2.imread(os.path.join(carpeta_test, im['file_name']))
        if img is None:
            continue
        det = modelo.predict(img[:, :, ::-1].copy(), threshold=umbral)
        centros = [((x1 + x2) / 2, (y1 + y2) / 2) for x1, y1, x2, y2 in det.xyxy]
        usadas = set()
        for x, y, w, h in reales.get(im['id'], []):
            total += 1
            cx, cy = x + w / 2, y + h / 2
            cerca = [i for i, (a, b) in enumerate(centros) if i not in usadas and np.hypot(a - cx, b - cy) <= 1.5 * max(w, h, 6)]
            if cerca:
                usadas.add(cerca[0])
                encontradas += 1
        falsas += len(centros) - len(usadas)
    return {'pelotas_prueba': total, 'encontradas_pct': round(100 * encontradas / max(total, 1), 1),
            'falsas_por_recorte': round(falsas / max(len(d['images']), 1), 2), 'umbral': umbral}


def main():
    ap = argparse.ArgumentParser(description='Entrena el detector de pelota de futsal')
    ap.add_argument('fuentes', nargs='*', help='Uno o más datasets en formato COCO (zip o carpeta)')
    ap.add_argument('--epocas', type=int, default=40)
    ap.add_argument('--lote', type=int, default=0, help='Imágenes por paso (0 = según la memoria de la placa)')
    ap.add_argument('--sin-entrenar', action='store_true', help='Sólo armar los recortes (para revisar)')
    ap.add_argument('--diagnostico', action='store_true', help='Entrenar unos minutos midiendo qué parte tarda')
    args = ap.parse_args()
    base = os.path.join(AQUI, 'entrenamiento')
    datos = os.path.join(base, 'recortes')
    salida = os.path.join(base, 'corrida')
    if args.diagnostico and os.path.exists(os.path.join(datos, 'train', '_annotations.coco.json')):
        shutil.rmtree(salida, ignore_errors=True)
        return diagnostico(datos, args.lote, salida)       # usa los recortes que ya están
    for c in (datos, salida):
        shutil.rmtree(c, ignore_errors=True)
    with tempfile.TemporaryDirectory() as tmp:
        log('Preparando las imágenes …')
        cocos = abrir(args.fuentes, tmp)
        if not cocos:
            raise SystemExit('No encontré etiquetas en lo que me pasaste: hace falta un .zip de Roboflow en formato COCO o YOLO.')
        partes = separar(cocos)
        n = {p: (len(v), sum(len(i[3]) for i in v)) for p, v in partes.items()}
        log('Imágenes: ' + ' · '.join(f'{p} {a} ({b} pelotas)' for p, (a, b) in n.items()))
        partes = achicar(partes)
        if any(len(v) < n[p][0] for p, v in partes.items()):
            log('Uso una muestra: ' + ' · '.join(f'{p} {len(v)}' for p, v in partes.items()))
        res = armar_recortes(partes, datos)
    log('Recortes: ' + ' · '.join(f'{p} {a} ({b} pelotas)' for p, (a, b) in res.items()))
    if args.sin_entrenar:
        log(f'Listo: recortes en {datos}')
        return
    if args.diagnostico:
        return diagnostico(datos, args.lote, salida)
    t0 = time.time()
    log(f'Entrenando {args.epocas} épocas (se corta antes si deja de mejorar) …')
    mejor = entrenar(datos, args.epocas, args.lote, salida)
    log('Midiendo con las imágenes de prueba …')
    m = medir(mejor, os.path.join(datos, 'test'))
    os.makedirs(MODELOS, exist_ok=True)
    shutil.copy(mejor, MODELO)
    info = {'entrenado': time.strftime('%Y-%m-%d %H:%M'), 'minutos': round((time.time() - t0) / 60),
            'resolucion': LADO, 'base': 'rf-detr-nano', 'fuentes': [os.path.basename(f) for f in args.fuentes],
            'imagenes': n, 'recortes': res, 'prueba': m}
    with open(INFO, 'w', encoding='utf-8') as fh:
        json.dump(info, fh, ensure_ascii=False, indent=1)
    log(f"En la prueba encontró el {m['encontradas_pct']}% de {m['pelotas_prueba']} pelotas, "
        f"con {m['falsas_por_recorte']} falsas por recorte.")
    log(f'Listo: modelo guardado en {MODELO}')


if __name__ == '__main__':
    sys.exit(main())
