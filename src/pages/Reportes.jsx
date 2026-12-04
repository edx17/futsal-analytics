import React, { useEffect, useMemo, useState } from 'react';
import { useConfigClub, segunClub } from '../club/useConfigClub';
import { createPortal } from 'react-dom';
import { supabase } from '../supabase';
import { useAuth } from '../context/AuthContext';
import { useDatosPlantel } from '../utils/useDatosPlantel';
import { fetchPaginado } from '../utils/supaPaginado';
import { procesarPlantel } from '../analytics/plantel';
import { reporteJugador, AUDIENCIAS } from '../analytics/reporteJugador';
import { reporteCategoria } from '../analytics/reporteCategoria';
import { reporteClub, reporteTorneo, reporteComparativo } from '../analytics/reportesClubTorneo';
import { ordenarJornadas, ruedaDePartido, tieneRuedasConfiguradas } from '../utils/ruedas';
import { esMiEquipo, categoriaLiga } from '../analytics/liga';
import DocumentoReporte from '../reportes/Documento';
import Presentacion from '../reportes/Presentacion';
import EditorDevolucion from '../reportes/EditorDevolucion';
import { leerDevolucionYStaff, leerFisicoYCondicion } from '../reportes/devolucion';
import '../reportes/reportes.css';
import { useNavigate } from 'react-router-dom';
import { Icono } from '../iconos';
import { useVistaEnPrueba } from '../ui/vista';
import AnalisisModerno, { Lista } from '../ui/pantallas/AnalisisModerno';

/* REPORTES DE CIERRE DE AÑO
 *
 * Cada reporte sale de una función pura (src/analytics/reporte*.js) como
 * secciones de bloques, y se ve de tres maneras: el documento (dashboard),
 * el PDF (se imprime el documento) y la presentación a pantalla completa.
 * Todos son para todos: se elige para quién es y cambia el tono y el detalle.
 *
 * Jugador, categoría, club, torneo y comparativo (jugador contra jugador).
 */

const TIPOS_REPORTE = [
  { id: 'jugador', nombre: 'Jugador', listo: true },
  { id: 'categoria', nombre: 'Categoría', listo: true },
  { id: 'club', nombre: 'Club', listo: true },
  { id: 'torneo', nombre: 'Torneo', listo: true },
  { id: 'comparativo', nombre: 'Jugador vs jugador', listo: true },
];

const anioDe = (f) => String(f || '').slice(0, 4);
const hoyISO = () => new Date().toISOString().slice(0, 10);

/* Presentismo, wellness y lesiones del club (lo que no trae useDatosPlantel). */
function useDatosCompromiso(clubId) {
  const [datos, setDatos] = useState({ asistencias: [], wellness: [], lesiones: [] });
  useEffect(() => {
    if (!clubId) return undefined;
    let vivo = true;
    const traer = (tabla, campoClub = 'club_id') => fetchPaginado(() => supabase.from(tabla).select('*').eq(campoClub, clubId).order('id')).catch(() => []);
    Promise.all([traer('asistencias'), traer('wellness'), traer('lesiones')])
      .then(([asistencias, wellness, lesiones]) => { if (vivo) setDatos({ asistencias, wellness, lesiones }); });
    return () => { vivo = false; };
  }, [clubId]);
  return datos;
}

/* La liga de cada categoría (Otras competencias): la competencia de su
   división y categoría en esa temporada, con todos sus partidos. La división
   es la Primera donde aparece el club. { categoría → liga | null }. */
function useLigas(categorias, anio, miClub) {
  const [porClave, setPorClave] = useState({});
  const faltan = categorias.filter((c) => !(`${anio}|${c}` in porClave));
  const pedido = faltan.join('|');
  useEffect(() => {
    if (!pedido || !miClub) return undefined;
    let vivo = true;
    const lista = pedido.split('|');
    (async () => {
      const { data: comps } = await supabase.from('liga_competencias').select('*').eq('anio', Number(anio));
      const primeras = (comps || []).filter((c) => c.categoria === '1ra');
      let division = null;
      if (primeras.length) {
        const { data: j } = await supabase.from('liga_partidos').select('competencia_id, local, visitante')
          .in('competencia_id', primeras.map((c) => c.id)).lte('jornada', 2);
        const hit = (j || []).find((p) => esMiEquipo(p.local, miClub) || esMiEquipo(p.visitante, miClub));
        division = hit ? primeras.find((c) => c.id === hit.competencia_id)?.division : null;
      }
      const res = {};
      for (const categoria of lista) {
        const cat = categoriaLiga(categoria);
        const comp = division && cat ? (comps || []).find((c) => c.division === division && c.categoria === cat) : null;
        res[`${anio}|${categoria}`] = comp
          ? { partidos: await fetchPaginado(() => supabase.from('liga_partidos').select('*').eq('competencia_id', comp.id).order('id_externo')), miClub, nombre: `Primera ${division} · ${cat}` }
          : null;
      }
      return res;
    })()
      .catch(() => Object.fromEntries(lista.map((c) => [`${anio}|${c}`, null])))
      .then((r) => { if (vivo) setPorClave((m) => ({ ...m, ...r })); });
    return () => { vivo = false; };
  }, [pedido, anio, miClub]);
  return useMemo(() => Object.fromEntries(categorias.map((c) => [c, porClave[`${anio}|${c}`] ?? null])), [categorias, anio, porClave]);
}

export default function Reportes() {
  const { perfil } = useAuth() || {};
  const clubId = localStorage.getItem('club_id') || perfil?.club_id;
  const misCategorias = useMemo(() => perfil?.categorias_asignadas || [], [perfil?.categorias_asignadas]);
  const { raw, loading, avance } = useDatosPlantel(clubId);
  const compromiso = useDatosCompromiso(clubId);

  const [tipo, setTipo] = useState('jugador');
  const [temporada, setTemporada] = useState('');
  const [categoria, setCategoria] = useState('');
  const [jugadorId, setJugadorId] = useState('');
  const [jugadorB, setJugadorB] = useState('');
  const [torneoId, setTorneoId] = useState('');
  const [audiencia, setAudiencia] = useState('ct');
  const [presentando, setPresentando] = useState(false);
  /* Rediseño en prueba (sólo superusuario): "Jugador vs jugador" sale de
     Reportes y se hace desde Comparar, que es la pantalla para eso. */
  const enPrueba = useVistaEnPrueba();
  const navigate = useNavigate();

  const temporadas = useMemo(
    () => [...new Set(raw.partidos.map((p) => anioDe(p.fecha)).filter((a) => /^\d{4}$/.test(a)))].sort().reverse(),
    [raw.partidos]
  );
  const anio = temporada || temporadas[0] || String(new Date().getFullYear());

  const partidosAnio = useMemo(() => raw.partidos.filter((p) => anioDe(p.fecha) === anio), [raw.partidos, anio]);
  const configClub = useConfigClub();   // orden y lista del configurador del club
  const categorias = useMemo(() => {
    const cs = [...new Set(partidosAnio.map((p) => p.categoria).filter(Boolean))].sort();
    return segunClub(misCategorias.length ? cs.filter((c) => misCategorias.includes(c)) : cs, configClub, { soloLasDeDatos: true });
  }, [partidosAnio, misCategorias, configClub]);
  const cat = categoria && categorias.includes(categoria) ? categoria : categorias[0] || '';

  const partidosScope = useMemo(() => partidosAnio.filter((p) => p.categoria === cat), [partidosAnio, cat]);

  /* Los números de la temporada: los mismos que Resumen Plantel. */
  const procesar = useMemo(() => (partidosCat, categoriaP, torneo = null) => {
    if (!categoriaP || !partidosCat.length) return [];
    const r = procesarPlantel({
      raw, partidosScopeCat: partidosCat, filtroTorneo: torneo ? torneo.id : 'Todos', filtroCategoria: categoriaP, misCategorias,
      hayRuedas: false, filtroRueda: 'Todas', torneoElegido: torneo, jornadasOrdenadas: [],
    });
    return [...r.jugadoresProc, ...r.arquerosProc];
  }, [raw, misCategorias]);
  const filas = useMemo(() => procesar(partidosScope, cat), [procesar, partidosScope, cat]);
  const elegibles = useMemo(
    () => filas.filter((f) => f.jugados > 0).sort((a, b) => String(a.apellido || '').localeCompare(String(b.apellido || ''))),
    [filas]
  );
  const idElegido = elegibles.some((f) => String(f.id) === String(jugadorId)) ? jugadorId : String(elegibles[0]?.id ?? '');
  const idB = elegibles.some((f) => String(f.id) === String(jugadorB) && String(f.id) !== idElegido) ? jugadorB
    : String(elegibles.find((f) => String(f.id) !== idElegido)?.id ?? '');

  /* Los torneos del club con partidos en la temporada. */
  const torneos = useMemo(() => {
    const conPartidos = new Set(partidosAnio.map((p) => p.torneo_id).filter(Boolean));
    return raw.torneos.filter((t) => conPartidos.has(t.id) && (!misCategorias.length || !t.categoria || misCategorias.includes(t.categoria)))
      .sort((a, b) => String(a.nombre || '').localeCompare(String(b.nombre || '')));
  }, [raw.torneos, partidosAnio, misCategorias]);
  const torneo = torneos.find((t) => t.id === torneoId) || torneos[0] || null;

  const miClub = localStorage.getItem('mi_club') || perfil?.clubes?.nombre || '';
  const catsLiga = useMemo(() => (tipo === 'categoria' ? [cat].filter(Boolean) : tipo === 'club' ? categorias : []), [tipo, cat, categorias]);
  const ligas = useLigas(catsLiga, anio, miClub);
  const liga = ligas[cat] ?? null;
  const club = useMemo(() => ({
    nombre: perfil?.clubes?.nombre || localStorage.getItem('mi_club') || '',
    escudo: perfil?.clubes?.escudo_url || localStorage.getItem('escudo_url') || null,
  }), [perfil]);
  const hasta = anio === hoyISO().slice(0, 4) ? hoyISO() : `${anio}-12-31`;

  /* Lo del jugador que no sale de los partidos: devolución por área, staff,
     Fisiología y condición. Se relee al guardar en el editor. */
  const puedeEscribir = ['ct', 'admin', 'manager', 'superuser'].includes(perfil?.rol);
  const [aMano, setAMano] = useState(false);
  const [versionExtras, setVersionExtras] = useState(0);
  const claveExtras = tipo === 'jugador' && idElegido ? `${idElegido}|${anio}|${cat}` : '';
  const [extras, setExtras] = useState({ clave: '', devolucion: {}, staff: [], sinMigracion: false, fisico: [], condicion: null });
  useEffect(() => {
    if (!claveExtras || !clubId) return undefined;
    let vivo = true;
    Promise.all([
      leerDevolucionYStaff({ clubId, jugadorId: idElegido, temporada: anio, categoria: cat }).catch(() => ({ devolucion: {}, staff: [], sinMigracion: false })),
      leerFisicoYCondicion({ clubId, jugadorId: idElegido, temporada: anio }).catch(() => ({ fisico: [], condicion: null })),
    ]).then(([a, b]) => { if (vivo) setExtras({ clave: claveExtras, ...a, ...b }); });
    return () => { vivo = false; };
  }, [claveExtras, clubId, idElegido, anio, cat, versionExtras]);
  const extrasJugador = extras.clave === claveExtras ? extras : null;

  const reporte = useMemo(() => {
    const evDe = (ps) => { const ids = new Set(ps.map((p) => p.id)); return raw.eventos.filter((e) => ids.has(e.id_partido)); };
    if (tipo === 'club') {
      return reporteClub({
        temporada: anio, club, audiencia, hasta,
        categorias: categorias.map((c) => {
          const ps = partidosAnio.filter((p) => p.categoria === c);
          return { categoria: c, partidos: ps, filas: procesar(ps, c), liga: ligas[c] ?? null };
        }),
        asistencias: compromiso.asistencias.filter((a) => anioDe(a.fecha) === anio),
        lesiones: compromiso.lesiones.filter((l) => anioDe(l.fecha_lesion) === anio),
      });
    }
    if (tipo === 'torneo') {
      if (!torneo) return null;
      const ps = partidosAnio.filter((p) => p.torneo_id === torneo.id);
      const catT = torneo.categoria || ps[0]?.categoria || '';
      const jornadas = ordenarJornadas(ps.map((p) => p.jornada));
      return reporteTorneo({
        torneo, temporada: anio, club, audiencia, hasta, partidos: ps, eventos: evDe(ps),
        filas: procesar(partidosAnio.filter((p) => p.categoria === catT), catT, torneo),
        rueda: (p) => (p && tieneRuedasConfiguradas(torneo) ? ruedaDePartido(p, torneo, jornadas) : null),
      });
    }
    if (tipo === 'comparativo') {
      const a = filas.find((f) => String(f.id) === idElegido);
      const b = filas.find((f) => String(f.id) === idB);
      return a && b ? reporteComparativo({ a, b, temporada: anio, club, audiencia }) : null;
    }
    if (tipo === 'categoria') {
      if (!cat || !partidosScope.length) return null;
      const ids = new Set(partidosScope.map((p) => p.id));
      return reporteCategoria({
        categoria: cat, temporada: anio, club, audiencia, hasta, liga,
        partidos: partidosScope, eventos: raw.eventos.filter((e) => ids.has(e.id_partido)), filas,
        asistencias: compromiso.asistencias.filter((a) => anioDe(a.fecha) === anio),
        lesiones: compromiso.lesiones.filter((l) => anioDe(l.fecha_lesion) === anio),
      });
    }
    if (tipo !== 'jugador' || !idElegido) return null;
    const jugador = raw.jugadores.find((j) => String(j.id) === idElegido);
    const fila = filas.find((f) => String(f.id) === idElegido);
    if (!jugador || !fila) return null;
    const ids = new Set(partidosScope.map((p) => p.id));
    const delAnio = (x, campo = 'fecha') => anioDe(x[campo]) === anio;
    return reporteJugador({
      jugador, fila, companeros: filas,
      partidos: partidosScope, eventos: raw.eventos.filter((e) => ids.has(e.id_partido)),
      asistencias: compromiso.asistencias.filter((a) => delAnio(a)),
      wellness: compromiso.wellness.filter((w) => delAnio(w)),
      lesiones: compromiso.lesiones.filter((l) => delAnio(l, 'fecha_lesion')),
      sanciones: raw.sanciones.filter((s) => delAnio(s, 'fecha_sancion')),
      temporada: anio,
      club, audiencia, hasta,
      ficha: { condicion: extrasJugador?.condicion },
      fisico: extrasJugador?.fisico || [],
      devolucion: extrasJugador?.devolucion || {},
      staff: extrasJugador?.staff || [],
      aMano,
    });
  }, [tipo, idElegido, idB, raw, filas, partidosScope, partidosAnio, categorias, procesar, ligas, torneo, compromiso, anio, audiencia, club, hasta, liga, cat, extrasJugador, aMano]);

  return (
    <div className={enPrueba ? 'rp rpm rpm-leg rpm-reportes' : 'rp'}>
      {enPrueba && (
        <div className="rp-no-imprimir rpm">
          <AnalisisModerno titulo="Reportes" sub="Cierre de año: un documento listo para mostrar, descargar en PDF o presentar en pantalla completa."
            acciones={reporte && <>
              <button type="button" className="m-btn m-btn-s" onClick={() => window.print()}><Icono nombre="descargar" size={16} />Descargar PDF</button>
              <button type="button" className="m-btn m-btn-p" onClick={() => setPresentando(true)}><Icono nombre="reproducir" size={16} />Presentar</button>
            </>}
            filtros={<>
              <div className="rpm-filtro rpm-filtro-ancho">
                <span className="m-rotulo">Reporte de</span>
                <div className="m-seg">
                  {TIPOS_REPORTE.filter((t) => t.id !== 'comparativo').map((t) => (
                    <button key={t.id} type="button" aria-pressed={tipo === t.id} onClick={() => setTipo(t.id)}>{t.nombre}</button>
                  ))}
                </div>
              </div>
              <Lista rotulo="Temporada" valor={anio} onCambiar={setTemporada} opciones={(temporadas.length ? temporadas : [anio]).map((a) => [a, a])} />
              {['jugador', 'categoria'].includes(tipo) && <Lista rotulo="Categoría" valor={cat} onCambiar={(v) => { setCategoria(v); setJugadorId(''); setJugadorB(''); }} opciones={categorias.map((c) => [c, c])} />}
              {tipo === 'torneo' && <Lista rotulo="Torneo" valor={torneo?.id || ''} onCambiar={setTorneoId} opciones={torneos.map((t) => [t.id, `${t.nombre}${t.categoria ? ` · ${t.categoria}` : ''}`])} />}
              {tipo === 'jugador' && <Lista rotulo="Jugador" valor={idElegido} onCambiar={setJugadorId} opciones={elegibles.map((f) => [String(f.id), `${[f.apellido, f.nombre].filter(Boolean).join(', ')}${f.dorsal != null ? ` · ${f.dorsal}` : ''}`])} />}
              <Lista rotulo="Para" valor={audiencia} onCambiar={setAudiencia} opciones={AUDIENCIAS.map((a) => [a.id, a.nombre])} />
            </>}
            nota={<>"Para" cambia el tono y el detalle: no es lo mismo para el cuerpo técnico que para el jugador o los padres. Para comparar dos jugadores usá <button type="button" className="rpm-link" onClick={() => navigate('/comparar')}>Comparar</button>.</>} />
        </div>
      )}
      <div className="rp-doc">
        <div className="rp-no-imprimir" style={{ display: 'flex', flexDirection: 'column', gap: 12 }}>
          {!enPrueba && <>
          <div>
            <div className="rp-rotulo">CIERRE DE AÑO</div>
            <h1 style={{ margin: '4px 0 0', fontSize: '1.4rem', fontWeight: 900 }}>Reportes</h1>
          </div>
          <div className="rp-tipos">
            {TIPOS_REPORTE.map((t) => (
              <button key={t.id} type="button" className={`rp-tipo${tipo === t.id ? ' activo' : ''}`} disabled={!t.listo}
                onClick={() => setTipo(t.id)} title={t.listo ? '' : 'Próximamente'}>
                {t.nombre.toUpperCase()}{!t.listo && ' · PRONTO'}
              </button>
            ))}
          </div>
          <div className="rp-herramientas">
            <label className="rp-campo">Temporada
              <select value={anio} onChange={(e) => setTemporada(e.target.value)}>
                {(temporadas.length ? temporadas : [anio]).map((a) => <option key={a}>{a}</option>)}
              </select>
            </label>
            {['jugador', 'categoria', 'comparativo'].includes(tipo) && <label className="rp-campo">Categoría
              <select value={cat} onChange={(e) => { setCategoria(e.target.value); setJugadorId(''); setJugadorB(''); }}>
                {categorias.map((c) => <option key={c}>{c}</option>)}
              </select>
            </label>}
            {tipo === 'torneo' && <label className="rp-campo" style={{ flexBasis: 220 }}>Torneo
              <select value={torneo?.id || ''} onChange={(e) => setTorneoId(e.target.value)}>
                {torneos.map((t) => <option key={t.id} value={t.id}>{t.nombre}{t.categoria ? ` · ${t.categoria}` : ''}</option>)}
              </select>
            </label>}
            {['jugador', 'comparativo'].includes(tipo) && <label className="rp-campo" style={{ flexBasis: 220 }}>{tipo === 'comparativo' ? 'Jugador A' : 'Jugador'}
              <select value={idElegido} onChange={(e) => setJugadorId(e.target.value)}>
                {elegibles.map((f) => <option key={f.id} value={String(f.id)}>{[f.apellido, f.nombre].filter(Boolean).join(', ')}{f.dorsal != null ? ` · ${f.dorsal}` : ''}</option>)}
              </select>
            </label>}
            {tipo === 'comparativo' && <label className="rp-campo" style={{ flexBasis: 220 }}>Jugador B
              <select value={idB} onChange={(e) => setJugadorB(e.target.value)}>
                {elegibles.filter((f) => String(f.id) !== idElegido).map((f) => <option key={f.id} value={String(f.id)}>{[f.apellido, f.nombre].filter(Boolean).join(', ')}{f.dorsal != null ? ` · ${f.dorsal}` : ''}</option>)}
              </select>
            </label>}
            <label className="rp-campo">Para
              <select value={audiencia} onChange={(e) => setAudiencia(e.target.value)}>
                {AUDIENCIAS.map((a) => <option key={a.id} value={a.id}>{a.nombre}</option>)}
              </select>
            </label>
          </div>
          </>}
          {tipo === 'jugador' && puedeEscribir && extrasJugador && (
            <EditorDevolucion key={claveExtras} clubId={clubId} jugadorId={idElegido} temporada={anio} categoria={cat}
              jugadorNombre={(() => { const j = raw.jugadores.find((x) => String(x.id) === idElegido); return [j?.nombre, j?.apellido].filter(Boolean).join(' '); })()}
              datos={extrasJugador} autorNombre={perfil?.nombre_completo || ''} aMano={aMano} setAMano={setAMano}
              alGuardar={() => setVersionExtras((v) => v + 1)} />
          )}
          {reporte && !enPrueba && (
            <div style={{ display: 'flex', gap: 8, flexWrap: 'wrap' }}>
              <button type="button" className="rp-boton rp-boton-primario" onClick={() => setPresentando(true)}>▶ PRESENTAR</button>
              <button type="button" className="rp-boton" onClick={() => window.print()}>DESCARGAR PDF</button>
            </div>
          )}
        </div>

        {loading && <p style={{ color: 'var(--text-dim)' }}>Cargando la temporada… {avance.total ? `${Math.round((avance.traidas / avance.total) * 100)}%` : ''}</p>}
        {!loading && !categorias.length && <p style={{ color: 'var(--text-dim)' }}>No hay partidos en {anio}.</p>}
        {!loading && tipo === 'torneo' && !torneos.length && <p style={{ color: 'var(--text-dim)' }}>No hay torneos con partidos en {anio}.</p>}
        {!loading && ['jugador', 'comparativo'].includes(tipo) && cat && !elegibles.length && <p style={{ color: 'var(--text-dim)' }}>Nadie jugó con datos cargados en {cat} en {anio}.</p>}

        {reporte && <DocumentoReporte reporte={reporte} />}
      </div>
      {/* El PDF se imprime desde una copia colgada del <body>: la app vive en un
          contenedor de alto fijo con overflow oculto, y desde ahí el navegador
          sólo imprimía la primera hoja. */}
      {reporte && createPortal(<div className="rp rp-impresion"><DocumentoReporte reporte={reporte} paraImprimir /></div>, document.body)}
      {presentando && reporte && <Presentacion reporte={reporte} onCerrar={() => setPresentando(false)} />}
    </div>
  );
}

