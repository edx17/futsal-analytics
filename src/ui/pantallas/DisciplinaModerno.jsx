import React, { useMemo, useState } from 'react';
import { Icono } from '../../iconos';
import { inicioPeriodo } from '../../analytics/disciplina';

/* DISCIPLINA · interfaz moderna
 *
 * Sólo la vista: leer, guardar y la cuenta (analytics/disciplina.js) siguen
 * en pages/Disciplina.jsx. Lo nuevo: el corte del club, el reinicio manual de
 * la acumulación y lo que quedó pendiente al cerrar un período (arrastrar o
 * anular, jugador por jugador). */

const ddmm = (iso) => (iso ? `${iso.slice(8, 10)}/${iso.slice(5, 7)}` : '');
const ddmmaa = (iso) => (iso ? `${iso.slice(8, 10)}/${iso.slice(5, 7)}/${iso.slice(2, 4)}` : '');
const plural = (n, uno, varios) => `${n} ${n === 1 ? uno : varios}`;
const Campo = ({ rotulo, children, clase = '' }) => <label className={`np-campo ${clase}`}><span className="m-rotulo">{rotulo}</span>{children}</label>;

function Ventana({ titulo, sub, onCerrar, ancho = 520, pie, children }) {
  return (
    <div className="tn-modal-fondo" onClick={onCerrar}>
      <div className="tn-modal" role="dialog" aria-label={titulo} style={{ maxWidth: ancho }} onClick={(e) => e.stopPropagation()}>
        <div className="tn-modal-cab">
          <div>{sub && <div className="m-rotulo">{sub}</div>}<h2>{titulo}</h2></div>
          <button type="button" className="tn-ico" aria-label="Cerrar" onClick={onCerrar}><Icono nombre="cerrar" size={18} /></button>
        </div>
        <div className="tn-modal-cuerpo">{children}</div>
        {pie && <div className="tn-modal-pie">{pie}</div>}
      </div>
    </div>
  );
}

const Tarjeta = ({ roja, n }) => <span className={roja ? 'dc-t roja' : 'dc-t'}><i />{n}</span>;

/* Cuántas amarillas lleva en el período, contra el corte. */
function Corte({ f, umbral }) {
  const resto = f.amarillasPeriodo % umbral;
  return (
    <span className="dc-corte" title={`${f.amarillasPeriodo} amarillas en el período · faltan ${f.restanProxima} para la próxima fecha`}>
      {Array.from({ length: umbral }, (_, i) => <i key={i} className={i < resto ? 'llena' : ''} />)}
    </span>
  );
}

function Estado({ f }) {
  if (f.suspendidoActivo) return <span className="dc-estado susp">Suspendido · {f.suspPendientes}f</span>;
  if (f.tieneRojaActiva) return <span className="dc-estado susp">Inhabilitado · {f.fechasRojaJugador}f</span>;
  if (f.alBorde) return <span className="dc-estado borde">A una del corte</span>;
  return <span className="dc-estado ok">Habilitado</span>;
}

// ─────────────────────────── VENTANAS ───────────────────────────
/* Arrastrar o anular, jugador por jugador. */
function Decisiones({ filas, decisiones, setDecisiones, nombreDe }) {
  return (
    <ul className="dc-decisiones">
      {filas.map((f) => {
        const k = `${f.jugadorId}|${f.categoria}`;
        const d = decisiones[k] || 'arrastre';
        return (
          <li key={k}>
            <span className="dc-dec-txt"><b>{nombreDe(f.jugadorId)}</b><small>{f.categoria} · {f.amarillas} amarillas · {plural(f.pendientes, 'fecha sin cumplir', 'fechas sin cumplir')}</small></span>
            <span className="m-seg" role="group" aria-label="Qué hacer">
              <button type="button" aria-pressed={d === 'arrastre'} onClick={() => setDecisiones({ ...decisiones, [k]: 'arrastre' })}>La cumple</button>
              <button type="button" aria-pressed={d === 'anulada'} onClick={() => setDecisiones({ ...decisiones, [k]: 'anulada' })}>Se anula</button>
            </span>
          </li>
        );
      })}
    </ul>
  );
}
const armar = (filas, decisiones) => filas.map((fila) => ({ fila, decision: decisiones[`${fila.jugadorId}|${fila.categoria}`] || 'arrastre' }));

function Reiniciar({ v, onCerrar }) {
  const { categorias, hoyISO, pendientesSiReinicio, reiniciarAcumulacion, nombreJug, mapJug } = v;
  const [categoria, setCategoria] = useState('');
  const [desde, setDesde] = useState(hoyISO);
  const [motivo, setMotivo] = useState('');
  const [decisiones, setDecisiones] = useState({});
  const [guardando, setGuardando] = useState(false);
  const [error, setError] = useState(null);
  const pendientes = pendientesSiReinicio(categoria);
  const guardar = async () => {
    if (!desde) { setError('Elegí desde cuándo.'); return; }
    setGuardando(true);
    const e = await reiniciarAcumulacion({ categoria, desde, motivo: motivo.trim(), decisiones: armar(pendientes, decisiones) });
    setGuardando(false);
    if (e) setError(e.message || 'No se pudo guardar.'); else onCerrar();
  };
  return (
    <Ventana titulo="Reiniciar acumulación" sub="Disciplina · amarillas" ancho={620} onCerrar={onCerrar}
      pie={<><button type="button" className="m-btn m-btn-s" onClick={onCerrar}>Cancelar</button>
        <button type="button" className="m-btn m-btn-p" onClick={guardar} disabled={guardando}><Icono nombre="deshacer" size={15} />{guardando ? 'Guardando…' : 'Reiniciar'}</button></>}>
      <span className="ct-ayuda">Desde ese día las amarillas vuelven a cero (por ejemplo, al empezar el Clausura). Las rojas no se tocan: siguen hasta cumplirse. El 1° de enero se reinicia sola.</span>
      <div className="np-campos">
        <Campo rotulo="Categoría">
          <select className="m-input" value={categoria} onChange={(e) => { setCategoria(e.target.value); setDecisiones({}); }}>
            <option value="">Todas las categorías</option>
            {categorias.map((c) => <option key={c} value={c}>{c}</option>)}
          </select>
        </Campo>
        <Campo rotulo="Desde"><input type="date" className="m-input" value={desde} onChange={(e) => setDesde(e.target.value)} /></Campo>
      </div>
      <Campo rotulo="Motivo (opcional)"><input className="m-input" value={motivo} onChange={(e) => setMotivo(e.target.value)} placeholder="Ej: empieza el Clausura" /></Campo>
      {pendientes.length > 0 ? (
        <div className="np-campo">
          <span className="m-rotulo">Tienen fechas por amarillas sin cumplir ({pendientes.length})</span>
          <span className="ct-ayuda">¿Las cumplen igual en el período nuevo o se anulan?</span>
          <Decisiones filas={pendientes} decisiones={decisiones} setDecisiones={setDecisiones} nombreDe={(id) => nombreJug(mapJug.get(id))} />
        </div>
      ) : <div className="mb-vacio ok"><Icono nombre="listo" size={16} />Nadie tiene fechas por amarillas sin cumplir.</div>}
      {error && <div className="m-aviso alerta"><Icono nombre="aviso" size={15} />{error}</div>}
    </Ventana>
  );
}

function Resolver({ v, onCerrar }) {
  const { sinResolver, resolverPendientes, nombreJug, mapJug } = v;
  const [decisiones, setDecisiones] = useState({});
  const [guardando, setGuardando] = useState(false);
  const [error, setError] = useState(null);
  const guardar = async () => {
    setGuardando(true);
    const e = await resolverPendientes(armar(sinResolver, decisiones));
    setGuardando(false);
    if (e) setError(e.message || 'No se pudo guardar.'); else onCerrar();
  };
  const desde = sinResolver[0]?.desde;
  return (
    <Ventana titulo="Fechas del período anterior" sub="Disciplina · cambio de período" ancho={620} onCerrar={onCerrar}
      pie={<><button type="button" className="m-btn m-btn-s" onClick={onCerrar}>Después</button>
        <button type="button" className="m-btn m-btn-p" onClick={guardar} disabled={guardando}><Icono nombre="guardar" size={15} />{guardando ? 'Guardando…' : 'Guardar'}</button></>}>
      <span className="ct-ayuda">Estos jugadores terminaron el período{desde ? ` que empezó el ${ddmmaa(desde)}` : ''} con fechas por amarillas sin cumplir. Si las cumplen, quedan suspendidos en su categoría hasta que las des de baja; si se anulan, queda registrado.</span>
      <Decisiones filas={sinResolver} decisiones={decisiones} setDecisiones={setDecisiones} nombreDe={(id) => nombreJug(mapJug.get(id))} />
      {error && <div className="m-aviso alerta"><Icono nombre="aviso" size={15} />{error}</div>}
    </Ventana>
  );
}

function Roja({ v }) {
  const { modalRoja: d, setModalRoja, guardarSancion, eliminarSancion } = v;
  const [tribunal, setTribunal] = useState(d.sancion?.fechas_tribunal ?? 1);
  const [internas, setInternas] = useState(d.sancion?.fechas_internas ?? 0);
  const [motivo, setMotivo] = useState(d.sancion?.motivo ?? '');
  const [notas, setNotas] = useState(d.sancion?.notas ?? '');
  const total = (parseInt(tribunal, 10) || 0) + (parseInt(internas, 10) || 0);
  const cerrar = () => setModalRoja(null);
  return (
    <Ventana titulo={d.jugador ? `${d.jugador.apellido || ''}, ${d.jugador.nombre || ''}` : 'Jugador'} sub={`Roja · vs ${d.partido?.rival || '—'} · ${d.partido?.fecha || ''}`} onCerrar={cerrar}
      pie={<><button type="button" className="m-btn m-btn-s" onClick={cerrar}>Cancelar</button>
        <button type="button" className="m-btn m-btn-p" onClick={() => guardarSancion({ evento: d.evento, jugador: d.jugador, partido: d.partido, fechas_tribunal: tribunal, fechas_internas: internas, motivo, notas, sancionId: d.sancion?.id })}><Icono nombre="guardar" size={15} />Guardar sanción</button></>}>
      <div className="np-campos">
        <Campo rotulo="Fechas del tribunal"><input type="number" min={0} className="m-input" value={tribunal} onChange={(e) => setTribunal(e.target.value)} /></Campo>
        <Campo rotulo="Fechas internas del club"><input type="number" min={0} className="m-input" value={internas} onChange={(e) => setInternas(e.target.value)} /></Campo>
      </div>
      <div className="dc-total"><span>Total a cumplir</span><b>{plural(total, 'fecha', 'fechas')}</b></div>
      <Campo rotulo="Motivo"><input className="m-input" value={motivo} onChange={(e) => setMotivo(e.target.value)} placeholder="Conducta violenta, doble amarilla…" /></Campo>
      <Campo rotulo="Notas internas"><textarea className="m-input mcm-area" value={notas} onChange={(e) => setNotas(e.target.value)} /></Campo>
      <span className="ct-ayuda">La roja inhabilita en todas las categorías y no se reinicia con el año.</span>
      {d.sancion && <button type="button" className="en-mas dc-quitar-fechas" onClick={() => { eliminarSancion(d.sancion); cerrar(); }}><Icono nombre="borrar" size={14} />Borrar las fechas cargadas (la roja queda sin cargar)</button>}
    </Ventana>
  );
}

function CargarTarjeta({ v }) {
  const { jugadores, partidos, torneos, categorias, setModalCarga, cargarTarjetaManual } = v;
  const [f, setF] = useState({ jugadorId: '', tipo: 'Tarjeta Amarilla', cat: '', tor: '', partidoId: '', periodo: '', minuto: '' });
  const set = (k, val) => setF((x) => ({ ...x, [k]: val }));
  const orden = useMemo(() => [...jugadores].sort((a, b) => String(a.apellido || a.nombre || '').localeCompare(String(b.apellido || b.nombre || ''))), [jugadores]);
  const tors = f.cat ? torneos.filter((t) => !t.categoria || t.categoria === f.cat) : torneos;
  const pars = partidos.filter((p) => (!f.cat || p.categoria === f.cat) && (!f.tor || p.torneo_id === f.tor))
    .sort((a, b) => String(b.fecha || '').localeCompare(String(a.fecha || '')));
  const cerrar = () => setModalCarga(false);
  return (
    <Ventana titulo="Cargar tarjeta" sub="Disciplina · carga manual" onCerrar={cerrar}
      pie={<><button type="button" className="m-btn m-btn-s" onClick={cerrar}>Cancelar</button>
        <button type="button" className="m-btn m-btn-p" disabled={!f.jugadorId || !f.partidoId} onClick={() => cargarTarjetaManual({ jugadorId: f.jugadorId, tipo: f.tipo, partidoId: f.partidoId, periodo: f.periodo, minuto: f.minuto })}><Icono nombre="guardar" size={15} />Cargar tarjeta</button></>}>
      <span className="ct-ayuda">Para las tarjetas que no quedaron registradas en vivo. La categoría y el torneo salen del partido.</span>
      <div className="m-seg dc-tipo" role="group" aria-label="Tipo">
        <button type="button" aria-pressed={f.tipo === 'Tarjeta Amarilla'} onClick={() => set('tipo', 'Tarjeta Amarilla')}><Tarjeta />Amarilla</button>
        <button type="button" aria-pressed={f.tipo === 'Tarjeta Roja'} onClick={() => set('tipo', 'Tarjeta Roja')}><Tarjeta roja />Roja</button>
      </div>
      <Campo rotulo="Jugador">
        <select className="m-input" value={f.jugadorId} onChange={(e) => set('jugadorId', e.target.value)}>
          <option value="">Elegí un jugador…</option>
          {orden.map((j) => <option key={j.id} value={j.id}>{j.apellido}{j.apellido && j.nombre ? ', ' : ''}{j.nombre}{j.dorsal != null ? ` (#${j.dorsal})` : ''}</option>)}
        </select>
      </Campo>
      <div className="np-campos">
        <Campo rotulo="Categoría"><select className="m-input" value={f.cat} onChange={(e) => setF((x) => ({ ...x, cat: e.target.value, tor: '', partidoId: '' }))}><option value="">Todas</option>{categorias.map((c) => <option key={c} value={c}>{c}</option>)}</select></Campo>
        <Campo rotulo="Torneo"><select className="m-input" value={f.tor} onChange={(e) => setF((x) => ({ ...x, tor: e.target.value, partidoId: '' }))}><option value="">Todos</option>{tors.map((t) => <option key={t.id} value={t.id}>{t.nombre}</option>)}</select></Campo>
      </div>
      <Campo rotulo="Partido">
        <select className="m-input" value={f.partidoId} onChange={(e) => set('partidoId', e.target.value)}>
          <option value="">Elegí el partido…</option>
          {pars.map((p) => <option key={p.id} value={p.id}>vs {p.rival || '—'} · {p.fecha || ''}{p.categoria ? ` · ${p.categoria}` : ''}</option>)}
        </select>
      </Campo>
      <div className="np-campos">
        <Campo rotulo="Tiempo (opcional)"><select className="m-input" value={f.periodo} onChange={(e) => set('periodo', e.target.value)}><option value="">—</option><option value="PT">Primer tiempo</option><option value="ST">Segundo tiempo</option></select></Campo>
        <Campo rotulo="Minuto (opcional)"><input type="number" min={0} className="m-input" value={f.minuto} onChange={(e) => set('minuto', e.target.value)} /></Campo>
      </div>
    </Ventana>
  );
}

function Detalle({ v }) {
  const { jugadorDetalle: f, setJugadorDetalle, fTemporadaNum, historialInteranual, mapPar, borrarTarjeta, darDeBajaAmarillas, revertirBajaAmarillas, puedeEditar, umbral } = v;
  const cerrar = () => setJugadorDetalle(null);
  const hist = historialInteranual(f.jugadorId);
  const tarjetas = [...f.eventosAmarilla, ...f.eventosRoja].map((ev) => ({ ev, par: mapPar.get(ev.id_partido) }))
    .sort((a, b) => String(b.par?.fecha || '').localeCompare(String(a.par?.fecha || '')) || (b.ev.minuto || 0) - (a.ev.minuto || 0));
  return (
    <Ventana titulo={f.nombre} sub={`${f.categoria}${f.dorsal !== '-' ? ` · #${f.dorsal}` : ''}`} ancho={640} onCerrar={cerrar}>
      <div className="dc-ficha">
        <div><small>Amarillas</small><b><Tarjeta n={f.amarillas} /></b></div>
        <div><small>Rojas</small><b><Tarjeta roja n={f.rojas} /></b></div>
        <div><small>Faltas</small><b>{f.faltas}</b></div>
        <div><small>PJ</small><b>{f.pj}</b></div>
      </div>
      <section className="dc-bloque">
        <div className="mb-cab"><span className="mb-rotulo">Acumulación en {f.categoria}</span><Estado f={f} /></div>
        <div className="dc-periodo-fila">
          <Corte f={f} umbral={umbral} />
          <span>{f.amarillasPeriodo} amarillas desde el {ddmmaa(f.desdePeriodo)} · {f.restanProxima === 1 ? 'falta 1' : `faltan ${f.restanProxima}`} para la próxima fecha</span>
        </div>
        {f.suspGanadas > 0 && (
          <div className="dc-susp">
            <span>Ganó {plural(f.suspGanadas, 'fecha', 'fechas')} · cumplió {f.suspCumplidas} · <b>{f.suspPendientes ? `restan ${f.suspPendientes}` : 'al día'}</b></span>
            {puedeEditar && (
              <span className="dc-acciones">
                {f.suspCumplidas > 0 && <button type="button" className="m-btn m-btn-s dc-chico" onClick={() => revertirBajaAmarillas(f)}><Icono nombre="deshacer" size={14} />Deshacer</button>}
                {f.suspPendientes > 0 && <button type="button" className="m-btn m-btn-p dc-chico" onClick={() => darDeBajaAmarillas(f)}><Icono nombre="listo" size={14} />Cumplió 1 fecha</button>}
              </span>
            )}
          </div>
        )}
        {f.tieneRojaActiva && <div className="m-aviso alerta"><Icono nombre="prohibido" size={15} />{plural(f.fechasRojaJugador, 'fecha pendiente', 'fechas pendientes')} por roja o arrastre. Se descuentan en "Rojas y tribunal".</div>}
      </section>
      {hist.length > 0 && (
        <section className="dc-bloque">
          <span className="mb-rotulo">Año por año</span>
          <ul className="dc-hist">
            {hist.map((h) => (
              <li key={h.anio} className={fTemporadaNum === h.anio ? 'actual' : ''}>
                <b>{h.anio}</b><Tarjeta n={h.amarillas} /><Tarjeta roja n={h.rojas} /><span>{h.faltas} faltas</span>
                {h.suspAcum > 0 && <em>{plural(h.suspAcum, 'fecha', 'fechas')} por amarillas</em>}
              </li>
            ))}
          </ul>
        </section>
      )}
      <section className="dc-bloque">
        <span className="mb-rotulo">Tarjetas · {f.categoria}{fTemporadaNum ? ` · ${fTemporadaNum}` : ''}</span>
        {tarjetas.length === 0 ? <span className="mb-mut">Sin tarjetas en este filtro.</span> : (
          <ul className="dc-tarjetas">
            {tarjetas.map(({ ev, par }) => (
              <li key={ev.id}>
                <Tarjeta roja={ev.accion === 'Tarjeta Roja'} />
                <span><b>vs {par?.rival || '—'}</b><small>{par?.fecha || ''}{ev.periodo ? ` · ${ev.periodo}` : ''}{ev.minuto != null ? ` · min ${ev.minuto}` : ''}{ev.etiqueta_tactica === 'carga_manual' ? ' · carga manual' : ''}</small></span>
                {puedeEditar && <button type="button" className="tn-ico peligro" aria-label="Borrar esta tarjeta" onClick={() => borrarTarjeta(ev.id)}><Icono nombre="borrar" size={14} /></button>}
              </li>
            ))}
          </ul>
        )}
      </section>
    </Ventana>
  );
}

// ─────────────────────────── PANTALLA ───────────────────────────
const COLUMNAS = [['apellido', 'Jugador'], ['amarillas', 'Amarillas'], ['rojas', 'Rojas'], ['faltas', 'Faltas'], ['pj', 'PJ'], ['fechas', 'Fechas']];

export default function DisciplinaModerno({ v }) {
  const {
    puedeEditar, hoyISO, anioActual, umbral, reglas, errorReglas, guardarUmbral, fTemporada, setFTemporada, fTemporadaNum,
    temporadasDisponibles, fCategoria, setFCategoria, fTorneo, setFTorneo, categorias, torneosFiltrados, filas, alertas, kpis,
    orden, cambiarOrden, rojasDetectadas, arrastres, setJugadorDetalle, jugadorDetalle, setModalRoja, modalRoja, saldarSancion,
    ajustarCumplidasRoja, eliminarSancion, borrarRoja, modalCarga, setModalCarga, sinResolver, deshacerReinicio, nombreJug,
  } = v;
  const [ventana, setVentana] = useState(null);   // 'reiniciar' | 'resolver'
  const actual = !fTemporadaNum || fTemporadaNum === anioActual;
  const catsVista = fCategoria ? [fCategoria] : categorias;
  const reiniciosAnio = (reglas.reinicios || []).filter((r) => String(r.desde).slice(0, 4) === String(anioActual));
  const periodos = catsVista.map((c) => [c, inicioPeriodo(reglas.reinicios, c, hoyISO)]);
  const todosIguales = periodos.every(([, d]) => d === periodos[0]?.[1]);

  return (
    <div className="dc">
      <div className="m-centro-tit">
        <div>
          <div className="m-rotulo">Análisis · tarjetas, faltas y suspensiones</div>
          <h1 className="m-titulo m-titulo-punto">Disciplina</h1>
        </div>
        {puedeEditar && (
          <div className="cf-cab-acciones">
            <button type="button" className="m-btn m-btn-s" onClick={() => setVentana('reiniciar')} disabled={reglas.faltaMigracion}><Icono nombre="deshacer" size={16} />Reiniciar acumulación</button>
            <button type="button" className="m-btn m-btn-p" onClick={() => setModalCarga(true)}><Icono nombre="agregar" size={16} />Cargar tarjeta</button>
          </div>
        )}
      </div>

      {reglas.faltaMigracion && <div className="m-aviso"><Icono nombre="aviso" size={15} />Falta correr la migración 20261202120000_disciplina_periodos.sql: hasta entonces el corte es de 5 y no se puede reiniciar a mano.</div>}
      {errorReglas && <div className="m-aviso alerta"><Icono nombre="aviso" size={15} />{errorReglas}</div>}

      {sinResolver.length > 0 && puedeEditar && (
        <div className="m-card dc-resolver">
          <Icono nombre="aviso" size={20} />
          <span><b>{plural(sinResolver.length, 'jugador terminó', 'jugadores terminaron')} el período anterior con fechas por amarillas sin cumplir.</b><small>{sinResolver.map((f) => nombreJug(v.mapJug.get(f.jugadorId))).slice(0, 4).join(' · ')}{sinResolver.length > 4 ? ' …' : ''}</small></span>
          <button type="button" className="m-btn m-btn-p" onClick={() => setVentana('resolver')}>Resolver</button>
        </div>
      )}

      <div className="m-card dc-barra">
        <div className="dc-filtros">
          <select className="m-input" aria-label="Temporada" value={fTemporada} onChange={(e) => setFTemporada(e.target.value)}>
            {temporadasDisponibles.map((a) => <option key={a} value={String(a)}>Temporada {a}</option>)}
            <option value="">Histórico (todas)</option>
          </select>
          <select className="m-input" aria-label="Categoría" value={fCategoria} onChange={(e) => { setFCategoria(e.target.value); setFTorneo(''); }}>
            <option value="">Todas las categorías</option>
            {categorias.map((c) => <option key={c} value={c}>{c}</option>)}
          </select>
          <select className="m-input" aria-label="Torneo" value={fTorneo} onChange={(e) => setFTorneo(e.target.value)}>
            <option value="">Todos los torneos</option>
            {torneosFiltrados.map((t) => <option key={t.id} value={t.id}>{t.nombre}</option>)}
          </select>
          <span className="dc-umbral" title="Cada cuántas amarillas se gana una fecha. Vale para todo el club.">
            <Tarjeta /> Corte
            {puedeEditar && !reglas.faltaMigracion ? <>
              <button type="button" className="m-mover" aria-label="Bajar el corte" disabled={umbral <= 2} onClick={() => guardarUmbral(umbral - 1)}>−</button>
              <b>{umbral}</b>
              <button type="button" className="m-mover" aria-label="Subir el corte" disabled={umbral >= 20} onClick={() => guardarUmbral(umbral + 1)}>+</button>
            </> : <b>{umbral}</b>}
            = 1 fecha
          </span>
        </div>
        <div className="dc-periodos">
          <Icono nombre="calendario" size={14} />
          {actual ? (
            todosIguales
              ? <span>La acumulación corre desde el <b>{ddmmaa(periodos[0]?.[1] || `${anioActual}-01-01`)}</b>{catsVista.length > 1 ? ' en todas las categorías' : ''}.</span>
              : <span>La acumulación corre {periodos.map(([c, d], i) => <React.Fragment key={c}>{i ? ' · ' : ''}<b>{c}</b> desde el {ddmm(d)}</React.Fragment>)}.</span>
          ) : <span>Mirando <b>{fTemporadaNum ? `la temporada ${fTemporadaNum}` : 'todas las temporadas'}</b>. Las suspensiones son las del último período {fTemporadaNum ? 'de ese año' : 'vigente'}.</span>}
          {reiniciosAnio.map((r) => (
            <span key={r.id} className="mc-chip dc-reinicio">
              Reinicio {ddmm(r.desde)}{r.categoria ? ` · ${r.categoria}` : ''}{r.motivo ? ` · ${r.motivo}` : ''}
              {puedeEditar && <button type="button" aria-label="Deshacer reinicio" onClick={() => deshacerReinicio(r)}><Icono nombre="cerrar" size={12} /></button>}
            </span>
          ))}
        </div>
      </div>

      <div className="dc-kpis">
        <div className="m-card"><small>Amarillas</small><b className="dc-k-am">{kpis.totAmar}</b></div>
        <div className="m-card"><small>Rojas</small><b className="dc-k-ro">{kpis.totRoja}</b></div>
        <div className="m-card"><small>Faltas</small><b>{kpis.totFaltas}</b></div>
        <div className="m-card"><small>Suspendidos hoy</small><b className={alertas.suspendidos.length ? 'dc-k-ro' : ''}>{alertas.suspendidos.length + filas.filter((f) => f.tieneRojaActiva && !f.suspendidoActivo).length}</b></div>
      </div>

      {(alertas.suspendidos.length > 0 || alertas.alBorde.length > 0) && (
        <div className="dc-alertas">
          {alertas.suspendidos.length > 0 && (
            <section className="m-card dc-lista susp">
              <div className="mb-cab"><span className="mb-rotulo"><Icono nombre="prohibido" size={15} />Suspendidos por amarillas</span><span className="mb-mut">{alertas.suspendidos.length}</span></div>
              {alertas.suspendidos.map((f) => <button key={f.rowKey} type="button" onClick={() => setJugadorDetalle(f)}><b>{f.nombre}</b><small>{f.categoria} · {f.amarillasPeriodo} amarillas · {plural(f.suspPendientes, 'fecha', 'fechas')}</small></button>)}
            </section>
          )}
          {alertas.alBorde.length > 0 && (
            <section className="m-card dc-lista borde">
              <div className="mb-cab"><span className="mb-rotulo"><Icono nombre="aviso" size={15} />A una del corte</span><span className="mb-mut">{alertas.alBorde.length}</span></div>
              {alertas.alBorde.map((f) => <button key={f.rowKey} type="button" onClick={() => setJugadorDetalle(f)}><b>{f.nombre}</b><small>{f.categoria} · {f.amarillasPeriodo} amarillas</small></button>)}
            </section>
          )}
        </div>
      )}

      <section className="m-card dc-tabla-card">
        <div className="mb-cab"><span className="mb-rotulo"><Icono nombre="tarjetas" size={15} />Ranking disciplinario</span><span className="mb-mut">{filas.length}</span></div>
        {filas.length === 0 ? <div className="mb-vacio"><Icono nombre="info" size={16} />{actual && fTemporadaNum ? `Todavía no hay tarjetas ni faltas en ${fTemporadaNum}.` : 'Sin registros para este filtro.'}</div> : (
          <div className="dc-tabla" role="table">
            <div className="dc-fila dc-cab" role="row">
              {COLUMNAS.map(([k, t]) => (
                <button key={k} type="button" role="columnheader" className={orden.key === k ? 'activo' : ''} onClick={() => cambiarOrden(k)}>
                  {t}{orden.key === k && <Icono nombre={orden.dir === 'asc' ? 'contraer' : 'expandir'} size={11} />}
                </button>
              ))}
              <span role="columnheader">Estado</span>
            </div>
            {filas.map((f) => (
              <button key={f.rowKey} type="button" role="row" className={`dc-fila${f.suspendidoActivo || f.tieneRojaActiva ? ' susp' : f.alBorde ? ' borde' : ''}`} onClick={() => setJugadorDetalle(f)}>
                <span className="dc-jug"><b>{f.nombre}</b><small>{f.dorsal !== '-' ? `#${f.dorsal} · ` : ''}{f.categoria}</small></span>
                <span className="dc-num"><Tarjeta n={f.amarillas} />{actual && <Corte f={f} umbral={umbral} />}</span>
                <span className="dc-num"><Tarjeta roja n={f.rojas} /></span>
                <span className="dc-num" data-r="Faltas">{f.faltas}<small> · {f.faltasPorPartido.toFixed(1)}/PJ</small></span>
                <span className="dc-num" data-r="PJ">{f.pj}</span>
                <span className="dc-num" data-r="Fechas">{f.suspPendientes || '–'}{f.suspGanadas > 0 && <small> de {f.suspGanadas}</small>}</span>
                <span className="dc-est"><Estado f={f} /></span>
              </button>
            ))}
          </div>
        )}
      </section>

      <section className="m-card dc-rojas">
        <div className="mb-cab"><span className="mb-rotulo"><Icono nombre="tarjeta" color="roja" size={15} />Rojas y tribunal</span><span className="mb-mut">{rojasDetectadas.length}</span></div>
        <span className="ct-ayuda">La roja inhabilita en todas las categorías y no se reinicia: arrastra hasta cumplirse.</span>
        {rojasDetectadas.length === 0 ? <div className="mb-vacio"><Icono nombre="info" size={16} />No hay expulsiones en este filtro.</div> : (
          <ul className="dc-sanciones">
            {rojasDetectadas.map((r) => {
              const total = (r.sancion?.fechas_tribunal || 0) + (r.sancion?.fechas_internas || 0);
              const cumplidas = r.sancion?.fechas_cumplidas || 0;
              const restan = Math.max(0, total - cumplidas);
              const saldada = r.sancion && restan === 0;
              return (
                <li key={r.evento.id} className={saldada ? 'saldada' : ''}>
                  <span className="dc-san-txt"><b><Tarjeta roja />{nombreJug(r.jugador)}</b><small>vs {r.partido?.rival || '—'} · {r.partido?.fecha || ''}{r.evento?.minuto != null ? ` · min ${r.evento.minuto}` : ''}{r.sancion?.motivo ? ` · ${r.sancion.motivo}` : ''}</small></span>
                  {r.sancion ? (
                    <span className="dc-san-est">{saldada ? <span className="dc-estado ok">Cumplida</span> : <span className="dc-estado susp">Restan {restan} de {total}</span>}</span>
                  ) : <span className="dc-estado borde">Sin cargar</span>}
                  {puedeEditar && (
                    <span className="dc-acciones">
                      {r.sancion && total > 0 && !saldada && <button type="button" className="m-btn m-btn-s dc-chico" onClick={() => ajustarCumplidasRoja(r.sancion, 1)}><Icono nombre="listo" size={14} />Cumplió 1</button>}
                      {r.sancion && cumplidas > 0 && <button type="button" className="tn-ico" aria-label="Quitar una fecha cumplida" onClick={() => ajustarCumplidasRoja(r.sancion, -1)}><Icono nombre="deshacer" size={14} /></button>}
                      <button type="button" className="m-btn m-btn-s dc-chico" onClick={() => setModalRoja(r)}>{r.sancion ? 'Editar' : 'Cargar fechas'}</button>
                      {r.sancion && !saldada && total > 0 && <button type="button" className="tn-ico" aria-label="Saldar todo" title="Marcar toda la sanción como cumplida" onClick={() => saldarSancion(r.sancion)}><Icono nombre="listo" size={14} /></button>}
                      <button type="button" className="tn-ico peligro dc-borrar-roja" aria-label="Borrar la roja" title="Borrar la roja (si se cargó por error)" onClick={() => borrarRoja(r)}><Icono nombre="borrar" size={14} /></button>
                    </span>
                  )}
                </li>
              );
            })}
          </ul>
        )}
      </section>

      {arrastres.length > 0 && (
        <section className="m-card dc-rojas">
          <div className="mb-cab"><span className="mb-rotulo"><Icono nombre="reloj" size={15} />Fechas que vienen de un período anterior</span><span className="mb-mut">{arrastres.length}</span></div>
          <ul className="dc-sanciones">
            {arrastres.map(({ sancion: s, jugador }) => {
              const restan = Math.max(0, (s.fechas_tribunal || 0) - (s.fechas_cumplidas || 0));
              return (
                <li key={s.id} className={restan === 0 ? 'saldada' : ''}>
                  <span className="dc-san-txt"><b>{nombreJug(jugador)}</b><small>{s.categoria} · {s.nivel} amarillas del período que empezó el {ddmmaa(String(s.fecha_sancion || ''))}</small></span>
                  <span className="dc-san-est">{restan === 0 ? <span className="dc-estado ok">Cumplida</span> : <span className="dc-estado susp">Restan {restan}</span>}</span>
                  {puedeEditar && (
                    <span className="dc-acciones">
                      {restan > 0 && <button type="button" className="m-btn m-btn-s dc-chico" onClick={() => ajustarCumplidasRoja(s, 1)}><Icono nombre="listo" size={14} />Cumplió 1</button>}
                      <button type="button" className="tn-ico peligro" aria-label="Borrar" onClick={() => eliminarSancion(s)}><Icono nombre="borrar" size={14} /></button>
                    </span>
                  )}
                </li>
              );
            })}
          </ul>
        </section>
      )}

      {jugadorDetalle && <Detalle v={v} />}
      {modalRoja && <Roja v={v} />}
      {modalCarga && <CargarTarjeta v={v} />}
      {ventana === 'reiniciar' && <Reiniciar v={v} onCerrar={() => setVentana(null)} />}
      {ventana === 'resolver' && <Resolver v={v} onCerrar={() => setVentana(null)} />}
    </div>
  );
}
