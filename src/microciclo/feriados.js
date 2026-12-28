/* FERIADOS NACIONALES · calculados, sin base de datos
 *
 * Argentina (Ley 27.399) y Uruguay (Leyes 16.805 y 17.414). Fijos, los que
 * dependen de la Pascua (Carnaval, Semana Santa / de Turismo) y los
 * trasladables al lunes. Los «días no laborables con fines turísticos» y los
 * cambios por decreto de cada año no se pueden calcular: se anotan a mano
 * como «Sin entreno». Fechas como 'AAAA-MM-DD'.
 */
import { diaSemana, sumarDias } from './temporada';

const f = (a, m, d) => `${a}-${String(m).padStart(2, '0')}-${String(d).padStart(2, '0')}`;

/* Domingo de Pascua (algoritmo anónimo gregoriano). */
export function pascua(a) {
  const b = a % 19, c = Math.floor(a / 100), d = a % 100, e = Math.floor(c / 4), g = c % 4;
  const h = Math.floor((c + 8) / 25), i = Math.floor((c - h + 1) / 3);
  const k = (19 * b + c - e - i + 15) % 30, l = Math.floor(d / 4), m = d % 4;
  const n = (32 + 2 * g + 2 * l - k - m) % 7, o = Math.floor((b + 11 * k + 22 * n) / 451);
  const mes = Math.floor((k + n - 7 * o + 114) / 31), dia = ((k + n - 7 * o + 114) % 31) + 1;
  return f(a, mes, dia);
}

/* Trasladable: martes y miércoles van al lunes anterior; jueves y viernes,
 * al lunes siguiente. `soloMiercoles`: Güemes (el martes no se mueve). */
function trasladar(fecha, soloMiercoles = false) {
  const w = diaSemana(fecha);
  if (w === 3 || (w === 2 && !soloMiercoles)) return sumarDias(fecha, 1 - w);
  if (w === 4 || w === 5) return sumarDias(fecha, 8 - w);
  return fecha;
}

function argentina(a) {
  const p = pascua(a);
  const lista = [
    [f(a, 1, 1), 'Año Nuevo'],
    [sumarDias(p, -48), 'Carnaval'], [sumarDias(p, -47), 'Carnaval'],
    [f(a, 3, 24), 'Día de la Memoria'],
    [f(a, 4, 2), 'Malvinas'],
    [sumarDias(p, -3), 'Jueves Santo', true],
    [sumarDias(p, -2), 'Viernes Santo'],
    [f(a, 5, 1), 'Día del Trabajador'],
    [f(a, 5, 25), 'Revolución de Mayo'],
    [trasladar(f(a, 6, 17), true), 'Paso a la Inmortalidad de Güemes'],
    [f(a, 6, 20), 'Día de la Bandera'],
    [f(a, 7, 9), 'Día de la Independencia'],
    [trasladar(f(a, 8, 17)), 'Paso a la Inmortalidad de San Martín'],
    [trasladar(f(a, 10, 12)), 'Día de la Diversidad Cultural'],
    [trasladar(f(a, 11, 20)), 'Día de la Soberanía Nacional'],
    [f(a, 12, 8), 'Inmaculada Concepción'],
    [f(a, 12, 25), 'Navidad'],
  ];
  return lista.map(([fecha, nombre, noLaborable]) => ({ fecha, nombre, noLaborable: !!noLaborable }));
}

function uruguay(a) {
  const p = pascua(a);
  const turismo = [-6, -5, -4, -3, -2].map((d) => [sumarDias(p, d), 'Semana de Turismo']);
  const lista = [
    [f(a, 1, 1), 'Año Nuevo'],
    [trasladar(f(a, 1, 6)), 'Día de Reyes'],
    [sumarDias(p, -48), 'Carnaval'], [sumarDias(p, -47), 'Carnaval'],
    ...turismo,
    [trasladar(f(a, 4, 19)), 'Desembarco de los 33 Orientales'],
    [f(a, 5, 1), 'Día de los Trabajadores'],
    [trasladar(f(a, 5, 18)), 'Batalla de Las Piedras'],
    [f(a, 6, 19), 'Natalicio de Artigas'],
    [f(a, 7, 18), 'Jura de la Constitución'],
    [f(a, 8, 25), 'Declaratoria de la Independencia'],
    [trasladar(f(a, 10, 12)), 'Día de la Diversidad Cultural'],
    [f(a, 11, 2), 'Día de los Difuntos'],
    [f(a, 12, 25), 'Navidad'],
  ];
  return lista.map(([fecha, nombre]) => ({ fecha, nombre, noLaborable: false }));
}

export const PAISES_CON_FERIADOS = { AR: argentina, UY: uruguay };

/* Los feriados de un país en los años pedidos, ordenados por fecha. */
export function feriadosDe(pais, anios) {
  const fn = PAISES_CON_FERIADOS[pais];
  if (!fn) return [];
  return [...new Set(anios)].flatMap(fn).sort((x, y) => x.fecha.localeCompare(y.fecha));
}

/* Los días de fin de semana largo: tres o más días seguidos entre sábados,
 * domingos y feriados (los no laborables no cuentan). */
export function findesLargos(feriados) {
  const libres = new Set(feriados.filter((x) => !x.noLaborable).map((x) => x.fecha));
  const out = new Set();
  for (const fe of libres) {
    let ini = fe; while (libres.has(sumarDias(ini, -1)) || diaSemana(sumarDias(ini, -1)) >= 6) ini = sumarDias(ini, -1);
    let fin = fe; while (libres.has(sumarDias(fin, 1)) || diaSemana(sumarDias(fin, 1)) >= 6) fin = sumarDias(fin, 1);
    const largo = (Date.parse(fin) - Date.parse(ini)) / 864e5 + 1;
    if (largo >= 3) for (let d = ini; d <= fin; d = sumarDias(d, 1)) out.add(d);
  }
  return out;
}

/* Qué se hace un feriado, guardado con las marcas de siempre:
 * libre → sin_entreno · horario → entreno (la nota dice el horario) · juega → posible_partido. */
export const DECISIONES = [
  { id: '', label: 'Sin definir' },
  { id: 'libre', label: 'Libre', marca: 'sin_entreno' },
  { id: 'horario', label: 'Otro horario', marca: 'entreno' },
  { id: 'juega', label: 'Se juega', marca: 'posible_partido' },
];

export function decisionDe(fecha, marcas) {
  const del = (marcas || []).filter((m) => m.fecha === fecha);
  return DECISIONES.find((d) => d.marca && del.some((m) => m.tipo === d.marca)) || DECISIONES[0];
}

/* Las marcas con la decisión nueva para ese día (saca las otras decisiones). */
export function decidir(marcas, fecha, id, nota = null) {
  const tipos = DECISIONES.map((d) => d.marca).filter(Boolean);
  const resto = (marcas || []).filter((m) => !(m.fecha === fecha && tipos.includes(m.tipo)));
  const d = DECISIONES.find((x) => x.id === id);
  if (!d?.marca) return resto;
  const previa = (marcas || []).find((m) => m.fecha === fecha && m.tipo === d.marca);
  return [...resto, previa ? { ...previa, nota: nota ?? previa.nota } : { fecha, tipo: d.marca, nota: nota || null }].sort((p, q) => p.fecha.localeCompare(q.fecha));
}
