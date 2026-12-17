/* EL MENÚ DE LA APP, COMO DATOS
 *
 * Mismos grupos, secciones, rutas y permisos que la barra de siempre
 * (renderNavLinks en App.jsx); acá sólo cambia la forma: la barra moderna
 * los usa para la búsqueda, favoritos, recientes y grupos colapsables.
 * Si se agrega una sección en la barra de siempre, agregarla también acá
 * (lo controla el test de navegacion).
 *
 * `ver(p)`: con los permisos de App.jsx (rolActual, esSuperUser, esJugador,
 * puedeEscribirDeportivo, puedeVerDeportivo, puedeControlarAdmin,
 * manejaPlata, puedeConfigurar, puedeJugar).
 */

const siempre = () => true;

export const INICIO = { id: 'inicio', ruta: '/inicio', icono: 'inicio', nombre: (p) => (p.esJugador ? 'Mi inicio' : 'Centro de mando'), ver: siempre };

export const GRUPOS = [
  {
    id: 'operaciones', nombre: 'Operaciones', icono: 'operaciones', ver: (p) => p.puedeEscribirDeportivo,
    items: [
      { id: 'nuevo-partido', ruta: '/nuevo-partido', icono: 'nuevoPartido', nombre: 'Nuevo partido' },
      { id: 'continuar-partido', ruta: '/continuar-partido', icono: 'continuarPartido', nombre: 'Continuar partido' },
      // Análisis offline quedó en desuso: se saca del menú (la ruta sigue existiendo).
    ],
  },
  {
    id: 'competicion', nombre: 'Competición', icono: 'competicion', ver: (p) => !p.esJugador && p.puedeVerDeportivo,
    items: [
      { id: 'torneos', ruta: '/torneos', icono: 'torneos', nombre: 'Mis torneos' },
      { id: 'rivales', ruta: '/scouting-rivales', icono: 'rivales', nombre: 'Rivales' },
      { id: 'otras-competencias', ruta: '/otras-competencias', icono: 'medalla', nombre: 'Otras competencias' },
    ],
  },
  {
    id: 'analisis', nombre: 'Análisis', icono: 'analisis', ver: (p) => p.puedeVerDeportivo,
    items: [
      { id: 'temporada', ruta: '/temporada', icono: 'temporada', nombre: 'Resumen temporada', ver: (p) => !p.esJugador },
      { id: 'resumen', ruta: '/resumen', icono: 'resumenPartido', nombre: 'Resumen por partido' },
      { id: 'jugador', ruta: '/jugador', icono: 'jugador', nombre: (p) => (p.esJugador ? 'Mi perfil' : 'Resumen por jugador') },
      { id: 'origen-goles', ruta: '/origen-goles', icono: 'origenGoles', nombre: 'Origen de goles', ver: (p) => !p.esJugador },
      { id: 'disciplina', ruta: '/disciplina', icono: 'disciplina', nombre: 'Disciplina', ver: (p) => !p.esJugador },
    ],
  },
  {
    id: 'planificacion', nombre: 'Planificación', icono: 'planificacion', ver: (p) => p.puedeVerDeportivo && !p.esJugador,
    items: [
      { id: 'agenda', ruta: '/agenda', icono: 'agenda', nombre: 'Agenda' },
      { id: 'citacion', ruta: '/citacion', icono: 'citacion', nombre: 'Citación', ver: (p) => p.puedeEscribirDeportivo },
      { id: 'microciclo', ruta: '/microciclo', icono: 'microciclo', nombre: 'Microciclo', ver: (p) => p.puedeEscribirDeportivo },
      { id: 'creador-tareas', ruta: '/creador-tareas', icono: 'creadorTactico', nombre: 'Creador táctico', ver: (p) => p.puedeEscribirDeportivo },
      { id: 'creador-fisico', ruta: '/creador-fisico', icono: 'creadorFisico', nombre: 'Creador físico', ver: (p) => p.puedeEscribirDeportivo },
      { id: 'arqueros', ruta: '/arqueros', icono: 'arquero', nombre: 'Sesión de arqueros', ver: (p) => p.puedeEscribirDeportivo },
      { id: 'banco-tareas', ruta: '/banco-tareas', icono: 'bancoTareas', nombre: 'Banco de tareas' },
      { id: 'libro-tactico', ruta: '/libro-tactico', icono: 'libroTactico', nombre: 'Libro táctico' },
      { id: 'videoanalisis', ruta: '/videoanalisis', icono: 'videoanalisis', nombre: 'Videoanálisis' },
    ],
  },
  {
    id: 'plantel', nombre: 'Plantel', icono: 'plantelGrupo', ver: (p) => p.puedeVerDeportivo,
    items: [
      { id: 'plantel', ruta: '/plantel', icono: 'plantel', nombre: 'Mi plantel', ver: (p) => !p.esJugador },
      { id: 'plantel-resumen', ruta: '/plantel-resumen', icono: 'resumenPlantel', nombre: 'Resumen plantel', ver: (p) => !p.esJugador },
      { id: 'pruebas', ruta: '/pruebas', icono: 'objetivo', nombre: 'Pruebas', ver: (p) => !p.esJugador },
      { id: 'reportes', ruta: '/reportes', icono: 'reportes', nombre: 'Reportes', ver: (p) => !p.esJugador },
      { id: 'comparar', ruta: '/comparar', icono: 'comparar', nombre: 'Comparar', ver: (p) => !p.esJugador },
      { id: 'transferencias', ruta: '/transferencias', icono: 'transferencias', nombre: 'Transferencias', ver: (p) => !p.esJugador },
      { id: 'presentismo', ruta: '/presentismo', icono: 'presentismo', nombre: 'Presentismo', ver: (p) => p.puedeEscribirDeportivo },
      { id: 'enfermeria', ruta: '/enfermeria', icono: 'enfermeria', nombre: (p) => (p.esJugador ? 'Mi estado físico' : 'Enfermería') },
      { id: 'wellness', ruta: '/wellness', icono: 'wellness', nombre: 'Wellness' },
      { id: 'rendimiento', ruta: '/rendimiento', icono: 'fisiologia', nombre: 'Fisiología' },
      { id: 'novedades', ruta: '/novedades', icono: 'novedades', nombre: 'Novedades' },
    ],
  },
  {
    id: 'juegos', nombre: 'Juegos', icono: 'juego', suelto: true, ver: (p) => p.puedeJugar,
    items: [{ id: 'juegos', ruta: '/juegos', icono: 'juego', nombre: 'Juegos', activoEn: /^\/(juegos|mysquad|sobres|vdraft|penales|duelos)(\/|$)/ }],
  },
  {
    id: 'god', nombre: 'Configurador GOD', icono: 'rayo', suelto: true, ver: (p) => p.esSuperUser || p.rolActual === 'manager',
    items: [{ id: 'god', ruta: '/god', icono: 'rayo', nombre: 'Configurador GOD' }],
  },
  {
    // La liga la ve todo el mundo: quien no tiene Competición (jugadores, tesorería) la tiene suelta.
    id: 'liga', nombre: 'Otras competencias', icono: 'medalla', suelto: true, ver: (p) => !(!p.esJugador && p.puedeVerDeportivo),
    items: [{ id: 'otras-competencias-suelta', ruta: '/otras-competencias', icono: 'medalla', nombre: 'Otras competencias' }],
  },
  {
    id: 'administracion', nombre: 'Administración', icono: 'administracion', ver: (p) => !p.esJugador && (p.puedeControlarAdmin || p.manejaPlata),
    items: [
      { id: 'mi-staff', ruta: '/mi-staff', icono: 'staff', nombre: 'Mi staff', ver: (p) => p.puedeControlarAdmin },
      { id: 'empleados', ruta: '/empleados', icono: 'empleados', nombre: 'Empleados' },
      { id: 'tesoreria', ruta: '/tesoreria', icono: 'tesoreria', nombre: 'Tesorería' },
      { id: 'sponsors', ruta: '/sponsors', icono: 'sponsors', nombre: 'Sponsors' },
      { id: 'mi-suscripcion', ruta: '/mi-suscripcion', icono: 'suscripcion', nombre: 'Mi suscripción', ver: (p) => p.puedeConfigurar },
      { id: 'configuracion', ruta: '/configuracion', icono: 'configuracion', nombre: 'Config. de club', ver: (p) => p.puedeConfigurar },
    ],
  },
  {
    id: 'sistema', nombre: 'Sistema', icono: 'sistema', ver: (p) => p.esSuperUser,
    items: [
      { id: 'usuarios', ruta: '/usuarios', icono: 'gestionMaster', nombre: 'Gestión master' },
      { id: 'suscripciones', ruta: '/admin/suscripciones', icono: 'suscripciones', nombre: 'Suscripciones' },
    ],
  },
];

const nombreDe = (x, p) => (typeof x.nombre === 'function' ? x.nombre(p) : x.nombre);

/** El menú que ve este usuario: grupos visibles, cada uno con sus secciones visibles (con el nombre ya resuelto). */
export function menuPara(permisos) {
  return GRUPOS.filter((g) => g.ver(permisos)).map((g) => ({
    ...g,
    items: g.items.filter((i) => !i.ver || i.ver(permisos)).map((i) => ({ ...i, nombre: nombreDe(i, permisos), grupo: g.nombre })),
  })).filter((g) => g.items.length);
}

/** Todas las secciones que ve, en una lista (para buscar, favoritos y recientes). */
export const seccionesPara = (permisos) => [
  { ...INICIO, nombre: nombreDe(INICIO, permisos), grupo: '' },
  ...menuPara(permisos).flatMap((g) => g.items),
];

/** ¿Esta sección es la de la ruta actual? */
export const esActiva = (item, ruta) => (item.activoEn ? item.activoEn.test(ruta) : ruta === item.ruta || ruta.startsWith(`${item.ruta}/`));

/** Búsqueda sin acentos ni mayúsculas, por nombre o grupo. */
export function buscarSecciones(secciones, texto) {
  const n = (s) => String(s || '').normalize('NFD').replace(/[̀-ͯ]/g, '').toLowerCase();
  const q = n(texto).trim();
  if (!q) return [];
  return secciones.filter((s) => n(s.nombre).includes(q) || n(s.grupo).includes(q));
}

/* Las pantallas que ya siguen la categoría global del encabezado (se suman
   a medida que se rediseñan); en las demás el selector no aparece, para no
   confundir con el filtro propio de cada pantalla. */
export const RUTAS_CON_CATEGORIA = ['/inicio'];
