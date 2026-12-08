import React, { useState, useEffect, useMemo, useRef } from 'react';
import { useConfigClub, segunClub } from '../club/useConfigClub';
import { useEsMovil } from '../utils/useEsMovil';
import DiasDeLaSemana from '../components/DiasDeLaSemana';
import CargandoTemporada, { FalloTemporada } from '../components/CargandoTemporada';
import { supabase } from '../supabase';
import simpleheat from 'simpleheat';
import { 
  LineChart, Line, XAxis, YAxis, CartesianGrid, Tooltip as RechartsTooltip, ResponsiveContainer, 
  Radar, RadarChart, PolarGrid, PolarAngleAxis, PolarRadiusAxis,
  BarChart, Bar, Legend, ScatterChart, Scatter, ZAxis, Label,
  PieChart, Pie, Cell, ComposedChart, AreaChart, Area
} from 'recharts';

import { analizarTemporadaGlobal } from '../analytics/seasonEngine';
import { analizarABP, ordenarEventos } from '../analytics/engine';
import InfoBox from '../components/InfoBox';
import { getColorAccion } from '../utils/helpers';
import ModalPlaca from '../placas/ModalPlaca';
import PlacaTemporada from '../placas/PlacaTemporada';
import { datosDelClub } from '../placas/club';
import { TablaResponsive } from '../components/TablaResponsive';
import { fetchPorLotes, fetchPaginado } from '../utils/supaPaginado';

/* Analiza la secuencia completa de resultados (más viejo -> más reciente).
   Devuelve la racha actual y los récords históricos del período filtrado. */
const analizarRachas = (historial = []) => {
  const r = {
    actualTipo: null, actualLargo: 0,
    mejorGanando: 0, mejorInvicto: 0, peorSinGanar: 0, peorPerdiendo: 0,
    inicioRachaActual: historial.length,
  };
  if (historial.length === 0) return r;

  let gan = 0, inv = 0, sinGanar = 0, perd = 0;
  historial.forEach(h => {
    if (h.resultado === 'V') { gan++; inv++; sinGanar = 0; perd = 0; }
    else if (h.resultado === 'E') { gan = 0; inv++; sinGanar++; perd = 0; }
    else { gan = 0; inv = 0; sinGanar++; perd++; }
    if (gan > r.mejorGanando) r.mejorGanando = gan;
    if (inv > r.mejorInvicto) r.mejorInvicto = inv;
    if (sinGanar > r.peorSinGanar) r.peorSinGanar = sinGanar;
    if (perd > r.peorPerdiendo) r.peorPerdiendo = perd;
  });

  // Racha actual: cuántos partidos seguidos al final comparten resultado
  const ultimo = historial[historial.length - 1].resultado;
  let largo = 0;
  for (let i = historial.length - 1; i >= 0; i--) {
    if (historial[i].resultado === ultimo) largo++;
    else break;
  }
  r.actualTipo = ultimo;
  r.actualLargo = largo;
  r.inicioRachaActual = historial.length - largo;
  return r;
};
import { useAuth } from '../context/AuthContext'; 
import { esModoKiosco, tablaJugadores } from '../utils/kiosco';
import { Icono } from '../iconos';
import { useVistaModerna } from '../ui/vista';
import TemporadaRendimiento from '../ui/pantallas/TemporadaRendimiento';
import TemporadaModerno from '../ui/pantallas/TemporadaModerno';
import Expl from '../components/analisis/Expl';
import { useExplicaciones } from '../components/analisis/useExplicaciones';
import InformeTemporada from '../components/informe/InformeTemporada';

const GRUPOS_QUINT = { q: 'var(--accent)' };
const GRUPOS_QUINT_LABEL = { q: 'ESTADÍSTICAS DEL QUINTETO' };
const COLS_QUINT = [
  { k: 'gol', t: 'GOL (F-C)', g: 'q', r: q => `${q.golesFavor} - ${q.golesContra}` },
  { k: 'rem', t: 'REMATES', g: 'q', r: q => `${q.rematesFavor || 0} - ${q.rematesContra || 0}` },
  { k: 'recperd', t: 'REC-PERD', g: 'q', r: q => `${q.recuperaciones || 0} - ${q.perdidas || 0}` },
  { k: 'faltas', t: 'FALTAS (R-C)', g: 'q', r: q => `${q.faltasRecibidas || 0} - ${q.faltasCometidas || 0}` },
  { k: 'tarj', txt: 'Amarillas/Rojas', t: <><Icono nombre="tarjeta" size={14} />/<Icono nombre="tarjeta" color="roja" size={14} /></>, g: 'q', r: q => `${q.amarillas || 0}/${q.rojas || 0}` },
  { k: 'rat', t: 'RATING', g: 'q', r: q => q.balanceRating.toFixed(1) },
];

// COMPONENTE: Malla de Microzonas Tácticas (Filtro ZONAS)
const MallaTacticaInteractiva = ({ eventos, maxCount }) => {
  const zX = ['Z1', 'Z2', 'Z3', 'Z4'];
  const zY = ['I', 'C', 'D'];

  const counts = useMemo(() => {
    const map = {};
    eventos.forEach(ev => {
      const x = ev.zona_x_norm !== undefined ? ev.zona_x_norm : ev.zona_x;
      const y = ev.zona_y_norm !== undefined ? ev.zona_y_norm : ev.zona_y;
      if (x == null || y == null) return;
      
      const col = x < 25 ? 'Z1' : x < 50 ? 'Z2' : x < 75 ? 'Z3' : 'Z4';
      const row = y < 33.33 ? 'I' : y < 66.66 ? 'C' : 'D';
      const key = `${col}-${row}`;
      map[key] = (map[key] || 0) + 1;
    });
    return map;
  }, [eventos]);

  return (
    <svg viewBox="0 0 100 50" style={{ position: 'absolute', inset: 0, width: '100%', height: '100%', zIndex: 1, pointerEvents: 'none' }}>
      {zX.map((xVal, colIdx) => (
        zY.map((yVal, rowIdx) => {
          const key = `${xVal}-${yVal}`;
          const count = counts[key] || 0;
          const opacity = count > 0 ? Math.min(0.8, (count / (maxCount || 10)) * 0.6 + 0.1) : 0;
          return (
            <g key={key}>
              <rect 
                x={colIdx * 25} y={rowIdx * 16.66} 
                width="25" height="16.66" 
                fill={count > 0 ? `rgba(59, 130, 246, ${opacity})` : 'transparent'} 
                stroke="rgba(255,255,255,0.1)" 
                strokeWidth="0.1" 
              />
              <text 
                x={(colIdx * 25) + 1} y={(rowIdx * 16.66) + 3} 
                fill="rgba(255,255,255,0.25)" fontSize="2" fontWeight="bold"
              >
                {key}
              </text>
              
              {count > 0 && (
                <text 
                  x={(colIdx * 25) + 12.5} y={(rowIdx * 16.66) + 10} 
                  fill="#fff" fontSize="6" textAnchor="middle" fontWeight="900" 
                  style={{ filter: 'drop-shadow(0px 0px 2px rgba(0,0,0,1))' }}
                >
                  {count}
                </text>
              )}
            </g>
          );
        })
      ))}
    </svg>
  );
};

// COMPONENTE: Momentum de la Temporada (Partido a Partido)
const GraficoMomentumTemporada = ({ partidos, eventos, alto = 280, estilo }) => {
  const [metrica, setMetrica] = useState('golesFavor'); 

  const dataProcesada = useMemo(() => {
    if (!partidos || partidos.length === 0 || !eventos) return [];
    
    const parseDate = (str) => {
      if (!str) return 0;
      try {
        const clean = String(str).trim().split('T')[0];
        let parts = clean.split('-');
        if (parts.length < 3) parts = clean.split('/');
        if (parts.length < 3) return 0;
        if (parts[0].length === 4) return new Date(parseInt(parts[0]), parseInt(parts[1]) - 1, parseInt(parts[2])).getTime();
        if (parts[2].length === 4) return new Date(parseInt(parts[2]), parseInt(parts[1]) - 1, parseInt(parts[0])).getTime();
        return 0;
      } catch { return 0; }
    };

    const partidosOrdenados = [...partidos].sort((a, b) => parseDate(a.fecha) - parseDate(b.fecha));

    return partidosOrdenados.map((p, index) => {
      const evsPartido = eventos.filter(e => e.id_partido === p.id);
      
      let stats = {
         golesF: 0, golesC: 0, faltasR: 0, tarjetas: 0,
         rematesF: 0, rematesC: 0, recuperaciones: 0,
         accionesRival: 0, totalAcciones: 0
      };

      evsPartido.forEach(ev => {
        const prop = ev.equipo === 'Propio';
        
        if (ev.accion === 'Gol' || ev.accion === 'Remate - Gol') { if(prop) stats.golesF++; else stats.golesC++; }
        if (ev.accion?.includes('Remate')) { if(prop) stats.rematesF++; else stats.rematesC++; }
        if (ev.accion === 'Recuperación' && prop) stats.recuperaciones++;
        if (ev.accion === 'Falta recibida' || ev.accion === 'Penal a favor') stats.faltasR++;
        if (prop && (ev.accion?.toLowerCase().includes('amarilla') || ev.accion?.toLowerCase().includes('roja'))) stats.tarjetas++;
        
        if (prop) {
           stats.totalAcciones++;
           const xNorm = ev.zona_x_norm !== undefined ? ev.zona_x_norm : ev.zona_x;
           if (xNorm > 50) stats.accionesRival++;
        }
      });

      return {
        nombre: `F${index + 1}`,
        rival: p.rival || 'Rival',
        golesFavor: stats.golesF,
        golesContra: stats.golesC,
        rematesFavor: stats.rematesF,
        rematesContra: stats.rematesC,
        recuperaciones: stats.recuperaciones,
        dominio: stats.totalAcciones > 0 ? Number(((stats.accionesRival / stats.totalAcciones) * 100).toFixed(0)) : 50,
        faltasRecibidas: stats.faltasR,
        tarjetas: stats.tarjetas
      };
    });
  }, [partidos, eventos]);

  const configMetricas = {
    golesFavor: { key: 'golesFavor', label: 'Goles a Favor', color: '#10b981' }, 
    golesContra: { key: 'golesContra', label: 'Goles en Contra', color: '#ef4444' }, 
    rematesFavor: { key: 'rematesFavor', label: 'Remates Realizados', color: '#3b82f6' },
    rematesContra: { key: 'rematesContra', label: 'Remates Concedidos', color: '#f97316' },
    recuperaciones: { key: 'recuperaciones', label: 'Recuperaciones (Intensidad)', color: '#8b5cf6' },
    dominio: { key: 'dominio', label: 'Dominio Territorial (%)', color: '#0ea5e9' },
    faltasRecibidas: { key: 'faltasRecibidas', label: 'Faltas Recibidas', color: '#f472b6' }, 
    tarjetas: { key: 'tarjetas', label: 'Indisciplina (Tarjetas)', color: '#f59e0b' } 
  };

  const { key, label, color } = configMetricas[metrica];

  if (!partidos || partidos.length === 0) return null;

  return (
    <div className="bento-card" style={{ padding: '20px', marginTop: '20px', marginBottom: '20px', borderTop: `3px solid ${color}`, display: 'flex', flexDirection: 'column', ...estilo }}>
      <div style={{ display: 'flex', justifyContent: 'space-between', alignItems: 'center', marginBottom: '15px', flexWrap: 'wrap', gap: '10px' }}>
        <h3 style={{ color: 'var(--text)', margin: 0, fontSize: '1.2rem', fontWeight: 700 }}>
          Momentum de la Temporada <span style={{ color: 'var(--text-dim)', fontSize: '0.9rem' }}>({partidos.length} PJ)</span>
        </h3>
        
        <select
          value={metrica}
          onChange={(e) => setMetrica(e.target.value)}
          style={{ background: 'var(--panel)', color: 'var(--text)', border: '1px solid var(--border)', padding: '8px 12px', borderRadius: '6px', cursor: 'pointer', fontWeight: 600, outline: 'none' }}
        >
          <optgroup label="Efectividad y Peligro">
            <option value="golesFavor">Evolución: Goles a Favor</option>
            <option value="golesContra">Evolución: Goles en Contra</option>
            <option value="rematesFavor">Evolución: Remates Realizados</option>
            <option value="rematesContra">Evolución: Remates Concedidos</option>
          </optgroup>
          <optgroup label="Actitud y Táctica">
            <option value="dominio">Tendencia: Dominio Territorial (%)</option>
            <option value="recuperaciones">Actitud: Recuperaciones Totales</option>
          </optgroup>
          <optgroup label="Fricción">
            <option value="faltasRecibidas">Evolución: Faltas Recibidas</option>
            <option value="tarjetas">Tendencia: Indisciplina (Tarjetas A+R)</option>
          </optgroup>
        </select>
      </div>

      {/* El gráfico va en una capa absoluta: llena lo que le toque a la
          tarjeta (en la compu se estira hasta el alto de la columna de al
          lado) sin empujar ese alto, así puede volver a achicarse. */}
      <div style={{ position: 'relative', width: '100%', flex: 1, minHeight: alto }}>
      <div style={{ position: 'absolute', inset: 0 }}>
        <ResponsiveContainer width="100%" height="100%">
          <AreaChart data={dataProcesada} margin={{ top: 10, right: 10, left: -20, bottom: 0 }}>
            <defs>
              <linearGradient id={`colorMomentumTemporada_${key}`} x1="0" y1="0" x2="0" y2="1">
                <stop offset="5%" stopColor={color} stopOpacity={0.6}/>
                <stop offset="95%" stopColor={color} stopOpacity={0.0}/>
              </linearGradient>
            </defs>
            <CartesianGrid strokeDasharray="3 3" stroke="var(--border)" vertical={false} />
            <XAxis dataKey="nombre" stroke="var(--border)" tick={{ fill: 'var(--text-dim)', fontSize: 11 }} tickLine={false} axisLine={false} />
            <YAxis stroke="var(--border)" tick={{ fill: 'var(--text-dim)', fontSize: 11 }} tickLine={false} axisLine={false} />
            <RechartsTooltip
              contentStyle={{ backgroundColor: 'var(--panel)', borderColor: color, color: 'var(--text)', borderRadius: '8px', padding: '10px' }}
              itemStyle={{ color: 'var(--text)', fontWeight: 'bold' }}
              labelStyle={{ color: 'var(--text-dim)', marginBottom: '5px' }}
              formatter={(value, name, props) => [key === 'dominio' ? `${value}%` : value, `vs ${props.payload.rival}`]}
            />
            <Area 
              type="monotone" 
              dataKey={key} 
              name={label} 
              stroke={color} 
              strokeWidth={3} 
              fillOpacity={1} 
              fill={`url(#colorMomentumTemporada_${key})`} 
              activeDot={{ r: 6, fill: 'var(--panel)', stroke: color, strokeWidth: 2 }} 
            />
          </AreaChart>
        </ResponsiveContainer>
      </div>
      </div>
    </div>
  );
};

function Temporada() {
  const { perfil } = useAuth(); 

  const [partidos, setPartidos] = useState([]);
  const [jugadores, setJugadores] = useState([]);
  const [eventos, setEventos] = useState([]);
  
  /* En el kiosco el jugador ve toda la temporada, pero sólo de SU
     categoría: el selector queda fijo en ella. */
  const catKiosco = esModoKiosco() ? (localStorage.getItem('kiosco_categoria') || null) : null;

  // ESTADOS DE FILTROS AVANZADOS
  const [filtroCategoria, setFiltroCategoria] = useState(catKiosco || 'Todas');
  const [filtroCompeticion, setFiltroCompeticion] = useState('Todas'); 
  const [filtroCondicion, setFiltroCondicion] = useState('Todas');
  const [filtroResultado, setFiltroResultado] = useState('Todos');
  const [filtroRival, setFiltroRival] = useState('Todos');
  const [filtroRacha, setFiltroRacha] = useState('Todos');

  const [filtroAccionMapa, setFiltroAccionMapa] = useState(''); 
  const [tipoMapa, setTipoMapa] = useState('calor'); 

  const [mostrarReporte, setMostrarReporte] = useState(false);
  const [mostrarInforme, setMostrarInforme] = useState(false);
  // Rediseño en prueba: sólo lo ve el superusuario con la interfaz moderna.
  const enPrueba = useVistaModerna();
  const [seccionT, setSeccionT] = useState('rend');
  const [explicar, cambiarExplicar] = useExplicaciones();
  const ex = enPrueba && explicar;

  /* Temporada no tenía ningún estado de carga: se dibujaba con las listas
     vacías y de golpe saltaba a los números. El que la abría veía una
     pantalla rota durante varios segundos sin saber si estaba cargando o si
     se había roto de verdad. */
  const [carga, setCarga] = useState({ paso: 'partidos', partidos: 0, lotesHechos: 0, lotesTotal: 0, filas: 0 });
  const [cargando, setCargando] = useState(true);
  const [fallo, setFallo] = useState(null);
  const [intento, setIntento] = useState(0);

  const esMovil = useEsMovil();
  const heatmapRef = useRef(null);

  useEffect(() => {
    const rolStr = typeof perfil?.rol === 'string' ? perfil.rol.trim().toUpperCase() : '';
    
    let cats = [];
    if (Array.isArray(perfil?.categorias_asignadas)) {
      cats = perfil.categorias_asignadas;
    } else if (typeof perfil?.categorias_asignadas === 'string') {
      cats = [perfil.categorias_asignadas];
    }

    if (catKiosco) {
      setFiltroCategoria(catKiosco);
      return;
    }
    if (rolStr !== 'SUPERUSER' && cats.length === 1) {
      setFiltroCategoria(cats[0]); 
    }
  }, [perfil, catKiosco]);

  useEffect(() => {
    let cancelado = false;

    async function obtenerDatosGlobales() {
      const clubId = localStorage.getItem('club_id');
      let queryPartidos = supabase
        .from('partidos')
        .select('*')
        .or('condicion.is.null,condicion.neq.Neutral')
        .in('estado', ['Finalizado', 'Jugado'])
        .order('fecha', { ascending: false });
      if (clubId) queryPartidos = queryPartidos.eq('club_id', clubId);
      const { data: p } = await queryPartidos;
        
      setCarga((c) => ({ ...c, paso: 'plantel' }));

      /* Esta consulta NO tenía filtro de club: se bajaba el plantel de todos
         los clubes y recién después se descartaba en el navegador. Con el
         mismo criterio que la de partidos, ahora lo recorta el servidor.
         Va por fetchPaginado porque sin filtro (vista global del superuser)
         puede pasar el techo de 1000 filas que PostgREST corta sin avisar.
         Ojo: la consulta se arma de nuevo en cada llamada. Los builders de
         supabase-js son thenables de un solo uso; reutilizar el mismo objeto
         devuelve vacío en la segunda página. */
      const armarJugadores = () => {
        let q = supabase.from(tablaJugadores()).select('*').order('id', { ascending: true });
        if (clubId) q = q.eq('club_id', clubId);
        return q;
      };
      const j = await fetchPaginado(armarJugadores);
      
      let pFiltrados = p || [];
      let jFiltrados = j || [];
      
      const rolStr = typeof perfil?.rol === 'string' ? perfil.rol.trim().toUpperCase() : '';
      
      // Con categorías asignadas (cualquier rol salvo superusuario) se ve sólo eso; el CT sin asignadas, nada.
      const tieneAsignadas = Array.isArray(perfil?.categorias_asignadas) ? perfil.categorias_asignadas.length > 0 : !!perfil?.categorias_asignadas;
      if (rolStr === 'CT' || (rolStr !== 'SUPERUSER' && tieneAsignadas)) {
        let catPermitidas = [];
        if (Array.isArray(perfil?.categorias_asignadas)) {
          catPermitidas = perfil.categorias_asignadas;
        } else if (typeof perfil?.categorias_asignadas === 'string') {
          catPermitidas = perfil.categorias_asignadas.split(',');
        }

        const catNormalizadas = catPermitidas
          .filter(c => c != null)
          .map(c => String(c).trim().toLowerCase());
        
        pFiltrados = pFiltrados.filter(part => 
          part.categoria && catNormalizadas.includes(String(part.categoria).trim().toLowerCase())
        );
        jFiltrados = jFiltrados.filter(jug => 
          jug.categoria && catNormalizadas.includes(String(jug.categoria).trim().toLowerCase())
        );
      }
      
      /* LO QUE SE TRAE, Y LO QUE NO
       *
       * Antes los eventos se pedían SIN un solo filtro —`.select('*')` a secas
       * sobre toda la tabla— y recién con todo descargado se descartaban en el
       * navegador los que no eran de los partidos filtrados. O sea que
       * mirando una categoría se bajaba igual la temporada entera de todas.
       * Ahora el filtro lo hace el servidor, que para eso tiene el índice.
       *
       * Y se pedían de a una página por vez con `.range()` SIN `.order()`:
       * .range() es un OFFSET, y sin un orden estable Postgres puede devolver
       * la misma fila en dos páginas y perder otra. `fetchPorLotes` ordena,
       * parte la lista de ids para que no reviente el largo de la URL, y trae
       * los lotes de a tres en paralelo.
       *
       * Las tres lecturas son independientes entre sí, así que van juntas: los
       * ids de partido ya se conocen antes de resolver los escudos. */
      const idsPartidosPermitidos = pFiltrados.map(part => part.id);
      setCarga((c) => ({ ...c, paso: 'eventos', partidos: idsPartidosPermitidos.length }));

      const [{ data: c }, { data: r }, todosLosEventos] = await Promise.all([
        clubId
          ? supabase.from('clubes').select('escudo_url').eq('id', clubId).single()
          : Promise.resolve({ data: null }),
        supabase.from('rivales').select('id, escudo'),
        fetchPorLotes(idsPartidosPermitidos, (lote) =>
          supabase.from('eventos').select('*')
            .in('id_partido', lote)
            .order('id', { ascending: true }),
          { onProgreso: (a) => setCarga((c) => ({ ...c, ...a })) }
        ),
      ]);

      const escudoMiClub = c?.escudo_url || null;

      const pConEscudos = pFiltrados.map(part => {
           const rivalInfo = (r || []).find(riv => riv.id === part.rival_id);
           return {
               ...part,
               escudo_propio: escudoMiClub,
               escudo_rival: part.escudo_rival || rivalInfo?.escudo || null
           };
      });

      setPartidos(pConEscudos);
      setJugadores(jFiltrados); 
      setEventos(todosLosEventos);
      setCarga((c) => ({ ...c, paso: 'listo' }));
    }
    
    if (perfil) {
      /* El error se tragaba en silencio: si la lectura fallaba, la pantalla
         quedaba vacía para siempre, indistinguible de "este club todavía no
         jugó nada". Ahora se muestra, y se puede reintentar. */
      obtenerDatosGlobales()
        .then(() => { if (!cancelado) setCargando(false); })
        .catch((e) => {
          console.error('Error cargando Temporada:', e);
          if (!cancelado) { setFallo(e?.message || null); setCargando(false); }
        });
    }
    return () => { cancelado = true; };
  }, [perfil, intento]);

  // =========================================================================
  // LISTAS DESPLEGABLES ÚNICAS PARA LOS FILTROS
  // =========================================================================
  const configClub = useConfigClub();   // orden y lista del configurador del club
  const categoriasUnicas = useMemo(() => {
    return segunClub([...new Set(partidos.map(p => p.categoria).filter(Boolean).map(c => String(c).trim()))], configClub, { soloLasDeDatos: true });
  }, [partidos, configClub]);

  const competicionesUnicas = useMemo(() => {
    return [...new Set(partidos.map(p => p.competicion).filter(Boolean).map(c => String(c).trim()))];
  }, [partidos]);

  const rivalesUnicos = useMemo(() => {
    return [...new Set(partidos.map(p => p.rival).filter(Boolean).map(c => String(c).trim()))].sort();
  }, [partidos]);

  // =========================================================================
  // MOTOR DE FILTRADO AVANZADO Y ORDEN CRONOLÓGICO
  // =========================================================================
  const { partidosFiltrados, eventosFiltrados } = useMemo(() => {
    const catFiltro = String(filtroCategoria || 'Todas').trim().toLowerCase();
    const compFiltro = String(filtroCompeticion || 'Todas').trim().toLowerCase();
    const condFiltro = String(filtroCondicion || 'Todas').trim().toLowerCase();
    const resFiltro = String(filtroResultado || 'Todos').trim().toLowerCase();
    const rivFiltro = String(filtroRival || 'Todos').trim().toLowerCase();

    let pFiltrados = partidos.filter(p => {
      const pCat = String(p.categoria || '').trim().toLowerCase();
      const pComp = String(p.competicion || '').trim().toLowerCase();
      const pCond = String(p.condicion || '').trim().toLowerCase();
      const pRiv = String(p.rival || '').trim().toLowerCase();

      const pasaCategoria = catFiltro === 'todas' || pCat === catFiltro;
      const pasaCompeticion = compFiltro === 'todas' || pComp === compFiltro;
      const pasaCondicion = condFiltro === 'todas' || pCond === condFiltro;
      const pasaRival = rivFiltro === 'todos' || pRiv === rivFiltro;

      // Calculamos el resultado del partido para el filtro
      const golesP = Number(p.goles_propios) || 0;
      const golesR = Number(p.goles_rival) || 0;
      let calcRes = 'empate';
      if (golesP > golesR) calcRes = 'victoria';
      else if (golesP < golesR) calcRes = 'derrota';
      
      const pasaResultado = resFiltro === 'todos' || calcRes === resFiltro;

      return pasaCategoria && pasaCompeticion && pasaCondicion && pasaRival && pasaResultado;
    });

    // Ordenamiento cronológico necesario para aislar "Últimos X"
    const parseDate = (str) => {
      if (!str) return 0;
      try {
        const clean = String(str).trim().split('T')[0];
        let parts = clean.split('-');
        if (parts.length < 3) parts = clean.split('/');
        if (parts.length < 3) return 0;
        if (parts[0].length === 4) return new Date(parseInt(parts[0]), parseInt(parts[1]) - 1, parseInt(parts[2])).getTime();
        if (parts[2].length === 4) return new Date(parseInt(parts[2]), parseInt(parts[1]) - 1, parseInt(parts[0])).getTime();
        return 0;
      } catch { return 0; }
    };

    pFiltrados.sort((a, b) => parseDate(a.fecha) - parseDate(b.fecha));

    if (filtroRacha === 'ultimos5') pFiltrados = pFiltrados.slice(-5);
    if (filtroRacha === 'ultimos10') pFiltrados = pFiltrados.slice(-10);

    const idsPartidosFiltrados = pFiltrados.map(p => p.id);
    const evFiltrados = eventos.filter(ev => idsPartidosFiltrados.includes(ev.id_partido));

    return { partidosFiltrados: pFiltrados, eventosFiltrados: evFiltrados };
  }, [partidos, eventos, filtroCategoria, filtroCompeticion, filtroCondicion, filtroResultado, filtroRival, filtroRacha]);


  const analiticaGlobal = useMemo(() => {
    if (!partidosFiltrados || partidosFiltrados.length === 0) return null;

    const baseAnalytics = analizarTemporadaGlobal(partidosFiltrados, eventosFiltrados, jugadores, {
      categoria: 'Todas',
      competicion: 'Todas'
    });

    if (!baseAnalytics) return null;

    const abp = {
      corners: { favor: 0, contra: 0, rematesGenerados: 0 },
      laterales: { favor: 0, contra: 0, rematesGenerados: 0 },
      zonasLatFavor: { z1: 0, z2: 0, z3: 0, z4: 0 }
    };

    const statsAdicionales = {
      duelosOfeGanados: 0,
      duelosOfeTotales: 0,
      duelosDefGanados: 0,
      duelosDefTotales: 0,
      recuperaciones: 0,
      recuperacionesAltas: 0,
      perdidasPeligrosas: 0
    };

    const perfilRemate = { centro: 0, banda: 0, cerca: 0, lejos: 0 };
    const desgloseRemates = {
      propio: { goles: 0, atajados: 0, desviados: 0, rebatidos: 0 },
      rival: { goles: 0, atajados: 0, desviados: 0, rebatidos: 0 }
    };

    const origenGoles = {
      'Ataque Posicional': 0, 'Contraataque': 0, 'Recuperación Alta': 0, 'Error No Forzado': 0,
      'Córner': 0, 'Lateral': 0, 'Tiro Libre': 0, 'Penal / Sexta Falta': 0, 'No Especificado': 0
    };
    const golesZonas = {};
    
    const origenGolesRival = {
      'Ataque Posicional': 0, 'Contraataque': 0, 'Recuperación Alta': 0, 'Error No Forzado': 0,
      'Córner': 0, 'Lateral': 0, 'Tiro Libre': 0, 'Penal / Sexta Falta': 0, 'No Especificado': 0
    };

    let accionesCampoRival = 0;
    let totalAccionesPropias = 0;
    let rematesPropiosTotales = 0;
    let golesPropiosTotales = 0;
    let golesRivalesTotales = 0;

    baseAnalytics.evFiltrados.forEach((ev, i) => {
      const p = ev.equipo === 'Propio';
      
      const xNorm = ev.zona_x_norm !== undefined ? ev.zona_x_norm : ev.zona_x;
      const yNorm = ev.zona_y_norm !== undefined ? ev.zona_y_norm : ev.zona_y;
      
      if (p) {
        totalAccionesPropias++;
        if (xNorm > 50) accionesCampoRival++;

        if (ev.accion?.includes('Remate') || ev.accion === 'Gol') {
          rematesPropiosTotales++;
          if (ev.accion === 'Remate - Gol' || ev.accion === 'Gol') {
              golesPropiosTotales++;
              const origen = ev.origen_gol || 'No Especificado';
              if (origenGoles[origen] !== undefined) { origenGoles[origen]++; }
              else { origenGoles['No Especificado']++; }
              
              if (xNorm != null && yNorm != null) {
                const col = xNorm < 25 ? 'Z1' : xNorm < 50 ? 'Z2' : xNorm < 75 ? 'Z3' : 'Z4';
                const row = yNorm < 33.33 ? 'I' : yNorm < 66.66 ? 'C' : 'D';
                const zk = `${col}-${row}`;
                golesZonas[zk] = (golesZonas[zk] || 0) + 1;
              }
          }

          if (yNorm > 35 && yNorm < 65) perfilRemate.centro++;
          else perfilRemate.banda++;

          const dx = (100 - xNorm) * 0.4;
          const dy = Math.abs(50 - yNorm) * 0.2;
          const dist = Math.sqrt(dx*dx + dy*dy);
          if (dist < 8) perfilRemate.cerca++;
          else perfilRemate.lejos++;
        }

        if (ev.accion === 'Pérdida') { 
          for(let j=1; j<=3 && i+j < baseAnalytics.evFiltrados.length; j++) {
              if (baseAnalytics.evFiltrados[i+j].id_partido === ev.id_partido) {
                  if (baseAnalytics.evFiltrados[i+j].equipo === 'Rival' && baseAnalytics.evFiltrados[i+j].accion?.includes('Remate')) {
                      statsAdicionales.perdidasPeligrosas++;
                      break;
                  }
              } else break;
          }
        }
        else if (ev.accion === 'Recuperación') { 
          statsAdicionales.recuperaciones++; 
          if (xNorm > 66) statsAdicionales.recuperacionesAltas++;
        }
        else if (ev.accion === 'Duelo OFE Ganado') { statsAdicionales.duelosOfeGanados++; statsAdicionales.duelosOfeTotales++; }
        else if (ev.accion === 'Duelo OFE Perdido') { statsAdicionales.duelosOfeTotales++; }
        else if (ev.accion === 'Duelo DEF Ganado') { statsAdicionales.duelosDefGanados++; statsAdicionales.duelosDefTotales++; }
        else if (ev.accion === 'Duelo DEF Perdido') { statsAdicionales.duelosDefTotales++; }
      } else {
        if (ev.accion === 'Remate - Gol' || ev.accion === 'Gol') {
           golesRivalesTotales++;
           const origen = ev.origen_gol || 'No Especificado';
           if (origenGolesRival[origen] !== undefined) {
             origenGolesRival[origen]++;
           } else {
             origenGolesRival['No Especificado']++;
           }
        }
      }

      if (ev.accion === 'Remate - Gol' || ev.accion === 'Gol') {
        p ? desgloseRemates.propio.goles++ : desgloseRemates.rival.goles++;
      } else if (ev.accion === 'Remate - Atajado') {
        p ? desgloseRemates.propio.atajados++ : desgloseRemates.rival.atajados++;
      } else if (ev.accion === 'Remate - Desviado') {
        p ? desgloseRemates.propio.desviados++ : desgloseRemates.rival.desviados++;
      } else if (ev.accion === 'Remate - Rebatido') {
        p ? desgloseRemates.propio.rebatidos++ : desgloseRemates.rival.rebatidos++;
      }

      if (ev.accion === 'Córner') {
        if (p) {
          abp.corners.favor++;
        } else {
          abp.corners.contra++;
        }
      }
      if (ev.accion === 'Lateral') {
        if (p) {
          abp.laterales.favor++;
          if (xNorm < 25) abp.zonasLatFavor.z1++;
          else if (xNorm < 50) abp.zonasLatFavor.z2++;
          else if (xNorm < 75) abp.zonasLatFavor.z3++;
          else abp.zonasLatFavor.z4++;
        } else {
          abp.laterales.contra++;
        }
      }
    });

    const territoryPct = totalAccionesPropias > 0 ? ((accionesCampoRival / totalAccionesPropias) * 100).toFixed(0) : 50;

    const dataOrigenGol = Object.entries(origenGoles)
      .filter(([, valor]) => valor > 0)
      .map(([nombre, valor]) => ({ name: nombre, value: valor }));
      
    const dataOrigenGolRival = Object.entries(origenGolesRival)
      .filter(([, valor]) => valor > 0)
      .map(([nombre, valor]) => ({ name: nombre, value: valor }));

    /* Remates de córners y laterales a favor con la misma regla que el Resumen
       por partido (analizarABP: remate propio en los 10 s siguientes), partido por partido. */
    const porPartido = new Map();
    baseAnalytics.evFiltrados.forEach((ev) => { if (!porPartido.has(ev.id_partido)) porPartido.set(ev.id_partido, []); porPartido.get(ev.id_partido).push(ev); });
    porPartido.forEach((evs) => {
      const t = analizarABP(ordenarEventos(evs), 'Propio').totales.favor;
      abp.corners.rematesGenerados += t.corner?.remates || 0;
      abp.laterales.rematesGenerados += t.lateral?.remates || 0;
    });

    return { 
      ...baseAnalytics, 
      abp, 
      statsAdicionales,
      perfilRemate, 
      desgloseRemates,
      territoryPct, 
      rematesPropiosTotales, 
      golesPropiosTotales,
      golesRivalesTotales,
      dataOrigenGol,
      dataOrigenGolRival,
      golesZonas
    };
  }, [partidosFiltrados, eventosFiltrados, jugadores]);

  const mejoresQuintetos = useMemo(() => {
    if (!analiticaGlobal?.topQuintetos) return [];
    return [...analiticaGlobal.topQuintetos].sort((a, b) => b.balanceRating - a.balanceRating);
  }, [analiticaGlobal]);

  const peoresQuintetos = useMemo(() => {
    if (!analiticaGlobal?.peoresQuintetos) return [];
    return [...analiticaGlobal.peoresQuintetos].sort((a, b) => a.balanceRating - b.balanceRating);
  }, [analiticaGlobal]);

  const evMapa = analiticaGlobal?.evFiltrados.filter(ev => {
    if (!filtroAccionMapa) return ev.equipo === 'Propio';
    if (filtroAccionMapa === 'Falta recibida') {
      return ev.equipo === 'Rival' && ev.accion === 'Falta cometida';
    }
    if (filtroAccionMapa === 'Gol') {
      return ev.equipo === 'Propio' && (ev.accion === 'Gol' || ev.accion === 'Remate - Gol');
    }
    return ev.equipo === 'Propio' && ev.accion?.includes(filtroAccionMapa);
  }) || [];

  useEffect(() => {
    if (tipoMapa !== 'calor') return;
    if (!heatmapRef.current) return;
    
    const canvas = heatmapRef.current;
    const ctx = canvas.getContext('2d');
    ctx.clearRect(0, 0, canvas.width, canvas.height);
    if (!evMapa.length) return;

    const dataPoints = evMapa
      .filter(ev => (ev.zona_x_norm !== undefined ? ev.zona_x_norm : ev.zona_x) != null)
      .map(ev => {
        const x = ev.zona_x_norm !== undefined ? ev.zona_x_norm : ev.zona_x;
        const y = ev.zona_y_norm !== undefined ? ev.zona_y_norm : ev.zona_y;
        return [ (x / 100) * canvas.width, (y / 100) * canvas.height, 1 ];
      });

    const heat = simpleheat(canvas);
    heat.data(dataPoints);
    heat.radius(45, 30);
    heat.gradient({ 0.2: 'blue', 0.4: 'cyan', 0.6: 'lime', 0.8: 'yellow', 1.0: 'red' });
    const dynamicMax = Math.max(5, Math.floor(dataPoints.length / 15));
    heat.max(dynamicMax);
    heat.draw();
  }, [evMapa, tipoMapa]);

  const dataRadar = useMemo(() => {
    if (!analiticaGlobal || analiticaGlobal.statsEquipo.partidosJugados === 0) return [];
    const stats = analiticaGlobal.statsEquipo;
    const pj = stats.partidosJugados;

    const ofensiva = Math.min(100, (stats.xgTotal / pj) * 25); 
    const solidez = 100 - Math.min(100, (stats.xgRival / pj) * 25); 
    const presion = Math.min(100, (stats.recuperacionesAltas / pj) * 20); 
    const friccion = stats.duelosDefTotales > 0 ? (stats.duelosDefGanados / stats.duelosDefTotales) * 100 : 0;
    const construccion = Math.min(100, (stats.asistenciasTotales / pj) * 30); 

    return [
      { subject: 'Ataque (xG)', A: ofensiva },
      { subject: 'Presión Alta', A: presion },
      { subject: 'Fricción (Duelos)', A: friccion },
      { subject: 'Construcción', A: construccion },
      { subject: 'Solidez Def.', A: solidez }
    ];
  }, [analiticaGlobal]);

  const dataDesgaste = useMemo(() => {
    if (!analiticaGlobal) return [];
    const s = analiticaGlobal.statsEquipo;
    return [
      { name: 'PRIMER TIEMPO', Anotados: s.golesFavorPT, Recibidos: s.golesContraPT },
      { name: 'SEGUNDO TIEMPO', Anotados: s.golesFavorST, Recibidos: s.golesContraST },
    ];
  }, [analiticaGlobal]);

  const dataCreacionFin = useMemo(() => {
    if (!analiticaGlobal || !analiticaGlobal.matrizTalento) return [];
    const dataLimpia = analiticaGlobal.matrizTalento
      .filter(j => j.creacion > 0 || j.finalizacion > 0)
      .map(j => ({
        nombre: j.nombre.substring(0, 10).toUpperCase(), 
        Creación: Number(j.creacion.toFixed(2)),
        Finalización: Number(j.finalizacion.toFixed(2)),
        total: j.creacion + j.finalizacion
      }))
      .sort((a, b) => b.total - a.total)
      .slice(0, 8); 

    return dataLimpia;
  }, [analiticaGlobal]);

  const dataGolesAsistencias = useMemo(() => {
    if (!analiticaGlobal) return [];
    
    const map = {};
    if (analiticaGlobal.topGoleadores) {
      analiticaGlobal.topGoleadores.forEach(j => {
        if (!map[j.id]) map[j.id] = { nombre: (j.apellido || j.nombre || 'S/N').substring(0, 10).toUpperCase(), Goles: 0, Asistencias: 0 };
        map[j.id].Goles = j.goles || 0;
      });
    }
    
    if (analiticaGlobal.topAsistidores) {
      analiticaGlobal.topAsistidores.forEach(j => {
        if (!map[j.id]) map[j.id] = { nombre: (j.apellido || j.nombre || 'S/N').substring(0, 10).toUpperCase(), Goles: 0, Asistencias: 0 };
        map[j.id].Asistencias = j.asistencias || 0;
      });
    }

    return Object.values(map)
      .map(j => ({ ...j, total: j.Goles + j.Asistencias }))
      .filter(j => j.total > 0)
      .sort((a, b) => b.total - a.total);
  }, [analiticaGlobal]);

  /* LOS DATOS DE LA PLACA DE TEMPORADA
   *
   * Recuperaciones, pérdidas y duelos van sin contraparte: la toma de datos
   * no registra esas acciones del rival, así que publicarlas enfrentadas
   * mostraba un "24 a 0" que no era cierto. */
  const datosPlacaTemporada = useMemo(() => {
    if (!analiticaGlobal || partidosFiltrados.length === 0) return null;
    const st = analiticaGlobal.statsEquipo;
    const ad = analiticaGlobal.statsAdicionales;

    const pts = st.victorias * 3 + st.empates;
    const duelosGan = (ad.duelosDefGanados || 0) + (ad.duelosOfeGanados || 0);
    const duelosTot = (ad.duelosDefTotales || 0) + (ad.duelosOfeTotales || 0);

    const fila = (j, campo) => ({
      dorsal: j.dorsal,
      nombre: (j.apellido || j.nombre || 'S/D').toUpperCase(),
      valor: j[campo],
    });

    return {
      club: datosDelClub(perfil),
      info: {
        competicion: (filtroCompeticion === 'Todas' ? 'TODAS LAS COMPETENCIAS' : filtroCompeticion).toUpperCase(),
        categoria: (filtroCategoria === 'Todas' ? 'TODAS LAS CATEGORÍAS' : filtroCategoria).toUpperCase(),
        periodo: `${st.partidosJugados} ${st.partidosJugados === 1 ? 'PARTIDO ANALIZADO' : 'PARTIDOS ANALIZADOS'}`,
      },
      balance: {
        pj: st.partidosJugados, pg: st.victorias, pe: st.empates, pp: st.derrotas, pts,
        eficacia: st.partidosJugados > 0 ? Math.round((pts / (st.partidosJugados * 3)) * 100) : 0,
      },
      goles: {
        /* Del marcador de los partidos, NO de contar eventos: si no, la placa
           de un torneo cargado a mano decía "0 goles" al lado de un balance
           de 1-1-3. Los dos números salen ahora de la misma fuente.
           `golesPropiosTotales` sigue existiendo para lo que se compara
           contra eventos (xG, efectividad en remates, origen del gol). */
        gf: st.golesFavor,
        gc: st.golesContra,
        xgF: st.xgTotal, xgC: st.xgRival,
      },
      propio: {
        recuperaciones: ad.recuperaciones,
        perdidas: ad.perdidasPeligrosas,
        duelosPct: duelosTot > 0 ? Math.round((duelosGan / duelosTot) * 100) : 0,
      },
      goleadores: (analiticaGlobal.topGoleadores || []).slice(0, 5).map(j => fila(j, 'goles')),
      asistidores: (analiticaGlobal.topAsistidores || []).slice(0, 5).map(j => fila(j, 'asistencias')),
      tiempos: [
        { rotulo: '1T', af: st.golesFavorPT, ec: st.golesContraPT },
        { rotulo: '2T', af: st.golesFavorST, ec: st.golesContraST },
      ],
    };
  }, [analiticaGlobal, partidosFiltrados, perfil, filtroCategoria, filtroCompeticion]);


  const COLORS_ORIGEN = {
    'Ataque Posicional': '#3b82f6', 
    'Contraataque': '#f59e0b', 
    'Recuperación Alta': '#10b981', 
    'Error No Forzado': '#ef4444', 
    'Córner': '#a855f7', 
    'Lateral': '#06b6d4', 
    'Tiro Libre': '#f472b6', 
    'Penal / Sexta Falta': '#ffffff', 
    'No Especificado': '#4b5563' 
  };

  /* ESTOS TRES RETORNOS VAN DESPUÉS DE TODOS LOS HOOKS, a propósito. Un return
     antes de un hook rompe la app entera con "Rendered more hooks than during
     the previous render" la primera vez que la condición cambia. */

  if (cargando) {
    return <CargandoTemporada {...carga} esMovil={esMovil} />;
  }

  if (fallo) {
    return <FalloTemporada mensaje={fallo} onReintentar={() => { setFallo(null); setCargando(true); setIntento((n) => n + 1); }} />;
  }

  /* Este cartel ya existía, pero se mostraba TAMBIÉN mientras cargaba, porque
     `partidos` arranca vacío. O sea que durante varios segundos la pantalla
     afirmaba que el club no había jugado nada. Ahora sólo aparece cuando la
     carga terminó de verdad y efectivamente no hay partidos. */
  if (!partidos || partidos.length === 0) return <div style={{ textAlign: 'center', marginTop: '100px', color: 'var(--text-dim)' }}>AÚN NO HAY PARTIDOS CREADOS O FINALIZADOS.</div>;

  const vModerna = enPrueba ? {
    catKiosco, categoriasUnicas, filtroCategoria, setFiltroCategoria, competicionesUnicas, filtroCompeticion, setFiltroCompeticion,
    filtroCondicion, setFiltroCondicion, filtroResultado, setFiltroResultado, rivalesUnicos, filtroRival, setFiltroRival,
    filtroRacha, setFiltroRacha, analitica: analiticaGlobal, explicar, cambiarExplicar,
    abrirPlaca: () => setMostrarReporte(true), hayPlaca: !!datosPlacaTemporada, abrirInforme: () => setMostrarInforme(true),
    subtitulo: [filtroCategoria !== 'Todas' ? filtroCategoria : catKiosco, filtroCompeticion !== 'Todas' && filtroCompeticion,
      `${partidosFiltrados.length} ${partidosFiltrados.length === 1 ? 'partido' : 'partidos'}`].filter(Boolean).join(' · '),
  } : null;

  const verSecT = (k) => !enPrueba || seccionT === k;
  const cuerpoTemporada = analiticaGlobal ? (
        <div className={enPrueba ? 'rpm-leg' : undefined} style={{ display: 'flex', flexDirection: 'column', gap: enPrueba ? '16px' : '20px' }}>
          
          {!enPrueba && (
          <div style={{ display: 'grid', gridTemplateColumns: 'repeat(auto-fit, minmax(min(100%, 180px), 1fr))', gap: '20px' }}>
              <div className="bento-card" style={{ textAlign: 'center', padding: '20px', background: 'linear-gradient(180deg, var(--panel) 0%, var(--bg) 100%)', borderTop: '2px solid var(--accent)' }}>
                  <div className="stat-label" style={{ display: 'flex', justifyContent: 'center', alignItems: 'center' }}>PARTIDOS (V-E-D) <InfoBox texto="Victorias, Empates y Derrotas bajo los filtros actuales." /></div>
                  <div className="stat-value" style={{ color: 'var(--text)' }}>
                    <span style={{color: 'var(--accent)'}}>{analiticaGlobal.statsEquipo.victorias}</span>-
                    <span style={{color: 'var(--text-dim)'}}>{analiticaGlobal.statsEquipo.empates}</span>-
                    <span style={{color: '#ef4444'}}>{analiticaGlobal.statsEquipo.derrotas}</span>
                  </div>
              </div>
              <div className="bento-card" style={{ textAlign: 'center', padding: '20px' }}>
                  <div className="stat-label" style={{ display: 'flex', justifyContent: 'center', alignItems: 'center' }}>xG DIF (Dominio) <InfoBox texto="Diferencia neta de goles esperados (+ a favor, - en contra). Refleja el dominio táctico real más allá de los goles marcados." /></div>
                  <div className="stat-value" style={{ color: (analiticaGlobal.statsEquipo.xgTotal - analiticaGlobal.statsEquipo.xgRival).toFixed(2) > 0 ? 'var(--accent)' : '#ef4444' }}>{(analiticaGlobal.statsEquipo.xgTotal - analiticaGlobal.statsEquipo.xgRival).toFixed(2) > 0 ? '+' : ''}{(analiticaGlobal.statsEquipo.xgTotal - analiticaGlobal.statsEquipo.xgRival).toFixed(2)}</div>
              </div>
              <div className="bento-card" style={{ textAlign: 'center', padding: '20px' }}>
                  <div className="stat-label" style={{ display: 'flex', justifyContent: 'center', alignItems: 'center' }}>DOMINIO TERRITORIAL <InfoBox texto="Porcentaje total de acciones de tu equipo que suceden en la mitad de la cancha del rival." /></div>
                  <div className="stat-value" style={{ color: analiticaGlobal.territoryPct > 50 ? '#0ea5e9' : 'var(--text-dim)' }}>{analiticaGlobal.territoryPct}%</div>
              </div>
              <div className="bento-card" style={{ textAlign: 'center', padding: '20px' }}>
                  <div className="stat-label" style={{ display: 'flex', justifyContent: 'center', alignItems: 'center' }}>EFECTIVIDAD EN REMATES <InfoBox texto="Porcentaje general de remates que terminaron en gol." /></div>
                  <div className="stat-value" style={{ color: (analiticaGlobal.rematesPropiosTotales > 0 ? ((analiticaGlobal.golesPropiosTotales / analiticaGlobal.rematesPropiosTotales) * 100).toFixed(1) : 0) >= 15 ? 'var(--accent)' : 'var(--text)' }}>{(analiticaGlobal.rematesPropiosTotales > 0 ? ((analiticaGlobal.golesPropiosTotales / analiticaGlobal.rematesPropiosTotales) * 100).toFixed(1) : 0)}%</div>
              </div>
              <div className="bento-card" style={{ textAlign: 'center', padding: '20px' }}>
                  <div className="stat-label" style={{ display: 'flex', justifyContent: 'center', alignItems: 'center' }}>BALANCE DE PRESIÓN <InfoBox texto="Recuperaciones Altas (en ataque) versus Pérdidas Peligrosas (en defensa). Mide qué tanto rinde asumir riesgos." /></div>
                  <div className="stat-value" style={{ color: analiticaGlobal.statsAdicionales.recuperacionesAltas >= analiticaGlobal.statsAdicionales.perdidasPeligrosas ? '#00aaff' : '#ef4444' }}>
                    {analiticaGlobal.statsAdicionales.recuperacionesAltas} / {analiticaGlobal.statsAdicionales.perdidasPeligrosas}
                  </div>
              </div>
              <div className="bento-card" style={{ textAlign: 'center', padding: '20px' }}>
                  <div className="stat-label" style={{ display: 'flex', justifyContent: 'center', alignItems: 'center' }}>DUELOS DEFENSIVOS <InfoBox texto="Eficacia general del equipo al disputar la pelota 1v1." /></div>
                  <div className="stat-value" style={{ color: (analiticaGlobal.statsEquipo.duelosDefTotales > 0 ? ((analiticaGlobal.statsEquipo.duelosDefGanados / analiticaGlobal.statsEquipo.duelosDefTotales) * 100).toFixed(1) : 0) > 50 ? '#10b981' : '#ef4444' }}>{(analiticaGlobal.statsEquipo.duelosDefTotales > 0 ? ((analiticaGlobal.statsEquipo.duelosDefGanados / analiticaGlobal.statsEquipo.duelosDefTotales) * 100).toFixed(1) : 0)}%</div>
              </div>
          </div>
          )}

          {enPrueba && (
            <div className="m-seg rav-tabs" role="tablist" aria-label="Secciones de la temporada">
              {[['rend', 'Rendimiento'], ['jug', 'Jugadores'], ['quin', 'Quintetos'], ['part', 'Partidos y cancha']].map(([k, t]) => (
                <button key={k} type="button" role="tab" aria-pressed={seccionT === k} onClick={() => setSeccionT(k)}>{t}</button>
              ))}
            </div>
          )}
          {verSecT('rend') && <>
          {/* ═══ ESTADO DE FORMA · EN QUÉ DÍAS JUGAMOS · MOMENTUM ═══
              En el celular van uno debajo del otro, a todo el ancho. En la
              compu, apilados, ocupaban casi una pantalla entera cada uno:
              ahí van en dos columnas (forma y momentum a la izquierda, los
              días a la derecha) y el momentum baja de alto. */}
          <div style={esMovil ? undefined : { display: 'grid', gridTemplateColumns: 'minmax(0, 1.3fr) minmax(0, 1fr)', gap: '20px', marginBottom: '20px' }}>
          <div style={esMovil ? undefined : { display: 'flex', flexDirection: 'column', gap: '20px', minWidth: 0 }}>
          <div className="bento-card" style={{ marginBottom: esMovil ? '20px' : 0 }}>
            <div className="stat-label" style={{ marginBottom: '15px', display: 'flex', alignItems: 'center' }}>
              ESTADO DE FORMA
              <InfoBox texto="Un cuadro por partido del período filtrado, del más viejo (izquierda) al más reciente (derecha). El halo marca la racha en curso. Pasá el mouse por cada cuadro para ver rival y resultado." />
            </div>
              <Expl on={ex}>Cada cuadrito es un partido, del más viejo (izquierda) al último (derecha): G ganado, E empatado, P perdido. Abajo, las mejores y peores rachas del período.</Expl>
          {/* ─── ESTADO DE FORMA: TODOS los partidos del filtro, en fila ───
              Antes esto tomaba .slice(0, 10) sobre un historial ordenado de
              más viejo a más reciente: mostraba los 10 partidos MÁS VIEJOS
              (y encima invertidos), no la racha reciente. */}
          {(() => {
            const hist = analiticaGlobal.historialPartidos;
            const rachas = analizarRachas(hist);
            const colorDe = (res) => res === 'V' ? 'var(--accent)' : res === 'D' ? '#ef4444' : '#71717a';
            const letraDe = (res) => res === 'V' ? 'G' : res === 'D' ? 'P' : 'E';
            const tam = esMovil ? 30 : 32;

            return (
              <div>
                <div style={{ display: 'flex', alignItems: 'center', justifyContent: 'space-between', marginBottom: '12px', flexWrap: 'wrap', gap: '8px' }}>
                  <span style={{ fontSize: '0.65rem', color: 'var(--text-dim)', fontWeight: 800, letterSpacing: '0.08em' }}>
                    {hist.length} PARTIDO{hist.length === 1 ? '' : 'S'} EN EL FILTRO ACTUAL
                    {/* Los partidos cargados a mano tienen resultado pero no
                        tienen acciones, así que el xG, los remates y los duelos
                        les dan cero. Decirlo acá evita que esos ceros parezcan
                        un error de la app. */}
                    {analiticaGlobal.partidosSinCaptura > 0 && (
                      <span style={{ color: '#fbbf24', fontWeight: 700 }}>
                        {' · '}{analiticaGlobal.partidosSinCaptura} sin datos de captura
                      </span>
                    )}
                  </span>
                  {rachas.actualLargo > 1 && (
                    <span style={{ fontSize: '0.65rem', fontWeight: 900, color: colorDe(rachas.actualTipo), letterSpacing: '0.05em' }}>
                      {rachas.actualLargo} {rachas.actualTipo === 'V' ? 'VICTORIAS' : rachas.actualTipo === 'D' ? 'DERROTAS' : 'EMPATES'} AL HILO
                    </span>
                  )}
                </div>

                {hist.length === 0 ? (
                  <span style={{ fontSize: '0.7rem', color: 'var(--text-dim)' }}>Sin partidos finalizados para este filtro.</span>
                ) : (
                  <>
                    <div style={{ display: 'flex', flexWrap: 'wrap', gap: '5px', alignItems: 'center' }}>
                      {hist.map((p, idx) => {
                        const c = colorDe(p.resultado);
                        const esRachaActual = idx >= rachas.inicioRachaActual && rachas.actualLargo > 1;
                        return (
                          <React.Fragment key={p.id || idx}>
                            <div
                              title={`${idx + 1}. ${p.fechaCorta || ''} vs ${p.rival} — ${p.golesPropio}-${p.golesRival}${p.jornada ? ' (' + p.jornada + ')' : ''}`}
                              style={{
                                width: tam, height: tam, display: 'flex', justifyContent: 'center', alignItems: 'center',
                                background: c, color: p.resultado === 'E' ? '#fff' : '#000',
                                fontSize: esMovil ? '0.85rem' : '1rem', fontWeight: 900, borderRadius: '4px', cursor: 'help',
                                boxShadow: esRachaActual ? `0 0 0 2px var(--panel), 0 0 0 3px ${c}` : 'none',
                                flexShrink: 0
                              }}
                            >
                              {letraDe(p.resultado)}
                            </div>
                            {/* separador visual cada 5 para poder contar de un vistazo */}
                            {(idx + 1) % 5 === 0 && idx !== hist.length - 1 && (
                              <div style={{ width: '1px', height: tam * 0.6, background: 'var(--border)', flexShrink: 0, margin: '0 3px' }} />
                            )}
                          </React.Fragment>
                        );
                      })}
                    </div>

                    <div style={{ display: 'flex', gap: '16px', flexWrap: 'wrap', marginTop: '14px', paddingTop: '12px', borderTop: '1px solid var(--border)', fontSize: '0.68rem', fontFamily: 'JetBrains Mono, monospace' }}>
                      <span style={{ color: 'var(--text-dim)' }}>← más viejo · más reciente →</span>
                      <span style={{ color: 'var(--accent)' }}>Mejor racha ganando: <strong>{rachas.mejorGanando}</strong></span>
                      <span style={{ color: '#0ea5e9' }}>Mejor invicto: <strong>{rachas.mejorInvicto}</strong></span>
                      <span style={{ color: '#fbbf24' }}>Más sin ganar: <strong>{rachas.peorSinGanar}</strong></span>
                      <span style={{ color: '#ef4444' }}>Más perdiendo: <strong>{rachas.peorPerdiendo}</strong></span>
                    </div>
                  </>
                )}
              </div>
            );
          })()}
          </div>

          {/* En qué días jugamos y cómo nos fue. Recibe `partidosFiltrados`, la
              misma lista que alimenta todo lo de arriba, así que respeta los
              filtros de categoría, torneo, rival y condición que ya estén
              puestos y sus totales no pueden discrepar con el resto. */}
          {esMovil ? (
            <>
              <DiasDeLaSemana partidos={partidosFiltrados} esMovil />
              <GraficoMomentumTemporada partidos={partidosFiltrados} eventos={eventosFiltrados} />
            </>
          ) : (
            <GraficoMomentumTemporada
              partidos={partidosFiltrados} eventos={eventosFiltrados}
              alto={200} estilo={{ marginTop: 0, marginBottom: 0, flex: 1 }}
            />
          )}
          </div>
          {!esMovil && <DiasDeLaSemana partidos={partidosFiltrados} estilo={{ marginTop: 0 }} />}
          </div>

          <div style={{ display: 'grid', gridTemplateColumns: 'repeat(auto-fit, minmax(min(100%, 260px), 1fr))', gap: '20px' }}>
              
              <div className="bento-card" style={{ borderTop: '3px solid #f59e0b', display: 'flex', flexDirection: 'column' }}>
                <div className="stat-label" style={{ marginBottom: '5px', color: '#f59e0b', display: 'flex', alignItems: 'center' }}>
                  ADN DEL GOL<InfoBox texto="El contexto táctico desde el cual marcamos los goles. Ayuda a ver nuestra principal arma ofensiva a lo largo de los partidos." />
                </div>
              <Expl on={ex}>De qué tipo de jugada salió cada uno de nuestros goles (ataque posicional, contraataque, pelota parada…), según lo que se cargó en el gol.</Expl>
                <div style={{ flex: 1, minHeight: '220px', display: 'flex', justifyContent: 'center', alignItems: 'center', position: 'relative' }}>
                  {analiticaGlobal.dataOrigenGol && analiticaGlobal.dataOrigenGol.length > 0 ? (
                    <>
                      <ResponsiveContainer width="100%" height="100%">
                        <PieChart>
                          <Pie
                            data={analiticaGlobal.dataOrigenGol}
                            cx="50%"
                            cy="50%"
                            innerRadius={50}
                            outerRadius={80}
                            paddingAngle={5}
                            dataKey="value"
                          >
                            {analiticaGlobal.dataOrigenGol.map((entry, index) => (
                              <Cell key={`cell-${index}`} fill={COLORS_ORIGEN[entry.name] || '#8884d8'} />
                            ))}
                          </Pie>
                          <RechartsTooltip 
                            contentStyle={{ backgroundColor: 'var(--panel)', border: '1px solid var(--border)', borderRadius: '4px' }}
                            itemStyle={{ color: 'var(--text)', fontSize: '0.8rem', fontWeight: 800 }}
                          />
                          <Legend verticalAlign="bottom" height={36} wrapperStyle={{ fontSize: '0.7rem', paddingTop: '10px' }} iconType="circle" />
                        </PieChart>
                      </ResponsiveContainer>
                      <div style={{ position: 'absolute', top: '50%', left: '50%', transform: 'translate(-50%, -50%)', textAlign: 'center', pointerEvents: 'none', marginTop: '-15px' }}>
                        <span style={{ fontSize: '1.5rem', fontWeight: 800, color: 'var(--text)' }}>{analiticaGlobal.golesPropiosTotales}</span><br/>
                        <span style={{ fontSize: '0.6rem', color: 'var(--text-dim)' }}>A FAVOR</span>
                      </div>
                    </>
                  ) : (
                    <div style={{ color: 'var(--text-dim)', fontSize: '0.8rem', textAlign: 'center' }}>No hay goles registrados.</div>
                  )}
                </div>
              </div>

              <div className="bento-card" style={{ borderTop: '3px solid #ef4444', display: 'flex', flexDirection: 'column' }}>
                <div className="stat-label" style={{ marginBottom: '5px', color: '#ef4444', display: 'flex', alignItems: 'center' }}>
                  ADN DEL GOL RIVAL<InfoBox texto="El contexto táctico desde el cual nos marcan los goles." />
                </div>
              <Expl on={ex}>De qué tipo de jugada salieron los goles que nos hicieron.</Expl>
                <div style={{ flex: 1, minHeight: '220px', display: 'flex', justifyContent: 'center', alignItems: 'center', position: 'relative' }}>
                  {analiticaGlobal.dataOrigenGolRival && analiticaGlobal.dataOrigenGolRival.length > 0 ? (
                    <>
                      <ResponsiveContainer width="100%" height="100%">
                        <PieChart>
                          <Pie
                            data={analiticaGlobal.dataOrigenGolRival}
                            cx="50%"
                            cy="50%"
                            innerRadius={50}
                            outerRadius={80}
                            paddingAngle={5}
                            dataKey="value"
                          >
                            {analiticaGlobal.dataOrigenGolRival.map((entry, index) => (
                              <Cell key={`cell-${index}`} fill={COLORS_ORIGEN[entry.name] || '#8884d8'} />
                            ))}
                          </Pie>
                          <RechartsTooltip 
                            contentStyle={{ backgroundColor: 'var(--panel)', border: '1px solid var(--border)', borderRadius: '4px' }}
                            itemStyle={{ color: 'var(--text)', fontSize: '0.8rem', fontWeight: 800 }}
                          />
                          <Legend verticalAlign="bottom" height={36} wrapperStyle={{ fontSize: '0.7rem', paddingTop: '10px' }} iconType="circle" />
                        </PieChart>
                      </ResponsiveContainer>
                      <div style={{ position: 'absolute', top: '50%', left: '50%', transform: 'translate(-50%, -50%)', textAlign: 'center', pointerEvents: 'none', marginTop: '-15px' }}>
                        <span style={{ fontSize: '1.5rem', fontWeight: 800, color: 'var(--text)' }}>{analiticaGlobal.golesRivalesTotales}</span><br/>
                        <span style={{ fontSize: '0.6rem', color: 'var(--text-dim)' }}>EN CONTRA</span>
                      </div>
                    </>
                  ) : (
                    <div style={{ color: 'var(--text-dim)', fontSize: '0.8rem', textAlign: 'center' }}>No nos marcaron goles.</div>
                  )}
                </div>
              </div>

              {!enPrueba && <>
              <div className="bento-card" style={{ padding: '20px', borderTop: '3px solid #00ff88' }}>
                <div className="stat-label" style={{ marginBottom: '15px', color: '#00ff88', display: 'flex', alignItems: 'center', justifyContent: 'center' }}>
                  EFICIENCIA OFENSIVA <InfoBox texto="Métricas avanzadas para entender la calidad y rentabilidad de los ataques a lo largo del torneo." />
                </div>
              <Expl on={ex}>xG por remate = calidad promedio de cada tiro (más de 0,15 es bueno). Goles vs xG: positivo = definimos mejor de lo esperado. Abajo, qué pasó con cada remate.</Expl>
                <div style={kpiFila}>
                  <span>xG / REMATE <InfoBox texto="Promedio de peligrosidad por tiro. Arriba de 0.15 significa que elegimos muy bien de dónde patear."/></span>
                  <strong style={{color: (analiticaGlobal.rematesPropiosTotales > 0 ? (analiticaGlobal.statsEquipo.xgTotal / analiticaGlobal.rematesPropiosTotales).toFixed(2) : 0) > 0.15 ? '#00ff88' : '#fff'}}>{(analiticaGlobal.rematesPropiosTotales > 0 ? (analiticaGlobal.statsEquipo.xgTotal / analiticaGlobal.rematesPropiosTotales).toFixed(2) : 0)}</strong>
                </div>
                <div style={kpiFila}>
                  <span>GOLES vs xG <InfoBox texto="Positivo: Anotamos más goles de lo que la probabilidad marcaba. Negativo: Desperdiciamos situaciones claras."/></span>
                  <strong style={{color: (analiticaGlobal.golesPropiosTotales - analiticaGlobal.statsEquipo.xgTotal).toFixed(2) > 0 ? '#00ff88' : ((analiticaGlobal.golesPropiosTotales - analiticaGlobal.statsEquipo.xgTotal).toFixed(2) < 0 ? '#ef4444' : '#fff')}}>{(analiticaGlobal.golesPropiosTotales - analiticaGlobal.statsEquipo.xgTotal).toFixed(2) > 0 ? '+' : ''}{(analiticaGlobal.golesPropiosTotales - analiticaGlobal.statsEquipo.xgTotal).toFixed(2)}</strong>
                </div>
                
                <div style={kpiFila}>
                  <span>REMATES TOTALES</span>
                  <strong style={{color: 'var(--text)'}}>{analiticaGlobal.rematesPropiosTotales}</strong>
                </div>
                <div style={kpiFila}>
                  <span>GOLES</span>
                  <strong style={{color: '#00ff88'}}>{analiticaGlobal.desgloseRemates.propio.goles}</strong>
                </div>
                <div style={kpiFila}>
                  <span>ATAJADOS (AL ARCO)</span>
                  <strong style={{color: '#3b82f6'}}>{analiticaGlobal.desgloseRemates.propio.atajados}</strong>
                </div>
                <div style={kpiFila}>
                  <span>DESVIADOS (AFUERA)</span>
                  <strong style={{color: 'var(--text-dim)'}}>{analiticaGlobal.desgloseRemates.propio.desviados}</strong>
                </div>
                <div style={kpiFila}>
                  <span>REBATIDOS (BLOQ.)</span>
                  <strong style={{color: '#f59e0b'}}>{analiticaGlobal.desgloseRemates.propio.rebatidos}</strong>
                </div>

                <div style={kpiFila}>
                  <span>DUELOS OFE. GANADOS</span>
                  <strong>
                    {analiticaGlobal.statsAdicionales.duelosOfeGanados} / {analiticaGlobal.statsAdicionales.duelosOfeTotales} 
                    <span style={{ color: 'var(--text-dim)', marginLeft: '5px' }}>
                      ({analiticaGlobal.statsAdicionales.duelosOfeTotales > 0 ? ((analiticaGlobal.statsAdicionales.duelosOfeGanados / analiticaGlobal.statsAdicionales.duelosOfeTotales) * 100).toFixed(0) : 0}%)
                    </span>
                  </strong>
                </div>
              </div>

              <div className="bento-card" style={{ padding: '20px', borderTop: '3px solid #ef4444' }}>
                <div className="stat-label" style={{ marginBottom: '15px', color: '#ef4444', display: 'flex', alignItems: 'center', justifyContent: 'center' }}>
                  EFICIENCIA DEFENSIVA <InfoBox texto="Métricas avanzadas sobre la capacidad de recuperación y contención a lo largo de la temporada." />
                </div>
              <Expl on={ex}>Duelos defensivos = mano a mano defendiendo. Recuperaciones altas = robos en campo rival. Pérdidas peligrosas = pelotas perdidas cerca de nuestro arco.</Expl>
                <div style={kpiFila}>
                  <span>DUELOS DEF. GANADOS</span>
                  <strong>
                    {analiticaGlobal.statsAdicionales.duelosDefGanados} / {analiticaGlobal.statsAdicionales.duelosDefTotales}
                    <span style={{ color: 'var(--text-dim)', marginLeft: '5px' }}>
                      ({analiticaGlobal.statsAdicionales.duelosDefTotales > 0 ? ((analiticaGlobal.statsAdicionales.duelosDefGanados / analiticaGlobal.statsAdicionales.duelosDefTotales) * 100).toFixed(0) : 0}%)
                    </span>
                  </strong>
                </div>
                <div style={kpiFila}><span>RECUPERACIONES TOTALES</span><strong>{analiticaGlobal.statsAdicionales.recuperaciones}</strong></div>
                <div style={kpiFila}><span>RECUPERACIONES ALTAS</span><strong>{analiticaGlobal.statsAdicionales.recuperacionesAltas}</strong></div>
                <div style={kpiFila}><span>PÉRDIDAS PELIGROSAS</span><strong style={{ color: analiticaGlobal.statsAdicionales.perdidasPeligrosas > (analiticaGlobal.statsEquipo.partidosJugados * 3) ? '#ef4444' : '#00ff88' }}>{analiticaGlobal.statsAdicionales.perdidasPeligrosas}</strong></div>
              </div>

              <div className="bento-card" style={{ padding: '20px', borderTop: '3px solid #06b6d4' }}>
                <div className="stat-label" style={{ marginBottom: '15px', color: '#06b6d4', display: 'flex', alignItems: 'center', justifyContent: 'center' }}>
                  EFECTIVIDAD ABP <InfoBox texto="Resumen de eficacia ofensiva en pelota parada en toda la temporada. Las zonas de los laterales van de la Z1 (Defensa) a la Z4 (Ataque)." />
                </div>
              <Expl on={ex}>ABP = pelota parada. Cuántos córners y laterales a favor terminaron en un remate nuestro en los 10 segundos siguientes (la misma regla que el Resumen por partido), y en qué franja sacamos los laterales.</Expl>
                <div style={kpiFila}>
                  <span>CÓRNERS (TIRO GENERADO)</span>
                  <strong>
                    {analiticaGlobal.abp.corners.rematesGenerados} / {analiticaGlobal.abp.corners.favor}
                    <span style={{ color: 'var(--text-dim)', marginLeft: '5px' }}>
                      ({analiticaGlobal.abp.corners.favor > 0 ? ((analiticaGlobal.abp.corners.rematesGenerados / analiticaGlobal.abp.corners.favor) * 100).toFixed(0) : 0}%)
                    </span>
                  </strong>
                </div>
                <div style={kpiFila}>
                  <span>LATERALES (TIRO GENERADO)</span>
                  <strong>
                    {analiticaGlobal.abp.laterales.rematesGenerados} / {analiticaGlobal.abp.laterales.favor}
                    <span style={{ color: 'var(--text-dim)', marginLeft: '5px' }}>
                      ({analiticaGlobal.abp.laterales.favor > 0 ? ((analiticaGlobal.abp.laterales.rematesGenerados / analiticaGlobal.abp.laterales.favor) * 100).toFixed(0) : 0}%)
                    </span>
                  </strong>
                </div>
                <div style={kpiFila}><span>GOLES DE TIRO LIBRE</span><strong>{analiticaGlobal.dataOrigenGol?.find(d => d.name === 'Tiro Libre')?.value || 0}</strong></div>
                
                <div style={{ marginTop: '15px', paddingTop: '10px', borderTop: '1px dashed var(--border)' }}>
                  <div className="stat-label" style={{ fontSize: '0.65rem', color: 'var(--text-dim)', marginBottom: '8px', textAlign: 'center' }}>LATERALES FAVOR POR ZONAS</div>
                  <div style={{ display: 'flex', gap: '5px', justifyContent: 'space-between' }}>
                     <div style={zonePill}>Z1 (0-10) <br/><strong style={{color:'var(--text)', fontSize:'1rem'}}>{analiticaGlobal.abp.zonasLatFavor.z1}</strong></div>
                     <div style={zonePill}>Z2 (10-20)<br/><strong style={{color:'var(--text)', fontSize:'1rem'}}>{analiticaGlobal.abp.zonasLatFavor.z2}</strong></div>
                     <div style={zonePill}>Z3 (20-30)<br/><strong style={{color:'var(--text)', fontSize:'1rem'}}>{analiticaGlobal.abp.zonasLatFavor.z3}</strong></div>
                     <div style={zonePill}>Z4 (30-40)<br/><strong style={{color:'#00ff88', fontSize:'1rem'}}>{analiticaGlobal.abp.zonasLatFavor.z4}</strong></div>
                  </div>
                </div>
              </div>

              <div className="bento-card" style={{ padding: '20px', borderTop: '3px solid #c084fc' }}>
                <div className="stat-label" style={{ marginBottom: '15px', color: '#c084fc', display: 'flex', alignItems: 'center', justifyContent: 'center' }}>
                  PERFIL DE REMATE (TENDENCIA) <InfoBox texto="Agrupación de todos los tiros del equipo en el torneo. Ayuda a ver si somos un equipo que finaliza por el medio o por las alas." />
                </div>
              <Expl on={ex}>Desde dónde rematamos: por el centro o por las bandas, de cerca o de lejos. Los del centro y de cerca valen más.</Expl>
                <div style={{ display: 'flex', gap: '5px', justifyContent: 'space-between', textAlign: 'center', marginBottom: '15px' }}>
                   <div style={{...zonePill, background: 'rgba(192, 132, 252, 0.1)'}}>ZONA CENTRAL<br/><strong style={{color:'#c084fc', fontSize:'1.2rem'}}>{analiticaGlobal.perfilRemate.centro}</strong></div>
                   <div style={{...zonePill, background: 'rgba(255,255,255,0.05)'}}>POR BANDAS<br/><strong style={{color:'#fff', fontSize:'1.2rem'}}>{analiticaGlobal.perfilRemate.banda}</strong></div>
                </div>
                <div style={{ display: 'flex', gap: '5px', justifyContent: 'space-between', textAlign: 'center' }}>
                   <div style={{...zonePill, background: 'rgba(0, 255, 136, 0.1)'}}>ZONA CERCANA<br/><strong style={{color:'#00ff88', fontSize:'1.2rem'}}>{analiticaGlobal.perfilRemate.cerca}</strong></div>
                   <div style={{...zonePill, background: 'rgba(239, 68, 68, 0.1)'}}>MEDIA DISTANCIA<br/><strong style={{color:'#ef4444', fontSize:'1.2rem'}}>{analiticaGlobal.perfilRemate.lejos}</strong></div>
                </div>
              </div>

              </>}
          </div>

          {enPrueba && <TemporadaRendimiento a={analiticaGlobal} explicar={ex} />}
          </>}
          <div style={{ display: 'grid', gridTemplateColumns: 'repeat(auto-fit, minmax(min(100%, 300px), 1fr))', gap: '20px' }}>
            
            {verSecT('jug') && <>
            <div className="bento-card">
              <div className="stat-label" style={{ marginBottom: '20px', display: 'flex', alignItems: 'center' }}>
                APORTE OFENSIVO TOTAL <InfoBox texto="Suma del xG Buildup (Creación) y Goles Anotados (Finalización). Muestra quiénes son los motores ofensivos del equipo y en qué rol destacan." />
              </div>
              <Expl on={ex}>Por jugador: cuánto crea (pases que terminan en peligro) y cuánto define (goles y remates), por cada 40 minutos jugados.</Expl>
              
              {dataCreacionFin.length > 0 ? (
                <ResponsiveContainer width="100%" height={250}>
                  <ComposedChart data={dataCreacionFin} layout="vertical" margin={{ top: 5, right: 30, left: 10, bottom: 5 }}>
                    <CartesianGrid strokeDasharray="3 3" stroke="var(--border)" horizontal={true} vertical={false} />
                    <XAxis type="number" stroke="var(--border)" tick={{ fill: 'var(--text-dim)', fontSize: 11 }} />
                    <YAxis dataKey="nombre" type="category" stroke="var(--border)" tick={{ fill: 'var(--text)', fontSize: 10, fontWeight: 700 }} width={80} />
                    <RechartsTooltip 
                      cursor={{fill: 'rgba(255,255,255,0.05)'}}
                      contentStyle={{ backgroundColor: 'var(--panel)', border: '1px solid var(--border)', borderRadius: '4px' }}
                      itemStyle={{ fontSize: '0.8rem', fontWeight: 800 }}
                    />
                    <Legend iconType="circle" wrapperStyle={{ fontSize: '11px', color: 'var(--text-dim)', paddingTop: '10px' }} />
                    <Bar dataKey="Creación" stackId="a" fill="#c084fc" barSize={15} />
                    <Bar dataKey="Finalización" stackId="a" fill="#00ff88" barSize={15} radius={[0, 4, 4, 0]} />
                  </ComposedChart>
                </ResponsiveContainer>
              ) : (
                <div style={{ height: '250px', display: 'flex', justifyContent: 'center', alignItems: 'center', color: 'var(--text-dim)', fontSize: '0.8rem' }}>
                  No hay datos suficientes de creación y finalización.
                </div>
              )}
            </div>

            <div className="bento-card">
              <div className="stat-label" style={{ marginBottom: '20px', display: 'flex', alignItems: 'center' }}>
                PARTICIPACIÓN DIRECTA EN GOLES (G+A) <InfoBox texto="Suma de Goles y Asistencias de todos los jugadores que aportaron en la red durante la temporada." />
              </div>
              <Expl on={ex}>Goles más asistencias de cada jugador: en cuántos goles del equipo metió la mano directamente.</Expl>
              
              {dataGolesAsistencias.length > 0 ? (
                <div className="custom-scroll" style={{ overflowY: 'auto', maxHeight: '350px', paddingRight: '5px' }}>
                  <ResponsiveContainer width="100%" height={Math.max(250, dataGolesAsistencias.length * 30)}>
                    <ComposedChart data={dataGolesAsistencias} layout="vertical" margin={{ top: 5, right: 30, left: 10, bottom: 5 }}>
                      <CartesianGrid strokeDasharray="3 3" stroke="var(--border)" horizontal={true} vertical={false} />
                      <XAxis type="number" stroke="var(--border)" tick={{ fill: 'var(--text-dim)', fontSize: 11 }} allowDecimals={false} />
                      <YAxis dataKey="nombre" type="category" stroke="var(--border)" tick={{ fill: 'var(--text)', fontSize: 10, fontWeight: 700 }} width={80} />
                      <RechartsTooltip 
                        cursor={{fill: 'rgba(255,255,255,0.05)'}}
                        contentStyle={{ backgroundColor: 'var(--panel)', border: '1px solid var(--border)', borderRadius: '4px' }}
                        itemStyle={{ fontSize: '0.8rem', fontWeight: 800 }}
                      />
                      <Legend iconType="circle" wrapperStyle={{ fontSize: '11px', color: 'var(--text-dim)', paddingTop: '10px' }} />
                      <Bar dataKey="Goles" stackId="a" fill="#00ff88" barSize={15} />
                      <Bar dataKey="Asistencias" stackId="a" fill="#3b82f6" barSize={15} radius={[0, 4, 4, 0]} />
                    </ComposedChart>
                  </ResponsiveContainer>
                </div>
              ) : (
                <div style={{ height: '250px', display: 'flex', justifyContent: 'center', alignItems: 'center', color: 'var(--text-dim)', fontSize: '0.8rem' }}>
                  No hay datos de goles o asistencias.
                </div>
              )}
            </div>

            </>}
            {verSecT('rend') && <>
            <div className="bento-card">
              <div className="stat-label" style={{ marginBottom: '20px', display: 'flex', alignItems: 'center' }}>GOLES PT VS ST <InfoBox texto="Compara desgaste físico y táctico. Si recibís muchos más goles en el ST, puede haber un déficit de resistencia aeróbica en el plantel." /></div>
              <Expl on={ex}>Goles hechos y recibidos en cada tiempo. Si recibimos mucho más en el segundo, puede ser cansancio o cambios.</Expl>
              <ResponsiveContainer width="100%" height={250}>
                <BarChart data={dataDesgaste} margin={{ top: 20, right: 30, left: 0, bottom: 5 }}>
                  <CartesianGrid strokeDasharray="3 3" stroke="var(--border)" vertical={false} />
                  <XAxis dataKey="name" stroke="var(--border)" tick={{ fill: 'var(--text-dim)', fontSize: 11, fontWeight: 700 }} />
                  <YAxis stroke="var(--border)" tick={{ fill: 'var(--text-dim)', fontSize: 11 }} />
                  <RechartsTooltip contentStyle={{ backgroundColor: 'var(--panel)', border: '1px solid var(--border)', color: 'var(--text)' }} />
                  <Legend iconType="circle" wrapperStyle={{ fontSize: '11px', color: 'var(--text-dim)' }} />
                  <Bar dataKey="Anotados" fill="var(--accent)" radius={[4, 4, 0, 0]} barSize={40} />
                  <Bar dataKey="Recibidos" fill="#ef4444" radius={[4, 4, 0, 0]} barSize={40} />
                </BarChart>
              </ResponsiveContainer>
            </div>
            
            <div className="bento-card">
              <div className="stat-label" style={{ marginBottom: '10px', textAlign: 'center', display: 'flex', justifyContent: 'center', alignItems: 'center' }}>ADN DEL EQUIPO <InfoBox texto="Perfil táctico general del equipo normalizado de 0 a 100. Ayuda a entender cuál es tu modelo de juego predominante real." /></div>
              <Expl on={ex}>El perfil del equipo en cinco o seis rubros, de 0 a 100. Cuanto más grande la figura, más completo.</Expl>
              <ResponsiveContainer width="100%" height={250}>
                <RadarChart cx="50%" cy="50%" outerRadius="70%" data={dataRadar}>
                  <PolarGrid stroke="var(--border)" />
                  <PolarAngleAxis dataKey="subject" tick={{ fill: 'var(--text-dim)', fontSize: 10, fontWeight: 700 }} />
                  <PolarRadiusAxis angle={30} domain={[0, 100]} tick={false} axisLine={false} />
                  <Radar name="Equipo" dataKey="A" stroke="var(--accent)" fill="var(--accent)" fillOpacity={0.4} />
                </RadarChart>
              </ResponsiveContainer>
            </div>
            </>}
          </div>

          {verSecT('jug') && <>
          <div style={{ display: 'grid', gridTemplateColumns: 'repeat(auto-fit, minmax(min(100%, 220px), 1fr))', gap: '20px' }}>
            
            <div className="bento-card">
              <div className="stat-label" style={{ marginBottom: '15px', color: 'var(--accent)', display: 'flex', alignItems: 'center' }}>TOP GOLEADORES <InfoBox texto="Máximos anotadores del equipo bajo los filtros actuales." /></div>
              <Expl on={ex}>Los que más goles hicieron en el período.</Expl>
              {analiticaGlobal.topGoleadores.slice(0, 5).map((j, i) => (
                <div key={j.id} style={{...rankingRowSmall, position: 'relative', overflow: 'hidden'}}>
                  <div style={{ display: 'flex', gap: '10px', alignItems: 'center', zIndex: 1 }}><span style={{ color: 'var(--text-dim)', fontWeight: 800, width: '15px' }}>{i+1}</span><span className="mono-accent" style={{ fontSize: '0.8rem' }}>{j.dorsal}</span><span style={{ fontWeight: 700 }}>{j.apellido ? j.apellido.toUpperCase() : j.nombre.toUpperCase()}</span></div>
                  <strong style={{ fontSize: '1.1rem', color: 'var(--text)', zIndex: 1 }}>{j.goles}</strong>
                  <div style={{ position: 'absolute', top: 0, left: 0, bottom: 0, background: 'var(--accent)', opacity: 0.1, width: `${(j.goles / Math.max(1, analiticaGlobal.topGoleadores[0]?.goles)) * 100}%`, zIndex: 0 }} />
                </div>
              ))}
            </div>

            <div className="bento-card">
              <div className="stat-label" style={{ marginBottom: '15px', color: '#00ff88', display: 'flex', alignItems: 'center' }}>TOP ASISTIDORES <InfoBox texto="Máximos repartidores de asistencias que terminaron en gol." /></div>
              <Expl on={ex}>Los que más pases de gol dieron.</Expl>
              {analiticaGlobal.topAsistidores.slice(0, 5).map((j, i) => (
                <div key={j.id} style={{...rankingRowSmall, position: 'relative', overflow: 'hidden'}}>
                  <div style={{ display: 'flex', gap: '10px', alignItems: 'center', zIndex: 1 }}><span style={{ color: 'var(--text-dim)', fontWeight: 800, width: '15px' }}>{i+1}</span><span className="mono-accent" style={{ fontSize: '0.8rem' }}>{j.dorsal}</span><span style={{ fontWeight: 700 }}>{j.apellido ? j.apellido.toUpperCase() : j.nombre.toUpperCase()}</span></div>
                  <strong style={{ fontSize: '1.1rem', color: '#00ff88', zIndex: 1 }}>{j.asistencias}</strong>
                  <div style={{ position: 'absolute', top: 0, left: 0, bottom: 0, background: '#00ff88', opacity: 0.1, width: `${(j.asistencias / Math.max(1, analiticaGlobal.topAsistidores[0]?.asistencias)) * 100}%`, zIndex: 0 }} />
                </div>
              ))}
            </div>
            
            <div className="bento-card">
              <div className="stat-label" style={{ marginBottom: '15px', color: '#c084fc', display: 'flex', alignItems: 'center' }}>TOP CREADORES (xG) <InfoBox texto="xG Buildup: Valor que aportan los jugadores en la construcción de jugadas que terminan en tiro (excluyendo el tiro final y la asistencia)." /></div>
              <Expl on={ex}>Los que más peligro ayudaron a construir con sus pases (xG buildup).</Expl>
              {analiticaGlobal.topCreadores.slice(0, 5).map((j, i) => (
                <div key={j.id} style={{...rankingRowSmall, position: 'relative', overflow: 'hidden'}}>
                  <div style={{ display: 'flex', gap: '10px', alignItems: 'center', zIndex: 1 }}><span style={{ color: 'var(--text-dim)', fontWeight: 800, width: '15px' }}>{i+1}</span><span className="mono-accent" style={{ fontSize: '0.8rem' }}>{j.dorsal}</span><span style={{ fontWeight: 700 }}>{j.apellido ? j.apellido.toUpperCase() : j.nombre.toUpperCase()}</span></div>
                  <div style={{ textAlign: 'right', zIndex: 1 }}>
                    <strong style={{ fontSize: '1.1rem', color: '#c084fc' }}>{j.xgBuildup.toFixed(1)}</strong>
                  </div>
                  <div style={{ position: 'absolute', top: 0, left: 0, bottom: 0, background: '#c084fc', opacity: 0.1, width: `${(j.xgBuildup / Math.max(0.1, analiticaGlobal.topCreadores[0]?.xgBuildup)) * 100}%`, zIndex: 0 }} />
                </div>
              ))}
            </div>

            <div className="bento-card">
              <div className="stat-label" style={{ marginBottom: '15px', color: '#10b981', display: 'flex', alignItems: 'center' }}>TOP DUELOS <InfoBox texto="Jugadores con el mejor porcentaje de éxito al disputar la pelota." /></div>
              <Expl on={ex}>Los que más mano a mano ganan defendiendo (con 5 duelos o más).</Expl>
              {analiticaGlobal.topMuros.slice(0, 5).map((j, i) => (
                <div key={j.id} style={{...rankingRowSmall, position: 'relative', overflow: 'hidden'}}>
                  <div style={{ display: 'flex', gap: '10px', alignItems: 'center', zIndex: 1 }}><span style={{ color: 'var(--text-dim)', fontWeight: 800, width: '15px' }}>{i+1}</span><span className="mono-accent" style={{ fontSize: '0.8rem' }}>{j.dorsal}</span><span style={{ fontWeight: 700 }}>{j.apellido ? j.apellido.toUpperCase() : j.nombre.toUpperCase()}</span></div>
                  <div style={{ textAlign: 'right', zIndex: 1 }}>
                    <strong style={{ fontSize: '1.1rem', color: '#10b981' }}>{j.eficaciaDefensiva.toFixed(0)}%</strong>
                  </div>
                  <div style={{ position: 'absolute', top: 0, left: 0, bottom: 0, background: '#10b981', opacity: 0.1, width: `${j.eficaciaDefensiva}%`, zIndex: 0 }} />
                </div>
              ))}
            </div>

          </div>

          </>}
          {verSecT('quin') && <>
          {/* --- ZONA DE QUINTETOS --- */}
          <div style={{ display: 'flex', flexDirection: 'column', gap: '20px', marginBottom: '10px' }}>
            
            <TablaResponsive
              filas={mejoresQuintetos}
              columnas={COLS_QUINT}
              colsClave={['rat', 'gol', 'rem']}
              grupos={GRUPOS_QUINT}
              gruposLabel={GRUPOS_QUINT_LABEL}
              titulo="TOP QUINTETOS (RATING +)"
              vacio="No hay suficientes datos de rotaciones."
              getId={(q) => q.ids.join('-')}
              getTitulo={(q) => '[' + q.ids.map(id => { const jug = jugadores.find(j => String(j.id) === String(id)); return jug ? (jug.apellido ? jug.apellido.toUpperCase() : (jug.nombre ? jug.nombre.toUpperCase() : 'S/N')) : id; }).join(' - ') + ']'}
              colorCelda={(q, col) => col.k === 'rat' ? (q.balanceRating >= 5.5 ? 'var(--accent)' : '#ef4444') : 'var(--text)'}
            >
            <div className="bento-card">
              <div className="stat-label" style={{ marginBottom: '20px', color: 'var(--accent)', display: 'flex', alignItems: 'center' }}>
                TOP QUINTETOS (RATING +) 
                <InfoBox texto="Quintetos con mayor impacto positivo acumulado en los partidos filtrados." />
              </div>
              <Expl on={ex}>Las combinaciones de cinco que mejor rindieron juntas. El rating parte de 6 y sube o baja según goles, remates y pelotas ganadas y perdidas.</Expl>
              <div className="table-wrapper custom-scroll" style={{ overflowX: 'auto', WebkitOverflowScrolling: 'touch' }}>
                <table style={{ width: '100%', textAlign: 'center', borderCollapse: 'collapse', minWidth: '700px' }}>
                  <thead>
                    <tr style={{ borderBottom: '1px solid var(--border)', color: 'var(--text-dim)', fontSize: '0.7rem' }}>
                      <th style={{ textAlign: 'left', padding: '10px' }}>QUINTETO</th>
                      <th style={{ color: '#00ff88' }} title="Goles a Favor / En Contra">GOL</th>
                      <th style={{ color: '#3b82f6' }} title="Remates Realizados / Concedidos">REMATES</th>
                      <th style={{ color: '#f59e0b' }} title="Recuperaciones / Pérdidas">REC-PERD</th>
                      <th style={{ color: '#c084fc' }} title="Faltas Recibidas / Cometidas">FALTAS</th>
                      <th title="Amarillas / Rojas"><Icono nombre="tarjeta" size="1.1em" />/<Icono nombre="tarjeta" color="roja" size="1.1em" /></th>
                      <th>RATING</th>
                    </tr>
                  </thead>
                  <tbody>
                    {mejoresQuintetos && mejoresQuintetos.map((q, idx) => {
                      const diffGoles = q.balanceRating;
                      const remF = q.rematesFavor || 0;
                      const remC = q.rematesContra || 0;
                      const rec = q.recuperaciones || 0;
                      const per = q.perdidas || 0;
                      const fltR = q.faltasRecibidas || 0;
                      const fltC = q.faltasCometidas || 0;
                      const ama = q.amarillas || 0;
                      const roj = q.rojas || 0;

                      const nombresQuinteto = q.ids.map(id => {
                        const jug = jugadores.find(j => String(j.id) === String(id));
                        if (!jug) return id;
                        return jug.apellido ? jug.apellido.toUpperCase() : (jug.nombre ? jug.nombre.toUpperCase() : 'S/N');
                      }).join(' - ');

                      return (
                        <tr key={idx} style={{ borderBottom: '1px solid var(--border)' }}>
                          <td style={{ textAlign: 'left', padding: '12px 10px', fontWeight: 800, color: 'var(--text)', fontSize: '0.7rem' }}>
                            [{nombresQuinteto}]
                          </td>
                          <td style={{ fontSize: '0.85rem', fontWeight: 700 }}><span style={{color: '#00ff88'}}>{q.golesFavor}</span> - <span style={{color: '#ef4444'}}>{q.golesContra}</span></td>
                          <td style={{ fontSize: '0.8rem', fontWeight: 600 }}><span style={{color: '#3b82f6'}}>{remF}</span> - <span style={{color: '#ef4444'}}>{remC}</span></td>
                          <td style={{ fontSize: '0.8rem', fontWeight: 600 }}><span style={{color: '#f59e0b'}}>{rec}</span> - <span style={{color: '#ef4444'}}>{per}</span></td>
                          <td style={{ fontSize: '0.8rem', fontWeight: 600 }}><span style={{color: '#c084fc'}}>{fltR}</span> - <span style={{color: '#ef4444'}}>{fltC}</span></td>
                          <td style={{ fontSize: '0.8rem', fontWeight: 600 }}><span style={{color: '#fbbf24'}}>{ama}</span> / <span style={{color: '#ef4444'}}>{roj}</span></td>
                          <td>
                            <div style={{ display: 'inline-block', padding: '4px 8px', borderRadius: '4px', background: diffGoles >= 5.5 ? 'rgba(0,255,136,0.1)' : 'rgba(239,68,68,0.1)', color: diffGoles >= 5.5 ? 'var(--accent)' : '#ef4444', fontWeight: 800 }}>
                              {diffGoles.toFixed(1)}
                            </div>
                          </td>
                        </tr>
                      )
                    })}
                    {(!mejoresQuintetos || mejoresQuintetos.length === 0) && (
                      <tr><td colSpan="7" style={{ padding: '20px', color: 'var(--text-dim)' }}>No hay suficientes datos de rotaciones.</td></tr>
                    )}
                  </tbody>
                </table>
              </div>
            </div>
            </TablaResponsive>

            <TablaResponsive
              filas={peoresQuintetos}
              columnas={COLS_QUINT}
              colsClave={['rat', 'gol', 'rem']}
              grupos={GRUPOS_QUINT}
              gruposLabel={GRUPOS_QUINT_LABEL}
              titulo="QUINTETOS CRÍTICOS (RATING -)"
              vacio="No hay suficientes datos de rotaciones."
              getId={(q) => q.ids.join('-')}
              getTitulo={(q) => '[' + q.ids.map(id => { const jug = jugadores.find(j => String(j.id) === String(id)); return jug ? (jug.apellido ? jug.apellido.toUpperCase() : (jug.nombre ? jug.nombre.toUpperCase() : 'S/N')) : id; }).join(' - ') + ']'}
              colorCelda={(q, col) => col.k === 'rat' ? '#ef4444' : 'var(--text)'}
            >
            <div className="bento-card">
              <div className="stat-label" style={{ marginBottom: '20px', color: '#ef4444', display: 'flex', alignItems: 'center' }}>
                QUINTETOS CRÍTICOS (RATING -) 
                <InfoBox texto="Combinaciones de jugadores con menor efectividad o balance negativo." />
              </div>
              <Expl on={ex}>Las combinaciones de cinco que peor rindieron juntas: para revisar si se repiten.</Expl>
              <div className="table-wrapper custom-scroll" style={{ overflowX: 'auto', WebkitOverflowScrolling: 'touch' }}>
                <table style={{ width: '100%', textAlign: 'center', borderCollapse: 'collapse', minWidth: '700px' }}>
                  <thead>
                    <tr style={{ borderBottom: '1px solid var(--border)', color: 'var(--text-dim)', fontSize: '0.7rem' }}>
                      <th style={{ textAlign: 'left', padding: '10px' }}>QUINTETO</th>
                      <th style={{ color: '#00ff88' }} title="Goles a Favor / En Contra">GOL</th>
                      <th style={{ color: '#3b82f6' }} title="Remates Realizados / Concedidos">REMATES</th>
                      <th style={{ color: '#f59e0b' }} title="Recuperaciones / Pérdidas">REC-PERD</th>
                      <th style={{ color: '#c084fc' }} title="Faltas Recibidas / Cometidas">FALTAS</th>
                      <th title="Amarillas / Rojas"><Icono nombre="tarjeta" size="1.1em" />/<Icono nombre="tarjeta" color="roja" size="1.1em" /></th>
                      <th>RATING</th>
                    </tr>
                  </thead>
                  <tbody>
                    {peoresQuintetos && peoresQuintetos.map((q, idx) => {
                      const diffGoles = q.balanceRating;
                      const remF = q.rematesFavor || 0;
                      const remC = q.rematesContra || 0;
                      const rec = q.recuperaciones || 0;
                      const per = q.perdidas || 0;
                      const fltR = q.faltasRecibidas || 0;
                      const fltC = q.faltasCometidas || 0;
                      const ama = q.amarillas || 0;
                      const roj = q.rojas || 0;

                      const nombresQuinteto = q.ids.map(id => {
                        const jug = jugadores.find(j => String(j.id) === String(id));
                        if (!jug) return id; 
                        return jug.apellido ? jug.apellido.toUpperCase() : (jug.nombre ? jug.nombre.toUpperCase() : 'S/N');
                      }).join(' - ');

                      return (
                        <tr key={idx} style={{ borderBottom: '1px solid var(--border)' }}>
                          <td style={{ textAlign: 'left', padding: '12px 10px', fontWeight: 800, color: 'var(--text)', fontSize: '0.7rem' }}>
                            [{nombresQuinteto}]
                          </td>
                          <td style={{ fontSize: '0.85rem', fontWeight: 700 }}><span style={{color: '#00ff88'}}>{q.golesFavor}</span> - <span style={{color: '#ef4444'}}>{q.golesContra}</span></td>
                          <td style={{ fontSize: '0.8rem', fontWeight: 600 }}><span style={{color: '#3b82f6'}}>{remF}</span> - <span style={{color: '#ef4444'}}>{remC}</span></td>
                          <td style={{ fontSize: '0.8rem', fontWeight: 600 }}><span style={{color: '#f59e0b'}}>{rec}</span> - <span style={{color: '#ef4444'}}>{per}</span></td>
                          <td style={{ fontSize: '0.8rem', fontWeight: 600 }}><span style={{color: '#c084fc'}}>{fltR}</span> - <span style={{color: '#ef4444'}}>{fltC}</span></td>
                          <td style={{ fontSize: '0.8rem', fontWeight: 600 }}><span style={{color: '#fbbf24'}}>{ama}</span> / <span style={{color: '#ef4444'}}>{roj}</span></td>
                          <td>
                            <div style={{ display: 'inline-block', padding: '4px 8px', borderRadius: '4px', background: 'rgba(239,68,68,0.1)', color: '#ef4444', fontWeight: 800 }}>
                              {diffGoles.toFixed(1)}
                            </div>
                          </td>
                        </tr>
                      )
                    })}
                    {(!peoresQuintetos || peoresQuintetos.length === 0) && (
                      <tr><td colSpan="7" style={{ padding: '20px', color: 'var(--text-dim)' }}>No hay suficientes datos de rotaciones.</td></tr>
                    )}
                  </tbody>
                </table>
              </div>
            </div>
            </TablaResponsive>

          </div>
          {/* --- FIN ZONA DE QUINTETOS --- */}

          </>}
          {verSecT('part') && <>
          {/* --- ZONA INFERIOR CON FLEXBOX --- */}
          <div style={{ display: 'flex', flexDirection: esMovil ? 'column' : 'row', gap: '20px' }}>
            
            {/* HISTORIAL DE PARTIDOS */}
            <div className="bento-card" style={{ flex: 1, order: esMovil ? 2 : 1, display: 'flex', flexDirection: 'column', minWidth: 0 }}>
               <div className="stat-label" style={{ marginBottom: '15px', display: 'flex', alignItems: 'center' }}>
                 HISTORIAL DE PARTIDOS 
                 <InfoBox texto="Detalle de cada encuentro del período filtrado, del más reciente al más viejo." />
               </div>
              <Expl on={ex}>Todos los partidos del filtro con su resultado, del más reciente al más viejo.</Expl>


               {/* En la compu la lista va en posición absoluta: no aporta alto a
                   la tarjeta, así que la fila toma el alto del mapeo (la cancha)
                   y los partidos se recorren con la barra de adentro. */}
               <div style={{ position: 'relative', flex: 1, minHeight: esMovil ? 0 : '260px' }}>
               <div className="custom-scroll" style={{ display: 'flex', flexDirection: 'column', gap: '12px', overflowY: 'auto', paddingRight: '5px', ...(esMovil ? { maxHeight: '400px' } : { position: 'absolute', inset: 0 }) }}>
                  {[...analiticaGlobal.historialPartidos].reverse().map(p => {
                    let badgeColor = 'var(--border)'; 
                    let textColor = 'var(--text-dim)';
                    let text = 'E';
                    let bgTinte = 'transparent';
                    let borderLeft = '4px solid var(--border)';

                    if (p.resultado === 'V') { 
                      badgeColor = 'rgba(0, 255, 136, 0.15)'; 
                      textColor = 'var(--accent)'; 
                      text = 'G'; 
                      bgTinte = 'linear-gradient(90deg, rgba(0,255,136,0.05) 0%, transparent 100%)';
                      borderLeft = '4px solid var(--accent)';
                    }
                    if (p.resultado === 'D') { 
                      badgeColor = 'rgba(239, 68, 68, 0.15)'; 
                      textColor = '#ef4444'; 
                      text = 'P'; 
                      bgTinte = 'linear-gradient(90deg, rgba(239,68,68,0.05) 0%, transparent 100%)';
                      borderLeft = '4px solid #ef4444';
                    }

                    let convocados = 0;
                    try {
                      if (p.plantilla) {
                        const parsed = typeof p.plantilla === 'string' ? JSON.parse(p.plantilla) : p.plantilla;
                        if (Array.isArray(parsed)) convocados = parsed.length;
                      }
                    } catch { /* dato opcional: si falla, se sigue sin él */ }

                    const partidoOriginal = partidosFiltrados.find(part => part.id === p.id);
                    const escudoPropio = partidoOriginal?.escudo_propio;
                    const escudoRival = partidoOriginal?.escudo_rival;

                    return (
                      <div key={p.id} style={{ display: 'flex', alignItems: 'center', justifyContent: 'space-between', background: 'var(--bg)', backgroundImage: bgTinte, padding: '12px 15px', border: '1px solid var(--border)', borderLeft: borderLeft, borderRadius: '6px', transition: 'transform 0.2s', cursor: 'default' }} onMouseOver={e => e.currentTarget.style.transform = 'translateX(5px)'} onMouseOut={e => e.currentTarget.style.transform = 'translateX(0px)'}>
                        
                        <div style={{ display: 'flex', alignItems: 'center', gap: '15px' }}>
                          <div style={{ background: badgeColor, color: textColor, fontWeight: 900, width: '32px', height: '32px', display: 'flex', alignItems: 'center', justifyContent: 'center', borderRadius: '4px', fontSize: '1rem', border: `1px solid ${textColor}`, flexShrink: 0 }}>
                            {text}
                          </div>
                          
                          <div>
                            <div style={{ display: 'flex', alignItems: 'center', gap: '10px', marginBottom: '4px' }}>
                              {escudoPropio ? <img src={escudoPropio} style={{width:'20px',height:'20px',objectFit:'contain', filter:'grayscale(1) brightness(2)'}} alt="MI" /> : <div style={{width:'20px',height:'20px',borderRadius:'50%',background:'var(--panel)',display:'flex',alignItems:'center',justifyContent:'center',fontSize:'0.55rem',border:'1px solid var(--accent)',color:'var(--accent)'}}>MI</div>}
                              <div style={{ fontWeight: 800, fontSize: '0.95rem', color: 'var(--text)', letterSpacing: '0.5px' }}>
                                vs {p.rival.toUpperCase()}
                              </div>
                              {escudoRival ? <img src={escudoRival} style={{width:'20px',height:'20px',objectFit:'contain', filter:'grayscale(1) brightness(2)'}} alt="RIVAL" /> : <div style={{width:'20px',height:'20px',borderRadius:'50%',background:'var(--panel)',display:'flex',alignItems:'center',justifyContent:'center',fontSize:'0.55rem',border:'1px solid var(--border)',color:'var(--text)'}}>{p.rival?.substring(0,2).toUpperCase()}</div>}
                            </div>
                            <div style={{ display: 'flex', gap: '8px', alignItems: 'center', marginTop: '4px', flexWrap: 'wrap' }}>
                              <span style={{ fontSize: '0.7rem', color: 'var(--text-dim)' }}>
                                {p.fechaCorta} • {p.categoria || 'S/C'} • {p.competicion || 'Amistoso'} • J{p.jornada || '-'}
                              </span>
                            </div>
                            <div style={{ fontSize: '0.65rem', color: 'var(--text-dim)', marginTop: '4px', fontWeight: 600 }}>
                              <Icono nombre="usuarios" size="1.2em" relleno="propio" style={{ marginRight: 6 }} />{convocados} CONVOCADOS
                            </div>
                          </div>
                        </div>

                        <div style={{ display: 'flex', flexDirection: 'column', alignItems: 'flex-end', flexShrink: 0 }}>
                          <div style={{ fontSize: '0.6rem', color: 'var(--text-dim)', fontWeight: 800, letterSpacing: '1px', marginBottom: '2px' }}>RESULTADO</div>
                          <div style={{ background: 'var(--bg)', border: '1px solid var(--border)', padding: '4px 10px', borderRadius: '4px', fontSize: '1.3rem', fontWeight: 900, color: 'var(--text)', display: 'flex', gap: '8px', alignItems: 'center' }}>
                            <span style={{ color: p.golesPropio > p.golesRival ? 'var(--accent)' : 'var(--text)' }}>{p.golesPropio}</span>
                            <span style={{ color: 'var(--text-dim)', fontSize: '1rem' }}>-</span>
                            <span style={{ color: p.golesRival > p.golesPropio ? '#ef4444' : 'var(--text)' }}>{p.golesRival}</span>
                          </div>
                        </div>

                      </div>
                    )
                  })}
               </div>
               </div>
            </div>
            
            {/* MAPEO ACUMULADO */}
            <div className="bento-card" style={{ flex: 1, order: esMovil ? 1 : 2, minWidth: 0 }}>
              <div style={{ display: 'flex', justifyContent: 'space-between', alignItems: 'center', marginBottom: '20px', flexWrap: 'wrap', gap: '15px' }}>
                <div className="stat-label" style={{ display: 'flex', alignItems: 'center' }}>MAPEO ACUMULADO <InfoBox texto="Visualización espacial de todas las acciones ofensivas del equipo a lo largo de la temporada. Útil para detectar zonas preferenciales de ataque." /></div>
              <Expl on={ex} style={{ flexBasis: "100%", order: 9 }}>Dónde pasaron nuestras acciones sumando todos los partidos con datos. Atacamos hacia la derecha. Elegí la acción y la forma de verlo (calor, puntos o zonas).</Expl>
                
                <div style={{ display: 'flex', gap: '10px', alignItems: 'center', flexWrap: 'wrap' }}>
                  <select value={filtroAccionMapa} onChange={(e) => setFiltroAccionMapa(e.target.value)} disabled={tipoMapa === 'transiciones'} style={{ padding: '8px', fontSize: '0.8rem', width: 'auto', background: 'var(--panel)', color: 'var(--text)', border: '1px solid var(--border)', opacity: tipoMapa === 'transiciones' ? 0.3 : 1, outline: 'none', borderRadius: '4px' }}>
                    <option value="" style={{ background: 'var(--panel)', color: 'var(--text)' }}>TODAS LAS ACCIONES</option>
                    <option value="Gol" style={{ background: 'var(--panel)', color: 'var(--text)' }}>SOLO GOLES</option>
                    <option value="Remate" style={{ background: 'var(--panel)', color: 'var(--text)' }}>SOLO REMATES</option>
                    <option value="Recuperación" style={{ background: 'var(--panel)', color: 'var(--text)' }}>SOLO RECUPERACIONES</option>
                    <option value="Duelo" style={{ background: 'var(--panel)', color: 'var(--text)' }}>SOLO DUELOS</option>
                    <option value="Falta cometida" style={{ background: 'var(--panel)', color: 'var(--text)' }}>FALTAS COMETIDAS</option>
                    <option value="Falta recibida" style={{ background: 'var(--panel)', color: 'var(--text)' }}>FALTAS RECIBIDAS</option>
                  </select>

                  <div style={{ display: 'flex', gap: '5px', background: 'var(--bg)', padding: '3px', borderRadius: '4px', border: '1px solid var(--border)', flexWrap: 'wrap' }}>
                    <button onClick={() => setTipoMapa('puntos')} style={{ ...btnTab, background: tipoMapa === 'puntos' ? 'var(--hover)' : 'transparent', color: tipoMapa === 'puntos' ? 'var(--accent)' : 'var(--text-dim)' }}>PUNTOS</button>
                    <button onClick={() => setTipoMapa('calor')} style={{ ...btnTab, background: tipoMapa === 'calor' ? 'var(--hover)' : 'transparent', color: tipoMapa === 'calor' ? 'var(--accent)' : 'var(--text-dim)' }}>CALOR</button>
                    <button onClick={() => setTipoMapa('zonas')} style={{ ...btnTab, background: tipoMapa === 'zonas' ? 'var(--hover)' : 'transparent', color: tipoMapa === 'zonas' ? 'var(--accent)' : 'var(--text-dim)' }}>ZONAS</button>
                    <button onClick={() => setTipoMapa('transiciones')} style={{ ...btnTab, background: tipoMapa === 'transiciones' ? 'var(--accent)' : 'transparent', color: tipoMapa === 'transiciones' ? '#000' : 'var(--text-dim)' }}>TRANSICIONES</button>
                  </div>
                </div>
              </div>
              
              <div style={{ display: 'flex', justifyContent: 'center', alignItems: 'center', height: esMovil ? 'auto' : 'calc(100% - 90px)' }}>
                <div className="pitch-container" style={{ width: '100%', maxWidth: 'min(100%, 1200px, calc((100vh - 220px) * 2))', aspectRatio: '2/1', overflow: 'hidden', position: 'relative' }}>
                  <div style={{ position: 'absolute', left: '50%', top: 0, bottom: 0, width: '1px', backgroundColor: 'var(--border)', transform: 'translateX(-50%)', pointerEvents: 'none', zIndex: 0 }}></div>
                  <div style={{ position: 'absolute', left: '50%', top: '50%', width: '15%', height: '30%', border: '1px solid var(--border)', borderRadius: '50%', transform: 'translate(-50%, -50%)', pointerEvents: 'none', zIndex: 0 }}></div>
                  <div style={{ position: 'absolute', left: 0, top: '25%', bottom: '25%', width: '15%', border: '1px solid var(--border)', borderLeft: 'none', borderRadius: '0 50% 50% 0', pointerEvents: 'none', zIndex: 0 }}></div>
                  <div style={{ position: 'absolute', right: 0, top: '25%', bottom: '25%', width: '15%', border: '1px solid var(--border)', borderRight: 'none', borderRadius: '50% 0 0 50%', pointerEvents: 'none', zIndex: 0 }}></div>
                  
                  {tipoMapa === 'calor' && (
                    <canvas ref={heatmapRef} width={800} height={400} style={{ position: 'absolute', width: '100%', height: '100%', zIndex: 1, pointerEvents: 'none', opacity: 0.85 }} />
                  )}

                  {tipoMapa === 'puntos' && evMapa.map((ev, i) => {
                    const xNorm = ev.zona_x_norm !== undefined ? ev.zona_x_norm : ev.zona_x;
                    const yNorm = ev.zona_y_norm !== undefined ? ev.zona_y_norm : ev.zona_y;
                    if (xNorm == null) return null;
                    
                    return (
                      <div 
                        key={ev.id || i} 
                        title={`${ev.accion}`}
                        style={{ 
                          position: 'absolute', left: `${xNorm}%`, top: `${yNorm}%`, width: '10px', height: '10px', 
                          backgroundColor: getColorAccion(ev.accion), 
                          border: '1px solid #000', borderRadius: '50%', transform: 'translate(-50%, -50%)', opacity: 0.8, zIndex: 2
                        }} 
                      />
                    )
                  })}

                  {tipoMapa === 'zonas' && (
                     <MallaTacticaInteractiva eventos={evMapa} maxCount={Math.max(15, Math.floor(evMapa.length / 10))} />
                  )}

                  {tipoMapa === 'transiciones' && (
                    <svg style={{ position: 'absolute', width: '100%', height: '100%', zIndex: 2, pointerEvents: 'none' }}>
                      <defs>
                        <marker id="arrowhead" markerWidth="10" markerHeight="7" refX="9" refY="3.5" orient="auto">
                          <polygon points="0 0, 10 3.5, 0 7" fill="var(--accent)" />
                        </marker>
                      </defs>
                      {analiticaGlobal.transicionesLetales && analiticaGlobal.transicionesLetales.map((t, i) => {
                        const recX = t.recuperacion.zona_x_norm !== undefined ? t.recuperacion.zona_x_norm : t.recuperacion.zona_x;
                        const recY = t.recuperacion.zona_y_norm !== undefined ? t.recuperacion.zona_y_norm : t.recuperacion.zona_y;
                        const remX = t.remate.zona_x_norm !== undefined ? t.remate.zona_x_norm : t.remate.zona_x;
                        const remY = t.remate.zona_y_norm !== undefined ? t.remate.zona_y_norm : t.remate.zona_y;
                        
                        if (recX == null || remX == null) return null;
                        
                        return (
                          <g key={i}>
                            <circle cx={`${recX}%`} cy={`${recY}%`} r="4" fill="var(--accent)" />
                            <line 
                              x1={`${recX}%`} y1={`${recY}%`} 
                              x2={`${remX}%`} y2={`${remY}%`} 
                              stroke="var(--accent)" strokeWidth="2.5" strokeDasharray="5 5"
                              markerEnd="url(#arrowhead)" opacity="0.85"
                            />
                            <circle cx={`${remX}%`} cy={`${remY}%`} r="5" fill="#fff" stroke="#000" strokeWidth="2" />
                          </g>
                        );
                      })}
                    </svg>
                  )}
                </div>
              </div>
            </div>
          </div>

          </>}
        </div>
  ) : null;

  return (
    <div style={{ animation: 'fadeIn 0.3s' }}>
      
      <style>{`
        .custom-scroll { -webkit-overflow-scrolling: touch; }
        .custom-scroll::-webkit-scrollbar { width: 6px; height: 6px; }
        .custom-scroll::-webkit-scrollbar-track { background: transparent; }
        .custom-scroll::-webkit-scrollbar-thumb { background: var(--border); border-radius: 4px; }
        .custom-scroll::-webkit-scrollbar-thumb:hover { background: var(--accent); }
      `}</style>

      {!enPrueba && <>
      {/* ========================================================= */}
      {/* PANEL DE FILTROS AVANZADOS                                */}
      {/* ========================================================= */}
      <div style={{ background: 'var(--panel)', padding: '20px', borderRadius: '8px', border: '1px solid var(--border)', marginBottom: '25px' }}>
        <div style={{ display: 'flex', justifyContent: 'space-between', alignItems: 'center', marginBottom: '15px', flexWrap: 'wrap', gap: '10px' }}>
          <div className="stat-label" style={{ color: 'var(--accent)', fontSize: '0.95rem', display: 'flex', alignItems: 'center', gap: '8px' }}>
            <Icono nombre="grafico" size="1.2em" relleno="propio" style={{ marginRight: 6 }} />FILTROS AVANZADOS DE TEMPORADA <InfoBox texto="Aislá contextos específicos. Las estadísticas de abajo se recalcularán al instante cruzando todas las opciones que elijas." />
          </div>
          <button onClick={() => setMostrarReporte(true)} disabled={!datosPlacaTemporada} className="btn-action"
            style={{ width: esMovil ? '100%' : 'auto', padding: '8px 15px', fontSize: '0.8rem', opacity: datosPlacaTemporada ? 1 : 0.45 }}>
            <Icono nombre="imagen" size="1.2em" relleno="propio" style={{ marginRight: 6 }} />EXPORTAR PLACA
          </button>
        </div>

        <div style={{ display: 'grid', gridTemplateColumns: 'repeat(auto-fit, minmax(min(150px, 100%), 1fr))', gap: '15px' }}>
          <div>
            <div className="stat-label" style={{ fontSize: '0.65rem', marginBottom: '5px' }}>CATEGORÍA</div>
            {catKiosco ? (
              <select value={catKiosco} disabled style={{ ...selectFilterStyle, opacity: 0.8 }}>
                <option value={catKiosco}>{catKiosco.toUpperCase()}</option>
              </select>
            ) : (
              <select value={filtroCategoria} onChange={(e) => setFiltroCategoria(e.target.value)} style={selectFilterStyle}>
                <option value="Todas">Todas</option>
                {categoriasUnicas.map(c => <option key={c} value={c}>{c.toUpperCase()}</option>)}
              </select>
            )}
          </div>
          <div>
            <div className="stat-label" style={{ fontSize: '0.65rem', marginBottom: '5px' }}>COMPETICIÓN</div>
            <select value={filtroCompeticion} onChange={(e) => setFiltroCompeticion(e.target.value)} style={selectFilterStyle}>
              <option value="Todas">Todas</option>
              {competicionesUnicas.map(c => <option key={c} value={c}>{c.toUpperCase()}</option>)}
            </select>
          </div>
          <div>
            <div className="stat-label" style={{ fontSize: '0.65rem', marginBottom: '5px' }}>CONDICIÓN</div>
            <select value={filtroCondicion} onChange={(e) => setFiltroCondicion(e.target.value)} style={selectFilterStyle}>
              <option value="Todas">Todas</option>
              <option value="Local">Local</option>
              <option value="Visitante">Visitante</option>
              <option value="Neutral">Neutral</option>
            </select>
          </div>
          <div>
            <div className="stat-label" style={{ fontSize: '0.65rem', marginBottom: '5px' }}>RESULTADO</div>
            <select value={filtroResultado} onChange={(e) => setFiltroResultado(e.target.value)} style={selectFilterStyle}>
              <option value="Todos">Todos</option>
              <option value="Victoria">Victorias</option>
              <option value="Empate">Empates</option>
              <option value="Derrota">Derrotas</option>
            </select>
          </div>
          <div>
            <div className="stat-label" style={{ fontSize: '0.65rem', marginBottom: '5px' }}>RIVAL</div>
            <select value={filtroRival} onChange={(e) => setFiltroRival(e.target.value)} style={selectFilterStyle}>
              <option value="Todos">Todos los rivales</option>
              {rivalesUnicos.map(r => <option key={r} value={r}>{r.toUpperCase()}</option>)}
            </select>
          </div>
          <div>
            <div className="stat-label" style={{ fontSize: '0.65rem', marginBottom: '5px' }}>TRAMO / RACHA</div>
            <select value={filtroRacha} onChange={(e) => setFiltroRacha(e.target.value)} style={selectFilterStyle}>
              <option value="Todos">Toda la temporada</option>
              <option value="ultimos5">Últimos 5 partidos</option>
              <option value="ultimos10">Últimos 10 partidos</option>
            </select>
          </div>
        </div>
      </div>

      </>}
      {enPrueba ? <TemporadaModerno v={vModerna} abajo={cuerpoTemporada} /> : !analiticaGlobal ? (
        <div style={{ textAlign: 'center', marginTop: '100px', color: 'var(--text-dim)', background: 'var(--panel)', padding: '40px', borderRadius: '12px' }}>
          NO HAY PARTIDOS QUE COINCIDAN CON LOS FILTROS SELECCIONADOS.
        </div>
      ) : cuerpoTemporada}

      {mostrarInforme && analiticaGlobal && (
        <InformeTemporada onCerrar={() => setMostrarInforme(false)} datos={{
          a: analiticaGlobal, partidos: partidosFiltrados, jugadores, mejoresQuintetos, peoresQuintetos, rachas: analizarRachas(analiticaGlobal.historialPartidos),
          club: datosPlacaTemporada?.club,
          filtros: { categoria: catKiosco || filtroCategoria, competicion: filtroCompeticion, condicion: filtroCondicion, resultado: filtroResultado, rival: filtroRival, tramo: filtroRacha },
        }} />
      )}

      {/* ══ LA PLACA DE LA TEMPORADA ══ */}
      <ModalPlaca
        abierto={mostrarReporte && !!datosPlacaTemporada}
        onCerrar={() => setMostrarReporte(false)}
        nombreArchivo={`temporada-${datosPlacaTemporada?.club.nombre || 'club'}`}
      >
        {(formato) => <PlacaTemporada datos={datosPlacaTemporada} formato={formato} />}
      </ModalPlaca>

    </div>
  );
}

const selectFilterStyle = {
  width: '100%',
  background: 'var(--bg)',
  color: 'var(--text)',
  border: '1px solid var(--border)',
  outline: 'none',
  padding: '8px',
  borderRadius: '4px',
  fontSize: '0.85rem',
  fontWeight: 600,
  cursor: 'pointer'
};

const rankingRowSmall = { display: 'flex', justifyContent: 'space-between', alignItems: 'center', padding: '8px 10px', borderBottom: '1px solid var(--border)', fontSize: '0.75rem', fontWeight: 600 };
const btnTab = { border: 'none', padding: '8px 15px', cursor: 'pointer', fontSize: '0.75rem', fontWeight: 700, borderRadius: '2px', transition: '0.2s' };
const kpiFila = { display: 'flex', justifyContent: 'space-between', padding: '12px 0', borderBottom: '1px solid var(--border)', fontSize: '0.9rem', alignItems: 'center' };
const zonePill = { flex: 1, background: 'rgba(255,255,255,0.05)', borderRadius: '4px', padding: '10px 5px', textAlign: 'center', fontSize: '0.7rem', color: 'var(--text-dim)' };

export default Temporada;