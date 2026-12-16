import json
import os
import sys

sys.path.insert(0, os.path.dirname(os.path.dirname(os.path.abspath(__file__))))

import validar as V  # noqa: E402


def test_compara_con_la_planilla(tmp_path):
    eventos = [
        {'tipo': 'saque', 'despues_de': 'inicio', 't': 2.5, 'equipo': 'B'},
        {'tipo': 'remate', 't': 40.0, 'equipo': 'A', 'gol_probable': True},
        {'tipo': 'saque', 'despues_de': 'gol', 't': 60.0, 'equipo': 'B'},
        {'tipo': 'saque', 'despues_de': 'lateral', 't': 75.0, 'equipo': 'B'},
        {'tipo': 'saque', 'despues_de': 'lateral', 't': 140.0, 'equipo': 'A'},
        {'tipo': 'remate', 't': 90.0, 'equipo': 'A'},
        {'tipo': 'pase', 't': 10.0, 'equipo': 'A'},
    ]
    (tmp_path / 'eventos.json').write_text(json.dumps(eventos))
    verdad = tmp_path / 'verdad.csv'
    verdad.write_text('tiempo,tipo,equipo,nota\n0:02,inicio,B,\n0:43,gol,A,Matoff\n1:16,lateral,B,\n'
                      '2:00,corner,A,\n,pases,A,3\n', encoding='utf-8')
    res = V.comparar(V.leer_verdad(str(verdad)), V.de_la_ia(eventos))
    assert res['gol']['encontrados'] == 1 and res['inicio']['encontrados'] == 1
    assert res['lateral'] == {'reales': 1, 'ia': 2, 'encontrados': 1, 'faltan': [], 'sobran': [140.0]}
    assert res['corner']['faltan'] == [120.0]
    assert 'remate' not in res          # no se anotaron: no se comparan
