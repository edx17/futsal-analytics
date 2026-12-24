/* ARQUEROS · el modelo de las tareas y de las sesiones de arqueros.
 *
 * Una tarea de arqueros es una fila de `tareas` con categoria_ejercicio =
 * 'Arqueros' y la ficha específica en la columna `arquero` (jsonb).
 * Una sesión de arqueros es una fila de `sesiones` con tipo_sesion =
 * 'Arqueros' y lo propio en la columna `arqueros` (jsonb): hora, arqueros,
 * bloques y el registro de la cancha. Así el planificador la ve sin otra tabla.
 *
 * Sólo funciones puras: las pantallas están en pages/CreadorArquero y
 * pages/SesionArqueros, los dibujos en arqueros/Graficos. */

export const NATURALEZA_ARQUEROS = 'Arqueros';
export const TIPO_SESION_ARQUEROS = 'Arqueros';
export const esTareaArquero = (t) => t?.categoria_ejercicio === NATURALEZA_ARQUEROS;
export const esSesionArqueros = (s) => s?.tipo_sesion === TIPO_SESION_ARQUEROS;

export const TEMAS = ['Blocaje', 'Desvío', 'Achique', 'Caídas', 'Desplazamiento', 'Reposición', 'Recepción', 'Pase', 'Remate', 'Saque', 'Juego aéreo'];
export const SITUACIONES = ['Ataque posicional', 'Contraataque', 'ABP', '1v1', '2v1', '3v2', '4v3', '5v4'];
/* Los nombres de antes que tienen equivalente nuevo (los demás se dejan de usar). */
const TEMAS_ANTES = { '1v1 / achique': 'Achique', 'Caída / suelo': 'Caídas', 'Saque / pase': 'Saque' };
const SITUACIONES_ANTES = { 'Ataque posicional rival': 'Ataque posicional', 'ABP en contra': 'ABP' };
const conAntes = (xs, antes, validos) => [...new Set(lista(xs).map((x) => antes[x] || x).filter((x) => validos.includes(x)))];
export const MOMENTOS = [
  { id: 'activacion', label: 'Activación' },
  { id: 'tecnica', label: 'Técnica' },
  { id: 'analitico', label: 'Analítico' },
  { id: 'grupo', label: 'Global' },
];
export const LANZADORES = ['Entrenador', 'Jugador de campo', 'Otro arquero', 'Pared / rebote'];
export const TIPOS_PELOTA = ['Rasante', 'A media altura', 'Alta', 'Con pique', 'Vaselina', 'Desviada'];

/* El arco de futsal mide 3 × 2 m. Se parte en 9 zonas: 3 alturas × 3 franjas.
 * Se numeran como se ven desde el campo: 1 arriba a la izquierda, 9 abajo a
 * la derecha. */
export const ALTURAS = [
  { id: 'alta', label: 'Alta', rango: '1,33–2 m' },
  { id: 'media', label: 'Media', rango: '0,66–1,33' },
  { id: 'baja', label: 'Baja', rango: '0–0,66 m' },
];
export const FRANJAS = [{ id: 'izq', label: 'izq.' }, { id: 'centro', label: 'centro' }, { id: 'der', label: 'der.' }];
export const ZONAS = ALTURAS.flatMap((a, f) => FRANJAS.map((c, k) => ({ n: f * 3 + k + 1, altura: a.id, franja: c.id, label: `${f * 3 + k + 1} · ${a.label.toLowerCase()} ${c.label}` })));
export const etiquetaZona = (n) => ZONAS.find((z) => z.n === n)?.label || String(n);

export const MATERIALES = [
  { id: 'pelotas', label: 'Pelotas', detalle: 'reglamentarias', icono: '⚽' },
  { id: 'conos', label: 'Conos', detalle: 'altos / platos', icono: '▲' },
  { id: 'vallas', label: 'Vallas', detalle: 'altura en cm', icono: '▬' },
  { id: 'pecheras', label: 'Pecheras colgantes', detalle: 'del travesaño', icono: '▮' },
  { id: 'aros', label: 'Aros', detalle: 'apoyos', icono: '◯' },
  { id: 'escalera', label: 'Escalera', detalle: 'coordinación', icono: '☷' },
  { id: 'pelota_reaccion', label: 'Pelota de reacción', detalle: 'bote irregular', icono: '✳' },
  { id: 'banda', label: 'Banda elástica', detalle: 'resistencia', icono: '∿' },
  { id: 'colchoneta', label: 'Colchoneta', detalle: 'caídas', icono: '▭' },
  { id: 'miniarco', label: 'Mini-arco / reboteador', detalle: '', icono: '⊓' },
];

/* Lo que se puede poner en el dibujo del área. Coordenadas en metros: x de
 * -10 a 10 (0 es el centro del arco), y de 0 (línea de meta) a 12. */
export const ELEMENTOS_AREA = [
  { id: 'pelota', label: 'Pelota', material: 'pelotas' },
  { id: 'cono', label: 'Cono', material: 'conos' },
  { id: 'valla', label: 'Valla', material: 'vallas' },
  { id: 'aro', label: 'Aro', material: 'aros' },
  { id: 'miniarco', label: 'Mini-arco', material: 'miniarco' },
  { id: 'arquero', label: 'Arquero', material: null },
];
/* Trazos a mano en la pizarra: por dónde va la pelota o por dónde se mueve alguien. */
export const TRAZOS = [
  { id: 'balon', label: 'Trayectoria del balón', color: '#fde047' },
  { id: 'mov', label: 'Desplazamiento', color: '#c084fc' },
];
export const AREA = { ancho: 20, fondo: 12, arco: 3, radio: 6, penal: 6, doblePenal: 10 };

const n = (x, def = 0) => (Number.isFinite(Number(x)) ? Number(x) : def);
const lista = (x) => (Array.isArray(x) ? x : []);

export const arqueroVacio = () => ({
  temas: [], situaciones: [], momento: 'tecnica', arqueros: 1, arqueros_ids: [], arqueros_nombres: [], lanzadores: ['Entrenador'],
  zonas: [], tipos_pelota: [], pecheras: [], elementos: [], trazos: [], materiales: { pelotas: 10 }, valla_cm: 30,
  series: 3, reps: 6, pausa_s: 60,
});

/* Lo que venga de la base, completado y saneado. */
export function normalizarArquero(a) {
  const base = arqueroVacio();
  if (!a || typeof a !== 'object') return base;
  const materiales = {};
  const ids = lista(a.arqueros_ids).map(String);
  const lanzadores = lista(a.lanzadores ?? (a.lanzador ? [a.lanzador] : [])).filter((l) => LANZADORES.includes(l));
  for (const m of MATERIALES) { const v = Math.max(0, Math.round(n(a.materiales?.[m.id]))); if (v) materiales[m.id] = v; }
  return {
    ...base,
    temas: conAntes(a.temas, TEMAS_ANTES, TEMAS),
    situaciones: conAntes(a.situaciones, SITUACIONES_ANTES, SITUACIONES),
    /* «Situacional» pasó a llamarse «Analítico» */
    momento: a.momento === 'situacional' ? 'analitico' : MOMENTOS.some((m) => m.id === a.momento) ? a.momento : base.momento,
    arqueros: ids.length || Math.min(4, Math.max(1, Math.round(n(a.arqueros, 1)))),
    arqueros_ids: ids,
    arqueros_nombres: lista(a.arqueros_nombres).map(String).slice(0, ids.length),
    lanzadores: lanzadores.length ? lanzadores : base.lanzadores,
    zonas: [...new Set(lista(a.zonas).map(Number).filter((z) => z >= 1 && z <= 9))].sort((x, y) => x - y),
    tipos_pelota: lista(a.tipos_pelota).filter((t) => TIPOS_PELOTA.includes(t)),
    pecheras: [...new Set(lista(a.pecheras).filter((p) => FRANJAS.some((f) => f.id === p)))],
    elementos: lista(a.elementos).filter((e) => ELEMENTOS_AREA.some((x) => x.id === e?.tipo))
      .map((e) => ({ tipo: e.tipo, x: Math.max(-10, Math.min(10, n(e.x))), y: Math.max(0, Math.min(12, n(e.y))),
        ...(e.tipo === 'pelota' && DESTINOS.some((d) => d.id === e.destino && d.id !== 'auto') ? { destino: e.destino } : {}) })),
    trazos: lista(a.trazos).filter((t) => TRAZOS.some((x) => x.id === t?.tipo) && lista(t.puntos).length >= 2).slice(0, 40)
      .map((t) => ({ tipo: t.tipo, puntos: t.puntos.slice(0, 200).map((q) => [Math.max(-10, Math.min(10, n(q?.[0]))), Math.max(0, Math.min(12, n(q?.[1])))]) })),
    materiales,
    valla_cm: Math.max(0, Math.round(n(a.valla_cm, 30))),
    series: Math.max(0, Math.round(n(a.series, base.series))),
    reps: Math.max(0, Math.round(n(a.reps, base.reps))),
    pausa_s: Math.max(0, Math.round(n(a.pausa_s, base.pausa_s))),
  };
}

export const alternar = (arr, x) => (arr.includes(x) ? arr.filter((y) => y !== x) : [...arr, x]);

/* Una pechera colgada en una franja tapa la zona alta y la media de esa franja. */
export function zonasTapadas(pecheras) {
  const cols = FRANJAS.map((f) => f.id);
  return [...new Set(lista(pecheras).flatMap((p) => { const k = cols.indexOf(p); return k < 0 ? [] : [k + 1, k + 4]; }))].sort((a, b) => a - b);
}
export function textoPecheras(pecheras) {
  const p = lista(pecheras);
  if (!p.length) return '';
  const donde = p.map((x) => ({ izq: 'a la izquierda', centro: 'al centro', der: 'a la derecha' }[x])).join(' y ');
  const z = zonasTapadas(p);
  return `${p.length === 1 ? '1 pechera colgada' : `${p.length} pecheras colgadas`} del travesaño, ${donde}. Tapa${p.length === 1 ? '' : 'n'} la visión de las zonas ${z.join(', ').replace(/, (\d)$/, ' y $1')}: el arquero ve la pelota tarde y tiene que reaccionar.`;
}

/* Quiénes: los arqueros por nombre (o cuántos) y quién patea. */
export function textoQuienes(a) {
  const arq = a?.arqueros_nombres?.length ? a.arqueros_nombres.join(', ') : `${a?.arqueros || 1} arq.`;
  const lz = lista(a?.lanzadores ?? (a?.lanzador ? [a.lanzador] : []));
  return lz.length ? `${arq} · patea ${lz.join(' / ').toLowerCase()}` : arq;
}

/* Adónde apunta el remate de la pelota número k (desde 0), en metros sobre la
 * línea de meta (0 es el centro del arco, el palo está a 1,5). Con zonas
 * marcadas, las pelotas se reparten entre esas franjas; sin zonas, cada una va
 * al palo lejano (la del medio, al centro). Si la pelota tiene destino elegido
 * (primer palo, centro, segundo palo), manda eso. */
export const DESTINOS = [
  { id: 'auto', label: 'Automático' },
  { id: 'primer', label: 'Primer palo' },
  { id: 'centro', label: 'Al centro' },
  { id: 'segundo', label: 'Segundo palo' },
];
export function destinoRemate(e, k, zonas) {
  const x = n(e?.x); const lado = x > 0 ? 1 : -1;
  if (e?.destino === 'primer') return 1.1 * lado;
  if (e?.destino === 'segundo') return -1.1 * lado;
  if (e?.destino === 'centro') return 0;
  const X = { izq: -1, centro: 0, der: 1 };
  const franjas = [...new Set(lista(zonas).map((z) => ZONAS.find((x) => x.n === z)?.franja).filter(Boolean))]
    .sort((p, q) => X[p] - X[q]);
  if (franjas.length) return X[franjas[k % franjas.length]];
  return Math.abs(x) < 1 ? 0 : x > 0 ? -1.1 : 1.1;
}

/* Distancia de un elemento al centro del arco, en metros redondeados. */
export const distanciaM = (e) => Math.round(Math.hypot(n(e?.x), n(e?.y)));

/* Lo que pide el dibujo: si hay 3 pelotas dibujadas y 1 cono, por lo menos
 * eso. El usuario puede subirlo (pelotas de repuesto). */
export function materialesDelDibujo(elementos) {
  const out = {};
  for (const e of lista(elementos)) {
    const m = ELEMENTOS_AREA.find((x) => x.id === e.tipo)?.material;
    if (m) out[m] = (out[m] || 0) + 1;
  }
  return out;
}

export const rematesTarea = (a) => (a ? n(a.series) * n(a.reps) : 0);

/* ── Sesión ──────────────────────────────────────────────────────────────── */
let semilla = 0;
export const idBloque = () => `b${Date.now().toString(36)}${(semilla++).toString(36)}`;

export const sesionVacia = () => ({ hora: '17:30', lugar: '', arqueros: [], paralelo: false, bloques: [], registro: {} });

export function normalizarSesion(x) {
  const base = sesionVacia();
  if (!x || typeof x !== 'object') return base;
  return {
    hora: String(x.hora || base.hora).slice(0, 5),
    lugar: String(x.lugar || ''),
    arqueros: lista(x.arqueros).map(String),
    paralelo: !!x.paralelo,
    bloques: lista(x.bloques).filter((b) => b && b.tarea_id).map((b) => ({
      id: String(b.id || idBloque()), tarea_id: b.tarea_id,
      momento: b.momento === 'situacional' ? 'analitico' : MOMENTOS.some((m) => m.id === b.momento) ? b.momento : 'tecnica',
      minutos: b.minutos == null || b.minutos === '' ? null : Math.max(0, n(b.minutos)),
    })),
    registro: x.registro && typeof x.registro === 'object' ? x.registro : {},
  };
}

export const minutosBloque = (b, tarea) => (b.minutos != null ? n(b.minutos) : n(tarea?.duracion_estimada));
export const minutosSesion = (bloques, porId) => lista(bloques).reduce((s, b) => s + minutosBloque(b, porId[b.tarea_id]), 0);
export const rematesSesion = (bloques, porId) => lista(bloques).reduce((s, b) => s + rematesTarea(porId[b.tarea_id]?.arquero), 0);

/* Para llevar a la cancha: de cada material, lo máximo que pide una tarea
 * (las tareas van una después de la otra, el material se reutiliza). */
export function materialesSesion(bloques, porId) {
  const out = {};
  for (const b of lista(bloques)) {
    const m = porId[b.tarea_id]?.arquero?.materiales || {};
    for (const [k, v] of Object.entries(m)) out[k] = Math.max(out[k] || 0, n(v));
  }
  return out;
}

/* La carga de la sesión en la misma escala del planificador, con el RPE de
 * cada tarea pesado por sus minutos. */
export const CARGAS = ['Baja', 'Media-Baja', 'Media', 'Media-Alta', 'Alta'];
export function cargaSesion(bloques, porId) {
  let min = 0; let suma = 0;
  for (const b of lista(bloques)) { const t = porId[b.tarea_id]; const m = minutosBloque(b, t); if (!t || !m) continue; min += m; suma += m * n(t.intensidad_rpe, 5); }
  if (!min) return 'Media';
  const rpe = suma / min;
  return rpe <= 3 ? 'Baja' : rpe <= 4.5 ? 'Media-Baja' : rpe <= 6 ? 'Media' : rpe <= 7.5 ? 'Media-Alta' : 'Alta';
}

/* ── Registro en la cancha ───────────────────────────────────────────────── */
export const RESULTADOS = [
  { id: 'limpia', label: 'Limpia', ayuda: 'blocaje o desvío afuera' },
  { id: 'rebote', label: 'Rebote', ayuda: 'la tocó pero quedó viva' },
  { id: 'gol', label: 'Gol', ayuda: 'entró' },
];
export const conteo = (registro, bloqueId, jugId) => ({ limpia: 0, rebote: 0, gol: 0, ...(registro?.[bloqueId]?.[jugId] || {}) });

export function registrar(registro, bloqueId, jugId, tipo, delta = 1) {
  const actual = conteo(registro, bloqueId, jugId);
  const nuevo = { ...actual, [tipo]: Math.max(0, n(actual[tipo]) + delta) };
  return { ...(registro || {}), [bloqueId]: { ...(registro?.[bloqueId] || {}), [jugId]: nuevo } };
}

export const totalTiros = (c) => n(c?.limpia) + n(c?.rebote) + n(c?.gol);
/* % de paradas limpias sobre el total; null si no hubo tiros. */
export const efectividad = (c) => { const t = totalTiros(c); return t ? Math.round((n(c.limpia) / t) * 100) : null; };

export function totalArquero(registro, jugId) {
  const out = { limpia: 0, rebote: 0, gol: 0 };
  for (const porJug of Object.values(registro || {})) {
    const c = porJug?.[jugId]; if (!c) continue;
    for (const k of Object.keys(out)) out[k] += n(c[k]);
  }
  return out;
}
