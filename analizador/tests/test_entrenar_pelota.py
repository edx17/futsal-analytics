"""La preparación del dataset para el detector de pelota (el entrenamiento necesita GPU y no se
prueba acá)."""
import json
import os
import sys
import zipfile

import cv2
import numpy as np

sys.path.insert(0, os.path.dirname(os.path.dirname(os.path.abspath(__file__))))

import entrenar_pelota as EP  # noqa: E402


def _dataset(carpeta, parte, n, rng):
    os.makedirs(carpeta / parte, exist_ok=True)
    imgs, anns = [], []
    for i in range(n):
        img = np.full((1080, 1920, 3), (60, 120, 70), np.uint8)
        x, y = int(rng.integers(50, 1850)), int(rng.integers(50, 1030))
        cv2.circle(img, (x, y), 6, (250, 250, 250), -1)
        nombre = f'{parte}_{i}.jpg'
        cv2.imwrite(str(carpeta / parte / nombre), img)
        imgs.append({'id': i, 'file_name': nombre, 'width': 1920, 'height': 1080})
        anns.append({'id': 2 * i, 'image_id': i, 'category_id': 2, 'bbox': [x - 6, y - 6, 12, 12]})
        anns.append({'id': 2 * i + 1, 'image_id': i, 'category_id': 1, 'bbox': [100, 100, 40, 120]})  # una persona
    coco = {'images': imgs, 'annotations': anns,
            'categories': [{'id': 0, 'name': 'futsal'}, {'id': 1, 'name': 'player'}, {'id': 2, 'name': 'Ball'}]}
    (carpeta / parte / '_annotations.coco.json').write_text(json.dumps(coco))


def test_recortes_con_la_pelota_entera(tmp_path):
    rng = np.random.default_rng(0)
    ds = tmp_path / 'roboflow'
    _dataset(ds, 'train', 6, rng)
    _dataset(ds, 'valid', 2, rng)
    zipeado = tmp_path / 'futsal.zip'
    with zipfile.ZipFile(zipeado, 'w') as z:
        for raiz, _, archivos in os.walk(ds):
            for a in archivos:
                z.write(os.path.join(raiz, a), os.path.relpath(os.path.join(raiz, a), ds))
    cocos = EP.abrir([str(zipeado)], str(tmp_path / 'tmp'))
    partes = EP.separar(cocos)
    assert len(partes['valid']) == 2 and partes['test']          # el test sale del train
    assert all(len(i[3]) == 1 for p in partes.values() for i in p)  # sólo la pelota, no la persona
    res = EP.armar_recortes(partes, str(tmp_path / 'recortes'))
    for parte, (n_img, n_pel) in res.items():
        assert n_pel == len(partes[parte])                       # cada pelota en su recorte
        d = json.loads((tmp_path / 'recortes' / parte / '_annotations.coco.json').read_text())
        for a in d['annotations']:
            x, y, w, h = a['bbox']
            assert a['category_id'] == 1 and 0 <= x and x + w <= EP.LADO and 0 <= y and y + h <= EP.LADO
            img = cv2.imread(str(tmp_path / 'recortes' / parte / d['images'][a['image_id']]['file_name']))
            assert img.shape[:2] == (EP.LADO, EP.LADO)
            assert img[int(y + h / 2), int(x + w / 2)].mean() > 200   # la pelota blanca está ahí


def test_sin_pelotas_avisa(tmp_path):
    (tmp_path / 'train').mkdir()
    (tmp_path / 'train' / '_annotations.coco.json').write_text(json.dumps(
        {'images': [], 'annotations': [], 'categories': [{'id': 1, 'name': 'player'}]}))
    try:
        EP.separar(EP.abrir([str(tmp_path)], str(tmp_path)))
    except SystemExit as e:
        assert 'player' in str(e)
    else:
        raise AssertionError('tenía que avisar')


def test_formato_yolo(tmp_path):
    rng = np.random.default_rng(1)
    ds = tmp_path / 'yolo'
    centros = {}
    for parte, n in (('train', 4), ('valid', 2)):
        (ds / parte / 'images').mkdir(parents=True)
        (ds / parte / 'labels').mkdir(parents=True)
        for i in range(n):
            img = np.full((720, 1280, 3), (60, 120, 70), np.uint8)
            x, y = int(rng.integers(50, 1230)), int(rng.integers(50, 670))
            cv2.circle(img, (x, y), 6, (250, 250, 250), -1)
            cv2.imwrite(str(ds / parte / 'images' / f'{i}.jpg'), img)
            (ds / parte / 'labels' / f'{i}.txt').write_text(f'1 {x / 1280} {y / 720} {12 / 1280} {12 / 720}\n0 0.1 0.1 0.05 0.2\n')
            centros[(parte, i)] = (x, y)
    (ds / 'data.yaml').write_text("train: ../train/images\nval: ../valid/images\nnc: 2\nnames: ['player', 'ball']\n")
    zipeado = tmp_path / 'yolo.zip'
    with zipfile.ZipFile(zipeado, 'w') as z:
        for raiz, _, archivos in os.walk(ds):
            for a in archivos:
                z.write(os.path.join(raiz, a), os.path.relpath(os.path.join(raiz, a), ds))
    partes = EP.separar(EP.abrir([str(zipeado)], str(tmp_path / 'tmp')))
    assert len(partes['valid']) == 2 and len(partes['train']) + len(partes['test']) == 4
    for p in partes.values():
        for ruta, w, h, cajas in p:
            assert (w, h) == (1280, 720) and len(cajas) == 1
            x, y, bw, bh = cajas[0]
            assert cv2.imread(ruta)[int(y + bh / 2), int(x + bw / 2)].mean() > 200


def test_nombres_yolo_en_lista(tmp_path):
    f = tmp_path / 'data.yaml'
    f.write_text('names:\n  0: futsal-ball\n  1: player\n')
    assert EP._nombres_yolo(str(f)) == ['futsal-ball', 'player']


def test_achicar_respeta_el_maximo():
    partes = {'train': list(range(10000)), 'valid': list(range(100)), 'test': list(range(900))}
    a = EP.achicar(partes)
    assert len(a['train']) == EP.MAXIMO['train'] and len(set(a['train'])) == EP.MAXIMO['train']
    assert a['valid'] == partes['valid'] and len(a['test']) == EP.MAXIMO['test']
