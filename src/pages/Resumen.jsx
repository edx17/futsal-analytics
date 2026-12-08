import React, { useState, useEffect, useMemo, useRef } from 'react';
import NotasDe from '../components/notas/NotasDe';
import { useVincularNotas } from '../utils/anotadorContexto';
import { useEsMovil } from '../utils/useEsMovil';
import { supabase } from '../supabase';
import { useConfigClub, segunClub } from '../club/useConfigClub';
import simpleheat from 'simpleheat';
import { 
  PieChart, Pie, Cell, Tooltip as RechartsTooltip, ResponsiveContainer, Legend,
  AreaChart, Area, XAxis, YAxis, CartesianGrid
} from 'recharts';
import { useParams, useNavigate } from 'react-router-dom';

import { analizarPartido, ordenarEventos } from '../analytics/engine';
import { calcularCadenasValor } from '../analytics/posesiones';
import InfoBox from '../components/InfoBox';
import { getColorAccion } from '../utils/helpers';
import { useAuth } from '../context/AuthContext';
import VisorPlaca from '../placas/VisorPlaca';
import ModalPlaca from '../placas/ModalPlaca';
import PlacaFigura from '../placas/PlacaFigura';
import PlacaPartido from '../placas/PlacaPartido';
import { ordenarGolesDelPartido } from '../utils/estadoGoles';
import { fetchPorLotes } from '../utils/supaPaginado';
import { elegirMVP } from '../analytics/rating';
import { prepararRatingsPartido } from '../analytics/ratingPartido';
import { exportarEventosCSV } from '../utils/exportadorVideo';
import { calcularXGEvento, distanciaAlArco } from '../analytics/xg';
import { useUltimoPedido } from '../utils/ultimoPedido';
import { fetchPaginado } from '../utils/supaPaginado';
import ResumenJuego from '../ui/pantallas/ResumenJuego';
import { TablaResponsive } from '../components/TablaResponsive';
import { esModoKiosco, tablaJugadores } from '../utils/kiosco';
import { Icono } from '../iconos';
import InformePartido from '../components/informe/InformePartido';
import CanchasTodas from '../components/analisis/CanchasTodas';
import Expl, { InterruptorExpl } from '../components/analisis/Expl';
import { useExplicaciones } from '../components/analisis/useExplicaciones';
import { useVistaModerna } from '../ui/vista';
import ResumenModerno from '../ui/pantallas/ResumenModerno';

// Componente para la Malla de Microzonas Tácticas (Filtro ZONAS)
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

// Componente para barras estilo FIFA Match Centre
const StatBar = ({ label, valPropio, valRival, colorPropio = 'var(--accent)', colorRival = '#ef4444' }) => {
  const vP = Number(valPropio) || 0;
  const vR = Number(valRival) || 0;
  const total = vP + vR;
  const pctPropio = total === 0 ? 50 : (vP / total) * 100;
  const pctRival = total === 0 ? 50 : (vR / total) * 100;

  const mostrarValorPropio = label === 'POSESIÓN' ? `${pctPropio.toFixed(0)}%` : vP;
  const mostrarValorRival = label === 'POSESIÓN' ? `${pctRival.toFixed(0)}%` : vR;

  return (
    <div style={{ marginBottom: '15px' }}>
      <div style={{ display: 'flex', justifyContent: 'space-between', fontSize: '0.85rem', fontWeight: 800, marginBottom: '5px' }}>
        <span style={{ width: '40px', textAlign: 'left', color: vP >= vR && total > 0 ? 'var(--text)' : 'var(--text-dim)' }}>{mostrarValorPropio}</span>
        <span style={{ flex: 1, textAlign: 'center', color: 'var(--text-dim)', fontSize: '0.75rem', textTransform: 'uppercase', letterSpacing: '1px' }}>{label}</span>
        <span style={{ width: '40px', textAlign: 'right', color: vR >= vP && total > 0 ? 'var(--text)' : 'var(--text-dim)' }}>{mostrarValorRival}</span>
      </div>
      <div style={{ display: 'flex', height: '6px', background: 'var(--panel)', borderRadius: '3px', overflow: 'hidden' }}>
        <div style={{ width: `${pctPropio}%`, background: total === 0 ? 'var(--border)' : colorPropio, transition: 'width 1s ease' }}></div>
        <div style={{ width: `${pctRival}%`, background: total === 0 ? 'var(--border)' : colorRival, transition: 'width 1s ease' }}></div>
      </div>
    </div>
  );
};

// Componente de Tarjetas Superiores (MVP, Goleador, Asistidor)
const TopCard = ({ titulo, nombre, valor, subtexto, foto_url }) => (
  <div style={{ flex: '1 1 200px', maxWidth: '300px', background: '#fff', borderRadius: '12px', padding: '20px', position: 'relative', overflow: 'hidden', display: 'flex', flexDirection: 'column', justifyContent: 'space-between', boxShadow: '0 4px 15px rgba(0,0,0,0.2)' }}>
     <div style={{ zIndex: 2, position: 'relative' }}>
       <div style={{ fontSize: '0.8rem', color: '#1e3a8a', fontWeight: 800, letterSpacing: '1px' }}>{titulo}</div>
       <div style={{ fontSize: '1.2rem', color: '#0f172a', fontWeight: 900, marginTop: '2px', lineHeight: '1.1' }}>{nombre?.toUpperCase()}</div>
     </div>
     <div style={{ zIndex: 2, position: 'relative', marginTop: '60px' }}>
       <div style={{ fontSize: '2.5rem', fontWeight: 900, color: '#0f172a', lineHeight: '1' }}>{valor}</div>
       <div style={{ fontSize: '0.9rem', color: '#475569', fontWeight: 700 }}>{subtexto}</div>
     </div>
     <div style={{ position: 'absolute', right: '-10px', bottom: '0', height: '110%', zIndex: 1, display: 'flex', alignItems: 'flex-end', opacity: foto_url ? 1 : 0.3 }}>
       {foto_url ? (
         <img src={foto_url} alt={nombre} style={{ height: '90%', objectFit: 'contain', objectPosition: 'bottom' }} />
       ) : (
         <svg viewBox="0 0 24 24" fill="#cbd5e1" style={{ height: '80%', marginBottom: '-10px', marginRight: '20px' }}>
            <path d="M12 12c2.21 0 4-1.79 4-4s-1.79-4-4-4-4 1.79-4 4 1.79 4 4 4zm0 2c-2.67 0-8 1.34-8 4v2h16v-2c0-2.66-5.33-4-8-4z"/>
         </svg>
       )}
     </div>
  </div>
);

const calcularRatingQuintetoAvanzado = (q) => {
  const gf = Number(q.golesFavor) || 0;
  const gc = Number(q.golesContra) || 0;
  const rf = Number(q.rematesFavor) || 0;
  const rc = Number(q.rematesContra) || 0;
  const rec = Number(q.recuperaciones) || 0;
  const per = Number(q.perdidas) || 0;
  
  const mins = Number(q.minutos) || 0;
  const volumenAcciones = gf + gc + rf + rc + rec + per;

  if (mins <= 0 && volumenAcciones === 0) return '-'; 

  const min_factor = Math.min(1, Math.max(0.3, mins / 10)); 
  const diferencial = (gf - gc) * 2.0 + (rf - rc) * 0.15 + (rec - per) * 0.1;
  let rating = 6.0 + (diferencial * min_factor);
  
  return Math.max(1, Math.min(10, rating));
};

// Líneas en currentColor: --cancha-linea las oscurece en modo claro (blancas sobre blanco no se veían).
export const PitchLinesOptimized = ({ stroke = "currentColor", strokeWidth = 0.5 }) => (
  <svg viewBox="0 0 100 50" xmlns="http://www.w3.org/2000/svg" style={{ position: 'absolute', inset: 0, width: '100%', height: '100%', zIndex: 0, pointerEvents: 'none', color: 'var(--cancha-linea, rgba(255,255,255,0.2))' }}>
    <rect x="0" y="0" width="100" height="50" fill="none" stroke={stroke} strokeWidth={strokeWidth} />
    <line x1="50" y1="0" x2="50" y2="50" stroke={stroke} strokeWidth={strokeWidth} />
    <circle cx="50" cy="25" r="7.5" fill="none" stroke={stroke} strokeWidth={strokeWidth} />
    <circle cx="50" cy="25" r="0.6" fill={stroke} />
    <path d="M 0 6.25 A 15 15 0 0 1 15 21.25 L 15 28.75 A 15 15 0 0 1 0 43.75" fill="none" stroke={stroke} strokeWidth={strokeWidth} />
    <circle cx="25" cy="25" r="0.6" fill={stroke} opacity={0.5} />
    <rect x="-2.5" y="21.25" width="2.5" height="7.5" fill="none" stroke={stroke} strokeWidth={strokeWidth*0.8} strokeDasharray="1.5 1.5" />
    <path d="M 100 6.25 A 15 15 0 0 0 85 21.25 L 85 28.75 A 15 15 0 0 0 100 43.75" fill="none" stroke={stroke} strokeWidth={strokeWidth} />
    <circle cx="75" cy="25" r="0.6" fill={stroke} opacity={0.5} />
    <rect x="100" y="21.25" width="2.5" height="7.5" fill="none" stroke={stroke} strokeWidth={strokeWidth*0.8} strokeDasharray="1.5 1.5" />
    <path d="M 2.5 0 A 2.5 2.5 0 0 1 0 2.5" fill="none" stroke={stroke} strokeWidth={strokeWidth*0.7} />
    <path d="M 0 47.5 A 2.5 2.5 0 0 1 2.5 50" fill="none" stroke={stroke} strokeWidth={strokeWidth*0.7} />
    <path d="M 97.5 50 A 2.5 2.5 0 0 1 100 47.5" fill="none" stroke={stroke} strokeWidth={strokeWidth*0.7} />
    <path d="M 100 2.5 A 2.5 2.5 0 0 1 97.5 0" fill="none" stroke={stroke} strokeWidth={strokeWidth*0.7} />
    <line x1="37.5" y1="0" x2="37.5" y2="1.5" stroke={stroke} strokeWidth={strokeWidth*0.7} />
    <line x1="37.5" y1="50" x2="37.5" y2="48.5" stroke={stroke} strokeWidth={strokeWidth*0.7} />
    <line x1="62.5" y1="0" x2="62.5" y2="1.5" stroke={stroke} strokeWidth={strokeWidth*0.7} />
    <line x1="62.5" y1="50" x2="62.5" y2="48.5" stroke={stroke} strokeWidth={strokeWidth*0.7} />
  </svg>
);

/* Mapa de pelota parada: 12 zonas, pintadas por cuántas hubo; en cada una,
   remates/pelotas paradas y, si hubo, el xG y los goles. */
// Las acciones que se pueden mirar en Puntos, Calor y Zonas (mismas que el select de siempre).
const ACCIONES_MAPA = [['Todas', 'Todas las acciones'], ['Gol', 'Goles'], ['Remate', 'Remates'], ['Recuperación', 'Recuperaciones'], ['Pérdida', 'Pérdidas'],
  ['Pase Incompleto', 'Pases incompletos'], ['Ocasión Fallada', 'Ocasiones falladas'], ['DUELO_OFE_GAN', 'Duelos ofensivos ganados'], ['DUELO_OFE_PER', 'Duelos ofensivos perdidos'],
  ['DUELO_DEF_GAN', 'Duelos defensivos ganados'], ['DUELO_DEF_PER', 'Duelos defensivos perdidos'], ['Falta', 'Faltas']];

const MallaABP = ({ zonas, lado = 'favor', tipo = 'todas' }) => {
  if (!zonas) return null;
  const tipos = tipo === 'todas' ? ['lateral', 'corner', 'libre'] : [tipo];
  const celda = (mz) => tipos.reduce((a, t) => { const z = zonas[lado]?.[t]?.[mz]; return z ? { n: a.n + z.n, remates: a.remates + z.remates, goles: a.goles + z.goles, xg: a.xg + z.xg } : a; }, { n: 0, remates: 0, goles: 0, xg: 0 });
  const zX = ['Z1', 'Z2', 'Z3', 'Z4'], zY = ['I', 'C', 'D'];
  const datos = Object.fromEntries(zX.flatMap((x) => zY.map((y) => [`${x}-${y}`, celda(`${x}-${y}`)])));
  const max = Math.max(1, ...Object.values(datos).map((d) => d.n));
  const color = lado === 'favor' ? '16, 185, 129' : '239, 68, 68';
  return (
    <svg viewBox="0 0 100 50" style={{ position: 'absolute', inset: 0, width: '100%', height: '100%', zIndex: 1, pointerEvents: 'none', color: 'var(--text)' }}>
      {zX.map((x, c) => zY.map((y, r) => {
        const d = datos[`${x}-${y}`];
        const cx = c * 25 + 12.5, cy = r * 16.66;
        return (
          <g key={`${x}-${y}`}>
            <rect x={c * 25} y={cy} width="25" height="16.66" fill={`rgba(${color}, ${d.n ? 0.08 + 0.5 * (d.n / max) : 0})`} stroke="currentColor" strokeOpacity="0.08" strokeWidth="0.2" />
            {d.n > 0 && <>
              <text x={cx} y={cy + 8} fill="currentColor" fontSize="3.4" textAnchor="middle" fontWeight="bold">{d.remates}/{d.n}</text>
              {(d.xg > 0 || d.goles > 0) && <text x={cx} y={cy + 12.5} fill="currentColor" fillOpacity="0.75" fontSize="2.2" textAnchor="middle">{[d.xg > 0 && `xG ${d.xg.toFixed(2)}`, d.goles > 0 && `${d.goles} ${d.goles === 1 ? 'gol' : 'goles'}`].filter(Boolean).join(' · ')}</text>}
            </>}
          </g>
        );
      }))}
    </svg>
  );
};

// COMPONENTE NUEVO: Momentum del Partido (Minuto a Minuto)
const GraficoMomentumPartido = ({ eventos }) => {
  const dataProcesada = useMemo(() => {
    if (!eventos || eventos.length === 0) return [];
    
    // Asumimos 40 minutos base para Futsal, pero si hay alargue toma el máximo
    const maxMinuto = Math.max(...eventos.map(e => e.minuto || 0), 40); 
    
    // Creamos la línea de tiempo vacía
    const timeline = Array.from({ length: maxMinuto + 1 }, (_, i) => ({
      minuto: i,
      presionPropia: 0,
      presionRival: 0
    }));

    // Asignamos "peso" a cada evento para calcular la presión
    eventos.forEach(ev => {
      const m = ev.minuto || 0;
      if (m > maxMinuto) return;

      const esPropio = ev.equipo === 'Propio';
      let peso = 0;

      const accion = (ev.accion || '').toLowerCase();
      if (accion.includes('gol')) {
        peso = 10;
      } else if (accion.includes('tiro') || accion.includes('remate') || accion.includes('mano a mano')) {
        peso = 5;
      } else if (accion.includes('pase clave') || accion.includes('centro') || accion.includes('asistencia')) {
        peso = 3;
      } else if (accion.includes('recuperación') || accion.includes('intercepción')) {
        peso = 2;
      } else {
        peso = 1;
      }

      if (esPropio) {
        timeline[m].presionPropia += peso;
      } else {
        timeline[m].presionRival += peso;
      }
    });

    // SUAVIZADO (Moving Average de 5 períodos) para generar el efecto "Ola"
    const suavizado = timeline.map((t, index, arr) => {
      const prev2 = arr[index - 2] || t;
      const prev1 = arr[index - 1] || t;
      const curr = t;
      const next1 = arr[index + 1] || t;
      const next2 = arr[index + 2] || t;
      
      return {
        ...t,
        label: `${t.minuto}'`,
        presionPropiaSuavizada: (prev2.presionPropia + prev1.presionPropia + curr.presionPropia + next1.presionPropia + next2.presionPropia) / 5,
        presionRivalSuavizada: (prev2.presionRival + prev1.presionRival + curr.presionRival + next1.presionRival + next2.presionRival) / 5
      };
    });

    return suavizado;
  }, [eventos]);

  if (!eventos || eventos.length === 0) return null;

  return (
    <div style={{ background: 'var(--panel)', padding: '20px', borderRadius: '12px', border: '1px solid var(--border)', marginTop: '20px', marginBottom: '20px' }}>
      <div style={{ display: 'flex', justifyContent: 'space-between', alignItems: 'center', marginBottom: '15px' }}>
        <h3 style={{ color: 'var(--text)', margin: 0, fontSize: '1.2rem', fontWeight: 700 }}>Momentum del Partido</h3>
        <span style={{ fontSize: '0.8rem', color: 'var(--text-dim)', fontWeight: 600 }}>PRESIÓN MINUTO A MINUTO</span>
      </div>
      
      <div style={{ width: '100%', height: 200 }}>
        <ResponsiveContainer width="100%" height="100%">
          <AreaChart data={dataProcesada} margin={{ top: 10, right: 10, left: -20, bottom: 0 }}>
            <defs>
              <linearGradient id="colorPropio" x1="0" y1="0" x2="0" y2="1">
                <stop offset="5%" stopColor="var(--accent, #10b981)" stopOpacity={0.6}/>
                <stop offset="95%" stopColor="var(--accent, #10b981)" stopOpacity={0.0}/>
              </linearGradient>
              <linearGradient id="colorRival" x1="0" y1="0" x2="0" y2="1">
                <stop offset="5%" stopColor="#ef4444" stopOpacity={0.6}/>
                <stop offset="95%" stopColor="#ef4444" stopOpacity={0.0}/>
              </linearGradient>
            </defs>
            <CartesianGrid strokeDasharray="3 3" stroke="var(--border)" vertical={false} />
            <XAxis dataKey="label" stroke="var(--border)" tick={{ fill: 'var(--text-dim)', fontSize: 11 }} tickLine={false} axisLine={false} minTickGap={15} />
            <YAxis stroke="var(--border)" tick={false} tickLine={false} axisLine={false} />
            <RechartsTooltip 
              contentStyle={{ backgroundColor: 'var(--panel)', borderColor: 'var(--border)', color: 'var(--text)', borderRadius: '8px' }}
              labelStyle={{ color: 'var(--text-dim)', fontWeight: 'bold' }}
              itemStyle={{ fontWeight: 'bold' }}
              formatter={(value) => [value.toFixed(1), 'Índice de Presión']}
            />
            <Area type="monotone" dataKey="presionRivalSuavizada" name="Rival" stroke="#ef4444" strokeWidth={2} fillOpacity={1} fill="url(#colorRival)" activeDot={false} />
            <Area type="monotone" dataKey="presionPropiaSuavizada" name="Propio" stroke="var(--accent, #10b981)" strokeWidth={2} fillOpacity={1} fill="url(#colorPropio)" activeDot={false} />
          </AreaChart>
        </ResponsiveContainer>
      </div>
    </div>
  );
};


const GRUPOS_RES = { id: 'var(--text-dim)', imp: 'var(--accent)', of: '#00ff88', lu: '#0ea5e9', dis: '#fbbf24' };
const GRUPOS_RES_LABEL = { id: 'GENERAL', imp: 'IMPACTO', of: 'OFENSIVA', lu: 'JUEGO / DUELOS', dis: 'DISCIPLINA' };
const COLS_RES_CAMPO = [
  { k: 'rol', t: 'ROL', g: 'id', r: j => j.rol },
  { k: 'min', t: 'MIN', g: 'id', r: j => `${j.minutos}'` },
  { k: 'rat', t: 'RATING', g: 'imp', r: j => j.impacto === '-' ? '-' : j.impacto.toFixed(1) },
  { k: 'pm', t: '+/-', g: 'imp', r: j => `${j.plusMinus > 0 ? '+' : ''}${j.plusMinus}` },
  { k: 'rem', t: 'REM (G)', g: 'of', r: j => `${j.remates} (${j.goles})` },
  { k: 'pc', t: 'PASES CLAVE', g: 'of', r: j => j.pasesClave },
  { k: 'xgb', t: 'xG BUILDUP', g: 'of', r: j => j.xgBuildup.toFixed(2) },
  { k: 'ocf', t: 'OC. FALLADAS', g: 'of', r: j => j.ocasionesFalladas },
  { k: 'dofe', t: 'DUELOS OFE', g: 'lu', r: j => `${j.duelosOfeGan}/${j.duelosOfeTot}` },
  { k: 'ddef', t: 'DUELOS DEF', g: 'lu', r: j => `${j.duelosDefGan}/${j.duelosDefTot}` },
  { k: 'ofei', t: 'OFE IND', g: 'lu', r: j => `${j.duelosOfeIndGan}/${j.duelosOfeIndTot}` },
  { k: 'defi', t: 'DEF IND', g: 'lu', r: j => `${j.duelosDefIndGan}/${j.duelosDefIndTot}` },
  { k: 'rec', t: 'REC', g: 'lu', r: j => j.rec },
  { k: 'perd', t: 'PERD', g: 'lu', r: j => j.perdidas },
  { k: 'pinc', t: 'PASES INC.', g: 'lu', r: j => j.pasesIncompletos },
  { k: 'faltas', t: 'FALTAS (C/R)', g: 'dis', r: j => `${j.faltas || 0} / ${(j.eventos || []).filter(e => e.accion === 'Falta recibida' || e.accion === 'Penal a favor').length || 0}` },
  { k: 'tarj', txt: 'Amarillas/Rojas', t: <><Icono nombre="tarjeta" size={14} />/<Icono nombre="tarjeta" color="roja" size={14} /></>, g: 'dis', r: j => `${j.amarillas || 0}/${j.rojas || 0}` },
];

function Resumen() {
  const { id } = useParams();
  const navigate = useNavigate();

  /* En el kiosco el jugador sólo puede abrir SU perfil: las demás filas y el
     acceso al reporte de wellness del plantel llevaban a pantallas del staff,
     que en modo kiosco no existen, y lo dejaban en un callejón. */
  const isKiosco = esModoKiosco();
  const irAJugador = (jugadorId, partidoFiltro) => {
    if (isKiosco) {
      if (String(jugadorId) === String(localStorage.getItem('kiosco_jugador_id'))) {
        navigate('/kiosco/jugador-perfil', { state: { jugadorId, partidoFiltro } });
      }
      return;
    }
    navigate('/jugador', { state: { jugadorId, partidoFiltro } });
  };
  const { perfil } = useAuth();

  const rol = (perfil?.rol || '').toLowerCase();
  const esCT = rol === 'ct';
  const misCategorias = useMemo(() => perfil?.categorias_asignadas || [], [perfil?.categorias_asignadas]);

  const esMovil = useEsMovil();
  // Rediseño en prueba: sólo lo ve el superusuario con la interfaz moderna.
  const enPrueba = useVistaModerna();

  // NUEVO ESTADO: VISTA EXPRESS O AVANZADA
  const [vistaActiva, setVistaActiva] = useState('express');

  const miClubGlobal = localStorage.getItem('mi_club') || perfil?.clubes?.nombre || 'MI EQUIPO';
  const miEscudoGlobal = localStorage.getItem('escudo_url') || perfil?.clubes?.escudo_url || null;
  const [partidos, setPartidos] = useState([]);
  const [jugadores, setJugadores] = useState([]);
  const [partidoSeleccionado, setPartidoSeleccionado] = useState(null);
  const [eventosPartido, setEventosPartido] = useState([]);
  const [wellness, setWellness] = useState([]); 
  
  const [partidosConDatos, setPartidosConDatos] = useState([]);
  const [soloAnalizados, setSoloAnalizados] = useState(false);

  const [filtroPeriodo, setFiltroPeriodo] = useState('Todos');
  const [filtroEstadoPartido, setFiltroEstadoPartido] = useState('Todos');
  const [filtroAsimetria, setFiltroAsimetria] = useState('Todos');
  
  const [tipoMapa, setTipoMapa] = useState('calor');
  const [seccionAv, setSeccionAv] = useState('juego');
  const [abpLado, setAbpLado] = useState('favor');
  const [abpTipo, setAbpTipo] = useState('todas');
  const [filtroAccionMapa, setFiltroAccionMapa] = useState('Todas');
  const [filtroEquipoMapa, setFiltroEquipoMapa] = useState('Propio');

const [filtroCategoriaGrid, setFiltroCategoriaGrid] = useState(() => {
  const kioscoCat = localStorage.getItem('kiosco_categoria');
  if (kioscoCat) return kioscoCat;
if (misCategorias.length > 0) return misCategorias[0];
return 'Todas';
});
  
  const [filtroCompeticionGrid, setFiltroCompeticionGrid] = useState('Todas');

  const heatmapRef = useRef(null);

  const [videoUrl, setVideoUrl] = useState('');
  const [tiempoVideo, setTiempoVideo] = useState(0); 
  const [offsetPT, setOffsetPT] = useState(0); 
  const [offsetST, setOffsetST] = useState(0); 
  const [offsetsGuardados, setOffsetsGuardados] = useState(false); 
  const [filtroVideoAcciones, setFiltroVideoAcciones] = useState([]);
  
  const [mostrarReporte, setMostrarReporte] = useState(false);
  const [mostrarInforme, setMostrarInforme] = useState(false);
  const [verCanchas, setVerCanchas] = useState(false);
  const [explicar, cambiarExplicar] = useExplicaciones();
  /* Tocar un partido y enseguida otro: sólo valen los eventos del último (utils/ultimoPedido). */
  const nuevoPedido = useUltimoPedido();
  const [placaFigura, setPlacaFigura] = useState(false);

  useEffect(() => {
    if (misCategorias.length > 0) {
      if (filtroCategoriaGrid === 'Todas' || !misCategorias.includes(filtroCategoriaGrid)) {
        setFiltroCategoriaGrid(misCategorias[0]);
      }
    }
  }, [esCT, misCategorias, filtroCategoriaGrid]);

  useEffect(() => {
    async function obtenerDatos() {
      try {
        const club_id = localStorage.getItem('club_id') || perfil?.club_id;
        let queryPartidos = supabase.from('partidos').select('*').order('id', { ascending: false });
        let queryJugadores = supabase.from(tablaJugadores()).select('*');
        let queryWellness = supabase.from('wellness').select('*');

        if (club_id) {
          queryPartidos = queryPartidos.eq('club_id', club_id);
          queryJugadores = queryJugadores.eq('club_id', club_id);
          queryWellness = queryWellness.eq('club_id', club_id);
        }

        /* Las tres son independientes: partidos, jugadores y wellness no se
           necesitan entre sí. Encadenadas eran tres esperas en fila antes de
           poder mostrar siquiera la lista de partidos. */
        const [
          { data: p },
          { data: j },
          { data: w, error: wError },
        ] = await Promise.all([queryPartidos, queryJugadores, queryWellness]);

        // --- INICIO DE CORRECCIÓN ---
        // Implementamos la misma lógica robusta que en Inicio.js para evitar ver partidos de otros equipos
        const _norm = (s) => String(s || '').trim().toLowerCase();
        const _nombresMios = new Set([_norm(miClubGlobal), _norm(localStorage.getItem('mi_club') || '')].filter(Boolean));

        const esCruceAjeno = (partido) => partido.condicion === 'Neutral' && _nombresMios.size > 0 && partido.nombre_propio
          && !_nombresMios.has(_norm(partido.nombre_propio)) && !_nombresMios.has(_norm(partido.rival));

        const misPartidos = (p || []).filter(partido => {
          if (esCruceAjeno(partido)) return false;
          
          // Prevención por si el club_id es null (ej. superuser global), evitamos traer toda la DB
          if (!club_id && partido.nombre_propio) {
            const nPropio = _norm(partido.nombre_propio);
            const nRival = _norm(partido.rival);
            return Array.from(_nombresMios).some(n => nPropio.includes(n) || nRival.includes(n) || n.includes(nPropio));
          }
          return true;
        });

        setPartidos(misPartidos);
        // --- FIN DE CORRECCIÓN ---

        setJugadores(j || []);

        if (wError) console.error("Error leyendo wellness:", wError);
        setWellness(w || []);

        /* QUÉ PARTIDOS TIENEN DATOS CARGADOS
         *
         * Esto sólo necesita el conjunto de id_partido distintos, pero se
         * resolvía recorriendo la tabla de eventos ENTERA, sin filtrar por
         * club ni por partido, de a mil filas por viaje. Con una temporada
         * cargada eso son decenas de viajes al servidor antes de poder
         * dibujar la lista de partidos, y encima con `.range()` sin `.order()`,
         * que puede repetir una fila en dos páginas y perder otra.
         *
         * Ahora se acota a los partidos del club y se pagina por cursor. Sigue
         * trayendo una fila por evento: lo que lo resolvería de un viaje es un
         * agregado del lado del servidor, que es un cambio de base de datos y
         * no se hace por las nuestras. */
        const idsDeMisPartidos = (p || []).map(part => part.id);
        const todosLosEventos = await fetchPorLotes(idsDeMisPartidos, (lote) =>
          supabase.from('eventos').select('id, id_partido')
            .in('id_partido', lote)
            .order('id', { ascending: true })
        );

        const idsConDatos = [...new Set(todosLosEventos.map(e => e.id_partido))];
        setPartidosConDatos(idsConDatos);

        if (id && p) {
          const matchFound = p.find(partido => String(partido.id) === String(id));
          if (matchFound) cargarPartidoDirecto(matchFound);
        }
      } catch (error) { console.error("Error cargando el resumen general:", error); }
    }
    obtenerDatos();
  }, [id, perfil, miClubGlobal]);

  const cargarPartidoDirecto = async (partido) => {
    const vigente = nuevoPedido();
    setPartidoSeleccionado(partido);
    setFiltroPeriodo('Todos');
    setFiltroEstadoPartido('Todos');
    setFiltroAsimetria('Todos');
    setVideoUrl(partido.video_url || ''); 
    setTiempoVideo(0);
    // Los offsets de video ahora viven en el partido: se calibran una sola vez
    // y quedan disponibles para el dossier de video del rival en Scouting.
    setOffsetPT(Number(partido.video_offset_pt) || 0);
    setOffsetST(Number(partido.video_offset_st) || 0);
    setOffsetsGuardados(false);
    // Paginado: un partido cargado a fondo puede pasar las 1000 filas que
    // PostgREST devuelve como maximo, y las recorta sin devolver error.
    // El .order('id') secundario da el orden estable que .range() necesita.
    const data = await fetchPaginado(() =>
      supabase.from('eventos').select('*').eq('id_partido', partido.id)
        .order('minuto', { ascending: true })
        .order('id', { ascending: true })
    ).catch(() => []);
    if (!vigente()) return;
    // En el orden real (período, minuto, segundos): la base sólo ordena por
    // minuto, y el ST arranca su reloj de 0.
    setEventosPartido(ordenarEventos(data || []));
  };

  const cargarPartido = (idPartido) => {
    const matchFound = partidos.find(p => p.id === idPartido);
    if (matchFound) cargarPartidoDirecto(matchFound);
  };

  const cerrarPartido = () => {
    nuevoPedido(); // lo que estuviera cargando ya no vale
    setPartidoSeleccionado(null);
    setEventosPartido([]);
    setVideoUrl('');
    setTiempoVideo(0);
  };

  const obtenerUrlEmbed = () => {
    if (!partidoSeleccionado?.video_url) return '';
    const url = partidoSeleccionado.video_url;
    // Actualizado para soportar links de /live/ (igual que en Videoanalisis)
    const match = url.match(/(?:youtube\.com\/(?:watch\?v=|embed\/|shorts\/|live\/)|youtu\.be\/)([a-zA-Z0-9_-]{11})/i);
    const videoId = match ? match[1] : '';
    if (videoId) {
      const autoplay = tiempoVideo > 0 ? '&autoplay=1' : '';
      return `https://www.youtube.com/embed/${videoId}?start=${tiempoVideo}${autoplay}&rel=0`;
    }
    return url; 
  };

  /* Las acciones se marcan cuando terminan, así que el video arranca unos
     segundos antes para ver cómo se armó la jugada. Goles y remates llevan
     más margen: interesa la jugada previa, no solo el tiro. */
  const segundosAntesDe = (accion = '') => (accion === 'Gol' || accion.includes('Remate') ? 5 : 3);

  const saltarAEventoVideo = (ev) => {
    if (!partidoSeleccionado?.video_url) return;
    const offset = ev.periodo === 'PT' ? offsetPT : offsetST;
    const tiempoEvento = (ev.minuto * 60) + (ev.segundos || 0) + offset;
    const tiempoPrevio = Math.max(0, tiempoEvento - segundosAntesDe(ev.accion));
    setTiempoVideo(tiempoPrevio);
  };

  // Persiste los segundos de inicio de cada periodo en el partido.
  // Sin esto los offsets se perdian en cada recarga (eran solo useState) y habia
  // que recalibrarlos a mano cada vez que se abria el Resumen.
  const guardarOffsets = async () => {
    if (!partidoSeleccionado) return;
    const { error } = await supabase
      .from('partidos')
      .update({ video_offset_pt: offsetPT, video_offset_st: offsetST })
      .eq('id', partidoSeleccionado.id);
    if (!error) {
      setPartidoSeleccionado(prev => ({ ...prev, video_offset_pt: offsetPT, video_offset_st: offsetST }));
      setOffsetsGuardados(true);
      setTimeout(() => setOffsetsGuardados(false), 2500);
    }
  };

  const guardarUrlVideo = async () => {
    if (!partidoSeleccionado || !videoUrl) return;
    const { error } = await supabase.from('partidos').update({ video_url: videoUrl }).eq('id', partidoSeleccionado.id);
    if (!error) setPartidoSeleccionado({ ...partidoSeleccionado, video_url: videoUrl });
  };

  const desvincularVideo = async () => {
    const { error } = await supabase.from('partidos').update({ video_url: null }).eq('id', partidoSeleccionado.id);
    if(!error){
      setPartidoSeleccionado({ ...partidoSeleccionado, video_url: null });
      setVideoUrl('');
      setTiempoVideo(0);
    }
  };

  const getNombreJugador = (id) => {
    if (!id) return 'SIN ASIGNAR / RIVAL';
    const j = jugadores.find(jug => jug.id == id);
    return j ? `${j.dorsal} - ${j.apellido ? j.apellido.toUpperCase() : j.nombre.toUpperCase()}` : 'DESCONOCIDO';
  };

  const toggleFiltroVideo = (accion) => {
    setFiltroVideoAcciones(prev => prev.includes(accion) ? prev.filter(a => a !== accion) : [...prev, accion]);
  };

  const configClub = useConfigClub();
  const categoriasUnicas = useMemo(() => {
    const catPartidos = [...new Set(partidos.map(p => p.categoria).filter(Boolean))];
    const lista = misCategorias.length > 0 ? catPartidos.filter(c => misCategorias.includes(c)) : catPartidos;
    // Filtro de consulta: las que tienen partidos, en el orden del configurador del club.
    return segunClub(lista, configClub, { soloLasDeDatos: true });
  }, [partidos, misCategorias, configClub]);

  const competicionesUnicas = useMemo(() => {
    const filtradosPorCategoria = partidos.filter(p => filtroCategoriaGrid === 'Todas' || p.categoria === filtroCategoriaGrid);
    return [...new Set(filtradosPorCategoria.map(p => p.competicion).filter(Boolean))];
  }, [partidos, filtroCategoriaGrid]);

  useEffect(() => {
    if (filtroCompeticionGrid !== 'Todas' && !competicionesUnicas.includes(filtroCompeticionGrid)) {
      setFiltroCompeticionGrid('Todas');
    }
  }, [competicionesUnicas, filtroCompeticionGrid]);

  const partidosGrid = useMemo(() => {
    const filtrados = partidos.filter(p => {
      const pasaCat = filtroCategoriaGrid === 'Todas' || p.categoria === filtroCategoriaGrid;
      const pasaComp = filtroCompeticionGrid === 'Todas' || p.competicion === filtroCompeticionGrid;
      const pasaAnalizados = soloAnalizados ? partidosConDatos.includes(p.id) : true;
      return pasaCat && pasaComp && pasaAnalizados;
    });

    const parseDateParaSort = (str) => {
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

    return filtrados.sort((a, b) => parseDateParaSort(b.fecha) - parseDateParaSort(a.fecha));
  }, [partidos, filtroCategoriaGrid, filtroCompeticionGrid, soloAnalizados, partidosConDatos]);

  const analitica = useMemo(() => {
    if (!eventosPartido.length) return null;

    let evFiltrados = filtroPeriodo === 'Todos' ? eventosPartido : eventosPartido.filter(ev => ev.periodo === filtroPeriodo);

    if (filtroAsimetria !== 'Todos') {
      const asimetriaLimpia = filtroAsimetria.toLowerCase().replace(/\s/g, '');
      evFiltrados = evFiltrados.filter(ev => ev.contexto_juego && ev.contexto_juego.toLowerCase().replace(/\s/g, '') === asimetriaLimpia);
    }

    evFiltrados.sort((a, b) => {
      if (a.periodo === 'PT' && b.periodo === 'ST') return -1;
      if (a.periodo === 'ST' && b.periodo === 'PT') return 1;
      return ((a.minuto * 60) + (a.segundos || 0)) - ((b.minuto * 60) + (b.segundos || 0));
    });

    const marcadorReal = { propio: 0, rival: 0 };
    evFiltrados.forEach(ev => {
      if (ev.accion === 'Gol' || ev.accion === 'Remate - Gol') {
        if (ev.equipo === 'Propio') marcadorReal.propio++;
        else marcadorReal.rival++;
      }
    });

    if (filtroEstadoPartido !== 'Todos') {
      let gPropio = 0; let gRival = 0;
      evFiltrados = evFiltrados.filter(ev => {
        const diff = gPropio - gRival;
        const estadoActual = diff > 0 ? 'Ganando' : (diff < 0 ? 'Perdiendo' : 'Empatando');
        if (ev.accion === 'Gol' || ev.accion === 'Remate - Gol') {
          if (ev.equipo === 'Propio') gPropio++; else gRival++;
        }
        return estadoActual === filtroEstadoPartido;
      });
    }

    const datosProcesados = analizarPartido(evFiltrados, 'Propio', false);

    const stats = { 
      propio: { goles: 0, asistencias: 0, atajados: 0, desviados: 0, rebatidos: 0, remates: 0, perdidas: 0, perdidasPeligrosas: 0, rec: 0, recAltas: 0, recMedias: 0, recBajas: 0, faltas: 0, amarillas: 0, rojas: 0, accionesCampoRival: 0, totalAcciones: 0, tirosLibres: 0, pasesIncompletos: 0, ocasionesFalladas: 0, zonasPasesInc: { z1: 0, z2: 0, z3: 0, z4: 0 }, zonasPerdidas: { z1: 0, z2: 0, z3: 0, z4: 0 } }, 
      rival: { goles: 0, atajados: 0, desviados: 0, rebatidos: 0, remates: 0, faltas: 0, amarillas: 0, rojas: 0, totalAcciones: 0, perdidas: 0, pasesIncompletos: 0, ocasionesFalladas: 0 } 
    };

    const abp = { corners: { favor: 0, contra: 0, rematesGenerados: 0 }, laterales: { favor: 0, contra: 0, rematesGenerados: 0 }, zonasLatFavor: { z1: 0, z2: 0, z3: 0, z4: 0 } };
    const perfilRemate = { centro: 0, banda: 0, cerca: 0, lejos: 0 };

    const origenGoles = { 'Ataque Posicional': 0, 'Contraataque': 0, 'Recuperación Alta': 0, 'Error No Forzado': 0, 'Córner': 0, 'Lateral': 0, 'Tiro Libre': 0, 'Penal / Sexta Falta': 0, '5v4 / 4v3': 0, '4v5 / 3v4': 0, 'No Especificado': 0 };
    const origenGolesRival = { 'Ataque Posicional': 0, 'Contraataque': 0, 'Recuperación Alta': 0, 'Error No Forzado': 0, 'Córner': 0, 'Lateral': 0, 'Tiro Libre': 0, 'Penal / Sexta Falta': 0, '5v4 / 4v3': 0, '4v5 / 3v4': 0, 'No Especificado': 0 };
    const modificadoresRemate = { '2do Palo': 0, 'Mano a Mano': 0, 'Punteo': 0, 'Arq. Adelantado': 0, 'De Espaldas': 0, 'Bajo Presión': 0 };

    evFiltrados.forEach((ev, i) => {
      const p = ev.equipo === 'Propio';
      const xNorm = ev.zona_x_norm !== undefined ? ev.zona_x_norm : ev.zona_x;
      const yNorm = ev.zona_y_norm !== undefined ? ev.zona_y_norm : ev.zona_y;

      if (p) {
        stats.propio.totalAcciones++;
        if (xNorm > 50) stats.propio.accionesCampoRival++; 
      } else {
        stats.rival.totalAcciones++;
      }

      if (p && ev.accion === 'Tiro Libre') { stats.propio.tirosLibres++; }
      else if (!p && ev.accion === 'Pérdida') { stats.rival.perdidas++; }

      if (ev.accion === 'Remate - Gol' || ev.accion === 'Gol') { 
        if (p) {
          stats.propio.goles++; stats.propio.remates++;
          if (ev.id_asistencia) stats.propio.asistencias++;
          let origenRaw = ev.origen_gol || 'No Especificado';
          let origen = origenRaw.split('|')[0].trim(); 
          const origenClean = origen.toLowerCase().replace(/\s/g, '');
          if (origenClean === '5v4' || origenClean === '4v3' || origenClean === '5v4/4v3') origen = '5v4 / 4v3';
          else if (origenClean === '4v5' || origenClean === '3v4' || origenClean === '4v5/3v4') origen = '4v5 / 3v4';
          origenGoles[origen] = (origenGoles[origen] || 0) + 1;
        } else {
          stats.rival.goles++; stats.rival.remates++;
          let origenRaw = ev.origen_gol || 'No Especificado';
          let origen = origenRaw.split('|')[0].trim();
          const origenClean = origen.toLowerCase().replace(/\s/g, '');
          if (origenClean === '5v4' || origenClean === '4v3' || origenClean === '5v4/4v3') origen = '5v4 / 4v3';
          else if (origenClean === '4v5' || origenClean === '3v4' || origenClean === '4v5/3v4') origen = '4v5 / 3v4';
          origenGolesRival[origen] = (origenGolesRival[origen] || 0) + 1;
        }
      }
      else if (ev.accion === 'Remate - Atajado') { p ? stats.propio.atajados++ : stats.rival.atajados++; p ? stats.propio.remates++ : stats.rival.remates++; }
      else if (ev.accion === 'Remate - Desviado') { p ? stats.propio.desviados++ : stats.rival.desviados++; p ? stats.propio.remates++ : stats.rival.remates++; }
      else if (ev.accion === 'Remate - Rebatido') { p ? stats.propio.rebatidos++ : stats.rival.rebatidos++; p ? stats.propio.remates++ : stats.rival.remates++; }
      
      if (p && (ev.accion?.includes('Remate') || ev.accion === 'Gol')) {
        if (yNorm > 35 && yNorm < 65) perfilRemate.centro++; else perfilRemate.banda++;
        const dx = (100 - xNorm) * 0.4; const dy = Math.abs(50 - yNorm) * 0.2; const dist = Math.sqrt(dx*dx + dy*dy);
        if (dist < 8) perfilRemate.cerca++; else perfilRemate.lejos++;
        if (ev.origen_gol) {
           const parts = ev.origen_gol.split('|').map(s => s.trim());
           parts.slice(1).forEach(mod => { if (modificadoresRemate[mod] !== undefined) modificadoresRemate[mod]++; });
        }
      }
      else if (p && (ev.accion === 'Pase Incompleto' || ev.accion?.toLowerCase().includes('pase incompleto'))) {
        stats.propio.pasesIncompletos++;
        if (xNorm != null) {
          if (xNorm < 25) stats.propio.zonasPasesInc.z1++; else if (xNorm < 50) stats.propio.zonasPasesInc.z2++; else if (xNorm < 75) stats.propio.zonasPasesInc.z3++; else stats.propio.zonasPasesInc.z4++;
        }
      }
      else if (p && (ev.accion === 'Ocasión Fallada (Pase)' || ev.accion === 'Ocasión Fallada' || ev.accion === 'Pase Clave Fallado' || ev.accion?.toLowerCase().includes('ocasión fallada'))) {
        stats.propio.ocasionesFalladas++;
      }
      else if (p && ev.accion === 'Pérdida') { 
        stats.propio.perdidas++; 
        if (xNorm != null) {
          if (xNorm < 25) stats.propio.zonasPerdidas.z1++; else if (xNorm < 50) stats.propio.zonasPerdidas.z2++; else if (xNorm < 75) stats.propio.zonasPerdidas.z3++; else stats.propio.zonasPerdidas.z4++;
        }
        for(let j=1; j<=3 && i+j < evFiltrados.length; j++) {
            if (evFiltrados[i+j].equipo === 'Rival' && evFiltrados[i+j].accion?.includes('Remate')) {
                stats.propio.perdidasPeligrosas++; break;
            }
        }
      }
      else if (p && ev.accion === 'Recuperación') { 
        stats.propio.rec++; 
        if (xNorm > 66) stats.propio.recAltas++; else if (xNorm > 33) stats.propio.recMedias++; else stats.propio.recBajas++;
      }
      else if (ev.accion === 'Falta cometida' || ev.accion === 'Falta cometida (Ventaja)' || ev.accion === 'Penal en contra') { p ? stats.propio.faltas++ : stats.rival.faltas++; }
      else if (ev.accion === 'Falta recibida' || ev.accion === 'Penal a favor') { p ? stats.rival.faltas++ : stats.propio.faltas++; }
      else if (ev.accion === 'Tarjeta Amarilla' || ev.accion?.toLowerCase().includes('amarilla')) { p ? stats.propio.amarillas++ : stats.rival.amarillas++; }
      else if (ev.accion === 'Tarjeta Roja' || ev.accion?.toLowerCase().includes('roja')) { p ? stats.propio.rojas++ : stats.rival.rojas++; }

      if (ev.accion === 'Córner') {
        if (p) {
          abp.corners.favor++;
        } else { abp.corners.contra++; }
      }
      if (ev.accion === 'Lateral') {
        if (p) {
          abp.laterales.favor++;
          if (xNorm < 25) abp.zonasLatFavor.z1++; else if (xNorm < 50) abp.zonasLatFavor.z2++; else if (xNorm < 75) abp.zonasLatFavor.z3++; else abp.zonasLatFavor.z4++;
        } else { abp.laterales.contra++; }
      }
    });

    const statsJugadores = {};
    jugadores.forEach(j => {
      const { xgChain, xgBuildup } = calcularCadenasValor(datosProcesados.posesiones, j.id);
      statsJugadores[j.id] = { 
        id: j.id, foto_url: j.foto_url || j.foto, nombre: j.apellido || j.nombre, dorsal: j.dorsal, posicion: j.posicion, eventos: [], 
        remates: 0, goles: 0, asistencias: 0, perdidas: 0, rec: 0, faltas: 0, duelosDefGan: 0, duelosDefTot: 0, duelosOfeGan: 0, duelosOfeTot: 0,
        duelosOfeIndGan: 0, duelosOfeIndTot: 0, duelosDefIndGan: 0, duelosDefIndTot: 0,
        pasesIncompletos: 0, ocasionesFalladas: 0, pasesClave: 0, xgChain, xgBuildup, golesRecibidos: 0, atajadas: 0, amarillas: 0, rojas: 0
      };
    });

    const arquerosPropios = jugadores.filter(j => j.posicion?.toLowerCase().includes('arquero')).map(j => j.id);

    evFiltrados.forEach(ev => {
      if (ev.equipo === 'Propio' && ev.id_jugador && statsJugadores[ev.id_jugador]) {
        statsJugadores[ev.id_jugador].eventos.push(ev);
        if (ev.accion === 'Remate - Gol' || ev.accion === 'Gol') statsJugadores[ev.id_jugador].goles++;
        if (ev.accion?.includes('Remate')) statsJugadores[ev.id_jugador].remates++;
        if (ev.accion === 'Pérdida') statsJugadores[ev.id_jugador].perdidas++;
        if (ev.accion === 'Recuperación') statsJugadores[ev.id_jugador].rec++;
        if (ev.accion === 'Pase Incompleto' || ev.accion?.toLowerCase().includes('pase incompleto')) statsJugadores[ev.id_jugador].pasesIncompletos++;
        if (ev.accion === 'Ocasión Fallada (Pase)' || ev.accion === 'Ocasión Fallada' || ev.accion === 'Pase Clave Fallado' || ev.accion?.toLowerCase().includes('ocasión fallada')) statsJugadores[ev.id_jugador].ocasionesFalladas++;
        if (ev.accion === 'Pase Clave' || ev.accion?.toLowerCase().includes('pase clave')) statsJugadores[ev.id_jugador].pasesClave++;
        if (ev.accion === 'Falta cometida' || ev.accion === 'Falta cometida (Ventaja)' || ev.accion === 'Penal en contra') statsJugadores[ev.id_jugador].faltas++;
        if (ev.accion === 'Tarjeta Amarilla' || ev.accion?.toLowerCase().includes('amarilla')) statsJugadores[ev.id_jugador].amarillas++;
        if (ev.accion === 'Tarjeta Roja' || ev.accion?.toLowerCase().includes('roja')) statsJugadores[ev.id_jugador].rojas++;
        if (ev.accion === 'Duelo DEF Ganado') { statsJugadores[ev.id_jugador].duelosDefGan++; statsJugadores[ev.id_jugador].duelosDefTot++; }
        if (ev.accion === 'Duelo DEF Perdido') { statsJugadores[ev.id_jugador].duelosDefTot++; }
        if (ev.accion === 'Duelo OFE Ganado') { statsJugadores[ev.id_jugador].duelosOfeGan++; statsJugadores[ev.id_jugador].duelosOfeTot++; }
        if (ev.accion === 'Duelo OFE Perdido') { statsJugadores[ev.id_jugador].duelosOfeTot++; }
        if (ev.accion === 'Duelo OFE Indirecto Ganado') { statsJugadores[ev.id_jugador].duelosOfeIndGan++; statsJugadores[ev.id_jugador].duelosOfeIndTot++; }
        if (ev.accion === 'Duelo OFE Indirecto Perdido') { statsJugadores[ev.id_jugador].duelosOfeIndTot++; }
        if (ev.accion === 'Duelo DEF Indirecto Ganado') { statsJugadores[ev.id_jugador].duelosDefIndGan++; statsJugadores[ev.id_jugador].duelosDefIndTot++; }
        if (ev.accion === 'Duelo DEF Indirecto Perdido') { statsJugadores[ev.id_jugador].duelosDefIndTot++; }
        if (ev.accion === 'Gol Recibido') statsJugadores[ev.id_jugador].golesRecibidos++;
        if (ev.accion === 'Atajada' || ev.accion?.toLowerCase().includes('atajada')) statsJugadores[ev.id_jugador].atajadas++;
      }
      if (ev.equipo === 'Rival') {
        let arqEnCancha = null;
        if (ev.quinteto_activo) {
          try {
            const qa = typeof ev.quinteto_activo === 'string' ? JSON.parse(ev.quinteto_activo) : ev.quinteto_activo;
            if (Array.isArray(qa)) arqEnCancha = arquerosPropios.find(arqId => qa.some(id => String(id) === String(arqId)));
          } catch { /* quinteto mal guardado: se sigue sin saber quién atajaba */ }
        }
        if (!arqEnCancha && arquerosPropios.length === 1) arqEnCancha = arquerosPropios[0];

        if (arqEnCancha && statsJugadores[arqEnCancha]) {
          if (ev.accion === 'Remate - Gol' || ev.accion === 'Gol') statsJugadores[arqEnCancha].golesRecibidos++;
          if (ev.accion === 'Remate - Atajado') statsJugadores[arqEnCancha].atajadas++;
        } else if (!arqEnCancha) {
          const arqConMasMin = arquerosPropios.reduce((mejor, arqId) => {
            const minsActual = datosProcesados?.minutosJugados?.[arqId] || 0;
            const minsMejor = datosProcesados?.minutosJugados?.[mejor] || 0;
            return minsActual > minsMejor ? arqId : mejor;
          }, arquerosPropios[0]);
          if (arqConMasMin && statsJugadores[arqConMasMin]) {
            if (ev.accion === 'Remate - Gol' || ev.accion === 'Gol') statsJugadores[arqConMasMin].golesRecibidos++;
            if (ev.accion === 'Remate - Atajado') statsJugadores[arqConMasMin].atajadas++;
          }
        }
      }
      if (ev.equipo === 'Propio' && ev.id_asistencia && statsJugadores[ev.id_asistencia]) {
        if (ev.accion === 'Remate - Gol' || ev.accion === 'Gol') statsJugadores[ev.id_asistencia].asistencias++;
      }
    });

    const ratings = prepararRatingsPartido(evFiltrados, { plusMinus: datosProcesados.plusMinusJugador });
    const ranking = Object.values(statsJugadores)
      .filter(j => j.eventos.length > 0 || j.xgChain > 0 || (datosProcesados.plusMinusJugador && datosProcesados.plusMinusJugador[j.id]))
      .map(j => {
        const pm = datosProcesados.plusMinusJugador ? (datosProcesados.plusMinusJugador[j.id] || 0) : 0;
        // Los minutos ya no tienen piso artificial de 1'. Si el reloj no aportó
        // nada, caemos al equivalente derivado de la participación en cancha.
        const minsReloj = datosProcesados.minutosJugados ? (datosProcesados.minutosJugados[j.id] || 0) : 0;
        const partJ = datosProcesados.participacion ? datosProcesados.participacion[String(j.id)] : null;
        const mins = minsReloj > 0 ? minsReloj : (partJ?.minutosEquivalentes || 0);
        // Misma cuenta que en el resto de la app (analytics/ratingPartido).
        const { rating: ratingFinal, participacion: partRating } = ratings.detalle(j);
        
        let rol = 'MIXTO';
        const esArqueroFijo = j.posicion && j.posicion.toLowerCase().includes('arquero');
        if (esArqueroFijo) { rol = 'ARQUERO'; } 
        else {
            const ratioFinalizacion = j.remates / (j.xgBuildup || 1);
            const ratioDefensivo = j.rec / (j.remates || 1);
            if (ratioFinalizacion >= 2.5 && j.remates >= 2) rol = 'FINALIZADOR';
            else if (j.xgBuildup >= 0.4 && ratioFinalizacion < 1.5) rol = 'GENERADOR';
            else if (j.rec >= 3 && ratioDefensivo > 2) rol = 'MURO DEFENSIVO';
            else rol = 'MIXTO';
        }
        return { ...j, plusMinus: pm, minutos: mins, impacto: ratingFinal, participacion: partRating, rol } 
      }).sort((a, b) => {
        const valA = a.impacto === '-' ? 0 : a.impacto; const valB = b.impacto === '-' ? 0 : b.impacto;
        // A igual nota, primero el que más goles y asistencias tuvo (como elegirMVP).
        return valB - valA || ((b.goles + b.asistencias) - (a.goles + a.asistencias)) || (b.goles - a.goles);
      });

    const posesionesTotales = datosProcesados.posesiones.length;
    const posesionesConRemate = datosProcesados.posesiones.filter(p => p.eventos.some(e => e.accion?.includes('Remate'))).length;
    const posesionesGol = datosProcesados.posesiones.filter(p => p.eventos.some(e => e.accion === 'Gol' || e.accion === 'Remate - Gol')).length;
    const shotRate = posesionesTotales > 0 ? ((posesionesConRemate / posesionesTotales) * 100).toFixed(0) : 0;
    const goalRate = posesionesTotales > 0 ? ((posesionesGol / posesionesTotales) * 100).toFixed(1) : 0;
    const lossDanger = posesionesTotales > 0 ? ((stats.propio.perdidasPeligrosas / posesionesTotales) * 100).toFixed(1) : 0;
    const xgPorRemate = stats.propio.remates > 0 ? (datosProcesados.xgPropio / stats.propio.remates).toFixed(2) : 0;
    const golesVsXg = (stats.propio.goles - datosProcesados.xgPropio).toFixed(2);
    const rematesPorPosesion = posesionesTotales > 0 ? (stats.propio.remates / posesionesTotales).toFixed(2) : 0;
    const eficaciaTiro = stats.propio.remates > 0 ? ((stats.propio.goles / stats.propio.remates) * 100).toFixed(0) : 0;
    const territoryPct = stats.propio.totalAcciones > 0 ? ((stats.propio.accionesCampoRival / stats.propio.totalAcciones) * 100).toFixed(0) : 50;
    const totalDuelosPartido = (datosProcesados.duelos.defensivos.total + datosProcesados.duelos.ofensivos.total);
    const chaosIndex = posesionesTotales > 0 ? ((stats.propio.perdidas + stats.rival.perdidas + totalDuelosPartido + datosProcesados.transiciones.length) / posesionesTotales).toFixed(1) : 0;
    const xgDiff = (datosProcesados.xgPropio + datosProcesados.xgRival) > 0 ? (datosProcesados.xgPropio / (datosProcesados.xgPropio + datosProcesados.xgRival)) * 100 : 50;
    const duelosPct = totalDuelosPartido > 0 ? ((datosProcesados.duelos.defensivos.ganados + datosProcesados.duelos.ofensivos.ganados) / totalDuelosPartido) * 100 : 50;
    const matchControl = ((xgDiff * 0.4) + (territoryPct * 0.3) + (duelosPct * 0.3)).toFixed(0);

    const dataOrigenGol = Object.entries(origenGoles).filter(([, valor]) => valor > 0).map(([nombre, valor]) => ({ name: nombre, value: valor }));
    const dataOrigenGolRival = Object.entries(origenGolesRival).filter(([, valor]) => valor > 0).map(([nombre, valor]) => ({ name: nombre, value: valor }));

    return { 
      evFiltrados, stats, abp: { ...abp,
        // Misma regla que el mapa de ABP (analizarABP): remate propio en los 10 s siguientes.
        corners: { ...abp.corners, rematesGenerados: datosProcesados.abpZonas?.totales.favor.corner?.remates || 0 },
        laterales: { ...abp.laterales, rematesGenerados: datosProcesados.abpZonas?.totales.favor.lateral?.remates || 0 } },
      ranking, eficaciaTiro, shotRate, goalRate, lossDanger, chaosIndex, matchControl, territoryPct,
      xgPorRemate, golesVsXg, rematesPorPosesion, perfilRemate, modificadoresRemate, dataOrigenGol, dataOrigenGolRival,
      xgPropio: datosProcesados.xgPropio, xgRival: datosProcesados.xgRival, marcadorReal,
      insights: datosProcesados.insights, posesiones: datosProcesados.posesiones, transiciones: datosProcesados.transiciones,
      duelos: datosProcesados.duelos, quintetos: datosProcesados.quintetos, plusMinusJugador: datosProcesados.plusMinusJugador, abpMicroZonas: datosProcesados.abpMicroZonas, abpZonas: datosProcesados.abpZonas
    };
  }, [eventosPartido, filtroPeriodo, filtroEstadoPartido, filtroAsimetria, jugadores]);

  const eventosTimeline = useMemo(() => {
    if (!analitica) return [];
    let evs = [...analitica.evFiltrados];
    if (filtroVideoAcciones.length > 0) {
      evs = evs.filter(ev => filtroVideoAcciones.some(filtro => ev.accion?.includes(filtro)));
    }
    evs.sort((a, b) => {
      if (a.periodo === 'PT' && b.periodo === 'ST') return -1;
      if (a.periodo === 'ST' && b.periodo === 'PT') return 1;
      return ((a.minuto * 60) + (a.segundos || 0)) - ((b.minuto * 60) + (b.segundos || 0));
    });
    return evs;
  }, [analitica, filtroVideoAcciones]);

  const reporteWellness = useMemo(() => {
    if (!partidoSeleccionado) return null;
    const idsJugadoresPartido = new Set(eventosPartido.map(ev => ev.id_jugador).filter(Boolean));
    const jugadoresCategoria = new Set(jugadores.filter(j => j.categoria === partidoSeleccionado.categoria || idsJugadoresPartido.has(j.id)).map(j => j.id));
    const wellnessFiltradoCat = wellness.filter(w => jugadoresCategoria.has(w.jugador_id));
    
    const parseDateLocal = (str) => {
      if (!str) return null;
      try {
        const clean = String(str).trim().split('T')[0];
        let parts = clean.split('-');
        if (parts.length < 3) parts = clean.split('/');
        if (parts.length < 3) return null;
        if (parts[0].length === 4) return new Date(parseInt(parts[0]), parseInt(parts[1]) - 1, parseInt(parts[2]));
        if (parts[2].length === 4) return new Date(parseInt(parts[2]), parseInt(parts[1]) - 1, parseInt(parts[0]));
        return null;
      } catch { return null; }
    };

    const fp = parseDateLocal(partidoSeleccionado.fecha);
    if (!fp) return { pre: {rpe:0, fatiga:0, sueno:0, registros:0}, post: {rpe:0, fatiga:0, sueno:0, registros:0}, debug: {} };
    
    const day = fp.getDay();
    const diffToMonday = day === 0 ? -6 : 1 - day;
    const inicioSemana = new Date(fp.getFullYear(), fp.getMonth(), fp.getDate() + diffToMonday);
    const finPost = new Date(fp.getFullYear(), fp.getMonth(), fp.getDate() + 2);

    const formatStr = (d) => `${String(d.getDate()).padStart(2, '0')}/${String(d.getMonth()+1).padStart(2, '0')}`;

    const prePartido = wellnessFiltradoCat.filter(w => {
      const fw = parseDateLocal(w.fecha);
      if (!fw) return false;
      return fw.getTime() >= inicioSemana.getTime() && fw.getTime() <= fp.getTime();
    });

    const postPartido = wellnessFiltradoCat.filter(w => {
      const fw = parseDateLocal(w.fecha);
      if (!fw) return false;
      return fw.getTime() > fp.getTime() && fw.getTime() <= finPost.getTime();
    });

    const calcAvg = (arr) => {
      if (!arr.length) return { rpe: 0, fatiga: 0, sueno: 0, registros: 0 };
      const rpe = arr.reduce((acc, curr) => acc + (Number(curr.rpe) || 0), 0) / arr.length;
      const fatiga = arr.reduce((acc, curr) => acc + (Number(curr.fatiga) || 0), 0) / arr.length;
      const sueno = arr.reduce((acc, curr) => acc + (Number(curr.sueno) || Number(curr.calidad_sueno) || 0), 0) / arr.length;
      return { rpe: rpe.toFixed(1), fatiga: fatiga.toFixed(1), sueno: sueno.toFixed(1), registros: arr.length };
    };

    return { pre: calcAvg(prePartido), post: calcAvg(postPartido), debug: { inicio: formatStr(inicioSemana), partido: formatStr(fp), post: formatStr(finPost) } };
  }, [partidoSeleccionado, wellness, jugadores, eventosPartido]);

  /* Subdivisiones exactas de duelos en el mapa (directos + indirectos).
     Las claves con prefijo DUELO_ se resuelven por lista, el resto por 'includes'. */
  const ACCIONES_DUELO_MAPA = {
    DUELO_OFE_GAN: ['Duelo OFE Ganado', 'Duelo OFE Indirecto Ganado'],
    DUELO_OFE_PER: ['Duelo OFE Perdido', 'Duelo OFE Indirecto Perdido'],
    DUELO_DEF_GAN: ['Duelo DEF Ganado', 'Duelo DEF Indirecto Ganado'],
    DUELO_DEF_PER: ['Duelo DEF Perdido', 'Duelo DEF Indirecto Perdido'],
  };

  const coincideAccionMapa = (accion, filtro) => {
    if (!accion) return false;
    const lista = ACCIONES_DUELO_MAPA[filtro];
    if (lista) return lista.includes(accion);
    return accion.includes(filtro);
  };

  const rematesDetalle = useMemo(() => {
    if (!analitica) return [];
    return analitica.evFiltrados.filter(ev => ev.accion?.includes('Remate') || ev.accion === 'Gol').map(ev => {
        const j = jugadores.find(jug => jug.id == ev.id_jugador);
        const nombre = j ? (j.apellido || j.nombre) : 'Desconocido';
        /* El mismo modelo que da el xG total del partido (analytics/xg): antes
           acá había una copia vieja, sin calibración ni modificadores, y la
           suma de los remates no daba el total. */
        const dist = distanciaAlArco(ev);
        return { ...ev, jugadorNombre: nombre, distanciaMetros: dist == null ? '—' : dist.toFixed(1), xgCalculado: calcularXGEvento(ev).toFixed(2) };
      }).sort((a,b) => a.minuto - b.minuto);
  }, [analitica, jugadores]);

  // La tabla de remates va por tiempo: rematesDetalle está ordenado solo por
  // minuto (lo necesita así la curva de xG del reporte) y mezclaba el minuto
  // 3 del ST con el 15 del PT.
  const rematesPorTiempo = useMemo(() => ['PT', 'ST']
    .map((p) => ({ p, lista: rematesDetalle.filter((r) => (r.periodo === 'ST' ? 'ST' : 'PT') === p) }))
    .filter((g) => g.lista.length > 0), [rematesDetalle]);

  const evMapa = analitica?.evFiltrados.filter(ev => {
    const pasaAccion = filtroAccionMapa === 'Todas' ? true : coincideAccionMapa(ev.accion, filtroAccionMapa);
    const pasaEquipo = filtroEquipoMapa === 'Ambos' ? true : ev.equipo === filtroEquipoMapa;
    return pasaAccion && pasaEquipo;
  }) || [];

  const transicionesMapa = analitica?.transiciones.filter(t => {
    const pasaEquipo = filtroEquipoMapa === 'Ambos' ? true : t.recuperacion?.equipo === filtroEquipoMapa;
    return pasaEquipo && t.remate; 
  }) || [];

  useEffect(() => {
    if (tipoMapa !== 'calor' || !heatmapRef.current) return;
    const canvas = heatmapRef.current;
    const ctx = canvas.getContext('2d');
    ctx.clearRect(0, 0, canvas.width, canvas.height);
    if (!evMapa.length) return;
    
    const dataPoints = evMapa.filter(ev => (ev.zona_x_norm !== undefined ? ev.zona_x_norm : ev.zona_x) != null).map(ev => {
        const x = ev.zona_x_norm !== undefined ? ev.zona_x_norm : ev.zona_x;
        const y = ev.zona_y_norm !== undefined ? ev.zona_y_norm : ev.zona_y;
        return [ (x / 100) * canvas.width, (y / 100) * canvas.height, 1 ];
      });
      
    const heat = simpleheat(canvas);
    heat.data(dataPoints);
    heat.radius(45, 30); 
    heat.gradient({ 0.2: 'blue', 0.4: 'cyan', 0.6: 'lime', 0.8: 'yellow', 1.0: 'red' });
    heat.max(4); 
    heat.draw();
  }, [evMapa, tipoMapa]);

  const datosParaReporte = useMemo(() => {
    if (!partidoSeleccionado || !analitica) return null;
    let accLocal = 0; let accVisita = 0;
    const xgFlow = [{ minuto: 0, xgLocal: 0, xgVisitante: 0 }];
    rematesDetalle.forEach(r => {
      if(r.equipo === 'Propio') accLocal += Number(r.xgCalculado); else accVisita += Number(r.xgCalculado);
      xgFlow.push({ minuto: r.minuto, xgLocal: Number(accLocal.toFixed(2)), xgVisitante: Number(accVisita.toFixed(2)) });
    });
    xgFlow.push({ minuto: 40, xgLocal: Number(accLocal.toFixed(2)), xgVisitante: Number(accVisita.toFixed(2)) });

    let golesLocalPT = 0; let golesVisitaPT = 0;
    eventosPartido.forEach(ev => {
      if (ev.periodo === 'PT' && (ev.accion === 'Gol' || ev.accion === 'Remate - Gol')) {
        if (ev.equipo === 'Propio') golesLocalPT++; else golesVisitaPT++;
      }
    });

    const mapaRecuperacionesPerdidas = analitica.evFiltrados.filter(ev => ev.equipo === 'Propio' && (ev.accion === 'Recuperación' || ev.accion === 'Pérdida')).map(ev => ({
        x: ev.zona_x_norm !== undefined ? ev.zona_x_norm : ev.zona_x,
        y: ev.zona_y_norm !== undefined ? ev.zona_y_norm : ev.zona_y,
        tipo: ev.accion
      }));

    return {
      equipos: {
        local: { nombre: partidoSeleccionado.nombre_propio || miClubGlobal, escudo: partidoSeleccionado.escudo_propio || miEscudoGlobal },
        visitante: { nombre: partidoSeleccionado.rival || 'RIVAL', escudo: partidoSeleccionado.escudo_rival }
      },
      resultado: { final: `${analitica.stats.propio.goles} - ${analitica.stats.rival.goles}`, primerTiempo: `${golesLocalPT} - ${golesVisitaPT}` },
      info: { fecha: partidoSeleccionado.fecha || '-', torneo: partidoSeleccionado.competicion || 'Amistoso', estadio: '-', categoria: partidoSeleccionado.categoria || '-' },
      stats: {
        local: { 
          xg: analitica.xgPropio, remates: analitica.stats.propio.remates, rematesAlArco: analitica.stats.propio.goles + analitica.stats.propio.atajados, 
          recuperaciones: analitica.stats.propio.rec, perdidas: analitica.stats.propio.perdidas, faltas: analitica.stats.propio.faltas,
          matchControl: analitica.matchControl, chaosIndex: analitica.chaosIndex, duelosGanados: analitica.duelos.defensivos.ganados + analitica.duelos.ofensivos.ganados, duelosTotales: analitica.duelos.defensivos.total + analitica.duelos.ofensivos.total
        },
        visitante: { 
          xg: analitica.xgRival, remates: analitica.stats.rival.remates, rematesAlArco: analitica.stats.rival.goles + analitica.stats.rival.atajados, 
          recuperaciones: 0, perdidas: 0, faltas: analitica.stats.rival.faltas 
        },
        topJugadores: analitica.ranking.filter(j => j.impacto !== '-').slice(0, 5).map(j => ({ nombre: (j.apellido || j.nombre || 'S/N').toUpperCase(), rating: Number(j.impacto) })),
        topJugadoresExt: analitica.ranking.map(j => ({ nombre: (j.apellido || j.nombre || 'S/N').toUpperCase(), dorsal: j.dorsal || '', rol: j.rol || '', goles: j.goles || 0, remates: j.remates || 0, rec: j.rec || 0, plusMinus: j.plusMinus ?? 0, impacto: Number(j.impacto) || 0 }))
      },
      tiros: rematesDetalle.map(r => ({ x: r.zona_x_norm !== undefined ? r.zona_x_norm : r.zona_x, y: r.zona_y_norm !== undefined ? r.zona_y_norm : r.zona_y, equipo: r.equipo === 'Propio' ? 'local' : 'visitante', esGol: r.accion === 'Remate - Gol' || r.accion === 'Gol', xg: Number(r.xgCalculado) })),
      xgFlow, recYPer: mapaRecuperacionesPerdidas,
      golesOrigen: { 
        local: analitica.dataOrigenGol?.length > 0 ? analitica.dataOrigenGol : [{name: 'Sin Goles', value: 1}],
        rival: analitica.dataOrigenGolRival?.length > 0 ? analitica.dataOrigenGolRival : [{name: 'Sin Goles', value: 1}]
      }
    };
  }, [partidoSeleccionado, analitica, rematesDetalle, eventosPartido, miClubGlobal, miEscudoGlobal]);


  /* Lo que consume la placa nueva. Se arma aparte de `datosParaReporte`
     —que sigue alimentando la vista express— porque la placa muestra otras
     cosas: acá NO van recuperaciones/pérdidas/duelos del rival, que la toma
     de datos no registra y que la placa vieja publicaba como ceros. */
  const datosPlaca = useMemo(() => {
    if (!partidoSeleccionado || !analitica) return null;
    const p = analitica.stats.propio, r = analitica.stats.rival;

    let golesPT = 0, golesRivalPT = 0;
    eventosPartido.forEach(ev => {
      if (ev.periodo === 'PT' && (ev.accion === 'Gol' || ev.accion === 'Remate - Gol')) {
        if (ev.equipo === 'Propio') golesPT++; else golesRivalPT++;
      }
    });

    const dGan = analitica.duelos.defensivos.ganados + analitica.duelos.ofensivos.ganados;
    const dTot = analitica.duelos.defensivos.total + analitica.duelos.ofensivos.total;

    const mejor = elegirMVP(
      analitica.ranking.filter(j => j.impacto !== '-').map(j => ({ ...j, rating: j.impacto })),
      { golesFavor: p.goles, golesContra: r.goles }
    );

    /* Los goles salen en el orden en que se dieron: primero el período y
       después el minuto. Antes salían en el orden en que el Map iba viendo a
       cada jugador, así que un 9' del segundo tiempo aparecía después de un
       12' del primero y la lista parecía mal cargada. El período se imprime
       porque sin él ese orden no se entiende. `ordenarGolesDelPartido` es la
       misma función que usa Origen de los Goles para reconstruir la
       cronología. */
    const marcadores = new Map();
    ordenarGolesDelPartido(
      eventosPartido.filter(ev =>
        ev.equipo === 'Propio' && (ev.accion === 'Gol' || ev.accion === 'Remate - Gol'))
    ).forEach(ev => {
      const j = jugadores.find(x => String(x.id) === String(ev.id_jugador));
      const nom = (j?.apellido || j?.nombre || 'S/D').toUpperCase();
      if (!marcadores.has(nom)) marcadores.set(nom, []);
      marcadores.get(nom).push(
        ev.minuto != null ? `${ev.minuto}' ${ev.periodo || ''}`.trim() : ''
      );
    });

    return {
      club: { nombre: miClubGlobal, escudo: partidoSeleccionado.escudo_propio || miEscudoGlobal },
      rival: { nombre: partidoSeleccionado.rival || 'RIVAL', escudo: partidoSeleccionado.escudo_rival },
      resultado: { propios: p.goles, rival: r.goles, primerTiempo: `${golesPT}-${golesRivalPT}` },
      info: {
        fecha: partidoSeleccionado.fecha || '',
        torneo: (partidoSeleccionado.competicion || 'AMISTOSO').toUpperCase(),
        /* El dato ya viene con la palabra adentro ("Fecha 26"), así que
           anteponerle otra daba "FECHA Fecha 26". */
        jornada: partidoSeleccionado.jornada || '',
        categoria: partidoSeleccionado.categoria || '',
      },
      comparado: {
        xgPropio: analitica.xgPropio, xgRival: analitica.xgRival,
        rematesPropio: p.remates, rematesRival: r.remates,
        alArcoPropio: p.goles + p.atajados, alArcoRival: r.goles + r.atajados,
        faltasPropio: p.faltas, faltasRival: r.faltas,
      },
      propio: {
        recuperaciones: p.rec, perdidas: p.perdidas,
        duelosPct: dTot > 0 ? Math.round((dGan / dTot) * 100) : 0,
      },
      figura: mejor ? {
        nombre: (mejor.apellido || mejor.nombre || 'S/D').toUpperCase(),
        foto: jugadores.find(x => String(x.id) === String(mejor.id))?.foto || null,
        dorsal: mejor.dorsal, rol: mejor.rol,
        rating: Number(mejor.impacto).toFixed(1),
        etiqueta: mejor.etiqueta,
        goles: mejor.goles || 0, remates: mejor.remates || 0,
        recuperaciones: mejor.rec || 0, plusMinus: mejor.plusMinus ?? 0,
      } : null,
      goles: [...marcadores.entries()].map(([nombre, mins]) => ({ nombre, minutos: mins.filter(Boolean).join(' · ') })),
    };
  }, [partidoSeleccionado, analitica, eventosPartido, jugadores, miClubGlobal, miEscudoGlobal]);

  // ---- GOLES Y TARJETAS PARA LA VISTA EXPRESS ----
  // En el orden del partido (evFiltrados ya viene PT antes que ST), cada una
  // con su icono: pelota para el gol, tarjeta amarilla o roja.
  const incidencias = useMemo(() => {
    if (!analitica) return { propio: [], rival: [] };
    const p = [];
    const r = [];
    // En orden: primer tiempo antes que el segundo y, dentro de cada uno, por minuto.
    const orden = (ev) => (ev.periodo === 'ST' ? 1000 : 0) + (Number(ev.minuto) || 0);
    [...analitica.evFiltrados].sort((x, y) => orden(x) - orden(y)).forEach(ev => {
      const accion = (ev.accion || '').toLowerCase();
      const tipo = (ev.accion === 'Gol' || ev.accion === 'Remate - Gol') ? 'gol'
        : accion.includes('roja') ? 'roja'
        : accion.includes('amarilla') ? 'amarilla'
        : null;
      if (!tipo) return;
      const nombreJugador = ev.equipo === 'Propio' ? getNombreJugador(ev.id_jugador) : 'RIVAL';
      const texto = `${nombreJugador.split(' - ')[1] || nombreJugador} ${ev.minuto}'`;
      (ev.equipo === 'Propio' ? p : r).push({ tipo, texto });
    });
    return { propio: p, rival: r };
  }, [analitica, getNombreJugador]);

  // ---- JUGADORES DESTACADOS PARA TARJETAS EXPRESS ----
  const topJugadoresExpress = useMemo(() => {
    if (!analitica) return { mvp: null, goleador: null, asistidor: null };
    const r = analitica.ranking;
    const mvp = elegirMVP(
      r.filter(j => j.impacto !== '-' && j.impacto > 0).map(j => ({ ...j, rating: j.impacto })),
      { golesFavor: analitica.stats.propio.goles, golesContra: analitica.stats.rival.goles }
    );
    const goleador = [...r].filter(j => j.goles > 0).sort((a,b) => b.goles - a.goles)[0];
    const asistidor = [...r].filter(j => j.asistencias > 0).sort((a,b) => b.asistencias - a.asistencias)[0];
    return { mvp, goleador, asistidor };
  }, [analitica]);


  // El anotador: con un partido abierto (y fuera del kiosco), las notas van a ese partido.
  const nombrePartido = partidoSeleccionado
    ? `vs ${partidoSeleccionado.rival || 'rival'}${partidoSeleccionado.fecha ? ` · ${String(partidoSeleccionado.fecha).slice(8, 10)}/${String(partidoSeleccionado.fecha).slice(5, 7)}` : ''}` : '';
  useVincularNotas(!isKiosco && partidoSeleccionado ? { tipo: 'partido', id: partidoSeleccionado.id, nombre: nombrePartido } : null);

  const vModerna = enPrueba ? {
    partidosGrid, partidosConDatos, soloAnalizados, setSoloAnalizados, categoriasUnicas, misCategorias,
    filtroCategoriaGrid, setFiltroCategoriaGrid, competicionesUnicas, filtroCompeticionGrid, setFiltroCompeticionGrid,
    cargarPartido, cerrarPartido, miClubGlobal, miEscudoGlobal,
    partido: partidoSeleccionado, analitica, vistaActiva, setVistaActiva, incidencias, IconoIncidencia, top: topJugadoresExpress,
    filtros: { periodo: filtroPeriodo, estado: filtroEstadoPartido, asimetria: filtroAsimetria },
    setFiltroPeriodo, setFiltroEstado: setFiltroEstadoPartido, setFiltroAsimetria,
    explicar, cambiarExplicar,
    abrirInforme: () => setMostrarInforme(true), abrirPlaca: () => setMostrarReporte(true),
    abrirFigura: () => setPlacaFigura(true), hayFigura: !!datosPlaca?.figura,
    exportarCSV: () => exportarEventosCSV(analitica?.evFiltrados || [], partidoSeleccionado?.rival),
    momentum: <GraficoMomentumPartido eventos={eventosPartido} />,
    modalFigura: (
      <ModalPlaca abierto={placaFigura} onCerrar={() => setPlacaFigura(false)} nombreArchivo={`figura-${datosPlaca?.figura?.nombre || 'partido'}`}>
        {(formato) => <PlacaFigura datos={datosPlaca} formato={formato} />}
      </ModalPlaca>
    ),
  } : null;

  if (!partidoSeleccionado && enPrueba) return <ResumenModerno v={vModerna} />;
  if (!partidoSeleccionado) {
    return (
      <div style={{ animation: 'fadeIn 0.3s' }}>
        <div style={{ display: 'flex', flexDirection: esMovil ? 'column' : 'row', justifyContent: 'space-between', alignItems: esMovil ? 'flex-start' : 'flex-end', marginBottom: '30px', flexWrap: 'wrap', gap: '15px' }}>
          <div>
            <div className="stat-label" style={{ fontSize: '1.2rem', color: 'var(--accent)' }}>MATCH CENTER</div>
            <div style={{ color: 'var(--text-dim)', fontSize: '0.9rem', marginTop: '5px' }}>Seleccioná un partido para acceder al reporte analítico.</div>
          </div>

          <div style={{ display: 'flex', gap: '15px', flexWrap: 'wrap', width: esMovil ? '100%' : 'auto' }}>
            <div style={{ flex: esMovil ? '1 1 100%' : 'auto' }}>
              <div className="stat-label" style={{ fontSize: '0.7rem', marginBottom: '5px' }}>MOSTRAR</div>
              <button 
                onClick={() => setSoloAnalizados(!soloAnalizados)}
                style={{ width: '100%', padding: '8px 12px', background: soloAnalizados ? 'rgba(0,255,136,0.1)' : 'var(--panel)', color: soloAnalizados ? 'var(--accent)' : 'var(--text)', border: `1px solid ${soloAnalizados ? 'var(--accent)' : 'var(--border)'}`, borderRadius: '4px', cursor: 'pointer', outline: 'none', transition: '0.2s' }}
              >
                {soloAnalizados ? <>SOLO ANALIZADOS <Icono nombre="listo" size="1.1em" /></> : 'TODOS LOS PARTIDOS'}
              </button>
            </div>

            <div style={{ flex: esMovil ? '1 1 45%' : 'auto' }}>
              <div className="stat-label" style={{ fontSize: '0.7rem', marginBottom: '5px' }}>FILTRAR CATEGORÍA</div>
              <select value={filtroCategoriaGrid} onChange={(e) => setFiltroCategoriaGrid(e.target.value)} style={{ width: '100%', padding: '8px', background: 'var(--panel)', color: 'var(--text)', border: '1px solid var(--border)', borderRadius: '4px', outline: 'none' }}>
                {!(misCategorias.length > 0) && (
                  <option value="Todas">TODAS</option>
                )}
                {categoriasUnicas.map(c => <option key={c} value={c}>{c}</option>)}
              </select>
            </div>
            <div style={{ flex: esMovil ? '1 1 45%' : 'auto' }}>
              <div className="stat-label" style={{ fontSize: '0.7rem', marginBottom: '5px' }}>FILTRAR COMPETICIÓN</div>
              <select value={filtroCompeticionGrid} onChange={(e) => setFiltroCompeticionGrid(e.target.value)} style={{ width: '100%', padding: '8px', background: 'var(--panel)', color: 'var(--text)', border: '1px solid var(--border)', borderRadius: '4px', outline: 'none' }}>
                <option value="Todas">TODAS</option>
                {competicionesUnicas.map(c => <option key={c} value={c}>{c}</option>)}
              </select>
            </div>
          </div>
        </div>

        <div style={{ display: 'grid', gridTemplateColumns: 'repeat(auto-fill, minmax(min(100%, 320px), 1fr))', gap: '20px' }}>
          {partidosGrid.map(p => (
            <div key={p.id} className="bento-card match-card" onClick={() => cargarPartido(p.id)} style={{ cursor: 'pointer', position: 'relative', overflow: 'hidden', transition: 'transform 0.2s, border-color 0.2s', padding: '20px' }}>
              <div style={{ display: 'flex', justifyContent: 'space-between', alignItems: 'center', marginBottom: '20px', borderBottom: '1px solid var(--border)', paddingBottom: '10px' }}>
                <span style={{ fontSize: '0.75rem', color: 'var(--text-dim)' }}>{p.fecha}</span>
                <span style={{ background: 'var(--panel)', color: 'var(--accent)', padding: '3px 8px', borderRadius: '4px', fontSize: '0.65rem', fontWeight: 800, textTransform: 'uppercase' }}>{p.categoria || 'S/C'} | {p.competicion || 'Amistoso'}</span>
              </div>
              <div style={{ display: 'flex', justifyContent: 'space-between', alignItems: 'center' }}>
                <div style={{ display: 'flex', flexDirection: 'column', alignItems: 'center', gap: '10px', width: '40%' }}>
                  {p.escudo_propio ? <img src={p.escudo_propio} alt="Local" style={{ height: '50px', objectFit: 'contain' }} /> : <div style={{ width: '50px', height: '50px', borderRadius: '50%', background: 'var(--panel)', border: '1px solid var(--accent)', display: 'flex', alignItems: 'center', justifyContent: 'center', color: 'var(--accent)', fontWeight: 800, fontSize: '1.2rem' }}>MI</div>}
                  <span style={{ fontSize: '0.8rem', fontWeight: 800, textAlign: 'center', lineHeight: 1.2 }}>
                    {p.nombre_propio || miClubGlobal}
                  </span>
                </div>
                <div style={{ fontSize: '1.5rem', fontWeight: 900, color: 'var(--text-dim)', fontStyle: 'italic', width: '20%', textAlign: 'center' }}>VS</div>
                <div style={{ display: 'flex', flexDirection: 'column', alignItems: 'center', gap: '10px', width: '40%' }}>
                  {p.escudo_rival ? <img src={p.escudo_rival} alt="Rival" style={{ height: '50px', objectFit: 'contain' }} /> : <div style={{ width: '50px', height: '50px', borderRadius: '50%', background: 'var(--panel)', border: '1px solid var(--border)', display: 'flex', alignItems: 'center', justifyContent: 'center', color: 'var(--text)', fontWeight: 800, fontSize: '1.2rem' }}>{p.rival?.substring(0, 2).toUpperCase() || 'R'}</div>}
                  <span style={{ fontSize: '0.8rem', fontWeight: 800, textAlign: 'center', lineHeight: 1.2 }}>{p.rival?.toUpperCase() || 'RIVAL DESCONOCIDO'}</span>
                </div>
              </div>
            </div>
          ))}
          {partidosGrid.length === 0 && <div style={{ gridColumn: '1 / -1', textAlign: 'center', padding: '40px', color: 'var(--text-dim)' }}>No hay partidos registrados con esos filtros.</div>}
        </div>
        <style>{`.match-card:hover { transform: translateY(-5px); border-color: var(--accent); }`}</style>
      </div>
    );
  }

const COLORS_ORIGEN = {
    'Ataque Posicional': '#3b82f6', 'Contraataque': '#f59e0b', 'Recuperación Alta': '#10b981', 'Error No Forzado': '#ef4444', 'Córner': '#a855f7', 'Lateral': '#06b6d4', 'Tiro Libre': '#f472b6', 'Penal / Sexta Falta': '#ffffff', '5v4 / 4v3': '#0a7fec', '4v5 / 3v4': '#b6df03', 'No Especificado': '#4b5563' 
  };

  const leyendaMapa = partidoSeleccionado && analitica ? (<>
            {tipoMapa === 'tiros' && (() => {
              const tiros = (evMapa || []).filter(ev => ev.accion?.includes('Remate') || ev.accion === 'Gol');
              const goles = tiros.filter(ev => ev.accion === 'Remate - Gol' || ev.accion === 'Gol').length;
              const xg = tiros.reduce((a, ev) => a + (calcularXGEvento(ev) || 0), 0);
              const punto = (bg, borde, redondo = true, tam = 12) => <span style={{ display: 'inline-block', width: tam, height: tam, background: bg, border: borde, borderRadius: redondo ? '50%' : '2px', verticalAlign: 'middle', marginRight: 5 }} />;
              return (
                <div className="rav-leyenda" style={{ display: 'flex', flexWrap: 'wrap', gap: '6px 16px', justifyContent: 'center', alignItems: 'center', marginBottom: '12px', fontSize: '0.75rem', color: 'var(--text-dim)' }}>
                  <b style={{ color: 'var(--text)' }}>{tiros.length} remates · {goles} {goles === 1 ? 'gol' : 'goles'} · xG {xg.toFixed(2)}</b>
                  <span>{punto('#00ff88', '2px solid #fff', false)}Gol</span>
                  <span>{punto('#3b82f6', '1px solid #000')}Atajado</span>
                  <span>{punto('#555', '1px solid #000')}Afuera o rebatido</span>
                  {filtroEquipoMapa === 'Ambos' && <span>{punto('transparent', '2px solid #ef4444')}Del rival</span>}
                  <span>{punto('#555', 'none', true, 7)}{punto('#555', 'none', true, 12)}{punto('#555', 'none', true, 18)}Más grande = más xG (más chance de gol)</span>
                  <span style={{ flexBasis: '100%', textAlign: 'center' }}>Cada marca es un remate, donde se pateó. Atacamos hacia la derecha. Pasá el mouse para ver quién y su xG.</span>
                </div>
              );
            })()}
            {tipoMapa === 'abp' && (
              <div className="rav-leyenda" style={{ display: 'flex', flexWrap: 'wrap', gap: '8px', justifyContent: 'center', alignItems: 'center', marginBottom: '12px' }}>
                {/* Con la interfaz moderna estos botones van en la barra de arriba del mapa (canchaModerna). */}
                {!enPrueba && [[[['favor', 'A FAVOR'], ['contra', 'EN CONTRA']], abpLado, setAbpLado], [[['todas', 'TODAS'], ['corner', 'CÓRNERS'], ['lateral', 'LATERALES'], ['libre', 'TIROS LIBRES']], abpTipo, setAbpTipo]].map(([ops, val, set], k) => (
                  <div key={k} style={{ display: 'flex', gap: '5px', background: 'var(--bg)', padding: '3px', borderRadius: '4px', border: '1px solid var(--border)' }}>
                    {ops.map(([id, t]) => <button key={id} onClick={() => set(id)} style={{ ...btnTab, background: val === id ? 'var(--hover)' : 'transparent', color: val === id ? (abpLado === 'contra' && k === 0 ? '#ef4444' : 'var(--accent)') : 'var(--text-dim)' }}>{t}</button>)}
                  </div>
                ))}
                <span style={{ flexBasis: '100%', textAlign: 'center', fontSize: '0.72rem', color: 'var(--text-dim)' }}>
                  En cada zona: remates / pelotas paradas {abpLado === 'favor' ? 'nuestras' : 'del rival'} (remate en los 10 s siguientes). Más color = más pelotas paradas. Atacamos hacia la derecha.
                </span>
              </div>
            )}
  </>) : null;
  // La cancha crece con la pantalla pero nunca más alta que la ventana (2:1): en monitores anchos no queda chica.
  const mapaCancha = partidoSeleccionado && analitica ? (
            <div style={{ display: 'flex', justifyContent: 'center', alignItems: 'center' }}>
              <div className="pitch-container" style={{ width: '100%', maxWidth: 'min(100%, 1200px, calc((100vh - 220px) * 2))', aspectRatio: '2/1', overflow: 'hidden', position: 'relative', background: 'var(--panel)', border: '2px solid var(--border)' }}>
                <PitchLinesOptimized />
                
                {tipoMapa === 'calor' && (
                  <canvas ref={heatmapRef} width={800} height={400} style={{ position: 'absolute', width: '100%', height: '100%', zIndex: 1, pointerEvents: 'none', opacity: 0.85 }} />
                )}

                {tipoMapa === 'puntos' && evMapa.map((ev, i) => {
                  const xNorm = ev.zona_x_norm !== undefined ? ev.zona_x_norm : ev.zona_x;
                  const yNorm = ev.zona_y_norm !== undefined ? ev.zona_y_norm : ev.zona_y;
                  if (xNorm == null || yNorm == null) return null;
                  
                  return (
                    <div 
                      key={ev.id || i} 
                      title={`${ev.accion} - ${getNombreJugador(ev.id_jugador)}`}
                      style={{ 
                        position: 'absolute', left: `${xNorm}%`, top: `${yNorm}%`, width: '12px', height: '12px', 
                        backgroundColor: getColorAccion(ev.accion), 
                        border: '1px solid #000', borderRadius: '50%', transform: 'translate(-50%, -50%)', opacity: 0.8, zIndex: 2,
                        boxShadow: '0 0 5px rgba(0,0,0,0.5)'
                      }} 
                    />
                  )
                })}

                {tipoMapa === 'tiros' && evMapa.filter(ev => ev.accion?.includes('Remate') || ev.accion === 'Gol').map((ev, i) => {
                  const xNorm = ev.zona_x_norm !== undefined ? ev.zona_x_norm : ev.zona_x;
                  const yNorm = ev.zona_y_norm !== undefined ? ev.zona_y_norm : ev.zona_y;
                  if (xNorm == null || yNorm == null) return null;
                  
                  const esGol = ev.accion === 'Remate - Gol' || ev.accion === 'Gol';
                  const esAtajado = ev.accion === 'Remate - Atajado';
                  
                  // El tamaño sigue al xG del remate (el mismo modelo que el total).
                  const xgTiro = calcularXGEvento(ev);
                  let size = 10;
                  if (xgTiro >= 0.4) size = 22;
                  else if (xgTiro >= 0.15) size = 16;
                  else if (xgTiro >= 0.06) size = 12;
                  
                  const esRival = ev.equipo !== 'Propio';
                  return (
                    <div 
                      key={ev.id || i} 
                      title={`${esRival ? 'Rival · ' : ''}${ev.accion.replace('Remate - ', '')}${esRival ? '' : ` · ${getNombreJugador(ev.id_jugador)}`} · xG ${xgTiro.toFixed(2)}`}
                      style={{ 
                        position: 'absolute', left: `${xNorm}%`, top: `${yNorm}%`, 
                        width: `${size}px`, height: `${size}px`, 
                        backgroundColor: esGol ? '#00ff88' : (esAtajado ? '#3b82f6' : '#555'), 
                        // Los del rival, con borde rojo: con "Ambos" se mezclan en la misma cancha.
                        border: esRival ? '2px solid #ef4444' : esGol ? '2px solid #fff' : '1px solid #000', 
                        borderRadius: esGol ? '2px' : '50%', 
                        transform: 'translate(-50%, -50%)', opacity: 0.9, zIndex: esGol ? 3 : 2,
                        boxShadow: esGol ? '0 0 10px #00ff88' : 'none'
                      }} 
                    />
                  )
                })}

                {tipoMapa === 'zonas' && (
                   <MallaTacticaInteractiva eventos={evMapa} maxCount={15} />
                )}

                {tipoMapa === 'transiciones' && (
                  <svg style={{ position: 'absolute', width: '100%', height: '100%', zIndex: 2, pointerEvents: 'none' }}>
                    <defs>
                      <marker id="arrowhead" markerWidth="10" markerHeight="7" refX="9" refY="3.5" orient="auto">
                        <polygon points="0 0, 10 3.5, 0 7" fill="var(--accent)" />
                      </marker>
                    </defs>
                    {transicionesMapa.map((t, i) => {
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

                {tipoMapa === 'abp' && analitica.abpZonas && (
                   <MallaABP zonas={analitica.abpZonas.zonas} lado={abpLado} tipo={abpTipo} />
                )}
              </div>
            </div>
  ) : null;
  const verSec = (k) => !enPrueba || seccionAv === k;
  // Qué muestra cada vista de la cancha (para el panel de al lado, en la interfaz moderna).
  const QUE_MUESTRA = {
    puntos: 'Cada punto es una acción, en el lugar donde pasó. Arriba elegís qué acción mirar.',
    calor: 'Dónde se juntaron las acciones: rojo = muchas, azul = pocas. Arriba elegís qué acción mirar.',
    zonas: 'La cancha en zonas, con cuántas acciones hubo en cada una. Arriba elegís qué acción mirar.',
    transiciones: 'Cada flecha va de una recuperación nuestra al remate que salió de esa jugada.',
  };
  const canchaModerna = partidoSeleccionado && analitica ? (
    <section className="m-card rav-cancha">
      <div className="mb-cab" style={{ flexWrap: 'wrap', gap: 10 }}>
        <span className="mb-rotulo"><Icono nombre="cancha" size={15} />Mapeo táctico</span>
        <div style={{ display: 'flex', gap: 8, flexWrap: 'wrap' }}>
          {tipoMapa !== 'abp' && (
            <div className="m-seg" role="group" aria-label="De qué equipo">
              {[['Ambos', 'Ambos'], ['Propio', 'Mi equipo'], ['Rival', 'Rival']].map(([k, t]) => <button key={k} type="button" aria-pressed={filtroEquipoMapa === k} onClick={() => setFiltroEquipoMapa(k)}>{t}</button>)}
            </div>
          )}
          <button type="button" className="m-btn m-btn-s" onClick={() => setVerCanchas(true)}><Icono nombre="pantallaCompleta" size={15} />Todas las canchas</button>
        </div>
      </div>
      <div style={{ display: 'flex', gap: 8, flexWrap: 'wrap', alignItems: 'center' }}>
        <div className="m-seg rav-tabs" role="group" aria-label="Qué mapa">
          {[['tiros', 'Tiros (xG)'], ['puntos', 'Puntos'], ['calor', 'Calor'], ['zonas', 'Zonas'], ['transiciones', 'Transiciones'], ['abp', 'Pelota parada']].map(([k, t]) => <button key={k} type="button" aria-pressed={tipoMapa === k} onClick={() => setTipoMapa(k)}>{t}</button>)}
        </div>
        {tipoMapa === 'abp' && <>
          <div className="m-seg" role="group" aria-label="De quién">
            {[['favor', 'A favor'], ['contra', 'En contra']].map(([k, t]) => <button key={k} type="button" aria-pressed={abpLado === k} onClick={() => setAbpLado(k)}>{t}</button>)}
          </div>
          <div className="m-seg" role="group" aria-label="Qué pelota parada">
            {[['todas', 'Todas'], ['corner', 'Córners'], ['lateral', 'Laterales'], ['libre', 'Tiros libres']].map(([k, t]) => <button key={k} type="button" aria-pressed={abpTipo === k} onClick={() => setAbpTipo(k)}>{t}</button>)}
          </div>
        </>}
        {QUE_MUESTRA[tipoMapa] && tipoMapa !== 'transiciones' && (
          <select className="m-input" style={{ width: 'auto' }} aria-label="Qué acción" value={filtroAccionMapa} onChange={(e) => setFiltroAccionMapa(e.target.value)}>
            {ACCIONES_MAPA.map(([v, t]) => <option key={v} value={v}>{t}</option>)}
          </select>
        )}
      </div>
      <div className="rav-cancha-cuerpo">
        {mapaCancha}
        <aside>
          {QUE_MUESTRA[tipoMapa] && <p style={{ margin: 0 }}>{QUE_MUESTRA[tipoMapa]} Atacamos hacia la derecha.</p>}
          {leyendaMapa}
        </aside>
      </div>
    </section>
  ) : null;

  const avanzadaBloque = partidoSeleccionado && analitica && vistaActiva === 'avanzada' ? (
        <div id="printable-area" className={enPrueba ? 'rpm-leg' : undefined} style={{ display: 'flex', flexDirection: 'column', gap: enPrueba ? '16px' : '20px', animation: 'fadeIn 0.3s' }}>
{!enPrueba && <>
          <div style={{ display: 'flex', justifyContent: 'flex-end', marginBottom: '-10px' }}><InterruptorExpl on={explicar} cambiar={cambiarExplicar} /></div>
          
          {/* BARRA DE FILTROS AVANZADOS */}
          <div style={{ display: 'flex', gap: '15px', flexWrap: 'wrap', background: 'var(--panel)', padding: '15px', borderRadius: '6px', border: '1px solid var(--border)' }}>
            <div style={{ flex: esMovil ? '1 1 auto' : 'none' }}>
              <div className="stat-label">PERIODO DE TIEMPO</div>
              <select value={filtroPeriodo} onChange={(e) => setFiltroPeriodo(e.target.value)} style={{ marginTop: '5px', width: '100%', minWidth: '150px', borderColor: 'var(--accent)', color: 'var(--accent)', background: 'var(--bg)', outline: 'none', padding: '6px', borderRadius: '4px' }}>
                <option value="Todos">PARTIDO COMPLETO</option>
                <option value="PT">PRIMER TIEMPO (PT)</option>
                <option value="ST">SEGUNDO TIEMPO (ST)</option>
              </select>
            </div>
            <div style={{ flex: esMovil ? '1 1 auto' : 'none' }}>
              <div className="stat-label" style={{ display: 'flex', alignItems: 'center', gap: '5px' }}>
                ESTADO DE PARTIDO <InfoBox texto="Aísla y analiza los eventos del partido según el resultado que había en el momento exacto en que ocurrieron." />
              </div>
              <select value={filtroEstadoPartido} onChange={(e) => setFiltroEstadoPartido(e.target.value)} style={{ marginTop: '5px', width: '100%', minWidth: '150px', borderColor: '#3b82f6', color: '#3b82f6', background: 'var(--bg)', outline: 'none', padding: '6px', borderRadius: '4px' }}>
                <option value="Todos">SIN FILTRO</option>
                <option value="Ganando">GANANDO</option>
                <option value="Empatando">EMPATANDO</option>
                <option value="Perdiendo">PERDIENDO</option>
              </select>
            </div>
            <div style={{ flex: esMovil ? '1 1 auto' : 'none' }}>
              <div className="stat-label" style={{ display: 'flex', alignItems: 'center', gap: '5px' }}>
                ASIMETRÍA <InfoBox texto="Aísla la matriz bajo estado de superioridad o inferioridad táctica." />
              </div>
              <select value={filtroAsimetria} onChange={(e) => setFiltroAsimetria(e.target.value)} style={{ marginTop: '5px', width: '100%', minWidth: '150px', borderColor: '#f59e0b', color: '#f59e0b', background: 'var(--bg)', outline: 'none', padding: '6px', borderRadius: '4px' }}>
                <option value="Todos">SIN FILTRO</option>
                <option value="5v5">5v5</option>
                <option value="5v4">5v4</option>
                <option value="4v5">4v5</option>
                <option value="4v3">4v3</option>
                <option value="3v4">3v4</option>
              </select>
            </div>
            <div style={{ flex: 1, display: 'flex', justifyContent: 'flex-end', alignItems: 'center', gap: '10px' }}>
                <button onClick={() => exportarEventosCSV(analitica.evFiltrados, partidoSeleccionado.rival)} className="btn-action" style={{ background: 'transparent', border: '1px solid var(--text-dim)', color: 'var(--text-dim)' }}>
                CSV VIDEO
                </button>
                <button onClick={() => setMostrarInforme(true)} className="btn-action">
                <Icono nombre="descargar" size="1.2em" relleno="propio" style={{ marginRight: 6 }} />INFORME PDF
                </button>
                <button onClick={() => setMostrarReporte(true)} className="btn-action">
                <Icono nombre="imagen" size="1.2em" relleno="propio" style={{ marginRight: 6 }} />PLACA DEL PARTIDO
                </button>
            </div>
          </div>

          <div className="bento-card">
            <div style={{ display: 'flex', flexDirection: 'row', justifyContent: 'space-between', alignItems: 'center', textAlign: 'center', marginBottom: '20px' }}>
              
              <div style={{ flex: 1, display: 'flex', flexDirection: 'column', alignItems: 'center', gap: '8px' }}>
                {partidoSeleccionado.escudo_propio ? <img src={partidoSeleccionado.escudo_propio} alt="club" style={{ height: esMovil ? '40px' : '60px', objectFit: 'contain' }} /> : <div style={{...escudoFallback, width: esMovil ? '40px' : '60px', height: esMovil ? '40px' : '60px', fontSize: esMovil ? '1rem' : '1.5rem', marginBottom: 0}}>MI</div>}
                <div className="stat-label" style={{ fontSize: esMovil ? '0.65rem' : '0.8rem', lineHeight: 1.2 }}>{partidoSeleccionado.nombre_propio || miClubGlobal}</div>
              </div>
              
              <div style={{ flex: 1.5, padding: '0 10px', display: 'flex', flexDirection: 'column', alignItems: 'center', justifyContent: 'center' }}>
                <div style={{ fontSize: esMovil ? '2rem' : '3.5rem', fontWeight: 900, color: 'var(--text)', lineHeight: 1.1 }}>
                  {analitica.marcadorReal.propio} - {analitica.marcadorReal.rival}
                </div>
                <div className="stat-label" style={{ color: 'var(--accent)', marginTop: '5px', fontSize: esMovil ? '0.6rem' : '0.75rem' }}>
                  {filtroPeriodo === 'Todos' ? 'RESULTADO FINAL' : `RESULTADO ${filtroPeriodo}`}
                </div>
                {filtroEstadoPartido !== 'Todos' && (
                  <div style={{ background: 'rgba(59, 130, 246, 0.1)', border: '1px solid #3b82f6', color: '#3b82f6', padding: '4px 8px', borderRadius: '4px', marginTop: '10px', fontSize: '0.65rem', fontWeight: 800, textAlign: 'center' }}>
                    CONTEXTO "ESTANDO {filtroEstadoPartido.toUpperCase()}"<br/>
                    GOLES MARCADOS: {analitica.stats.propio.goles} | RECIBIDOS: {analitica.stats.rival.goles}
                  </div>
                )}
                {filtroAsimetria !== 'Todos' && (
                  <div style={{ background: 'rgba(245, 158, 11, 0.1)', border: '1px solid #f59e0b', color: '#f59e0b', padding: '4px 8px', borderRadius: '4px', marginTop: '5px', fontSize: '0.65rem', fontWeight: 800, textAlign: 'center' }}>
                    SITUACIÓN ASIMÉTRICA: {filtroAsimetria}
                  </div>
                )}
                <div style={{ fontSize: esMovil ? '0.6rem' : '0.8rem', color: 'var(--text-dim)', marginTop: '3px' }}>
                  {partidoSeleccionado.categoria} | {partidoSeleccionado.fecha}
                </div>
              </div>

              <div style={{ flex: 1, display: 'flex', flexDirection: 'column', alignItems: 'center', gap: '8px' }}>
                {partidoSeleccionado.escudo_rival ? <img src={partidoSeleccionado.escudo_rival} alt="rival" style={{ height: esMovil ? '40px' : '60px', objectFit: 'contain' }} /> : <div style={{...escudoFallback, borderColor: 'var(--border)', color: 'var(--text)', width: esMovil ? '40px' : '60px', height: esMovil ? '40px' : '60px', fontSize: esMovil ? '1rem' : '1.5rem', marginBottom: 0}}>{partidoSeleccionado.rival?.substring(0,2).toUpperCase() || 'R'}</div>}
                <div className="stat-label" style={{ fontSize: esMovil ? '0.65rem' : '0.8rem', lineHeight: 1.2 }}>{partidoSeleccionado.rival?.toUpperCase() || 'RIVAL DESCONOCIDO'}</div>
              </div>
              
            </div>

            <div style={{ background: 'var(--bg)', padding: '15px', borderRadius: '6px', border: '1px solid var(--border)' }}>
              <div style={{ display: 'flex', justifyContent: 'space-between', alignItems: 'center' }}>
                <span className="stat-label" style={{ color: 'var(--accent)' }}>INDICE DE CONTROL <InfoBox texto="Fórmula: 40% Dominio xG + 30% Dominio Territorial + 30% Duelos Ganados." /></span>
                <span style={{ fontWeight: 900, color: 'var(--text)', fontSize: esMovil ? '0.8rem' : '1rem' }}>{analitica.matchControl}% NOSOTROS</span>
              </div>
              <Expl on={explicar} style={{ marginTop: '6px' }}>Quién manejó el partido: mezcla el peligro creado (xG, vale 40%), el tiempo jugado en campo rival (30%) y los duelos ganados (30%). Más de 50% = el partido fue más nuestro.</Expl>
              <div className="mci-bar">
                <div style={{ width: `${analitica.matchControl}%`, background: 'var(--accent)', transition: '1s' }}></div>
                <div style={{ width: `${100 - analitica.matchControl}%`, background: '#ef4444', transition: '1s' }}></div>
              </div>
            </div>
          </div>
          
          </>}
          {enPrueba && (
            <div className="m-seg rav-tabs" role="tablist" aria-label="Secciones del análisis">
              {[['juego', 'El juego'], ['cancha', 'En la cancha'], ['jugadores', 'Jugadores'], ['quintetos', 'Quintetos'], ['remates', 'Remates y video']].map(([k, t]) => (
                <button key={k} type="button" role="tab" aria-pressed={seccionAv === k} onClick={() => setSeccionAv(k)}>{t}</button>
              ))}
            </div>
          )}
          {verSec('juego') && <>
          {/* MOMENTUM DEL PARTIDO TAMBIÉN ACÁ EN AVANZADA */}
          <GraficoMomentumPartido eventos={eventosPartido} />

          {!enPrueba && (
          <div style={{ display: 'grid', gridTemplateColumns: 'repeat(auto-fit, minmax(min(100%, 200px), 1fr))', gap: '20px' }}>
             <div className="bento-card" style={{ textAlign: 'center', padding: '20px' }}>
                <div className="stat-label">CALIDAD DE POSESIÓN <InfoBox texto="Mide la eficacia de los ataques." /></div>
              <Expl on={explicar} style={{ textAlign: 'center', marginTop: '6px' }}>De cada 100 ataques nuestros, en cuántos hicimos gol (primer número) y en cuántos rematamos (segundo). Un ataque termina con un remate o cuando perdemos la pelota.</Expl>
                <div className="stat-value" style={{ color: analitica.goalRate > 5 ? '#00ff88' : 'var(--text)' }}>
                  {analitica.goalRate}% <span style={{ fontSize: '1rem', color: 'var(--accent)' }}>| {analitica.shotRate}%</span>
                </div>
                <div style={{ fontSize: '0.7rem', color: 'var(--text-dim)', marginTop: '5px' }}>Goles / Pos | Tiros / Pos</div>
             </div>
             <div className="bento-card" style={{ textAlign: 'center', padding: '20px' }}>
                <div className="stat-label">DOMINIO TERRITORIAL <InfoBox texto="Porcentaje de las acciones en campo rival." /></div>
              <Expl on={explicar} style={{ textAlign: 'center', marginTop: '6px' }}>Qué parte de nuestras acciones fueron en campo rival. Más de 50% = jugamos más cerca del arco de ellos.</Expl>
                <div className="stat-value" style={{ color: analitica.territoryPct > 50 ? '#0ea5e9' : 'var(--text-dim)' }}>{analitica.territoryPct}%</div>
                <div style={{ fontSize: '0.7rem', color: 'var(--text-dim)', marginTop: '5px' }}>Acciones en campo rival</div>
             </div>
             <div className="bento-card" style={{ textAlign: 'center', padding: '20px' }}>
                <div className="stat-label">INDICE DE CAOS <InfoBox texto="Mide qué tan roto estuvo el partido." /></div>
              <Expl on={explicar} style={{ textAlign: 'center', marginTop: '6px' }}>Pérdidas, duelos y contragolpes por cada ataque. Más de 1,5 = partido de ida y vuelta, "roto"; menos = partido ordenado.</Expl>
                <div className="stat-value" style={{ color: analitica.chaosIndex > 1.5 ? '#f97316' : '#10b981' }}>{analitica.chaosIndex}</div>
                <div style={{ fontSize: '0.7rem', color: 'var(--text-dim)', marginTop: '5px' }}>Índice de descontrol táctico</div>
             </div>
          </div>
          )}

          {reporteWellness && wellness.length > 0 && (
            <div className="bento-card" style={{ borderTop: '3px solid #10b981' }}>
              <div 
                className="stat-label" 
                style={{ marginBottom: '15px', color: '#10b981', display: 'flex', justifyContent: 'space-between', alignItems: 'center', cursor: 'pointer' }}
                onClick={() => { if (!isKiosco) navigate('/wellness'); }}
              >
                <div style={{ display: 'flex', alignItems: 'center' }}>
                  <Icono nombre="wellness" size="1.2em" relleno="propio" style={{ marginRight: 6 }} />CONTEXTO DE CARGAS Y WELLNESS <InfoBox texto="Calcula los valores promedios cruzados con la categoría o jugadores participantes." />
                </div>
              </div>
              <div style={{ display: 'grid', gridTemplateColumns: 'repeat(auto-fit, minmax(min(100%, 250px), 1fr))', gap: '20px' }}>
                
                <div style={{ background: 'var(--bg)', padding: '15px', borderRadius: '6px', border: '1px solid var(--border)' }}>
                  <div style={{ fontSize: '0.75rem', color: 'var(--text-dim)', marginBottom: '10px', textAlign: 'center', fontWeight: 'bold' }}>
                    SEMANA PREVIA <br/>
                    <span style={{ color: '#10b981', fontSize: '0.65rem' }}>(Del {reporteWellness.debug.inicio} al {reporteWellness.debug.partido})</span>
                  </div>
                  <div style={kpiFila}><span>RPE PROMEDIO</span><strong style={{color: 'var(--text)'}}>{reporteWellness.pre.rpe}</strong></div>
                  <div style={kpiFila}><span>NIVEL FATIGA</span><strong style={{color: 'var(--text)'}}>{reporteWellness.pre.fatiga}</strong></div>
                  <div style={kpiFila}><span>CALIDAD SUEÑO</span><strong style={{color: 'var(--text)'}}>{reporteWellness.pre.sueno}</strong></div>
                  <div style={{ fontSize: '0.7rem', color: 'var(--text-dim)', marginTop: '10px', textAlign: 'right' }}>
                    Registros capturados: <span style={{ color: reporteWellness.pre.registros > 0 ? '#10b981' : '#ef4444', fontWeight: 900 }}>{reporteWellness.pre.registros}</span>
                  </div>
                </div>

                <div style={{ background: 'var(--bg)', padding: '15px', borderRadius: '6px', border: '1px solid var(--border)' }}>
                  <div style={{ fontSize: '0.75rem', color: 'var(--text-dim)', marginBottom: '10px', textAlign: 'center', fontWeight: 'bold' }}>
                    RECUPERACIÓN <br/>
                    <span style={{ color: '#3b82f6', fontSize: '0.65rem' }}>(Hasta {reporteWellness.debug.post})</span>
                  </div>
                  <div style={kpiFila}><span>RPE PROMEDIO</span><strong style={{color: 'var(--text)'}}>{reporteWellness.post.rpe}</strong></div>
                  <div style={kpiFila}><span>NIVEL FATIGA</span><strong style={{color: 'var(--text)'}}>{reporteWellness.post.fatiga}</strong></div>
                  <div style={kpiFila}><span>CALIDAD SUEÑO</span><strong style={{color: 'var(--text)'}}>{reporteWellness.post.sueno}</strong></div>
                  <div style={{ fontSize: '0.7rem', color: 'var(--text-dim)', marginTop: '10px', textAlign: 'right' }}>
                    Registros capturados: <span style={{ color: reporteWellness.post.registros > 0 ? '#3b82f6' : '#ef4444', fontWeight: 900 }}>{reporteWellness.post.registros}</span>
                  </div>
                </div>

              </div>
            </div>
          )}

          {enPrueba ? <ResumenJuego a={analitica} explicar={explicar} /> : (<>
          {/* Diez tarjetas: van de a 5, de a 2 o de a 1 para que ninguna fila
              quede renga (ver .vc-grilla-pareja en index.css). Si se agrega o
              se saca una, hay que volver a llegar a 10. */}
          <div className="vc-grilla-pareja-caja">
          <div className="vc-grilla-pareja">
            <div className="bento-card" style={{ borderTop: '3px solid #f59e0b', display: 'flex', flexDirection: 'column' }}>
              <div className="stat-label" style={{ marginBottom: '5px', color: '#f59e0b', display: 'flex', alignItems: 'center' }}>
                ADN DE GOLES <InfoBox texto="El contexto táctico desde el cual marcamos." />
              </div>
              <Expl on={explicar}>De qué tipo de jugada salió cada uno de nuestros goles (ataque posicional, contraataque, pelota parada…).</Expl>
              <div style={{ flex: 1, minHeight: '220px', display: 'flex', justifyContent: 'center', alignItems: 'center', position: 'relative' }}>
                {analitica.dataOrigenGol && analitica.dataOrigenGol.length > 0 ? (
                  <>
                    <ResponsiveContainer width="100%" height="100%">
                      <PieChart>
                        <Pie data={analitica.dataOrigenGol} cx="50%" cy="50%" innerRadius="62%" outerRadius="84%" paddingAngle={5} dataKey="value">
                          {analitica.dataOrigenGol.map((entry, index) => (
                            <Cell key={`cell-${index}`} fill={COLORS_ORIGEN[entry.name] || '#8884d8'} />
                          ))}
                        </Pie>
                      <RechartsTooltip contentStyle={{ backgroundColor: 'var(--panel)', border: '1px solid var(--border)', color: 'var(--text)' }} itemStyle={{ color: 'var(--text)' }} labelStyle={{ color: 'var(--text)' }}/>
                        <Legend verticalAlign="bottom" height={36} wrapperStyle={{ fontSize: '0.7rem' }} iconType="circle" />
                      </PieChart>
                    </ResponsiveContainer>
                    <div style={{ position: 'absolute', top: '50%', left: '50%', transform: 'translate(-50%, -50%)', textAlign: 'center', pointerEvents: 'none', marginTop: '-15px' }}>
                      <span style={{ fontSize: '1.5rem', fontWeight: 800, color: 'var(--text)' }}>{analitica.stats.propio.goles}</span><br/>
                      <span style={{ fontSize: '0.6rem', color: 'var(--text-dim)' }}>A FAVOR</span>
                    </div>
                  </>
                ) : <div style={{ color: 'var(--text-dim)', fontSize: '0.8rem' }}>No hay goles registrados.</div>}
              </div>
            </div>

            <div className="bento-card" style={{ borderTop: '3px solid #ef4444', display: 'flex', flexDirection: 'column' }}>
              <div className="stat-label" style={{ marginBottom: '5px', color: '#ef4444', display: 'flex', alignItems: 'center' }}>
                ADN DE GOLES RIVALES <InfoBox texto="El contexto táctico desde el cual nos marcaron." />
              </div>
              <Expl on={explicar}>De qué tipo de jugada salieron los goles que nos hicieron.</Expl>
              <div style={{ flex: 1, minHeight: '220px', display: 'flex', justifyContent: 'center', alignItems: 'center', position: 'relative' }}>
                {analitica.dataOrigenGolRival && analitica.dataOrigenGolRival.length > 0 ? (
                  <>
                    <ResponsiveContainer width="100%" height="100%">
                      <PieChart>
                        <Pie data={analitica.dataOrigenGolRival} cx="50%" cy="50%" innerRadius="62%" outerRadius="84%" paddingAngle={5} dataKey="value">
                          {analitica.dataOrigenGolRival.map((entry, index) => (
                            <Cell key={`cell-${index}`} fill={COLORS_ORIGEN[entry.name] || '#8884d8'} />
                          ))}
                        </Pie>
                        <RechartsTooltip  contentStyle={{ backgroundColor: 'var(--panel)', border: '1px solid var(--border)', color: 'var(--text)' }}  itemStyle={{ color: 'var(--text)' }} labelStyle={{ color: 'var(--text)' }}/>
                        <Legend verticalAlign="bottom" height={36} wrapperStyle={{ fontSize: '0.7rem' }} iconType="circle" />
                      </PieChart>
                    </ResponsiveContainer>
                    <div style={{ position: 'absolute', top: '50%', left: '50%', transform: 'translate(-50%, -50%)', textAlign: 'center', pointerEvents: 'none', marginTop: '-15px' }}>
                      <span style={{ fontSize: '1.5rem', fontWeight: 800, color: 'var(--text)' }}>{analitica.stats.rival.goles}</span><br/>
                      <span style={{ fontSize: '0.6rem', color: 'var(--text-dim)' }}>EN CONTRA</span>
                    </div>
                  </>
                ) : <div style={{ color: 'var(--text-dim)', fontSize: '0.8rem' }}>No nos marcaron goles.</div>}
              </div>
            </div>

            {/* Cara a cara y desglose de remates iban en dos tarjetas de tres
                renglones cada una: juntas dejan la grilla en 10 tarjetas, que
                se reparten parejo de a 5 (con 11 quedaba una sola abajo). */}
            <div className="bento-card" style={{ borderTop: '3px solid #3b82f6' }}>
              <div className="stat-label" style={{ marginBottom: '5px', color: '#3b82f6' }}>REMATES: CARA A CARA</div>
              <Expl on={explicar}>Nosotros (verde) contra el rival (rojo). xG = goles esperados: cuántos goles valían las chances según desde dónde se remató.</Expl>
              <div style={kpiFila}><span>REMATES TOTALES</span><strong><span style={{color: 'var(--accent)'}}>{analitica.stats.propio.remates}</span> - <span style={{color: '#ef4444'}}>{analitica.stats.rival.remates}</span></strong></div>
              <div style={kpiFila}><span>REMATES AL ARCO</span><strong><span style={{color: 'var(--accent)'}}>{analitica.stats.propio.goles + analitica.stats.propio.atajados}</span> - <span style={{color: '#ef4444'}}>{analitica.stats.rival.goles + analitica.stats.rival.atajados}</span></strong></div>
              <div style={kpiFila}><span>xG TOTAL</span><strong><span style={{color: '#c084fc'}}>{analitica.xgPropio.toFixed(2)}</span> - <span style={{color: '#ef4444'}}>{analitica.xgRival.toFixed(2)}</span></strong></div>
              <div style={kpiFila}><span>GOLES</span><strong><span style={{color: '#00ff88'}}>{analitica.stats.propio.goles}</span> - <span style={{color: '#ef4444'}}>{analitica.stats.rival.goles}</span></strong></div>
              <div style={kpiFila}><span>ATAJADOS</span><strong><span style={{color: '#3b82f6'}}>{analitica.stats.propio.atajados}</span> - <span style={{color: '#ef4444'}}>{analitica.stats.rival.atajados}</span></strong></div>
              <div style={kpiFila}><span>DESVIADOS</span><strong><span style={{color: 'var(--text-dim)'}}>{analitica.stats.propio.desviados}</span> - <span style={{color: '#ef4444'}}>{analitica.stats.rival.desviados}</span></strong></div>
            </div>

            <div className="bento-card" style={{ borderTop: '3px solid #f59e0b' }}>
              <div className="stat-label" style={{ marginBottom: '5px', color: '#f59e0b' }}>MODIFICADORES TÁCTICOS (REMATES)</div>
              <Expl on={explicar}>Cuántos de nuestros remates fueron en cada situación especial. Al 2do palo y mano a mano valen mucho más; de espaldas o bajo presión, menos.</Expl>
              <div style={kpiFila}><span>AL 2DO PALO</span><strong>{analitica.modificadoresRemate['2do Palo']}</strong></div>
              <div style={kpiFila}><span>MANO A MANO</span><strong>{analitica.modificadoresRemate['Mano a Mano']}</strong></div>
              <div style={kpiFila}><span>DE PUNTEO</span><strong>{analitica.modificadoresRemate['Punteo']}</strong></div>
              <div style={kpiFila}><span>BAJO PRESIÓN</span><strong>{analitica.modificadoresRemate['Bajo Presión']}</strong></div>
              <div style={kpiFila}><span>DE ESPALDAS</span><strong>{analitica.modificadoresRemate['De Espaldas']}</strong></div>
            </div>

            <div className="bento-card" style={{ borderTop: '3px solid #00ff88' }}>
              <div className="stat-label" style={{ marginBottom: '5px', color: '#00ff88' }}>EFICIENCIA OFENSIVA</div>
              <Expl on={explicar}>xG por remate = calidad promedio de cada tiro (más de 0,15 es bueno). Goles vs xG: positivo = definimos mejor de lo esperado. Duelos ofensivos = mano a mano atacando, ganados sobre jugados.</Expl>
              <div style={kpiFila}><span>xG / REMATE</span><strong style={{color: analitica.xgPorRemate > 0.15 ? '#00ff88' : '#fff'}}>{analitica.xgPorRemate}</strong></div>
              <div style={kpiFila}><span>GOLES vs xG</span><strong style={{color: analitica.golesVsXg > 0 ? '#00ff88' : '#ef4444'}}>{analitica.golesVsXg > 0 ? '+' : ''}{analitica.golesVsXg}</strong></div>
              <div style={kpiFila}><span>EFECTIVIDAD DE  TIRO</span><strong>{analitica.eficaciaTiro}%</strong></div>
              <div style={kpiFila}>
                <span>DUELOS OFE. GANADOS</span>
                <strong>
                  {analitica.duelos.ofensivos.ganados} / {analitica.duelos.ofensivos.total} 
                  <span style={{ color: 'var(--text-dim)', marginLeft: '5px' }}>
                    ({analitica.duelos.ofensivos.total > 0 ? ((analitica.duelos.ofensivos.ganados / analitica.duelos.ofensivos.total) * 100).toFixed(0) : 0}%)
                  </span>
                </strong>
              </div>
              <div style={kpiFila}>
                <span style={{ color: '#2dd4bf' }}>DUELOS OFE. IND. (S/PELOTA)</span>
                <strong>
                  {analitica.duelos.ofensivosInd.ganados} / {analitica.duelos.ofensivosInd.total} 
                  <span style={{ color: 'var(--text-dim)', marginLeft: '5px' }}>
                    ({analitica.duelos.ofensivosInd.total > 0 ? ((analitica.duelos.ofensivosInd.ganados / analitica.duelos.ofensivosInd.total) * 100).toFixed(0) : 0}%)
                  </span>
                </strong>
              </div>
            </div>

            <div className="bento-card" style={{ borderTop: '3px solid #ef4444' }}>
              <div className="stat-label" style={{ marginBottom: '5px', color: '#ef4444' }}>EFICIENCIA DEFENSIVA</div>
              <Expl on={explicar}>Duelos defensivos = mano a mano defendiendo. Recuperaciones altas = robos en campo rival. Pérdidas peligrosas = pelotas perdidas cerca de nuestro arco. Abajo, dónde perdimos la pelota: Z1 (salida) es lo más grave.</Expl>
              <div style={kpiFila}>
                <span>DUELOS DEF. GANADOS</span>
                <strong>
                  {analitica.duelos.defensivos.ganados} / {analitica.duelos.defensivos.total}
                  <span style={{ color: 'var(--text-dim)', marginLeft: '5px' }}>
                    ({analitica.duelos.defensivos.total > 0 ? ((analitica.duelos.defensivos.ganados / analitica.duelos.defensivos.total) * 100).toFixed(0) : 0}%)
                  </span>
                </strong>
              </div>
              <div style={kpiFila}>
                <span style={{ color: '#5eead4' }}>DUELOS DEF. IND. (S/PELOTA)</span>
                <strong>
                  {analitica.duelos.defensivosInd.ganados} / {analitica.duelos.defensivosInd.total} 
                  <span style={{ color: 'var(--text-dim)', marginLeft: '5px' }}>
                    ({analitica.duelos.defensivosInd.total > 0 ? ((analitica.duelos.defensivosInd.ganados / analitica.duelos.defensivosInd.total) * 100).toFixed(0) : 0}%)
                  </span>
                </strong>
              </div>
              <div style={kpiFila}><span>RECUPERACIONES TOTALES</span><strong>{analitica.stats.propio.rec}</strong></div>
              <div style={kpiFila}><span>RECUPERACIONES ALTAS</span><strong>{analitica.stats.propio.recAltas}</strong></div>
              <div style={kpiFila}><span>PÉRDIDAS PELIGROSAS</span><strong style={{ color: analitica.stats.propio.perdidasPeligrosas > 3 ? '#ef4444' : '#00ff88' }}>{analitica.stats.propio.perdidasPeligrosas}</strong></div>
              <div style={{ display: 'flex', gap: '5px', justifyContent: 'space-between', textAlign: 'center', marginTop: '15px' }}>
                 <div style={{...zonePill, background: 'rgba(239, 68, 68, 0.2)', color: 'var(--text)'}}>Z1 (SALIDA)<br/><strong style={{fontSize:'0.9rem'}}>{analitica.stats.propio.zonasPerdidas.z1}</strong></div>
                 <div style={{...zonePill, background: 'rgba(245, 158, 11, 0.15)', color: 'var(--text)'}}>Z2 (ELAB.)<br/><strong style={{fontSize:'0.9rem'}}>{analitica.stats.propio.zonasPerdidas.z2}</strong></div>
                 <div style={{...zonePill, background: 'rgba(255, 255, 255, 0.05)', color: 'var(--text)'}}>Z3 (ATAQUE)<br/><strong style={{fontSize:'0.9rem'}}>{analitica.stats.propio.zonasPerdidas.z3}</strong></div>
                 <div style={{...zonePill, background: 'rgba(255, 255, 255, 0.05)', color: 'var(--text)'}}>Z4 (FINAL.)<br/><strong style={{fontSize:'0.9rem'}}>{analitica.stats.propio.zonasPerdidas.z4}</strong></div>
              </div>
            </div>

            <div className="bento-card" style={{ borderTop: '3px solid #fbbf24' }}>
              <div className="stat-label" style={{ marginBottom: '5px', color: '#fbbf24' }}>DISCIPLINA Y SANCIONES</div>
              <Expl on={explicar}>Nosotros contra el rival. Desde la 6ª falta de un tiempo, cada falta es un doble penal para el otro equipo.</Expl>
              <div style={kpiFila}><span>FALTAS COMETIDAS</span><strong><span style={{color: '#f59e0b'}}>{analitica.stats.propio.faltas}</span> - <span style={{color: '#ef4444'}}>{analitica.stats.rival.faltas}</span></strong></div>
              <div style={kpiFila}><span>AMARILLAS</span><strong><span style={{color: '#fbbf24'}}>{analitica.stats.propio.amarillas}</span> - <span style={{color: '#ef4444'}}>{analitica.stats.rival.amarillas}</span></strong></div>
              <div style={kpiFila}><span>ROJAS</span><strong><span style={{color: '#ef4444'}}>{analitica.stats.propio.rojas}</span> - <span style={{color: '#ef4444'}}>{analitica.stats.rival.rojas}</span></strong></div>
            </div>
            
            <div className="bento-card" style={{ borderTop: '3px solid #06b6d4' }}>
              <div className="stat-label" style={{ marginBottom: '5px', color: '#06b6d4' }}>EFECTIVIDAD ABP</div>
              <Expl on={explicar}>ABP = pelota parada. Cuántos córners y laterales a favor terminaron en remate, y los goles de tiro libre sobre los tiros libres pateados.</Expl>
              <div style={kpiFila}>
                <span>CÓRNERS (TIRO GENERADO)</span>
                <strong>
                  {analitica.abp.corners.rematesGenerados} / {analitica.abp.corners.favor}
                  <span style={{ color: 'var(--text-dim)', marginLeft: '5px' }}>
                    ({analitica.abp.corners.favor > 0 ? ((analitica.abp.corners.rematesGenerados / analitica.abp.corners.favor) * 100).toFixed(0) : 0}%)
                  </span>
                </strong>
              </div>
              <div style={kpiFila}>
                <span>LATERALES (TIRO GENERADO)</span>
                <strong>
                  {analitica.abp.laterales.rematesGenerados} / {analitica.abp.laterales.favor}
                  <span style={{ color: 'var(--text-dim)', marginLeft: '5px' }}>
                    ({analitica.abp.laterales.favor > 0 ? ((analitica.abp.laterales.rematesGenerados / analitica.abp.laterales.favor) * 100).toFixed(0) : 0}%)
                  </span>
                </strong>
              </div>
              <div style={kpiFila}><span>GOLES DE TIRO LIBRE</span><strong>{analitica.dataOrigenGol?.find(d => d.name === 'Tiro Libre')?.value || 0} / {analitica.stats.propio.tirosLibres}</strong></div>
            </div>
            
            <div className="bento-card" style={{ borderTop: '3px solid #c084fc' }}>
              <div className="stat-label" style={{ marginBottom: '5px', color: '#c084fc' }}>PERFIL DE REMATE</div>
              <Expl on={explicar}>Desde dónde rematamos: por el centro o por las bandas, de cerca o de lejos. Los del centro y de cerca valen más.</Expl>
              <div style={{ display: 'flex', gap: '5px', justifyContent: 'space-between', textAlign: 'center', marginBottom: '15px' }}>
                 <div style={{...zonePill, background: 'rgba(192, 132, 252, 0.1)'}}>CENTRO<br/><strong style={{color:'#c084fc', fontSize:'1rem'}}>{analitica.perfilRemate.centro}</strong></div>
                 <div style={{...zonePill, background: 'rgba(255,255,255,0.05)'}}>BANDA<br/><strong style={{color:'var(--text)', fontSize:'1rem'}}>{analitica.perfilRemate.banda}</strong></div>
              </div>
              <div style={{ display: 'flex', gap: '5px', justifyContent: 'space-between', textAlign: 'center' }}>
                 <div style={{...zonePill, background: 'rgba(0, 255, 136, 0.1)'}}>CERCANOS<br/><strong style={{color:'#00ff88', fontSize:'1rem'}}>{analitica.perfilRemate.cerca}</strong></div>
                 <div style={{...zonePill, background: 'rgba(239, 68, 68, 0.1)'}}>LEJANOS<br/><strong style={{color:'#ef4444', fontSize:'1rem'}}>{analitica.perfilRemate.lejos}</strong></div>
              </div>
            </div>

            <div className="bento-card" style={{ borderTop: '3px solid #ef4444' }}>
              <div className="stat-label" style={{ marginBottom: '5px', color: '#ef4444' }}>PRECISIÓN DE DISTRIBUCIÓN</div>
              <Expl on={explicar}>Pases que no llegaron y ocasiones claras que no terminaron en remate. Abajo, en qué franja erramos los pases (Z1 = salida, la más peligrosa).</Expl>
              <div style={kpiFila}><span>PASES INCOMPLETOS</span><strong>{analitica.stats.propio.pasesIncompletos}</strong></div>
              <div style={kpiFila}><span>OCASIONES FALLADAS</span><strong>{analitica.stats.propio.ocasionesFalladas}</strong></div>
              <div style={{ display: 'flex', gap: '5px', justifyContent: 'space-between', textAlign: 'center', marginTop: '15px' }}>
                 <div style={{...zonePill, background: 'rgba(239, 68, 68, 0.2)', color: 'var(--text)'}}>Z1 (SALIDA)<br/><strong style={{fontSize:'1rem'}}>{analitica.stats.propio.zonasPasesInc.z1}</strong></div>
                 <div style={{...zonePill, background: 'rgba(245, 158, 11, 0.15)', color: 'var(--text)'}}>Z2 (ELAB.)<br/><strong style={{fontSize:'1rem'}}>{analitica.stats.propio.zonasPasesInc.z2}</strong></div>
                 <div style={{...zonePill, background: 'rgba(255, 255, 255, 0.05)', color: 'var(--text)'}}>Z3 (ATAQUE)<br/><strong style={{fontSize:'1rem'}}>{analitica.stats.propio.zonasPasesInc.z3}</strong></div>
                 <div style={{...zonePill, background: 'rgba(255, 255, 255, 0.05)', color: 'var(--text)'}}>Z4 (FINAL.)<br/><strong style={{fontSize:'1rem'}}>{analitica.stats.propio.zonasPasesInc.z4}</strong></div>
              </div>
            </div>
          </div>
          </div>

          </>)}
          </>}

          {enPrueba && seccionAv === 'cancha' && canchaModerna}
          {!enPrueba && <>
          <div className="bento-card">
            <div style={{ display: 'flex', justifyContent: 'space-between', alignItems: 'center', marginBottom: '20px', flexWrap: 'wrap', gap: '15px' }}>
              <div style={{ display: 'flex', alignItems: 'center', gap: '10px', flexWrap: 'wrap' }}>
                <div className="stat-label" style={{ display: 'flex', alignItems: 'center' }}>MAPEO TÁCTICO <InfoBox texto="Visualización espacial de las acciones del equipo en este partido." /></div>
                <button onClick={() => setVerCanchas(true)} className="btn-secondary" style={{ padding: '6px 12px', fontSize: '0.75rem', minHeight: 0 }}>
                  <Icono nombre="pantallaCompleta" size="1.1em" style={{ marginRight: 6 }} />VER TODAS LAS CANCHAS
                </button>
              </div>
              <Expl on={explicar} style={{ flexBasis: '100%', order: 9 }}>Dónde pasó cada acción. Nosotros atacamos hacia la derecha. Puntos = cada acción; Calor = dónde se juntaron; Zonas = cuántas en cada sector; Tiros = cada remate con su xG; Transic. = de recuperar a rematar; ABP = pelota parada (laterales, córners y tiros libres), a favor o en contra: en cada zona, cuántas terminaron en remate en los 10 s siguientes, con su xG y goles. "Ver todas las canchas" abre una cancha por acción.</Expl>
              
              <div style={{ display: 'flex', gap: '10px', alignItems: 'center', flexWrap: 'wrap', width: esMovil ? '100%' : 'auto' }}>
                <div style={{ display: 'flex', flexWrap: 'wrap', gap: '5px', background: 'var(--bg)', padding: '3px', borderRadius: '4px', border: '1px solid var(--border)', flex: esMovil ? '1 1 100%' : 'auto' }}>
                  <button onClick={() => setFiltroEquipoMapa('Ambos')} style={{ ...btnTab, flex: 1, background: filtroEquipoMapa === 'Ambos' ? 'var(--hover)' : 'transparent', color: filtroEquipoMapa === 'Ambos' ? 'var(--accent)' : 'var(--text-dim)' }}>AMBOS</button>
                  <button onClick={() => setFiltroEquipoMapa('Propio')} style={{ ...btnTab, flex: 1, background: filtroEquipoMapa === 'Propio' ? 'var(--hover)' : 'transparent', color: filtroEquipoMapa === 'Propio' ? 'var(--accent)' : 'var(--text-dim)' }}>MI EQUIPO</button>
                  <button onClick={() => setFiltroEquipoMapa('Rival')} style={{ ...btnTab, flex: 1, background: filtroEquipoMapa === 'Rival' ? 'var(--hover)' : 'transparent', color: filtroEquipoMapa === 'Rival' ? 'var(--accent)' : 'var(--text-dim)' }}>RIVAL</button>
                </div>

                <select value={filtroAccionMapa} onChange={(e) => setFiltroAccionMapa(e.target.value)} disabled={tipoMapa === 'transiciones' || tipoMapa === 'abp' || tipoMapa === 'tiros'} style={{ padding: '8px', flex: esMovil ? '1 1 100%' : 'auto', fontSize: '0.8rem', background: 'var(--panel)', color: 'var(--text)', border: '1px solid var(--border)', opacity: (tipoMapa === 'transiciones' || tipoMapa === 'abp' || tipoMapa === 'tiros') ? 0.3 : 1, outline: 'none', borderRadius: '4px' }}>
                  <option value="Todas" style={{ background: 'var(--panel)', color: 'var(--text)' }}>TODAS LAS ACCIONES</option>
                  <option value="Gol" style={{ background: 'var(--panel)', color: 'var(--text)' }}>GOLES</option>
                  <option value="Remate" style={{ background: 'var(--panel)', color: 'var(--text)' }}>REMATES</option>
                  <option value="Recuperación" style={{ background: 'var(--panel)', color: 'var(--text)' }}>RECUPERACIONES</option>
                  <option value="Pérdida" style={{ background: 'var(--panel)', color: 'var(--text)' }}>PÉRDIDAS</option>
                  <option value="Pase Incompleto" style={{ background: 'var(--panel)', color: 'var(--text)' }}>PASES INCOMPLETOS</option>
                  <option value="Ocasión Fallada" style={{ background: 'var(--panel)', color: 'var(--text)' }}>OCASIONES FALLADAS</option>
                  <option value="DUELO_OFE_GAN" style={{ background: 'var(--panel)', color: 'var(--text)' }}>DUELOS OFE. GANADOS</option>
                  <option value="DUELO_OFE_PER" style={{ background: 'var(--panel)', color: 'var(--text)' }}>DUELOS OFE. PERDIDOS</option>
                  <option value="DUELO_DEF_GAN" style={{ background: 'var(--panel)', color: 'var(--text)' }}>DUELOS DEF. GANADOS</option>
                  <option value="DUELO_DEF_PER" style={{ background: 'var(--panel)', color: 'var(--text)' }}>DUELOS DEF. PERDIDOS</option>
                  <option value="Falta" style={{ background: 'var(--panel)', color: 'var(--text)' }}>FALTAS</option>
                </select>

                <div style={{ display: 'flex', flexWrap: 'wrap', gap: '5px', background: 'var(--bg)', padding: '3px', borderRadius: '4px', border: '1px solid var(--border)', flex: esMovil ? '1 1 100%' : 'auto' }}>
                  <button onClick={() => setTipoMapa('tiros')} style={{ ...btnTab, flex: 1, background: tipoMapa === 'tiros' ? 'var(--hover)' : 'transparent', color: tipoMapa === 'tiros' ? 'var(--accent)' : 'var(--text-dim)' }}>TIROS (xG)</button>
                  <button onClick={() => setTipoMapa('puntos')} style={{ ...btnTab, flex: 1, background: tipoMapa === 'puntos' ? 'var(--hover)' : 'transparent', color: tipoMapa === 'puntos' ? 'var(--accent)' : 'var(--text-dim)' }}>PUNTOS</button>
                  <button onClick={() => setTipoMapa('calor')} style={{ ...btnTab, flex: 1, background: tipoMapa === 'calor' ? 'var(--hover)' : 'transparent', color: tipoMapa === 'calor' ? 'var(--accent)' : 'var(--text-dim)' }}>CALOR</button>
                  <button onClick={() => setTipoMapa('zonas')} style={{ ...btnTab, flex: 1, background: tipoMapa === 'zonas' ? 'var(--hover)' : 'transparent', color: tipoMapa === 'zonas' ? 'var(--accent)' : 'var(--text-dim)' }}>ZONAS</button>
                  <button onClick={() => setTipoMapa('transiciones')} style={{ ...btnTab, flex: 1, display: 'flex', alignItems: 'center', justifyContent: 'center', gap: '5px', background: tipoMapa === 'transiciones' ? 'var(--accent)' : 'transparent', color: tipoMapa === 'transiciones' ? '#000' : 'var(--text-dim)' }}>TRANSIC.</button>
                  <button onClick={() => setTipoMapa('abp')} style={{ ...btnTab, flex: 1, display: 'flex', alignItems: 'center', justifyContent: 'center', gap: '5px', background: tipoMapa === 'abp' ? '#06b6d4' : 'transparent', color: tipoMapa === 'abp' ? '#000' : 'var(--text-dim)' }}>ABP</button>
                </div>
              </div>
            </div>
            
            {leyendaMapa}
            {mapaCancha}
          </div>

          </>}
          {verSec('jugadores') && <>
          <div style={{ display: 'flex', flexDirection: 'column', gap: '20px' }}>
            
            <Expl on={explicar} style={{ marginBottom: '-10px' }}>Jugadores: el rating va de 1 a 10 (6 es un partido normal). +/- = goles a favor menos en contra con él en cancha. Rem (G) = remates (goles). Pases clave = pases que dejaron a alguien en posición de remate. xG buildup = peligro que ayudó a construir con sus pases. Duelos = ganados / jugados; "ind." = sin pelota. Rec = recuperaciones; Perd = pérdidas. Faltas = cometidas / recibidas.</Expl>
            <TablaResponsive
              filas={analitica.ranking.filter(j => j.rol !== 'ARQUERO')}
              columnas={COLS_RES_CAMPO}
              colsClave={['rat', 'pm', 'rem', 'min']}
              grupos={GRUPOS_RES}
              gruposLabel={GRUPOS_RES_LABEL}
              titulo="RENDIMIENTO: JUGADORES DE CAMPO"
              getId={(j) => j.id}
              getTitulo={(j) => `${j.nombre.toUpperCase()} ${j.apellido ? j.apellido.toUpperCase() : ''}`}
              getSubtitulo={(j) => `${j.dorsal} · ${j.rol}`}
              onRowClick={(j) => irAJugador(j.id, partidoSeleccionado?.id || 'Todos')}
              colorCelda={(j, col) => {
                if (col.k === 'rat') return j.impacto === '-' ? 'var(--text-dim)' : (j.impacto >= 6.0 ? 'var(--accent)' : '#ef4444');
                if (col.k === 'pm') return j.plusMinus > 0 ? '#00ff88' : (j.plusMinus < 0 ? '#ef4444' : '#fff');
                if (['perd', 'pinc', 'ocf'].includes(col.k)) return '#ef4444';
                if (col.g === 'of') return '#00ff88';
                if (col.g === 'lu') return '#0ea5e9';
                if (col.g === 'dis') return '#fbbf24';
                return 'var(--text)';
              }}
            >
            <div className="bento-card">
              <div style={{display: 'flex', justifyContent: 'space-between', alignItems: 'center', marginBottom: '10px'}}>
                 <div className="stat-label" style={{ color: 'var(--accent)' }}>RENDIMIENTO: JUGADORES DE CAMPO</div>
                 {esMovil && <span style={{fontSize: '0.65rem', color: 'var(--text-dim)'}}><Icono nombre="avanzar" size="1.2em" relleno="propio" style={{ marginRight: 6 }} />Deslizá la tabla</span>}
              </div>
              <div className="table-wrapper custom-scroll">
<table style={{ minWidth: '950px', width: '100%', textAlign: 'center' }}>
  <thead>
    <tr>
      <th>#</th>
      <th style={{ textAlign: 'left' }}>JUGADOR</th>
      <th>ROL</th>
      <th>MIN</th>
      <th>
        <div style={{ display: 'flex', alignItems: 'center', justifyContent: 'center', gap: '5px' }}>
          RATING <InfoBox texto="Puntuación algorítmica (0-10) basada en volumen de acciones multiplicadas por pesos específicos. Filtrada logarítmicamente y por tiempo jugado para evitar ruido estadístico. Base: 6.0" />
        </div>
      </th>
      <th>
        <div style={{ display: 'flex', alignItems: 'center', justifyContent: 'center', gap: '5px' }}>
          +/- <InfoBox texto="Diferencia de goles del equipo mientras el jugador estuvo en cancha (Goles a Favor - Goles en Contra)." />
        </div>
      </th>
      <th>REMATES (G)</th>
      <th style={{ color: '#0ea5e9' }}>DUELOS OFE</th>
      <th style={{ color: '#10b981' }}>DUELOS DEF</th>
      <th style={{ color: '#2dd4bf' }}>OFE IND</th>
      <th style={{ color: '#5eead4' }}>DEF IND</th>
      <th style={{ color: '#06b6d4' }}>PASES CLAVE</th>
      <th style={{ color: '#c084fc' }}>xG BUILDUP</th>
      <th style={{ color: '#10b981' }}>REC</th>
      <th style={{ color: '#ef4444' }}>PERD</th>
      <th style={{ color: '#ef4444' }}>PASES INC.</th>
      <th style={{ color: '#f59e0b' }}>OC. FALLADAS</th>
      <th style={{ color: '#f97316' }}>FALTAS (C/R)</th>
      <th style={{ color: '#fbbf24' }}><Icono nombre="tarjeta" size="1.1em" />/<Icono nombre="tarjeta" color="roja" size="1.1em" /></th>
    </tr>
  </thead>
  <tbody>
    {analitica.ranking.filter(j => j.rol !== 'ARQUERO').map(j => (
      <tr key={j.id} style={{ textAlign: 'center' }}>
        <td className="mono-accent">{j.dorsal}</td>
        <td style={{ textAlign: 'left', fontWeight: 700 }}>
          <span 
            onClick={() => irAJugador(j.id, partidoSeleccionado?.id || 'Todos')}
            style={{ cursor: 'pointer', color: '#3b82f6', transition: '0.2s' }}
            onMouseOver={(e) => e.target.style.color = '#60a5fa'}
            onMouseOut={(e) => e.target.style.color = '#3b82f6'}
          >
            {j.nombre.toUpperCase()} {j.apellido ? j.apellido.toUpperCase() : ''}
          </span>
        </td>
        <td style={{ fontSize: '0.65rem', color: 'var(--text-dim)', fontWeight: 800 }}>{j.rol}</td>
        <td style={{ color: 'var(--text-dim)' }}>{j.minutos}'</td>
        <td>
          {j.impacto === '-' ? (
            <div style={{ display: 'inline-block', padding: '2px 6px', color: 'var(--text-dim)', fontWeight: 800 }}>-</div>
          ) : (
            <div style={{ display: 'inline-block', padding: '2px 6px', borderRadius: '4px', background: j.impacto >= 6.0 ? 'rgba(0,255,136,0.1)' : 'rgba(239,68,68,0.1)', color: j.impacto >= 6.0 ? 'var(--accent)' : '#ef4444', fontWeight: 800 }}>
              {j.impacto.toFixed(1)}
            </div>
          )}
        </td>
        <td style={{ fontWeight: 900, color: j.plusMinus > 0 ? '#00ff88' : (j.plusMinus < 0 ? '#ef4444' : '#fff') }}>
          {j.plusMinus > 0 ? '+' : ''}{j.plusMinus}
        </td>
        <td>{j.remates} ({j.goles})</td>
        <td style={{ color: '#0ea5e9', fontWeight: 800 }}>{j.duelosOfeGan}/{j.duelosOfeTot}</td>
        <td style={{ color: '#10b981', fontWeight: 800 }}>{j.duelosDefGan}/{j.duelosDefTot}</td>
        <td style={{ color: '#2dd4bf', fontWeight: 800 }}>{j.duelosOfeIndGan}/{j.duelosOfeIndTot}</td>
        <td style={{ color: '#5eead4', fontWeight: 800 }}>{j.duelosDefIndGan}/{j.duelosDefIndTot}</td>
        <td style={{ color: '#06b6d4', fontWeight: 800 }}>{j.pasesClave}</td>
        <td style={{ fontWeight: 800, color: '#c084fc' }}>{j.xgBuildup.toFixed(2)}</td>
        <td style={{ color: 'var(--accent)' }}>{j.rec}</td>
        <td style={{ color: '#ef4444', fontWeight: 800 }}>{j.perdidas}</td>
        <td style={{ color: '#ef4444', fontWeight: 800 }}>{j.pasesIncompletos}</td>
        <td style={{ color: '#f59e0b', fontWeight: 800 }}>{j.ocasionesFalladas}</td>
        
        <td style={{ color: '#f97316', fontSize: '0.8rem', fontWeight: 600 }}>
          {j.faltas || 0} / {j.eventos.filter(e => e.accion === 'Falta recibida' || e.accion === 'Penal a favor').length || 0}
        </td>
        <td style={{ fontSize: '0.8rem' }}>
          <span style={{ color: '#fbbf24', fontWeight: 800 }}>{j.amarillas || 0}</span>
          <span style={{ color: 'var(--text-dim)', margin: '0 4px' }}>-</span>
          <span style={{ color: '#ef4444', fontWeight: 800 }}>{j.rojas || 0}</span>
        </td>

      </tr>
    ))}
  </tbody>
</table>
              </div>
            </div>
            </TablaResponsive>

            {analitica.ranking.some(j => j.rol === 'ARQUERO') && (
              <div className="bento-card" style={{ borderTop: '2px solid #3b82f6' }}>
                <div style={{display: 'flex', justifyContent: 'space-between', alignItems: 'center', marginBottom: '10px'}}>
                   <div className="stat-label" style={{ color: '#3b82f6' }}>RENDIMIENTO: ARQUEROS</div>
              <Expl on={explicar}>Goles recibidos, atajadas y su porcentaje sobre los tiros al arco. Inicio xG = peligro que generó con saques y pases.</Expl>
                   {esMovil && <span style={{fontSize: '0.65rem', color: 'var(--text-dim)'}}><Icono nombre="avanzar" size="1.2em" relleno="propio" style={{ marginRight: 6 }} />Deslizá la tabla</span>}
                </div>
                <div className="table-wrapper custom-scroll">
                  <table style={{ minWidth: '700px', width: '100%', textAlign: 'center' }}>
                    <thead>
                      <tr>
                        <th>#</th>
                        <th style={{ textAlign: 'left' }}>JUGADOR</th>
                        <th>MIN</th>
                        <th>RATING</th>
                        <th>+/-</th>
                        <th style={{ color: '#ef4444' }}>GOLES REC.</th>
                        <th style={{ color: '#00ff88' }}>ATAJADAS</th>
                        <th style={{ color: '#3b82f6' }}>% ATAJADAS</th> 
                        <th style={{ color: '#f59e0b' }}>TIROS REC.</th> 
                        <th style={{ color: '#c084fc' }}>INICIO xG</th>
                        <th style={{ color: '#ef4444' }}>PASES INC.</th>
                        <th style={{ color: '#f97316' }}>FALTAS (C/R)</th> 
                        <th style={{ color: '#fbbf24' }}><Icono nombre="tarjeta" size="1.1em" />/<Icono nombre="tarjeta" color="roja" size="1.1em" /></th> 
                      </tr>
                    </thead>
                    <tbody>
                      {analitica.ranking.filter(j => j.rol === 'ARQUERO').map(j => (
                        <tr key={j.id} style={{ textAlign: 'center' }}>
                          <td className="mono-accent" style={{ color: '#3b82f6' }}>{j.dorsal}</td>
                          <td style={{ textAlign: 'left', fontWeight: 700 }}>
                            <span 
                              onClick={() => irAJugador(j.id, partidoSeleccionado?.id || 'Todos')}
                              style={{ cursor: 'pointer', color: '#3b82f6', transition: '0.2s' }}
                              onMouseOver={(e) => e.target.style.color = '#60a5fa'}
                              onMouseOut={(e) => e.target.style.color = '#3b82f6'}
                            >
                              {j.nombre.toUpperCase()} {j.apellido ? j.apellido.toUpperCase() : ''}
                            </span>
                          </td>
                          <td style={{ color: 'var(--text-dim)' }}>{j.minutos}'</td>
                          <td>
                            {j.impacto === '-' ? (
                              <div style={{ display: 'inline-block', padding: '2px 6px', color: 'var(--text-dim)', fontWeight: 800 }}>-</div>
                            ) : (
                              <div style={{ display: 'inline-block', padding: '2px 6px', borderRadius: '4px', background: j.impacto >= 6.0 ? 'rgba(59, 130, 246, 0.1)' : 'rgba(239,68,68,0.1)', color: j.impacto >= 6.0 ? '#3b82f6' : '#ef4444', fontWeight: 800 }}>
                                {j.impacto.toFixed(1)}
                              </div>
                            )}
                          </td>
                          <td style={{ fontWeight: 900, color: j.plusMinus > 0 ? '#00ff88' : (j.plusMinus < 0 ? '#ef4444' : '#fff') }}>
                            {j.plusMinus > 0 ? '+' : ''}{j.plusMinus}
                          </td>
                          <td style={{ fontWeight: 800, color: '#ef4444' }}>
                            {j.golesRecibidos}
                          </td>
                          <td style={{ fontWeight: 800, color: '#00ff88' }}>
                            {j.atajadas}
                          </td>
                          <td style={{ fontWeight: 800, color: '#3b82f6' }}>
                            {j.golesRecibidos + j.atajadas > 0 ? ((j.atajadas / (j.atajadas + j.golesRecibidos)) * 100).toFixed(1) + '%' : '-'}
                          </td>
                          <td style={{ fontWeight: 800, color: '#f59e0b' }}>
                            {j.golesRecibidos + j.atajadas} 
                          </td>
                          <td style={{ fontWeight: 800, color: '#c084fc' }}>{j.xgBuildup.toFixed(2)}</td>
                          <td style={{ color: '#ef4444', fontWeight: 800 }}>{j.pasesIncompletos}</td>
                          <td style={{ color: '#f97316', fontSize: '0.8rem', fontWeight: 600 }}>
                            {j.faltas || 0} / {j.eventos.filter(e => e.accion === 'Falta recibida' || e.accion === 'Penal a favor').length || 0}
                          </td>
                          <td style={{ fontSize: '0.8rem' }}>
                            <span style={{ color: '#fbbf24', fontWeight: 800 }}>{j.amarillas || 0}</span>
                            <span style={{ color: 'var(--text-dim)', margin: '0 4px' }}>-</span>
                            <span style={{ color: '#ef4444', fontWeight: 800 }}>{j.rojas || 0}</span>
                          </td>
                        </tr>
                      ))}
                    </tbody>
                  </table>
                </div>
              </div>
            )}
            
          </div>

          </>}
          {verSec('quintetos') && <>
          <div className="bento-card">
            <div style={{display: 'flex', justifyContent: 'space-between', alignItems: 'center', marginBottom: '10px'}}>
              <div className="stat-label" style={{ color: 'var(--accent)' }}>
                RENDIMIENTO POR QUINTETOS 
                <InfoBox texto="Rendimiento del equipo al jugar con estas combinaciones específicas de 5 jugadores en este partido." />
              </div>
              <Expl on={explicar} style={{ flexBasis: '100%', order: 9 }}>Cómo le fue al equipo con cada combinación de 5 jugadores en cancha. El rating del quinteto parte de 6 y sube o baja según goles, remates y contragolpes, en proporción a los minutos que estuvo junto. Goles, remates, rec-perd y faltas: a favor - en contra.</Expl>
              {esMovil && <span style={{fontSize: '0.65rem', color: 'var(--text-dim)'}}><Icono nombre="avanzar" size="1.2em" relleno="propio" style={{ marginRight: 6 }} />Deslizá la tabla</span>}
            </div>
            <div className="table-wrapper custom-scroll" style={{ overflowX: 'auto' }}>
              <table style={{ width: '100%', textAlign: 'center', borderCollapse: 'collapse', minWidth: '700px' }}>
                <thead>
                  <tr style={{ borderBottom: '1px solid var(--border)', color: 'var(--text-dim)', fontSize: '0.7rem' }}>
                    <th style={{ padding: '10px' }}>
                      <div style={{ display: 'flex', alignItems: 'center', justifyContent: 'center', gap: '5px' }}>
                        RATING <InfoBox texto="Cálculo diferencial avanzado (Goles, Remates y Transiciones) filtrado por tiempo en cancha. Base: 6.0" />
                      </div>
                    </th>
                    <th style={{ textAlign: 'left', padding: '10px' }}>QUINTETO</th>
                    <th title="Minutos Jugados">MIN</th>
                    <th style={{ color: '#00ff88' }} title="Goles a Favor / En Contra">GOL</th>
                    <th style={{ color: '#3b82f6' }} title="Remates Realizados / Concedidos">REMATES</th>
                    <th style={{ color: '#f59e0b' }} title="Recuperaciones / Pérdidas">REC-PERD</th>
                    <th style={{ color: '#c084fc' }} title="Faltas Recibidas / Cometidas">FALTAS</th>
                    <th title="Amarillas / Rojas"><Icono nombre="tarjeta" size="1.1em" />/<Icono nombre="tarjeta" color="roja" size="1.1em" /></th>
                    <th>
                      <div style={{ display: 'flex', alignItems: 'center', justifyContent: 'center', gap: '5px' }}>+/-</div>
                    </th>
                  </tr>
                </thead>
                <tbody>
                  {[...analitica.quintetos]
                    .sort((a, b) => {
                      const ratingA = calcularRatingQuintetoAvanzado(a);
                      const ratingB = calcularRatingQuintetoAvanzado(b);
                      const valA = ratingA === '-' ? 0 : Number(ratingA);
                      const valB = ratingB === '-' ? 0 : Number(ratingB);
                      return valB - valA;
                    })
                    .map((q, idx) => {
                    const diffGoles = (q.golesFavor || 0) - (q.golesContra || 0);
                    const ratingQuinteto = calcularRatingQuintetoAvanzado(q);
                    
                    const remF = q.rematesFavor || 0;
                    const remC = q.rematesContra || 0;
                    const rec = q.recuperaciones || 0;
                    const per = q.perdidas || 0;
                    const fltR = q.faltasRecibidas || 0;
                    const fltC = q.faltasCometidas || 0;
                    const ama = q.amarillas || 0;
                    const roj = q.rojas || 0;

                    const nombresQuinteto = (q.ids || []).map(id => {
                      const jug = jugadores.find(j => String(j.id) === String(id));
                      if (!jug) return '?';
                      return jug.apellido ? jug.apellido.toUpperCase() : jug.nombre.toUpperCase();
                    }).join(' - ');

                    return (
                      <tr key={idx} style={{ borderBottom: '1px solid var(--border)' }}>
                        <td>
                          {ratingQuinteto === '-' ? (
                            <div style={{ display: 'inline-block', padding: '4px 8px', color: 'var(--text-dim)', fontWeight: 800 }}>
                              -
                            </div>
                          ) : (
                            <div style={{ display: 'inline-block', padding: '4px 8px', borderRadius: '4px', background: ratingQuinteto >= 6.0 ? 'rgba(0,255,136,0.1)' : 'rgba(239,68,68,0.1)', color: ratingQuinteto >= 6.0 ? 'var(--accent)' : '#ef4444', fontWeight: 800 }}>
                              {Number(ratingQuinteto).toFixed(1)}
                            </div>
                          )}
                        </td>
                        <td style={{ textAlign: 'left', padding: '12px 10px', fontWeight: 800, color: 'var(--text)', fontSize: '0.75rem' }}>
                          [{nombresQuinteto}]
                        </td>
                        <td style={{ fontSize: '0.8rem', fontWeight: 600, color: 'var(--text-dim)' }}>
                          {Number(q.minutos || 0).toFixed(1)}'
                        </td>
                        <td style={{ fontSize: '0.85rem', fontWeight: 700 }}><span style={{color: '#00ff88'}}>{q.golesFavor || 0}</span> - <span style={{color: '#ef4444'}}>{q.golesContra || 0}</span></td>
                        <td style={{ fontSize: '0.8rem', fontWeight: 600 }}><span style={{color: '#3b82f6'}}>{remF}</span> - <span style={{color: '#ef4444'}}>{remC}</span></td>
                        <td style={{ fontSize: '0.8rem', fontWeight: 600 }}><span style={{color: '#f59e0b'}}>{rec}</span> - <span style={{color: '#ef4444'}}>{per}</span></td>
                        <td style={{ fontSize: '0.8rem', fontWeight: 600 }}><span style={{color: '#c084fc'}}>{fltR}</span> - <span style={{color: '#ef4444'}}>{fltC}</span></td>
                        <td style={{ fontSize: '0.8rem', fontWeight: 600 }}><span style={{color: '#fbbf24'}}>{ama}</span> / <span style={{color: '#ef4444'}}>{roj}</span></td>
                        <td>
                          <div style={{ 
                            display: 'inline-block', padding: '4px 8px', borderRadius: '4px', fontWeight: 800,
                            color: diffGoles > 0 ? 'var(--accent)' : (diffGoles < 0 ? '#ef4444' : 'var(--text-dim)') 
                          }}>
                            {diffGoles > 0 ? '+' : ''}{diffGoles}
                          </div>
                        </td>
                      </tr>
                    )
                  })}
                  {(!analitica.quintetos || analitica.quintetos.length === 0) && (
                    <tr><td colSpan="9" style={{ padding: '20px', color: 'var(--text-dim)' }}>No hay suficientes datos de rotaciones.</td></tr>
                  )}
                </tbody>
              </table>
            </div>
          </div>

          </>}
          {verSec('remates') && <>
          <div className="bento-card">
            <div style={{display: 'flex', justifyContent: 'space-between', alignItems: 'center', marginBottom: '10px'}}>
               <div className="stat-label" style={{ color: 'var(--accent)' }}>DETALLE DE REMATES</div>
              <Expl on={explicar}>Cada remate del partido con la distancia al arco y su xG (de 0 a 1: la chance de que fuera gol).</Expl>
               {esMovil && <span style={{fontSize: '0.65rem', color: 'var(--text-dim)'}}><Icono nombre="avanzar" size="1.2em" relleno="propio" style={{ marginRight: 6 }} />Deslizá la tabla</span>}
            </div>
            <div className="table-wrapper custom-scroll">
              <table style={{ minWidth: '500px', width: '100%', textAlign: 'center' }}>
                <thead>
                  <tr>
                    <th>MIN</th>
                    <th>EQUIPO</th>
                    <th style={{ textAlign: 'left' }}>JUGADOR</th>
                    <th>RESULTADO</th>
                    <th>DISTANCIA</th>
                    <th>xG</th>
                  </tr>
                </thead>
                <tbody>
                  {rematesPorTiempo.map(({ p, lista }) => (
                    <React.Fragment key={p}>
                    <tr>
                      <td colSpan="6" style={{ textAlign: 'left', padding: '14px 10px 6px', fontSize: '0.68rem', fontWeight: 900, letterSpacing: '0.8px', color: 'var(--accent)', borderBottom: '1px solid var(--border)' }}>
                        {p === 'PT' ? 'PRIMER TIEMPO' : 'SEGUNDO TIEMPO'}
                        <span style={{ color: 'var(--text-dim)', fontWeight: 700, marginLeft: '8px' }}>{lista.length} remate{lista.length === 1 ? '' : 's'}</span>
                      </td>
                    </tr>
                  {lista.map(r => (
                    <tr key={r.id} style={{ textAlign: 'center', background: (r.accion === 'Remate - Gol' || r.accion === 'Gol') ? 'rgba(0,255,136,0.05)' : 'transparent' }}>
                      <td style={{ color: 'var(--text-dim)' }}>{r.minuto}'</td>
                      <td>
                        <span style={{ padding: '2px 6px', borderRadius: '4px', fontSize: '0.65rem', background: r.equipo === 'Propio' ? 'var(--accent)' : '#ef4444', color: r.equipo === 'Propio' ? '#000' : '#fff' }}>
                          {r.equipo.toUpperCase()}
                        </span>
                      </td>
                      <td style={{ textAlign: 'left' }}>{r.equipo === 'Propio' ? r.jugadorNombre.toUpperCase() : 'RIVAL'}</td>
                      <td style={{ color: (r.accion === 'Remate - Gol' || r.accion === 'Gol') ? '#00ff88' : r.accion === 'Remate - Atajado' ? '#3b82f6' : r.accion === 'Remate - Desviado' ? '#888' : '#a855f7' }}>
                        {r.accion.replace('Remate - ', '').toUpperCase()}
                      </td>
                      <td style={{ color: 'var(--text-dim)' }}>{r.distanciaMetros}m</td>
                      <td>{r.xgCalculado}</td>
                    </tr>
                  ))}
                    </React.Fragment>
                  ))}
                </tbody>
              </table>
            </div>
          </div>

          <div className="bento-card" style={{ borderTop: '3px solid var(--accent)' }}>
            <div style={{ display: 'flex', justifyContent: 'space-between', alignItems: 'center', marginBottom: '15px' }}>
              <div className="stat-label" style={{ color: 'var(--accent)', fontSize: '1.2rem', margin: 0 }}><Icono nombre="video" size="1.2em" relleno="propio" style={{ marginRight: 6 }} />VIDEOTRACKING</div>
              {partidoSeleccionado.video_url && (
                <button onClick={desvincularVideo} style={{ background: 'none', border: '1px solid #ef4444', color: '#ef4444', borderRadius: '4px', cursor: 'pointer', fontSize: '0.65rem', padding: '4px 8px', fontWeight: 'bold' }}>
                  <Icono nombre="borrar" size="1.2em" relleno="propio" style={{ marginRight: 6 }} />QUITAR VIDEO
                </button>
              )}
            </div>
            
            {!partidoSeleccionado.video_url ? (
              <div style={{ display: 'flex', flexDirection: esMovil ? 'column' : 'row', gap: '10px', alignItems: 'stretch', background: 'var(--panel)', padding: '20px', borderRadius: '4px' }}>
                <input 
                  type="text" 
                  placeholder="Pegá el link de YouTube..."
                  value={videoUrl}
                  onChange={(e) => setVideoUrl(e.target.value)}
                  style={{ flex: 1, padding: '12px', background: 'var(--bg)', color: 'var(--text)', border: '1px solid var(--border)', borderRadius: '4px' }}
                />
                <button onClick={guardarUrlVideo} className="btn-action" style={{ background: 'var(--accent)', color: '#000', fontWeight: 'bold', padding: '12px 25px' }}>
                  VINCULAR
                </button>
              </div>
            ) : (
              <div style={{ display: 'flex', flexDirection: 'column', gap: '20px' }}>
                
                <div style={{ display: 'flex', gap: '8px', flexWrap: 'wrap', background: 'var(--panel)', padding: '10px', borderRadius: '4px', border: '1px solid var(--border)' }}>
                  <span style={{ fontSize: '0.75rem', color: 'var(--text-dim)', alignSelf: 'center', marginRight: '10px' }}>FILTROS:</span>
                  {['Gol', 'Remate', 'Pérdida', 'Recuperación', 'Falta', 'Duelo'].map(acc => (
                    <button 
                      key={acc}
                      className={`pill-filtro ${filtroVideoAcciones.includes(acc) ? 'active' : ''}`}
                      onClick={() => toggleFiltroVideo(acc)}
                    >
                      {acc.toUpperCase()}
                    </button>
                  ))}
                </div>

                <div style={{ display: 'flex', flexWrap: 'wrap', gap: '20px' }}>
                  
                  <div style={{ flex: '1 1 100%', minWidth: 0, display: 'flex', flexDirection: 'column', gap: '15px' }}>
                    <div style={{ background: 'var(--bg)', borderRadius: '4px', overflow: 'hidden', border: '1px solid var(--border)', width: '100%', aspectRatio: '16/9' }}>
                      <iframe 
                        width="100%" 
                        height="100%" 
                        src={obtenerUrlEmbed()} 
                        title="Reproductor de Video" 
                        frameBorder="0" 
                        allow="accelerometer; autoplay; clipboard-write; encrypted-media; gyroscope; picture-in-picture; web-share" 
                        allowFullScreen
                        style={{ border: 'none' }}
                      ></iframe>
                    </div>

                    <div style={{ display: 'flex', gap: '20px', padding: '15px', background: 'var(--panel)', borderRadius: '4px', alignItems: 'flex-end', flexWrap: 'wrap' }}>
                        <div style={{ flex: '1 1 120px' }}>
                          <label style={{ fontSize: '0.65rem', color: 'var(--text-dim)', display: 'block', marginBottom: '5px' }}><Icono nombre="cronometro" size="1.2em" relleno="propio" style={{ marginRight: 6 }} />SEGUNDO INICIO PT</label>
                          <input type="number" value={offsetPT} onChange={(e) => setOffsetPT(Number(e.target.value))} onBlur={guardarOffsets} style={{ width: '100%', padding: '8px', background: 'var(--bg)', color: 'var(--text)', border: '1px solid var(--border)' }} />
                        </div>
                        <div style={{ flex: '1 1 120px' }}>
                          <label style={{ fontSize: '0.65rem', color: 'var(--text-dim)', display: 'block', marginBottom: '5px' }}><Icono nombre="cronometro" size="1.2em" relleno="propio" style={{ marginRight: 6 }} />SEGUNDO INICIO ST</label>
                          <input type="number" value={offsetST} onChange={(e) => setOffsetST(Number(e.target.value))} onBlur={guardarOffsets} style={{ width: '100%', padding: '8px', background: 'var(--bg)', color: 'var(--text)', border: '1px solid var(--border)' }} />
                        </div>
                        <div style={{ flex: '0 0 auto', display: 'flex', alignItems: 'center', gap: '10px', paddingBottom: '8px' }}>
                          <button onClick={guardarOffsets} className="btn-secondary" style={{ fontSize: '0.65rem', padding: '8px 12px', fontWeight: 800 }}>
                            GUARDAR SINCRO
                          </button>
                          {offsetsGuardados && <span style={{ fontSize: '0.65rem', color: 'var(--accent)', fontWeight: 800 }}><Icono nombre="listo" size="1.2em" relleno="propio" style={{ marginRight: 6 }} />GUARDADO</span>}
                        </div>
                        <div style={{ flex: '1 1 100%', fontSize: '0.62rem', color: 'var(--text-dim)' }}>
                          Estos dos números son los que alimentan los cortes automáticos del dossier de video del rival en Scouting.
                        </div>
                    </div>
                  </div>

                  <div style={{ flex: esMovil ? '1 1 100%' : '1 1 300px', display: 'flex', flexDirection: 'column', maxHeight: esMovil ? '400px' : '550px', minWidth: 0 }}>
                    <div className="stat-label" style={{ marginBottom: '10px' }}>EVENTOS DEL PARTIDO ({eventosTimeline.length})</div>
                    <div className="custom-scroll" style={{ flex: 1, overflowY: 'auto', background: 'var(--panel)', padding: '10px', borderRadius: '4px', border: '1px solid var(--border)', display: 'flex', flexDirection: 'column', gap: '5px' }}>
                      {eventosTimeline.length === 0 ? (
                        <div style={{ padding: '20px', textAlign: 'center', color: 'var(--text-dim)', fontSize: '0.8rem' }}>No hay eventos para estos filtros.</div>
                      ) : (
                        eventosTimeline.map((ev, idx) => {
                          const color = getColorAccion(ev.accion);
                          return (
                            <button 
                              key={ev.id || idx}
                              onClick={() => saltarAEventoVideo(ev)}
                              style={{ display: 'flex', justifyContent: 'space-between', alignItems: 'center', background: 'var(--bg)', border: `1px solid ${color}`, borderLeft: `4px solid ${color}`, padding: '8px 10px', cursor: 'pointer', borderRadius: '4px', textAlign: 'left' }}
                            >
                              <div style={{ pointerEvents: 'none' }}>
                                <div style={{ fontSize: '0.75rem', fontWeight: 800, color: color }}>{ev.accion.toUpperCase()}</div>
                                <div style={{ fontSize: '0.65rem', color: 'var(--text-dim)' }}>{getNombreJugador(ev.id_jugador)}</div>
                              </div>
                              <div style={{ fontSize: '0.8rem', color: 'var(--accent)', fontWeight: 800 }}>
                                {ev.periodo} {ev.minuto}'
                              </div>
                            </button>
                          );
                        })
                      )}
                    </div>
                  </div>

                </div>
              </div>
            )}
          </div>

          </>}
        </div>
  ) : null;

  return (
    <div style={{ animation: 'fadeIn 0.3s' }}>
      <style>{`
        .mci-bar { height: 6px; border-radius: 3px; background: var(--panel); overflow: hidden; margin-top: 8px; display: flex; }
        .bento-card { overflow: visible !important; }
        .table-wrapper { overflow-x: auto; overflow-y: visible; padding-bottom: 20px; -webkit-overflow-scrolling: touch; }
        .table-wrapper::-webkit-scrollbar { height: 6px; }
        .table-wrapper::-webkit-scrollbar-track { background: transparent; }
        .table-wrapper::-webkit-scrollbar-thumb { background: var(--border); border-radius: 4px; }
        .table-wrapper::-webkit-scrollbar-thumb:hover { background: var(--accent); }
        .pill-filtro { padding: 6px 12px; border-radius: 20px; font-size: 0.75rem; font-weight: 700; cursor: pointer; border: 1px solid var(--border); background: #000; color: var(--text-dim); transition: 0.2s; }
        .pill-filtro.active { border-color: var(--accent); color: var(--accent); background: rgba(0,255,136,0.1); }
      `}</style>

      {enPrueba && <ResumenModerno v={vModerna} avanzadaAbajo={avanzadaBloque} />}
      {!enPrueba && <>
      {/* HEADER PRINCIPAL CON BOTON VOLVER Y TOGGLE VISTA */}
      <div style={{ display: 'flex', flexDirection: esMovil ? 'column' : 'row', justifyContent: 'space-between', alignItems: 'center', marginBottom: '30px', gap: '15px' }}>
        <button onClick={cerrarPartido} style={{ padding: '8px 15px', background: 'transparent', border: '1px solid var(--border)', color: 'var(--text)', borderRadius: '4px', cursor: 'pointer', fontWeight: 700, display: 'flex', alignItems: 'center', gap: '8px', flex: esMovil ? '1 1 100%' : 'none', justifyContent: 'center' }}><Icono nombre="volver" size="1.2em" relleno="propio" style={{ marginRight: 6 }} />VOLVER</button>
        
        <div style={{ display: 'flex', background: 'var(--panel)', padding: '4px', borderRadius: '6px', border: '1px solid var(--border)', width: esMovil ? '100%' : 'auto' }}>
            <button onClick={() => setVistaActiva('express')} style={{ flex: 1, padding: '8px 20px', borderRadius: '4px', border: 'none', background: vistaActiva === 'express' ? 'var(--accent)' : 'transparent', color: vistaActiva === 'express' ? '#000' : 'var(--text-dim)', fontWeight: 800, fontSize: '0.8rem', cursor: 'pointer', transition: '0.2s' }}>
                VISTA EXPRESS
            </button>
            <button onClick={() => setVistaActiva('avanzada')} style={{ flex: 1, padding: '8px 20px', borderRadius: '4px', border: 'none', background: vistaActiva === 'avanzada' ? 'var(--accent)' : 'transparent', color: vistaActiva === 'avanzada' ? '#000' : 'var(--text-dim)', fontWeight: 800, fontSize: '0.8rem', cursor: 'pointer', transition: '0.2s' }}>
                VISTA AVANZADA
            </button>
        </div>
      </div>

      {partidoSeleccionado && analitica && vistaActiva === 'express' && (
        <div style={{ animation: 'fadeIn 0.3s', maxWidth: '800px', margin: '0 auto' }}>
            <div style={{ display: 'flex', justifyContent: 'flex-end', marginBottom: '10px' }}><InterruptorExpl on={explicar} cambiar={cambiarExplicar} /></div>
            {/* MARCADOR ESTILO TV / FIFA */}
            <div className="bento-card" style={{ padding: '30px 20px', textAlign: 'center', marginBottom: '20px' }}>
                <div style={{ fontSize: '0.8rem', color: 'var(--text-dim)', marginBottom: '20px', fontWeight: 700, letterSpacing: '1px', textTransform: 'uppercase' }}>
                    {partidoSeleccionado.competicion} - {partidoSeleccionado.categoria}
                </div>
                
                <div style={{ display: 'flex', justifyContent: 'center', alignItems: 'center', gap: esMovil ? '10px' : '20px' }}>
                    {/* EQUIPO LOCAL */}
                    <div style={{ flex: 1, display: 'flex', flexDirection: 'column', alignItems: 'center', gap: '15px' }}>
                        {partidoSeleccionado.escudo_propio ? 
                            <img src={partidoSeleccionado.escudo_propio} alt="Local" style={{ height: '80px', objectFit: 'contain' }} /> : 
                            <div style={{...escudoFallback, width: '80px', height: '80px', fontSize: '1.5rem'}}>MI</div>}
                        <div style={{ fontSize: esMovil ? '1rem' : '1.2rem', fontWeight: 900, color: 'var(--text)', lineHeight: 1.1 }}>
                            {partidoSeleccionado.nombre_propio || miClubGlobal}
                        </div>
                    </div>

                    {/* SCORE */}
                    <div style={{ display: 'flex', flexDirection: 'column', alignItems: 'center' }}>
                        <div style={{ fontSize: esMovil ? '3rem' : '5rem', fontWeight: 900, color: 'var(--text)', lineHeight: 1, whiteSpace: 'nowrap', textShadow: '0 4px 20px rgba(0,0,0,0.5)' }}>
                            {analitica.marcadorReal.propio}<span style={{ color: 'var(--text-dim)', margin: esMovil ? '0 6px' : '0 10px', fontSize: '0.8em' }}>-</span>{analitica.marcadorReal.rival}
                        </div>
                        <div style={{ background: 'var(--panel)', color: 'var(--text-dim)', padding: '4px 10px', borderRadius: '20px', fontSize: '0.7rem', fontWeight: 800, marginTop: '10px' }}>FINAL</div>
                    </div>

                    {/* EQUIPO RIVAL */}
                    <div style={{ flex: 1, display: 'flex', flexDirection: 'column', alignItems: 'center', gap: '15px' }}>
                        {partidoSeleccionado.escudo_rival ? 
                            <img src={partidoSeleccionado.escudo_rival} alt="Rival" style={{ height: '80px', objectFit: 'contain' }} /> : 
                            <div style={{...escudoFallback, borderColor: '#ef4444', color: '#ef4444', width: '80px', height: '80px', fontSize: '1.5rem'}}>{partidoSeleccionado.rival?.substring(0,2).toUpperCase() || 'R'}</div>}
                        <div style={{ fontSize: esMovil ? '1rem' : '1.2rem', fontWeight: 900, color: 'var(--text)', lineHeight: 1.1 }}>
                            {partidoSeleccionado.rival?.toUpperCase() || 'RIVAL'}
                        </div>
                    </div>
                </div>

                {/* GOLES Y TARJETAS */}
                <div style={{ display: 'flex', justifyContent: 'space-between', marginTop: '30px', borderTop: '1px solid var(--border)', paddingTop: '15px' }}>
                    <div style={{ flex: 1, textAlign: 'left', color: 'var(--text-dim)', fontSize: '0.8rem', lineHeight: '1.8' }}>
                        {incidencias.propio.map((x, i) => <div key={i}><IconoIncidencia tipo={x.tipo} style={{ marginRight: 6 }} />{x.texto}</div>)}
                    </div>
                    <div style={{ flex: 1, textAlign: 'right', color: 'var(--text-dim)', fontSize: '0.8rem', lineHeight: '1.8' }}>
                        {incidencias.rival.map((x, i) => <div key={i}>{x.texto} <IconoIncidencia tipo={x.tipo} /></div>)}
                    </div>
                </div>
            </div>

            {/* ESTADÍSTICAS BÁSICAS (BARRAS) */}
            <div className="bento-card" style={{ padding: '30px 20px' }}>
                <div style={{ textAlign: 'center', color: 'var(--text)', fontWeight: 900, marginBottom: '25px', fontSize: '1.1rem', letterSpacing: '1px' }}>RESUMEN DEL PARTIDO</div>
                
                <Expl on={explicar} style={{ textAlign: 'center', marginTop: '-15px', marginBottom: '20px' }}>Verde = nosotros, rojo = el rival. "Posesión" acá es el volumen de acciones cargadas de cada equipo: quién tuvo más la pelota y más intervenciones. Al arco = goles + atajados.</Expl>
                <StatBar label="POSESIÓN" valPropio={analitica.stats.propio.totalAcciones} valRival={analitica.stats.rival.totalAcciones} />
                <div style={{ margin: '25px 0', borderBottom: '1px solid var(--border)' }}></div>
                
                <StatBar label="REMATES TOTALES" valPropio={analitica.stats.propio.remates} valRival={analitica.stats.rival.remates} />
                <StatBar label="REMATES AL ARCO" valPropio={analitica.stats.propio.goles + analitica.stats.propio.atajados} valRival={analitica.stats.rival.goles + analitica.stats.rival.atajados} />
                <StatBar label="REMATES DESVIADOS / BLOQ." valPropio={analitica.stats.propio.desviados + analitica.stats.propio.rebatidos} valRival={analitica.stats.rival.desviados + analitica.stats.rival.rebatidos} />
                <div style={{ margin: '25px 0', borderBottom: '1px solid var(--border)' }}></div>
                
                <StatBar label="CÓRNERS" valPropio={analitica.abp.corners.favor} valRival={analitica.abp.corners.contra} />
                <StatBar label="RECUPERACIONES" valPropio={analitica.stats.propio.rec} valRival={0} colorRival="var(--border)" />
                <StatBar label="PÉRDIDAS" valPropio={analitica.stats.propio.perdidas} valRival={analitica.stats.rival.perdidas} />
                <div style={{ margin: '25px 0', borderBottom: '1px solid var(--border)' }}></div>
                
                <StatBar label="FALTAS COMETIDAS" valPropio={analitica.stats.propio.faltas} valRival={analitica.stats.rival.faltas} colorPropio="#f59e0b" colorRival="#f59e0b" />
                <StatBar label="TARJETAS AMARILLAS" valPropio={analitica.stats.propio.amarillas} valRival={analitica.stats.rival.amarillas} colorPropio="#fbbf24" colorRival="#fbbf24" />
                <StatBar label="TARJETAS ROJAS" valPropio={analitica.stats.propio.rojas} valRival={analitica.stats.rival.rojas} colorPropio="#ef4444" colorRival="#ef4444" />
            </div>

            {/* MOMENTUM DEL PARTIDO AQUÍ */}
            <GraficoMomentumPartido eventos={eventosPartido} />

            {/* JUGADORES DESTACADOS (TARJETAS) */}
            <div style={{ display: 'flex', gap: '20px', justifyContent: 'center', flexWrap: 'wrap', marginTop: '20px' }}>
                {topJugadoresExpress.mvp && (
                    <TopCard titulo={topJugadoresExpress.mvp.diferenciaGol < 0 ? topJugadoresExpress.mvp.etiqueta : "MVP"} nombre={topJugadoresExpress.mvp.nombre} valor={Number(topJugadoresExpress.mvp.impacto).toFixed(1)} subtexto="RATING" foto_url={topJugadoresExpress.mvp.foto_url} />
                )}
                {topJugadoresExpress.goleador && (
                    <TopCard titulo="GOLEADOR" nombre={topJugadoresExpress.goleador.nombre} valor={topJugadoresExpress.goleador.goles} subtexto="GOLES" foto_url={topJugadoresExpress.goleador.foto_url} />
                )}
                {topJugadoresExpress.asistidor && (
                    <TopCard titulo="ASISTIDOR" nombre={topJugadoresExpress.asistidor.nombre} valor={topJugadoresExpress.asistidor.asistencias} subtexto="ASISTENCIAS" foto_url={topJugadoresExpress.asistidor.foto_url} />
                )}
            </div>

            {/* PLACAS PARA REDES */}
            <div style={{ display: 'flex', gap: '10px', justifyContent: 'center', flexWrap: 'wrap', marginTop: '20px' }}>
                <button onClick={() => setMostrarInforme(true)} className="btn-action">
                    <Icono nombre="descargar" size="1.2em" relleno="propio" style={{ marginRight: 6 }} />INFORME PDF
                </button>
                <button onClick={() => setMostrarReporte(true)} className="btn-action">
                    <Icono nombre="imagen" size="1.2em" relleno="propio" style={{ marginRight: 6 }} />PLACA DEL PARTIDO
                </button>
                {datosPlaca?.figura && (
                    <button onClick={() => setPlacaFigura(true)} className="btn-secondary">
                        <Icono nombre="estrella" size="1.2em" relleno="propio" style={{ marginRight: 6 }} />PLACA DE LA FIGURA
                    </button>
                )}
            </div>
            <ModalPlaca abierto={placaFigura} onCerrar={() => setPlacaFigura(false)}
                nombreArchivo={`figura-${datosPlaca?.figura?.nombre || 'partido'}`}>
                {(formato) => <PlacaFigura datos={datosPlaca} formato={formato} />}
            </ModalPlaca>
        </div>
      )}

      </>}
      {!enPrueba && avanzadaBloque}

      {verCanchas && analitica && partidoSeleccionado && (
        <CanchasTodas
          eventos={analitica.evFiltrados}
          coincideAccion={coincideAccionMapa}
          nombrePropio={partidoSeleccionado.nombre_propio || miClubGlobal}
          nombreRival={partidoSeleccionado.rival || 'Rival'}
          contexto={[`vs ${partidoSeleccionado.rival || 'Rival'}`, partidoSeleccionado.fecha,
            filtroPeriodo !== 'Todos' && (filtroPeriodo === 'PT' ? 'Primer tiempo' : 'Segundo tiempo'),
            filtroEstadoPartido !== 'Todos' && `Estando ${filtroEstadoPartido.toLowerCase()}`,
            filtroAsimetria !== 'Todos' && filtroAsimetria].filter(Boolean).join(' · ')}
          onCerrar={() => setVerCanchas(false)}
        />
      )}

      {mostrarInforme && analitica && partidoSeleccionado && (
        <InformePartido
          onCerrar={() => setMostrarInforme(false)}
          datos={{
            partido: partidoSeleccionado, a: analitica, jugadores, rematesDetalle,
            nombrePropio: partidoSeleccionado.nombre_propio || miClubGlobal, nombreRival: partidoSeleccionado.rival || 'Rival',
            escudoPropio: partidoSeleccionado.escudo_propio || miEscudoGlobal, escudoRival: partidoSeleccionado.escudo_rival,
            filtros: { periodo: filtroPeriodo, estado: filtroEstadoPartido, asimetria: filtroAsimetria },
            ratingQuinteto: calcularRatingQuintetoAvanzado, coincideAccion: coincideAccionMapa,
            wellness: reporteWellness && wellness.length > 0 ? reporteWellness : null,
          }}
        />
      )}

      {mostrarReporte && datosParaReporte && (
        <div style={{
          position: 'fixed', top: 0, left: 0, right: 0, bottom: 0, 
          background: 'rgba(0,0,0,0.95)', zIndex: 9999, overflowY: 'auto', padding: esMovil ? '10px' : '20px'
        }}>
          <div style={{ textAlign: 'right', maxWidth: '1000px', margin: '0 auto' }}>
            <button 
              onClick={() => setMostrarReporte(false)} 
              style={{ background: '#ef4444', color: '#ffffff', border: 'none', padding: '10px 20px', fontWeight: 'bold', cursor: 'pointer', borderRadius: '4px', marginBottom: '10px' }}
            >
              CERRAR VISTA PREVIA <Icono nombre="cerrar" size="1.1em" />
            </button>
          </div>
          
          <VisorPlaca
            nombreArchivo={`${miClubGlobal}-vs-${partidoSeleccionado?.rival || 'rival'}`}
            onCerrar={() => setMostrarReporte(false)}
          >
            {(formato) => <PlacaPartido datos={datosPlaca} formato={formato} />}
          </VisorPlaca>
        </div>
      )}

      {!isKiosco && (
        <div style={{ marginTop: '20px' }}>
          <NotasDe tipo="partido" id={partidoSeleccionado.id} nombre={nombrePartido} titulo="NOTAS DEL PARTIDO" compacto />
        </div>
      )}
    </div>
  );
}

const escudoFallback = { borderRadius: '50%', background: 'var(--panel)', border: '2px solid var(--accent)', display: 'flex', alignItems: 'center', justifyContent: 'center', color: 'var(--accent)', fontWeight: 800, margin: '0 auto' };
const kpiFila = { display: 'flex', justifyContent: 'space-between', padding: '12px 0', borderBottom: '1px solid var(--border)', fontSize: '0.9rem', alignItems: 'center' };
const zonePill = { flex: 1, background: 'rgba(255,255,255,0.05)', borderRadius: '4px', padding: '10px 5px', textAlign: 'center', fontSize: '0.7rem', color: 'var(--text-dim)' };
const btnTab = { border: 'none', padding: '8px 15px', cursor: 'pointer', fontSize: '0.75rem', fontWeight: 700, borderRadius: '2px', transition: '0.2s' };

// Icono de cada incidencia de la vista express: gol o tarjeta.
function IconoIncidencia({ tipo, style }) {
  if (tipo === 'gol') return <Icono nombre="pelota" size="1.2em" relleno="propio" style={style} />;
  return <Icono nombre="tarjeta" color={tipo === 'roja' ? 'roja' : 'amarilla'} size="1.2em" style={style} />;
}

export default Resumen;
