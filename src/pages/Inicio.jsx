import React, { useState, useEffect, useMemo } from 'react';
import { supabase } from '../supabase';
import { leerConfigClub, segunClub, useRama, vistaPorRama, useCategoriaElegida } from '../club/useConfigClub';
import SelectorRama from '../components/club/SelectorRama';
import { useNavigate } from 'react-router-dom';
import { useAuth } from '../context/AuthContext';
import { useEsMovil } from '../utils/useEsMovil';
import { useAncho, columnasQueEntran } from '../utils/useAncho';
import Campanita from '../components/Campanita';

import { analizarPartido } from '../analytics/engine';
import { elegirMVP } from '../analytics/rating';
import { prepararRatingsPartido } from '../analytics/ratingPartido';
import { calcularCadenasValor } from '../analytics/posesiones';
import { fetchPaginado } from '../utils/supaPaginado';
import { categoriaMasAlta } from '../utils/categorias';
import { cargaDelPlantel, zonaDe, DIAS_CRONICA } from '../analytics/carga';
import { construirAgenda, sumarDias, diasEntre, TIPOS } from '../analytics/agenda';
import { resumenClub } from '../analytics/tutores';
import { useTablero, MODULOS, BLOQUES_MODERNOS } from '../ui/tablero';
import { ordenarAlertas, franjaDeHoy, rankAccesos, leerUso, anotarUso, ACCESOS_VISIBLES } from '../analytics/tablero';
import FranjaHoy from '../components/FranjaHoy';
import { useInterfazModerna } from '../ui/interfaz';
import { mapaDisponibilidad } from '../utils/disponibilidad';
import { calcularTabla, puestoDe } from '../utils/analisisTorneo';
import { claveDeTabla } from '../placas/club';
import HeroPartido from '../ui/HeroPartido';
import BloqueCentro from '../ui/BloquesCentro';
import { filtroNoVencidas } from '../utils/novedades';
import { Icono } from '../iconos';

/* ============================================================================
   CONFIG — Ajustá a tu realidad de datos.
   Escala wellness 1-5 (real, sale de CargaWellness): sueño alto = bueno;
   estrés/fatiga/dolor altos = malo. Tarjetas viven en `eventos`.
============================================================================ */
/* ============================================================================
   VERSIÓN Y NOVEDADES
   El popup se muestra una sola vez por versión: al aceptar se guarda
   VERSION_ACTUAL en localStorage y no vuelve hasta el próximo release.
   Para publicar novedades: subí VERSION_ACTUAL y editá NOVEDADES_VERSION.
============================================================================ */
const VERSION_ACTUAL = 'v0.00202612011040';
const LS_VERSION_VISTA = 'vc_version_novedades_vista';

const NOVEDADES_TITULO = 'Virtual.Club se ve nuevo';
const NOVEDADES_BAJADA = 'Una interfaz nueva con los colores de tu club, una agenda propia con avisos al celular, y Mis torneos, el Microciclo y los creadores rediseñados.';

const NOVEDADES_VERSION = [
  {
    grupo: 'Interfaz nueva',
    color: '#00ff88',
    items: [
      { t: 'Con la cara de tu club', d: 'Toda la app toma los colores y el escudo del club, en modo oscuro o claro. Se cambia desde Personalizar.' },
      { t: 'Centro de mando', d: 'El próximo partido fijo arriba, y bloques que elegís, ordenás y agrandás: forma, torneo, estado del plantel, lo de hoy y más. El manager define con qué arranca cada rol.' },
      { t: 'Pensada para el celular', d: 'Barra de abajo con acceso rápido, menú completo y los filtros en una hoja que sube.' },
      { t: 'Colores que no engañan', d: 'Ganado, empatado y perdido son siempre verde, gris y rojo, sea cual sea el color del club.' },
    ],
  },
  {
    grupo: 'Agenda (nuevo)',
    color: '#22d3ee',
    items: [
      { t: 'Tu agenda personal', d: 'Además de partidos, entrenamientos, aptos, cuotas y cumpleaños: tus reuniones, tareas y recordatorios, con fecha, hora, lugar y observaciones.' },
      { t: 'Avisos', d: 'Elegís cuándo te avisa (a la hora, 10 o 30 minutos antes, una hora o un día). Llega a la campanita y al celular, aunque la app esté cerrada.' },
      { t: 'Con el staff', d: 'Es privada, pero podés invitar a otros del staff o compartirla con el cuerpo técnico. También se repite cada semana o cada mes.' },
      { t: 'Mis pendientes', d: 'Anotás una tarea en un segundo y la tildás cuando está hecha. Las vencidas se marcan en rojo.' },
    ],
  },
  {
    grupo: 'Competición',
    color: '#fbbf24',
    items: [
      { t: 'Mis torneos', d: 'Resumen con puntos, forma y gráficos; tabla con escudos; fixture por fecha con el marcador a la vista; reporte, comparar, mi equipo y la llave de la copa.' },
      { t: 'Otras competencias', d: 'La liga AFA con el diseño nuevo: tabla, fixture, playoff, goleadores y reportes.' },
      { t: 'Partido', d: 'Nuevo partido, Continuar partido, Citación y Rivales también estrenan diseño. En Rivales, "Sin sistema identificado" cuando todavía no se sabe cómo juega.' },
    ],
  },
  {
    grupo: 'Planificación',
    color: '#a855f7',
    items: [
      { t: 'Microciclo', d: 'Resumen de la semana con la carga de cada día, sesiones más claras y un editor de sesión nuevo.' },
      { t: 'Creador físico', d: 'Plantillas de cancha (15-15, 30-30, RSA, COD) con volumen y duración calculados, y los ejercicios que ya usaste se autocompletan.' },
      { t: 'Rutinas en la sesión', d: 'Desde el bloque físico de una sesión cargás una rutina guardada, o guardás ese bloque como rutina para reusarlo.' },
      { t: 'Creador táctico', d: 'El editor toma el diseño nuevo, con textos más grandes y fáciles de leer.' },
    ],
  },
  {
    grupo: 'También desde la última versión',
    color: '#94a3b8',
    items: [
      { t: 'Reportes de cierre de año', d: 'De jugador, categoría, club, torneo y jugador contra jugador, en PDF.' },
      { t: 'Pruebas de jugadores', d: 'Candidatos, evaluación por puesto (con rúbrica de arquero) y cierre de la prueba.' },
      { t: 'Configurador del club', d: 'Ramas, ligas y categorías: todas las listas de la app las siguen.' },
      { t: 'Anotador y Libro táctico', d: 'Notas rápidas vinculadas a lo que estás mirando, y el playbook del club en PDF.' },
    ],
  },
];

const UMBRAL_AMARILLAS = 5;                                   // 5,10,15... => 1 fecha
const WELL = { suenoRojo: 2, fatigaRoja: 4, estresRojo: 4, dolorRojo: 4 };

/* Índice de readiness 1-5 (alto = mejor). Defaults 3 si falta el dato. */
const readinessDe = (w) => {
  const s = Number(w.sueno ?? 3), e = Number(w.estres ?? 3), f = Number(w.fatiga ?? 3), d = Number(w.dolor_muscular ?? 3);
  return (s + (6 - e) + (6 - f) + (6 - d)) / 4;
};
const enRojoWell = (w) =>
  Number(w.fatiga ?? 3) >= WELL.fatigaRoja ||
  Number(w.dolor_muscular ?? 3) >= WELL.dolorRojo ||
  Number(w.estres ?? 3) >= WELL.estresRojo ||
  Number(w.sueno ?? 3) <= WELL.suenoRojo;

/* ============================================================================
   MÓDULOS (rol-gateado) + DEFAULTS curados + ACCESOS
============================================================================ */
const SPAN_DEF = Object.fromEntries(MODULOS.map((m) => [m.id, m.span || 1]));

const LINKS = [
  { titulo: 'Nuevo Partido', icon: 'nuevoPartido',  ruta: '/nuevo-partido',    color: '#10b981', roles: ['superuser', 'manager', 'ct'] },
  { titulo: 'Microciclo',    icon: 'microciclo', ruta: '/microciclo',       color: '#8b5cf6', roles: ['superuser', 'manager', 'ct'] },
  { titulo: 'Wellness',      icon: 'wellness', ruta: '/wellness',         color: '#14b8a6', roles: ['superuser', 'manager', 'ct'] },
  { titulo: 'Scouting',      icon: 'rivales', ruta: '/scouting-rivales', color: '#64748b', roles: ['superuser', 'manager', 'ct'] },
  { titulo: 'Disciplina',    icon: 'tarjetas', ruta: '/disciplina',       color: '#facc15', roles: ['superuser', 'manager', 'ct'] },
  { titulo: 'Plantel',       icon: 'plantel', ruta: '/plantel',          color: '#0ea5e9', roles: ['superuser', 'manager', 'ct', 'admin'] },
  { titulo: 'Transferencias', icon: 'transferencias', ruta: '/transferencias', color: '#f43f5e', roles: ['superuser', 'manager', 'admin', 'ct'] },
  { titulo: 'Tesorería',     icon: 'tesoreria', ruta: '/tesoreria',        color: '#eab308', roles: ['superuser', 'manager', 'admin', 'tesorero'] },
  { titulo: 'Torneos',       icon: 'torneos', ruta: '/torneos',          color: '#fbbf24', roles: ['superuser', 'manager', 'admin'] },
  { titulo: 'Sponsors',      icon: 'sponsors', ruta: '/sponsors',         color: '#0284c7', roles: ['superuser', 'manager', 'admin', 'tesorero'] },
  { titulo: 'Usuarios',      icon: 'gestionMaster', ruta: '/usuarios',         color: '#c084fc', roles: ['superuser'] },
];

/* ============================================================================
   LA TARJETA
   Vive acá, a nivel de módulo, y no adentro del componente: una función
   declarada adentro es una función NUEVA en cada render, y React la trata
   como otro tipo de componente. Resultado: las doce tarjetas se desmontaban y
   se volvían a montar ante cualquier cambio de estado.
============================================================================ */
const Card = ({ children, id, accent, index, scroll, ctx }) => {
  const { esMovil, tamanos, modoEdicion, cambiarTamano, mover, columnas, moderna } = ctx;
  /* El ancho pedido se recorta a las columnas que hay. Si no, una tarjeta que
     pide 3 fuerza tres columnas aunque no entren, y la última queda de 100px. */
  const span = esMovil ? 1 : Math.min(columnas, tamanos[id] || SPAN_DEF[id] || 1);
  return (
    <div className={moderna ? 'bento-card m-bloque' : 'bento-card'} style={{
      gridColumn: esMovil ? '1 / -1' : `span ${span}`, position: 'relative',
      background: 'var(--panel)', border: '1px solid var(--border)', borderTop: accent ? `2px solid ${accent}` : '1px solid var(--border)',
      borderRadius: 12, padding: 16, overflow: scroll ? 'auto' : 'hidden', maxHeight: scroll ? 320 : 'none', display: 'flex', flexDirection: 'column',
    }}>
      {modoEdicion && (
        <div style={{ position: 'absolute', top: 6, right: 6, display: 'flex', gap: 4, zIndex: 5, flexWrap: 'wrap', justifyContent: 'flex-end' }}>
          {Array.from({ length: Math.max(1, columnas) }, (_, k) => k + 1).map((n) => (
            <button key={n} onClick={() => cambiarTamano(id, n)} style={sizeBtn(span === n)} title={`${n} columna${n > 1 ? 's' : ''}`}>{n}</button>
          ))}
          <button aria-label="Subir" onClick={() => mover(index, 'up')} style={editBtn}><Icono nombre="contraer" size="1em" /></button>
          <button aria-label="Bajar" onClick={() => mover(index, 'down')} style={editBtn}><Icono nombre="expandir" size="1em" /></button>
        </div>
      )}
      {children}
    </div>
  );
};

/* ============================================================================
   HELPERS
============================================================================ */
function hexToRgb(hex) {
  const r = /^#?([a-f\d]{2})([a-f\d]{2})([a-f\d]{2})$/i.exec(hex || '');
  return r ? `${parseInt(r[1], 16)}, ${parseInt(r[2], 16)}, ${parseInt(r[3], 16)}` : '255,255,255';
}
function parseFecha(str) {
  if (!str) return null;
  try {
    const c = String(str).trim().split('T')[0];
    let p = c.split('-'); if (p.length < 3) p = c.split('/');
    if (p.length < 3) return null;
    if (p[0].length === 4) return new Date(+p[0], +p[1] - 1, +p[2]);
    if (p[2].length === 4) return new Date(+p[2], +p[1] - 1, +p[0]);
    return null;
  } catch { return null; }
}
const resultadoDe = (p) => {
  const gf = parseInt(p.goles_propios) || 0, gc = parseInt(p.goles_rival) || 0;
  return gf > gc ? 'V' : gf === gc ? 'E' : 'D';
};
const plantillaIds = (p) => {
  try {
    const pl = typeof p?.plantilla === 'string' ? JSON.parse(p.plantilla) : p?.plantilla;
    return Array.isArray(pl) ? pl.map((x) => x.id_jugador).filter((v) => v != null) : [];
  } catch { return []; }
};

/* Jerarquía de categorías: vive en utils/categorias.js, compartida con Scouting. */
const categoriaInicial = (cats) => categoriaMasAlta(cats);

/* Corre el engine UNA vez sobre el último partido => xG + ranking (port de Resumen). */
function analizarUltimo(eventos, jugadores) {
  const vacio = { xgPropio: 0, xgRival: 0, ranking: [] };
  if (!eventos || eventos.length === 0) return vacio;
  let datos;
  try { datos = analizarPartido(eventos, 'Propio', false); } catch { return vacio; }

  const S = {};
  jugadores.forEach((j) => {
    let xgChain = 0, xgBuildup = 0;
    try { ({ xgChain, xgBuildup } = calcularCadenasValor(datos.posesiones, j.id)); } catch { /* dato opcional: si falla, se sigue sin él */ }
    S[j.id] = {
      id: j.id, nombre: j.apellido || j.nombre, apellido: j.apellido, dorsal: j.dorsal, posicion: j.posicion,
      eventos: [], remates: 0, goles: 0, asistencias: 0, perdidas: 0, rec: 0, faltas: 0,
      duelosDefGan: 0, duelosDefTot: 0, duelosOfeGan: 0, duelosOfeTot: 0, pasesIncompletos: 0,
      ocasionesFalladas: 0, xgChain, xgBuildup, golesRecibidos: 0, atajadas: 0, amarillas: 0, rojas: 0,
    };
  });
  const arqs = jugadores.filter((j) => j.posicion?.toLowerCase().includes('arquero')).map((j) => j.id);

  eventos.forEach((ev) => {
    if (ev.equipo === 'Propio' && ev.id_jugador && S[ev.id_jugador]) {
      const s = S[ev.id_jugador];
      s.eventos.push(ev);
      if (ev.accion === 'Remate - Gol' || ev.accion === 'Gol') s.goles++;
      if (ev.accion?.includes('Remate')) s.remates++;
      if (ev.accion === 'Pérdida') s.perdidas++;
      if (ev.accion === 'Recuperación') s.rec++;
      if (ev.accion?.toLowerCase().includes('pase incompleto')) s.pasesIncompletos++;
      if (ev.accion?.toLowerCase().includes('ocasión fallada')) s.ocasionesFalladas++;
      if (ev.accion === 'Falta cometida' || ev.accion === 'Falta cometida (Ventaja)' || ev.accion === 'Penal en contra') s.faltas++;
      if (ev.accion?.toLowerCase().includes('amarilla')) s.amarillas++;
      if (ev.accion?.toLowerCase().includes('roja')) s.rojas++;
      if (ev.accion === 'Duelo DEF Ganado') { s.duelosDefGan++; s.duelosDefTot++; }
      if (ev.accion === 'Duelo DEF Perdido') s.duelosDefTot++;
      if (ev.accion === 'Duelo OFE Ganado') { s.duelosOfeGan++; s.duelosOfeTot++; }
      if (ev.accion === 'Duelo OFE Perdido') s.duelosOfeTot++;
      if (ev.accion?.toLowerCase().includes('atajada')) s.atajadas++;
    }
    if (ev.equipo === 'Propio' && ev.id_asistencia && S[ev.id_asistencia]) {
      if (ev.accion === 'Remate - Gol' || ev.accion === 'Gol') S[ev.id_asistencia].asistencias++;
    }
    if (ev.equipo === 'Rival' && arqs.length === 1 && S[arqs[0]]) {
      if (ev.accion === 'Remate - Gol' || ev.accion === 'Gol') S[arqs[0]].golesRecibidos++;
      if (ev.accion === 'Remate - Atajado') S[arqs[0]].atajadas++;
    }
  });

  const ratings = prepararRatingsPartido(eventos, { plusMinus: datos.plusMinusJugador });
  const ranking = Object.values(S)
    .filter((j) => j.eventos.length > 0)
    .map((j) => {
      const mins = datos.minutosJugados ? (datos.minutosJugados[j.id] || 0) : 0;
      let impacto = '-';
      let participacion = 0;
      try { ({ rating: impacto, participacion } = ratings.detalle(j)); } catch { /* dato opcional: si falla, se sigue sin él */ }
      return { ...j, impacto, participacion, minutos: mins };
    })
    .filter((j) => j.impacto !== '-' && !Number.isNaN(Number(j.impacto)))
    .sort((a, b) => Number(b.impacto) - Number(a.impacto)
      || ((b.goles + b.asistencias) - (a.goles + a.asistencias)) || (b.goles - a.goles));

  // La figura va primera aunque tenga una décima menos (ver elegirMVP).
  const figura = elegirMVP(ranking.map((j) => ({ ...j, rating: Number(j.impacto) })),
    { golesFavor: ratings.golesFavor, golesContra: ratings.golesContra });
  if (figura) {
    const i = ranking.findIndex((j) => j.id === figura.id);
    if (i > 0) ranking.unshift(ranking.splice(i, 1)[0]);
  }

  return { xgPropio: datos.xgPropio || 0, xgRival: datos.xgRival || 0, ranking };
}

/* ============================================================================
   COMPONENTE
============================================================================ */
export default function Inicio() {
  const navigate = useNavigate();
  const { perfil } = useAuth();

  /* El modo kiosco ya no pasa por acá: App.jsx manda cualquier ruta del staff
     al menú del jugador (/kiosco). */


  /* ---- ESTADO BASE ---- */
  const esMovil = useEsMovil();
  const moderna = useInterfazModerna(String(perfil?.rol || '').toLowerCase() === 'superuser');

  const rol = (perfil?.rol || 'jugador').toLowerCase();
  const esSuperUser = rol === 'superuser';
  const esAdmin = rol === 'admin';
  const esManager = rol === 'manager';
  const esCT = rol === 'ct';
  /* Quién ve la caja del club. Decide el módulo y también si se pide o no. */
  const verPlata = ['superuser', 'manager', 'admin', 'tesorero'].includes(rol);

  const misCategorias = useMemo(() => perfil?.categorias_asignadas || [], [perfil?.categorias_asignadas]);
  const [rama] = useRama();   // Masculino / Femenino elegida (o '' = todas)

  const [clubMaster, setClubMaster] = useState(localStorage.getItem('club_id') || '');
  const clubActivo = esSuperUser ? clubMaster : (perfil?.club_id || '');

  const [nombreClub, setNombreClub] = useState('CARGANDO...');
  const [escudoClub, setEscudoClub] = useState(localStorage.getItem('escudo_url') || '');
  const [listaClubes, setListaClubes] = useState([]);

  // La categoría es global (la misma que el selector del encabezado): ver useCategoriaElegida.
  const [categoriaActiva, setCategoriaActiva] = useCategoriaElegida();
  const [categoriasDisponibles, setCategoriasDisponibles] = useState([]);

  /* ---- POPUP DE NOVEDADES DE VERSIÓN ---- */
  const [mostrarNovedadesVersion, setMostrarNovedadesVersion] = useState(false);
  useEffect(() => {
    try {
      if (localStorage.getItem(LS_VERSION_VISTA) !== VERSION_ACTUAL) setMostrarNovedadesVersion(true);
    } catch { /* modo privado / storage bloqueado: no molestamos */ }
  }, []);

  const aceptarNovedadesVersion = () => {
    try { localStorage.setItem(LS_VERSION_VISTA, VERSION_ACTUAL); } catch { /* ignorado */ }
    setMostrarNovedadesVersion(false);
  };

  const [cargando, setCargando] = useState(true);
  const [modoEdicion, setModoEdicion] = useState(false);
  const [mostrarQR, setMostrarQR] = useState(false);

  // CT: forzado a la categoría de mayor jerarquía entre sus asignadas (Primera antes que Tercera, etc.)
  // El CT no tiene opción "Todas" en el selector, así que siempre cae en una categoría concreta.
  useEffect(() => {
    if (misCategorias.length > 0 && (!categoriaActiva || categoriaActiva === 'Todas' || !misCategorias.includes(categoriaActiva))) {
      const top = categoriaInicial(misCategorias);
      if (top && top !== categoriaActiva) { setCategoriaActiva(top); localStorage.setItem('dash_categoria', top); }
    }
  }, [esCT, misCategorias, categoriaActiva]);

  // Resto de roles: NO arrancar en "Todas", pero respetarla si el usuario la elige a propósito.
  // Solo resolvemos a la categoría de mayor jerarquía cuando no hay una selección válida todavía
  // ('' = sin resolver, o una categoría que ya no existe). "Todas" cuenta como válida y se respeta.
  useEffect(() => {
    if (misCategorias.length > 0 || categoriasDisponibles.length === 0) return;
    const valida = categoriaActiva === 'Todas' || categoriasDisponibles.includes(categoriaActiva);
    if (!valida) {
      const top = categoriaInicial(categoriasDisponibles);
      if (top) { setCategoriaActiva(top); localStorage.setItem('dash_categoria', top); }
    }
  }, [categoriasDisponibles, categoriaActiva, misCategorias.length]);

  /* ---- DATOS ---- */
  const [novedades, setNovedades] = useState([]);
  const [proximo, setProximo] = useState(null);
  const [escudoRival, setEscudoRival] = useState(null);
  const [ultimo, setUltimo] = useState(null);
  const [anual, setAnual] = useState({ v: 0, e: 0, d: 0, gf: 0, gc: 0 });
  const [forma, setForma] = useState([]);
  const [ultAnalisis, setUltAnalisis] = useState({ xgPropio: 0, xgRival: 0, ranking: [] });
  const [triage, setTriage] = useState([]);
  const [pulso, setPulso] = useState({ score: null, registros: 0, enRojo: 0 });
  const [prep, setPrep] = useState(null);
  const [plantelHoy, setPlantelHoy] = useState(null);
  const [torneo, setTorneo] = useState(null);
  const [semana, setSemana] = useState([]);
  const [jugadoresBD, setJugadoresBD] = useState([]);
  const [plata, setPlata] = useState(null);
  const [tutoresBD, setTutoresBD] = useState([]);
  const [wellnessVentana, setWellnessVentana] = useState([]);

  const [datosWellness, setDatosWellness] = useState([]);

  /* ---- WIDGETS (editable, default fuerte) ---- */
  /* El tablero (qué bloques, en qué orden y de qué tamaño, y la franja de
     hoy) vive en ui/tablero.js: lo comparte con el panel Personalizar.
     Sigue guardado en este dispositivo con las mismas claves de siempre; si
     el usuario no acomodó nada, se ve el que el manager definió para su rol
     en el club y, si tampoco hay, el de la app. */
  const tablero = useTablero({ perfilId: perfil?.id, rol, clubId: clubActivo });
  /* Los bloques que sólo existen en la interfaz moderna no se ofrecen en la de siempre. */
  const widgetsPermitidos = moderna ? tablero.permitidos : tablero.permitidos.filter((m) => !m.soloModerna);
  const layout = moderna ? tablero.orden : tablero.orden.filter((id) => widgetsPermitidos.some((m) => m.id === id));
  const { tamanos, mover, cambiarTamano, cambiarFranja } = tablero;
  const franjaVisible = tablero.franja;
  const toggleWidget = tablero.alternar;

  /* Cuántas veces se entró a cada acceso rápido desde acá. */
  const [usoAccesos, setUsoAccesos] = useState(() => leerUso());
  const [verTodosAccesos, setVerTodosAccesos] = useState(false);

  /* Cuántas columnas entran DE VERDAD en el espacio del tablero. Se mide el
     contenedor y no la ventana, porque entre las dos está la barra lateral
     —que además se pliega— y `window.innerWidth` miente. */
  const [anchoGrilla, refGrilla] = useAncho();
  const columnas = esMovil ? 1 : columnasQueEntran(anchoGrilla);

  /* ---- Lista de clubes (superuser) ---- */
  useEffect(() => {
    if (!esSuperUser) return;
    (async () => {
      let { data, error } = await supabase.from('clubes').select('id, nombre, escudo_url').order('nombre');
      if (error) data = (await supabase.from('clubes').select('id, nombre').order('nombre')).data;
      if (data) setListaClubes(data);
    })();
  }, [esSuperUser]);

  /* ---- Carga principal ---- */
  useEffect(() => {
    async function cargar() {
      try {
        setCargando(true);
        const club = clubActivo;
        const miJug = perfil?.jugador_id;
        if (!club) {
          if (esSuperUser) { setNombreClub('VISIÓN GLOBAL'); setEscudoClub(''); }
          setCategoriasDisponibles([]);
          setCargando(false);
          return;
        }

        // Club / escudo
        let clubNombre = localStorage.getItem('mi_club') || '';
        if (club) {
          const { data: c } = await supabase.from('clubes').select('nombre, escudo_url').eq('id', club).maybeSingle();
          if (c) { setNombreClub(c.nombre); setEscudoClub(c.escudo_url); clubNombre = c.nombre || clubNombre; }
        } else if (esSuperUser) { setNombreClub('VISTA GLOBAL MASTER'); setEscudoClub(''); }

        // Categorías disponibles (siempre del club elegido)
        let catsClub = [];
        if (club) {
          const cfgClub = vistaPorRama(await leerConfigClub(club), rama);
          if (misCategorias.length > 0) catsClub = segunClub(misCategorias, cfgClub, { soloLasDeDatos: true });
          else {
            const { data: cats } = await supabase.from('partidos').select('categoria').eq('club_id', club);
            // Con el configurador del club: sus categorías activas, en su orden (más las que tengan partidos sin configurar).
            catsClub = segunClub(cats ? [...new Set(cats.map((x) => x.categoria).filter(Boolean))] : [], cfgClub);
          }
          setCategoriasDisponibles(catsClub);
        } else setCategoriasDisponibles([]);
        // Solo filtramos por categoría si esa categoría existe para ESTE club (club sin categorías => no filtra)
        const catEq = !!club && categoriaActiva !== 'Todas' && !!categoriaActiva && catsClub.includes(categoriaActiva);
        // "Todas" con una rama elegida: todas las categorías de esa rama, no las de la otra.
        const catsRama = !catEq && !!club && !!rama && catsClub.length > 0 ? catsClub : null;

        // Novedades
        if (club && rol !== 'jugador') {
          const { data: nov } = await supabase.from('novedades').select('*, perfiles(nombre_completo, rol)')
            .eq('club_id', club).in('publico_objetivo', ['CT', 'Ambos']).or(filtroNoVencidas()).order('fecha_creacion', { ascending: false }).limit(4);
          if (nov) setNovedades(catEq ? nov.filter((n) => (n.categorias || []).includes(categoriaActiva)) : nov);
        }

        /* ===== JUGADOR ===== */
        if (rol === 'jugador') {
          if (miJug) {
            const { data: w } = await supabase.from('wellness').select('*').eq('jugador_id', miJug).order('fecha', { ascending: false }).limit(7);
            if (w) setDatosWellness(w);
          }
          setCargando(false);
          return;
        }

        /* ===== STAFF ===== */
        const hoyStr = new Date().toISOString().split('T')[0];
        // Ventana del ACWR: 28 dias hacia atras, contando hoy.
        const desdeCarga = new Date(Date.now() - (DIAS_CRONICA - 1) * 86400000).toISOString().split('T')[0];
        // Ventana del bloque "lo que viene": hoy y los seis dias siguientes.
        const hastaSemana = sumarDias(hoyStr, 6);
        // El mes en curso, para la caja.
        const mesDesde = `${hoyStr.slice(0, 7)}-01`;
        const mesHasta = sumarDias(`${sumarDias(`${hoyStr.slice(0, 7)}-01`, 32).slice(0, 7)}-01`, -1);
        const anio = new Date().getFullYear().toString();

        /* Torneos guarda con mi club_id los cruces del fixture entre OTROS
           equipos (condicion 'Neutral'): son cientos, muchos sin fecha. Con
           orden descendente los sin fecha iban primero y llenaban el límite,
           así que después de descartarlos no quedaba ningún partido propio
           (sin forma, sin último resultado). Se filtran ya en la consulta
           —lo propio es lo no neutral, o el neutral jugado por mi equipo— y
           los sin fecha van al final. El filtro esMio de abajo queda igual. */
        const comillas = (t) => `"${String(t).replace(/["\\]/g, (c) => `\\${c}`)}"`;
        const nombresPropios = [...new Set([clubNombre, localStorage.getItem('mi_club') || ''].map((n) => String(n || '').trim()).filter(Boolean))];
        const soloPropios = ['condicion.is.null', 'condicion.neq.Neutral', ...nombresPropios.flatMap((n) => [`nombre_propio.ilike.${comillas(n)}`, `rival.ilike.${comillas(n)}`])].join(',');
        let qUlt = supabase.from('partidos').select('*').in('estado', ['Finalizado', 'Jugado']).or(soloPropios).order('fecha', { ascending: false, nullsFirst: false }).limit(40);
        let qPro = supabase.from('partidos').select('*').eq('estado', 'Pendiente').gte('fecha', hoyStr).or(soloPropios).order('fecha', { ascending: true }).limit(15);
        let qAnual = supabase.from('partidos').select('id, categoria, goles_propios, goles_rival, fecha, nombre_propio, rival, condicion').gte('fecha', `${anio}-01-01`).in('estado', ['Finalizado', 'Jugado']);
        let qJug = supabase.from('jugadores').select('id, nombre, apellido, dorsal, posicion, categoria, fechanac, vencimiento_apto');
        let qMapPar = supabase.from('partidos').select('id, categoria, fecha');
        if (club) { qUlt = qUlt.eq('club_id', club); qPro = qPro.eq('club_id', club); qAnual = qAnual.eq('club_id', club); qJug = qJug.eq('club_id', club); qMapPar = qMapPar.eq('club_id', club); }
        if (catEq) { qUlt = qUlt.eq('categoria', categoriaActiva); qPro = qPro.eq('categoria', categoriaActiva); qAnual = qAnual.eq('categoria', categoriaActiva); qJug = qJug.eq('categoria', categoriaActiva); }
        else if (catsRama) { qUlt = qUlt.in('categoria', catsRama); qPro = qPro.in('categoria', catsRama); qAnual = qAnual.in('categoria', catsRama); qJug = qJug.in('categoria', catsRama); }

        const [rUlt, rPro, rAnual, rJug, rMapPar] = await Promise.all([qUlt, qPro, qAnual, qJug, qMapPar]);
        // Solo MIS partidos: descarto los cruces del fixture entre otros equipos
        // (mismo club_id, pero condicion 'Neutral' y nombre_propio = otro equipo).
        const _norm = (s) => String(s || '').trim().toLowerCase();
        const _nombresMios = new Set([_norm(clubNombre), _norm(localStorage.getItem('mi_club') || '')].filter(Boolean));
        // Cruce AJENO = SOLO los partidos entre otros equipos que Torneos inserta con mi club_id:
        // SIEMPRE condicion 'Neutral' y nombre_propio = otro equipo. Un partido Local/Visitante
        // (o sin condicion) es MÍO y se conserva siempre, sin importar el nombre_propio.
        const esCruceAjeno = (p) => p.condicion === 'Neutral' && _nombresMios.size > 0 && p.nombre_propio
          && !_nombresMios.has(_norm(p.nombre_propio)) && !_nombresMios.has(_norm(p.rival));
        const esMio = (p) => !esCruceAjeno(p);
        const partidosJug = (rUlt.data || []).filter(esMio).sort((a, b) => (parseFecha(b.fecha) || 0) - (parseFecha(a.fecha) || 0));
        const jugadores = rJug.data || [];
        const proximoP = (rPro.data || []).filter(esMio)[0] || null;
        setUltimo(partidosJug[0] || null);
        setProximo(proximoP);
        /* El escudo del rival: el que trae el partido o, si no, el de su ficha en Rivales. */
        setEscudoRival(proximoP?.escudo_rival || null);
        if (proximoP && !proximoP.escudo_rival && proximoP.rival_id) {
          supabase.from('rivales').select('escudo').eq('id', proximoP.rival_id).maybeSingle()
            .then(({ data }) => { if (data?.escudo) setEscudoRival(data.escudo); });
        }

        // Balance anual + forma
        let v = 0, e = 0, d = 0, gf = 0, gc = 0;
        (rAnual.data || []).filter(esMio).forEach((p) => { const a = parseInt(p.goles_propios) || 0, b = parseInt(p.goles_rival) || 0; if (a > b) v++; else if (a === b) e++; else d++; gf += a; gc += b; });
        setAnual({ v, e, d, gf, gc });
        setForma(partidosJug.slice(0, 5).reverse().map((p) => ({ id: p.id, res: resultadoDe(p), rival: p.rival, gf: parseInt(p.goles_propios) || 0, gc: parseInt(p.goles_rival) || 0 })));

        /* Las cuatro lecturas que siguen no dependen entre si, asi que van
           juntas en un solo Promise.all: antes eran cuatro viajes en serie
           antes de que el dashboard pudiera pintarse.

           Las dos de `eventos` van por fetchPaginado porque PostgREST corta
           en 1000 filas SIN avisar (200 OK con data recortada). La de tarjetas
           acumula historico completo, asi que es la que revienta primero: al
           pasar el techo dejarian de contarse amarillas y habria suspendidos
           que no salen en el triage, en silencio.

           .range() es un OFFSET, asi que el .order() tiene que ser determinista:
           por eso `id` como criterio de desempate. */
        const idUltimo = partidosJug[0] ? partidosJug[0].id : null;
        // El torneo que se está jugando: el del próximo partido o, si no hay, el del último con torneo.
        const torneoEnJuego = proximoP?.torneo_id || partidosJug.find((p) => p.torneo_id)?.torneo_id || null;

        const [evsUltimo, tarjetas, sanciones, wellVentana, sesionesSem, deudasSem, lesionesSem, tutores, caja, lesAbiertas, torneoP] = await Promise.all([
          idUltimo
            ? fetchPaginado(() => supabase.from('eventos').select('*')
                .eq('id_partido', idUltimo)
                .order('minuto', { ascending: true })
                .order('id', { ascending: true }))
            : Promise.resolve([]),

          club
            ? fetchPaginado(() => supabase.from('eventos')
                .select('id_jugador, accion, id_partido')
                .eq('club_id', club).eq('equipo', 'Propio')
                .in('accion', ['Tarjeta Amarilla', 'Tarjeta Roja'])
                .order('id', { ascending: true }))
            : Promise.resolve([]),

          club
            ? supabase.from('disciplina_sanciones').select('*').eq('club_id', club)
                .then((r) => r.data || [])
            : Promise.resolve([]),

          /* Antes se pedia solo el dia de hoy. El ACWR necesita mirar 28 dias
             hacia atras, asi que se pide la ventana entera de una: son las
             mismas columnas, el mismo viaje, y el "en rojo hoy" sale filtrando
             por fecha en memoria. Va por fetchPaginado porque 28 dias x plantel
             puede pasar las 1000 filas que PostgREST recorta sin avisar. */
          /* fetchPaginado tira excepcion si la consulta falla, y esta vive
             dentro del Promise.all que arma todo el tablero: una sola columna
             mal escrita dejaria el tablon entero en blanco. Se atrapa aca, el
             pulso y el ACWR quedan vacios y lo demas se pinta igual. */
          club
            ? fetchPaginado(() => supabase.from('wellness')
                .select('jugador_id, fecha, sueno, estres, fatiga, dolor_muscular, rpe, minutos_actividad')
                .eq('club_id', club)
                .gte('fecha', desdeCarga)
                .order('fecha', { ascending: true })
                .order('jugador_id', { ascending: true }))
                .catch((e) => { console.error('Tablon: fallo la lectura de wellness:', e); return []; })
            : Promise.resolve([]),

          /* Las tres que siguen son para el bloque de los proximos 7 dias.
             Van en la misma tanda: es una ventana de una semana, son pocas
             filas, y sumarlas aca no cuesta un viaje mas. */
          club
            ? supabase.from('sesiones')
                .select('id, fecha, tipo_sesion, objetivo, categoria_equipo, nivel_carga, tareas_ids')
                .eq('club_id', club).gte('fecha', hoyStr).lte('fecha', hastaSemana)
                .then((r) => r.data || [])
            : Promise.resolve([]),

          club
            ? supabase.from('tesoreria_deudas')
                .select('id, jugador_id, concepto, monto_original, monto_pagado, fecha_vencimiento')
                .eq('club_id', club).gte('fecha_vencimiento', hoyStr).lte('fecha_vencimiento', hastaSemana)
                .then((r) => r.data || [])
            : Promise.resolve([]),

          club
            ? supabase.from('lesiones')
                .select('id, jugador_id, fecha_alta_estimada, fecha_alta_real, estado, zona, tipo, gravedad')
                .eq('club_id', club).gte('fecha_alta_estimada', hoyStr).lte('fecha_alta_estimada', hastaSemana)
                .then((r) => r.data || [])
            : Promise.resolve([]),

          /* Tutores, para el aviso de menores sin contacto cargado. Si la
             migracion todavia no corrio, PostgREST devuelve error y no
             excepcion, asi que `r.data || []` deja el aviso en cero y el
             resto del tablon sigue funcionando. */
          club
            ? supabase.from('tutores')
                .select('id, jugador_id, telefono, principal, puede_retirar')
                .eq('club_id', club)
                .then((r) => r.data || [])
            : Promise.resolve([]),

          /* LA PLATA DEL MES. Cuatro lecturas chicas, acotadas al mes en
             curso salvo las deudas, que son el pendiente acumulado y no
             tienen mes. Sólo se piden si el rol puede ver el módulo: no tiene
             sentido bajarle la caja del club a un entrenador. */
          club && verPlata
            ? Promise.all([
                // select('*') para ver anulado_at si existe: los cobros anulados no suman.
                supabase.from('tesoreria_pagos').select('*')
                  .eq('club_id', club).gte('fecha_pago', mesDesde).lte('fecha_pago', mesHasta).then((r) => (r.data || []).filter((p) => !p.anulado_at)),
                supabase.from('sponsors_pagos').select('monto, fecha_pago')
                  .eq('club_id', club).gte('fecha_pago', mesDesde).lte('fecha_pago', mesHasta).then((r) => r.data || []),
                supabase.from('tesoreria_ingresos_extra').select('monto, fecha')
                  .eq('club_id', club).gte('fecha', mesDesde).lte('fecha', mesHasta).then((r) => r.data || []),
                supabase.from('tesoreria_egresos').select('monto, fecha')
                  .eq('club_id', club).gte('fecha', mesDesde).lte('fecha', mesHasta).then((r) => r.data || []),
                supabase.from('tesoreria_deudas').select('jugador_id, monto_original, monto_pagado, fecha_vencimiento')
                  .eq('club_id', club).then((r) => r.data || []),
              ])
            : Promise.resolve(null),

          /* Interfaz moderna: las lesiones abiertas (Estado del plantel) y
             todos los partidos del torneo en juego, cruces entre terceros
             incluidos, para la tabla (el bloque Torneo). */
          club && moderna
            ? supabase.from('lesiones').select('*').eq('club_id', club).neq('estado', 'alta').then((r) => r.data || [])
            : Promise.resolve([]),
          club && moderna && torneoEnJuego
            ? Promise.all([
                fetchPaginado(() => supabase.from('partidos').select('*').eq('club_id', club).eq('torneo_id', torneoEnJuego).order('id', { ascending: true })),
                supabase.from('torneos').select('id, nombre').eq('id', torneoEnJuego).maybeSingle().then((r) => r.data || null),
              ])
            : Promise.resolve(null),
        ]);

        // Engine sobre el último partido (xG + figuras)
        if (partidosJug[0]) {
          setUltAnalisis(analizarUltimo(evsUltimo, jugadores));
        } else setUltAnalisis({ xgPropio: 0, xgRival: 0, ranking: [] });

      if (club) {
      /* ===== DISCIPLINA (misma lógica que pantalla Disciplina) ===== */
        const catDePartido = {}; (rMapPar.data || []).forEach((p) => { catDePartido[p.id] = p.categoria || 'Sin categoría'; });
        // Las amarillas resetean por temporada (año calendario en curso), igual que el balance anual.
        const partidosTemporada = new Set((rMapPar.data || []).filter((p) => { const f = parseFecha(p.fecha); return f && f.getFullYear() === Number(anio); }).map((p) => p.id));
        const nombreJug = (id) => { const j = jugadores.find((x) => String(x.id) === String(id)); return j ? (j.apellido || j.nombre) : 'Jugador'; };
        const jugIdsCat = new Set(jugadores.map((j) => j.id));

        // Amarillas por jugador + categoría (la acumulación corre por categoría)
        const amarillasCat = {}; // key `${jid}|${cat}` => n
        (tarjetas || []).forEach((t) => {
          if (!t.id_jugador || t.accion !== 'Tarjeta Amarilla') return;
          if (!partidosTemporada.has(t.id_partido)) return; // solo amarillas de la temporada en curso
          const cat = catDePartido[t.id_partido] || 'Sin categoría';
          if (catEq && cat !== categoriaActiva) return;
          if (catsRama && !catsRama.includes(cat)) return;
          const key = `${t.id_jugador}|${cat}`;
          amarillasCat[key] = (amarillasCat[key] || 0) + 1;
        });

        const sanc = sanciones;
        // Bajas de acumulación ya cumplidas (tipo='acumulacion'), por jugador + categoría
        const bajasAcum = {}; // key `${jid}|${cat}` => n
        // Fechas de roja pendientes, TRANSVERSALES (NO incluye las de acumulación)
        const fechasRoja = {};
        (sanc || []).forEach((s) => {
          if (s.tipo === 'acumulacion') {
            const key = `${s.jugador_id}|${s.categoria || 'Sin categoría'}`;
            bajasAcum[key] = (bajasAcum[key] || 0) + 1;
            return;
          }
          if ((catEq || catsRama) && !jugIdsCat.has(s.jugador_id)) return;
          const tot = (s.fechas_tribunal || 0) + (s.fechas_internas || 0);
          fechasRoja[s.jugador_id] = (fechasRoja[s.jugador_id] || 0) + Math.max(0, tot - (s.fechas_cumplidas || 0));
        });

        const alertas = [];
        const suspendidosIds = new Set();
        // Suspensión por acumulación de amarillas: ganadas − dadas de baja, POR CATEGORÍA
        Object.entries(amarillasCat).forEach(([key, n]) => {
          const [jid, cat] = key.split('|');
          const ganadas = Math.floor(n / UMBRAL_AMARILLAS);
          const cumplidas = bajasAcum[key] || 0;
          const pendientes = Math.max(0, ganadas - cumplidas);
          if (pendientes > 0) {
            suspendidosIds.add(jid);
            alertas.push({ nivel: 'danger', ico: 'tarjetaRoja', titulo: `${nombreJug(jid)}: suspendido por amarillas`, sub: `${n} amarillas en ${cat} · ${pendientes} fecha${pendientes > 1 ? 's' : ''} pendiente${pendientes > 1 ? 's' : ''}`, ruta: '/disciplina' });
          } else if (n % UMBRAL_AMARILLAS === UMBRAL_AMARILLAS - 1) {
            alertas.push({ nivel: 'warning', ico: 'tarjeta', titulo: `${nombreJug(jid)}, a una del corte`, sub: `${n} amarillas en ${cat}`, ruta: '/disciplina' });
          }
        });
        Object.entries(fechasRoja).forEach(([jid, f]) => { if (f > 0) { suspendidosIds.add(jid); alertas.push({ nivel: 'danger', ico: 'prohibido', titulo: `${nombreJug(jid)}: ${f} fecha${f > 1 ? 's' : ''} de sanción`, sub: 'Tribunal de disciplina', ruta: '/disciplina' }); } });

        /* ===== WELLNESS HOY ===== */
        const wVentana = wellVentana.filter((r) => !(catEq || catsRama) || jugIdsCat.has(r.jugador_id));
        const wHoy = wVentana.filter((r) => String(r.fecha).slice(0, 10) === hoyStr);
        const enRojo = wHoy.filter(enRojoWell);
        if (enRojo.length > 0) alertas.unshift({ nivel: 'warning', ico: 'bateriaBaja', titulo: `${enRojo.length} ${enRojo.length === 1 ? 'jugador' : 'jugadores'} en rojo hoy`, sub: 'Fatiga, dolor o sueño en zona de alerta', ruta: '/wellness' });

        /* ===== CARGA: ACWR =====
           El wellness de hoy dice como se siente el jugador; el ACWR dice si la
           carga de esta semana se le fue de las manos contra lo que su cuerpo
           viene tolerando. Son cosas distintas y por eso son dos avisos.
           Solo se listan los que tienen historia suficiente (metricasDeCarga
           devuelve acwr en null si no la tienen): no se inventa un numero.
           Detalle jugador por jugador en Rendimiento. */
        const carga = cargaDelPlantel(wVentana, jugadores, hoyStr);
        const enRiesgo = carga.filter((c) => c.acwr != null && zonaDe(c.acwr).id === 'riesgo');
        const enPrecaucion = carga.filter((c) => c.acwr != null && zonaDe(c.acwr).id === 'precaucion');
        if (enRiesgo.length > 0) {
          const nombres = enRiesgo.slice(0, 3).map((c) => `${c.jugador.nombre || ''} ${c.jugador.apellido || ''}`.trim()).filter(Boolean).join(', ');
          alertas.unshift({
            nivel: 'danger',
            ico: 'evolucion',
            titulo: `${enRiesgo.length} ${enRiesgo.length === 1 ? 'jugador' : 'jugadores'} con carga en riesgo`,
            sub: `ACWR sobre 1.50${nombres ? ` · ${nombres}${enRiesgo.length > 3 ? ' y más' : ''}` : ''}`,
            ruta: '/rendimiento',
          });
        } else if (enPrecaucion.length > 0) {
          alertas.push({
            nivel: 'warning',
            ico: 'evolucion',
            titulo: `${enPrecaucion.length} ${enPrecaucion.length === 1 ? 'jugador' : 'jugadores'} con carga en precaución`,
            sub: 'ACWR entre 1.30 y 1.50 · subí la carga más despacio',
            ruta: '/rendimiento',
          });
        }
        /* ===== TUTORES: MENORES SIN CONTACTO =====
           No es un numero de rendimiento, es responsabilidad legal: si al
           chico le pasa algo en un entrenamiento y no hay a quien llamar, el
           problema es del club. Solo se avisa lo GRAVE (sin tutor, sin
           telefono, sin principal); los permisos que faltan responder se ven
           en la ficha del jugador y no merecen ocupar el triage. */
        setJugadoresBD(jugadores);
        setTutoresBD(tutores);
        setWellnessVentana(wVentana);

        /* La caja del mes: cobrado contra lo que falta cobrar. `caja` viene en
           null cuando el rol no la puede ver, y ahi el modulo no se muestra. */
        if (caja) {
          const [pagos, sponsors, extras, egresos, deudas] = caja;
          const sumar = (xs) => xs.reduce((a2, x) => a2 + (Number(x.monto) || 0), 0);
          const pendiente = deudas.reduce((a2, d) => a2 + Math.max(0, (Number(d.monto_original) || 0) - (Number(d.monto_pagado) || 0)), 0);
          const vencidas = deudas.filter((d) => {
            const saldo = (Number(d.monto_original) || 0) - (Number(d.monto_pagado) || 0);
            return saldo > 0 && d.fecha_vencimiento && String(d.fecha_vencimiento).slice(0, 10) < hoyStr;
          });
          const cobrado = sumar(pagos) + sumar(sponsors) + sumar(extras);
          const gastado = sumar(egresos);
          setPlata({
            cobrado, gastado, saldo: cobrado - gastado,
            pendiente,
            vencidas: vencidas.length,
            montoVencido: vencidas.reduce((a2, d) => a2 + Math.max(0, (Number(d.monto_original) || 0) - (Number(d.monto_pagado) || 0)), 0),
            deudores: new Set(deudas.filter((d) => (Number(d.monto_original) || 0) - (Number(d.monto_pagado) || 0) > 0).map((d) => String(d.jugador_id))).size,
          });
        } else setPlata(null);

        const tut = resumenClub(jugadores, tutores, hoyStr);
        if (tut.conGraves > 0) {
          alertas.push({
            nivel: 'warning',
            ico: 'familia',
            titulo: `${tut.conGraves} ${tut.conGraves === 1 ? 'jugador' : 'jugadores'} sin tutor a quién llamar`,
            sub: tut.sinTutor > 0 ? `${tut.sinTutor} sin ningún tutor cargado` : 'Falta el teléfono o el contacto principal',
            ruta: '/plantel',
          });
        }

        /* ===== LO QUE VIENE (7 DIAS) =====
           Mismo armado que la pantalla Agenda, para que el tablon y la agenda
           no puedan decir cosas distintas. Las consultas ya vienen recortadas
           por club y por categoria activa, asi que aca no se vuelve a filtrar. */
        setSemana(construirAgenda({
          partidos: (rPro.data || []).filter(esMio),
          sesiones: sesionesSem,
          jugadores,
          deudas: deudasSem,
          lesiones: lesionesSem,
          desde: hoyStr,
          hasta: hastaSemana,
        }));

        setTriage(ordenarAlertas(alertas));
        setPulso(wHoy.length ? { score: (wHoy.reduce((a, r) => a + readinessDe(r), 0) / wHoy.length).toFixed(1), registros: wHoy.length, enRojo: enRojo.length } : { score: null, registros: 0, enRojo: 0 });

        /* ===== PREPARACIÓN PRÓXIMO ===== */
        if (proximoP) {
          const fp = parseFecha(proximoP.fecha);
          const hoy0 = new Date(); hoy0.setHours(0, 0, 0, 0);
          const dias = fp ? Math.ceil((fp.getTime() - hoy0.getTime()) / 86400000) : null;
          const conv = plantillaIds(proximoP);
          const plantel = conv.length || jugadores.length;
          const susp = conv.length ? conv.filter((id) => suspendidosIds.has(String(id))).length : suspendidosIds.size;
          const enDuda = enRojo.length;
          setPrep({ dias, plantel, susp, enDuda, disponibles: Math.max(0, plantel - susp - enDuda) });
        } else setPrep(null);

        /* ===== ESTADO DEL PLANTEL (interfaz moderna) =====
           Cada jugador cuenta una sola vez, por lo más grave: de baja,
           readaptación, suspendido, en duda (wellness en rojo hoy). */
        if (moderna) {
          const disp = mapaDisponibilidad(lesAbiertas, jugadores);
          const baja = new Set(); const readap = new Set(); const sus = new Set(); const duda = new Set();
          jugadores.forEach((j) => {
            const k = String(j.id);
            if (disp[k]?.nivel === 'baja') baja.add(k);
            else if (disp[k]?.nivel === 'readaptacion') readap.add(k);
            else if (suspendidosIds.has(k)) sus.add(k);
            else if (enRojo.some((w) => String(w.jugador_id) === k)) duda.add(k);
          });
          setPlantelHoy({
            plantel: jugadores.length,
            disponibles: jugadores.length - baja.size - readap.size - sus.size - duda.size,
            baja: baja.size, readaptacion: readap.size, suspendidos: sus.size, duda: duda.size,
            wellnessScore: wHoy.length ? Number((wHoy.reduce((a, r) => a + readinessDe(r), 0) / wHoy.length).toFixed(1)) : null,
            wellnessCargas: wHoy.length,
            cargaRiesgo: enRiesgo.length, cargaPrecaucion: enPrecaucion.length, conCarga: carga.filter((c) => c.acwr != null).length,
          });

          /* ===== TORNEO (interfaz moderna) ===== */
          if (torneoP) {
            const [delTorneo, infoTorneo] = torneoP;
            const clave = claveDeTabla(delTorneo, clubNombre);
            const tabla = calcularTabla(delTorneo, clave);
            const mio = tabla.find((t) => t.nombre === clave);
            setTorneo(mio && tabla.length > 1 ? {
              nombre: infoTorneo?.nombre || '',
              puesto: puestoDe(tabla, clave), equipos: tabla.length,
              pts: mio.pts, pj: mio.pj, pg: mio.pg, pe: mio.pe, pp: mio.pp, gf: mio.gf, gc: mio.gc, dif: mio.difGeneral,
              ultimos: mio.rachaGeneral.slice(-5),
              lider: tabla[0].nombre === clave ? null : { pts: tabla[0].pts, nombre: tabla[0].nombre },
            } : null);
          } else setTorneo(null);
        }
      } else { setTriage([]); setPulso({ score: null, registros: 0, enRojo: 0 }); setPrep(null); setPlantelHoy(null); setTorneo(null); setSemana([]); setPlata(null); setTutoresBD([]); setWellnessVentana([]); setJugadoresBD([]); }

        setCargando(false);
      } catch (err) { console.error('Error cargando dashboard:', err); setCargando(false); }
    }
    cargar();
  }, [clubActivo, esSuperUser, rol, categoriaActiva, esCT, verPlata, misCategorias, perfil?.id, perfil?.jugador_id, rama, moderna]);

  /* ---- Selectores ---- */
  const handleCambioCategoria = (e) => { setCategoriaActiva(e.target.value); localStorage.setItem('dash_categoria', e.target.value); };
  const handleCambioClub = (e) => {
    const id = e.target.value;
    if (!id) { ['club_id', 'mi_club', 'escudo_url'].forEach((k) => localStorage.removeItem(k)); setClubMaster(''); setNombreClub('VISTA GLOBAL MASTER'); setEscudoClub(''); }
    else {
      const club = listaClubes.find((c) => c.id === id); if (!club) return;
      localStorage.setItem('club_id', id); localStorage.setItem('mi_club', club.nombre);
      if (club.escudo_url) { localStorage.setItem('escudo_url', club.escudo_url); setEscudoClub(club.escudo_url); } else { localStorage.removeItem('escudo_url'); setEscudoClub(''); }
      setClubMaster(id); setNombreClub(club.nombre); setCategoriaActiva(''); localStorage.setItem('dash_categoria', '');
    }
  };
  const linkKiosco = `${window.location.origin}/kiosco?club=${clubActivo}`;
  const mostrarSelectorCat = rol !== 'jugador' && categoriasDisponibles.length > 1;
  const sinClub = esSuperUser && !clubActivo;

  /* ---- Guard: club sin configurar ---- */
  if (!cargando && !clubActivo && !esSuperUser) {
    if (esAdmin || esManager) return (
      <div style={{ animation: 'fadeIn 0.3s', padding: '50px 20px', textAlign: 'center', maxWidth: 600, margin: '0 auto' }}>
        <div style={{ marginBottom: 20, color: 'var(--text-dim)' }}><Icono nombre="club" size={64} /></div>
        <h2 style={{ color: 'var(--accent)', fontWeight: 900 }}>¡BIENVENIDO A VIRTUAL.CLUB!</h2>
        <p style={{ color: 'var(--text-dim)', marginBottom: 30, lineHeight: 1.6 }}>Para empezar, creá el perfil de tu equipo.</p>
        <button onClick={() => navigate('/configuracion')} className="btn-action" style={{ width: '100%', padding: 20, fontSize: '1.1rem' }}>CONFIGURAR MI CLUB AHORA</button>
      </div>
    );
    return <div style={{ textAlign: 'center', padding: 50, color: 'var(--text-dim)' }}><h2>El club aún no está configurado.</h2><p>Contactá a la administración.</p></div>;
  }

  /* ========================================================================
     SUB-COMPONENTES DE RENDER
  ======================================================================== */
  /* `Card` vive AFUERA del componente (ver arriba del archivo). Estaba acá
     adentro, y eso hacía que React la viera como un tipo distinto en cada
     render: desmontaba y volvía a montar las doce tarjetas ante cualquier
     cambio de estado, perdiendo la posición de scroll de las scrolleables y
     repitiendo la animación de entrada. Lo que necesita del componente viaja
     en `ctx`. */
  const ctx = { esMovil, tamanos, modoEdicion, cambiarTamano, mover, columnas, moderna };
  /* En la interfaz moderna el color del módulo pasa a un punto al lado del
     rótulo y los colores de estado salen del tema (fijos, legibles en claro
     y oscuro); con el interruptor apagado todo queda como siempre. */
  const Label = ({ children, color }) => (moderna
    ? <div className="m-bloque-rotulo" style={{ '--punto': color || 'var(--mut)', marginBottom: 12 }}>{children}</div>
    : <div className="stat-label" style={{ color: color || 'var(--text-dim)', fontSize: '0.7rem', letterSpacing: '0.5px', marginBottom: 12 }}>{children}</div>);
  const K = moderna
    ? { ok: 'var(--okt)', aviso: 'var(--avisot)', alerta: 'var(--alertat)', q: 'var(--q)', onq: 'var(--onq)' }
    : { ok: '#10b981', aviso: '#f59e0b', alerta: '#ef4444', q: '#8b5cf6', onq: '#fff' };
  const mono = moderna ? { fontFamily: 'var(--m-display)', letterSpacing: '-0.02em' } : { fontFamily: "'JetBrains Mono', monospace" };

  /* Interfaz moderna: el interior de los bloques sale de ui/BloquesCentro.jsx
     con estos mismos datos (nada nuevo se consulta). */
  const irDesdeBloque = (ruta, state) => { if (!modoEdicion && ruta) navigate(ruta, state ? { state } : undefined); };
  const datosBloques = moderna ? (() => {
    const todos = rankAccesos(LINKS.filter((l) => l.roles.includes(rol)), usoAccesos);
    const links = verTodosAccesos ? todos : todos.slice(0, ACCESOS_VISIBLES);
    return {
      ir: irDesdeBloque, triage, anual, forma, ultimo, ultAnalisis, pulso, semana, plata, jugadoresBD, tutoresBD, wellnessVentana, novedades,
      plantelHoy, torneo, prep, proximo, datosWellness, perfil, nombreClub, escudoClub, rol,
      accesos: {
        links, total: todos.length, ocultos: todos.length - links.length, verTodos: verTodosAccesos,
        alternar: () => setVerTodosAccesos((v) => !v),
        ir: (l) => { if (modoEdicion) return; setUsoAccesos(anotarUso(l.ruta)); navigate(l.ruta); },
      },
    };
  })() : null;

  const renderModulo = (id, index) => {
    if (moderna && BLOQUES_MODERNOS.includes(id)) {
      if (id === 'm_plata' && !plata) return null;
      if (id === 'm_plantel' && !plantelHoy) return null;
      return <Card key={id} id={id} index={index} ctx={ctx} scroll={id === 'm_novedades'}><BloqueCentro id={id} d={datosBloques} /></Card>;
    }
    /* ESTADO */
    if (id === 'm_estado') {
      const { v, e, d, gf, gc } = anual; const dg = gf - gc; const pts = v * 3 + e;
      const invIdx = forma.slice().reverse().findIndex((f) => f.res === 'D');
      const nInv = invIdx === -1 ? forma.length : invIdx; const enRacha = nInv >= 3;
      const cum = []; let acc = 0; forma.forEach((f) => { acc += f.res === 'V' ? 3 : f.res === 'E' ? 1 : 0; cum.push(acc); });
      const maxC = Math.max(1, ...cum);
      const poly = cum.map((y, i) => `${forma.length > 1 ? (i / (forma.length - 1)) * 76 + 2 : 40},${26 - (y / maxC) * 22}`).join(' ');
      return (
        <Card key={id} id={id} accent="var(--accent)" index={index} ctx={ctx}>
          <div style={{ display: 'flex', justifyContent: 'space-between', alignItems: 'center', gap: 12, flexWrap: 'wrap' }}>
            <span style={{ fontSize: '0.8rem', fontWeight: 800, color: enRacha ? K.ok : 'var(--text-dim)', background: enRacha ? 'rgba(16,185,129,0.1)' : 'var(--panel)', border: `1px solid ${enRacha ? 'rgba(16,185,129,0.3)' : 'var(--border)'}`, padding: '5px 12px', borderRadius: 20 }}>
              {enRacha ? <><Icono nombre="fuego" size={15} relleno="propio" style={{ marginRight: 4, verticalAlign: '-2px' }} />En racha · {nInv} invicto</> : forma.length ? 'Forma estable' : 'Sin partidos aún'}
            </span>
            {forma.length > 1 && <svg width="80" height="30" viewBox="0 0 80 30"><polyline points={poly} fill="none" stroke="var(--accent)" strokeWidth="2" strokeLinecap="round" strokeLinejoin="round" /></svg>}
          </div>
          <div style={{ display: 'grid', gridTemplateColumns: 'repeat(4, 1fr)', gap: 8, marginTop: 14 }}>
            {[{ n: pts, l: 'PTS', c: 'var(--text)' }, { n: (dg > 0 ? '+' : '') + dg, l: 'DG', c: dg >= 0 ? K.ok : K.alerta }, { n: `${v}-${e}-${d}`, l: 'V-E-D', c: 'var(--text)', sm: true }, { n: `${gf}/${gc}`, l: 'GF/GC', c: 'var(--accent)', sm: true }].map((b, i) => (
              <div key={i} style={{ background: 'var(--panel)', border: '1px solid var(--border)', borderRadius: 8, padding: '10px 4px', textAlign: 'center' }}>
                <div style={{ ...mono, fontSize: b.sm ? '0.95rem' : '1.4rem', fontWeight: 900, color: b.c }}>{b.n}</div>
                <div style={{ fontSize: '0.55rem', color: 'var(--text-dim)', fontWeight: 700, marginTop: 2 }}>{b.l}</div>
              </div>
            ))}
          </div>
        </Card>
      );
    }
    /* TRIAGE */
    if (id === 'm_triage') {
      const col = { danger: K.alerta, warning: K.aviso };
      const bg = { danger: 'rgba(239,68,68,0.12)', warning: 'rgba(245,158,11,0.12)' };
      return (
        <Card key={id} id={id} accent="#ef4444" index={index} ctx={ctx}>
          <Label color="#ef4444">REQUIERE TU ATENCIÓN</Label>
          {triage.length === 0 ? <div style={{ textAlign: 'center', color: K.ok, padding: 14, fontSize: '0.85rem' }}><Icono nombre="ok" size={16} relleno="propio" style={{ marginRight: 6, verticalAlign: '-3px' }} />Todo en orden. Sin alertas.</div> : (
            <div style={{ display: 'flex', flexDirection: 'column', gap: 8 }}>
              {triage.map((a, i) => (
                <div key={i} onClick={() => !modoEdicion && a.ruta && navigate(a.ruta)} style={{ display: 'flex', alignItems: 'center', gap: 12, background: 'var(--panel)', border: '1px solid var(--border)', borderRadius: 8, padding: '10px 12px', cursor: modoEdicion ? 'default' : 'pointer' }}>
                  <span style={{ width: 30, height: 30, borderRadius: 8, background: bg[a.nivel], color: col[a.nivel], display: 'flex', alignItems: 'center', justifyContent: 'center', flexShrink: 0 }}>{a.ico === 'tarjetaRoja' ? <Icono nombre="tarjeta" color="roja" size={18} /> : <Icono nombre={a.ico} size={18} relleno="propio" />}</span>
                  <div style={{ flex: 1, minWidth: 0 }}>
                    <div style={{ fontSize: '0.85rem', fontWeight: 700, color: 'var(--text)', whiteSpace: 'nowrap', overflow: 'hidden', textOverflow: 'ellipsis' }}>{a.titulo}</div>
                    <div style={{ fontSize: '0.7rem', color: 'var(--text-dim)' }}>{a.sub}</div>
                  </div>
                  <Icono nombre="siguientePag" size="1em" style={{ color: 'var(--text-dim)' }} />
                </div>
              ))}
            </div>
          )}
        </Card>
      );
    }
    /* LO QUE VIENE */
    if (id === 'm_agenda') {
      /* Hasta seis renglones: el tablon es un vistazo, no la agenda entera.
         Si hay mas, el pie lleva a /agenda, que es donde estan todos. */
      const lista = semana.slice(0, 6);
      const restan = semana.length - lista.length;
      const rotuloDia = (f) => {
        const n = diasEntre(new Date().toISOString().split('T')[0], f);
        if (n <= 0) return 'HOY';
        if (n === 1) return 'MAÑ';
        const [, m, d] = f.split('-');
        return `${d}/${m}`;
      };
      return (
        <Card key={id} id={id} accent="#8b5cf6" index={index} ctx={ctx}>
          <div style={{ display: 'flex', justifyContent: 'space-between', alignItems: 'center' }}>
            <Label color="#8b5cf6">LOS PRÓXIMOS 7 DÍAS</Label>
            {!modoEdicion && <span onClick={() => navigate('/agenda')} style={{ fontSize: '0.65rem', color: 'var(--text-dim)', cursor: 'pointer' }}>ver agenda <Icono nombre="siguientePag" size="1em" /></span>}
          </div>
          {lista.length === 0 ? (
            <div style={{ textAlign: 'center', color: 'var(--text-dim)', padding: 14, fontSize: '0.85rem' }}>Semana despejada. Nada agendado.</div>
          ) : (
            <div style={{ display: 'flex', flexDirection: 'column', gap: 6, marginTop: 8 }}>
              {lista.map((ev) => {
                const def = TIPOS[ev.tipo];
                return (
                  <div key={ev.id} onClick={() => !modoEdicion && navigate(ev.ruta)}
                       style={{ display: 'flex', alignItems: 'center', gap: 10, background: 'var(--panel)', border: '1px solid var(--border)', borderRadius: 8, padding: '8px 10px', cursor: modoEdicion ? 'default' : 'pointer' }}>
                    <span style={{ ...mono, fontSize: '0.6rem', fontWeight: 800, color: def.color, width: 34, flexShrink: 0 }}>{rotuloDia(ev.fecha)}</span>
                    <span style={{ flexShrink: 0, color: def.color, display: 'flex' }}><Icono nombre={def.ico} size={18} relleno="propio" /></span>
                    <div style={{ flex: 1, minWidth: 0 }}>
                      <div style={{ fontSize: '0.8rem', fontWeight: 700, color: 'var(--text)', whiteSpace: 'nowrap', overflow: 'hidden', textOverflow: 'ellipsis' }}>
                        {ev.hora ? <span style={{ ...mono, color: 'var(--text-dim)', marginRight: 6 }}>{ev.hora}</span> : null}
                        {ev.titulo}
                      </div>
                    </div>
                    <span style={{ fontSize: '0.6rem', color: 'var(--text-dim)', flexShrink: 0 }}>{ev.categoria}</span>
                  </div>
                );
              })}
              {restan > 0 && (
                <div onClick={() => !modoEdicion && navigate('/agenda')} style={{ textAlign: 'center', fontSize: '0.7rem', color: 'var(--text-dim)', cursor: modoEdicion ? 'default' : 'pointer', paddingTop: 4 }}>
                  y {restan} cosa{restan > 1 ? 's' : ''} más esta semana <Icono nombre="siguientePag" size="1em" />
                </div>
              )}
            </div>
          )}
        </Card>
      );
    }
    /* PROXIMO */
    if (id === 'm_proximo') {
      return (
        <Card key={id} id={id} accent="#10b981" index={index} ctx={ctx}>
          <div style={{ display: 'flex', justifyContent: 'space-between', alignItems: 'center' }}>
            <Label color="#10b981">PRÓXIMO PARTIDO</Label>
            {prep?.dias != null && <span style={{ fontSize: '0.7rem', color: K.ok, background: 'rgba(16,185,129,0.1)', padding: '3px 10px', borderRadius: 12 }}>{prep.dias <= 0 ? 'Hoy' : `en ${prep.dias} día${prep.dias > 1 ? 's' : ''}`}</span>}
          </div>
          {proximo ? (
            <>
              <div style={{ display: 'flex', alignItems: 'baseline', gap: 10, margin: '2px 0 12px', flexWrap: 'wrap' }}>
                <span style={{ fontSize: '1.2rem', fontWeight: 900, color: 'var(--text)' }}>vs {proximo.rival?.toUpperCase()}</span>
                <span style={{ ...mono, fontSize: '0.7rem', color: 'var(--text-dim)' }}>{proximo.fecha?.split('-').reverse().join('/')} · {proximo.competicion || proximo.torneo_id || ''}</span>
              </div>
              {prep && (
                <div style={{ display: 'grid', gridTemplateColumns: 'repeat(3, 1fr)', gap: 8, marginBottom: 12 }}>
                  {[{ n: prep.disponibles, l: 'disponibles', c: K.ok }, { n: prep.susp, l: 'suspendidos', c: K.alerta }, { n: prep.enDuda, l: 'en duda', c: K.aviso }].map((b, i) => (
                    <div key={i} style={{ background: 'var(--panel)', border: '1px solid var(--border)', borderRadius: 8, padding: '8px 4px', textAlign: 'center' }}>
                      <div style={{ ...mono, fontSize: '1.2rem', fontWeight: 900, color: b.c }}>{b.n}</div>
                      <div style={{ fontSize: '0.55rem', color: 'var(--text-dim)' }}>{b.l}</div>
                    </div>
                  ))}
                </div>
              )}
              <div style={{ display: 'grid', gridTemplateColumns: '1fr 1fr', gap: 8 }}>
                <button onClick={() => !modoEdicion && navigate('/scouting-rivales')} className="btn-secondary" style={{ fontSize: '0.75rem', padding: 10 }}><Icono nombre="rivales" size={16} style={{ marginRight: 6 }} />Scouting rival</button>
                <button onClick={() => !modoEdicion && navigate('/microciclo')} style={{ fontSize: '0.75rem', padding: 10, background: K.q, color: K.onq, border: 'none', borderRadius: 6, fontWeight: 'bold', cursor: 'pointer' }}><Icono nombre="microciclo" size={16} relleno="propio" style={{ marginRight: 6 }} />Planificar sesión</button>
              </div>
            </>
          ) : <div style={{ textAlign: 'center', color: 'var(--text-dim)', padding: 14, background: 'var(--panel)', borderRadius: 8, border: '1px dashed var(--border)', fontSize: '0.8rem' }}>Sin partidos pendientes</div>}
        </Card>
      );
    }
    /* FORMA + xG */
    if (id === 'm_forma') {
      const cR = { V: K.ok, E: K.aviso, D: K.alerta };
      const cBg = { V: 'rgba(16,185,129,0.15)', E: 'rgba(245,158,11,0.15)', D: 'rgba(239,68,68,0.15)' };
      const { xgPropio, xgRival } = ultAnalisis; const hayXg = xgPropio > 0 || xgRival > 0;
      const golF = ultimo ? (parseInt(ultimo.goles_propios) || 0) : 0; const delta = golF - xgPropio;
      const ver = !hayXg ? null : delta > 0.6 ? { t: 'Con eficacia', c: K.ok } : delta < -0.6 ? { t: 'Faltó pegada', c: K.alerta } : { t: 'Lo esperado', c: '#3b82f6' };
      return (
        <Card key={id} id={id} accent="#3b82f6" index={index} ctx={ctx}>
          <div style={{ display: 'flex', justifyContent: 'space-between', alignItems: 'center' }}>
            <Label color="#3b82f6">FORMA · ÚLTIMOS 5</Label>
            <div style={{ display: 'flex', gap: 4 }}>
              {forma.length ? forma.map((f, i) => <span key={i} title={`vs ${f.rival} ${f.gf}-${f.gc}`} style={{ width: 22, height: 22, borderRadius: '50%', background: cBg[f.res], color: cR[f.res], display: 'flex', alignItems: 'center', justifyContent: 'center', fontSize: '0.7rem', fontWeight: 800 }}>{f.res}</span>) : <span style={{ fontSize: '0.7rem', color: 'var(--text-dim)' }}>Sin datos</span>}
            </div>
          </div>
          {forma.length > 1 && <div style={{ fontSize: '0.55rem', color: 'var(--text-dim)', textAlign: 'right', marginTop: 4 }}>más reciente →</div>}
          {hayXg && (
            <div style={{ display: 'flex', justifyContent: 'space-between', alignItems: 'center', marginTop: 12, paddingTop: 12, borderTop: '1px solid var(--border)' }}>
              <span style={{ fontSize: '0.75rem', color: 'var(--text-dim)' }}>xG últ. <span style={{ ...mono, color: 'var(--text)' }}>{xgPropio.toFixed(1)}</span> a favor · <span style={{ ...mono, color: K.alerta }}>{xgRival.toFixed(1)}</span> en contra</span>
              {ver && <span style={{ fontSize: '0.65rem', color: ver.c, background: `color-mix(in srgb, ${ver.c} 14%, transparent)`, padding: '3px 8px', borderRadius: 8, fontWeight: 700 }}>{ver.t}</span>}
            </div>
          )}
        </Card>
      );
    }
    /* FIGURAS */
    if (id === 'm_protagonistas') {
      const top = ultAnalisis.ranking.slice(0, 3);
      return (
        <Card key={id} id={id} accent="var(--accent)" index={index} ctx={ctx}>
          <Label color="var(--accent)">FIGURAS · ÚLTIMO PARTIDO</Label>
          {top.length === 0 ? <div style={{ textAlign: 'center', color: 'var(--text-dim)', fontSize: '0.75rem', padding: 10 }}>Sin análisis del último partido</div> : (
            <div style={{ display: 'flex', flexDirection: 'column', gap: 8 }}>
              {top.map((j, i) => (
                <div key={j.id} onClick={() => !modoEdicion && navigate('/jugador', { state: { jugadorId: j.id } })} style={{ display: 'flex', alignItems: 'center', gap: 10, cursor: modoEdicion ? 'default' : 'pointer' }}>
                  <span style={{ width: 24, height: 24, borderRadius: '50%', background: i === 0 ? 'rgba(0,230,118,0.15)' : 'var(--panel)', color: i === 0 ? 'var(--accent)' : 'var(--text-dim)', display: 'flex', alignItems: 'center', justifyContent: 'center', fontSize: '0.7rem', fontWeight: 800, flexShrink: 0 }}>{i + 1}</span>
                  <div style={{ flex: 1, minWidth: 0 }}>
                    <div style={{ fontSize: '0.8rem', fontWeight: 700, color: 'var(--text)', whiteSpace: 'nowrap', overflow: 'hidden', textOverflow: 'ellipsis' }}>{(j.nombre || '').toUpperCase()}</div>
                    <div style={{ fontSize: '0.65rem', color: 'var(--text-dim)' }}>{j.posicion || '—'}</div>
                  </div>
                  <span style={{ ...mono, fontWeight: 800, fontSize: '0.95rem', color: Number(j.impacto) >= 6 ? 'var(--accent)' : K.alerta }}>{Number(j.impacto).toFixed(1)}</span>
                </div>
              ))}
            </div>
          )}
        </Card>
      );
    }
    /* PULSO */
    if (id === 'm_pulso') {
      return (
        <Card key={id} id={id} accent="#10b981" index={index} ctx={ctx}>
          <Label color="#10b981">PULSO DEL PLANTEL · HOY</Label>
          {pulso.registros === 0 ? <div style={{ textAlign: 'center', color: 'var(--text-dim)', fontSize: '0.75rem', padding: 10 }}>Sin cargas de wellness hoy</div> : (
            <>
              <div style={{ display: 'grid', gridTemplateColumns: '1fr 1fr', gap: 8 }}>
                <div style={{ background: 'var(--panel)', border: '1px solid var(--border)', borderRadius: 8, padding: '10px 4px', textAlign: 'center' }}>
                  <div style={{ ...mono, fontSize: '1.4rem', fontWeight: 900, color: pulso.score >= 3.5 ? K.ok : pulso.score >= 2.5 ? K.aviso : K.alerta }}>{pulso.score}<span style={{ fontSize: '0.7rem', color: 'var(--text-dim)' }}>/5</span></div>
                  <div style={{ fontSize: '0.55rem', color: 'var(--text-dim)', fontWeight: 700 }}>READINESS</div>
                </div>
                <div style={{ background: 'var(--panel)', border: '1px solid var(--border)', borderRadius: 8, padding: '10px 4px', textAlign: 'center' }}>
                  <div style={{ ...mono, fontSize: '1.4rem', fontWeight: 900, color: pulso.enRojo > 0 ? K.alerta : K.ok }}>{pulso.enRojo}</div>
                  <div style={{ fontSize: '0.55rem', color: 'var(--text-dim)', fontWeight: 700 }}>EN ROJO</div>
                </div>
              </div>
              <div style={{ fontSize: '0.6rem', color: 'var(--text-dim)', textAlign: 'right', marginTop: 8 }}>{pulso.registros} carga{pulso.registros !== 1 ? 's' : ''} hoy</div>
            </>
          )}
        </Card>
      );
    }
    /* ULTIMO */
    if (id === 'm_ultimo') {
      const res = ultimo ? resultadoDe(ultimo) : null;
      return (
        <Card key={id} id={id} accent="var(--text-dim)" index={index} ctx={ctx}>
          <Label>ÚLTIMO RESULTADO</Label>
          {ultimo ? (
            <div style={{ background: 'var(--panel)', padding: 12, borderRadius: 8, border: '1px solid var(--border)' }}>
              <div style={{ display: 'flex', justifyContent: 'space-between', fontSize: '0.65rem', color: 'var(--text-dim)', marginBottom: 6 }}>
                <span>{ultimo.fecha?.split('-').reverse().join('/')}</span><span>{ultimo.competicion || ''}</span>
              </div>
              <div style={{ textAlign: 'center', marginBottom: 8 }}>
                <div style={{ fontSize: '0.8rem', color: 'var(--text-dim)', whiteSpace: 'nowrap', overflow: 'hidden', textOverflow: 'ellipsis' }}>vs {ultimo.rival?.toUpperCase()}</div>
                <div style={{ ...mono, fontSize: '1.6rem', fontWeight: 900, color: res === 'V' ? K.ok : res === 'E' ? K.aviso : K.alerta }}>{ultimo.goles_propios ?? 0} - {ultimo.goles_rival ?? 0}</div>
              </div>
              <div style={{ display: 'flex', gap: 6 }}>
                <button onClick={() => !modoEdicion && navigate(`/resumen/${ultimo.id}`)} className="btn-secondary" style={{ flex: 1, fontSize: '0.65rem', padding: 7 }}>RESUMEN</button>
                <button onClick={() => !modoEdicion && navigate(`/resumen/${ultimo.id}`)} style={{ flex: 1, fontSize: '0.65rem', padding: 7, background: K.q, color: K.onq, border: 'none', borderRadius: 4, fontWeight: 'bold', cursor: 'pointer' }}>VIDEO</button>
              </div>
            </div>
          ) : <div style={{ textAlign: 'center', color: 'var(--text-dim)', padding: 14, background: 'var(--panel)', borderRadius: 8, border: '1px dashed var(--border)', fontSize: '0.8rem' }}>Sin registros</div>}
        </Card>
      );
    }
    /* NOVEDADES */
    if (id === 'm_novedades') {
      return (
        <Card key={id} id={id} accent="#facc15" index={index} ctx={ctx} scroll>
          <Label color="#facc15">TABLÓN DE ANUNCIOS</Label>
          {novedades.length === 0 ? <div style={{ textAlign: 'center', color: 'var(--text-dim)', padding: 14, fontSize: '0.8rem' }}>Sin novedades recientes.</div> : (
            <div style={{ display: 'flex', flexDirection: 'column', gap: 8 }}>
              {novedades.map((n) => (
                <div key={n.id} style={{ background: 'var(--panel)', borderLeft: '3px solid #facc15', padding: 10, borderRadius: 4 }}>
                  <div style={{ display: 'flex', justifyContent: 'space-between', fontSize: '0.65rem', color: 'var(--text-dim)', marginBottom: 4 }}>
                    <strong>{n.perfiles?.nombre_completo || 'Administración'}</strong><span>{new Date(n.fecha_creacion).toLocaleDateString()}</span>
                  </div>
                  <div style={{ fontSize: '0.85rem', color: 'var(--text)', whiteSpace: 'pre-wrap', lineHeight: 1.3 }}>{n.mensaje}</div>
                </div>
              ))}
            </div>
          )}
        </Card>
      );
    }
    /* LA PLATA DEL MES */
    if (id === 'm_plata') {
      if (!plata) return null;
      const money = (n) => `$${Math.round(n).toLocaleString('es-AR')}`;
      const positivo = plata.saldo >= 0;
      return (
        <Card key={id} id={id} accent="#eab308" index={index} ctx={ctx}>
          <div style={{ display: 'flex', justifyContent: 'space-between', alignItems: 'center' }}>
            <Label color="#eab308">LA PLATA DEL MES</Label>
            {!modoEdicion && <span onClick={() => navigate('/tesoreria')} style={{ fontSize: '0.65rem', color: 'var(--text-dim)', cursor: 'pointer' }}>tesorería <Icono nombre="siguientePag" size="1em" /></span>}
          </div>
          <div style={{ display: 'grid', gridTemplateColumns: 'repeat(3, 1fr)', gap: 8 }}>
            {[
              { l: 'ENTRÓ', v: money(plata.cobrado), c: K.ok },
              { l: 'SALIÓ', v: money(plata.gastado), c: K.alerta },
              { l: 'SALDO', v: money(plata.saldo), c: positivo ? 'var(--accent)' : K.alerta },
            ].map((b2) => (
              <div key={b2.l} style={{ background: 'var(--panel)', border: '1px solid var(--border)', borderRadius: 8, padding: '10px 4px', textAlign: 'center', minWidth: 0 }}>
                <div style={{ ...mono, fontSize: '0.95rem', fontWeight: 900, color: b2.c, overflow: 'hidden', textOverflow: 'ellipsis' }}>{b2.v}</div>
                <div style={{ fontSize: '0.55rem', color: 'var(--text-dim)', fontWeight: 700, marginTop: 2 }}>{b2.l}</div>
              </div>
            ))}
          </div>

          {/* Lo pendiente no es del mes: es el acumulado que falta cobrar. */}
          <div onClick={() => !modoEdicion && navigate('/tesoreria')}
               style={{ marginTop: 10, padding: '10px 12px', borderRadius: 8, cursor: modoEdicion ? 'default' : 'pointer',
                        background: plata.vencidas > 0 ? 'rgba(239,68,68,0.10)' : 'var(--panel)',
                        border: `1px solid ${plata.vencidas > 0 ? 'rgba(239,68,68,0.35)' : 'var(--border)'}` }}>
            <div style={{ display: 'flex', justifyContent: 'space-between', alignItems: 'baseline', gap: 10 }}>
              <span style={{ fontSize: '0.75rem', color: 'var(--text-dim)' }}>Falta cobrar</span>
              <span style={{ ...mono, fontSize: '0.95rem', fontWeight: 900, color: plata.pendiente > 0 ? K.aviso : 'var(--text-dim)' }}>{money(plata.pendiente)}</span>
            </div>
            <div style={{ fontSize: '0.68rem', color: 'var(--text-dim)', marginTop: 3 }}>
              {plata.deudores === 0
                ? 'Nadie debe nada. Al día.'
                : `${plata.deudores} ${plata.deudores === 1 ? 'jugador' : 'jugadores'}${plata.vencidas > 0 ? ` · ${plata.vencidas} cuota${plata.vencidas > 1 ? 's' : ''} vencida${plata.vencidas > 1 ? 's' : ''} por ${money(plata.montoVencido)}` : ''}`}
            </div>
          </div>
        </Card>
      );
    }

    /* QUÉ FALTA CARGAR */
    if (id === 'm_cumplimiento') {
      const hoyD = new Date().toISOString().slice(0, 10);
      const en30 = sumarDias(hoyD, 30);
      const tut = resumenClub(jugadoresBD, tutoresBD, hoyD);
      const aptoVencido = jugadoresBD.filter((j) => j.vencimiento_apto && String(j.vencimiento_apto).slice(0, 10) < hoyD).length;
      const aptoPorVencer = jugadoresBD.filter((j) => {
        const v = j.vencimiento_apto ? String(j.vencimiento_apto).slice(0, 10) : null;
        return v && v >= hoyD && v <= en30;
      }).length;
      const sinApto = jugadoresBD.filter((j) => !j.vencimiento_apto).length;

      const filas = [
        { k: 'apto_venc', ico: 'medico', t: 'Apto vencido', n: aptoVencido, grave: true, ruta: '/plantel' },
        { k: 'apto_prox', ico: 'calendario', t: 'Apto vence en 30 días', n: aptoPorVencer, grave: false, ruta: '/plantel' },
        { k: 'sin_apto', ico: 'pregunta', t: 'Sin apto cargado', n: sinApto, grave: false, ruta: '/plantel' },
        { k: 'tutor', ico: 'familia', t: 'Sin tutor a quién llamar', n: tut.conGraves, grave: true, ruta: '/plantel' },
      ].filter((f) => f.n > 0);

      return (
        <Card key={id} id={id} accent="#38bdf8" index={index} ctx={ctx}>
          <Label color="#38bdf8">QUÉ FALTA CARGAR</Label>
          {filas.length === 0 ? (
            <div style={{ textAlign: 'center', color: K.ok, padding: 14, fontSize: '0.85rem' }}><Icono nombre="ok" size={16} relleno="propio" style={{ marginRight: 6, verticalAlign: '-3px' }} />Las fichas están completas.</div>
          ) : (
            <div style={{ display: 'flex', flexDirection: 'column', gap: 6 }}>
              {filas.map((f) => (
                <div key={f.k} onClick={() => !modoEdicion && navigate(f.ruta)}
                     style={{ display: 'flex', alignItems: 'center', gap: 10, background: 'var(--panel)', border: '1px solid var(--border)', borderRadius: 8, padding: '8px 10px', cursor: modoEdicion ? 'default' : 'pointer' }}>
                  <span style={{ flexShrink: 0, display: 'flex', color: f.grave ? 'var(--peligro)' : 'var(--text-dim)' }}><Icono nombre={f.ico} size={18} relleno="propio" /></span>
                  <span style={{ flex: 1, fontSize: '0.78rem', color: 'var(--text)', minWidth: 0 }}>{f.t}</span>
                  <span style={{ ...mono, fontSize: '1rem', fontWeight: 900, color: f.grave ? K.alerta : K.aviso }}>{f.n}</span>
                </div>
              ))}
            </div>
          )}
        </Card>
      );
    }

    /* WELLNESS SIN CARGAR HOY */
    if (id === 'm_wellness_pend') {
      const hoyD = new Date().toISOString().slice(0, 10);
      const cargaron = new Set(wellnessVentana.filter((w) => String(w.fecha).slice(0, 10) === hoyD).map((w) => String(w.jugador_id)));
      const faltan = jugadoresBD.filter((j) => !cargaron.has(String(j.id)));
      const total = jugadoresBD.length;
      const pct = total > 0 ? Math.round((cargaron.size / total) * 100) : 0;
      return (
        <Card key={id} id={id} accent="#14b8a6" index={index} ctx={ctx}>
          <Label color="#14b8a6">WELLNESS DE HOY</Label>
          <div style={{ display: 'flex', alignItems: 'baseline', gap: 8 }}>
            <span style={{ ...mono, fontSize: '1.6rem', fontWeight: 900, color: pct >= 80 ? K.ok : pct >= 50 ? K.aviso : K.alerta }}>{pct}%</span>
            <span style={{ fontSize: '0.75rem', color: 'var(--text-dim)' }}>{cargaron.size} de {total} cargaron</span>
          </div>
          <div style={{ height: 6, background: 'var(--panel)', borderRadius: 3, overflow: 'hidden', marginTop: 8 }}>
            <div style={{ width: `${pct}%`, height: '100%', background: pct >= 80 ? K.ok : pct >= 50 ? K.aviso : K.alerta }} />
          </div>
          {faltan.length > 0 && (
            <div style={{ fontSize: '0.7rem', color: 'var(--text-dim)', marginTop: 10, lineHeight: 1.5 }}>
              Faltan: {faltan.slice(0, 4).map((j) => `${j.nombre} ${(j.apellido || '').charAt(0)}.`).join(', ')}
              {faltan.length > 4 ? ` y ${faltan.length - 4} más` : ''}
            </div>
          )}
          {!modoEdicion && (
            <button onClick={() => navigate('/wellness')} style={{ marginTop: 12, fontSize: '0.75rem', padding: 9, background: 'transparent', color: '#14b8a6', border: '1px solid #14b8a6', borderRadius: 6, fontWeight: 800, cursor: 'pointer' }}>
              VER WELLNESS
            </button>
          )}
        </Card>
      );
    }

    /* CARGA DEL PLANTEL (ACWR) */
    if (id === 'm_carga') {
      const hoyD = new Date().toISOString().slice(0, 10);
      const filas = cargaDelPlantel(wellnessVentana, jugadoresBD, hoyD).filter((c) => c.acwr != null);
      const riesgo = filas.filter((c) => zonaDe(c.acwr).id === 'riesgo');
      const precaucion = filas.filter((c) => zonaDe(c.acwr).id === 'precaucion');
      return (
        <Card key={id} id={id} accent="#f97316" index={index} ctx={ctx}>
          <div style={{ display: 'flex', justifyContent: 'space-between', alignItems: 'center' }}>
            <Label color="#f97316">CARGA DEL PLANTEL</Label>
            {!modoEdicion && <span onClick={() => navigate('/rendimiento')} style={{ fontSize: '0.65rem', color: 'var(--text-dim)', cursor: 'pointer' }}>detalle <Icono nombre="siguientePag" size="1em" /></span>}
          </div>
          {filas.length === 0 ? (
            <div style={{ textAlign: 'center', color: 'var(--text-dim)', padding: 14, fontSize: '0.8rem' }}>
              Todavía no hay suficientes días de RPE cargados.
            </div>
          ) : (
            <>
              <div style={{ display: 'grid', gridTemplateColumns: 'repeat(3, 1fr)', gap: 8 }}>
                {[
                  { l: 'EN ZONA', n: filas.length - riesgo.length - precaucion.length, c: K.ok },
                  { l: 'PRECAUCIÓN', n: precaucion.length, c: '#fbbf24' },
                  { l: 'RIESGO', n: riesgo.length, c: K.alerta },
                ].map((b2) => (
                  <div key={b2.l} style={{ background: 'var(--panel)', border: '1px solid var(--border)', borderRadius: 8, padding: '10px 4px', textAlign: 'center' }}>
                    <div style={{ ...mono, fontSize: '1.4rem', fontWeight: 900, color: b2.c }}>{b2.n}</div>
                    <div style={{ fontSize: '0.52rem', color: 'var(--text-dim)', fontWeight: 700, marginTop: 2 }}>{b2.l}</div>
                  </div>
                ))}
              </div>
              {riesgo.length > 0 && (
                <div style={{ fontSize: '0.7rem', color: K.alerta, marginTop: 10, lineHeight: 1.5 }}>
                  {riesgo.slice(0, 3).map((c) => `${c.jugador.nombre} ${(c.jugador.apellido || '').charAt(0)}.`).join(', ')}
                  {riesgo.length > 3 ? ` y ${riesgo.length - 3} más` : ''}
                </div>
              )}
            </>
          )}
        </Card>
      );
    }

    /* ACCESOS */
    if (id === 'm_accesos') {
      /* Eran once iconos fijos e iguales para todos los del rol, compitiendo
         por el mismo espacio. Cada club entra siempre a las mismas tres o
         cuatro pantallas, así que ahora las más usadas van adelante y el
         resto queda detrás de "ver todos". El conteo es de este dispositivo,
         igual que el resto del tablero. */
      const todos = rankAccesos(LINKS.filter((l) => l.roles.includes(rol)), usoAccesos);
      const links = verTodosAccesos ? todos : todos.slice(0, ACCESOS_VISIBLES);
      const ocultos = todos.length - links.length;
      const irA = (l) => {
        if (modoEdicion) return;
        setUsoAccesos(anotarUso(l.ruta));
        navigate(l.ruta);
      };
      return (
        <Card key={id} id={id} index={index} ctx={ctx}>
          <div style={{ display: 'flex', justifyContent: 'space-between', alignItems: 'center' }}>
            <Label>ACCESOS RÁPIDOS</Label>
            {(ocultos > 0 || verTodosAccesos) && (
              <span onClick={() => setVerTodosAccesos((v) => !v)} style={{ fontSize: '0.65rem', color: 'var(--text-dim)', cursor: 'pointer' }}>
                {verTodosAccesos ? 'ver menos' : <>ver los {todos.length} <Icono nombre="siguientePag" size="1em" /></>}
              </span>
            )}
          </div>
          <div style={{ display: 'grid', gridTemplateColumns: esMovil ? 'repeat(3, 1fr)' : 'repeat(auto-fill, minmax(min(96px, 100%), 1fr))', gap: 8 }}>
            {links.map((l) => (
              <div key={l.ruta} onClick={() => irA(l)} style={{ cursor: modoEdicion ? 'default' : 'pointer', border: `1px solid ${l.color}`, borderRadius: 10, padding: '12px 6px', textAlign: 'center', background: `linear-gradient(180deg, rgba(${hexToRgb(l.color)},0.06) 0%, rgba(0,0,0,0) 100%)` }}>
                <div style={{ marginBottom: 4, color: l.color, display: 'flex', justifyContent: 'center' }}>{l.icon === 'tarjetas' ? <Icono nombre="tarjetas" size={28} /> : <Icono nombre={l.icon} size={28} relleno="propio" />}</div>
                <div style={{ fontSize: '0.65rem', fontWeight: 700, color: l.color, lineHeight: 1.1 }}>{l.titulo}</div>
              </div>
            ))}
          </div>
        </Card>
      );
    }
    /* JUGADOR: WELLNESS */
    if (id === 'm_jug_wellness') {
      const u = datosWellness[0];
      return (
        <Card key={id} id={id} accent="#f59e0b" index={index} ctx={ctx}>
          <Label color="#f59e0b">MI WELLNESS</Label>
          {u ? (
            <div style={{ display: 'grid', gridTemplateColumns: 'repeat(4, 1fr)', gap: 8 }}>
              {[{ l: 'SUEÑO', v: u.sueno }, { l: 'FATIGA', v: u.fatiga }, { l: 'DOLOR', v: u.dolor_muscular }, { l: 'RPE', v: u.rpe }].map((m, i) => (
                <div key={i} style={{ background: 'var(--panel)', border: '1px solid var(--border)', borderRadius: 8, padding: '10px 2px', textAlign: 'center' }}>
                  <div style={{ ...mono, fontSize: '1.3rem', fontWeight: 900, color: 'var(--text)' }}>{m.v ?? '—'}</div>
                  <div style={{ fontSize: '0.55rem', color: 'var(--text-dim)', fontWeight: 700 }}>{m.l}</div>
                </div>
              ))}
            </div>
          ) : <div style={{ textAlign: 'center', color: 'var(--text-dim)', fontSize: '0.8rem', padding: 10 }}>Todavía no cargaste wellness.</div>}
          <button onClick={() => navigate('/wellness')} style={{ marginTop: 12, fontSize: '0.8rem', padding: 11, background: 'var(--accent)', color: '#000', border: 'none', borderRadius: 6, fontWeight: 900, cursor: 'pointer' }}><Icono nombre="wellness" size={16} relleno="propio" style={{ marginRight: 6 }} /> CARGAR WELLNESS DE HOY</button>
        </Card>
      );
    }
    /* JUGADOR: PERFIL */
    if (id === 'm_jug_perfil') {
      return (
        <Card key={id} id={id} accent="#3b82f6" index={index} ctx={ctx}>
          <Label color="#3b82f6">MI PERFIL</Label>
          <div style={{ display: 'flex', alignItems: 'center', gap: 14 }}>
            <div style={{ width: 52, height: 52, borderRadius: '50%', background: 'var(--panel)', border: '2px solid var(--accent)', display: 'flex', alignItems: 'center', justifyContent: 'center', color: 'var(--accent)' }}><Icono nombre="fisico" size={26} /></div>
            <div style={{ flex: 1 }}>
              <div style={{ fontSize: '1rem', fontWeight: 800, color: 'var(--text)' }}>{perfil?.nombre || 'Jugador'}</div>
              <div style={{ fontSize: '0.75rem', color: 'var(--text-dim)' }}>Tus métricas, videos y evolución.</div>
            </div>
          </div>
          <div style={{ display: 'grid', gridTemplateColumns: '1fr 1fr', gap: 8, marginTop: 12 }}>
            <button onClick={() => navigate('/jugador-perfil')} className="btn-secondary" style={{ fontSize: '0.8rem', padding: 10 }}><Icono nombre="analisis" size={16} style={{ marginRight: 6 }} />Mi juego</button>
            <button onClick={() => navigate('/rendimiento')} style={{ fontSize: '0.8rem', padding: 10, background: '#f43f5e', color: '#fff', border: 'none', borderRadius: 6, fontWeight: 'bold', cursor: 'pointer' }}><Icono nombre="adn" size={16} relleno="propio" style={{ marginRight: 6 }} />Biomecánica</button>
          </div>
        </Card>
      );
    }
    return null;
  };

  /* ========================================================================
     LAYOUT
  ======================================================================== */
  return (
    <div style={{ animation: 'fadeIn 0.3s', maxWidth: 1100, margin: '0 auto', position: 'relative' }}>
      {/* HEADER + SELECTORES (arriba de todo). En la interfaz moderna el
          escudo, el club, la rama, la categoría, la campanita y el QR ya
          están en el encabezado de la app: acá sólo va el título. */}
      {moderna ? (
        <div className="m-centro-tit">
          <div>
            <div className="m-rotulo">{new Date().toLocaleDateString('es-AR', { weekday: 'long', day: 'numeric', month: 'long' })}</div>
            <h1 className="m-titulo m-titulo-punto">{rol === 'jugador' ? 'Mi inicio' : 'Centro de mando'}</h1>
          </div>
          {!sinClub && (
            <button type="button" className={modoEdicion ? 'm-btn m-btn-p' : 'm-btn m-btn-s'} onClick={() => setModoEdicion(!modoEdicion)}>
              <Icono nombre={modoEdicion ? 'listo' : 'editar'} size={16} />{modoEdicion ? 'Listo' : 'Ordenar tablero'}
            </button>
          )}
        </div>
      ) : (
      <div style={{ display: 'flex', flexDirection: esMovil ? 'column' : 'row', justifyContent: 'space-between', alignItems: esMovil ? 'stretch' : 'center', marginBottom: 25, paddingBottom: 20, borderBottom: '1px solid var(--border)', gap: 15 }}>
        <div style={{ display: 'flex', alignItems: 'center', gap: 15 }}>
          <div style={{ width: esMovil ? 50 : 60, height: esMovil ? 50 : 60, borderRadius: '50%', background: 'var(--panel)', border: '2px solid var(--accent)', display: 'flex', alignItems: 'center', justifyContent: 'center', color: 'var(--accent)', fontWeight: 800, fontSize: esMovil ? '1rem' : '1.5rem', overflow: 'hidden', flexShrink: 0 }}>
            {esSuperUser && !clubActivo ? <Icono nombre="corona" size={28} /> : escudoClub ? <img src={escudoClub} alt="" style={{ width: '100%', height: '100%', objectFit: 'contain' }} /> : nombreClub.substring(0, 2).toUpperCase()}
          </div>
          <div style={{ flex: 1, minWidth: 0 }}>
            <div className="stat-label" style={{ color: 'var(--text-dim)', fontSize: '0.7rem' }}>CENTRO DE MANDO • {rol?.toUpperCase()}</div>
            <h1 style={{ margin: 0, fontSize: esMovil ? '1.5rem' : '1.8rem', fontWeight: 900, textTransform: 'uppercase', whiteSpace: 'nowrap', overflow: 'hidden', textOverflow: 'ellipsis' }}>{nombreClub}</h1>
          </div>
        </div>
        <div style={{ display: 'flex', flexDirection: esMovil ? 'column' : 'row', gap: 10, width: esMovil ? '100%' : 'auto' }}>
          {rol !== 'jugador' && clubActivo && <SelectorRama />}
          {mostrarSelectorCat && (
            <select value={categoriaActiva} onChange={handleCambioCategoria} style={selStyle(esMovil)}>
              {!(misCategorias.length > 0) && <option value="Todas">TODAS LAS CATEGORÍAS</option>}
              {categoriasDisponibles.map((c) => <option key={c} value={c}>{c.toUpperCase()}</option>)}
            </select>
          )}
          {esSuperUser && (
            <select value={clubActivo} onChange={handleCambioClub} style={{ ...selStyle(esMovil), borderColor: '#c084fc', color: '#c084fc' }}>
              <option value="">VISIÓN GLOBAL (TODOS)</option>
              {listaClubes.map((c) => <option key={c.id} value={c.id}>{c.nombre}</option>)}
            </select>
          )}
          {!sinClub && <Campanita clubId={clubActivo} misCategorias={misCategorias} perfilId={perfil?.id} />}
          {!sinClub && <button onClick={() => setModoEdicion(!modoEdicion)} style={{ background: modoEdicion ? 'var(--accent)' : 'var(--panel)', color: modoEdicion ? '#000' : 'var(--text)', border: 'none', padding: esMovil ? 12 : '8px 12px', borderRadius: 8, cursor: 'pointer', fontSize: esMovil ? '1rem' : '0.85rem', fontWeight: 'bold' }}><Icono nombre={modoEdicion ? 'listo' : 'ajustes'} size={16} relleno="propio" style={{ marginRight: 6 }} />{modoEdicion ? 'Guardar' : 'Editar'}</button>}
          {(esManager || esAdmin || esSuperUser) && clubActivo && (
            <button onClick={() => setMostrarQR(true)} style={{ background: '#10b981', color: '#000', border: 'none', padding: esMovil ? 12 : '8px 12px', borderRadius: 8, cursor: 'pointer', fontSize: esMovil ? '1rem' : '0.85rem', fontWeight: 'bold' }}><Icono nombre="qr" size={16} relleno="propio" style={{ marginRight: 6 }} />QR</button>
          )}
        </div>
      </div>
      )}

      {/* EL PRÓXIMO PARTIDO (interfaz moderna): fijo arriba de todo para los
          roles que lo tienen, no se mueve con el resto del tablero. Viene
          prendido; cada uno lo puede apagar en Personalizar → Qué mostrar. */}
      {moderna && !sinClub && !cargando && tablero.hero && widgetsPermitidos.some((w) => w.id === 'm_proximo') && (
        <HeroPartido proximo={proximo} escudoRival={escudoRival} prep={prep} forma={forma} escudo={escudoClub} nombreClub={nombreClub} esMovil={esMovil}
          puedeEscribir={rol !== 'admin'} onIr={(ruta) => !modoEdicion && navigate(ruta)} />
      )}

      {/* LA FRANJA DE HOY — fija arriba, fuera de la grilla. */}
      {/* En la moderna, si el bloque Hoy está prendido, la franja no hace falta. */}
      {!sinClub && !cargando && franjaVisible && !(moderna && layout.includes('m_hoy')) && (
        <FranjaHoy
          franja={franjaDeHoy({ semana, triage, hoy: new Date().toISOString().slice(0, 10) })}
          hoy={new Date().toISOString().slice(0, 10)}
          esMovil={esMovil}
          onIr={(ruta) => ruta && navigate(ruta)}
          onApagar={() => cambiarFranja(false)}
        />
      )}

      {/* PALETA EDICIÓN */}
      {modoEdicion && !sinClub && (
        <div style={{ background: 'var(--panel)', padding: 15, borderRadius: 8, border: '1px dashed var(--border)', marginBottom: 20, animation: 'fadeIn 0.2s' }}>
          <h3 style={{ margin: '0 0 12px', fontSize: '0.9rem', color: 'var(--text)' }}>Mostrá/ocultá módulos · usá las flechas para reordenar · 1·2·3 para el ancho</h3>
          <div style={{ display: 'flex', flexWrap: 'wrap', gap: 8, marginBottom: 12 }}>
            {/* La franja no es un módulo de la grilla, pero se prende y apaga
                desde acá: es el único lugar donde alguien la va a buscar
                después de haberla cerrado con la ✕. */}
            <button onClick={() => cambiarFranja(!franjaVisible)}
                    style={{ background: franjaVisible ? 'var(--hover)' : 'transparent', border: `1px dashed ${franjaVisible ? 'var(--accent)' : 'var(--border)'}`, color: franjaVisible ? 'var(--text)' : 'var(--text-dim)', padding: '7px 12px', borderRadius: 20, cursor: 'pointer', fontSize: '0.8rem', fontWeight: franjaVisible ? 'bold' : 'normal' }}>
              <Icono nombre="fijado" size={15} style={{ marginRight: 6 }} />Franja de hoy (arriba de todo){franjaVisible && <Icono nombre="listo" size={14} style={{ color: 'var(--accent)', marginLeft: 6 }} />}
            </button>
          </div>
          <div style={{ display: 'flex', flexWrap: 'wrap', gap: 8 }}>
            {widgetsPermitidos.map((m) => {
              const on = layout.includes(m.id);
              return <button key={m.id} onClick={() => toggleWidget(m.id)} style={{ background: on ? 'var(--hover)' : 'transparent', border: `1px solid ${on ? 'var(--accent)' : 'var(--border)'}`, color: on ? 'var(--text)' : 'var(--text-dim)', padding: '7px 12px', borderRadius: 20, cursor: 'pointer', fontSize: '0.8rem', fontWeight: on ? 'bold' : 'normal' }}>{m.titulo}{on && <Icono nombre="listo" size={14} style={{ color: 'var(--accent)', marginLeft: 6 }} />}</button>;
            })}
          </div>
        </div>
      )}

      {/* GRID */}
      {sinClub ? (
        <div style={{ textAlign: 'center', padding: '60px 20px', color: 'var(--text-dim)' }}>
          <div style={{ marginBottom: 14, color: 'var(--accent)' }}><Icono nombre="corona" size={52} /></div>
          <h2 style={{ color: 'var(--accent)', fontWeight: 900, margin: '0 0 8px' }}>VISIÓN MASTER</h2>
          <p style={{ maxWidth: 440, margin: '0 auto', lineHeight: 1.6 }}>Elegí un club en el selector de arriba para ver su tablero. No se mezcla información entre clubes.</p>
        </div>
      ) : cargando ? <div style={{ textAlign: 'center', color: 'var(--text-dim)', padding: 50 }}>CARGANDO DASHBOARD...</div> : (
        <>
          {/* La grilla se adapta sola al ancho en vez de ser tres columnas
              fijas. `esMovil` es true sólo en teléfonos (lado corto < 600px),
              así que una tablet en vertical recibía las tres columnas de
              escritorio en 768px: ilegible. Con auto-fit, 768px da dos
              columnas y 1400px da cuatro, sin tocar nada. El `minmax` usa
              min() para que en pantallas angostas la columna no fuerce
              desplazamiento horizontal. */}
          <div ref={refGrilla} style={{ display: 'grid', gridTemplateColumns: `repeat(${columnas}, 1fr)`, gap: moderna ? 'var(--m-gap, 16px)' : (esMovil ? 12 : 16), alignItems: 'stretch', gridAutoFlow: 'dense' }}>
            {layout.map((id, index) => { const m = widgetsPermitidos.find((w) => w.id === id); if (!m || (moderna && id === 'm_proximo')) return null; return renderModulo(id, index); })}
          </div>
          {layout.length === 0 && <div style={{ textAlign: 'center', padding: 40 }}><p style={{ color: 'var(--text-dim)' }}>No hay módulos activos. Tocá <strong>Editar</strong> y prendé los que quieras.</p></div>}
        </>
      )}

      {/* MODAL NOVEDADES DE VERSIÓN */}
      {mostrarNovedadesVersion && (
        <div style={{ position: 'fixed', inset: 0, backgroundColor: 'rgba(0,0,0,0.92)', display: 'flex', justifyContent: 'center', alignItems: 'center', zIndex: 3500, padding: esMovil ? 12 : 20 }}>
          <div style={{ background: '#0d0d0d', border: '1px solid var(--accent)', borderRadius: 10, maxWidth: 640, width: '100%', maxHeight: '92vh', display: 'flex', flexDirection: 'column', animation: 'fadeIn 0.3s', boxShadow: '0 10px 50px rgba(0,0,0,0.9)' }}>

            {/* Encabezado */}
            <div style={{ padding: esMovil ? '22px 20px 16px' : '30px 30px 20px', textAlign: 'center', borderBottom: '1px solid var(--border)' }}>
              <span style={{ background: 'rgba(0,255,136,0.1)', color: 'var(--accent)', padding: '6px 12px', borderRadius: 20, fontSize: '0.65rem', fontWeight: 900, letterSpacing: '1px', border: '1px solid rgba(0,255,136,0.3)', fontFamily: 'JetBrains Mono, monospace' }}>
                {VERSION_ACTUAL.toUpperCase()}
              </span>
              <h2 style={{ color: '#fff', marginTop: 18, marginBottom: 6, fontSize: esMovil ? '1.25rem' : '1.6rem', textTransform: 'uppercase', letterSpacing: '0.02em' }}>
                {NOVEDADES_TITULO}
              </h2>
              <p style={{ color: 'var(--text-dim)', fontSize: '0.82rem', margin: 0, lineHeight: 1.5 }}>
                {NOVEDADES_BAJADA}
              </p>
            </div>

            {/* Listado */}
            <div style={{ padding: esMovil ? '18px 18px 6px' : '22px 30px 10px', overflowY: 'auto', flex: 1 }}>
              {NOVEDADES_VERSION.map((bloque) => (
                <div key={bloque.grupo} style={{ marginBottom: 22 }}>
                  <div style={{ display: 'flex', alignItems: 'center', gap: 8, marginBottom: 12 }}>
                    <span style={{ width: 3, height: 14, background: bloque.color, borderRadius: 2 }} />
                    <span style={{ color: bloque.color, fontSize: '0.68rem', fontWeight: 900, letterSpacing: '0.09em', textTransform: 'uppercase' }}>
                      {bloque.grupo}
                    </span>
                  </div>
                  <div style={{ display: 'flex', flexDirection: 'column', gap: 10 }}>
                    {bloque.items.map((it) => (
                      <div key={it.t} style={{ paddingLeft: 11, borderLeft: `1px solid ${bloque.color}33` }}>
                        <div style={{ color: 'var(--text)', fontSize: '0.85rem', fontWeight: 700, marginBottom: 2 }}>{it.t}</div>
                        <div style={{ color: 'var(--text-dim)', fontSize: '0.76rem', lineHeight: 1.5 }}>{it.d}</div>
                      </div>
                    ))}
                  </div>
                </div>
              ))}
            </div>

            {/* Pie */}
            <div style={{ padding: esMovil ? '12px 18px 18px' : '16px 30px 24px', borderTop: '1px solid var(--border)' }}>
              <button
                onClick={aceptarNovedadesVersion}
                className="btn-action"
                style={{ width: '100%', background: 'var(--accent)', color: '#000', fontWeight: 900, padding: 14, border: 'none', borderRadius: 4, cursor: 'pointer', fontSize: '0.9rem', letterSpacing: '0.04em' }}
              >
                ENTENDIDO, A LA CANCHA
              </button>
            </div>

          </div>
        </div>
      )}

      {/* MODAL QR */}
      {mostrarQR && (
        <div style={{ position: 'fixed', inset: 0, backgroundColor: 'rgba(0,0,0,0.85)', display: 'flex', justifyContent: 'center', alignItems: 'center', zIndex: 3000, padding: 20 }}>
          <div style={{ background: 'var(--panel)', border: '1px solid #10b981', borderRadius: 8, padding: 30, maxWidth: 400, width: '100%', textAlign: 'center', position: 'relative', animation: 'fadeIn 0.3s' }}>
            <h2 style={{ color: 'var(--text)', marginTop: 0, marginBottom: 5, fontSize: '1.4rem' }}>INGRESO <span style={{ color: '#10b981' }}>RÁPIDO</span></h2>
            <p style={{ color: 'var(--text-dim)', fontSize: '0.8rem', marginBottom: 20 }}>Pegá este QR en el vestuario para que entren directo al Kiosco.</p>
            <div style={{ background: '#fff', padding: 15, borderRadius: 8, display: 'inline-block', marginBottom: 20 }}>
              <img src={`https://api.qrserver.com/v1/create-qr-code/?size=250x250&data=${encodeURIComponent(linkKiosco)}`} alt="QR" style={{ width: 250, height: 250 }} />
            </div>
            <input type="text" readOnly value={linkKiosco} style={{ width: '100%', padding: 10, background: 'var(--bg)', color: 'var(--text-dim)', border: '1px solid var(--border)', borderRadius: 4, fontSize: '0.7rem', textAlign: 'center', marginBottom: 15 }} />
            <button onClick={() => setMostrarQR(false)} className="btn-action" style={{ width: '100%', background: 'var(--hover)', color: 'var(--text)', fontWeight: 900, padding: 12, border: 'none', borderRadius: 4, cursor: 'pointer' }}>CERRAR</button>
          </div>
        </div>
      )}
    </div>
  );
}

/* ---- estilos sueltos ---- */
const editBtn = { background: 'rgba(0,0,0,0.85)', color: '#fff', border: '1px solid #555', borderRadius: 4, width: 26, height: 26, cursor: 'pointer', fontSize: '0.7rem' };
const sizeBtn = (active) => ({ background: active ? 'var(--accent)' : 'rgba(0,0,0,0.85)', color: active ? '#000' : '#fff', border: '1px solid #555', borderRadius: 4, width: 24, height: 26, cursor: 'pointer', fontSize: '0.7rem', fontWeight: 800 });
const selStyle = (m) => ({ padding: m ? 12 : '8px 10px', background: 'var(--panel)', border: '1px solid var(--border)', color: 'var(--text)', borderRadius: 8, outline: 'none', fontWeight: 800, cursor: 'pointer', fontSize: m ? '1rem' : '0.85rem', width: '100%', WebkitAppearance: 'none' });