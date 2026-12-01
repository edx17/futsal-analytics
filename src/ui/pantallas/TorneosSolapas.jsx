import React from 'react';
import { ResponsiveContainer, LineChart, Line, XAxis, YAxis, CartesianGrid, Tooltip, Legend } from 'recharts';
import { Icono } from '../../iconos';
import { EscudoClub } from '../ShellModerno';

/* MIS TORNEOS · interfaz moderna (parte 2: solapas)
 *
 * Llave de copa, Fixture, Reporte, Comparar y Mi equipo. Sólo la vista: el
 * estado, los cálculos y lo que se guarda siguen en pages/Torneos.jsx.
 * Resultados V / E / D: verde, gris y rojo fijos, no cambian con el club.
 */

const CLASE_RES = { V: 'oc-g', E: 'oc-e', D: 'oc-p' };
const ESTILO_TOOLTIP = { backgroundColor: 'var(--s1)', border: '1px solid var(--line)', borderRadius: 12, color: 'var(--tx)' };
const sinParentesis = (n) => String(n || '').replace(/\s*\(.*\)\s*/g, ' ').trim();
const seleccionarAlEntrar = (e) => { const el = e.currentTarget; setTimeout(() => el.select(), 0); };
const salirConEnter = (e) => { if (e.key === 'Enter') e.currentTarget.blur(); };

function Vacio({ children }) {
  return <div className="m-card"><div className="mb-vacio"><Icono nombre="info" size={16} />{children}</div></div>;
}

function Equipo({ nombre, escudo, mio, chico = true }) {
  return (
    <span className="tn-eq">
      <EscudoClub url={escudo} nombre={sinParentesis(nombre)} chico={chico} neutro={!mio} />
      <span className={mio ? 'tn-eq-nombre mio' : 'tn-eq-nombre'}>{nombre || '—'}</span>
    </span>
  );
}

/* Dos casilleros de goles que se guardan al salir (como en el diseño viejo). */
function Goles({ partido, golDe, escribirGol, guardarGoles, rotulos }) {
  const caja = (campo, rotulo) => (
    <label className="tn-gol">
      {rotulos && <span>{rotulo}</span>}
      <input type="number" min="0" inputMode="numeric" className="m-input" aria-label={rotulo} value={golDe(partido, campo)}
        onChange={(e) => escribirGol(partido, campo, e.target.value)} onBlur={() => guardarGoles(partido.id)}
        onKeyDown={salirConEnter} onFocus={seleccionarAlEntrar} />
    </label>
  );
  return (
    <span className="tn-goles">
      {caja('goles_propios', rotulos?.[0] || 'Goles local')}
      <b>–</b>
      {caja('goles_rival', rotulos?.[1] || 'Goles visitante')}
    </span>
  );
}

/* ── LLAVE (copa) ─────────────────────────────────────────────────────── */
export function LlaveModerna({ v }) {
  const { rondasLlave, miClubGlobal, actualizarPenales, golDe, escribirGol, guardarGoles } = v;
  if (rondasLlave.length === 0) return <Vacio>No hay cruces cargados. Agregá fechas desde el Fixture usando la jornada como ronda (Octavos, Cuartos, Semi, Final).</Vacio>;
  return rondasLlave.map(({ ronda, cruces }) => (
    <section key={ronda} className="m-card tn-seccion">
      <span className="mb-rotulo"><Icono nombre="trofeo" size={15} />{ronda}</span>
      <div className="tn-llave">
        {cruces.map((c) => {
          const gp = Number(c.goles_propios) || 0; const gr = Number(c.goles_rival) || 0;
          const fin = c.estado === 'Finalizado';
          const tienePen = c.penales_propios != null && c.penales_rival != null;
          let ganaL = false; let ganaV = false;
          if (fin) {
            if (gp > gr) ganaL = true; else if (gr > gp) ganaV = true;
            else if (tienePen) { ganaL = Number(c.penales_propios) > Number(c.penales_rival); ganaV = Number(c.penales_rival) > Number(c.penales_propios); }
          }
          const fila = (nombre, escudo, goles, gana) => (
            <div className={gana ? 'tn-cruce-fila gana' : 'tn-cruce-fila'}>
              <Equipo nombre={nombre} escudo={escudo} mio={nombre === miClubGlobal} />
              {gana && <Icono nombre="listo" size={15} />}
              <span className="tn-cruce-gol">{fin ? goles : '–'}</span>
            </div>
          );
          return (
            <div key={c.id} className="tn-cruce">
              {fila(c.nombre_propio, c.escudo_propio, gp, ganaL)}
              {fila(c.rival, c.escudo_rival, gr, ganaV)}
              {fin && gp === gr && (
                <div className="tn-penales">
                  <span className="m-rotulo">Definición por penales</span>
                  <span className="tn-goles">
                    <input type="number" min="0" className="m-input" aria-label="Penales local" key={`pp-${c.id}-${c.penales_propios ?? ''}`} defaultValue={c.penales_propios ?? ''} onBlur={(e) => actualizarPenales(c.id, e.target.value, c.penales_rival ?? '')} />
                    <b>–</b>
                    <input type="number" min="0" className="m-input" aria-label="Penales visitante" key={`pr-${c.id}-${c.penales_rival ?? ''}`} defaultValue={c.penales_rival ?? ''} onBlur={(e) => actualizarPenales(c.id, c.penales_propios ?? '', e.target.value)} />
                  </span>
                </div>
              )}
              {!fin && <div className="tn-cruce-carga"><Goles partido={c} golDe={golDe} escribirGol={escribirGol} guardarGoles={guardarGoles} /></div>}
            </div>
          );
        })}
      </div>
    </section>
  ));
}

/* ── FIXTURE ──────────────────────────────────────────────────────────── */
function resultadoDe(f) {
  const a = Number(f.goles_propios) || 0; const b = Number(f.goles_rival) || 0;
  return a > b ? 'V' : a < b ? 'D' : 'E';
}

function PartidoFixture({ f, v }) {
  const {
    miClubGlobal, hayRuedas, ruedaDe, abrirEdicionVideo, partidoEditando, setPartidoEditando, abrirReprogramar, videoEditando, setVideoEditando,
    videoUrlTemp, setVideoUrlTemp, guardarVideoFixture, guardandoVideo, formReprogramar, setFormReprogramar, guardarReprogramar, guardandoReprogramar,
    irATrackear, actualizarResultado, eliminarPartido, golDe, escribirGol, guardarGoles, guardadoGoles, navigate,
  } = v;
  const completo = f.estado === 'Finalizado' || f.estado === 'Jugado';
  const mio = (!f.nombre_propio || f.nombre_propio === miClubGlobal) || f.rival === miClubGlobal;
  const rueda = hayRuedas ? ruedaDe(f) : null;
  const res = completo && mio ? resultadoDe(f) : null;
  const local = mio ? (f.nombre_propio || miClubGlobal) : f.nombre_propio;
  const rival = f.rivales?.nombre || f.rival || 'Rival desconocido';

  return (
    <div className={`tn-partido${mio ? ' mio' : ''}${completo ? ' fin' : ''}`}>
      <div className="tn-partido-cuerpo">
        <div className="tn-partido-meta">
          {mio ? <span className="mb-pastilla">{f.condicion || 'Local'}</span> : <span className="mb-pastilla tn-ajeno">Otro cruce</span>}
          {rueda && <span className="mb-pastilla">{rueda === 1 ? '1.ª rueda' : '2.ª rueda'}</span>}
          <span className="tn-dato"><Icono nombre="calendario" size={13} />{f.fecha || 'A definir'}{f.horario ? ` · ${String(f.horario).slice(0, 5)}` : ''}</span>
          {f.esTrackeado ? <span className="mb-pastilla ok">Con toma de datos</span> : !completo && <span className="mb-pastilla">Pendiente</span>}
        </div>
        <div className="tn-partido-equipos">
          <Equipo nombre={local} escudo={f.escudo_propio} mio={mio} />
          <span className="tn-partido-res">
            {completo && f.esTrackeado && <span className="tn-marcador">{f.goles_propios}<b>–</b>{f.goles_rival}</span>}
            {completo && !f.esTrackeado && <Goles partido={f} golDe={golDe} escribirGol={escribirGol} guardarGoles={guardarGoles} rotulos={mio ? ['Mi equipo', 'Rival'] : ['Local', 'Visitante']} />}
            {!completo && <span className="tn-vs">vs</span>}
            {res && <span className={`tn-res tn-res-chico ${CLASE_RES[res]}`} title={{ V: 'Ganó', E: 'Empató', D: 'Perdió' }[res]}>{res}</span>}
            {guardadoGoles[f.id] === 'guardando' && <Icono nombre="cargando" size={14} girar />}
            {guardadoGoles[f.id] === 'ok' && <span className="ok"><Icono nombre="listo" size={14} /></span>}
          </span>
          <Equipo nombre={rival} escudo={f.escudo_rival} />
        </div>
      </div>

      <div className="tn-partido-acciones">
        {mio && !completo && <button type="button" className="m-btn m-btn-p tn-btn-chico" onClick={() => irATrackear(f)}><Icono nombre={f.esTrackeado ? 'reproducir' : 'rayo'} size={14} />{f.esTrackeado ? 'Continuar' : 'Trackear'}</button>}
        {!completo && <button type="button" className="m-btn m-btn-s tn-btn-chico" onClick={() => actualizarResultado(f.id, 0, 0, 'Finalizado')}>Cargar resultado</button>}
        {mio && completo && <button type="button" className="m-btn m-btn-s tn-btn-chico" onClick={() => irATrackear(f)}><Icono nombre="editar" size={14} />Editar</button>}
        {mio && completo && <button type="button" className="m-btn m-btn-s tn-btn-chico" onClick={() => navigate(`/resumen/${f.id}`)}><Icono nombre="grafico" size={14} />Reporte</button>}
        <span className="tn-iconos">
          <button type="button" className={f.video_url ? 'tn-ico activo' : 'tn-ico'} onClick={() => abrirEdicionVideo(f)} title={f.video_url ? 'Video vinculado: tocá para editarlo' : 'Vincular video de YouTube'} aria-label="Video"><Icono nombre="video" size={16} /></button>
          <button type="button" className={partidoEditando === f.id ? 'tn-ico activo' : 'tn-ico'} onClick={() => (partidoEditando === f.id ? setPartidoEditando(null) : abrirReprogramar(f))} title="Cambiar fecha, horario, jornada o condición" aria-label="Reprogramar"><Icono nombre="calendario" size={16} /></button>
          {completo && !f.esTrackeado && <button type="button" className="tn-ico" onClick={() => actualizarResultado(f.id, 0, 0, 'Pendiente')} title="Volver a pendiente" aria-label="Deshacer resultado"><Icono nombre="deshacer" size={16} /></button>}
          {!completo && <button type="button" className="tn-ico peligro" onClick={() => eliminarPartido(f.id)} title="Eliminar partido duplicado" aria-label="Eliminar"><Icono nombre="borrar" size={16} /></button>}
        </span>
      </div>

      {videoEditando === f.id && (
        <div className="tn-editor">
          <label className="np-campo tn-editor-ancho"><span className="m-rotulo">Link de YouTube</span>
            <input type="text" className="m-input" autoFocus value={videoUrlTemp} onChange={(e) => setVideoUrlTemp(e.target.value)} placeholder="https://www.youtube.com/watch?v=…"
              onKeyDown={(e) => { if (e.key === 'Enter') guardarVideoFixture(f.id); if (e.key === 'Escape') setVideoEditando(null); }} />
          </label>
          <button type="button" className="m-btn m-btn-p" onClick={() => guardarVideoFixture(f.id)} disabled={guardandoVideo}>{guardandoVideo ? 'Guardando…' : 'Guardar'}</button>
          <button type="button" className="m-btn m-btn-s" onClick={() => setVideoEditando(null)}>Cancelar</button>
          {!mio && <p className="ct-ayuda tn-editor-ancho">Cruce entre terceros: no hay eventos, así que los cortes se marcan a mano con la botonera en Videoanálisis.</p>}
        </div>
      )}

      {partidoEditando === f.id && (
        <div className="tn-editor">
          <label className="np-campo"><span className="m-rotulo">Nueva fecha</span><input type="date" className="m-input" autoFocus value={formReprogramar.fecha} onChange={(e) => setFormReprogramar((x) => ({ ...x, fecha: e.target.value }))} /></label>
          <label className="np-campo"><span className="m-rotulo">Horario</span><input type="time" className="m-input" value={formReprogramar.horario} onChange={(e) => setFormReprogramar((x) => ({ ...x, horario: e.target.value }))} /></label>
          <label className="np-campo"><span className="m-rotulo">Jornada</span><input type="text" className="m-input" placeholder="Ej: Fecha 7" value={formReprogramar.jornada} onChange={(e) => setFormReprogramar((x) => ({ ...x, jornada: e.target.value }))} /></label>
          {/* La condición es del partido propio: entre terceros no nos toca local ni visitante. */}
          {mio && (
            <label className="np-campo"><span className="m-rotulo">Condición</span>
              <select className="m-input" value={formReprogramar.condicion} onChange={(e) => setFormReprogramar((x) => ({ ...x, condicion: e.target.value }))}>
                <option value="Local">Local</option><option value="Visitante">Visitante</option><option value="Neutral">Neutral</option>
              </select>
            </label>
          )}
          <button type="button" className="m-btn m-btn-p" onClick={() => guardarReprogramar(f.id)} disabled={guardandoReprogramar}>{guardandoReprogramar ? 'Guardando…' : 'Guardar'}</button>
          <button type="button" className="m-btn m-btn-s" onClick={() => setPartidoEditando(null)}>Cancelar</button>
          <p className="ct-ayuda tn-editor-ancho">Se conservan los eventos, el resultado y el video. Dejá la fecha vacía si la liga todavía no la confirmó.</p>
        </div>
      )}
    </div>
  );
}

export function FixtureModerno({ v }) {
  const { soloMiEquipo, setSoloMiEquipo, cantidadMisPartidos, filtroJornada, setFiltroJornada, jornadasUnicas, filtroEquipo, setFiltroEquipo, equiposUnicos, fixtureFiltrado } = v;
  /* El fixture ya viene ordenado por jornada: se agrupa sin reordenar. */
  const grupos = [];
  fixtureFiltrado.forEach((f) => {
    const j = f.jornada || 'Sin jornada';
    if (!grupos.length || grupos[grupos.length - 1].j !== j) grupos.push({ j, partidos: [] });
    grupos[grupos.length - 1].partidos.push(f);
  });
  return (
    <>
      <div className="m-card tn-fx-filtros">
        <button type="button" className={soloMiEquipo ? 'm-btn m-btn-p' : 'm-btn m-btn-s'} aria-pressed={soloMiEquipo} onClick={() => setSoloMiEquipo((x) => !x)} title="Mostrar sólo los partidos de mi equipo">
          <Icono nombre="estrella" size={15} />Sólo mi equipo <span className="tn-cuenta">{cantidadMisPartidos}</span>
        </button>
        <label className="np-campo"><span className="m-rotulo">Fecha</span>
          <select className="m-input" value={filtroJornada} onChange={(e) => setFiltroJornada(e.target.value)}>
            <option value="">Todas las fechas</option>
            {jornadasUnicas.map((j) => <option key={j} value={j}>{j}</option>)}
          </select>
        </label>
        <label className="np-campo"><span className="m-rotulo">Equipo</span>
          <select className="m-input" value={filtroEquipo} onChange={(e) => setFiltroEquipo(e.target.value)}>
            <option value="">Todos los equipos</option>
            {equiposUnicos.map((eq) => <option key={eq} value={eq}>{eq}</option>)}
          </select>
        </label>
      </div>
      {grupos.length === 0 ? <Vacio>No hay partidos con esos filtros.</Vacio> : grupos.map((g) => (
        <section key={g.j} className="m-card tn-seccion">
          <div className="mb-cab"><span className="mb-rotulo"><Icono nombre="calendario" size={15} />{g.j}</span><span className="mb-mut">{g.partidos.length} {g.partidos.length === 1 ? 'partido' : 'partidos'}</span></div>
          <div className="tn-partidos">{g.partidos.map((f) => <PartidoFixture key={f.id} f={f} v={v} />)}</div>
        </section>
      ))}
    </>
  );
}

/* ── REPORTE ──────────────────────────────────────────────────────────── */
function Cifra({ valor, rotulo, clase }) {
  return <div className="tn-cifra"><span className={`m-numero ${clase || ''}`}>{valor}</span><small>{rotulo}</small></div>;
}

export function ReporteModerno({ v }) {
  const { reporteLiga, proximoRival: pr, proyeccion, navigate, equiposUnicos, compEq1, setCompEq1, compEq2, setCompEq2, compMetrica, setCompMetrica, chartDataComparativa, miClubGlobal } = v;
  if (!reporteLiga) return <Vacio>No hay datos suficientes para armar el reporte. Cargá partidos finalizados.</Vacio>;
  const destacados = [
    ['Más goleador', reporteLiga.masGoleador?.nombre, `${reporteLiga.masGoleador?.gf ?? 0} goles a favor`, 'pelota'],
    ['Mejor defensa', reporteLiga.mejorDefensa?.nombre, `${reporteLiga.mejorDefensa?.gc ?? 0} goles en contra`, 'escudo'],
    ['Mejor local', reporteLiga.mejorLocal?.nombre, `${reporteLiga.mejorLocal?.ptsL ?? 0} puntos en casa`, 'inicio'],
    ['Mejor visitante', reporteLiga.mejorVisita?.nombre, `${reporteLiga.mejorVisita?.ptsV ?? 0} puntos afuera`, 'avion'],
  ];
  return (
    <>
      {(pr || proyeccion.pendientes > 0 || proyeccion.pj > 0) && (
        <div className="tn-dos">
          {pr && (
            <section className="m-card tn-seccion">
              <div className="mb-cab"><span className="mb-rotulo"><Icono nombre="rivales" size={15} />Próximo rival</span>
                {pr.dias != null && <span className="mb-pastilla aviso">{pr.dias <= 0 ? 'Hoy' : `En ${pr.dias} día${pr.dias > 1 ? 's' : ''}`}</span>}</div>
              <div className="tn-prox">
                <EscudoClub url={pr.escudo} nombre={pr.rivalNombre} neutro />
                <div><div className="tn-prox-nombre">{pr.rivalNombre}</div>
                  <div className="mb-mut">{pr.jornada ? `${pr.jornada} · ` : ''}{pr.fecha || 'Fecha a definir'} · {pr.condicion === 'Visitante' ? 'De visitante' : 'De local'}</div></div>
              </div>
              {pr.fila && pr.fila.pj > 0 ? (
                <>
                  <div className="tn-cifras">
                    <Cifra valor={pr.posRival ? `${pr.posRival}º` : '–'} rotulo="Posición" />
                    <Cifra valor={pr.fila.pts} rotulo={`Pts · ${pr.fila.pj} PJ`} />
                    <Cifra valor={`${pr.fila.gf}:${pr.fila.gc}`} rotulo="GF:GC" />
                    <Cifra valor={pr.condicion === 'Visitante' ? pr.fila.ptsL : pr.fila.ptsV} rotulo={pr.condicion === 'Visitante' ? 'Pts de local' : 'Pts de visitante'} />
                  </div>
                  <div className="tn-forma-linea"><span className="m-rotulo">Forma</span>
                    <span className="oc-forma">{(pr.fila.rachaGeneral || []).slice(-5).map((r, i) => <span key={i} className={CLASE_RES[r] || 'oc-e'}>{r}</span>)}</span>
                    {!(pr.fila.rachaGeneral || []).length && <span className="mb-mut">Sin datos</span>}
                  </div>
                </>
              ) : <span className="mb-mut">Todavía no hay datos de este rival en la tabla. Cargá sus partidos para verlo.</span>}
              <button type="button" className="m-btn m-btn-s" onClick={() => navigate('/scouting-rivales')}><Icono nombre="rivales" size={15} />Ver scouting del rival</button>
            </section>
          )}
          {(proyeccion.pj > 0 || proyeccion.pendientes > 0) && (
            <section className="m-card tn-seccion">
              <span className="mb-rotulo"><Icono nombre="evolucion" size={15} />Proyección de puntos</span>
              <div className="tn-cifras tn-cifras-3">
                <Cifra valor={proyeccion.ptsTotales} rotulo={`Pts (${proyeccion.pj} PJ)`} />
                <Cifra valor={proyeccion.ppp} rotulo="Pts por partido" />
                <Cifra valor={proyeccion.pendientes} rotulo="Fechas restantes" />
              </div>
              {proyeccion.pendientes > 0 ? (
                <>
                  <div className="tn-proy"><span>Proyección final (a este ritmo)</span><b>{proyeccion.proyFinal} pts</b></div>
                  <div className="tn-proy tn-proy-suave"><span>Techo si ganás todo</span><b>{proyeccion.maxPosible} pts</b></div>
                </>
              ) : <span className="mb-mut">No quedan fechas pendientes cargadas.</span>}
              {proyeccion.posicion && (
                <p className="tn-nota">Vas <b>{proyeccion.posicion}º</b> de {proyeccion.totalEquipos}.{' '}
                  {proyeccion.brechaLider > 0 ? <>A <b>{proyeccion.brechaLider} pts</b> del líder ({proyeccion.lider?.nombre}).</> : <b className="ok">¡Estás puntero!</b>}</p>
              )}
            </section>
          )}
        </div>
      )}

      <div className="tn-destacados">
        {destacados.map(([t, nombre, pie, ico]) => (
          <div key={t} className="m-card tn-destacado"><span className="mb-rotulo"><Icono nombre={ico} size={15} />{t}</span><b>{nombre || '—'}</b><small>{pie}</small></div>
        ))}
      </div>

      <div className="tn-dos">
        {reporteLiga.mayorGoleada.dif > 0 && (
          <section className="m-card tn-seccion"><span className="mb-rotulo"><Icono nombre="rayo" size={15} />Mayor goleada</span>
            <b className="tn-goleada">{reporteLiga.mayorGoleada.text}</b><span className="mb-mut">Diferencia de {reporteLiga.mayorGoleada.dif} goles</span></section>
        )}
        <section className="m-card tn-seccion"><span className="mb-rotulo"><Icono nombre="grafico" size={15} />Tendencia de goles</span>
          <div className="tn-cifras tn-cifras-3">
            <Cifra valor={reporteLiga.promedioGolLiga} rotulo="Goles por partido" />
            <Cifra valor={`${reporteLiga.pctOver3}%`} rotulo="Partidos con +3" />
            <Cifra valor={`${reporteLiga.pctOver5}%`} rotulo="Partidos con +5" />
          </div>
        </section>
      </div>

      <section className="m-card oc-card">
        <span className="mb-rotulo"><Icono nombre="lista" size={15} />Estadísticas avanzadas y poder ofensivo</span>
        <div className="tn-poder">
          <div className="tn-poder-fila tn-poder-cab"><span>#</span><span>Equipo</span><span title="Puntos obtenidos sobre puntos posibles">Efectividad</span><span>GF/PJ</span><span>GC/PJ</span><span>Índice de dominio</span></div>
          {reporteLiga.powerRanking.map((eq, i) => {
            const dom = Math.max(eq.dominioRaw, 0);
            return (
              <div key={eq.nombre} className={eq.nombre === miClubGlobal ? 'tn-poder-fila mio' : 'tn-poder-fila'}>
                <span className="oc-pos">{i + 1}</span>
                <span className="tn-poder-eq">{eq.nombre}</span>
                <span className={eq.pctPuntos > 60 ? 'tn-poder-num ok' : 'tn-poder-num'}><small>Efect.</small>{eq.pctPuntos}%</span>
                <span className="tn-poder-num"><small>GF/PJ</small>{eq.gfPromedio}</span>
                <span className="tn-poder-num"><small>GC/PJ</small>{eq.gcPromedio}</span>
                <span className="tn-poder-dom"><span className="mb-barra"><span className="tn-dom" style={{ flexGrow: Math.min(dom, 100) }} /><span className="vacio" style={{ flexGrow: 100 - Math.min(dom, 100) }} /></span><b>{dom.toFixed(0)}</b></span>
              </div>
            );
          })}
        </div>
      </section>

      <section className="m-card tn-seccion">
        <div className="mb-cab"><span className="mb-rotulo"><Icono nombre="evolucion" size={15} />Evolución comparativa</span></div>
        <div className="tn-comp-filtros">
          <select className="m-input" aria-label="Primer equipo" value={compEq1} onChange={(e) => setCompEq1(e.target.value)}>{equiposUnicos.map((eq) => <option key={eq} value={eq}>{eq}</option>)}</select>
          <span className="tn-vs">vs</span>
          <select className="m-input" aria-label="Segundo equipo" value={compEq2} onChange={(e) => setCompEq2(e.target.value)}>{equiposUnicos.map((eq) => <option key={eq} value={eq}>{eq}</option>)}</select>
          <select className="m-input" aria-label="Métrica" value={compMetrica} onChange={(e) => setCompMetrica(e.target.value)}>
            <option value="pts">Puntos acumulados</option><option value="dif">Diferencia de gol acumulada</option>
            <option value="gf">Goles a favor acumulados</option><option value="gc">Goles en contra acumulados</option>
          </select>
        </div>
        {chartDataComparativa.length > 0 ? (
          <ResponsiveContainer width="100%" height={280}>
            <LineChart data={chartDataComparativa} margin={{ top: 10, right: 10, left: -20, bottom: 0 }}>
              <CartesianGrid strokeDasharray="3 3" stroke="var(--line)" vertical={false} />
              <XAxis dataKey="name" stroke="var(--mut)" tick={{ fill: 'var(--mut)', fontSize: 11 }} />
              <YAxis stroke="var(--mut)" tick={{ fill: 'var(--mut)', fontSize: 11 }} />
              <Tooltip contentStyle={ESTILO_TOOLTIP} />
              <Legend wrapperStyle={{ fontSize: 12 }} iconType="circle" />
              <Line type="monotone" dataKey={compEq1} name={compEq1} stroke="var(--pt)" strokeWidth={3} dot={{ r: 3 }} activeDot={{ r: 6 }} />
              <Line type="monotone" dataKey={compEq2} name={compEq2} stroke="var(--mut)" strokeWidth={3} strokeDasharray="6 4" dot={{ r: 3 }} activeDot={{ r: 6 }} />
            </LineChart>
          </ResponsiveContainer>
        ) : <div className="mb-vacio"><Icono nombre="info" size={16} />No hay datos suficientes para comparar a estos equipos.</div>}
      </section>
    </>
  );
}

/* ── COMPARAR ─────────────────────────────────────────────────────────── */
export function CompararModerno({ v }) {
  const { modoComparar, setModoComparar, rivalComparar, setRivalComparar, equiposDelTorneo, hayRuedas, comparacion, filas } = v;
  return (
    <>
      <div className="m-card tn-comp-cab">
        <div className="m-seg" role="group" aria-label="Qué comparar">
          {[['ruedas', '1.ª vs 2.ª rueda'], ['equipos', 'Mi equipo vs otro']].map(([id, t]) => <button key={id} type="button" aria-pressed={modoComparar === id} onClick={() => setModoComparar(id)}>{t}</button>)}
        </div>
        {modoComparar === 'equipos' && (
          <select className="m-input" aria-label="Equipo a comparar" value={rivalComparar} onChange={(e) => setRivalComparar(e.target.value)}>
            {equiposDelTorneo.map((eq) => <option key={eq} value={eq}>{eq}</option>)}
          </select>
        )}
      </div>
      {modoComparar === 'ruedas' && !hayRuedas ? <Vacio>Este torneo no tiene ruedas configuradas. Definí cuántas fechas tiene la primera rueda (arriba, en Rueda · configurar) y vas a poder compararlas.</Vacio>
        : !comparacion ? <Vacio>Todavía no hay partidos cargados para comparar.</Vacio> : (
          <>
            <section className="m-card tn-seccion">
              <div className="tn-cara">
                <span />
                {[comparacion.a, comparacion.b].map((l, i) => (
                  <span key={i} className={`tn-cara-lado l${i}`}><b>{l.rotulo}</b><small>{l.puesto ? `${l.puesto}º en la tabla` : 'sin partidos'}</small></span>
                ))}
                {filas.map((fila) => {
                  const va = fila.valor(comparacion.a); const vb = fila.valor(comparacion.b);
                  const mejorA = fila.mayorEsMejor === null ? false : fila.mayorEsMejor ? va > vb : va < vb;
                  const mejorB = fila.mayorEsMejor === null ? false : fila.mayorEsMejor ? vb > va : vb < va;
                  return (
                    <React.Fragment key={fila.k}>
                      <span className="tn-cara-rot">{fila.t}</span>
                      <span className={mejorA ? 'tn-cara-val mejor' : 'tn-cara-val'}>{fila.texto ? fila.texto(va) : va}</span>
                      <span className={mejorB ? 'tn-cara-val mejor' : 'tn-cara-val'}>{fila.texto ? fila.texto(vb) : vb}</span>
                    </React.Fragment>
                  );
                })}
              </div>
            </section>
            <div className="tn-dos">
              {[comparacion.a, comparacion.b].map((l, i) => (
                <section key={i} className="m-card tn-seccion">
                  <div className="mb-cab"><span className="mb-rotulo">{l.rotulo}</span><span className="mb-mut">{l.resultados.length} partidos</span></div>
                  {l.resultados.length === 0 ? <span className="mb-mut">Sin partidos jugados.</span> : (
                    <div className="tn-lista-res">
                      {l.resultados.map((r) => (
                        <div key={r.id} className="tn-lista-fila">
                          <span className={`tn-res tn-res-chico ${CLASE_RES[r.res] || 'oc-e'}`}>{r.res}</span>
                          <span className="mb-mut tn-lista-j">{r.jornada || '—'}</span>
                          <span className="tn-lista-rival">{r.condicion === 'Local' ? 'vs' : '@'} {r.rival}</span>
                          <b>{r.gf}–{r.gc}</b>
                        </div>
                      ))}
                    </div>
                  )}
                </section>
              ))}
            </div>
          </>
        )}
    </>
  );
}

/* ── MI EQUIPO ────────────────────────────────────────────────────────── */
export function MiEquipoModerno({ v }) {
  const { miEquipo: me } = v;
  if (!me) return <Vacio>Todavía no hay partidos finalizados de tu equipo en este torneo.</Vacio>;
  const s = me.stats; const r = me.rachas;
  const palabra = { V: ['victoria', 'victorias'], D: ['derrota', 'derrotas'], E: ['empate', 'empates'] };
  return (
    <>
      <div className="tn-kpis tn-kpis-6">
        <div className="m-card tn-kpi tn-kpi-pts"><span className="m-rotulo">Puesto</span><span className="m-numero">{me.puesto ? `${me.puesto}º` : '—'}</span><small>{me.totalEquipos ? `de ${me.totalEquipos} equipos` : ''}</small></div>
        <div className="m-card tn-kpi"><span className="m-rotulo">Puntos</span><span className="m-numero">{s.pts}</span><small>{s.eficacia}% de eficacia</small></div>
        <div className="m-card tn-kpi"><span className="m-rotulo">Jugados</span><span className="m-numero">{s.pj}</span></div>
        <div className="m-card tn-kpi"><span className="m-rotulo">G · E · P</span><span className="tn-ved"><b className="ok">{s.pg}</b><b className="tn-gris">{s.pe}</b><b className="alerta">{s.pp}</b></span></div>
        <div className="m-card tn-kpi"><span className="m-rotulo">Goles</span><span className="m-numero">{s.gf}:{s.gc}</span><small className={s.dif >= 0 ? 'ok' : 'alerta'}>{s.dif >= 0 ? '+' : ''}{s.dif} de diferencia</small></div>
        <div className="m-card tn-kpi"><span className="m-rotulo">Valla invicta</span><span className="m-numero">{s.vallas}</span><small>partidos sin goles en contra</small></div>
      </div>
      <div className="tn-tres">
        <section className="m-card tn-seccion">
          <span className="mb-rotulo"><Icono nombre="rayo" size={15} />Rachas</span>
          {r.actualTipo && (
            <div className="tn-ahora"><span className="m-rotulo">Ahora mismo</span>
              <b className={r.actualTipo === 'V' ? 'ok' : r.actualTipo === 'D' ? 'alerta' : 'tn-gris'}>{r.actualCantidad} {palabra[r.actualTipo][r.actualCantidad === 1 ? 0 : 1]} al hilo</b></div>
          )}
          {[['Mejor racha ganando', r.mejorGanando, 'ok'], ['Más partidos invicto', r.mejorInvicto, 'ok'], ['Peor racha perdiendo', r.peorPerdiendo, 'alerta'], ['Más partidos sin ganar', r.peorSinGanar, 'alerta']].map(([t, n, c]) => (
            <div key={t} className="tn-renglon"><span>{t}</span><b className={n > 0 ? c : 'tn-gris'}>{n}</b></div>
          ))}
        </section>
        <section className="m-card tn-seccion">
          <span className="mb-rotulo"><Icono nombre="trofeo" size={15} />Mejor y peor partido</span>
          {[['Mejor', me.mejor, 'ok'], ['Peor', me.peor, 'alerta']].map(([t, p, c]) => (
            <div key={t} className="tn-mp">
              <span className={`mb-pastilla ${c}`}>{t}</span>
              {p ? <><b className="tn-mp-res">{p.gf} – {p.gc}</b><span className="mb-mut">{p.condicion === 'Local' ? 'vs' : '@'} {p.rival}{p.jornada ? ` · ${p.jornada}` : ''}{p.fecha ? ` · ${p.fecha}` : ''}</span></> : <span className="mb-mut">—</span>}
            </div>
          ))}
        </section>
        <section className="m-card tn-seccion">
          <span className="mb-rotulo"><Icono nombre="inicio" size={15} />De local y de visitante</span>
          {[['Local', me.local], ['Visitante', me.visitante]].map(([t, e]) => (
            <div key={t} className="tn-lv">
              <div className="tn-renglon"><b>{t}</b><span className="mb-mut">{e.pj} PJ · {e.gf}:{e.gc} · {e.eficacia}%</span></div>
              <div className="mb-barra">
                {e.pg > 0 && <span className="ok" style={{ flexGrow: e.pg }} />}
                {e.pe > 0 && <span className="tn-barra-e" style={{ flexGrow: e.pe }} />}
                {e.pp > 0 && <span className="alerta" style={{ flexGrow: e.pp }} />}
                {e.pj === 0 && <span className="vacio" style={{ flexGrow: 1 }} />}
              </div>
              <small className="mb-mut">{e.pg} ganados · {e.pe} empatados · {e.pp} perdidos</small>
            </div>
          ))}
          <p className="tn-nota">Promedio: <b>{s.promGF}</b> goles a favor y <b>{s.promGC}</b> en contra por partido.</p>
        </section>
      </div>
    </>
  );
}
