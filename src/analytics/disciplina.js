/**
 * DISCIPLINA · LA CUENTA DE AMARILLAS Y SUSPENSIONES
 *
 * Una sola cuenta para Disciplina, el Inicio, la Citación y el kiosco. Antes
 * cada pantalla tenía la suya y no coincidían al cambiar el año: Disciplina
 * reiniciaba las bajas cumplidas el 1° de enero y las otras tres no, así que
 * en enero un jugador con 5 amarillas nuevas figuraba suspendido en
 * Disciplina y habilitado en la Citación.
 *
 * Las reglas:
 *  - Cada `umbral` amarillas (5 si el club no eligió otro) en una categoría,
 *    una fecha de suspensión. Se cuentan por categoría.
 *  - La cuenta corre dentro de un PERÍODO. Empieza el 1° de enero o en el
 *    último reinicio manual del staff (de esa categoría o de todas), lo que
 *    sea más nuevo.
 *  - Una fecha "dada de baja" (tipo 'acumulacion' en disciplina_sanciones)
 *    descuenta sólo dentro del período en que se cargó.
 *  - Lo que quedó sin cumplir al cerrar un período lo resuelve el staff:
 *    se ARRASTRA (tipo 'arrastre': fechas pendientes, como una roja, pero de
 *    esa categoría) o se ANULA (tipo 'anulada': cero fechas, queda el registro).
 *  - Las rojas y las sanciones internas no se reinician: arrastran hasta
 *    cumplirse.
 *
 * Todo puro, sin Supabase ni React, para poder probarlo.
 */

export const UMBRAL_DEFAULT = 5;
export const SIN_CATEGORIA = 'Sin categoría';
export const TIPO_BAJA = 'acumulacion';
export const TIPO_ARRASTRE = 'arrastre';
export const TIPO_ANULADA = 'anulada';
const TIPOS_RESOLUCION = [TIPO_ARRASTRE, TIPO_ANULADA];

/** El corte del club: un entero entre 2 y 20; si no, 5. */
export function normalizarUmbral(n) {
  const v = parseInt(n, 10);
  return v >= 2 && v <= 20 ? v : UMBRAL_DEFAULT;
}

/** 'YYYY-MM-DD' de lo que venga ('2026-06-21', '2026-06-21T…', '21/06/2026', Date). '' si no se entiende. */
export function dia(f) {
  if (!f) return '';
  if (f instanceof Date) return Number.isNaN(f.getTime()) ? '' : `${f.getFullYear()}-${String(f.getMonth() + 1).padStart(2, '0')}-${String(f.getDate()).padStart(2, '0')}`;
  const s = String(f);
  let m = s.match(/^(\d{4})-(\d{2})-(\d{2})/);
  if (m) return `${m[1]}-${m[2]}-${m[3]}`;
  m = s.match(/^(\d{1,2})\/(\d{1,2})\/(\d{4})/);
  if (m) return `${m[3]}-${m[2].padStart(2, '0')}-${m[1].padStart(2, '0')}`;
  return '';
}

export function sumarDias(iso, n) {
  const [a, m, d] = iso.split('-').map(Number);
  const f = new Date(Date.UTC(a, m - 1, d + n));
  return f.toISOString().slice(0, 10);
}

const cat = (c) => (c && String(c).trim()) || SIN_CATEGORIA;
const igualCat = (a, b) => cat(a) === cat(b);

/** Cuándo empezó el período vigente de una categoría a la fecha `hoy`. */
export function inicioPeriodo(reinicios = [], categoria, hoy) {
  const h = dia(hoy);
  let ini = `${h.slice(0, 4)}-01-01`;
  (reinicios || []).forEach((r) => {
    const d = dia(r.desde);
    if (!d || d > h || d <= ini) return;
    if (r.categoria && !igualCat(r.categoria, categoria)) return;
    ini = d;
  });
  return ini;
}

/** El período que terminó justo antes del vigente: { desde, hasta } (inclusive). */
export function periodoAnterior(reinicios, categoria, hoy) {
  const hasta = sumarDias(inicioPeriodo(reinicios, categoria, hoy), -1);
  return { desde: inicioPeriodo(reinicios, categoria, hasta), hasta };
}

/** Cuándo se cargó una baja: el día en que se registró (o su fecha, en registros viejos). */
const momentoBaja = (s) => dia(s.created_at) || dia(s.fecha_sancion);

/**
 * La cuenta de un período, por jugador y categoría.
 * tarjetas: [{ jugadorId, categoria, fecha, accion }] (categoría y fecha del partido).
 * Devuelve filas { jugadorId, categoria, desde, hasta, amarillas, ganadas, cumplidas, pendientes, resto, faltan, alBorde }.
 */
export function cuentaPeriodo({ tarjetas = [], sanciones = [], umbral = UMBRAL_DEFAULT, desde, hasta = '9999-12-31', categoria = null }) {
  const u = normalizarUmbral(umbral);
  const filas = new Map();
  const fila = (jid, c) => {
    const k = `${jid}|${cat(c)}`;
    if (!filas.has(k)) filas.set(k, { jugadorId: jid, categoria: cat(c), desde, hasta, amarillas: 0, cumplidas: 0 });
    return filas.get(k);
  };
  (tarjetas || []).forEach((t) => {
    if (t.accion !== 'Tarjeta Amarilla' || t.jugadorId == null) return;
    if (categoria && !igualCat(t.categoria, categoria)) return;
    const d = dia(t.fecha);
    if (!d || d < desde || d > hasta) return;
    fila(t.jugadorId, t.categoria).amarillas++;
  });
  (sanciones || []).forEach((s) => {
    if (s.tipo !== TIPO_BAJA || s.jugador_id == null) return;
    if (categoria && !igualCat(s.categoria, categoria)) return;
    /* Sin fecha (registros muy viejos) cuenta en el período que se mira. */
    const d = momentoBaja(s);
    if (d && (d < desde || d > hasta)) return;
    const k = `${s.jugador_id}|${cat(s.categoria)}`;
    if (filas.has(k)) filas.get(k).cumplidas++;
  });
  return [...filas.values()].map((f) => {
    const ganadas = Math.floor(f.amarillas / u);
    const pendientes = Math.max(0, ganadas - f.cumplidas);
    const resto = f.amarillas % u;
    return { ...f, ganadas, pendientes, resto, faltan: u - resto, alBorde: pendientes === 0 && resto === u - 1 };
  });
}

/** La cuenta de HOY: cada categoría en su período vigente. */
export function acumulacionActual({ tarjetas = [], sanciones = [], reinicios = [], umbral = UMBRAL_DEFAULT, hoy }) {
  const cats = [...new Set((tarjetas || []).map((t) => cat(t.categoria)))];
  return cats.flatMap((c) => cuentaPeriodo({ tarjetas, sanciones, umbral, desde: inicioPeriodo(reinicios, c, hoy), categoria: c }));
}

/** Fechas que faltan cumplir de las sanciones que arrastran (rojas, internas y arrastres). */
export function sancionesPendientes(sanciones = []) {
  return (sanciones || [])
    .filter((s) => s.tipo !== TIPO_BAJA && s.tipo !== TIPO_ANULADA && s.jugador_id != null)
    .map((s) => ({
      sancion: s,
      jugadorId: s.jugador_id,
      /* El arrastre es de su categoría; la roja inhabilita en todas. */
      categoria: s.tipo === TIPO_ARRASTRE ? cat(s.categoria) : null,
      fechas: Math.max(0, (Number(s.fechas_tribunal) || 0) + (Number(s.fechas_internas) || 0) - (Number(s.fechas_cumplidas) || 0)),
    }))
    .filter((x) => x.fechas > 0);
}

/** Cuántas fechas le quedan a un jugador para jugar en una categoría (null = cualquiera). */
export function fechasPendientesDe(pendientes, jugadorId, categoria = null) {
  return (pendientes || [])
    .filter((p) => String(p.jugadorId) === String(jugadorId) && (!p.categoria || !categoria || igualCat(p.categoria, categoria)))
    .reduce((a, p) => a + p.fechas, 0);
}

/**
 * Lo que quedó sin cumplir al cerrar el período anterior y nadie resolvió
 * todavía: filas de cuentaPeriodo con pendientes > 0.
 */
export function porResolver({ tarjetas = [], sanciones = [], reinicios = [], umbral = UMBRAL_DEFAULT, hoy }) {
  const cats = [...new Set((tarjetas || []).map((t) => cat(t.categoria)))];
  return cats.flatMap((c) => {
    const { desde, hasta } = periodoAnterior(reinicios, c, hoy);
    return cuentaPeriodo({ tarjetas, sanciones, umbral, desde, hasta, categoria: c })
      .filter((f) => f.pendientes > 0)
      .filter((f) => !(sanciones || []).some((s) => TIPOS_RESOLUCION.includes(s.tipo)
        && String(s.jugador_id) === String(f.jugadorId) && igualCat(s.categoria, f.categoria) && dia(s.fecha_sancion) === desde));
  });
}

/**
 * Lo que queda pendiente si se reinicia ahora (para preguntar antes de
 * reiniciar): las filas del período vigente con fechas sin cumplir.
 */
export function pendientesAlReiniciar({ tarjetas = [], sanciones = [], reinicios = [], umbral = UMBRAL_DEFAULT, hoy, categoria = null }) {
  return acumulacionActual({ tarjetas, sanciones, reinicios, umbral, hoy })
    .filter((f) => f.pendientes > 0 && (!categoria || igualCat(f.categoria, categoria)));
}

/** El registro que resuelve una fila pendiente: arrastrar sus fechas o anularlas. */
export function resolucion(fila, decision, { clubId, umbral = UMBRAL_DEFAULT } = {}) {
  const arrastra = decision === TIPO_ARRASTRE;
  return {
    club_id: clubId,
    jugador_id: fila.jugadorId,
    tipo: arrastra ? TIPO_ARRASTRE : TIPO_ANULADA,
    categoria: fila.categoria,
    nivel: fila.amarillas,
    /* fecha_sancion = inicio del período que resuelve: así se sabe que ya se decidió. */
    fecha_sancion: fila.desde,
    fechas_tribunal: arrastra ? fila.pendientes : 0,
    fechas_internas: 0,
    fechas_cumplidas: 0,
    estado: arrastra ? 'pendiente' : 'cumplida',
    motivo: `${arrastra ? 'Arrastre' : 'Anulada'}: ${fila.amarillas} amarillas en ${fila.categoria} (corte cada ${normalizarUmbral(umbral)}) · período desde ${fila.desde}`,
  };
}

/**
 * La ficha disciplinaria de UN jugador (kiosco): igual que lo que ve el staff.
 * tarjetas: [{ accion, categoria, fecha }] del jugador.
 */
export function estadoJugador({ jugadorId, tarjetas = [], sanciones = [], reinicios = [], umbral = UMBRAL_DEFAULT, hoy }) {
  const conId = (tarjetas || []).map((t) => ({ ...t, jugadorId }));
  const sus = (sanciones || []).filter((s) => s.jugador_id == null || String(s.jugador_id) === String(jugadorId)).map((s) => ({ ...s, jugador_id: jugadorId }));
  const filas = acumulacionActual({ tarjetas: conId, sanciones: sus, reinicios, umbral, hoy });
  const pend = sancionesPendientes(sus);
  return { filas, fechasPendientes: pend.reduce((a, p) => a + p.fechas, 0), pendientes: pend };
}
