"""Detección por bloques que se puede retomar.

Un partido de futsal (2 x 20 minutos de reloj parado) dura más de una hora de video.
Si se corta la luz o se cierra la compu a mitad de la noche, no hay que empezar de cero:
cada minuto de video detectado se guarda en su propio archivo y al volver a correr se
saltean los bloques que ya están.

Los bloques se guardan junto con la configuración que los produjo (video, tramo,
cuadros por segundo, modelo, calibración). Si algo de eso cambia, los bloques viejos se
apartan y se vuelve a detectar: nunca se mezclan detecciones de configuraciones distintas.
"""
import gzip
import hashlib
import json
import os
import time

VERSION = 2  # subir si cambia lo que se guarda por cuadro


def plan(ini, fin, paso, fps, seg_bloque=60.0):
    """Bloques [(n, f0, f1)] de cuadros del video. Cada bloque arranca en un cuadro que se
    analiza (ini + múltiplo de paso), así los bloques encajan sin repetir ni saltear cuadros."""
    por_bloque = max(paso, int(round(seg_bloque * fps / paso)) * paso)
    out = []
    f0, n = ini, 0
    while f0 < fin:
        f1 = min(fin, f0 + por_bloque)
        out.append((n, f0, f1))
        f0, n = f1, n + 1
    return out


class Cache:
    def __init__(self, carpeta, config):
        self.dir = os.path.join(carpeta, 'deteccion')
        self.config = {**config, 'version': VERSION}
        self.firma = hashlib.sha1(json.dumps(self.config, sort_keys=True).encode()).hexdigest()[:12]
        ruta_cfg = os.path.join(self.dir, 'config.json')
        if os.path.exists(ruta_cfg):
            with open(ruta_cfg, encoding='utf-8') as fh:
                vieja = json.load(fh)
            if vieja.get('firma') != self.firma:
                apartada = f'{self.dir}_vieja_{time.strftime("%Y%m%d_%H%M%S")}'
                os.replace(self.dir, apartada)
                print(f'La configuración cambió: aparto las detecciones anteriores en {apartada}')
        os.makedirs(self.dir, exist_ok=True)
        with open(ruta_cfg, 'w', encoding='utf-8') as fh:
            json.dump({'firma': self.firma, **self.config}, fh, indent=1, ensure_ascii=False)

    def _ruta(self, n):
        return os.path.join(self.dir, f'bloque_{n:04d}.json.gz')

    def listo(self, n):
        return os.path.exists(self._ruta(n))

    def leer(self, n):
        with gzip.open(self._ruta(n), 'rt', encoding='utf-8') as fh:
            return json.load(fh)

    def guardar(self, n, cuadros):
        """Escribe en un temporal y lo renombra: un corte a mitad de escritura no deja un bloque roto."""
        tmp = self._ruta(n) + '.tmp'
        with gzip.open(tmp, 'wt', encoding='utf-8') as fh:
            json.dump(cuadros, fh)
        os.replace(tmp, self._ruta(n))
