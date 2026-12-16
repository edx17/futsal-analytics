"""El partido.json que lee el Visor: formato estable y coherente con lo que se analizó."""
import json
import os
import subprocess
import sys

AQUI = os.path.dirname(os.path.dirname(os.path.abspath(__file__)))


def test_partido_json_para_el_visor(tmp_path):
    salida = tmp_path / 'partido.json'
    subprocess.run([sys.executable, 'simular.py', '--segundos', '60', '--salida', str(salida)],
                   cwd=AQUI, check=True, capture_output=True)
    d = json.loads(salida.read_text(encoding='utf-8'))

    assert d['formato'] == 'virtualclub-partido' and d['version'] == 1
    for k in ('meta', 'resumen', 'jugadores', 'roles', 'eventos', 'controles', 'cuadros', 'muestras'):
        assert k in d, k
    assert d['meta']['largo'] == 40 and d['meta']['ancho'] == 20
    assert set(d['meta']['equipos']) == {'A', 'B'}

    # cuadros en orden, posiciones dentro (o casi) de la cancha
    ts = [c[0] for c in d['cuadros']]
    assert ts == sorted(ts) and len(ts) > 100
    for _, js, pelota in d['cuadros'][::20]:
        for id_, x, y in js:
            assert -3 <= x <= 43 and -3 <= y <= 23
        assert pelota is None or len(pelota) == 3

    # cada evento tiene un id único (la revisión se guarda por ese id)
    ids = [e['id_evento'] for e in d['eventos']]
    assert len(ids) == len(set(ids)) and ids
    conocidos = {str(j['id']) for j in d['jugadores']}
    for e in d['eventos']:
        if e['tipo'] == 'remate':
            assert str(e['id']) in conocidos
        elif e['tipo'] == 'saque':
            assert e['id'] is None or str(e['id']) in conocidos
        else:
            assert str(e['de']) in conocidos and str(e['a']) in conocidos

    # controles: [id, equipo, ini, fin, x0, y0, x1, y1]
    for c in d['controles']:
        assert len(c) == 8 and c[2] <= c[3]
    # muestras para las caras: como mucho 4 por seguimiento, con su caja
    for lista in d['muestras'].values():
        assert 1 <= len(lista) <= 4 and all(len(m['caja']) == 4 for m in lista)
