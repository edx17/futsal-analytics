import React, { useState, useEffect, useMemo } from 'react';
import { supabase } from '../supabase';
import { useNavigate } from 'react-router-dom';
import { LineChart, Line, XAxis, YAxis, CartesianGrid, Tooltip as RechartsTooltip, ResponsiveContainer, BarChart, Bar, Legend } from 'recharts';

import { useToast } from '../components/ToastContext';
import { useAuth } from '../context/AuthContext';
import { useCategorias } from '../utils/useCategorias';
import InfoBox from '../components/InfoBox';
import { TablaResponsive } from '../components/TablaResponsive';
import { ordenarJornadas, ruedaDePartido, tieneRuedasConfiguradas, etiquetaRueda, colorRueda } from '../utils/ruedas';
import { fetchPaginado, fetchPorLotes } from '../utils/supaPaginado';
import { parseFixturePegado, matchearRivales, calcularAliasNuevos, ID_MI_CLUB } from '../utils/parseFixturePegado';
import { parseFixtureJson, crucesDeLiga, planificarSincronizacion, aliasDeResueltos, itemsElegibles, elegirCambios } from '../utils/importarFixtureJson';
import { esMiEquipo, categoriaLiga } from '../analytics/liga';
import { calcularTabla, resultadosDe, statsDe, rachasDe, mejorYPeor, puestoDe, equiposDe } from '../utils/analisisTorneo';
import ModalPlaca from '../placas/ModalPlaca';
import PlacaTabla from '../placas/PlacaTabla';
import PlacaCampana from '../placas/PlacaCampana';
import { datosDelClub } from '../placas/club';
import { Icono } from '../iconos';
import { useVistaModerna } from '../ui/vista';
import { TorneosCabecera, TablaPosicionesModerna } from '../ui/pantallas/TorneosModerno';
import { LlaveModerna, FixtureModerno, ReporteModerno, CompararModerno, MiEquipoModerno } from '../ui/pantallas/TorneosSolapas';
import TorneosModales from '../ui/pantallas/TorneosModales';
import { useEsMovil } from '../utils/useEsMovil';

/* Cuadros por fila en la tira de ESTADO DE FORMA. */
const POR_FILA_RACHA = 5;

/* Una fila de la comparación. `mayorEsMejor` decide a quién se le pinta el
   número: en goles en contra y en puesto, menos es mejor. En PJ no hay mejor
   ni peor —una rueda puede tener más fechas que la otra— así que va en null y
   no se destaca ninguno. */
const FILAS_COMPARACION = [
  { k: 'puesto', t: 'Puesto', mayorEsMejor: false, valor: (l) => l.puesto ?? 99, texto: (v) => (v === 99 ? '—' : `${v}º`) },
  { k: 'pj',     t: 'Jugados',        mayorEsMejor: null,  valor: (l) => l.stats.pj },
  { k: 'pts',    t: 'Puntos',         mayorEsMejor: true,  valor: (l) => l.stats.pts },
  { k: 'efi',    t: 'Eficacia',       mayorEsMejor: true,  valor: (l) => l.stats.eficacia, texto: (v) => `${v}%` },
  { k: 'pg',     t: 'Ganados',        mayorEsMejor: true,  valor: (l) => l.stats.pg },
  { k: 'pe',     t: 'Empatados',      mayorEsMejor: null,  valor: (l) => l.stats.pe },
  { k: 'pp',     t: 'Perdidos',       mayorEsMejor: false, valor: (l) => l.stats.pp },
  { k: 'gf',     t: 'Goles a favor',  mayorEsMejor: true,  valor: (l) => l.stats.gf },
  { k: 'gc',     t: 'Goles en contra',mayorEsMejor: false, valor: (l) => l.stats.gc },
  { k: 'dif',    t: 'Diferencia',     mayorEsMejor: true,  valor: (l) => l.stats.dif, texto: (v) => (v >= 0 ? `+${v}` : String(v)) },
  { k: 'vallas', t: 'Valla invicta',  mayorEsMejor: true,  valor: (l) => l.stats.vallas },
  { k: 'invicto',t: 'Mejor invicto',  mayorEsMejor: true,  valor: (l) => l.rachas.mejorInvicto },
];

const tabChip = {
  padding: '9px 14px', borderRadius: '20px', borderWidth: '1px', borderStyle: 'solid',
  cursor: 'pointer', fontSize: '0.72rem', fontWeight: 800, letterSpacing: '0.04em',
  minHeight: '40px', fontFamily: 'inherit',
};

const Kpi = ({ rotulo, valor, pie, color }) => (
  <div>
    <div className="stat-label" style={{ marginBottom: '2px' }}>{rotulo}</div>
    <div style={{ fontSize: '1.7rem', fontWeight: 900, lineHeight: 1.1, color: color || 'var(--text)' }}>{valor}</div>
    {pie && <div style={{ fontSize: '0.65rem', color: 'var(--text-dim)', marginTop: '2px' }}>{pie}</div>}
  </div>
);

function Torneos() {
  const esMovil = useEsMovil();
  const clubId = localStorage.getItem('club_id');
  const navigate = useNavigate();
  const { showToast } = useToast();
  const { perfil } = useAuth();

  const misCategorias = perfil?.categorias_asignadas || [];
  const categoriaInicial = misCategorias.length > 0 ? misCategorias[0] : 'Primera';

  const [torneos, setTorneos] = useState([]);
  const [rivales, setRivales] = useState([]);

  // IMPORTADOR DE FECHAS (pegado manual del fixture de la liga).
  // `aliasRivales` es la memoria de como se llama cada rival en la web de donde
  // copias el fixture, para no volver a resolver los mismos nombres cada jornada.
  const [aliasRivales, setAliasRivales] = useState([]);
  const [mostrarModalImportar, setMostrarModalImportar] = useState(false);
  const [textoPegado, setTextoPegado] = useState('');
  const [avisosImport, setAvisosImport] = useState([]);

  // SINCRONIZAR CON UN ARCHIVO DE LA LIGA (el JSON del scraper). Paralelo al
  // pegado, pero actualiza lo que ya está en vez de volver a insertarlo.
  const [mostrarSync, setMostrarSync] = useState(false);
  const [syncArchivo, setSyncArchivo] = useState(null); // { nombre, cruces, avisos }
  const [ligaCompetencias, setLigaCompetencias] = useState([]);
  const [ligaElegida, setLigaElegida] = useState('');
  const [trayendoLiga, setTrayendoLiga] = useState(false);
  const [syncResueltos, setSyncResueltos] = useState({}); // nombre del archivo -> id elegido a mano
  // Qué se trae: los grupos que no querés (ej. horarios) quedan apagados para la próxima.
  const [syncGruposOff, setSyncGruposOff] = useState(() => {
    try { return new Set(JSON.parse(localStorage.getItem('sync_grupos_off') || '["corregir"]')); } catch { return new Set(['corregir']); }
  });
  const [syncExcluidos, setSyncExcluidos] = useState(() => new Set());
  const [sincronizando, setSincronizando] = useState(false);
  
  const [filtroCategoria, setFiltroCategoria] = useState(categoriaInicial);
  const [torneoActivo, setTorneoActivo] = useState(null);
  const [fixture, setFixture] = useState([]);
  
  // SOLAPAS AMPLIADAS
  const [tabMisTorneos, setTabMisTorneos] = useState('posiciones'); // 'posiciones' | 'fixture' | 'reporte' | 'comparar' | 'miequipo'

  // Solapa COMPARAR: qué se compara contra qué.
  const [modoComparar, setModoComparar] = useState('ruedas'); // 'ruedas' | 'equipos'
  const [rivalComparar, setRivalComparar] = useState('');
  
  // SELECTOR DE MODO DE TABLA
  const [modoTabla, setModoTabla] = useState('general'); // 'general' | 'local' | 'visitante'

  // FILTROS DE FIXTURE
  const [filtroJornada, setFiltroJornada] = useState('');
  const [filtroEquipo, setFiltroEquipo] = useState('');
  const [soloMiEquipo, setSoloMiEquipo] = useState(false);

  // VENTANA DE RACHA (últimos N partidos)
  const [ventanaRacha, setVentanaRacha] = useState(5); // 5 | 10

  // RUEDAS (Primera / Segunda)
  const [filtroRueda, setFiltroRueda] = useState('Todas'); // 'Todas' | 1 | 2
  const [mostrarModalRuedas, setMostrarModalRuedas] = useState(false);
  const [formRuedas, setFormRuedas] = useState({ fechas_primera_rueda: '' });

  const [mostrarModalTorneo, setMostrarModalTorneo] = useState(false);
  const [mostrarModalFixture, setMostrarModalFixture] = useState(false);
  
  const [formTorneo, setFormTorneo] = useState({ nombre: '', categoria: categoriaInicial, tipo: 'Oficial' });
  
  const [formFixture, setFormFixture] = useState({
    tipo_partido: 'propio',
    jornada: '', 
    fecha_partido: '', 
    rival_id: '', condicion: 'Local', estado: 'Pendiente', goles_propios: 0, goles_rival: 0,
    partidos_multiples: [{ local_id: '', visitante_id: '', estado: 'Pendiente', goles_local: '', goles_visitante: '' }]
  });

  // CARGA DE VIDEO EN EL FIXTURE (sirve para cruces ajenos: son la materia prima
  // del scouting en video, y no pasan por el Resumen porque no los trackeás)
  const [videoEditando, setVideoEditando] = useState(null); // id del partido
  const [videoUrlTemp, setVideoUrlTemp] = useState('');
  const [guardandoVideo, setGuardandoVideo] = useState(false);

  // REPROGRAMAR UN PARTIDO YA CARGADO. Antes, si a la liga se le movía una
  // fecha, la única salida era borrar el partido y volver a crearlo. Eso ya
  // era molesto, pero además es IMPOSIBLE si el partido tiene eventos
  // trackeados: eliminarPartido lo bloquea, y con razón.
  const [partidoEditando, setPartidoEditando] = useState(null); // id del partido
  const [formReprogramar, setFormReprogramar] = useState({ fecha: '', horario: '', jornada: '', condicion: 'Local' });
  const [guardandoReprogramar, setGuardandoReprogramar] = useState(false);

  // ESTADOS DEL COMPARADOR DE EVOLUCIÓN
  const [compEq1, setCompEq1] = useState('');
  const [compEq2, setCompEq2] = useState('');
  const [compMetrica, setCompMetrica] = useState('pts');

  /* null | 'tabla' | 'campana' */
  const [placaAbierta, setPlacaAbierta] = useState(null);

  const miClubGlobal = useMemo(() => {
    const propio = fixture.find(f => f && f.condicion !== 'Neutral' && f.nombre_propio);
    return (
      propio?.nombre_propio ||
      localStorage.getItem('mi_club') ||
      perfil?.clubes?.nombre ||
      'TU CLUB'
    );
  }, [fixture, perfil]);

  useEffect(() => {
    if (clubId) {
      fetchTorneos();
      fetchRivales();
      fetchAliasRivales();
    }
  }, [clubId]);

  const fetchTorneos = async () => {
    let query = supabase.from('torneos').select('*').eq('club_id', clubId).order('id', { ascending: false });
    
    if (misCategorias.length > 0) {
      query = query.in('categoria', misCategorias);
    }

    const { data } = await query;
    if (data) {
      setTorneos(data);
      if (data.length > 0 && !torneoActivo) {
        setFiltroCategoria(data[0].categoria);
      }
    }
  };

  const fetchRivales = async () => {
    const { data } = await supabase.from('rivales').select('*').eq('club_id', clubId).order('nombre', { ascending: true });
    if (data) setRivales(data);
  };

  // Tabla chica (un punado de filas por club): no necesita paginado.
  const fetchAliasRivales = async () => {
    const { data, error } = await supabase
      .from('rivales_alias')
      .select('rival_id, alias, alias_norm')
      .eq('club_id', clubId);
    // Que falle la memoria de alias no puede romper la pantalla: el importador
    // simplemente vuelve a preguntarte los nombres que no matchean solos.
    if (error) console.error('[Torneos] fetchAliasRivales fallo:', error.message);
    setAliasRivales(data || []);
  };

  /* Las del club, no una lista fija. Con históricas, porque un torneo ya
     cargado puede ser de una categoría que este año no tiene plantel. */
  const { categorias: categoriasUnicas } = useCategorias({
    incluirHistoricas: true, asignadas: misCategorias,
  });

  const torneosFiltrados = useMemo(() => {
    return torneos.filter(t => t.categoria === filtroCategoria);
  }, [torneos, filtroCategoria]);

  useEffect(() => {
    if (torneosFiltrados.length > 0) {
      if (!torneoActivo || !torneosFiltrados.some(t => t.id === torneoActivo.id)) {
        setTorneoActivo(torneosFiltrados[0]);
      }
    } else {
      pedidoFixture.current += 1; // lo que esté en camino ya no vale
      setTorneoActivo(null);
      setFixture([]);
    }
  }, [torneosFiltrados]);

  /* Sólo vale la respuesta del último torneo pedido. Un torneo largo (300
     cruces) tarda más que una copa de 2 partidos: si el usuario cambia de
     torneo mientras el largo carga, su respuesta llegaba después y pisaba
     la de la copa (la pantalla mostraba el torneo con la copa elegida). */
  const pedidoFixture = React.useRef(0);
  const fetchFixture = async (idTorneo, categoriaTorneo) => {
    const pedido = ++pedidoFixture.current;
    const vigente = () => pedido === pedidoFixture.current;
    // Paginado: un torneo largo con muchos cruces ajenos pasa las 1000 filas
    // que PostgREST devuelve como maximo, y las recorta sin avisar.
    // SIN EMBED de `rivales`: desde que `partidos` tiene DOS claves foraneas
    // hacia esa tabla (`rival_id` y `local_rival_id`), PostgREST ya no puede
    // adivinar por cual embeber y devuelve
    //   "Could not embed because more than one relationship was found".
    // El nombre y el escudo se resuelven en JS contra `rivales`, que esta
    // pantalla ya tiene cargado en memoria. Es ademas la convencion del
    // proyecto: los joins van con Maps, no con la sintaxis de embed.
    const partidosData = await fetchPaginado(() =>
      supabase
        .from('partidos')
        .select('*')
        .eq('torneo_id', idTorneo)
        .eq('categoria', categoriaTorneo)
        .order('id')
    ).catch((e) => {
      if (!vigente()) return null;
      // Antes esto se tragaba el error y el fixture aparecia vacio como si no
      // hubiera partidos cargados. Si falla, que se vea en la consola.
      console.error('[Torneos] fetchFixture fallo:', e?.message || e, { idTorneo, categoriaTorneo });
      return null;
    });

    if (!vigente()) return;
    if (!partidosData) {
      showToast("No se pudo cargar el fixture. Mirá la consola para el detalle.", "error");
      setFixture([]);
      return;
    }

    if (partidosData.length === 0) {
      // Caso normal: el torneo existe pero todavia no tiene fechas cargadas en
      // esta categoria. Ojo que el fixture filtra por la categoria DEL TORNEO,
      // no por la del selector de arriba: si no aparece nada, revisa que el
      // torneo elegido sea de la categoria que estas mirando.
      setFixture([]);
      return;
    }

    // Fechas en orden natural; los playoffs (cuartos, semi, final) después.
    const ordenJ = ordenarJornadas(partidosData.map((p) => p.jornada));
    partidosData.sort((a, b) => ordenJ.indexOf(a.jornada) - ordenJ.indexOf(b.jornada));

    // Antes esto disparaba UNA consulta de count POR PARTIDO: un torneo de 200
    // cruces eran 200 requests en paralelo, y era lo que mas tardaba en abrir la
    // pantalla. Ahora es una sola lectura de la columna id_partido, y solo sobre
    // los partidos que podrian estar trackeados: un cruce entre terceros nunca
    // tiene eventos cargados, asi que ni se pregunta por ellos.
    const nombresRivales = new Set(rivales.map(r => r.nombre).filter(Boolean));
    const mapaRivales = new Map(rivales.map(r => [r.id, r]));
    const esAjeno = (p) => !!p.local_rival_id || (!!p.nombre_propio && nombresRivales.has(p.nombre_propio));
    const idsPropios = partidosData.filter(p => !esAjeno(p)).map(p => p.id);

    let trackeados = new Set();
    if (idsPropios.length > 0) {
      const filas = await fetchPorLotes(idsPropios, (lote) =>
        supabase.from('eventos').select('id_partido').in('id_partido', lote).order('id_partido')
      ).catch((e) => {
        console.error('[Torneos] no se pudo resolver que partidos estan trackeados:', e?.message || e);
        return [];
      });
      trackeados = new Set(filas.map(f => f.id_partido));
    }

    const partidosConStatus = partidosData.map(p => {
      // Reemplaza lo que antes traia el embed: se mantiene la forma
      // `p.rivales` para no tocar el resto de la pantalla.
      const r = p.rival_id ? mapaRivales.get(p.rival_id) : null;
      return {
        ...p,
        rivales: r ? { nombre: r.nombre, escudo: r.escudo } : null,
        esTrackeado: trackeados.has(p.id)
      };
    });

    if (vigente()) setFixture(partidosConStatus);
  };

  useEffect(() => {
    // Depende tambien de `rivales`: fetchFixture los necesita para saber que
    // cruces son entre terceros. Si el fixture cargara antes que la lista de
    // rivales, la clasificacion caeria solo en la FK local_rival_id.
    if (torneoActivo) fetchFixture(torneoActivo.id, torneoActivo.categoria);
  }, [torneoActivo, rivales]);

  const handleGuardarTorneo = async () => {
    if (!formTorneo.nombre) return showToast("El nombre del torneo es obligatorio", "warning");
    const { error } = await supabase.from('torneos').insert([{ ...formTorneo, club_id: clubId }]);
    if (!error) {
      setMostrarModalTorneo(false);
      setFiltroCategoria(formTorneo.categoria); 
      setFormTorneo({ nombre: '', categoria: categoriaInicial, tipo: 'Oficial' });
      fetchTorneos();
      showToast("¡Torneo guardado con éxito!", "success");
    } else showToast("Error al guardar: " + error.message, "error");
  };

  const agregarPartidoMultiple = () => {
    setFormFixture({
      ...formFixture,
      partidos_multiples: [...formFixture.partidos_multiples, { local_id: '', visitante_id: '', estado: 'Pendiente', goles_local: '', goles_visitante: '' }]
    });
  };

  const removerPartidoMultiple = (index) => {
    const nuevos = formFixture.partidos_multiples.filter((_, i) => i !== index);
    setFormFixture({ ...formFixture, partidos_multiples: nuevos });
  };

  const actualizarPartidoMultiple = (index, campo, valor) => {
    // Update inmutable y con la forma funcional de setState. Antes hacia
    // `nuevos[index][campo] = valor` sobre el MISMO objeto que ya estaba en el
    // estado: React veia un array nuevo pero el item mutado, y si dos cambios
    // caian en el mismo lote el segundo podia leer un formFixture viejo.
    setFormFixture(f => {
      const nuevos = f.partidos_multiples.map((p, i) => {
        if (i !== index) return p;
        const actualizado = { ...p, [campo]: valor };
        if (campo === 'estado' && valor === 'Pendiente') {
          actualizado.goles_local = '';
          actualizado.goles_visitante = '';
        }
        // Tu club no puede estar de los dos lados: si lo marcas en un lado y ya
        // estaba en el otro, se libera el otro en vez de dejar un cruce invalido.
        if (valor === ID_MI_CLUB) {
          if (campo === 'local_id' && p.visitante_id === ID_MI_CLUB) actualizado.visitante_id = '';
          if (campo === 'visitante_id' && p.local_id === ID_MI_CLUB) actualizado.local_id = '';
        }
        return actualizado;
      });
      return { ...f, partidos_multiples: nuevos };
    });
  };

  // Toma el fixture que copiaste a mano desde la web de la liga y precarga los
  // cruces del modo bloque. NO escribe en `partidos`: el guardado sigue pasando
  // por handleGuardarFixture(), asi que no hay un segundo camino de escritura.
  const importarFechasPegadas = () => {
    const anio = new Date().getFullYear();
    const { cruces, jornadas, avisos } = parseFixturePegado(textoPegado, anio);

    if (!cruces.length) {
      setAvisosImport(avisos.length ? avisos : ['No encontré ningún cruce en el texto pegado.']);
      return;
    }

    const partidos = matchearRivales(cruces, rivales, aliasRivales, miClubGlobal);
    const sinResolver = [...new Set(partidos.flatMap(p => p._sinResolver))];

    setFormFixture(f => ({
      ...f,
      tipo_partido: 'multiple',
      jornada: jornadas[0] || f.jornada,
      partidos_multiples: partidos,
    }));

    setAvisosImport([
      ...avisos,
      `${partidos.length} cruce(s) cargados${jornadas.length > 1 ? ` de ${jornadas.length} jornadas` : ''}.`,
      ...(sinResolver.length
        ? [`No pude identificar: ${sinResolver.join(', ')}. Elegilos a mano abajo y los recuerdo para la próxima.`]
        : []),
    ]);
    setMostrarModalImportar(false);
    setTextoPegado('');
  };

  /* ── SINCRONIZAR CON ARCHIVO ──────────────────────────────────────────── */
  const abrirSync = () => {
    setSyncArchivo(null); setSyncResueltos({}); setSyncExcluidos(new Set()); setMostrarSync(true);
    cargarLigaSync();
  };

  /* La otra fuente: lo que la app ya bajó de segundopalo (Otras
     competencias). Se propone la división donde juega el club y la
     categoría del torneo. */
  const cargarLigaSync = async () => {
    const { data: comps } = await supabase.from('liga_competencias').select('id, nombre, division, categoria, anio, actualizado_at').eq('activa', true).order('anio', { ascending: false }).order('orden');
    const lista = comps || [];
    setLigaCompetencias(lista);
    if (!lista.length) return;
    const primeras = lista.filter((c) => c.categoria === '1ra');
    const { data: j } = await supabase.from('liga_partidos').select('competencia_id, local, visitante')
      .in('competencia_id', primeras.map((c) => c.id)).lte('jornada', 2);
    const hit = (j || []).find((p) => esMiEquipo(p.local, miClubGlobal) || esMiEquipo(p.visitante, miClubGlobal));
    const division = hit ? primeras.find((c) => c.id === hit.competencia_id)?.division : null;
    const cat = categoriaLiga(torneoActivo?.categoria) || '1ra';
    const sugerida = lista.find((c) => c.division === division && c.categoria === cat);
    setLigaElegida(sugerida?.id || '');
  };

  const traerDeLiga = async () => {
    if (!ligaElegida) return;
    setTrayendoLiga(true);
    try {
      const filas = await fetchPaginado(() => supabase.from('liga_partidos').select('*')
        .eq('competencia_id', ligaElegida).order('id_externo'));
      const { cruces, avisos } = crucesDeLiga(filas);
      const comp = ligaCompetencias.find((c) => c.id === ligaElegida);
      setSyncResueltos({});
      setSyncArchivo({ nombre: `Liga · ${comp?.nombre || ligaElegida}`, cruces, avisos });
      if (!cruces.length) showToast('Esa competencia todavía no tiene partidos. Actualizala desde Otras competencias.', 'warning');
    } catch (err) {
      console.error(err);
      showToast('No se pudieron traer los partidos de la liga.', 'error');
    } finally {
      setTrayendoLiga(false);
    }
  };

  const leerArchivoSync = async (e) => {
    const file = e.target.files?.[0];
    if (!file) return;
    const texto = await file.text();
    const { cruces, avisos } = parseFixtureJson(texto);
    setSyncResueltos({});
    setSyncArchivo({ nombre: file.name, cruces, avisos });
    e.target.value = '';
  };

  // Reconoce los equipos con lo mismo que el pegado (rivales + alias + tu
  // club) y después aplica lo que elegiste a mano para los que no salieron.
  const syncPartidos = useMemo(() => {
    if (!syncArchivo?.cruces?.length) return [];
    return matchearRivales(syncArchivo.cruces, rivales, aliasRivales, miClubGlobal).map((m) => {
      const loc = m.local_id || syncResueltos[m._crudo.local] || '';
      const vis = m.visitante_id || syncResueltos[m._crudo.visitante] || '';
      return { ...m, local_id: loc, visitante_id: vis, _sinResolver: [!loc && m._crudo.local, !vis && m._crudo.visitante].filter(Boolean) };
    });
  }, [syncArchivo, rivales, aliasRivales, miClubGlobal, syncResueltos]);

  const syncSinResolverOriginal = useMemo(() => {
    if (!syncArchivo?.cruces?.length) return [];
    const m = matchearRivales(syncArchivo.cruces, rivales, aliasRivales, miClubGlobal);
    return [...new Set(m.flatMap((x) => x._sinResolver))].sort();
  }, [syncArchivo, rivales, aliasRivales, miClubGlobal]);

  const syncPlan = useMemo(() => (
    syncPartidos.length && torneoActivo
      ? planificarSincronizacion(syncPartidos, fixture, rivales, {
          clubId, torneo: torneoActivo, miClub: miClubGlobal, miEscudo: localStorage.getItem('escudo_url') || null,
        })
      : null
  ), [syncPartidos, fixture, rivales, torneoActivo, clubId, miClubGlobal]);

  const syncItems = useMemo(() => itemsElegibles(syncPlan), [syncPlan]);
  const syncElegidos = useMemo(
    () => new Set(syncItems.filter((i) => !syncGruposOff.has(i.grupo) && !syncExcluidos.has(i.clave)).map((i) => i.clave)),
    [syncItems, syncGruposOff, syncExcluidos]
  );

  const alternarGrupoSync = (grupo) => {
    setSyncGruposOff((prev) => {
      const sig = new Set(prev);
      if (sig.has(grupo)) sig.delete(grupo); else sig.add(grupo);
      try { localStorage.setItem('sync_grupos_off', JSON.stringify([...sig])); } catch { /* sin storage */ }
      return sig;
    });
    // Al prender un grupo vuelven todos sus partidos; al apagarlo no importa.
    setSyncExcluidos((prev) => new Set([...prev].filter((k) => !k.startsWith(`${grupo}:`))));
  };

  const alternarItemSync = (item) => {
    if (syncGruposOff.has(item.grupo)) {
      // Prender uno solo de un grupo apagado: se prende el grupo y quedan afuera los demás.
      alternarGrupoSync(item.grupo);
      setSyncExcluidos((prev) => new Set([...prev, ...syncItems.filter((i) => i.grupo === item.grupo && i.clave !== item.clave).map((i) => i.clave)]));
      return;
    }
    setSyncExcluidos((prev) => {
      const sig = new Set(prev);
      if (sig.has(item.clave)) sig.delete(item.clave); else sig.add(item.clave);
      return sig;
    });
  };

  const aplicarSync = async () => {
    if (!syncPlan) return;
    const { updates, inserts } = elegirCambios(syncPlan, syncElegidos);
    if (!updates.length && !inserts.length) return showToast('No elegiste nada para traer.', 'warning');

    setSincronizando(true);
    let errores = 0;
    for (let i = 0; i < inserts.length; i += 100) {
      const { error } = await supabase.from('partidos').insert(inserts.slice(i, i + 100));
      if (error) { errores += inserts.slice(i, i + 100).length; console.error('[Sync] insert:', error.message); }
    }
    // De a 10 a la vez: son updates sueltos (cada partido cambia distinto).
    for (let i = 0; i < updates.length; i += 10) {
      const res = await Promise.all(updates.slice(i, i + 10).map((u) => supabase.from('partidos').update(u.cambios).eq('id', u.id)));
      res.forEach((r) => { if (r.error) { errores += 1; console.error('[Sync] update:', r.error.message); } });
    }
    // Los nombres resueltos a mano quedan como alias para la próxima.
    const alias = aliasDeResueltos(syncResueltos, rivales).filter((a) => !aliasRivales.some((x) => x.alias_norm === a.alias_norm));
    if (alias.length) {
      const { data: guardados, error: errAlias } = await supabase.from('rivales_alias')
        .upsert(alias.map((a) => ({ ...a, club_id: clubId })), { onConflict: 'club_id, alias_norm', ignoreDuplicates: true })
        .select('rival_id, alias, alias_norm');
      if (errAlias) console.error('[Sync] alias:', errAlias.message);
      if (guardados?.length) setAliasRivales((prev) => [...prev, ...guardados]);
    }
    setSincronizando(false);
    await fetchFixture(torneoActivo.id, torneoActivo.categoria);
    setMostrarSync(false);
    const hechos = inserts.length + updates.length - errores;
    showToast(errores
      ? `Se aplicaron ${hechos} cambios y fallaron ${errores}. Mirá la consola para el detalle.`
      : `Listo: ${inserts.length} partidos nuevos y ${updates.length} actualizados.`, errores ? 'warning' : 'success');
  };

  const handleGuardarFixture = async () => {
    const miEscudoGlobal = localStorage.getItem('escudo_url') || null;

    if (formFixture.tipo_partido === 'propio') {
      if (!formFixture.jornada) return showToast("La Jornada es obligatoria", "warning");
      if (!formFixture.rival_id) return showToast("Rival obligatorio", "warning");
      const rivalSeleccionado = rivales.find(r => r.id === formFixture.rival_id);
      
      const nuevoPartido = {
        club_id: clubId,
        torneo_id: torneoActivo.id,
        rival_id: formFixture.rival_id,
        rival: rivalSeleccionado ? rivalSeleccionado.nombre : '',
        escudo_rival: rivalSeleccionado ? rivalSeleccionado.escudo : null,
        nombre_propio: miClubGlobal,
        escudo_propio: miEscudoGlobal,
        jornada: formFixture.jornada,
        fecha: formFixture.fecha_partido, 
        condicion: formFixture.condicion,
        estado: formFixture.estado,
        goles_propios: formFixture.goles_propios,
        goles_rival: formFixture.goles_rival,
        categoria: torneoActivo.categoria, 
        competicion: torneoActivo.nombre 
      };

      const { error } = await supabase.from('partidos').insert([nuevoPartido]);
      if (!error) {
        cerrarModalYRefrescar();
        showToast("¡Fecha agregada al fixture!", "success");
      } else showToast("Error al agregar: " + error.message, "error");

    } else {
      // Con el importador, cada cruce puede traer su propia jornada (un solo
      // pegado puede abarcar varias fechas), asi que el campo global de arriba
      // solo es obligatorio cuando algun cruce no la trae.
      const faltaJornada = formFixture.partidos_multiples.some(p => !p.jornada);
      if (faltaJornada && !formFixture.jornada) {
        return showToast("La Jornada es obligatoria para el bloque", "warning");
      }
      
      const crucesValidos = formFixture.partidos_multiples.filter(p => p.local_id && p.visitante_id);
      
      if (crucesValidos.length === 0) return showToast("Debes configurar al menos un cruce válido", "warning");
      if (crucesValidos.some(p => p.local_id === p.visitante_id)) return showToast("Un equipo no puede jugar contra sí mismo", "warning");

      const arrayPartidosAInsertar = crucesValidos.map(p => {
        const esMiLocal = p.local_id === ID_MI_CLUB;
        const esMiVisitante = p.visitante_id === ID_MI_CLUB;

        const base = {
          club_id: clubId,
          torneo_id: torneoActivo.id,
          jornada: p.jornada || formFixture.jornada,
          // La fecha del cruce gana sobre el campo DIA del modal: el importador
          // la deduce de las cabeceras ("Sabado, 22 de agosto") y cada cruce de
          // una misma jornada puede jugarse un dia distinto.
          // `|| null` porque una cadena vacia revienta contra una columna date.
          fecha: (p._crudo?.fecha || formFixture.fecha_partido) || null,
          estado: p.estado,
          categoria: torneoActivo.categoria,
          competicion: torneoActivo.nombre
        };

        // TU CLUB EN LA CARGA MULTIPLE: si marcaste MI CLUB de un lado, el cruce
        // se guarda igual que si lo hubieras cargado de a uno (condicion
        // Local/Visitante, tu nombre en `nombre_propio`, sin `local_rival_id`).
        // Asi cargas la fecha entera de una sola vez, incluido tu partido, y
        // `esMiPartido` lo sigue reconociendo como propio.
        if (esMiLocal || esMiVisitante) {
          const eqRival = rivales.find(r => r.id === (esMiLocal ? p.visitante_id : p.local_id));
          if (!eqRival) return null;

          const golesMios = esMiLocal ? p.goles_local : p.goles_visitante;
          const golesSuyos = esMiLocal ? p.goles_visitante : p.goles_local;

          return {
            ...base,
            rival_id: eqRival.id,
            rival: eqRival.nombre,
            escudo_rival: eqRival.escudo,
            nombre_propio: miClubGlobal,
            escudo_propio: miEscudoGlobal,
            condicion: esMiLocal ? 'Local' : 'Visitante',
            goles_propios: p.estado === 'Finalizado' ? (Number(golesMios) || 0) : 0,
            goles_rival: p.estado === 'Finalizado' ? (Number(golesSuyos) || 0) : 0
          };
        }

        const eqLocal = rivales.find(r => r.id === p.local_id);
        const eqVisita = rivales.find(r => r.id === p.visitante_id);
        if (!eqLocal || !eqVisita) return null;

        return {
          ...base,
          rival_id: eqVisita.id,
          rival: eqVisita.nombre,
          escudo_rival: eqVisita.escudo,
          nombre_propio: eqLocal.nombre,
          // FK del local: antes el equipo local de un cruce ajeno quedaba
          // guardado SOLO por nombre, asi que no se lo podia encontrar por id
          // y renombrar un rival le rompia el historial en silencio.
          local_rival_id: eqLocal.id,
          escudo_propio: eqLocal.escudo,
          condicion: 'Neutral',
          goles_propios: p.estado === 'Finalizado' ? (Number(p.goles_local) || 0) : 0,
          goles_rival: p.estado === 'Finalizado' ? (Number(p.goles_visitante) || 0) : 0
        };
      }).filter(Boolean);

      if (arrayPartidosAInsertar.length === 0) {
        return showToast("No quedó ningún cruce válido para guardar", "warning");
      }

      const { error } = await supabase.from('partidos').insert(arrayPartidosAInsertar); 
      
      if (!error) {
        // Persistimos los nombres que resolviste a mano para no volver a
        // preguntarlos. El error se traga a proposito: que falle la memoria de
        // alias no puede tirar abajo un fixture que ya se guardo bien.
        const aliasNuevos = calcularAliasNuevos(formFixture.partidos_multiples, rivales, aliasRivales);
        if (aliasNuevos.length) {
          const { data: guardados, error: errAlias } = await supabase
            .from('rivales_alias')
            .upsert(
              aliasNuevos.map(a => ({ ...a, club_id: clubId })),
              { onConflict: 'club_id, alias_norm', ignoreDuplicates: true }
            )
            .select('rival_id, alias, alias_norm');
          if (errAlias) console.error('[Torneos] no pude guardar alias:', errAlias.message);
          if (guardados?.length) setAliasRivales(prev => [...prev, ...guardados]);
        }

        cerrarModalYRefrescar();
        showToast(`¡Se agregaron ${arrayPartidosAInsertar.length} partidos al fixture!`, "success");
      } else showToast("Error al agregar cruces: " + error.message, "error");
    }
  };

  // Vincula un video de YouTube a cualquier partido del fixture, incluidos los
  // cruces entre terceros. Para esos cruces esta es la unica puerta de entrada:
  // no pasan por el Resumen porque no se trackean.
  const abrirEdicionVideo = (partido) => {
    setVideoEditando(partido.id);
    setVideoUrlTemp(partido.video_url || '');
  };

  const guardarVideoFixture = async (idPartido) => {
    setGuardandoVideo(true);
    const url = videoUrlTemp.trim() || null;
    const { error } = await supabase.from('partidos').update({ video_url: url }).eq('id', idPartido);
    setGuardandoVideo(false);
    if (error) return showToast("Error al guardar el video: " + error.message, "error");
    setFixture(prev => prev.map(f => f.id === idPartido ? { ...f, video_url: url } : f));
    setVideoEditando(null);
    setVideoUrlTemp('');
    showToast(url ? "Video vinculado. Ya lo podés cortar desde Videoanálisis." : "Video desvinculado.", "success");
  };

  const abrirReprogramar = (partido) => {
    setVideoEditando(null); // que no queden dos formularios abiertos en la misma fila
    setPartidoEditando(partido.id);
    setFormReprogramar({
      fecha: partido.fecha || '',
      horario: partido.horario || '',
      jornada: partido.jornada || '',
      condicion: partido.condicion || 'Local',
    });
  };

  const guardarReprogramar = async (idPartido) => {
    const jornada = formReprogramar.jornada.trim();
    if (!jornada) return showToast("La jornada no puede quedar vacía", "warning");

    /* Fecha y horario se guardan como null cuando están vacíos, no como ''.
       Una cadena vacía en una columna date rompe el insert, y además "sin
       fecha" y "fecha vacía" tienen que ser lo mismo para el resto de la app
       (el tablón y la previa de partido preguntan por null). */
    const cambios = {
      fecha: formReprogramar.fecha || null,
      horario: formReprogramar.horario.trim() || null,
      jornada,
      condicion: formReprogramar.condicion,
    };

    setGuardandoReprogramar(true);
    const { error } = await supabase.from('partidos').update(cambios).eq('id', idPartido);
    setGuardandoReprogramar(false);
    if (error) return showToast("Error al reprogramar: " + error.message, "error");

    /* Se actualiza en memoria en vez de recargar todo el fixture: es más
       rápido y no pierde los filtros ni la posición del scroll. */
    setFixture(prev => prev.map(f => (f.id === idPartido ? { ...f, ...cambios } : f)));
    setPartidoEditando(null);
    showToast(cambios.fecha ? `Partido reprogramado para el ${cambios.fecha}.` : "Partido guardado sin fecha.", "success");
  };

  const abrirModalRuedas = () => {
    setFormRuedas({ fechas_primera_rueda: torneoActivo?.fechas_primera_rueda ?? '' });
    setMostrarModalRuedas(true);
  };

  const handleGuardarRuedas = async () => {
    if (!torneoActivo) return;
    const raw = String(formRuedas.fechas_primera_rueda).trim();
    const valor = raw === '' ? null : parseInt(raw, 10);

    if (valor !== null && (Number.isNaN(valor) || valor < 1)) {
      return showToast('Ingresá un número de fechas válido (o dejalo vacío para desactivar).', 'warning');
    }

    const { error } = await supabase.from('torneos').update({ fechas_primera_rueda: valor }).eq('id', torneoActivo.id);
    if (error) return showToast('Error al guardar la configuración: ' + error.message, 'error');

    const actualizado = { ...torneoActivo, fechas_primera_rueda: valor };
    setTorneoActivo(actualizado);
    setTorneos(prev => prev.map(t => (t.id === actualizado.id ? actualizado : t)));
    setFiltroRueda('Todas');
    setMostrarModalRuedas(false);
    showToast(valor ? `Primera Rueda: fechas 1 a ${valor}` : 'Ruedas desactivadas para este torneo', 'success');
  };

  const cerrarModalYRefrescar = () => {
    setMostrarModalFixture(false);
    fetchFixture(torneoActivo.id, torneoActivo.categoria);
    setFormFixture({
      tipo_partido: 'propio', jornada: '', fecha_partido: '', rival_id: '', condicion: 'Local', estado: 'Pendiente', goles_propios: 0, goles_rival: 0,
      partidos_multiples: [{ local_id: '', visitante_id: '', estado: 'Pendiente', goles_local: '', goles_visitante: '' }]
    });
    setAvisosImport([]);
    setTextoPegado('');
  };

  /* ══════════════════════════════════════════════════════════════════════
     CARGA DE RESULTADOS

     Antes, cada tecla del marcador disparaba un update Y un fetchFixture
     entero, y como el input estaba controlado por el dato del servidor, el
     número recién aparecía cuando esa ida y vuelta terminaba. Escribir "10"
     eran dos escrituras y dos recargas completas del fixture, y entre medio
     el segundo dígito leía el valor viejo y pisaba al primero.

     Ahora lo que tipeás vive en `marcadores` y se ve al instante; la
     escritura sale sola 700 ms después de que dejás de tipear (o al salir
     del campo, o con Enter). Y en vez de recargar todo, se actualiza el
     partido en memoria: la tabla de posiciones sale de un useMemo sobre
     `fixture`, así que se recalcula igual.
     ══════════════════════════════════════════════════════════════════════ */

  // Lo que el usuario está tipeando, por partido. Sale de acá recién cuando
  // se confirma la escritura, para que el campo nunca "salte" al valor viejo.
  const [marcadores, setMarcadores] = useState({});
  const [guardadoGoles, setGuardadoGoles] = useState({}); // id -> 'guardando' | 'ok'
  const temporizadores = React.useRef({});
  /* El borrador vive TAMBIÉN en una ref, y esa es la que manda al guardar.
     El setTimeout del debounce se crea en el render de una tecla y su closure
     ve el estado de ese momento: leyendo de ahí, tipear "10" guardaba 1.
     La ref siempre tiene lo último; el estado es sólo para pintar. */
  const borradores = React.useRef({});
  const versiones = React.useRef({});

  const aNumero = (v) => {
    const n = Number(v);
    return v === '' || v == null || Number.isNaN(n) ? 0 : n;
  };

  // El valor que muestra el input: lo tipeado si hay borrador, si no lo guardado.
  const golDe = (partido, campo) => {
    const borrador = marcadores[partido.id];
    if (borrador && borrador[campo] !== undefined) return borrador[campo];
    return partido[campo] ?? 0;
  };

  /* Al enfocar se selecciona todo para que el primer dígito reemplace en vez
     de agregarse: casi todos los marcadores arrancan en 0 y sin esto tipear
     "3" deja "03" o "30". Va en un setTimeout porque el click coloca el
     cursor DESPUÉS de que corre onFocus, y deshace la selección. */
  const escribirGol = (partido, campo, valor) => {
    /* El borrador guarda SIEMPRE los dos goles: el que se está tipeando y el
       otro tal como está ahora. Así el guardado no necesita volver a mirar
       `fixture`, que en el closure del debounce también estaría viejo. */
    const previo = borradores.current[partido.id] || {
      goles_propios: partido.goles_propios ?? 0,
      goles_rival: partido.goles_rival ?? 0,
    };
    const borrador = { ...previo, [campo]: valor };
    borradores.current[partido.id] = borrador;
    versiones.current[partido.id] = (versiones.current[partido.id] || 0) + 1;

    setMarcadores(prev => ({ ...prev, [partido.id]: borrador }));
    setGuardadoGoles(prev => ({ ...prev, [partido.id]: 'guardando' }));
    clearTimeout(temporizadores.current[partido.id]);
    temporizadores.current[partido.id] = setTimeout(() => guardarGoles(partido.id), 700);
  };

  const guardarGoles = async (id) => {
    clearTimeout(temporizadores.current[id]);
    const borrador = borradores.current[id];
    if (!borrador) return;
    const version = versiones.current[id];

    const cambios = {
      goles_propios: aNumero(borrador.goles_propios),
      goles_rival: aNumero(borrador.goles_rival),
      estado: 'Finalizado',
    };

    const { error } = await supabase.from('partidos').update(cambios).eq('id', id);
    if (error) {
      setGuardadoGoles(prev => ({ ...prev, [id]: null }));
      return showToast('No se pudo guardar el resultado: ' + error.message, 'error');
    }

    setFixture(prev => prev.map(f => (f.id === id ? { ...f, ...cambios } : f)));
    /* El borrador se limpia sólo si nadie siguió tipeando mientras iba la
       escritura. Si la versión cambió, el campo tiene algo más nuevo que lo
       que acabamos de mandar y borrarlo se comería esas teclas. */
    if (versiones.current[id] === version) {
      delete borradores.current[id];
      setMarcadores(prev => { const { [id]: _, ...resto } = prev; return resto; });
    }
    setGuardadoGoles(prev => ({ ...prev, [id]: 'ok' }));
    setTimeout(() => setGuardadoGoles(prev => (prev[id] === 'ok' ? { ...prev, [id]: null } : prev)), 1600);
  };

  // Para los botones (carga manual, reset): son una acción puntual, van
  // derecho y con aviso, sin pasar por el borrador.
  const actualizarResultado = async (id, goles_propios, goles_rival, estado) => {
    const cambios = { goles_propios: aNumero(goles_propios), goles_rival: aNumero(goles_rival), estado };
    const { error } = await supabase.from('partidos').update(cambios).eq('id', id);
    if (error) return showToast('No se pudo actualizar: ' + error.message, 'error');
    clearTimeout(temporizadores.current[id]);
    delete borradores.current[id];
    versiones.current[id] = (versiones.current[id] || 0) + 1;
    setMarcadores(prev => { const { [id]: _, ...resto } = prev; return resto; });
    setFixture(prev => prev.map(f => (f.id === id ? { ...f, ...cambios } : f)));
    if (estado === 'Finalizado') showToast("Resultado actualizado", "success");
  };

  const actualizarPenales = async (id, penales_propios, penales_rival) => {
    const pp = (penales_propios === '' || penales_propios == null) ? null : Number(penales_propios);
    const pr = (penales_rival === '' || penales_rival == null) ? null : Number(penales_rival);
    const { error } = await supabase.from('partidos').update({ penales_propios: pp, penales_rival: pr }).eq('id', id);
    if (error) { showToast('No se pudieron guardar los penales: ' + error.message, 'error'); return; }
    setFixture(prev => prev.map(f => (f.id === id ? { ...f, penales_propios: pp, penales_rival: pr } : f)));
    showToast('Penales guardados', 'success');
  };

  /* Si te vas de la pantalla con algo a medio tipear, que igual se guarde.
     No se puede llamar a guardarGoles: toca estado de un componente que ya
     no existe. Se manda la escritura pelada y listo; el resultado no importa
     porque no hay nada que pintar. */
  const refsParaSalir = React.useRef({ borradores, versiones, temporizadores });
  useEffect(() => {
    const refs = refsParaSalir.current;
    return () => {
      Object.values(refs.temporizadores.current).forEach(clearTimeout);
      Object.entries(refs.borradores.current).forEach(([id, borrador]) => {
        supabase.from('partidos').update({
          goles_propios: Number(borrador.goles_propios) || 0,
          goles_rival: Number(borrador.goles_rival) || 0,
          estado: 'Finalizado',
        }).eq('id', id).then(({ error }) => {
          if (error) console.error('[Torneos] no se pudo guardar el resultado al salir:', error.message);
        });
      });
      refs.borradores.current = {};
    };
  }, []);

  const esCopa = torneoActivo?.tipo === 'Copa';
  const ORDEN_RONDAS = ['64avos','32avos','treintaidosavos','16avos','dieciseisavos','octavos','cuartos','semi','final','definici'];
  const rondasLlave = useMemo(() => {
    const map = new Map();
    (fixture || []).forEach(p => { const j = p.jornada || 'Sin ronda'; if (!map.has(j)) map.set(j, []); map.get(j).push(p); });
    const idx = (name) => { const n = String(name).toLowerCase().trim(); const i = ORDEN_RONDAS.findIndex(o => n.includes(o)); return i === -1 ? 500 : i; };
    return [...map.entries()]
      .sort((a, b) => idx(a[0]) - idx(b[0]) || String(a[0]).localeCompare(String(b[0]), undefined, { numeric: true }))
      .map(([ronda, cruces]) => ({ ronda, cruces }));
  }, [fixture]);

  const eliminarPartido = async (idPartido) => {
    const { count, error: errorEventos } = await supabase
      .from('eventos')
      .select('*', { count: 'exact', head: true })
      .eq('id_partido', idPartido);

    if (errorEventos) return showToast("Error al verificar datos: " + errorEventos.message, "error");

    if (count > 0) {
      return showToast(`BLOQUEO: Este partido tiene ${count} acciones. No podés borrarlo desde acá.`, "error");
    }

    if (window.confirm("Este partido está completamente vacío. ¿Estás seguro de que querés eliminarlo?")) {
      const { error } = await supabase.from('partidos').delete().eq('id', idPartido);
      if (!error) {
        fetchFixture(torneoActivo.id, torneoActivo.categoria);
        showToast("Partido eliminado", "info");
      } else {
        showToast("Error al eliminar: " + error.message, "error");
      }
    }
  };

  const irATrackear = (partido) => navigate('/toma-datos', { state: { partido } });

  /* ── RUEDAS ── */
  const jornadasOrdenadas = useMemo(() => ordenarJornadas(fixture.map(f => f.jornada)), [fixture]);

  const hayRuedas = tieneRuedasConfiguradas(torneoActivo);

  const ruedaDe = useMemo(
    () => (f) => ruedaDePartido(f, torneoActivo, jornadasOrdenadas),
    [torneoActivo, jornadasOrdenadas]
  );

  /* Todo el análisis (stats, tabla, reporte, fixture) trabaja sobre esta lista,
     así el filtro de rueda es coherente en toda la pantalla. */
  const fixtureRueda = useMemo(() => {
    if (!hayRuedas || filtroRueda === 'Todas') return fixture;
    return fixture.filter(f => ruedaDe(f) === filtroRueda);
  }, [fixture, hayRuedas, filtroRueda, ruedaDe]);

  /* Si cambio de torneo y el nuevo no tiene ruedas, reseteo el filtro */
  useEffect(() => {
    if (!hayRuedas && filtroRueda !== 'Todas') setFiltroRueda('Todas');
  }, [hayRuedas, filtroRueda]);

  const { stats, local, visitante, racha, historial, vallasInvictas, chartDataEvolucion, chartDataLocalia, ptsTotales, eficacia } = useMemo(() => {
    const partidosMios = fixtureRueda.filter(f => (f.nombre_propio === miClubGlobal || !f.nombre_propio) && (f.estado === 'Finalizado' || f.estado === 'Jugado')).sort((a,b) => {
      if(a.fecha && b.fecha) return new Date(a.fecha) - new Date(b.fecha);
      return a.id - b.id;
    });

    const s = { pj: 0, pg: 0, pe: 0, pp: 0, gf: 0, gc: 0 };
    const l = { pj: 0, pg: 0, pe: 0, pp: 0, gf: 0, gc: 0, pts: 0 };
    const v = { pj: 0, pg: 0, pe: 0, pp: 0, gf: 0, gc: 0, pts: 0 };
    let rList = [];
    let hList = []; // historial detallado para la ventana de racha
    let vIn = 0;
    let chartEvol = [];

    partidosMios.forEach((f, index) => {
        s.pj++;
        const gp = Number(f.goles_propios) || 0;
        const gr = Number(f.goles_rival) || 0;
        s.gf += gp;
        s.gc += gr;
        
        let res = 'E';
        if (gp > gr) { s.pg++; res = 'V'; }
        else if (gp < gr) { s.pp++; res = 'D'; }
        else { s.pe++; }
        
        rList.push(res);
        hList.push({
          res, gf: gp, gc: gr,
          jornada: f.jornada || '',
          rival: f.rival || 'Rival',
          condicion: f.condicion || '',
          fecha: f.fecha || ''
        });
        if (gr === 0) vIn++;

        if (f.condicion === 'Local') {
            l.pj++; l.gf += gp; l.gc += gr;
            if (res === 'V') { l.pg++; l.pts+=3; }
            if (res === 'E') { l.pe++; l.pts+=1; }
            if (res === 'D') { l.pp++; }
        } else if (f.condicion === 'Visitante') {
            v.pj++; v.gf += gp; v.gc += gr;
            if (res === 'V') { v.pg++; v.pts+=3; }
            if (res === 'E') { v.pe++; v.pts+=1; }
            if (res === 'D') { v.pp++; }
        }

        chartEvol.push({
            name: f.jornada || `F${index+1}`,
            GF: gp,
            GC: gr,
            DIF: gp - gr
        });
    });

    const efi = s.pj > 0 ? (((s.pg * 3 + s.pe) / (s.pj * 3)) * 100).toFixed(1) : 0;
    const ptsTot = (s.pg * 3) + (s.pe * 1);

    const cLocalia = [
        { name: 'Local', Eficacia: l.pj > 0 ? Number(((l.pts / (l.pj * 3)) * 100).toFixed(0)) : 0, GF: l.gf, GC: l.gc },
        { name: 'Visitante', Eficacia: v.pj > 0 ? Number(((v.pts / (v.pj * 3)) * 100).toFixed(0)) : 0, GF: v.gf, GC: v.gc }
    ];

    return { stats: s, local: l, visitante: v, racha: rList, historial: hList, vallasInvictas: vIn, chartDataEvolucion: chartEvol, chartDataLocalia: cLocalia, ptsTotales: ptsTot, eficacia: efi };
  }, [fixtureRueda, miClubGlobal]);

  /* Resumen de los últimos N partidos (5 o 10) */
  const resumenRacha = useMemo(() => {
    const ventana = historial.slice(-ventanaRacha);
    const r = { pj: ventana.length, pg: 0, pe: 0, pp: 0, gf: 0, gc: 0, pts: 0, ventana };
    ventana.forEach(h => {
      r.gf += h.gf; r.gc += h.gc;
      if (h.res === 'V') { r.pg++; r.pts += 3; }
      else if (h.res === 'E') { r.pe++; r.pts += 1; }
      else r.pp++;
    });
    r.ptsPosibles = r.pj * 3;
    r.efectividad = r.ptsPosibles > 0 ? ((r.pts / r.ptsPosibles) * 100).toFixed(0) : 0;
    return r;
  }, [historial, ventanaRacha]);

  /* La tabla se calcula en analisisTorneo.js para poder pedirla también por
     rueda y por equipo en las solapas nuevas. Es la misma lógica que estaba
     acá: verificado contra 600 fixtures al azar en los tres modos, sin una
     sola diferencia. */
  const tablaPosiciones = useMemo(
    () => calcularTabla(fixtureRueda, miClubGlobal, modoTabla),
    [fixtureRueda, miClubGlobal, modoTabla]
  );

  /* ══════════════════════════════════════════════════════════════════════
     SOLAPAS COMPARAR Y MI EQUIPO

     Regla de la pantalla: si hay un filtro arriba, filtra todo. Mi equipo y
     la comparación entre equipos usan `fixtureRueda`. La única excepción es
     comparar 1ª contra 2ª rueda, que necesita las dos por definición.
     ══════════════════════════════════════════════════════════════════════ */

  const equiposDelTorneo = useMemo(
    () => equiposDe(fixture, miClubGlobal).filter(e => e !== miClubGlobal),
    [fixture, miClubGlobal]
  );

  // Un rival por defecto, para que la solapa no arranque vacía.
  useEffect(() => {
    if (!rivalComparar && equiposDelTorneo.length > 0) setRivalComparar(equiposDelTorneo[0]);
    if (rivalComparar && !equiposDelTorneo.includes(rivalComparar)) setRivalComparar(equiposDelTorneo[0] || '');
  }, [equiposDelTorneo, rivalComparar]);

  /* Un "lado" de la comparación: los números de un equipo sobre un conjunto
     de partidos, más su puesto en la tabla de ESE conjunto. El puesto se
     calcula con la tabla del subconjunto a propósito: "3º en la primera
     rueda" es un dato distinto de "3º en el torneo". */
  const armarLado = React.useCallback((rotulo, partidos, equipo) => {
    const resultados = resultadosDe(partidos, equipo, miClubGlobal);
    return {
      rotulo, equipo, resultados,
      stats: statsDe(resultados),
      rachas: rachasDe(resultados),
      puesto: puestoDe(calcularTabla(partidos, miClubGlobal), equipo),
      ...mejorYPeor(resultados),
    };
  }, [miClubGlobal]);

  const comparacion = useMemo(() => {
    if (modoComparar === 'ruedas') {
      if (!hayRuedas) return null;
      const r1 = fixture.filter(f => ruedaDe(f) === 1);
      const r2 = fixture.filter(f => ruedaDe(f) === 2);
      return {
        tipo: 'ruedas',
        a: armarLado('1ª RUEDA', r1, miClubGlobal),
        b: armarLado('2ª RUEDA', r2, miClubGlobal),
      };
    }
    if (!rivalComparar) return null;
    return {
      tipo: 'equipos',
      a: armarLado(miClubGlobal || 'MI EQUIPO', fixtureRueda, miClubGlobal),
      b: armarLado(rivalComparar, fixtureRueda, rivalComparar),
    };
  }, [modoComparar, fixture, fixtureRueda, hayRuedas, ruedaDe, miClubGlobal, rivalComparar, armarLado]);

  /* Mi equipo en lo que está filtrado arriba (si se eligió una rueda, esa rueda). */
  const miEquipo = useMemo(() => {
    if (!miClubGlobal) return null;
    const resultados = resultadosDe(fixtureRueda, miClubGlobal, miClubGlobal);
    if (resultados.length === 0) return null;
    const deLocal = resultados.filter(r => r.condicion === 'Local');
    const deVisita = resultados.filter(r => r.condicion === 'Visitante');
    return {
      resultados,
      stats: statsDe(resultados),
      rachas: rachasDe(resultados),
      local: statsDe(deLocal),
      visitante: statsDe(deVisita),
      puesto: puestoDe(calcularTabla(fixtureRueda, miClubGlobal), miClubGlobal),
      totalEquipos: calcularTabla(fixtureRueda, miClubGlobal).length,
      ...mejorYPeor(resultados),
    };
  }, [fixtureRueda, miClubGlobal]);

  /* ══ LAS PLACAS DEL TORNEO ══
     La de tabla sale de la vista que el usuario está mirando (rueda y modo
     local/visitante incluidos): si filtró la segunda rueda, la placa es de la
     segunda rueda. La de campaña sale de "Mi equipo", que también respeta el
     filtro de rueda (sin filtro, es el torneo entero).

     `miClubGlobal` es la CLAVE con la que mi equipo aparece en la tabla (viene
     con el sufijo de categoría). El nombre que se imprime sale de
     `clubes.nombre`, que es el que se configura en Configuración. */
  const escudosDelTorneo = useMemo(() => {
    const m = {};
    calcularTabla(fixture, miClubGlobal).forEach(t => { if (t.escudo) m[t.nombre] = t.escudo; });
    return m;
  }, [fixture, miClubGlobal]);

  const datosPlacaTabla = useMemo(() => {
    const jugados = fixtureRueda.filter(f => f.estado === 'Finalizado' || f.estado === 'Jugado').length;
    return {
      club: datosDelClub(perfil),
      info: {
        torneo: torneoActivo?.nombre || '',
        categoria: torneoActivo?.categoria || filtroCategoria || '',
        jornada: [
          filtroRueda !== 'Todas' ? `${filtroRueda}ª RUEDA` : null,
          `${jugados} DE ${fixtureRueda.length} PARTIDOS JUGADOS`,
        ].filter(Boolean).join(' · '),
      },
      tabla: tablaPosiciones,
      clave: miClubGlobal,
      modo: modoTabla,
    };
  }, [perfil, torneoActivo, filtroCategoria, filtroRueda, fixtureRueda, tablaPosiciones, miClubGlobal, modoTabla]);

  const datosPlacaCampana = useMemo(() => {
    if (!miEquipo) return null;
    return {
      club: datosDelClub(perfil),
      info: {
        torneo: torneoActivo?.nombre || '',
        categoria: torneoActivo?.categoria || filtroCategoria || '',
        puesto: miEquipo.puesto,
        equipos: miEquipo.totalEquipos,
      },
      stats: miEquipo.stats,
      resultados: miEquipo.resultados,
      escudos: escudosDelTorneo,
    };
  }, [perfil, torneoActivo, filtroCategoria, miEquipo, escudosDelTorneo]);

  const reporteLiga = useMemo(() => {
    if (!fixtureRueda || fixtureRueda.length === 0) return null;
    
    let mayorGoleada = { dif: -1, text: '', equipoLocal: '', equipoVisita: '' };
    let partidosJugadosTotales = 0;
    let golesTotalesLiga = 0;
    let partidosOver3 = 0;
    let partidosOver5 = 0;

    fixtureRueda.filter(f => f.estado === 'Finalizado' || f.estado === 'Jugado').forEach(f => {
      const esMiPartido = (!f.nombre_propio || f.nombre_propio === miClubGlobal) || (f.rival === miClubGlobal);
      
      let equipoLocal = ''; let equipoVisita = '';
      let golesLocal = 0; let golesVisita = 0;

      if (esMiPartido) {
        if (f.condicion === 'Visitante') {
           equipoLocal = f.rival || 'Rival Desconocido'; equipoVisita = miClubGlobal;
           golesLocal = Number(f.goles_rival) || 0; golesVisita = Number(f.goles_propios) || 0;
        } else {
           equipoLocal = miClubGlobal; equipoVisita = f.rival || 'Rival Desconocido';
           golesLocal = Number(f.goles_propios) || 0; golesVisita = Number(f.goles_rival) || 0;
        }
      } else {
        equipoLocal = f.nombre_propio || miClubGlobal; equipoVisita = f.rival || 'Rival Desconocido';
        golesLocal = Number(f.goles_propios) || 0; golesVisita = Number(f.goles_rival) || 0;
      }

      partidosJugadosTotales++;
      const golesPartido = golesLocal + golesVisita;
      golesTotalesLiga += golesPartido;
      if (golesPartido > 3) partidosOver3++;
      if (golesPartido > 5) partidosOver5++;

      const difGoles = Math.abs(golesLocal - golesVisita);
      if (difGoles > mayorGoleada.dif) {
        mayorGoleada = { dif: difGoles, text: `${equipoLocal} ${golesLocal} - ${golesVisita} ${equipoVisita}` };
      }
    });

    if (partidosJugadosTotales === 0) return null;

    const rankings = [...tablaPosiciones].sort((a, b) => b.pts - a.pts);
    const masGoleador = [...rankings].sort((a,b) => b.gf - a.gf)[0];
    const mejorDefensa = [...rankings].filter(t => t.pj > 0).sort((a,b) => a.gc - b.gc)[0]; 
    const mejorLocal = [...rankings].sort((a,b) => b.ptsL - a.ptsL)[0];
    const mejorVisita = [...rankings].sort((a,b) => b.ptsV - a.ptsV)[0];

    const powerRankingData = rankings.filter(t => t.pj > 0).map(t => {
      const pctPuntos = (t.pts / (t.pj * 3)) * 100;
      const gfProm = t.gf / t.pj;
      const gcProm = t.gc / t.pj;
      const dominioRaw = (pctPuntos * 0.5) + (t.difGeneral * 1.5) + (gfProm * 5) - (gcProm * 5);
      
      const ults5 = t.rachaGeneral.slice(-5);
      let ptsForma = 0;
      ults5.forEach(r => { if(r==='V') ptsForma+=3; if(r==='E') ptsForma+=1; });

      return {
         ...t,
         pctPuntos: pctPuntos.toFixed(1),
         gfPromedio: gfProm.toFixed(2),
         gcPromedio: gcProm.toFixed(2),
         ptsForma,
         dominioRaw
      };
    }).sort((a,b) => b.dominioRaw - a.dominioRaw);

    const equipoEnForma = [...powerRankingData].sort((a,b) => b.ptsForma - a.ptsForma)[0];

    return { 
      mayorGoleada, 
      masGoleador, 
      mejorDefensa, 
      mejorLocal, 
      mejorVisita, 
      equipoEnForma,
      powerRanking: powerRankingData,
      promedioGolLiga: (golesTotalesLiga / partidosJugadosTotales).toFixed(2),
      pctOver3: ((partidosOver3 / partidosJugadosTotales) * 100).toFixed(1),
      pctOver5: ((partidosOver5 / partidosJugadosTotales) * 100).toFixed(1)
    };
  }, [fixture, miClubGlobal, tablaPosiciones]);

  const proximoRival = useMemo(() => {
    if (!fixture || fixture.length === 0) return null;
    const pendientes = fixture
      .filter(f => {
        const esMiPartido = (!f.nombre_propio || f.nombre_propio === miClubGlobal) || (f.rival === miClubGlobal);
        return esMiPartido && f.estado === 'Pendiente';
      })
      .sort((a, b) => {
        if (a.fecha && b.fecha) return new Date(a.fecha) - new Date(b.fecha);
        if (a.fecha) return -1;
        if (b.fecha) return 1;
        return String(a.jornada || '').localeCompare(String(b.jornada || ''), undefined, { numeric: true });
      });
    const prox = pendientes[0];
    if (!prox) return null;

    const rivalNombre = prox.rival || 'Rival Desconocido';
    const fila = tablaPosiciones.find(t => t.nombre === rivalNombre) || null;

    const general = [...tablaPosiciones].sort((a, b) => (b.pts - a.pts) || (b.difGeneral - a.difGeneral) || (b.gf - a.gf));
    const idxRival = general.findIndex(t => t.nombre === rivalNombre);

    let dias = null;
    if (prox.fecha) {
      const hoy = new Date(); hoy.setHours(0, 0, 0, 0);
      const fp = new Date(prox.fecha); fp.setHours(0, 0, 0, 0);
      if (!isNaN(fp.getTime())) dias = Math.ceil((fp - hoy) / 86400000);
    }

    return {
      partido: prox,
      rivalNombre,
      escudo: prox.escudo_rival || fila?.escudo || null,
      condicion: prox.condicion || 'Local',
      fecha: prox.fecha,
      jornada: prox.jornada,
      dias,
      fila,
      posRival: idxRival >= 0 ? idxRival + 1 : null,
      totalEquipos: general.length,
    };
  }, [fixture, miClubGlobal, tablaPosiciones]);

  const proyeccion = useMemo(() => {
    const pendientes = fixture.filter(f => {
      const esMiPartido = (!f.nombre_propio || f.nombre_propio === miClubGlobal) || (f.rival === miClubGlobal);
      return esMiPartido && f.estado === 'Pendiente';
    }).length;

    const pj = stats.pj;
    const ppp = pj > 0 ? (ptsTotales / pj) : 0; 
    const proyFinal = Math.round(ptsTotales + ppp * pendientes);
    const maxPosible = ptsTotales + pendientes * 3;

    const general = [...tablaPosiciones].sort((a, b) => (b.pts - a.pts) || (b.difGeneral - a.difGeneral) || (b.gf - a.gf));
    const idxYo = general.findIndex(t => t.nombre === miClubGlobal);
    const lider = general[0] || null;
    const yo = idxYo >= 0 ? general[idxYo] : null;
    const brechaLider = (lider && yo && lider.nombre !== miClubGlobal) ? (lider.pts - yo.pts) : 0;

    return {
      pj, ptsTotales, pendientes,
      ppp: ppp.toFixed(2),
      proyFinal, maxPosible,
      posicion: idxYo >= 0 ? idxYo + 1 : null,
      totalEquipos: general.length,
      lider, brechaLider,
    };
  }, [fixture, miClubGlobal, tablaPosiciones, stats, ptsTotales]);

  const calcularMejorRacha = (racha) => {
      let max = 0; let actual = 0;
      for (let r of racha) {
          if (r === 'V' || r === 'E') { actual++; if (actual > max) max = actual; }
          else { actual = 0; }
      }
      return max;
  };

  const jornadasUnicas = useMemo(() => {
    return ordenarJornadas(fixture.map(f => f.jornada));
  }, [fixture]);

  const equiposUnicos = useMemo(() => {
    return [...new Set([
      ...fixture.map(f => f.nombre_propio || miClubGlobal),
      ...fixture.map(f => f.rival || 'Rival Desconocido')
    ])].filter(Boolean).sort();
  }, [fixture, miClubGlobal]);

  // SETEO INICIAL DEL COMPARADOR DE EVOLUCIÓN
  useEffect(() => {
    if (equiposUnicos.length > 0) {
      if (!compEq1) setCompEq1(miClubGlobal || equiposUnicos[0]);
      if (!compEq2) setCompEq2(equiposUnicos.find(e => e !== miClubGlobal) || equiposUnicos[1] || equiposUnicos[0]);
    }
  }, [equiposUnicos, miClubGlobal]);

  const fixtureFiltrado = useMemo(() => {
    return fixtureRueda.filter(f => {
      const jMatch = filtroJornada === '' || f.jornada === filtroJornada;
      const eMatch = filtroEquipo === '' || (
        (f.nombre_propio || miClubGlobal) === filtroEquipo || 
        (f.rival || 'Rival Desconocido') === filtroEquipo
      );
      const esMiPartido = (!f.nombre_propio || f.nombre_propio === miClubGlobal) || (f.rival === miClubGlobal);
      const mMatch = !soloMiEquipo || esMiPartido;
      return jMatch && eMatch && mMatch;
    });
  }, [fixtureRueda, filtroJornada, filtroEquipo, miClubGlobal, soloMiEquipo]);

  const cantidadMisPartidos = useMemo(() => {
    return fixture.filter(f => (!f.nombre_propio || f.nombre_propio === miClubGlobal) || (f.rival === miClubGlobal)).length;
  }, [fixture, miClubGlobal]);

  // MOTOR COMPARADOR FECHA A FECHA
  const chartDataComparativa = useMemo(() => {
    if (!fixture || fixture.length === 0 || !compEq1 || !compEq2) return [];
    
    const matches = fixture.filter(f => f.estado === 'Finalizado' || f.estado === 'Jugado');
    const jornadas = [...new Set(matches.map(m => m.jornada))].filter(Boolean)
      .sort((a,b) => a.localeCompare(b, undefined, { numeric: true, sensitivity: 'base' }));

    let acum1 = { pts: 0, gf: 0, gc: 0, dif: 0 };
    let acum2 = { pts: 0, gf: 0, gc: 0, dif: 0 };
    const data = [];

    jornadas.forEach(j => {
       const mJornada = matches.filter(m => m.jornada === j);
       
       const getStats = (match, teamName) => {
           if(!match) return null;
           const isLocal = (match.nombre_propio || miClubGlobal) === teamName;
           const isVisita = (match.rival || 'Rival Desconocido') === teamName;
           if(!isLocal && !isVisita) return null;
           
           let gf = 0, gc = 0;
           if (isLocal) { gf = Number(match.goles_propios)||0; gc = Number(match.goles_rival)||0; }
           else { gf = Number(match.goles_rival)||0; gc = Number(match.goles_propios)||0; }
           
           let pts = 0;
           if(gf > gc) pts = 3; else if (gf === gc) pts = 1;
           return { gf, gc, pts, dif: gf - gc };
       };

       const s1 = getStats(mJornada.find(m => (m.nombre_propio || miClubGlobal) === compEq1 || m.rival === compEq1), compEq1);
       const s2 = getStats(mJornada.find(m => (m.nombre_propio || miClubGlobal) === compEq2 || m.rival === compEq2), compEq2);

       if (s1) { acum1.pts += s1.pts; acum1.gf += s1.gf; acum1.gc += s1.gc; acum1.dif += s1.dif; }
       if (s2) { acum2.pts += s2.pts; acum2.gf += s2.gf; acum2.gc += s2.gc; acum2.dif += s2.dif; }

       data.push({
          name: j,
          [compEq1]: acum1[compMetrica],
          [compEq2]: acum2[compMetrica]
       });
    });
    return data;
  }, [fixture, compEq1, compEq2, compMetrica, miClubGlobal]);

  const moderna = useVistaModerna();

  if (!clubId) return <div style={{ textAlign: 'center', marginTop: '50px', color: '#ef4444' }}>Debes configurar tu club.</div>;

  const valPos = (e, g, l, v) => modoTabla === 'local' ? e[l] : (modoTabla === 'visitante' ? e[v] : e[g]);
  const GRUPOS_POS = { main: 'var(--accent)', wdl: 'var(--text-dim)', goles: 'var(--text)' };
  const GRUPOS_POS_LABEL = { main: 'PUNTOS', wdl: 'G / E / P', goles: 'GOLES' };
  const colsPosiciones = [
    { k: 'pts', t: 'PTS', g: 'main', r: e => valPos(e, 'pts', 'ptsL', 'ptsV') },
    { k: 'pj', t: 'PJ', g: 'main', r: e => valPos(e, 'pj', 'pjL', 'pjV') },
    { k: 'pg', t: 'G', g: 'wdl', r: e => valPos(e, 'pg', 'pgL', 'pgV') },
    { k: 'pe', t: 'E', g: 'wdl', r: e => valPos(e, 'pe', 'peL', 'peV') },
    { k: 'pp', t: 'P', g: 'wdl', r: e => valPos(e, 'pp', 'ppL', 'ppV') },
    { k: 'gf', t: 'GF', g: 'goles', r: e => valPos(e, 'gf', 'gfL', 'gfV') },
    { k: 'gc', t: 'GC', g: 'goles', r: e => valPos(e, 'gc', 'gcL', 'gcV') },
    { k: 'dif', t: 'DIF', g: 'goles', r: e => { const d = valPos(e, 'difGeneral', 'difLocal', 'difVisita'); return d > 0 ? `+${d}` : d; } },
    { k: 'forma', t: 'ÚLT. 5', g: 'main', r: e => { const rc = valPos(e, 'rachaGeneral', 'rachaLocal', 'rachaVisita') || []; return <span style={{ display: 'inline-flex', gap: 3 }}>{rc.slice(-5).map((r, i) => { let col = 'var(--text-dim)'; if (r === 'V') col = '#00ff88'; if (r === 'D') col = '#ef4444'; return <span key={i} style={{ width: 8, height: 8, borderRadius: '50%', background: col }} />; })}</span>; } },
  ];

  /* Lo que necesitan las solapas y las ventanas de la interfaz moderna. */
  const vSolapas = moderna ? {
    rondasLlave, miClubGlobal, actualizarPenales, golDe, escribirGol, guardarGoles, guardadoGoles,
    soloMiEquipo, setSoloMiEquipo, cantidadMisPartidos, filtroJornada, setFiltroJornada, jornadasUnicas, filtroEquipo, setFiltroEquipo, equiposUnicos, fixtureFiltrado,
    hayRuedas, ruedaDe, abrirEdicionVideo, partidoEditando, setPartidoEditando, abrirReprogramar, videoEditando, setVideoEditando, videoUrlTemp, setVideoUrlTemp,
    guardarVideoFixture, guardandoVideo, formReprogramar, setFormReprogramar, guardarReprogramar, guardandoReprogramar, irATrackear, actualizarResultado, eliminarPartido, navigate,
    reporteLiga, proximoRival, proyeccion, compEq1, setCompEq1, compEq2, setCompEq2, compMetrica, setCompMetrica, chartDataComparativa,
    modoComparar, setModoComparar, rivalComparar, setRivalComparar, equiposDelTorneo, comparacion, filas: FILAS_COMPARACION, miEquipo,
  } : null;
  const vModales = moderna ? {
    torneoActivo, categoriasUnicas, rivales, miClubGlobal, ID_MI_CLUB,
    mostrarModalRuedas, setMostrarModalRuedas, formRuedas, setFormRuedas, jornadasOrdenadas, handleGuardarRuedas,
    mostrarModalTorneo, setMostrarModalTorneo, formTorneo, setFormTorneo, handleGuardarTorneo,
    mostrarModalFixture, setMostrarModalFixture, formFixture, setFormFixture, handleGuardarFixture, setAvisosImport, avisosImport, setMostrarModalImportar,
    agregarPartidoMultiple, removerPartidoMultiple, actualizarPartidoMultiple,
    mostrarModalImportar, textoPegado, setTextoPegado, importarFechasPegadas,
    mostrarSync, setMostrarSync, ligaCompetencias, ligaElegida, setLigaElegida, traerDeLiga, trayendoLiga, syncArchivo, leerArchivoSync,
    syncSinResolverOriginal, syncResueltos, setSyncResueltos, syncPlan, syncItems, syncGruposOff, syncElegidos, alternarGrupoSync, alternarItemSync, aplicarSync, sincronizando,
  } : null;

  return (
    <div style={{ paddingBottom: '80px', maxWidth: moderna ? 'none' : '1000px', margin: '0 auto', animation: 'fadeIn 0.3s' }}>

      {/* Interfaz moderna: cabecera, resumen y solapas nuevas (ui/pantallas/TorneosModerno). */}
      {moderna && (
        <TorneosCabecera v={{
          categoriasUnicas, filtroCategoria, setFiltroCategoria, torneosFiltrados, torneoActivo,
          elegirTorneo: (id) => setTorneoActivo(torneos.find(t => String(t.id) === String(id))),
          hayRuedas, filtroRueda, setFiltroRueda, abrirModalRuedas, nuevoTorneo: () => setMostrarModalTorneo(true),
          ptsTotales, stats, eficacia, vallasInvictas, resumenRacha, ventanaRacha, setVentanaRacha, mejorRacha: calcularMejorRacha(racha),
          chartDataLocalia, chartDataEvolucion, esCopa, tab: tabMisTorneos, setTab: setTabMisTorneos,
          hayTabla: tablaPosiciones.length > 0, hayCampana: !!datosPlacaCampana, abrirPlaca: setPlacaAbierta, abrirSync,
          agregarFecha: () => setMostrarModalFixture(true),
        }} />
      )}

      {!moderna && (<>
      <div style={{ display: 'flex', gap: '15px', alignItems: 'center', marginBottom: '30px' }}>
        <div style={{ fontSize: '2.5rem' }}><Icono nombre="trofeo" size="1.2em" relleno="propio" /></div>
        <div className="stat-label" style={{ color: 'var(--accent)', fontSize: '1.2rem' }}>GESTOR DE COMPETICIÓN</div>
      </div>

      <div className="bento-card" style={{ display: 'flex', flexWrap: 'wrap', gap: '20px', alignItems: 'flex-end', marginBottom: '30px', background: 'linear-gradient(180deg, var(--panel) 0%, transparent 100%)' }}>
        <div>
          <div className="stat-label" style={{ marginBottom: '8px' }}>CATEGORÍA</div>
          <select value={filtroCategoria} onChange={e => setFiltroCategoria(e.target.value)} style={selectStyle}>
             {categoriasUnicas.map(c => <option key={c} value={c}>{c.toUpperCase()}</option>)}
          </select>
        </div>
        <div>
          <div className="stat-label" style={{ marginBottom: '8px' }}>COMPETICIÓN (TORNEO)</div>
          <select value={torneoActivo?.id || ''} onChange={e => setTorneoActivo(torneos.find(t => t.id == e.target.value))} style={selectStyle}>
             {torneosFiltrados.length === 0 && <option value="">NO HAY TORNEOS REGISTRADOS...</option>}
             {torneosFiltrados.map(t => <option key={t.id} value={t.id}>{t.nombre.toUpperCase()}</option>)}
          </select>
        </div>
        {torneoActivo && (
          <div>
            <div className="stat-label" style={{ marginBottom: '8px', display: 'flex', alignItems: 'center', gap: '8px' }}>
              RUEDA
              <button
                onClick={abrirModalRuedas}
                title="Configurar cuántas fechas tiene la Primera Rueda"
                style={{ background: 'transparent', border: 'none', color: 'var(--accent)', cursor: 'pointer', fontSize: '0.85rem', padding: 0 }}
              >
                <Icono nombre="ajustes" size="1.2em" relleno="propio" />
              </button>
            </div>
            {hayRuedas ? (
              <select
                value={filtroRueda}
                onChange={e => setFiltroRueda(e.target.value === 'Todas' ? 'Todas' : Number(e.target.value))}
                style={selectStyle}
              >
                <option value="Todas">TODA LA TEMPORADA</option>
                <option value="1">PRIMERA RUEDA</option>
                <option value="2">SEGUNDA RUEDA</option>
              </select>
            ) : (
              <button onClick={abrirModalRuedas} className="btn-secondary" style={{ padding: '10px 16px', fontSize: '0.75rem', fontWeight: 800, color: 'var(--text-dim)' }}>
                SIN CONFIGURAR
              </button>
            )}
          </div>
        )}
        <div style={{ marginLeft: 'auto' }}>
          <button onClick={() => setMostrarModalTorneo(true)} className="btn-secondary" style={{ padding: '10px 20px', fontSize: '0.8rem', fontWeight: 800 }}>+ NUEVO TORNEO</button>
        </div>
      </div>
      </>)}

      {torneoActivo ? (
        <>
          {hayRuedas && filtroRueda !== 'Todas' && (
            <div style={{ marginBottom: '15px', padding: '10px 14px', borderRadius: '6px', background: 'var(--panel)', border: `1px solid ${colorRueda(filtroRueda)}`, fontSize: '0.75rem', color: 'var(--text-dim)', display: 'flex', alignItems: 'center', gap: '10px', flexWrap: 'wrap' }}>
              <span style={{ color: colorRueda(filtroRueda), fontWeight: 900, letterSpacing: '0.05em' }}>{etiquetaRueda(filtroRueda)}</span>
              <span>Métricas, tabla de posiciones, racha y fixture reflejan solo esta rueda.</span>
              <button onClick={() => setFiltroRueda('Todas')} style={{ marginLeft: 'auto', background: 'transparent', border: '1px solid var(--border)', color: 'var(--text-dim)', borderRadius: '4px', padding: '4px 10px', fontSize: '0.68rem', fontWeight: 800, cursor: 'pointer' }}>
                VER TODA LA TEMPORADA
              </button>
            </div>
          )}

          {!moderna && (<>
          <div className="bento-card" style={{ display: 'grid', gridTemplateColumns: 'repeat(auto-fit, minmax(min(100px, 100%), 1fr))', gap: '15px', marginBottom: '20px', textAlign: 'center' }}>
            <div><div style={{ fontSize: '1.5rem', fontWeight: 900, color: 'var(--accent)' }}>{ptsTotales}</div><div className="stat-label" style={{ fontSize: '0.65rem' }}>PUNTOS</div></div>
            <div><div style={{ fontSize: '1.5rem', fontWeight: 900, color: 'var(--text)' }}>{stats.pj}</div><div className="stat-label" style={{ fontSize: '0.65rem' }}>JUGADOS</div></div>
            <div><div style={{ fontSize: '1.5rem', fontWeight: 900, color: '#00ff88' }}>{stats.pg}</div><div className="stat-label" style={{ fontSize: '0.65rem' }}>GANADOS</div></div>
            <div><div style={{ fontSize: '1.5rem', fontWeight: 900, color: '#fbbf24' }}>{stats.pe}</div><div className="stat-label" style={{ fontSize: '0.65rem' }}>EMPATADOS</div></div>
            <div><div style={{ fontSize: '1.5rem', fontWeight: 900, color: '#ef4444' }}>{stats.pp}</div><div className="stat-label" style={{ fontSize: '0.65rem' }}>PERDIDOS</div></div>
            <div><div style={{ fontSize: '1.5rem', fontWeight: 900, color: 'var(--text)' }}>{stats.gf}:{stats.gc}</div><div className="stat-label" style={{ fontSize: '0.65rem' }}>GOLES (DIF {stats.gf - stats.gc})</div></div>
            
            <div style={{ borderLeft: '1px solid var(--border)', paddingLeft: '15px' }}>
               <div style={{ fontSize: '1.5rem', fontWeight: 900, color: eficacia >= 50 ? '#0ea5e9' : 'var(--text)' }}>{eficacia}%</div>
               <div className="stat-label" style={{ fontSize: '0.65rem' }}>EFICACIA</div>
            </div>
            <div>
               <div style={{ fontSize: '1.5rem', fontWeight: 900, color: '#a855f7' }}>{vallasInvictas}</div>
               <div className="stat-label" style={{ fontSize: '0.65rem' }}>VALLAS INVICTAS</div>
            </div>
          </div>

          <div style={{ display: 'grid', gridTemplateColumns: 'repeat(auto-fit, minmax(min(280px, 100%), 1fr))', gap: '20px', marginBottom: '30px' }}>
            <div className="bento-card" style={{ display: 'flex', flexDirection: 'column', alignItems: 'center', justifyContent: 'center', padding: '20px', borderTop: '2px solid var(--accent)' }}>
               <div className="stat-label">ESTADO DE FORMA <InfoBox texto="Resultados de los últimos partidos finalizados, del más viejo (izquierda) al más reciente (derecha)."/></div>

               <div style={{ display: 'flex', gap: '5px', background: 'var(--bg)', padding: '3px', borderRadius: '4px', border: '1px solid var(--border)', marginTop: '12px' }}>
                  {[5, 10].map(n => (
                    <button
                      key={n}
                      onClick={() => setVentanaRacha(n)}
                      style={{
                        padding: '5px 14px', borderRadius: '3px', border: 'none', cursor: 'pointer',
                        fontWeight: 800, fontSize: '0.7rem', letterSpacing: '0.05em',
                        background: ventanaRacha === n ? 'var(--border)' : 'transparent',
                        color: ventanaRacha === n ? 'var(--accent)' : 'var(--text-dim)'
                      }}
                    >
                      ÚLT. {n}
                    </button>
                  ))}
               </div>

               {/* De a CINCO POR FILA, no con flex-wrap.
                   Con ÚLT. 10 el wrap acomodaba los que entraran —ocho arriba
                   y dos abajo, según el ancho—, que es lo que se veía mal.
                   Partiendo la lista en filas de cinco quedan dos filas
                   parejas con ÚLT. 10 y una sola con ÚLT. 5, en cualquier
                   pantalla. Cada fila se centra aparte, así una fila
                   incompleta (un club con siete partidos jugados) queda
                   centrada y no pegada a la izquierda. */}
               {resumenRacha.ventana.length === 0 ? (
                 <div style={{ marginTop: '15px', textAlign: 'center' }}>
                   <span style={{ color: 'var(--text-dim)' }}>Aún sin partidos finalizados</span>
                 </div>
               ) : (
                 <div style={{ display: 'flex', flexDirection: 'column', gap: '6px', marginTop: '15px', alignItems: 'center' }}>
                   {Array.from(
                     { length: Math.ceil(resumenRacha.ventana.length / POR_FILA_RACHA) },
                     (_, f) => resumenRacha.ventana.slice(f * POR_FILA_RACHA, (f + 1) * POR_FILA_RACHA)
                   ).map((fila, f) => (
                     <div key={f} style={{ display: 'flex', gap: '6px', justifyContent: 'center' }}>
                       {fila.map((h, i) => {
                         let bg = 'var(--border)'; let color = 'var(--text)';
                         if(h.res === 'V') { bg = 'var(--accent)'; color = '#000'; }
                         else if(h.res === 'D') { bg = '#ef4444'; color = 'var(--text)'; }
                         const tam = ventanaRacha === 10 ? '28px' : '35px';
                         return (
                           <div
                             key={i}
                             title={`${h.jornada ? h.jornada.toUpperCase() + ' · ' : ''}vs ${h.rival} (${h.condicion}) ${h.gf}-${h.gc}`}
                             style={{ width: tam, height: tam, borderRadius: '4px', background: bg, color: color, display: 'flex', alignItems: 'center', justifyContent: 'center', fontWeight: 900, fontSize: ventanaRacha === 10 ? '0.95rem' : '1.2rem', cursor: 'help' }}
                           >
                             {h.res}
                           </div>
                         );
                       })}
                     </div>
                   ))}
                 </div>
               )}

               {resumenRacha.pj > 0 && (
                 <div style={{ display: 'flex', gap: '14px', marginTop: '14px', flexWrap: 'wrap', justifyContent: 'center', fontSize: '0.75rem', fontFamily: 'JetBrains Mono, monospace' }}>
                    <span style={{ color: '#00ff88', fontWeight: 800 }}>{resumenRacha.pg}G</span>
                    <span style={{ color: '#fbbf24', fontWeight: 800 }}>{resumenRacha.pe}E</span>
                    <span style={{ color: '#ef4444', fontWeight: 800 }}>{resumenRacha.pp}P</span>
                    <span style={{ color: 'var(--text-dim)' }}>|</span>
                    <span style={{ color: 'var(--text)', fontWeight: 800 }}>{resumenRacha.gf}:{resumenRacha.gc}</span>
                    <span style={{ color: 'var(--text-dim)' }}>|</span>
                    <span style={{ color: '#0ea5e9', fontWeight: 800 }}>{resumenRacha.pts}/{resumenRacha.ptsPosibles} pts ({resumenRacha.efectividad}%)</span>
                 </div>
               )}

               <div style={{ marginTop: '12px', fontSize: '0.75rem', color: 'var(--text-dim)', textAlign: 'center' }}>
                 Mejor Racha Invicta (histórica): <strong>{calcularMejorRacha(racha)} partidos</strong>
               </div>
            </div>

            <div className="bento-card">
               <div className="stat-label" style={{ marginBottom: '15px' }}>EFICACIA DE LOCALÍA <InfoBox texto="Rendimiento de puntos jugando de Local vs Visitante."/></div>
               <ResponsiveContainer width="100%" height={180}>
                  <BarChart data={chartDataLocalia} margin={{ top: 10, right: 10, left: -20, bottom: 0 }}>
                     <CartesianGrid strokeDasharray="3 3" stroke="var(--border)" vertical={false} />
                     <XAxis dataKey="name" stroke="var(--text-dim)" tick={{ fill: 'var(--text-dim)', fontSize: 11, fontWeight: 700 }} />
                     <YAxis stroke="var(--text-dim)" tick={{ fill: 'var(--text-dim)', fontSize: 11 }} domain={[0, 100]} tickFormatter={val => `${val}%`} />
                     <RechartsTooltip cursor={{ fill: 'var(--border)' }} contentStyle={{ backgroundColor: 'var(--panel)', border: '1px solid var(--border)', color: 'var(--text)' }} />
                     <Bar dataKey="Eficacia" fill="var(--accent)" radius={[4, 4, 0, 0]} barSize={40} name="Eficacia (%)" />
                  </BarChart>
               </ResponsiveContainer>
            </div>

            <div className="bento-card">
               <div className="stat-label" style={{ marginBottom: '15px' }}>EVOLUCIÓN DE GOLES <InfoBox texto="Tendencia de goles anotados (GF) vs recibidos (GC) fecha a fecha."/></div>
               <ResponsiveContainer width="100%" height={180}>
                  <LineChart data={chartDataEvolucion} margin={{ top: 10, right: 10, left: -20, bottom: 0 }}>
                     <CartesianGrid strokeDasharray="3 3" stroke="var(--border)" vertical={false} />
                     <XAxis dataKey="name" stroke="var(--text-dim)" tick={{ fill: 'var(--text-dim)', fontSize: 11 }} />
                     <YAxis stroke="var(--text-dim)" tick={{ fill: 'var(--text-dim)', fontSize: 11 }} />
                     <RechartsTooltip contentStyle={{ backgroundColor: 'var(--panel)', border: '1px solid var(--border)', color: 'var(--text)' }} />
                     <Legend wrapperStyle={{ fontSize: '11px' }} iconType="circle" />
                     <Line type="monotone" dataKey="GF" stroke="#00ff88" strokeWidth={3} dot={{ r: 4, fill: '#00ff88' }} />
                     <Line type="monotone" dataKey="GC" stroke="#ef4444" strokeWidth={3} dot={{ r: 4, fill: '#ef4444' }} />
                  </LineChart>
               </ResponsiveContainer>
            </div>
          </div>

          </>)}

          <div className={moderna ? 'tn-contenido' : 'bento-card'}>
            {!moderna && (
            <div style={{ display: 'flex', justifyContent: 'space-between', alignItems: 'center', marginBottom: '20px', flexWrap: 'wrap', gap: '15px' }}>
              <div style={{ display: 'flex', flexWrap: 'wrap', gap: '5px', background: 'var(--bg)', padding: '5px', borderRadius: '8px', border: '1px solid var(--border)' }}>
                  <button 
                    onClick={() => setTabMisTorneos('posiciones')} 
                    className="tab-btn" 
                    style={{ background: tabMisTorneos === 'posiciones' ? 'var(--border)' : 'transparent', color: tabMisTorneos === 'posiciones' ? 'var(--accent)' : 'var(--text-dim)', padding: '10px 20px', borderRadius: '4px', fontWeight: 800 }}
                  >
                    {esCopa ? 'LLAVE' : 'POSICIONES'}
                  </button>
                  <button 
                    onClick={() => setTabMisTorneos('fixture')} 
                    className="tab-btn" 
                    style={{ background: tabMisTorneos === 'fixture' ? 'var(--border)' : 'transparent', color: tabMisTorneos === 'fixture' ? 'var(--accent)' : 'var(--text-dim)', padding: '10px 20px', borderRadius: '4px', fontWeight: 800 }}
                  >
                    FIXTURE
                  </button>
                  <button 
                    onClick={() => setTabMisTorneos('reporte')} 
                    className="tab-btn" 
                    style={{ background: tabMisTorneos === 'reporte' ? 'var(--border)' : 'transparent', color: tabMisTorneos === 'reporte' ? '#a855f7' : 'var(--text-dim)', padding: '10px 20px', borderRadius: '4px', fontWeight: 800 }}
                  >
                    REPORTE
                  </button>
                  <button
                    onClick={() => setTabMisTorneos('comparar')}
                    className="tab-btn"
                    style={{ background: tabMisTorneos === 'comparar' ? 'var(--border)' : 'transparent', color: tabMisTorneos === 'comparar' ? 'var(--frio)' : 'var(--text-dim)', padding: '10px 20px', borderRadius: '4px', fontWeight: 800 }}
                  >
                    COMPARAR
                  </button>
                  <button
                    onClick={() => setTabMisTorneos('miequipo')}
                    className="tab-btn"
                    style={{ background: tabMisTorneos === 'miequipo' ? 'var(--border)' : 'transparent', color: tabMisTorneos === 'miequipo' ? 'var(--accent)' : 'var(--text-dim)', padding: '10px 20px', borderRadius: '4px', fontWeight: 800 }}
                  >
                    MI EQUIPO
                  </button>
              </div>
              <div style={{ display: 'flex', gap: '10px', flexWrap: 'wrap' }}>
                {tabMisTorneos === 'posiciones' && !esCopa && tablaPosiciones.length > 0 && (
                  <button onClick={() => setPlacaAbierta('tabla')} className="btn-secondary" style={{ fontSize: '0.75rem', padding: '10px 16px', fontWeight: 900 }}>
                    <Icono nombre="imagen" size="1.2em" relleno="propio" style={{ marginRight: 6 }} />PLACA DE LA TABLA
                  </button>
                )}
                {tabMisTorneos === 'miequipo' && datosPlacaCampana && (
                  <button onClick={() => setPlacaAbierta('campana')} className="btn-secondary" style={{ fontSize: '0.75rem', padding: '10px 16px', fontWeight: 900 }}>
                    <Icono nombre="imagen" size="1.2em" relleno="propio" style={{ marginRight: 6 }} />PLACA DE LA CAMPAÑA
                  </button>
                )}
                <button onClick={abrirSync} className="btn-secondary" style={{ fontSize: '0.75rem', padding: '10px 16px', fontWeight: 900 }}
                  title="Actualiza resultados, fechas y horarios con el archivo de la liga, sin duplicar partidos">
                  <Icono nombre="actualizar" size="1.2em" style={{ marginRight: 6 }} />SINCRONIZAR CON ARCHIVO
                </button>
                <button onClick={() => setMostrarModalFixture(true)} className="btn-action" style={{ background: 'var(--accent)', color: '#000', fontSize: '0.8rem', padding: '10px 20px', fontWeight: 800 }}>
                  + AGREGAR FECHA
                </button>
              </div>
            </div>
            )}

            {/* Interfaz moderna: una vista por solapa (ui/pantallas/TorneosSolapas). */}
            {moderna && tabMisTorneos === 'posiciones' && esCopa && <LlaveModerna v={vSolapas} />}
            {moderna && tabMisTorneos === 'fixture' && <FixtureModerno v={vSolapas} />}
            {moderna && tabMisTorneos === 'reporte' && <ReporteModerno v={vSolapas} />}
            {moderna && tabMisTorneos === 'comparar' && <CompararModerno v={vSolapas} />}
            {moderna && tabMisTorneos === 'miequipo' && <MiEquipoModerno v={vSolapas} />}

            {/* 🏆 TAB: LLAVE (COPA) */}
            {!moderna && tabMisTorneos === 'posiciones' && esCopa && (
              <div style={{ animation: 'fadeIn 0.3s' }}>
                <div style={{ marginBottom: '15px' }}>
                  <span className="stat-label" style={{ color: 'var(--accent)' }}><Icono nombre="trofeo" size="1.2em" relleno="propio" style={{ marginRight: 6 }} />CUADRO DE LA COPA</span>
                </div>
                {rondasLlave.length === 0 ? (
                  <div className="bento-card" style={{ textAlign: 'center', padding: '30px', color: 'var(--text-dim)' }}>
                    No hay cruces cargados. Agregá fechas desde el FIXTURE usando la Jornada como ronda (Octavos, Cuartos, Semi, Final).
                  </div>
                ) : (
                  <div style={{ display: 'flex', flexDirection: 'column', gap: '20px' }}>
                    {rondasLlave.map(({ ronda, cruces }) => (
                      <div key={ronda} className="bento-card">
                        <div className="stat-label" style={{ color: 'var(--accent)', marginBottom: '12px' }}>{String(ronda).toUpperCase()}</div>
                        <div style={{ display: 'grid', gridTemplateColumns: 'repeat(auto-fill, minmax(min(280px, 100%), 1fr))', gap: '12px' }}>
                          {cruces.map(cruce => {
                            const gp = Number(cruce.goles_propios) || 0;
                            const gr = Number(cruce.goles_rival) || 0;
                            const fin = cruce.estado === 'Finalizado';
                            const empate = fin && gp === gr;
                            const tienePen = cruce.penales_propios != null && cruce.penales_rival != null;
                            let ganaL = false, ganaV = false;
                            if (fin) {
                              if (gp > gr) ganaL = true;
                              else if (gr > gp) ganaV = true;
                              else if (tienePen) { if (Number(cruce.penales_propios) > Number(cruce.penales_rival)) ganaL = true; else if (Number(cruce.penales_rival) > Number(cruce.penales_propios)) ganaV = true; }
                            }
                            const filaEq = (nombre, escudo, goles, gana) => (
                              <div style={{ display: 'flex', alignItems: 'center', gap: '8px', padding: '8px', background: gana ? 'rgba(0,255,136,0.08)' : 'transparent', borderRadius: '6px' }}>
                                {escudo ? <img src={escudo} alt="" style={{ width: 22, height: 22, objectFit: 'contain' }} /> : <div style={{ width: 22, height: 22, borderRadius: '50%', background: 'var(--border)' }} />}
                                <span style={{ flex: 1, fontWeight: gana ? 900 : 700, color: gana ? 'var(--accent)' : (nombre === miClubGlobal ? 'var(--text)' : 'var(--text-dim)'), fontSize: '0.85rem', whiteSpace: 'nowrap', overflow: 'hidden', textOverflow: 'ellipsis' }}>
                                  {(nombre || '—').toUpperCase()} {nombre === miClubGlobal && <span style={{ fontSize: '0.55rem', background: 'var(--accent)', color: '#000', padding: '1px 4px', borderRadius: '3px' }}>YO</span>}
                                </span>
                                {gana && <span style={{ color: 'var(--accent)', fontSize: '0.7rem', fontWeight: 900 }}><Icono nombre="listo" size="1.2em" relleno="propio" /></span>}
                                <span style={{ fontWeight: 900, fontFamily: 'JetBrains Mono, monospace', fontSize: '1.1rem', color: gana ? 'var(--accent)' : 'var(--text)', minWidth: '20px', textAlign: 'center' }}>{fin ? goles : '-'}</span>
                              </div>
                            );
                            return (
                              <div key={cruce.id} style={{ background: 'var(--bg)', border: '1px solid var(--border)', borderRadius: '10px', padding: '8px' }}>
                                {filaEq(cruce.nombre_propio, cruce.escudo_propio, gp, ganaL)}
                                <div style={{ height: '1px', background: 'var(--border)', margin: '2px 8px' }} />
                                {filaEq(cruce.rival, cruce.escudo_rival, gr, ganaV)}
                                {empate && (
                                  <div style={{ marginTop: '8px', padding: '8px', background: 'var(--panel)', borderRadius: '6px', border: '1px dashed var(--border)' }}>
                                    <div style={{ fontSize: '0.6rem', color: 'var(--text-dim)', fontWeight: 800, marginBottom: '6px', textAlign: 'center' }}>DEFINICIÓN POR PENALES</div>
                                    <div style={{ display: 'flex', alignItems: 'center', justifyContent: 'center', gap: '10px' }}>
                                      <input type="number" min="0" key={`pp-${cruce.id}-${cruce.penales_propios ?? ''}`} defaultValue={cruce.penales_propios ?? ''} onBlur={(e) => actualizarPenales(cruce.id, e.target.value, cruce.penales_rival ?? '')} style={{ width: '50px', textAlign: 'center', background: 'var(--bg)', color: 'var(--accent)', border: '1px solid var(--border)', padding: '6px', fontWeight: 900, borderRadius: '4px', fontSize: '1rem' }} />
                                      <span style={{ color: 'var(--text-dim)', fontWeight: 900, fontSize: '0.7rem' }}>PEN</span>
                                      <input type="number" min="0" key={`pr-${cruce.id}-${cruce.penales_rival ?? ''}`} defaultValue={cruce.penales_rival ?? ''} onBlur={(e) => actualizarPenales(cruce.id, cruce.penales_propios ?? '', e.target.value)} style={{ width: '50px', textAlign: 'center', background: 'var(--bg)', color: 'var(--text)', border: '1px solid var(--border)', padding: '6px', fontWeight: 900, borderRadius: '4px', fontSize: '1rem' }} />
                                    </div>
                                  </div>
                                )}
                                {!fin && (
                                  <div style={{ marginTop: '8px', display: 'flex', alignItems: 'center', justifyContent: 'center', gap: '8px' }}>
                                    <input type="number" min="0" value={golDe(cruce, 'goles_propios')} onChange={(e) => escribirGol(cruce, 'goles_propios', e.target.value)} onBlur={() => guardarGoles(cruce.id)} onKeyDown={(e) => { if (e.key === 'Enter') { e.currentTarget.blur(); } }} onFocus={(e) => { const el = e.currentTarget; setTimeout(() => el.select(), 0); }} style={{ width: '46px', textAlign: 'center', background: 'var(--bg)', color: 'var(--text)', border: '1px solid var(--border)', padding: '5px', fontWeight: 900, borderRadius: '4px' }} />
                                    <span style={{ color: 'var(--text-dim)' }}>-</span>
                                    <input type="number" min="0" value={golDe(cruce, 'goles_rival')} onChange={(e) => escribirGol(cruce, 'goles_rival', e.target.value)} onBlur={() => guardarGoles(cruce.id)} onKeyDown={(e) => { if (e.key === 'Enter') { e.currentTarget.blur(); } }} onFocus={(e) => { const el = e.currentTarget; setTimeout(() => el.select(), 0); }} style={{ width: '46px', textAlign: 'center', background: 'var(--bg)', color: 'var(--text)', border: '1px solid var(--border)', padding: '5px', fontWeight: 900, borderRadius: '4px' }} />
                                  </div>
                                )}
                              </div>
                            );
                          })}
                        </div>
                      </div>
                    ))}
                  </div>
                )}
              </div>
            )}

            {/* 🏆 TAB: POSICIONES */}
            {tabMisTorneos === 'posiciones' && !esCopa && moderna && (
              <TablaPosicionesModerna tabla={tablaPosiciones} modo={modoTabla} setModo={setModoTabla} miClub={miClubGlobal} />
            )}
            {tabMisTorneos === 'posiciones' && !esCopa && !moderna && (
              <div style={{ overflowX: 'auto' }}>
                <div style={{ display: 'flex', justifyContent: 'space-between', alignItems: 'center', marginBottom: '15px' }}>
                  <div style={{ display: 'flex', gap: '10px' }}>
                    <select value={modoTabla} onChange={(e) => setModoTabla(e.target.value)} style={{ padding: '8px', background: 'var(--bg)', color: 'var(--text)', border: '1px solid var(--border)', borderRadius: '4px', fontWeight: 800, outline: 'none', cursor: 'pointer' }}>
                      <option value="general">TABLA GENERAL</option>
                      <option value="local">SOLO LOCAL</option>
                      <option value="visitante">SOLO VISITANTE</option>
                    </select>
                  </div>
                </div>

                <TablaResponsive
                  filas={tablaPosiciones.map((e, i) => ({ ...e, _pos: i + 1 }))}
                  columnas={colsPosiciones}
                  colsClave={['pts', 'pj', 'dif']}
                  grupos={GRUPOS_POS}
                  gruposLabel={GRUPOS_POS_LABEL}
                  titulo="TABLA DE POSICIONES"
                  getId={(e) => e.nombre}
                  getTitulo={(e) => `${e._pos}. ${e.nombre.toUpperCase()}`}
                  getSubtitulo={(e) => e.nombre === miClubGlobal ? 'TU CLUB' : ''}
                  colorCelda={(e, col) => {
                    if (col.k === 'pts') return 'var(--accent)';
                    if (col.k === 'dif') { const d = valPos(e, 'difGeneral', 'difLocal', 'difVisita'); return d > 0 ? '#00ff88' : (d < 0 ? '#ef4444' : 'var(--text)'); }
                    if (col.k === 'pg') return '#00ff88';
                    if (col.k === 'pe') return '#fbbf24';
                    if (col.k === 'pp') return '#ef4444';
                    return 'var(--text)';
                  }}
                  renderBadges={(e) => (e.escudo ? <img src={e.escudo} alt="" style={{ width: 20, height: 20, objectFit: 'contain' }} /> : null)}
                >
                <table style={{ width: '100%', textAlign: 'center', borderCollapse: 'collapse', minWidth: '800px' }}>
                  <thead>
                    <tr style={{ borderBottom: '2px solid var(--border)', color: 'var(--text-dim)', fontSize: '0.75rem', backgroundColor: 'var(--bg)' }}>
                      <th style={{ padding: '12px', width: '40px' }}>#</th>
                      <th style={{ textAlign: 'left', padding: '12px' }}>EQUIPO</th>
                      <th style={{ padding: '12px' }}>PTS</th>
                      <th style={{ padding: '12px' }}>PJ</th>
                      <th style={{ padding: '12px' }}>G</th>
                      <th style={{ padding: '12px' }}>E</th>
                      <th style={{ padding: '12px' }}>P</th>
                      <th style={{ padding: '12px' }}>GF</th>
                      <th style={{ padding: '12px' }}>GC</th>
                      <th style={{ padding: '12px' }}>DIF</th>
                      {modoTabla === 'general' && <th style={{ padding: '12px', textAlign: 'center' }}>FORMA (ÚLT 5)</th>}
                    </tr>
                  </thead>
                  <tbody>
                    {tablaPosiciones.length === 0 ? (
                      <tr>
                        <td colSpan="11" style={{ padding: '30px', color: 'var(--text-dim)' }}>No hay datos suficientes para armar la tabla. Añadí resultados al fixture.</td>
                      </tr>
                    ) : (
                      tablaPosiciones.map((equipo, index) => {
                        const esMiEquipo = equipo.nombre === miClubGlobal;
                        
                        let pts = equipo.pts; let pj = equipo.pj; let pg = equipo.pg; let pe = equipo.pe; let pp = equipo.pp; let gf = equipo.gf; let gc = equipo.gc; let dif = equipo.difGeneral; let racha = equipo.rachaGeneral;
                        
                        if (modoTabla === 'local') {
                          pts = equipo.ptsL; pj = equipo.pjL; pg = equipo.pgL; pe = equipo.peL; pp = equipo.ppL; gf = equipo.gfL; gc = equipo.gcL; dif = equipo.difLocal; racha = equipo.rachaLocal;
                        } else if (modoTabla === 'visitante') {
                          pts = equipo.ptsV; pj = equipo.pjV; pg = equipo.pgV; pe = equipo.peV; pp = equipo.ppV; gf = equipo.gfV; gc = equipo.gcV; dif = equipo.difVisita; racha = equipo.rachaVisita;
                        }

                        return (
                          <tr key={index} style={{ borderBottom: '1px solid var(--border)', backgroundColor: esMiEquipo ? 'rgba(0, 255, 136, 0.05)' : 'transparent', transition: '0.2s' }}>
                            <td style={{ padding: '12px', fontWeight: 900, color: index < 4 ? 'var(--accent)' : 'var(--text)' }}>{index + 1}</td>
                            <td style={{ textAlign: 'left', padding: '12px', fontWeight: 800, color: esMiEquipo ? 'var(--accent)' : 'var(--text)', display: 'flex', alignItems: 'center', gap: '10px' }}>
                              {equipo.escudo ? (
                                <img src={equipo.escudo} alt={equipo.nombre} style={{ width: '24px', height: '24px', objectFit: 'contain' }} />
                              ) : (
                                <div style={{ width: '24px', height: '24px', borderRadius: '50%', background: 'var(--border)', border: `1px solid ${esMiEquipo ? 'var(--accent)' : 'var(--border)'}`, display: 'flex', alignItems: 'center', justifyContent: 'center', fontSize: '0.6rem', fontWeight: 900 }}>
                                  {equipo.nombre.substring(0,2).toUpperCase()}
                                </div>
                              )}
                              {equipo.nombre.toUpperCase()} {esMiEquipo && <span style={{fontSize: '0.6rem', background: 'var(--accent)', color: '#000', padding: '2px 6px', borderRadius: '4px'}}>TU CLUB</span>}
                            </td>
                            <td style={{ padding: '12px', fontWeight: 900, fontSize: '1.1rem', color: 'var(--text)' }}>{pts}</td>
                            <td style={{ padding: '12px', color: 'var(--text-dim)' }}>{pj}</td>
                            <td style={{ padding: '12px', color: '#00ff88' }}>{pg}</td>
                            <td style={{ padding: '12px', color: '#fbbf24' }}>{pe}</td>
                            <td style={{ padding: '12px', color: '#ef4444' }}>{pp}</td>
                            <td style={{ padding: '12px', color: 'var(--text)' }}>{gf}</td>
                            <td style={{ padding: '12px', color: 'var(--text)' }}>{gc}</td>
                            <td style={{ padding: '12px', fontWeight: 800, color: dif > 0 ? '#00ff88' : (dif < 0 ? '#ef4444' : 'var(--text)') }}>
                              {dif > 0 ? `+${dif}` : dif}
                            </td>
                            {modoTabla === 'general' && (
                              <td style={{ padding: '12px', display: 'flex', justifyContent: 'center', gap: '4px' }}>
                                {racha.slice(-5).map((r, i) => {
                                   let color = 'var(--border)';
                                   if(r === 'V') color = '#00ff88';
                                   if(r === 'D') color = '#ef4444';
                                   return <div key={i} style={{ width: '12px', height: '12px', borderRadius: '50%', background: color }} title={r}></div>
                                })}
                              </td>
                            )}
                          </tr>
                        )
                      })
                    )}
                  </tbody>
                </table>
                </TablaResponsive>
              </div>
            )}

            {/* 📅 TAB: FIXTURE */}
            {!moderna && tabMisTorneos === 'fixture' && (
              <>
                <div style={{ display: 'flex', gap: '15px', marginBottom: '20px', background: 'var(--panel)', padding: '15px', borderRadius: '8px', border: '1px solid var(--border)', flexWrap: 'wrap', alignItems: 'flex-end' }}>
                  <div style={{ flex: '0 0 auto' }}>
                    <div className="stat-label" style={{ marginBottom: '5px' }}>VISTA RÁPIDA</div>
                    <button
                      onClick={() => setSoloMiEquipo(v => !v)}
                      style={{
                        padding: '8px 16px', borderRadius: '4px', cursor: 'pointer', fontWeight: 800, fontSize: '0.75rem',
                        letterSpacing: '0.04em', whiteSpace: 'nowrap',
                        background: soloMiEquipo ? 'var(--accent)' : 'transparent',
                        color: soloMiEquipo ? '#000' : 'var(--text-dim)',
                        border: `1px solid ${soloMiEquipo ? 'var(--accent)' : 'var(--border)'}`
                      }}
                      title="Mostrar solo los partidos de mi equipo en este fixture"
                    >
                      <Icono nombre="rayo" size="1.2em" relleno="propio" style={{ marginRight: 6 }} />SOLO MI EQUIPO ({cantidadMisPartidos})
                    </button>
                  </div>
                  <div style={{ flex: 1, minWidth: '180px' }}>
                    <div className="stat-label" style={{ marginBottom: '5px' }}>FILTRAR POR FECHA</div>
                    <select value={filtroJornada} onChange={e => setFiltroJornada(e.target.value)} style={{ ...inputIndustrial, padding: '8px' }}>
                      <option value="">TODAS LAS FECHAS...</option>
                      {jornadasUnicas.map(j => <option key={j} value={j}>{j.toUpperCase()}</option>)}
                    </select>
                  </div>
                  <div style={{ flex: 1, minWidth: '180px' }}>
                    <div className="stat-label" style={{ marginBottom: '5px' }}>FILTRAR POR EQUIPO</div>
                    <select value={filtroEquipo} onChange={e => setFiltroEquipo(e.target.value)} style={{ ...inputIndustrial, padding: '8px' }}>
                      <option value="">TODOS LOS EQUIPOS...</option>
                      {equiposUnicos.map(eq => <option key={eq} value={eq}>{eq.toUpperCase()}</option>)}
                    </select>
                  </div>
                </div>

                {fixtureFiltrado.length === 0 ? (
                  <p style={{ textAlign: 'center', color: 'var(--text-dim)', padding: '20px' }}>No hay partidos con esos filtros.</p>
                ) : (
                  <div style={{ display: 'flex', flexDirection: 'column', gap: '10px' }}>
                    {fixtureFiltrado.map(f => {
                      const estaCompletado = f.estado === 'Finalizado' || f.estado === 'Jugado';
                      const esMiPartido = (!f.nombre_propio || f.nombre_propio === miClubGlobal) || (f.rival === miClubGlobal);
                      
                      return (
                        <div key={f.id} style={{ display: 'flex', justifyContent: 'space-between', alignItems: 'center', background: estaCompletado ? 'rgba(0, 255, 136, 0.05)' : 'var(--panel)', padding: '15px', borderRadius: '6px', border: estaCompletado ? '1px solid var(--accent)' : '1px solid var(--border)', flexWrap: 'wrap', gap: '10px' }}>
                          
                          <div style={{ minWidth: '150px' }}>
                            <div style={{ fontSize: '0.7rem', color: 'var(--text-dim)', fontWeight: 800, display: 'flex', alignItems: 'center', gap: '6px', flexWrap: 'wrap' }}>
                              <span>{f.jornada?.toUpperCase()} {esMiPartido ? `// ${f.condicion}` : '// EXTERNO'}</span>
                              {hayRuedas && ruedaDe(f) && (
                                <span style={{ padding: '2px 6px', borderRadius: '3px', border: `1px solid ${colorRueda(ruedaDe(f))}`, color: colorRueda(ruedaDe(f)), fontSize: '0.55rem', letterSpacing: '0.05em' }}>
                                  {ruedaDe(f) === 1 ? '1ª RUEDA' : '2ª RUEDA'}
                                </span>
                              )}
                            </div>
                            
                            <div style={{ fontSize: '1.1rem', fontWeight: 800, color: 'var(--text)', display: 'flex', alignItems: 'center', gap: '10px' }}>
                              {esMiPartido ? (
                                f.rivales?.nombre?.toUpperCase() || f.rival?.toUpperCase() || 'RIVAL DESCONOCIDO'
                              ) : (
                                <span style={{ color: '#a855f7' }}>{(f.nombre_propio || miClubGlobal).toUpperCase()} vs {f.rival?.toUpperCase()}</span>
                              )}
                            </div>

                            <div style={{ fontSize: '0.7rem', color: 'var(--text-dim)', marginTop: '6px', display: 'flex', alignItems: 'center', gap: '8px' }}>
                              <span><Icono nombre="calendario" size="1.2em" relleno="propio" style={{ marginRight: 6 }} />{f.fecha || 'A definir'}</span>
                              <span style={{
                                padding: '3px 6px', borderRadius: '4px',
                                background: f.esTrackeado ? 'rgba(0, 255, 136, 0.1)' : (f.estado === 'Pendiente' ? 'var(--border)' : 'rgba(59, 130, 246, 0.1)'),
                                color: f.esTrackeado ? 'var(--accent)' : (f.estado === 'Pendiente' ? 'var(--text-dim)' : '#3b82f6'),
                                fontWeight: 800, fontSize: '0.6rem', letterSpacing: '0.5px'
                              }}>
                                {f.esTrackeado ? 'TRACKEADO' : f.estado.toUpperCase()}
                              </span>
                              <button
                                onClick={() => abrirEdicionVideo(f)}
                                title={f.video_url ? 'Video vinculado — click para editar' : 'Vincular video de YouTube'}
                                style={{
                                  padding: '3px 7px', borderRadius: '4px', cursor: 'pointer',
                                  background: f.video_url ? 'rgba(168, 85, 247, 0.12)' : 'transparent',
                                  border: `1px solid ${f.video_url ? '#a855f7' : 'var(--border)'}`,
                                  color: f.video_url ? '#a855f7' : 'var(--text-dim)',
                                  fontWeight: 800, fontSize: '0.6rem', letterSpacing: '0.5px'
                                }}
                              >
                                <Icono nombre="video" size="1.2em" relleno="propio" style={{ marginRight: 6 }} />{f.video_url ? 'CON VIDEO' : '+ VIDEO'}
                              </button>
                              <button
                                onClick={() => (partidoEditando === f.id ? setPartidoEditando(null) : abrirReprogramar(f))}
                                title="Cambiar fecha, horario, jornada o condición"
                                style={{
                                  padding: '3px 7px', borderRadius: '4px', cursor: 'pointer',
                                  background: partidoEditando === f.id ? 'rgba(59, 130, 246, 0.15)' : 'transparent',
                                  border: `1px solid ${partidoEditando === f.id ? '#3b82f6' : 'var(--border)'}`,
                                  color: partidoEditando === f.id ? '#3b82f6' : 'var(--text-dim)',
                                  fontWeight: 800, fontSize: '0.6rem', letterSpacing: '0.5px'
                                }}
                              >
                                <Icono nombre="calendario" size="1.2em" relleno="propio" style={{ marginRight: 6 }} />REPROGRAMAR
                              </button>
                            </div>

                            {videoEditando === f.id && (
                              <div style={{ display: 'flex', gap: '6px', marginTop: '8px', flexWrap: 'wrap', alignItems: 'center' }}>
                                <input
                                  type="text"
                                  autoFocus
                                  value={videoUrlTemp}
                                  onChange={(e) => setVideoUrlTemp(e.target.value)}
                                  onKeyDown={(e) => { if (e.key === 'Enter') guardarVideoFixture(f.id); if (e.key === 'Escape') setVideoEditando(null); }}
                                  placeholder="https://www.youtube.com/watch?v=..."
                                  style={{ flex: '1 1 220px', minWidth: 0, padding: '7px 9px', background: 'var(--bg)', color: 'var(--text)', border: '1px solid var(--border)', borderRadius: '4px', fontSize: '0.7rem' }}
                                />
                                <button onClick={() => guardarVideoFixture(f.id)} disabled={guardandoVideo} className="btn-action" style={{ fontSize: '0.65rem', padding: '7px 12px', background: 'var(--accent)', color: '#000', fontWeight: 800 }}>
                                  {guardandoVideo ? '...' : 'GUARDAR'}
                                </button>
                                <button onClick={() => setVideoEditando(null)} className="btn-secondary" style={{ fontSize: '0.65rem', padding: '7px 10px' }}>
                                  CANCELAR
                                </button>
                                {!esMiPartido && (
                                  <div style={{ flex: '1 1 100%', fontSize: '0.6rem', color: 'var(--text-dim)' }}>
                                    Cruce entre terceros: acá no hay eventos, así que los cortes se marcan a mano con la botonera en Videoanálisis.
                                  </div>
                                )}
                              </div>
                            )}

                            {partidoEditando === f.id && (
                              <div style={{ marginTop: '10px', padding: '10px', background: 'var(--bg)', border: '1px solid #3b82f6', borderRadius: '6px', display: 'flex', flexWrap: 'wrap', gap: '8px', alignItems: 'flex-end' }}>
                                <label style={{ flex: '1 1 130px', minWidth: 0 }}>
                                  <span className="campo-rotulo">Nueva fecha</span>
                                  <input type="date" className="campo" autoFocus
                                    value={formReprogramar.fecha}
                                    onChange={(e) => setFormReprogramar(v => ({ ...v, fecha: e.target.value }))} />
                                </label>
                                <label style={{ flex: '0 1 110px', minWidth: 0 }}>
                                  <span className="campo-rotulo">Horario</span>
                                  <input type="time" className="campo"
                                    value={formReprogramar.horario}
                                    onChange={(e) => setFormReprogramar(v => ({ ...v, horario: e.target.value }))} />
                                </label>
                                <label style={{ flex: '1 1 120px', minWidth: 0 }}>
                                  <span className="campo-rotulo">Jornada</span>
                                  <input type="text" className="campo" placeholder="Ej: Fecha 7"
                                    value={formReprogramar.jornada}
                                    onChange={(e) => setFormReprogramar(v => ({ ...v, jornada: e.target.value }))} />
                                </label>
                                {/* La condición es propia del partido de uno: en un cruce
                                    entre terceros no hay local ni visitante que nos toque. */}
                                {esMiPartido && (
                                  <label style={{ flex: '0 1 130px', minWidth: 0 }}>
                                    <span className="campo-rotulo">Condición</span>
                                    <select className="campo" value={formReprogramar.condicion}
                                      onChange={(e) => setFormReprogramar(v => ({ ...v, condicion: e.target.value }))}>
                                      <option value="Local">Local</option>
                                      <option value="Visitante">Visitante</option>
                                      <option value="Neutral">Neutral</option>
                                    </select>
                                  </label>
                                )}
                                <button onClick={() => guardarReprogramar(f.id)} disabled={guardandoReprogramar}
                                  className="btn-primario" style={{ minHeight: '44px', flex: '0 0 auto' }}>
                                  {guardandoReprogramar ? '...' : 'GUARDAR'}
                                </button>
                                <button onClick={() => setPartidoEditando(null)} className="btn-fantasma" style={{ flex: '0 0 auto' }}>
                                  CANCELAR
                                </button>
                                <div style={{ flex: '1 1 100%', fontSize: '0.6rem', color: 'var(--text-dim)' }}>
                                  Se conservan los eventos, el resultado y el video que ya tenga cargados.
                                  Dejá la fecha vacía si la liga todavía no la confirmó.
                                </div>
                              </div>
                            )}
                          </div>

                          {!estaCompletado ? (
                            <div style={{ display: 'flex', gap: '10px', alignItems: 'center' }}>
                              {esMiPartido && (
                                <>
                                  <button onClick={() => irATrackear(f)} className="btn-action" style={{ fontSize: '0.75rem', padding: '8px 15px', display: 'flex', gap: '5px', alignItems: 'center' }}>
                                    <Icono nombre={f.esTrackeado ? 'reproducir' : 'rayo'} size="1.2em" relleno="propio" />{f.esTrackeado ? 'CONTINUAR' : 'TRACKEAR'}
                                  </button>
                                  <div style={{ height: '20px', width: '1px', background: 'var(--border)' }}></div>
                                </>
                              )}
                              <button onClick={() => actualizarResultado(f.id, 0, 0, 'Finalizado')} className="btn-secondary" style={{ fontSize: '0.7rem', padding: '8px 10px' }}>
                                CARGA MANUAL
                              </button>
                              <button onClick={() => eliminarPartido(f.id)} style={{ background: 'transparent', border: 'none', color: '#ef4444', fontSize: '1rem', cursor: 'pointer', marginLeft: '5px' }} title="Eliminar partido duplicado">
                                <Icono nombre="borrar" size="1.2em" relleno="propio" />
                              </button>
                            </div>
                          ) : (
                            <div style={{ display: 'flex', alignItems: 'center', gap: '15px' }}>
                              <div style={{ display: 'flex', alignItems: 'center', gap: '10px' }}>
                                {f.esTrackeado ? (
                                  <div style={{ display: 'flex', alignItems: 'center', gap: '10px', background: 'rgba(0, 255, 136, 0.1)', padding: '5px 15px', borderRadius: '4px', border: '1px solid var(--accent)' }}>
                                    <span style={{ color: 'var(--accent)', fontWeight: 900, fontSize: '1.2rem' }}>{f.goles_propios}</span>
                                    <span style={{ color: 'var(--text)', fontWeight: 900 }}>-</span>
                                    <span style={{ color: '#ef4444', fontWeight: 900, fontSize: '1.2rem' }}>{f.goles_rival}</span>
                                    <span style={{ fontSize: '0.6rem', color: 'var(--accent)', marginLeft: '10px', fontWeight: 800 }}><Icono nombre="listo" size="1.2em" relleno="propio" style={{ marginRight: 6 }} />FINALIZADO</span>
                                  </div>
                                ) : (
                                  <>
                                    <div style={{ display: 'flex', flexDirection: 'column', alignItems: 'center' }}>
                                      <span style={{ fontSize: '0.6rem', color: 'var(--text-dim)' }}>{esMiPartido ? 'MI EQUIPO' : 'LOCAL'}</span>
                                      <input type="number" min="0" value={golDe(f, 'goles_propios')} onChange={(e) => escribirGol(f, 'goles_propios', e.target.value)} onBlur={() => guardarGoles(f.id)} onKeyDown={(e) => { if (e.key === 'Enter') { e.currentTarget.blur(); } }} onFocus={(e) => { const el = e.currentTarget; setTimeout(() => el.select(), 0); }} style={{ width: '40px', textAlign: 'center', background: 'var(--bg)', color: esMiPartido ? 'var(--accent)' : 'var(--text)', border: '1px solid var(--border)', padding: '5px', fontWeight: 900, borderRadius: '4px' }} />
                                    </div>
                                    <span style={{ fontWeight: 900 }}>-</span>
                                    <div style={{ display: 'flex', flexDirection: 'column', alignItems: 'center' }}>
                                      <span style={{ fontSize: '0.6rem', color: 'var(--text-dim)' }}>{esMiPartido ? 'RIVAL' : 'VISIT.'}</span>
                                      <input type="number" min="0" value={golDe(f, 'goles_rival')} onChange={(e) => escribirGol(f, 'goles_rival', e.target.value)} onBlur={() => guardarGoles(f.id)} onKeyDown={(e) => { if (e.key === 'Enter') { e.currentTarget.blur(); } }} onFocus={(e) => { const el = e.currentTarget; setTimeout(() => el.select(), 0); }} style={{ width: '40px', textAlign: 'center', background: 'var(--bg)', color: 'var(--text)', border: '1px solid var(--border)', padding: '5px', fontWeight: 900, borderRadius: '4px' }} />
                                    </div>
                                    {/* Sin toast por partido: cargando diez resultados seguidos
                                        serían diez carteles. Un ✓ al lado alcanza. */}
                                    <span style={{ width: 14, fontSize: '0.7rem', color: guardadoGoles[f.id] === 'ok' ? 'var(--ok)' : 'var(--text-dim)' }}>
                                      {guardadoGoles[f.id] === 'guardando' ? <Icono nombre="cargando" size="1.1em" girar /> : guardadoGoles[f.id] === 'ok' ? <Icono nombre="listo" size="1.1em" /> : null}
                                    </span>
                                    <button aria-label="Deshacer" onClick={() => actualizarResultado(f.id, 0, 0, 'Pendiente')} style={{ background: 'none', border: 'none', color: 'var(--text-dim)', cursor: 'pointer', fontSize: '0.9rem', marginLeft: '5px' }}><Icono nombre="deshacer" size="1em" /></button>
                                  </>
                                )}
                              </div>

                              <div style={{ display: 'flex', gap: '5px' }}>
                                {esMiPartido && (
                                  <>
                                    <button onClick={() => irATrackear(f)} className="btn-action" style={{ background: 'transparent', border: '1px solid var(--accent)', color: 'var(--accent)', fontSize: '0.7rem', padding: '8px 10px', display: 'flex', gap: '5px' }}>
                                      <Icono nombre="editar" size="1.2em" relleno="propio" style={{ marginRight: 6 }} />EDITAR
                                    </button>
                                    <button onClick={() => navigate(`/resumen/${f.id}`)} className="btn-secondary" style={{ fontSize: '0.7rem', padding: '8px 10px', display: 'flex', gap: '5px' }}>
                                      <Icono nombre="grafico" size="1.2em" relleno="propio" style={{ marginRight: 6 }} />REPORTE
                                    </button>
                                  </>
                                )}
                              </div>
                            </div>
                          )}
                        </div>
                      );
                    })}
                  </div>
                )}
              </>
            )}

            {/* 📈 TAB: REPORTE DE LA LIGA */}
            {!moderna && tabMisTorneos === 'reporte' && (
              !reporteLiga ? (
                 <p style={{ textAlign: 'center', color: 'var(--text-dim)', padding: '30px' }}>No hay suficientes datos procesados para generar el reporte premium. Asegurate de tener partidos finalizados.</p>
              ) : (
                 <div style={{ display: 'flex', flexDirection: 'column', gap: '20px' }}>
                    
                    {(proximoRival || proyeccion.pendientes > 0 || proyeccion.pj > 0) && (
                      <div style={{ display: 'grid', gridTemplateColumns: 'repeat(auto-fit, minmax(min(300px, 100%), 1fr))', gap: '15px' }}>

                        {proximoRival && (
                          <div style={{ background: 'var(--panel)', padding: '20px', borderRadius: '8px', border: '1px solid var(--border)', borderLeft: '4px solid #a855f7' }}>
                            <div style={{ display: 'flex', justifyContent: 'space-between', alignItems: 'flex-start', marginBottom: '12px' }}>
                              <div className="stat-label" style={{ color: '#a855f7' }}>PRÓXIMO RIVAL</div>
                              {proximoRival.dias != null && (
                                <span style={{ fontSize: '0.65rem', fontWeight: 800, color: '#a855f7', background: 'rgba(168,85,247,0.12)', padding: '3px 8px', borderRadius: '10px' }}>
                                  {proximoRival.dias <= 0 ? 'HOY' : `EN ${proximoRival.dias} DÍA${proximoRival.dias > 1 ? 'S' : ''}`}
                                </span>
                              )}
                            </div>

                            <div style={{ display: 'flex', alignItems: 'center', gap: '12px', marginBottom: '14px' }}>
                              {proximoRival.escudo ? (
                                <img src={proximoRival.escudo} alt={proximoRival.rivalNombre} style={{ width: '40px', height: '40px', objectFit: 'contain' }} />
                              ) : (
                                <div style={{ width: '40px', height: '40px', borderRadius: '50%', background: 'var(--panel)', border: '1px solid var(--border)', display: 'flex', alignItems: 'center', justifyContent: 'center', fontWeight: 900, fontSize: '0.8rem' }}>
                                  {proximoRival.rivalNombre.substring(0, 2).toUpperCase()}
                                </div>
                              )}
                              <div style={{ minWidth: 0 }}>
                                <div style={{ fontSize: '1.1rem', fontWeight: 900, color: 'var(--text)', whiteSpace: 'nowrap', overflow: 'hidden', textOverflow: 'ellipsis' }}>{proximoRival.rivalNombre.toUpperCase()}</div>
                                <div style={{ fontSize: '0.7rem', color: 'var(--text-dim)' }}>
                                  {proximoRival.jornada ? `${proximoRival.jornada} · ` : ''}{proximoRival.fecha || 'Fecha a definir'} · <Icono nombre={proximoRival.condicion === 'Visitante' ? 'avion' : 'inicio'} size="1.1em" relleno="propio" style={{ marginRight: 4 }} />{proximoRival.condicion === 'Visitante' ? 'Visitante' : 'Local'}
                                </div>
                              </div>
                            </div>

                            {proximoRival.fila && proximoRival.fila.pj > 0 ? (
                              <>
                                <div style={{ display: 'grid', gridTemplateColumns: 'repeat(4, 1fr)', gap: '8px', marginBottom: '12px' }}>
                                  <div style={{ textAlign: 'center', background: 'var(--bg)', borderRadius: '6px', padding: '8px 4px' }}>
                                    <div style={{ fontSize: '1.1rem', fontWeight: 900, color: 'var(--text)' }}>{proximoRival.posRival ? `${proximoRival.posRival}º` : '-'}</div>
                                    <div style={{ fontSize: '0.55rem', color: 'var(--text-dim)' }}>POSICIÓN</div>
                                  </div>
                                  <div style={{ textAlign: 'center', background: 'var(--bg)', borderRadius: '6px', padding: '8px 4px' }}>
                                    <div style={{ fontSize: '1.1rem', fontWeight: 900, color: 'var(--accent)' }}>{proximoRival.fila.pts}</div>
                                    <div style={{ fontSize: '0.55rem', color: 'var(--text-dim)' }}>PTS · {proximoRival.fila.pj}PJ</div>
                                  </div>
                                  <div style={{ textAlign: 'center', background: 'var(--bg)', borderRadius: '6px', padding: '8px 4px' }}>
                                    <div style={{ fontSize: '1.1rem', fontWeight: 900, color: 'var(--text)' }}>{proximoRival.fila.gf}:{proximoRival.fila.gc}</div>
                                    <div style={{ fontSize: '0.55rem', color: 'var(--text-dim)' }}>GF:GC</div>
                                  </div>
                                  <div style={{ textAlign: 'center', background: 'var(--bg)', borderRadius: '6px', padding: '8px 4px' }}>
                                    <div style={{ fontSize: '1.1rem', fontWeight: 900, color: proximoRival.condicion === 'Visitante' ? '#f97316' : '#3b82f6' }}>
                                      {proximoRival.condicion === 'Visitante' ? proximoRival.fila.ptsL : proximoRival.fila.ptsV}
                                    </div>
                                    <div style={{ fontSize: '0.55rem', color: 'var(--text-dim)' }}>{proximoRival.condicion === 'Visitante' ? 'PTS LOCAL' : 'PTS VISIT.'}</div>
                                  </div>
                                </div>
                                <div style={{ display: 'flex', alignItems: 'center', gap: '8px' }}>
                                  <span style={{ fontSize: '0.6rem', color: 'var(--text-dim)', fontWeight: 800 }}>FORMA:</span>
                                  {(proximoRival.fila.rachaGeneral || []).slice(-5).map((r, i) => {
                                    let color = 'var(--border)'; if (r === 'V') color = '#00ff88'; if (r === 'D') color = '#ef4444';
                                    return <div key={i} style={{ width: '12px', height: '12px', borderRadius: '50%', background: color }} title={r}></div>;
                                  })}
                                  {(!proximoRival.fila.rachaGeneral || proximoRival.fila.rachaGeneral.length === 0) && <span style={{ fontSize: '0.65rem', color: 'var(--text-dim)' }}>Sin datos</span>}
                                </div>
                              </>
                            ) : (
                              <div style={{ fontSize: '0.75rem', color: 'var(--text-dim)', fontStyle: 'italic' }}>
                                Todavía no hay datos cargados de este rival en la tabla. Cargá sus partidos para verlo.
                              </div>
                            )}

                            <button onClick={() => navigate('/scouting-rivales')} className="btn-secondary" style={{ marginTop: '14px', width: '100%', fontSize: '0.7rem', padding: '8px', fontWeight: 800 }}>
                              <Icono nombre="rivales" size="1.2em" relleno="propio" style={{ marginRight: 6 }} />VER SCOUTING DEL RIVAL
                            </button>
                          </div>
                        )}

                        {(proyeccion.pj > 0 || proyeccion.pendientes > 0) && (
                          <div style={{ background: 'var(--panel)', padding: '20px', borderRadius: '8px', border: '1px solid var(--border)', borderLeft: '4px solid #00ff88' }}>
                            <div className="stat-label" style={{ color: '#00ff88', marginBottom: '12px' }}>PROYECCIÓN DE PUNTOS</div>

                            <div style={{ display: 'grid', gridTemplateColumns: 'repeat(3, 1fr)', gap: '8px', marginBottom: '14px' }}>
                              <div style={{ textAlign: 'center', background: 'var(--bg)', borderRadius: '6px', padding: '10px 4px' }}>
                                <div style={{ fontSize: '1.4rem', fontWeight: 900, color: 'var(--text)' }}>{proyeccion.ptsTotales}</div>
                                <div style={{ fontSize: '0.55rem', color: 'var(--text-dim)' }}>PTS ({proyeccion.pj} PJ)</div>
                              </div>
                              <div style={{ textAlign: 'center', background: 'var(--bg)', borderRadius: '6px', padding: '10px 4px' }}>
                                <div style={{ fontSize: '1.4rem', fontWeight: 900, color: 'var(--accent)' }}>{proyeccion.ppp}</div>
                                <div style={{ fontSize: '0.55rem', color: 'var(--text-dim)' }}>PTS / PARTIDO</div>
                              </div>
                              <div style={{ textAlign: 'center', background: 'var(--bg)', borderRadius: '6px', padding: '10px 4px' }}>
                                <div style={{ fontSize: '1.4rem', fontWeight: 900, color: '#a855f7' }}>{proyeccion.pendientes}</div>
                                <div style={{ fontSize: '0.55rem', color: 'var(--text-dim)' }}>FECHAS REST.</div>
                              </div>
                            </div>

                            {proyeccion.pendientes > 0 ? (
                              <>
                                <div style={{ display: 'flex', justifyContent: 'space-between', alignItems: 'center', background: 'rgba(0,255,136,0.06)', border: '1px solid rgba(0,255,136,0.2)', borderRadius: '6px', padding: '10px 12px', marginBottom: '8px' }}>
                                  <span style={{ fontSize: '0.75rem', color: 'var(--text-dim)' }}>Proyección final (a este ritmo)</span>
                                  <span style={{ fontSize: '1.2rem', fontWeight: 900, color: '#00ff88' }}>{proyeccion.proyFinal} pts</span>
                                </div>
                                <div style={{ display: 'flex', justifyContent: 'space-between', alignItems: 'center', fontSize: '0.72rem', color: 'var(--text-dim)', padding: '0 4px' }}>
                                  <span>Techo si ganás todo</span>
                                  <span style={{ color: 'var(--text)', fontWeight: 800 }}>{proyeccion.maxPosible} pts</span>
                                </div>
                              </>
                            ) : (
                              <div style={{ fontSize: '0.75rem', color: 'var(--text-dim)', fontStyle: 'italic' }}>No quedan fechas pendientes cargadas.</div>
                            )}

                            {proyeccion.posicion && (
                              <div style={{ marginTop: '12px', paddingTop: '12px', borderTop: '1px solid var(--border)', fontSize: '0.78rem', color: 'var(--text)' }}>
                                Vas <b style={{ color: 'var(--accent)' }}>{proyeccion.posicion}º</b> de {proyeccion.totalEquipos}.{' '}
                                {proyeccion.brechaLider > 0
                                  ? <>A <b style={{ color: '#f59e0b' }}>{proyeccion.brechaLider} pts</b> del líder ({proyeccion.lider?.nombre?.toUpperCase()}).</>
                                  : <span style={{ color: '#00ff88', fontWeight: 800 }}>¡Estás puntero! <Icono nombre="trofeo" size="1.2em" relleno="propio" /></span>}
                              </div>
                            )}
                          </div>
                        )}
                      </div>
                    )}

                    <div style={{ display: 'grid', gridTemplateColumns: 'repeat(auto-fit, minmax(min(200px, 100%), 1fr))', gap: '15px' }}>
                      <div style={{ background: 'var(--panel)', padding: '20px', borderRadius: '8px', border: '1px solid var(--border)', borderLeft: '4px solid #00ff88' }}>
                         <div className="stat-label">MÁS GOLEADOR</div>
                         <div style={{ fontSize: '1.1rem', fontWeight: 900, marginTop: '8px', color: 'var(--text)' }}>{reporteLiga.masGoleador?.nombre.toUpperCase()}</div>
                         <div style={{ color: '#00ff88', fontWeight: 800, fontSize: '0.8rem' }}>{reporteLiga.masGoleador?.gf} Goles a favor</div>
                      </div>

                      <div style={{ background: 'var(--panel)', padding: '20px', borderRadius: '8px', border: '1px solid var(--border)', borderLeft: '4px solid #ef4444' }}>
                         <div className="stat-label">MEJOR DEFENSA</div>
                         <div style={{ fontSize: '1.1rem', fontWeight: 900, marginTop: '8px', color: 'var(--text)' }}>{reporteLiga.mejorDefensa?.nombre.toUpperCase()}</div>
                         <div style={{ color: '#ef4444', fontWeight: 800, fontSize: '0.8rem' }}>Solo {reporteLiga.mejorDefensa?.gc} goles en contra</div>
                      </div>

                      <div style={{ background: 'var(--panel)', padding: '20px', borderRadius: '8px', border: '1px solid var(--border)', borderLeft: '4px solid #3b82f6' }}>
                         <div className="stat-label">MEJOR LOCAL</div>
                         <div style={{ fontSize: '1.1rem', fontWeight: 900, marginTop: '8px', color: 'var(--text)' }}>{reporteLiga.mejorLocal?.nombre.toUpperCase()}</div>
                         <div style={{ color: '#3b82f6', fontWeight: 800, fontSize: '0.8rem' }}>{reporteLiga.mejorLocal?.ptsL} Puntos en casa</div>
                      </div>

                      <div style={{ background: 'var(--panel)', padding: '20px', borderRadius: '8px', border: '1px solid var(--border)', borderLeft: '4px solid #f97316' }}>
                         <div className="stat-label">MEJOR VISITANTE</div>
                         <div style={{ fontSize: '1.1rem', fontWeight: 900, marginTop: '8px', color: 'var(--text)' }}>{reporteLiga.mejorVisita?.nombre.toUpperCase()}</div>
                         <div style={{ color: '#f97316', fontWeight: 800, fontSize: '0.8rem' }}>{reporteLiga.mejorVisita?.ptsV} Puntos fuera</div>
                      </div>
                    </div>

                    <div style={{ display: 'grid', gridTemplateColumns: 'repeat(auto-fit, minmax(min(300px, 100%), 1fr))', gap: '15px' }}>
                      {reporteLiga.mayorGoleada.dif > 0 && (
                         <div style={{ background: 'var(--panel)', padding: '20px', borderRadius: '8px', border: '1px solid var(--accent)' }}>
                            <div className="stat-label">MAYOR GOLEADA</div>
                            <div style={{ fontSize: '1.5rem', fontWeight: 900, marginTop: '10px', color: 'var(--accent)' }}>{reporteLiga.mayorGoleada.text.toUpperCase()}</div>
                            <div style={{ color: 'var(--text-dim)', fontWeight: 800, fontSize: '0.8rem', marginTop: '5px' }}>Diferencia de {reporteLiga.mayorGoleada.dif} goles</div>
                         </div>
                      )}
                      
                      <div style={{ background: 'var(--panel)', padding: '20px', borderRadius: '8px', border: '1px solid var(--border)', display: 'flex', flexDirection: 'column', justifyContent: 'center' }}>
                         <div className="stat-label">TENDENCIA DE GOLES</div>
                         <div style={{ display: 'flex', gap: '20px', marginTop: '10px' }}>
                            <div>
                               <div style={{ fontSize: '1.2rem', fontWeight: 900, color: 'var(--text)' }}>{reporteLiga.promedioGolLiga}</div>
                               <div style={{ fontSize: '0.7rem', color: 'var(--text-dim)' }}>Goles/Partido</div>
                            </div>
                            <div>
                               <div style={{ fontSize: '1.2rem', fontWeight: 900, color: '#0ea5e9' }}>{reporteLiga.pctOver3}%</div>
                               <div style={{ fontSize: '0.7rem', color: 'var(--text-dim)' }}>Partidos +3 Goles</div>
                            </div>
                            <div>
                               <div style={{ fontSize: '1.2rem', fontWeight: 900, color: '#a855f7' }}>{reporteLiga.pctOver5}%</div>
                               <div style={{ fontSize: '0.7rem', color: 'var(--text-dim)' }}>Partidos +5 Goles</div>
                            </div>
                         </div>
                      </div>
                    </div>

                    <div style={{ background: 'var(--panel)', padding: esMovil ? '16px 14px' : '20px', borderRadius: '8px', border: '1px solid var(--border)', overflowX: 'auto' }}>
                       <div className="stat-label" style={{ marginBottom: '15px' }}>ESTADÍSTICAS AVANZADAS Y PODER OFENSIVO</div>
                       {esMovil ? (
                         <PoderOfensivoMovil equipos={reporteLiga.powerRanking} miClub={miClubGlobal} />
                       ) : (
                       <table style={{ width: '100%', textAlign: 'center', borderCollapse: 'collapse', minWidth: '700px' }}>
                         <thead>
                           <tr style={{ color: 'var(--text-dim)', fontSize: '0.7rem', borderBottom: '1px solid var(--border)' }}>
                             <th style={{ padding: '8px', textAlign: 'left' }}>EQUIPO</th>
                             <th style={{ padding: '8px' }} title="Puntos obtenidos sobre puntos posibles">% EFECTIVIDAD</th>
                             <th style={{ padding: '8px' }}>GF/PJ (Ataque)</th>
                             <th style={{ padding: '8px' }}>GC/PJ (Defensa)</th>
                             <th style={{ padding: '8px' }}>ÍNDICE DOMINIO</th>
                           </tr>
                         </thead>
                         <tbody>
                           {reporteLiga.powerRanking.map((eq, index) => (
                             <tr key={index} style={{ borderBottom: '1px solid var(--border)' }}>
                               <td style={{ padding: '10px', textAlign: 'left', fontWeight: 800, color: eq.nombre === miClubGlobal ? 'var(--accent)' : 'var(--text)' }}>{eq.nombre.toUpperCase()}</td>
                               <td style={{ padding: '10px', color: eq.pctPuntos > 60 ? '#00ff88' : 'var(--text)', fontWeight: 900 }}>{eq.pctPuntos}%</td>
                               <td style={{ padding: '10px', color: '#0ea5e9', fontWeight: 800 }}>{eq.gfPromedio}</td>
                               <td style={{ padding: '10px', color: '#ef4444', fontWeight: 800 }}>{eq.gcPromedio}</td>
                               <td style={{ padding: '10px' }}>
                                 <div style={{ display: 'flex', alignItems: 'center', gap: '10px', justifyContent: 'center' }}>
                                   <div style={{ width: '100px', height: '6px', background: 'var(--border)', borderRadius: '3px', overflow: 'hidden' }}>
                                     <div style={{ height: '100%', width: `${Math.min(Math.max(eq.dominioRaw, 0), 100)}%`, background: 'linear-gradient(90deg, #3b82f6, #a855f7)' }}></div>
                                   </div>
                                   <span style={{ fontSize: '0.8rem', fontWeight: 900 }}>{Math.max(eq.dominioRaw, 0).toFixed(0)}</span>
                                 </div>
                               </td>
                             </tr>
                           ))}
                         </tbody>
                       </table>
                       )}
                    </div>

                    {/* COMPARADOR DE RENDIMIENTO (NUEVO) */}
                    <div style={{ background: 'var(--panel)', padding: '20px', borderRadius: '8px', border: '1px solid var(--border)', marginTop: '20px' }}>
                      <div style={{ display: 'flex', justifyContent: 'space-between', alignItems: 'center', marginBottom: '20px', flexWrap: 'wrap', gap: '15px' }}>
                        <div className="stat-label" style={{ display: 'flex', alignItems: 'center' }}>
                          EVOLUCIÓN COMPARATIVA <InfoBox texto="Compará el rendimiento acumulado fecha a fecha entre dos equipos del torneo." />
                        </div>
                        <div style={{ display: 'flex', gap: '10px', flexWrap: 'wrap' }}>
                          <select value={compEq1} onChange={e => setCompEq1(e.target.value)} style={{ ...inputIndustrial, padding: '8px', width: 'auto' }}>
                            {equiposUnicos.map(eq => <option key={`eq1-${eq}`} value={eq}>{eq.toUpperCase()}</option>)}
                          </select>
                          <span style={{ color: 'var(--text-dim)', alignSelf: 'center', fontWeight: 900 }}>VS</span>
                          <select value={compEq2} onChange={e => setCompEq2(e.target.value)} style={{ ...inputIndustrial, padding: '8px', width: 'auto' }}>
                            {equiposUnicos.map(eq => <option key={`eq2-${eq}`} value={eq}>{eq.toUpperCase()}</option>)}
                          </select>
                          <select value={compMetrica} onChange={e => setCompMetrica(e.target.value)} style={{ ...inputIndustrial, padding: '8px', width: 'auto', borderLeft: '2px solid var(--accent)' }}>
                            <option value="pts">Puntos Acumulados</option>
                            <option value="dif">Diferencia de Gol Acumulada</option>
                            <option value="gf">Goles a Favor Acumulados</option>
                            <option value="gc">Goles en Contra Acumulados</option>
                          </select>
                        </div>
                      </div>

                      <div style={{ width: '100%', height: 300 }}>
                        {chartDataComparativa.length > 0 ? (
                          <ResponsiveContainer width="100%" height="100%">
                            <LineChart data={chartDataComparativa} margin={{ top: 10, right: 10, left: -20, bottom: 0 }}>
                              <CartesianGrid strokeDasharray="3 3" stroke="var(--border)" vertical={false} />
                              <XAxis dataKey="name" stroke="var(--text-dim)" tick={{ fill: 'var(--text-dim)', fontSize: 11 }} />
                              <YAxis stroke="var(--text-dim)" tick={{ fill: 'var(--text-dim)', fontSize: 11 }} />
                              <RechartsTooltip contentStyle={{ backgroundColor: 'var(--panel)', border: '1px solid var(--border)', color: 'var(--text)' }} />
                              <Legend wrapperStyle={{ fontSize: '11px' }} iconType="circle" />
                              <Line type="monotone" dataKey={compEq1} name={compEq1.toUpperCase()} stroke="#00ff88" strokeWidth={3} dot={{ r: 4 }} activeDot={{ r: 6 }} />
                              <Line type="monotone" dataKey={compEq2} name={compEq2.toUpperCase()} stroke="#ef4444" strokeWidth={3} dot={{ r: 4 }} activeDot={{ r: 6 }} />
                            </LineChart>
                          </ResponsiveContainer>
                        ) : (
                          <div style={{ display: 'flex', justifyContent: 'center', alignItems: 'center', height: '100%', color: 'var(--text-dim)', fontSize: '0.8rem' }}>
                            No hay datos suficientes para comparar a estos equipos.
                          </div>
                        )}
                      </div>
                    </div>
                 </div>
              )
            )}

            {/* ═══════════ SOLAPA: COMPARAR ═══════════ */}
            {!moderna && tabMisTorneos === 'comparar' && (
              <div style={{ animation: 'fadeIn 0.3s' }}>
                <div style={{ display: 'flex', gap: '10px', flexWrap: 'wrap', alignItems: 'center', marginBottom: '20px' }}>
                  {[['ruedas', '1ª vs 2ª RUEDA'], ['equipos', 'MI EQUIPO vs OTRO']].map(([id, txt]) => (
                    <button key={id} onClick={() => setModoComparar(id)}
                      style={{ ...tabChip, background: modoComparar === id ? 'var(--frio)' : 'transparent',
                               color: modoComparar === id ? '#000' : 'var(--text-dim)',
                               borderColor: modoComparar === id ? 'var(--frio)' : 'var(--border)' }}>
                      {txt}
                    </button>
                  ))}
                  {modoComparar === 'equipos' && (
                    <select className="campo" style={{ width: 'auto', minWidth: '200px' }}
                      value={rivalComparar} onChange={(e) => setRivalComparar(e.target.value)}>
                      {equiposDelTorneo.map(eq => <option key={eq} value={eq}>{eq}</option>)}
                    </select>
                  )}
                </div>

                {modoComparar === 'ruedas' && !hayRuedas ? (
                  <div className="bento-card" style={{ textAlign: 'center', color: 'var(--text-dim)' }}>
                    Este torneo no tiene ruedas configuradas. Definí cuántas fechas tiene la primera
                    rueda desde el botón de configuración del torneo y vas a poder compararlas.
                  </div>
                ) : !comparacion ? (
                  <div className="bento-card" style={{ textAlign: 'center', color: 'var(--text-dim)' }}>
                    Todavía no hay partidos cargados para comparar.
                  </div>
                ) : (
                  <>
                    <div className="bento-card" style={{ marginBottom: '20px' }}>
                      <div style={{ display: 'grid', gridTemplateColumns: '1.4fr 1fr 1fr', gap: '8px', alignItems: 'center' }}>
                        <div />
                        {[comparacion.a, comparacion.b].map((lado, i) => (
                          <div key={i} style={{ textAlign: 'center' }}>
                            <div style={{ fontWeight: 900, fontSize: '0.9rem', color: i === 0 ? 'var(--accent)' : 'var(--frio)' }}>
                              {lado.rotulo.toUpperCase()}
                            </div>
                            <div style={{ fontSize: '0.65rem', color: 'var(--text-dim)' }}>
                              {lado.puesto ? `${lado.puesto}º en la tabla` : 'sin partidos'}
                            </div>
                          </div>
                        ))}

                        {FILAS_COMPARACION.map(fila => {
                          const va = fila.valor(comparacion.a);
                          const vb = fila.valor(comparacion.b);
                          const mejorA = fila.mayorEsMejor === null ? false
                            : fila.mayorEsMejor ? va > vb : va < vb;
                          const mejorB = fila.mayorEsMejor === null ? false
                            : fila.mayorEsMejor ? vb > va : vb < va;
                          const celda = (v, destacar) => (
                            <div style={{ textAlign: 'center', padding: '9px 4px', borderRadius: '6px',
                                          background: destacar ? 'rgba(0,255,136,0.10)' : 'transparent',
                                          fontWeight: destacar ? 900 : 700,
                                          color: destacar ? 'var(--ok)' : 'var(--text)' }}>
                              {fila.texto ? fila.texto(v) : v}
                            </div>
                          );
                          return (
                            <React.Fragment key={fila.k}>
                              <div style={{ fontSize: '0.7rem', color: 'var(--text-dim)', fontWeight: 800,
                                            textTransform: 'uppercase', letterSpacing: '0.04em',
                                            borderTop: '1px solid var(--border)', paddingTop: '9px' }}>
                                {fila.t}
                              </div>
                              <div style={{ borderTop: '1px solid var(--border)' }}>{celda(va, mejorA)}</div>
                              <div style={{ borderTop: '1px solid var(--border)' }}>{celda(vb, mejorB)}</div>
                            </React.Fragment>
                          );
                        })}
                      </div>
                    </div>

                    {/* El listado de fechas, en orden creciente, de cada lado. */}
                    <div style={{ display: 'grid', gridTemplateColumns: 'repeat(auto-fit, minmax(min(100%, 300px), 1fr))', gap: '20px' }}>
                      {[comparacion.a, comparacion.b].map((lado, i) => (
                        <div key={i} className="bento-card">
                          <div className="stat-label" style={{ marginBottom: '12px', color: i === 0 ? 'var(--accent)' : 'var(--frio)' }}>
                            {lado.rotulo.toUpperCase()} · {lado.resultados.length} PARTIDOS
                          </div>
                          {lado.resultados.length === 0 ? (
                            <div style={{ color: 'var(--text-dim)', fontSize: '0.8rem' }}>Sin partidos jugados.</div>
                          ) : (
                            <div style={{ display: 'flex', flexDirection: 'column', gap: '6px' }}>
                              {lado.resultados.map(r => (
                                <div key={r.id} style={{ display: 'flex', alignItems: 'center', gap: '10px',
                                                         padding: '7px 9px', borderRadius: '6px', background: 'var(--bg)' }}>
                                  <span style={{ width: 18, height: 18, borderRadius: 4, flexShrink: 0,
                                                 display: 'flex', alignItems: 'center', justifyContent: 'center',
                                                 fontSize: '0.6rem', fontWeight: 900, color: '#000',
                                                 background: r.res === 'V' ? '#86efac' : r.res === 'D' ? '#fca5a5' : '#fde047' }}>
                                    {r.res}
                                  </span>
                                  <span style={{ fontSize: '0.65rem', color: 'var(--text-dim)', width: 62, flexShrink: 0 }}>
                                    {(r.jornada || '—').toUpperCase()}
                                  </span>
                                  <span style={{ flex: 1, fontSize: '0.75rem', fontWeight: 700, minWidth: 0,
                                                 overflow: 'hidden', textOverflow: 'ellipsis', whiteSpace: 'nowrap' }}>
                                    {r.condicion === 'Local' ? 'vs' : '@'} {r.rival}
                                  </span>
                                  <span style={{ fontWeight: 900, fontSize: '0.8rem' }}>{r.gf}-{r.gc}</span>
                                </div>
                              ))}
                            </div>
                          )}
                        </div>
                      ))}
                    </div>
                  </>
                )}
              </div>
            )}

            {/* ═══════════ SOLAPA: MI EQUIPO ═══════════ */}
            {!moderna && tabMisTorneos === 'miequipo' && (
              <div style={{ animation: 'fadeIn 0.3s' }}>
                {!miEquipo ? (
                  <div className="bento-card" style={{ textAlign: 'center', color: 'var(--text-dim)' }}>
                    Todavía no hay partidos finalizados de tu equipo en este torneo.
                  </div>
                ) : (
                  <>
                    <div className="bento-card" style={{ marginBottom: '20px', borderTop: '3px solid var(--accent)' }}>
                      <div style={{ display: 'grid', gridTemplateColumns: 'repeat(auto-fit, minmax(min(120px, 100%), 1fr))', gap: '18px' }}>
                        <Kpi rotulo="PUESTO" valor={miEquipo.puesto ? `${miEquipo.puesto}º` : '—'}
                             pie={miEquipo.totalEquipos ? `de ${miEquipo.totalEquipos} equipos` : ''} color="var(--accent)" />
                        <Kpi rotulo="JUGADOS" valor={miEquipo.stats.pj} />
                        <Kpi rotulo="G / E / P" valor={`${miEquipo.stats.pg}-${miEquipo.stats.pe}-${miEquipo.stats.pp}`} />
                        <Kpi rotulo="PUNTOS" valor={miEquipo.stats.pts} pie={`${miEquipo.stats.eficacia}% de eficacia`} color="var(--accent)" />
                        <Kpi rotulo="GOLES" valor={`${miEquipo.stats.gf}:${miEquipo.stats.gc}`}
                             pie={`${miEquipo.stats.dif >= 0 ? '+' : ''}${miEquipo.stats.dif} de diferencia`} />
                        <Kpi rotulo="VALLA INVICTA" valor={miEquipo.stats.vallas} pie="partidos sin goles en contra" />
                      </div>
                    </div>

                    <div style={{ display: 'grid', gridTemplateColumns: 'repeat(auto-fit, minmax(min(100%, 300px), 1fr))', gap: '20px' }}>
                      <div className="bento-card">
                        <div className="stat-label" style={{ marginBottom: '14px' }}>RACHAS</div>
                        {miEquipo.rachas.actualTipo && (
                          <div style={{ marginBottom: '14px', paddingBottom: '14px', borderBottom: '1px solid var(--border)' }}>
                            <div className="stat-label" style={{ marginBottom: '4px' }}>AHORA MISMO</div>
                            <div style={{ fontSize: '1.3rem', fontWeight: 900,
                                          color: miEquipo.rachas.actualTipo === 'V' ? 'var(--ok)'
                                               : miEquipo.rachas.actualTipo === 'D' ? 'var(--peligro)' : 'var(--amarillo)' }}>
                              {miEquipo.rachas.actualCantidad}{' '}
                              {miEquipo.rachas.actualTipo === 'V' ? (miEquipo.rachas.actualCantidad === 1 ? 'victoria' : 'victorias')
                               : miEquipo.rachas.actualTipo === 'D' ? (miEquipo.rachas.actualCantidad === 1 ? 'derrota' : 'derrotas')
                               : (miEquipo.rachas.actualCantidad === 1 ? 'empate' : 'empates')} al hilo
                            </div>
                          </div>
                        )}
                        {[
                          ['Mejor racha ganando', miEquipo.rachas.mejorGanando, 'var(--ok)'],
                          ['Más partidos invicto', miEquipo.rachas.mejorInvicto, 'var(--ok)'],
                          ['Peor racha perdiendo', miEquipo.rachas.peorPerdiendo, 'var(--peligro)'],
                          ['Más partidos sin ganar', miEquipo.rachas.peorSinGanar, 'var(--peligro)'],
                        ].map(([t, v, c]) => (
                          <div key={t} style={{ display: 'flex', justifyContent: 'space-between', alignItems: 'baseline', padding: '7px 0' }}>
                            <span style={{ fontSize: '0.78rem', color: 'var(--text-dim)' }}>{t}</span>
                            <span style={{ fontWeight: 900, fontSize: '1.05rem', color: v > 0 ? c : 'var(--text-dim)' }}>{v}</span>
                          </div>
                        ))}
                      </div>

                      <div className="bento-card">
                        <div className="stat-label" style={{ marginBottom: '14px' }}>MEJOR Y PEOR PARTIDO</div>
                        {[['MEJOR', miEquipo.mejor, 'var(--ok)'], ['PEOR', miEquipo.peor, 'var(--peligro)']].map(([t, r, c]) => (
                          <div key={t} style={{ marginBottom: '14px' }}>
                            <div className="stat-label" style={{ color: c, marginBottom: '4px' }}>{t}</div>
                            {r ? (
                              <>
                                <div style={{ fontSize: '1.5rem', fontWeight: 900 }}>{r.gf} - {r.gc}</div>
                                <div style={{ fontSize: '0.75rem', color: 'var(--text-dim)' }}>
                                  {r.condicion === 'Local' ? 'vs' : '@'} {r.rival}
                                  {r.jornada ? ` · ${r.jornada}` : ''}{r.fecha ? ` · ${r.fecha}` : ''}
                                </div>
                              </>
                            ) : <div style={{ color: 'var(--text-dim)' }}>—</div>}
                          </div>
                        ))}
                      </div>

                      <div className="bento-card">
                        <div className="stat-label" style={{ marginBottom: '14px' }}>DE LOCAL Y DE VISITANTE</div>
                        {[['LOCAL', miEquipo.local], ['VISITANTE', miEquipo.visitante]].map(([t, e]) => (
                          <div key={t} style={{ marginBottom: '16px' }}>
                            <div style={{ display: 'flex', justifyContent: 'space-between', alignItems: 'baseline', marginBottom: '5px' }}>
                              <span style={{ fontWeight: 800, fontSize: '0.8rem' }}>{t}</span>
                              <span style={{ fontSize: '0.7rem', color: 'var(--text-dim)' }}>
                                {e.pj} PJ · {e.gf}:{e.gc} · {e.eficacia}%
                              </span>
                            </div>
                            <div style={{ display: 'flex', height: '9px', borderRadius: '5px', overflow: 'hidden', background: 'var(--bg)' }}>
                              {[['#86efac', e.pg], ['#fde047', e.pe], ['#fca5a5', e.pp]].map(([col, n], i) => (
                                n > 0 ? <div key={i} style={{ width: `${(n / Math.max(1, e.pj)) * 100}%`, background: col }} title={`${n}`} /> : null
                              ))}
                            </div>
                            <div style={{ fontSize: '0.68rem', color: 'var(--text-dim)', marginTop: '4px' }}>
                              {e.pg} ganados · {e.pe} empatados · {e.pp} perdidos
                            </div>
                          </div>
                        ))}
                        <div style={{ fontSize: '0.7rem', color: 'var(--text-dim)', borderTop: '1px solid var(--border)', paddingTop: '10px' }}>
                          Promedio: <strong style={{ color: 'var(--text)' }}>{miEquipo.stats.promGF}</strong> goles a favor
                          y <strong style={{ color: 'var(--text)' }}>{miEquipo.stats.promGC}</strong> en contra por partido.
                        </div>
                      </div>
                    </div>
                  </>
                )}
              </div>
            )}

          </div>
        </>
      ) : (
        moderna
          ? <div className="m-card"><div className="mb-vacio"><Icono nombre="trofeo" size={16} />Creá tu primer torneo para empezar.</div></div>
          : <div style={{ textAlign: 'center', padding: '50px', color: 'var(--text-dim)' }}>Creá tu primer torneo para empezar.</div>
      )}

      {/* --- MODALES --- */}
      {moderna && <TorneosModales v={vModales} />}
      {!moderna && (<>
      {mostrarModalRuedas && (
        <div className="modal-overlay" onClick={() => setMostrarModalRuedas(false)}>
          <div className="bento-card modal-content" style={{ maxWidth: '460px' }} onClick={e => e.stopPropagation()}>
            <div className="stat-label" style={{ color: 'var(--accent)', marginBottom: '6px' }}>CONFIGURACIÓN DE RUEDAS</div>
            <div style={{ fontSize: '0.75rem', color: 'var(--text-dim)', marginBottom: '20px' }}>
              {torneoActivo?.nombre?.toUpperCase()} · {jornadasOrdenadas.length} fecha(s) cargada(s) en el fixture
            </div>

            <div className="section-title">¿CUÁNTAS FECHAS TIENE LA PRIMERA RUEDA?</div>
            <input
              type="number"
              min="1"
              value={formRuedas.fechas_primera_rueda}
              onChange={e => setFormRuedas({ fechas_primera_rueda: e.target.value })}
              placeholder="Ej: 11"
              style={inputIndustrial}
            />

            <div style={{ fontSize: '0.72rem', color: 'var(--text-dim)', marginTop: '12px', lineHeight: 1.6, background: 'var(--panel)', padding: '12px', borderRadius: '6px', border: '1px solid var(--border)' }}>
              {(() => {
                const n = parseInt(formRuedas.fechas_primera_rueda, 10);
                if (!n || n < 1) return 'Dejalo vacío para desactivar las ruedas en este torneo.';
                const total = jornadasOrdenadas.length;
                return (
                  <>
                    <div><strong style={{ color: '#0ea5e9' }}>Primera Rueda:</strong> fechas 1 a {n}</div>
                    <div><strong style={{ color: '#a855f7' }}>Segunda Rueda:</strong> fecha {n + 1} en adelante{total > n ? ` (hasta la ${total})` : ''}</div>
                    {total > 0 && n >= total && (
                      <div style={{ color: '#fbbf24', marginTop: '6px' }}><Icono nombre="aviso" size="1.2em" relleno="propio" style={{ marginRight: 6 }} />El corte iguala o supera las fechas cargadas: la Segunda Rueda va a quedar vacía por ahora.</div>
                    )}
                  </>
                );
              })()}
            </div>

            <div style={{ fontSize: '0.68rem', color: 'var(--text-dim)', marginTop: '10px', lineHeight: 1.5 }}>
              La rueda se deduce del número escrito en la jornada ("Fecha 7" → 7). Si una jornada no tiene número, se usa su posición en el orden del fixture.
            </div>

            <div style={{ display: 'flex', gap: '10px', marginTop: '22px' }}>
              <button onClick={() => setMostrarModalRuedas(false)} className="btn-secondary" style={{ flex: 1, padding: '12px', fontWeight: 800 }}>CANCELAR</button>
              <button onClick={handleGuardarRuedas} className="btn-action" style={{ flex: 1, padding: '12px', fontWeight: 800 }}>GUARDAR</button>
            </div>
          </div>
        </div>
      )}

      {mostrarModalTorneo && (
        <div className="modal-overlay">
          <div className="bento-card modal-content" style={{ maxWidth: '400px' }}>
            <div className="stat-label" style={{ marginBottom: '20px' }}>NUEVO TORNEO</div>
            
            <div style={{ marginBottom: '15px' }}>
              <div className="section-title">NOMBRE</div>
              <input type="text" value={formTorneo.nombre} onChange={e => setFormTorneo({...formTorneo, nombre: e.target.value})} style={inputIndustrial} placeholder="Ej: Copa Argentina" />
            </div>
            
            <div style={{ marginBottom: '15px' }}>
              <div className="section-title">TIPO DE COMPETICIÓN</div>
              <select value={formTorneo.tipo} onChange={e => setFormTorneo({...formTorneo, tipo: e.target.value})} style={inputIndustrial}>
                <option value="Oficial">Oficial / Liga</option>
                <option value="Copa">Copa</option>
                <option value="Amistoso">Amistoso</option>
              </select>
            </div>

            <div style={{ marginBottom: '20px' }}>
              <div className="section-title">CATEGORÍA</div>
              <select value={formTorneo.categoria} onChange={e => setFormTorneo({...formTorneo, categoria: e.target.value})} style={inputIndustrial}>
                {categoriasUnicas.map(cat => (
                  <option key={cat} value={cat}>{cat}</option>
                ))}
              </select>
            </div>

            <div style={{ display: 'flex', gap: '10px' }}>
              <button onClick={() => setMostrarModalTorneo(false)} className="btn-secondary" style={{ flex: 1 }}>CANCELAR</button>
              <button onClick={handleGuardarTorneo} className="btn-action" style={{ flex: 1 }}>GUARDAR</button>
            </div>
          </div>
        </div>
      )}

      {mostrarModalFixture && (
        <div className="modal-overlay">
          <div className="bento-card modal-content" style={{ maxWidth: '500px', maxHeight: '90vh', overflowY: 'auto' }}>
            <div className="stat-label" style={{ marginBottom: '20px' }}>AGREGAR FECHA AL FIXTURE</div>
            
            <div style={{ marginBottom: '15px' }}>
              <div className="section-title">¿QUIÉNES JUEGAN?</div>
              <div style={{ display: 'flex', gap: '10px' }}>
                <button 
                  onClick={() => setFormFixture({...formFixture, tipo_partido: 'propio'})} 
                  style={{ flex: 1, padding: '10px', background: formFixture.tipo_partido === 'propio' ? 'rgba(0, 255, 136, 0.1)' : 'transparent', border: `1px solid ${formFixture.tipo_partido === 'propio' ? 'var(--accent)' : 'var(--border)'}`, color: formFixture.tipo_partido === 'propio' ? 'var(--accent)' : 'var(--text-dim)', fontWeight: 800, borderRadius: '4px', cursor: 'pointer' }}
                >
                  TU CLUB (1 CRUCE)
                </button>
                <button 
                  onClick={() => setFormFixture({...formFixture, tipo_partido: 'multiple'})} 
                  style={{ flex: 1, padding: '10px', background: formFixture.tipo_partido === 'multiple' ? 'var(--border)' : 'transparent', border: `1px solid ${formFixture.tipo_partido === 'multiple' ? 'var(--text)' : 'var(--border)'}`, color: formFixture.tipo_partido === 'multiple' ? 'var(--text)' : 'var(--text-dim)', fontWeight: 800, borderRadius: '4px', cursor: 'pointer' }}
                >
                  CARGA MÚLTIPLE (FECHA)
                </button>
              </div>
            </div>

            {formFixture.tipo_partido === 'propio' ? (
              <>
                <div style={{ marginBottom: '15px' }}>
                  <div className="section-title">RIVAL</div>
                  <select value={formFixture.rival_id} onChange={e => setFormFixture({...formFixture, rival_id: e.target.value})} style={inputIndustrial}>
                    <option value="">SELECCIONAR RIVAL...</option>
                    {rivales.map(r => <option key={r.id} value={r.id}>{r.nombre.toUpperCase()}</option>)}
                  </select>
                </div>
                <div style={{ marginBottom: '15px' }}><div className="section-title">JORNADA / FASE</div><input type="text" value={formFixture.jornada} onChange={e => setFormFixture({...formFixture, jornada: e.target.value})} style={inputIndustrial} placeholder="Ej: Fecha 1 o Semifinal" /></div>
                <div style={{ marginBottom: '15px' }}><div className="section-title">FECHA DEL PARTIDO</div><input type="date" value={formFixture.fecha_partido} onChange={e => setFormFixture({...formFixture, fecha_partido: e.target.value})} style={inputIndustrial} /></div>
                <div style={{ marginBottom: '20px' }}>
                  <div className="section-title">CONDICIÓN</div>
                  <select value={formFixture.condicion} onChange={e => setFormFixture({...formFixture, condicion: e.target.value})} style={inputIndustrial}>
                    <option value="Local">Local</option><option value="Visitante">Visitante</option><option value="Neutral">Neutral</option>
                  </select>
                </div>
              </>
            ) : (
              <>
                <div style={{ display: 'flex', gap: '10px', marginBottom: '15px' }}>
                  <div style={{ flex: 1 }}>
                    <div className="section-title">JORNADA (Para todos)</div>
                    <input type="text" value={formFixture.jornada} onChange={e => setFormFixture({...formFixture, jornada: e.target.value})} style={{...inputIndustrial, padding: '10px'}} placeholder="Ej: Fecha 1" />
                  </div>
                  <div style={{ flex: 1 }}>
                    <div className="section-title">DÍA (Opcional)</div>
                    <input type="date" value={formFixture.fecha_partido} onChange={e => setFormFixture({...formFixture, fecha_partido: e.target.value})} style={{...inputIndustrial, padding: '10px'}} />
                  </div>
                </div>

                <button
                  onClick={() => { setAvisosImport([]); setMostrarModalImportar(true); }}
                  className="btn-secondary"
                  style={{ width: '100%', padding: '10px', fontSize: '0.8rem', borderStyle: 'dashed', marginBottom: '12px' }}
                >
                  <Icono nombre="lista" size="1.2em" relleno="propio" style={{ marginRight: 6 }} />IMPORTAR FECHAS
                </button>

                {avisosImport.length > 0 && (
                  <div style={{ marginBottom: '12px', padding: '10px', borderRadius: '6px', background: 'rgba(245,158,11,0.08)', border: '1px solid rgba(245,158,11,0.45)' }}>
                    {avisosImport.map((a, i) => (
                      <div key={i} style={{ fontSize: '0.72rem', color: '#fbbf24', lineHeight: 1.5 }}>• {a}</div>
                    ))}
                  </div>
                )}

                <div className="section-title" style={{ marginBottom: '10px' }}>CRUCES DE LA FECHA</div>
                <div style={{ maxHeight: '35vh', overflowY: 'auto', paddingRight: '5px', marginBottom: '15px', display: 'flex', flexDirection: 'column', gap: '10px' }}>
                  {formFixture.partidos_multiples.map((p, index) => (
                    <div key={index} style={{ background: 'var(--panel)', padding: '12px', borderRadius: '6px', border: '1px solid var(--border)' }}>
                      <div style={{ display: 'flex', justifyContent: 'space-between', marginBottom: '10px', alignItems: 'center' }}>
                         <span style={{ fontSize: '0.7rem', color: 'var(--accent)', fontWeight: 800 }}>
                           PARTIDO #{index + 1}
                           {(p.local_id === ID_MI_CLUB || p.visitante_id === ID_MI_CLUB) && (
                             <span style={{ color: 'var(--accent)', fontWeight: 900 }}> · <Icono nombre="estrella" size="1.2em" relleno="propio" style={{ marginRight: 6 }} />TU PARTIDO ({p.local_id === ID_MI_CLUB ? 'LOCAL' : 'VISITANTE'})</span>
                           )}
                           {p.jornada && <span style={{ color: 'var(--text-dim)', fontWeight: 600 }}> · {p.jornada.toUpperCase()}</span>}
                           {p._crudo?.fecha && <span style={{ color: 'var(--text-dim)', fontWeight: 600 }}> · {p._crudo.fecha}</span>}
                         </span>
                         {formFixture.partidos_multiples.length > 1 && (
                           <button onClick={() => removerPartidoMultiple(index)} style={{ background: 'none', border: 'none', color: '#ef4444', cursor: 'pointer', fontSize: '0.7rem', fontWeight: 900 }}>ELIMINAR <Icono nombre="borrar" size="1.2em" relleno="propio" /></button>
                         )}
                      </div>
                      
                      <div style={{ display: 'flex', gap: '10px', marginBottom: '10px' }}>
                        <select value={p.local_id} onChange={e => actualizarPartidoMultiple(index, 'local_id', e.target.value)} style={{...inputIndustrial, padding: '8px', fontSize: '0.8rem', flex: 1, borderColor: (!p.local_id && p._crudo) ? '#ef4444' : 'var(--border)'}}>
                          <option value="">{p._crudo && !p.local_id ? `¿QUIÉN ES "${p._crudo.local.toUpperCase()}"?` : 'LOCAL...'}</option>
                          <option value={ID_MI_CLUB}>{miClubGlobal.toUpperCase()} (MI CLUB)</option>
                          {rivales.map(r => <option key={r.id} value={r.id}>{r.nombre.toUpperCase()}</option>)}
                        </select>
                        <select value={p.visitante_id} onChange={e => actualizarPartidoMultiple(index, 'visitante_id', e.target.value)} style={{...inputIndustrial, padding: '8px', fontSize: '0.8rem', flex: 1, borderColor: (!p.visitante_id && p._crudo) ? '#ef4444' : 'var(--border)'}}>
                          <option value="">{p._crudo && !p.visitante_id ? `¿QUIÉN ES "${p._crudo.visitante.toUpperCase()}"?` : 'VISITANTE...'}</option>
                          <option value={ID_MI_CLUB}>{miClubGlobal.toUpperCase()} (MI CLUB)</option>
                          {rivales.map(r => <option key={r.id} value={r.id}>{r.nombre.toUpperCase()}</option>)}
                        </select>
                      </div>

                      <div style={{ display: 'flex', gap: '10px', alignItems: 'center' }}>
                        <select value={p.estado} onChange={e => actualizarPartidoMultiple(index, 'estado', e.target.value)} style={{...inputIndustrial, padding: '8px', fontSize: '0.8rem', width: '110px'}}>
                          <option value="Pendiente">Pendiente</option>
                          <option value="Finalizado">Finalizado</option>
                        </select>
                        
                        {p.estado === 'Finalizado' ? (
                          <div style={{ display: 'flex', gap: '5px', flex: 1, alignItems: 'center', background: 'var(--bg)', borderRadius: '4px', border: '1px solid var(--border)', padding: '2px' }}>
                            <input type="number" value={p.goles_local} onChange={e => actualizarPartidoMultiple(index, 'goles_local', e.target.value)} placeholder="Goles L" style={{...inputIndustrial, padding: '6px', textAlign: 'center', border: 'none', marginBottom: '0'}} />
                            <span style={{color: 'var(--text)', fontWeight: 900}}>-</span>
                            <input type="number" value={p.goles_visitante} onChange={e => actualizarPartidoMultiple(index, 'goles_visitante', e.target.value)} placeholder="Goles V" style={{...inputIndustrial, padding: '6px', textAlign: 'center', border: 'none', marginBottom: '0'}} />
                          </div>
                        ) : (
                          <span style={{ fontSize: '0.7rem', color: 'var(--text-dim)', flex: 1, textAlign: 'center' }}>Sin resultado (0-0)</span>
                        )}
                      </div>
                    </div>
                  ))}
                </div>
                
                <button onClick={agregarPartidoMultiple} className="btn-secondary" style={{ width: '100%', padding: '10px', fontSize: '0.8rem', borderStyle: 'dashed' }}>
                  + SUMAR OTRO CRUCE
                </button>
              </>
            )}

            <div style={{ display: 'flex', gap: '10px', marginTop: '20px' }}>
              <button onClick={() => setMostrarModalFixture(false)} className="btn-secondary" style={{ flex: 1 }}>CANCELAR</button>
              <button onClick={handleGuardarFixture} className="btn-action" style={{ flex: 1 }}>{formFixture.tipo_partido === 'multiple' ? 'GUARDAR FECHA COMPLETA' : 'AGREGAR FECHA'}</button>
            </div>
          </div>
        </div>
      )}

      {/* MODAL: pegado del fixture copiado a mano desde la web de la liga */}
      {mostrarModalImportar && (
        <div className="modal-overlay" style={{ zIndex: 100000 }}>
          <div className="modal-content" style={{ maxWidth: '600px', padding: '25px', borderRadius: '8px' }}>
            <div className="section-title" style={{ color: 'var(--accent)', fontSize: '1rem', marginBottom: '8px' }}>
              IMPORTAR FECHAS
            </div>
            <p style={{ fontSize: '0.75rem', color: 'var(--text-dim)', lineHeight: 1.6, marginTop: 0, marginBottom: '12px' }}>
              Copiá la jornada desde la web de la liga y pegala acá tal cual, sin acomodar nada.
              Podés pegar varias jornadas de una: cada cruce se guarda con su propia fecha.
            </p>

            <textarea
              value={textoPegado}
              onChange={e => setTextoPegado(e.target.value)}
              rows={12}
              placeholder={"Jornada 22\nViernes, 21 de agosto\nVilla Heredia\n20:00\nExcursionistas\n..."}
              style={{ ...inputIndustrial, fontFamily: 'monospace', fontSize: '0.78rem', resize: 'vertical', lineHeight: 1.5 }}
            />

            <div style={{ display: 'flex', gap: '10px', marginTop: '18px' }}>
              <button onClick={() => { setMostrarModalImportar(false); setTextoPegado(''); }} className="btn-secondary" style={{ flex: 1 }}>CANCELAR</button>
              <button onClick={importarFechasPegadas} className="btn-action" style={{ flex: 1 }}>PROCESAR</button>
            </div>
          </div>
        </div>
      )}

      {/* MODAL: sincronizar el fixture con el archivo de la liga */}
      {mostrarSync && (
        <div className="modal-overlay" style={{ zIndex: 100000 }}>
          <div className="modal-content" style={{ maxWidth: '640px', maxHeight: '90vh', overflowY: 'auto', padding: '25px', borderRadius: '8px' }}>
            <div className="section-title" style={{ color: 'var(--accent)', fontSize: '1rem', marginBottom: '8px' }}>
              SINCRONIZAR CON ARCHIVO
            </div>
            <p style={{ fontSize: '0.75rem', color: 'var(--text-dim)', lineHeight: 1.6, marginTop: 0, marginBottom: '12px' }}>
              Traé los partidos que la app ya bajó de la liga (o elegí un JSON). Se compara con el fixture de <b style={{ color: 'var(--text)' }}>{torneoActivo?.nombre}</b> y
              antes de cambiar nada te muestra qué va a hacer. Correrlo de nuevo no duplica partidos.
              Lo que cargaron ustedes manda: un partido finalizado no vuelve atrás y los partidos con toma de datos no cambian de resultado.
            </p>

            {ligaCompetencias.length > 0 && (
              <div style={{ display: 'flex', gap: '8px', marginBottom: '8px', flexWrap: 'wrap' }}>
                <select value={ligaElegida} onChange={(e) => setLigaElegida(e.target.value)} style={{ flex: '1 1 200px', padding: '10px', fontSize: '0.8rem' }}>
                  <option value="">Elegí la competencia de la liga…</option>
                  {ligaCompetencias.map((c) => <option key={c.id} value={c.id}>{c.nombre}{c.anio ? ` · ${c.anio}` : ''}</option>)}
                </select>
                <button onClick={traerDeLiga} disabled={!ligaElegida || trayendoLiga} className="btn-action" style={{ flex: '0 0 auto', fontSize: '0.75rem', padding: '10px 14px' }}>
                  {trayendoLiga ? 'TRAYENDO…' : 'TRAER DE LA LIGA'}
                </button>
              </div>
            )}
            <label className="btn-secondary" style={{ display: 'block', textAlign: 'center', padding: '12px', borderStyle: 'dashed', cursor: 'pointer', fontSize: '0.8rem', fontWeight: 800 }}>
              <Icono nombre="subir" size="1.2em" style={{ marginRight: 6 }} />
              {syncArchivo ? `${syncArchivo.nombre} · ${syncArchivo.cruces.length} partidos (cambiar archivo)` : 'ELEGIR ARCHIVO .JSON'}
              <input type="file" accept=".json,application/json" onChange={leerArchivoSync} style={{ display: 'none' }} />
            </label>

            {syncArchivo?.avisos?.length > 0 && (
              <div style={{ marginTop: '12px', padding: '10px', borderRadius: '6px', background: 'rgba(245,158,11,0.08)', border: '1px solid rgba(245,158,11,0.45)' }}>
                {syncArchivo.avisos.slice(0, 8).map((a, i) => <div key={i} style={{ fontSize: '0.72rem', color: '#fbbf24', lineHeight: 1.5 }}>• {a}</div>)}
                {syncArchivo.avisos.length > 8 && <div style={{ fontSize: '0.72rem', color: '#fbbf24' }}>• y {syncArchivo.avisos.length - 8} más.</div>}
              </div>
            )}

            {syncSinResolverOriginal.length > 0 && (
              <div style={{ marginTop: '14px' }}>
                <div className="section-title" style={{ marginBottom: '8px' }}>¿QUIÉN ES QUIÉN? (SE RECUERDA PARA LA PRÓXIMA)</div>
                {syncSinResolverOriginal.map((nombre) => (
                  <div key={nombre} style={{ display: 'flex', gap: '10px', alignItems: 'center', marginBottom: '6px' }}>
                    <span style={{ flex: 1, fontSize: '0.8rem', fontWeight: 800, color: syncResueltos[nombre] ? 'var(--text)' : '#ef4444' }}>{nombre}</span>
                    <select value={syncResueltos[nombre] || ''} onChange={(e) => setSyncResueltos((r) => ({ ...r, [nombre]: e.target.value }))}
                      style={{ ...inputIndustrial, padding: '8px', fontSize: '0.8rem', flex: 1.4, marginBottom: 0 }}>
                      <option value="">ELEGIR…</option>
                      <option value={ID_MI_CLUB}>{miClubGlobal.toUpperCase()} (MI CLUB)</option>
                      {rivales.map((r) => <option key={r.id} value={r.id}>{r.nombre.toUpperCase()}</option>)}
                    </select>
                  </div>
                ))}
              </div>
            )}

            {syncPlan && (
              <>
                <div style={{ display: 'grid', gridTemplateColumns: 'repeat(auto-fit, minmax(110px, 1fr))', gap: '8px', marginTop: '16px' }}>
                  {[
                    ['RESULTADOS', syncPlan.actualizar.filter((a) => a.resultado).length, 'var(--accent)'],
                    ['FECHAS / HORAS', syncPlan.actualizar.filter((a) => !a.resultado).length, '#3b82f6'],
                    ['NUEVOS', syncPlan.nuevos.length, '#a855f7'],
                    ['PARA REVISAR', syncPlan.revisar.length, '#f59e0b'],
                    ['SIN CAMBIOS', syncPlan.iguales, 'var(--text-dim)'],
                  ].map(([l, n, c]) => (
                    <div key={l} style={{ background: 'var(--bg)', border: '1px solid var(--border)', borderRadius: '6px', padding: '10px', textAlign: 'center' }}>
                      <div style={{ fontSize: '1.4rem', fontWeight: 900, color: c }}>{n}</div>
                      <div style={{ fontSize: '0.6rem', color: 'var(--text-dim)', fontWeight: 800, letterSpacing: '0.08em' }}>{l}</div>
                    </div>
                  ))}
                </div>

                {syncPlan.sinResolver.length > 0 && (
                  <div style={{ marginTop: '10px', fontSize: '0.72rem', color: '#ef4444' }}>
                    Los partidos de equipos sin elegir arriba no se tocan.
                  </div>
                )}

                <p style={{ fontSize: '0.72rem', color: 'var(--text-dim)', margin: '14px 0 0', lineHeight: 1.5 }}>
                  Elegí qué traer. Destildá un grupo entero (por ejemplo, horarios) o un partido suelto que en la liga esté mal cargado. Los grupos que apagues quedan apagados para la próxima.
                </p>
                {[
                  ['resultado', 'Resultados nuevos', 'var(--accent)'],
                  ['fecha', 'Fechas', '#3b82f6'],
                  ['hora', 'Horarios', '#06b6d4'],
                  ['nuevo', 'Partidos nuevos', '#a855f7'],
                  ['corregir', 'Corregir resultado distinto', '#f59e0b'],
                ].map(([grupo, titulo, color]) => (
                  <GrupoSync key={grupo} titulo={titulo} color={color}
                    items={syncItems.filter((i) => i.grupo === grupo)}
                    apagado={syncGruposOff.has(grupo)} elegidos={syncElegidos}
                    onGrupo={() => alternarGrupoSync(grupo)} onItem={alternarItemSync} />
                ))}
                <ListaSync titulo="Para revisar (no se cambia solo)" items={syncPlan.revisar.filter((r) => !(r.id && r.cambios)).map((r) => `${r.desc} · ${r.motivo}`)} />
                {syncPlan.avisos.length > 0 && <ListaSync titulo="Avisos" items={syncPlan.avisos} />}
              </>
            )}

            <div style={{ display: 'flex', gap: '10px', marginTop: '20px' }}>
              <button onClick={() => setMostrarSync(false)} className="btn-secondary" style={{ flex: 1 }} disabled={sincronizando}>CANCELAR</button>
              <button onClick={aplicarSync} className="btn-action" style={{ flex: 1, opacity: syncPlan && syncElegidos.size && !sincronizando ? 1 : 0.5 }} disabled={!syncPlan || !syncElegidos.size || sincronizando}>
                {sincronizando ? 'APLICANDO…' : `APLICAR ${syncElegidos.size} CAMBIO${syncElegidos.size === 1 ? '' : 'S'}`}
              </button>
            </div>
          </div>
        </div>
      )}
      </>)}

      <ModalPlaca
        abierto={placaAbierta === 'tabla'}
        onCerrar={() => setPlacaAbierta(null)}
        nombreArchivo={`tabla-${datosPlacaTabla.info.torneo || 'torneo'}`}
      >
        {(formato) => <PlacaTabla datos={datosPlacaTabla} formato={formato} />}
      </ModalPlaca>

      <ModalPlaca
        abierto={placaAbierta === 'campana' && !!datosPlacaCampana}
        onCerrar={() => setPlacaAbierta(null)}
        nombreArchivo={`campana-${datosPlacaCampana?.info.torneo || 'torneo'}`}
      >
        {(formato) => <PlacaCampana datos={datosPlacaCampana} formato={formato} />}
      </ModalPlaca>

      <style>{`
        .modal-overlay { position: fixed; top: 0; left: 0; right: 0; bottom: 0; background: rgba(0,0,0,0.85); z-index: 99999; display: flex; justify-content: center; align-items: center; backdrop-filter: blur(5px); padding: 20px; }
        .modal-content { width: 100%; border: 1px solid var(--accent); background: var(--panel); }
        .section-title { color: var(--text-dim); font-size: 0.8rem; font-weight: 800; margin-bottom: 5px; }
        .tab-btn { border: none; background: transparent; cursor: pointer; transition: all 0.2s; font-family: inherit; }
        .tab-btn:hover { opacity: 0.85; }
      `}</style>
    </div>
  );
}

const selectStyle = { 
  padding: '10px 15px', 
  fontSize: '1rem', 
  background: 'var(--panel)', 
  color: 'var(--accent)', 
  border: '1px solid var(--accent)', 
  borderRadius: '6px', 
  outline: 'none',
  fontWeight: 800,
  cursor: 'pointer',
  minWidth: '220px'
};

const inputIndustrial = { width: '100%', padding: '12px', background: 'var(--bg)', border: '1px solid var(--border)', color: 'var(--text)', borderRadius: '4px', outline: 'none' };

/* Estadísticas avanzadas en el celular. La tabla de la PC pide 700px y en
   el teléfono había que deslizarla de costado; son cuatro datos por equipo,
   así que entran en dos líneas: equipo y efectividad arriba, ataque, defensa
   y dominio abajo. */
function PoderOfensivoMovil({ equipos, miClub }) {
  const rotulo = { fontSize: '0.56rem', fontWeight: 800, color: 'var(--text-dim)', letterSpacing: '0.3px', marginBottom: '3px' };
  const valor = { fontFamily: 'JetBrains Mono, monospace', fontWeight: 800, fontSize: '0.9rem' };
  return (
    <div style={{ display: 'flex', flexDirection: 'column' }}>
      {equipos.map((eq, i) => {
        const esMio = eq.nombre === miClub;
        const dominio = Math.max(eq.dominioRaw, 0);
        return (
          <div key={eq.nombre} style={{ padding: '11px 0', borderTop: i ? '1px solid var(--border)' : 'none' }}>
            <div style={{ display: 'flex', alignItems: 'baseline', gap: '8px', marginBottom: '8px' }}>
              <span style={{ ...valor, fontSize: '0.72rem', color: 'var(--text-dim)', width: '18px', flexShrink: 0 }}>{i + 1}</span>
              <span style={{ flex: 1, minWidth: 0, fontWeight: 900, fontSize: '0.85rem', color: esMio ? 'var(--accent)' : 'var(--text)', overflow: 'hidden', textOverflow: 'ellipsis', whiteSpace: 'nowrap' }}>
                {eq.nombre.toUpperCase()}
              </span>
              <span style={{ ...valor, fontSize: '1rem', color: eq.pctPuntos > 60 ? '#00ff88' : 'var(--text)' }}>{eq.pctPuntos}%</span>
            </div>
            <div style={{ display: 'grid', gridTemplateColumns: '1fr 1fr 1.6fr', gap: '10px', paddingLeft: '26px' }}>
              <div><div style={rotulo}>ATAQUE GF/PJ</div><div style={{ ...valor, color: '#0ea5e9' }}>{eq.gfPromedio}</div></div>
              <div><div style={rotulo}>DEFENSA GC/PJ</div><div style={{ ...valor, color: '#ef4444' }}>{eq.gcPromedio}</div></div>
              <div>
                <div style={rotulo}>DOMINIO</div>
                <div style={{ display: 'flex', alignItems: 'center', gap: '8px' }}>
                  <div style={{ flex: 1, height: '6px', background: 'var(--border)', borderRadius: '3px', overflow: 'hidden' }}>
                    <div style={{ height: '100%', width: `${Math.min(dominio, 100)}%`, background: 'linear-gradient(90deg, #3b82f6, #a855f7)' }} />
                  </div>
                  <span style={{ ...valor, fontSize: '0.8rem' }}>{dominio.toFixed(0)}</span>
                </div>
              </div>
            </div>
          </div>
        );
      })}
    </div>
  );
}

export default Torneos;

/* Una lista plegable del resumen de la sincronización. */
/* Un grupo de la sincronización: casilla para el grupo entero y una por
   partido. */
function GrupoSync({ titulo, color, items, apagado, elegidos, onGrupo, onItem }) {
  if (!items?.length) return null;
  const n = items.filter((i) => elegidos.has(i.clave)).length;
  const casilla = { width: '18px', height: '18px', accentColor: color, flexShrink: 0, cursor: 'pointer' };
  return (
    <details style={{ marginTop: '10px', background: 'var(--bg)', border: `1px solid ${apagado ? 'var(--border)' : color}`, borderRadius: '6px', padding: '8px 12px', opacity: apagado ? 0.6 : 1 }}>
      <summary style={{ cursor: 'pointer', display: 'flex', alignItems: 'center', gap: '10px', listStyle: 'none' }}>
        <input type="checkbox" checked={!apagado && n > 0} ref={(el) => { if (el) el.indeterminate = !apagado && n > 0 && n < items.length; }}
          onChange={onGrupo} onClick={(e) => e.stopPropagation()} style={casilla} />
        <span style={{ flex: 1, fontSize: '0.78rem', fontWeight: 800, color: 'var(--text)' }}>{titulo}</span>
        <span style={{ fontSize: '0.72rem', fontWeight: 900, color: apagado ? 'var(--text-dim)' : color }}>{apagado ? `0 / ${items.length}` : `${n} / ${items.length}`}</span>
      </summary>
      <div style={{ maxHeight: '240px', overflowY: 'auto', marginTop: '6px' }}>
        {items.slice(0, 400).map((it, i) => (
          <label key={it.clave} style={{ display: 'flex', gap: '10px', alignItems: 'flex-start', fontSize: '0.72rem', color: 'var(--text-dim)', lineHeight: 1.5, borderTop: i ? '1px solid var(--border)' : 'none', padding: '6px 0', cursor: 'pointer' }}>
            <input type="checkbox" checked={elegidos.has(it.clave)} onChange={() => onItem(it)} style={{ ...casilla, marginTop: '1px' }} />
            <span><span style={{ color: 'var(--text)' }}>{it.desc}</span>{it.detalle ? ` · ${it.detalle}` : ''}</span>
          </label>
        ))}
      </div>
    </details>
  );
}

function ListaSync({ titulo, items, abierta = false }) {
  if (!items?.length) return null;
  return (
    <details open={abierta} style={{ marginTop: '10px', background: 'var(--bg)', border: '1px solid var(--border)', borderRadius: '6px', padding: '8px 12px' }}>
      <summary style={{ cursor: 'pointer', fontSize: '0.75rem', fontWeight: 800, color: 'var(--text)' }}>{titulo} ({items.length})</summary>
      <div style={{ maxHeight: '180px', overflowY: 'auto', marginTop: '6px' }}>
        {items.slice(0, 300).map((t, i) => (
          <div key={i} style={{ fontSize: '0.7rem', color: 'var(--text-dim)', lineHeight: 1.6, borderTop: i ? '1px solid var(--border)' : 'none', padding: '3px 0' }}>{t}</div>
        ))}
      </div>
    </details>
  );
}
