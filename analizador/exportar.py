"""partido.json: lo que lee el Visor (la app de revisión y tableros).

Es un formato compacto y estable, separado de datos.json (que es para depurar el
analizador). Si cambia algo que el Visor necesita, se sube VERSION y el Visor avisa.

  meta        de dónde salió: video, segundo de inicio, cancha, equipos, calidad
  resumen     los números del informe
  jugadores   una fila por seguimiento (métricas físicas, rol, toques)
  eventos     pases, recuperaciones y candidatos a remate (cada uno con un id estable)
  controles   [id, equipo, desde, hasta, x0, y0, x1, y1]: quién tuvo la pelota y cuándo
  cuadros     [t, [[id, x, y], ...], pelota]  con pelota = [x, y, interpolada(0/1)] o null
  muestras    {id: [{t, caja, foto}]}: momentos donde se ve bien a cada uno (fotos de la Revisión)
  parecidos   {id: [[otro, coseno]]}: tramos más parecidos de apariencia (si se usó el modelo)

Uso suelto, para convertir resultados de una corrida anterior:
  python exportar.py resultados/25demayo
"""
import datetime
import hashlib
import json
import os
import sys

FORMATO, VERSION = 'virtualclub-partido', 1
# Sube cada vez que el analizador arma mejor el partido (aunque el formato no cambie): el
# Analizador ofrece «Actualizar» a los partidos hechos con una versión anterior.
# 1: fotos y clips · 2: seguimiento sin mezclar · 3: apariencia · 4: pelota parada, goles y distancias · 5: arreglos con el primer partido real · 6: dorsales
ANALISIS = 6
COLORES = {'A': '#338ced', 'B': '#e76624'}  # azul / naranja: se distinguen también con daltonismo


def _id_evento(e):
    quien = e.get('id', e.get('de'))
    return f"{e['tipo']}-{e['t']:.2f}-{quien}"


def muestras_por_id(cuadros, borde_s=2.0):
    """Para cada seguimiento, hasta 4 momentos donde se lo ve bien: uno al empezar, dos
    en el medio y uno al terminar (los de las puntas sirven para compararlo con el tramo
    que termina o empieza ahí). En cada parte, el cuadro donde la caja es más alta."""
    por_id = {}
    for c in cuadros:
        for j in c.get('jugadores', []):
            if j.get('caja'):
                por_id.setdefault(j['id'], []).append((c['t'], j['caja']))
    out = {}
    for k, lista in por_id.items():
        t_ini, t_fin = lista[0][0], lista[-1][0]
        inicio = [x for x in lista if x[0] <= t_ini + borde_s]
        final = [x for x in lista if x[0] >= t_fin - borde_s]
        medio = [x for x in lista if t_ini + borde_s < x[0] < t_fin - borde_s]
        partes = [inicio, medio[:len(medio) // 2], medio[len(medio) // 2:], final]
        elegidos = []
        for p in partes:
            if p:
                t, caja = max(p, key=lambda tc: tc[1][3] - tc[1][1])
                m = {'t': round(t, 2), 'caja': [int(v) for v in caja]}
                if m not in elegidos:
                    elegidos.append(m)
        out[str(k)] = sorted(elegidos, key=lambda m: m['t'])
    return out


def partido(meta, cuadros, roles, filas, eventos, resumen, controles, tam_video=None, parecidos=None):
    eventos = [{**e, 'id_evento': _id_evento(e)} for e in eventos]
    comp = []
    for c in cuadros:
        js = [[j['id'], round(j['x'], 2), round(j['y'], 2)] for j in c.get('jugadores', [])]
        p = c.get('pelota')
        pel = None if not p else [round(p['x'], 2), round(p['y'], 2), 1 if p.get('interpolada') else 0]
        comp.append([round(c['t'], 2), js, pel])
    # firma de los seguimientos: si se vuelve a exportar con los mismos (por ejemplo para sumar
    # fotos), el Visor reconoce la revisión ya hecha; si cambiaron, empieza una nueva
    tramos = {}
    for t, js, _ in comp:
        for id_, _, _ in js:
            tramos.setdefault(id_, [t, t])[1] = t
    firma = hashlib.sha1(json.dumps(sorted(tramos.items())).encode()).hexdigest()[:12]
    return {
        'formato': FORMATO, 'version': VERSION,
        'meta': {
            'generado': datetime.datetime.now().isoformat(timespec='seconds'),
            'firma_seguimientos': firma,
            'analisis': ANALISIS,
            'equipos': {e: {'nombre': f'Equipo {e}', 'color': COLORES[e]} for e in ('A', 'B')},
            'tam_video': list(tam_video) if tam_video else None,
            **meta,
        },
        'resumen': resumen,
        'jugadores': filas,
        'roles': {str(k): v for k, v in roles.items()},
        'eventos': eventos,
        'controles': [[k['id'], k['equipo'], round(k['ini'], 2), round(k['fin'], 2),
                       round(k['x0'], 2), round(k['y0'], 2), round(k['x1'], 2), round(k['y1'], 2)] for k in controles],
        'cuadros': comp,
        'muestras': muestras_por_id(cuadros),
        # parecido de apariencia entre tramos (si se usó el modelo): ordena las sugerencias de unión
        **({'parecidos': parecidos, 'umbral_parecido': (resumen.get('apariencia') or {}).get('umbral')} if parecidos else {}),
    }


def guardar(ruta, datos):
    tmp = ruta + '.tmp'
    with open(tmp, 'w', encoding='utf-8') as fh:
        json.dump(datos, fh, ensure_ascii=False, separators=(',', ':'))
    os.replace(tmp, ruta)


def rearmar(d, largo, ancho):
    """Vuelve a armar roles y eventos desde un datos.json con la versión actual del analizador
    (sin volver a detectar ni a seguir). Devuelve (cuadros, roles, eventos, res_eventos)."""
    import eventos as EV
    import pelota as PE
    import roles as RO
    cuadros = d['cuadros']
    roles = d.get('roles') or {k: {'rol': 'jugador', 'equipo': v} for k, v in d.get('equipos', {}).items()}
    # el equipo por color de cada seguimiento (los arqueros, árbitros y "otros" vuelven a "otros"
    # para que los roles se decidan de nuevo)
    equipos = {int(k): ('otros' if r.get('rol') in ('arquero', 'arbitro', 'otro') else r.get('equipo', 'otros'))
               for k, r in roles.items()}
    for c in cuadros:
        for j in c['jugadores']:
            j['equipo'] = equipos.get(j['id'], j.get('equipo', 'otros'))
    roles = RO.asignar_roles(cuadros, equipos, largo, ancho)
    if not any(c.get('pelotas') for c in cuadros):
        PE.limpiar_elegida(cuadros, largo, ancho)
    eventos, res_ev = EV.analizar(cuadros, largo, ancho)
    return cuadros, roles, eventos, res_ev


def desde_datos_json(carpeta):
    """Arma partido.json a partir del datos.json de una corrida anterior."""
    import eventos as EV
    with open(os.path.join(carpeta, 'datos.json'), encoding='utf-8') as fh:
        d = json.load(fh)
    res = d.get('resumen', {})
    cal = d.get('calibracion') or {}
    largo, ancho = cal.get('largo') or res.get('cancha_m', [40, 20])[0], cal.get('ancho') or res.get('cancha_m', [40, 20])[1]
    cuadros, roles, eventos, res_ev = rearmar(d, largo, ancho)
    filas = []
    ruta_csv = os.path.join(carpeta, 'jugadores.csv')
    if os.path.exists(ruta_csv):
        with open(ruta_csv, encoding='utf-8') as fh:
            cab = fh.readline().strip().split(',')
            for linea in fh:
                v = linea.strip().split(',')
                fila = {}
                for k, x in zip(cab, v):
                    try:
                        fila[k] = float(x) if '.' in x else int(x)
                    except ValueError:
                        fila[k] = x
                filas.append(fila)
    meta = {'titulo': os.path.basename(os.path.normpath(carpeta)), 'video_fuente': None, 'desde': 0,
            'video_descargado': os.path.exists(os.path.join(carpeta, 'tramo.mp4')),
            'fps': None, 'largo': largo, 'ancho': ancho, 'calibracion_error_m': cal.get('error_m')}
    return partido(meta, cuadros, roles, filas, d.get('eventos') or eventos, {**res, **res_ev},
                   EV.controles_en_juego(cuadros, res_ev), cal.get('tam_video'))


def buscar_video(carpeta):
    """El video con el que se analizó: el tramo bajado o el archivo que se eligió en el lanzador."""
    tramo = os.path.join(carpeta, 'tramo.mp4')
    if os.path.exists(tramo):
        return tramo
    try:
        with open(os.path.join(carpeta, 'pedido.json'), encoding='utf-8') as fh:
            v = json.load(fh).get('video')
        return v if v and os.path.isfile(v) else None
    except (OSError, ValueError):
        return None


if __name__ == '__main__':
    if len(sys.argv) not in (2, 3):
        sys.exit('Uso: python exportar.py <carpeta de resultados> [video.mp4 con el que se analizó]')
    sys.path.insert(0, os.path.dirname(os.path.abspath(__file__)))
    carpeta = sys.argv[1]
    datos = desde_datos_json(carpeta)
    video = sys.argv[2] if len(sys.argv) == 3 else buscar_video(carpeta)
    if video:
        import fotos as FO
        with open(os.path.join(carpeta, 'datos.json'), encoding='utf-8') as fh:
            cuadros = json.load(fh)['cuadros']
        n_fotos, n_clips = FO.agregar(datos, video, cuadros)
        print(f'Fotos para la revisión: {n_fotos} de jugadores, {n_clips} jugadas en clip')
        import dorsales as DO
        n_dor = DO.agregar(datos, video, cuadros, datos.get('roles') or {}, carpeta)
        print(f'Dorsales leídos: {n_dor} (mirá dorsales.html para ver qué se pudo leer)')
    else:
        print('Sin video: el partido.json queda sin fotos (pasale el video como segundo argumento).')
    guardar(os.path.join(carpeta, 'partido.json'), datos)
    print('Listo:', os.path.join(carpeta, 'partido.json'))
