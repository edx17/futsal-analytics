import React, { useState, useEffect, useMemo } from 'react';
import { supabase } from '../supabase';
import { useToast } from '../components/ToastContext';
import { useAuth } from '../context/AuthContext';
import { useCategorias } from '../utils/useCategorias';
import { useEsMovil } from '../utils/useEsMovil';
import CalendarioAsistencia from '../components/CalendarioAsistencia';
import { resumirMesPorDia, claveMes } from '../utils/resumenMensual';
import { soloActivos } from '../utils/plantelActivo';
import { fetchPaginado } from '../utils/supaPaginado';
import { disponibilidadDe, cuentaParaPresentismo, cuentaComoPresente, ASISTENCIA_LESIONADO } from '../utils/disponibilidad';
import { 
  LineChart, Line, BarChart, Bar, XAxis, YAxis, 
  CartesianGrid, Tooltip, ResponsiveContainer, Cell 
} from 'recharts';
import { Icono } from '../iconos';
import { useVistaModerna } from '../ui/vista';
import { useUltimoPedido } from '../utils/ultimoPedido';
import PresentismoModerno from '../ui/pantallas/PresentismoModerno';

function Presentismo() {
  const { perfil } = useAuth();
  const { showToast } = useToast();
  
  const clubId = perfil?.club_id || localStorage.getItem('club_id');
  const esJugador = perfil?.rol?.toLowerCase() === 'jugador';
  const moderna = useVistaModerna();

  // --- VARIABLES DEL GRAN FILTRO ---
  const esCT = perfil?.rol === 'ct';
  const misCategorias = perfil?.categorias_asignadas || [];

  // --- RESPONSIVE STATE ---
  const esMovil = useEsMovil();

  const obtenerFechaLocal = () => {
    const hoy = new Date();
    return `${hoy.getFullYear()}-${String(hoy.getMonth() + 1).padStart(2, '0')}-${String(hoy.getDate()).padStart(2, '0')}`;
  };

  const [vista, setVista] = useState('tomar'); 
  const [categoria, setCategoria] = useState('Primera');
  const nuevoPedido = useUltimoPedido();
  const [fecha, setFecha] = useState(obtenerFechaLocal());
  const [cargando, setCargando] = useState(false);

  const [jugadores, setJugadores] = useState([]);
  const [historial, setHistorial] = useState([]); 
  
  const [lesiones, setLesiones] = useState([]);
  const [asistenciasHoy, setAsistenciasHoy] = useState({});
  const [notasHoy, setNotasHoy] = useState({});

  /* Sólo las categorías con plantel hoy: acá se toma asistencia, y una
     división sin jugadores no tiene a quién pasarle lista. */
  const { categorias: categoriasMostrar } = useCategorias({
    asignadas: misCategorias,
  });

  /* Auto-seleccionar una categoría que exista de verdad. El estado arranca
     en 'Primera' por defecto, y si el club no tiene esa división la pantalla
     quedaba con el selector en una categoría vacía y sin nadie a quien pasar
     lista. Ahora cae en la primera disponible. */
  useEffect(() => {
    if (categoriasMostrar.length > 0 && !categoriasMostrar.includes(categoria)) {
      setCategoria(categoriasMostrar[0]);
    }
  }, [categoriasMostrar, categoria]);

  useEffect(() => {
    if (!esJugador && categoria && clubId) {
      cargarBaseDatos();
    }
  }, [categoria, clubId, esJugador]);

  useEffect(() => {
    if (jugadores.length > 0) {
      const asistFecha = historial.filter(h => h.fecha === fecha);
      const asisInit = {};
      const notasInit = {};
      
      jugadores.forEach(j => {
        const reg = asistFecha.find(a => String(a.jugador_id) === String(j.id));
        if (reg) {
          asisInit[j.id] = reg.estado;
          notasInit[j.id] = reg.notas || '';
          return;
        }
        /* Si la Enfermería lo tiene de baja ese día, ya viene marcado como
           lesionado: no hay que acordarse de cambiarlo uno por uno, y así el
           día no le cuenta como falta. */
        const fisico = disponibilidadDe(lesiones, j.id, fecha);
        asisInit[j.id] = fisico.lesion ? ASISTENCIA_LESIONADO : 'presente';
        notasInit[j.id] = fisico.lesion ? (fisico.detalle || '') : '';
      });
      
      setAsistenciasHoy(asisInit);
      setNotasHoy(notasInit);
    }
  }, [fecha, historial, jugadores, lesiones]);

  const cargarBaseDatos = async () => {
    // Seguridad adicional: Si es CT y trata de forzar una categoría no permitida, abortamos
    if (esCT && misCategorias.length > 0 && !misCategorias.includes(categoria)) return;

    /* Si se cambia de categoría mientras carga, la respuesta de la anterior
       no puede quedar en pantalla: se guardaría la lista de Primera como
       asistencia de Tercera. */
    const vigente = nuevoPedido();
    setCargando(true);
    try {
      // 1) roster principal
      const { data: jubs } = await supabase
        .from('jugadores')
        .select('*')
        .eq('club_id', clubId)
        .eq('categoria', categoria)
        .order('apellido');
      /* Los dados de baja no se listan para pasar lista: si no, todos los días
         aparecen como ausentes y ensucian el porcentaje del plantel. Su
         historial de asistencias anterior sigue estando en `historial`. */
      let jugadoresLista = soloActivos(jubs);

      // 2) historial completo
      /* Las lesiones abiertas del club: definen quién viene premarcado como
         lesionado y se descuentan del cálculo de presentismo. */
      const { data: les, error: errLes } = await supabase
        .from('lesiones').select('*').eq('club_id', clubId);
      if (errLes) console.warn('Presentismo sin datos de lesiones:', errLes.message);
      if (!vigente()) return;
      setLesiones(les || []);

      /* PostgREST corta toda respuesta en 1000 filas sin avisar, y el
         .limit(100000) que había acá no lo cambia. Con el historial ordenado
         por fecha, lo que se perdía era lo MÁS NUEVO: el calendario mostraba
         los últimos días con filas a medias (un "0 de 4" donde había 19
         registros) y los siguientes, vacíos. Se lee por páginas, con `id` de
         desempate para que el OFFSET no repita ni pierda filas. */
      const histAll = await fetchPaginado(() =>
        supabase
          .from('asistencias')
          .select('*')
          .eq('club_id', clubId)
          .eq('categoria', categoria)
          .order('fecha', { ascending: true })
          .order('id', { ascending: true })
      );

      if (!vigente()) return;
      setHistorial(histAll);

      // 3) asistencias del día actual
      const { data: histHoy } = await supabase
        .from('asistencias')
        .select('jugador_id')
        .eq('club_id', clubId)
        .eq('categoria', categoria)
        .eq('fecha', fecha);

      const idsHoy = (histHoy || []).map(h => String(h.jugador_id));
      const faltantes = idsHoy.filter(id => !jugadoresLista.some(j => String(j.id) === id));

      // 4) jugadores extras que asistieron
      if (faltantes.length > 0) {
        const { data: extras } = await supabase
          .from('jugadores')
          .select('*')
          .in('id', faltantes)
          .order('apellido');

        /* Estos SÍ entran aunque estén de baja: ya tienen la asistencia
           cargada ese día, y esconderlos borraría un dato real del pasado. */
        jugadoresLista = jugadoresLista.concat(extras || []);
      }

      if (!vigente()) return;
      setJugadores(jugadoresLista);
    } catch {
      if (vigente()) showToast("Error al cargar datos", "error");
    } finally {
      if (vigente()) setCargando(false);
    }
  };

  const guardarAsistencia = async () => {
    setCargando(true);
    try {
      const recordsToInsert = jugadores.map(j => ({
        club_id: clubId, 
        jugador_id: j.id,
        estado: asistenciasHoy[j.id] || 'presente',
        categoria: categoria,
        fecha: fecha,
        // Si estaba presente, limpiamos las notas por las dudas
        notas: (asistenciasHoy[j.id] && asistenciasHoy[j.id] !== 'presente') ? (notasHoy[j.id] || '') : ''
      }));

      const { error } = await supabase
        .from('asistencias')
        .upsert(recordsToInsert, { 
          onConflict: 'club_id,jugador_id,fecha' 
        });

      if (error) throw error;

      showToast("Asistencia guardada correctamente.", "success");
      cargarBaseDatos();

    } catch (err) {
      console.error("Error completo:", err);
      /* El CHECK de `estado` es el error típico después de sumar 'lesionado':
         la planilla se guarda con un upsert de TODOS los jugadores del día,
         así que un solo lesionado bloquea el guardado de la lista entera. */
      const esCheckDeEstado = err?.code === '23514'
        || /asistencias_estado_check|check constraint/i.test(err?.message || '');
      showToast(esCheckDeEstado
        ? 'La base todavía no acepta el estado "lesionado": hay que correr la migración 20260912160000_asistencias_estado_lesionado.sql en Supabase.'
        : "Error al guardar: " + err.message, "error");
    } finally {
      setCargando(false);
    }
  };

  /* `cuentaComoPresente` recibe el estado; estos filtros pasan el registro. */
  const cuentaComoPresente2 = (h) => cuentaComoPresente(h.estado);

  const stats = useMemo(() => {
    if (historial.length === 0 || jugadores.length === 0) return null;

    const añoActual = fecha.substring(0, 4);
    const mesActual = fecha.substring(5, 7);

    const histAnual = historial.filter(h => h.fecha.startsWith(añoActual));
    const histMensual = historial.filter(h => h.fecha.startsWith(`${añoActual}-${mesActual}`));

    const diasUnicosMes = new Set(histMensual.map(h => h.fecha)).size;
    /* Los días con el jugador lesionado no entran en la cuenta: no son una
       falta suya. Antes, dos meses de lesión le dejaban el presentismo en el
       piso, y ese mismo número es el que pesa 45% en la sugerencia de la
       CITACIÓN: el que volvía de una lesión larga quedaba sin convocatorias
       por algo que no eligió. */
    const rankingMensual = jugadores.map(j => {
      const todos = histMensual.filter(h => String(h.jugador_id) === String(j.id));
      const asistJ = todos.filter(a => cuentaParaPresentismo(a.estado));
      const pres = asistJ.filter(a => cuentaComoPresente(a.estado)).length;
      const diasLesionado = todos.length - asistJ.length;
      return {
        id: j.id,
        nombre: `${j.apellido}, ${j.nombre}`,
        total: asistJ.length,
        presentes: pres,
        diasLesionado,
        porc: asistJ.length > 0 ? Math.round((pres / asistJ.length) * 100) : 0,
        estadoGral: asistJ.slice(-3).every(a => a.estado === 'ausente') && asistJ.length >= 3 ? 'desertor' : 'ok'
      };
    }).sort((a, b) => a.nombre.localeCompare(b.nombre));   // A→Z (antes quedaba al revés)

    const computablesMes = histMensual.filter(h => cuentaParaPresentismo(h.estado));
    const presentesMes = computablesMes.filter(cuentaComoPresente2).length;
    const promedioMensual = computablesMes.length > 0 ? Math.round((presentesMes / computablesMes.length) * 100) : 0;

    const computablesAnual = histAnual.filter(h => cuentaParaPresentismo(h.estado));
    const presentesAnual = computablesAnual.filter(cuentaComoPresente2).length;
    const promedioAnual = computablesAnual.length > 0 ? Math.round((presentesAnual / computablesAnual.length) * 100) : 0;

    const mesesMap = {};
    histAnual.forEach(h => {
      const objFecha = new Date(h.fecha + 'T12:00:00');
      const mesNombre = objFecha.toLocaleString('es-ES', { month: 'short' }).toUpperCase();
      if (!cuentaParaPresentismo(h.estado)) return;
      if (!mesesMap[mesNombre]) mesesMap[mesNombre] = { name: mesNombre, total: 0, presentes: 0 };
      mesesMap[mesNombre].total++;
      if (cuentaComoPresente(h.estado)) mesesMap[mesNombre].presentes++;
    });
    const dataMeses = Object.values(mesesMap).map(m => ({ ...m, porcentaje: m.total > 0 ? Math.round((m.presentes / m.total) * 100) : 0 }));

    const top10Anual = jugadores.map(j => {
      const asistJ = histAnual.filter(h => String(h.jugador_id) === String(j.id) && cuentaParaPresentismo(h.estado));
      const pres = asistJ.filter(a => cuentaComoPresente(a.estado)).length;
      return {
        nombre: `${j.apellido}, ${j.nombre.substring(0,1)}.`,
        porc: asistJ.length > 0 ? Math.round((pres / asistJ.length) * 100) : 0
      };
    }).sort((a, b) => b.porc - a.porc).slice(0, 10);

    return { 
      mes: { promedio: promedioMensual, diasCargados: diasUnicosMes, ranking: rankingMensual },
      año: { promedio: promedioAnual, dataMeses, top10: top10Anual }
    };

  }, [historial, jugadores, fecha]);

  /* El mes visto por plantel. Va aparte de `stats`, que mira por jugador:
     son dos preguntas distintas y se calculan distinto. */
  const resumenMes = useMemo(
    () => resumirMesPorDia(historial, claveMes(fecha)),
    [historial, fecha]
  );

  if (esJugador) return <div style={{ textAlign: 'center', padding: '50px' }}><Icono nombre="prohibido" size="1.2em" relleno="propio" style={{ marginRight: 6 }} />ACCESO RESTRINGIDO</div>;


  if (moderna) {
    return (
      <PresentismoModerno v={{
        categoria, setCategoria, categoriasMostrar, fecha, setFecha, vista, setVista, cargando, jugadores, asistenciasHoy, setAsistenciasHoy,
        notasHoy, setNotasHoy, guardarAsistencia, stats, resumenMes, claveMes, esMovil, fisicoDe: (j) => disponibilidadDe(lesiones, j.id, fecha),
      }} />
    );
  }

  return (
    <div style={{ maxWidth: '1100px', margin: '0 auto', animation: 'fadeIn 0.3s', paddingBottom: '80px' }}>
      
      <div className="bento-card" style={{ marginBottom: '20px', background: 'var(--panel)', border: '1px solid var(--border)' }}>
        <div style={{ display: 'flex', flexDirection: esMovil ? 'column' : 'row', justifyContent: 'space-between', alignItems: esMovil ? 'flex-start' : 'center', flexWrap: 'wrap', gap: '20px' }}>
          <div>
            <div className="stat-label">OPERACIONES • PRESENTISMO</div>
            <h2 style={{ margin: 0, fontSize: '1.8rem', color: 'var(--accent)' }}>{categoria.toUpperCase()}</h2>
          </div>
          
          <div style={{ display: 'flex', gap: '15px', flexWrap: 'wrap', width: esMovil ? '100%' : 'auto' }}>
            <div style={{ display: 'flex', flexDirection: 'column', gap: '5px', flex: esMovil ? '1 1 100%' : 'auto' }}>
              <span style={{ fontSize: '0.65rem', color: 'var(--text-dim)', fontWeight: 'bold' }}>CATEGORÍA</span>
              <select value={categoria} onChange={(e) => setCategoria(e.target.value)} style={{...selectStyle, width: '100%'}}>
                {categoriasMostrar.map(cat => (
                  <option key={cat} value={cat}>{cat}</option>
                ))}
              </select>
            </div>

            <div style={{ display: 'flex', flexDirection: 'column', gap: '5px', flex: esMovil ? '1 1 100%' : 'auto' }}>
              <span style={{ fontSize: '0.65rem', color: 'var(--text-dim)', fontWeight: 'bold' }}>FECHA A GESTIONAR</span>
              <input type="date" value={fecha} onChange={(e) => setFecha(e.target.value)} style={{...selectStyle, width: '100%'}} />
            </div>
          </div>
        </div>

        <div style={{ display: 'flex', flexWrap: 'wrap', gap: '10px', marginTop: '20px', background: 'var(--bg)', padding: '5px', borderRadius: '10px', border: '1px solid var(--border)' }}>
          <button onClick={() => setVista('tomar')} style={{ ...tabBtn, background: vista === 'tomar' ? 'var(--accent)' : 'transparent', color: vista === 'tomar' ? '#000' : 'var(--text-dim)' }}><Icono nombre="nota" size="1.2em" relleno="propio" style={{ marginRight: 6 }} />PASAR LISTA</button>
          <button onClick={() => setVista('mensual')} style={{ ...tabBtn, background: vista === 'mensual' ? '#3b82f6' : 'transparent', color: vista === 'mensual' ? '#fff' : 'var(--text-dim)' }}><Icono nombre="calendario" size="1.2em" relleno="propio" style={{ marginRight: 6 }} />RESUMEN</button>
          <button onClick={() => setVista('anual')} style={{ ...tabBtn, background: vista === 'anual' ? '#a855f7' : 'transparent', color: vista === 'anual' ? '#fff' : 'var(--text-dim)' }}><Icono nombre="grafico" size="1.2em" relleno="propio" style={{ marginRight: 6 }} />DASHBOARD</button>
        </div>
      </div>

      {cargando ? (
        <div style={{ textAlign: 'center', padding: '50px', color: 'var(--accent)' }}><Icono nombre="cargando" size="1.2em" girar style={{ marginRight: 8 }} />Sincronizando datos...</div>
      ) : (
        <>
          {vista === 'tomar' && (
            <div className="bento-card">
              <div style={{ display: 'flex', justifyContent: 'space-between', alignItems: 'center', marginBottom: '20px' }}>
                <span style={{ fontSize: '0.9rem', color: 'var(--text-dim)' }}>
                  Planilla del <strong>{fecha.split('-').reverse().join('/')}</strong>
                </span>
                <span style={{ background: 'var(--panel)', padding: '4px 10px', borderRadius: '20px', fontSize: '0.75rem', fontWeight: 'bold' }}>
                  {jugadores.length} JUGADORES
                </span>
              </div>
              
              {esMovil ? (
                // 📱 VERSIÓN MÓVIL: Tarjetas
                <div style={{ display: 'flex', flexDirection: 'column', gap: '15px' }}>
                  {jugadores.map(j => (
                    <div key={j.id} style={{ background: 'var(--panel)', padding: '15px', borderRadius: '8px', border: '1px solid var(--border)' }}>
                      <div style={{ fontWeight: 'bold', fontSize: '1.1rem', marginBottom: '10px', borderBottom: '1px solid var(--border)', paddingBottom: '8px' }}>
                        {j.apellido}, {j.nombre}
                      </div>
                      <div style={{ marginBottom: asistenciasHoy[j.id] !== 'presente' ? '10px' : '0' }}>
                        <span style={{ fontSize: '0.65rem', color: 'var(--text-dim)', display: 'block', marginBottom: '5px' }}>ESTADO</span>
                        <select 
                          value={asistenciasHoy[j.id] || 'presente'} 
                          onChange={(e) => setAsistenciasHoy({...asistenciasHoy, [j.id]: e.target.value})} 
                          style={{ 
                            ...inputStyle, 
                            width: '100%',
                            padding: '12px',
                            background: asistenciasHoy[j.id] === 'presente' ? '#064e3b' : asistenciasHoy[j.id] === 'ausente' ? '#7f1d1d' : asistenciasHoy[j.id] === 'tarde' ? '#854d0e' : asistenciasHoy[j.id] === 'lesionado' ? '#4c1d95' : '#1e3a8a' 
                          }}
                        >
                          <option value="presente">PRESENTE</option>
                          <option value="ausente">AUSENTE</option>
                          <option value="tarde">TARDE</option>
                          <option value="justificado">JUSTIF.</option>
                          <option value="lesionado">LESIONADO</option>
                        </select>
                      </div>
                      
                      {/* CAJA DE TEXTO CONDICIONAL PARA MÓVIL */}
                      {(asistenciasHoy[j.id] && asistenciasHoy[j.id] !== 'presente') && (
                        <div style={{ animation: 'fadeIn 0.2s ease-in-out' }}>
                          <span style={{ fontSize: '0.65rem', color: 'var(--text-dim)', display: 'block', marginBottom: '5px' }}>OBSERVACIONES (Motivo)</span>
                          <input 
                            type="text" 
                            value={notasHoy[j.id] || ''} 
                            onChange={(e) => setNotasHoy({...notasHoy, [j.id]: e.target.value})} 
                            style={{ background: 'rgba(255,255,255,0.03)', border: '1px solid var(--border)', borderRadius: '6px', padding: '12px', color: 'var(--text)', fontSize: '0.9rem', width: '100%', outline: 'none' }} 
                            placeholder="Ej: Problemas familiares..." 
                          />
                        </div>
                      )}
                    </div>
                  ))}
                </div>
              ) : (
                // 💻 VERSIÓN DESKTOP: Tabla
                <div className="table-wrapper">
                  <table style={{ width: '100%', textAlign: 'left' }}>
                    <thead>
                      <tr style={{ color: 'var(--text-dim)', fontSize: '0.75rem', background: 'var(--panel)' }}>
                        <th style={{ padding: '10px' }}>JUGADOR</th>
                        <th style={{ padding: '10px', width: '20%' }}>ESTADO</th>
                        <th style={{ padding: '10px', width: '40%' }}>OBSERVACIONES</th>
                      </tr>
                    </thead>
                    <tbody>
                      {jugadores.map(j => (
                        <tr key={j.id} style={{ borderBottom: '1px solid var(--border)' }}>
                          <td style={{ padding: '12px 10px', fontWeight: 'bold' }}>{j.apellido}, {j.nombre}</td>
                          <td style={{ padding: '5px 10px' }}>
                            <select 
                              value={asistenciasHoy[j.id] || 'presente'} 
                              onChange={(e) => setAsistenciasHoy({...asistenciasHoy, [j.id]: e.target.value})} 
                              style={{ 
                                ...inputStyle, 
                                width: '100%',
                                background: asistenciasHoy[j.id] === 'presente' ? '#064e3b' : asistenciasHoy[j.id] === 'ausente' ? '#7f1d1d' : asistenciasHoy[j.id] === 'tarde' ? '#854d0e' : asistenciasHoy[j.id] === 'lesionado' ? '#4c1d95' : '#1e3a8a' 
                              }}
                            >
                              <option value="presente">PRESENTE</option>
                              <option value="ausente">AUSENTE</option>
                              <option value="tarde">TARDE</option>
                              <option value="justificado">JUSTIF.</option>
                              <option value="lesionado">LESIONADO</option>
                            </select>
                          </td>
                          <td style={{ padding: '5px 10px' }}>
                            {/* CAJA DE TEXTO CONDICIONAL PARA ESCRITORIO */}
                            {(asistenciasHoy[j.id] && asistenciasHoy[j.id] !== 'presente') ? (
                              <input 
                                type="text" 
                                value={notasHoy[j.id] || ''} 
                                onChange={(e) => setNotasHoy({...notasHoy, [j.id]: e.target.value})} 
                                style={{ background: 'rgba(255,255,255,0.03)', border: '1px solid var(--border)', borderRadius: '6px', padding: '8px', color: 'var(--text)', fontSize: '0.8rem', width: '100%', outline: 'none', animation: 'fadeIn 0.2s ease-in-out' }} 
                                placeholder="Indicar motivo..." 
                              />
                            ) : (
                              <div style={{ color: 'var(--text-dim)', fontSize: '0.8rem', padding: '8px', textAlign: 'center' }}>
                                —
                              </div>
                            )}
                          </td>
                        </tr>
                      ))}
                    </tbody>
                  </table>
                </div>
              )}

              <button onClick={guardarAsistencia} className="btn-action" style={{ marginTop: '20px', width: '100%', padding: '15px', fontSize: '1.1rem' }}>
                <Icono nombre="guardar" size="1.2em" relleno="propio" style={{ marginRight: 6 }} />GUARDAR PLANILLA DEL DÍA
              </button>
            </div>
          )}

          {vista === 'mensual' && (
            <div style={{ marginBottom: 20 }}>
              <CalendarioAsistencia
                resumen={resumenMes}
                mesISO={claveMes(fecha)}
                fechaActiva={fecha}
                onElegirDia={setFecha}
                onCambiarMes={setFecha}
                esMovil={esMovil}
              />
            </div>
          )}

          {vista === 'mensual' && stats && (
            <div className="bento-card" style={{ borderTop: '3px solid #3b82f6' }}>
              <div style={{ display: 'flex', justifyContent: 'space-between', alignItems: 'center', marginBottom: '20px' }}>
                <h3 style={{ margin: 0, color: '#3b82f6' }}>JUGADOR POR JUGADOR ({fecha.substring(5,7)}/{fecha.substring(0,4)})</h3>
                {esMovil && <span style={{fontSize: '0.65rem', color: 'var(--text-dim)'}}><Icono nombre="avanzar" size="1.2em" relleno="propio" style={{ marginRight: 6 }} />Deslizá la tabla</span>}
              </div>
              
              <div style={{ display: 'grid', gridTemplateColumns: 'repeat(auto-fit, minmax(min(140px, 100%), 1fr))', gap: '15px', marginBottom: '30px' }}>
                <div style={{ background: 'var(--panel)', padding: '15px', borderRadius: '8px', border: '1px solid var(--border)', textAlign: 'center' }}>
                  <div style={{ fontSize: '2rem', fontWeight: 900, color: '#3b82f6' }}>{stats.mes.promedio}%</div>
                  <div className="stat-label">PROMEDIO MES</div>
                </div>
                <div style={{ background: 'var(--panel)', padding: '15px', borderRadius: '8px', border: '1px solid var(--border)', textAlign: 'center' }}>
                  <div style={{ fontSize: '2rem', fontWeight: 900 }}>{stats.mes.diasCargados}</div>
                  <div className="stat-label">DÍAS COMPUTADOS</div>
                </div>
              </div>

              <div className="table-wrapper custom-scroll" style={{ overflowX: 'auto' }}>
                <table style={{ width: '100%', minWidth: '400px' }}>
                  <thead>
                    <tr style={{ background: 'var(--panel)' }}>
                      <th style={{ padding: '10px', textAlign: 'left', color: 'var(--text-dim)', fontSize: '0.75rem' }}>JUGADOR</th>
                      <th style={{ padding: '10px', textAlign: 'center', color: 'var(--text-dim)', fontSize: '0.75rem' }}>% MES</th>
                      <th style={{ padding: '10px', textAlign: 'center', color: 'var(--text-dim)', fontSize: '0.75rem' }}>ASISTENCIAS</th>
                      <th style={{ padding: '10px', textAlign: 'center', color: 'var(--text-dim)', fontSize: '0.75rem' }}>ESTADO</th>
                    </tr>
                  </thead>
                  <tbody>
                    {stats.mes.ranking.map(j => (
                      <tr key={j.id} style={{ borderBottom: '1px solid var(--border)' }}>
                        <td style={{ padding: '12px 10px', fontWeight: 'bold' }}>{j.nombre}</td>
                        <td style={{ textAlign: 'center', fontWeight: 900, color: j.porc < 70 && j.total > 0 ? '#ef4444' : 'var(--text)' }}>
                          {j.total > 0 ? `${j.porc}%` : '-'}
                        </td>
                        <td style={{ textAlign: 'center', fontSize: '0.8rem', color: 'var(--text-dim)' }}>
                          {j.presentes} / {j.total}
                        </td>
                        <td style={{ textAlign: 'center' }}>
                          {j.estadoGral === 'desertor' ? (
                            <span style={{ background: '#7f1d1d', color: '#ffffff', padding: '4px 8px', borderRadius: '4px', fontSize: '0.65rem', fontWeight: 800 }}><Icono nombre="bandera" size="1.2em" relleno="propio" style={{ marginRight: 6 }} />DESERCIÓN (+3 FALTAS)</span>
                          ) : j.porc === 100 && j.total > 0 ? (
                            <span style={{ background: 'rgba(0, 255, 136, 0.1)', color: 'var(--accent)', padding: '4px 8px', borderRadius: '4px', fontSize: '0.65rem', fontWeight: 800, border: '1px solid rgba(0, 255, 136, 0.3)' }}><Icono nombre="estrella" size="1.2em" relleno="propio" style={{ marginRight: 6 }} />PERFECTA</span>
                          ) : (
                            <span style={{ color: 'var(--text-dim)', fontSize: '0.7rem' }}>Activo</span>
                          )}
                        </td>
                      </tr>
                    ))}
                  </tbody>
                </table>
              </div>
            </div>
          )}

          {vista === 'anual' && stats && (
            <div style={{ display: 'grid', gridTemplateColumns: 'repeat(auto-fit, minmax(min(300px, 100%), 1fr))', gap: '20px' }}>
              
              <div className="bento-card" style={{ display: 'flex', justifyContent: 'space-around', gridColumn: '1 / -1', textAlign: 'center', borderTop: '3px solid #a855f7' }}>
                <div>
                  <div style={{ fontSize: '2.5rem', fontWeight: 900, color: '#a855f7' }}>{stats.año.promedio}%</div>
                  <div className="stat-label">COMPROMISO ANUAL ({fecha.substring(0,4)})</div>
                </div>
              </div>

              <div className="bento-card" style={{ height: '300px' }}>
                 <div className="stat-label" style={{ marginBottom:'15px' }}>EVOLUCIÓN MES A MES</div>
                 <ResponsiveContainer width="100%" height="100%">
                    <LineChart data={stats.año.dataMeses} margin={{ left: -20, right: 10 }}>
                      <CartesianGrid stroke="var(--border)" vertical={false}/>
                      <XAxis dataKey="name" stroke="var(--text-dim)" fontSize={10}/>
                      <YAxis hide domain={[0,100]}/>
                      <Tooltip contentStyle={{background:'var(--panel)', border:'var(--border)', borderRadius:'8px'}}/>
                      <Line type="monotone" dataKey="porcentaje" stroke="#a855f7" strokeWidth={4} dot={{fill:'#a855f7', strokeWidth: 2}}/>
                    </LineChart>
                 </ResponsiveContainer>
              </div>

              <div className="bento-card" style={{ height: '300px' }}>
                 <div className="stat-label" style={{ marginBottom:'15px' }}>TOP 10 ASISTENCIA (AÑO)</div>
                 <ResponsiveContainer width="100%" height="100%">
                    <BarChart data={stats.año.top10} layout="vertical" margin={{ left: 30, right: 10 }}>
                      <XAxis type="number" hide domain={[0, 100]} />
                      <YAxis dataKey="nombre" type="category" stroke="var(--text-dim)" fontSize={10} width={80} />
                      <Tooltip cursor={{fill: 'var(--hover)'}} contentStyle={{ background: 'var(--panel)', border: '1px solid var(--border)', borderRadius:'8px' }} />
                      <Bar dataKey="porc" radius={[0, 4, 4, 0]} barSize={14}>
                         {stats.año.top10.map((entry, index) => (
                          <Cell key={index} fill={entry.porc >= 85 ? 'var(--accent)' : '#a855f7'} />
                         ))}
                      </Bar>
                    </BarChart>
                 </ResponsiveContainer>
              </div>

            </div>
          )}
          
          {(vista === 'mensual' || vista === 'anual') && !stats && (
            <div className="bento-card" style={{ textAlign: 'center', padding: '50px', color: 'var(--text-dim)' }}>
               No hay datos suficientes registrados para mostrar este reporte.
            </div>
          )}
        </>
      )}
    </div>
  );
}

const tabBtn = { padding: '10px 15px', border: 'none', borderRadius: '8px', cursor: 'pointer', fontSize: '0.8rem', fontWeight: '900', transition: '0.2s', flex: '1 1 auto', textAlign: 'center' };
const selectStyle = { padding: '10px 15px', background: 'var(--panel)', color: 'var(--text)', border: '1px solid var(--border)', borderRadius: '8px', fontWeight: 'bold', outline: 'none' };
const inputStyle = { padding: '8px', borderRadius: '6px', border: 'none', fontWeight: 'bold', color: 'var(--text)', outline: 'none', cursor: 'pointer' };

export default Presentismo;
