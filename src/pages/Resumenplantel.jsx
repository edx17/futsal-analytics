import React, { useState, useMemo } from 'react';
import { useNavigate } from 'react-router-dom';
import { useAuth } from '../context/AuthContext';
import { useCategorias } from '../utils/useCategorias';
import { useDatosPlantel } from '../utils/useDatosPlantel';
import { TablaResponsive } from '../components/TablaResponsive';
import { ordenarJornadas, tieneRuedasConfiguradas } from '../utils/ruedas';
import { procesarPlantel, esArquero, minimoPartidosDestacado } from '../analytics/plantel';
import { Icono } from '../iconos';
import ModalPlaca from '../placas/ModalPlaca';
import PlacaPlantel from '../placas/PlacaPlantel';
import { datosDelClub } from '../placas/club';
import { useVistaEnPrueba } from '../ui/vista';
import AnalisisModerno, { Chips, Lista, Seg, BotonExplicar } from '../ui/pantallas/AnalisisModerno';
import Expl from '../components/analisis/Expl';
import { useExplicaciones } from '../components/analisis/useExplicaciones';

const MONO = 'JetBrains Mono, monospace';

export default function ResumenPlantel() {
  const navigate = useNavigate();
  const { perfil } = useAuth();
  const clubId = localStorage.getItem('club_id') || perfil?.club_id;
  const misCategorias = useMemo(() => perfil?.categorias_asignadas || [], [perfil?.categorias_asignadas]);


  const [filtroCategoria, setFiltroCategoria] = useState('Todas');
  const [torneoElegidoId, setTorneoElegidoId] = useState('Todos');
  const [ruedaElegida, setRuedaElegida] = useState('Todas'); // 'Todas' | 1 | 2
  const [busqueda, setBusqueda] = useState('');
  const [soloConMinutos, setSoloConMinutos] = useState(false);
  const [mostrarGlosario, setMostrarGlosario] = useState(false);
  const [sortKey, setSortKey] = useState('min');
  const [sortDir, setSortDir] = useState('desc');
  const [verPlaca, setVerPlaca] = useState(false);
  // Rediseño en prueba: sólo lo ve el superusuario con la interfaz moderna.
  const enPrueba = useVistaEnPrueba();
  const [explicar, cambiarExplicar] = useExplicaciones();
  const ex = enPrueba && explicar;

  /* La carga vive en useDatosPlantel: la comparte con Comparar. */
  const { raw, loading, avance } = useDatosPlantel(clubId);

  /* ---------- categorías disponibles ---------- */
  /* Con históricas: es una pantalla de consulta y se miran temporadas
     pasadas, donde puede haber categorías que hoy ya no tienen plantel. */
  const { categorias: categoriasDisponibles } = useCategorias({
    incluirHistoricas: true, asignadas: misCategorias,
  });

  /* ---------- partidos con scope de categoría (base para el filtro de torneo) ---------- */
  const partidosScopeCat = useMemo(() => {
    let p = raw.partidos;
    if (misCategorias.length > 0) p = p.filter(x => !x.categoria || misCategorias.includes(x.categoria));
    if (filtroCategoria !== 'Todas') p = p.filter(x => x.categoria === filtroCategoria);
    return p;
  }, [raw.partidos, misCategorias, filtroCategoria]);

  /* Torneos disponibles según la categoría elegida */
  const torneosDisponibles = useMemo(() => {
    const m = new Map();
    partidosScopeCat.forEach(p => { if (p.torneo_id) m.set(p.torneo_id, p.competicion || 'Torneo'); });
    return [...m.entries()].map(([id, nombre]) => ({ id, nombre }));
  }, [partidosScopeCat]);

  /* Si el torneo elegido ya no aplica a la categoría, vale "Todos" (derivado,
     sin un efecto que lo resetee después de dibujar). */
  const filtroTorneo = torneoElegidoId !== 'Todos' && torneosDisponibles.some(t => t.id === torneoElegidoId) ? torneoElegidoId : 'Todos';

  /* ── RUEDAS: sólo aplica con un torneo puntual elegido y configurado ── */
  const torneoElegido = useMemo(
    () => (filtroTorneo === 'Todos' ? null : raw.torneos.find(t => t.id === filtroTorneo) || null),
    [raw.torneos, filtroTorneo]
  );

  const hayRuedas = tieneRuedasConfiguradas(torneoElegido);

  const jornadasOrdenadas = useMemo(
    () => ordenarJornadas(raw.partidos.filter(p => p.torneo_id === filtroTorneo).map(p => p.jornada)),
    [raw.partidos, filtroTorneo]
  );

  /* Sin ruedas configuradas, la rueda vale "Todas"; al cambiar de torneo se
     vuelve a "Todas" desde el selector. */
  const filtroRueda = hayRuedas ? ruedaElegida : 'Todas';

  /* ---------- cómputo pesado: agrega todo por jugador ---------- */
  /* El cálculo vive en analytics/plantel.js: es el mismo código, movido, para
     poder usarlo también desde Comparar y para poder probarlo sin navegador. */
  const { jugadoresProc, arquerosProc } = useMemo(
    () => procesarPlantel({
      raw, partidosScopeCat, filtroTorneo, filtroCategoria,
      misCategorias, hayRuedas, filtroRueda, torneoElegido, jornadasOrdenadas,
    }),
    [raw, partidosScopeCat, filtroTorneo, filtroCategoria, misCategorias, hayRuedas, filtroRueda, torneoElegido, jornadasOrdenadas]
  );

  /* ---------- columnas de la tabla de campo ---------- */
  const GRUPOS = { id: 'var(--text-dim)', part: '#3b82f6', of: '#00ff88', lu: '#0ea5e9', dis: '#fbbf24', imp: '#a855f7', arq: '#a855f7' };
  const GRUPO_LABEL = { id: 'IDENTIDAD', part: 'PARTICIPACIÓN', of: 'OFENSIVA', lu: 'DUELOS', dis: 'DISCIPLINA', imp: 'IMPACTO', arq: 'ARQUEROS' };
  const COLS = [
    { k: 'dorsal', t: '#', g: 'id', num: p => p.dorsal ?? 999, r: p => p.dorsal ?? '-' },
    { k: 'pos', t: 'POS', g: 'id', num: p => p.posicion || '', r: p => (p.posicion || '-').slice(0, 4) },
    { k: 'cat', t: 'CAT', g: 'id', num: p => p.categoria || '', r: p => p.categoria || '-' },
    { k: 'cit', t: 'CIT', g: 'part', num: p => p.citados, r: p => p.citados },
    { k: 'pj', t: 'PJ', g: 'part', num: p => p.jugados, r: p => p.jugados },
    { k: 'tit', t: 'TIT', g: 'part', num: p => p.titularidades, r: p => p.titularidades },
    { k: 'ing', t: 'ING', g: 'part', num: p => p.ingresos, r: p => p.ingresos },
    { k: 'min', t: 'MIN', g: 'part', num: p => p.minutos, r: p => p.minutos },
    { k: 'pmin', t: '%MIN', g: 'part', num: p => p.pctMin, r: p => p.citados ? p.pctMin.toFixed(0) + '%' : '-' },
    { k: 'part', t: 'PART%', g: 'part', num: p => p.partPct, r: p => p.jugados ? p.partPct.toFixed(0) + '%' : '-' },
    { k: 'g', t: 'G', g: 'of', num: p => p.goles, r: p => p.goles },
    { k: 'gpj', t: 'G/PJ', g: 'of', num: p => p.gPorPJ, r: p => p.jugados ? p.gPorPJ.toFixed(2) : '-' },
    { k: 'xg', t: 'xG', g: 'of', num: p => p.xg, r: p => p.xg.toFixed(1) },
    { k: 'gxg', t: 'G-xG', g: 'of', num: p => p.goles - p.xg, r: p => { const d = Math.round((p.goles - p.xg) * 10) / 10 || 0; return (d > 0 ? '+' : '') + d.toFixed(1); } },
    { k: 'rem', t: 'REM', g: 'of', num: p => p.remates, r: p => p.remates },
    { k: 'arco', t: '%ARCO', g: 'of', num: p => p.pctArco, r: p => p.remates ? p.pctArco.toFixed(0) + '%' : '-' },
    { k: 'ocf', t: 'OC.F', g: 'of', num: p => p.ocasionesFalladas, r: p => p.ocasionesFalladas },
    { k: 'a', t: 'A', g: 'of', num: p => p.asistencias, r: p => p.asistencias },
    { k: 'apj', t: 'A/PJ', g: 'of', num: p => p.aPorPJ, r: p => p.jugados ? p.aPorPJ.toFixed(2) : '-' },
    { k: 'pc', t: 'PC', g: 'of', num: p => p.pasesClave, r: p => p.pasesClave },
    { k: 'rec', t: 'REC', g: 'lu', num: p => p.rec, r: p => p.rec },
    { k: 'perd', t: 'PERD', g: 'lu', num: p => p.perd, r: p => p.perd },
    { k: 'ofe', t: 'OFE%', g: 'lu', num: p => p.ofePct, r: p => p.duelOfeTot ? p.ofePct.toFixed(0) + '%' : '-' },
    { k: 'def', t: 'DEF%', g: 'lu', num: p => p.defPct, r: p => p.duelDefTot ? p.defPct.toFixed(0) + '%' : '-' },
    { k: 'ofei', t: 'OFE-i%', g: 'lu', num: p => p.ofeIndPct, r: p => p.duelOfeIndTot ? p.ofeIndPct.toFixed(0) + '%' : '-' },
    { k: 'defi', t: 'DEF-i%', g: 'lu', num: p => p.defIndPct, r: p => p.duelDefIndTot ? p.defIndPct.toFixed(0) + '%' : '-' },
    { k: 'fc', t: 'FC', g: 'dis', num: p => p.faltasCom, r: p => p.faltasCom },
    { k: 'fr', t: 'FR', g: 'dis', num: p => p.faltasRec, r: p => p.faltasRec },
    { k: 'am', txt: 'Amarillas', t: <Icono nombre="tarjeta" size={14} />, g: 'dis', num: p => p.amarillas, r: p => p.amarillas },
    { k: 'ro', txt: 'Rojas', t: <Icono nombre="tarjeta" color="roja" size={14} />, g: 'dis', num: p => p.rojas, r: p => p.rojas },
    { k: 'sanc', t: 'SANC', g: 'dis', num: p => p.sancPend, r: p => p.sancPend || '-' },
    { k: 'rat', t: 'RATING', g: 'imp', num: p => p.ratingProm, r: p => p.ratingCount ? p.ratingProm.toFixed(1) : '-' },
    { k: 'pm', t: '+/-', g: 'imp', num: p => p.pmProm, r: p => { const v = p.pmProm; return (v > 0 ? '+' : '') + v.toFixed(1); } },
  ];

  const COLS_ARQ = [
    { k: 'cit', t: 'CIT', g: 'part', r: p => p.citados },
    { k: 'pj', t: 'PJ', g: 'part', r: p => p.jugados },
    { k: 'min', t: 'MIN', g: 'part', r: p => p.minutos },
    { k: 'grec', t: 'G.REC', g: 'arq', r: p => p.golesRecibidos },
    { k: 'ataj', t: 'ATAJ', g: 'arq', r: p => p.atajadas },
    { k: 'pataj', t: '%ATAJ', g: 'arq', r: p => (p.atajadas + p.golesRecibidos) > 0 ? p.pctAtajadas.toFixed(0) + '%' : '-' },
    { k: 'xgrec', t: 'xG REC', g: 'arq', r: p => p.xgRecibido.toFixed(1) },
    { k: 'gevit', t: 'G.EVIT', g: 'arq', r: p => (p.golesEvitables > 0 ? '+' : '') + p.golesEvitables.toFixed(1) },
    { k: 'rat', t: 'RATING', g: 'imp', r: p => p.ratingCount ? p.ratingProm.toFixed(1) : '-' },
  ];

  // Corridas de grupos consecutivos -> colSpan de la fila de encabezado superior
  const grupoRuns = [];
  COLS.forEach(c => {
    const last = grupoRuns[grupoRuns.length - 1];
    if (last && last.g === c.g) last.span++;
    else grupoRuns.push({ g: c.g, span: 1 });
  });

  const ordenar = (lista) => {
    const col = COLS.find(c => c.k === sortKey);
    const fn = col ? col.num : (p => p.minutos);
    const arr = [...lista].sort((a, b) => {
      const va = fn(a), vb = fn(b);
      if (typeof va === 'string' || typeof vb === 'string') return sortDir === 'asc' ? String(va).localeCompare(String(vb)) : String(vb).localeCompare(String(va));
      return sortDir === 'asc' ? va - vb : vb - va;
    });
    return arr;
  };

  const aplicarFiltrosVista = (lista) => {
    let l = lista;
    if (soloConMinutos) l = l.filter(p => p.minutos > 0);
    if (busqueda.trim()) {
      const q = busqueda.trim().toLowerCase();
      l = l.filter(p => `${p.nombre || ''} ${p.apellido || ''}`.toLowerCase().includes(q));
    }
    return ordenar(l);
  };

  // aplicarFiltrosVista se arma en cada render: la lista se calcula en el momento (es barata).
  const filasCampo = aplicarFiltrosVista(jugadoresProc);
  const filasArqueros = useMemo(() => {
    let l = arquerosProc;
    if (soloConMinutos) l = l.filter(p => p.minutos > 0);
    if (busqueda.trim()) { const q = busqueda.trim().toLowerCase(); l = l.filter(p => `${p.nombre || ''} ${p.apellido || ''}`.toLowerCase().includes(q)); }
    return [...l].sort((a, b) => b.minutos - a.minutos);
  }, [arquerosProc, soloConMinutos, busqueda]);

  /* ---------- destacados ---------- */
  /* Los partidos del equipo en el filtro se toman del que más jugó: la lista
     de partidos también trae los que todavía no se jugaron. */
  const minimoDestacado = useMemo(() => {
    const partidosEquipo = Math.max(0, ...[...jugadoresProc, ...arquerosProc].map(p => p.jugados || 0));
    return { partidos: partidosEquipo, minimo: minimoPartidosDestacado(partidosEquipo) };
  }, [jugadoresProc, arquerosProc]);

  const destacados = useMemo(() => {
    const conMin = jugadoresProc.filter(p => p.jugados > 0);
    if (conMin.length === 0) return [];
    const regulares = conMin.filter(p => p.jugados >= minimoDestacado.minimo);
    const pick = (arr, fn) => [...arr].sort((a, b) => fn(b) - fn(a))[0];
    const d = [];
    const goleador = pick(conMin, p => p.goles);
    // `valor` y `unidad` van separados para la placa, que los muestra con
    // distinto tamaño; `v` es el mismo texto armado para la pantalla.
    if (goleador && goleador.goles > 0) d.push({ ico: 'pelota', t: 'GOLEADOR', n: goleador, v: `${goleador.goles} goles`, valor: goleador.goles, unidad: 'GOLES' });
    const minutos = pick(conMin, p => p.minutos);
    if (minutos) d.push({ ico: 'cronometro', t: 'MÁS MINUTOS', n: minutos, v: `${minutos.minutos}'`, valor: `${minutos.minutos}'`, unidad: '' });
    const asist = pick(conMin, p => p.asistencias);
    if (asist && asist.asistencias > 0) d.push({ ico: 'asistencia', t: 'MÁS ASISTENCIAS', n: asist, v: `${asist.asistencias} asist.`, valor: asist.asistencias, unidad: 'ASIST.' });
    const muro = pick(regulares.filter(p => p.duelDefTot >= 5), p => p.defPct);
    if (muro) d.push({ ico: 'escudo', t: 'MURO DEFENSIVO', n: muro, v: `${muro.defPct.toFixed(0)}% duelos`, valor: `${muro.defPct.toFixed(0)}%`, unidad: 'DUELOS' });
    const fig = pick(regulares.filter(p => p.ratingCount >= 2), p => p.ratingProm);
    if (fig) d.push({ ico: 'estrella', t: 'MEJOR RATING', n: fig, v: fig.ratingProm.toFixed(1), valor: fig.ratingProm.toFixed(1), unidad: '' });
    return d.slice(0, 5);
  }, [jugadoresProc, minimoDestacado]);

  /* ---------- placa del plantel ---------- */
  /* Respeta categoría, torneo y rueda, como el resto de la pantalla. La
     búsqueda y "solo con minutos" no: son para mirar la tabla, no cambian
     qué plantel es. */
  const datosPlaca = useMemo(() => {
    const todos = [...jugadoresProc, ...arquerosProc];
    const usados = todos.filter(p => p.jugados > 0);
    if (usados.length === 0) return null;
    const suma = (fn) => todos.reduce((a, p) => a + (Number(fn(p)) || 0), 0);
    const nombre = (p) => `${p.apellido ? p.apellido.toUpperCase() : ''} ${p.nombre || ''}`.trim();
    return {
      club: datosDelClub(perfil),
      info: {
        categoria: filtroCategoria === 'Todas' ? 'TODAS LAS CATEGORÍAS' : String(filtroCategoria).toUpperCase(),
        torneo: filtroTorneo === 'Todos' ? 'TEMPORADA'
          : String(torneosDisponibles.find(t => t.id === filtroTorneo)?.nombre || torneoElegido?.nombre || 'TORNEO').toUpperCase(),
        rueda: filtroRueda === 1 ? '1RA RUEDA' : filtroRueda === 2 ? '2DA RUEDA' : null,
      },
      totales: {
        jugadores: usados.length,
        goles: suma(p => p.goles),
        asistencias: suma(p => p.asistencias),
        recuperaciones: suma(p => p.rec),
      },
      destacados: destacados.map(d => ({
        etiqueta: d.t, nombre: nombre(d.n), foto: d.n.foto || null, valor: d.valor, unidad: d.unidad,
      })),
      ranking: [...usados].sort((a, b) => b.minutos - a.minutos).map(p => ({
        dorsal: p.dorsal, nombre: nombre(p), pj: p.jugados, min: p.minutos,
        g: p.goles, a: p.asistencias, rat: p.ratingCount ? p.ratingProm.toFixed(1) : null,
      })),
    };
  }, [jugadoresProc, arquerosProc, destacados, perfil, filtroCategoria, filtroTorneo, filtroRueda, torneoElegido, torneosDisponibles]);

  const setSort = (k) => {
    if (sortKey === k) setSortDir(d => d === 'desc' ? 'asc' : 'desc');
    else { setSortKey(k); setSortDir('desc'); }
  };

  const nombreCompleto = (p) => `${p.apellido ? p.apellido.toUpperCase() : ''} ${p.nombre || ''}`.trim();
  const colorRating = (v) => v >= 7 ? '#00ff88' : v >= 6 ? 'var(--accent)' : v > 0 ? '#ef4444' : 'var(--text-dim)';

  /* ---------- EXPORTAR A CSV PARA CANVA ---------- */
  const exportarCSV = () => {
    // Tomamos exactamente lo que se está mostrando en pantalla (respeta los filtros)
    const dataAExportar = [...filasCampo, ...filasArqueros];
    
    if (dataAExportar.length === 0) {
      alert('No hay datos para exportar con los filtros actuales.');
      return;
    }

    // Mapeo exhaustivo de tooooodas las columnas de la interfaz
    const columnasCSV = [
      // IDENTIDAD
      { header: 'Dorsal', fn: p => p.dorsal ?? '' },
      { header: 'NombreCompleto', fn: p => nombreCompleto(p) },
      { header: 'Nombre', fn: p => p.nombre || '' },
      { header: 'Apellido', fn: p => p.apellido || '' },
      { header: 'Posicion', fn: p => p.posicion || '' },
      { header: 'Categoria', fn: p => p.categoria || '' },
      
      // PARTICIPACIÓN
      { header: 'Citados', fn: p => p.citados },
      { header: 'PJ', fn: p => p.jugados },
      { header: 'Titular', fn: p => p.titularidades },
      { header: 'Ingresos', fn: p => p.ingresos },
      { header: 'Minutos', fn: p => p.minutos },
      { header: 'Participacion %', fn: p => p.partPct.toFixed(1) },
      { header: 'PctMinutos', fn: p => p.citados ? p.pctMin : 0 },

      // OFENSIVA
      { header: 'Goles', fn: p => p.goles },
      { header: 'GolesPorPJ', fn: p => p.jugados ? p.gPorPJ : 0 },
      { header: 'xG', fn: p => p.xg },
      { header: 'GolesMenosxG', fn: p => p.goles - p.xg },
      { header: 'Remates', fn: p => p.remates },
      { header: 'PctArco', fn: p => p.remates ? p.pctArco : 0 },
      { header: 'OcasionesFalladas', fn: p => p.ocasionesFalladas },
      { header: 'Asistencias', fn: p => p.asistencias },
      { header: 'AsistenciasPorPJ', fn: p => p.jugados ? p.aPorPJ : 0 },
      { header: 'PasesClave', fn: p => p.pasesClave },

      // DUELOS
      { header: 'Recuperaciones', fn: p => p.rec },
      { header: 'Perdidas', fn: p => p.perd },
      { header: 'OfePct', fn: p => p.duelOfeTot > 0 ? p.ofePct : 0 },
      { header: 'DefPct', fn: p => p.duelDefTot > 0 ? p.defPct : 0 },
      { header: 'OfeIndPct', fn: p => p.duelOfeIndTot > 0 ? p.ofeIndPct : 0 },
      { header: 'DefIndPct', fn: p => p.duelDefIndTot > 0 ? p.defIndPct : 0 },

      // DISCIPLINA
      { header: 'FaltasCometidas', fn: p => p.faltasCom },
      { header: 'FaltasRecibidas', fn: p => p.faltasRec },
      { header: 'Amarillas', fn: p => p.amarillas },
      { header: 'Rojas', fn: p => p.rojas },
      { header: 'SancionesPendientes', fn: p => p.sancPend || 0 },

      // IMPACTO
      { header: 'Rating', fn: p => p.ratingCount ? p.ratingProm : '' },
      { header: 'PlusMinus', fn: p => p.pmPartidos > 0 ? p.pmProm : '' },

      // ARQUEROS (Se llena con 0/vacío para jugadores de campo)
      { header: 'GolesRecibidos', fn: p => esArquero(p.posicion) ? p.golesRecibidos : '' },
      { header: 'Atajadas', fn: p => esArquero(p.posicion) ? p.atajadas : '' },
      { header: 'PctAtajadas', fn: p => esArquero(p.posicion) && (p.atajadas + p.golesRecibidos) > 0 ? p.pctAtajadas : '' },
      { header: 'xGRecibido', fn: p => esArquero(p.posicion) ? p.xgRecibido : '' },
      { header: 'GolesEvitados', fn: p => esArquero(p.posicion) ? p.golesEvitables : '' },
    ];

    const filasCSV = [];
    
    // 1. Cabeceras
    filasCSV.push(columnasCSV.map(c => c.header).join(','));

    // 2. Datos
    dataAExportar.forEach(p => {
      const fila = columnasCSV.map(c => {
        let valor = c.fn(p);
        if (valor === undefined || valor === null) valor = '';
        else if (typeof valor === 'number') {
          // Si tiene decimales, lo dejamos a 2 (salvo que sea un int limpio)
          valor = Number.isInteger(valor) ? valor : valor.toFixed(2);
        }
        // Escapamos por si hay comas o caracteres raros en los textos
        return `"${String(valor).replace(/"/g, '""')}"`;
      });
      filasCSV.push(fila.join(','));
    });

    const contenidoCSV = filasCSV.join('\n');
    // Le clavamos el BOM para que Excel/Canva lean bien los tildes y eñes
    const blob = new Blob(['\ufeff' + contenidoCSV], { type: 'text/csv;charset=utf-8;' });
    const url = URL.createObjectURL(blob);
    
    const link = document.createElement('a');
    link.href = url;
    
    // Nombre del archivo dinámico según la categoría y el torneo elegido
    const nombreCat = filtroCategoria === 'Todas' ? 'Todas' : filtroCategoria;
    link.setAttribute('download', `Plantel_Stats_${nombreCat}.csv`);
    
    document.body.appendChild(link);
    link.click();
    document.body.removeChild(link);
  };

  if (!clubId) return <div style={{ textAlign: 'center', marginTop: '50px', color: '#ef4444' }}>Elegí un club para ver el resumen del plantel.</div>;

  return (
    <div className={enPrueba ? 'rpm rpm-leg' : undefined} style={{ paddingBottom: '80px', maxWidth: '1300px', margin: '0 auto', animation: 'fadeIn 0.3s' }}>
      {enPrueba && (
        <AnalisisModerno titulo="Resumen plantel" sub="Todo lo que se cargó en vivo, jugador por jugador. Tocá una fila para abrir su perfil."
          acciones={<>
            <BotonExplicar explicar={explicar} cambiar={cambiarExplicar} />
            <button type="button" className="m-btn m-btn-s" onClick={exportarCSV}><Icono nombre="descargar" size={16} />CSV</button>
            <button type="button" className="m-btn m-btn-p" onClick={() => setVerPlaca(true)} disabled={!datosPlaca}><Icono nombre="imagen" size={16} />Placa del plantel</button>
          </>}
          filtros={<>
            <Chips rotulo="Categoría" valor={filtroCategoria} onCambiar={setFiltroCategoria}
              opciones={[...(misCategorias.length === 1 ? [] : [['Todas', 'Todas']]), ...categoriasDisponibles.map((c) => [c, c])]} />
            <Lista rotulo="Torneo" valor={filtroTorneo} onCambiar={(v) => { setTorneoElegidoId(v); setRuedaElegida('Todas'); }}
              opciones={[['Todos', 'Todos los torneos'], ...torneosDisponibles.map((t) => [t.id, t.nombre || 'Torneo'])]} />
            {hayRuedas && <Seg rotulo="Rueda" valor={String(filtroRueda)} onCambiar={(v) => setRuedaElegida(v === 'Todas' ? 'Todas' : Number(v))} opciones={[['Todas', 'Todo el torneo'], ['1', '1ª rueda'], ['2', '2ª rueda']]} />}
            <label className="rpm-filtro rpm-filtro-ancho">
              <span className="m-rotulo">Buscar jugador</span>
              <span className="m-buscar jpm-buscar"><Icono nombre="buscar" size={16} /><input value={busqueda} onChange={(e) => setBusqueda(e.target.value)} placeholder="Apellido o nombre" /></span>
            </label>
            <Seg rotulo="Mostrar" valor={soloConMinutos ? 'si' : 'no'} onCambiar={(v) => setSoloConMinutos(v === 'si')} opciones={[['no', 'Todos'], ['si', 'Sólo con minutos']]} />
          </>}
          nota="Los filtros cambian los destacados, las tablas, el CSV y la placa." />
      )}
      {!enPrueba && <>
      {/* HEADER */}
      <div style={{ display: 'flex', gap: '15px', alignItems: 'center', marginBottom: '20px', flexWrap: 'wrap' }}>
        <div style={{ fontSize: '2.5rem' }}><Icono nombre="lista" size="1.2em" relleno="propio" /></div>
        <div style={{ flex: 1, minWidth: '200px' }}>
          <div className="stat-label" style={{ color: 'var(--accent)', fontSize: '1.2rem' }}>RESUMEN DE PLANTEL</div>
          <div style={{ color: 'var(--text-dim)', fontSize: '0.8rem' }}>Scouting interno · todo lo que captura el vivo, jugador por jugador.</div>
        </div>
      </div>

      {/* CONTROLES */}
      <div className="bento-card" style={{ display: 'flex', gap: '20px', alignItems: 'flex-end', marginBottom: '20px', flexWrap: 'wrap' }}>
        <div>
          <div className="stat-label" style={{ marginBottom: '8px' }}>CATEGORÍA</div>
          <select value={filtroCategoria} onChange={e => setFiltroCategoria(e.target.value)} style={selectStyle}>
            {!(misCategorias.length > 0 && misCategorias.length === 1) && <option value="Todas">TODAS LAS CATEGORÍAS</option>}
            {categoriasDisponibles.map(c => <option key={c} value={c}>{c.toUpperCase()}</option>)}
          </select>
        </div>
        <div>
          <div className="stat-label" style={{ marginBottom: '8px' }}>TORNEO</div>
          <select value={filtroTorneo} onChange={e => { setTorneoElegidoId(e.target.value); setRuedaElegida('Todas'); }} style={selectStyle}>
            <option value="Todos">TODOS LOS TORNEOS</option>
            {torneosDisponibles.map(t => <option key={t.id} value={t.id}>{(t.nombre || 'TORNEO').toUpperCase()}</option>)}
          </select>
        </div>
        {hayRuedas && (
          <div>
            <div className="stat-label" style={{ marginBottom: '8px' }}>RUEDA</div>
            <select
              value={filtroRueda}
              onChange={e => setRuedaElegida(e.target.value === 'Todas' ? 'Todas' : Number(e.target.value))}
              style={selectStyle}
            >
              <option value="Todas">TODO EL TORNEO</option>
              <option value="1">PRIMERA RUEDA</option>
              <option value="2">SEGUNDA RUEDA</option>
            </select>
          </div>
        )}
        <div style={{ flex: 1, minWidth: '180px' }}>
          <div className="stat-label" style={{ marginBottom: '8px' }}>BUSCAR JUGADOR</div>
          <input value={busqueda} onChange={e => setBusqueda(e.target.value)} placeholder="Apellido o nombre..." style={inputIndustrial} />
        </div>
        <button onClick={() => setSoloConMinutos(v => !v)} className="btn-secondary" style={{ padding: '12px 16px', fontWeight: 800, fontSize: '0.8rem', borderColor: 'var(--border)', color: soloConMinutos ? 'var(--accent)' : 'var(--text-dim)' }}>
          {soloConMinutos && <Icono nombre="listo" size="1.1em" style={{ marginRight: 4 }} />}SOLO CON MINUTOS
        </button>
        <button onClick={exportarCSV} style={{ padding: '12px 16px', fontWeight: 800, fontSize: '0.8rem', backgroundColor: 'var(--accent)', color: 'var(--bg)', border: 'none', borderRadius: '4px', cursor: 'pointer' }}>
          <Icono nombre="descargar" size="1.2em" relleno="propio" style={{ marginRight: 6 }} />EXPORTAR CSV
        </button>
        <button onClick={() => setVerPlaca(true)} disabled={!datosPlaca} className="btn-secondary"
          style={{ padding: '12px 16px', fontWeight: 800, fontSize: '0.8rem', borderColor: 'var(--accent)', color: 'var(--accent)', opacity: datosPlaca ? 1 : 0.45 }}>
          <Icono nombre="imagen" size="1.2em" style={{ marginRight: 6 }} />PLACA DEL PLANTEL
        </button>
      </div>

      </>}
      {loading ? (
        <div style={{ textAlign: 'center', padding: '50px', color: 'var(--text-dim)' }}>
          Procesando datos del plantel…
          {avance.total > 0 && (
            <div style={{ marginTop: '14px', fontSize: '0.75rem', fontFamily: MONO, letterSpacing: '0.08em' }}>
              {avance.traidas.toLocaleString('es-AR')} de {avance.total.toLocaleString('es-AR')} acciones
            </div>
          )}
        </div>
      ) : (
        <>
          {/* DESTACADOS */}
          {destacados.length > 0 && (
            <div style={{ marginBottom: '25px' }}>
            <Expl on={ex}>Los que más se destacan en cada rubro con estos filtros. Tocá cualquier fila de las tablas de abajo para abrir el perfil del jugador.</Expl>
            <div style={{ display: 'grid', gridTemplateColumns: 'repeat(auto-fit, minmax(min(170px, 100%), 1fr))', gap: '12px' }}>
              {destacados.map((d, i) => (
                <div key={i} className="bento-card" style={{ padding: '14px', borderLeft: '3px solid var(--accent)' }}>
                  <div className="stat-label" style={{ fontSize: '0.6rem' }}><Icono nombre={d.ico} size="1.3em" relleno="propio" style={{ marginRight: 5 }} />{d.t}</div>
                  <div style={{ fontSize: '0.95rem', fontWeight: 900, color: 'var(--text)', marginTop: '6px', whiteSpace: 'nowrap', overflow: 'hidden', textOverflow: 'ellipsis' }}>{nombreCompleto(d.n)}</div>
                  <div style={{ fontSize: '0.8rem', color: 'var(--accent)', fontWeight: 800, fontFamily: MONO }}>{d.v}</div>
                </div>
              ))}
            </div>
            <div style={{ fontSize: '0.68rem', color: 'var(--text-dim)', marginTop: '8px' }}>
              Muro defensivo y mejor rating: sólo jugadores con {minimoDestacado.minimo} partidos jugados o más
              {minimoDestacado.partidos > 0 && ` (el equipo lleva ${minimoDestacado.partidos} en este filtro)`}.
            </div>
            </div>
          )}

          {/* TABLA DE CAMPO */}
          <TablaResponsive
            filas={filasCampo}
            columnas={COLS}
            colsClave={['rat', 'g', 'a', 'min']}
            grupos={GRUPOS}
            gruposLabel={GRUPO_LABEL}
            titulo="JUGADORES DE CAMPO"
            getId={(p) => p.id}
            getTitulo={(p) => nombreCompleto(p)}
            getSubtitulo={(p) => `${p.dorsal ?? '-'} · ${(p.posicion || 'S/P')} · ${p.categoria || ''}`}
            onRowClick={(p) => navigate('/jugador', { state: { jugadorId: p.id } })}
            sortKey={sortKey}
            sortDir={sortDir}
            onSort={setSort}
            renderBadges={(p) => (<>
              {filtroCategoria !== 'Todas' && p.categoria !== filtroCategoria && <span title={`Invitado desde ${p.categoria || '-'}`} style={{ fontSize: '0.55rem', background: 'rgba(168,85,247,0.15)', color: '#a855f7', padding: '1px 5px', borderRadius: '3px', fontWeight: 800 }}>INV</span>}
              {p.aptoVencido && <span title="Apto vencido"><Icono nombre="aviso" size="1.2em" relleno="propio" /></span>}
              {p.sancPend > 0 && <span title="Sancionado"><Icono nombre="prohibido" size="1.2em" relleno="propio" /></span>}
            </>)}
            colorCelda={(p, col) => {
              if (col.k === 'rat') return colorRating(p.ratingProm);
              if (col.k === 'pm') return p.pmProm > 0 ? '#00ff88' : (p.pmProm < 0 ? '#ef4444' : 'var(--text)');
              if (col.k === 'gxg') return (p.goles - p.xg) >= 0 ? '#00ff88' : '#ef4444';
              if (['cit', 'pos', 'cat', 'perd'].includes(col.k)) return 'var(--text-dim)';
              if (col.g === 'imp' || col.g === 'of') return GRUPOS[col.g];
              return 'var(--text)';
            }}
          >
          <div className="bento-card" style={{ overflowX: 'auto', padding: '10px' }}>
            <div style={{ display: 'flex', alignItems: 'center', justifyContent: 'space-between', padding: '8px 6px 14px', flexWrap: 'wrap', gap: '10px' }}>
              <span className="stat-label" style={{ color: 'var(--accent)' }}>JUGADORES DE CAMPO ({filasCampo.length})</span>
              <Expl on={ex} style={{ flexBasis: '100%', order: 9, margin: 0 }}>Una fila por jugador con todo lo cargado en vivo. Tocá un encabezado para ordenar y "Qué significa cada columna" para ver qué mide cada una. Rating: nota de 1 a 10 por partido (6 = normal).</Expl>
              <button onClick={() => setMostrarGlosario(v => !v)} title="Qué significa cada columna"
                style={{ display: 'flex', alignItems: 'center', gap: '6px', background: mostrarGlosario ? 'var(--accent)' : 'transparent', color: mostrarGlosario ? 'var(--bg)' : 'var(--accent)', border: '1px solid var(--accent)', borderRadius: '20px', padding: '5px 12px', cursor: 'pointer', fontWeight: 800, fontSize: '0.7rem' }}>
                <Icono nombre="info" size={16} relleno="propio" />
                {mostrarGlosario ? 'OCULTAR REFERENCIAS' : 'QUÉ SIGNIFICA CADA COLUMNA'}
              </button>
            </div>

            {mostrarGlosario && (
              <div style={{ background: 'var(--panel)', border: '1px solid var(--border)', borderRadius: '8px', padding: '16px', marginBottom: '16px', display: 'grid', gridTemplateColumns: 'repeat(auto-fit, minmax(min(230px, 100%), 1fr))', gap: '16px' }}>
                {GLOSARIO.map(sec => (
                  <div key={sec.g}>
                    <div style={{ fontSize: '0.68rem', fontWeight: 900, color: GRUPOS[sec.g] || '#a855f7', marginBottom: '7px', letterSpacing: '0.5px' }}>{GRUPO_LABEL[sec.g]}</div>
                    {sec.items.map(([a, d]) => (
                      <div key={d} style={{ display: 'flex', gap: '8px', fontSize: '0.72rem', marginBottom: '4px' }}>
                        <span style={{ fontFamily: MONO, color: 'var(--text)', fontWeight: 800, minWidth: '54px', flexShrink: 0 }}>{a}</span>
                        <span style={{ color: 'var(--text-dim)' }}>{d}</span>
                      </div>
                    ))}
                  </div>
                ))}
              </div>
            )}

            <table style={{ width: '100%', borderCollapse: 'collapse', fontSize: '0.78rem', minWidth: '1100px' }}>
              <thead>
                <tr style={{ background: 'var(--bg)' }}>
                  <th rowSpan={2} style={{ ...thSticky, textAlign: 'left', verticalAlign: 'bottom' }}>JUGADOR</th>
                  {grupoRuns.map((r, i) => (
                    <th key={i} colSpan={r.span} style={{ textAlign: 'center', padding: '7px 6px', fontSize: '0.62rem', fontWeight: 900, letterSpacing: '0.5px', color: GRUPOS[r.g], borderLeft: i > 0 ? '1px solid var(--border)' : 'none', borderBottom: '1px solid var(--border)' }}>
                      {GRUPO_LABEL[r.g]}
                    </th>
                  ))}
                </tr>
                <tr style={{ borderBottom: '2px solid var(--border)', background: 'var(--bg)' }}>
                  {COLS.map((c, i) => (
                    <th key={c.k} onClick={() => setSort(c.k)} title="Ordenar"
                      style={{ ...thBase, color: GRUPOS[c.g], background: sortKey === c.k ? 'var(--panel)' : 'var(--bg)', borderLeft: (i > 0 && COLS[i - 1].g !== c.g) ? '1px solid var(--border)' : 'none' }}>
                      {c.t}{sortKey === c.k && <Icono nombre={sortDir === 'desc' ? 'expandir' : 'contraer'} size="1em" style={{ marginLeft: 2 }} />}
                    </th>
                  ))}
                </tr>
              </thead>
              <tbody>
                {filasCampo.length === 0 ? (
                  <tr><td colSpan={COLS.length + 1} style={{ textAlign: 'center', padding: '30px', color: 'var(--text-dim)' }}>No hay jugadores con esos filtros.</td></tr>
                ) : filasCampo.map(p => (
                  <tr key={p.id} style={{ borderBottom: '1px solid var(--border)' }}>
                    <td style={{ ...tdSticky }}>
                      <span onClick={() => navigate('/jugador', { state: { jugadorId: p.id } })}
                        style={{ cursor: 'pointer', color: '#3b82f6', fontWeight: 800, display: 'flex', alignItems: 'center', gap: '6px' }}>
                        <span style={{ color: 'var(--text-dim)', fontFamily: MONO, fontSize: '0.7rem' }}>{p.dorsal ?? '-'}</span>
                        {nombreCompleto(p)}
                        {filtroCategoria !== 'Todas' && p.categoria !== filtroCategoria && <span title={`Invitado desde ${p.categoria || '-'}`} style={{ fontSize: '0.55rem', background: 'rgba(168,85,247,0.15)', color: '#a855f7', padding: '1px 5px', borderRadius: '3px', fontWeight: 800 }}>INV</span>}
                        {p.aptoVencido && <span title="Apto vencido"><Icono nombre="aviso" size="1.2em" relleno="propio" /></span>}
                        {p.sancPend > 0 && <span title="Sancionado"><Icono nombre="prohibido" size="1.2em" relleno="propio" /></span>}
                      </span>
                    </td>
                    {COLS.map(c => {
                      let color = 'var(--text)';
                      if (c.k === 'rat') color = colorRating(p.ratingProm);
                      else if (c.k === 'pm') color = p.pmProm > 0 ? '#00ff88' : (p.pmProm < 0 ? '#ef4444' : 'var(--text)');
                      else if (c.k === 'gxg') color = (p.goles - p.xg) >= 0 ? '#00ff88' : '#ef4444';
                      else if (['cit', 'pos', 'cat', 'perd'].includes(c.k)) color = 'var(--text-dim)';
                      else if (c.g === 'imp' || c.g === 'of') color = GRUPOS[c.g];
                      return <td key={c.k} style={{ ...tdBase, color, fontFamily: MONO }}>{c.r(p)}</td>;
                    })}
                  </tr>
                ))}
              </tbody>
            </table>
          </div>
          </TablaResponsive>

          {/* TABLA DE ARQUEROS */}
          {filasArqueros.length > 0 && (
            <TablaResponsive
              filas={filasArqueros}
              columnas={COLS_ARQ}
              colsClave={['rat', 'pataj', 'grec', 'ataj']}
              grupos={GRUPOS}
              gruposLabel={GRUPO_LABEL}
              titulo={<><Icono nombre="arquero" size="1.2em" relleno="propio" style={{ marginRight: 6 }} />ARQUEROS</>}
              getId={(p) => p.id}
              getTitulo={(p) => nombreCompleto(p)}
              getSubtitulo={(p) => `${p.dorsal ?? '-'} · ${(p.posicion || 'Arquero')}`}
              onRowClick={(p) => navigate('/jugador', { state: { jugadorId: p.id } })}
              colorCelda={(p, col) => {
                if (col.k === 'rat') return colorRating(p.ratingProm);
                if (col.k === 'grec') return '#ef4444';
                if (col.k === 'ataj') return '#00ff88';
                if (col.k === 'pataj') return '#0ea5e9';
                if (col.k === 'xgrec') return '#c084fc';
                if (col.k === 'gevit') return p.golesEvitables >= 0 ? '#00ff88' : '#ef4444';
                return 'var(--text)';
              }}
            >
            <div className="bento-card" style={{ overflowX: 'auto', padding: '10px', marginTop: '25px' }}>
              <div className="stat-label" style={{ padding: '8px 6px 14px', color: '#a855f7' }}><Icono nombre="arquero" size="1.2em" relleno="propio" style={{ marginRight: 6 }} />ARQUEROS ({filasArqueros.length})</div>
              <table style={{ width: '100%', borderCollapse: 'collapse', fontSize: '0.78rem', minWidth: '700px' }}>
                <thead>
                  <tr style={{ borderBottom: '2px solid var(--border)', background: 'var(--bg)', color: 'var(--text-dim)' }}>
                    <th style={{ ...thBase, textAlign: 'left' }}>ARQUERO</th>
                    <th style={thBase}>CIT</th><th style={thBase}>PJ</th><th style={thBase}>MIN</th>
                    <th style={{ ...thBase, color: '#ef4444' }}>G.REC</th>
                    <th style={{ ...thBase, color: '#00ff88' }}>ATAJ</th>
                    <th style={{ ...thBase, color: '#0ea5e9' }}>%ATAJ</th>
                    <th style={{ ...thBase, color: '#c084fc' }}>xG REC</th>
                    <th style={{ ...thBase, color: '#fbbf24' }}>G.EVIT</th>
                    <th style={{ ...thBase, color: '#a855f7' }}>RATING</th>
                  </tr>
                </thead>
                <tbody>
                  {filasArqueros.map(p => (
                    <tr key={p.id} style={{ borderBottom: '1px solid var(--border)' }}>
                      <td style={{ ...tdBase, textAlign: 'left' }}>
                        <span onClick={() => navigate('/jugador', { state: { jugadorId: p.id } })} style={{ cursor: 'pointer', color: '#3b82f6', fontWeight: 800 }}>
                          <span style={{ color: 'var(--text-dim)', fontFamily: MONO, fontSize: '0.7rem', marginRight: '6px' }}>{p.dorsal ?? '-'}</span>{nombreCompleto(p)}
                        </span>
                      </td>
                      <td style={{ ...tdBase, color: 'var(--text-dim)', fontFamily: MONO }}>{p.citados}</td>
                      <td style={{ ...tdBase, fontFamily: MONO }}>{p.jugados}</td>
                      <td style={{ ...tdBase, fontFamily: MONO }}>{p.minutos}</td>
                      <td style={{ ...tdBase, color: '#ef4444', fontFamily: MONO }}>{p.golesRecibidos}</td>
                      <td style={{ ...tdBase, color: '#00ff88', fontFamily: MONO }}>{p.atajadas}</td>
                      <td style={{ ...tdBase, color: '#0ea5e9', fontFamily: MONO }}>{(p.atajadas + p.golesRecibidos) > 0 ? p.pctAtajadas.toFixed(0) + '%' : '-'}</td>
                      <td style={{ ...tdBase, color: '#c084fc', fontFamily: MONO }}>{p.xgRecibido.toFixed(1)}</td>
                      <td style={{ ...tdBase, color: p.golesEvitables >= 0 ? '#00ff88' : '#ef4444', fontFamily: MONO }}>{(p.golesEvitables > 0 ? '+' : '') + p.golesEvitables.toFixed(1)}</td>
                      <td style={{ ...tdBase, color: colorRating(p.ratingProm), fontFamily: MONO, fontWeight: 900 }}>{p.ratingCount ? p.ratingProm.toFixed(1) : '-'}</td>
                    </tr>
                  ))}
                </tbody>
              </table>
            </div>
            </TablaResponsive>
          )}

          <div style={{ marginTop: '15px', fontSize: '0.7rem', color: 'var(--text-dim)', lineHeight: 1.5 }}>
            Tocá cualquier columna para ordenar · el botón <strong style={{ color: 'var(--accent)' }}>!</strong> de arriba explica qué significa cada una.
          </div>
        </>
      )}

      <ModalPlaca
        abierto={verPlaca && !!datosPlaca}
        onCerrar={() => setVerPlaca(false)}
        nombreArchivo={`plantel-${datosPlaca?.club.nombre || 'club'}`}
      >
        {(formato) => <PlacaPlantel datos={datosPlaca} formato={formato} />}
      </ModalPlaca>
    </div>
  );
}

/* ---------- glosario de columnas (para el botón !) ---------- */
const GLOSARIO = [
  { g: 'id', items: [['#', 'Dorsal'], ['POS', 'Posición'], ['CAT', 'Categoría a la que pertenece']] },
  { g: 'part', items: [['CIT', 'Partidos en los que fue citado (está en la planilla)'], ['PJ', 'Partidos jugados (tuvo minutos)'], ['TIT', 'Veces que arrancó de titular'], ['ING', 'Veces que ingresó de cambio'], ['MIN', 'Minutos totales jugados'], ['%MIN', '% de minutos sobre los partidos disponibles (citados × 40′)'], ['PART%', 'Participación: % promedio de las acciones del partido que ocurrieron con el jugador en cancha. No depende del cronómetro.']] },
  { g: 'of', items: [['G', 'Goles'], ['G/PJ', 'Goles por partido jugado'], ['xG', 'Goles esperados: la calidad de sus remates'], ['G-xG', 'Goles menos xG (+ define de más, − de menos)'], ['REM', 'Remates totales'], ['%ARCO', '% de remates que fueron al arco'], ['OC.F', 'Ocasiones falladas'], ['A', 'Asistencias'], ['A/PJ', 'Asistencias por partido jugado'], ['PC', 'Pases clave']] },
  { g: 'lu', items: [['REC', 'Recuperaciones'], ['PERD', 'Pérdidas'], ['OFE%', '% de duelos ofensivos ganados (con pelota)'], ['DEF%', '% de duelos defensivos ganados (con pelota)'], ['OFE-i%', '% de duelos ofensivos indirectos ganados (sin pelota)'], ['DEF-i%', '% de duelos defensivos indirectos ganados (sin pelota)']] },
  { g: 'dis', items: [['FC', 'Faltas cometidas'], ['FR', 'Faltas recibidas'], [<Icono key="am" nombre="tarjeta" size="1.2em" />, 'Tarjetas amarillas'], [<Icono key="ro" nombre="tarjeta" color="roja" size="1.2em" />, 'Tarjetas rojas'], ['SANC', 'Fechas de sanción pendientes']] },
  { g: 'imp', items: [['RATING', 'Rating promedio (motor de puntuación por partido)'], ['+/-', 'Diferencia de gol promedio con el jugador en cancha']] },
  { g: 'arq', items: [['G.REC', 'Goles recibidos'], ['ATAJ', 'Atajadas'], ['%ATAJ', '% de atajadas sobre remates al arco'], ['xG REC', 'xG recibido (peligro enfrentado)'], ['G.EVIT', 'Goles evitados: xG recibido − goles recibidos']] },
];

/* ---------- estilos ---------- */
const selectStyle = { padding: '10px 15px', fontSize: '1rem', background: 'var(--panel)', color: 'var(--accent)', border: '1px solid var(--accent)', borderRadius: '6px', outline: 'none', fontWeight: 800, cursor: 'pointer', minWidth: '200px' };
const inputIndustrial = { width: '100%', padding: '12px', background: 'var(--bg)', border: '1px solid var(--border)', color: 'var(--text)', borderRadius: '4px', outline: 'none', boxSizing: 'border-box' };
const thBase = { padding: '10px 8px', textAlign: 'center', fontSize: '0.66rem', fontWeight: 800, cursor: 'pointer', whiteSpace: 'nowrap', userSelect: 'none' };
const tdBase = { padding: '9px 8px', textAlign: 'center', fontWeight: 700, whiteSpace: 'nowrap' };
const thSticky = { padding: '10px 12px', fontSize: '0.66rem', fontWeight: 800, position: 'sticky', left: 0, background: 'var(--bg)', zIndex: 2, minWidth: '170px', color: 'var(--text-dim)' };
const tdSticky = { padding: '9px 12px', textAlign: 'left', position: 'sticky', left: 0, background: 'var(--panel)', zIndex: 1, minWidth: '170px' };