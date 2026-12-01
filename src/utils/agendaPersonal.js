/* AGENDA PERSONAL
 *
 * Lo que cada uno se anota (tabla agenda_personal): reuniones, tareas y
 * recordatorios. Privado por defecto; se puede compartir con el cuerpo
 * técnico o invitar a gente del staff. Acá viven las cuentas que no
 * dependen de la pantalla, para poder probarlas:
 *   - en qué días cae un ítem que se repite,
 *   - cómo se mezcla con la agenda del club (mismo formato de evento),
 *   - qué tareas siguen pendientes,
 *   - cuándo toca avisar (la Campanita y el aviso al celular usan esto).
 * La función de Supabase que manda el push (agenda-alertas) repite la
 * cuenta de `momentoDeAlerta` con la misma regla.
 */

export const TIPOS_PERSONALES = {
  reunion:      { rotulo: 'Reuniones',     uno: 'Reunión',      color: '#22d3ee', ico: 'usuarios' },
  tarea:        { rotulo: 'Tareas',        uno: 'Tarea',        color: '#f59e0b', ico: 'listo' },
  recordatorio: { rotulo: 'Recordatorios', uno: 'Recordatorio', color: '#f472b6', ico: 'campana' },
};
export const ORDEN_PERSONALES = ['reunion', 'tarea', 'recordatorio'];

/* Minutos antes del evento. null = sin aviso. Para lo que no tiene hora,
   el aviso sale a las 9 de la mañana del día (o del día anterior). */
export const ALERTAS = [
  [null, 'Sin aviso'], [0, 'A la hora'], [10, '10 min antes'], [30, '30 min antes'],
  [60, '1 hora antes'], [1440, '1 día antes'],
];
export const HORA_AVISO_SIN_HORA = '09:00';

export const REPETICIONES = [['ninguna', 'No se repite'], ['semanal', 'Cada semana'], ['mensual', 'Cada mes']];

const pad = (n) => String(n).padStart(2, '0');
const aISO = (d) => `${d.getUTCFullYear()}-${pad(d.getUTCMonth() + 1)}-${pad(d.getUTCDate())}`;
const deISO = (s) => { const [a, m, d] = String(s).slice(0, 10).split('-').map(Number); return new Date(Date.UTC(a, m - 1, d)); };
export const sumarDiasISO = (s, n) => { const d = deISO(s); d.setUTCDate(d.getUTCDate() + n); return aISO(d); };

/* Los días en que cae un ítem dentro de [desde, hasta] (ISO, inclusive).
   Mensual: el mismo número de día; si el mes no lo tiene (31 en abril),
   ese mes no cae, como hace cualquier calendario. */
export function ocurrencias(item, desde, hasta) {
  if (!item?.fecha) return [];
  const inicio = String(item.fecha).slice(0, 10);
  const tope = item.repetir_hasta && item.repetir_hasta < hasta ? item.repetir_hasta : hasta;
  const rep = item.repeticion || 'ninguna';
  if (rep === 'ninguna') return inicio >= desde && inicio <= hasta ? [inicio] : [];
  const fechas = [];
  if (rep === 'semanal') {
    let f = inicio;
    if (f < desde) { const saltos = Math.ceil((deISO(desde) - deISO(f)) / (7 * 86400000)); f = sumarDiasISO(f, saltos * 7); }
    for (; f <= tope; f = sumarDiasISO(f, 7)) if (f >= desde) fechas.push(f);
    return fechas;
  }
  if (rep === 'mensual') {
    const base = deISO(inicio); const dia = base.getUTCDate();
    for (let k = 0; k < 600; k += 1) {
      const d = new Date(Date.UTC(base.getUTCFullYear(), base.getUTCMonth() + k, dia));
      if (d.getUTCDate() !== dia) continue;               // el mes no tiene ese día
      const f = aISO(d);
      if (f > tope) break;
      if (f >= desde) fechas.push(f);
    }
    return fechas;
  }
  return [];
}

/* Ítems → eventos con el mismo formato que la agenda del club
   (analytics/agenda.js): { id, tipo, fecha, hora, titulo, sub, ... }. */
export function eventosPersonales(items = [], desde, hasta, yo) {
  const eventos = [];
  items.forEach((it) => {
    if (it.tipo === 'tarea' && it.hecho) return;
    ocurrencias(it, desde, hasta).forEach((fecha) => {
      const partes = [];
      if (it.lugar) partes.push(it.lugar);
      if (it.tipo === 'reunion' && it.duracion_min) partes.push(`${it.duracion_min} min`);
      if (it.repeticion && it.repeticion !== 'ninguna') partes.push(it.repeticion === 'semanal' ? 'Cada semana' : 'Cada mes');
      if (yo && it.autor !== yo) partes.push((it.invitados || []).includes(yo) ? 'Te invitaron' : 'Compartido por el staff');
      else if (it.compartido) partes.push('Compartido');
      eventos.push({
        id: `ap-${it.id}-${fecha}`, tipo: it.tipo, fecha, hora: it.hora ? String(it.hora).slice(0, 5) : null,
        titulo: it.titulo, sub: partes.join(' · ') || null, personal: true, item: it,
      });
    });
  });
  return eventos;
}

/* Tareas sin hacer: primero las vencidas y las de hoy, después las que
   vienen y al final las que no tienen fecha. */
export function pendientes(items = [], hoy) {
  return items
    .filter((it) => it.tipo === 'tarea' && !it.hecho)
    .map((it) => ({ ...it, vencida: !!it.fecha && it.fecha < hoy, esHoy: it.fecha === hoy }))
    .sort((a, b) => {
      if (!a.fecha !== !b.fecha) return a.fecha ? -1 : 1;
      return String(a.fecha || '').localeCompare(String(b.fecha || '')) || String(a.hora || '').localeCompare(String(b.hora || ''));
    });
}

/* El momento del aviso de una ocurrencia, como 'YYYY-MM-DDTHH:MM' en hora
   local del club. null si el ítem no tiene aviso. */
export function momentoDeAlerta(item, fecha) {
  if (item?.alerta_min == null || !fecha) return null;
  const [h, m] = String(item.hora || HORA_AVISO_SIN_HORA).slice(0, 5).split(':').map(Number);
  const d = deISO(fecha); d.setUTCHours(h, m, 0, 0);
  d.setUTCMinutes(d.getUTCMinutes() - (item.hora ? Number(item.alerta_min) : (Number(item.alerta_min) >= 1440 ? 1440 : 0)));
  return `${aISO(d)}T${pad(d.getUTCHours())}:${pad(d.getUTCMinutes())}`;
}

/* Avisos que corresponden entre dos momentos locales ('YYYY-MM-DDTHH:MM'),
   el primero excluido y el segundo incluido. Lo usa la Campanita con
   (ahora - ventana, ahora + ventana) y la función de push con su corrida. */
export function alertasEntre(items = [], desdeLocal, hastaLocal) {
  const dia0 = sumarDiasISO(desdeLocal.slice(0, 10), -1);
  const dia1 = sumarDiasISO(hastaLocal.slice(0, 10), 2);
  const salida = [];
  items.forEach((it) => {
    if (it.tipo === 'tarea' && it.hecho) return;
    ocurrencias(it, dia0, dia1).forEach((fecha) => {
      const cuando = momentoDeAlerta(it, fecha);
      if (cuando && cuando > desdeLocal && cuando <= hastaLocal) salida.push({ item: it, fecha, cuando });
    });
  });
  return salida.sort((a, b) => a.cuando.localeCompare(b.cuando));
}

export const ahoraLocal = (d = new Date()) => `${d.getFullYear()}-${pad(d.getMonth() + 1)}-${pad(d.getDate())}T${pad(d.getHours())}:${pad(d.getMinutes())}`;

export const itemVacio = (tipo = 'reunion', fecha = null) => ({
  tipo, titulo: '', fecha, hora: tipo === 'reunion' ? '10:00' : null, duracion_min: tipo === 'reunion' ? 60 : null,
  lugar: '', observaciones: '', alerta_min: tipo === 'reunion' ? 30 : null, repeticion: 'ninguna', repetir_hasta: null,
  compartido: false, invitados: [], hecho: false,
});
