/* CENTRO DE MANDO MODERNO: cuentas puras (sin React) para poder probarlas. */

/**
 * Fecha y hora del partido como Date local. El horario se carga a mano y
 * aparece como "21:00", "18.30", "20hs" o vacío: sin hora válida se toma el
 * día (sin hora) y `conHora` vale false.
 */
export function momentoDelPartido(fecha, horario) {
  const f = String(fecha || '').slice(0, 10);
  const m = /^(\d{4})-(\d{2})-(\d{2})$/.exec(f);
  if (!m) return null;
  const h = /^\s*(\d{1,2})(?:[:.](\d{2}))?\s*(?:hs?\.?)?\s*$/i.exec(String(horario || ''));
  const hora = h && Number(h[1]) < 24 ? Number(h[1]) : null;
  const min = h && h[2] && Number(h[2]) < 60 ? Number(h[2]) : 0;
  const d = new Date(Number(m[1]), Number(m[2]) - 1, Number(m[3]), hora ?? 0, hora != null ? min : 0);
  return { fecha: d, conHora: hora != null };
}

/** Lo que falta hasta `objetivo` en días, horas y minutos (todo en 0 si ya pasó). */
export function cuentaRegresiva(objetivo, ahora = new Date()) {
  const ms = objetivo - ahora;
  if (!(ms > 0)) return { dias: 0, horas: 0, minutos: 0, pasado: true };
  const minTot = Math.floor(ms / 60000);
  return { dias: Math.floor(minTot / 1440), horas: Math.floor((minTot % 1440) / 60), minutos: minTot % 60, pasado: false };
}

/** "Hoy", "Mañana" o "en N días", contando días de calendario. */
export function cuandoEs(objetivo, ahora = new Date()) {
  const a = new Date(ahora.getFullYear(), ahora.getMonth(), ahora.getDate());
  const b = new Date(objetivo.getFullYear(), objetivo.getMonth(), objetivo.getDate());
  const n = Math.round((b - a) / 86400000);
  if (n <= 0) return 'Hoy';
  if (n === 1) return 'Mañana';
  return `En ${n} días`;
}
