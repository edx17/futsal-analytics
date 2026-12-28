/* CALENDARIO DE LA TEMPORADA · lógica pura (sin React ni Supabase)
 *
 * Un período (Pretemporada, Temporada, Post temporada, Vacaciones) tiene sus
 * fechas y los días de la semana que se entrena. Las marcas de un día suelto
 * corrigen el patrón (entreno / sin_entreno) o anotan un partido sin rival
 * (posible_partido / inicio_temporada). Fechas siempre como 'AAAA-MM-DD'.
 */

export const PERIODOS = [
  { id: 'pretemporada', label: 'Pretemporada', color: '#f59e0b' },
  { id: 'temporada', label: 'Temporada', color: '#2dd4bf' },
  { id: 'postemporada', label: 'Post temporada', color: '#818cf8' },
  { id: 'vacaciones', label: 'Vacaciones', color: '#94a3b8' },
];

export const MARCAS_PARTIDO = [
  { id: 'posible_partido', label: 'Posible partido', corto: 'Posible partido' },
  { id: 'inicio_temporada', label: 'Inicio de temporada', corto: '1ª fecha' },
];
export const MARCAS_DIA = [
  { id: 'entreno', label: 'Entreno extra' },
  { id: 'sin_entreno', label: 'Sin entreno' },
];

/* 1 = lunes … 7 = domingo */
export const DIAS = [[1, 'L'], [2, 'M'], [3, 'X'], [4, 'J'], [5, 'V'], [6, 'S'], [7, 'D']];

export const infoPeriodo = (tipo) => PERIODOS.find((p) => p.id === tipo) || PERIODOS[1];

/* Día de la semana sin líos de zona horaria. */
export function diaSemana(fecha) {
  const [a, m, d] = String(fecha).split('-').map(Number);
  const w = new Date(Date.UTC(a, m - 1, d)).getUTCDay();
  return w === 0 ? 7 : w;
}

export function sumarDias(fecha, n) {
  const [a, m, d] = String(fecha).split('-').map(Number);
  const x = new Date(Date.UTC(a, m - 1, d + n));
  return x.toISOString().slice(0, 10);
}

const dentro = (fecha, p) => p.desde <= fecha && fecha <= p.hasta;

/* El período que cubre la fecha. Si se pisan, gana el más corto (una
 * semana de vacaciones dentro de la temporada). */
export function periodoDe(fecha, periodos) {
  const hits = (periodos || []).filter((p) => dentro(fecha, p));
  if (!hits.length) return null;
  const largo = (p) => Date.parse(p.hasta) - Date.parse(p.desde);
  return hits.reduce((a, b) => (largo(b) < largo(a) ? b : a));
}

/* ¿Se entrena ese día? El patrón del período, corregido por las marcas. */
export function entrena(fecha, periodos, marcas) {
  const del = (marcas || []).filter((m) => m.fecha === fecha);
  if (del.some((m) => m.tipo === 'sin_entreno')) return false;
  if (del.some((m) => m.tipo === 'entreno')) return true;
  const p = periodoDe(fecha, periodos);
  return !!p && (p.dias || []).includes(diaSemana(fecha));
}

/* Todo lo de un día para dibujarlo. Las marcas de partido se esconden si
 * ese día ya hay un partido cargado. */
export function diaTemporada(fecha, periodos, marcas, hayPartido = false) {
  const periodo = periodoDe(fecha, periodos);
  const partidos = hayPartido ? [] : (marcas || []).filter((m) => m.fecha === fecha && MARCAS_PARTIDO.some((x) => x.id === m.tipo));
  return {
    periodo,
    inicioPeriodo: !!periodo && periodo.desde === fecha,
    entreno: entrena(fecha, periodos, marcas),
    partidos,
  };
}

/* Cuántos días de entrenamiento tiene un período, con las excepciones. */
export function contarEntrenos(p, marcas) {
  if (!p?.desde || !p?.hasta || p.hasta < p.desde) return 0;
  const propias = (marcas || []).filter((m) => dentro(m.fecha, p));
  let n = 0;
  for (let f = p.desde, k = 0; f <= p.hasta && k < 800; f = sumarDias(f, 1), k++) if (entrena(f, [p], propias)) n++;
  return n;
}

/* Lo que no se puede guardar, en palabras. */
export function errorPeriodo(p) {
  if (!PERIODOS.some((x) => x.id === p?.tipo)) return 'Elegí el tipo de período';
  if (!p.desde || !p.hasta) return 'Faltan las fechas';
  if (p.hasta < p.desde) return 'La fecha final es anterior a la inicial';
  return null;
}

/* El siguiente período que se suele cargar, arrancando al otro día. */
export function siguientePeriodo(periodos, hoy) {
  const orden = ['pretemporada', 'temporada', 'postemporada', 'vacaciones'];
  const ult = [...(periodos || [])].sort((a, b) => a.hasta.localeCompare(b.hasta)).pop();
  const tipo = ult ? orden[(orden.indexOf(ult.tipo) + 1) % orden.length] : 'pretemporada';
  const desde = ult ? sumarDias(ult.hasta, 1) : hoy;
  const dias = tipo === 'vacaciones' ? [] : tipo === 'pretemporada' ? [1, 2, 3, 4, 5] : [1, 3, 5];
  return { tipo, desde, hasta: sumarDias(desde, tipo === 'temporada' ? 180 : 27), dias };
}
