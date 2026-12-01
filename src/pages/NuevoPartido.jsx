import React, { useState, useEffect, useMemo } from 'react';
import { useConfigClub, segunClub } from '../club/useConfigClub';
import { useNavigate } from 'react-router-dom';
import { supabase } from '../supabase';
import { disponibilidadDe } from '../utils/disponibilidad';
import { soloActivos } from '../utils/plantelActivo';
import { Icono } from '../iconos';
import { useVistaModerna } from '../ui/vista';
import NuevoPartidoModerno from '../ui/pantallas/NuevoPartidoModerno';

/* Comparación de nombres de equipo tolerante a mayúsculas, espacios y acentos.
   Distintas pantallas resuelven el nombre del club por caminos distintos
   (localStorage, tabla clubes, nombre_propio del fixture), así que nunca
   comparamos strings crudos. */
const normalizarNombre = (v) => String(v || '')
  .normalize('NFD').replace(/[\u0300-\u036f]/g, '')
  .trim().toLowerCase().replace(/\s+/g, ' ');

/* La convocatoria que deja la pantalla de CITACIÓN vive en `partidos.plantilla`
   y puede venir como jsonb o como texto, según cómo la haya escrito la app. */
const parsePlantillaGuardada = (partido) => {
  try {
    const pl = typeof partido?.plantilla === 'string' ? JSON.parse(partido.plantilla) : partido?.plantilla;
    return Array.isArray(pl) ? pl.filter(x => x && x.id_jugador != null) : [];
  } catch { return []; }
};

function NuevoPartido() {
  const navigate = useNavigate();
  const clubId = localStorage.getItem('club_id');

  // Nombre de MI club: se resuelve en runtime (localStorage -> tabla clubes -> fixture).
  // No usamos un default tipo 'MI EQUIPO' porque nunca matchea contra lo que
  // guarda Torneos.jsx en nombre_propio y hacía desaparecer todo el fixture.
  const [miClub, setMiClub] = useState(localStorage.getItem('mi_club') || '');
  const [verTodosPendientes, setVerTodosPendientes] = useState(false);

  // DATOS RELACIONALES
  const [rivalesBD, setRivalesBD] = useState([]);
  const [torneosBD, setTorneosBD] = useState([]);
  const [jugadoresBD, setJugadoresBD] = useState([]);
  const [partidosPendientes, setPartidosPendientes] = useState([]); // todos los pendientes del torneo
  
  const [rivalSeleccionado, setRivalSeleccionado] = useState(null);

  // ESTADO DEL FORMULARIO
  const [formData, setFormData] = useState({
    id: null, 
    fecha: new Date().toISOString().split('T')[0],
    horario: new Date().toTimeString().substring(0, 5),
    lugar: '',
    torneo_id: '', 
    categoria: '', 
    jornada: '',
    condicion: 'Local',
    rival_id: '',
    competicion: '' 
  });

  // ESTADOS DE CONVOCATORIA
  const [seleccion, setSeleccion] = useState({});
  const [citadosPrecargados, setCitadosPrecargados] = useState(0);
  const [lesiones, setLesiones] = useState([]);
  const [filtroVerCategoria, setFiltroVerCategoria] = useState('TODOS');
  const [ordenCriterio, setOrdenCriterio] = useState('dorsal');
  const [ordenDireccion, setOrdenDireccion] = useState('asc');
  const [vistaJugadores, setVistaJugadores] = useState('lista');
  const [isSubmitting, setIsSubmitting] = useState(false);

  useEffect(() => {
    async function fetchDatosRelacionales() {
      if (!clubId) return;
      
      const { data: rivales } = await supabase.from('rivales').select('*').eq('club_id', clubId).order('nombre', { ascending: true });
      if (rivales) setRivalesBD(rivales);

      const { data: torneos } = await supabase.from('torneos').select('*').eq('club_id', clubId).order('nombre', { ascending: true });
      if (torneos) setTorneosBD(torneos);

      /* Las lesiones abiertas, para avisar si se convoca a alguien que está
         de baja. Si la tabla todavía no existe, se sigue sin avisos. */
      const { data: les, error: errLes } = await supabase.from('lesiones')
        .select('*').eq('club_id', clubId).neq('estado', 'alta');
      if (errLes) console.warn('Nuevo Partido sin datos de lesiones:', errLes.message);
      setLesiones(les || []);

      const { data: jugadores } = await supabase.from('jugadores').select('*').eq('club_id', clubId);
      // Un jugador dado de baja no se puede convocar: no está más en el club.
      if (jugadores) setJugadoresBD(soloActivos(jugadores));

      // Resolver el nombre real del club si no está en localStorage
      if (!localStorage.getItem('mi_club')) {
        try {
          const { data: club } = await supabase.from('clubes').select('nombre').eq('id', clubId).maybeSingle();
          if (club?.nombre) {
            setMiClub(club.nombre);
            localStorage.setItem('mi_club', club.nombre);
          }
        } catch (e) {
          console.warn('No se pudo resolver el nombre del club:', e);
        }
      }
    }
    fetchDatosRelacionales();
  }, [clubId]);

  /* ── ¿Este partido del fixture es MÍO o es un cruce entre otros dos equipos? ──
     Torneos.jsx guarda los cruces ajenos con nombre_propio = nombre de un equipo
     de la tabla `rivales`. Ese es el criterio fuerte y no depende de localStorage. */
  const nombresRivales = useMemo(
    () => new Set(rivalesBD.map(r => normalizarNombre(r.nombre)).filter(Boolean)),
    [rivalesBD]
  );

  const esMiPartido = useMemo(() => (p) => {
    const propio = normalizarNombre(p.nombre_propio);
    const mio = normalizarNombre(miClub);

    if (!propio) return true;                       // partidos viejos sin nombre_propio
    if (mio && propio === mio) return true;         // coincide con mi club
    if (mio && normalizarNombre(p.rival) === mio) return true; // yo figuro como visitante

    // Si el "local" es un equipo cargado en `rivales`, es un cruce ajeno.
    if (nombresRivales.has(propio)) return false;

    // No lo pudimos identificar como ajeno: lo mostramos (mejor de más que de menos).
    return true;
  }, [miClub, nombresRivales]);

  const partidosTorneo = useMemo(
    () => (verTodosPendientes ? partidosPendientes : partidosPendientes.filter(esMiPartido)),
    [partidosPendientes, verTodosPendientes, esMiPartido]
  );

  const ocultosPorFiltro = partidosPendientes.length - partidosPendientes.filter(esMiPartido).length;

  // CARGAR PARTIDOS PENDIENTES AL ELEGIR TORNEO
  const handleSeleccionarTorneo = async (e) => {
    const idTorneo = e.target.value;
    const torneoObj = torneosBD.find(t => t.id === idTorneo);
    const nuevaCategoria = torneoObj ? torneoObj.categoria : '';
    
    // Resetear formulario parcial
    setFormData(prev => ({
      ...prev, 
      torneo_id: idTorneo,
      categoria: nuevaCategoria,
      competicion: torneoObj ? (torneoObj.tipo || 'Oficial') : '',
      id: null,
      rival_id: '',
      jornada: ''
    }));
    setRivalSeleccionado(null);

    if (torneoObj && categoriasDisponibles.includes(nuevaCategoria)) {
      setFiltroVerCategoria(nuevaCategoria); 
    }

    // Traer fixture pendiente
    if (idTorneo) {
      const { data } = await supabase
        .from('partidos')
        .select('*')
        .eq('club_id', clubId)
        .eq('torneo_id', idTorneo)
        .eq('estado', 'Pendiente')
        .order('jornada', { ascending: true });
      // Guardamos TODOS los pendientes; el filtrado de "mis partidos" se hace
      // en un useMemo para poder desactivarlo desde la UI si algo no matchea.
      setPartidosPendientes(data || []);
      setVerTodosPendientes(false);
    } else {
      setPartidosPendientes([]);
      setVerTodosPendientes(false);
    }
  };

  // CARGAR DATOS SI ELIGE UN PARTIDO YA PROGRAMADO
  const handleSeleccionarPartidoProgramado = (e) => {
    const pId = e.target.value;
    if (!pId) {
      // Vuelve a modo "Partido Libre"
      setFormData(prev => ({
        ...prev, id: null, rival_id: '', jornada: '', fecha: new Date().toISOString().split('T')[0], condicion: 'Local'
      }));
      setRivalSeleccionado(null);
      setCitadosPrecargados(0);
      return;
    }

    const partido = partidosTorneo.find(p => p.id === pId);
    if (partido) {
      setFormData(prev => ({
        ...prev,
        id: partido.id,
        rival_id: partido.rival_id,
        jornada: partido.jornada || '',
        fecha: partido.fecha || new Date().toISOString().split('T')[0],
        condicion: partido.condicion || 'Local',
        horario: partido.horario || prev.horario,
        lugar: partido.lugar || prev.lugar
      }));
      const rivalObj = rivalesBD.find(r => r.id === partido.rival_id);
      setRivalSeleccionado(rivalObj || null);

      /* Si la CITACIÓN ya dejó la convocatoria cargada, la traemos tildada.
         Es un punto de partida, no una decisión cerrada: acá se confirma o se
         cambia si hubo alguna baja de último momento. */
      const citados = parsePlantillaGuardada(partido);
      if (citados.length > 0) {
        setSeleccion(prev => {
          const base = { ...prev };
          citados.forEach(c => {
            base[c.id_jugador] = { convocado: true, titular: !!c.titular };
          });
          return base;
        });
      }
      setCitadosPrecargados(citados.length);
    }
  };

  const handleSeleccionarRival = (e) => {
    const idSeleccionado = e.target.value;
    const rivalObj = rivalesBD.find(r => r.id === idSeleccionado);
    setFormData({ ...formData, rival_id: idSeleccionado });
    setRivalSeleccionado(rivalObj || null); 
  };

  const manejarTilde = (id, tipo) => {
    setSeleccion(prev => {
      const state = prev[id] || { convocado: false, titular: false };
      const newState = { ...state, [tipo]: !state[tipo] };
      
      if (tipo === 'titular' && newState.titular) newState.convocado = true;
      if (tipo === 'convocado' && !newState.convocado) {
        newState.titular = false;
      }
      return { ...prev, [id]: newState };
    });
  };

  const esAmistoso = formData.competicion.toLowerCase().includes('amistoso');
  const limiteConvocados = esAmistoso ? 16 : 14;
  const totalConvocados = jugadoresBD.filter(j => seleccion[j.id]?.convocado).length;
  const totalTitulares = jugadoresBD.filter(j => seleccion[j.id]?.titular).length;

  const handleIniciarPartido = async () => {
    if (isSubmitting) return;

    if (!formData.torneo_id) return alert("Por favor, seleccioná a qué torneo pertenece.");
    if (!formData.rival_id) return alert("Por favor, seleccioná un rival.");
    
    // VALIDACIONES DE PLANTEL
    if (totalConvocados === 0) return alert("ERROR: La convocatoria está vacía.");
    if (totalConvocados > limiteConvocados) return alert(`ERROR: Límite de convocados superado (${totalConvocados}/${limiteConvocados} para modalidad ${formData.competicion}).`);
    if (totalTitulares !== 5) return alert(`ERROR TÁCTICO: Hay ${totalTitulares} titulares marcados. Futsal requiere exactamente 5.`);

    setIsSubmitting(true);

    const seleccionados = jugadoresBD.filter(j => seleccion[j.id]?.convocado);
    const plantilla = seleccionados.map(j => ({ 
      id_jugador: j.id, 
      titular: seleccion[j.id]?.titular || false
    }));

    let partidoData;
    let errorOp;

    if (formData.id) {
      // 🟢 RUTA A: ACTUALIZAR EL PARTIDO EXISTENTE DEL FIXTURE
      const { data, error } = await supabase
        .from('partidos')
        .update({
          horario: formData.horario,
          lugar: formData.lugar,
          plantilla: plantilla
        })
        .eq('id', formData.id)
        .select(); // <-- CERO ".single()", para evitar el 406
      
      // Armamos la data a la fuerza por si falla el retorno
      partidoData = (data && data.length > 0) ? data[0] : { ...formData, id: formData.id, plantilla };
      errorOp = error;
    } else {
      // 🔵 RUTA B: CREAR UN PARTIDO TOTALMENTE NUEVO
      const payload = {
        club_id: clubId,
        torneo_id: formData.torneo_id,
        rival_id: formData.rival_id, 
        rival: rivalSeleccionado ? rivalSeleccionado.nombre : '', 
        escudo_rival: rivalSeleccionado ? rivalSeleccionado.escudo : '', 
        fecha: formData.fecha,
        horario: formData.horario,
        lugar: formData.lugar,
        jornada: formData.jornada,
        categoria: formData.categoria, 
        competicion: formData.competicion, 
        condicion: formData.condicion,
        estado: 'Pendiente', 
        goles_propios: 0,
        goles_rival: 0,
        plantilla: plantilla
      };

      const { data, error } = await supabase.from('partidos').insert([payload]).select(); // <-- CERO ".single()"
      
      // Armamos la data a la fuerza
      partidoData = (data && data.length > 0) ? data[0] : payload;
      errorOp = error;
    }

    // Si hubo un error y NO es el bendito 406
    if (errorOp && errorOp.code !== '406') {
      alert("Error al crear/actualizar el partido: " + errorOp.message);
      setIsSubmitting(false);
    } else {
      const nombreRival = rivalSeleccionado?.nombre || partidoData?.rival || 'Rival';
      const partidoParaTracker = { ...partidoData, rivales: { nombre: nombreRival } };
      navigate('/toma-datos', { state: { partido: partidoParaTracker } });
    }
  };

  const handleSort = (criterio) => {
    if (ordenCriterio === criterio) {
      setOrdenDireccion(prev => prev === 'asc' ? 'desc' : 'asc');
    } else {
      setOrdenCriterio(criterio);
      setOrdenDireccion('asc');
    }
  };

  const renderSortIcon = (criterio) => {
    if (ordenCriterio !== criterio) return null;
    return <span style={{ color: 'var(--accent)', marginLeft: '5px', fontSize: '0.7rem' }}><Icono nombre={ordenDireccion === 'asc' ? 'contraer' : 'expandir'} size="1em" /></span>;
  };

  const configClub = useConfigClub();   // orden y lista del configurador del club
  const categoriasDisponibles = ['TODOS', ...segunClub([...new Set(jugadoresBD.map(j => j.categoria).filter(Boolean))], configClub, { soloLasDeDatos: true })];

  /* El estado físico se evalúa A LA FECHA DEL PARTIDO, no a hoy: al que le
     dan el alta el sábado se lo puede convocar para el domingo. */
  const estadoFisico = useMemo(() => {
    const fecha = formData.fecha || new Date().toISOString().split('T')[0];
    const mapa = {};
    jugadoresBD.forEach(j => {
      const d = disponibilidadDe(lesiones, j.id, fecha);
      if (d.lesion) mapa[String(j.id)] = d;
    });
    return mapa;
  }, [lesiones, jugadoresBD, formData.fecha]);

  const convocadosLesionados = useMemo(
    () => jugadoresBD.filter(j => seleccion[j.id]?.convocado && estadoFisico[String(j.id)]?.nivel === 'baja'),
    [jugadoresBD, seleccion, estadoFisico]
  );

  const jugadoresProcesados = useMemo(() => {
    let lista = jugadoresBD.filter(j => filtroVerCategoria === 'TODOS' ? true : j.categoria === filtroVerCategoria);
    
    return lista.sort((a, b) => {
      let resultado = 0;
      if (ordenCriterio === 'dorsal') {
        resultado = (a.dorsal || 0) - (b.dorsal || 0);
      } else if (ordenCriterio === 'nombre') {
        const nameA = a.apellido ? `${a.apellido} ${a.nombre}` : a.nombre;
        const nameB = b.apellido ? `${b.apellido} ${b.nombre}` : b.nombre;
        resultado = nameA.localeCompare(nameB);
      } else if (ordenCriterio === 'posicion') {
        resultado = (a.posicion || '').localeCompare(b.posicion || '');
      }
      return ordenDireccion === 'asc' ? resultado : -resultado;
    });
  }, [jugadoresBD, filtroVerCategoria, ordenCriterio, ordenDireccion]);

  const isFixtureMatch = !!formData.id;
  const moderna = useVistaModerna();

  if (!clubId) return <div style={{ textAlign: 'center', marginTop: '50px', color: '#ef4444' }}>Debes configurar tu club primero.</div>;

  /* Interfaz moderna: misma lógica, otra vista (ui/pantallas/NuevoPartidoModerno). */
  if (moderna) {
    return (
      <NuevoPartidoModerno v={{
        formData, setFormData, torneosBD, rivalesBD, partidosPendientes, partidosTorneo, ocultosPorFiltro, verTodosPendientes, setVerTodosPendientes,
        handleSeleccionarTorneo, handleSeleccionarPartidoProgramado, handleSeleccionarRival, rivalSeleccionado, isFixtureMatch,
        convocadosLesionados, citadosPrecargados, estadoFisico, totalConvocados, totalTitulares, limiteConvocados,
        categoriasDisponibles, filtroVerCategoria, setFiltroVerCategoria, ordenCriterio, ordenDireccion, handleSort,
        vistaJugadores, setVistaJugadores, jugadoresProcesados, seleccion, manejarTilde, handleIniciarPartido, isSubmitting,
        miClub, escudoClub: localStorage.getItem('escudo_url') || '', jugadoresBD,
      }} />
    );
  }

  return (
    <div style={{ animation: 'fadeIn 0.3s', maxWidth: '800px', margin: '0 auto', paddingBottom: '80px' }}>
      
      <div style={{ marginBottom: '30px' }}>
        <div className="stat-label" style={{ color: 'var(--text-dim)' }}>CONFIGURACIÓN INICIAL</div>
        <div style={{ fontSize: '2rem', fontWeight: 900, color: 'var(--accent)' }}>NUEVO PARTIDO</div>
      </div>

      <div className="bento-card" style={{ display: 'flex', flexDirection: 'column', gap: '20px', marginBottom: '30px' }}>
        
        <div style={{ display: 'grid', gridTemplateColumns: '1fr', gap: '15px', paddingBottom: '15px', borderBottom: '1px solid var(--border)' }}>
          <div>
            <div className="section-title">¿A QUÉ TORNEO PERTENECE?</div>
            <select 
              value={formData.torneo_id} 
              onChange={handleSeleccionarTorneo} 
              style={{ ...inputIndustrial, borderColor: 'var(--accent)' }}
            >
              <option value="">Seleccioná un Torneo / Competición...</option>
              {torneosBD.map(t => (
                <option key={t.id} value={t.id}>{t.nombre.toUpperCase()} ({t.categoria}) - {t.tipo || 'Oficial'}</option>
              ))}
            </select>
          </div>

          {formData.torneo_id && partidosPendientes.length === 0 && (
            <div style={{ animation: 'fadeIn 0.3s', fontSize: '0.8rem', color: 'var(--text-dim)', background: 'var(--panel)', padding: '12px', borderRadius: '6px', border: '1px dashed var(--border)' }}>
              Este torneo no tiene partidos <strong>pendientes</strong> cargados en el fixture. Podés crear uno suelto acá abajo.
            </div>
          )}

          {partidosTorneo.length > 0 && (
            <div style={{ animation: 'fadeIn 0.3s' }}>
              <div className="section-title" style={{ color: 'var(--accent)' }}><Icono nombre="ok" size="1.2em" relleno="propio" style={{ marginRight: 6 }} />PARTIDO PROGRAMADO EN EL FIXTURE</div>
              <select 
                value={formData.id || ''} 
                onChange={handleSeleccionarPartidoProgramado} 
                style={{ ...inputIndustrial, borderColor: 'var(--accent)', color: 'var(--accent)', fontWeight: 'bold' }}
              >
                <option value="" style={{color: 'var(--text)'}}>+ Crear partido suelto / No está en la lista...</option>
                {partidosTorneo.map(p => {
                   const riv = rivalesBD.find(r => r.id === p.rival_id);
                   return (
                     <option key={p.id} value={p.id} style={{color: 'var(--text)'}}>
                       {p.jornada ? `${p.jornada.toUpperCase()} ` : ''}- vs {riv ? riv.nombre.toUpperCase() : 'Desconocido'} ({p.condicion})
                     </option>
                   )
                })}
              </select>

              {ocultosPorFiltro > 0 && (
                <label style={{ display: 'flex', alignItems: 'center', gap: '8px', marginTop: '8px', fontSize: '0.72rem', color: 'var(--text-dim)', cursor: 'pointer' }}>
                  <input
                    type="checkbox"
                    checked={verTodosPendientes}
                    onChange={e => setVerTodosPendientes(e.target.checked)}
                    style={{ accentColor: 'var(--accent)' }}
                  />
                  ¿No encontrás tu partido? Mostrar también los {ocultosPorFiltro} cruces de otros equipos
                </label>
              )}
            </div>
          )}
        </div>

        <div style={{ display: 'grid', gridTemplateColumns: 'repeat(auto-fit, minmax(min(200px, 100%), 1fr))', gap: '15px' }}>
          <div>
            <div className="section-title">JORNADA / FASE</div>
            <input type="text" value={formData.jornada} onChange={e => setFormData({...formData, jornada: e.target.value})} style={isFixtureMatch ? inputDisabledStyle : inputIndustrial} placeholder="Ej: Fecha 5" disabled={isFixtureMatch} />
          </div>
          <div>
            <div className="section-title">CATEGORÍA</div>
            <input type="text" value={formData.categoria} readOnly style={inputDisabledStyle} placeholder="Se llena solo..." />
          </div>
          <div>
            <div className="section-title">FECHA</div>
            <input type="date" value={formData.fecha} onChange={e => setFormData({...formData, fecha: e.target.value})} style={isFixtureMatch ? inputDisabledStyle : inputIndustrial} disabled={isFixtureMatch} />
          </div>
          <div>
            <div className="section-title">CONDICIÓN</div>
            <select value={formData.condicion} onChange={e => setFormData({...formData, condicion: e.target.value})} style={isFixtureMatch ? inputDisabledStyle : inputIndustrial} disabled={isFixtureMatch}>
              <option value="Local">Local</option><option value="Visitante">Visitante</option><option value="Neutral">Neutral</option>
            </select>
          </div>
        </div>

        <div style={{ display: 'grid', gridTemplateColumns: 'repeat(auto-fit, minmax(min(200px, 100%), 1fr))', gap: '15px', background: 'rgba(0, 255, 136, 0.05)', padding: '15px', borderRadius: '6px', border: '1px dashed var(--accent)' }}>
          <div>
            <div className="section-title" style={{ color: 'var(--accent)' }}>HORARIO DEFINITIVO</div>
            <input type="time" value={formData.horario} onChange={e => setFormData({...formData, horario: e.target.value})} style={{...inputIndustrial, borderColor: 'var(--accent)'}} />
          </div>
          <div>
            <div className="section-title" style={{ color: 'var(--accent)' }}>LUGAR / ESTADIO</div>
            <input type="text" value={formData.lugar} onChange={e => setFormData({...formData, lugar: e.target.value})} style={{...inputIndustrial, borderColor: 'var(--accent)'}} placeholder="Ej: Microestadio..." />
          </div>
        </div>

        <div style={{ background: isFixtureMatch ? 'var(--panel)' : 'rgba(0, 255, 136, 0.05)', padding: '15px', borderRadius: '6px', border: '1px solid var(--accent)', marginTop: '10px' }}>
          <div className="section-title" style={{ color: isFixtureMatch ? 'var(--text-dim)' : 'var(--accent)' }}>SELECCIONAR RIVAL</div>
          <select value={formData.rival_id} onChange={handleSeleccionarRival} style={{ ...(isFixtureMatch ? inputDisabledStyle : inputIndustrial), borderColor: isFixtureMatch ? 'var(--border)' : 'var(--accent)', marginBottom: rivalSeleccionado ? '15px' : '0' }} disabled={isFixtureMatch}>
            <option value="">Seleccione de la libreta de Scouting...</option>
            {rivalesBD.map(r => <option key={r.id} value={r.id}>{r.nombre.toUpperCase()}</option>)}
          </select>

          {rivalSeleccionado && (
            <div style={{ animation: 'fadeIn 0.3s', background: 'var(--bg)', padding: '15px', borderRadius: '4px', borderLeft: '3px solid var(--accent)' }}>
              <div style={{ display: 'flex', alignItems: 'center', gap: '10px', marginBottom: '10px' }}>
                <span style={{ fontSize: '1.2rem' }}><Icono nombre="lista" size="1.2em" relleno="propio" /></span>
                <span style={{ fontWeight: 800, fontSize: '0.85rem', color: 'var(--text)' }}>REPORTE RÁPIDO: {rivalSeleccionado.nombre.toUpperCase()}</span>
              </div>
              <div style={{ fontSize: '0.75rem', display: 'flex', flexDirection: 'column', gap: '8px' }}>
                <div><span style={{ color: 'var(--text-dim)' }}>Sistema Frecuente:</span> <strong style={{ color: 'var(--accent)' }}>{rivalSeleccionado.sistema_tactico || 'Sin datos'}</strong></div>
                {rivalSeleccionado.jugadores_claves && (
                  <div><span style={{ color: 'var(--text-dim)' }}>Claves:</span> <span style={{ color: '#ef4444', fontWeight: 700 }}>{rivalSeleccionado.jugadores_claves}</span></div>
                )}
                {rivalSeleccionado.notas && (
                  <div style={{ fontStyle: 'italic', color: 'var(--text-dim)', marginTop: '5px' }}>"{rivalSeleccionado.notas}"</div>
                )}
              </div>
            </div>
          )}
        </div>
      </div>

      <div className="bento-card">
        {convocadosLesionados.length > 0 && (
          <div style={{
            display: 'flex', alignItems: 'center', gap: '10px', flexWrap: 'wrap',
            background: 'rgba(239,68,68,0.08)', border: '1px solid rgba(239,68,68,0.4)',
            borderRadius: '6px', padding: '12px 14px', marginBottom: '18px', fontSize: '0.8rem',
          }}>
            <span style={{ fontSize: '1.1rem' }}><Icono nombre="botiquin" size="1.2em" relleno="propio" /></span>
            <span style={{ flex: 1, minWidth: '220px' }}>
              <strong>
                Estás convocando a {convocadosLesionados.length} jugador{convocadosLesionados.length === 1 ? '' : 'es'} de baja:
              </strong>{' '}
              <span style={{ color: 'var(--text-dim)' }}>
                {convocadosLesionados.map(j => `${j.apellido || j.nombre} (${estadoFisico[String(j.id)]?.detalle || 'lesionado'})`).join(' · ')}.
                {' '}Es un aviso, no un bloqueo: si está para jugar, seguí.
              </span>
            </span>
          </div>
        )}

        {citadosPrecargados > 0 && (
          <div style={{
            display: 'flex', alignItems: 'center', gap: '10px', flexWrap: 'wrap',
            background: 'rgba(59,130,246,0.08)', border: '1px solid rgba(59,130,246,0.35)',
            borderRadius: '6px', padding: '12px 14px', marginBottom: '18px', fontSize: '0.8rem',
          }}>
            <span style={{ fontSize: '1.1rem' }}><Icono nombre="novedades" size="1.2em" relleno="propio" /></span>
            <span style={{ flex: 1, minWidth: '220px' }}>
              <strong>{citadosPrecargados} citados precargados desde la CITACIÓN.</strong>{' '}
              <span style={{ color: 'var(--text-dim)' }}>
                Confirmá la lista o ajustala si hubo alguna baja de último momento. Los titulares se marcan acá.
              </span>
            </span>
          </div>
        )}

        <div style={{ display: 'flex', justifyContent: 'space-between', alignItems: 'center', marginBottom: '20px', flexWrap: 'wrap', gap: '15px' }}>
          <div>
            <div className="stat-label">CONVOCATORIA Y SISTEMA INICIAL</div>
            <div style={{ display: 'flex', gap: '15px', marginTop: '10px', fontSize: '0.85rem' }}>
              <div style={{ color: totalConvocados > limiteConvocados ? '#ef4444' : 'var(--text-dim)', fontWeight: totalConvocados > limiteConvocados ? 'bold' : 'normal' }}>
                CONVOCADOS: <strong style={{ color: totalConvocados > limiteConvocados ? '#ef4444' : 'var(--text)' }}>{totalConvocados} / {limiteConvocados}</strong>
                {formData.competicion && <span style={{fontSize: '0.6rem', marginLeft: '5px'}}>({formData.competicion.toUpperCase()})</span>}
              </div>
              <div style={{ color: totalTitulares !== 5 ? '#f97316' : 'var(--text-dim)', fontWeight: totalTitulares !== 5 ? 'bold' : 'normal' }}>
                TITULARES: <strong style={{ color: totalTitulares !== 5 ? '#f97316' : 'var(--accent)' }}>{totalTitulares} / 5</strong>
              </div>
            </div>
          </div>
          
          <div style={{ display: 'flex', gap: '10px', alignItems: 'center', flexWrap: 'wrap' }}>
            <select value={filtroVerCategoria} onChange={(e) => setFiltroVerCategoria(e.target.value)} style={{ padding: '5px', background: 'var(--bg)', color: 'var(--text)', border: '1px solid var(--border)', borderRadius: '4px' }}>
              {categoriasDisponibles.map(cat => (
                <option key={cat} value={cat}>{cat.toUpperCase()}</option>
              ))}
            </select>

            <div style={{ display: 'flex', background: 'var(--bg)', border: '1px solid var(--border)', borderRadius: '4px', overflow: 'hidden' }}>
              <button onClick={() => setVistaJugadores('lista')} style={{ padding: '5px 10px', background: vistaJugadores === 'lista' ? 'var(--text)' : 'transparent', color: vistaJugadores === 'lista' ? 'var(--bg)' : 'var(--text-dim)', border: 'none', cursor: 'pointer', fontSize: '0.8rem' }}><Icono nombre="menu" size="1.1em" style={{ marginRight: 4 }} />LISTA</button>
              <button onClick={() => setVistaJugadores('grilla')} style={{ padding: '5px 10px', background: vistaJugadores === 'grilla' ? 'var(--text)' : 'transparent', color: vistaJugadores === 'grilla' ? 'var(--bg)' : 'var(--text-dim)', border: 'none', cursor: 'pointer', fontSize: '0.8rem' }}><Icono nombre="cancha" size="1.1em" style={{ marginRight: 4 }} />GRILLA</button>
            </div>
          </div>
        </div>

        {vistaJugadores === 'lista' && (
          <div className="table-wrapper">
            <table>
              <thead>
                <tr>
                  <th onClick={() => handleSort('dorsal')} style={{ cursor: 'pointer', userSelect: 'none' }}>
                    #{renderSortIcon('dorsal')}
                  </th>
                  <th onClick={() => handleSort('nombre')} style={{ textAlign: 'left', cursor: 'pointer', userSelect: 'none' }}>
                    JUGADOR{renderSortIcon('nombre')}
                  </th>
                  <th onClick={() => handleSort('posicion')} style={{ cursor: 'pointer', userSelect: 'none' }}>
                    POS{renderSortIcon('posicion')}
                  </th>
                  <th>CONVOCAR</th>
                  <th>TITULAR</th>
                </tr>
              </thead>
              <tbody>
                {jugadoresProcesados.map((j) => {
                  const estado = seleccion[j.id] || { convocado: false, titular: false };
                  return (
                    <tr key={j.id} style={{ background: estado.titular ? 'rgba(0, 255, 136, 0.05)' : 'transparent' }}>
                      <td className="mono-accent" style={{ color: 'var(--accent)', fontWeight: 'bold' }}>{j.dorsal || '-'}</td>
                      <td style={{ textAlign: 'left', fontWeight: 600 }}>
                        {j.apellido ? <span style={{ fontWeight: 800 }}>{j.apellido.toUpperCase()} </span> : ''}
                        {j.nombre.toUpperCase()}
                      </td>
                      <td className="pos-label" style={{ fontSize: '0.7rem', color: 'var(--text-dim)' }}>
                        {j.posicion ? j.posicion.substring(0,3).toUpperCase() : 'N/A'}
                        {estadoFisico[String(j.id)] && (
                          <div title={estadoFisico[String(j.id)].detalle}
                            style={{ fontSize: '0.58rem', fontWeight: 900, color: estadoFisico[String(j.id)].color, marginTop: '2px' }}>
                            <Icono nombre="botiquin" size="1.2em" relleno="propio" style={{ marginRight: 6 }} />{estadoFisico[String(j.id)].etiqueta}
                          </div>
                        )}
                      </td>
                      <td><input type="checkbox" checked={estado.convocado} onChange={() => manejarTilde(j.id, 'convocado')} style={{ transform: 'scale(1.3)', cursor: 'pointer' }} /></td>
                      <td><input type="checkbox" checked={estado.titular} onChange={() => manejarTilde(j.id, 'titular')} disabled={!estado.convocado} style={{ transform: 'scale(1.3)', cursor: estado.convocado ? 'pointer' : 'not-allowed', accentColor: 'var(--accent)' }} /></td>
                    </tr>
                  )
                })}
              </tbody>
            </table>
          </div>
        )}

        {vistaJugadores === 'grilla' && (
          <div style={{ display: 'grid', gridTemplateColumns: 'repeat(auto-fill, minmax(min(180px, 100%), 1fr))', gap: '15px' }}>
            {jugadoresProcesados.map((j) => {
              const estado = seleccion[j.id] || { convocado: false, titular: false };
              
              let cardBorder = '1px solid var(--border)';
              let cardBg = 'transparent';
              if (estado.convocado) { cardBorder = '1px solid var(--text-dim)'; }
              if (estado.titular) { cardBorder = '1px solid var(--accent)'; cardBg = 'rgba(0, 255, 136, 0.05)'; }

              return (
                <div key={j.id} style={{ border: cardBorder, background: cardBg, borderRadius: '6px', padding: '15px', display: 'flex', flexDirection: 'column', alignItems: 'center', position: 'relative', transition: '0.2s' }}>
                  
                  <div className="mono-accent" style={{ position: 'absolute', top: '10px', left: '10px', fontSize: '1rem', color: 'var(--accent)', fontWeight: 'bold' }}>{j.dorsal || '-'}</div>
                  <div className="pos-label" style={{ position: 'absolute', top: '10px', right: '10px', fontSize: '0.65rem', color: 'var(--text-dim)' }}>{j.posicion ? j.posicion.substring(0,3).toUpperCase() : 'N/A'}</div>
                  {estadoFisico[String(j.id)] && (
                    <div title={estadoFisico[String(j.id)].detalle}
                      style={{ position: 'absolute', top: '32px', right: '10px', fontSize: '0.55rem', fontWeight: 900, color: estadoFisico[String(j.id)].color }}>
                      <Icono nombre="botiquin" size="1.2em" relleno="propio" style={{ marginRight: 6 }} />{estadoFisico[String(j.id)].etiqueta}
                    </div>
                  )}
                  
                  <div style={{ width: '70px', height: '70px', borderRadius: '50%', background: 'var(--panel)', marginTop: '10px', marginBottom: '15px', border: '1px solid var(--border)', overflow: 'hidden', display: 'flex', justifyContent: 'center', alignItems: 'center' }}>
                    {j.foto ? (
                      <img src={j.foto} alt="Perfil" style={{ width: '100%', height: '100%', objectFit: 'cover' }} />
                    ) : (
                      <span style={{ color: 'var(--text-dim)', fontSize: '0.7rem', fontWeight: 800 }}>FOTO</span>
                    )}
                  </div>

                  <div style={{ textAlign: 'center', marginBottom: '15px', minHeight: '40px' }}>
                    {j.apellido && <div style={{ fontWeight: 900, fontSize: '1.1rem', lineHeight: '1.1', color: 'var(--text)' }}>{j.apellido.toUpperCase()}</div>}
                    <div style={{ fontSize: '0.8rem', color: 'var(--text-dim)', marginTop: '2px' }}>{j.nombre.toUpperCase()}</div>
                  </div>

                  <div style={{ display: 'flex', gap: '5px', width: '100%' }}>
                    <button 
                      onClick={() => manejarTilde(j.id, 'convocado')} 
                      style={{ flex: 1, padding: '8px 5px', background: estado.convocado ? 'var(--text)' : 'transparent', border: estado.convocado ? '1px solid var(--text)' : '1px solid var(--border)', color: estado.convocado ? 'var(--bg)' : 'var(--text-dim)', borderRadius: '4px', cursor: 'pointer', fontSize: '0.7rem', fontWeight: 'bold' }}>
                      {estado.convocado ? <><Icono nombre="listo" size="1.1em" style={{ marginRight: 4 }} />CONV</> : 'CONVOCAR'}
                    </button>
                    <button 
                      onClick={() => manejarTilde(j.id, 'titular')} 
                      disabled={!estado.convocado}
                      style={{ flex: 1, padding: '8px 5px', background: estado.titular ? 'var(--accent)' : 'transparent', border: estado.titular ? '1px solid var(--accent)' : '1px solid var(--border)', color: estado.titular ? '#000' : 'var(--text-dim)', borderRadius: '4px', cursor: estado.convocado ? 'pointer' : 'not-allowed', fontSize: '0.7rem', fontWeight: 'bold' }}>
                      TITULAR
                    </button>
                  </div>

                </div>
              )
            })}
          </div>
        )}
        
        <button 
          onClick={handleIniciarPartido} 
          disabled={isSubmitting}
          className="btn-action" 
          style={{ width: '100%', marginTop: '30px', padding: '20px', fontSize: '1.1rem', opacity: isSubmitting ? 0.5 : 1, cursor: isSubmitting ? 'not-allowed' : 'pointer', background: totalConvocados > limiteConvocados || totalTitulares !== 5 ? 'var(--panel)' : 'var(--accent)', color: totalConvocados > limiteConvocados || totalTitulares !== 5 ? 'var(--text-dim)' : '#000' }}
        >
          {isSubmitting ? 'GENERANDO ENTORNO...' : (totalConvocados > limiteConvocados || totalTitulares !== 5 ? 'REVISAR LÍMITES PARA CONTINUAR' : <><Icono nombre="rayo" size="1.2em" relleno="propio" style={{ marginRight: 6 }} />INICIAR PARTIDO Y TOMA DE DATOS</>)}
        </button>
      </div>

      <style>{`
        .section-title { color: var(--text-dim); font-size: 0.8rem; font-weight: 800; margin-bottom: 5px; letter-spacing: 1px; text-transform: uppercase; }
        .table-wrapper { overflow-x: auto; }
        table { width: 100%; border-collapse: collapse; }
        th, td { padding: 12px; border-bottom: 1px solid var(--border); text-align: center; color: var(--text); }
        th { font-size: 0.75rem; color: var(--text-dim); font-weight: 800; border-bottom: 2px solid var(--border); transition: color 0.2s ease; }
        th:hover { color: var(--text); }
      `}</style>
    </div>
  );
}

const inputIndustrial = { width: '100%', padding: '12px', background: 'var(--bg)', border: '1px solid var(--border)', color: 'var(--text)', borderRadius: '4px', outline: 'none', fontSize: '16px' };
const inputDisabledStyle = { ...inputIndustrial, background: 'var(--panel)', color: 'var(--text-dim)', cursor: 'not-allowed', borderColor: 'var(--border)' };

export default NuevoPartido;