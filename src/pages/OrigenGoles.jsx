import React, { useState, useEffect, useMemo, useCallback } from 'react';
import { useConfigClub, segunClub } from '../club/useConfigClub';
import { supabase } from '../supabase';
import { useAuth } from '../context/AuthContext'; 
import { calcularXGEvento } from '../analytics/xg'; 
import { TablaResponsive } from '../components/TablaResponsive';
import { ESTADOS_GOL, ORDEN_ESTADOS, analizarEstados, pct } from '../utils/estadoGoles';
import { calcularTabla, puestoDe } from '../utils/analisisTorneo';
import ModalPlaca from '../placas/ModalPlaca';
import PlacaGoles from '../placas/PlacaGoles';
import { datosDelClub, claveDeTabla } from '../placas/club';
import { fetchKeyset } from '../utils/supaPaginado';
import { 
  PieChart, Pie, Cell, Tooltip as RechartsTooltip, ResponsiveContainer, Legend,
  BarChart, Bar, XAxis, YAxis, CartesianGrid, ComposedChart, Line
} from 'recharts';
import { Icono } from '../iconos';
import { useVistaEnPrueba } from '../ui/vista';
import AnalisisModerno, { Chips, Lista, Seg, BotonExplicar } from '../ui/pantallas/AnalisisModerno';
import Expl from '../components/analisis/Expl';
import { useExplicaciones } from '../components/analisis/useExplicaciones';

const InfoBox = ({ texto }) => {
  const [abierto, setAbierto] = useState(false);

  return (
    <div 
      className="tooltip-container" 
      tabIndex="0" 
      onClick={() => setAbierto(!abierto)}
      onBlur={() => setAbierto(false)}
      style={{ display: 'inline-flex', alignItems: 'center', marginLeft: '6px', position: 'relative', cursor: 'pointer', verticalAlign: 'middle', outline: 'none' }}
    >
      <div style={{ width: '15px', height: '15px', borderRadius: '50%', background: 'var(--accent)', color: '#000', fontSize: '11px', fontWeight: '900', display: 'flex', alignItems: 'center', justifyContent: 'center' }}>!</div>
      <div className="tooltip-text" style={{ 
        visibility: abierto ? 'visible' : 'hidden', 
        opacity: abierto ? 1 : 0, 
        transition: 'all 0.2s ease-in-out',
        position: 'absolute', bottom: '130%', left: '50%', transform: 'translateX(-50%)', background: 'var(--panel)', color: 'var(--text)', padding: '10px', borderRadius: '6px', fontSize: '0.75rem', width: '220px', textAlign: 'center', border: '1px solid var(--border)', zIndex: 100, pointerEvents: 'none', boxShadow: '0 4px 10px rgba(0,0,0,0.8)', textTransform: 'none', letterSpacing: 'normal', fontWeight: 'normal', lineHeight: '1.4' 
      }}>
        {texto}
      </div>
    </div>
  );
};

function OrigenGoles() {
  const { perfil } = useAuth(); 
  
  const rol = (perfil?.rol || '').toLowerCase();
  const esCT = rol === 'ct';
  const esSuperUser = rol === 'superuser';
  const misCategorias = useMemo(() => perfil?.categorias_asignadas || [], [perfil?.categorias_asignadas]);

  const isKioscoMode = localStorage.getItem('kiosco_mode') === 'true';
  const clubId = isKioscoMode
    ? localStorage.getItem('kiosco_club_id')
    : (esSuperUser ? localStorage.getItem('club_id') : perfil?.club_id) || '';

  const [eventos, setEventos] = useState([]);
  const [jugadores, setJugadores] = useState([]);
  const [partidos, setPartidos] = useState([]);
  const [torneos, setTorneos] = useState([]);
  const [cargando, setCargando] = useState(true); 
  
  const [filtroCategoria, setFiltroCategoria] = useState(() => {
    if (misCategorias.length > 0) return misCategorias[0];
    return 'Todas';
  });
  
  const [filtroTorneo, setFiltroTorneo] = useState('');
  const [filtroEquipo, setFiltroEquipo] = useState('Propio');
  const [mostrarPlaca, setMostrarPlaca] = useState(false);
  // Rediseño en prueba: sólo lo ve el superusuario con la interfaz moderna.
  const enPrueba = useVistaEnPrueba();
  const [explicar, cambiarExplicar] = useExplicaciones();
  const ex = enPrueba && explicar;

  useEffect(() => {
    if (misCategorias.length > 0) {
      if (filtroCategoria === 'Todas' || !misCategorias.includes(filtroCategoria)) {
        setFiltroCategoria(misCategorias[0]);
      }
    }
  }, [esCT, misCategorias, filtroCategoria]);

  useEffect(() => {
    async function obtenerDatos() {
      try {
        setCargando(true);
        if (!clubId) { setPartidos([]); setJugadores([]); setEventos([]); setTorneos([]); setCargando(false); return; }
        
        /* Las cuatro lecturas son independientes —los goles se filtran por
           acción, no por partido— así que van todas juntas. Encadenadas eran
           cuatro esperas en fila antes de poder dibujar nada.

           El paginado pasa a ser por cursor. Antes usaba .range() SIN .order():
           .range() es un OFFSET, y sin un orden estable Postgres puede
           devolver la misma fila en dos páginas y perder otra. Con pocos goles
           no se notaba; pasando los mil, sí. */
        const [{ data: p }, { data: j }, { data: t }, todosLosGoles] = await Promise.all([
          /* `condicion` y `nombre_propio` hacen falta para armar la tabla del
             torneo: sin ellas no se distingue un partido nuestro de un cruce
             entre terceros y el ranking sale mal. */
          supabase.from('partidos').select('id, rival, competicion, categoria, torneo_id, estado, goles_propios, goles_rival, condicion, nombre_propio, escudo_propio, escudo_rival').eq('club_id', clubId),
          supabase.from('jugadores').select('id, nombre, apellido, dorsal').eq('club_id', clubId),
          supabase.from('torneos').select('id, nombre, categoria').eq('club_id', clubId),
          fetchKeyset(() => supabase.from('eventos').select('*')
            .eq('club_id', clubId)
            .in('accion', ['Gol', 'Remate - Gol'])),
        ]);

        setPartidos(p || []);
        setJugadores(j || []);
        setTorneos(t || []);
        setEventos(todosLosGoles);
      } catch (error) {
        console.error("Error cargando goles:", error);
      } finally {
        setCargando(false);
      }
    }
    obtenerDatos();
  }, [clubId]);

  const configClub = useConfigClub();   // orden y lista del configurador del club
  const categoriasUnicas = useMemo(() => {
    const catPartidos = [...new Set(partidos.map(p => p.categoria).filter(Boolean))];
    const lista = misCategorias.length > 0 ? catPartidos.filter(c => misCategorias.includes(c)) : catPartidos;
    return segunClub(lista, configClub, { soloLasDeDatos: true });
  }, [partidos, misCategorias, configClub]);

  const torneosFiltrados = useMemo(() => {
    if (filtroCategoria === 'Todas') return torneos;
    return torneos.filter(t => !t.categoria || t.categoria === filtroCategoria);
  }, [torneos, filtroCategoria]);

  const mapaPartidos = useMemo(() => {
    const m = new Map(); partidos.forEach(p => m.set(p.id, p)); return m;
  }, [partidos]);

  const analizarEquipo = useCallback((equipo) => {
    const vacio = { total: 0, conteoOrigen: {}, macroTactico: { Posicional: 0, Transiciones: 0, ABP: 0 }, dataEfectividadOrigen: [], dataPieOrigen: [], dataBarTiempo: [], topConexiones: [], pctAsistidos: 0, distPromedio: 0, xgTotal: 0, xgPromedio: 0, difDefinicion: 0, contextoBuckets: { Igualdad: 0, Superioridad: 0, Inferioridad: 0 }, modificadores: [], tablaGoles: [], mapaGoles: [] };
    if (!eventos || eventos.length === 0) return vacio;

    const golesFiltrados = eventos.filter(ev => {
      const partido = mapaPartidos.get(ev.id_partido);
      const pasaCat = filtroCategoria === 'Todas' || partido?.categoria === filtroCategoria;
      const pasaTor = !filtroTorneo || partido?.torneo_id === filtroTorneo;
      const pasaEq = ev.equipo === equipo;
      return pasaCat && pasaTor && pasaEq;
    });

    const conteoOrigen = {
      'Ataque Posicional': 0, 'Contraataque': 0, 'Recuperación Alta': 0, 'Error No Forzado': 0,
      'Córner': 0, 'Lateral': 0, 'Tiro Libre': 0, 'Penal / Sexta Falta': 0, '5v4 / 4v3': 0, '4v5 / 3v4': 0, 'No Especificado': 0
    };

    const statsPorOrigen = {};

    const macroTactico = { Posicional: 0, Transiciones: 0, ABP: 0 };

    const binsTiempo = {
      'PT 0-10': 0, 'PT 10-20': 0, 'PT 20+': 0,
      'ST 0-10': 0, 'ST 10-20': 0, 'ST 20+': 0
    };

    const conexiones = {};

    const contextoBuckets = { Igualdad: 0, Superioridad: 0, Inferioridad: 0 };
    const MODIFS = ['2do Palo', 'Mano a Mano', 'Punteo', 'Arq. Adelantado', 'De Espaldas', 'Bajo Presión'];
    const modifBuckets = Object.fromEntries(MODIFS.map(m => [m, 0]));

    let golesAsistidos = 0;
    let sumaDistancia = 0;
    let golesConDistancia = 0;
    let xgTotal = 0;
    let golesConXg = 0;
    const mapaGoles = [];

    golesFiltrados.forEach(gol => {
      const partes = (gol.origen_gol || 'No Especificado').split('|').map(s => s.trim());
      const origen = partes[0] || 'No Especificado';
      
      if (conteoOrigen[origen] !== undefined) conteoOrigen[origen]++;
      else conteoOrigen['No Especificado']++;

      if (origen === 'Ataque Posicional' || origen === '5v4 / 4v3') macroTactico.Posicional++;
      else if (['Contraataque', 'Recuperación Alta', 'Error No Forzado'].includes(origen)) macroTactico.Transiciones++;
      else if (['Córner', 'Lateral', 'Tiro Libre', 'Penal / Sexta Falta'].includes(origen)) macroTactico.ABP++;

      const modsDelGol = partes.slice(1);
      MODIFS.forEach(m => { if (modsDelGol.includes(m)) modifBuckets[m]++; });

      const ctx = gol.contexto_juego || '';
      if (ctx === '5v4' || ctx === '4v3') contextoBuckets.Superioridad++;
      else if (ctx === '4v5' || ctx === '3v4') contextoBuckets.Inferioridad++;
      else contextoBuckets.Igualdad++;

      if (gol.minuto !== null && gol.minuto !== undefined) {
        if (gol.periodo === 'PT') {
          if (gol.minuto <= 10) binsTiempo['PT 0-10']++;
          else if (gol.minuto <= 20) binsTiempo['PT 10-20']++;
          else binsTiempo['PT 20+']++;
        } else {
          if (gol.minuto <= 10) binsTiempo['ST 0-10']++;
          else if (gol.minuto <= 20) binsTiempo['ST 10-20']++;
          else binsTiempo['ST 20+']++;
        }
      }

      if (gol.id_asistencia) {
        golesAsistidos++;
        const key = `${gol.id_asistencia}-${gol.id_jugador}`;
        if (!conexiones[key]) conexiones[key] = { asistidor: gol.id_asistencia, definidor: gol.id_jugador, cantidad: 0 };
        conexiones[key].cantidad++;
      }

      let xNorm = gol.zona_x_norm !== undefined ? gol.zona_x_norm : gol.zona_x;
      let yNorm = gol.zona_y_norm !== undefined ? gol.zona_y_norm : gol.zona_y;
      let xgGol = null;

      if (xNorm != null && yNorm != null) {
        if (gol.equipo === 'Rival') {
          xNorm = 100 - xNorm;
          yNorm = 100 - yNorm;
        }

        const dx = (100 - xNorm) * 0.4; 
        const dy = Math.abs(50 - yNorm) * 0.2;
        const dist = Math.sqrt(dx*dx + dy*dy);
        sumaDistancia += dist;
        golesConDistancia++;

        const esTransicion = origen === 'Contraataque' || origen === 'Recuperación Alta';
        xgGol = calcularXGEvento({ ...gol, zona_x_norm: xNorm, zona_y_norm: yNorm }, esTransicion);
        xgTotal += xgGol;
        golesConXg++;

        mapaGoles.push({ ...gol, x: xNorm, y: yNorm, distancia: dist, xgCalc: xgGol });
      } else {
        mapaGoles.push({ ...gol, x: null, y: null, distancia: null, xgCalc: null });
      }

      if (!statsPorOrigen[origen]) statsPorOrigen[origen] = { name: origen, Goles: 0, xG: 0 };
      statsPorOrigen[origen].Goles++;
      if (xgGol != null) statsPorOrigen[origen].xG += xgGol;
    });

    const dataPieOrigen = Object.entries(conteoOrigen).filter(([, valor]) => valor > 0).map(([name, value]) => ({ name, value }));
    const dataEfectividadOrigen = Object.values(statsPorOrigen)
      .map(d => ({ ...d, xG: Number(d.xG.toFixed(2)) }))
      .sort((a, b) => b.Goles - a.Goles);

    const dataBarTiempo = Object.entries(binsTiempo).map(([name, value]) => ({ name, Goles: value }));
    const topConexiones = Object.values(conexiones).sort((a,b) => b.cantidad - a.cantidad).slice(0, 5);

    const total = golesFiltrados.length;
    const pctAsistidos = total > 0 ? ((golesAsistidos / total) * 100).toFixed(0) : 0;
    const distPromedio = golesConDistancia > 0 ? (sumaDistancia / golesConDistancia).toFixed(1) : 0;
    const xgPromedio = golesConXg > 0 ? (xgTotal / golesConXg) : 0;
    const difDefinicion = total - xgTotal;

    const tablaGoles = mapaGoles.map(g => {
      const p = mapaPartidos.get(g.id_partido);
      const jAutor = jugadores.find(jx => jx.id === g.id_jugador);
      const jAsist = jugadores.find(jx => jx.id === g.id_asistencia);
      const partesOrigen = (g.origen_gol || 'No Esp.').split('|').map(s => s.trim());

      return {
        id: g.id,
        rival: p ? p.rival : 'Desconocido',
        competicion: p ? p.competicion : '',
        minuto: g.minuto,
        periodo: g.periodo,
        autor: jAutor ? (jAutor.apellido || jAutor.nombre).toUpperCase() : (g.equipo === 'Rival' ? 'RIVAL' : 'S/D'),
        asistidor: jAsist ? (jAsist.apellido || jAsist.nombre).toUpperCase() : '-',
        origen: partesOrigen[0] || 'No Esp.',
        modificadores: partesOrigen.slice(1).join(' · '),
        contexto: g.contexto_juego || '',
        xg: (g.xgCalc != null) ? Number(g.xgCalc).toFixed(2) : '-',
        distancia: g.distancia ? g.distancia.toFixed(1) + 'm' : '-'
      }
    }).sort((a,b) => b.id - a.id);

    const modificadores = MODIFS.map(m => ({ name: m, value: modifBuckets[m] })).filter(d => d.value > 0).sort((a, b) => b.value - a.value);

    return { total, conteoOrigen, macroTactico, dataEfectividadOrigen, dataPieOrigen, dataBarTiempo, topConexiones, pctAsistidos, distPromedio, xgTotal, xgPromedio, difDefinicion, contextoBuckets, modificadores, tablaGoles, mapaGoles };
  }, [eventos, mapaPartidos, jugadores, filtroCategoria, filtroTorneo]);

  const dataAnalizada = useMemo(() => analizarEquipo(filtroEquipo), [analizarEquipo, filtroEquipo]);

  /* CÓMO SE DAN LOS PARTIDOS
   * Siempre desde nuestro lado, sin importar el filtro Propio/Rival: la pregunta
   * "¿abrimos el marcador?" sólo tiene sentido desde nuestro banco.
   * Necesita la cronología completa (goles del rival incluidos), así que descarta
   * los partidos donde los goles cargados no coinciden con el resultado final. */
  const estadoDelPartido = useMemo(() => {
    const jugados = partidos.filter(p => {
      const pasaCat = filtroCategoria === 'Todas' || p.categoria === filtroCategoria;
      const pasaTor = !filtroTorneo || p.torneo_id === filtroTorneo;
      const pasaEstado = p.estado === 'Finalizado' || p.estado === 'Jugado';
      return pasaCat && pasaTor && pasaEstado;
    });

    const golesPorPartido = new Map();
    eventos.forEach(ev => {
      if (!golesPorPartido.has(ev.id_partido)) golesPorPartido.set(ev.id_partido, []);
      golesPorPartido.get(ev.id_partido).push(ev);
    });

    const r = analizarEstados(jugados, golesPorPartido);
    return { ...r, candidatos: jugados.length };
  }, [partidos, eventos, filtroCategoria, filtroTorneo]);

  /* LOS DATOS DE LA PLACA
   *
   * El titular sale de `estadoDelPartido`, las burbujas de `mapaGoles` (que ya
   * vienen normalizadas hacia nuestro arco) y el ranking, de la tabla del
   * torneo: los mismos cruces que muestra Torneos/Fixture. Si no hay un torneo
   * elegido se toma el que más partidos jugados tenga con los filtros puestos,
   * que es del que el hincha está hablando. */
  const datosPlaca = useMemo(() => {
    const club = datosDelClub(perfil);

    const propios = analizarEquipo('Propio');

    const jugadosDeLaCat = partidos.filter(p => {
      const pasaCat = filtroCategoria === 'Todas' || p.categoria === filtroCategoria;
      return pasaCat && (p.estado === 'Finalizado' || p.estado === 'Jugado');
    });

    let torneoId = filtroTorneo;
    if (!torneoId) {
      const cuenta = new Map();
      jugadosDeLaCat.forEach(p => {
        if (!p.torneo_id) return;
        cuenta.set(p.torneo_id, (cuenta.get(p.torneo_id) || 0) + 1);
      });
      torneoId = [...cuenta.entries()].sort((a, b) => b[1] - a[1])[0]?.[0] || '';
    }

    let liga = null;
    if (torneoId) {
      /* La tabla se arma con TODOS los partidos del torneo, jugados o no, y
         con los cruces entre terceros incluidos: sin ellos el puesto es el de
         una tabla de un solo equipo. */
      const delTorneo = partidos.filter(p => p.torneo_id === torneoId);
      const clave = claveDeTabla(delTorneo, club.nombre);
      const tabla = calcularTabla(delTorneo, clave);
      const mio = tabla.find(t => t.nombre === clave);
      if (mio && tabla.length > 1) {
        const rankPor = (campo, mayorEsMejor = true) => {
          const orden = [...tabla].sort((a, b) => (mayorEsMejor ? b[campo] - a[campo] : a[campo] - b[campo]));
          return orden.findIndex(t => t.nombre === clave) + 1;
        };
        liga = {
          puesto: puestoDe(tabla, clave),
          equipos: tabla.length,
          gf: mio.gf, puestoGF: rankPor('gf'),
          gc: mio.gc, puestoGC: rankPor('gc', false),
          dif: mio.difGeneral, puestoDif: rankPor('difGeneral'),
          torneo: torneos.find(t => t.id === torneoId)?.nombre || '',
        };
      }
    }

    return {
      club,
      info: {
        categoria: filtroCategoria === 'Todas' ? 'TODAS LAS CATEGORÍAS' : filtroCategoria,
        torneo: (liga?.torneo || torneos.find(t => t.id === filtroTorneo)?.nombre || '').toUpperCase(),
      },
      estado: estadoDelPartido,
      goles: propios.mapaGoles.map(g => ({ x: g.x, y: g.y, xg: g.xgCalc })),
      liga,
    };
  }, [perfil, analizarEquipo, partidos, torneos, filtroCategoria, filtroTorneo, estadoDelPartido]);

  const comparativa = useMemo(() => {
    const af = analizarEquipo('Propio');
    const ec = analizarEquipo('Rival');
    const origenes = [...new Set([...Object.keys(af.conteoOrigen), ...Object.keys(ec.conteoOrigen)])];
    const data = origenes
      .map(o => ({ name: o, 'A favor': af.conteoOrigen[o] || 0, 'En contra': ec.conteoOrigen[o] || 0 }))
      .filter(d => d['A favor'] > 0 || d['En contra'] > 0)
      .sort((a, b) => (b['A favor'] + b['En contra']) - (a['A favor'] + a['En contra']));
    return {
      data,
      totalAF: af.total, totalEC: ec.total,
      xgAF: af.xgTotal, xgEC: ec.xgTotal,
      difAF: af.difDefinicion, difEC: ec.difDefinicion,
    };
  }, [analizarEquipo]);

  const COLORS_ORIGEN = {
    'Ataque Posicional': '#3b82f6', 'Contraataque': '#f59e0b', 'Recuperación Alta': '#10b981', 'Error No Forzado': '#ef4444', 
    'Córner': '#a855f7', 'Lateral': '#06b6d4', 'Tiro Libre': '#f472b6', 'Penal / Sexta Falta': '#ffffff', '5v4 / 4v3': '#0a7fec', '4v5 / 3v4': '#b6df03', 'No Especificado': '#4b5563' 
  };

  const getNombre = (id) => {
    const j = jugadores.find(x => x.id === id);
    return j ? (j.apellido || j.nombre).toUpperCase() : 'DESCONOCIDO';
  };

  const GRUPOS_GOLES = { gen: 'var(--text-dim)', tac: '#f59e0b' };
  const GRUPOS_GOLES_LABEL = { gen: 'DETALLE', tac: 'TÁCTICO' };
  const COLS_GOLES = [
    { k: 'minuto', t: 'MINUTO', g: 'gen', r: g => g.minuto !== null ? `${g.minuto}' ${g.periodo}` : '-' },
    { k: 'asistidor', t: 'ASISTENCIA', g: 'gen', r: g => g.asistidor },
    { k: 'origen', t: 'ORIGEN TÁCTICO', g: 'tac', r: g => (
      <>
        <span style={{ background: COLORS_ORIGEN[g.origen] || '#4b5563', color: g.origen === 'Penal / Sexta Falta' ? '#000' : '#fff', padding: '3px 8px', borderRadius: '4px', fontSize: '0.7rem', fontWeight: 800 }}>
          {g.origen.toUpperCase()}
        </span>
        {g.modificadores && <div style={{ fontSize: '0.6rem', color: 'var(--text-dim)', marginTop: '3px' }}>{g.modificadores}</div>}
      </>
    ) },
    { k: 'xg', t: 'xG', g: 'tac', r: g => g.xg },
    { k: 'distancia', t: 'DISTANCIA', g: 'gen', r: g => g.distancia },
  ];

  return (
    <div className={enPrueba ? 'rpm rpm-leg' : undefined} style={{ animation: 'fadeIn 0.3s' }}>
      {enPrueba && (
        <AnalisisModerno titulo="Origen de goles" sub="De qué tipo de jugada salió cada gol, a favor y en contra."
          acciones={<>
            <BotonExplicar explicar={explicar} cambiar={cambiarExplicar} />
            <button type="button" className="m-btn m-btn-s" onClick={() => setMostrarPlaca(true)} disabled={cargando || estadoDelPartido.analizados === 0}><Icono nombre="imagen" size={16} />Placa</button>
          </>}
          filtros={<>
            <Chips rotulo="Categoría" valor={filtroCategoria} onCambiar={(c) => { setFiltroCategoria(c); setFiltroTorneo(''); }}
              opciones={[...(misCategorias.length > 0 ? [] : [['Todas', 'Todas']]), ...categoriasUnicas.map((c) => [c, c])]} />
            <Lista rotulo="Torneo" valor={filtroTorneo} onCambiar={setFiltroTorneo} opciones={[['', 'Todos los torneos'], ...torneosFiltrados.map((t) => [t.id, t.nombre || 'Torneo'])]} />
            <Seg rotulo="Goles" valor={filtroEquipo} onCambiar={setFiltroEquipo} opciones={[['Propio', 'A favor'], ['Rival', 'En contra']]} />
          </>}
          nota="Los filtros cambian todo lo de abajo y la placa." />
      )}
      {!enPrueba && (
      <div style={{ display: 'flex', justifyContent: 'space-between', alignItems: 'flex-end', marginBottom: '30px', flexWrap: 'wrap', gap: '15px' }}>
        <div style={{ display: 'flex', gap: '15px', alignItems: 'flex-end', flexWrap: 'wrap' }}>
          <div>
            <div className="stat-label">ORIGEN DE LOS GOLES</div>
            <select value={filtroCategoria} onChange={(e) => { setFiltroCategoria(e.target.value); setFiltroTorneo(''); }} style={selectStyle}>
              {!(misCategorias.length > 0) && (
                <option value="Todas">TODAS LAS CATEGORÍAS</option>
              )}
              {categoriasUnicas.map(c => <option key={c} value={c}>{c.toUpperCase()}</option>)}
            </select>
          </div>
          <div>
            <div className="stat-label">TORNEO</div>
            <select value={filtroTorneo} onChange={(e) => setFiltroTorneo(e.target.value)} style={selectStyle}>
              <option value="">TODOS LOS TORNEOS</option>
              {torneosFiltrados.map(t => <option key={t.id} value={t.id}>{(t.nombre || '').toUpperCase()}</option>)}
            </select>
          </div>
          <div>
            <div className="stat-label">EQUIPO</div>
            <select value={filtroEquipo} onChange={(e) => setFiltroEquipo(e.target.value)} style={selectStyle}>
              <option value="Propio">NUESTROS GOLES (A FAVOR)</option>
              <option value="Rival">GOLES RECIBIDOS (EN CONTRA)</option>
            </select>
          </div>
        </div>

        <button
          onClick={() => setMostrarPlaca(true)}
          disabled={cargando || estadoDelPartido.analizados === 0}
          className="btn-secondary"
          style={{
            fontSize: '0.7rem', fontWeight: 900, padding: '10px 16px', letterSpacing: '0.04em',
            opacity: (cargando || estadoDelPartido.analizados === 0) ? 0.45 : 1,
            cursor: (cargando || estadoDelPartido.analizados === 0) ? 'not-allowed' : 'pointer',
          }}
          title={estadoDelPartido.analizados === 0
            ? 'Hacen falta partidos con los goles cargados completos para armar la placa.'
            : 'Placa para feed e historias'}
        >
          <Icono nombre="imagen" size="1.2em" relleno="propio" style={{ marginRight: 6 }} />EXPORTAR PLACA
        </button>
      </div>

      )}
      {cargando ? (
        <div style={{ textAlign: 'center', marginTop: '50px', color: 'var(--text-dim)' }}>PROCESANDO DATOS...</div>
      ) : dataAnalizada.total === 0 ? (
        <div style={{ textAlign: 'center', marginTop: '50px', color: 'var(--text-dim)', padding: '40px', background: 'var(--panel)', borderRadius: '12px', border: '1px dashed var(--border)' }}>
          NO HAY GOLES REGISTRADOS CON ESTOS FILTROS.
        </div>
      ) : (
        <div style={{ display: 'flex', flexDirection: 'column', gap: '20px' }}>

          {/* MACRO TÁCTICO */}
          <div style={{ display: 'grid', gridTemplateColumns: 'repeat(auto-fit, minmax(min(250px, 100%), 1fr))', gap: '20px' }}>
             <div className="bento-card" style={{ textAlign: 'center', padding: '15px', borderTop: '3px solid #3b82f6', background: 'linear-gradient(180deg, rgba(59, 130, 246, 0.05) 0%, transparent 100%)' }}>
                <div className="stat-label">ATAQUE POSICIONAL <InfoBox texto="Goles generados construyendo desde nuestra mitad o ataque de 5v4." /></div>
                <Expl on={ex}>Goles armando la jugada con la pelota: ataque organizado o con arquero jugador (5v4).</Expl>
                <div style={{ fontSize: '2.2rem', fontWeight: 900, color: '#3b82f6' }}>{dataAnalizada.macroTactico.Posicional}</div>
                <div style={{ fontSize: '0.75rem', color: 'var(--text-dim)', fontWeight: 700 }}>
                  {dataAnalizada.total > 0 ? ((dataAnalizada.macroTactico.Posicional / dataAnalizada.total) * 100).toFixed(1) : 0}% DEL TOTAL
                </div>
             </div>
             <div className="bento-card" style={{ textAlign: 'center', padding: '15px', borderTop: '3px solid #f59e0b', background: 'linear-gradient(180deg, rgba(245, 158, 11, 0.05) 0%, transparent 100%)' }}>
                <div className="stat-label">TRANSICIONES <InfoBox texto="Goles generados de Contraataque, Recuperaciones Altas o Errores del rival." /></div>
                <Expl on={ex}>Goles después de recuperar la pelota: contraataques, robos altos o errores del rival.</Expl>
                <div style={{ fontSize: '2.2rem', fontWeight: 900, color: '#f59e0b' }}>{dataAnalizada.macroTactico.Transiciones}</div>
                <div style={{ fontSize: '0.75rem', color: 'var(--text-dim)', fontWeight: 700 }}>
                  {dataAnalizada.total > 0 ? ((dataAnalizada.macroTactico.Transiciones / dataAnalizada.total) * 100).toFixed(1) : 0}% DEL TOTAL
                </div>
             </div>
             <div className="bento-card" style={{ textAlign: 'center', padding: '15px', borderTop: '3px solid #06b6d4', background: 'linear-gradient(180deg, rgba(6, 182, 212, 0.05) 0%, transparent 100%)' }}>
                <div className="stat-label">PELOTA PARADA (ABP) <InfoBox texto="Goles generados de Córner, Lateral, Tiro Libre o Penal." /></div>
                <Expl on={ex}>Goles de córner, lateral, tiro libre o penal.</Expl>
                <div style={{ fontSize: '2.2rem', fontWeight: 900, color: '#06b6d4' }}>{dataAnalizada.macroTactico.ABP}</div>
                <div style={{ fontSize: '0.75rem', color: 'var(--text-dim)', fontWeight: 700 }}>
                  {dataAnalizada.total > 0 ? ((dataAnalizada.macroTactico.ABP / dataAnalizada.total) * 100).toFixed(1) : 0}% DEL TOTAL
                </div>
             </div>
          </div>

          {/* KPIs SUPERIORES */}
          <div style={{ display: 'grid', gridTemplateColumns: 'repeat(auto-fit, minmax(min(200px, 100%), 1fr))', gap: '20px' }}>
             <div className="bento-card" style={{ textAlign: 'center', padding: '20px', borderTop: '2px solid var(--accent)' }}>
                <div className="stat-label">GOLES TOTALES</div>
                <div style={{ fontSize: '2.5rem', fontWeight: 900, color: 'var(--text)' }}>{dataAnalizada.total}</div>
             </div>
             <div className="bento-card" style={{ textAlign: 'center', padding: '20px' }}>
                <div className="stat-label">ASISTIDOS vs SOLOS <InfoBox texto="Porcentaje de goles que provinieron de una asistencia directa." /></div>
                <Expl on={ex}>Qué parte de los goles tuvo un pase de gol y cuál fue jugada individual.</Expl>
                <div style={{ fontSize: '2.5rem', fontWeight: 900, color: dataAnalizada.pctAsistidos > 50 ? '#00ff88' : '#fbbf24' }}>
                  {dataAnalizada.pctAsistidos}%
                </div>
             </div>
             <div className="bento-card" style={{ textAlign: 'center', padding: '20px' }}>
                <div className="stat-label">DISTANCIA PROMEDIO <InfoBox texto="Distancia media estimada desde donde se efectuó el remate goleador." /></div>
                <Expl on={ex}>A cuántos metros del arco se remató cada gol, en promedio.</Expl>
                <div style={{ fontSize: '2.5rem', fontWeight: 900, color: '#0ea5e9' }}>{dataAnalizada.distPromedio}m</div>
             </div>
             <div className="bento-card" style={{ textAlign: 'center', padding: '20px' }}>
                <div className="stat-label">xG ACUMULADO <InfoBox texto="Suma del xG (peligro) de los remates que terminaron en gol. Cuánto valía la chance que se convirtió." /></div>
                <Expl on={ex}>Cuántos goles "valían" esos remates sumados. Si es menor que los goles, se definieron chances difíciles.</Expl>
                <div style={{ fontSize: '2.5rem', fontWeight: 900, color: '#a855f7' }}>{dataAnalizada.xgTotal.toFixed(1)}</div>
                <div style={{ fontSize: '0.7rem', color: 'var(--text-dim)', marginTop: '4px' }}>{dataAnalizada.xgPromedio.toFixed(2)} xG/gol</div>
             </div>
             <div className="bento-card" style={{ textAlign: 'center', padding: '20px' }}>
                <div className="stat-label">DEFINICIÓN vs xG <InfoBox texto="Goles reales menos xG. Positivo = se definió mejor de lo esperado por la dificultad de las chances; negativo = se convirtieron chances difíciles (o el rival nos pegó por encima de lo esperado)." /></div>
                <Expl on={ex}>Goles menos xG. Positivo = se definió mejor de lo esperado.</Expl>
                <div style={{ fontSize: '2.5rem', fontWeight: 900, color: dataAnalizada.difDefinicion >= 0 ? '#00ff88' : '#ef4444' }}>
                  {dataAnalizada.difDefinicion > 0 ? '+' : ''}{dataAnalizada.difDefinicion.toFixed(1)}
                </div>
             </div>
          </div>

          {/* Los dos gráficos, lado a lado, ocupan el mismo alto: el de la fila
              (lo marca el más alto de los dos). Cada gráfico se dibuja en una
              capa absoluta que llena su tarjeta, así el que es más bajo se
              estira en vez de dejar un hueco abajo, y el gráfico no empuja el
              alto de la fila (si lo empujara, nunca podría volver a achicarse). */}
          <div style={{ display: 'grid', gridTemplateColumns: 'repeat(auto-fit, minmax(min(400px, 100%), 1fr))', gap: '20px' }}>
            
            {/* GOLES VS xG POR ORIGEN */}
            <div className="bento-card" style={{ display: 'flex', flexDirection: 'column' }}>
              <div className="stat-label" style={{ marginBottom: '6px', display: 'flex', alignItems: 'center' }}>
                EFECTIVIDAD POR ORIGEN (GOLES VS xG) <InfoBox texto="Cruza los goles marcados (Barras) con el peligro real que acarreaban (Línea). Si la barra está muy por encima de la línea, convertiste chances muy difíciles. Si la línea supera a la barra, generás peligro ahí pero te cuesta embocarla." />
              </div>
              <Expl on={ex}>Por cada tipo de jugada: goles hechos contra lo que valían esas chances (xG). Si la barra de goles supera al xG, ese origen lo definimos bien.</Expl>
              <div style={{ position: 'relative', flex: 1, minHeight: 280 }}>
              <div style={{ position: 'absolute', inset: 0 }}>
              <ResponsiveContainer width="100%" height="100%">
                <ComposedChart data={dataAnalizada.dataEfectividadOrigen} margin={{ top: 20, right: 20, left: 0, bottom: 20 }}>
                  <CartesianGrid strokeDasharray="3 3" stroke="var(--border)" vertical={false} />
                  <XAxis dataKey="name" stroke="var(--border)" tick={{ fill: 'var(--text-dim)', fontSize: 10, fontWeight: 700 }} angle={-25} textAnchor="end" height={60} />
                  <YAxis yAxisId="left" stroke="var(--border)" tick={{ fill: 'var(--text-dim)', fontSize: 11 }} allowDecimals={false} />
                  <YAxis yAxisId="right" orientation="right" stroke="var(--border)" tick={{ fill: '#a855f7', fontSize: 11 }} />
                  <RechartsTooltip cursor={{ fill: 'var(--hover)' }} contentStyle={{ backgroundColor: 'var(--panel)', border: '1px solid var(--border)', borderRadius: '6px' }} />
                  <Legend wrapperStyle={{ fontSize: '11px', paddingTop: '15px' }} />
                  <Bar yAxisId="left" dataKey="Goles" fill="var(--accent)" radius={[4, 4, 0, 0]} barSize={30} />
                  <Line yAxisId="right" type="monotone" dataKey="xG" stroke="#a855f7" strokeWidth={3} dot={{ r: 5, fill: '#a855f7', stroke: 'var(--panel)' }} activeDot={{ r: 8 }} />
                </ComposedChart>
              </ResponsiveContainer>
              </div>
              </div>
            </div>

            {/* COMPARATIVA A FAVOR vs EN CONTRA POR ORIGEN */}
            {comparativa.data.length > 0 && (
              <div className="bento-card" style={{ display: 'flex', flexDirection: 'column' }}>
                <div className="stat-label" style={{ marginBottom: '6px', display: 'flex', alignItems: 'center' }}>
                  ADN COMPARADO: CÓMO MARCAMOS vs CÓMO NOS HACEN <InfoBox texto="Goles a favor (verde) y en contra (rojo) según cómo se gestaron. El contraste muestra de qué nos hacen daño y de qué lastimamos nosotros." />
                </div>
              <Expl on={ex}>Los mismos tipos de jugada, nuestros goles contra los que nos hicieron. Sirve para ver de dónde nos lastiman más.</Expl>
                <div style={{ display: 'flex', gap: '20px', flexWrap: 'wrap', marginBottom: '14px', fontSize: '0.8rem' }}>
                  <span style={{ color: '#00ff88', fontWeight: 800 }}>● A favor: {comparativa.totalAF} goles <span style={{ color: 'var(--text-dim)', fontWeight: 400 }}>({comparativa.xgAF.toFixed(1)} xG)</span></span>
                  <span style={{ color: '#ef4444', fontWeight: 800 }}>● En contra: {comparativa.totalEC} goles <span style={{ color: 'var(--text-dim)', fontWeight: 400 }}>({comparativa.xgEC.toFixed(1)} xG)</span></span>
                </div>
                <div style={{ position: 'relative', flex: 1, minHeight: Math.max(220, comparativa.data.length * 42) }}>
                <div style={{ position: 'absolute', inset: 0 }}>
                <ResponsiveContainer width="100%" height="100%">
                  <BarChart data={comparativa.data} layout="vertical" margin={{ top: 5, right: 20, left: 10, bottom: 5 }} barGap={2}>
                    <CartesianGrid strokeDasharray="3 3" stroke="var(--border)" horizontal={false} />
                    <XAxis type="number" stroke="var(--border)" tick={{ fill: 'var(--text-dim)', fontSize: 11 }} allowDecimals={false} />
                    <YAxis type="category" dataKey="name" stroke="var(--border)" tick={{ fill: 'var(--text-dim)', fontSize: 10, fontWeight: 700 }} width={120} />
                    <RechartsTooltip cursor={{ fill: 'var(--hover)' }} contentStyle={{ backgroundColor: 'var(--panel)', border: '1px solid var(--border)' }} />
                    <Legend wrapperStyle={{ fontSize: '11px' }} iconType="circle" />
                    <Bar dataKey="A favor" fill="#00ff88" radius={[0, 3, 3, 0]} barSize={13} />
                    <Bar dataKey="En contra" fill="#ef4444" radius={[0, 3, 3, 0]} barSize={13} />
                  </BarChart>
                </ResponsiveContainer>
                </div>
                </div>
              </div>
            )}

          </div>

          {/* CONTEXTO NUMÉRICO + MODIFICADORES DE DEFINICIÓN */}
          {dataAnalizada.total > 0 && (
            <div style={{ display: 'grid', gridTemplateColumns: 'repeat(auto-fit, minmax(min(300px, 100%), 1fr))', gap: '20px' }}>

              {/* CONTEXTO NUMÉRICO (POWER PLAY / INFERIORIDAD) */}
              <div className="bento-card">
                <div className="stat-label" style={{ marginBottom: '4px', display: 'flex', alignItems: 'center' }}>
                  CONTEXTO NUMÉRICO <InfoBox texto="Goles según la superioridad/inferioridad de TU equipo en cancha (5v4 = vos con un hombre de más). Para los goles en contra, 'Superioridad' significa que te lo hicieron mientras vos tenías ventaja." />
                </div>
              <Expl on={ex}>Goles con un jugador de más (5v4, arquero jugador) o de menos (4v5, expulsión).</Expl>
                <div style={{ fontSize: '0.68rem', color: 'var(--text-dim)', marginBottom: '14px' }}>
                  {filtroEquipo === 'Propio' ? 'Cómo aprovechamos cada situación' : 'En qué situación nos hacen daño'}
                </div>
                {(() => {
                  const c = dataAnalizada.contextoBuckets;
                  const items = [
                    { k: 'Superioridad', label: 'SUPERIORIDAD (5v4 · 4v3)', color: '#00ff88', n: c.Superioridad },
                    { k: 'Igualdad', label: 'IGUALDAD (5v5)', color: '#0ea5e9', n: c.Igualdad },
                    { k: 'Inferioridad', label: 'INFERIORIDAD (4v5 · 3v4)', color: '#ef4444', n: c.Inferioridad },
                  ];
                  const tot = items.reduce((a, i) => a + i.n, 0) || 1;
                  return (
                    <div style={{ display: 'flex', flexDirection: 'column', gap: '12px' }}>
                      {items.map(it => (
                        <div key={it.k}>
                          <div style={{ display: 'flex', justifyContent: 'space-between', marginBottom: '4px', fontSize: '0.72rem' }}>
                            <span style={{ color: it.color, fontWeight: 800 }}>{it.label}</span>
                            <span style={{ color: 'var(--text)', fontWeight: 900 }}>{it.n} <span style={{ color: 'var(--text-dim)', fontWeight: 400 }}>({((it.n / tot) * 100).toFixed(0)}%)</span></span>
                          </div>
                          <div style={{ height: '8px', background: 'var(--panel)', borderRadius: '4px', overflow: 'hidden' }}>
                            <div style={{ height: '100%', width: `${(it.n / tot) * 100}%`, background: it.color, borderRadius: '4px' }}></div>
                          </div>
                        </div>
                      ))}
                    </div>
                  );
                })()}
              </div>

              {/* MODIFICADORES DE DEFINICIÓN */}
              <div className="bento-card">
                <div className="stat-label" style={{ marginBottom: '14px', display: 'flex', alignItems: 'center' }}>
                  MODIFICADORES DE DEFINICIÓN <InfoBox texto="Detalles del remate cargados en la toma de datos: pelota al 2do palo, mano a mano, arquero adelantado, de espaldas, bajo presión, punteo. Cuántos goles tuvieron cada condición." />
                </div>
              <Expl on={ex}>Cómo fue el remate del gol: al segundo palo, mano a mano, de espaldas, bajo presión… Lo que se marcó al cargar el gol.</Expl>
                {dataAnalizada.modificadores.length === 0 ? (
                  <div style={{ fontSize: '0.78rem', color: 'var(--text-dim)', fontStyle: 'italic', padding: '10px 0' }}>
                    Sin modificadores cargados en estos goles.
                  </div>
                ) : (
                  <div style={{ display: 'flex', flexDirection: 'column', gap: '10px' }}>
                    {dataAnalizada.modificadores.map(m => {
                      const max = dataAnalizada.modificadores[0].value || 1;
                      return (
                        <div key={m.name} style={{ display: 'flex', alignItems: 'center', gap: '10px' }}>
                          <span style={{ fontSize: '0.72rem', color: 'var(--text)', fontWeight: 700, width: '110px', flexShrink: 0 }}>{m.name}</span>
                          <div style={{ flex: 1, height: '14px', background: 'var(--panel)', borderRadius: '4px', overflow: 'hidden' }}>
                            <div style={{ height: '100%', width: `${(m.value / max) * 100}%`, background: 'linear-gradient(90deg, #a855f7, #ec4899)', borderRadius: '4px' }}></div>
                          </div>
                          <span style={{ fontSize: '0.85rem', color: 'var(--text)', fontWeight: 900, width: '24px', textAlign: 'right' }}>{m.value}</span>
                        </div>
                      );
                    })}
                  </div>
                )}
              </div>
            </div>
          )}

          <div style={{ display: 'grid', gridTemplateColumns: 'repeat(auto-fit, minmax(min(300px, 100%), 1fr))', gap: '20px' }}>
            
            {/* ORIGEN DEL GOL - DONA */}
            <div className="bento-card" style={{ display: 'flex', flexDirection: 'column' }}>
              <div className="stat-label" style={{ marginBottom: '15px', color: '#f59e0b', display: 'flex', alignItems: 'center' }}>
                ADN DE ANOTACIÓN <InfoBox texto="Distribución táctica de cómo se gestaron los goles." />
              </div>
              <Expl on={ex}>El reparto de todos los goles por tipo de jugada, en porcentaje.</Expl>
              <div style={{ flex: 1, minHeight: '250px', position: 'relative' }}>
                <ResponsiveContainer width="100%" height="100%">
                  <PieChart>
                    <Pie data={dataAnalizada.dataPieOrigen} cx="50%" cy="50%" innerRadius={60} outerRadius={90} paddingAngle={5} dataKey="value">
                      {dataAnalizada.dataPieOrigen.map((entry, index) => (
                        <Cell key={`cell-${index}`} fill={COLORS_ORIGEN[entry.name] || '#8884d8'} />
                      ))}
                    </Pie>
                    <RechartsTooltip contentStyle={{ backgroundColor: 'var(--panel)', border: '1px solid var(--border)', borderRadius: '4px' }} itemStyle={{ color: 'var(--text)', fontSize: '0.8rem', fontWeight: 800 }} />
                    <Legend verticalAlign="bottom" height={36} wrapperStyle={{ fontSize: '0.7rem' }} iconType="circle" />
                  </PieChart>
                </ResponsiveContainer>
              </div>
            </div>

            {/* DISTRIBUCIÓN TEMPORAL - HISTOGRAMA */}
            <div className="bento-card">
              <div className="stat-label" style={{ marginBottom: '15px', display: 'flex', alignItems: 'center' }}>
                DISTRIBUCIÓN TEMPORAL <InfoBox texto="En qué momento de los tiempos marcamos más goles. Ayuda a ver si somos un equipo de reacción o de impacto inicial." />
              </div>
              <Expl on={ex}>En qué tramo del partido llegaron los goles. Muchos al final puede ser cansancio del rival o nuestro.</Expl>
              <ResponsiveContainer width="100%" height={250}>
                <BarChart data={dataAnalizada.dataBarTiempo} margin={{ top: 10, right: 10, left: -20, bottom: 0 }}>
                  <CartesianGrid strokeDasharray="3 3" stroke="var(--border)" vertical={false} />
                  <XAxis dataKey="name" stroke="var(--border)" tick={{ fill: 'var(--text-dim)', fontSize: 10, fontWeight: 700 }} />
                  <YAxis stroke="var(--border)" tick={{ fill: 'var(--text-dim)', fontSize: 11 }} allowDecimals={false} />
                  <RechartsTooltip cursor={{ fill: 'var(--hover)' }} contentStyle={{ backgroundColor: 'var(--panel)', border: '1px solid var(--border)' }} />
                  <Bar dataKey="Goles" fill="var(--accent)" radius={[4, 4, 0, 0]} barSize={35} />
                </BarChart>
              </ResponsiveContainer>
            </div>

          </div>

          {/* CÓMO SE DAN LOS PARTIDOS */}
          <div className="bento-card" style={{ marginBottom: '20px' }}>
            <div className="stat-label" style={{ marginBottom: '4px', display: 'flex', alignItems: 'center' }}>
              CÓMO SE DAN LOS PARTIDOS <InfoBox texto="Cómo estaba el marcador justo antes de cada gol nuestro: si abrimos, si empatamos, si dimos vuelta. Se lee siempre desde nuestro lado, no cambia con el filtro de Equipo." />
            </div>
              <Expl on={ex}>Quién hizo el primer gol y qué pasó después: cuántas veces abrimos el marcador, cuántas remontamos y cuántas ventajas se nos escaparon.</Expl>
            <div style={{ fontSize: '0.7rem', color: 'var(--text-dim)', marginBottom: '18px' }}>
              Siempre desde nuestro lado · {estadoDelPartido.analizados} partido{estadoDelPartido.analizados === 1 ? '' : 's'} con la cronología completa
            </div>

            {estadoDelPartido.analizados === 0 ? (
              <div style={{ padding: '30px 20px', textAlign: 'center', color: 'var(--text-dim)', fontSize: '0.85rem', lineHeight: 1.6 }}>
                <div style={{ fontSize: '1.8rem', marginBottom: '10px' }}><Icono nombre="brujula" size="1.2em" relleno="propio" /></div>
                Todavía no hay partidos con la cronología completa para este filtro.<br />
                Para reconstruir el marcador gol a gol hacen falta <strong>los goles del rival cargados</strong> y que el total coincida con el resultado final del partido.
                {estadoDelPartido.descartados > 0 && (
                  <div style={{ marginTop: '10px', fontSize: '0.75rem' }}>
                    {estadoDelPartido.descartados} partido{estadoDelPartido.descartados === 1 ? '' : 's'} quedó afuera por esa diferencia.
                  </div>
                )}
              </div>
            ) : (
              <>
                {/* TRES TITULARES */}
                <div style={{ display: 'grid', gridTemplateColumns: 'repeat(auto-fit, minmax(min(190px, 100%), 1fr))', gap: '12px', marginBottom: '22px' }}>

                  <div style={{ padding: '16px', borderRadius: '8px', background: 'rgba(16, 185, 129, 0.07)', border: '1px solid rgba(16, 185, 129, 0.25)' }}>
                    <div className="stat-label" style={{ color: '#10b981', marginBottom: '6px' }}>EMPEZAMOS GANANDO</div>
                <Expl on={ex}>Goles que nos pusieron adelante cuando el partido estaba empatado.</Expl>
                    <div style={{ fontSize: '2rem', fontWeight: 900, lineHeight: 1 }}>
                      {estadoDelPartido.abrimos.pj}
                      <span style={{ fontSize: '0.9rem', fontWeight: 700, color: 'var(--text-dim)' }}> / {estadoDelPartido.analizados}</span>
                    </div>
                    <div style={{ fontSize: '0.72rem', color: 'var(--text-dim)', marginTop: '6px' }}>
                      {pct(estadoDelPartido.abrimos.pj, estadoDelPartido.analizados)}% de los partidos · el 1er gol fue nuestro
                    </div>
                    {estadoDelPartido.abrimos.pj > 0 && (
                      <div style={{ fontSize: '0.75rem', fontWeight: 800, marginTop: '8px' }}>
                        <span style={{ color: '#10b981' }}>{estadoDelPartido.abrimos.v}V</span>
                        <span style={{ color: '#f59e0b', marginLeft: '8px' }}>{estadoDelPartido.abrimos.e}E</span>
                        <span style={{ color: '#ef4444', marginLeft: '8px' }}>{estadoDelPartido.abrimos.d}D</span>
                        <span style={{ color: 'var(--text-dim)', fontWeight: 600, marginLeft: '8px' }}>
                          ({pct(estadoDelPartido.abrimos.v, estadoDelPartido.abrimos.pj)}% de victorias)
                        </span>
                      </div>
                    )}
                  </div>

                  <div style={{ padding: '16px', borderRadius: '8px', background: 'rgba(245, 158, 11, 0.07)', border: '1px solid rgba(245, 158, 11, 0.25)' }}>
                    <div className="stat-label" style={{ color: '#f59e0b', marginBottom: '6px' }}>GOLES PARA EMPATAR</div>
                <Expl on={ex}>Goles que igualaron un partido que íbamos perdiendo.</Expl>
                    <div style={{ fontSize: '2rem', fontWeight: 900, lineHeight: 1 }}>
                      {estadoDelPartido.conteo.empate}
                      <span style={{ fontSize: '0.9rem', fontWeight: 700, color: 'var(--text-dim)' }}> / {estadoDelPartido.totalPropios}</span>
                    </div>
                    <div style={{ fontSize: '0.72rem', color: 'var(--text-dim)', marginTop: '6px' }}>
                      {pct(estadoDelPartido.conteo.empate, estadoDelPartido.totalPropios)}% de nuestros goles igualaron el partido
                    </div>
                  </div>

                  <div style={{ padding: '16px', borderRadius: '8px', background: 'rgba(168, 85, 247, 0.07)', border: '1px solid rgba(168, 85, 247, 0.25)' }}>
                    <div className="stat-label" style={{ color: '#a855f7', marginBottom: '6px' }}>GOLES PARA DAR VUELTA</div>
                <Expl on={ex}>Goles que nos pusieron adelante después de ir perdiendo.</Expl>
                    <div style={{ fontSize: '2rem', fontWeight: 900, lineHeight: 1 }}>
                      {estadoDelPartido.conteo.vuelta}
                      <span style={{ fontSize: '0.9rem', fontWeight: 700, color: 'var(--text-dim)' }}> / {estadoDelPartido.totalPropios}</span>
                    </div>
                    <div style={{ fontSize: '0.72rem', color: 'var(--text-dim)', marginTop: '6px' }}>
                      Nos pusieron arriba después de estar perdiendo
                    </div>
                  </div>

                </div>

                {/* DESGLOSE DE LOS GOLES */}
                <div className="stat-label" style={{ marginBottom: '12px', display: 'flex', alignItems: 'center' }}>
                  CADA GOL NUESTRO, SEGÚN CÓMO ESTABA EL PARTIDO <InfoBox texto="Estado del marcador en el instante anterior al gol. Un equipo que acumula goles 'para estirar' domina; uno que acumula 'de descuento' llega tarde." />
                </div>
              <Expl on={ex}>Cada gol según el resultado en ese momento: para abrir, para empatar, para ponernos adelante o para estirar la ventaja.</Expl>
                <div style={{ display: 'flex', flexDirection: 'column', gap: '12px' }}>
                  {ORDEN_ESTADOS.map(k => {
                    const cantidad = estadoDelPartido.conteo[k];
                    const porcentaje = pct(cantidad, estadoDelPartido.totalPropios);
                    return (
                      <div key={k} style={{ opacity: cantidad === 0 ? 0.4 : 1 }} title={ESTADOS_GOL[k].ayuda}>
                        <div style={{ display: 'flex', justifyContent: 'space-between', alignItems: 'baseline', gap: '10px', marginBottom: '5px' }}>
                          <span style={{ fontSize: '0.68rem', fontWeight: 800, letterSpacing: '0.04em', color: ESTADOS_GOL[k].color }}>
                            {ESTADOS_GOL[k].label}
                          </span>
                          <span style={{ fontSize: '0.78rem', fontWeight: 800, whiteSpace: 'nowrap' }}>
                            {cantidad} <span style={{ color: 'var(--text-dim)', fontWeight: 600 }}>({porcentaje}%)</span>
                          </span>
                        </div>
                        <div style={{ height: '14px', background: 'var(--hover)', borderRadius: '4px', overflow: 'hidden' }}>
                          <div style={{ width: `${porcentaje}%`, height: '100%', background: ESTADOS_GOL[k].color, borderRadius: '4px', transition: 'width 0.4s' }} />
                        </div>
                        <div style={{ fontSize: '0.65rem', color: 'var(--text-dim)', marginTop: '4px' }}>{ESTADOS_GOL[k].ayuda}</div>
                      </div>
                    );
                  })}
                </div>

                {/* PIE: REMONTADAS Y DATOS FUERA DE ANÁLISIS */}
                <div style={{ marginTop: '20px', paddingTop: '14px', borderTop: '1px solid var(--border)', display: 'flex', flexWrap: 'wrap', gap: '20px', fontSize: '0.75rem' }}>
                  <div>
                    <span style={{ color: 'var(--text-dim)' }}>Partidos remontados por nosotros: </span>
                    <strong style={{ color: '#10b981' }}>{estadoDelPartido.remontadas}</strong>
                  </div>
                  <div>
                    <span style={{ color: 'var(--text-dim)' }}>Ventajas que no supimos sostener: </span>
                    <strong style={{ color: '#ef4444' }}>{estadoDelPartido.remontados}</strong>
                  </div>
                  {estadoDelPartido.nosAbrieron.pj > 0 && (
                    <div>
                      <span style={{ color: 'var(--text-dim)' }}>Cuando nos abren el marcador: </span>
                      <strong>{estadoDelPartido.nosAbrieron.v}V {estadoDelPartido.nosAbrieron.e}E {estadoDelPartido.nosAbrieron.d}D</strong>
                    </div>
                  )}
                  {estadoDelPartido.sinGoles > 0 && (
                    <div>
                      <span style={{ color: 'var(--text-dim)' }}>Sin goles (0-0): </span>
                      <strong>{estadoDelPartido.sinGoles}</strong>
                    </div>
                  )}
                </div>

                {estadoDelPartido.descartados > 0 && (
                  <div style={{ marginTop: '12px', fontSize: '0.7rem', color: 'var(--text-dim)', lineHeight: 1.5 }}>
                    <Icono nombre="aviso" size="1.2em" relleno="propio" style={{ marginRight: 6 }} />{estadoDelPartido.descartados} de {estadoDelPartido.candidatos} partidos quedaron fuera de este análisis: los goles cargados no coinciden con el resultado final, así que el marcador no se puede reconstruir sin inventar. Se arregla completando los goles (propios y del rival) en la toma de datos.
                  </div>
                )}
              </>
            )}
          </div>

          <div style={{ display: 'grid', gridTemplateColumns: 'repeat(auto-fit, minmax(min(300px, 100%), 1fr))', gap: '20px' }}>
            
            {/* MAPA DE DISPERSIÓN DE GOLES INTELIGENTE */}
            <div className="bento-card">
              <div className="stat-label" style={{ marginBottom: '20px', display: 'flex', alignItems: 'center' }}>
                MAPA DE DISPERSIÓN xG <InfoBox texto="Punto exacto desde donde se pateó. El tamaño de la burbuja refleja la calidad de la chance (xG). Burbujas grandes = goles cantados. Burbujas chicas = goles fuera de contexto o de muy lejos." />
              </div>
              <Expl on={ex}>Desde dónde se remató cada gol. Atacamos hacia la derecha. El tamaño del punto es su xG: más grande = chance más clara.</Expl>
              <div style={{ display: 'flex', justifyContent: 'center', alignItems: 'center', padding: '10px 0' }}>
                <div className="pitch-container" style={{ width: '100%', maxWidth: '500px', aspectRatio: '2/1', overflow: 'hidden', position: 'relative', background: 'var(--panel)', border: '2px solid rgba(255,255,255,0.1)' }}>
                  
                  <div style={{ position: 'absolute', left: '50%', top: 0, bottom: 0, width: '2px', backgroundColor: 'rgba(255,255,255,0.1)', transform: 'translateX(-50%)' }}></div>
                  <div style={{ position: 'absolute', left: '50%', top: '50%', width: '15%', height: '30%', border: '2px solid rgba(255,255,255,0.1)', borderRadius: '50%', transform: 'translate(-50%, -50%)' }}></div>
                  <div style={{ position: 'absolute', left: 0, top: '25%', bottom: '25%', width: '15%', border: '2px solid rgba(255,255,255,0.1)', borderLeft: 'none', borderRadius: '0 100px 100px 0' }}></div>
                  <div style={{ position: 'absolute', right: 0, top: '25%', bottom: '25%', width: '15%', border: '2px solid rgba(255,255,255,0.1)', borderRight: 'none', borderRadius: '100px 0 0 100px' }}></div>

                  {dataAnalizada.mapaGoles.map((g, i) => {
                    if (g.x == null || g.y == null) return null;
                    
                    // Cálculo dinámico del radio en función del xG (mínimo 8px, máximo sumando 20px extra para un gol hecho)
                    const baseSize = 8;
                    const xgMultiplier = g.xgCalc != null ? (g.xgCalc * 25) : 2; 
                    const size = baseSize + xgMultiplier;

                    return (
                      <div 
                        key={i} 
                        title={`Gol vs ${partidos.find(p=>p.id===g.id_partido)?.rival} - xG: ${g.xgCalc?.toFixed(2) || 'S/D'} - ${g.distancia?.toFixed(1)}m`}
                        style={{ 
                          position: 'absolute', 
                          left: `${g.x}%`, top: `${g.y}%`, 
                          width: `${size}px`, height: `${size}px`, 
                          backgroundColor: filtroEquipo === 'Rival' ? '#ef4444' : '#00ff88', 
                          border: '1px solid rgba(0,0,0,0.5)', 
                          borderRadius: '50%', 
                          transform: 'translate(-50%, -50%)', 
                          opacity: 0.85, zIndex: 2, 
                          boxShadow: filtroEquipo === 'Rival' ? '0 0 5px rgba(239,68,68,0.5)' : '0 0 5px rgba(0,255,136,0.5)'
                        }} 
                      />
                    )
                  })}
                </div>
              </div>
            </div>

            {/* CONEXIONES LETALES */}
            <div className="bento-card">
              <div className="stat-label" style={{ marginBottom: '20px', color: '#c084fc', display: 'flex', alignItems: 'center' }}>CONEXIONES LETALES <InfoBox texto="Las duplas Asistidor → Goleador más efectivas del equipo." /></div>
              <Expl on={ex}>Las duplas asistidor → goleador que más goles armaron.</Expl>
              {dataAnalizada.topConexiones.length === 0 ? (
                 <div style={{ color: 'var(--text-dim)', fontSize: '0.8rem', textAlign: 'center', marginTop: '30px' }}>No hay goles asistidos registrados.</div>
              ) : (
                <div style={{ display: 'flex', flexDirection: 'column', gap: '10px' }}>
                  {dataAnalizada.topConexiones.map((con, idx) => (
                    <div key={idx} style={{ display: 'flex', alignItems: 'center', justifyContent: 'space-between', padding: '12px', background: 'rgba(192, 132, 252, 0.05)', border: '1px solid rgba(192, 132, 252, 0.2)', borderRadius: '6px' }}>
                      <div style={{ display: 'flex', alignItems: 'center', gap: '15px', flex: 1 }}>
                        <div style={{ flex: 1, textAlign: 'right', fontWeight: 800, fontSize: '0.8rem', color: 'var(--text)' }}>{getNombre(con.asistidor)}</div>
                        <div style={{ color: '#c084fc', fontSize: '1rem' }}><Icono nombre="avanzar" size="1.2em" relleno="propio" /></div>
                        <div style={{ flex: 1, textAlign: 'left', fontWeight: 800, fontSize: '0.8rem', color: '#00ff88' }}>{getNombre(con.definidor)}</div>
                      </div>
                      <div style={{ fontSize: '1.2rem', fontWeight: 900, color: 'var(--text)', marginLeft: '20px', background: 'var(--bg)', padding: '2px 10px', borderRadius: '4px', border: '1px solid var(--border)' }}>
                        {con.cantidad}
                      </div>
                    </div>
                  ))}
                </div>
              )}
            </div>

          </div>

          {/* TABLA DE DESGLOSE */}
          <div className="bento-card">
            <div className="stat-label" style={{ marginBottom: '20px' }}>REGISTRO DETALLADO DE GOLES</div>
                <Expl on={ex}>Cada gol con el minuto, quién asistió, de qué jugada salió, su xG y desde dónde se remató.</Expl>
            <TablaResponsive
              filas={dataAnalizada.tablaGoles}
              columnas={COLS_GOLES}
              colsClave={['minuto', 'xg', 'origen']}
              grupos={GRUPOS_GOLES}
              gruposLabel={GRUPOS_GOLES_LABEL}
              titulo="REGISTRO DETALLADO DE GOLES"
              vacio="No hay goles registrados con estos filtros."
              getId={(g) => g.id}
              getTitulo={(g) => `${g.autor}`}
              getSubtitulo={(g) => `vs ${g.rival.toUpperCase()} · ${g.competicion}`}
              colorCelda={(g, col) => {
                if (col.k === 'xg') return '#a855f7';
                if (col.k === 'minuto') return 'var(--accent)';
                if (col.k === 'asistidor') return '#c084fc';
                return 'var(--text)';
              }}
            >
            <div style={{ overflowX: 'auto' }}>
              <table style={{ width: '100%', textAlign: 'center', borderCollapse: 'collapse' }}>
                <thead>
                  <tr style={{ borderBottom: '1px solid var(--border)', color: 'var(--text-dim)', fontSize: '0.75rem' }}>
                    <th style={{ padding: '10px', textAlign: 'left' }}>PARTIDO</th>
                    <th>MINUTO</th>
                    <th>AUTOR</th>
                    <th>ASISTENCIA</th>
                    <th>ORIGEN TÁCTICO</th>
                    <th>xG</th>
                    <th>DISTANCIA</th>
                  </tr>
                </thead>
                <tbody>
                  {dataAnalizada.tablaGoles.map(g => (
                    <tr key={g.id} style={{ borderBottom: '1px solid var(--border)', fontSize: '0.85rem' }}>
                      <td style={{ padding: '12px 10px', textAlign: 'left', fontWeight: 700 }}>vs {g.rival.toUpperCase()} <span style={{ color: 'var(--text-dim)', fontSize: '0.65rem', display: 'block' }}>{g.competicion}</span></td>
                      <td style={{ color: 'var(--accent)' }}>{g.minuto !== null ? `${g.minuto}' ${g.periodo}` : '-'}</td>
                      <td style={{ fontWeight: 800, color: filtroEquipo === 'Rival' ? '#ef4444' : '#00ff88' }}>{g.autor}</td>
                      <td style={{ color: '#c084fc', fontWeight: 700 }}>{g.asistidor}</td>
                      <td>
                        <span style={{ background: COLORS_ORIGEN[g.origen] || '#4b5563', color: g.origen === 'Penal / Sexta Falta' ? '#000' : '#fff', padding: '3px 8px', borderRadius: '4px', fontSize: '0.7rem', fontWeight: 800 }}>
                          {g.origen.toUpperCase()}
                        </span>
                        {g.modificadores && <div style={{ fontSize: '0.6rem', color: 'var(--text-dim)', marginTop: '3px' }}>{g.modificadores}</div>}
                      </td>
                      <td style={{ color: '#a855f7', fontWeight: 700, fontFamily: 'JetBrains Mono, monospace' }}>{g.xg}</td>
                      <td style={{ color: 'var(--text-dim)' }}>{g.distancia}</td>
                    </tr>
                  ))}
                </tbody>
              </table>
            </div>
            </TablaResponsive>
          </div>

        </div>
      )}

      <ModalPlaca
        abierto={mostrarPlaca}
        onCerrar={() => setMostrarPlaca(false)}
        nombreArchivo={`origen-goles-${datosPlaca.club.nombre}`}
      >
        {(formato) => <PlacaGoles datos={datosPlaca} formato={formato} />}
      </ModalPlaca>
    </div>
  );
}

const selectStyle = { 
  padding: '8px 15px', 
  fontSize: '0.85rem', 
  background: 'var(--panel)', 
  color: 'var(--accent)', 
  border: '1px solid var(--border)', 
  borderRadius: '4px', 
  outline: 'none',
  fontWeight: 800,
  cursor: 'pointer'
};

export default OrigenGoles;