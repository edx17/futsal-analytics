import { useEffect, useState } from 'react';
import { leerTema } from './interfaz';

/* EL TABLERO DEL CENTRO DE MANDO: qué bloques ve cada uno y en qué orden.
 *
 * Tres capas, de la más fuerte a la más débil:
 *   1. Lo que acomodó el usuario (en su dispositivo, como siempre:
 *      'dash_v4_<perfil>', 'dash_sizes_v4_<perfil>', 'dash_franja_<perfil>').
 *   2. El tablero que el manager definió para ese rol en el club
 *      (clubes.tema.tableros[rol], guardado en la base).
 *   3. El de la app para el rol (DEFAULTS).
 * "Volver al tablero de mi rol" borra la capa 1.
 * El Inicio y el panel Personalizar leen y escriben lo mismo y se avisan con
 * el evento 'tablero:cambio'.
 */

export const MODULOS = [
  { id: 'm_estado',        titulo: 'Estado del equipo',    span: 3, roles: ['superuser', 'manager', 'ct', 'admin'] },
  { id: 'm_triage',        titulo: 'Requiere tu atención', span: 2, roles: ['superuser', 'manager', 'ct'] },
  { id: 'm_proximo',       titulo: 'Próximo partido',      span: 2, roles: ['superuser', 'manager', 'ct'] },
  { id: 'm_agenda',        titulo: 'Los próximos 7 días', span: 2, roles: ['superuser', 'manager', 'ct', 'admin'] },
  { id: 'm_plata',         titulo: 'La plata del mes',     span: 2, roles: ['superuser', 'manager', 'admin', 'tesorero'] },
  { id: 'm_cumplimiento',  titulo: 'Qué falta cargar',     span: 1, roles: ['superuser', 'manager', 'ct', 'admin'] },
  { id: 'm_wellness_pend', titulo: 'Wellness sin cargar',  span: 1, roles: ['superuser', 'manager', 'ct'] },
  { id: 'm_carga',         titulo: 'Carga del plantel',    span: 1, roles: ['superuser', 'manager', 'ct'] },
  { id: 'm_forma',         titulo: 'Forma y xG',           span: 1, roles: ['superuser', 'manager', 'ct'] },
  { id: 'm_protagonistas', titulo: 'Figuras',              span: 1, roles: ['superuser', 'manager', 'ct'] },
  { id: 'm_pulso',         titulo: 'Pulso del plantel',    span: 1, roles: ['superuser', 'manager', 'ct'] },
  { id: 'm_ultimo',        titulo: 'Último resultado',     span: 1, roles: ['superuser', 'manager', 'ct', 'admin'] },
  { id: 'm_novedades',     titulo: 'Tablón',               span: 2, roles: ['superuser', 'manager', 'ct', 'admin'] },
  { id: 'm_accesos',       titulo: 'Accesos rápidos',      span: 3, roles: ['superuser', 'manager', 'ct', 'admin', 'tesorero'] },
  /* Sólo en la interfaz moderna (en la de siempre no tienen diseño y no se ofrecen). */
  { id: 'm_plantel',       titulo: 'Estado del plantel',   span: 1, roles: ['superuser', 'manager', 'ct'], soloModerna: true },
  { id: 'm_hoy',           titulo: 'Hoy',                  span: 1, roles: ['superuser', 'manager', 'ct', 'admin'], soloModerna: true },
  { id: 'm_torneo',        titulo: 'Torneo',               span: 2, roles: ['superuser', 'manager', 'ct', 'admin'], soloModerna: true },
  { id: 'm_juegos',        titulo: 'Juegos',               span: 1, roles: ['manager', 'ct', 'admin'], soloModerna: true },
  { id: 'm_jug_wellness',  titulo: 'Mi wellness',          span: 2, roles: ['jugador'] },
  { id: 'm_jug_perfil',    titulo: 'Mi perfil',            span: 1, roles: ['jugador'] },
];


/* EL ORDEN IMPORTA MÁS QUE LA PERSONALIZACIÓN.
   Casi nadie abre el Editar, así que lo que decide la experiencia es esta lista.
   Antes los cuatro roles arrancaban con `m_estado`: el balance anual, que se
   mueve una vez por semana, ocupando el lugar más caro de la pantalla. Ahora
   arriba va lo accionable —lo que hay que resolver hoy— y el balance queda
   para cuando bajás. Cada rol abre con lo suyo: el DT con el equipo, el
   tesorero con la plata. */
export const DEFAULTS = {
  ct:        ['m_triage', 'm_plantel', 'm_hoy', 'm_agenda', 'm_proximo', 'm_torneo', 'm_wellness_pend', 'm_pulso', 'm_carga', 'm_accesos', 'm_estado', 'm_forma', 'm_protagonistas', 'm_ultimo', 'm_novedades', 'm_juegos'],
  manager:   ['m_triage', 'm_plantel', 'm_hoy', 'm_agenda', 'm_proximo', 'm_torneo', 'm_plata', 'm_cumplimiento', 'm_accesos', 'm_estado', 'm_forma', 'm_ultimo', 'm_novedades', 'm_juegos'],
  superuser: ['m_triage', 'm_hoy', 'm_agenda', 'm_torneo', 'm_plata', 'm_cumplimiento', 'm_accesos', 'm_estado', 'm_forma', 'm_protagonistas', 'm_ultimo', 'm_novedades'],
  admin:     ['m_plata', 'm_hoy', 'm_agenda', 'm_cumplimiento', 'm_accesos', 'm_estado', 'm_torneo', 'm_ultimo', 'm_novedades', 'm_juegos'],
  tesorero:  ['m_plata', 'm_accesos'],
  jugador:   ['m_jug_wellness', 'm_jug_perfil'],
};

/** Bloques con diseño propio en la interfaz moderna (ui/BloquesCentro.jsx). */
export const BLOQUES_MODERNOS = ['m_triage', 'm_estado', 'm_ultimo', 'm_forma', 'm_protagonistas', 'm_pulso', 'm_agenda', 'm_plata',
  'm_cumplimiento', 'm_wellness_pend', 'm_carga', 'm_novedades', 'm_accesos', 'm_plantel', 'm_hoy', 'm_torneo', 'm_juegos',
  'm_jug_wellness', 'm_jug_perfil'];

/* En la interfaz moderna el próximo partido es el hero fijo de arriba: no se
   ordena ni cambia de tamaño con los demás bloques (se prende y apaga aparte). */
export const FIJOS_ARRIBA = ['m_proximo'];

/** Los tamaños que se ofrecen: columnas que ocupa el bloque. */
export const TAMANOS = [[1, 'S'], [2, 'M'], [3, 'L']];

export const modulosDelRol = (rol) => MODULOS.filter((m) => m.roles.includes(rol));

const soloPermitidos = (ids, permitidos) => {
  const ok = new Set(permitidos.map((m) => m.id));
  return [...new Set((Array.isArray(ids) ? ids : []).filter((id) => ok.has(id)))];
};

/** El tablero de un rol: el que definió el club, o el de la app. */
export function tableroDelRol(rol, tableros) {
  const permitidos = modulosDelRol(rol);
  const delClub = soloPermitidos(tableros?.[rol], permitidos);
  return delClub.length ? delClub : soloPermitidos(DEFAULTS[rol] || DEFAULTS.jugador, permitidos);
}

/** Lo que ve el usuario: lo suyo si acomodó algo; si no, lo del rol. */
export function ordenDelTablero(guardado, rol, tableros) {
  const propio = soloPermitidos(guardado, modulosDelRol(rol));
  return propio.length ? propio : tableroDelRol(rol, tableros);
}

export const alternarModulo = (orden, id) => (orden.includes(id) ? orden.filter((x) => x !== id) : [...orden, id]);

export function moverModulo(orden, desde, hasta) {
  if (desde === hasta || desde < 0 || hasta < 0 || desde >= orden.length || hasta >= orden.length) return orden;
  const n = [...orden];
  const [x] = n.splice(desde, 1);
  n.splice(hasta, 0, x);
  return n;
}

/* ── guardado en el dispositivo ───────────────────────────────────────── */
const leerJSON = (k, def) => { try { const v = localStorage.getItem(k); return v ? JSON.parse(v) : def; } catch { return def; } };
const escribir = (k, v) => { try { if (v == null) localStorage.removeItem(k); else localStorage.setItem(k, typeof v === 'string' ? v : JSON.stringify(v)); } catch { /* sin storage */ } };
const avisar = () => window.dispatchEvent(new Event('tablero:cambio'));

/** El tablero de este usuario, con sus acciones. */
export function useTablero({ perfilId, rol, clubId }) {
  const id = perfilId || 'anon';
  const [, setVersion] = useState(0);
  useEffect(() => {
    const f = () => setVersion((v) => v + 1);
    window.addEventListener('tablero:cambio', f);
    window.addEventListener('tema:cambio', f);
    return () => { window.removeEventListener('tablero:cambio', f); window.removeEventListener('tema:cambio', f); };
  }, []);

  const kOrden = `dash_v4_${id}`;
  const kTam = `dash_sizes_v4_${id}`;
  const kFranja = `dash_franja_${id}`;
  const kHero = `dash_hero_${id}`;
  const tableros = clubId ? leerTema(clubId).tableros : null;
  const guardado = leerJSON(kOrden, null);
  const orden = ordenDelTablero(guardado, rol, tableros);
  const tamanos = leerJSON(kTam, {});
  let franja = true;
  try { franja = localStorage.getItem(kFranja) !== 'off'; } catch { /* sin storage */ }
  let hero = true;
  try { hero = localStorage.getItem(kHero) !== 'off'; } catch { /* sin storage */ }

  const guardar = (n) => { escribir(kOrden, n); avisar(); };
  return {
    orden,
    tamanos,
    franja,
    hero,
    personalizado: soloPermitidos(guardado, modulosDelRol(rol)).length > 0,
    permitidos: modulosDelRol(rol),
    alternar: (m) => guardar(alternarModulo(orden, m)),
    mover: (i, dir) => guardar(moverModulo(orden, i, dir === 'up' ? i - 1 : i + 1)),
    moverA: (desde, hasta) => guardar(moverModulo(orden, desde, hasta)),
    cambiarTamano: (m, n) => { escribir(kTam, { ...tamanos, [m]: n }); avisar(); },
    cambiarFranja: (on) => { escribir(kFranja, on ? 'on' : 'off'); avisar(); },
    cambiarHero: (on) => { escribir(kHero, on ? null : 'off'); avisar(); },
    volverAlDelRol: () => { escribir(kOrden, null); escribir(kTam, null); avisar(); },
  };
}
