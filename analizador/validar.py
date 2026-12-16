"""Compara un partido analizado con lo que pasó de verdad, anotado a mano.

  python validar.py resultados/<partido> verdad.csv

verdad.csv (se arma mirando el tramo.mp4; el tiempo es el del tramo, en m:ss o en segundos):

  tiempo,tipo,equipo,nota
  0:00,inicio,B,
  0:41,gol,A,Matoff
  1:12,lateral,B,
  1:30,remate,A,
  2:05,corner,A,
  3:10,arco,B,saque del arquero
  ,pases,A,16
  ,pases,B,13

tipos: inicio, gol, lateral, corner, arco (saque de arco), remate, pases (sin tiempo: la nota
es cuántos hubo). equipo: A o B como quedaron en el Visor (A es el azul). Sólo se comparan los
tipos que anotaste; para decir que no hubo ninguno, una fila sin tiempo: ',corner,,0'.

Dice, para cada tipo, cuántos de los reales encontró la IA (recall), cuántos de los que marcó la IA
son reales (precisión) y cuáles faltaron o sobraron, con su tiempo, para ir a mirarlos.
"""
import csv
import json
import os
import sys

TOLERANCIA_S = {'gol': 6.0, 'inicio': 5.0, 'lateral': 3.0, 'corner': 3.0, 'arco': 4.0, 'remate': 2.0}


def segundos(txt):
    txt = (txt or '').strip()
    if not txt:
        return None
    if ':' in txt:
        m, s = txt.split(':', 1)
        return int(m) * 60 + float(s)
    return float(txt)


def leer_verdad(ruta):
    filas = []
    with open(ruta, encoding='utf-8-sig') as fh:
        for r in csv.DictReader(fh):
            r = {k.strip().lower(): (v or '').strip() for k, v in r.items() if k}
            filas.append({'t': segundos(r.get('tiempo')), 'tipo': r.get('tipo', '').lower(),
                          'equipo': r.get('equipo', '').upper() or None, 'nota': r.get('nota', '')})
    return filas


def de_la_ia(eventos):
    """Los eventos de la IA, con el mismo nombre de tipo que la planilla."""
    out = []
    for e in eventos:
        if e['tipo'] == 'saque':
            tipo = e['despues_de']
            if tipo == 'gol':
                continue   # el gol se cuenta por su remate «¿Fue gol?»
            if tipo == 'segundo_tiempo':
                tipo = 'inicio'
            out.append({'t': e['t'], 'tipo': tipo, 'equipo': e.get('equipo')})
        elif e['tipo'] == 'remate':
            out.append({'t': e['t'], 'tipo': 'remate', 'equipo': e.get('equipo')})
            if e.get('gol_probable'):
                out.append({'t': e['t'], 'tipo': 'gol', 'equipo': e.get('equipo')})
    return out


def comparar(verdad, ia, equipos_ok=True):
    """{tipo: {'reales','ia','encontrados','falsos','faltan':[t], 'sobran':[t]}}"""
    res = {}
    anotados = {v['tipo'] for v in verdad}
    for tipo, tol in TOLERANCIA_S.items():
        if tipo not in anotados:
            continue   # lo que no anotaste no se compara (para decir "no hubo corners": ',corner,,0')
        reales = [v for v in verdad if v['tipo'] == tipo and v['t'] is not None]
        marcados = [e for e in ia if e['tipo'] == tipo]
        usados = set()
        faltan = []
        for v in reales:
            cand = [(abs(e['t'] - v['t']), i) for i, e in enumerate(marcados)
                    if i not in usados and abs(e['t'] - v['t']) <= tol
                    and (not equipos_ok or not v['equipo'] or e['equipo'] == v['equipo'])]
            if cand:
                usados.add(min(cand)[1])
            else:
                faltan.append(v['t'])
        sobran = [e['t'] for i, e in enumerate(marcados) if i not in usados]
        res[tipo] = {'reales': len(reales), 'ia': len(marcados), 'encontrados': len(reales) - len(faltan),
                     'faltan': faltan, 'sobran': sobran}
    return res


def mmss(t):
    return f'{int(t // 60)}:{int(t % 60):02d}'


def main():
    if len(sys.argv) < 3:
        print(__doc__)
        sys.exit(1)
    carpeta, ruta_verdad = sys.argv[1], sys.argv[2]
    with open(os.path.join(carpeta, 'eventos.json'), encoding='utf-8') as fh:
        eventos = json.load(fh)
    verdad = leer_verdad(ruta_verdad)
    ia = de_la_ia(eventos)
    res = comparar(verdad, ia)
    print(f'Partido: {carpeta}\n')
    print(f"{'Qué':10} {'Reales':>7} {'IA':>5} {'Encontró':>9} {'Recall':>7} {'Precisión':>10}")
    for tipo, r in res.items():
        rec = f"{100 * r['encontrados'] / r['reales']:.0f}%" if r['reales'] else '—'
        pre = f"{100 * r['encontrados'] / r['ia']:.0f}%" if r['ia'] else '—'
        print(f"{tipo:10} {r['reales']:>7} {r['ia']:>5} {r['encontrados']:>9} {rec:>7} {pre:>10}")
    for tipo, r in res.items():
        if r['faltan']:
            print(f"  {tipo}: no encontró los de {', '.join(mmss(t) for t in r['faltan'])}")
        if r['sobran']:
            print(f"  {tipo}: marcó de más en {', '.join(mmss(t) for t in r['sobran'])}")
    pases = {v['equipo']: v['nota'] for v in verdad if v['tipo'] == 'pases'}
    if pases:
        ia_p = {q: sum(1 for e in eventos if e['tipo'] == 'pase' and e.get('equipo') == q) for q in ('A', 'B')}
        for q, n in pases.items():
            try:
                n = int(n)
            except ValueError:
                continue
            print(f'Pases {q}: reales {n}, la IA contó {ia_p.get(q, 0)} ({100 * ia_p.get(q, 0) / max(n, 1):.0f}%)')


if __name__ == '__main__':
    main()
